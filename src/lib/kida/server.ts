import { createServerFn } from "@tanstack/react-start";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import type { BookingStatus } from "./booking-state";
import { parseOsrmRouteResponse } from "./osrm-route";
import { createTripPinCredentials, decryptTripPin } from "./trip-pin";

const languageSchema = z.enum(["en", "hi", "ta", "te", "kn", "ml", "bn", "mr", "gu", "pa"]);

const selectionSchema = z.object({
  placeId: z.string().trim().min(1).max(180),
  landmarkId: z.string().trim().max(180).optional().default(""),
  label: z.string().trim().max(180).optional().default(""),
  line: z.string().trim().max(320).optional().default(""),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  source: z.enum(["saved", "recent", "search", "map", "gps", "operator", "sample", "google", "osm"]),
}).strict();

const farePreviewSchema = z.object({
  km: z.number().finite().min(0).max(2000),
  minutes: z.number().int().min(0).max(10000),
  total: z.number().int().min(0).max(1000000),
  regularTotal: z.number().int().min(0).max(1000000).optional(),
  currency: z.literal("INR").default("INR"),
}).strict();

async function getVerifiedRoadDistanceKm(points: Array<{ lat: number; lng: number }>): Promise<number> {
  if (points.length < 2) throw new Error("A pickup and destination are required to verify this reward.");

  const configuredBaseUrl = process.env.KIDA_OSRM_BASE_URL;
  if (!configuredBaseUrl) {
    throw new Error("KIDA_OSRM_BASE_URL is not configured for this environment.");
  }
  const baseUrl = configuredBaseUrl.endsWith("/") ? configuredBaseUrl.slice(0, -1) : configuredBaseUrl;
  const coordinates = points.map((point) => `${point.lng},${point.lat}`).join(";");
  const url = `${baseUrl}/route/v1/driving/${coordinates}?overview=false&steps=false`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Routing service unavailable.");
    const route = parseOsrmRouteResponse(await response.json());
    return route.distanceKm;
  } catch {
    throw new Error("Kida could not verify the road distance for your free ride. Please retry when routing is available.");
  } finally {
    clearTimeout(timeout);
  }
}

const createBookingSchema = z.object({
  clientRequestId: z.string().uuid(),
  serviceMode: z.enum(["ride", "parcel", "intercity", "rental", "airport", "pet", "transit", "shared"]).default("ride"),
  vehicleId: z.enum(["bike", "auto", "mini", "sedan", "xl"]),
  paymentMethod: z.enum(["upi", "qr", "credit", "debit", "netbanking", "cash"]).default("cash"),
  womenDriverRequested: z.boolean().default(false),
  pickup: selectionSchema,
  dropoff: selectionSchema,
  stops: z.array(selectionSchema).max(3).default([]),
  scheduledFor: z.string().datetime().nullable().optional(),
  farePreview: farePreviewSchema.nullable().optional(),
  customerRewardCode: z.enum(["KIDA_6TH_RIDE_FREE"]).nullable().optional(),
  tripPin: z.string().regex(/^\\d{4}$/).optional(),
}).strict().superRefine((data, ctx) => {
  if (data.serviceMode === "ride" && !data.tripPin) {
    ctx.addIssue({ code: "custom", path: ["tripPin"], message: "A four-digit trip PIN is required for every ride booking." });
  }
});

const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  phoneE164: z.string().trim().regex(/^\+[1-9][0-9]{7,14}$/).nullable().optional(),
  preferredLanguage: languageSchema.default("en"),
}).strict();

const ticketSchema = z.object({
  bookingId: z.string().uuid().nullable().optional(),
  topic: z.enum(["booking", "payment", "account", "safety", "lost_item", "other"]),
  message: z.string().trim().min(1).max(4000),
}).strict();

const cancelSchema = z.object({
  bookingId: z.string().uuid(),
  reason: z.string().trim().min(1).max(240),
}).strict();

const incidentSchema = z.object({
  bookingId: z.string().uuid().nullable().optional(),
  category: z.enum(["sos", "safety_concern", "accident", "harassment", "other"]),
  description: z.string().trim().max(2000).nullable().optional(),
}).strict();

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

