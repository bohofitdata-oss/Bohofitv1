-- Apply the same no-self-write rule to both staff roles.
-- Existing SELECT policies preserve own-row reads and staff visibility.
ALTER POLICY "staff write progress" ON public.member_progress
  USING (
    user_id <> auth.uid()
    AND (public.has_role(auth.uid(), 'admin'::public.app_role)
         OR public.has_role(auth.uid(), 'coach'::public.app_role))
  )
  WITH CHECK (
    user_id <> auth.uid()
    AND (public.has_role(auth.uid(), 'admin'::public.app_role)
         OR public.has_role(auth.uid(), 'coach'::public.app_role))
  );

ALTER POLICY "staff manage nutrition" ON public.nutrition_scores
  USING (
    user_id <> auth.uid()
    AND (public.has_role(auth.uid(), 'admin'::public.app_role)
         OR public.has_role(auth.uid(), 'coach'::public.app_role))
  )
  WITH CHECK (
    user_id <> auth.uid()
    AND (public.has_role(auth.uid(), 'admin'::public.app_role)
         OR public.has_role(auth.uid(), 'coach'::public.app_role))
  );