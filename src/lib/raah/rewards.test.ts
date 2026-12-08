import test from "node:test";
import assert from "node:assert/strict";
import { quoteRide, resolvePromo } from "./pricing.ts";

test("all legacy Kida discount codes are disabled", () => {
  for (const code of ["KIDA50","FEST25","VILLAGE20","CITY15","REFER75","KIDA_6TH_RIDE_FREE"]) {
    const promo = resolvePromo(code, 100, "mini", "city", []);
    assert.equal(promo.ok, false);
    assert.equal(promo.discount, 0);
  }
});
test("customer pays additional fee, Captain earns full vehicle rate", () => {
  const quote=quoteRide("auto",10,"city",null);
  assert.equal(quote.distanceCharge,200);
  assert.equal(quote.total,210);
  assert.equal(quote.discount,0);
  assert.equal(quote.promoCode,null);
});
