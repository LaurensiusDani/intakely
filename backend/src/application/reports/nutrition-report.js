function nutritionReport(app, owner, period) {
    const { periodDays, summarize } = require(__hooks + "/../src/domain/reports/nutrition-summary.js");
    const { amountInReferenceUnit } = require(__hooks + "/../src/domain/diary/portion.js");
    const days = periodDays(period);
    if (!days) throw new BadRequestError("Choose a supported report period.");
    const { loadReportData } = require(__hooks + "/../src/infrastructure/pocketbase/report-repository.js");
    const { entries, targets } = loadReportData(app, owner, days[0], days[days.length - 1]);
    return summarize(days, entries, targets, amountInReferenceUnit);
}

module.exports = { nutritionReport };
