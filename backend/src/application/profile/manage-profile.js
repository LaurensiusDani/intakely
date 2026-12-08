const goals = ["bulking", "cutting", "maintenance"];
const targetFields = ["caloriesKcal", "proteinPct", "carbsPct", "fatPct", "waterMl", "goalWeightKg", "goal"];
const bodyFields = ["age", "heightCm", "sex", "activity"];

function today() {
    return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
}

function validDay(day) {
    if (typeof day !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)) return false;
    const date = new Date(day + "T00:00:00Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

const { find, save } = require(__hooks + "/../src/infrastructure/pocketbase/profile-repository.js");

function weight(record) {
    return { loggedOn: record.getString("loggedOn"), weightKg: record.getFloat("weightKg") };
}

function target(record) {
    if (!record) return null;
    return {
        effectiveOn: record.getString("effectiveOn"),
        caloriesKcal: record.getInt("caloriesKcal"),
        proteinPct: record.getInt("proteinPct"),
        carbsPct: record.getInt("carbsPct"),
        fatPct: record.getInt("fatPct"),
        waterMl: record.getInt("waterMl") || null,
        goalWeightKg: record.getFloat("goalWeightKg") || null,
        goal: record.getString("goal") || null,
    };
}

function activeTarget(app, owner, day) {
    return find(app, "nutrition_targets", owner, " && effectiveOn <= {:day}", { day }, "-effectiveOn")[0];
}

function summary(app, owner) {
    const profile = find(app, "body_profiles", owner)[0];
    const day = today();
    const scheduled = find(app, "nutrition_targets", owner, " && effectiveOn > {:day}", { day }, "effectiveOn", 0);
    const latest = find(app, "weight_entries", owner, "", {}, "-loggedOn")[0];
    return {
        body: profile ? {
            age: profile.getInt("age"),
            heightCm: profile.getFloat("heightCm"),
            sex: profile.getString("sex"),
            activity: profile.getString("activity"),
        } : null,
        target: target(activeTarget(app, owner, day)),
        scheduled: scheduled.map(target),
        latestWeight: latest ? weight(latest) : null,
    };
}

function listWeights(app, owner, before) {
    if (before && !validDay(before)) throw new BadRequestError("Invalid history cursor.");
    const rows = find(app, "weight_entries", owner, before ? " && loggedOn < {:before}" : "",
        before ? { before } : {}, "-loggedOn", 31);
    const items = rows.slice(0, 30).map(weight);
    return { items, next: rows.length > 30 ? items[29].loggedOn : null };
}

function updateBody(app, owner, data) {
    const { validBodyDetails } = require(__hooks + "/../src/domain/profile/nutrition-target.js");
    if (!validBodyDetails(data)) {
        throw new BadRequestError("Check the age, height, sex and activity level.");
    }
    app.runInTransaction((app) => {
        save(app, "body_profiles", owner, find(app, "body_profiles", owner)[0], bodyFields, data);
    });
    return { saved: true };
}

function updateWeight(app, owner, data) {
    if (!validDay(data.loggedOn) || data.loggedOn > today() ||
        !Number.isFinite(data.weightKg) || data.weightKg < 30 || data.weightKg > 350) {
        throw new BadRequestError("Choose a date through today and a weight from 30 to 350 kg.");
    }
    app.runInTransaction((app) => {
        const existing = find(app, "weight_entries", owner, " && loggedOn = {:day}", { day: data.loggedOn })[0];
        save(app, "weight_entries", owner, existing, ["loggedOn", "weightKg"], data);
    });
    return { saved: true };
}

function updateTargets(app, owner, data) {
    const day = data.effectiveOn;
    if (!validDay(day) || day < today()) throw new BadRequestError("Choose today or a future effective date.");
    const { validTargets } = require(__hooks + "/../src/domain/profile/nutrition-target.js");
    app.runInTransaction((app) => {
        const current = activeTarget(app, owner, day);
        const previous = target(current);
        const changes = {};
        for (const field of targetFields) {
            if (Object.prototype.hasOwnProperty.call(data, field)) changes[field] = data[field];
        }
        const values = { ...previous, ...changes, effectiveOn: day };
        if (!validTargets(values) || (values.goal != null && !goals.includes(values.goal))) {
            throw new BadRequestError("Check the targets. Macro percentages must add up to 100%.");
        }
        const sameDay = current && current.getString("effectiveOn") === day ? current : null;
        save(app, "nutrition_targets", owner, sameDay, ["effectiveOn", ...targetFields], values);
    });
    return { saved: true };
}

function updateAccount(app, owner, data) {
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    if (!name || name.length > 255 || !email || email.length > 254) {
        throw new BadRequestError("Enter a name and valid email.");
    }
    const password = data.newPassword;
    if (password != null && (typeof password !== "string" || password.length < 8 || password.length > 72)) {
        throw new BadRequestError("Use a new password of 8 to 72 characters.");
    }
    let record;
    app.runInTransaction((app) => {
        record = app.findRecordById("users", owner);
        const changedEmail = email !== record.email().toLowerCase();
        if ((changedEmail || password) &&
            (typeof data.currentPassword !== "string" || !record.validatePassword(data.currentPassword))) {
            throw new BadRequestError("The current password is incorrect.");
        }
        record.set("name", name);
        if (changedEmail) {
            record.setEmail(email);
            record.setVerified(false);
        }
        if (password) record.setPassword(password);
        if (changedEmail || password) record.refreshTokenKey();
        app.save(record);
    });
    return {
        token: record.newAuthToken(),
        record: { id: record.id, name: record.getString("name"), email: record.email() },
    };
}

module.exports = { summary, listWeights, updateBody, updateWeight, updateTargets, updateAccount };
