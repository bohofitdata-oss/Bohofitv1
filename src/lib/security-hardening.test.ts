import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  issueCheckoutToken,
  verifyCheckoutToken,
  verifyRazorpaySignature,
  isCapturedPaymentForBooking,
} from "./checkout-auth.server";

const migration = readFileSync(
  new URL("../../drizzle/migrations/0004_harden_checkout_slots_bookings_and_milestones.sql", import.meta.url),
  "utf8",
);

const admin = "00000000-0000-0000-0000-000000000001";
const coach = "00000000-0000-0000-0000-000000000002";
const activeMember = "00000000-0000-0000-0000-000000000003";
const formerMember = "00000000-0000-0000-0000-000000000004";
const openSlotId = "10000000-0000-0000-0000-000000000001";
const lockedSlotId = "10000000-0000-0000-0000-000000000002";
const earnedMilestoneId = "20000000-0000-0000-0000-000000000001";
const guideMilestoneId = "20000000-0000-0000-0000-000000000002";

async function fixture() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
      SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
    $$;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;

    CREATE TYPE public.app_role AS ENUM ('admin', 'coach', 'member');
    CREATE TYPE public.slot_program AS ENUM ('bootcamp', 'longevity', 'group_classes');
    CREATE TYPE public.slot_mode AS ENUM ('online', 'offline');
    CREATE TYPE public.booking_status AS ENUM ('pending', 'consult_requested', 'paid', 'cancelled');

    CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
    INSERT INTO public.user_roles VALUES
      ('${admin}', 'admin'),
      ('${coach}', 'coach'),
      ('${activeMember}', 'member'),
      ('${formerMember}', 'member');

    CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    $$;

    CREATE TABLE public.profiles (id uuid PRIMARY KEY, phone text);
    INSERT INTO public.profiles VALUES
      ('${admin}', '+91 9000000001'),
      ('${coach}', '+91 9000000002'),
      ('${activeMember}', '+91 9000000003'),
      ('${formerMember}', '+91 9000000004');

    CREATE TABLE public.slots (
      id uuid PRIMARY KEY,
      program public.slot_program NOT NULL,
      start_time time NOT NULL,
      capacity integer NOT NULL,
      confirmed_count integer NOT NULL DEFAULT 0,
      is_locked boolean NOT NULL DEFAULT false
    );
    INSERT INTO public.slots VALUES
      ('${openSlotId}', 'group_classes', '07:15:00', 10, 1, false),
      ('${lockedSlotId}', 'group_classes', '06:00:00', 10, 2, true);

    CREATE TABLE public.slot_bookings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid,
      full_name text NOT NULL,
      phone text NOT NULL,
      email text,
      program public.slot_program NOT NULL DEFAULT 'group_classes',
      mode public.slot_mode NOT NULL DEFAULT 'offline',
      primary_slot_id uuid REFERENCES public.slots(id),
      status public.booking_status NOT NULL DEFAULT 'pending'
    );
    GRANT SELECT, INSERT, UPDATE ON public.slot_bookings TO authenticated, service_role;
    ALTER TABLE public.slot_bookings ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "staff read all bookings" ON public.slot_bookings FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));
    CREATE POLICY "staff create slot bookings" ON public.slot_bookings FOR INSERT TO authenticated
      WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));
    CREATE POLICY "staff update bookings" ON public.slot_bookings FOR UPDATE TO authenticated
      USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));

    CREATE TABLE public.bookings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL,
      phone text NOT NULL,
      email text,
      program text NOT NULL DEFAULT 'group_classes',
      rules_accepted boolean NOT NULL DEFAULT true,
      payment_status text NOT NULL DEFAULT 'pending',
      status text NOT NULL DEFAULT 'new',
      is_trial boolean NOT NULL DEFAULT false
    );
    GRANT SELECT, INSERT, UPDATE ON public.bookings TO authenticated, service_role;
    ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "staff read bookings" ON public.bookings FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));
    CREATE POLICY "staff create bookings" ON public.bookings FOR INSERT TO authenticated
      WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));
    CREATE POLICY "staff update bookings" ON public.bookings FOR UPDATE TO authenticated
      USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));

    CREATE TABLE public.milestone_definitions (id uuid PRIMARY KEY, title text NOT NULL);
    INSERT INTO public.milestone_definitions VALUES
      ('${earnedMilestoneId}', 'First 5 classes'),
      ('${guideMilestoneId}', '30 classes');
    CREATE TABLE public.member_milestones (user_id uuid NOT NULL, milestone_id uuid NOT NULL);
    INSERT INTO public.member_milestones VALUES ('${formerMember}', '${earnedMilestoneId}');
    CREATE TABLE public.memberships (user_id uuid NOT NULL, status text NOT NULL, end_date date NOT NULL);
    INSERT INTO public.memberships VALUES
      ('${activeMember}', 'active', CURRENT_DATE + 30),
      ('${formerMember}', 'expired', CURRENT_DATE - 10);
    CREATE TABLE public.subscriptions (user_id uuid NOT NULL, status text NOT NULL, end_date date);
    GRANT SELECT ON public.milestone_definitions, public.member_milestones, public.memberships, public.subscriptions TO authenticated;
    GRANT ALL ON public.milestone_definitions, public.member_milestones, public.memberships, public.subscriptions TO service_role;
    ALTER TABLE public.milestone_definitions ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "enrolled members and staff read milestones"
      ON public.milestone_definitions FOR SELECT TO authenticated
      USING (
        public.has_role(auth.uid(), 'admin')
        OR public.has_role(auth.uid(), 'coach')
        OR EXISTS (SELECT 1 FROM public.member_milestones mm WHERE mm.milestone_id = milestone_definitions.id AND mm.user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id = auth.uid())
      );
  `);
  await db.exec(migration);
  await db.exec(`
    GRANT EXECUTE ON FUNCTION public.program_slot_availability(public.slot_program) TO anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public.slot_availability(uuid) TO anon, authenticated, service_role;
  `);
  return db;
}

async function setActor(db: PGlite, role: "anon" | "authenticated" | "service_role", sub?: string, email?: string) {
  await db.exec(`RESET ROLE; SET ROLE ${role};`);
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [sub ?? ""]);
  await db.query("SELECT set_config('request.jwt.claims', $1, false)", [email ? JSON.stringify({ sub, email }) : "{}"]);
}

describe("Checkout ownership token and captured-payment verification", () => {
  test("issued checkout token validates only with exact token before expiry", () => {
    const now = Date.UTC(2026, 11, 6, 4, 30, 0);
    const issued = issueCheckoutToken(now);
    assert.notEqual(issued.checkoutToken, issued.checkoutTokenHash);
    assert.equal(verifyCheckoutToken({ token: issued.checkoutToken, storedHash: issued.checkoutTokenHash, expiresAt: issued.checkoutExpiresAt, now }), true);
    assert.equal(verifyCheckoutToken({ token: "0".repeat(64), storedHash: issued.checkoutTokenHash, expiresAt: issued.checkoutExpiresAt, now }), false);
    assert.equal(verifyCheckoutToken({ token: issued.checkoutToken, storedHash: issued.checkoutTokenHash, expiresAt: issued.checkoutExpiresAt, now: now + 31 * 60 * 1000 }), false);
    assert.equal(verifyCheckoutToken({ token: issued.checkoutToken, storedHash: null, expiresAt: issued.checkoutExpiresAt, now }), false);
  });

  test("Razorpay verification rejects authorized-only payments and accepts captured payments", () => {
    const base = {
      order: { amount: 599900, notes: { booking_id: "b-1", group_plan_id: "start_2" } },
      bookingId: "b-1",
      planId: "start_2",
      expectedAmount: 599900,
      expectedOrderId: "order_123",
    };
    assert.deepEqual(
      isCapturedPaymentForBooking({ ...base, payment: { amount: 599900, currency: "INR", order_id: "order_123", status: "authorized" } }),
      { ok: false, reason: "not_captured" },
    );
    assert.deepEqual(
      isCapturedPaymentForBooking({ ...base, payment: { amount: 599900, currency: "INR", order_id: "order_123", status: "captured" } }),
      { ok: true },
    );
    assert.deepEqual(
      isCapturedPaymentForBooking({ ...base, payment: { amount: 599900, currency: "INR", order_id: "order_other", status: "captured" } }),
      { ok: false, reason: "mismatch" },
    );
  });

  test("Razorpay HMAC signature check verifies matching signature and rejects tampering", () => {
    const secret = "test_secret_key";
    const sig = createHmac("sha256", secret).update("order_1|pay_1").digest("hex");
    assert.equal(verifyRazorpaySignature({ orderId: "order_1", paymentId: "pay_1", signature: sig, secret }), true);
    assert.equal(verifyRazorpaySignature({ orderId: "order_1", paymentId: "pay_2", signature: sig, secret }), false);
  });
});

describe("Database security hardening migration 0004", () => {
  test("slot availability RPCs hide locked slots from visitors and members, but allow staff", async () => {
    const db = await fixture();
    try {
      await setActor(db, "anon");
      const anonProg = await db.query<{ slot_id: string }>("SELECT slot_id FROM public.program_slot_availability('group_classes')");
      assert.deepEqual(anonProg.rows.map((r) => r.slot_id), [openSlotId]);
      const anonLocked = await db.query<{ slot_availability: unknown }>("SELECT public.slot_availability($1)", [lockedSlotId]);
      assert.equal(anonLocked.rows[0]?.slot_availability, null);
      const anonOpen = await db.query<{ slot_availability: { slot_id: string } | null }>("SELECT public.slot_availability($1)", [openSlotId]);
      assert.equal(anonOpen.rows[0]?.slot_availability?.slot_id, openSlotId);

      await setActor(db, "authenticated", activeMember, "member@example.com");
      const memLocked = await db.query<{ slot_availability: unknown }>("SELECT public.slot_availability($1)", [lockedSlotId]);
      assert.equal(memLocked.rows[0]?.slot_availability, null);

      await setActor(db, "authenticated", coach, "coach@example.com");
      const coachProg = await db.query<{ slot_id: string }>("SELECT slot_id FROM public.program_slot_availability('group_classes')");
      assert.equal(coachProg.rows.length, 2);
      const coachLocked = await db.query<{ slot_availability: { slot_id: string } | null }>("SELECT public.slot_availability($1)", [lockedSlotId]);
      assert.equal(coachLocked.rows[0]?.slot_availability?.slot_id, lockedSlotId);
    } finally {
      await db.close();
    }
  });

  test("former members cannot view the full milestone guide while active members and staff can", async () => {
    const db = await fixture();
    try {
      await setActor(db, "authenticated", formerMember, "former@example.com");
      const formerRows = await db.query<{ id: string }>("SELECT id FROM public.milestone_definitions");
      assert.deepEqual(formerRows.rows.map((r) => r.id), [earnedMilestoneId]);

      // Cancelled membership also does not unlock the full guide.
      await setActor(db, "service_role");
      await db.query("UPDATE public.memberships SET status = 'cancelled', end_date = CURRENT_DATE + 30 WHERE user_id = $1", [formerMember]);
      await setActor(db, "authenticated", formerMember, "former@example.com");
      const cancelledRows = await db.query<{ id: string }>("SELECT id FROM public.milestone_definitions");
      assert.deepEqual(cancelledRows.rows.map((r) => r.id), [earnedMilestoneId]);

      await setActor(db, "authenticated", activeMember, "active@example.com");
      const activeRows = await db.query<{ id: string }>("SELECT id FROM public.milestone_definitions ORDER BY id");
      assert.deepEqual(activeRows.rows.map((r) => r.id), [earnedMilestoneId, guideMilestoneId]);

      await setActor(db, "authenticated", coach, "coach@example.com");
      const coachRows = await db.query<{ id: string }>("SELECT id FROM public.milestone_definitions ORDER BY id");
      assert.deepEqual(coachRows.rows.map((r) => r.id), [earnedMilestoneId, guideMilestoneId]);
    } finally {
      await db.close();
    }
  });

  test("coaches and admins cannot reserve class seats for themselves in slot_bookings", async () => {
    const db = await fixture();
    try {
      for (const [actor, email, phone] of [
        [coach, "coach@example.com", "+91 9000000002"],
        [admin, "admin@example.com", "+91 9000000001"],
      ] as const) {
        await setActor(db, "authenticated", actor, email);
        await assert.rejects(
          db.query("INSERT INTO public.slot_bookings (user_id, full_name, phone, email, primary_slot_id, status) VALUES ($1, 'Self', '+91 8888888888', 'other@example.com', $2, 'pending')", [actor, openSlotId]),
          /row-level security/,
        );
        await assert.rejects(
          db.query("INSERT INTO public.slot_bookings (user_id, full_name, phone, email, primary_slot_id, status) VALUES (NULL, 'Self', '+91 8888888888', 'other@example.com', $1, 'pending')", [openSlotId]),
          /row-level security/,
        );
        await assert.rejects(
          db.query("INSERT INTO public.slot_bookings (user_id, full_name, phone, email, primary_slot_id, status) VALUES ($1, 'SelfPhone', $2, 'other@example.com', $3, 'pending')", [activeMember, phone, openSlotId]),
          /row-level security/,
        );
        await assert.rejects(
          db.query("INSERT INTO public.slot_bookings (user_id, full_name, phone, email, primary_slot_id, status) VALUES ($1, 'PaidForge', '+91 7777777777', 'member@example.com', $2, 'paid')", [activeMember, openSlotId]),
          /row-level security/,
        );

        // Booking for another member with pending status succeeds.
        const inserted = await db.query<{ id: string }>(
          "INSERT INTO public.slot_bookings (user_id, full_name, phone, email, primary_slot_id, status) VALUES ($1, 'Member', '+91 7777777777', 'member@example.com', $2, 'pending') RETURNING id",
          [activeMember, openSlotId],
        );
        assert.equal(inserted.rows.length, 1);
        // Cannot reassign that booking to self.
        await assert.rejects(
          db.query("UPDATE public.slot_bookings SET user_id = $1 WHERE id = $2", [actor, inserted.rows[0]?.id]),
          /row-level security/,
        );
      }
    } finally {
      await db.close();
    }
  });

  test("coaches cannot mark bookings paid and staff cannot update their own bookings", async () => {
    const db = await fixture();
    try {
      await setActor(db, "service_role");
      const memberBooking = (await db.query<{ id: string }>(
        "INSERT INTO public.bookings (name, phone, email, is_trial, checkout_token_hash, checkout_expires_at) VALUES ('Asha', '+91 7000000000', 'asha@example.com', false, 'abc', now() + interval '30 minutes') RETURNING id",
      )).rows[0]!.id;
      const trialBooking = (await db.query<{ id: string }>(
        "INSERT INTO public.bookings (name, phone, email, is_trial) VALUES ('Rohan', '+91 7000000001', 'rohan@example.com', true) RETURNING id",
      )).rows[0]!.id;
      const adminOwnBooking = (await db.query<{ id: string }>(
        "INSERT INTO public.bookings (name, phone, email, is_trial) VALUES ('AdminSelf', '+91 9000000001', 'admin@example.com', false) RETURNING id",
      )).rows[0]!.id;

      // Coach cannot mark any booking paid, nor confirm unpaid non-trial, nor self-book & update.
      await setActor(db, "authenticated", coach, "coach@example.com");
      await assert.rejects(
        db.query("INSERT INTO public.bookings (name, phone, email) VALUES ('CoachSelf', '+91 8111111111', 'coach@example.com')"),
        /row-level security/,
      );
      const coachCreated = (await db.query<{ id: string }>(
        "INSERT INTO public.bookings (name, phone, email) VALUES ('Walkin', '+91 8222222222', 'walkin@example.com') RETURNING id",
      )).rows[0]!.id;
      assert.equal((await db.query("UPDATE public.bookings SET payment_status = 'paid' WHERE id = $1 RETURNING id", [coachCreated])).rows.length, 0);
      await assert.rejects(
        db.query("UPDATE public.bookings SET payment_status = 'paid' WHERE id = $1", [memberBooking]),
        /Only administrators or verified checkout/,
      );
      await assert.rejects(
        db.query("UPDATE public.bookings SET status = 'confirmed' WHERE id = $1", [memberBooking]),
        /Only administrators or verified checkout/,
      );
      // Coach can still confirm a free trial booking for another member.
      assert.equal((await db.query("UPDATE public.bookings SET status = 'confirmed' WHERE id = $1 RETURNING id", [trialBooking])).rows.length, 1);

      // Admin cannot update own booking, but can mark another member's booking paid.
      await setActor(db, "authenticated", admin, "admin@example.com");
      assert.equal((await db.query("UPDATE public.bookings SET payment_status = 'paid' WHERE id = $1 RETURNING id", [adminOwnBooking])).rows.length, 0);
      assert.equal((await db.query("UPDATE public.bookings SET payment_status = 'paid', status = 'confirmed' WHERE id = $1 RETURNING id", [memberBooking])).rows.length, 1);

      // mark_booking_paid clears checkout token fields.
      await setActor(db, "service_role");
      await db.query("SELECT public.mark_booking_paid($1, 'pay_123')", [adminOwnBooking]);
      const paidRow = (await db.query<{ payment_status: string; status: string; checkout_token_hash: string | null }>(
        "SELECT payment_status, status, checkout_token_hash FROM public.bookings WHERE id = $1",
        [adminOwnBooking],
      )).rows[0];
      assert.deepEqual(paidRow, { payment_status: "paid", status: "confirmed", checkout_token_hash: null });
    } finally {
      await db.close();
    }
  });
});