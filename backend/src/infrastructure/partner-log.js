// Records why a call to another group's API failed, so a 503 can be traced in the PocketBase logs.
// Entries never include API keys, coordinates or other request data.
function logPartnerFailure(service, endpoint, details) {
    const attributes = ["service", service, "endpoint", endpoint];
    for (const [name, value] of Object.entries(details)) {
        if (value === undefined || value === null || value === "") continue;
        // Partner error codes are free text; keep them short.
        attributes.push(name, typeof value === "string" ? value.slice(0, 64) : value);
    }
    $app.logger().warn("Partner API call failed", ...attributes);
}

// Go transport errors quote the full URL, which can carry the user's location, so keep only the kind.
function transportFailure(error) {
    return /deadline|timeout/i.test(String(error)) ? "timeout" : "network";
}

module.exports = { logPartnerFailure, transportFailure };
