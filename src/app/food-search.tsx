import { Redirect, router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { dayLabel, todayInJakarta } from "../diary/calendar";
import { diaryNumber, mealLabels, parseDiaryDecimal, validPortionQuantity } from "../diary/nutrition";
import { createDiaryRecordId } from "../diary/recordId";
import { listSavedFoods, logDiaryFood, searchFoods } from "../services/ApiService";
import { useSession } from "../session";

type Food = {
  fdcId?: number;
  id?: string;
  name: string;
  brand?: string | null;
  referenceUnit: "g" | "ml" | "serving";
  referenceQuantity: number;
  referenceCaloriesKcal: number;
  referenceProteinG: number | null;
  referenceCarbsG: number | null;
  referenceFatG: number | null;
  servingQuantity?: number | null;
  servingLabel?: string | null;
};

function foodKey(food: Food) {
  return food.id ?? food.fdcId;
}

type CartItem = { food: Food; amount: string; unit: Food["referenceUnit"] | "serving"; id: string };

function portion(item: CartItem) {
  const quantity = parseDiaryDecimal(item.amount);
  const { food, unit } = item;
  const referenceAmount = unit === "serving" && food.referenceUnit !== "serving" ? quantity * (food.servingQuantity ?? 0) : quantity;
  const calories = referenceAmount / food.referenceQuantity * food.referenceCaloriesKcal;
  return { quantity, calories, valid: validPortionQuantity(quantity) && Number.isFinite(calories) && calories <= 100000 };
}

const emptySaved = "Foods you add manually with \"Save to My Foods\" appear here.";
const field = "rounded-xl border border-forest/30 bg-white p-3 text-base text-forest-deep";

export default function AddFood() {
  const { day, meal } = useLocalSearchParams<{ day: string; meal: keyof typeof mealLabels }>();
  const { session } = useSession();
  const token = session?.token;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Food[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [panel, setPanel] = useState<"results" | "saved" | "cart">("results");
  const [savedFoods, setSavedFoods] = useState<Food[]>([]);
  const [savedStatus, setSavedStatus] = useState("Loading saved foods…");
  const [savedRetry, setSavedRetry] = useState(0);
  const showCart = panel === "cart";
  const [saveError, setSaveError] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [retry, setRetry] = useState(0);
  const term = query.trim();

  useEffect(() => {
    if (!token || term.length < 2) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const foods = await searchFoods(token, term);
        if (active) {
          setResults(foods);
          setStatus(foods.length ? "" : "No foods found. Try another name.");
        }
      } catch (error) {
        if (active) setStatus(error instanceof Error ? error.message : "Search failed.");
      }
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [term, token, retry]);

  useEffect(() => {
    if (!token || panel !== "saved") return;
    let active = true;
    void listSavedFoods(token)
      .then(items => {
        if (!active) return;
        setSavedFoods(items);
        setSavedStatus(items.length ? "" : emptySaved);
      })
      .catch((error) => {
        if (active) setSavedStatus(error instanceof Error ? error.message : "Could not load saved foods.");
      });
    return () => { active = false; };
  }, [panel, token, savedRetry]);

  const parsedDay = new Date(day);
  if (!session || !Object.prototype.hasOwnProperty.call(mealLabels, meal) || !Number.isFinite(parsedDay.getTime()) ||
      parsedDay.toISOString().slice(0, 10) !== day || day > todayInJakarta()) return <Redirect href="/diary" />;

  const valid = cart.length > 0 && cart.every(item => portion(item).valid);
  const total = cart.reduce((sum, item) => sum + portion(item).calories, 0);

  function toggleFood(food: Food) {
    Keyboard.dismiss();
    const item: CartItem = {
      food, amount: String(food.servingQuantity ? 1 : food.referenceQuantity),
      unit: food.servingQuantity ? "serving" : food.referenceUnit, id: createDiaryRecordId(),
    };
    setCart(current => current.some(entry => foodKey(entry.food) === foodKey(food))
      ? current.filter(entry => foodKey(entry.food) !== foodKey(food))
      : [...current, item]);
  }

  async function save() {
    if (!valid || !session || busy.current) return;
    Keyboard.dismiss();
    busy.current = true;
    setSaving(true);
    setSaveError("");
    let saved = 0;
    try {
      for (const item of cart) {
        const { food, id, unit } = item;
        const { quantity } = portion(item);
        const { referenceUnit, referenceQuantity, referenceCaloriesKcal, referenceProteinG, referenceCarbsG, referenceFatG } = food;
        await logDiaryFood(session.token, {
          id, loggedOn: day, meal, quantity, unit,
          ...(food.id ? { savedFoodId: food.id } : {
            name: food.name.slice(0, 100), fdcId: food.fdcId,
            referenceUnit, referenceQuantity, referenceCaloriesKcal,
            ...(food.servingQuantity && { servingQuantity: food.servingQuantity, servingLabel: food.servingLabel ?? "" }),
            ...(referenceProteinG != null && { referenceProteinG }),
            ...(referenceCarbsG != null && { referenceCarbsG }),
            ...(referenceFatG != null && { referenceFatG }),
          }),
        });
        saved++;
        setCart(current => current.filter(entry => entry.id !== id));
      }
      router.back();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save food. Try again.";
      setPanel("cart");
      setSaveError(saved > 0 ? "Saved " + saved + " of " + cart.length + " foods. " + message : message);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  function changeQuery(value: string) {
    setQuery(value);
    if (value.trim() === term) return;
    setPanel("results");
    setResults([]);
    const length = value.trim().length;
    setStatus(length >= 2 ? "Searching…" : length ? "Enter at least 2 characters to search." : "");
  }

  return (
    <SafeAreaView className="flex-1 bg-cream">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View className="gap-3 px-5 pb-3 pt-2">
          <View className="flex-row items-center gap-2">
            <Pressable accessibilityRole="button" accessibilityLabel="Back to Diary"
              className="h-11 w-11 items-center justify-center" disabled={saving} onPress={() => router.back()}>
              <SymbolView name={{ android: "arrow_back", ios: "arrow.left", web: "arrow_back" }} size={24} tintColor="#102127" />
            </Pressable>
            <Text accessibilityRole="header" className="text-2xl font-bold text-[#102127]">Add Food</Text>
          </View>
          <View className="flex-row items-center justify-between gap-2">
            <Text className="flex-shrink text-sm text-forest-deep">{mealLabels[meal]} · {dayLabel(day)}</Text>
            <Pressable accessibilityRole="button" accessibilityHint="Enter a food that is not in the search results"
              disabled={saving} className="min-h-12 justify-center"
              onPress={() => router.push({ pathname: "/manual-food", params: { meal, day } })}>
              <Text className="font-semibold text-forest">Add it manually</Text>
            </Pressable>
          </View>
          <View className="min-h-12 flex-row items-center gap-2 rounded-xl border border-forest/25 px-3">
            <SymbolView name={{ android: "search", ios: "magnifyingglass", web: "search" }} size={22} tintColor="#102127" />
            <TextInput className="min-w-0 flex-1 py-2 text-base text-[#102127]" accessibilityLabel="Search foods"
              placeholder="Search foods" returnKeyType="search" value={query} maxLength={100}
              editable={!saving} onChangeText={changeQuery} />
            {query !== "" && <Pressable accessibilityRole="button" accessibilityLabel="Clear search"
              hitSlop={8} disabled={saving} onPress={() => changeQuery("")}>
              <SymbolView name={{ android: "cancel", ios: "xmark.circle", web: "cancel" }} size={22} tintColor="#102127" />
            </Pressable>}
          </View>
          <View className="flex-row border-b border-forest/20">
            {([{ label: "Results", id: "results" }, { label: "My Foods", id: "saved" },
              { label: "Cart (" + cart.length + ")", id: "cart" }] as const).map(tab => (
              <Pressable key={tab.id} accessibilityRole="tab"
                accessibilityState={{ selected: panel === tab.id }} disabled={saving}
                className={panel === tab.id ? "border-b-2 border-forest px-4 py-2" : "px-4 py-2"}
                onPress={() => { Keyboard.dismiss(); setPanel(tab.id); }}>
                <Text className="font-bold text-forest">{tab.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <ScrollView key={panel} className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {showCart ? (
            cart.length ? cart.map(item => {
              const serving = portion(item);
              return (
                <View key={foodKey(item.food)} className="gap-2 border-b border-forest/15 py-3">
                  <View className="flex-row items-center gap-3">
                    <Text className="flex-1 font-bold text-[#102127]">{item.food.name}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={"Remove " + item.food.name}
                      disabled={saving} onPress={() => toggleFood(item.food)}>
                      <Text className="p-2 font-semibold text-forest">Remove</Text>
                    </Pressable>
                  </View>
                  <Text className="text-sm text-forest-deep">Portion ({item.unit})</Text>
                  {item.food.servingQuantity ? (
                    <View className="flex-row gap-2">
                      {(["serving", item.food.referenceUnit] as const).map(unit => (
                        <Pressable key={unit} accessibilityRole="button" accessibilityState={{ selected: unit === item.unit }}
                          disabled={saving} className="rounded-lg border border-forest/25 px-3 py-2"
                          onPress={() => {
                            if (unit === item.unit) return;
                            const factor = item.food.servingQuantity ?? 1;
                            const quantity = parseDiaryDecimal(item.amount);
                            const converted = unit === "serving" ? quantity / factor : quantity * factor;
                            const amount = Number.isFinite(converted) ? String(Number(converted.toFixed(6))) : item.amount;
                            const id = createDiaryRecordId();
                            setCart(current => current.map(entry => entry.id === item.id ? { ...entry, unit, amount, id } : entry));
                          }}>
                          <Text className={unit === item.unit ? "font-bold text-forest" : "text-forest-deep"}>{unit}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  <TextInput className={field} accessibilityLabel={"Portion in " + item.unit + " for " + item.food.name}
                    keyboardType="decimal-pad" value={item.amount} editable={!saving} onChangeText={amount => {
                      if (amount === item.amount) return;
                      const id = createDiaryRecordId();
                      setCart(current => current.map(entry => foodKey(entry.food) === foodKey(item.food)
                        ? { ...entry, amount, id } : entry));
                    }} />
                  {serving.valid
                    ? <Text className="text-sm text-forest-deep">{diaryNumber.format(serving.calories)} kcal</Text>
                    : <Text className="text-sm text-red-700">Enter a valid portion within the Diary limits.</Text>}
                </View>
              );
            }) : <Text className="py-3 text-forest-deep">Your cart is empty. Select foods from Results.</Text>
          ) : <>
          {(panel === "saved" ? savedStatus : status) ? (
            <Text accessibilityLiveRegion="polite" className="py-3 text-forest-deep">{panel === "saved" ? savedStatus : status}</Text>
          ) : null}
          {panel === "saved" && savedStatus && savedStatus !== "Loading saved foods…" && savedStatus !== emptySaved && (
            <Pressable accessibilityRole="button" onPress={() => {
              setSavedStatus("Loading saved foods…");
              setSavedRetry(count => count + 1);
            }}>
              <Text className="py-2 font-semibold text-forest">Retry My Foods</Text>
            </Pressable>
          )}
          {panel === "results" && term.length >= 2 && !results.length && status && status !== "Searching…" ?
            <Pressable accessibilityRole="button" onPress={() => { setStatus("Searching…"); setRetry(retry + 1); }}>
              <Text className="py-2 font-semibold text-forest">Retry search</Text>
            </Pressable> : null}
          {(panel === "saved" ? savedFoods : results).map(food => {
            const checked = cart.some(item => item.food.fdcId === food.fdcId);
            return (
              <Pressable key={foodKey(food)} accessibilityRole="checkbox" accessibilityState={{ checked }}
                disabled={saving} className="min-h-16 flex-row items-center gap-4 border-b border-forest/15 px-1 py-3"
                onPress={() => toggleFood(food)}>
                <View className="flex-1">
                  <Text className="text-base font-bold text-[#102127]">{food.name}</Text>
                  <Text className="text-sm text-[#102127]">
                    {food.brand ? food.brand + " · " : ""}{food.referenceQuantity} {food.referenceUnit}
                  </Text>
                  <Text className="text-sm text-[#102127]">{food.referenceCaloriesKcal} kcal · {food.referenceProteinG != null && food.referenceProteinG >= 0 ? food.referenceProteinG + " g protein" : "Protein unavailable"}</Text>
                </View>
                <View className={checked ? "h-6 w-6 items-center justify-center rounded-md bg-forest" : "h-6 w-6 rounded-md border-2 border-[#102127]"}>
                  {checked && <Text className="font-bold text-white">✓</Text>}
                </View>
              </Pressable>
            );
          })}
          </>}
        </ScrollView>
        <View className="gap-2 border-t border-forest/20 bg-cream px-5 pb-3 pt-3">
          {saveError ? <Text accessibilityRole="alert" className="text-sm text-red-700">{saveError}</Text> : null}
          {!valid && cart.length > 0 && !showCart && <Text className="text-sm text-forest-deep">Check the portions in Cart before adding.</Text>}
          <Pressable accessibilityRole="button" disabled={saving || (!valid && (showCart || !cart.length))}
            onPress={valid ? save : () => { Keyboard.dismiss(); setPanel("cart"); }}
            className="items-center rounded-2xl bg-forest p-4 disabled:opacity-50">
            <Text className="font-bold text-white">
              {saving ? "Saving…" : valid
                ? "Add " + cart.length + (cart.length === 1 ? " food (" : " foods (") + diaryNumber.format(total) + " kcal)"
                : cart.length && !showCart ? "Review cart" : "Add food"}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
