import assert from "node:assert/strict";
import test from "node:test";
import { calculateFareAllocation, quoteRide } from "./pricing.ts";

test("customer pays the extra fee while Captain keeps the full contracted rate", () => {
  const fare = quoteRide("auto", 10, "city", null);
  assert.equal(fare.distanceCharge, 200);
  assert.equal(fare.total, 210);
  assert.deepEqual(calculateFareAllocation(fare.total, 10, false, fare.distanceCharge), {
    customerPays: 210, captainReceives: 200, companyCommission: 10, companySubsidy: 0,
  });
});
test("Mini and Sedan client-approved slabs include ₹1/km customer-only fee", () => {
  assert.equal(quoteRide("mini", 10, "city", null).total, 230);
  assert.equal(quoteRide("sedan", 10, "city", null).total, 260);
});
test("discounts are funded by Kida, not deducted from the Captain vehicle rate", () => {
  assert.deepEqual(calculateFareAllocation(160, 10, false, 200), {
    customerPays:160,captainReceives:200,companyCommission:10,companySubsidy:50,
  });
});
