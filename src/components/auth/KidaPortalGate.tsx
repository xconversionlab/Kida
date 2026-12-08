import { useEffect, useState, type ReactNode } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { claimKidaPortal, type KidaPortal } from "@/lib/kida/account-portals-server";
import { signOut } from "@/lib/auth/client";

export function KidaPortalGate({portal,children}:{portal:KidaPortal;children:ReactNode}){
 const {user,isPending}=useCurrentUserState();
 const [granted,setGranted]=useState<string|null>(null);
 const [error,setError]=useState("");
 const [attempt,setAttempt]=useState(0);
 const [signingOut,setSigningOut]=useState(false);
 useEffect(()=>{
  if(!user){setGranted(null);setError("");return;}
  let active=true;
  setGranted(null);setError("");
  const timer=window.setTimeout(()=>{
   if(active)setError("The secure Kida session check did not complete. Check your connection and select Retry.");
  },14000);
  void claimKidaPortal({data:{portal}})
   .then(()=>{if(active){window.clearTimeout(timer);setGranted(user.id);}})
   .catch(e=>{if(active){window.clearTimeout(timer);setError(e instanceof Error?e.message:"Unable to confirm this account's access.");}});
  return ()=>{active=false;window.clearTimeout(timer);};
 },[user?.id,portal,attempt]);
 if(isPending||(user&&!error&&granted!==user.id))
  return <main className="grid min-h-dvh place-items-center bg-[#f7f6f1] p-6 text-center text-neutral-800">
   Checking your Kida {portal} session…
  </main>;
 if(user&&error)return <main className="grid min-h-dvh place-items-center bg-[#f7f6f1] p-5">
  <section className="w-full max-w-md rounded-xl bg-white p-6 text-neutral-950">
   <h1 className="text-xl font-bold">Kida {portal} account access</h1>
   <p className="my-3 text-sm" role="alert">{error}</p>
   <p className="mb-4 text-xs text-neutral-600">Customer, Captain, and Operations require separate accounts. Sign in with the email registered for this app. If the session check failed due to connectivity, retry without creating another account.</p>
   <div className="flex flex-wrap gap-2">
    <button className="rounded-xl bg-[#F5C518] px-4 py-3 font-bold text-neutral-950"
     onClick={()=>setAttempt(n=>n+1)}>Retry access</button>
    <button disabled={signingOut} className="rounded-xl bg-neutral-950 px-4 py-3 font-bold text-white disabled:opacity-50"
     onClick={async()=>{
       setSigningOut(true);
       try{await signOut(portal==="customer"?"/":"/"+portal);}
       catch(e){setError("Could not sign out securely. Check your connection and try again. "+(e instanceof Error?e.message:""));}
       finally{setSigningOut(false);}
     }}>{signingOut?"Signing out…":"Sign out / Switch account"}</button>
   </div>
  </section></main>;
 return <>{children}</>;
}
