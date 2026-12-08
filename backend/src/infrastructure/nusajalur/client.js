const baseUrl = "https://matchabaobei.stei.fun/api/v1/public/";

function unavailable() {
    return new ApiError(503, "Nusajalur is temporarily unavailable. Try again later.");
}

function get(path, params, listKey) {
    const key = $os.getenv("NUSAJALUR_API_KEY");
    if (!key) throw unavailable();
    const query = Object.entries(params).map(([name, value]) => name + "=" + encodeURIComponent(value)).join("&");

    let response;
    try {
        response = $http.send({
            url: baseUrl + path + (query ? "?" + query : ""),
            method: "GET",
            headers: { "X-API-Key": key, "Accept": "application/json" },
            timeout: 8,
        });
    } catch (_) {
        throw unavailable();
    }

    if (response.statusCode === 429) throw new ApiError(429, "Too many requests. Wait a moment and try again.");
    const items = response.json?.[listKey];
    if (response.statusCode !== 200 || !Array.isArray(items) ||
        items.some(item => !item || typeof item !== "object" || Array.isArray(item))) throw unavailable();
    return items;
}

module.exports = { get };
