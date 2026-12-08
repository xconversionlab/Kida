import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { EmailPasswordForm } from "@/components/auth/EmailPasswordForm";
import { CaptainDocumentUpload, REQUIRED_CAPTAIN_DOCUMENTS } from "@/components/kida/CaptainDocumentUpload";
import type { KidaDocumentKind } from "@/lib/kida/captain-documents-server";
import { KidaPortalGate } from "@/components/auth/KidaPortalGate";
import { AccountSecurityPanel } from "@/components/auth/AccountSecurityPanel";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import {
  acceptCaptainBooking,
  advanceCaptainBooking,
  applyForCaptain,
  getMyCaptainPortal,
  respondCaptainTripChange,
  setCaptainAvailability,
  updateCaptainLocation,
} from "@/lib/kida/captain-server";
import { MapView } from "@/components/raah/MapView";
import { CaptainControls } from "@/components/kida/CaptainControls";
import type { Selection, VehicleId } from "@/lib/raah/types";
import { vehicleMeta } from "@/lib/raah/pricing";

export const Route = createFileRoute("/captain")({ component: CaptainPortal });

type Portal = Awaited<ReturnType<typeof getMyCaptainPortal>>;
type VehicleChoice = "bike" | "auto" | "mini" | "sedan" | "xl";
type ApplicationForm = {
  fullName: string;
  phone: string;
  vehicleId: VehicleChoice;
  registrationNumber: string;
  vehicleMakeModel: string;
  vehicleColour: string;
  serviceCity: string;
  licenceIdentifier: string;
  licenceExpiresOn: string;
  commercialPermitExpiresOn: string;
  insuranceExpiresOn: string;
  fitnessExpiresOn: string;
  pucExpiresOn: string;
  drivingLicence: boolean;
  commercialPermit: boolean;
  insurance: boolean;
};

const initialForm: ApplicationForm = {
  fullName: "",
  phone: "+91",
  vehicleId: "auto",
  registrationNumber: "",
  vehicleMakeModel: "",
  vehicleColour: "",
  serviceCity: "",
  licenceIdentifier: "",
  licenceExpiresOn: "",
  commercialPermitExpiresOn: "",
  insuranceExpiresOn: "",
  fitnessExpiresOn: "",
  pucExpiresOn: "",
  drivingLicence: false,
  commercialPermit: false,
  insurance: false,
};

type CaptainLanguage = "en" | "hi" | "mr";
const CAPTAIN_COPY: Record<CaptainLanguage, Record<string,string>> = {
  en: { workspace:"Captain workspace",hello:"Hello, Captain",availability:"Your availability",goOnline:"Go online",goOffline:"Go offline",activeBooking:"Active customer booking",requests:"Nearby booking requests",submit:"Submit Captain application",language:"Language" },
  hi: { workspace:"कैप्टन कार्यक्षेत्र",hello:"नमस्ते, कैप्टन",availability:"आपकी उपलब्धता",goOnline:"ऑनलाइन हों",goOffline:"ऑफलाइन हों",activeBooking:"ग्राहक की सक्रिय बुकिंग",requests:"आस-पास की बुकिंग",submit:"कैप्टन आवेदन भेजें",language:"भाषा" },
  mr: { workspace:"कॅप्टन कार्यक्षेत्र",hello:"नमस्कार, कॅप्टन",availability:"तुमची उपलब्धता",goOnline:"ऑनलाइन व्हा",goOffline:"ऑफलाइन व्हा",activeBooking:"ग्राहकाची सक्रिय बुकिंग",requests:"जवळील बुकिंग",submit:"कॅप्टन अर्ज पाठवा",language:"भाषा" },
};

const VEHICLES: { id: VehicleChoice; label: string }[] = [
  { id: "bike", label: "E-Bike" },
  { id: "auto", label: "Auto" },
  { id: "mini", label: "Mini cab" },
  { id: "sedan", label: "Sedan cab" },
  { id: "xl", label: "7-seater cab" },
];

function captainQuoteBreakdown(booking: { vehicle_id: string; client_fare_preview: Record<string, unknown> | null; is_free_ride: boolean }) {
  const distance = Number(booking.client_fare_preview?.km);
  if (!Number.isFinite(distance) || distance <= 0) return null;
  const rate = vehicleMeta(booking.vehicle_id as VehicleId).perKm;
  return {
    captainFarePaise: Math.round(rate * distance) * 100,
    customerPlatformFeePaise: booking.is_free_ride ? 0 : Math.round(distance) * 100,
    distance,
  };
}

