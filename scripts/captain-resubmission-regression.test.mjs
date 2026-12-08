import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname,join } from "node:path";
import { fileURLToPath } from "node:url";
const root=join(dirname(fileURLToPath(import.meta.url)),"..");
const source=readFileSync(join(root,"src/routes/captain.tsx"),"utf8");
const server=readFileSync(join(root,"src/lib/kida/captain-server.ts"),"utf8");
test("Captain review status keeps the editable application open for corrections",()=>{
 assert.match(source,/portal\.application\?\.status === "pending_review"/);
 assert.match(source,/Correct and resubmit your application/);
 assert.match(source,/restoredApplicationRef\.current === application\.id/);
 assert.match(source,/needs_changes", "rejected"/);
 assert.match(source,/Resubmit corrected application/);
});
test("Captain backend permits only rejected or needs-changes application resubmission",()=>{
 assert.match(server,/kida_captain_applications\.status in \('rejected','needs_changes'\)/);
 assert.match(server,/status = 'pending_review'/);
});
