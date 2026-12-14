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
assert.equal((await request("review/draft", "PUT", fixture, true)).status, 200);
for (const [approved, reuseConfirmed] of [[false, false], [true, false], [false, true], [true, true]]) {
  const snapshot = { approved, reuseConfirmed, data: fixture };
  assert.equal((await request(path, "PUT", snapshot, true)).status, 200);
  const response = await request(path);
  if (approved && reuseConfirmed) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), snapshot);
  } else {
    await denied(response);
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
