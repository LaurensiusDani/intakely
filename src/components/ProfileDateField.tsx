import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Keyboard, Modal, Pressable, Text, View } from "react-native";
import { dayLabel, monthLabel, monthWeeks, shiftMonth, startOfMonth, todayInJakarta } from "../diary/calendar";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function ProfileDateField({ label, value, direction, disabled, onSelect }: {
  label: string; value: string; direction: "past" | "future"; disabled: boolean; onSelect: (day: string) => void;
}) {
  const [month, setMonth] = useState<string>();
  const today = todayInJakarta();
  const close = () => setMonth(undefined);
  const choose = (day: string) => { onSelect(day); close(); };

  return <View className="gap-1">
    <Text className="font-semibold text-forest-deep">{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={label + ", " + dayLabel(value)}
      disabled={disabled} onPress={() => { Keyboard.dismiss(); setMonth(startOfMonth(value)); }}
      className="min-h-12 flex-row items-center justify-between gap-2 rounded-xl border border-forest/25 bg-white px-4 py-2">
      <Text className="flex-1 text-base text-forest-deep">{dayLabel(value)}</Text>
      <SymbolView name={{ android: "calendar_today", ios: "calendar", web: "calendar_today" }} size={20} tintColor="#0F4D39" />
    </Pressable>
    {month && <Modal transparent animationType="fade" onRequestClose={close}>
      <View className="flex-1 items-center justify-center bg-black/40 px-4">
        <View accessibilityViewIsModal className="w-full max-w-[420px] rounded-2xl bg-cream p-4">
          <Text accessibilityRole="header" className="text-xl font-bold text-forest-deep">{label}</Text>
          <View className="my-2 flex-row items-center justify-between">
            <Pressable accessibilityRole="button" accessibilityLabel="Previous month"
              disabled={month <= (direction === "future" ? startOfMonth(today) : "1000-01-01")}
              onPress={() => setMonth(shiftMonth(month, -1))}
              className="h-11 w-11 items-center justify-center disabled:opacity-40">
              <SymbolView name={{ android: "chevron_left", ios: "chevron.left", web: "chevron_left" }} size={22} tintColor="#0F4D39" />
            </Pressable>
            <Text className="text-base font-bold text-forest-deep">{monthLabel(month)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Next month"
              disabled={month >= (direction === "past" ? startOfMonth(today) : "9999-12-01")}
              onPress={() => setMonth(shiftMonth(month, 1))}
              className="h-11 w-11 items-center justify-center disabled:opacity-40">
              <SymbolView name={{ android: "chevron_right", ios: "chevron.right", web: "chevron_right" }} size={22} tintColor="#0F4D39" />
            </Pressable>
          </View>
          <View className="flex-row">
            {weekdays.map(day => <Text key={day} className="flex-1 text-center text-xs font-semibold text-forest-deep">{day}</Text>)}
          </View>
          {monthWeeks(month).map((week, index) => <View key={index} className="flex-row">
            {week.map((day, column) => {
              if (!day) return <View key={column} className="h-11 flex-1" />;
              const unavailable = direction === "past" ? day > today : day < today;
              return <Pressable key={day} accessibilityRole="button" accessibilityLabel={dayLabel(day)}
                accessibilityState={{ selected: day === value, disabled: unavailable }}
                disabled={unavailable} onPress={() => choose(day)}
                className="h-11 flex-1 items-center justify-center disabled:opacity-35">
                <View className={day === value ? "h-8 w-8 items-center justify-center rounded-full bg-forest"
                  : "h-8 w-8 items-center justify-center"}>
                  <Text className={day === value ? "font-bold text-white" : "font-semibold text-forest-deep"}>{Number(day.slice(-2))}</Text>
                </View>
              </Pressable>;
            })}
          </View>)}
          <View className="mt-2 flex-row justify-between">
            <Pressable accessibilityRole="button" onPress={() => choose(today)} className="min-h-11 justify-center px-2">
              <Text className="font-bold text-forest">Today</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={close} className="min-h-11 justify-center px-2">
              <Text className="font-semibold text-forest-deep">Cancel</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>}
  </View>;
}
