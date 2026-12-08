routerAdd("GET", "/api/v1/ingredients", (e) => {
    require(__hooks + "/../src/infrastructure/auth/partner-key.js").authorize(e);
    if ($os.getenv("USDA_API_KEY")) {
        return e.json(200, require(__hooks + "/../src/application/catalog/ingredients.js").search(e.request.url.query().get("q")));
    }

    const query = e.request.url.query().get("q").trim().toLowerCase();
    if (!query || query.length > 100) {
        throw new BadRequestError("Enter an ingredient name from 1 to 100 characters.");
    }

    // Sample values for testing the partner contract. No external catalog is used.
    const tempeh = {
        id: "tempeh",
        name: "Tempeh",
        per100g: { caloriesKcal: 190, proteinG: 19, fatG: 10, carbsG: 9 },
    };
    return e.json(200, {
        source: "sample",
        items: tempeh.name.toLowerCase().includes(query) ? [tempeh] : [],
    });
});
