// End-to-end check of the Explore features that depend on other groups' APIs:
// Activity Routes (FullyFilled) and Nearby Stops / local trails (Nusajalur).
// Usage: node backend/smoke-explore.mjs https://YOUR-HOST
// Set INTAKELY_EMAIL and INTAKELY_PASSWORD to use an existing test account;
// otherwise the script creates one fictitious account.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const base = process.argv[2]?.replace(/\/$/, "");
assert(base, "Usage: node backend/smoke-explore.mjs https://YOUR-HOST");

const routes = "/api/intakely/explore/activity-routes";
const trails = "/api/intakely/explore/local-trails";
function point(value, fallback) {
  if (!value) return fallback;
  const [lat, lng] = value.split(",").map(Number);
  assert(Number.isFinite(lat) && Number.isFinite(lng), "Write points as LAT,LNG");
  return { lat, lng };
}

// Defaults follow FullyFilled's documented example in Bandung, where Nusajalur also lists stops:
// about 2.3 km from ITB, inside FullyFilled's 200 m to 15 km range.
const origin = point(process.env.SMOKE_ORIGIN, { lat: -6.8915, lng: 107.6098 });
const fallbackDestination = point(process.env.SMOKE_DESTINATION, { lat: -6.9025, lng: 107.6186 });
const services = { [routes]: "FullyFilled", [trails]: "Nusajalur" };

function log(line) {
  console.log(new Date().toISOString() + " " + line);
}

async function call(path, { method = "GET", token, body, expect = 200 } = {}) {
  let response;
  const started = Date.now();
  // Explore allows 2 requests per second per client, so wait out a 429 instead of failing.
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 1000));
    response = await fetch(base + path, {
      method,
      signal: AbortSignal.timeout(20000),
      headers: {
        Accept: "application/json",
        ...(token && { Authorization: token }),
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body),
    });
    if (response.status !== 429) break;
  }
  const data = await response.json().catch(() => null);
  log(`${method} ${path} -> ${response.status} (${Date.now() - started} ms)`);
  if (response.status !== expect) {
    const service = Object.entries(services).find(([prefix]) => path.startsWith(prefix))?.[1];
    const upstream = response.status === 503 && service ? ` ${service} looks unavailable.` : "";
    assert.fail(`${method} ${path}: expected ${expect}, got ${response.status}.${upstream} ${data?.message ?? ""}`.trim());
  }
  return data;
}

async function signIn() {
  let identity = process.env.INTAKELY_EMAIL;
  let password = process.env.INTAKELY_PASSWORD;
  if (!identity || !password) {
    identity = `intakely-smoke-${randomBytes(8).toString("hex")}@example.com`;
    password = randomBytes(18).toString("hex");
    await call("/api/collections/users/records", {
      method: "POST",
      body: { name: "Explore Smoke", email: identity, password, passwordConfirm: password },
    });
  }
  const { token } = await call("/api/collections/users/auth-with-password", {
    method: "POST",
    body: { identity, password },
  });
  return token;
}

function assertPoint(point, label) {
  assert(Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90, label + " latitude");
  assert(Number.isFinite(point?.lng) && Math.abs(point.lng) <= 180, label + " longitude");
}

// The gateway and PocketBase must reject these before any partner API is called.
await call(routes + "/estimate", { method: "POST", body: { origin, destination: fallbackDestination, weightKg: 68 }, expect: 401 });
await call(trails, { expect: 401 });
await call(routes + "/estimate", { expect: 403 });

const token = await signIn();

await call(routes + "/estimate", { method: "POST", token, body: { origin, destination: { lat: 95, lng: 0 }, weightKg: 68 }, expect: 400 });
await call(routes + "/estimate", { method: "POST", token, body: { origin, destination: fallbackDestination, weightKg: 10 }, expect: 400 });
await call(routes + "/terrain", { method: "POST", token, body: { origin }, expect: 400 });
await call(trails + "?min_kcal=300&max_kcal=100", { token, expect: 400 });
await call(trails + "?min_kcal=abc", { token, expect: 400 });
await call(trails + "/nearby", { method: "POST", token, body: { ...origin, radiusM: -1 }, expect: 400 });

// Nusajalur: trail catalog and stops near the starting point.
const catalog = await call(trails, { token });
assert(Array.isArray(catalog.trails), "trails list");
for (const trail of catalog.trails) assert.equal(typeof trail.id, typeof catalog.trails[0].id, "trail id");
log(`Nusajalur returned ${catalog.trails.length} trail(s) in ${[...new Set(catalog.trails.map((trail) => trail.city))].join(", ")}.`);

const { stops } = await call(trails + "/nearby", { method: "POST", token, body: { ...origin, radiusM: 5000 } });
assert(Array.isArray(stops), "stops list");
stops.forEach((stop) => assertPoint(stop.point, "stop " + stop.name));
log(`Nusajalur returned ${stops.length} stop(s) within 5 km.`);

// FullyFilled: estimate a route to a nearby stop, as the app does, or to the fallback point.
const stop = stops.find((item) => item.distanceM >= 300);
const destination = stop ? stop.point : fallbackDestination;
log("Estimating a route to " + (stop ? `stop "${stop.name}"` : "the fallback destination") + ".");

const estimate = await call(routes + "/estimate", { method: "POST", token, body: { origin, destination, weightKg: 68 } });
assert(Number.isFinite(estimate.distanceM) && estimate.distanceM > 0, "route distance");
assert.equal(estimate.route.geometry.type, "LineString");
assert.deepEqual(estimate.activities.map((item) => item.activity).sort(), ["jog", "run", "walk"]);
log(`FullyFilled route is ${Math.round(estimate.distanceM)} m; walking burns about ${Math.round(estimate.activities.find((item) => item.activity === "walk").caloriesKcal)} kcal.`);

const { terrain } = await call(routes + "/terrain", { method: "POST", token, body: { origin, destination } });
assert(["flat", "moderate", "hilly"].includes(terrain.level), "terrain level");
log(`FullyFilled terrain is ${terrain.level}.`);

console.log("Explore auth, validation, Nusajalur trails and stops, and FullyFilled route and terrain passed.");
