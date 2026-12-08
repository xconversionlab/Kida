# Kida Operations new account registration

1. Navigate to /operations.
2. Choose **Create an account**; supply name, email and a strong unique password.
3. Verify the email using Better Auth + Resend, if delivery is configured and the destination email is permitted by Resend.
4. The new account can sign in but has no Operations privileges.
5. A current Operations admin signs in, opens **Operations staff accounts**, and grants administrator access to the new verified email.
6. The staff member signs out and signs in again; all Operations API reads and writes still check `public.kida_user_roles` on the server.

No public signup can grant itself admin access. The first admin requires a trusted database-owner grant as documented in OPERATIONS_DASHBOARD.md.

Existing accounts were **not deleted**: deleting Kida Better Auth users affects linked Captain applications, roles, logs and other records. Any destructive reset requires an explicit, scoped decision and preservation of required audit information.
