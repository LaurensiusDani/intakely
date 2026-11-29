import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { dayLabel } from "../diary/calendar";
import { diaryNumber } from "../diary/nutrition";

export type WeighIn = { loggedOn: string; weightKg: number };

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const height = 112;
const inset = 6;

export function WeightChart({ entries }: { entries: readonly WeighIn[] }) {
  const [width, setWidth] = useState(0);
  const [selectedDay, setSelectedDay] = useState<string>();
  const recent = entries.slice(0, 12).reverse();
  if (!recent.length) return null;
  const earliest = recent[0];
  const latest = recent[recent.length - 1];
  const selected = recent.find(entry => entry.loggedOn === selectedDay);
  const start = Date.parse(earliest.loggedOn);
  const span = Date.parse(latest.loggedOn) - start;
  const weights = recent.map(entry => entry.weightKg);
  const low = Math.floor(Math.min(...weights) - 0.25);
  const high = Math.ceil(Math.max(...weights) + 0.25);
  const points = recent.map(entry => ({
    x: span ? inset + (width - inset * 2) * (Date.parse(entry.loggedOn) - start) / span : width / 2,
    y: inset + (height - inset * 2) * (high - entry.weightKg) / (high - low),
  }));
  const rangeLabel = shortDate.format(new Date(earliest.loggedOn)) +
    (span ? " – " + shortDate.format(new Date(latest.loggedOn)) : "");

  return <View className="gap-2 rounded-2xl border border-forest/15 bg-[#FFFCF7] p-4">
    <View className="flex-row flex-wrap items-center justify-between gap-2">
      <Text accessibilityRole="header" className="text-base font-bold text-[#102127]">Weight trend</Text>
      <Text className="font-semibold text-forest-deep">{diaryNumber.format(latest.weightKg)} kg</Text>
    </View>
    <View className="flex-row items-stretch gap-2">
      <View className="justify-between">
        <Text className="text-xs text-forest-deep">{high} kg</Text>
        <Text className="text-xs text-forest-deep">{low} kg</Text>
      </View>
      <View onLayout={event => setWidth(event.nativeEvent.layout.width)} className="flex-1" style={{ height }}>
        {[0, 0.5, 1].map(fraction => <View key={fraction}
          className="absolute left-0 right-0 border-t border-forest/15" style={{ top: height * fraction }} />)}
        {width > inset * 2 && points.map((point, index) => {
          const previous = points[index - 1];
          if (!previous) return null;
          const dx = point.x - previous.x;
          const dy = point.y - previous.y;
          const length = Math.hypot(dx, dy);
          return <View key={recent[index].loggedOn} className="absolute rounded-full bg-forest" style={{
            width: length, height: 2, left: (point.x + previous.x - length) / 2, top: (point.y + previous.y) / 2 - 1,
            transform: [{ rotate: Math.atan2(dy, dx) + "rad" }],
          }} />;
        })}
        {width > inset * 2 && points.map((point, index) => {
          const entry = recent[index];
          const active = entry.loggedOn === selected?.loggedOn;
          return <Pressable key={entry.loggedOn} accessibilityRole="button"
            accessibilityLabel={dayLabel(entry.loggedOn) + ", " + diaryNumber.format(entry.weightKg) + " kilograms"}
            accessibilityState={{ selected: active }} onPress={() => setSelectedDay(entry.loggedOn)}
            className="absolute h-6 w-6 items-center justify-center" hitSlop={6}
            style={{ left: point.x - 12, top: point.y - 12 }}>
            <View pointerEvents="none" className={active
              ? "h-4 w-4 rounded-full border-2 border-forest bg-forest-soft"
              : "h-2 w-2 rounded-full bg-forest"} />
          </Pressable>;
        })}
      </View>
    </View>
    <Text className="text-xs text-forest-deep">{rangeLabel}</Text>
    <Text accessibilityLiveRegion="polite" className="text-sm text-forest-deep">
      {selected ? dayLabel(selected.loggedOn) + " · " + diaryNumber.format(selected.weightKg) + " kg"
        : "Tap a point to see the weight."}
    </Text>
  </View>;
}
