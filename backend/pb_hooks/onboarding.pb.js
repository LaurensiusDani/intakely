routerAdd("GET", "/api/intakely/onboarding", (e) => {
    const { status } = require(__hooks + "/../src/application/profile/onboarding.js");
    return e.json(200, status(e.app, e.auth.id));
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/intakely/onboarding/estimate", (e) => {
    const { estimate } = require(__hooks + "/../src/application/profile/onboarding.js");
    return e.json(200, estimate(e.requestInfo().body));
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/intakely/onboarding", (e) => {
    const { complete } = require(__hooks + "/../src/application/profile/onboarding.js");
    return e.json(200, complete(e.app, e.auth.id, e.requestInfo().body));
}, $apis.requireAuth("users"));
