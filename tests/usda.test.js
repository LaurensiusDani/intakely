/** @jest-environment node */
const { ApiError, createLoader, thrown } = require("./helpers/pocketbase");

function catalog(send, quota = { store: new Map(), now: 0, limit: "" }) {
  const load = createLoader({
    $os: { getenv: name => name === "USDA_PARTNER_HOURLY_LIMIT" ? quota.limit : "test" }, $http: { send },
    ApiError, BadRequestError: Error, NotFoundError: Error,
    Date: { now: () => quota.now },
    $app: { store: () => ({ get: key => quota.store.get(key), set: (key, value) => quota.store.set(key, value) }) },
  });
  return load("../backend/src/application/catalog/ingredients.js");
}

test("search cleans input and preserves alternatives, zero, missing macros and kcal units", () => {
  const service = catalog(req => {
    expect(JSON.parse(req.body).query).toBe("chicken breast");
    return { statusCode: 200, json: { foods: [1, 2].map(fdcId => ({
      fdcId, description: "Chicken", foodNutrients: [
        { nutrientId: 1008, unitName: "kJ", value: 440 },
        { nutrientId: 2048, unitName: "KCAL", value: 105 },
        { nutrientId: 1004, unitName: "G", value: 0 }],
    })) } };
  });
  const result = service.search(" chicken   breast ");
  expect(result.items).toHaveLength(2);
  expect({ ...result.items[0].per100g }).toEqual({ caloriesKcal: 105, proteinG: null, fatG: 0, carbsG: null });
});

test("comparison uses selected order and propagates unknown values", () => {
  const service = catalog(() => ({ statusCode: 200, json: [2, 1].map(fdcId => ({
    fdcId, dataType: "Foundation", description: "Food", foodNutrients: [
      { nutrient: { id: 1003, unitName: "g" }, amount: fdcId * 5 }],
  })) }));
  expect({ ...service.compare("2", "1").differencePer100g })
    .toEqual({ caloriesKcal: null, proteinG: -5, fatG: null, carbsG: null });
  expect(() => service.compare("1", "1")).toThrow();
});

test("compare resolves cleaned names, prioritizes exact names and honors nutrient preferences", () => {
  const service = catalog(req => {
    const { query } = JSON.parse(req.body);
    const food = (fdcId, description, protein, fat) => ({ fdcId, description, foodNutrients: [
      { nutrientId: 1003, unitName: "G", value: protein }, { nutrientId: 1004, unitName: "G", value: fat },
    ] });
    const foods = query === "chicken breast" ? [food(1, "Chicken breast soup", 2, 1), food(2, "Chicken, breast", 25, 5)] :
      query === "tempeh" ? [food(3, "Tempeh, cooked", 19, 3)] : [food(4, "Unrelated", 10, 4)];
    return { statusCode: 200, json: { foods } };
  });
  const compare = criteria => service.compare(" chicken   breast ", "tempeh", criteria);
  expect(compare("proteinG:higher").winnerFdcId).toBe(2);
  expect(compare("proteinG:higher,fatG:lower").outcome).toBe("tradeoff");
  expect(compare("caloriesKcal:lower").outcome).toBe("insufficient_data");
  expect(compare().differencePer100g.proteinG).toBe(-6);
  expect(() => service.compare("tempeh", "xyz")).toThrow(/second: xyz/);
  expect(() => compare("proteinG:higher,proteinG:lower")).toThrow();
});

test("partner calls draw on an hourly USDA share that the app's own search does not touch", () => {
  const quota = { store: new Map(), now: 0, limit: "2" };
  let calls = 0;
  const service = catalog(req => {
    calls++;
    const { query } = JSON.parse(req.body);
    return { statusCode: 200, json: { foods: [{ fdcId: query.length, description: query, foodNutrients: [] }] } };
  }, quota);
  const partner = { partner: true };

  service.search("tempeh");
  service.search("tempeh");
  expect(calls).toBe(2);
  expect(() => service.search("", partner)).toThrow(/1 to 100/);
  service.compare("tofu", "tempeh", undefined, partner);
  expect(calls).toBe(4); // a name comparison makes two USDA searches

  const refused = thrown(() => service.search("tempeh", partner));
  expect(refused.status).toBe(429);
  expect(refused.message).toMatch(/Try again in 60 min/);
  expect(calls).toBe(4); // a refused partner request never reaches USDA
  expect(service.search("tempeh").items).toHaveLength(1); // the app keeps searching

  quota.now = 60 * 60 * 1000;
  expect(service.search("tempeh", partner).items).toHaveLength(1); // the share resets each hour
  quota.limit = "0";
  expect(thrown(() => service.search("tempeh", partner))).toMatchObject({ status: 429 });
});
