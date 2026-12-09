import { dayForMonth, monthWeeks, shiftMonth, todayInJakarta } from "../src/diary/calendar";

test("today changes at midnight in Jakarta", () => {
  expect(todayInJakarta(Date.parse("2026-11-22T16:59:59Z"))).toBe("2026-11-22");
  expect(todayInJakarta(Date.parse("2026-11-22T17:00:00Z"))).toBe("2026-11-23");
});

test("direct month selection can jump years and refuses future months", () => {
  expect(dayForMonth("2021", 2, "2026-11-23")).toBe("2021-02-01");
  expect(dayForMonth("2026", 11, "2026-11-23")).toBe("2026-11-23");
  expect(dayForMonth("2026", 12, "2026-11-23")).toBeNull();
  expect(dayForMonth("0000", 1, "2026-11-23")).toBeNull();
});

test("month navigation uses the first day and crosses year boundaries", () => {
  expect(shiftMonth("2026-01-31", 1)).toBe("2026-02-01");
  expect(shiftMonth("2026-01-01", -1)).toBe("2025-12-01");
  expect(shiftMonth("2026-12-01", 1)).toBe("2027-01-01");
});

test("month grids start on Monday and include the leap day", () => {
  const weeks = monthWeeks("2024-02-01");
  expect(weeks[0].slice(0, 4)).toEqual([null, null, null, "2024-02-01"]);
  expect(weeks.flat().filter(Boolean)).toHaveLength(29);
  expect(weeks.at(-1)[3]).toBe("2024-02-29");
  expect(monthWeeks("2026-02-01").flat().filter(Boolean)).toHaveLength(28);
});
