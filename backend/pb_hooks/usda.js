const types = ["Foundation", "SR Legacy", "Survey (FNDDS)"];

function request(path, body) {
    const key = $os.getenv("USDA_API_KEY");
    if (!key) throw new ApiError(503, "Food search is not configured.");
    let response;
    try {
        response = $http.send({
            url: "https://api.nal.usda.gov/fdc/v1/" + path,
            method: "POST",
            headers: { "X-Api-Key": key, "Content-Type": "application/json" },
            body: JSON.stringify(body),
            timeout: 8,
        });
    } catch (_) {
        throw new ApiError(503, "USDA is unavailable. Try again later.");
    }
    if (response.statusCode !== 200) throw new ApiError(503, "USDA is unavailable. Try again later.");
    return response.json;
}

function foodItem(food) {
    const nutrients = food.foodNutrients || [];
    function amount(ids, unit) {
        for (const id of ids) {
            for (const entry of nutrients) {
                const nutrient = entry.nutrient || entry;
                const value = entry.nutrient ? entry.amount : entry.value;
                if ((nutrient.nutrientId || nutrient.id) === id &&
                    String(nutrient.unitName).toUpperCase() === unit &&
                    Number.isFinite(value) && value >= 0) return value;
            }
        }
        return null;
    }
    return {
        id: String(food.fdcId), fdcId: food.fdcId, name: food.description,
        per100g: {
            caloriesKcal: amount([1008, 2048, 2047], "KCAL"),
            proteinG: amount([1003], "G"), fatG: amount([1004], "G"), carbsG: amount([1005], "G"),
        },
    };
}

function cleanName(raw) {
    const query = (raw || "").trim().replace(/\s+/g, " ");
    if (!query || query.length > 100) throw new BadRequestError("Enter a food name from 1 to 100 characters.");
    return query;
}

function search(raw) {
    const query = cleanName(raw);
    const data = request("foods/search", { query, dataType: types, pageSize: 15 });
    if (!data || !Array.isArray(data.foods)) throw new ApiError(502, "Invalid USDA search response.");
    return { source: "usda", items: data.foods.map(foodItem) };
}

function lookupIds(first, second) {
    const ids = [first, second];
    if (ids.some(id => !/^[1-9]\d{0,9}$/.test(id)) || first === second)
        throw new BadRequestError("Choose two distinct FDC IDs from search.");
    const data = request("foods", { fdcIds: ids.map(Number), format: "full" });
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

function lookupName(name, side) {
    const tokens = words(name);
    if (!tokens.length) throw new BadRequestError("Enter a searchable food name for " + side + ".");
    const items = search(name).items;
    const matches = items.filter(item => {
        const description = words(item.name);
        return tokens.every(token => description.includes(token));
    });
    const match = matches.find(item => words(item.name).join(" ") === tokens.join(" ")) || matches[0];
    if (!match) throw new NotFoundError("No matching food for " + side + ": " + name);
    return match;
}

function compare(first, second, criteria) {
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
    const items = numeric.test(first) ? lookupIds(first, second) :
        [lookupName(first, "first"), lookupName(second, "second")];
    if (items[0].fdcId === items[1].fdcId) throw new BadRequestError("Both names matched the same food. Refine the names.");
    const difference = {};
    for (const field of Object.keys(items[0].per100g)) {
        const a = items[0].per100g[field], b = items[1].per100g[field];
        difference[field] = a === null || b === null ? null : Number((b - a).toFixed(4));
    }
    const result = { source: "usda", items, differencePer100g: difference };
    if (!criteria) return result;
    const winners = new Set();
    let missing = false;
    result.comparisons = Object.keys(preferences).map(nutrient => {
        const prefer = preferences[nutrient];
        const firstValue = items[0].per100g[nutrient], secondValue = items[1].per100g[nutrient];
        let winnerFdcId = null;
        if (firstValue === null || secondValue === null) missing = true;
        else if (firstValue !== secondValue) {
            const firstWins = prefer === "higher" ? firstValue > secondValue : firstValue < secondValue;
            winnerFdcId = items[firstWins ? 0 : 1].fdcId;
            winners.add(winnerFdcId);
        }
        return { nutrient, prefer, first: firstValue, second: secondValue, winnerFdcId };
    });
    result.outcome = missing ? "insufficient_data" : winners.size === 2 ? "tradeoff" : winners.size ? "winner" : "tie";
    result.winnerFdcId = result.outcome === "winner" ? Array.from(winners)[0] : null;
    return result;
}

module.exports = { search, compare, foodItem };
