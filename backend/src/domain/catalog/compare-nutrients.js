function compareNutrients(items, preferences) {
    const difference = {};
    for (const field of Object.keys(items[0].per100g)) {
        const a = items[0].per100g[field], b = items[1].per100g[field];
        difference[field] = a === null || b === null ? null : Number((b - a).toFixed(4));
    }
    const result = { items, differencePer100g: difference };
    if (!Object.keys(preferences).length) return result;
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

module.exports = { compareNutrients };
