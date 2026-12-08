import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { ActivityIndicator, Keyboard, Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Screen } from "../components/Screen";
import { getLocalTrails, getNearbyStops } from "../services/ApiService";
import { useSession } from "../session";
import type { RoutePoint } from "./activityTypes";
import { readCurrentLocation } from "./location";
import type { LocalTrail, NearbyStop, TrailFilters } from "./trailTypes";

type ListState<Item> = { status: "loading" | "error" } | { status: "ready"; items: Item[] };
type Tab = "Trails" | "Nearby Stops";

const radii = [1000, 3000, 5000];
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

function Button({ label, onPress, secondary = false, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      className={"min-h-11 items-center justify-center rounded-xl px-4 py-2 " +
        (secondary ? "bg-[#E1EED5]" : "bg-forest") + (disabled ? " opacity-60" : "")}>
      <Text className={"text-center font-bold " + (secondary ? "text-forest-deep" : "text-white")}>{label}</Text>
    </Pressable>
  );
}

function Notice({ title, text, action }: { title: string; text: string; action?: { label: string; run: () => void } }) {
  return (
    <View accessibilityLiveRegion="polite" className="gap-3 rounded-2xl bg-forest-soft p-5">
      <Text className="text-lg font-bold text-forest-deep">{title}</Text>
      <Text className="text-forest-deep">{text}</Text>
      {action && <Button label={action.label} onPress={action.run} />}
    </View>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <View accessibilityLiveRegion="polite" className="flex-row items-center gap-3 rounded-xl bg-forest-soft p-4">
      <ActivityIndicator color="#176B50" />
      <Text className="text-forest-deep">{label}</Text>
    </View>
  );
}

function TrailFacts({ trail }: { trail: LocalTrail }) {
  const facts = [
    { label: "Distance", value: number.format(trail.distanceKm) + " km" },
    { label: "Duration", value: number.format(trail.durationMin) + " min" },
    { label: "Steps", value: number.format(trail.steps) },
    { label: "Est. calories", value: number.format(trail.caloriesKcal) + " kcal" },
  ];
  return (
    <View className="flex-row flex-wrap gap-x-4 gap-y-2">
      {facts.map(({ label, value }) => (
        <View key={label} className="flex-grow">
          <Text className="font-semibold text-forest-deep">{value}</Text>
          <Text className="text-xs text-forest-deep">{label}</Text>
        </View>
      ))}
    </View>
  );
}

function TrailBadges({ trail }: { trail: LocalTrail }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {!!trail.theme && <Text className="rounded-full bg-[#E4EED7] px-3 py-1 text-forest-deep">{trail.theme}</Text>}
      {!!trail.difficulty && <Text className="rounded-full bg-[#F3E8BE] px-3 py-1 text-forest-deep">{trail.difficulty}</Text>}
    </View>
  );
}

