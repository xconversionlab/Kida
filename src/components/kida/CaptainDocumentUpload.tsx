import { useEffect, useState } from "react";
import { listMyCaptainDocuments, uploadCaptainDocument, type KidaDocumentKind } from "@/lib/kida/captain-documents-server";

const DOCUMENTS:{kind:KidaDocumentKind;label:string;required:boolean}[]=[
 {kind:"profile_photo",label:"Captain portrait photo",required:true},
 {kind:"driving_licence_front",label:"Driving licence · front",required:true},
 {kind:"driving_licence_back",label:"Driving licence · back",required:true},
 {kind:"vehicle_rc",label:"Vehicle registration certificate (RC)",required:true},
 {kind:"commercial_permit",label:"Commercial permit",required:true},
 {kind:"insurance",label:"Insurance certificate",required:true},
 {kind:"fitness",label:"Fitness certificate (where applicable)",required:false},
 {kind:"puc",label:"PUC certificate (where applicable)",required:false},
];
export const REQUIRED_CAPTAIN_DOCUMENTS=DOCUMENTS.filter(d=>d.required).map(d=>d.kind);
type FileInfo={kind:KidaDocumentKind;filename:string;content_type:string;size_bytes:number};

async function prepareFile(file:File,kind:KidaDocumentKind):Promise<{contentType:"image/jpeg"|"image/png"|"image/webp"|"application/pdf";base64:string}>{
 let processed:Blob=file;
 let type=file.type;
 if(!["image/jpeg","image/png","image/webp","application/pdf"].includes(type))
   throw new Error("Choose a JPG, PNG, WebP or PDF file.");
 if(kind==="profile_photo"&&type==="application/pdf")
   throw new Error("Choose an actual picture for your profile photo.");
 if(type.startsWith("image/") && (file.size > 600_000 || kind==="profile_photo")){
   // Some older Android WebViews do not implement createImageBitmap.
   // Fall back to a normal image element instead of failing all uploads.
   let image: ImageBitmap | HTMLImageElement;
   let sourceUrl: string | null = null;
   if(typeof createImageBitmap === "function") image=await createImageBitmap(file);
   else {
     sourceUrl=URL.createObjectURL(file);
     const element=new Image();
     element.src=sourceUrl;
     await new Promise<void>((resolve,reject)=>{element.onload=()=>resolve();element.onerror=()=>reject(new Error("Could not open this photo."));});
     image=element;
   }
   try{
     const width=image instanceof HTMLImageElement?image.naturalWidth:image.width;
     const height=image instanceof HTMLImageElement?image.naturalHeight:image.height;
     const ratio=Math.min(1,1280/Math.max(width,height));
     const canvas=document.createElement("canvas");
     canvas.width=Math.max(1,Math.round(width*ratio));
     canvas.height=Math.max(1,Math.round(height*ratio));
     canvas.getContext("2d")?.drawImage(image,0,0,canvas.width,canvas.height);
     processed=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Could not compress this photo.")),"image/jpeg",0.68));
     type="image/jpeg";
   }finally{if(typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap)image.close();if(sourceUrl)URL.revokeObjectURL(sourceUrl);}
 }
 if(processed.size>2_500_000)throw new Error("This document is too large. Use a file smaller than 2.5 MB.");
 const dataUrl=await new Promise<string>((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(String(reader.result));
   reader.onerror=()=>reject(new Error("Could not read this document."));
   reader.readAsDataURL(processed);
 });
 return {contentType:type as "image/jpeg"|"image/png"|"image/webp"|"application/pdf",base64:dataUrl.split(",")[1]??""};
}

export function CaptainDocumentUpload({onUpdate,onBusy}:{onUpdate:(kinds:KidaDocumentKind[])=>void;onBusy:(busy:boolean)=>void}){
 const [files,setFiles]=useState<FileInfo[]>([]);
 const [loading,setLoading]=useState(true);
 const [uploading,setUploading]=useState<KidaDocumentKind|null>(null);
 const [error,setError]=useState("");
 useEffect(()=>{
  let mounted=true;
  void listMyCaptainDocuments().then(rows=>{if(!mounted)return;setFiles(rows);onUpdate(rows.map(r=>r.kind));})
    .catch(e=>{if(mounted)setError(e instanceof Error?e.message:"Unable to load your documents.");})
    .finally(()=>{if(mounted)setLoading(false);});
  return ()=>{mounted=false;};
 },[onUpdate]);
 async function upload(file:File|undefined,kind:KidaDocumentKind){
  if(!file)return;
  setError("");setUploading(kind);onBusy(true);
  try{
   const contents=await prepareFile(file,kind);
   const result=await uploadCaptainDocument({data:{kind,filename:file.name.slice(0,180),...contents}});
   const next=[...files.filter(f=>f.kind!==kind),result];
   setFiles(next);
   onUpdate(next.map(f=>f.kind));
  }catch(e){setError(e instanceof Error?e.message:"Upload failed. Please try again.");}
  finally{setUploading(null);onBusy(false);}
 }
 return <section className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
  <h3 className="text-lg font-black text-neutral-950">Upload photos and documents</h3>
  <p className="mt-1 text-xs leading-5 text-neutral-600">Take a picture or choose from your phone. JPG, PNG, WebP or PDF, up to 2.5 MB each. Photos are compressed when possible. Your files are private and only accessible to authorised Kida reviewers.</p>
  <div className="mt-4 grid gap-3">
   {DOCUMENTS.map(item=>{
     const saved=files.find(f=>f.kind===item.kind);
     return <label key={item.kind} className="block rounded-xl border border-neutral-200 bg-white p-3">
      <span className="flex items-center justify-between gap-2 text-sm font-semibold text-neutral-900">
       {item.label}
       <span className={"text-xs "+(saved?"text-green-700":"text-amber-800")}>{saved?"Uploaded":item.required?"Required":"Optional"}</span>
      </span>
      {saved?<p className="mt-1 truncate text-xs text-neutral-500">{saved.filename} · {(saved.size_bytes/1024).toFixed(0)} KB</p>:null}
      <span className="mt-2 block text-xs font-medium text-blue-700">{uploading===item.kind?"Uploading…":saved?"Replace document":"Take photo / Choose file"}</span>
      <input type="file" accept={item.kind==="profile_photo"?"image/jpeg,image/png,image/webp":"image/jpeg,image/png,image/webp,application/pdf"} disabled={uploading!==null||loading}
       className="sr-only" onChange={e=>{void upload(e.target.files?.[0],item.kind);e.currentTarget.value="";}} />
     </label>;
   })}
  </div>
  {loading?<p className="mt-3 text-sm">Loading saved uploads…</p>:null}
  {error?<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>:null}
  <p className="mt-3 text-xs text-neutral-600">Uploads are saved as you add them. You can replace a file before submitting your application. Kida never auto-approves documents.</p>
 </section>;
}
