routerAdd("GET", "/api/intakely/reports", (e) => {
    const { nutritionReport } = require(__hooks + "/../src/application/reports/nutrition-report.js");
    return e.json(200, nutritionReport(e.app, e.auth.id, e.request.url.query().get("period")));
}, $apis.requireAuth("users"));
