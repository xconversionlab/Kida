CREATE TABLE IF NOT EXISTS public.kida_account_portals (
 user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
 portal text NOT NULL CHECK(portal IN('customer','captain','operations')),
 created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.kida_account_portals(user_id,portal)
SELECT u.id,CASE
 WHEN EXISTS (SELECT 1 FROM public.kida_user_roles r WHERE r.user_id=u.id AND r.role='admin') THEN 'operations'
 WHEN EXISTS (SELECT 1 FROM public.kida_captain_applications a WHERE a.user_id=u.id)
 OR EXISTS(SELECT 1 FROM public.kida_user_roles r WHERE r.user_id=u.id AND r.role='captain') THEN 'captain'
 ELSE 'customer' END
FROM public."user" u ON CONFLICT(user_id) DO NOTHING;
CREATE INDEX IF NOT EXISTS kida_account_portals_portal_idx ON public.kida_account_portals(portal);
