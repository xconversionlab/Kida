import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";

export const getKidaOperationsIntelligence = createServerFn({method:"GET"})
 .middleware([authMiddleware])
 .handler(async ({context})=>{
  const sql=await getSql();
  const authorised=await sql.query<{id:string}>(`
   select u.id from public."user" u
   join public.kida_account_portals p on p.user_id=u.id and p.portal='operations'
   join public.kida_user_roles r on r.user_id=u.id and r.role='admin'
   where u.id=$1 limit 1`,[context.userId]);
  if(!authorised[0])throw new Error("Operations administrator access required.");
  const [overview,drivers,customers,collections,nightRides,receipts]=await Promise.all([
   sql.query<{
     customers:number;registered_captains:number;online_captains:number;offline_captains:number;
     recent_customers:number;active_drivers:number;rides_today:number;active_rides:number;
     collected_today_paise:string;collected_month_paise:string;due_total_paise:string;
     accrued_today_paise:string;late_night_active:number;
   }>(`
    with clock as (select (now() at time zone 'Asia/Kolkata')::date as day),
    bounds as (select (day::timestamp at time zone 'Asia/Kolkata') as start_at,
       ((day+1)::timestamp at time zone 'Asia/Kolkata') as end_at,
       (date_trunc('month',day::timestamp) at time zone 'Asia/Kolkata') as month_at from clock),
    captain_state as (
      select c.captain_user_id,c.is_online,
       coalesce(l.updated_at >= now()-interval '90 seconds',false) as gps_recent
      from public.kida_captain_profiles c
      left join public.kida_captain_locations l on l.captain_user_id=c.captain_user_id
      where c.approval_status='approved'
    )
    select
     (select count(*)::int from public.kida_account_portals where portal='customer') as customers,
     (select count(*)::int from public.kida_account_portals where portal='captain') as registered_captains,
     (select count(*)::int from captain_state where is_online and gps_recent) as online_captains,
     (select count(*)::int from captain_state where not (is_online and gps_recent)) as offline_captains,
     (select count(distinct s."userId")::int from public.session s join public.kida_account_portals p
       on p.user_id=s."userId" and p.portal='customer'
       where s."updatedAt">=now()-interval '15 minutes' and s."expiresAt">now()) as recent_customers,
     (select count(*)::int from captain_state where is_online and gps_recent) as active_drivers,
     (select count(*)::int from public.kida_bookings b,bounds
       where b.requested_at>=bounds.start_at and b.requested_at<bounds.end_at) as rides_today,
     (select count(*)::int from public.kida_bookings where status in
       ('requested','searching','accepted','captain_arriving','arrived','in_progress')) as active_rides,
     (select coalesce(sum(s.amount_paise),0)::text from public.kida_captain_fee_settlements s,bounds
       where s.recorded_at>=bounds.start_at and s.recorded_at<bounds.end_at) as collected_today_paise,
     (select coalesce(sum(s.amount_paise),0)::text from public.kida_captain_fee_settlements s,bounds
       where s.recorded_at>=bounds.month_at and s.recorded_at<bounds.end_at) as collected_month_paise,
     (select coalesce(sum(f.fee_paise),0)::text from public.kida_captain_platform_fees f where f.settlement_id is null) as due_total_paise,
     (select coalesce(sum(f.fee_paise),0)::text from public.kida_captain_platform_fees f,bounds
       where f.created_at>=bounds.start_at and f.created_at<bounds.end_at) as accrued_today_paise,
     (select count(*)::int from public.kida_bookings b
       where b.status in('requested','searching','accepted','captain_arriving','arrived','in_progress')
       and (extract(hour from b.requested_at at time zone 'Asia/Kolkata')>=22
         or extract(hour from b.requested_at at time zone 'Asia/Kolkata')<5)) as late_night_active
   `),
   sql.query<{
    user_id:string;name:string;email:string;approval_status:string|null;
    vehicle_id:string|null;registration_number:string|null;
    is_online:boolean|null;gps_recent:boolean;
    last_location_at:string|null;last_trip_at:string|null;
    accrued_paise:string;paid_paise:string;due_paise:string;is_suspended:boolean|null;
    trips_completed:number;
   }>(`
    select u.id as user_id,u."name" as name,u.email,
     c.approval_status,c.vehicle_id,c.registration_number,c.is_online,
     coalesce(c.is_online and l.updated_at>=now()-interval '90 seconds',false) as gps_recent,
     l.updated_at::text as last_location_at,
     (select max(b.updated_at)::text from public.kida_bookings b where b.captain_user_id=u.id) as last_trip_at,
     coalesce((select sum(f.fee_paise) from public.kida_captain_platform_fees f where f.captain_user_id=u.id),0)::text as accrued_paise,
     coalesce((select sum(s.amount_paise) from public.kida_captain_fee_settlements s where s.captain_user_id=u.id),0)::text as paid_paise,
     coalesce((select sum(f.fee_paise) from public.kida_captain_platform_fees f
       where f.captain_user_id=u.id and f.settlement_id is null),0)::text as due_paise,
     w.is_suspended,
     (select count(*)::int from public.kida_bookings b
       where b.captain_user_id=u.id and b.status='completed') as trips_completed
     from public."user" u
     join public.kida_account_portals p on p.user_id=u.id and p.portal='captain'
     left join public.kida_captain_profiles c on c.captain_user_id=u.id
     left join public.kida_captain_locations l on l.captain_user_id=u.id
     left join public.kida_captain_wallets w on w.captain_user_id=u.id
     order by (select coalesce(sum(f.fee_paise),0) from public.kida_captain_platform_fees f where f.captain_user_id=u.id and f.settlement_id is null) desc,u."name" asc limit 200`),
   sql.query<{user_id:string;name:string;email:string;last_seen:string|null;rides:number;last_booking:string|null}>(`
     select u.id as user_id,u."name" as name,u.email,
       (select max(s."updatedAt")::text from public.session s where s."userId"=u.id and s."expiresAt">now()) as last_seen,
       (select count(*)::int from public.kida_bookings b where b.user_id=u.id) as rides,
       (select max(b.requested_at)::text from public.kida_bookings b where b.user_id=u.id) as last_booking
     from public."user" u join public.kida_account_portals p on p.user_id=u.id and p.portal='customer'
     order by last_seen desc nulls last limit 100`),
   sql.query<{day:string;collected_paise:string;collected_count:number;accrued_paise:string}>(`
     with days as (
       select generate_series(
          ((now() at time zone 'Asia/Kolkata')::date - 6)::timestamp,
          ((now() at time zone 'Asia/Kolkata')::date)::timestamp,
          interval '1 day')::date as day
     )
     select to_char(d.day,'YYYY-MM-DD') as day,
       coalesce((select sum(s.amount_paise) from public.kida_captain_fee_settlements s
         where (s.recorded_at at time zone 'Asia/Kolkata')::date=d.day),0)::text as collected_paise,
       (select count(*)::int from public.kida_captain_fee_settlements s
         where (s.recorded_at at time zone 'Asia/Kolkata')::date=d.day) as collected_count,
       coalesce((select sum(f.fee_paise) from public.kida_captain_platform_fees f
         where (f.created_at at time zone 'Asia/Kolkata')::date=d.day),0)::text as accrued_paise
     from days d order by d.day`),
   sql.query<{id:string;status:string;vehicle_id:string;requested_at:string;
    customer_name:string;captain_name:string|null;pickup:string;dropoff:string;last_updated:string}>(`
    select b.id::text,b.status,b.vehicle_id,b.requested_at::text,
      cu."name" as customer_name,ca."name" as captain_name,
      coalesce(b.pickup->>'label','Unknown pickup') as pickup,
      coalesce(b.dropoff->>'label','Unknown destination') as dropoff,
      b.updated_at::text as last_updated
    from public.kida_bookings b
    join public."user" cu on cu.id=b.user_id
    left join public."user" ca on ca.id=b.captain_user_id
    where (extract(hour from b.requested_at at time zone 'Asia/Kolkata')>=22
         or extract(hour from b.requested_at at time zone 'Asia/Kolkata')<5)
      and b.requested_at>=now()-interval '48 hours'
    order by case when b.status in
      ('requested','searching','accepted','captain_arriving','arrived','in_progress') then 0 else 1 end,
      b.requested_at desc limit 50`),
   sql.query<{id:string;recorded_at:string;captain_name:string;captain_email:string;amount_paise:string;external_payment_reference:string;recorded_by_name:string}>(`
     select s.id::text as id,s.recorded_at::text as recorded_at,
       c."name" as captain_name,c.email as captain_email,
       s.amount_paise::text as amount_paise,
       s.external_payment_reference,
       r."name" as recorded_by_name
     from public.kida_captain_fee_settlements s
     join public."user" c on c.id=s.captain_user_id
     join public."user" r on r.id=s.recorded_by
     order by s.recorded_at desc limit 50`)
  ]);
  return {overview:overview[0],drivers,customers,collections,nightRides,receipts,generatedAt:new Date().toISOString()};
 });
