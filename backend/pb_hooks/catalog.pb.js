routerAdd("GET", "/api/intakely/foods/search", (e) => {
    return e.json(200, require(__hooks + "/../src/application/catalog/ingredients.js").search(e.request.url.query().get("q")));
}, $apis.requireAuth("users"));

routerAdd("GET", "/api/v1/ingredients/compare", (e) => {
    require(__hooks + "/../src/infrastructure/auth/partner-key.js").authorize(e);
    const params = e.request.url.query();
    return e.json(200, require(__hooks + "/../src/application/catalog/ingredients.js").compare(params.get("first"), params.get("second"), params.get("criteria"), { partner: true }));
});
