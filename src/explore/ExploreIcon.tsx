import { SymbolView, type SymbolViewProps } from "expo-symbols";

const iosSymbols = {
  my_location: "location.circle",
  near_me: "location",
  location_on: "mappin",
  map: "map",
  chevron_right: "chevron.right",
  weight: "scalemass",
  info: "info.circle",
  arrow_forward: "arrow.right",
  arrow_back: "arrow.left",
  close: "xmark",
  refresh: "arrow.clockwise",
  wifi_off: "wifi.slash",
  route: "point.topleft.down.to.point.bottomright.curvepath",
  directions_walk: "figure.walk",
  directions_run: "figure.run",
  sprint: "figure.run.circle",
  timer: "timer",
  speed: "speedometer",
  local_fire_department: "flame",
  terrain: "mountain.2",
  arrow_upward: "arrow.up",
  arrow_downward: "arrow.down",
  open_in_new: "arrow.up.right.square",
  warning: "exclamationmark.triangle",
  schedule: "clock",
  footprint: "shoeprints.fill",
  eco: "leaf",
  signal_cellular_alt: "chart.bar",
  storefront: "storefront",
  signpost: "signpost.right",
  cloud_off: "icloud.slash",
  straighten: "ruler",
} as const satisfies Record<string, Extract<SymbolViewProps["name"], object>["ios"]>;

export type ExploreIconName = keyof typeof iosSymbols;

export function ExploreIcon({ name, size = 20, color = "#0F4D39" }: {
  name: ExploreIconName; size?: number; color?: string;
}) {
  return <SymbolView name={{ android: name, ios: iosSymbols[name], web: name }}
    size={size} tintColor={color} accessible={false} importantForAccessibility="no"
    style={{ flexShrink: 0 }} />;
}
