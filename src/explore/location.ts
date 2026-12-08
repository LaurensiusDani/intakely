import * as Location from "expo-location";
import { Platform } from "react-native";
import type { RoutePoint } from "./activityTypes";

type LocationReading =
  | { status: "ready"; point: RoutePoint }
  | { status: "denied"; openSettings: boolean }
  | { status: "off" | "unavailable" };

export async function readCurrentLocation(): Promise<LocationReading> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return { status: "denied", openSettings: !permission.canAskAgain && Platform.OS !== "web" };
    if (!(await Location.hasServicesEnabledAsync())) return { status: "off" };
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { status: "ready", point: { lat: coords.latitude, lng: coords.longitude } };
  } catch {
    return { status: "unavailable" };
  }
}
