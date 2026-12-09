import assert from "node:assert/strict";
import test from "node:test";
import { getActivityEstimate, getActivityTerrain, getLocalTrails, getNearbyStops } from "../src/services/ApiService.js";
import { describeExploreFailure } from "../src/explore/exploreFailure.ts";

const origin = { lat: -6.89, lng: 107.61 };
const destination = { lat: -6.90, lng: 107.62 };
const route = { origin, destination };
const calls = [
  () => getActivityEstimate("demo", { ...route, weightKg: 65 }),
  () => getActivityTerrain("demo", route),
  () => getLocalTrails("demo", {}),
  () => getNearbyStops("demo", { ...origin, radiusM: 1000 }),
];

test("Explore rejects an interrupted or incomplete success response", async ({ mock }) => {
  const fetch = mock.method(globalThis, "fetch", async () => ({
    ok: true, status: 200,
    json: async () => { throw new TypeError("Response stream interrupted"); },
  }));
  for (const request of calls) await assert.rejects(request, { kind: "connection" });
  fetch.mock.mockImplementation(async () => new Response("{"));
  for (const request of calls) await assert.rejects(request, /incomplete response/);
  fetch.mock.mockImplementation(async () => Response.json({}));
  for (const request of calls) await assert.rejects(request, /incomplete response/);
});

test("Explore distinguishes network failure, timeout, and upstream HTTP errors", async ({ mock }) => {
  const fallback = { title: "Service unavailable", text: "Try again later." };
  const fetch = mock.method(globalThis, "fetch", async () => { throw new TypeError("Network request failed"); });
  await assert.rejects(calls[0], error => describeExploreFailure(error, fallback).title === "No connection");
  fetch.mock.mockImplementation(async (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("Request aborted")), { once: true });
  }));
  const realSetTimeout = globalThis.setTimeout;
  mock.method(globalThis, "setTimeout", callback => realSetTimeout(callback, 0));
  await assert.rejects(calls[0], error => describeExploreFailure(error, fallback).title === "Request timed out");

  for (const status of [422, 429, 503]) {
    fetch.mock.mockImplementation(async () => Response.json({ message: "Upstream failed" }, { status }));
    await assert.rejects(calls[0], error => {
      assert.equal(error.status, status);
      assert.equal(describeExploreFailure(error, fallback).title, status === 429 ? "Service busy" : fallback.title);
      return true;
    });
  }
  fetch.mock.mockImplementation(async () => Response.json({ trails: [] }));
  assert.deepEqual(await calls[2](), { trails: [] });
});
