const { get } = require(__hooks + "/../src/infrastructure/nusajalur/client.js");

function calorieBound(raw) {
    if (raw == null || raw === "") return undefined;
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
        throw new BadRequestError("Use non-negative whole numbers for calories.");
    }
    return Number(raw);
}

function measuredTrails(query) {
    const min = calorieBound(query.get("min_kcal"));
    const max = calorieBound(query.get("max_kcal"));
    if (min !== undefined && max !== undefined && min > max) {
        throw new BadRequestError("Minimum calories cannot exceed maximum calories.");
    }
    const params = {};
    if (min !== undefined) params.min_kcal = min;
    if (max !== undefined) params.max_kcal = max;
    // The app loads the unfiltered catalog each time Nearby Stops opens, so only that request is cached.
    const cacheKey = Object.keys(params).length ? undefined : "nusajalur:measured-trails";
    const { items, stale } = get("measured-trails", params, "trails", cacheKey);
    const trails = items.map(item => ({
        id: item.trail_id, title: item.title, city: item.city, theme: item.theme,
        description: item.description, difficulty: item.difficulty, distanceKm: item.distance_km,
        durationMin: item.est_duration_min, steps: item.est_steps, caloriesKcal: item.est_kcal,
        stopsCount: item.waypoints_count,
    }));
    return stale ? { trails, stale: true } : { trails };
}

// The app offers 1, 3 and 5 km; larger radii only add load on Nusajalur.
const maxRadiusM = 5000;

function nearbyStops(input) {
    const { lat, lng, radiusM = 1000 } = input;
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180 ||
        !Number.isFinite(radiusM) || radiusM <= 0 || radiusM > maxRadiusM) {
        throw new BadRequestError("Provide valid search coordinates and a radius from 1 to 5000 m.");
    }
    const stops = get("destinations-nearby", { lat, lon: lng, radius_m: radiusM }, "destinations").items.map(item => ({
        id: item.waypoint_id, name: item.name, trailTitle: item.trail_title, distanceM: item.distance_m,
        point: { lat: item.lat, lng: item.lon }, businessName: item.umkm_name, promotion: item.promo_teaser,
    }));
    return { stops };
}

module.exports = { measuredTrails, nearbyStops };
