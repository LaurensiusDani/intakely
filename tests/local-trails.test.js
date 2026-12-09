/** @jest-environment node */
const { ApiError, createLoader, thrown } = require("./helpers/pocketbase");

function backend(send, key = "fixture-key") {
  const handlers = new Map();
  const authenticated = {};
  const store = new Map();
  const logs = [];
  const clock = { now: 0 };
  const load = createLoader({
    ApiError, BadRequestError: Error,
    Date: { now: () => clock.now },
    $app: {
      store: () => ({ get: name => store.get(name), set: (name, value) => store.set(name, value) }),
      logger: () => ({ warn: (...entry) => logs.push(entry) }),
    },
    $os: { getenv: (name) => name === "NUSAJALUR_API_KEY" ? key : "" }, $http: { send },
    $apis: { requireAuth(collection) { expect(collection).toBe("users"); return authenticated; } },
    routerAdd(method, path, handler, middleware) {
      expect(middleware).toBe(authenticated);
      handlers.set(method + " " + path.split("/api/intakely/explore/")[1], handler);
    },
  });
  load("../backend/pb_hooks/local-trails.pb.js");
  const request = (name, input = {}) => handlers.get(name)({
    request: { url: { query: () => new URLSearchParams(input) } },
    requestInfo: () => ({ body: input }),
    json: (status, body) => { expect(status).toBe(200); return JSON.parse(JSON.stringify(body)); },
  });
  return Object.assign(request, { logs, clock });
}

const unexpected = () => { throw new Error("Unexpected upstream call"); };

test("catalog forwards documented calorie filters and maps measured fields", () => {
  const request = backend(options => {
    expect(options.method).toBe("GET");
    expect(options.headers["X-API-Key"]).toBe("fixture-key");
    const url = new URL(options.url);
    expect(url.origin + url.pathname).toBe("https://matchabaobei.stei.fun/api/v1/public/measured-trails");
    expect(url.searchParams.get("min_kcal")).toBe("0");
    expect(url.searchParams.get("max_kcal")).toBe("500");
    return { statusCode: 200, json: { trails: [{ trail_id: "test", title: "City Trail", city: "Bandung",
      theme: "Cultural", description: "A short walk", difficulty: "Easy", distance_km: 2,
      est_duration_min: 25, est_steps: 2500, est_kcal: 104, waypoints_count: 2 }] } };
  });
  const { trails: [trail] } = request("GET local-trails", { min_kcal: "0", max_kcal: "500" });
  expect(trail).toEqual({ id: "test", title: "City Trail", city: "Bandung", theme: "Cultural",
    description: "A short walk", difficulty: "Easy", distanceKm: 2, durationMin: 25, steps: 2500, caloriesKcal: 104, stopsCount: 2 });
});

test("nearby converts longitude to Nusajalur's lon and restores it for Activity Routes", () => {
  const request = backend(options => {
    const url = new URL(options.url);
    expect(url.pathname).toBe("/api/v1/public/destinations-nearby");
    expect(Object.fromEntries(url.searchParams)).toEqual({ lat: "-6.9", lon: "107.6", radius_m: "1000" });
    return { statusCode: 200, json: { destinations: [{ waypoint_id: "a", name: "Kopi Hutan", lat: -6.901, lon: 107.601,
      trail_title: "City Trail", distance_m: 180, umkm_name: "Kopi Hutan", promo_teaser: "10% off" }] } };
  });
  expect(request("POST local-trails/nearby", { lat: -6.9, lng: 107.6 })).toEqual({
    stops: [{ id: "a", name: "Kopi Hutan", point: { lat: -6.901, lng: 107.601 },
      trailTitle: "City Trail", distanceM: 180, businessName: "Kopi Hutan", promotion: "10% off" }],
  });
});

test("invalid searches stop before contacting Nusajalur", () => {
  expect(() => backend(unexpected)("GET local-trails", { min_kcal: "500", max_kcal: "100" })).toThrow(/Minimum/);
  expect(() => backend(unexpected)("POST local-trails/nearby", { lat: 0, lng: 181 })).toThrow(/coordinates/);
  expect(() => backend(unexpected)("POST local-trails/nearby", { lat: -6.9, lng: 107.6, radiusM: 5001 })).toThrow(/radius/);
});

test.each([
  ["a missing API key", 503, unexpected, ""],
  ["rate limiting", 429, () => ({ statusCode: 429 }), undefined],
  ["a rejected key", 503, () => ({ statusCode: 401 }), undefined],
  ["a malformed success", 503, () => ({ statusCode: 200, json: {} }), undefined],
])("maps Nusajalur %s to HTTP %i", (_, status, send, key) => {
  expect(thrown(() => backend(send, key)("GET local-trails"))).toMatchObject({ status });
});

test("an empty catalog is a valid answer", () => {
  expect(backend(() => ({ statusCode: 200, json: { trails: [] } }))("GET local-trails")).toEqual({ trails: [] });
});

test("the unfiltered catalog is cached and served stale while Nusajalur fails", () => {
  const minute = 60 * 1000;
  let upstream = () => ({ statusCode: 200, json: { trails: [{ trail_id: "a", title: "City Trail", theme: "Sejarah" }] } });
  let calls = 0;
  const request = backend(options => { calls++; return upstream(options); });

  expect(request("GET local-trails").trails[0].id).toBe("a");
  request.clock.now = 9 * minute;
  expect(request("GET local-trails").stale).toBeUndefined();
  expect(calls).toBe(1); // a fresh copy answers without calling Nusajalur

  upstream = () => ({ statusCode: 502 });
  request.clock.now = 11 * minute;
  expect(request("GET local-trails")).toEqual({ trails: [{ id: "a", title: "City Trail", theme: "Sejarah" }], stale: true });
  expect(calls).toBe(2);
  upstream = () => { throw new Error("context deadline exceeded"); };
  expect(request("GET local-trails").stale).toBe(true);

  request.clock.now = 25 * 60 * minute;
  expect(thrown(() => request("GET local-trails"))).toMatchObject({ status: 503 });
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
  expect(calls).toBe(4);
});

test("failures are logged with status and reason but never the key or the user's location", () => {
  const request = backend(() => ({ statusCode: 401, json: { error: { code: "INVALID_API_KEY" } } }));
  expect(thrown(() => request("POST local-trails/nearby", { lat: -6.912345, lng: 107.654321 }))).toMatchObject({ status: 503 });
  expect(request.logs).toEqual([["Partner API call failed",
    "service", "nusajalur", "endpoint", "destinations-nearby", "status", 401, "code", "INVALID_API_KEY"]]);

  const offline = backend(() => { throw new Error('Get "https://x/?lat=-6.912345&lon=107.654321": dial tcp: no such host'); });
  expect(thrown(() => offline("POST local-trails/nearby", { lat: -6.912345, lng: 107.654321 }))).toMatchObject({ status: 503 });
  expect(offline.logs[0].slice(-2)).toEqual(["reason", "network"]);
  expect(JSON.stringify([...request.logs, ...offline.logs])).not.toMatch(/fixture-key|6\.912345|107\.654321/);
});
