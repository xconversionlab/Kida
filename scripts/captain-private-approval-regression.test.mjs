import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname,join } from "node:path";
const root=join(dirname(fileURLToPath(import.meta.url)),"..");
const sql=readFileSync(join(root,"migrations/0017_private_captain_approval_guard.sql"),"utf8");
test("Captain approval validates private KYC evidence and no longer requires public URL",()=>{
 assert.ok(sql.includes("public.kida_captain_documents"));
 for(const kind of ["profile_photo","driving_licence_front","driving_licence_back","vehicle_rc","commercial_permit","insurance"])
   assert.ok(sql.includes("'"+kind+"'"),kind);
 assert.ok(!sql.includes("photo_url"));
 assert.ok(sql.includes("applicant_user_id"));
 assert.ok(sql.includes("licence_expires_on < current_date"));
 assert.ok(sql.includes("insurance_expires_on < current_date"));
});