type ProfileRow = {
  user_id: string;
  display_name: string;
  phone_e164: string | null;
  phone_verified_at: string | null;
  preferred_language: string;
  created_at: string;
  updated_at: string;
};

type BookingRow = {
  id: string;
  client_request_id: string;
  service_mode: string;
  vehicle_id: string;
  status: BookingStatus;
  pickup: { [key: string]: JsonValue };
  dropoff: { [key: string]: JsonValue };
  stops: { [key: string]: JsonValue }[];
  scheduled_for: string | null;
  client_fare_preview: { [key: string]: JsonValue } | null;
  is_free_ride: boolean;
  customer_reward_cycle: number | null;
  payment_method: string;
  women_driver_requested: boolean;
  currency: string;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
};

type TicketRow = {
  id: string;
  booking_id: string | null;
  topic: string;
  message: string;
  status: string;
  created_at: string;
};

/**
 * Google Places content is kept minimal: retain the provider place ID only.
 * The customer app already avoids persisting Google names/addresses/geometry;
 * backend snapshots follow the same policy and never store route polylines.
 * For other sources, the booking stores the address/coordinates the customer
 * explicitly submitted with the booking request.
 */
function persistSelection(selection: z.infer<typeof selectionSchema>) {
  if (selection.source === "google") {
    return { source: "google", placeId: selection.placeId };
  }
  return {
    source: selection.source,
    placeId: selection.placeId,
    landmarkId: selection.landmarkId,
    label: selection.label,
    line: selection.line,
    lat: selection.lat,
    lng: selection.lng,
  };
}

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql.query<ProfileRow>(
      `select user_id, display_name, phone_e164, phone_verified_at::text,
              preferred_language, created_at::text, updated_at::text
         from public.kida_profiles
        where user_id = $1
        limit 1`,
      [context.userId],
    );
    return rows[0] ?? null;
  });

export const saveMyProfile = createServerFn({ method: "POST" })
  .validator((input: unknown) => profileSchema.parse(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql.query<ProfileRow>(
      `insert into public.kida_profiles
         (user_id, display_name, phone_e164, preferred_language)
       values ($1, $2, $3, $4)
       on conflict (user_id) do update set
         display_name = excluded.display_name,
         phone_verified_at = case
           when public.kida_profiles.phone_e164 is distinct from excluded.phone_e164
             then null
           else public.kida_profiles.phone_verified_at
         end,
         phone_e164 = excluded.phone_e164,
         preferred_language = excluded.preferred_language,
         updated_at = now()
       returning user_id, display_name, phone_e164, phone_verified_at::text,
                 preferred_language, created_at::text, updated_at::text`,
      [
        context.userId,
        data.displayName,
        data.phoneE164 ?? null,
        data.preferredLanguage,
      ],
    );
    return rows[0] ?? null;
  });

