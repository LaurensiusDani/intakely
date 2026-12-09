import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, Text, View } from "react-native";
import { Screen } from "../components/Screen";
import { getLocalTrails, getNearbyStops } from "../services/ApiService";
import { useSession } from "../session";
import type { RoutePoint } from "./activityTypes";
import { ExploreIcon, type ExploreIconName } from "./ExploreIcon";
import { describeExploreFailure, type ExploreFailure } from "./exploreFailure";
import { readCurrentLocation } from "./location";
import type { NearbyStop } from "./trailTypes";

type ListState<Item> = { status: "loading" } | { status: "error"; failure: ExploreFailure } | { status: "ready"; items: Item[] };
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

function Notice({ title, text, artwork, action }: {
  title: string; text: string; artwork: number;
  action?: { label: string; run: () => void; icon?: ExploreIconName };
}) {
  return (
    <View accessibilityLiveRegion="polite" className="gap-3 rounded-2xl p-5">
      <Image source={artwork} contentFit="contain" accessible={false}
        style={{ alignSelf: "center", width: "70%", maxWidth: 180, height: 112 }} />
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

const trailArtwork = new Map<string, number>([
  ["alam", require("../../Design/Explore_Asset/LocalTrails/alam.jpg")],
  ["arsitektur", require("../../Design/Explore_Asset/LocalTrails/arsitektur.jpg")],
  ["heritage", require("../../Design/Explore_Asset/LocalTrails/heritage.jpg")],
  ["kuliner", require("../../Design/Explore_Asset/LocalTrails/kuliner.jpg")],
  ["sejarah", require("../../Design/Explore_Asset/LocalTrails/sejarah.jpg")],
]);

function StopArtwork({ theme }: { theme: string }) {
  const source = trailArtwork.get(theme.trim().toLowerCase());
  return (
    <View className="h-[54px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-forest-soft">
      <Image source={source ?? nearbyArtwork.location} contentFit={source ? "cover" : "contain"}
        accessible={false} style={{ width: "100%", height: "100%" }} />
    </View>
  );
}

export function LocalTrails({ goBack, estimateRoute }: { goBack: () => void; estimateRoute: (stop: NearbyStop) => void }) {
  const token = useSession().session?.token;
  const [trailThemes, setTrailThemes] = useState(() => new Map<string, string>());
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
    // The catalog supplies card artwork. Nearby search has its own request.
    void getLocalTrails(token, {})
      .then(({ trails }) => {
        if (active) setTrailThemes(new Map(trails.map(trail => [trail.title, trail.theme])));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!token || !location) return;
    let active = true;
    void getNearbyStops(token, { ...location, radiusM: radius })
      .then(({ stops: items }) => { if (active) setNearby({ status: "ready", items }); })
      .catch(error => {
        if (active) setNearby({ status: "error", failure: describeExploreFailure(error, {
          title: "Nearby stops unavailable", text: "The nearby stops service is temporarily unavailable. Try again later.",
        }) });
      });
    return () => { active = false; };
  }, [token, location, radius, nearbyAttempt]);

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

  const radiusLabel = `${radius / 1000} km`;
  const largerRadiusAvailable = radius < radii[radii.length - 1];

  return (
    <Screen title="Nearby Stops" leading={
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Explore" onPress={goBack}
        className="h-11 w-10 items-center justify-center">
        <ExploreIcon name="arrow_back" size={24} />
      </Pressable>
    }>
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
          {nearby.status === "error" && <Notice {...nearby.failure} artwork={nearbyArtwork.unavailable}
            action={{ label: "Try again", icon: "refresh", run: () => { setNearby({ status: "loading" }); setNearbyAttempt(count => count + 1); } }} />}
          {nearby.status === "ready" && (
            nearby.items.length ? nearby.items.map(stop => (
              <View key={stop.id} className="gap-2 rounded-2xl border border-forest/20 bg-[#FFFCF7] p-4">
                <View className="flex-row items-start gap-3">
                  <StopArtwork theme={trailThemes.get(stop.trailTitle) ?? ""} />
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
              text={"No stops were found within " + radiusLabel + " of your location." +
                (largerRadiusAvailable ? " Try a larger radius." : "")} />
          )}
        </>
      )}
      <View className="flex-row items-center justify-center gap-1.5">
        <ExploreIcon name="info" size={14} />
        <Text className="shrink text-center text-xs text-forest-deep">Stop data by Nusajalur</Text>
      </View>
    </Screen>
  );
}
