import { dailyProtein, entryUnits, nutritionAtQuantity, parseDiaryDecimal, portionText, quantityInUnit, validPortionQuantity } from "../src/diary/nutrition";
import { createDiaryRecordId } from "../src/diary/recordId";
import { amountInReferenceUnit, referenceForEntry, scaledCalories } from "../backend/src/domain/diary/portion.js";

const chicken = { name: "Dada Ayam", quantity: 1, unit: "serving", caloriesKcal: 20 };

test("client-generated retry IDs satisfy the PocketBase and gateway record ID format", () => {
  expect(createDiaryRecordId()).toMatch(/^[a-z0-9]{15}$/);
});

test("new entries preserve the food label while older clients can post total calories", () => {
  expect(referenceForEntry(chicken)).toEqual({
    quantity: 1, calories: 20, consumedCalories: 20, unit: "serving", servingQuantity: 0,
  });
  expect(referenceForEntry({
    quantity: 300, unit: "ml", referenceQuantity: 200, referenceCaloriesKcal: 120, caloriesKcal: 1,
  })).toEqual({ quantity: 200, calories: 120, consumedCalories: 180, unit: "ml", servingQuantity: 0 });
  expect(referenceForEntry({ quantity: 300, referenceQuantity: 200, caloriesKcal: 180 })).toBeNull();
  expect(referenceForEntry({ quantity: 1, referenceQuantity: 0, referenceCaloriesKcal: 0 })).toBeNull();
  expect(referenceForEntry({ quantity: 300, referenceQuantity: 1, referenceCaloriesKcal: 1000 })).toBeNull();
});

test("portion inputs accept decimal commas and refuse zero and invalid notation", () => {
  expect(parseDiaryDecimal(" 1,5 ")).toBe(1.5);
  expect(parseDiaryDecimal("0")).toBe(0);
  expect(validPortionQuantity(parseDiaryDecimal("0"))).toBe(false);
  expect(validPortionQuantity(parseDiaryDecimal(""))).toBe(false);
  expect(validPortionQuantity(parseDiaryDecimal("0x10"))).toBe(false);
});

test("old diary entries can scale calories with unavailable macros", () => {
  expect(nutritionAtQuantity(chicken, 2)).toEqual({
    caloriesKcal: 40, proteinGrams: null, carbsGrams: null, fatGrams: null,
  });
});

test("changing a portion uses the reference nutrition after prior edits", () => {
  const drink = {
    quantity: 300, unit: "ml", caloriesKcal: 180, referenceQuantity: 200, referenceCaloriesKcal: 120,
    referenceProteinG: 10, referenceCarbsG: 0, referenceFatG: -1,
  };
  const expected = scaledCalories(250, drink.referenceQuantity, drink.referenceCaloriesKcal);
  expect(expected).toBe(150);
  expect(nutritionAtQuantity(drink, 250)).toEqual({
    caloriesKcal: expected, proteinGrams: 12.5, carbsGrams: 0, fatGrams: null,
  });
});

test("protein remaining uses complete data and clamps at zero", () => {
  const measured = { ...chicken, referenceProteinG: 10 };
  const trackedZero = { ...chicken, referenceProteinG: 0 };
  expect(dailyProtein([measured, trackedZero], 35)).toEqual({
    recordedGrams: 10, partial: false, known: 2, leftGrams: 25,
  });
  expect(dailyProtein([measured], 4).leftGrams).toBe(0);
  expect(dailyProtein([measured], null).leftGrams).toBeNull();
  expect(dailyProtein([measured, chicken], 35)).toEqual({
    recordedGrams: 10, partial: true, known: 1, leftGrams: null,
  });
});

const rice = {
  quantity: 1, unit: "serving", caloriesKcal: 203.82, referenceUnit: "g", referenceQuantity: 100,
  referenceCaloriesKcal: 129, referenceProteinG: 2.67, servingQuantity: 158, servingLabel: "1 cup, cooked",
};

test("searched foods log a named serving against nutrition per 100 g", () => {
  expect(amountInReferenceUnit(2, "serving", "g", 158)).toBe(316);
  expect(amountInReferenceUnit(50, "g", "g", 158)).toBe(50);
  expect(amountInReferenceUnit(50, "ml", "g", 158)).toBeNull();
  expect(amountInReferenceUnit(1, "serving", "g", 0)).toBeNull();
  const saved = referenceForEntry({ ...rice, caloriesKcal: 1 });
  expect(saved.consumedCalories).toBe(158 / 100 * 129);
  expect(saved.servingQuantity).toBe(158);
  expect(referenceForEntry({ ...rice, referenceUnit: "serving" })).toBeNull();
  expect(referenceForEntry({ ...rice, servingQuantity: 0 })).toBeNull();
  expect(referenceForEntry({ ...rice, referenceUnit: "cup" })).toBeNull();
});

test("entry units convert between a named serving and grams", () => {
  expect(entryUnits(rice)).toEqual(["serving", "g"]);
  expect(entryUnits(chicken)).toEqual(["serving"]);
  expect(quantityInUnit(rice, 2, "serving", "g")).toBe(316);
  expect(quantityInUnit(rice, 79, "g", "serving")).toBe(0.5);
  expect(nutritionAtQuantity(rice, 79, "g").caloriesKcal).toBe(79 / 100 * 129);
  expect(nutritionAtQuantity(rice).caloriesKcal).toBe(158 / 100 * 129);
  expect(portionText(rice)).toBe("1 serving (1 cup, cooked)");
  expect(portionText({ ...rice, quantity: 2 })).toBe("2 servings (1 cup, cooked)");
  expect(portionText({ ...rice, quantity: 150, unit: "g" })).toBe("150 g");
  expect(portionText(chicken)).toBe("1 serving");
});
