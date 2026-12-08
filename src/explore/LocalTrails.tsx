import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, Keyboard, Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Screen } from "../components/Screen";
import { getLocalTrails, getNearbyStops } from "../services/ApiService";
import { useSession } from "../session";
import type { RoutePoint } from "./activityTypes";
import { ExploreIcon, type ExploreIconName } from "./ExploreIcon";
import { readCurrentLocation } from "./location";
import type { LocalTrail, NearbyStop, TrailFilters } from "./trailTypes";

type ListState<Item> = { status: "loading" | "error" } | { status: "ready"; items: Item[] };
const tabIcons = { Trails: "terrain", "Nearby Stops": "location_on" } as const;
type Tab = keyof typeof tabIcons;
const tabs = Object.keys(tabIcons) as Tab[];

const radii = [1000, 3000, 5000];
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

const nearbyArtwork = {
  location: require("../../Design/Explore_Asset/NearbyStops/location.png"),
  empty: require("../../Design/Explore_Asset/NearbyStops/empty.png"),
  unavailable: require("../../Design/Explore_Asset/NearbyStops/unavailable.png"),
};

function Button({ label, onPress, secondary = false, disabled = false, icon, trailingIcon }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
  icon?: ExploreIconName; trailingIcon?: ExploreIconName;
}) {
  const color = secondary ? "#0F4D39" : "#FFFFFF";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
      className={"min-h-11 flex-row items-center justify-center gap-2 rounded-xl px-4 py-2 " +
        (secondary ? "bg-[#E1EED5]" : "bg-forest") + (disabled ? " opacity-60" : "")}>
      {icon && <ExploreIcon name={icon} size={18} color={color} />}
      <Text className={"shrink text-center font-bold " + (secondary ? "text-forest-deep" : "text-white")}>{label}</Text>
      {trailingIcon && <ExploreIcon name={trailingIcon} size={18} color={color} />}
    </Pressable>
  );
}

