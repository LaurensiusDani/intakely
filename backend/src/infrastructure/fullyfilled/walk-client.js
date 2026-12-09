const { logPartnerFailure, transportFailure } = require(__hooks + "/../src/infrastructure/partner-log.js");
const baseUrl = "https://inggrisbng2.stei.site/api/walk-plans/";

function unavailable() {
    return new ApiError(503, "Route estimation is temporarily unavailable. Try again later.");
}

function nonnegative(value) {
    return Number.isFinite(value) && value >= 0;
}

function validEstimate(data) {
    const geometry = data?.route?.geometry;
    return nonnegative(data?.distanceM) && geometry?.type === "LineString" &&
        Array.isArray(geometry.coordinates) && geometry.coordinates.length >= 2 &&
        geometry.coordinates.every(point => Array.isArray(point) && point.length === 2 &&
            Number.isFinite(point[0]) && Math.abs(point[0]) <= 180 &&
            Number.isFinite(point[1]) && Math.abs(point[1]) <= 90) &&
        Array.isArray(data.activities) && ["walk", "jog", "run"].every(mode => data.activities.some(item =>
            item?.activity === mode && nonnegative(item.durationMin) &&
            nonnegative(item.paceMinPerKm) && nonnegative(item.caloriesKcal)));
}

function validTerrain(data) {
    const terrain = data?.terrain;
    return ["flat", "moderate", "hilly"].includes(terrain?.level) &&
        nonnegative(terrain.elevationGainM) && nonnegative(terrain.elevationLossM);
}

function fetchWalkPlan(action, input) {
    const key = $os.getenv("FULLYFILLED_API_KEY");
    if (!key) {
        logPartnerFailure("fullyfilled", action, { reason: "missing FULLYFILLED_API_KEY" });
        throw unavailable();
    }

    let response;
    try {
        response = $http.send({
            url: baseUrl + action,
            method: "POST",
            headers: { "X-API-Key": key, "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify(input),
            timeout: 14,
        });
    } catch (error) {
        logPartnerFailure("fullyfilled", action, { reason: transportFailure(error) });
        throw unavailable();
    }

    if (response.statusCode === 429) {
        logPartnerFailure("fullyfilled", action, { status: 429 });
        throw new ApiError(429, "Too many requests. Wait a moment and try again.");
    }
    if (response.statusCode === 422 && response.json?.error?.code === "ROUTE_NOT_FOUND") {
        throw new ApiError(422, "Choose different points. The walking route must be between 200 m and 15 km.");
    }
    const valid = action === "estimate" ? validEstimate : validTerrain;
    if (response.statusCode !== 200 || !valid(response.json)) {
        logPartnerFailure("fullyfilled", action, {
            status: response.statusCode,
            code: response.statusCode === 200 ? "INVALID_RESPONSE" : response.json?.error?.code,
        });
        throw unavailable();
    }
    return response.json;
}

module.exports = { fetchWalkPlan };
