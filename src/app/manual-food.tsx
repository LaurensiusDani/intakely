import { Redirect, router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { dayLabel, todayInJakarta } from "../diary/calendar";
import { diaryNumber, macroFields, mealLabels, parseDiaryDecimal, validPortionQuantity, type Entry } from "../diary/nutrition";
import { createDiaryRecordId } from "../diary/recordId";
import { logDiaryFood } from "../services/ApiService";
import { useSession } from "../session";

type Meal = keyof typeof mealLabels;
type MacroField = (typeof macroFields)[number]["id"];
const portionUnits = [
  { id: "serving", label: "Servings" },
  { id: "g", label: "Grams (g)" },
  { id: "ml", label: "Milliliters (ml)" },
] as const;
const input = "min-h-12 rounded-xl border border-forest/30 bg-white px-4 py-3 text-base text-forest-deep";
const chip = (selected: boolean) => selected
  ? "min-h-12 justify-center rounded-full bg-forest px-4"
  : "min-h-12 justify-center rounded-full bg-forest-soft px-4";

export default function ManualFood() {
  const params = useLocalSearchParams<{ day: string; meal: Meal }>();
  const { session } = useSession();
  const [meal, setMeal] = useState<Meal>(params.meal);
  const [name, setName] = useState("");
  const [calories, setCalories] = useState("");
  const [unit, setUnit] = useState<Entry["unit"]>("serving");
  const [referenceAmount, setReferenceAmount] = useState("1");
  const [consumedAmount, setConsumedAmount] = useState("1");
  const [macros, setMacros] = useState<Partial<Record<MacroField, string>>>({});
  const [saveForLater, setSaveForLater] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const draftId = useRef<string | null>(null);
  const saveInFlight = useRef(false);
  const day = params.day;

  const parsedDay = new Date(day);
  if (!session || !Object.prototype.hasOwnProperty.call(mealLabels, params.meal) || !Number.isFinite(parsedDay.getTime()) ||
      parsedDay.toISOString().slice(0, 10) !== day || day > todayInJakarta()) return <Redirect href="/diary" />;

  const referenceQuantity = parseDiaryDecimal(referenceAmount);
  const quantity = parseDiaryDecimal(consumedAmount);
  const referenceCaloriesKcal = parseDiaryDecimal(calories);
  const validPortions = validPortionQuantity(referenceQuantity) && validPortionQuantity(quantity);
  const validCalories = Number.isFinite(referenceCaloriesKcal) && referenceCaloriesKcal >= 0 && referenceCaloriesKcal <= 100000;
  const caloriesKcal = quantity / referenceQuantity * referenceCaloriesKcal;

  // Any edit makes a new entry; an unchanged retry reuses the ID so a lost response never saves twice.
  function edited() {
    draftId.current = null;
  }

  async function save() {
    if (!session || saveInFlight.current) return;
    Keyboard.dismiss();
    if (!name.trim() || !validCalories) {
      setSaveError("Enter a food name and a calorie amount from 0 to 100,000.");
      return;
    }
    if (!validPortions || caloriesKcal > 100000) {
      setSaveError("Use amounts from 0.001 to 100,000, with no more than 100,000 kcal consumed.");
      return;
    }
    const nutrition: Partial<Record<MacroField, number>> = {};
    for (const { id, label } of macroFields) {
      const raw = macros[id]?.trim();
      if (!raw) continue;
      const grams = parseDiaryDecimal(raw);
      if (!Number.isFinite(grams) || grams < 0 || grams > 100000) {
        setSaveError(`Enter ${label.toLowerCase()} from 0 to 100,000 g, or leave it blank.`);
        return;
      }
      nutrition[id] = grams;
    }
    saveInFlight.current = true;
    setSaving(true);
    setSaveError("");
    try {
      draftId.current ??= createDiaryRecordId();
      await logDiaryFood(session.token, {
        id: draftId.current, loggedOn: day, meal, name: name.trim(), saveForLater,
        quantity, unit, caloriesKcal, referenceQuantity, referenceCaloriesKcal, ...nutrition,
      });
      router.dismissTo("/diary");
    } catch (problem) {
      setSaveError(problem instanceof Error ? problem.message : "Could not save. Try again.");
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-cream">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View className="gap-1 px-5 pb-3 pt-2">
          <View className="flex-row items-center gap-2">
            <Pressable accessibilityRole="button" accessibilityLabel="Back to food search"
              className="h-12 w-12 items-center justify-center" disabled={saving} onPress={() => router.back()}>
              <SymbolView name={{ android: "arrow_back", ios: "arrow.left", web: "arrow_back" }} size={24} tintColor="#102127" />
            </Pressable>
            <Text accessibilityRole="header" className="text-2xl font-bold text-[#102127]">Add Food Manually</Text>
          </View>
          <Text className="pl-1 text-sm text-forest-deep">{dayLabel(day)}</Text>
        </View>
        <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 12 }}
          keyboardShouldPersistTaps="handled">
          <Text className="font-semibold text-forest-deep">Meal</Text>
          <View className="flex-row flex-wrap gap-2">
            {(Object.keys(mealLabels) as Meal[]).map((option) => (
              <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: meal === option }}
                onPress={() => { if (meal !== option) edited(); setMeal(option); }} disabled={saving}
                className={chip(meal === option)}>
                <Text className={meal === option ? "text-white" : "text-forest-deep"}>{mealLabels[option]}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput accessibilityLabel="Food name" className={input} placeholder="Food name"
            value={name} onChangeText={(value) => { edited(); setName(value); }}
            maxLength={100} editable={!saving} />
          <Text className="font-semibold text-forest-deep">Portion unit</Text>
          <View className="flex-row flex-wrap gap-2">
            {portionUnits.map((option) => (
              <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: unit === option.id }}
                disabled={saving} onPress={() => {
                  if (unit === option.id) return;
                  edited();
                  setUnit(option.id);
                  const amount = option.id === "serving" ? "1" : "100";
                  setReferenceAmount(amount);
                  setConsumedAmount(amount);
                }}
                className={chip(unit === option.id)}>
                <Text className={unit === option.id ? "text-white" : "text-forest-deep"}>{option.label}</Text>
              </Pressable>
            ))}
          </View>
          <View className="flex-row gap-2">
            <View className="min-w-0 flex-1 gap-1">
              <Text className="text-sm font-semibold text-forest-deep">Reference ({unit})</Text>
              <TextInput accessibilityLabel={`Reference amount in ${unit}`} className={input}
                value={referenceAmount} onChangeText={(value) => { edited(); setReferenceAmount(value); }}
                keyboardType="decimal-pad" editable={!saving} />
            </View>
            <View className="min-w-0 flex-1 gap-1">
              <Text className="text-sm font-semibold text-forest-deep">Consumed ({unit})</Text>
              <TextInput accessibilityLabel={`Consumed amount in ${unit}`} className={input}
                value={consumedAmount} onChangeText={(value) => { edited(); setConsumedAmount(value); }}
                keyboardType="decimal-pad" editable={!saving} />
            </View>
          </View>
          <TextInput accessibilityLabel="Calories per reference amount" className={input} placeholder="Calories per reference amount"
            value={calories} onChangeText={(value) => { edited(); setCalories(value); }}
            keyboardType="decimal-pad" editable={!saving} />
          <Text className="text-sm text-forest-deep">Optional nutrition per reference amount</Text>
          <View className="flex-row gap-2">
            {macroFields.map(({ id, label }) => (
              <TextInput key={id} accessibilityLabel={`${label} in grams per reference amount`}
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-forest/30 bg-white px-2 py-3 text-forest-deep"
                placeholder={`${label} (g)`} value={macros[id] ?? ""} keyboardType="decimal-pad" editable={!saving}
                onChangeText={(value) => { edited(); setMacros((current) => ({ ...current, [id]: value })); }} />
            ))}
          </View>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: saveForLater }}
            onPress={() => { edited(); setSaveForLater(!saveForLater); }} disabled={saving}
            className="min-h-12 flex-row items-center gap-3">
            <SymbolView
              name={saveForLater
                ? { android: "check_box", ios: "checkmark.square.fill", web: "check_box" }
                : { android: "check_box_outline_blank", ios: "square", web: "check_box_outline_blank" }}
              size={24} tintColor="#176B50"
            />
            <Text className="font-medium text-forest-deep">Save to My Foods</Text>
          </Pressable>
        </ScrollView>
        <View className="gap-2 border-t border-forest/20 bg-cream px-5 pb-3 pt-3">
          {saveError ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-sm text-red-700">{saveError}</Text> : null}
          <Pressable accessibilityRole="button" onPress={save} disabled={saving}
            className="items-center rounded-2xl bg-forest p-4 disabled:opacity-65">
            <Text className="font-bold text-white">
              {saving ? "Saving…" : validPortions && validCalories && caloriesKcal <= 100000
                ? `Add to ${mealLabels[meal]} (${diaryNumber.format(caloriesKcal)} kcal)` : "Add food"}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
