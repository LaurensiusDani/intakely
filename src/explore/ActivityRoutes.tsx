import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, BackHandler, Keyboard, Linking, Pressable, StyleSheet, Text, TextInput, View,
} from "react-native";
import { Screen } from "../components/Screen";
import { exploreFeatures } from "../exploreFeatures";
import { getActivityEstimate, getActivityTerrain, getProfile } from "../services/ApiService";
import { useSession } from "../session";
import { ActivityMap } from "./ActivityMap";
import { describeExploreFailure, type ExploreFailure } from "./exploreFailure";
import { readCurrentLocation } from "./location";
import { ExploreIcon, type ExploreIconName } from "./ExploreIcon";
import { RouteResult } from "./RouteResult";
import type { RouteEstimate, RouteInput, RoutePoint, RouteTerrain } from "./activityTypes";

type PointField = "Starting point" | "Destination";
type Result =
  | { status: "loading" }
  | { status: "no-route" }
  | { status: "error"; failure: ExploreFailure }
  | { status: "ready"; estimate: RouteEstimate; terrain: RouteTerrain | "loading" | "error" };

const artwork = exploreFeatures[0];
const inputStyle = "min-h-12 rounded-xl border border-forest/25 px-4 text-base text-forest-deep";
const pinLabel = ({ lat, lng }: RoutePoint) => lat.toFixed(5) + ", " + lng.toFixed(5);

function decimal(raw: string) {
  const value = raw.trim().replace(",", ".");
  return /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) ? Number(value) : NaN;
}

function Action({ label, onPress, secondary = false, disabled = false, icon, trailingIcon }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
  icon?: ExploreIconName; trailingIcon?: ExploreIconName;
}) {
  const iconColor = secondary ? "#0F4D39" : "#FFFFFF";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      className={"min-h-12 flex-row items-center justify-center gap-2 rounded-xl px-3 py-2 " +
        (secondary ? "bg-[#D6EAC9]" : "bg-forest") + (disabled ? " opacity-50" : "")}>
      {icon && <ExploreIcon name={icon} color={iconColor} />}
      <Text className={"shrink text-center text-base font-bold " + (secondary ? "text-forest-deep" : "text-white")}>{label}</Text>
      {trailingIcon && <ExploreIcon name={trailingIcon} color={iconColor} />}
    </Pressable>
  );
}

function MapPickerButton({ label, onPress, disabled = false }: {
  label: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      className={"min-h-12 flex-row items-center gap-3 rounded-xl border border-forest/25 px-3 py-2" +
        (disabled ? " opacity-50" : "")}>
      <ExploreIcon name="map" size={22} />
      <Text className="flex-1 text-base text-forest-deep">Choose on map</Text>
      <ExploreIcon name="chevron_right" size={18} />
    </Pressable>
  );
}

