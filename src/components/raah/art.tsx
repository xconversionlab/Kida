import type { VehicleId } from "@/lib/raah/types";
const cells: Record<VehicleId,{col:number;row:number;label:string}> = {
  bike:{col:0,row:0,label:"Electric taxi with yellow commercial plate"},
  auto:{col:0,row:1,label:"Auto rickshaw"},mini:{col:0,row:0,label:"Mini cab"},
  sedan:{col:1,row:0,label:"Sedan"},xl:{col:1,row:1,label:"7-seater"}
};
export function VehicleArt({id,className="h-12 w-20"}:{id:VehicleId;className?:string}){
  if(id==="bike")return <img src="/vehicles/kida-ebike-yellow-plate.svg" className={`shrink-0 object-contain ${className}`} alt="E-bike taxi with yellow commercial registration plate" />;
  const cell=cells[id];return <span role="img" aria-label={cell.label} className={`inline-block shrink-0 bg-no-repeat ${className}`} style={{backgroundImage:"url('/vehicles/commercial-fleet.jpg')",backgroundSize:"200% 200%",backgroundPosition:`${cell.col*100}% ${cell.row*100}%`}}/>;
}
export function Wordmark({className=""}:{className?:string}){return <span className={`inline-flex items-center rounded-xl bg-[#d3d3d1] px-2 py-1 ${className}`}><img src="/brand/kida-logo.svg" alt="Kida" className="h-[1.15em] w-auto object-contain"/></span>;}
