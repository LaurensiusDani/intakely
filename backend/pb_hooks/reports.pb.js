routerAdd("GET", "/api/intakely/reports", (e) => {
    const { periodDays, summarize } = require(__hooks + "/reports.js");
    const { amountInReferenceUnit } = require(__hooks + "/diary.js");
    const days = periodDays(e.request.url.query().get("period"));
    if (!days) throw new BadRequestError("Choose a supported report period.");
    const owner = e.auth.id;
    const first = days[0];
    const last = days[days.length - 1];
    const entries = e.app.findRecordsByFilter("diary_entries",
        "owner = {:owner} && loggedOn >= {:first} && loggedOn <= {:last}", "", 0, 0, { owner, first, last });
    const newerTargets = e.app.findRecordsByFilter("nutrition_targets",
        "owner = {:owner} && effectiveOn > {:first} && effectiveOn <= {:last}", "-effectiveOn", 0, 0, { owner, first, last });
    const initialTarget = e.app.findRecordsByFilter("nutrition_targets",
        "owner = {:owner} && effectiveOn <= {:first}", "-effectiveOn", 1, 0, { owner, first });

    return e.json(200, summarize(days, entries.map(record => ({
        loggedOn: record.getString("loggedOn"), unit: record.getString("unit"),
        referenceUnit: record.getString("referenceUnit"), quantity: record.getFloat("quantity"),
        servingQuantity: record.getFloat("servingQuantity"), referenceQuantity: record.getFloat("referenceQuantity"),
        caloriesKcal: record.getFloat("caloriesKcal"), referenceProteinG: record.getFloat("referenceProteinG"),
        referenceCarbsG: record.getFloat("referenceCarbsG"), referenceFatG: record.getFloat("referenceFatG"),
    })), [...newerTargets, ...initialTarget].map(record => ({
        effectiveOn: record.getString("effectiveOn"), caloriesKcal: record.getFloat("caloriesKcal"),
        proteinPct: record.getFloat("proteinPct"), carbsPct: record.getFloat("carbsPct"), fatPct: record.getFloat("fatPct"),
    })), amountInReferenceUnit));
}, $apis.requireAuth("users"));