export const createMyBooking = createServerFn({ method: "POST" })
  .validator((input: unknown) => createBookingSchema.parse(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();

    // Return a prior idempotent request before checking reward eligibility again.
    const existing = await sql.query<{
      id: string;
      client_request_id: string;
      status: BookingStatus;
      created_at: string;
      is_free_ride: boolean;
      trip_pin_ciphertext: string | null;
    }>(
      `select id::text as id, client_request_id::text as client_request_id,
              status, created_at::text as created_at, is_free_ride, trip_pin_ciphertext
         from public.kida_bookings
        where user_id = $1 and client_request_id = $2::uuid
        limit 1`,
      [context.userId, data.clientRequestId],
    );
    if (existing[0]) {
      const { trip_pin_ciphertext, ...booking } = existing[0];
      return { ...booking, tripPin: decryptTripPin(booking.id, trip_pin_ciphertext) };
    }

    let customerRewardCycle: number | null = null;
    if (data.customerRewardCode === "KIDA_6TH_RIDE_FREE") {
      const eligibleCab = data.vehicleId === "mini" || data.vehicleId === "sedan" || data.vehicleId === "xl";
      if (!eligibleCab) throw new Error("The sixth-ride reward is available for cab categories only.");
      if (!data.farePreview) {
        throw new Error("A fare preview is required before using the sixth-ride reward.");
      }
      const verifiedRoadDistanceKm = await getVerifiedRoadDistanceKm([
        data.pickup,
        ...data.stops,
        data.dropoff,
      ]);
      if (verifiedRoadDistanceKm >= 7) {
        throw new Error("The sixth-ride reward applies only to a verified road route below 7 km.");
      }
      const rewardState = await sql.query<{
        paid_completed_since_last_free: number;
        completed_free_rides: number;
        active_free_ride: boolean;
      }>(
        `with last_free as (
           select max(coalesce(completed_at, updated_at)) as completed_at
             from public.kida_bookings
            where user_id = $1 and is_free_ride = true and status = 'completed'
         )
         select
           (select count(*)::int
              from public.kida_bookings b
              cross join last_free lf
             where b.user_id = $1
               and b.status = 'completed'
               and b.is_free_ride = false
               and coalesce((b.client_fare_preview->>'total')::numeric, 0) > 0
               and coalesce(b.completed_at, b.updated_at) > coalesce(lf.completed_at, '-infinity'::timestamptz)
           ) as paid_completed_since_last_free,
           (select count(*)::int
              from public.kida_bookings
             where user_id = $1 and is_free_ride = true and status = 'completed'
           ) as completed_free_rides,
           exists (
             select 1
               from public.kida_bookings
              where user_id = $1
                and is_free_ride = true
                and status in ('requested','searching','accepted','captain_arriving','arrived','in_progress')
           ) as active_free_ride`,
        [context.userId],
      );
      const state = rewardState[0];
      if (!state || state.active_free_ride || state.paid_completed_since_last_free < 5) {
        throw new Error("Complete five paid rides before using the sixth-ride reward.");
      }
      customerRewardCycle = state.completed_free_rides + 1;
    }

    const pickup = JSON.stringify(persistSelection(data.pickup));
    const dropoff = JSON.stringify(persistSelection(data.dropoff));
    const stops = JSON.stringify(data.stops.map(persistSelection));
    const farePreview = data.farePreview ? JSON.stringify(data.farePreview) : null;
    const scheduledFor = data.scheduledFor ?? null;
    const bookingId = randomUUID();
    const pinCredentials = data.tripPin
      ? createTripPinCredentials(bookingId, data.tripPin)
      : null;

    // Insert, customer trip PIN credentials and first audit event are one SQL
    // statement. A Captain can never accept a ride before PIN verification is ready.
    const rows = await sql.query<{
      id: string;
      client_request_id: string;
      status: BookingStatus;
      created_at: string;
      is_free_ride: boolean;
      trip_pin_ciphertext: string | null;
    }>(
      `with inserted as (
         insert into public.kida_bookings
           (id, user_id, client_request_id, service_mode, vehicle_id,
            payment_method, women_driver_requested,
            pickup, dropoff, stops, scheduled_for, client_fare_preview,
            is_free_ride, customer_reward_cycle, trip_pin_hash, trip_pin_ciphertext)
         values ($1::uuid, $2, $3::uuid, $4, $5,
                 $6, $7,
                 $8::jsonb, $9::jsonb, $10::jsonb, $11::timestamptz, $12::jsonb,
                 $13, $14, $15, $16)
         on conflict do nothing
         returning id, user_id, client_request_id, status, created_at, is_free_ride, trip_pin_ciphertext
       ),
       audit as (
         insert into public.kida_booking_events
           (booking_id, actor_user_id, event_type, from_status, to_status, metadata)
         select id, user_id, 'booking_requested', null, status,
                jsonb_build_object('source', 'customer_app', 'is_free_ride', is_free_ride)
           from inserted
         returning booking_id
       )
       select id::text as id, client_request_id::text as client_request_id,
              status, created_at::text as created_at, is_free_ride, trip_pin_ciphertext
         from inserted
       union all
       select b.id::text, b.client_request_id::text, b.status, b.created_at::text,
              b.is_free_ride, b.trip_pin_ciphertext
         from public.kida_bookings b
        where b.user_id = $2
          and b.client_request_id = $3::uuid
          and not exists (select 1 from inserted)
       limit 1`,
      [
        bookingId,
        context.userId,
        data.clientRequestId,
        data.serviceMode,
        data.vehicleId,
        data.paymentMethod,
        data.womenDriverRequested,
        pickup,
        dropoff,
        stops,
        scheduledFor,
        farePreview,
        Boolean(customerRewardCycle),
        customerRewardCycle,
        pinCredentials?.tripPinHash ?? null,
        pinCredentials?.tripPinCiphertext ?? null,
      ],
    );
    if (!rows[0]) throw new Error("Unable to create booking");
    const { trip_pin_ciphertext, ...booking } = rows[0];
    return { ...booking, tripPin: decryptTripPin(booking.id, trip_pin_ciphertext) };
  });

