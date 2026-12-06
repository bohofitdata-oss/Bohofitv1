-- 1. Additive checkout authorization and creator tracking fields on public.bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS checkout_token_hash text,
  ADD COLUMN IF NOT EXISTS checkout_expires_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS razorpay_order_id text;

CREATE OR REPLACE FUNCTION public.mark_booking_paid(_booking_id uuid, _razorpay_payment_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.bookings
    SET payment_status = 'paid',
        status = 'confirmed',
        checkout_token_hash = NULL,
        checkout_expires_at = NULL
    WHERE id = _booking_id;
END;
$function$;

-- 2. Enforce open-slot visibility inside public slot availability functions
CREATE OR REPLACE FUNCTION public.program_slot_availability(_program slot_program)
 RETURNS TABLE(slot_id uuid, start_time time without time zone, capacity integer, booked integer, remaining integer, is_locked boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    s.id,
    s.start_time,
    s.capacity,
    COALESCE(b.cnt, 0)::int,
    GREATEST(s.capacity - COALESCE(b.cnt, 0), 0)::int,
    s.is_locked OR COALESCE(b.cnt, 0) >= s.capacity
  FROM public.slots s
  LEFT JOIN (
    SELECT primary_slot_id, COUNT(*)::int AS cnt
    FROM public.slot_bookings
    WHERE status IN ('pending','paid')
    GROUP BY primary_slot_id
  ) b ON b.primary_slot_id = s.id
  WHERE s.program = _program
    AND (
      s.is_locked = false
      OR current_setting('role', true) = 'service_role'
      OR (
        auth.uid() IS NOT NULL
        AND (
          public.has_role(auth.uid(), 'admin'::public.app_role)
          OR public.has_role(auth.uid(), 'coach'::public.app_role)
        )
      )
    )
  ORDER BY s.start_time;
$function$;

CREATE OR REPLACE FUNCTION public.slot_availability(_slot_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  s public.slots%ROWTYPE;
  active_count integer;
BEGIN
  SELECT * INTO s
  FROM public.slots
  WHERE id = _slot_id
    AND (
      is_locked = false
      OR current_setting('role', true) = 'service_role'
      OR (
        auth.uid() IS NOT NULL
        AND (
          public.has_role(auth.uid(), 'admin'::public.app_role)
          OR public.has_role(auth.uid(), 'coach'::public.app_role)
        )
      )
    );
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT COUNT(*) INTO active_count
  FROM public.slot_bookings
  WHERE primary_slot_id = _slot_id AND status IN ('pending','paid');

  RETURN jsonb_build_object(
    'slot_id', s.id,
    'program', s.program,
    'start_time', s.start_time,
    'capacity', s.capacity,
    'booked', active_count,
    'remaining', GREATEST(s.capacity - active_count, 0),
    'is_locked', s.is_locked OR active_count >= s.capacity
  );
END;
$function$;

-- 3. Restrict milestone_definitions guide to staff and active, unexpired members/subscribers
ALTER POLICY "enrolled members and staff read milestones"
  ON public.milestone_definitions
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'coach'::public.app_role)
    OR EXISTS (
      SELECT 1
      FROM public.member_milestones mm
      WHERE mm.milestone_id = milestone_definitions.id
        AND mm.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.memberships m
      WHERE m.user_id = auth.uid()
        AND m.status = 'active'
        AND m.end_date >= CURRENT_DATE
    )
    OR EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.user_id = auth.uid()
        AND s.status = 'active'
        AND (s.end_date IS NULL OR s.end_date >= CURRENT_DATE)
    )
  );

