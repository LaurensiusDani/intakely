/** @jest-environment node */
import { getActivityEstimate, getActivityTerrain, getLocalTrails, getNearbyStops } from "../src/services/ApiService.js";
import { describeExploreFailure } from "../src/explore/exploreFailure";

const origin = { lat: -6.89, lng: 107.61 };
const destination = { lat: -6.90, lng: 107.62 };
const route = { origin, destination };
const calls = [
  () => getActivityEstimate("demo", { ...route, weightKg: 65 }),
  () => getActivityTerrain("demo", route),
  () => getLocalTrails("demo", {}),
  () => getNearbyStops("demo", { ...origin, radiusM: 1000 }),
];
const fallback = { title: "Service unavailable", text: "Try again later." };

afterEach(() => jest.restoreAllMocks());

test("Explore rejects an interrupted or incomplete success response", async () => {
  const fetch = jest.spyOn(globalThis, "fetch").mockImplementation(async () => ({
    ok: true, status: 200,
    json: async () => { throw new TypeError("Response stream interrupted"); },
  }));
  for (const request of calls) await expect(request()).rejects.toMatchObject({ kind: "connection" });
  fetch.mockImplementation(async () => new Response("{"));
  for (const request of calls) await expect(request()).rejects.toThrow(/incomplete response/);
  fetch.mockImplementation(async () => Response.json({}));
  for (const request of calls) await expect(request()).rejects.toThrow(/incomplete response/);
});

test("Explore tells a lost connection apart from a timeout", async () => {
  const fetch = jest.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Network request failed"));
  const offline = await calls[0]().catch(error => error);
  expect(describeExploreFailure(offline, fallback).title).toBe("No connection");

  fetch.mockImplementation(async (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("Request aborted")), { once: true });
  }));
  const realSetTimeout = globalThis.setTimeout;
  jest.spyOn(globalThis, "setTimeout").mockImplementation(callback => realSetTimeout(callback, 0));
  const slow = await calls[0]().catch(error => error);
  expect(describeExploreFailure(slow, fallback).title).toBe("Request timed out");
});

test.each([422, 429, 503])("Explore surfaces upstream HTTP %i with a matching message", async (status) => {
  jest.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ message: "Upstream failed" }, { status }));
  const error = await calls[0]().catch(problem => problem);
  expect(error.status).toBe(status);
  expect(describeExploreFailure(error, fallback).title).toBe(status === 429 ? "Service busy" : fallback.title);
});

test("an empty trail list is returned as-is", async () => {
  jest.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ trails: [] }));
  await expect(calls[2]()).resolves.toEqual({ trails: [] });
});
