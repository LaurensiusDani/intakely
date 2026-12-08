routerAdd("POST", "/api/intakely/explore/activity-routes/estimate", (e) => {
    const { estimate } = require(__hooks + "/../src/application/explore/activity-routes.js");
    return e.json(200, estimate(e.requestInfo().body ?? {}));
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/intakely/explore/activity-routes/terrain", (e) => {
    const { terrain } = require(__hooks + "/../src/application/explore/activity-routes.js");
    return e.json(200, terrain(e.requestInfo().body ?? {}));
}, $apis.requireAuth("users"));
