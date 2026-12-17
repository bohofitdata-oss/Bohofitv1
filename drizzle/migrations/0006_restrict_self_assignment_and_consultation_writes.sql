-- Training levels are assigned by staff, not derived from a member-editable age.
DROP TRIGGER IF EXISTS trg_profiles_fifty_plus ON public.profiles;

DROP POLICY IF EXISTS "users insert own profile" ON public.profiles;
CREATE POLICY "users insert own profile"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    id = (select auth.uid())
    AND current_level = 'foundation'::public.rebel_level
  );

DROP POLICY IF EXISTS "users update own profile" ON public.profiles;
CREATE POLICY "users update own profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (
    id = (select auth.uid())
    AND current_level = (select public.my_profile_level())
  );

-- Staff can manage other members' subscriptions, never their own.
DROP POLICY IF EXISTS "staff manage subs" ON public.subscriptions;
CREATE POLICY "staff insert subs"
  ON public.subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      OR (select public.has_role((select auth.uid()), 'coach'::public.app_role))
    )
    AND user_id <> (select auth.uid())
  );

CREATE POLICY "staff update subs"
  ON public.subscriptions
  FOR UPDATE
  TO authenticated
  USING (
    (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      OR (select public.has_role((select auth.uid()), 'coach'::public.app_role))
    )
    AND user_id <> (select auth.uid())
  )
  WITH CHECK (
    (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      OR (select public.has_role((select auth.uid()), 'coach'::public.app_role))
    )
    AND user_id <> (select auth.uid())
  );

CREATE POLICY "staff delete subs"
  ON public.subscriptions
  FOR DELETE
  TO authenticated
  USING (
    (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      OR (select public.has_role((select auth.uid()), 'coach'::public.app_role))
    )
    AND user_id <> (select auth.uid())
  );

-- Consultation requests only enter through the validated server function.
REVOKE INSERT ON public.consultations FROM anon, authenticated;
DROP POLICY IF EXISTS "Anyone can request a consultation" ON public.consultations;