function Notice({ title, text, icon, artwork, action }: {
  title: string; text: string; icon?: ExploreIconName; artwork?: number;
  action?: { label: string; run: () => void; icon?: ExploreIconName };
}) {
  return (
    <View accessibilityLiveRegion="polite" className={"gap-3 rounded-2xl p-5" + (artwork ? "" : " bg-forest-soft")}>
      {artwork ? (
        <Image source={artwork} contentFit="contain" accessible={false}
          style={{ alignSelf: "center", width: "70%", maxWidth: 180, height: 112 }} />
      ) : icon && (
        <View className="h-14 w-14 self-center items-center justify-center rounded-2xl bg-[#D6EAC9]">
          <ExploreIcon name={icon} size={30} />
        </View>
      )}
      <Text className="text-center text-lg font-bold text-forest-deep">{title}</Text>
      <Text className="text-center text-forest-deep">{text}</Text>
      {action && <Button label={action.label} onPress={action.run} icon={action.icon} />}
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

function TrailFacts({ trail, detailed = false }: { trail: LocalTrail; detailed?: boolean }) {
  const facts = [
    { label: "Distance", icon: "location_on", value: number.format(trail.distanceKm) + " km" },
    { label: "Duration", icon: "schedule", value: number.format(trail.durationMin) + " min" },
    { label: "Steps", icon: "footprint", value: number.format(trail.steps) },
    { label: "Est. calories", icon: "local_fire_department", value: number.format(trail.caloriesKcal) + " kcal" },
  ] as const;
  return (
    <View className="flex-row flex-wrap gap-x-3 gap-y-2">
      {facts.map(({ label, icon, value }) => (
        <View key={label} className={"flex-grow" + (detailed ? " items-center" : "")}>
          <View className={(detailed ? "items-center gap-1" : "flex-row items-center gap-1")}>
            <ExploreIcon name={icon} size={detailed ? 20 : 16} />
            <Text className="font-semibold text-forest-deep">{value}</Text>
          </View>
          <Text className="text-xs text-forest-deep">{label}</Text>
        </View>
      ))}
    </View>
  );
}

function TrailBadges({ trail }: { trail: LocalTrail }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {!!trail.theme && (
        <View className="max-w-full flex-row items-center gap-1.5 rounded-full bg-[#E4EED7] px-3 py-1">
          <ExploreIcon name="eco" size={16} />
          <Text className="shrink text-forest-deep">{trail.theme}</Text>
        </View>
      )}
      {!!trail.difficulty && (
        <View className="max-w-full flex-row items-center gap-1.5 rounded-full bg-[#F3E8BE] px-3 py-1">
          <ExploreIcon name="signal_cellular_alt" size={16} color="#845900" />
          <Text className="shrink text-forest-deep">{trail.difficulty}</Text>
        </View>
      )}
    </View>
  );
}

const trailArtwork = new Map<string, number>([
  ["alam", require("../../Design/Explore_Asset/LocalTrails/alam.jpg")],
  ["arsitektur", require("../../Design/Explore_Asset/LocalTrails/arsitektur.jpg")],
  ["heritage", require("../../Design/Explore_Asset/LocalTrails/heritage.jpg")],
  ["kuliner", require("../../Design/Explore_Asset/LocalTrails/kuliner.jpg")],
  ["sejarah", require("../../Design/Explore_Asset/LocalTrails/sejarah.jpg")],
]);

function TrailArtwork({ theme, detailed = false, fallback }: {
  theme: string; detailed?: boolean; fallback?: number;
}) {
  const source = trailArtwork.get(theme.trim().toLowerCase());
  return (
    <View className={(detailed ? "h-[72px] w-24" : "h-[54px] w-[72px]") +
      " shrink-0 items-center justify-center overflow-hidden rounded-xl bg-forest-soft"}>
      {source || fallback ? (
        <Image source={source ?? fallback} contentFit={source ? "cover" : "contain"}
          accessible={false} style={{ width: "100%", height: "100%" }} />
      ) : <ExploreIcon name="terrain" size={22} />}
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
                <ExploreIcon name="close" size={22} />
              </Pressable>
            </View>
            <View className="flex-row items-center gap-3">
              <View className="flex-1 gap-2">
                <View className="flex-row items-center gap-1.5">
                  <ExploreIcon name="location_on" size={16} />
                  <Text className="shrink text-forest-deep">{trail.city}</Text>
                </View>
                <TrailBadges trail={trail} />
              </View>
              <TrailArtwork theme={trail.theme} detailed />
            </View>
            {!!trail.description && <Text className="text-base leading-6 text-forest-deep">{trail.description}</Text>}
            <View className="flex-row items-center gap-2 rounded-xl bg-forest-soft px-4 py-3">
              <ExploreIcon name="location_on" size={24} />
              <Text className="shrink font-semibold text-forest-deep">
                {number.format(trail.stopsCount)} {trail.stopsCount === 1 ? "stopping point" : "stopping points"}
              </Text>
            </View>
            <TrailFacts trail={trail} detailed />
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
  const [trailThemes, setTrailThemes] = useState(() => new Map<string, string>());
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
      .then(({ trails: items }) => {
        if (!active) return;
        setTrails({ status: "ready", items });
        setTrailThemes(previous => {
          const themes = new Map(previous);
          for (const trail of items) themes.set(trail.title, trail.theme);
          return themes;
        });
      })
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
        <ExploreIcon name="arrow_back" size={24} />
      </Pressable>
    }>
      <View className="flex-row rounded-2xl bg-forest-soft p-1" accessibilityRole="tablist">
        {tabs.map(item => (
          <Pressable key={item} accessibilityRole="tab" accessibilityLabel={item} accessibilityState={{ selected: item === tab }}
            onPress={() => setTab(item)}
            className={"min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-2 py-1 " +
              (item === tab ? "bg-forest" : "")}>
            <ExploreIcon name={tabIcons[item]} size={18} color={item === tab ? "#FFFFFF" : "#0F4D39"} />
            <Text className={"shrink text-center font-bold " + (item === tab ? "text-white" : "text-forest-deep")}>{item}</Text>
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
          {trails.status === "error" && <Notice title="Trails unavailable" icon="cloud_off"
            text="The trail service couldn’t complete your request."
            action={{ label: "Try again", icon: "refresh", run: () => refreshTrails({ ...filters }) }} />}
          {trails.status === "ready" && (
            trails.items.length ? trails.items.map(trail => (
              <Pressable key={trail.id} accessibilityRole="button" accessibilityLabel={"Details for " + trail.title}
                onPress={() => setSelectedTrail(trail)} className="gap-3 rounded-2xl border border-forest/20 bg-[#FFFCF7] p-4">
                <View className="flex-row items-center gap-3">
                  <TrailArtwork theme={trail.theme} />
                  <View className="flex-1">
                    <Text className="text-lg font-bold text-forest-deep">{trail.title}</Text>
                    <View className="flex-row items-center gap-1.5">
                      <ExploreIcon name="location_on" size={16} />
                      <Text className="shrink text-forest-deep">{trail.city}</Text>
                    </View>
                  </View>
                  <ExploreIcon name="chevron_right" size={20} />
                </View>
                <TrailBadges trail={trail} />
                <TrailFacts trail={trail} />
              </Pressable>
            )) : <Notice title="No trails found" icon="signpost" text={
              filters.minKcal === undefined && filters.maxKcal === undefined
                ? "There are no trails in the catalog right now." : "Try widening the estimated calorie range."
            } />
          )}
        </>
      ) : (
        <>
          <Button label={locating ? "Getting your location…" : "Use my location"} onPress={() => void locateForStops()} icon="my_location"
            disabled={locating} secondary={!!location} />
          {locating ? <Loading label="Finding your location…" /> : !location ? (
            <Notice title="Search around you" artwork={nearbyArtwork.location}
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
              {nearby.status === "error" && <Notice title="Service unavailable" artwork={nearbyArtwork.unavailable}
                text="The nearby stops service couldn’t complete your request."
                action={{ label: "Try again", icon: "refresh", run: () => { setNearby({ status: "loading" }); setNearbyAttempt(count => count + 1); } }} />}
              {nearby.status === "ready" && (
                nearby.items.length ? nearby.items.map(stop => (
                  <View key={stop.id} className="gap-2 rounded-2xl border border-forest/20 bg-[#FFFCF7] p-4">
                    <View className="flex-row items-start gap-3">
                      <TrailArtwork theme={trailThemes.get(stop.trailTitle) ?? ""} fallback={nearbyArtwork.location} />
                      <View className="flex-1 gap-1">
                        <Text className="text-lg font-bold text-forest-deep">{stop.name}</Text>
                        <View className="flex-row items-center gap-2">
                          <ExploreIcon name="location_on" size={16} />
                          <Text className="shrink text-forest-deep">{stop.trailTitle}</Text>
                        </View>
                        <View className="flex-row items-center gap-2">
                          <ExploreIcon name="straighten" size={16} />
                          <Text className="shrink text-forest-deep">{number.format(stop.distanceM / 1000)} km (straight-line distance)</Text>
                        </View>
                      </View>
                    </View>
                    {(!!stop.businessName || !!stop.promotion) && (
                      <View className="flex-row items-start gap-2 rounded-xl bg-[#EEF2D8] p-3">
                        <ExploreIcon name="storefront" size={18} />
                        <View className="flex-1 gap-1">
                          {!!stop.businessName && <Text className="font-semibold text-forest-deep">{stop.businessName}</Text>}
                          {!!stop.promotion && <Text className="text-forest-deep">{stop.promotion}</Text>}
                        </View>
                      </View>
                    )}
                    <Button label="Estimate route" onPress={() => estimateRoute(stop)} trailingIcon="arrow_forward" secondary />
                  </View>
                )) : <Notice title="No nearby stops found" artwork={nearbyArtwork.empty}
                  text={"No stops were found within " + radius / 1000 + " km. Try changing the search radius."} />
              )}
            </>
          )}
        </>
      )}
      <View className="flex-row items-center justify-center gap-1.5">
        <ExploreIcon name="info" size={14} />
        <Text className="shrink text-center text-xs text-forest-deep">Trail data by Nusajalur</Text>
      </View>
      {selectedTrail && <TrailSheet trail={selectedTrail} close={() => setSelectedTrail(undefined)} />}
    </Screen>
  );
}
