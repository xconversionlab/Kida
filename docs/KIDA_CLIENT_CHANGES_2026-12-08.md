# Kida client requirements — 8 December 2026
- No sixth-ride free offer anywhere; automatic reward is disabled in booking validation.
- No customer promotional discounts, coupon redemption, cash credit or referral incentive.
- No ₹200 Captain daily completion bonus.
- Customer pays an EXTRA ₹1/km company fee on top of vehicle fare.
- Captain receives 100% of contracted vehicle fare, without deduction. Captain app should emphasize this offer, and not present the customer-facing platform fee as a bonus.
- If a Captain collects the customer platform fee, the fee is added to the Captain company ledger, with ₹100 outstanding limit and Operations-verified settlement.
- E-bike taxi appears with a yellow commercial registration plate (reference illustration; regulatory plate and vehicle eligibility must be verified before live operations).
- Forgot Password in both apps calls Better Auth secure token flow. Live delivery requires RESEND_API_KEY and KIDA_RESET_EMAIL_FROM in deployed Vercel environment.
- Live Customer → Captain → Operations test must use two authenticated accounts, an approved Captain and a live booking in the same production-equivalent backend; no simulated pass is acceptable.
