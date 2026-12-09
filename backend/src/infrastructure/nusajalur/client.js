const { logPartnerFailure, transportFailure } = require(__hooks + "/../src/infrastructure/partner-log.js");
const baseUrl = "https://matchabaobei.stei.fun/api/v1/public/";
// A fresh copy answers without calling Nusajalur. An older copy is served only while Nusajalur is failing.
const freshMs = 10 * 60 * 1000;
const staleMs = 24 * 60 * 60 * 1000;

function unavailable() {
    return new ApiError(503, "Nusajalur is temporarily unavailable. Try again later.");
}

function fetchItems(path, params, listKey) {
    const key = $os.getenv("NUSAJALUR_API_KEY");
    if (!key) {
        logPartnerFailure("nusajalur", path, { reason: "missing NUSAJALUR_API_KEY" });
        throw unavailable();
    }
    const query = Object.entries(params).map(([name, value]) => name + "=" + encodeURIComponent(value)).join("&");

    let response;
    try {
        response = $http.send({
            url: baseUrl + path + (query ? "?" + query : ""),
            method: "GET",
            headers: { "X-API-Key": key, "Accept": "application/json" },
            timeout: 8,
        });
    } catch (error) {
        logPartnerFailure("nusajalur", path, { reason: transportFailure(error) });
        throw unavailable();
    }

    if (response.statusCode === 429) {
        logPartnerFailure("nusajalur", path, { status: 429 });
        throw new ApiError(429, "Too many requests. Wait a moment and try again.");
    }
    const items = response.json?.[listKey];
    if (response.statusCode !== 200 || !Array.isArray(items) ||
        items.some(item => !item || typeof item !== "object" || Array.isArray(item))) {
        logPartnerFailure("nusajalur", path, {
            status: response.statusCode,
            code: response.statusCode === 200 ? "INVALID_RESPONSE" : response.json?.error?.code,
        });
        throw unavailable();
    }
    return items;
}

function readCache(cacheKey) {
    try {
        const copy = JSON.parse($app.store().get(cacheKey) || "null");
        return copy && Number.isFinite(copy.savedAt) && Array.isArray(copy.items) ? copy : null;
    } catch (_) {
        return null;
    }
}

// Pass cacheKey only for requests with a fixed set of inputs, so the in-memory store stays small.
function get(path, params, listKey, cacheKey) {
    if (!cacheKey) return { items: fetchItems(path, params, listKey), stale: false };

    const copy = readCache(cacheKey);
    const age = copy ? Date.now() - copy.savedAt : Infinity;
    if (age < freshMs) return { items: copy.items, stale: false };
    try {
        const items = fetchItems(path, params, listKey);
        // Store JSON text: PocketBase runs hooks in several JS runtimes that share only this store.
        $app.store().set(cacheKey, JSON.stringify({ savedAt: Date.now(), items }));
        return { items, stale: false };
    } catch (error) {
        if (age < staleMs) return { items: copy.items, stale: true };
        throw error;
    }
}

module.exports = { get };
