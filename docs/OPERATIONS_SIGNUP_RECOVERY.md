# Operations signup recovery — December 8, 2026

## Root cause verified
- Better Auth successfully created an Operations user, but Resend rejected the automatic sign-up verification email with HTTP 403.
- Re-registering the same address therefore showed "email already exists" even though the first account had been saved.
- The Kida preview uses a Resend sender not verified for arbitrary external recipients. A Vercel URL does not grant email-sending DNS ownership.
- This is not a reason to delete or overwrite a person's account. A successful login can still fail to access Operations until an authorized administrator role is granted.

## Correction
- Do not attempt background verification email during signup until a verified sending domain exists.
- On successful signup, navigate to the selected portal using the new session.
- On duplicate registration, switch to Sign in and explain that the existing password must be used.
- On missing Operations role, say "access pending" and offer sign out, without creating an admin automatically.

## Completion gates
1. Test registration with a fresh, unique email and sign-in with the created password.
2. Verify the database account is scoped to Operations.
3. Obtain explicit confirmation of the intended first Operations administrator identity; bootstrap it securely as database owner, without granting roles to arbitrary signup users.
4. Verify Resend domain, deliver verification and password-reset email. Until then, password reset to arbitrary external inboxes is blocked.
5. Test login, staff approval, Captain approval and Customer → Captain → Operations booking with authorized roles.

**Warning:** Do not delete a working account to resolve a missing Resend email or forgotten password. Do not mark the dashboard accessible until admin role and email ownership are verified.
