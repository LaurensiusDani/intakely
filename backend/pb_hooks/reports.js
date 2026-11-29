const DAY = 86400000;
const factors = { caloriesKcal: 1, proteinG: 4, carbsG: 4, fatG: 9 };
const metrics = Object.keys(factors);

function periodDays(period, now = Date.now()) {
    const today = new Date(now + 7 * 3600000).toISOString().slice(0, 10);
    const end = Date.parse(today);
    const weekday = (new Date(end).getUTCDay() + 6) % 7;
    const ranges = {
        today: [0, 0], yesterday: [-1, -1], thisWeek: [-weekday, 0], lastWeek: [-weekday - 7, -weekday - 1],
    };
    if (!Object.prototype.hasOwnProperty.call(ranges, period)) return null;
    const [first, last] = ranges[period];
    return Array.from({ length: last - first + 1 }, (_, index) =>
        new Date(end + (first + index) * DAY).toISOString().slice(0, 10));
}

function nutrients(entry, amountInReferenceUnit) {
    const result = { caloriesKcal: entry.caloriesKcal };
    const referenceAmount = amountInReferenceUnit(entry.quantity, entry.unit,
        entry.referenceUnit || entry.unit, entry.servingQuantity);
    const factor = referenceAmount === null ? NaN : referenceAmount / (entry.referenceQuantity || entry.quantity);
    for (const name of ["protein", "carbs", "fat"]) {
        const grams = entry["reference" + name[0].toUpperCase() + name.slice(1) + "G"];
        result[name + "G"] = Number.isFinite(grams) && grams >= 0 && Number.isFinite(factor) ? grams * factor : null;
    }
    return result;
}

function targetMetrics(target) {
    if (!target) return null;
    const { caloriesKcal, proteinPct, carbsPct, fatPct } = target;
    return {
        caloriesKcal,
        proteinG: caloriesKcal * proteinPct / 400,
        carbsG: caloriesKcal * carbsPct / 400,
        fatG: caloriesKcal * fatPct / 900,
    };
}

function summarize(days, entries, targets, convert) {
    const daily = days.map(day => {
        const effective = targets.find(target => target.effectiveOn <= day);
        return { day, entries: 0, intake: {}, target: targetMetrics(effective), known: {} };
    });
    const byDay = new Map(daily.map(day => [day.day, day]));
    for (const entry of entries) {
        const day = byDay.get(entry.loggedOn);
        if (!day) continue;
        day.entries++;
        const values = nutrients(entry, convert);
        for (const key of metrics) {
            if (values[key] === null) continue;
            day.intake[key] = (day.intake[key] ?? 0) + values[key];
            day.known[key] = (day.known[key] ?? 0) + 1;
        }
    }
    const logged = daily.filter(day => day.entries > 0);
    const summary = {};
    for (const key of metrics) {
        const complete = logged.filter(day => day.known[key] === day.entries);
        const known = logged.filter(day => day.known[key] > 0);
        const comparable = complete.filter(day => day.target !== null);
        summary[key] = {
            total: known.length ? known.reduce((sum, day) => sum + day.intake[key], 0) : null,
            average: complete.length ? complete.reduce((sum, day) => sum + day.intake[key], 0) / complete.length : null,
            completeDays: complete.length,
            comparableDays: comparable.length,
            comparableAverage: comparable.length
                ? comparable.reduce((sum, day) => sum + day.intake[key], 0) / comparable.length : null,
            targetAverage: comparable.length
                ? comparable.reduce((sum, day) => sum + day.target[key], 0) / comparable.length : null,
        };
    }
    const macros = metrics.slice(1);
    const macroDays = logged.filter(day => macros.every(key => day.known[key] === day.entries));
    const macroEnergy = macros.map(key => macroDays.reduce((sum, day) => sum + day.intake[key] * factors[key], 0));
    const total = macroEnergy.reduce((sum, value) => sum + value, 0);
    return {
        daysLogged: logged.length, daily, summary, macroDays: macroDays.length,
        macroPercentages: total ? Object.fromEntries(macros.map((key, index) => [key, 100 * macroEnergy[index] / total])) : null,
    };
}

module.exports = { periodDays, summarize };
