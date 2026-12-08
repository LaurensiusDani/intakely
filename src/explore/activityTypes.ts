export type RoutePoint = { lat: number; lng: number };
export type RoutePoints = { origin: RoutePoint; destination: RoutePoint };
export type RouteInput = RoutePoints & { weightKg: number };
export type ActivityMode = "walk" | "jog" | "run";
export type RouteEstimate = {
  distanceM: number;
  activities: { activity: ActivityMode; durationMin: number; paceMinPerKm: number; caloriesKcal: number }[];
  route: { geometry: { type: "LineString"; coordinates: [number, number][] } };
};
export type RouteTerrain = { level: "flat" | "moderate" | "hilly"; elevationGainM: number; elevationLossM: number };
export type ActivityMapProps = {
  origin?: RoutePoint;
  destination?: RoutePoint;
  coordinates?: [number, number][];
  selected?: RoutePoint;
  center?: RoutePoint;
  onSelect?: (point: RoutePoint) => void;
  preview?: boolean;
};
