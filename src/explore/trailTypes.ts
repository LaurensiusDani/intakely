import type { RoutePoint } from "./activityTypes";

export type TrailFilters = { minKcal?: number; maxKcal?: number };
export type LocalTrail = {
  id: string;
  title: string;
  city: string;
  theme: string;
  description: string;
  difficulty: string;
  distanceKm: number;
  durationMin: number;
  steps: number;
  caloriesKcal: number;
  stopsCount: number;
};
export type NearbyStop = {
  id: string;
  name: string;
  trailTitle: string;
  distanceM: number;
  point: RoutePoint;
  businessName: string;
  promotion: string;
};