export const listMyBookings = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    return sql.query<BookingRow>(
      `select id::text as id, client_request_id::text as client_request_id,
              service_mode, vehicle_id, status, pickup, dropoff, stops,
              scheduled_for::text as scheduled_for, client_fare_preview,
              is_free_ride, customer_reward_cycle,
              payment_method, women_driver_requested,
              currency, cancel_reason, created_at::text as created_at,
              updated_at::text as updated_at
         from public.kida_bookings
        where user_id = $1
        order by created_at desc
        limit 100`,
      [context.userId],
    );
  });

export const getMyBooking = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ bookingId: z.string().uuid() }).strict().parse(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql.query<BookingRow>(
      `select id::text as id, client_request_id::text as client_request_id,
              service_mode, vehicle_id, status, pickup, dropoff, stops,
              scheduled_for::text as scheduled_for, client_fare_preview,
              is_free_ride, customer_reward_cycle,
              currency, cancel_reason, created_at::text as created_at,
              updated_at::text as updated_at
         from public.kida_bookings
        where user_id = $1 and id = $2::uuid
        limit 1`,
      [context.userId, data.bookingId],
    );
    return rows[0] ?? null;
  });

export const getMyBookingEvents = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ bookingId: z.string().uuid() }).strict().parse(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    return sql.query<{
      id: number;
      event_type: string;
      from_status: string | null;
      to_status: string | null;
      metadata: { [key: string]: JsonValue };
      created_at: string;
    }>(
      `select e.id, e.event_type, e.from_status, e.to_status, e.metadata,
              e.created_at::text as created_at
         from public.kida_booking_events e
         join public.kida_bookings b on b.id = e.booking_id
        where b.user_id = $1 and b.id = $2::uuid
        order by e.created_at asc, e.id asc`,
      [context.userId, data.bookingId],
    );
  });

export const cancelMyBooking = createServerFn({ method: "POST" })
  .validator((input: unknown) => cancelSchema.parse(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql.query<{
      id: string;
      from_status: BookingStatus;
      to_status: BookingStatus;
      updated_at: string;
    }>(
      `with locked as materialized (
         select id, status
           from public.kida_bookings
          where id = $1::uuid
            and user_id = $2
            and status in ('requested', 'searching')
          for update
       ),
       changed as (
         update public.kida_bookings b
            set status = 'cancelled',
                cancel_reason = $3,
                cancelled_at = now(),
                updated_at = now()
           from locked l
          where b.id = l.id
         returning b.id, b.status, b.updated_at
       ),
       audit as (
         insert into public.kida_booking_events
           (booking_id, actor_user_id, event_type, from_status, to_status, metadata)
         select c.id, $2, 'booking_cancelled', l.status, c.status,
                jsonb_build_object('reason', $3)
           from changed c
           join locked l on l.id = c.id
         returning booking_id
       )
       select c.id::text as id, l.status as from_status,
              c.status as to_status, c.updated_at::text as updated_at
         from changed c
         join locked l on l.id = c.id`,
      [data.bookingId, context.userId, data.reason],
    );
    return rows[0] ?? null;
  });

