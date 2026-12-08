import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ActivityRoutes } from "../../explore/ActivityRoutes";
import { LocalTrails } from "../../explore/LocalTrails";
import type { NearbyStop } from "../../explore/trailTypes";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/explore");
}

function openStopRoute(stop: NearbyStop) {
  router.push({
    pathname: "/explore-feature/[feature]",
    params: {
      feature: "activity-routes",
      destinationLat: String(stop.point.lat),
      destinationLng: String(stop.point.lng),
      destinationName: stop.name,
    },
  });
}

export default function ExploreFeatureScreen() {
  const { feature, destinationLat, destinationLng, destinationName } = useLocalSearchParams<{
    feature: string; destinationLat?: string; destinationLng?: string; destinationName?: string;
  }>();

  if (feature === "local-trails") return <LocalTrails goBack={goBack} estimateRoute={openStopRoute} />;
  if (feature !== "activity-routes") return <Redirect href="/explore" />;

  const lat = typeof destinationLat === "string" && destinationLat.trim() ? Number(destinationLat) : NaN;
  const lng = typeof destinationLng === "string" && destinationLng.trim() ? Number(destinationLng) : NaN;
  const destination = Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
  const name = typeof destinationName === "string" ? destinationName.trim().slice(0, 160) : undefined;
  return <ActivityRoutes key={destination ? lat + "," + lng + ":" + name : "manual"} backToExplore={goBack}
    initialDestination={destination} initialDestinationName={name} />;
}
