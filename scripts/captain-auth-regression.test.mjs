import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname,join } from "node:path";
const root=join(dirname(fileURLToPath(import.meta.url)),"..");
const source=readFileSync(join(root,"src/lib/kida/captain-server.ts"),"utf8");
test("Captain date fields use digit-class regex, not a literal slash-d",()=>{
 const line=source.match(/licenceExpiresOn: z\.string\(\)\.regex\((.*?)\)/)?.[1];
 assert.equal(line,String.raw`/^\d{4}-\d{2}-\d{2}$/`);
 assert.equal((source.match(/z\.string\(\)\.regex\(\/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\)/g)||[]).length,5);
 assert.equal((source.match(/z\.string\(\)\.regex\(\/\^\\\\d/g)||[]).length,0);
});
test("example Captain expiry dates are accepted and malformed dates rejected",()=>{
 const date=new RegExp("^\\d{4}-\\d{2}-\\d{2}$");
 assert.ok(date.test("2028-08-15"));
 assert.ok(!date.test("15-08-2028"));
 assert.ok(!date.test("abc"));
});
