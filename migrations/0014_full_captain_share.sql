-- Client clarification on 2026-12-07: the driver receives the FULL
-- contracted vehicle/km fare. Kida charges the CUSTOMER an extra ₹1/km.
-- Never take a percentage of the Captain's fare.
-- The customer-paid platform fee is tracked separately in
-- kida_captain_platform_fees (0012_customer_paid_platform_fee_ledger.sql).

UPDATE public.kida_platform_settings
   SET platform_commission_percent = 0,
       captain_share_percent = 100,
       updated_at = now()
 WHERE id = 1;

COMMENT ON COLUMN public.kida_platform_settings.platform_commission_percent IS
  'Legacy split setting fixed at 0%; Kida does not deduct commission from the Captain contracted fare. Customer-paid ₹1/km is tracked separately.';
COMMENT ON COLUMN public.kida_platform_settings.captain_share_percent IS
  'Captain receives 100% of the contracted vehicle fare; promotional discounts are funded by Kida.';