function money(paise: unknown): string {
  const amount = typeof paise === "number" ? paise : typeof paise === "string" ? Number(paise) : NaN;
  return Number.isFinite(amount) ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(amount / 100) : "Not configured";
}

function readSelection(value: Record<string, unknown> | null | undefined): Selection | null {
  if (!value) return null;
  const lat = typeof value.lat === "number" ? value.lat : Number(value.lat);
  const lng = typeof value.lng === "number" ? value.lng : Number(value.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const source = value.source;
  const allowed = ["saved", "recent", "search", "map", "gps", "operator", "sample", "google", "osm"] as const;
  const safeSource = allowed.includes(source as (typeof allowed)[number]) ? source as Selection["source"] : "sample";
  return {
    placeId: typeof value.placeId === "string" ? value.placeId : "unknown",
    landmarkId: typeof value.landmarkId === "string" ? value.landmarkId : "",
    label: typeof value.label === "string" ? value.label : "Trip location",
    line: typeof value.line === "string" ? value.line : "",
    lat,
    lng,
    source: safeSource,
  };
}

function Field({ label, value, onChange, placeholder, type = "text", required = true, autoComplete }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-neutral-700">{label}</span>
      <input
        className="h-12 w-full rounded-xl border border-neutral-200 bg-white px-3 text-base text-neutral-950 outline-none focus:border-neutral-500 focus:ring-2 focus:ring-yellow-300"
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
      />
    </label>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-neutral-200 bg-white p-4 shadow-sm ${className}`}>{children}</section>;
}

function Button({ children, onClick, disabled = false, variant = "dark", type = "button", className = "" }: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "dark" | "yellow" | "light" | "danger";
  type?: "button" | "submit";
  className?: string;
}) {
  const styles = {
    dark: "bg-neutral-950 text-white hover:bg-neutral-800",
    yellow: "bg-[#f5c518] text-neutral-950 hover:bg-[#e8b900]",
    light: "border border-neutral-200 bg-white text-neutral-900 hover:bg-neutral-50",
    danger: "bg-red-50 text-red-700 hover:bg-red-100",
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex min-h-12 items-center justify-center rounded-xl px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${className}`}>
      {children}
    </button>
  );
}