export const createMySupportTicket = createServerFn({ method: "POST" })
  .validator((input: unknown) => ticketSchema.parse(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql.query<TicketRow>(
      `insert into public.kida_support_tickets
         (user_id, booking_id, topic, message)
       select $1, $2::uuid, $3, $4
        where $2::uuid is null
           or exists (
             select 1 from public.kida_bookings
              where id = $2::uuid and user_id = $1
           )
       returning id::text as id, booking_id::text as booking_id,
                 topic, message, status, created_at::text as created_at`,
      [context.userId, data.bookingId ?? null, data.topic, data.message],
    );
    if (!rows[0]) throw new Error("Booking not found for this account");
    return rows[0];
  });

export const createMySafetyIncident = createServerFn({ method: "POST" })
  .validator((input: unknown) => incidentSchema.parse(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql.query<{
      id: string;
      booking_id: string | null;
      category: string;
      status: string;
      reported_at: string;
    }>(
      `insert into public.kida_safety_incidents
         (user_id, booking_id, category, description)
       select $1, $2::uuid, $3, $4
        where $2::uuid is null
           or exists (
             select 1 from public.kida_bookings
              where id = $2::uuid and user_id = $1
           )
       returning id::text as id, booking_id::text as booking_id,
                 category, status, reported_at::text as reported_at`,
      [context.userId, data.bookingId ?? null, data.category, data.description ?? null],
    );
    if (!rows[0]) throw new Error("Booking not found for this account");
    // This only records an incident. It does not contact emergency services
    // or a staffed response team.
    return rows[0];
  });

export const listMySupportTickets = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    return sql.query<TicketRow>(
      `select id::text as id, booking_id::text as booking_id,
              topic, message, status, created_at::text as created_at
         from public.kida_support_tickets
        where user_id = $1
        order by created_at desc
        limit 100`,
      [context.userId],
    );
  });

const captainRatingSchema = z.object({
  bookingId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  feedback: z.string().trim().max(1000).default(""),
}).strict();

/** Save or update the signed-in customer's rating for their own completed, assigned ride. */
export const rateMyCompletedRide = createServerFn({ method: "POST" })
  .validator((input: unknown) => captainRatingSchema.parse(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql.query<{
      booking_id: string;
      rating: number;
      feedback: string;
      updated_at: string;
    }>(`
      insert into public.kida_captain_ratings
        (booking_id, customer_user_id, captain_user_id, rating, feedback)
      select b.id, b.user_id, b.captain_user_id, $3, $4
        from public.kida_bookings b
       where b.id=$1::uuid
         and b.user_id=$2
         and b.status='completed'
         and b.captain_user_id is not null
      on conflict (booking_id) do update
        set rating=excluded.rating,
            feedback=excluded.feedback,
            updated_at=now()
      where public.kida_captain_ratings.customer_user_id=excluded.customer_user_id
      returning booking_id::text as booking_id, rating, feedback, updated_at::text as updated_at
    `, [data.bookingId, context.userId, data.rating, data.feedback]);
    if (!rows[0]) {
      throw new Error("A Captain rating can be saved only for your own completed Kida ride.");
    }
    return rows[0];
  });

const tripChangeSchema = z.object({
  bookingId: z.string().uuid(),
  changeType: z.enum(["add_stop","change_destination"]),
  selection: selectionSchema,
}).strict();

async function getVerifiedRouteQuote(points: Array<{lat:number;lng:number}>): Promise<{distanceKm:number;durationMinutes:number}> {
  if (points.length < 2) throw new Error("A pickup and destination are required.");
  const configuredBaseUrl = process.env.KIDA_OSRM_BASE_URL;
  if (!configuredBaseUrl) throw new Error("Kida road routing is not configured for this environment.");
  const baseUrl = configuredBaseUrl.endsWith("/") ? configuredBaseUrl.slice(0,-1) : configuredBaseUrl;
  const coordinates = points.map(point=>`${point.lng},${point.lat}`).join(";");
  const url = `${baseUrl}/route/v1/driving/${coordinates}?overview=false&steps=false`;
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),10000);
  try {
    const response=await fetch(url,{headers:{Accept:"application/json"},signal:controller.signal});
    if(!response.ok) throw new Error("Routing service unavailable.");
    const route=parseOsrmRouteResponse(await response.json());
    return {distanceKm:route.distanceKm,durationMinutes:Math.max(1,route.durationMinutes)};
  } catch {
    throw new Error("Kida could not recalculate the road route. Please retry when routing is available.");
  } finally {
    clearTimeout(timeout);
  }
}

