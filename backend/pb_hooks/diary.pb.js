onRecordCreateRequest((e) => {
    const { entryValues } = require(__hooks + "/diary.js");
    const data = e.requestInfo().body;
    for (const [field, value] of Object.entries(entryValues(data))) e.record.set(field, value);
    e.record.set("savedFoodId", "");
    return e.next();
}, "diary_entries");

routerAdd("POST", "/api/intakely/diary-log", (e) => require(__hooks + "/diary-log.js").logFood(e), $apis.requireAuth("users"));
routerAdd("GET", "/api/intakely/saved-foods", (e) => require(__hooks + "/diary-log.js").listSavedFoods(e), $apis.requireAuth("users"));

onRecordUpdateRequest((e) => {
    const { validQuantity, scaledCalories, amountInReferenceUnit } = require(__hooks + "/diary.js");
    const data = e.requestInfo().body;
    const keys = Object.keys(data);
    if (!keys.includes("quantity") || keys.some((key) => key !== "quantity" && key !== "unit") || !validQuantity(data.quantity)) {
        throw new BadRequestError("Enter a valid serving amount.");
    }
    const unit = data.unit ?? e.record.getString("unit");
    const amount = amountInReferenceUnit(
        data.quantity, unit, e.record.getString("referenceUnit"), e.record.getFloat("servingQuantity"),
    );
    if (amount === null) throw new BadRequestError("This food can't be logged in that unit.");
    const calories = scaledCalories(amount, e.record.getFloat("referenceQuantity"), e.record.getFloat("referenceCaloriesKcal"));
    if (!Number.isFinite(calories) || calories > 100000) {
        throw new BadRequestError("This serving is outside the supported calorie range.");
    }
    e.record.set("unit", unit);
    e.record.set("caloriesKcal", calories);
    return e.next();
}, "diary_entries");

onRecordValidate((e) => {
    const { validDiaryDate } = require(__hooks + "/diary.js");
    if (!validDiaryDate(e.record.getString("loggedOn"))) {
        throw new BadRequestError("Choose a valid date through today (WIB).");
    }
    return e.next();
}, "diary_entries", "water_entries");

onRecordValidate((e) => {
    e.record.set("name", e.record.getString("name").trim());
    return e.next();
}, "diary_entries");

routerAdd("GET", "/api/intakely/diary-targets", (e) => {
    const { validDiaryDate } = require(__hooks + "/diary.js");
    const query = e.request.url.query();
    const month = query.get("month");
    if (month) {
        const first = month + "-01";
        if (!validDiaryDate(first)) throw new BadRequestError("Choose a valid month through today (WIB).");
        const end = new Date(first + "T00:00:00Z");
        end.setUTCMonth(end.getUTCMonth() + 1);
        const owner = e.auth.id;
        const rows = e.app.findRecordsByFilter("nutrition_targets",
            "owner = {:owner} && effectiveOn > {:first} && effectiveOn < {:end}", "effectiveOn", 0, 0,
            { owner, first, end: end.toISOString().slice(0, 10) });
        const initial = e.app.findRecordsByFilter("nutrition_targets",
            "owner = {:owner} && effectiveOn <= {:first}", "-effectiveOn", 1, 0, { owner, first });
        return e.json(200, { targets: [...initial, ...rows].map(record => {
            const caloriesKcal = record.getFloat("caloriesKcal");
            return {
                effectiveOn: record.getString("effectiveOn"), caloriesKcal,
                proteinGrams: caloriesKcal * record.getFloat("proteinPct") / 400,
            };
        }) });
    }
    const day = query.get("day");
    if (!validDiaryDate(day)) throw new BadRequestError("Choose a valid date through today (WIB).");

    const targets = e.app.findRecordsByFilter(
        "nutrition_targets", "owner = {:owner} && effectiveOn <= {:day}", "-effectiveOn", 1, 0, { owner: e.auth.id, day },
    );
    const target = targets[0];
    if (!target) return e.json(200, { target: null });
    const caloriesKcal = target.getFloat("caloriesKcal");
    return e.json(200, {
        target: {
            caloriesKcal,
            proteinGrams: caloriesKcal * target.getFloat("proteinPct") / 400,
            waterMl: target.getInt("waterMl") || null,
        },
    });
}, $apis.requireAuth("users"));
