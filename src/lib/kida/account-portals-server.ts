import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";

export type KidaPortal = "customer"|"captain"|"operations";
export const portalSchema = z.enum(["customer","captain","operations"]);

export async function assertKidaPortal(sql: Awaited<ReturnType<typeof getSql>>, userId:string, portal:KidaPortal) {
 const rows=await sql.query<{portal:string}>("select portal from public.kida_account_portals where user_id=$1",[userId]);
 if(rows[0]?.portal!==portal)throw new Error("Wrong Kida app account. Use a different email address for "+portal+".");
}

export const claimKidaPortal=createServerFn({method:"POST"})
 .validator((x:unknown)=>z.object({portal:portalSchema}).strict().parse(x))
 .middleware([authMiddleware])
 .handler(async ({context,data})=>{
  const sql=await getSql();
  const existing=await sql.query<{portal:KidaPortal}>("select portal from public.kida_account_portals where user_id=$1",[context.userId]);
  if(!existing.length){
   const roles=await sql.query<{role:string}>("select role from public.kida_user_roles where user_id=$1 and role in ('admin','captain')",[context.userId]);
   if(roles.some(x=>x.role==='admin') && data.portal!=='operations')throw new Error("This email belongs to Operations.");
   if(roles.some(x=>x.role==='captain') && data.portal!=='captain')throw new Error("This email belongs to Captain.");
   await sql.query("insert into public.kida_account_portals(user_id,portal) values($1,$2) on conflict(user_id) do nothing",[context.userId,data.portal]);
  }
  await assertKidaPortal(sql,context.userId,data.portal);
  return {portal:data.portal};
 });

function portalMiddleware(portal:KidaPortal){
 return createMiddleware({type:"function"}).middleware([authMiddleware]).server(async ({next,context})=>{
  const sql=await getSql();
  await assertKidaPortal(sql,context.userId,portal);
  return next({context:{userId:context.userId}});
 });
}
export const customerAuthMiddleware=portalMiddleware("customer");
export const captainAuthMiddleware=portalMiddleware("captain");
