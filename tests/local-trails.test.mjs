import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function backend(send, key = "fixture-key") {
  const handlers = new Map();
  const authenticated = {};
  const store = new Map();
  const logs = [];
  const clock = { now: 0 };
  const context = {
    __hooks: "../backend/pb_hooks", ApiError, BadRequestError: Error,
    Date: { now: () => clock.now },
    $app: {
      store: () => ({ get: name => store.get(name), set: (name, value) => store.set(name, value) }),
      logger: () => ({ warn: (...entry) => logs.push(entry) }),
    },
    $os: { getenv: (name) => name === "NUSAJALUR_API_KEY" ? key : "" }, $http: { send },
    $apis: { requireAuth(collection) { assert.equal(collection, "users"); return authenticated; } },
    routerAdd(method, path, handler, middleware) {
      assert.equal(middleware, authenticated);
      handlers.set(method + " " + path.split("/api/intakely/explore/")[1], handler);
    },
  };
  function load(path) {
    const module = { exports: {} };
    runInNewContext(readFileSync(new URL(path, import.meta.url), "utf8"), { ...context, module, require: load });
    return module.exports;
  }
  load("../backend/pb_hooks/local-trails.pb.js");
  const request = (name, input = {}) => handlers.get(name)({
    request: { url: { query: () => new URLSearchParams(input) } },
    requestInfo: () => ({ body: input }),
    json: (status, body) => { assert.equal(status, 200); return JSON.parse(JSON.stringify(body)); },
  });
  return Object.assign(request, { logs, clock });
}

test("catalog forwards documented calorie filters and maps measured fields", () => {
  const request = backend(options => {
    assert.equal(options.method, "GET");
    assert.equal(options.headers["X-API-Key"], "fixture-key");
    const url = new URL(options.url);
    assert.equal(url.origin + url.pathname, "https://matchabaobei.stei.fun/api/v1/public/measured-trails");
    assert.equal(url.searchParams.get("min_kcal"), "0");
    assert.equal(url.searchParams.get("max_kcal"), "500");
    return { statusCode: 200, json: { trails: [{ trail_id: "test", title: "City Trail", city: "Bandung",
      theme: "Cultural", description: "A short walk", difficulty: "Easy", distance_km: 2,
      est_duration_min: 25, est_steps: 2500, est_kcal: 104, waypoints_count: 2 }] } };
  });
  const { trails: [trail] } = request("GET local-trails", { min_kcal: "0", max_kcal: "500" });
  assert.deepEqual(trail, { id: "test", title: "City Trail", city: "Bandung", theme: "Cultural",
    description: "A short walk", difficulty: "Easy", distanceKm: 2, durationMin: 25, steps: 2500, caloriesKcal: 104, stopsCount: 2 });
});

test("nearby converts longitude to Salma's lon and restores it for Activity Routes", () => {
  const request = backend(options => {
    const url = new URL(options.url);
    assert.equal(url.pathname, "/api/v1/public/destinations-nearby");
    assert.deepEqual(Object.fromEntries(url.searchParams), { lat: "-6.9", lon: "107.6", radius_m: "1000" });
    return { statusCode: 200, json: { destinations: [{ waypoint_id: "a", name: "Kopi Hutan", lat: -6.901, lon: 107.601,
      trail_title: "City Trail", distance_m: 180, umkm_name: "Kopi Hutan", promo_teaser: "10% off" }] } };
  });
  assert.deepEqual(request("POST local-trails/nearby", { lat: -6.9, lng: 107.6 }), {
    stops: [{ id: "a", name: "Kopi Hutan", point: { lat: -6.901, lng: 107.601 },
      trailTitle: "City Trail", distanceM: 180, businessName: "Kopi Hutan", promotion: "10% off" }],
  });
});

test("invalid searches stop before contacting Nusajalur and provider failures have safe statuses", () => {
  const fail = () => assert.fail("Unexpected upstream call");
  assert.throws(() => backend(fail)("GET local-trails", { min_kcal: "500", max_kcal: "100" }), /Minimum/);
  assert.throws(() => backend(fail)("POST local-trails/nearby", { lat: 0, lng: 181 }), /coordinates/);
  assert.throws(() => backend(fail)("POST local-trails/nearby", { lat: -6.9, lng: 107.6, radiusM: 5001 }), /radius/);
  assert.throws(() => backend(fail, "")("GET local-trails"), { status: 503 });
  assert.throws(() => backend(() => ({ statusCode: 429 }))("GET local-trails"), { status: 429 });
  assert.throws(() => backend(() => ({ statusCode: 401 }))("GET local-trails"), { status: 503 });
  assert.throws(() => backend(() => ({ statusCode: 200, json: {} }))("GET local-trails"), { status: 503 });
  assert.deepEqual(backend(() => ({ statusCode: 200, json: { trails: [] } }))("GET local-trails"), { trails: [] });
});

test("the unfiltered catalog is cached and served stale while Nusajalur fails", () => {
  const minute = 60 * 1000;
  let upstream = () => ({ statusCode: 200, json: { trails: [{ trail_id: "a", title: "City Trail", theme: "Sejarah" }] } });
  let calls = 0;
  const request = backend(options => { calls++; return upstream(options); });

  assert.equal(request("GET local-trails").trails[0].id, "a");
  request.clock.now = 9 * minute;
  assert.equal(request("GET local-trails").stale, undefined);
  assert.equal(calls, 1, "a fresh copy answers without calling Nusajalur");

  upstream = () => ({ statusCode: 502 });
  request.clock.now = 11 * minute;
  assert.deepEqual(request("GET local-trails"), { trails: [{ id: "a", title: "City Trail", theme: "Sejarah" }], stale: true });
  assert.equal(calls, 2);
  upstream = () => { throw new Error("context deadline exceeded"); };
  assert.equal(request("GET local-trails").stale, true);

  request.clock.now = 25 * 60 * minute;
  assert.throws(() => request("GET local-trails"), { status: 503 });
});

test("filtered catalogs and nearby searches always ask Nusajalur", () => {
  let calls = 0;
  const request = backend(() => {
    calls++;
    return { statusCode: 200, json: { trails: [], destinations: [] } };
  });
  request("GET local-trails", { min_kcal: "100" });
  request("GET local-trails", { min_kcal: "100" });
  request("POST local-trails/nearby", { lat: -6.9, lng: 107.6 });
  request("POST local-trails/nearby", { lat: -6.9, lng: 107.6 });
  assert.equal(calls, 4);
});

test("failures are logged with status and reason but never the key or the user's location", () => {
  const request = backend(() => ({ statusCode: 401, json: { error: { code: "INVALID_API_KEY" } } }));
  assert.throws(() => request("POST local-trails/nearby", { lat: -6.912345, lng: 107.654321 }), { status: 503 });
  assert.deepEqual(request.logs, [["Partner API call failed",
    "service", "nusajalur", "endpoint", "destinations-nearby", "status", 401, "code", "INVALID_API_KEY"]]);

  const offline = backend(() => { throw new Error('Get "https://x/?lat=-6.912345&lon=107.654321": dial tcp: no such host'); });
  assert.throws(() => offline("POST local-trails/nearby", { lat: -6.912345, lng: 107.654321 }), { status: 503 });
  assert.deepEqual(offline.logs[0].slice(-2), ["reason", "network"]);
  assert.doesNotMatch(JSON.stringify([...request.logs, ...offline.logs]), /fixture-key|6\.912345|107\.654321/);
});
