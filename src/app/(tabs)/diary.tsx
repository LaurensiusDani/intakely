import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { DiaryCalendar } from "../../components/DiaryCalendar";
import { Screen } from "../../components/Screen";
import { WaterTracker } from "../../components/WaterTracker";
import { dayLabel, shiftMonth, startOfMonth, todayInJakarta } from "../../diary/calendar";
import { calorieTargetStatus, type CalendarTargetStatus, dailyProtein, diaryNumber, portionText, type DiaryTarget, type Entry } from "../../diary/nutrition";
import { getDiaryMonthTargets, getDiaryTarget, listDiaryMonth } from "../../services/ApiService";
import { useSession } from "../../session";

const meals = [
  { id: "breakfast", label: "Breakfast", icon: require("../../../Design/Diary_Asset/Diary_Breakfast_YellowSun-Icon.png") },
  { id: "lunch", label: "Lunch", icon: require("../../../Design/Diary_Asset/Diary_Lunch_BlueSun-Icon.png") },
  { id: "dinner", label: "Dinner", icon: require("../../../Design/Diary_Asset/Diary_Dinner_PurpleMoon-Icon.png") },
  { id: "snacks", label: "Snacks / Other", icon: require("../../../Design/Diary_Asset/Diary_Snack_Apple-Icon.png") },
] as const;

type Meal = (typeof meals)[number];
const calorieIcon = require("../../../Design/Diary_Asset/Diary_YellowFire-Icon.png");
const proteinIcon = require("../../../Design/Diary_Asset/Diary_StrongArm-Icon.png");

/** Suggests the meal people are most likely logging at this hour in Jakarta. */
function mealForHour(now = Date.now()): Meal["id"] {
  const hour = new Date(now + 7 * 3600000).getUTCHours();
  return hour < 10 ? "breakfast" : hour < 15 ? "lunch" : hour < 21 ? "dinner" : "snacks";
}

