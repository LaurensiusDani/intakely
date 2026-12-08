function targets(app, owner, query) {
    const { validDiaryDate } = require(__hooks + "/../src/domain/diary/portion.js");
    const month = query.get("month");
    if (month) {
        const first = month + "-01";
        if (!validDiaryDate(first)) throw new BadRequestError("Choose a valid month through today (WIB).");
        const end = new Date(first + "T00:00:00Z");
        end.setUTCMonth(end.getUTCMonth() + 1);
        const rows = app.findRecordsByFilter("nutrition_targets",
            "owner = {:owner} && effectiveOn > {:first} && effectiveOn < {:end}", "effectiveOn", 0, 0,
            { owner, first, end: end.toISOString().slice(0, 10) });
        const initial = app.findRecordsByFilter("nutrition_targets",
            "owner = {:owner} && effectiveOn <= {:first}", "-effectiveOn", 1, 0, { owner, first });
        return { targets: [...initial, ...rows].map(record => {
            const caloriesKcal = record.getFloat("caloriesKcal");
            return {
                effectiveOn: record.getString("effectiveOn"), caloriesKcal,
                proteinGrams: caloriesKcal * record.getFloat("proteinPct") / 400,
            };
        }) };
    }
    const day = query.get("day");
    if (!validDiaryDate(day)) throw new BadRequestError("Choose a valid date through today (WIB).");

    const targets = app.findRecordsByFilter(
        "nutrition_targets", "owner = {:owner} && effectiveOn <= {:day}", "-effectiveOn", 1, 0, { owner, day },
    );
    const target = targets[0];
    if (!target) return { target: null };
    const caloriesKcal = target.getFloat("caloriesKcal");
    return {
        target: {
            caloriesKcal,
            proteinGrams: caloriesKcal * target.getFloat("proteinPct") / 400,
            waterMl: target.getInt("waterMl") || null,
        },
    };
}

module.exports = { targets };
