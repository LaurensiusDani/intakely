/** @jest-environment node */
const { createHash, timingSafeEqual } = require("node:crypto");
const { ApiError, createLoader, thrown } = require("./helpers/pocketbase");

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

function lookup(key, query, { hashes = [sha256(first), sha256(second)], usdaKey = "usda-key", foods = [tempeh], partnerLimit = "" } = {}) {
  let route;
  const env = { INTAKELY_PARTNER_KEY_HASHES: hashes.join(","), USDA_API_KEY: usdaKey, USDA_PARTNER_HOURLY_LIMIT: partnerLimit };
  const store = new Map();
  const load = createLoader({
    routerAdd(method, path, handler) {
      expect(method).toBe("GET");
      expect(path).toBe("/api/v1/ingredients");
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
        expect(options.url).toBe("https://api.nal.usda.gov/fdc/v1/foods/search");
        return { statusCode: 200, json: { foods } };
      },
    },
    $security: {
      sha256,
      equal: (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b)),
    },
  });
  load("../backend/pb_hooks/ingredients.pb.js");
  return route({
    request: { header: new Headers({ "X-API-Key": key }), url: { query: () => new URLSearchParams({ q: query }) } },
    json(status, body) {
      expect(status).toBe(200);
      return JSON.parse(JSON.stringify(body));
    },
  });
}

test("the partner route returns USDA nutrition and an empty list for no matches", () => {
  expect(lookup(first, " TEMPEH ")).toEqual({
    source: "usda",
    items: [{ id: "174272", fdcId: 174272, name: "Tempeh", per100g: { caloriesKcal: 192, proteinG: 20.3, fatG: 10.8, carbsG: 7.64 } }],
  });
  expect(lookup(second, "broccoli", { foods: [] })).toEqual({ source: "usda", items: [] });
  expect(() => lookup(first, "")).toThrow(BadRequest);
  expect(() => lookup(first, "x".repeat(101))).toThrow(BadRequest);
});

test("without a USDA key the partner route answers 503 instead of sample data", () => {
  expect(thrown(() => lookup(first, "tempeh", { usdaKey: "" }))).toMatchObject({ status: 503 });
});

test("only configured partner keys are accepted, and one can be revoked independently", () => {
  expect(() => lookup("", "tempeh")).toThrow(Unauthorized);
  expect(() => lookup("c".repeat(64), "tempeh")).toThrow(Unauthorized);
  expect(() => lookup(first, "tempeh", { hashes: [] })).toThrow(Unauthorized);
  expect(() => lookup(first, "tempeh", { hashes: [sha256(second)] })).toThrow(Unauthorized);
  expect(lookup(second, "tempeh", { hashes: [sha256(second)] }).items).toHaveLength(1);
});

test("partner key hashes match regardless of letter case in the environment", () => {
  expect(lookup(first, "tempeh", { hashes: [" " + sha256(first).toUpperCase() + " "] }).items).toHaveLength(1);
});

test("the partner lookup counts against the partners' USDA share", () => {
  expect(thrown(() => lookup(first, "tempeh", { partnerLimit: "0" }))).toMatchObject({ status: 429 });
});