function CaptainPortal(){return <KidaPortalGate portal="captain"><CaptainRegularApp /></KidaPortalGate>;}
function CaptainRegularApp() {
  const { user, isPending } = useCurrentUserState();
  const [portal, setPortal] = useState<Portal | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<ApplicationForm>(initialForm);
  const restoredApplicationRef = useRef<string | null>(null);
  const [savedDocuments,setSavedDocuments] = useState<KidaDocumentKind[]>([]);
  const [documentUploading,setDocumentUploading] = useState(false);
  const onDocumentsUpdate=useCallback((kinds:KidaDocumentKind[])=>setSavedDocuments(kinds),[]);
  const onDocumentBusy=useCallback((busy:boolean)=>setDocumentUploading(busy),[]);
  const [submitting, setSubmitting] = useState(false);
  const [tripPin, setTripPin] = useState("");
  const [tripBusy, setTripBusy] = useState(false);
  const [changeBusy, setChangeBusy] = useState(false);
  const [changeNotice, setChangeNotice] = useState("");
  const [captainPosition, setCaptainPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [language, setLanguage] = useState<CaptainLanguage>("en");
  const translate = (key: string) => CAPTAIN_COPY[language][key] ?? CAPTAIN_COPY.en[key] ?? key;
  const watchId = useRef<number | null>(null);
  const lastLocationSent = useRef(0);

  const refresh = useCallback(async (quiet = false) => {
    if (!user || user.isDevFallback) return;
    if (!quiet) setRefreshing(true);
    try {
      const result = await getMyCaptainPortal();
      setPortal(result);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load your Captain dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user || user.isDevFallback) return;
    setPortal(null);
    let active = true;
    let timer: number | undefined;
    const load = async () => {
      try {
        const result = await getMyCaptainPortal();
        if (active) setPortal(result);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load your Captain dashboard.");
      } finally {
        if (active) {
          setLoading(false);
          timer = window.setTimeout(() => void load(), 6000);
        }
      }
    };
    setLoading(true);
    void load();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [user]);

  // A review requesting changes must reopen an editable application with
  // previously submitted details. Restore them only once so polling cannot
  // overwrite edits made while the Captain is correcting their application.
  useEffect(() => {
    const application = portal?.application;
    if (!application || !["needs_changes", "rejected"].includes(application.status)) {
      if (!application) restoredApplicationRef.current = null;
      return;
    }
    if (restoredApplicationRef.current === application.id) return;
    restoredApplicationRef.current = application.id;
    setForm({
      fullName: application.full_name,
      phone: application.phone_e164,
      vehicleId: application.vehicle_id as VehicleChoice,
      registrationNumber: application.registration_number,
      vehicleMakeModel: application.vehicle_make_model,
      vehicleColour: application.vehicle_colour,
      serviceCity: application.service_city,
      licenceIdentifier: application.licence_identifier ?? "",
      licenceExpiresOn: application.licence_expires_on ?? "",
      commercialPermitExpiresOn: application.commercial_permit_expires_on ?? "",
      insuranceExpiresOn: application.insurance_expires_on ?? "",
      fitnessExpiresOn: application.fitness_expires_on ?? "",
      pucExpiresOn: application.puc_expires_on ?? "",
      drivingLicence: Boolean(application.licence_identifier),
      commercialPermit: Boolean(application.commercial_permit_expires_on),
      insurance: Boolean(application.insurance_expires_on),
    });
  }, [portal?.application?.id, portal?.application?.status]);

  const isOnline = Boolean(portal?.profile?.is_online);
  useEffect(() => {
    if (!isOnline || !navigator.geolocation) return;
    let active = true;
    const send = (position: GeolocationPosition) => {
      const current = { lat: position.coords.latitude, lng: position.coords.longitude };
      setCaptainPosition(current);
      const now = Date.now();
      if (now - lastLocationSent.current < 4000) return;
      lastLocationSent.current = now;
      void updateCaptainLocation({
        data: {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
          headingDeg: position.coords.heading === null ? null : position.coords.heading,
          speedMps: position.coords.speed === null ? null : position.coords.speed,
        },
      }).catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Captain GPS could not be updated.");
      });
    };
    watchId.current = navigator.geolocation.watchPosition(
      send,
      (cause) => {
        if (!active) return;
        setError(cause.message || "Location permission is required while online.");
        void setCaptainAvailability({ data: { isOnline: false } })
          .then(() => refresh(true))
          .catch(() => undefined);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => {
      active = false;
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [isOnline, refresh]);

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const digits = form.phone.replace(/\D/g, "");
      const phone = digits.length === 10 ? "+91"+digits : (form.phone.startsWith("+") ? "+"+digits : digits);
      const missing=REQUIRED_CAPTAIN_DOCUMENTS.filter(kind=>!savedDocuments.includes(kind));
      if(missing.length)throw new Error("Please upload all six required photos/documents before submitting.");
      if(documentUploading)throw new Error("Finish uploading documents before submitting.");
      await applyForCaptain({
        data: {
          fullName: form.fullName.trim(),
          phoneE164: phone,
          vehicleId: form.vehicleId,
          registrationNumber: form.registrationNumber.trim().toUpperCase(),
          vehicleMakeModel: form.vehicleMakeModel.trim(),
          vehicleColour: form.vehicleColour.trim(),
          serviceCity: form.serviceCity.trim(),
          licenceIdentifier: form.licenceIdentifier.trim(),
          licenceExpiresOn: form.licenceExpiresOn,
          commercialPermitExpiresOn: form.commercialPermitExpiresOn,
          insuranceExpiresOn: form.insuranceExpiresOn,
          fitnessExpiresOn: form.fitnessExpiresOn || null,
          pucExpiresOn: form.pucExpiresOn || null,
          confirmsValidDrivingLicence: form.drivingLicence,
          confirmsCommercialPermit: form.commercialPermit,
          confirmsValidInsurance: form.insurance,
        },
      });
      setNotice("Your Captain application has been submitted for Kida operations review.");
      await refresh(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Application could not be submitted.");
    } finally {
      setSubmitting(false);
    }
  }

  async function respondToRouteChange(decision: "accepted" | "declined") {
    if (!portal?.pendingChange || changeBusy) return;
    setChangeBusy(true);
    setChangeNotice("");
    setError("");
    try {
      await respondCaptainTripChange({ data: { requestId: portal.pendingChange.id, decision } });
      setChangeNotice(decision === "accepted"
        ? "Route change accepted. The revised stops/destination and fare are now applied to the trip."
        : "Route change declined. The original route and fare remain unchanged.");
      await refresh(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The route-change response could not be saved.");
    } finally {
      setChangeBusy(false);
    }
  }

  async function toggleAvailability() {
    setError("");
    setNotice("");
    try {
      if (isOnline) {
        await setCaptainAvailability({ data: { isOnline: false } });
        await refresh(true);
        setNotice("You are now offline.");
        return;
      }
      if (!navigator.geolocation) throw new Error("This device does not support GPS location.");
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true, maximumAge: 0, timeout: 20000,
        });
      });
      setCaptainPosition({ lat: position.coords.latitude, lng: position.coords.longitude });
      await setCaptainAvailability({ data: { isOnline: true } });
      await refresh(true);
      setNotice("You are online. Keep Kida open and allow location access while accepting trips.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Availability could not be changed.");
    }
  }

  async function acceptTrip(bookingId: string) {
    setError("");
    setNotice("");
    try {
      await acceptCaptainBooking({ data: { bookingId } });
      await refresh(true);
      setNotice("Trip accepted. Follow the pickup details and update each trip stage.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This booking is no longer available.");
      await refresh(true);
    }
  }

  async function advanceTrip(bookingId: string, toStatus: "captain_arriving" | "arrived" | "in_progress" | "completed") {
    setTripBusy(true);
    setError("");
    setNotice("");
    try {
      await advanceCaptainBooking({
        data: {
          bookingId,
          toStatus,
          ...(toStatus === "in_progress" ? { tripPin } : {}),
        },
      });
      setTripPin("");
      await refresh(true);
      setNotice(toStatus === "completed" ? "Trip marked completed. Thank you, Captain." : "Trip status updated for the customer.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Trip status could not be updated.");
    } finally {
      setTripBusy(false);
    }
  }

  if (isPending || loading && !portal) {
    return <PageShell><p className="text-sm text-neutral-600">Loading Kida Captain…</p></PageShell>;
  }

  if (!user) {
    return (
      <PageShell>
        <Card>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">Kida Captain</p>
          <h1 className="mt-2 text-3xl font-black">Sign in to drive with Kida</h1>
          <p className="mt-2 text-sm text-neutral-600">Use your own Kida account. Customer and Captain permissions are checked separately by the server.</p>
          <EmailPasswordForm callbackURL="/captain" />
        </Card>
      </PageShell>
    );
  }

  if (user.isDevFallback) {
    return (
      <PageShell>
        <Card>
          <h1 className="text-2xl font-black">Captain access needs a verified account</h1>
          <p className="mt-2 text-sm text-neutral-600">This preview is using a shared development identity. Captain applications and trips require a real, individually authenticated Kida account.</p>
        </Card>
      </PageShell>
    );
  }

  if (!portal) {
    return <PageShell><Card><p className="text-sm text-neutral-600">Loading your Captain profile…</p>{error ? <Alert>{error}</Alert> : null}<Button variant="light" onClick={() => void refresh()}>Retry</Button></Card></PageShell>;
  }

  if (!portal.hasCaptainRole && portal.application?.status !== "approved") {
    if (portal.application?.status === "pending_review") {
      const state = portal.application.status;
      return (
        <PageShell>
          <Card>
            <TopLabel>Captain application</TopLabel>
            <h1 className="mt-2 text-2xl font-black">
              {state === "pending_review" ? "Application received" : state === "needs_changes" ? "Changes required" : "Application not approved"}
            </h1>
            <p className="mt-2 text-sm text-neutral-600">
              {state === "pending_review"
                ? "Kida operations must review your driving licence, commercial vehicle permit, insurance and vehicle details before activating your Captain account."
                : portal.application.reviewer_note || "Please contact Kida operations for the next steps."}
            </p>
            <div className="mt-4 rounded-2xl bg-neutral-50 p-3 text-sm">
              <p><b>Vehicle:</b> {portal.application.vehicle_id.toUpperCase()} · {portal.application.registration_number}</p>
              <p><b>City:</b> {portal.application.service_city}</p>
              <p><b>Status:</b> {state.replaceAll("_", " ")}</p>
            </div>
            <Button variant="light" onClick={() => void refresh()}>Refresh application status</Button>
          </Card>
        </PageShell>
      );
    }
    return (
      <PageShell>
        <Card>
          <TopLabel>Become a Kida Captain</TopLabel>
          <h1 className="mt-2 text-3xl font-black">{portal.application ? "Correct and resubmit your application" : "Your road. Your workday."}</h1>
          {portal.application ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              <p className="font-bold">Operations requested corrections · {portal.application.status.replaceAll("_", " ")}</p>
              <p className="mt-1">{portal.application.reviewer_note || "Update the requested details and documents before resubmission."}</p>
              <p className="mt-2 text-xs">Your previous details and uploaded documents are saved. Only replace files that need changing.</p>
            </div>
          ) : <p className="mt-2 text-sm text-neutral-600">Submit your details to begin Kida's Captain onboarding. This form is not a document-verification approval.</p>}
          <form className="mt-5 space-y-4" onSubmit={(event) => void submitApplication(event)}>
            <Field label="Full name" value={form.fullName} onChange={(value) => setForm((s) => ({ ...s, fullName: value }))} placeholder="As on driving licence" autoComplete="name" />
            <Field label="Mobile number" value={form.phone} onChange={(value) => setForm((s) => ({ ...s, phone: value }))} type="tel" autoComplete="tel" placeholder="+91…" />
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-neutral-700">Vehicle category</span>
              <select value={form.vehicleId} onChange={(event) => setForm((s) => ({ ...s, vehicleId: event.target.value as VehicleChoice }))}
                className="h-12 w-full rounded-xl border border-neutral-200 bg-white px-3 text-base text-neutral-950">
                {VEHICLES.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.label}</option>)}
              </select>
            </label>
            <Field label="Vehicle registration number" value={form.registrationNumber} onChange={(value) => setForm((s) => ({ ...s, registrationNumber: value.toUpperCase() }))} placeholder="TN 00 AB 0000" />
            <Field label="Vehicle make and model" value={form.vehicleMakeModel} onChange={(value) => setForm((s) => ({ ...s, vehicleMakeModel: value }))} placeholder="e.g. vehicle make and model" />
            <Field label="Vehicle colour" value={form.vehicleColour} onChange={(value) => setForm((s) => ({ ...s, vehicleColour: value }))} placeholder="e.g. white" />
            <Field label="Operating city" value={form.serviceCity} onChange={(value) => setForm((s) => ({ ...s, serviceCity: value }))} placeholder="e.g. Coimbatore" />
            <CaptainDocumentUpload onUpdate={onDocumentsUpdate} onBusy={onDocumentBusy} />
            <Field label="Driving licence ID / ULIN" value={form.licenceIdentifier} onChange={(value) => setForm((s) => ({ ...s, licenceIdentifier: value }))} placeholder="As printed on the licence" />
            <p className="-mt-3 text-xs text-neutral-500">The client must confirm the exact ULIN issuing authority and format.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Driving licence expiry" value={form.licenceExpiresOn} onChange={(value) => setForm((s) => ({ ...s, licenceExpiresOn: value }))} type="date" />
              <Field label="Commercial permit expiry" value={form.commercialPermitExpiresOn} onChange={(value) => setForm((s) => ({ ...s, commercialPermitExpiresOn: value }))} type="date" />
              <Field label="Insurance expiry" value={form.insuranceExpiresOn} onChange={(value) => setForm((s) => ({ ...s, insuranceExpiresOn: value }))} type="date" />
              <Field label="Fitness certificate expiry (if applicable)" value={form.fitnessExpiresOn} onChange={(value) => setForm((s) => ({ ...s, fitnessExpiresOn: value }))} type="date" required={false} />
              <Field label="PUC expiry (if applicable)" value={form.pucExpiresOn} onChange={(value) => setForm((s) => ({ ...s, pucExpiresOn: value }))} type="date" required={false} />
            </div>
            <div className="rounded-2xl border border-neutral-200 p-3">
              <p className="text-sm font-bold">Required declarations</p>
              <p className="mt-1 text-xs text-neutral-500">You must hold all applicable valid documents. Kida operations will inspect and verify them before approval.</p>
              {[
                ["drivingLicence", "I hold a valid driving licence for this vehicle category."],
                ["commercialPermit", "This vehicle has the required commercial registration and permit."],
                ["insurance", "This vehicle has valid insurance and required fitness / PUC documents."],
              ].map(([key, label]) => (
                <label key={key} className="mt-3 flex gap-3 text-sm text-neutral-800">
                  <input type="checkbox" checked={form[key as "drivingLicence" | "commercialPermit" | "insurance"]}
                    onChange={(event) => setForm((s) => ({ ...s, [key]: event.target.checked }))} required />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            {!REQUIRED_CAPTAIN_DOCUMENTS.every(kind=>savedDocuments.includes(kind)) ? <p role="status" className="text-xs text-amber-800">Upload the six required files above to enable submission. Documents are saved individually.</p> : null}
            {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
            <Button type="submit" disabled={submitting || documentUploading || !REQUIRED_CAPTAIN_DOCUMENTS.every(kind=>savedDocuments.includes(kind)) || !form.drivingLicence || !form.commercialPermit || !form.insurance || form.licenceIdentifier.trim().length < 4 || !form.licenceExpiresOn || !form.commercialPermitExpiresOn || !form.insuranceExpiresOn} variant="yellow">
              {submitting ? "Submitting…" : portal.application ? "Resubmit corrected application" : translate("submit")}
            </Button>
          </form>
          <p className="mt-4 text-xs text-neutral-500">Kida does not accept private vehicles as commercial partners. Approval depends on document, vehicle and local operating-rule verification.</p>
        </Card>
      </PageShell>
    );
  }

  if (!portal.profile || portal.profile.approval_status !== "approved") {
    return (
      <PageShell>
        <Card>
          <TopLabel>Captain activation</TopLabel>
          <h1 className="mt-2 text-2xl font-black">Your documents are being verified</h1>
          <p className="mt-2 text-sm text-neutral-600">Kida operations must approve your Captain profile and vehicle records before you can receive any customer bookings.</p>
          {portal.pendingChange ? (
        <Card className="border-2 border-amber-300">
          <TopLabel>Customer route-change request</TopLabel>
          <h2 className="mt-1 text-lg font-black">
            {portal.pendingChange.change_type === "add_stop" ? "Add an extra stop" : "Change destination"}
          </h2>
          <p className="mt-2 text-sm text-neutral-700">
            {typeof portal.pendingChange.requested_selection.label === "string"
              ? portal.pendingChange.requested_selection.label
              : "Requested location"}
          </p>
          {typeof portal.pendingChange.requested_selection.line === "string" ? (
            <p className="text-xs text-neutral-500">{portal.pendingChange.requested_selection.line}</p>
          ) : null}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-neutral-50 p-3"><p className="text-[10px] font-bold uppercase text-neutral-500">New route</p><p className="font-black">{Number(portal.pendingChange.proposed_distance_km).toFixed(2)} km</p></div>
            <div className="rounded-xl bg-neutral-50 p-3"><p className="text-[10px] font-bold uppercase text-neutral-500">Revised fare</p><p className="font-black">{money(portal.pendingChange.proposed_fare_paise)}</p></div>
          </div>
          <p className="mt-2 text-xs text-neutral-500">Kida recalculated this estimate using the road route and approved per-kilometre rate. Do not accept until the customer confirms the displayed change.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="light" disabled={changeBusy} onClick={() => void respondToRouteChange("declined")}>Decline</Button>
            <Button variant="yellow" disabled={changeBusy} onClick={() => void respondToRouteChange("accepted")}>{changeBusy ? "Saving…" : "Accept change"}</Button>
          </div>
          {changeNotice ? <p role="status" className="mt-2 text-sm text-neutral-700">{changeNotice}</p> : null}
        </Card>
      ) : null}

      <div className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm">
        <b>Captain rating</b> · {portal.captainRating.average_rating ? `★ ${portal.captainRating.average_rating} / 5 · ${portal.captainRating.rating_count} ratings` : "No customer ratings yet"}
      </div>
      {error ? <Alert>{error}</Alert> : null}
          <Button variant="light" onClick={() => void refresh()}>Refresh status</Button>
        </Card>
      </PageShell>
    );
  }

  const profile = portal.profile;
  const active = portal.activeBooking;
  const nextAction = active?.status === "accepted" ? "captain_arriving"
    : active?.status === "captain_arriving" ? "arrived"
      : active?.status === "arrived" ? "in_progress"
        : active?.status === "in_progress" ? "completed" : null;
  const activePickup = readSelection(active?.pickup);
  const activeDrop = readSelection(active?.dropoff);

  return (
    <PageShell>
      <div className="flex items-center justify-between gap-3">
        <div>
          <TopLabel>{translate("workspace")}</TopLabel>
          <h1 className="mt-1 text-3xl font-black">{translate("hello")}</h1>
          <p className="text-sm text-neutral-600">{profile.service_city} · {profile.registration_number}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <label className="text-[10px] font-bold text-neutral-500">{translate("language")}
            <select aria-label="Captain language" value={language} onChange={event=>setLanguage(event.target.value as CaptainLanguage)} className="ml-2 h-9 rounded-lg border border-neutral-200 bg-white px-2 text-xs">
              <option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option>
            </select>
          </label>
          <span className={`rounded-full px-3 py-2 text-xs font-bold ${isOnline ? "bg-emerald-100 text-emerald-800" : "bg-neutral-100 text-neutral-600"}`}>
            {isOnline ? "ONLINE" : "OFFLINE"}
          </span>
        </div>
      </div>

      {error ? <Alert>{error}</Alert> : null}
      {notice ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}

      <Card className="border-2 border-yellow-300">
        <p className="text-xs font-black uppercase tracking-widest text-neutral-500">Captain fare guarantee</p>
        <p className="mt-1 text-3xl font-black">100% of vehicle fare</p>
        <p className="mt-2 text-sm text-neutral-700">You keep the full contracted per-kilometre vehicle fare. Kida does not deduct a percentage from your earnings. Customer-paid platform fees, when collected by you, are separately tracked in your Kida ledger.</p>
      </Card>

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold">{translate("availability")}</p>
            <p className="mt-1 text-xs text-neutral-500">Go online to receive matching customer bookings.</p>
          </div>
          <Button variant={isOnline ? "light" : "yellow"} disabled={!portal.canAcceptRides && !isOnline} onClick={() => void toggleAvailability()}>
            {isOnline ? translate("goOffline") : translate("goOnline")}
          </Button>
        </div>
        {!portal.canAcceptRides ? (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            {portal.wallet?.required_balance_paise === null || portal.wallet?.required_balance_paise === undefined
              ? "New orders are blocked when outstanding platform fees reach ₹100. Contact Kida Operations if your account is suspended."
              : "New orders are blocked until your account is eligible and the outstanding company fees are below ₹100."}
          </p>
        ) : null}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-neutral-50 p-3">
            <p className="text-xs text-neutral-500">Platform fee due to Kida</p>
            <p className="mt-1 text-xl font-black tabular-nums">{money(portal.wallet?.outstanding_fee_paise)}</p>
            <p className="text-xs text-neutral-500">₹100 limit · fee collected from customers</p>
          </div>
          <div className="rounded-2xl bg-neutral-50 p-3">
            <p className="text-xs text-neutral-500">Completed today</p>
            <p className="mt-1 text-xl font-black tabular-nums">{portal.completedToday}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-neutral-500">You receive the full contracted per-km vehicle fare. The customer pays Kida's additional ₹1/km fee; when you collect it, the amount appears as due in this ledger. Kida Operations records settlement after verifying payment.</p>
        <div className="mt-4 rounded-xl border border-neutral-200 p-3">
          <p className="text-sm font-black">Recent company fee entries</p>
          {(portal.platformFeeEntries ?? []).length === 0 ? <p className="mt-2 text-xs text-neutral-500">No completed trip platform fees yet.</p> : (portal.platformFeeEntries ?? []).map(entry => (
            <div key={entry.booking_id} className="mt-2 flex justify-between gap-3 border-t border-neutral-100 pt-2 text-xs">
              <span>{entry.quoted_distance_km} km · {entry.settled_at ? "Settled" : "Due"}<br />{entry.booking_id.slice(0,8)}</span>
              <b>{money(entry.fee_paise)}</b>
            </div>
          ))}
        </div>
      </Card>

      <details className="rounded-xl border bg-white p-4"><summary className="cursor-pointer font-semibold">Account security, email and password</summary><AccountSecurityPanel /></details>

      <CaptainControls bookingId={active?.id ?? null} position={captainPosition} />

      {active ? (
        <Card>
          <TopLabel>{translate("activeBooking")}</TopLabel>
          <h2 className="mt-1 text-xl font-black">{active.status.replaceAll("_", " ")}</h2>
          <p className="mt-2 text-sm text-neutral-600">Customer: {active.customer_name?.trim() || "Kida customer"}</p>
          <div className="mt-3 grid gap-2 text-sm">
            <div className="rounded-xl bg-neutral-50 p-3"><p className="text-xs font-bold text-neutral-500">PICKUP</p><p className="font-semibold">{typeof active.pickup.label === "string" ? active.pickup.label : "Pickup location"}</p><p className="text-neutral-500">{typeof active.pickup.line === "string" ? active.pickup.line : ""}</p></div>
            <div className="rounded-xl bg-neutral-50 p-3"><p className="text-xs font-bold text-neutral-500">DESTINATION</p><p className="font-semibold">{typeof active.dropoff.label === "string" ? active.dropoff.label : "Destination"}</p><p className="text-neutral-500">{typeof active.dropoff.line === "string" ? active.dropoff.line : ""}</p></div>
          </div>
          {activePickup && activeDrop ? <div className="mt-3"><MapView pickup={activePickup} drop={activeDrop} stops={(active.stops ?? []).map((stop) => readSelection(stop)).filter((stop): stop is Selection => Boolean(stop))} captainLocation={captainPosition} className="h-52" caption="Your GPS position, pickup and destination" /></div> : null}
          {active.status === "arrived" ? (
            <div className="mt-4">
              <Field label="Enter the customer's 4-digit trip PIN" value={tripPin} onChange={(value) => setTripPin(value.replace(/\D/g, "").slice(0, 4))} placeholder="0000" />
              <p className="mt-1 text-xs text-neutral-500">Ask the customer to show the PIN in their Kida app. Do not start the trip without verifying it.</p>
            </div>
          ) : null}
          {nextAction ? (
            <Button className="mt-4 w-full" variant="yellow" disabled={tripBusy || (nextAction === "in_progress" && tripPin.length !== 4)}
              onClick={() => void advanceTrip(active.id, nextAction)}>
              {tripBusy ? "Updating…" : nextAction === "captain_arriving" ? "Start towards pickup" : nextAction === "arrived" ? "I have arrived" : nextAction === "in_progress" ? "Verify PIN & start trip" : "Complete trip"}
            </Button>
          ) : <p className="mt-3 text-sm text-neutral-600">This booking is awaiting an update.</p>}
        </Card>
      ) : (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <div><TopLabel>{translate("requests")}</TopLabel><h2 className="mt-1 text-xl font-black">{portal.availableBookings.length} available</h2></div>
            <Button variant="light" onClick={() => void refresh(true)}>{refreshing ? "Refreshing…" : "Refresh"}</Button>
          </div>
          {!isOnline ? <p className="mt-3 text-sm text-neutral-600">Go online to see bookings for your approved vehicle category.</p>
            : portal.availableBookings.length === 0 ? <p className="mt-3 text-sm text-neutral-600">No matching customer requests right now. Kida will refresh this list automatically.</p>
            : (
              <div className="mt-4 space-y-3">
                {portal.availableBookings.map((booking) => (
                  <article key={booking.id} className="rounded-2xl border border-neutral-200 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase text-neutral-500">{booking.vehicle_id} booking</span>
                      {booking.is_free_ride ? <span className="rounded-full bg-yellow-100 px-2 py-1 text-xs font-bold text-yellow-900">Kida-funded reward ride</span> : null}
                    </div>
                    <p className="mt-2 font-semibold">{typeof booking.pickup.label === "string" ? booking.pickup.label : "Pickup location"}</p>
                    <p className="text-xs text-neutral-500">{typeof booking.pickup.line === "string" ? booking.pickup.line : ""}</p>
                    <p className="my-2 text-sm">↓ {typeof booking.dropoff.label === "string" ? booking.dropoff.label : "Destination"}</p>
                    {captainQuoteBreakdown(booking) ? (
                      <div className="my-3 rounded-xl bg-yellow-50 p-3 text-sm">
                        <p className="flex justify-between"><span>Captain earns · 100% vehicle fare</span><b>{money(captainQuoteBreakdown(booking)!.captainFarePaise)}</b></p>
                        <p className="mt-1 flex justify-between text-xs"><span>Extra ₹1/km fee paid by customer</span><b>{money(captainQuoteBreakdown(booking)!.customerPlatformFeePaise)}</b></p>
                        <p className="mt-1 text-xs text-neutral-500">Collected platform fees are recorded in your company ledger, not deducted from earnings.</p>
                      </div>
                    ) : <p className="my-2 text-xs text-neutral-500">Route estimate pending verification.</p>}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Customer total: {booking.client_fare_preview?.total ? money(Number(booking.client_fare_preview.total) * 100) : "Pending"}</span>
                      <Button variant="dark" onClick={() => void acceptTrip(booking.id)}>Accept trip</Button>
                    </div>
                    <p className="mt-2 text-xs text-neutral-500">These are estimates until the completed-trip fare is verified.</p>
                  </article>
                ))}
              </div>
            )}
        </Card>
      )}

      <div className="flex justify-between gap-3 pb-6">
        <p className="text-xs text-neutral-500">Kida Captain · Version 1</p>
        <button type="button" onClick={() => void refresh()} className="text-xs font-bold text-neutral-600 underline">Refresh dashboard</button>
      </div>
    </PageShell>
  );
}

function PageShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-[#f5f4ef] px-4 py-6 text-neutral-950">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <a href="/" className="inline-flex w-fit items-center gap-2 text-sm font-black tracking-tight">
          <span className="grid size-9 place-items-center rounded-xl bg-[#f5c518] text-sm">K</span>
          KIDA <span className="font-medium text-neutral-500">CAPTAIN</span>
        </a>
        {children}
      </div>
    </main>
  );
}

function TopLabel({ children }: { children: ReactNode }) {
  return <p className="text-[11px] font-black uppercase tracking-[0.18em] text-neutral-500">{children}</p>;
}

function Alert({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{children}</p>;
}
