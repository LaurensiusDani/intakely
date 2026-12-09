/** @jest-environment node */
import { normalizeFood, searchUrl } from "../backend/src/infrastructure/usda/diary-food.js";

const nutrients = (values) => Object.entries(values).map(([nutrientNumber, [value, unitName]]) => ({ nutrientNumber, value, unitName }));

test("survey foods use their first named measure as the default serving", () => {
  expect(normalizeFood({
    fdcId: 2708402, dataType: "Survey (FNDDS)", description: "Rice, cooked, NFS",
    foodNutrients: nutrients({ 203: [2.67, "G"], 204: [0.28, "G"], 205: [27.99, "G"], 208: [129, "KCAL"] }),
    foodMeasures: [
      { disseminationText: "1 oz, dry, yields", gramWeight: 100 },
      { disseminationText: "Quantity not specified", gramWeight: 118 },
      { disseminationText: "1 cup, cooked", gramWeight: 158 },
    ],
  })).toEqual({
    fdcId: 2708402, name: "Rice, cooked, NFS", brand: null, referenceUnit: "g", referenceQuantity: 100,
    referenceCaloriesKcal: 129, referenceProteinG: 2.67, referenceCarbsG: 27.99, referenceFatG: 0.28,
    servingQuantity: 158, servingLabel: "1 cup, cooked",
  });
});

test("branded foods use the label serving and keep missing macros unavailable", () => {
  const food = normalizeFood({
    fdcId: 2032401, dataType: "Branded", description: "INDOFOOD, SAMBAL GORENG INSTANT SEASONING MIX",
    brandOwner: "Pt Indofood Sukses Makmur Tbk", servingSize: 9, servingSizeUnit: "g", householdServingFullText: "9 GRM",
    foodNutrients: nutrients({ 203: [11.1, "G"], 208: [222, "KCAL"] }),
  });
  expect(food.name).toBe("Indofood, sambal goreng instant seasoning mix");
  expect(food.brand).toBe("Pt Indofood Sukses Makmur Tbk");
  expect([food.servingQuantity, food.servingLabel]).toEqual([9, "9 GRM"]);
  expect([food.referenceCarbsG, food.referenceFatG]).toEqual([null, null]);
});

test("branded drinks are stated per 100 ml", () => {
  const food = normalizeFood({
    fdcId: 1, dataType: "Branded", description: "Tea", servingSize: 250, servingSizeUnit: "MLT",
    foodNutrients: nutrients({ 208: [30, "KCAL"] }),
  });
  expect([food.referenceUnit, food.servingQuantity, food.servingLabel]).toEqual(["ml", 250, "250 ml"]);
});

test("foods without energy in kcal are left out, and Atwater energy is a fallback", () => {
  expect(normalizeFood({ fdcId: 2, dataType: "SR Legacy", description: "X", foodNutrients: nutrients({ 268: [500, "kJ"] }) })).toBeNull();
  const food = normalizeFood({ fdcId: 3, dataType: "Foundation", description: "Y", foodNutrients: nutrients({ 958: [120, "KCAL"] }) });
  expect(food.referenceCaloriesKcal).toBe(120);
  expect(food.servingQuantity).toBeNull();
});

test("search queries are encoded and data types stay comma separated", () => {
  const url = searchUrl("nasi & ayam", "KEY");
  expect(url).toMatch(/query=nasi%20%26%20ayam&/);
  expect(url).toMatch(/dataType=Survey%20\(FNDDS\),Foundation,SR%20Legacy,Branded&/);
});
