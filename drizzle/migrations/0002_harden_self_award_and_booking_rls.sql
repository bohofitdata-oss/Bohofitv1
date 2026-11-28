-- 1. public.slot_bookings: block unauthenticated/member direct inserts and enforce slot capacity
REVOKE INSERT ON public.slot_bookings FROM anon;
DROP POLICY IF EXISTS "anyone can book" ON public.slot_bookings;
CREATE POLICY "staff create slot bookings"
  ON public.slot_bookings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'coach'::public.app_role)
  );

CREATE OR REPLACE FUNCTION public.guard_slot_booking_capacity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_capacity integer;
  v_locked boolean;
  v_active integer;
BEGIN
  IF NEW.primary_slot_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT capacity, is_locked
    INTO v_capacity, v_locked
    FROM public.slots
    WHERE id = NEW.primary_slot_id
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected slot does not exist';
  END IF;
  SELECT COUNT(*)::int
    INTO v_active
    FROM public.slot_bookings
    WHERE primary_slot_id = NEW.primary_slot_id
      AND status IN ('pending', 'paid');
  IF v_locked OR v_active >= LEAST(v_capacity, 3) THEN
    RAISE EXCEPTION 'Selected slot is full';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_slot_booking_capacity ON public.slot_bookings;
CREATE TRIGGER trg_guard_slot_booking_capacity
  BEFORE INSERT ON public.slot_bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_slot_booking_capacity();

-- 2. public.bookings: block direct public/member inserts so payment_status and status cannot be forged
-- Public booking flows use server-validated functions (submitTrialBooking / prepareGroupCheckout) via service_role.
REVOKE INSERT ON public.bookings FROM anon;
DROP POLICY IF EXISTS "anyone can create booking" ON public.bookings;
CREATE POLICY "staff create bookings"
  ON public.bookings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND length(COALESCE(name, '')) >= 1
    AND length(COALESCE(phone, '')) >= 6
    AND rules_accepted = true
    AND payment_status = 'pending'
    AND status = 'new'
  );

-- 3. public.gynec_consultations: members can only create pending consultation requests without report metadata
DROP POLICY IF EXISTS "user creates own consultation" ON public.gynec_consultations;
CREATE POLICY "user creates own consultation"
  ON public.gynec_consultations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'pending'::public.consultation_status
    AND report_path IS NULL
    AND report_filename IS NULL
    AND report_uploaded_at IS NULL
  );

-- 4. public.profiles: prevent users (and staff for themselves) from changing current_level / level_started_at
CREATE OR REPLACE FUNCTION public.my_profile_level()
RETURNS public.rebel_level
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT current_level FROM public.profiles WHERE id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.my_profile_level() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.my_profile_level() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.guard_profile_level()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.current_level IS DISTINCT FROM 'foundation'::public.rebel_level THEN
      RAISE EXCEPTION 'Only staff can assign a training level';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (NEW.current_level IS DISTINCT FROM OLD.current_level OR NEW.level_started_at IS DISTINCT FROM OLD.level_started_at)
       AND (OLD.id = auth.uid() OR NOT (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))) THEN
      RAISE EXCEPTION 'Only staff can change another member''s training level';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS a_guard_profile_level ON public.profiles;
CREATE TRIGGER a_guard_profile_level
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_level();

DROP POLICY IF EXISTS "users insert own profile" ON public.profiles;
CREATE POLICY "users insert own profile"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND (
      current_level = 'foundation'::public.rebel_level
      OR (age IS NOT NULL AND age >= 50 AND current_level = 'fifty_plus'::public.rebel_level)
    )
  );

DROP POLICY IF EXISTS "users update own profile" ON public.profiles;
CREATE POLICY "users update own profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND (
      current_level = public.my_profile_level()
      OR (age IS NOT NULL AND age >= 50 AND current_level = 'fifty_plus'::public.rebel_level)
    )
  );

DROP POLICY IF EXISTS "staff update member profiles" ON public.profiles;
CREATE POLICY "staff update member profiles"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND id <> auth.uid()
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND id <> auth.uid()
  );

-- 5 & 6. public.progress_logs: members may only insert/update self weight logs with attended = false;
-- only staff may record attended = true, and only for other members.
DROP POLICY IF EXISTS "users insert own logs" ON public.progress_logs;
CREATE POLICY "users insert own logs"
  ON public.progress_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND attended = false
  );

DROP POLICY IF EXISTS "users update own logs" ON public.progress_logs;
CREATE POLICY "users update own logs"
  ON public.progress_logs
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND attended = false
  )
  WITH CHECK (
    auth.uid() = user_id
    AND attended = false
  );

DROP POLICY IF EXISTS "staff insert member attendance" ON public.progress_logs;
CREATE POLICY "staff insert member attendance"
  ON public.progress_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  );

DROP POLICY IF EXISTS "staff update member attendance" ON public.progress_logs;
CREATE POLICY "staff update member attendance"
  ON public.progress_logs
  FOR UPDATE
  TO authenticated
  USING (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  );