/** Request a server-priced change to an active trip. The assigned Captain must accept before booking data changes. */
export const requestMyTripChange = createServerFn({ method: "POST" })
  .validator((input: unknown) => tripChangeSchema.parse(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql=await getSql();
    const rows=await sql.query<{
      id:string;status:BookingStatus;vehicle_id:string;pickup:Record<string,unknown>;
      dropoff:Record<string,unknown>;stops:Record<string,unknown>[];
      is_free_ride:boolean;captain_user_id:string|null;client_fare_preview:Record<string,unknown>|null;
    }>(`
      select id::text as id,status,vehicle_id,pickup,dropoff,stops,is_free_ride,
             captain_user_id,client_fare_preview
        from public.kida_bookings
       where id=$1::uuid and user_id=$2 and status='in_progress'
       limit 1
    `,[data.bookingId,context.userId]);
    const booking=rows[0];
    if(!booking || !booking.captain_user_id) throw new Error("Route changes are available only during your active Kida trip.");
    if(booking.is_free_ride || Number(booking.client_fare_preview?.discount ?? 0)>0 || Boolean(booking.client_fare_preview?.promoCode)) {
      throw new Error("This trip has a promotional fare. Kida operations must confirm the revised promotional fare before a route change can be requested.");
    }
    const perKm:Record<string,number>={bike:15,auto:20,mini:22,sedan:25,xl:30};
    const rate=perKm[booking.vehicle_id];
    if(!rate) throw new Error("A server-approved fare rate is not configured for this vehicle category.");
    const pickup=selectionSchema.parse(booking.pickup);
    const currentDrop=selectionSchema.parse(booking.dropoff);
    const currentStops=Array.isArray(booking.stops)?booking.stops.map(stop=>selectionSchema.parse(stop)):[];
    let proposedDrop=currentDrop;
    let proposedStops=currentStops;
    if(data.changeType==="add_stop") {
      if(currentStops.length>=3) throw new Error("A ride can have up to three additional stops.");
      proposedStops=[...currentStops,data.selection];
    } else {
      if(data.selection.placeId===pickup.placeId && data.selection.landmarkId===pickup.landmarkId) {
        throw new Error("The destination cannot be the same as the pickup.");
      }
      proposedDrop=data.selection;
    }
    const oldRoute=await getVerifiedRouteQuote([pickup,...currentStops,currentDrop]);
    const proposedRoute=await getVerifiedRouteQuote([pickup,...proposedStops,proposedDrop]);
    const oldFare=Math.round(rate*oldRoute.distanceKm)+Math.round(oldRoute.distanceKm);
    const newFare=Math.round(rate*proposedRoute.distanceKm)+Math.round(proposedRoute.distanceKm);
    const created=await sql.query<{id:string;status:string}>(`
      insert into public.kida_trip_change_requests
        (booking_id,customer_user_id,captain_user_id,change_type,requested_selection,
         proposed_dropoff,proposed_stops,proposed_distance_km,proposed_minutes,proposed_fare_paise)
      values ($1::uuid,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8,$9,$10)
      returning id::text as id,status
    `,[
      booking.id,context.userId,booking.captain_user_id,data.changeType,
      JSON.stringify(data.selection),JSON.stringify(proposedDrop),JSON.stringify(proposedStops),
      proposedRoute.distanceKm,proposedRoute.durationMinutes,newFare*100,
    ]);
    if(!created[0]) throw new Error("Your route change request could not be submitted.");
    return {
      id:created[0].id,status:created[0].status,
      oldFare,newFare,fareDelta:newFare-oldFare,
      distanceKm:proposedRoute.distanceKm,durationMinutes:proposedRoute.durationMinutes,
      message:"The revised route and fare have been sent to your Captain. The booking changes only after Captain acceptance.",
    };
  });
