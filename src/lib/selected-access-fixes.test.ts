import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const migration = readFileSync(
  new URL("../../drizzle/migrations/0006_restrict_self_assignment_and_consultation_writes.sql", import.meta.url),
  "utf8",
);

const admin = "00000000-0000-0000-0000-000000000001";
const coach = "00000000-0000-0000-0000-000000000002";
const member = "00000000-0000-0000-0000-000000000003";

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
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;

    CREATE TYPE public.app_role AS ENUM ('admin', 'coach', 'member');
    CREATE TYPE public.rebel_level AS ENUM ('foundation', 'performance', 'longevity', 'fifty_plus');
    CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
    INSERT INTO public.user_roles VALUES ('${admin}', 'admin'), ('${coach}', 'coach'), ('${member}', 'member');
    CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    $$;

    CREATE TABLE public.profiles (
      id uuid PRIMARY KEY,
      age integer,
      current_level public.rebel_level NOT NULL DEFAULT 'foundation',
      level_started_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE FUNCTION public.my_profile_level() RETURNS public.rebel_level
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT current_level FROM public.profiles WHERE id = auth.uid()
    $$;
    CREATE FUNCTION public.guard_profile_level() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
    BEGIN
      IF auth.uid() IS NULL OR current_setting('role', true) = 'service_role' THEN RETURN NEW; END IF;
      IF TG_OP = 'INSERT' THEN
        IF NEW.current_level IS DISTINCT FROM 'foundation'::public.rebel_level THEN
          RAISE EXCEPTION 'Only staff can assign a training level';
        END IF;
        RETURN NEW;
      END IF;
      IF TG_OP = 'UPDATE' THEN
        IF (NEW.current_level IS DISTINCT FROM OLD.current_level OR NEW.level_started_at IS DISTINCT FROM OLD.level_started_at)
          AND (OLD.id = auth.uid() OR NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'))) THEN
          RAISE EXCEPTION 'Only staff can change another member''s training level';
        END IF;
      END IF;
      RETURN NEW;
    END;
    $$;
    CREATE FUNCTION public.sync_fifty_plus_level() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
    BEGIN
      IF NEW.age IS NOT NULL AND NEW.age >= 50 AND NEW.current_level <> 'fifty_plus' THEN
        NEW.current_level := 'fifty_plus';
        NEW.level_started_at := now();
      END IF;
      RETURN NEW;
    END;
    $$;
    CREATE TRIGGER a_guard_profile_level BEFORE INSERT OR UPDATE ON public.profiles
      FOR EACH ROW EXECUTE FUNCTION public.guard_profile_level();
    CREATE TRIGGER trg_profiles_fifty_plus BEFORE INSERT OR UPDATE OF age ON public.profiles
      FOR EACH ROW EXECUTE FUNCTION public.sync_fifty_plus_level();

    CREATE TABLE public.subscriptions (user_id uuid NOT NULL, status text NOT NULL DEFAULT 'pending');
    CREATE TABLE public.consultations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid,
      program text NOT NULL,
      full_name text NOT NULL,
      phone text NOT NULL,
      email text NOT NULL,
      age integer,
      consult_date date NOT NULL,
      consult_time text NOT NULL,
      problem_areas text[] NOT NULL DEFAULT '{}',
      notes text,
      status text NOT NULL DEFAULT 'new',
      UNIQUE (program, consult_date, consult_time)
    );

    GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscriptions TO authenticated;
    GRANT INSERT ON public.consultations TO anon, authenticated;
    GRANT ALL ON public.profiles, public.subscriptions, public.consultations TO service_role;
    ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;

    CREATE POLICY "users read own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
    CREATE POLICY "admins read all profiles" ON public.profiles FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));
    CREATE POLICY "users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (
      auth.uid() = id AND (current_level = 'foundation' OR (age IS NOT NULL AND age >= 50 AND current_level = 'fifty_plus'))
    );
    CREATE POLICY "users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (
      auth.uid() = id AND (current_level = public.my_profile_level() OR (age IS NOT NULL AND age >= 50 AND current_level = 'fifty_plus'))
    );
    CREATE POLICY "staff update member profiles" ON public.profiles FOR UPDATE TO authenticated
      USING ((public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach')) AND id <> auth.uid())
      WITH CHECK ((public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach')) AND id <> auth.uid());

    CREATE POLICY "users read own subs" ON public.subscriptions FOR SELECT TO authenticated USING (auth.uid() = user_id);
    CREATE POLICY "staff read subs" ON public.subscriptions FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));
    CREATE POLICY "staff manage subs" ON public.subscriptions FOR ALL TO authenticated
      USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'))
      WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'coach'));

    CREATE POLICY "Anyone can request a consultation" ON public.consultations FOR INSERT TO anon, authenticated
      WITH CHECK (length(full_name) BETWEEN 1 AND 120 AND length(phone) BETWEEN 6 AND 20 AND length(email) BETWEEN 3 AND 255);
  `);
  await db.exec(migration);
  return db;
}

async function setActor(db: PGlite, role: "anon" | "authenticated" | "service_role", sub?: string) {
  await db.exec(`RESET ROLE; SET ROLE ${role};`);
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [sub ?? ""]);
}

describe("selected access-control fixes", () => {
  test("members cannot claim the 50+ level through age, while staff can assign it to another member", async () => {
    const db = await fixture();
    try {
      await setActor(db, "authenticated", member);
      await assert.rejects(
        db.query("INSERT INTO public.profiles (id, age, current_level) VALUES ($1, 55, 'fifty_plus')", [member]),
        /Only staff|row-level security/,
      );
      await db.query("INSERT INTO public.profiles (id, age) VALUES ($1, 49)", [member]);
      const aged = await db.query<{ age: number; current_level: string }>(
        "UPDATE public.profiles SET age = 60 WHERE id = $1 RETURNING age, current_level",
        [member],
      );
      assert.deepEqual(aged.rows, [{ age: 60, current_level: "foundation" }]);
      await assert.rejects(
        db.query("UPDATE public.profiles SET current_level = 'fifty_plus' WHERE id = $1", [member]),
        /Only staff|row-level security/,
      );

      await setActor(db, "authenticated", coach);
      const assigned = await db.query<{ current_level: string }>(
        "UPDATE public.profiles SET current_level = 'fifty_plus' WHERE id = $1 RETURNING current_level",
        [member],
      );
      assert.deepEqual(assigned.rows, [{ current_level: "fifty_plus" }]);
    } finally {
      await db.close();
    }
  });

  test("coaches and admins cannot activate or reassign subscriptions to themselves", async () => {
    const db = await fixture();
    try {
      for (const actor of [admin, coach]) {
        await setActor(db, "service_role");
        await db.exec("DELETE FROM public.subscriptions");
        await db.query("INSERT INTO public.subscriptions (user_id, status) VALUES ($1, 'active')", [actor]);

        await setActor(db, "authenticated", actor);
        assert.equal((await db.query("UPDATE public.subscriptions SET status = 'pending' WHERE user_id = $1 RETURNING user_id", [actor])).rows.length, 0);
        await assert.rejects(db.query("INSERT INTO public.subscriptions (user_id, status) VALUES ($1, 'active')", [actor]), /row-level security/);
        const inserted = await db.query("INSERT INTO public.subscriptions (user_id, status) VALUES ($1, 'active') RETURNING user_id", [member]);
        assert.equal(inserted.rows.length, 1);
        await assert.rejects(db.query("UPDATE public.subscriptions SET user_id = $1 WHERE user_id = $2", [actor, member]), /row-level security/);
      }
    } finally {
      await db.close();
    }
  });

  test("anonymous and signed-in callers cannot reserve consultations directly", async () => {
    const db = await fixture();
    try {
      const values = "'fifty_plus', 'Direct Writer', '+91 9000000000', 'direct@example.com', 55, CURRENT_DATE + 1, '06:30', '{}', NULL, 'confirmed'";
      await setActor(db, "anon");
      await assert.rejects(
        db.query(`INSERT INTO public.consultations (program, full_name, phone, email, age, consult_date, consult_time, problem_areas, notes, status) VALUES (${values})`),
        /permission denied/,
      );
      await setActor(db, "authenticated", member);
      await assert.rejects(
        db.query(`INSERT INTO public.consultations (program, full_name, phone, email, age, consult_date, consult_time, problem_areas, notes, status) VALUES (${values})`),
        /permission denied/,
      );

      await setActor(db, "service_role");
      const inserted = await db.query<{ status: string }>(
        "INSERT INTO public.consultations (program, full_name, phone, email, age, consult_date, consult_time, problem_areas, notes, status) VALUES ('fifty_plus', 'Validated Server Request', '+91 9000000000', 'member@example.com', 55, CURRENT_DATE + 1, '06:30', '{}', NULL, 'new') RETURNING status",
      );
      assert.deepEqual(inserted.rows, [{ status: "new" }]);
      await assert.rejects(
        db.query("INSERT INTO public.consultations (program, full_name, phone, email, consult_date, consult_time) VALUES ('fifty_plus', 'Race', '+91 9000000000', 'race@example.com', CURRENT_DATE + 1, '06:30')"),
        /duplicate key/,
      );
    } finally {
      await db.close();
    }
  });
});
