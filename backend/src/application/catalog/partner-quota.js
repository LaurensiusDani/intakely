// Partners and the app's food search share one USDA key, which allows about 1,000 requests per hour.
// Partners get a fixed share per clock hour, so their traffic cannot use up the quota the app needs.
const defaultHourlyShare = 500;
const storeKey = "usda-partner-usage";
const hourMs = 60 * 60 * 1000;

function hourlyShare() {
    const raw = $os.getenv("USDA_PARTNER_HOURLY_LIMIT");
    return /^\d+$/.test(raw || "") ? Number(raw) : defaultHourlyShare;
}

// Call once per USDA request made for a partner, after input validation.
// The read and write are not atomic, so concurrent partner requests can overshoot by a few calls;
// the gateway's 20 requests per second cap keeps that small.
function reservePartnerUsdaCall() {
    const now = Date.now();
    const hour = Math.floor(now / hourMs);
    let usage = null;
    try {
        usage = JSON.parse($app.store().get(storeKey) || "null");
    } catch (_) {
        usage = null;
    }
    const used = usage && usage.hour === hour && Number.isFinite(usage.used) ? usage.used : 0;
    if (used >= hourlyShare()) {
        const minutes = Math.ceil(((hour + 1) * hourMs - now) / 60000);
        throw new ApiError(429, "The partner share of the USDA quota is used up. Try again in " + minutes + " min.");
    }
    $app.store().set(storeKey, JSON.stringify({ hour, used: used + 1 }));
}

module.exports = { reservePartnerUsdaCall };
