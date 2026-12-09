function authorize(e) {
    const key = e.request.header.get("X-API-Key");
    if (!/^[a-f0-9]{64}$/.test(key)) {
        throw new UnauthorizedError("A valid X-API-Key is required.");
    }
    const hash = $security.sha256(key);
    const allowedHashes = $os.getenv("INTAKELY_PARTNER_KEY_HASHES").split(",");
    // sha256 returns lowercase hex; accept hashes pasted into .env in either case.
    if (!allowedHashes.some((allowed) => $security.equal(hash, allowed.trim().toLowerCase()))) {
        throw new UnauthorizedError("A valid X-API-Key is required.");
    }
}

module.exports = { authorize };
