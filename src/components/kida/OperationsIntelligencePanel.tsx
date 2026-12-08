import { useCallback,useEffect,useState } from "react";
import { getKidaOperationsIntelligence } from "@/lib/kida/operations-intelligence-server";

type Intel=Awaited<ReturnType<typeof getKidaOperationsIntelligence>>;
const rs=(p:string|number|undefined|null)=> {
 const n=Number(p??0)/100;
 return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number.isFinite(n)?n:0);
};
function when(iso:string|null|undefined){
 if(!iso)return "No activity";
 const d=new Date(iso);
 return Number.isNaN(d.getTime())?"Unknown":new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}).format(d);
}
function Stat({label,value,detail}:{label:string;value:string|number;detail?:string}){
 return <div className="rounded-xl border border-neutral-200 bg-white p-3"><p className="text-xs font-medium text-neutral-600">{label}</p><p className="mt-2 text-xl font-black tabular-nums">{value}</p>{detail?<p className="mt-1 text-xs text-neutral-500">{detail}</p>:null}</div>;
}
export function OperationsIntelligencePanel(){
 const [data,setData]=useState<Intel|null>(null);
 const [error,setError]=useState("");
 const [refreshing,setRefreshing]=useState(false);
 const [tab,setTab]=useState<"drivers"|"customers"|"collections"|"night">("drivers");
 const refresh=useCallback(async()=>{
  setRefreshing(true);
  try{setData(await getKidaOperationsIntelligence());setError("");}
  catch(e){setError(e instanceof Error?e.message:"Unable to load Operations monitoring.");}
  finally{setRefreshing(false);}
 },[]);
 useEffect(()=>{
  void refresh();
  const timer=window.setInterval(()=>void refresh(),15000);
  return ()=>window.clearInterval(timer);
 },[refresh]);
 const o=data?.overview;
 return <section className="space-y-4" id="operations-intelligence">
  <div className="flex flex-wrap items-end justify-between gap-3">
   <div>
    <p className="text-xs font-black uppercase tracking-[0.2em] text-neutral-500">Kida Operations intelligence</p>
    <h2 className="mt-1 text-2xl font-black">Company ledger & live monitoring</h2>
    <p className="mt-1 text-sm text-neutral-600">Live data · India time · refreshes every 15 seconds. Collections are manually recorded confirmed settlements, not verified bank deposits.</p>
   </div>
   <button type="button" disabled={refreshing} onClick={()=>void refresh()} className="min-h-11 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-bold">{refreshing?"Refreshing…":"Refresh ledger"}</button>
  </div>
  {error?<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>:null}
  {o?<div className="grid grid-cols-2 gap-3 md:grid-cols-4">
   <Stat label="Company collections today" value={rs(o.collected_today_paise)} detail="Recorded receipt · IST"/>
   <Stat label="Company collections this month" value={rs(o.collected_month_paise)}/>
   <Stat label="Outstanding Captain ledger" value={rs(o.due_total_paise)} detail="Unsettled platform fees"/>
   <Stat label="New fees accrued today" value={rs(o.accrued_today_paise)}/>
   <Stat label="Registered customers" value={o.customers}/>
   <Stat label="Customer sessions active · 15m" value={o.recent_customers} detail="Recent signed-in sessions, not GPS"/>
   <Stat label="Registered Captains" value={o.registered_captains}/>
   <Stat label="Captains online + GPS recent" value={o.online_captains} detail="Location updated within 90 seconds"/>
   <Stat label="Offline / GPS stale Captains" value={o.offline_captains}/>
   <Stat label="Rides requested today" value={o.rides_today}/>
   <Stat label="Live active rides" value={o.active_rides}/>
   <Stat label="Late-night rides still active" value={o.late_night_active} detail="Requested 10 PM–5 AM IST"/>
  </div>:<p className="rounded-xl bg-white p-5 text-sm text-neutral-600">Loading company monitoring…</p>}
  <nav className="flex flex-wrap gap-2" aria-label="Operations monitoring sections">
   {([["drivers","Captain balances"],["customers","Customer activity"],["collections","Daily collections"],["night","Night ride monitoring"]] as const).map(([value,label])=>
    <button type="button" key={value} onClick={()=>setTab(value)}
     className={"min-h-10 rounded-xl border px-3 text-xs font-bold "+(tab===value?"border-neutral-950 bg-neutral-950 text-white":"border-neutral-200 bg-white text-neutral-800")}>{label}</button>)}
  </nav>
  {data?<div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
   {tab==="drivers"?<table className="w-full min-w-[850px] text-left text-xs">
    <thead className="bg-neutral-100 text-neutral-600"><tr>{["Captain","Account / vehicle","Status","Accrued","Collected","Pending ledger","Trips","Last GPS"].map(x=><th key={x} className="p-3 font-bold">{x}</th>)}</tr></thead>
    <tbody>{data.drivers.length?data.drivers.map(d=><tr key={d.user_id} className="border-t border-neutral-100">
      <td className="p-3 font-semibold">{d.name}<div className="font-normal text-neutral-500">{d.email}</div></td>
      <td className="p-3">{d.vehicle_id||"Application only"}<div className="text-neutral-500">{d.registration_number||"Not yet approved"}</div></td>
      <td className="p-3">{d.approval_status==="approved"?(d.gps_recent?"Online · GPS live":"Offline / GPS stale"):(d.approval_status||"Not approved")}{d.is_suspended?" · Suspended":""}</td>
      <td className="p-3 tabular-nums">{rs(d.accrued_paise)}</td><td className="p-3 tabular-nums">{rs(d.paid_paise)}</td>
      <td className="p-3 font-bold tabular-nums">{rs(d.due_paise)}</td><td className="p-3">{d.trips_completed}</td>
      <td className="p-3">{when(d.last_location_at)}</td>
     </tr>):<tr><td colSpan={8} className="p-4 text-neutral-500">No registered Captain records yet</td></tr>}</tbody>
   </table>:null}
   {tab==="customers"?<table className="w-full min-w-[650px] text-left text-xs">
    <thead className="bg-neutral-100"><tr>{["Customer","Email","Trips","Last session activity","Last booking"].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead>
    <tbody>{data.customers.length?data.customers.map(c=><tr key={c.user_id} className="border-t border-neutral-100">
      <td className="p-3 font-bold">{c.name}</td><td className="p-3">{c.email}</td><td className="p-3">{c.rides}</td>
      <td className="p-3">{when(c.last_seen)}</td><td className="p-3">{when(c.last_booking)}</td>
     </tr>):<tr><td colSpan={5} className="p-4 text-neutral-500">No customer accounts yet</td></tr>}</tbody>
   </table>:null}
   {tab==="collections"?<div className="space-y-5 p-3">
   <h3 className="font-bold text-neutral-900">Daily company-fee collections (7 days)</h3>
   {true?<table className="w-full min-w-[550px] text-left text-sm">
    <thead className="bg-neutral-100"><tr>{["India date","Company collections recorded","Settlement entries","Platform fees accrued"].map(x=><th key={x} className="p-3 text-xs">{x}</th>)}</tr></thead>
    <tbody>{data.collections.map(row=><tr key={row.day} className="border-t border-neutral-100">
     <td className="p-3 font-bold">{row.day}</td><td className="p-3">{rs(row.collected_paise)}</td><td className="p-3">{row.collected_count}</td><td className="p-3">{rs(row.accrued_paise)}</td>
    </tr>)}</tbody>
   </table>:null}

   <h3 className="font-bold text-neutral-900">Latest recorded settlements</h3>
   <p className="text-xs text-neutral-600">These payments were marked as externally received by Operations staff. Reconcile each reference against your actual company bank statement.</p>
   <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs">
    <thead className="bg-neutral-100"><tr>{["Date (IST)","Captain","Amount","Reference","Recorded by"].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead>
    <tbody>{data.receipts.length?data.receipts.map(row=><tr key={row.id} className="border-t border-neutral-100">
     <td className="p-3">{when(row.recorded_at)}</td><td className="p-3">{row.captain_name}<div className="text-neutral-500">{row.captain_email}</div></td><td className="p-3 font-bold">{rs(row.amount_paise)}</td><td className="p-3">{row.external_payment_reference}</td><td className="p-3">{row.recorded_by_name}</td>
    </tr>):<tr><td className="p-4 text-neutral-500" colSpan={5}>No company-fee payments recorded yet</td></tr>}</tbody>
   </table></div>
   </div>:null}
   {tab==="night"?<div className="space-y-2 p-4">
    <p className="text-sm text-neutral-600">Trips requested between 10 PM and 5 AM IST during the last 48 hours. Active journeys appear first. Includes last booking update, which does not prove current GPS position.</p>
    {data.nightRides.length?data.nightRides.map(ride=><div key={ride.id} className="rounded-xl border border-neutral-200 p-3 text-xs">
      <div className="flex justify-between gap-3"><b>{ride.status.replaceAll("_"," ")} · {ride.vehicle_id}</b><span>{when(ride.requested_at)}</span></div>
      <div className="mt-1 text-neutral-700">{ride.customer_name} · Captain: {ride.captain_name||"Unassigned"}</div>
      <div className="mt-1 text-neutral-600">{ride.pickup} → {ride.dropoff}</div>
      <p className="mt-1 text-neutral-500">Last updated {when(ride.last_updated)}</p>
     </div>):<p className="text-sm text-neutral-500">No late-night rides in the last 48 hours</p>}
   </div>:null}
  </div>:null}
  <p className="text-xs text-neutral-500">Company collection figures reflect settlements entered by an administrator after external payment confirmation. Live driver status requires both online mode and a recent GPS update. The dashboard is restricted to authorised Operations accounts.</p>
 </section>;
}
