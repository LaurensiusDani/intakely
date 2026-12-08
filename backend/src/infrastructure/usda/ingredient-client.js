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


module.exports = { request, foodItem };