-- 4. Helper to detect whether a booking or slot booking belongs to the calling user
CREATE OR REPLACE FUNCTION public.is_own_booking(_created_by uuid, _email text, _phone text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT auth.uid() IS NOT NULL AND (
    (_created_by IS NOT NULL AND _created_by = auth.uid())
    OR (
      _email IS NOT NULL
      AND btrim(_email) <> ''
      AND lower(btrim(_email)) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    )
    OR (
      _phone IS NOT NULL
      AND regexp_replace(_phone, '\D', '', 'g') <> ''
      AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.phone IS NOT NULL
          AND regexp_replace(p.phone, '\D', '', 'g') <> ''
          AND regexp_replace(p.phone, '\D', '', 'g') = regexp_replace(_phone, '\D', '', 'g')
      )
    )
  );
$function$;

REVOKE EXECUTE ON FUNCTION public.is_own_booking(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_own_booking(uuid, text, text) TO authenticated, service_role;

-- 5. Prevent coaches and admins from reserving class seats for themselves in public.slot_bookings
ALTER POLICY "staff create slot bookings"
  ON public.slot_bookings
  WITH CHECK (
    (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'coach'::public.app_role)
    )
    AND user_id IS NOT NULL
    AND user_id <> auth.uid()
    AND NOT public.is_own_booking(user_id, email, phone)
    AND status IN ('pending'::public.booking_status, 'consult_requested'::public.booking_status)
  );

ALTER POLICY "staff update bookings"
  ON public.slot_bookings
  USING (
    (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'coach'::public.app_role)
    )
    AND (user_id IS NULL OR user_id <> auth.uid())
    AND NOT public.is_own_booking(user_id, email, phone)
  )
  WITH CHECK (
    (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'coach'::public.app_role)
    )
    AND (user_id IS NULL OR user_id <> auth.uid())
    AND NOT public.is_own_booking(user_id, email, phone)
  );

-- 6. Prevent coaches from marking bookings paid and prevent staff from marking their own bookings paid
ALTER POLICY "staff create bookings"
  ON public.bookings
  WITH CHECK (
    (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'coach'::public.app_role)
    )
    AND length(COALESCE(name, '')) >= 1
    AND length(COALESCE(phone, '')) >= 6
    AND rules_accepted = true
    AND payment_status = 'pending'
    AND status = 'new'
    AND checkout_token_hash IS NULL
    AND checkout_expires_at IS NULL
    AND razorpay_order_id IS NULL
    AND (created_by IS NULL OR created_by = auth.uid())
    AND NOT public.is_own_booking(NULL, email, phone)
  );

ALTER POLICY "staff update bookings"
  ON public.bookings
  USING (
    (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'coach'::public.app_role)
    )
    AND NOT public.is_own_booking(created_by, email, phone)
  )
  WITH CHECK (
    (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'coach'::public.app_role)
    )
    AND NOT public.is_own_booking(created_by, email, phone)
  );

CREATE OR REPLACE FUNCTION public.guard_booking_writes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.checkout_token_hash IS DISTINCT FROM OLD.checkout_token_hash
       OR NEW.checkout_expires_at IS DISTINCT FROM OLD.checkout_expires_at
       OR NEW.razorpay_order_id IS DISTINCT FROM OLD.razorpay_order_id THEN
      RAISE EXCEPTION 'Protected booking metadata cannot be modified directly';
    END IF;

    IF public.is_own_booking(OLD.created_by, OLD.email, OLD.phone)
       OR public.is_own_booking(NEW.created_by, NEW.email, NEW.phone) THEN
      RAISE EXCEPTION 'Staff cannot update their own booking';
    END IF;

    IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
      IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
        RAISE EXCEPTION 'Only administrators or verified checkout can change payment status';
      END IF;
      IF NEW.status = 'confirmed'
         AND OLD.status IS DISTINCT FROM 'confirmed'
         AND OLD.is_trial IS NOT TRUE
         AND OLD.payment_status <> 'paid' THEN
        RAISE EXCEPTION 'Only administrators or verified checkout can confirm unpaid bookings';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_booking_writes ON public.bookings;
CREATE TRIGGER trg_guard_booking_writes
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_booking_writes();