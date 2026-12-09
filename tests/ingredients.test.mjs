import assert from "node:assert/strict";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const first = "a".repeat(64);
const second = "b".repeat(64);
const tempeh = {
  fdcId: 174272, description: "Tempeh", dataType: "SR Legacy",
  foodNutrients: [
    { nutrientId: 1008, unitName: "KCAL", value: 192 },
    { nutrientId: 1003, unitName: "G", value: 20.3 },
    { nutrientId: 1004, unitName: "G", value: 10.8 },
    { nutrientId: 1005, unitName: "G", value: 7.64 },
  ],
};

class Unauthorized extends Error {}
class BadRequest extends Error {}
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function lookup(key, query, { hashes = [sha256(first), sha256(second)], usdaKey = "usda-key", foods = [tempeh], partnerLimit = "" } = {}) {
  let route;
  const env = { INTAKELY_PARTNER_KEY_HASHES: hashes.join(","), USDA_API_KEY: usdaKey, USDA_PARTNER_HOURLY_LIMIT: partnerLimit };
  const store = new Map();
  const context = {
    __hooks: "../backend/pb_hooks",
    routerAdd(method, path, handler) {
      assert.equal(method, "GET");
      assert.equal(path, "/api/v1/ingredients");
      route = handler;
    },
    UnauthorizedError: Unauthorized,
    BadRequestError: BadRequest,
    NotFoundError: Error,
    ApiError,
    $app: { store: () => ({ get: name => store.get(name), set: (name, value) => store.set(name, value) }) },
    $os: { getenv: name => env[name] ?? "" },
    $http: {
      send(options) {
        assert.equal(options.url, "https://api.nal.usda.gov/fdc/v1/foods/search");
        return { statusCode: 200, json: { foods } };
      },
    },
    $security: {
      sha256,
      equal: (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b)),
    },
  };
  function load(path) {
    const module = { exports: {} };
    runInNewContext(readFileSync(new URL(path, import.meta.url), "utf8"), { ...context, module, require: load });
    return module.exports;
  }
  load("../backend/pb_hooks/ingredients.pb.js");
  return route({
    request: { header: new Headers({ "X-API-Key": key }), url: { query: () => new URLSearchParams({ q: query }) } },
    json(status, body) {
      assert.equal(status, 200);
      return JSON.parse(JSON.stringify(body));
    },
  });
}

test("the partner route returns USDA nutrition and an empty list for no matches", () => {
  assert.deepEqual(lookup(first, " TEMPEH "), {
    source: "usda",
    items: [{ id: "174272", fdcId: 174272, name: "Tempeh", per100g: { caloriesKcal: 192, proteinG: 20.3, fatG: 10.8, carbsG: 7.64 } }],
  });
  assert.deepEqual(lookup(second, "broccoli", { foods: [] }), { source: "usda", items: [] });
  assert.throws(() => lookup(first, ""), BadRequest);
  assert.throws(() => lookup(first, "x".repeat(101)), BadRequest);
});

test("without a USDA key the partner route answers 503 instead of sample data", () => {
  assert.throws(() => lookup(first, "tempeh", { usdaKey: "" }), { status: 503 });
});

test("only configured partner keys are accepted, and one can be revoked independently", () => {
  assert.throws(() => lookup("", "tempeh"), Unauthorized);
  assert.throws(() => lookup("c".repeat(64), "tempeh"), Unauthorized);
  assert.throws(() => lookup(first, "tempeh", { hashes: [] }), Unauthorized);
  assert.throws(() => lookup(first, "tempeh", { hashes: [sha256(second)] }), Unauthorized);
  assert.equal(lookup(second, "tempeh", { hashes: [sha256(second)] }).items.length, 1);
});

test("partner key hashes match regardless of letter case in the environment", () => {
  assert.equal(lookup(first, "tempeh", { hashes: [" " + sha256(first).toUpperCase() + " "] }).items.length, 1);
});

test("the partner lookup counts against the partners' USDA share", () => {
  assert.throws(() => lookup(first, "tempeh", { partnerLimit: "0" }), { status: 429 });
});
