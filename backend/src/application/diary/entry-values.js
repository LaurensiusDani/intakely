const { referenceForEntry } = require(__hooks + "/../src/domain/diary/portion.js");

function entryValues(data) {
    const reference = referenceForEntry(data);
    if (!reference) throw new BadRequestError("Enter valid reference calories and portion amounts.");
    const servingLabel = typeof data.servingLabel === "string" ? data.servingLabel.trim() : "";
    if (servingLabel.length > 100) throw new BadRequestError("Serving labels can have up to 100 characters.");
    if (data.fdcId != null && !(Number.isInteger(data.fdcId) && data.fdcId > 0)) {
        throw new BadRequestError("Choose a food from the search results.");
    }
    const values = {
        referenceQuantity: reference.quantity,
        referenceCaloriesKcal: reference.calories,
        referenceUnit: reference.unit,
        servingQuantity: reference.servingQuantity,
        servingLabel: reference.servingQuantity ? servingLabel : "",
        fdcId: data.fdcId ?? 0,
        caloriesKcal: reference.consumedCalories,
    };
    for (const field of ["referenceProteinG", "referenceCarbsG", "referenceFatG"]) {
        const amount = data[field];
        if (amount != null && (!Number.isFinite(amount) || amount < 0 || amount > 100000)) {
            throw new BadRequestError("Enter valid macro amounts or leave them blank.");
        }
        values[field] = amount ?? -1;
    }
    return values;
}


module.exports = { entryValues };
