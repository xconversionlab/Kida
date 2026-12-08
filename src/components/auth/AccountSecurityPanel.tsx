import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export function AccountSecurityPanel() {
  const { user } = useCurrentUserState();
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [busy, setBusy] = useState<"password"|"email"|"verify"|null>(null);
  const [notice,setNotice] = useState("");
  const [error,setError] = useState("");

  async function changePassword(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");setNotice("");
    if(newPass !== confirmPass || newPass.length < 8) return setError("New passwords must match and have at least 8 characters.");
    setBusy("password");
    try {
      const result = await authClient.changePassword({ currentPassword:oldPass,newPassword:newPass,revokeOtherSessions:true });
      if(result.error) throw new Error(result.error.message || "Could not change password.");
      setOldPass("");setNewPass("");setConfirmPass("");
      setNotice("Password updated. Other signed-in sessions were revoked. A security email will be sent when Resend is configured.");
    } catch(e) {setError(e instanceof Error?e.message:"Password change failed.");}
    finally {setBusy(null);}
  }
  async function verify() {
    if(!user?.email)return;
    setBusy("verify");setError("");setNotice("");
    try{
      const result=await authClient.sendVerificationEmail({email:user.email,callbackURL:window.location.origin+"/"});
      if(result.error)throw new Error(result.error.message || "Unable to send verification.");
      setNotice("Verification requested. Check your inbox and spam folder.");
    }catch(e){setError(e instanceof Error?e.message:"Verification failed.");}
    finally{setBusy(null);}
  }
  async function changeEmail(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy("email");setError("");setNotice("");
    try{
      const result=await authClient.changeEmail({newEmail:newEmail.trim(),callbackURL:window.location.origin+"/"});
      if(result.error)throw new Error(result.error.message || "Email change could not be requested.");
      setNewEmail("");
      setNotice("Email change requested. Check the existing email inbox for an approval link, then confirm the new address.");
    }catch(e){setError(e instanceof Error?e.message:"Email change failed.");}
    finally{setBusy(null);}
  }
  if (!user) return null;
  const field="w-full rounded-xl border border-neutral-200 bg-white px-3 py-3 text-sm text-neutral-950";
  return <section className="mt-5 space-y-5 rounded-2xl border border-neutral-200 bg-white p-4 text-neutral-900">
    <div><h2 className="text-lg font-bold">Account security & email</h2><p className="mt-1 break-all text-sm">{user.email}</p>
    <p className="mt-1 text-xs">{user.emailVerified ? "Email verified" : "Email not verified"}</p></div>
    {!user.emailVerified ? <button type="button" className="rounded-xl border border-neutral-200 px-3 py-2 text-sm font-semibold" disabled={busy!==null} onClick={()=>void verify()}>{busy==="verify"?"Requesting…":"Send verification email"}</button>:null}
    <form onSubmit={changePassword} className="space-y-2">
      <h3 className="font-semibold">Change password</h3>
      <input aria-label="Current password" placeholder="Current password" autoComplete="current-password" type="password" required value={oldPass} onChange={e=>setOldPass(e.target.value)} className={field}/>
      <input aria-label="New password" placeholder="New password" autoComplete="new-password" type="password" minLength={8} required value={newPass} onChange={e=>setNewPass(e.target.value)} className={field}/>
      <input aria-label="Confirm new password" placeholder="Confirm new password" autoComplete="new-password" type="password" minLength={8} required value={confirmPass} onChange={e=>setConfirmPass(e.target.value)} className={field}/>
      <button type="submit" className="rounded-xl bg-neutral-950 px-4 py-3 text-sm font-bold text-white" disabled={busy!==null}>{busy==="password"?"Updating…":"Update password"}</button>
    </form>
    <form onSubmit={changeEmail} className="space-y-2">
      <h3 className="font-semibold">Change email address</h3>
      <input aria-label="New email address" placeholder="New email address" autoComplete="email" type="email" required value={newEmail} onChange={e=>setNewEmail(e.target.value)} className={field}/>
      <button type="submit" className="rounded-xl border border-neutral-300 px-4 py-3 text-sm font-bold" disabled={busy!==null}>{busy==="email"?"Requesting…":"Request email change"}</button>
    </form>
    {notice?<p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{notice}</p>:null}
    {error?<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>:null}
  </section>;
}
