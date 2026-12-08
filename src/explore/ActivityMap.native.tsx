import MapView, { Marker, Polyline } from "react-native-maps";
import { StyleSheet, View } from "react-native";
import type { ActivityMapProps, RoutePoint } from "./activityTypes";

const defaultPoint = { lat: -6.1754, lng: 106.8272 };
const toMapCoordinate = ({ lat, lng }: RoutePoint) => ({ latitude: lat, longitude: lng });

export function ActivityMap({ origin, destination, coordinates, selected, center, onSelect, preview = false }: ActivityMapProps) {
  const line = coordinates?.map(([lng, lat]) => toMapCoordinate({ lat, lng })) ?? [];
  const points = [...line];
  if (origin) points.push(toMapCoordinate(origin));
  if (destination) points.push(toMapCoordinate(destination));
  if (!points.length) points.push(toMapCoordinate(selected ?? center ?? defaultPoint));

  let south = 90, north = -90, west = 180, east = -180;
  for (const { latitude, longitude } of points) {
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
  }

  return (
    <View className={(preview ? "flex-1" : "h-64") + " overflow-hidden rounded-2xl bg-forest-soft"}>
      <MapView
        style={StyleSheet.absoluteFill}
        initialRegion={{
          latitude: (south + north) / 2, longitude: (west + east) / 2,
          latitudeDelta: Math.max((north - south) * 1.45, 0.008),
          longitudeDelta: Math.max((east - west) * 1.45, 0.008),
        }}
        onPress={onSelect ? ({ nativeEvent: { coordinate } }) =>
          onSelect({ lat: coordinate.latitude, lng: coordinate.longitude }) : undefined}
        showsScale={!preview}
        toolbarEnabled={false}
        liteMode={preview}
        loadingBackgroundColor="#E9EEDD"
      >
        {line.length > 1 && <Polyline coordinates={line} strokeColor="#087F57" strokeWidth={5} />}
        {!preview && origin && <Marker coordinate={toMapCoordinate(origin)} title="Starting point" pinColor="#16834F" />}
        {!preview && destination && <Marker coordinate={toMapCoordinate(destination)} title="Destination" />}
        {selected && <Marker coordinate={toMapCoordinate(selected)} title="Selected location" pinColor="#16834F" />}
      </MapView>
    </View>
  );
}
