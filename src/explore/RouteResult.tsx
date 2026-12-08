import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, Text, View } from "react-native";
import { ActivityMap } from "./ActivityMap";
import type { ActivityMode, RouteEstimate, RoutePoints, RouteTerrain } from "./activityTypes";

const modes = { walk: "Walk", jog: "Jog", run: "Run" } as const;
const terrainLabels = { flat: "Flat", moderate: "Moderate", hilly: "Hilly" } as const;
const distance = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function RouteResult({ estimate, terrain, points }: {
  estimate: RouteEstimate; terrain: RouteTerrain | "loading" | "error"; points: RoutePoints;
}) {
  const [mode, setMode] = useState<ActivityMode>("walk");
  const [mapsError, setMapsError] = useState(false);
  const selected = estimate.activities.find(activity => activity.activity === mode);
  const paceSeconds = Math.round((selected?.paceMinPerKm ?? 0) * 60);
  const pace = Math.floor(paceSeconds / 60) + ":" + String(paceSeconds % 60).padStart(2, "0");

  async function openMaps() {
    const { origin, destination } = points;
    setMapsError(false);
    const url = "https://www.google.com/maps/dir/?api=1&travelmode=walking" +
      "&origin=" + encodeURIComponent(origin.lat + "," + origin.lng) +
      "&destination=" + encodeURIComponent(destination.lat + "," + destination.lng);
    try {
      await Linking.openURL(url);
    } catch {
      setMapsError(true);
    }
  }

  return (
    <>
      <ActivityMap origin={points.origin} destination={points.destination} coordinates={estimate.route.geometry.coordinates} />
      <Text className="rounded-xl bg-forest-soft px-4 py-3 text-2xl font-bold text-forest-deep">
        {distance.format(estimate.distanceM / 1000)} km
      </Text>
      <View className="flex-row gap-2">
        {(Object.keys(modes) as ActivityMode[]).map(id => (
          <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: mode === id }}
            onPress={() => setMode(id)}
            className={"min-h-11 flex-1 items-center justify-center rounded-xl " + (mode === id ? "bg-forest" : "bg-forest-soft")}>
            <Text className={"font-bold " + (mode === id ? "text-white" : "text-forest-deep")}>{modes[id]}</Text>
          </Pressable>
        ))}
      </View>
      {selected && (
        <View className="flex-row flex-wrap gap-4 rounded-2xl bg-[#FFF0D8] p-4">
          <View className="flex-grow gap-1">
            <Text className="text-forest-deep">Time</Text>
            <Text className="text-lg font-bold text-forest-deep">{selected.durationMin} min</Text>
          </View>
          <View className="flex-grow gap-1">
            <Text className="text-forest-deep">Pace</Text>
            <Text className="text-lg font-bold text-forest-deep">{pace} min/km</Text>
          </View>
          <View className="flex-grow gap-1">
            <Text className="text-forest-deep">Estimated calories</Text>
            <Text className="text-lg font-bold text-forest-deep">{selected.caloriesKcal} kcal</Text>
          </View>
        </View>
      )}
      <View accessibilityLiveRegion="polite" className="gap-2 rounded-2xl border border-forest/20 p-4">
        <Text className="text-lg font-bold text-forest-deep">Terrain</Text>
        {terrain === "loading" ? (
          <View className="flex-row items-center gap-2">
            <ActivityIndicator color="#176B50" />
            <Text className="text-forest-deep">Loading terrain…</Text>
          </View>
        ) : terrain === "error" ? (
          <Text className="text-forest-deep">Terrain unavailable. You can still use the route estimate.</Text>
        ) : (
          <View className="flex-row flex-wrap items-center gap-3">
            <Text className="rounded-xl bg-[#EEE6C1] px-3 py-2 font-bold text-forest-deep">{terrainLabels[terrain.level]}</Text>
            <Text className="text-forest-deep">{terrain.elevationGainM} m uphill</Text>
            <Text className="text-forest-deep">{terrain.elevationLossM} m downhill</Text>
          </View>
        )}
      </View>
      <Pressable accessibilityRole="link" onPress={() => void openMaps()}
        className="min-h-12 items-center justify-center rounded-xl bg-[#D6EAC9] px-4 py-2">
        <Text className="text-base font-bold text-forest-deep">Open in Maps</Text>
      </Pressable>
      {mapsError && <Text accessibilityLiveRegion="polite" className="text-red-800">Couldn’t open Maps. Try again.</Text>}
      <Text className="text-center text-xs leading-5 text-forest-deep">
        © OpenStreetMap contributors · Route via OSRM · Estimates by FullyFilled
        {typeof terrain === "object" ? " · Elevation by Open-Meteo" : ""}
      </Text>
    </>
  );
}
