import assert from "node:assert/strict";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const hook = readFileSync(new URL("../backend/pb_hooks/ingredients.pb.js", import.meta.url), "utf8");
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const first = "a".repeat(64);
const second = "b".repeat(64);

class Unauthorized extends Error {}
class BadRequest extends Error {}

function lookup(key, query, hashes = [sha256(first), sha256(second)]) {
  let route;
  const context = {
    routerAdd(method, path, handler) {
      assert.equal(method, "GET");
      assert.equal(path, "/api/v1/ingredients");
      route = handler;
    },
    UnauthorizedError: Unauthorized,
    BadRequestError: BadRequest,
    $os: { getenv: name => name === "INTAKELY_PARTNER_KEY_HASHES" ? hashes.join(",") : "" },
    $security: {
      sha256,
      equal: (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b)),
    },
  };
  const partner = { exports: {} };
  runInNewContext(readFileSync(new URL("../backend/src/infrastructure/auth/partner-key.js", import.meta.url), "utf8"), { ...context, module: partner });
  runInNewContext(hook, { ...context, __hooks: ".", require: () => partner.exports });
  return route({
    request: { header: new Headers({ "X-API-Key": key }), url: { query: () => new URLSearchParams({ q: query }) } },
    json(status, body) {
      assert.equal(status, 200);
      return JSON.parse(JSON.stringify(body));
    },
  });
}

test("the partner route returns labeled sample nutrition and an empty list for no matches", () => {
  assert.deepEqual(lookup(first, " TEMPEH "), {
    source: "sample",
    items: [{ id: "tempeh", name: "Tempeh", per100g: { caloriesKcal: 190, proteinG: 19, fatG: 10, carbsG: 9 } }],
  });
  assert.deepEqual(lookup(second, "broccoli"), { source: "sample", items: [] });
  assert.throws(() => lookup(first, ""), BadRequest);
  assert.throws(() => lookup(first, "x".repeat(101)), BadRequest);
});

test("only configured partner keys are accepted, and one can be revoked independently", () => {
  assert.throws(() => lookup("", "tempeh"), Unauthorized);
  assert.throws(() => lookup("c".repeat(64), "tempeh"), Unauthorized);
  assert.throws(() => lookup(first, "tempeh", []), Unauthorized);
  assert.throws(() => lookup(first, "tempeh", [sha256(second)]), Unauthorized);
  assert.equal(lookup(second, "tempeh", [sha256(second)]).items.length, 1);
});
