CREATE TABLE IF NOT EXISTS public.kida_captain_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  captain_user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('profile_photo','driving_licence_front','driving_licence_back','vehicle_rc','commercial_permit','insurance','fitness','puc')),
  filename text NOT NULL CHECK(length(filename)<=180),
  content_type text NOT NULL CHECK(content_type IN ('image/jpeg','image/png','image/webp','application/pdf')),
  content_bytes bytea NOT NULL CHECK(octet_length(content_bytes) BETWEEN 64 AND 2500000),
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(captain_user_id,kind)
);
CREATE INDEX IF NOT EXISTS kida_captain_documents_owner_idx ON public.kida_captain_documents(captain_user_id);
COMMENT ON TABLE public.kida_captain_documents IS 'Private applicant evidence. Access only via authenticated Captain or operations-admin server functions. Retain and delete per approved privacy policy.';
