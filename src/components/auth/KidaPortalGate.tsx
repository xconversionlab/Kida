import { useEffect, useState, type ReactNode } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { claimKidaPortal, type KidaPortal } from "@/lib/kida/account-portals-server";
import { signOut } from "@/lib/auth/client";

export function KidaPortalGate({portal,children}:{portal:KidaPortal;children:ReactNode}){
 const {user,isPending}=useCurrentUserState();
 const [granted,setGranted]=useState<string|null>(null);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!user){setGranted(null);setError("");return;}
  let active=true;
  setGranted(null);setError("");
  void claimKidaPortal({data:{portal}})
   .then(()=>{if(active)setGranted(user.id);})
   .catch(e=>{if(active)setError(e instanceof Error?e.message:"Unable to confirm app access.");});
  return ()=>{active=false;};
 },[user?.id,portal]);
 if(isPending||(user&&!error&&granted!==user.id))
  return <main className="grid min-h-dvh place-items-center bg-[#f7f6f1] p-6">Checking Kida {portal} access…</main>;
 if(user&&error)return <main className="grid min-h-dvh place-items-center bg-[#f7f6f1] p-5">
  <section className="w-full max-w-md rounded-xl bg-white p-6 text-neutral-950">
   <h1 className="text-xl font-bold">Use a different email for this app</h1>
   <p className="my-3 text-sm" role="alert">{error}</p>
   <button className="rounded-xl bg-neutral-950 px-4 py-3 font-bold text-white"
    onClick={()=>void signOut(portal==="customer"?"/":"/"+portal)}>Sign out</button>
  </section></main>;
 return <>{children}</>;
}
