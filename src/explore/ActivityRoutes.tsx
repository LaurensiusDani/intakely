import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, BackHandler, Keyboard, Linking, Pressable, StyleSheet, Text, TextInput, View,
} from "react-native";
import { Screen } from "../components/Screen";
import { exploreFeatures } from "../exploreFeatures";
import { getActivityEstimate, getActivityTerrain, getProfile } from "../services/ApiService";
import { useSession } from "../session";
import { ActivityMap } from "./ActivityMap";
import { readCurrentLocation } from "./location";
import { RouteResult } from "./RouteResult";
import type { RouteEstimate, RouteInput, RoutePoint, RouteTerrain } from "./activityTypes";

type PointField = "Starting point" | "Destination";
type Result =
  | { status: "loading" | "no-route" | "busy" | "error" }
  | { status: "ready"; estimate: RouteEstimate; terrain: RouteTerrain | "loading" | "error" };

const artwork = exploreFeatures[0];
const inputStyle = "min-h-12 rounded-xl border border-forest/25 px-4 text-base text-forest-deep";
const pinLabel = ({ lat, lng }: RoutePoint) => lat.toFixed(5) + ", " + lng.toFixed(5);

function decimal(raw: string) {
  const value = raw.trim().replace(",", ".");
  return /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) ? Number(value) : NaN;
}

function Action({ label, onPress, secondary = false, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      className={"min-h-12 items-center justify-center rounded-xl px-4 py-2 " +
        (secondary ? "bg-[#D6EAC9]" : "bg-forest") + (disabled ? " opacity-50" : "")}>
      <Text className={"text-center text-base font-bold " + (secondary ? "text-forest-deep" : "text-white")}>{label}</Text>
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
        setResult({ status: status === 422 ? "no-route" : status === 429 ? "busy" : "error" });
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
      <SymbolView name={{ android: "arrow_back", ios: "arrow.left", web: "arrow_back" }} size={24} tintColor="#0F4D39" />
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
      <Action label="Confirm location" onPress={confirmPin} disabled={!pin} />
    </Screen>
  );

  if (result && submitted) return (
    <Screen title="Route Estimate" leading={leading}>
      {result.status === "ready" ? (
        <RouteResult estimate={result.estimate} terrain={result.terrain} points={submitted} />
      ) : result.status === "loading" ? (
        <View accessibilityLiveRegion="polite" className="min-h-[240px] items-center justify-center gap-3 rounded-2xl bg-forest-soft p-6">
          <ActivityIndicator size="large" color="#176B50" />
          <Text className="text-lg font-bold text-forest-deep">Estimating your route…</Text>
          <Text className="text-center text-forest-deep">Calculating distance, time, pace, and calories.</Text>
        </View>
      ) : (
        <>
          {result.status === "no-route" && <ActivityMap origin={submitted.origin} destination={submitted.destination} />}
          <View accessibilityLiveRegion="polite" className="gap-2 rounded-2xl bg-[#FFF0D8] p-5">
            <Text className="text-xl font-bold text-forest-deep">
              {result.status === "no-route" ? "No route found" : result.status === "busy" ? "Route service busy" : "Estimation unavailable"}
            </Text>
            <Text className="text-forest-deep">
              {result.status === "no-route"
                ? "Try different locations. Walking routes must be between 200 m and 15 km."
                : result.status === "busy" ? "Too many requests. Wait a moment and try again."
                  : "The route service couldn’t complete your request. Try again in a moment."}
            </Text>
          </View>
          {result.status === "no-route" ? <Action label="Try another destination" onPress={goBack} secondary /> :
            <Action label="Try again" onPress={() => void runEstimate(submitted)} />}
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
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 rounded-xl border border-forest/25 p-3 text-forest-deep">
              {origin ? (originIsCurrent ? "Current location" : pinLabel(origin)) : "Select a starting point"}
            </Text>
            <Action label={locationBusy ? "Locating…" : "Use my location"} onPress={() => void locateOrigin()}
              disabled={locationBusy} secondary />
          </View>
          <Action label="Choose starting point on map" onPress={() => choose("Starting point")} disabled={locationBusy} secondary />
          {!!locationError && <Text accessibilityLiveRegion="polite" className="text-red-800">{locationError}</Text>}
          {settings && <Action label="Open Settings" onPress={() => void Linking.openSettings().catch(() =>
            setLocationError("Open your phone settings to allow location access."))} secondary />}
        </View>

        <View className="gap-2">
          <Text className="text-lg font-bold text-forest-deep">Destination</Text>
          <View className="flex-row items-center rounded-xl border border-forest/25">
            <Text className="flex-1 p-3 text-forest-deep">{destination ? (destinationName || pinLabel(destination)) : "Select a destination"}</Text>
            {destination && (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear destination" onPress={() => { setDestination(undefined); setDestinationName(undefined); }}
                className="h-11 w-11 items-center justify-center">
                <SymbolView name={{ android: "close", ios: "xmark", web: "close" }} size={18} tintColor="#0F4D39" />
              </Pressable>
            )}
          </View>
          <Action label="Choose destination on map" onPress={() => choose("Destination")} secondary />
        </View>

        <View className="gap-2">
          <Text className="text-lg font-bold text-forest-deep">Weight (kg)</Text>
          <View className="flex-row items-center gap-3">
            <TextInput accessibilityLabel="Weight (kg)" className={inputStyle + " w-32"} keyboardType="decimal-pad"
              value={weight} onChangeText={setEditedWeight} placeholder="68" />
            {editedWeight === undefined && profileWeight !== undefined &&
              <Text className="flex-1 text-forest-deep">Using your latest weight from Profile.</Text>}
          </View>
        </View>
      </View>

      {!!formError && <Text accessibilityLiveRegion="polite" className="text-red-800">{formError}</Text>}
      <Action label="Estimate route" onPress={estimateRoute} disabled={locationBusy} />
    </Screen>
  );
}
