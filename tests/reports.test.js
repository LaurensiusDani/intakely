/** @jest-environment node */
import { periodDays, summarize } from "../backend/src/domain/reports/nutrition-summary.js";
import { amountInReferenceUnit } from "../backend/src/domain/diary/portion.js";

test("report periods switch at WIB midnight and weeks start on Monday", () => {
  const beforeMonday = Date.parse("2026-11-29T16:59:00Z");
  const monday = Date.parse("2026-11-29T17:00:00Z");
  expect(periodDays("today", beforeMonday)).toEqual(["2026-11-29"]);
  expect(periodDays("thisWeek", monday)).toEqual(["2026-11-30"]);
  expect(periodDays("yesterday", monday)).toEqual(["2026-11-29"]);
  expect(periodDays("lastWeek", monday)).toEqual([
    "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29",
  ]);
  expect(periodDays("constructor", monday)).toBeNull();
});

test("reports keep zero macros, exclude incomplete days from averages, and compare dated targets", () => {
  const days = ["2026-11-23", "2026-11-24", "2026-11-25"];
  const food = { quantity: 1, unit: "serving", referenceUnit: "g", servingQuantity: 150, referenceQuantity: 100,
    caloriesKcal: 300, referenceProteinG: 20, referenceCarbsG: 0, referenceFatG: 4 };
  const targets = [
    { effectiveOn: days[1], caloriesKcal: 2400, proteinPct: 30, carbsPct: 45, fatPct: 25 },
    { effectiveOn: days[0], caloriesKcal: 2000, proteinPct: 20, carbsPct: 50, fatPct: 30 },
  ];
  const report = summarize(days, [
    { ...food, loggedOn: days[0] },
    { ...food, loggedOn: days[1], referenceProteinG: -1, referenceFatG: -1 },
    { ...food, loggedOn: days[1], referenceProteinG: 10, referenceFatG: -1 },
  ], targets, amountInReferenceUnit);

  expect(report.daysLogged).toBe(2);
  expect(report.daily[2].entries).toBe(0);
  expect(report.daily[2].target.caloriesKcal).toBe(2400);
  expect(report.summary.caloriesKcal.average).toBe(450);
  expect(report.summary.caloriesKcal.targetAverage).toBe(2200);
  expect(report.summary.proteinG).toEqual({
    total: 45, average: 30, completeDays: 1, comparableDays: 1, comparableAverage: 30, targetAverage: 100,
  });
  expect(report.summary.carbsG.average).toBe(0);
  expect(report.summary.carbsG.completeDays).toBe(2);
  expect(report.macroDays).toBe(1);
  expect(report.macroPercentages.carbsG).toBe(0);
  expect(report.summary.fatG.average).toBe(6);

  const incomplete = summarize([days[1]], [
    { ...food, loggedOn: days[1], referenceProteinG: -1 },
  ], [], amountInReferenceUnit);
  expect(incomplete.summary.proteinG.average).toBeNull();
  expect(incomplete.summary.proteinG.total).toBeNull();
  expect(incomplete.summary.caloriesKcal.targetAverage).toBeNull();
});
