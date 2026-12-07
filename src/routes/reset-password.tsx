import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth/client";

export const Route = createFileRoute("/reset-password")({ component: ResetPassword });

function ResetPassword() {
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const url = new URL(window.location.href);
    setToken(url.searchParams.get("token"));
    if (url.searchParams.has("error")) setError("This password reset link is invalid or expired. Request a new link.");
    // Do not retain the reset token in URL history or referral headers.
    window.history.replaceState({}, "", "/reset-password");
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return setError("Missing reset token. Request a new link.");
    if (password.length < 8 || password !== confirm) return setError("Use at least 8 characters and matching passwords.");
    setBusy(true);
    setError("");
    try {
      const response = await authClient.resetPassword({ newPassword: password, token });
      if (response.error) throw new Error(response.error.message || "Password reset failed.");
      setToken(null);
      setPassword("");
      setConfirm("");
      setMessage("Your password was updated. Return to Kida and sign in with the new password.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Reset link is invalid or expired.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="grid min-h-dvh place-items-center bg-[#f6f5f0] px-4">
      <section className="w-full max-w-md rounded-3xl bg-white p-6 shadow-sm">
        <p className="text-sm font-black uppercase tracking-widest">KIDA</p>
        <h1 className="mt-3 text-2xl font-black">Reset password</h1>
        {error ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
        {message ? <p role="status" className="mt-4 rounded-xl bg-green-50 p-3 text-sm text-green-800">{message}</p> : null}
        {token ? <form onSubmit={submit} className="mt-5 grid gap-3">
          <label className="grid gap-1 text-sm font-semibold">New password
            <input className="rounded-xl border p-3" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">Confirm new password
            <input className="rounded-xl border p-3" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={e => setConfirm(e.target.value)} />
          </label>
          <button className="rounded-xl bg-[#f5c518] p-3 font-bold" type="submit" disabled={busy}>{busy ? "Updating…" : "Reset password"}</button>
        </form> : null}
        <a href="/" className="mt-5 inline-block text-sm font-semibold underline">Return to Kida sign in</a>
      </section>
    </main>
  );
}
