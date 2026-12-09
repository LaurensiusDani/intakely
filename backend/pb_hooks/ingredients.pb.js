routerAdd("GET", "/api/v1/ingredients", (e) => {
    require(__hooks + "/../src/infrastructure/auth/partner-key.js").authorize(e);
    // Without USDA_API_KEY the search answers 503, so partners never mistake missing data for real results.
    return e.json(200, require(__hooks + "/../src/application/catalog/ingredients.js").search(e.request.url.query().get("q"), { partner: true }));
});