-- 7 & 8. public.longevity_members: members cannot self-enroll or alter session/package progress;
-- staff cannot create or edit their own 50+ record.
CREATE OR REPLACE FUNCTION public.my_longevity_progress_unchanged(
  _id uuid,
  _user_id uuid,
  _first_name text,
  _program_name text,
  _sessions_total integer,
  _sessions_completed integer,
  _next_session_at timestamptz,
  _package_size integer,
  _package_status public.package_status_kind
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.longevity_members m
    WHERE m.id = _id
      AND m.user_id = auth.uid()
      AND m.user_id = _user_id
      AND m.first_name IS NOT DISTINCT FROM _first_name
      AND m.program_name IS NOT DISTINCT FROM _program_name
      AND m.sessions_total IS NOT DISTINCT FROM _sessions_total
      AND m.sessions_completed IS NOT DISTINCT FROM _sessions_completed
      AND m.next_session_at IS NOT DISTINCT FROM _next_session_at
      AND m.package_size IS NOT DISTINCT FROM _package_size
      AND m.package_status IS NOT DISTINCT FROM _package_status
  );
$$;

REVOKE ALL ON FUNCTION public.my_longevity_progress_unchanged(uuid, uuid, text, text, integer, integer, timestamptz, integer, public.package_status_kind) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.my_longevity_progress_unchanged(uuid, uuid, text, text, integer, integer, timestamptz, integer, public.package_status_kind) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.guard_longevity_member_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF OLD.user_id = auth.uid() THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.first_name IS DISTINCT FROM OLD.first_name
       OR NEW.program_name IS DISTINCT FROM OLD.program_name
       OR NEW.sessions_total IS DISTINCT FROM OLD.sessions_total
       OR NEW.sessions_completed IS DISTINCT FROM OLD.sessions_completed
       OR NEW.next_session_at IS DISTINCT FROM OLD.next_session_at
       OR NEW.package_size IS DISTINCT FROM OLD.package_size
       OR NEW.package_status IS DISTINCT FROM OLD.package_status THEN
      RAISE EXCEPTION 'Only family sharing details can be updated on your own 50+ record';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_longevity_member_update ON public.longevity_members;
CREATE TRIGGER trg_guard_longevity_member_update
  BEFORE UPDATE ON public.longevity_members
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_longevity_member_update();

DROP POLICY IF EXISTS "members insert own 50+ row" ON public.longevity_members;
DROP POLICY IF EXISTS "members update own 50+ row" ON public.longevity_members;
CREATE POLICY "members update own 50+ row"
  ON public.longevity_members
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND public.my_longevity_progress_unchanged(
      id, user_id, first_name, program_name,
      sessions_total, sessions_completed, next_session_at,
      package_size, package_status
    )
  );

DROP POLICY IF EXISTS "staff manage 50+ rows" ON public.longevity_members;
CREATE POLICY "staff read 50+ rows"
  ON public.longevity_members
  FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'coach'::public.app_role)
  );

CREATE POLICY "staff insert 50+ rows"
  ON public.longevity_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  );

CREATE POLICY "staff update 50+ rows"
  ON public.longevity_members
  FOR UPDATE
  TO authenticated
  USING (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  );

CREATE POLICY "staff delete 50+ rows"
  ON public.longevity_members
  FOR DELETE
  TO authenticated
  USING (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  );

-- 9. public.memberships: prevent coaches and admins from inserting or modifying their own membership
DROP POLICY IF EXISTS "Staff insert memberships" ON public.memberships;
CREATE POLICY "Staff insert memberships"
  ON public.memberships
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  );

DROP POLICY IF EXISTS "Staff update memberships" ON public.memberships;
CREATE POLICY "Staff update memberships"
  ON public.memberships
  FOR UPDATE
  TO authenticated
  USING (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  );

-- 10. public.session_logs: prevent coaches and admins from logging sessions for themselves
DROP POLICY IF EXISTS "staff insert session log" ON public.session_logs;
CREATE POLICY "staff insert session log"
  ON public.session_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND person_id <> auth.uid()
  );

DROP POLICY IF EXISTS "staff update session log" ON public.session_logs;
CREATE POLICY "staff update session log"
  ON public.session_logs
  FOR UPDATE
  TO authenticated
  USING (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND person_id <> auth.uid()
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND person_id <> auth.uid()
  );

DROP POLICY IF EXISTS "staff delete session log" ON public.session_logs;
CREATE POLICY "staff delete session log"
  ON public.session_logs
  FOR DELETE
  TO authenticated
  USING (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND person_id <> auth.uid()
  );

CREATE OR REPLACE FUNCTION public.bump_longevity_sessions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  m public.longevity_members%ROWTYPE;
BEGIN
  IF NEW.attended IS NOT TRUE THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL AND NEW.person_id = auth.uid() AND current_setting('role', true) <> 'service_role' THEN
    RAISE EXCEPTION 'Staff cannot record attended sessions for themselves';
  END IF;
  SELECT * INTO m FROM public.longevity_members WHERE user_id = NEW.person_id LIMIT 1;
  IF NOT FOUND THEN RETURN NEW; END IF;
  UPDATE public.longevity_members
    SET sessions_completed = COALESCE(sessions_completed, 0) + 1,
        package_status = CASE
          WHEN COALESCE(sessions_completed, 0) + 1 >= COALESCE(package_size, 36) AND package_status = 'active'
          THEN 'completed'::public.package_status_kind
          ELSE package_status
        END
    WHERE id = m.id;
  RETURN NEW;
END;
$$;

-- 11. public.member_milestones: prevent admins (as well as coaches) from awarding milestones to themselves
DROP POLICY IF EXISTS "staff award milestones" ON public.member_milestones;
CREATE POLICY "staff award milestones"
  ON public.member_milestones
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'coach'::public.app_role))
    AND user_id <> auth.uid()
  );
