const { fetchWalkPlan } = require(__hooks + "/../src/infrastructure/fullyfilled/walk-client.js");

function coordinate(point) {
    if (!point || !Number.isFinite(point.lat) || Math.abs(point.lat) > 90 ||
        !Number.isFinite(point.lng) || Math.abs(point.lng) > 180) {
        throw new BadRequestError("Choose a valid starting point and destination.");
    }
    return { lat: point.lat, lng: point.lng };
}

function points(input) {
    return { origin: coordinate(input.origin), destination: coordinate(input.destination) };
}

function estimate(input) {
    const route = points(input);
    const { weightKg } = input;
    if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 300) {
        throw new BadRequestError("Enter a weight from 20 to 300 kg.");
    }
    return fetchWalkPlan("estimate", { ...route, weightKg });
}

function terrain(input) {
    return fetchWalkPlan("terrain", points(input));
}

module.exports = { estimate, terrain };