function TrailSheet({ trail, close }: { trail: LocalTrail; close: () => void }) {
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <View className="flex-1 justify-end bg-black/40">
        <Pressable accessibilityRole="button" accessibilityLabel="Close trail details" onPress={close}
          className="absolute inset-0" />
        <SafeAreaView edges={["bottom"]} accessibilityViewIsModal className="max-h-[80%] rounded-t-3xl bg-cream">
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
            <View className="flex-row items-start justify-between gap-3">
              <Text accessibilityRole="header" className="flex-1 text-2xl font-bold text-forest-deep">{trail.title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close}
                className="h-11 w-11 items-center justify-center">
                <SymbolView name={{ android: "close", ios: "xmark", web: "close" }} size={22} tintColor="#0F4D39" />
              </Pressable>
            </View>
            <Text className="text-forest-deep">{trail.city}</Text>
            <TrailBadges trail={trail} />
            {!!trail.description && <Text className="text-base leading-6 text-forest-deep">{trail.description}</Text>}
            <Text className="rounded-xl bg-forest-soft px-4 py-3 font-semibold text-forest-deep">
              {number.format(trail.stopsCount)} {trail.stopsCount === 1 ? "stopping point" : "stopping points"}
            </Text>
            <TrailFacts trail={trail} />
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function parseBound(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return /^\d+$/.test(trimmed) && Number.isSafeInteger(Number(trimmed)) ? Number(trimmed) : NaN;
}

export function LocalTrails({ goBack, estimateRoute }: { goBack: () => void; estimateRoute: (stop: NearbyStop) => void }) {
  const token = useSession().session?.token;
  const [tab, setTab] = useState<Tab>("Trails");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [filterError, setFilterError] = useState("");
  const [filters, setFilters] = useState<TrailFilters>({});
  const [trails, setTrails] = useState<ListState<LocalTrail>>({ status: "loading" });
  const [selectedTrail, setSelectedTrail] = useState<LocalTrail>();
  const [radius, setRadius] = useState(1000);
  const [nearby, setNearby] = useState<ListState<NearbyStop>>({ status: "loading" });
  const [location, setLocation] = useState<RoutePoint>();
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [nearbyAttempt, setNearbyAttempt] = useState(0);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void getLocalTrails(token, filters)
      .then(({ trails: items }) => { if (active) setTrails({ status: "ready", items }); })
      .catch(() => { if (active) setTrails({ status: "error" }); });
    return () => { active = false; };
  }, [token, filters]);

  useEffect(() => {
    if (!token || !location) return;
    let active = true;
    void getNearbyStops(token, { ...location, radiusM: radius })
      .then(({ stops: items }) => { if (active) setNearby({ status: "ready", items }); })
      .catch(() => { if (active) setNearby({ status: "error" }); });
    return () => { active = false; };
  }, [token, location, radius, nearbyAttempt]);

  function refreshTrails(next: TrailFilters) {
    setTrails({ status: "loading" });
    setFilters(next);
  }

  function applyCalories() {
    const minKcal = parseBound(min), maxKcal = parseBound(max);
    if (Number.isNaN(minKcal) || Number.isNaN(maxKcal) || (minKcal !== undefined && maxKcal !== undefined && minKcal > maxKcal)) {
      setFilterError("Use whole numbers, with the minimum no greater than the maximum.");
      return;
    }
    setFilterError("");
    Keyboard.dismiss();
    refreshTrails({ minKcal, maxKcal });
  }

  function clearCalories() {
    setMin("");
    setMax("");
    setFilterError("");
    Keyboard.dismiss();
    refreshTrails({});
  }

  async function locateForStops() {
    setLocating(true);
    setLocation(undefined);
    setShowSettings(false);
    setLocationMessage("");
    const result = await readCurrentLocation();
    if (result.status === "ready") {
      setNearby({ status: "loading" });
      setLocation(result.point);
    } else if (result.status === "denied") {
      setShowSettings(result.openSettings);
      setLocationMessage("Allow location access to search for stops around you.");
    } else {
      setLocationMessage(result.status === "off"
        ? "Turn on location services and try again." : "Couldn’t read your location. Try again.");
    }
    setLocating(false);
  }

  return (
    <Screen title="Local Trails" leading={
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Explore" onPress={goBack}
        className="h-11 w-10 items-center justify-center">
        <SymbolView name={{ android: "arrow_back", ios: "arrow.left", web: "arrow_back" }} size={24} tintColor="#0F4D39" />
      </Pressable>
    }>
      <View className="flex-row rounded-2xl bg-forest-soft p-1" accessibilityRole="tablist">
        {(["Trails", "Nearby Stops"] as const).map(item => (
          <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: item === tab }}
            onPress={() => setTab(item)}
            className={"min-h-11 flex-1 items-center justify-center rounded-xl px-2 " + (item === tab ? "bg-forest" : "")}>
            <Text className={"text-center font-bold " + (item === tab ? "text-white" : "text-forest-deep")}>{item}</Text>
          </Pressable>
        ))}
      </View>

      {tab === "Trails" ? (
        <>
          <View className="gap-3">
            <Text className="text-lg font-bold text-forest-deep">Estimated calories (kcal)</Text>
            <View className="flex-row gap-3">
              <TextInput accessibilityLabel="Minimum calories" placeholder="Min" keyboardType="number-pad"
                value={min} onChangeText={setMin}
                className="min-h-12 flex-1 rounded-xl border border-forest/25 px-3 text-base text-forest-deep" />
              <TextInput accessibilityLabel="Maximum calories" placeholder="Max" keyboardType="number-pad"
                value={max} onChangeText={setMax}
                className="min-h-12 flex-1 rounded-xl border border-forest/25 px-3 text-base text-forest-deep" />
            </View>
            <View className="flex-row gap-3">
              <View className="flex-1"><Button label="Clear" onPress={clearCalories} secondary /></View>
              <View className="flex-1"><Button label="Apply" onPress={applyCalories} /></View>
            </View>
            {!!filterError && <Text accessibilityLiveRegion="polite" className="text-red-800">{filterError}</Text>}
          </View>

          {trails.status === "loading" && <Loading label="Loading trails…" />}
          {trails.status === "error" && <Notice title="Trails unavailable"
            text="The trail service couldn’t complete your request."
            action={{ label: "Try again", run: () => refreshTrails({ ...filters }) }} />}
          {trails.status === "ready" && (
            trails.items.length ? trails.items.map(trail => (
              <Pressable key={trail.id} accessibilityRole="button" accessibilityLabel={"Details for " + trail.title}
                onPress={() => setSelectedTrail(trail)} className="gap-3 rounded-2xl border border-forest/20 bg-[#FFFCF7] p-4">
                <View className="flex-row items-center gap-3">
                  <View className="h-11 w-11 items-center justify-center rounded-xl bg-forest-soft">
                    <SymbolView name={{ android: "terrain", ios: "mountain.2", web: "terrain" }} size={22} tintColor="#176B50" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-lg font-bold text-forest-deep">{trail.title}</Text>
                    <Text className="text-forest-deep">{trail.city}</Text>
                  </View>
                  <SymbolView name={{ android: "chevron_right", ios: "chevron.right", web: "chevron_right" }} size={20} tintColor="#0F4D39" />
                </View>
                <TrailBadges trail={trail} />
                <TrailFacts trail={trail} />
              </Pressable>
            )) : <Notice title="No trails found" text={
              filters.minKcal === undefined && filters.maxKcal === undefined
                ? "There are no trails in the catalog right now." : "Try widening the estimated calorie range."
            } />
          )}
        </>
      ) : (
        <>
          <Button label={locating ? "Getting your location…" : "Use my location"} onPress={() => void locateForStops()}
            disabled={locating} secondary={!!location} />
          {locating ? <Loading label="Finding your location…" /> : !location ? (
            <Notice title="Search around you"
              text={locationMessage || "Use your location to find nearby cultural stops and local businesses."}
              action={showSettings ? { label: "Open Settings", run: () => void Linking.openSettings().catch(() =>
                setLocationMessage("Open your phone settings to allow location access.")) } : undefined} />
          ) : (
            <>
              <View className="gap-2">
                <Text className="font-bold text-forest-deep">Search radius</Text>
                <View className="flex-row flex-wrap gap-2">
                  {radii.map(option => (
                    <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: radius === option }}
                      onPress={() => { if (radius !== option) { setNearby({ status: "loading" }); setRadius(option); } }}
                      className={"min-h-11 justify-center rounded-full px-4 " + (radius === option ? "bg-forest" : "bg-forest-soft")}>
                      <Text className={"font-semibold " + (radius === option ? "text-white" : "text-forest-deep")}>{option / 1000} km</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {nearby.status === "loading" && <Loading label="Finding nearby stops…" />}
              {nearby.status === "error" && <Notice title="Service unavailable"
                text="The nearby stops service couldn’t complete your request."
                action={{ label: "Try again", run: () => { setNearby({ status: "loading" }); setNearbyAttempt(count => count + 1); } }} />}
              {nearby.status === "ready" && (
                nearby.items.length ? nearby.items.map(stop => (
                  <View key={stop.id} className="gap-2 rounded-2xl border border-forest/20 bg-[#FFFCF7] p-4">
                    <Text className="text-lg font-bold text-forest-deep">{stop.name}</Text>
                    <Text className="text-forest-deep">{stop.trailTitle}</Text>
                    <Text className="text-forest-deep">{number.format(stop.distanceM / 1000)} km (straight-line distance)</Text>
                    {(!!stop.businessName || !!stop.promotion) && (
                      <View className="gap-1 rounded-xl bg-[#EEF2D8] p-3">
                        {!!stop.businessName && <Text className="font-semibold text-forest-deep">{stop.businessName}</Text>}
                        {!!stop.promotion && <Text className="text-forest-deep">{stop.promotion}</Text>}
                      </View>
                    )}
                    <Button label="Estimate route" onPress={() => estimateRoute(stop)} secondary />
                  </View>
                )) : <Notice title="No nearby stops found"
                  text={"No stops were found within " + radius / 1000 + " km. Try changing the search radius."} />
              )}
            </>
          )}
        </>
      )}
      <Text className="text-center text-xs text-forest-deep">Trail data by Nusajalur</Text>
      {selectedTrail && <TrailSheet trail={selectedTrail} close={() => setSelectedTrail(undefined)} />}
    </Screen>
  );
}
