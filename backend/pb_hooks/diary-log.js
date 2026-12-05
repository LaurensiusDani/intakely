const { amountInReferenceUnit, entryValues, validQuantity, validDiaryDate, scaledCalories } = require(__hooks + "/diary.js");
const nutritionFields = ["referenceUnit", "referenceQuantity", "referenceCaloriesKcal", "referenceProteinG", "referenceCarbsG", "referenceFatG"];
const recordId = /^[a-z0-9]{15}$/;
const meals = ["breakfast", "lunch", "dinner", "snacks"];

function owned(app, collection, owner, id) {
    return app.findRecordsByFilter(collection, "owner = {:owner} && id = {:id}", "", 1, 0, { owner, id })[0];
}

function savedFood(record) {
    return {
        id: record.id,
        name: record.getString("name"),
        referenceUnit: record.getString("referenceUnit"),
        ...Object.fromEntries(nutritionFields.slice(1).map(field => [field, record.getFloat(field)])),
    };
}

function listSavedFoods(e) {
    const page = Number(e.request.url.query().get("page") || 1);
    if (!Number.isInteger(page) || page < 1 || page > 10000) throw new BadRequestError("Invalid page.");
    const rows = e.app.findRecordsByFilter("saved_foods", "owner = {:owner}", "name,id", 51, (page - 1) * 50, { owner: e.auth.id });
    return e.json(200, { items: rows.slice(0, 50).map(savedFood), nextPage: rows.length > 50 ? page + 1 : null });
}

function mergePortion(record, values, quantity, unit) {
    const referenceUnit = values.referenceUnit;
    const servingQuantity = values.servingQuantity;
    const currentUnit = record.getString("unit");
    const current = amountInReferenceUnit(record.getFloat("quantity"), currentUnit, referenceUnit, servingQuantity);
    const added = amountInReferenceUnit(quantity, unit, referenceUnit, servingQuantity);
    if (current === null || added === null) throw new BadRequestError("This food can't be logged in that unit.");
    const sum = current + added;
    const total = currentUnit === "serving" && referenceUnit !== "serving" ? sum / servingQuantity : sum;
    const calories = scaledCalories(sum, values.referenceQuantity, values.referenceCaloriesKcal);
    if (!validQuantity(total) || !Number.isFinite(calories) || calories > 100000) {
        throw new BadRequestError("The combined portion is outside the Diary limits.");
    }
    record.set("quantity", total);
    record.set("caloriesKcal", calories);
}

function logFood(e) {
    const data = e.requestInfo().body;
    const { id, loggedOn, meal, quantity, unit, savedFoodId, saveForLater } = data;
    if (typeof id !== "string" || !recordId.test(id) || !validDiaryDate(loggedOn) || !meals.includes(meal)) {
        throw new BadRequestError("Choose a valid date, meal and entry ID.");
    }
    if (savedFoodId != null && (typeof savedFoodId !== "string" || !recordId.test(savedFoodId) || saveForLater === true)) {
        throw new BadRequestError("Choose a valid saved food.");
    }
    const owner = e.auth.id;
    const fields = ["id", "loggedOn", "meal", "quantity", "unit", "savedFoodId", "saveForLater",
        "name", "fdcId", ...nutritionFields, "caloriesKcal", "servingQuantity", "servingLabel"];
    const fingerprint = $security.sha256(JSON.stringify(fields.map(field => data[field])));
    let logged;
    e.app.runInTransaction(app => {
        const previous = owned(app, "diary_log_requests", owner, id);
        if (previous) {
            if (previous.getString("fingerprint") !== fingerprint) throw new BadRequestError("This save ID has already been used.");
            logged = owned(app, "diary_entries", owner, previous.getString("entryId"));
            if (!logged) throw new NotFoundError("This logged food has been deleted.");
            return;
        }

        let food;
        if (savedFoodId) {
            const record = owned(app, "saved_foods", owner, savedFoodId);
            if (!record) throw new NotFoundError("Saved food not found.");
            food = savedFood(record);
            for (const field of nutritionFields.slice(3)) {
                if (food[field] < 0) food[field] = null;
            }
        } else {
            food = data;
        }
        const name = typeof food.name === "string" ? food.name.trim() : "";
        if (!name || name.length > 100) throw new BadRequestError("Enter a food name with up to 100 characters.");
        const values = entryValues({ ...food, quantity, unit });
        let privateId = savedFoodId || "";
        if (saveForLater === true) {
            if (values.fdcId || values.servingQuantity || values.referenceUnit !== unit) {
                throw new BadRequestError("Only manual foods can be saved here.");
            }
            const record = new Record(app.findCollectionByNameOrId("saved_foods"));
            record.set("owner", owner);
            record.set("name", name);
            for (const field of nutritionFields) record.set(field, values[field]);
            app.save(record);
            privateId = record.id;
        }

        if (privateId || values.fdcId) {
            const identity = privateId ? "savedFoodId" : "fdcId";
            const params = { owner, loggedOn, meal, identity: privateId || values.fdcId };
            const fields = [...nutritionFields, "servingQuantity", "servingLabel"];
            for (const field of fields) params[field] = values[field];
            const filter = "owner = {:owner} && loggedOn = {:loggedOn} && meal = {:meal} && " + identity + " = {:identity}"
                + fields.map(field => " && " + field + " = {:" + field + "}").join("");
            logged = app.findRecordsByFilter("diary_entries", filter, "id", 1, 0, params)[0];
        }
        if (logged) {
            mergePortion(logged, values, quantity, unit);
        } else {
            logged = new Record(app.findCollectionByNameOrId("diary_entries"));
            const fields = { ...values, owner, loggedOn, meal, name, quantity, unit, savedFoodId: privateId };
            for (const field of Object.keys(fields)) logged.set(field, fields[field]);
        }
        app.save(logged);

        const receipt = new Record(app.findCollectionByNameOrId("diary_log_requests"));
        receipt.set("id", id);
        receipt.set("owner", owner);
        receipt.set("entryId", logged.id);
        receipt.set("fingerprint", fingerprint);
        app.save(receipt);
    });
    return e.json(200, logged);
}

module.exports = { listSavedFoods, logFood };
