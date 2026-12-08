routerAdd("GET", "/api/intakely/explore/local-trails", (e) => {
    const { measuredTrails } = require(__hooks + "/../src/application/explore/local-trails.js");
    return e.json(200, measuredTrails(e.request.url.query()));
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/intakely/explore/local-trails/nearby", (e) => {
    const { nearbyStops } = require(__hooks + "/../src/application/explore/local-trails.js");
    return e.json(200, nearbyStops(e.requestInfo().body ?? {}));
}, $apis.requireAuth("users"));
