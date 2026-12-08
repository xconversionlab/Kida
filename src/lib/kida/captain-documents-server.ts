import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { captainAuthMiddleware } from "./account-portals-server";
import { getSql } from "@/lib/db";

export const KIDA_DOCUMENT_KINDS = [
  "profile_photo","driving_licence_front","driving_licence_back","vehicle_rc",
  "commercial_permit","insurance","fitness","puc",
] as const;
export type KidaDocumentKind = typeof KIDA_DOCUMENT_KINDS[number];
const kindSchema=z.enum(KIDA_DOCUMENT_KINDS);
const MAX_BYTES=2_500_000;
const MAX_BASE64=Math.ceil(MAX_BYTES/3)*4+12;
const uploadSchema=z.object({
 kind:kindSchema,
 filename:z.string().trim().min(1).max(180),
 contentType:z.enum(["image/jpeg","image/png","image/webp","application/pdf"]),
 base64:z.string().min(80).max(MAX_BASE64).regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).strict();

function identify(bytes:Buffer):string|null {
 if(bytes.length>=4&&bytes[0]===0xFF&&bytes[1]===0xD8&&bytes[2]===0xFF)return "image/jpeg";
 if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return "image/png";
 if(bytes.length>=12&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP")return "image/webp";
 if(bytes.length>=5&&bytes.toString("ascii",0,5)==="%PDF-")return "application/pdf";
 return null;
}
export const uploadCaptainDocument=createServerFn({method:"POST"})
 .validator((x:unknown)=>uploadSchema.parse(x))
 .middleware([captainAuthMiddleware])
 .handler(async ({context,data})=>{
  const sql=await getSql();
  // Protect approved records from applicant-initiated changes.
  const state=await sql.query<{status:string}>(
    "select status from public.kida_captain_applications where user_id=$1",[context.userId]);
  if(state[0] && !["needs_changes","rejected"].includes(state[0].status))
    throw new Error("Your submitted application is under review. Contact Operations to request an updated document.");
  const bytes=Buffer.from(data.base64,"base64");
  if(bytes.length<64||bytes.length>MAX_BYTES)throw new Error("The selected file must be smaller than 2.5 MB.");
  const actual=identify(bytes);
  if(!actual||actual!==data.contentType)
    throw new Error("Choose a valid JPEG, PNG, WebP image or PDF document.");
  if(data.kind==="profile_photo"&&actual==="application/pdf")
    throw new Error("Please upload a photo, not a PDF, for your Captain profile.");
  const rows=await sql.query<{kind:KidaDocumentKind;filename:string;content_type:string;size_bytes:number;uploaded_at:string}>(`
   insert into public.kida_captain_documents(captain_user_id,kind,filename,content_type,content_bytes)
   values($1,$2,$3,$4,decode($5,'base64'))
   on conflict(captain_user_id,kind) do update set
    filename=excluded.filename,content_type=excluded.content_type,
    content_bytes=excluded.content_bytes,uploaded_at=now()
   returning kind,filename,content_type,octet_length(content_bytes)::int as size_bytes,uploaded_at::text
  `,[context.userId,data.kind,data.filename,data.contentType,data.base64]);
  return rows[0];
 });

export const listMyCaptainDocuments=createServerFn({method:"GET"})
 .middleware([captainAuthMiddleware])
 .handler(async ({context})=>{
  const sql=await getSql();
  return sql.query<{kind:KidaDocumentKind;filename:string;content_type:string;size_bytes:number;uploaded_at:string}>(
    "select kind,filename,content_type,octet_length(content_bytes)::int as size_bytes,uploaded_at::text from public.kida_captain_documents where captain_user_id=$1 order by kind",[context.userId]);
 });

export const listCaptainReviewDocuments=createServerFn({method:"POST"})
 .validator((x:unknown)=>z.object({captainUserId:z.string().min(1).max(255)}).strict().parse(x))
 .middleware([authMiddleware])
 .handler(async ({context,data})=>{
  const sql=await getSql();
  await ensureOperationsAdmin(sql,context.userId);
  return sql.query<{kind:KidaDocumentKind;filename:string;content_type:string;size_bytes:number}>(
    "select kind,filename,content_type,octet_length(content_bytes)::int as size_bytes from public.kida_captain_documents where captain_user_id=$1 order by kind",[data.captainUserId]);
 });

async function ensureOperationsAdmin(sql:Awaited<ReturnType<typeof getSql>>,userId:string){
 const rows=await sql.query<{role:string}>(
  "select r.role from public.kida_user_roles r join public.kida_account_portals p on p.user_id=r.user_id and p.portal='operations' where r.user_id=$1 and r.role='admin' limit 1",[userId]);
 if(!rows.length)throw new Error("Operations administrator access required.");
}

export const readCaptainReviewDocument=createServerFn({method:"POST"})
 .validator((x:unknown)=>z.object({captainUserId:z.string().min(1).max(255),kind:kindSchema}).strict().parse(x))
 .middleware([authMiddleware])
 .handler(async ({context,data})=>{
  const sql=await getSql();
  await ensureOperationsAdmin(sql,context.userId);
  const submitted=await sql.query<{id:string}>(
   "select id::text from public.kida_captain_applications where user_id=$1",[data.captainUserId]);
  if(!submitted[0])throw new Error("No submitted Captain application exists for this account.");
  const rows=await sql.query<{filename:string;content_type:string;base64:string}>(
   "select filename,content_type,encode(content_bytes,'base64') as base64 from public.kida_captain_documents where captain_user_id=$1 and kind=$2",
   [data.captainUserId,data.kind]);
  if(!rows[0])throw new Error("This document has not been provided.");
  return rows[0];
 });
