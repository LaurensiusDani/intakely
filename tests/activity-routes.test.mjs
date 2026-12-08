import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const origin = { lat: -6.8915, lng: 107.6098 };
const destination = { lat: -6.9025, lng: 107.6186 };
const input = { origin, destination, weightKg: 68 };

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function integration(send, key = "fake-key") {
  const context = { __hooks: "../backend/pb_hooks", BadRequestError: Error, ApiError,
    $os: { getenv: () => key }, $http: { send } };
  function load(path, additions = {}) {
    const module = { exports: {} };
    runInNewContext(readFileSync(new URL(path, import.meta.url), "utf8"),
      { ...context, ...additions, module, require: load });
    return module.exports;
  }

  const handlers = {};
  const requireAuth = {};
  load("../backend/pb_hooks/activity-routes.pb.js", {
    $apis: { requireAuth: (collection) => {
      assert.equal(collection, "users");
      return requireAuth;
    } },
    routerAdd(method, path, handler, middleware) {
      assert.equal(method, "POST");
      assert.equal(middleware, requireAuth);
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
    assert.equal(options.method, "POST");
    assert.equal(options.headers["X-API-Key"], "fake-key");
    const sent = JSON.parse(options.body);
    if (options.url === "https://inggrisbng2.stei.site/api/walk-plans/estimate") {
      assert.deepEqual(sent, input);
      return { statusCode: 200, json: estimate };
    }
    assert.equal(options.url, "https://inggrisbng2.stei.site/api/walk-plans/terrain");
    assert.deepEqual(sent, { origin, destination });
    return { statusCode: 200, json: terrain };
  });
  assert.deepEqual(route("estimate", { ...input, user: "ignored" }), { httpStatus: 200, response: estimate });
  assert.deepEqual(route("terrain", input), { httpStatus: 200, response: terrain });
});

test("bad coordinates, invalid weight, and missing credentials stop before the upstream request", () => {
  const unexpected = () => assert.fail("Unexpected upstream request");
  const route = integration(unexpected);
  assert.throws(() => route("estimate", { ...input, weightKg: 301 }), /20 to 300/);
  assert.throws(() => route("terrain", { ...input, origin: { lat: "0", lng: 0 } }), /valid starting point/);
  assert.throws(() => integration(unexpected, "")("estimate", input), { status: 503 });
});

test("maps no route and rate limiting while treating bad upstream responses and keys as service errors", () => {
  for (const [response, status] of [
    [{ statusCode: 422, json: { error: { code: "ROUTE_NOT_FOUND" } } }, 422],
    [{ statusCode: 429 }, 429],
    [{ statusCode: 200, json: { activities: [] } }, 503],
    [{ statusCode: 401 }, 503],
    [{ statusCode: 502 }, 503],
  ]) {
    assert.throws(() => integration(() => response)("estimate", input), { status });
  }
  assert.throws(() => integration(() => { throw new Error("timeout"); })("terrain", input), { status: 503 });
});