export default function DiaryScreen() {
  const { session } = useSession();
  const [day, setDay] = useState(todayInJakarta);
  const [expandedMeal, setExpandedMeal] = useState<Meal["id"] | null>(null);
  const [monthTargets, setMonthTargets] = useState<{ month: string; revision: number; targets: (Pick<DiaryTarget, "caloriesKcal" | "proteinGrams"> & { effectiveOn: string })[] }>();
  const [targetResult, setTargetResult] = useState<{ day: string; revision: number; target: DiaryTarget | null; failed?: boolean }>();
  const [items, setItems] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState("");
  const reloadOnReturn = useRef(false);
  const token = session?.token;
  const owner = session?.record.id;
  const monthStart = startOfMonth(day);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void listDiaryMonth(token, monthStart, shiftMonth(monthStart, 1))
      .then((results) => {
        if (active) setItems(results);
      })
      .catch((problem) => {
        if (active) setLoadError(problem instanceof Error ? problem.message : "Could not load Diary.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [monthStart, token, refresh]);

  useFocusEffect(useCallback(() => {
    if (!token) return;
    let active = true;
    void getDiaryTarget(token, day)
      .then((target) => { if (active) setTargetResult({ day, revision: refresh, target }); })
      .catch(() => { if (active) setTargetResult({ day, revision: refresh, target: null, failed: true }); });
    return () => { active = false; };
  }, [day, token, refresh]));

  useFocusEffect(useCallback(() => {
    if (!token) return;
    let active = true;
    void getDiaryMonthTargets(token, monthStart.slice(0, 7))
      .then(targets => {
        if (active) setMonthTargets({ month: monthStart, revision: refresh, targets: targets.slice().reverse() });
      })
      .catch(() => { if (active) setMonthTargets(undefined); });
    return () => { active = false; };
  }, [monthStart, token, refresh]));

  const reload = useCallback(() => {
    setLoading(true);
    setLoadError("");
    setRefresh((count) => count + 1);
  }, []);

  useFocusEffect(useCallback(() => {
    if (reloadOnReturn.current) {
      reloadOnReturn.current = false;
      reload();
    }
  }, [reload]));

  function selectDay(date: string) {
    if (date > todayInJakarta() || date === day) return;
    if (startOfMonth(date) !== monthStart) {
      setItems([]);
      setLoading(true);
      setLoadError("");
    }
    setDay(date);
  }

  function openFoodSearch(meal: Meal["id"]) {
    reloadOnReturn.current = true;
    router.push({ pathname: "../food-search", params: { meal, day } });
  }

  const dayItems = items.filter((item) => item.loggedOn === day);
  const recorded = new Set(items.map((item) => item.loggedOn));
  const total = dayItems.reduce((sum, item) => sum + item.caloriesKcal, 0);
  const selectedTarget = targetResult?.day === day && targetResult.revision === refresh ? targetResult : undefined;
  const target = selectedTarget?.target;
  const protein = dailyProtein(dayItems, target?.proteinGrams ?? null);
  const calendarStatus: Record<string, { calories: CalendarTargetStatus; protein?: CalendarTargetStatus }> = {};
  for (const date of recorded) {
    const target = monthTargets?.month === monthStart && monthTargets.revision === refresh
      ? monthTargets.targets.find((candidate) => candidate.effectiveOn <= date) : undefined;
    if (!target) continue;
    const entries = items.filter(item => item.loggedOn === date);
    const proteinForDay = dailyProtein(entries, target.proteinGrams);
    calendarStatus[date] = {
      calories: calorieTargetStatus(entries.reduce((sum, item) => sum + item.caloriesKcal, 0), target.caloriesKcal),
      ...(proteinForDay.partial ? {} : {
        protein: proteinForDay.recordedGrams >= target.proteinGrams ? "on target" : "below target",
      }),
    };
  }
  const ready = !loading && !loadError;
  const targetNote = selectedTarget?.failed ? "Target unavailable"
    : selectedTarget ? "No target set" : "Loading target…";
  const summaries = [
    {
      label: "Calories",
      icon: calorieIcon,
      value: `${diaryNumber.format(total)} kcal`,
      note: target
        ? `of ${diaryNumber.format(target.caloriesKcal)} kcal · ${diaryNumber.format(Math.abs(target.caloriesKcal - total))} kcal ${total > target.caloriesKcal ? "over" : "left"}`
        : targetNote,
      progress: target && target.caloriesKcal > 0 ? total / target.caloriesKcal : null,
      consumed: total,
      goal: target?.caloriesKcal,
    },
    {
      label: "Protein",
      icon: proteinIcon,
      value: protein.partial && !protein.known ? "Unavailable" : protein.leftGrams === null
        ? `${diaryNumber.format(protein.recordedGrams)} g`
        : `${diaryNumber.format(protein.leftGrams)} g left`,
      note: protein.partial ? (protein.known ? "Known protein · incomplete" : "No protein data")
        : target ? `of ${diaryNumber.format(target.proteinGrams)} g` : targetNote,
      progress: !protein.partial && target && target.proteinGrams > 0
        ? protein.recordedGrams / target.proteinGrams : null,
      consumed: protein.recordedGrams,
      goal: target?.proteinGrams,
    },
  ];

  return (
    <Screen title="Diary">
      <DiaryCalendar selected={day} today={todayInJakarta()} recorded={recorded} targetStatus={calendarStatus} disabled={false} onSelect={selectDay} />
      <View className="gap-2">
        <Text className="text-sm font-medium text-forest-deep">{dayLabel(day)}</Text>
        <View className="flex-row gap-2">
          {summaries.map(({ label, icon, value, note, progress, consumed, goal }) => (
            <View key={label} className="min-w-0 flex-1 gap-1 rounded-2xl border border-forest/20 bg-[#FFFCF7] p-3">
              <View className="flex-row items-center gap-2">
                <Image source={icon} accessible={false} resizeMode="contain" className="h-6 w-6" />
                <Text className="shrink text-sm font-semibold text-forest-deep">{label}</Text>
              </View>
              <Text className="text-xl font-bold text-forest-deep">
                {loading ? "Loading…" : loadError ? "Unavailable" : value}
              </Text>
              {ready && <Text className="text-sm text-forest-deep">{note}</Text>}
              {ready && progress !== null && (
                <View accessibilityRole="progressbar" accessibilityLabel={label + " consumed"}
                  accessibilityValue={{ text: diaryNumber.format(consumed) + " of " + diaryNumber.format(goal ?? 0) + (label === "Calories" ? " kcal" : " g") }}
                  className="mt-2 h-2 overflow-hidden rounded-full bg-forest-soft">
                  <View className="h-full rounded-full bg-forest" style={{ width: `${Math.min(1, Math.max(0, progress)) * 100}%` }} />
                </View>
              )}
            </View>
          ))}
        </View>
      </View>
      {loadError ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-red-700">{loadError}</Text> : null}
      <Pressable accessibilityRole="button" onPress={reload} disabled={loading} className="min-h-12 justify-center self-start">
        <Text className="font-semibold text-forest">{loadError ? "Retry" : "Refresh entries"}</Text>
      </Pressable>
      {meals.map((group) => {
        const expanded = expandedMeal === group.id;
        const groupItems = dayItems.filter((item) => item.meal === group.id);
        const mealProtein = dailyProtein(groupItems, null);
        const mealProteinText = mealProtein.known
          ? `${diaryNumber.format(mealProtein.recordedGrams)} g protein${mealProtein.partial ? " (partial)" : ""}`
          : "Protein unavailable";
        return (
          <View key={group.id} className="rounded-2xl border border-forest/15 bg-[#FFFCF7]">
            <Pressable accessibilityRole="button" accessibilityHint="Search foods for this meal"
              onPress={() => {
                setExpandedMeal(group.id);
                openFoodSearch(group.id);
              }}
              className="min-h-16 flex-row items-center gap-3 p-3">
              <Image source={group.icon} accessible={false} resizeMode="contain" className="h-9 w-9" />
              <View className="flex-1">
                <Text className="text-lg font-bold text-[#102127]">{group.label}</Text>
                {!loading && !loadError && (
                  <Text className="text-sm text-forest-deep">
                    {groupItems.length ? `${diaryNumber.format(groupItems.reduce((sum, item) => sum + item.caloriesKcal, 0))} kcal · ${mealProteinText}` : "No food recorded"}
                  </Text>
                )}
              </View>
              <SymbolView
                name={{ android: "chevron_right", ios: "chevron.right", web: "chevron_right" }}
                size={22} tintColor="#102127"
              />
            </Pressable>
            {groupItems.length > 0 && <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
              onPress={() => setExpandedMeal(expanded ? null : group.id)} className="min-h-12 justify-center px-4">
              <Text className="font-semibold text-forest">{expanded ? "Hide entries" : "View entries"}</Text>
            </Pressable>}
            {expanded && groupItems.length > 0 && (
              <View className="border-t border-forest/15 px-4">
                {groupItems.map((item) => (
                  <Pressable key={item.id} accessibilityRole="button" accessibilityHint="Opens food details"
                    onPress={() => {
                      reloadOnReturn.current = true;
                      router.push({ pathname: "/diary-entry/[id]", params: { id: item.id } });
                    }}
                    className="min-h-12 flex-row items-center justify-between gap-2 py-2">
                    <Text className="flex-1 text-forest-deep">{item.name} · {portionText(item)}</Text>
                    <Text className="text-forest-deep">{diaryNumber.format(item.caloriesKcal)} kcal</Text>
                    <SymbolView name={{ android: "chevron_right", ios: "chevron.right", web: "chevron_right" }} size={18} tintColor="#0F4D39" />
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        );
      })}
      {token && owner && <WaterTracker key={day} day={day} token={token} owner={owner} targetMl={target?.waterMl ?? null} />}
      <Pressable accessibilityRole="button" disabled={loading || !!loadError}
        onPress={() => openFoodSearch(mealForHour())}
        className="min-h-14 flex-row items-center justify-center gap-2 rounded-2xl bg-forest px-4 disabled:opacity-65">
        <SymbolView name={{ android: "add", ios: "plus", web: "add" }} size={22} tintColor="#FFFFFF" />
        <Text className="text-lg font-bold text-white">Add Food</Text>
      </Pressable>
    </Screen>
  );
}
