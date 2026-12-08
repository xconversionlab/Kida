import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth/client";
import { claimKidaPortal, type KidaPortal } from "@/lib/kida/account-portals-server";

type EmailPasswordFormProps = {
  callbackURL?: string;
};

export function EmailPasswordForm({
  callbackURL = "/",
}: EmailPasswordFormProps) {
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "forgot">("sign-in");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (mode === "forgot") {
        const result = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: `${window.location.origin}/reset-password` });
        if (result.error) throw new Error(result.error.message || "Unable to request password reset.");
        setNotice("If your account is eligible for email recovery, check your inbox. Resend test-mode cannot deliver to arbitrary email addresses until a verified sending domain is configured.");
        return;
      }
      const normalizedEmail=email.trim().toLowerCase();
      const result =
        mode === "sign-in"
          ? await authClient.signIn.email({ email:normalizedEmail, password, callbackURL })
          : await authClient.signUp.email({
              name: name.trim(),
              email:normalizedEmail,
              password,
              callbackURL,
            });

      if (result.error) {
        const message = result.error.message || "Authentication failed.";
        if (mode === "sign-up" && /already|exist|duplicate|unique/i.test(message)) {
          setMode("sign-in");
          setNotice("This email already has a Kida account. Your earlier registration may have succeeded. Sign in using the password you created; do not register again.");
          setPassword("");
          return;
        }
        throw new Error(message);
      }

      // Android WebView must persist the host-only secure session cookie.
      // A successful sign-in HTTP response alone does not prove that the
      // subsequent authenticated Captain API calls will work.
      let sessionUserId: string | null = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const response = await fetch("/api/auth/get-session", {
          method: "GET", credentials: "same-origin", cache: "no-store",
        });
        if (response.ok) {
          const body: unknown = await response.json().catch(() => null);
          if (body && typeof body === "object" && "user" in body) {
            const account = (body as { user?: { id?: string } }).user;
            sessionUserId = typeof account?.id === "string" ? account.id : null;
          }
        }
        if (sessionUserId) break;
        if (attempt < 2) await new Promise<void>(resolve => setTimeout(resolve, 300));
      }
      if (!sessionUserId) {
        setMode("sign-in");
        setPassword("");
        throw new Error("Your account request was accepted, but this device did not retain its secure login session. Update Android System WebView and Chrome, reopen Kida Captain and sign in. Your account was not deleted.");
      }
      const portal: KidaPortal =
        callbackURL.startsWith("/captain") ? "captain" :
        callbackURL.startsWith("/operations") ? "operations" : "customer";
      try {
        await claimKidaPortal({ data: { portal } });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Unable to check Kida account access.";
        if (/different email|wrong kida app|belongs to|reserved for/i.test(message.toLowerCase())) {
          await authClient.signOut().catch(() => undefined);
          setMode("sign-in");
          setPassword("");
          throw new Error("This email is already assigned to another Kida application. Sign in with a dedicated " + portal + " email, or create a new account for " + portal + ". Do not delete your existing account.");
        }
        throw new Error("Your login succeeded but Kida could not confirm " + portal + " permissions. Check your internet connection and retry. " + message);
      }
      window.location.assign(callbackURL);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to complete your Kida account request.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5">
      <form onSubmit={submit} className="grid gap-3">
        {mode === "forgot" ? <p className="text-sm text-neutral-600">Enter your account email and we’ll send a secure password reset link.</p> : null}
        {mode === "sign-up" ? (
          <label className="grid gap-1.5 text-sm font-semibold text-neutral-700">
            Full name
            <input
              autoComplete="name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-12 rounded-xl border border-neutral-200 bg-white px-3 text-base font-normal text-neutral-950 outline-none focus:border-neutral-500 focus:ring-2 focus:ring-yellow-300"
              placeholder="Your full name"
            />
          </label>
        ) : null}

        <label className="grid gap-1.5 text-sm font-semibold text-neutral-700">
          Email address
          <input
            autoComplete="email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-12 rounded-xl border border-neutral-200 bg-white px-3 text-base font-normal text-neutral-950 outline-none focus:border-neutral-500 focus:ring-2 focus:ring-yellow-300"
            placeholder="you@example.com"
          />
        </label>

        {mode !== "forgot" ? <label className="grid gap-1.5 text-sm font-semibold text-neutral-700">
          Password
          <input
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            type="password"
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-12 rounded-xl border border-neutral-200 bg-white px-3 text-base font-normal text-neutral-950 outline-none focus:border-neutral-500 focus:ring-2 focus:ring-yellow-300"
            placeholder="At least 8 characters"
          />
        </label> : null}

        {notice ? <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{notice}</p> : null}
        {error ? (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="mt-1 min-h-12 rounded-xl bg-neutral-950 px-4 py-3 text-sm font-bold text-white transition hover:bg-neutral-800 disabled:cursor-wait disabled:opacity-50"
        >
          {busy
            ? "Please wait…"
            : mode === "sign-in"
              ? "Sign in"
              : mode === "forgot" ? "Send reset link" : "Create Kida account"}
        </button>
      </form>

      {mode === "sign-in" ? <p className="mt-3 text-center"><button type="button" onClick={() => { setMode("forgot"); setError(""); setNotice(""); }} className="text-sm font-semibold underline">Forgot password?</button></p> : null}
      {mode === "forgot" ? <p className="mt-3 text-center"><button type="button" onClick={() => { setMode("sign-in"); setError(""); setNotice(""); }} className="text-sm font-semibold underline">Back to sign in</button></p> : null}
      {mode !== "forgot" ? <p className="mt-4 text-center text-sm text-neutral-600">
        {mode === "sign-in" ? "New to Kida?" : "Already have an account?"}{" "}
        <button
          type="button"
          onClick={() => {
            setMode(mode === "sign-in" ? "sign-up" : "sign-in");
            setError("");
            setNotice("");
          }}
          className="font-semibold text-neutral-950 underline underline-offset-4"
        >
          {mode === "sign-in" ? "Create an account" : "Sign in instead"}
        </button>
      </p> : null}
      <p className="mt-3 text-xs leading-5 text-neutral-500">
        Customer, Captain and Operations require separate email accounts. Use one dedicated email for this app.
      </p>
    </div>
  );
}
