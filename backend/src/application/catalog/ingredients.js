const { request, foodItem } = require(__hooks + "/../src/infrastructure/usda/ingredient-client.js");
const { compareNutrients } = require(__hooks + "/../src/domain/catalog/compare-nutrients.js");
const types = ["Foundation", "SR Legacy", "Survey (FNDDS)"];

// options.partner counts each USDA call against the partners' hourly share; the app's own search passes nothing.
function usda(path, body, options) {
    if (options.partner) require(__hooks + "/../src/application/catalog/partner-quota.js").reservePartnerUsdaCall();
    return request(path, body);
}

function cleanName(raw) {
    const query = (raw || "").trim().replace(/\s+/g, " ");
    if (!query || query.length > 100) throw new BadRequestError("Enter a food name from 1 to 100 characters.");
    return query;
}

function search(raw, options = {}) {
    const query = cleanName(raw);
    const data = usda("foods/search", { query, dataType: types, pageSize: 15 }, options);
    if (!data || !Array.isArray(data.foods)) throw new ApiError(502, "Invalid USDA search response.");
    return { source: "usda", items: data.foods.map(foodItem) };
}

function lookupIds(first, second, options) {
    const ids = [first, second];
    if (ids.some(id => !/^[1-9]\d{0,9}$/.test(id)) || first === second)
        throw new BadRequestError("Choose two distinct FDC IDs from search.");
    const data = usda("foods", { fdcIds: ids.map(Number), format: "full" }, options);
    if (!Array.isArray(data)) throw new ApiError(502, "Invalid USDA details response.");
    return ids.map(id => {
        const food = data.find(row => String(row.fdcId) === id && types.includes(row.dataType));
        if (!food) throw new NotFoundError("Selected food unavailable.");
        return foodItem(food);
    });
}

function words(name) {
    return String(name).toLowerCase().match(/[a-z0-9]+/g) || [];
}

function lookupName(name, side, options) {
    const tokens = words(name);
    if (!tokens.length) throw new BadRequestError("Enter a searchable food name for " + side + ".");
    const items = search(name, options).items;
    const matches = items.filter(item => {
        const description = words(item.name);
        return tokens.every(token => description.includes(token));
    });
    const match = matches.find(item => words(item.name).join(" ") === tokens.join(" ")) || matches[0];
    if (!match) throw new NotFoundError("No matching food for " + side + ": " + name);
    return match;
}

function compare(first, second, criteria, options = {}) {
    first = cleanName(first);
    second = cleanName(second);
    if (first.toLowerCase() === second.toLowerCase()) throw new BadRequestError("Choose two distinct foods.");
    const preferences = {};
    if (criteria) {
        for (const part of criteria.split(",")) {
            const match = /^(caloriesKcal|proteinG|fatG|carbsG):(higher|lower)$/.exec(part.trim());
            if (!match || preferences[match[1]]) throw new BadRequestError("Choose distinct nutrient criteria with higher or lower.");
            preferences[match[1]] = match[2];
        }
    }
    const numeric = /^\d+$/;
    if (numeric.test(first) !== numeric.test(second)) throw new BadRequestError("Use two names or two FDC IDs.");
    const items = numeric.test(first) ? lookupIds(first, second, options) :
        [lookupName(first, "first", options), lookupName(second, "second", options)];
    if (items[0].fdcId === items[1].fdcId) throw new BadRequestError("Both names matched the same food. Refine the names.");
    return { source: "usda", ...compareNutrients(items, preferences) };
}

module.exports = { search, compare };
