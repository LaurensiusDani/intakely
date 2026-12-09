/** @jest-environment node */
const { ApiError, createLoader, thrown } = require("./helpers/pocketbase");

const origin = { lat: -6.8915, lng: 107.6098 };
const destination = { lat: -6.9025, lng: 107.6186 };
const input = { origin, destination, weightKg: 68 };

function integration(send, key = "fake-key", logs = []) {
  const load = createLoader({ BadRequestError: Error, ApiError,
    $os: { getenv: () => key }, $http: { send },
    $app: { logger: () => ({ warn: (...entry) => logs.push(entry) }) } });

  const handlers = {};
  const requireAuth = {};
  load("../backend/pb_hooks/activity-routes.pb.js", {
    $apis: { requireAuth: (collection) => {
      expect(collection).toBe("users");
      return requireAuth;
    } },
    routerAdd(method, path, handler, middleware) {
      expect(method).toBe("POST");
      expect(middleware).toBe(requireAuth);
      handlers[path.split("/").at(-1)] = handler;
    },
  });
  return (name, body) => handlers[name]({ requestInfo: () => ({ body }), json: (httpStatus, response) => ({ httpStatus, response }) });
}

test("FullyFilled routes authenticate the Intakely user and send only contract fields", () => {
  const estimate = { distanceM: 2258,
    activities: ["walk", "jog", "run"].map(activity => ({ activity, durationMin: 28, paceMinPerKm: 12.5, caloriesKcal: 111 })),
    route: { geometry: { type: "LineString", coordinates: [[origin.lng, origin.lat], [destination.lng, destination.lat]] } } };
  const terrain = { terrain: { level: "moderate", elevationGainM: 32, elevationLossM: 27 } };
  const route = integration(options => {
    expect(options.method).toBe("POST");
    expect(options.headers["X-API-Key"]).toBe("fake-key");
    const sent = JSON.parse(options.body);
    if (options.url === "https://inggrisbng2.stei.site/api/walk-plans/estimate") {
      expect(sent).toEqual(input);
      return { statusCode: 200, json: estimate };
    }
    expect(options.url).toBe("https://inggrisbng2.stei.site/api/walk-plans/terrain");
    expect(sent).toEqual({ origin, destination });
    return { statusCode: 200, json: terrain };
  });
  expect(route("estimate", { ...input, user: "ignored" })).toEqual({ httpStatus: 200, response: estimate });
  expect(route("terrain", input)).toEqual({ httpStatus: 200, response: terrain });
});

test("bad coordinates, invalid weight, and missing credentials stop before the upstream request", () => {
  const unexpected = () => { throw new Error("Unexpected upstream request"); };
  const route = integration(unexpected);
  expect(() => route("estimate", { ...input, weightKg: 301 })).toThrow(/20 to 300/);
  expect(() => route("terrain", { ...input, origin: { lat: "0", lng: 0 } })).toThrow(/valid starting point/);
  expect(thrown(() => integration(unexpected, "")("estimate", input))).toMatchObject({ status: 503 });
});

test.each([
  ["no route found", 422, { statusCode: 422, json: { error: { code: "ROUTE_NOT_FOUND" } } }],
  ["rate limiting", 429, { statusCode: 429 }],
  ["a malformed success", 503, { statusCode: 200, json: { activities: [] } }],
  ["a rejected key", 503, { statusCode: 401 }],
  ["an upstream outage", 503, { statusCode: 502 }],
])("maps FullyFilled %s to HTTP %i", (_, status, response) => {
  expect(thrown(() => integration(() => response)("estimate", input))).toMatchObject({ status });
});

test("a FullyFilled timeout becomes a 503", () => {
  const timeout = () => { throw new Error("timeout"); };
  expect(thrown(() => integration(timeout)("terrain", input))).toMatchObject({ status: 503 });
});

test("FullyFilled failures are logged with the status but without the key or coordinates", () => {
  const logs = [];
  const rejected = integration(() => ({ statusCode: 401, json: { error: { code: "UNAUTHORIZED" } } }), "secret-key", logs);
  expect(thrown(() => rejected("estimate", input))).toMatchObject({ status: 503 });
  expect(thrown(() => integration(() => ({ statusCode: 200, json: {} }), "secret-key", logs)("terrain", input))).toMatchObject({ status: 503 });
  expect(thrown(() => integration(() => { throw new Error("context deadline exceeded"); }, "secret-key", logs)("terrain", input))).toMatchObject({ status: 503 });
  expect(thrown(() => integration(() => { throw new Error("no call"); }, "", logs)("estimate", input))).toMatchObject({ status: 503 });
  expect(logs.map(entry => entry.slice(1))).toEqual([
    ["service", "fullyfilled", "endpoint", "estimate", "status", 401, "code", "UNAUTHORIZED"],
    ["service", "fullyfilled", "endpoint", "terrain", "status", 200, "code", "INVALID_RESPONSE"],
    ["service", "fullyfilled", "endpoint", "terrain", "reason", "timeout"],
    ["service", "fullyfilled", "endpoint", "estimate", "reason", "missing FULLYFILLED_API_KEY"],
  ]);
  expect(JSON.stringify(logs)).not.toMatch(/secret-key|6\.89|107\.6/);
});
