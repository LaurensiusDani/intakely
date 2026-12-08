import { strict as assert } from "node:assert";
import { test } from "node:test";
import { periodDays, summarize } from "../backend/src/domain/reports/nutrition-summary.js";
import { amountInReferenceUnit } from "../backend/src/domain/diary/portion.js";

test("report periods switch at WIB midnight and weeks start on Monday", () => {
  const beforeMonday = Date.parse("2026-11-29T16:59:00Z");
  const monday = Date.parse("2026-11-29T17:00:00Z");
  assert.deepEqual(periodDays("today", beforeMonday), ["2026-11-29"]);
  assert.deepEqual(periodDays("thisWeek", monday), ["2026-11-30"]);
  assert.deepEqual(periodDays("yesterday", monday), ["2026-11-29"]);
  assert.deepEqual(periodDays("lastWeek", monday), [
    "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29",
  ]);
  assert.equal(periodDays("constructor", monday), null);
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

  assert.equal(report.daysLogged, 2);
  assert.equal(report.daily[2].entries, 0);
  assert.equal(report.daily[2].target.caloriesKcal, 2400);
  assert.equal(report.summary.caloriesKcal.average, 450);
  assert.equal(report.summary.caloriesKcal.targetAverage, 2200);
  assert.deepEqual(report.summary.proteinG, {
    total: 45, average: 30, completeDays: 1, comparableDays: 1, comparableAverage: 30, targetAverage: 100,
  });
  assert.equal(report.summary.carbsG.average, 0);
  assert.equal(report.summary.carbsG.completeDays, 2);
  assert.equal(report.macroDays, 1);
  assert.equal(report.macroPercentages.carbsG, 0);
  assert.equal(report.summary.fatG.average, 6);

  const incomplete = summarize([days[1]], [
    { ...food, loggedOn: days[1], referenceProteinG: -1 },
  ], [], amountInReferenceUnit);
  assert.equal(incomplete.summary.proteinG.average, null);
  assert.equal(incomplete.summary.proteinG.total, null);
  assert.equal(incomplete.summary.caloriesKcal.targetAverage, null);
});
