import { readPublicCatalog } from "../lib/public-catalog.ts";
import assert from "node:assert/strict";
import { fixture } from "../lib/storefront.ts";

const host = "127.0.0.1:9000";
assert.equal(process.env.FIREBASE_DATABASE_EMULATOR_HOST, host);
assert.equal(process.env.GCLOUD_PROJECT, "demo-canasta");

function request(path: string, method = "GET", value?: unknown, admin = false) {
  return fetch(`http://${host}/${path}.json?ns=demo-canasta-default-rtdb`, {
    method, redirect: "error",
    headers: admin ? { Authorization: "Bearer owner" } : {},
    body: JSON.stringify(value),
  });
}

async function denied(response: Response) {
  assert.ok([401, 403].includes(response.status), String(response.status));
}

const path = "catalog/public";
const date = "2026-12-13";
const row = { ...fixture.rows[0], confirmed: true };
const read = () => readPublicCatalog(date, async (url, options) => {
  assert.equal(url, "https://canasta-gt-default-rtdb.firebaseio.com/catalog/public.json");
  return fetch(`http://${host}/${path}.json?ns=demo-canasta-default-rtdb`, options);
});
assert.equal((await request("review/draft", "PUT", fixture, true)).status, 200);
for (const [approved, reuseConfirmed] of [[false, false], [true, false], [false, true], [true, true]]) {
  const snapshot = { approved, reuseConfirmed, data: { ...fixture, rows: [row] } };
  assert.equal((await request(path, "PUT", snapshot, true)).status, 200);
  const response = await request(path);
  if (approved && reuseConfirmed) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), snapshot);
    const result = await read();
    assert.equal(result.status, "ready");
    assert.equal(result.rows[0].from, row.from);
  } else {
    await denied(response);
    assert.equal((await read()).status, "error");
    await denied(await request(path + "/data"));
  }
}
for (const privatePath of ["", "review", "review/draft", "catalog"]) {
  await denied(await request(privatePath));
}
for (const target of ["review/draft", path, path + "/approved", path + "/data"]) {
  await denied(await request(target, "PUT", true));
  await denied(await request(target, "DELETE"));
}

for (const data of [
  { ...fixture, products: [], rows: [] },
  { ...fixture, rows: [{ ...row, until: "2026-12-12" }] },
  { ...fixture, rows: [{ ...row, confirmed: false }] },
  { ...fixture, rows: [{ ...row, price: -1 }] },
]) {
  const snapshot = { approved: true, reuseConfirmed: true, data };
  assert.equal((await request(path, "PUT", snapshot, true)).status, 200);
  const result = await read();
  if (data.rows[0]?.price === -1) assert.equal(result.status, "error");
  else {
    assert.equal(result.status, "ready");
    assert.deepEqual(result.rows, []);
  }
}
assert.equal((await readPublicCatalog(date, async () => { throw new TypeError("offline"); })).status, "error");
