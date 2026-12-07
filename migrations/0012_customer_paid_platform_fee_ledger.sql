-- Client clarification 2026-12-07:
-- Captain keeps 100% of the quoted vehicle rate; customer pays an EXTRA ₹1/km.
-- Platform fees collected by Captains are a debt to Kida, never a driver-earnings deduction.
-- Amounts here are provisional until distance/payment verification is production-integrated.

CREATE TABLE IF NOT EXISTS public.kida_captain_platform_fees (
  booking_id uuid PRIMARY KEY REFERENCES public.kida_bookings (id) ON DELETE RESTRICT,
  captain_user_id text NOT NULL REFERENCES public.kida_captain_wallets (captain_user_id) ON DELETE RESTRICT,
  quoted_distance_km numeric(8,2) NOT NULL CHECK (quoted_distance_km > 0 AND quoted_distance_km <= 2000),
  fee_paise bigint NOT NULL CHECK (fee_paise > 0),
  distance_verified boolean NOT NULL DEFAULT false,
  settlement_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS kida_captain_platform_fees_outstanding_idx
  ON public.kida_captain_platform_fees (captain_user_id, created_at)
  WHERE settlement_id IS NULL;

CREATE TABLE IF NOT EXISTS public.kida_captain_fee_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  captain_user_id text NOT NULL REFERENCES public.kida_captain_wallets (captain_user_id) ON DELETE RESTRICT,
  recorded_by text NOT NULL REFERENCES public."user" ("id") ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  external_payment_reference text NOT NULL UNIQUE CHECK (char_length(external_payment_reference) BETWEEN 5 AND 160),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kida_captain_platform_fees
  ADD CONSTRAINT kida_captain_platform_fees_settlement_fk
  FOREIGN KEY (settlement_id) REFERENCES public.kida_captain_fee_settlements (id);

CREATE OR REPLACE FUNCTION public.kida_captain_platform_outstanding_paise(p_captain_user_id text)
RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT coalesce(sum(fee_paise), 0)::bigint
  FROM public.kida_captain_platform_fees
  WHERE captain_user_id = p_captain_user_id AND settlement_id IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.kida_captain_can_accept_rides(p_captain_user_id text)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce((
    SELECT
      w.is_suspended = false
      AND public.kida_captain_platform_outstanding_paise(p_captain_user_id) < 10000
      AND c.approval_status = 'approved'
      AND EXISTS (SELECT 1 FROM public.kida_user_roles r
                  WHERE r.user_id = p_captain_user_id AND r.role = 'captain')
    FROM public.kida_captain_wallets w
    JOIN public.kida_captain_profiles c ON c.captain_user_id = w.captain_user_id
    WHERE w.captain_user_id = p_captain_user_id
  ), false);
$$;

COMMENT ON TABLE public.kida_captain_platform_fees IS
  '₹1/km fees charged ON TOP of the vehicle fare to the customer, carried by Captain as company fee payable until externally verified settlement. Initial distance is from non-authoritative customer quote; distance_verified=false.';
COMMENT ON TABLE public.kida_captain_fee_settlements IS
  'Operations-recorded manual settlements. Enter a verified unique external payment reference. No payment gateway collection occurs here.';
