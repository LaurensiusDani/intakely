function loadReportData(app, owner, first, last) {
    const entries = app.findRecordsByFilter("diary_entries",
        "owner = {:owner} && loggedOn >= {:first} && loggedOn <= {:last}", "", 0, 0, { owner, first, last });
    const newerTargets = app.findRecordsByFilter("nutrition_targets",
        "owner = {:owner} && effectiveOn > {:first} && effectiveOn <= {:last}", "-effectiveOn", 0, 0, { owner, first, last });
    const initialTarget = app.findRecordsByFilter("nutrition_targets",
        "owner = {:owner} && effectiveOn <= {:first}", "-effectiveOn", 1, 0, { owner, first });

    const diaryEntries = entries.map(record => ({
        loggedOn: record.getString("loggedOn"), unit: record.getString("unit"),
        referenceUnit: record.getString("referenceUnit"), quantity: record.getFloat("quantity"),
        servingQuantity: record.getFloat("servingQuantity"), referenceQuantity: record.getFloat("referenceQuantity"),
        caloriesKcal: record.getFloat("caloriesKcal"), referenceProteinG: record.getFloat("referenceProteinG"),
        referenceCarbsG: record.getFloat("referenceCarbsG"), referenceFatG: record.getFloat("referenceFatG"),
    }));
    const targets = [...newerTargets, ...initialTarget].map(record => ({
        effectiveOn: record.getString("effectiveOn"), caloriesKcal: record.getFloat("caloriesKcal"),
        proteinPct: record.getFloat("proteinPct"), carbsPct: record.getFloat("carbsPct"), fatPct: record.getFloat("fatPct"),
    }));
    return { entries: diaryEntries, targets };
}

module.exports = { loadReportData };
