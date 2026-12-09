const baseUrl = (
  process.env.EXPO_PUBLIC_API_URL ?? "https://jensenhuang.stei.fun"
).replace(/\/$/, "");

const users = "/api/collections/users";
const entries = "/api/collections/diary_entries/records";
const water = "/api/collections/water_entries/records";
const onboarding = "/api/intakely/onboarding";

/** @type {(token: string) => void} */
let onUnauthorized = () => {};

/** @param {(token: string) => void} handler */
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

/**
 * @param {string} path
 * @param {{ method?: string, body?: object, token?: string, timeoutMs?: number, validateResponse?: (data: any) => boolean }} options
 */
async function request(path, { method = "GET", body, token, timeoutMs = 10000, validateResponse } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(baseUrl + path, {
      method,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(body && { "Content-Type": "application/json" }),
        ...(token && { Authorization: token }),
      },
      body: body && JSON.stringify(body),
    });

    if (response.status === 401 && token) {
      onUnauthorized(token);
    }
    if (response.status === 429) {
      throw Object.assign(new Error("Too many requests. Wait a moment and try again."), { status: 429 });
    }

    const data = await response.json().catch(error => {
      if (validateResponse && response.ok && error instanceof TypeError) throw error;
      return null;
    });
    if (!response.ok) {
      const fieldError = Object.values(data?.data ?? {}).find(
        (field) => field?.message,
      );
      throw Object.assign(new Error(fieldError?.message ?? data?.message ?? "The service is unavailable. Try again."),
        { status: response.status });
    }
    if (validateResponse && !validateResponse(data)) {
      throw new Error("The service sent an incomplete response. Try again.");
    }
    return data;
  } catch (error) {
    if (controller.signal.aborted) {
      throw Object.assign(new Error("The request timed out. Try again."), { kind: "timeout" });
    }
    if (validateResponse && error instanceof TypeError) {
      throw Object.assign(new Error("The connection was interrupted."), { kind: "connection" });
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

/** @param {{name: string, email: string, password: string}} account */
export function signUp({ name, email, password }) {
  return request(users + "/records", {
    method: "POST",
    body: { name, email, password, passwordConfirm: password },
  });
}

/** @param {string} email @param {string} password */
export async function signIn(email, password) {
  return withOnboarding(await request(users + "/auth-with-password", {
    method: "POST",
    body: { identity: email, password },
  }));
}

/** @param {string} token */
export async function refreshSession(token) {
  return withOnboarding(await request(users + "/auth-refresh", { method: "POST", token }));
}

/** @param {{ token: string, record: { id: string, name?: string, email?: string } }} auth */
async function withOnboarding({ token, record }) {
  const status = await request(onboarding, { token });
  return {
    token,
    record: { id: record.id, name: record.name, email: record.email },
    onboardingComplete: status.completed,
  };
}

/** @param {string} token @param {object} body */
export function estimateTargets(token, body) {
  return request(onboarding + "/estimate", { method: "POST", token, body });
}

/** @param {string} token @param {object} body */
export function finishOnboarding(token, body) {
  return request(onboarding, { method: "POST", token, body });
}

/** @param {string} token @param {string} firstDay @param {string} nextMonth */
export async function listDiaryMonth(token, firstDay, nextMonth) {
  return listDiaryRecords(token, entries, `loggedOn >= "${firstDay}" && loggedOn < "${nextMonth}"`);
}

/** @param {string} token @param {string} day */
export function listWaterEntries(token, day) {
  return listDiaryRecords(token, water, `loggedOn = "${day}"`);
}

/** @param {string} token @param {string} path @param {string} filter */
async function listDiaryRecords(token, path, filter) {
  const items = [];
  let page = 1;
  let totalPages;
  do {
    const data = await request(`${path}?filter=${encodeURIComponent(filter)}&sort=loggedOn,id&perPage=200&page=${page}`, { token });
    items.push(...data.items);
    totalPages = data.totalPages;
    page++;
  } while (page <= totalPages);
  return items;
}

/** @param {string} token @param {{id: string, [field: string]: string | number}} entry */
export async function createEntry(token, entry) {
  return createDiaryRecord(token, entries, entry);
}

/** @param {string} token @param {{id: string, loggedOn: string, owner: string, amountMl: number}} entry */
export function createWaterEntry(token, entry) {
  return createDiaryRecord(token, water, entry);
}

/** @param {string} token @param {string} path @param {{id: string, [field: string]: string | number}} entry */
async function createDiaryRecord(token, path, entry) {
  try {
    return await request(path, { method: "POST", token, body: entry });
  } catch (saveError) {
    const existing = await request(`${path}/${entry.id}`, { token }).catch(() => null);
    if (existing && Object.entries(entry).every(([key, value]) => existing[key] === value)) {
      return existing;
    }
    throw saveError;
  }
}

/** @param {string} token @param {string} id */
export function getDiaryEntry(token, id) {
  return request(`${entries}/${encodeURIComponent(id)}`, { token });
}

/** @param {string} token @param {string} id @param {number} quantity @param {string} unit */
export function updateDiaryServing(token, id, quantity, unit) {
  return request(`${entries}/${encodeURIComponent(id)}`, { method: "PATCH", token, body: { quantity, unit } });
}

/** @param {string} token @param {string} query */
export async function searchFoods(token, query) {
  const data = await request(`/api/intakely/foods?query=${encodeURIComponent(query)}`, { token });
  return data.foods;
}

/** @param {string} token @param {string} id */
export function deleteDiaryEntry(token, id) {
  return request(`${entries}/${encodeURIComponent(id)}`, { method: "DELETE", token });
}

/** @param {string} token @param {string} id @param {number} amountMl */
export function updateWaterEntry(token, id, amountMl) {
  return request(`${water}/${encodeURIComponent(id)}`, { method: "PATCH", token, body: { amountMl } });
}

/** @param {string} token @param {string} id */
export function deleteWaterEntry(token, id) {
  return request(`${water}/${encodeURIComponent(id)}`, { method: "DELETE", token });
}

/** @param {string} token @param {string} day */
export async function getDiaryTarget(token, day) {
  const data = await request(`/api/intakely/diary-targets?day=${encodeURIComponent(day)}`, { token });
  return data.target;
}

/** @param {string} token */
export function getProfile(token) {
  return request("/api/intakely/profile", { token });
}

/** @param {string} token @param {string} [before] */
export function listProfileWeights(token, before) {
  return request("/api/intakely/profile/weights" + (before ? "?before=" + encodeURIComponent(before) : ""), { token });
}

/** @param {string} token @param {"account" | "body" | "weights" | "targets"} section @param {object} body */
export function saveProfile(token, section, body) {
  return request("/api/intakely/profile/" + section, { method: "PATCH", token, body });
}

/** @param {string} token @param {"today" | "yesterday" | "thisWeek" | "lastWeek"} period */
export function getReport(token, period) {
  return request("/api/intakely/reports?period=" + encodeURIComponent(period), { token });
}

/** @param {string} token @param {object} body */
export function logDiaryFood(token, body) {
  return request("/api/intakely/diary-log", { method: "POST", token, body });
}

/** @param {string} token */
export async function listSavedFoods(token) {
  const items = [];
  let page = 1;
  do {
    const data = await request("/api/intakely/saved-foods?page=" + page, { token });
    items.push(...data.items);
    page = data.nextPage;
  } while (page !== null);
  return items;
}

/** @param {string} token @param {string} month */
export async function getDiaryMonthTargets(token, month) {
  const data = await request("/api/intakely/diary-targets?month=" + encodeURIComponent(month), { token });
  return data.targets;
}

/** @param {string} token @param {import("../explore/activityTypes").RouteInput} body
 * @returns {Promise<import("../explore/activityTypes").RouteEstimate>}
 */
export function getActivityEstimate(token, body) {
  return request("/api/intakely/explore/activity-routes/estimate", {
    method: "POST", token, body, timeoutMs: 17000,
    validateResponse: data => Array.isArray(data?.activities) && Array.isArray(data?.route?.geometry?.coordinates),
  });
}

/** @param {string} token @param {import("../explore/activityTypes").RoutePoints} body
 * @returns {Promise<{terrain: import("../explore/activityTypes").RouteTerrain}>}
 */
export function getActivityTerrain(token, body) {
  return request("/api/intakely/explore/activity-routes/terrain", {
    method: "POST", token, body, timeoutMs: 17000,
    validateResponse: data => ["flat", "moderate", "hilly"].includes(data?.terrain?.level),
  });
}

/** @param {string} token @param {import("../explore/trailTypes").TrailFilters} filters
 * @returns {Promise<{trails: import("../explore/trailTypes").LocalTrail[]}>}
 */
export function getLocalTrails(token, { minKcal, maxKcal }) {
  const params = new URLSearchParams();
  if (minKcal !== undefined) params.set("min_kcal", String(minKcal));
  if (maxKcal !== undefined) params.set("max_kcal", String(maxKcal));
  const query = params.toString();
  return request("/api/intakely/explore/local-trails" + (query ? "?" + query : ""), {
    token, validateResponse: data => Array.isArray(data?.trails),
  });
}

/** @param {string} token @param {import("../explore/activityTypes").RoutePoint & {radiusM: number}} body
 * @returns {Promise<{stops: import("../explore/trailTypes").NearbyStop[]}>}
 */
export function getNearbyStops(token, body) {
  return request("/api/intakely/explore/local-trails/nearby", {
    method: "POST", token, body, validateResponse: data => Array.isArray(data?.stops),
  });
}
