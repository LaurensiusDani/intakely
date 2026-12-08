onRecordCreateRequest((e) => {
    const { entryValues } = require(__hooks + "/../src/application/diary/entry-values.js");
    const data = e.requestInfo().body;
    for (const [field, value] of Object.entries(entryValues(data))) e.record.set(field, value);
    e.record.set("savedFoodId", "");
    return e.next();
}, "diary_entries");

routerAdd("POST", "/api/intakely/diary-log", (e) => {
    const { logFood } = require(__hooks + "/../src/application/diary/log-food.js");
    return e.json(200, logFood(e.app, e.auth.id, e.requestInfo().body));
}, $apis.requireAuth("users"));
routerAdd("GET", "/api/intakely/saved-foods", (e) => {
    const { listSavedFoods } = require(__hooks + "/../src/application/diary/log-food.js");
    return e.json(200, listSavedFoods(e.app, e.auth.id, e.request.url.query().get("page")));
}, $apis.requireAuth("users"));

onRecordUpdateRequest((e) => {
    const { validQuantity, scaledCalories, amountInReferenceUnit } = require(__hooks + "/../src/domain/diary/portion.js");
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
    const { validDiaryDate } = require(__hooks + "/../src/domain/diary/portion.js");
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
    const { targets } = require(__hooks + "/../src/application/diary/targets.js");
    return e.json(200, targets(e.app, e.auth.id, e.request.url.query()));
}, $apis.requireAuth("users"));
