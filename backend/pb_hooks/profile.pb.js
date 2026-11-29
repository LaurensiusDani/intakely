routerAdd("GET", "/api/intakely/profile", (e) => require(__hooks + "/profile.js").summary(e), $apis.requireAuth("users"));
routerAdd("GET", "/api/intakely/profile/weights", (e) => require(__hooks + "/profile.js").listWeights(e), $apis.requireAuth("users"));
routerAdd("PATCH", "/api/intakely/profile/body", (e) => require(__hooks + "/profile.js").updateBody(e), $apis.requireAuth("users"));
routerAdd("PATCH", "/api/intakely/profile/weights", (e) => require(__hooks + "/profile.js").updateWeight(e), $apis.requireAuth("users"));
routerAdd("PATCH", "/api/intakely/profile/targets", (e) => require(__hooks + "/profile.js").updateTargets(e), $apis.requireAuth("users"));
routerAdd("PATCH", "/api/intakely/profile/account", (e) => require(__hooks + "/profile.js").updateAccount(e), $apis.requireAuth("users"));
