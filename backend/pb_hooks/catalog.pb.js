routerAdd("GET", "/api/intakely/foods/search", (e) => {
    return e.json(200, require(__hooks + "/usda.js").search(e.request.url.query().get("q")));
}, $apis.requireAuth("users"));

routerAdd("GET", "/api/v1/ingredients/compare", (e) => {
    require(__hooks + "/partner.js").authorize(e);
    const params = e.request.url.query();
    return e.json(200, require(__hooks + "/usda.js").compare(params.get("first"), params.get("second"), params.get("criteria")));
});
