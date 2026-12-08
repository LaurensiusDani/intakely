routerAdd("GET", "/api/intakely/profile", (e) => {
    const { summary } = require(__hooks + "/../src/application/profile/manage-profile.js");
    return e.json(200, summary(e.app, e.auth.id));
}, $apis.requireAuth("users"));
routerAdd("GET", "/api/intakely/profile/weights", (e) => {
    const { listWeights } = require(__hooks + "/../src/application/profile/manage-profile.js");
    return e.json(200, listWeights(e.app, e.auth.id, e.request.url.query().get("before")));
}, $apis.requireAuth("users"));
routerAdd("PATCH", "/api/intakely/profile/body", (e) => {
    const { updateBody } = require(__hooks + "/../src/application/profile/manage-profile.js");
    return e.json(200, updateBody(e.app, e.auth.id, e.requestInfo().body));
}, $apis.requireAuth("users"));
routerAdd("PATCH", "/api/intakely/profile/weights", (e) => {
    const { updateWeight } = require(__hooks + "/../src/application/profile/manage-profile.js");
    return e.json(200, updateWeight(e.app, e.auth.id, e.requestInfo().body));
}, $apis.requireAuth("users"));
routerAdd("PATCH", "/api/intakely/profile/targets", (e) => {
    const { updateTargets } = require(__hooks + "/../src/application/profile/manage-profile.js");
    return e.json(200, updateTargets(e.app, e.auth.id, e.requestInfo().body));
}, $apis.requireAuth("users"));
routerAdd("PATCH", "/api/intakely/profile/account", (e) => {
    const { updateAccount } = require(__hooks + "/../src/application/profile/manage-profile.js");
    return e.json(200, updateAccount(e.app, e.auth.id, e.requestInfo().body));
}, $apis.requireAuth("users"));
