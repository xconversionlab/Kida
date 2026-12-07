import { useState } from "react";
import { VehicleArt } from "@/components/raah/art";
import { BOOKABLE_VEHICLES, inr, quoteRide } from "@/lib/raah/pricing";
import type { VehicleId } from "@/lib/raah/types";

const names: Record<VehicleId, string> = {
  bike: "E-Bike",
  auto: "Auto",
  mini: "Mini cab",
  sedan: "Sedan",
  xl: "7-seater cab",
};
const button =
  "w-full rounded-xl bg-[#f5c518] px-4 py-3 font-bold text-neutral-950 disabled:opacity-40";
const card = "rounded-2xl border border-neutral-200 bg-white p-4 space-y-3";
export function ClientRideDemo({
  role,
  close,
}: {
  role: "customer" | "captain";
  close: () => void;
}) {
  const [vehicle, setVehicle] = useState<VehicleId>("mini");
  const [km, setKm] = useState(10);
  const [pickup, setPickup] = useState("Gandhipuram");
  const [drop, setDrop] = useState("Coimbatore Airport");
  const [status, setStatus] = useState(0);
  const [ledger, setLedger] = useState(0);
  const [entries, setEntries] = useState<{ label: string; amount: number }[]>([]);
  const [online, setOnline] = useState(false);
  const [pin, setPin] = useState("");
  const [completed, setCompleted] = useState(0);
  const [pay, setPay] = useState("Cash");
  const [settled, setSettled] = useState(false);
  const quote = quoteRide(vehicle, km, "city", null);
  const fee = Math.round(km);
  const total = quote.distanceCharge + fee;
  const blocked = ledger >= 100;
  function complete() {
    setLedger((x) => x + fee);
    setEntries((x) => [{ label: `Trip ${completed + 1} · ${km} km`, amount: fee }, ...x]);
    setCompleted((x) => x + 1);
    setStatus(0);
    setPin("");
    if (ledger + fee >= 100) setOnline(false);
  }
  return (
    <main className="mx-auto min-h-dvh max-w-md space-y-3 bg-[#f6f5f0] p-4 text-neutral-950">
      <header className="flex items-center justify-between gap-2">
        <img src="/brand/kida-logo.svg" alt="Kida" className="h-9 w-auto" />
        <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-bold">
          {role === "customer" ? "CUSTOMER" : "CAPTAIN"} APP
        </span>
      </header>
      <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-950">
        <b>Client trial · simulation</b> — No real booking or money is processed.{" "}
        <button className="underline" onClick={close}>
          Open regular app
        </button>
      </div>
      {role === "customer" ? (
        <>
          <section className={card}>
            <h1 className="text-2xl font-black">Where to?</h1>
            <label className="block text-xs font-bold">
              Pickup
              <input
                className="mt-1 w-full rounded-xl border p-3 text-sm"
                value={pickup}
                onChange={(e) => setPickup(e.target.value)}
                disabled={status > 0}
              />
            </label>
            <label className="block text-xs font-bold">
              Destination
              <input
                className="mt-1 w-full rounded-xl border p-3 text-sm"
                value={drop}
                onChange={(e) => setDrop(e.target.value)}
                disabled={status > 0}
              />
            </label>
            <label className="block text-sm font-bold">
              Sample route distance: {km} km
              <input
                className="w-full accent-yellow-500"
                type="range"
                min="1"
                max="100"
                value={km}
                onChange={(e) => setKm(Number(e.target.value))}
                disabled={status > 0}
              />
            </label>
          </section>
          {status === 0 ? (
            <>
              <section className={card}>
                <h2 className="font-black">Choose a commercial vehicle</h2>
                {BOOKABLE_VEHICLES.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setVehicle(v.id)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left ${vehicle === v.id ? "border-yellow-500 bg-yellow-50" : "border-neutral-200"}`}
                  >
                    <VehicleArt id={v.id} className="h-14 w-24" />
                    <span className="flex-1">
                      <b>{names[v.id]}</b>
                      <br />
                      <small>
                        ₹{v.perKm}/km · {v.capacity} seats
                      </small>
                    </span>
                    <b>{inr(v.perKm * km + fee)}</b>
                  </button>
                ))}
              </section>
              <section className={card}>
                <h2 className="font-black">Fare breakdown</h2>
                <p className="flex justify-between">
                  Vehicle fare <b>{inr(quote.distanceCharge)}</b>
                </p>
                <p className="flex justify-between">
                  Kida fee · ₹1/km <b>{inr(fee)}</b>
                </p>
                <p className="flex justify-between border-t pt-2 text-xl font-black">
                  Total <span>{inr(total)}</span>
                </p>
                <label className="block text-sm">
                  Payment method
                  <select
                    className="ml-2 rounded-lg border p-2"
                    value={pay}
                    onChange={(e) => setPay(e.target.value)}
                  >
                    <option>Cash</option>
                    <option>UPI (demo)</option>
                  </select>
                </label>
                <button
                  className={button}
                  onClick={() => setStatus(1)}
                  disabled={!pickup.trim() || !drop.trim()}
                >
                  Book {names[vehicle]}
                </button>
              </section>
            </>
          ) : (
            <section className={card}>
              <h2 className="text-2xl font-black">
                {
                  [
                    "",
                    "Booking requested",
                    "Captain accepted",
                    "Captain arrived",
                    "Trip in progress",
                    "Trip completed",
                  ][status]
                }
              </h2>
              <p>
                {pickup} → {drop} · {km} km
              </p>
              <p>
                {names[vehicle]} · {inr(total)}
              </p>
              {status === 2 || status === 3 ? (
                <p className="rounded-xl bg-yellow-50 p-3">
                  Demo trip PIN: <b>1234</b>
                </p>
              ) : null}
              {status === 5 ? (
                <>
                  <p>
                    Demo receipt · Vehicle {inr(quote.distanceCharge)} + Kida {inr(fee)}
                  </p>
                  <button className={button} onClick={() => setStatus(0)}>
                    Book another ride
                  </button>
                </>
              ) : (
                <button className={button} onClick={() => setStatus((x) => x + 1)}>
                  {
                    [
                      "",
                      "Simulate Captain acceptance",
                      "Simulate arrival",
                      "Start demo trip",
                      "Complete demo trip",
                    ][status]
                  }
                </button>
              )}{" "}
              {status < 4 ? (
                <button className="w-full rounded-xl border p-3" onClick={() => setStatus(0)}>
                  Cancel demo booking
                </button>
              ) : null}
            </section>
          )}
        </>
      ) : (
        <>
          <section className={card}>
            <h1 className="text-2xl font-black">Hello, Captain</h1>
            <p className="text-sm text-neutral-600">Demo driver · approved commercial Mini cab</p>
            <p className="flex justify-between">
              <span>Company charge outstanding</span>
              <b className="text-xl">{inr(ledger)} / ₹100</b>
            </p>
            <div className="h-3 overflow-hidden rounded-full bg-neutral-100">
              <div
                className={`h-full ${blocked ? "bg-red-600" : "bg-yellow-500"}`}
                style={{ width: `${Math.min(100, ledger)}%` }}
              />
            </div>
            <p
              className={`rounded-lg p-2 text-sm font-bold ${blocked ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}
            >
              {blocked
                ? "Orders blocked — settle outstanding company charges"
                : "Eligible to accept orders"}
            </p>
            <button
              className={button}
              disabled={blocked || status > 0}
              onClick={() => setOnline((x) => !x)}
            >
              {online ? "Go offline" : "Go online"}
            </button>
            {ledger > 0 ? (
              <button
                className="w-full rounded-xl border p-3 font-bold"
                disabled={status > 0}
                onClick={() => {
                  setEntries((x) => [{ label: "Simulated settlement", amount: -ledger }, ...x]);
                  setLedger(0);
                  setSettled(true);
                }}
              >
                Simulate payment of {inr(ledger)}
              </button>
            ) : null}
            {settled ? (
              <p className="text-xs text-green-800">
                Demo settlement recorded. No money was transferred.
              </p>
            ) : null}
          </section>
          <section className={card}>
            <h2 className="font-black">{status ? "Active booking" : "Nearby ride request"}</h2>
            <label className="block text-sm font-bold">
              Demo trip distance: {km} km
              <input
                className="w-full accent-yellow-500"
                type="range"
                min="1"
                max="100"
                value={km}
                onChange={(e) => setKm(Number(e.target.value))}
                disabled={status > 0}
              />
            </label>
            <p>Gandhipuram → Coimbatore Airport</p>
            <p>
              Ride earnings: {inr(22 * km)} · Company charge: {inr(fee)}
            </p>
            {status === 0 ? (
              <button
                className={button}
                disabled={!online || blocked}
                onClick={() => {
                  setStatus(1);
                  setSettled(false);
                }}
              >
                Accept ride
              </button>
            ) : status === 1 ? (
              <button className={button} onClick={() => setStatus(2)}>
                Arrived at pickup
              </button>
            ) : status === 2 ? (
              <>
                <label className="block text-sm">
                  Demo customer PIN: 1234
                  <input
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    inputMode="numeric"
                    className="mt-1 w-full rounded-xl border p-3"
                    maxLength={4}
                  />
                </label>
                <button className={button} disabled={pin !== "1234"} onClick={() => setStatus(3)}>
                  Verify PIN & start ride
                </button>
              </>
            ) : (
              <button className={button} onClick={complete}>
                Complete trip and post ₹{fee} ledger charge
              </button>
            )}
          </section>
          <section className={card}>
            <h2 className="font-black">Ledger activity · {completed} completed trips</h2>
            {entries.length === 0 ? (
              <p className="text-sm text-neutral-500">No outstanding charges yet.</p>
            ) : (
              entries.map((e, i) => (
                <p key={i} className="flex justify-between border-b pb-2 text-sm">
                  <span>{e.label}</span>
                  <b>
                    {e.amount > 0 ? "+" : "−"}
                    {inr(Math.abs(e.amount))}
                  </b>
                </p>
              ))
            )}
          </section>
        </>
      )}
    </main>
  );
}