export function ActivityRoutes({ backToExplore, initialDestination, initialDestinationName }: {
  backToExplore: () => void; initialDestination?: RoutePoint; initialDestinationName?: string;
}) {
  const { session } = useSession();
  const token = session?.token;
  const [origin, setOrigin] = useState<RoutePoint>();
  const [destination, setDestination] = useState(initialDestination);
  const [destinationName, setDestinationName] = useState(initialDestinationName);
  const [originIsCurrent, setOriginIsCurrent] = useState(false);
  const [profileWeight, setProfileWeight] = useState<number>();
  const [editedWeight, setEditedWeight] = useState<string>();
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [settings, setSettings] = useState(false);
  const [formError, setFormError] = useState("");
  const [picker, setPicker] = useState<PointField>();
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [result, setResult] = useState<Result>();
  const [submitted, setSubmitted] = useState<RouteInput>();
  const requestVersion = useRef(0);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void getProfile(token).then(profile => {
      const value = profile?.latestWeight?.weightKg;
      if (active && typeof value === "number" && value >= 20 && value <= 300) setProfileWeight(value);
    }).catch(() => {});
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (picker) setPicker(undefined);
      else if (result) {
        requestVersion.current++;
        setResult(undefined);
      } else return false;
      return true;
    });
    return () => listener.remove();
  }, [picker, result]);

  function goBack() {
    if (picker) setPicker(undefined);
    else if (result) {
      requestVersion.current++;
      setResult(undefined);
    } else backToExplore();
  }

  async function locateOrigin() {
    setLocationBusy(true);
    setLocationError("");
    setSettings(false);
    const reading = await readCurrentLocation();
    if (reading.status === "ready") {
      setOrigin(reading.point);
      setOriginIsCurrent(true);
      setFormError("");
    } else if (reading.status === "denied") {
      setSettings(reading.openSettings);
      setLocationError("Location access is off. Choose the starting point on the map or enable access.");
    } else {
      setLocationError(reading.status === "off" ? "Location services are off. Turn them on or choose a starting point."
        : "Couldn’t read your location. Try again or choose a starting point.");
    }
    setLocationBusy(false);
  }

  function selectPin(point: RoutePoint) {
    setLatitude(point.lat.toFixed(6));
    setLongitude(point.lng.toFixed(6));
  }

  function choose(field: PointField) {
    Keyboard.dismiss();
    const point = field === "Starting point" ? origin : destination;
    setLatitude(point?.lat.toString() ?? "");
    setLongitude(point?.lng.toString() ?? "");
    setPicker(field);
  }

  const lat = decimal(latitude), lng = decimal(longitude);
  const pin = Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
  const weight = editedWeight ?? profileWeight?.toString() ?? "";

  async function runEstimate(input: RouteInput) {
    if (!token) return;
    const version = ++requestVersion.current;
    setSubmitted(input);
    setResult({ status: "loading" });
    let estimate: RouteEstimate;
    try {
      estimate = await getActivityEstimate(token, input);
    } catch (error) {
      if (version === requestVersion.current) {
        const status = error instanceof Error && "status" in error ? error.status : undefined;
        setResult(status === 422 ? { status: "no-route" } : {
          status: "error",
          failure: describeExploreFailure(error, {
            title: "Estimation unavailable", text: "The route service is temporarily unavailable. Try again later.",
          }),
        });
      }
      return;
    }
    if (version !== requestVersion.current) return;
    setResult({ status: "ready", estimate, terrain: "loading" });
    const terrain = await getActivityTerrain(token, { origin: input.origin, destination: input.destination })
      .then(response => response.terrain as RouteTerrain)
      .catch(() => "error" as const);
    if (version === requestVersion.current) setResult({ status: "ready", estimate, terrain });
  }

  function estimateRoute() {
    if (!origin || !destination || (origin.lat === destination.lat && origin.lng === destination.lng)) {
      setFormError("Choose two different locations.");
      return;
    }
    const weightKg = decimal(weight);
    if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 300) {
      setFormError("Enter a weight from 20 to 300 kg.");
      return;
    }
    Keyboard.dismiss();
    setFormError("");
    void runEstimate({ origin, destination, weightKg });
  }

  function confirmPin() {
    if (!pin) return;
    if (picker === "Starting point") {
      setOrigin(pin);
      setOriginIsCurrent(false);
      setLocationError("");
    } else {
      setDestination(pin);
      setDestinationName(undefined);
    }
    Keyboard.dismiss();
    setFormError("");
    setPicker(undefined);
  }

  const leading = (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack}
      className="h-11 w-10 items-center justify-center">
      <ExploreIcon name="arrow_back" size={24} />
    </Pressable>
  );

  if (picker) return (
    <Screen title={picker} leading={leading}>
      <ActivityMap selected={pin} center={picker === "Destination" ? origin : destination} onSelect={selectPin} />
      <Text className="text-forest-deep">Tap the map to place a pin or enter coordinates.</Text>
      <TextInput className={inputStyle} accessibilityLabel="Latitude" placeholder="Latitude" value={latitude}
        onChangeText={setLatitude} autoCorrect={false} autoCapitalize="none" />
      <TextInput className={inputStyle} accessibilityLabel="Longitude" placeholder="Longitude" value={longitude}
        onChangeText={setLongitude} autoCorrect={false} autoCapitalize="none" />
      <Action label="Confirm location" icon="location_on" onPress={confirmPin} disabled={!pin} />
    </Screen>
  );

  if (result && submitted) return (
    <Screen title="Route Estimate" leading={leading}>
      {result.status === "ready" ? (
        <RouteResult estimate={result.estimate} terrain={result.terrain} points={submitted} />
      ) : result.status === "loading" ? (
        <View accessibilityLiveRegion="polite" accessibilityState={{ busy: true }} className="overflow-hidden rounded-2xl">
          <View className="h-36 items-center justify-center overflow-hidden rounded-2xl bg-[#E9EEDD]">
            <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
              style={StyleSheet.absoluteFill} className="opacity-30">
              <ActivityMap origin={submitted.origin} destination={submitted.destination} preview />
            </View>
            <ActivityIndicator size="large" color="#176B50" />
          </View>
          <View className="items-center gap-2 px-4 pt-4">
            <Text className="text-lg font-bold text-forest-deep">Estimating your route…</Text>
            <Text className="max-w-[240px] text-center text-sm leading-5 text-forest-deep">
              Calculating distance, time, pace, and calories.
            </Text>
          </View>
          <View className="gap-3 px-5 pb-4 pt-6">
            <View className="flex-row items-center gap-2.5">
              <View className="h-4 w-4 items-center justify-center">
                <ExploreIcon name="route" size={16} color="#176B50" />
              </View>
              <Text className="flex-1 text-sm font-semibold text-forest-deep">Finding route</Text>
            </View>
            {["Calculating estimates", "Loading terrain data"].map(label => (
              <View key={label} className="flex-row items-center gap-2.5">
                <View className="h-4 w-4 rounded-full border border-forest/35" />
                <Text className="flex-1 text-sm text-forest-deep">{label}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        <>
          {result.status === "no-route" && <ActivityMap origin={submitted.origin} destination={submitted.destination} />}
          <View accessibilityLiveRegion="polite" className="gap-2 rounded-2xl bg-[#FFF0D8] p-5">
            <View className="flex-row items-center gap-2">
              <ExploreIcon name={result.status === "no-route" ? "info" : "warning"} size={24} />
              <Text className="flex-1 text-xl font-bold text-forest-deep">
                {result.status === "no-route" ? "No route found" : result.failure.title}
              </Text>
            </View>
            <Text className="text-forest-deep">
              {result.status === "no-route"
                ? "Try different locations. Walking routes must be between 200 m and 15 km."
                : result.failure.text}
            </Text>
          </View>
          {result.status === "no-route" ? <Action label="Try another destination" onPress={goBack} secondary /> :
            <Action label="Try again" icon="refresh" onPress={() => void runEstimate(submitted)} />}
        </>
      )}
    </Screen>
  );

  return (
    <Screen title="Activity Routes" leading={leading}>
      <View className="min-h-[185px] justify-center overflow-hidden rounded-3xl px-5 py-6" style={{ backgroundColor: artwork.background }}>
        <Image source={artwork.artwork} contentFit="cover" contentPosition="left center"
          accessible={false} style={StyleSheet.absoluteFill} />
        <View className="max-w-[48%] gap-2">
          <Text className="text-2xl font-bold leading-tight text-forest-deep">{artwork.cardTitle}</Text>
          <Text className="text-sm leading-5 text-forest-deep">{artwork.description}</Text>
        </View>
      </View>

      <View className="gap-4 rounded-2xl border border-forest/15 p-3">
        <View className="gap-2">
          <Text className="text-lg font-bold text-forest-deep">Starting point</Text>
          <View className="flex-row items-stretch gap-2">
            <View className="min-h-12 flex-1 flex-row items-center gap-2 rounded-xl border border-forest/25 px-3 py-2">
              <ExploreIcon name="my_location" size={22} />
              <Text className="flex-1 text-forest-deep">
                {origin ? (originIsCurrent ? "Current location" : pinLabel(origin)) : "Select a starting point"}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Use my location"
              accessibilityState={{ busy: locationBusy }} disabled={locationBusy} onPress={() => void locateOrigin()}
              className={"min-h-12 w-[31%] max-w-[110px] flex-row items-center justify-start gap-1.5 rounded-xl bg-[#E4F3D6] px-3 py-1.5" +
                (locationBusy ? " opacity-60" : "")}>
              {locationBusy ? <ActivityIndicator size="small" color="#176B50" /> : <ExploreIcon name="near_me" size={24} />}
              <Text className="shrink text-left text-xs font-medium leading-4 text-forest-deep">
                {locationBusy ? "Locating…" : "Use my\nlocation"}
              </Text>
            </Pressable>
          </View>
          <MapPickerButton label="Choose starting point on map" onPress={() => choose("Starting point")} disabled={locationBusy} />
          {!!locationError && <Text accessibilityLiveRegion="polite" className="text-red-800">{locationError}</Text>}
          {settings && <Action label="Open Settings" onPress={() => void Linking.openSettings().catch(() =>
            setLocationError("Open your phone settings to allow location access."))} secondary />}
        </View>

        <View className="gap-2">
          <Text className="text-lg font-bold text-forest-deep">Destination</Text>
          <View className="min-h-12 flex-row items-center gap-2 rounded-xl border border-forest/25 pl-3">
            <ExploreIcon name="location_on" />
            <Text className="flex-1 py-3 pr-3 text-forest-deep">{destination ? (destinationName || pinLabel(destination)) : "Select a destination"}</Text>
            {destination && (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear destination" onPress={() => { setDestination(undefined); setDestinationName(undefined); }}
                className="h-11 w-11 items-center justify-center">
                <ExploreIcon name="close" size={18} />
              </Pressable>
            )}
          </View>
          <MapPickerButton label="Choose destination on map" onPress={() => choose("Destination")} />
        </View>

        <View className="gap-2">
          <Text className="text-lg font-bold text-forest-deep">Weight (kg)</Text>
          <View className="flex-row items-center gap-3">
            <View className="w-1/2 flex-row items-center gap-2 rounded-xl border border-forest/25 px-3">
              <ExploreIcon name="weight" />
              <TextInput accessibilityLabel="Weight (kg)" className="min-h-12 flex-1 text-base text-forest-deep" keyboardType="decimal-pad"
                value={weight} onChangeText={setEditedWeight} placeholder="68" />
            </View>
            {editedWeight === undefined && profileWeight !== undefined && (
              <View className="flex-1 flex-row items-center gap-1.5">
                <Text className="flex-1 text-xs leading-4 text-forest-deep">Using your latest weight from Profile.</Text>
                <ExploreIcon name="info" size={14} />
              </View>
            )}
          </View>
        </View>
      </View>

      {!!formError && <Text accessibilityLiveRegion="polite" className="text-red-800">{formError}</Text>}
      <Action label="Estimate route" trailingIcon="arrow_forward" onPress={estimateRoute} disabled={locationBusy} />
    </Screen>
  );
}
