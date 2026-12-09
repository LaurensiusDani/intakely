export type ExploreFailure = { title: string; text: string };

export function describeExploreFailure(error: unknown, fallback: ExploreFailure): ExploreFailure {
  if (!(error instanceof Error)) return fallback;
  if ("kind" in error && error.kind === "connection") {
    return { title: "No connection", text: "Check your internet connection and try again." };
  }
  if ("kind" in error && error.kind === "timeout") {
    return { title: "Request timed out", text: "The request took too long. Check your connection and try again." };
  }
  if ("status" in error && error.status === 429) {
    return { title: "Service busy", text: "Too many requests. Wait a moment and try again." };
  }
  return fallback;
}
