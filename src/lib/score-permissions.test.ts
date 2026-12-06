import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const migration = readFileSync(
  new URL("../../drizzle/migrations/0003_prevent_staff_self_score_writes.sql", import.meta.url),
  "utf8",
);
const admin = "00000000-0000-0000-0000-000000000001";
const coach = "00000000-0000-0000-0000-000000000002";
const member = "00000000-0000-0000-0000-000000000003";

async function fixture() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth, public TO authenticated, service_role;
    CREATE TYPE public.app_role AS ENUM ('admin', 'coach', 'member');
    CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
    INSERT INTO public.user_roles VALUES
      ('${admin}', 'admin'), ('${coach}', 'coach'), ('${member}', 'member');
    CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    $$;
    CREATE TABLE public.member_progress (user_id uuid PRIMARY KEY, score integer DEFAULT 0);
    CREATE TABLE public.nutrition_scores (user_id uuid PRIMARY KEY, consistency_pct integer DEFAULT 0);
    -- Deliberately grant full writes in the fixture: prove the policies themselves
    -- reject self-awards, even when table privileges allow the operation.
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_progress, public.nutrition_scores TO authenticated, service_role;
    ALTER TABLE public.member_progress ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.nutrition_scores ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "users read own progress" ON public.member_progress FOR SELECT TO authenticated USING (user_id = auth.uid());
    CREATE POLICY "staff read all progress" ON public.member_progress FOR SELECT TO authenticated
      USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coach'));
    CREATE POLICY "staff write progress" ON public.member_progress FOR ALL TO authenticated
      USING (has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'coach') AND user_id <> auth.uid()))
      WITH CHECK (has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'coach') AND user_id <> auth.uid()));
    CREATE POLICY "users read own nutrition" ON public.nutrition_scores FOR SELECT TO authenticated USING (user_id = auth.uid());
    CREATE POLICY "staff manage nutrition" ON public.nutrition_scores FOR ALL TO authenticated
      USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coach'))
      WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coach'));
  `);
  await db.exec(migration);
  return db;
}

for (const [table, column] of [
  ["member_progress", "score"],
  ["nutrition_scores", "consistency_pct"],
] as const) {
  test(`${table}: admins and coaches cannot insert, update, upsert or reassign scores to themselves`, async () => {
    const db = await fixture();
    try {
      for (const actor of [admin, coach]) {
        await db.exec(`RESET ROLE; DELETE FROM public.${table};
          INSERT INTO public.${table} VALUES ('${actor}', 20), ('${member}', 30);
          SET ROLE authenticated;`);
        await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [actor]);

        assert.equal((await db.query(`SELECT ${column} FROM public.${table} WHERE user_id = $1`, [actor])).rows.length, 1);
        assert.equal((await db.query(`UPDATE public.${table} SET ${column} = 100 WHERE user_id = $1 RETURNING user_id`, [actor])).rows.length, 0);
        assert.equal((await db.query(`DELETE FROM public.${table} WHERE user_id = $1 RETURNING user_id`, [actor])).rows.length, 0);
        await assert.rejects(db.query(`INSERT INTO public.${table} VALUES ($1, 100) ON CONFLICT (user_id) DO UPDATE SET ${column} = 100`, [actor]), /row-level security/);
        await assert.rejects(db.query(`UPDATE public.${table} SET user_id = $1 WHERE user_id = $2`, [actor, member]), /row-level security/);
        assert.deepEqual((await db.query(`SELECT ${column} FROM public.${table} WHERE user_id = $1`, [actor])).rows, [{ [column]: 20 }]);

        // Other-member updates and inserts remain allowed for both staff roles.
        assert.equal((await db.query(`UPDATE public.${table} SET ${column} = 40 WHERE user_id = $1 RETURNING ${column}`, [member])).rows.length, 1);
        await db.query(`DELETE FROM public.${table} WHERE user_id = $1`, [member]);
        await db.query(`INSERT INTO public.${table} VALUES ($1, 50)`, [member]);
        assert.deepEqual((await db.query(`SELECT ${column} FROM public.${table} WHERE user_id = $1`, [member])).rows, [{ [column]: 50 }]);

        await db.exec(`RESET ROLE; DELETE FROM public.${table} WHERE user_id = '${actor}'; SET ROLE authenticated;`);
        await assert.rejects(db.query(`INSERT INTO public.${table} VALUES ($1, 100)`, [actor]), /row-level security/);

        // The existing trusted automatic computation path can still write.
        await db.exec("RESET ROLE; SET ROLE service_role;");
        await db.query(`INSERT INTO public.${table} VALUES ($1, 25)`, [actor]);
        assert.deepEqual((await db.query(`SELECT ${column} FROM public.${table} WHERE user_id = $1`, [actor])).rows, [{ [column]: 25 }]);

        await db.exec("RESET ROLE; SET ROLE authenticated;");
        await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [member]);
        assert.equal((await db.query(`UPDATE public.${table} SET ${column} = 100 WHERE user_id = $1 RETURNING user_id`, [member])).rows.length, 0);
        assert.equal((await db.query(`SELECT ${column} FROM public.${table} WHERE user_id = $1`, [member])).rows.length, 1);
      }
    } finally {
      await db.close();
    }
  });
}