routerAdd("GET", "/api/intakely/foods", (e) => {
    const { searchFoods } = require(__hooks + "/../src/infrastructure/usda/search-diary-foods.js");
    return e.json(200, searchFoods(e.request.url.query().get("query")));
}, $apis.requireAuth("users"));
