import { Text, View } from "react-native";
import type { ActivityMapProps } from "./activityTypes";

export function ActivityMap({ onSelect, preview }: ActivityMapProps) {
  if (preview) return null;
  return (
    <View className="items-center rounded-2xl bg-forest-soft p-5">
      <Text className="text-center text-forest-deep">
        {onSelect ? "Enter coordinates below, or pick a pin on Android or iOS." : "Open in Maps to view walking directions."}
      </Text>
    </View>
  );
}
