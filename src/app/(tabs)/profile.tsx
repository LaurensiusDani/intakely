import { useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { BackHandler, Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { ProfileDateField } from "../../components/ProfileDateField";
import { WeightChart, type WeighIn } from "../../components/WeightChart";
import { Screen } from "../../components/Screen";
import { dayLabel, todayInJakarta } from "../../diary/calendar";
import { diaryNumber, parseDiaryDecimal } from "../../diary/nutrition";
import { estimateTargets, getProfile, listProfileWeights, saveProfile } from "../../services/ApiService";
import { useSession } from "../../session";

type Section = "account" | "body" | "weight" | "targets" | "water";
type Body = { age: number; heightCm: number; sex: string; activity: string };
type Target = { effectiveOn: string; caloriesKcal: number; proteinPct: number; carbsPct: number; fatPct: number;
  goal: string | null; waterMl: number | null; goalWeightKg: number | null };
type Profile = { body: Body | null; latestWeight: WeighIn | null; target: Target | null; scheduled: Target[] };
type Draft = Record<string, string>;
const titles: Record<Section, string> = {
  account: "Account", body: "Body Profile", weight: "Weight", targets: "Goals & Targets", water: "Water Target",
};
const icons = {
  account: require("../../../Design/Profile_Asset/Profile_Account_Gear-Icon.png"),
  body: require("../../../Design/Profile_Asset/Profile_BodyProfile_RunningMan-Icon.png"),
  weight: require("../../../Design/Profile_Asset/Profile_Weight_CalenderPlus-Icon.png"),
  targets: require("../../../Design/Profile_Asset/Profile_Goals-Target_Target-Icon.png"),
  water: require("../../../Design/Profile_Asset/Profile_WaterTarget_WaterDroplet-Icon.png"),
};
const avatar = require("../../../Design/Profile_Asset/Profile_Profile-Icon.png");
const goalChoices = { "": "No goal", bulking: "Bulking", cutting: "Cutting", maintenance: "Maintenance" };
const sexes = { female: "Female", male: "Male" };
const activities = { sedentary: "Sedentary", light: "Light", moderate: "Moderate", high: "High" };
const macros = [{ field: "proteinPct", label: "Protein", factor: 4 }, { field: "carbsPct", label: "Carbs", factor: 4 },
  { field: "fatPct", label: "Fat", factor: 9 }];
const number = diaryNumber.format;
const editableDate = () => todayInJakarta();

function targetDraft(target: Target | null): Draft {
  return {
    effectiveOn: editableDate(), caloriesKcal: String(target?.caloriesKcal ?? ""),
    proteinPct: String(target?.proteinPct ?? 30), carbsPct: String(target?.carbsPct ?? 45), fatPct: String(target?.fatPct ?? 25),
    goal: target?.goal ?? "", goalWeightKg: String(target?.goalWeightKg ?? ""),
    waterMl: String(target?.waterMl ?? ""),
  };
}

function Field({ label, value, change, numeric, secret, email }: {
  label: string; value: string; change: (value: string) => void; numeric?: boolean; secret?: boolean; email?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return <View className="gap-1">
    <Text className="font-semibold text-forest-deep">{label}</Text>
    <View className="flex-row items-center rounded-xl border border-forest/25 bg-white">
      <TextInput accessibilityLabel={label} value={value} onChangeText={change}
        keyboardType={numeric ? "decimal-pad" : email ? "email-address" : "default"} secureTextEntry={secret && !visible}
        autoCapitalize={email || secret ? "none" : "sentences"} autoCorrect={!email && !secret}
        className="min-h-12 flex-1 px-4 text-base text-forest-deep" />
      {secret && <Pressable accessibilityRole="button"
        accessibilityLabel={(visible ? "Hide " : "Show ") + label.toLowerCase()}
        onPress={() => setVisible(current => !current)} className="h-12 w-12 items-center justify-center">
        <SymbolView name={visible
          ? { android: "visibility_off", ios: "eye.slash", web: "visibility_off" }
          : { android: "visibility", ios: "eye", web: "visibility" }}
          size={22} tintColor="#0F4D39" />
      </Pressable>}
    </View>
  </View>;
}

function Choices({ label, options, value, change }: {
  label: string; options: Record<string, string>; value: string; change: (value: string) => void;
}) {
  return <View className="gap-2">
    <Text className="font-semibold text-forest-deep">{label}</Text>
    <View className="flex-row flex-wrap gap-2">
      {Object.entries(options).map(([key, text]) => <Pressable key={key} accessibilityRole="radio"
        accessibilityState={{ checked: key === value }} onPress={() => change(key)}
        className={key === value ? "rounded-full bg-forest px-4 py-2" : "rounded-full border border-forest/25 px-4 py-2"}>
        <Text className={key === value ? "text-white" : "text-forest-deep"}>{text}</Text>
      </Pressable>)}
    </View>
  </View>;
}

function ProfileButton({ label, onPress, disabled }: {
  label: string; onPress: () => void; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled}
    className="min-h-12 items-center justify-center rounded-xl bg-forest px-4 disabled:opacity-50" onPress={onPress}>
    <Text className="font-bold text-white">{label}</Text>
  </Pressable>;
}

export default function ProfileScreen() {
  const { session, setSession } = useSession();
  const token = session?.token;
  const [section, setSection] = useState<Section>();
  const [profile, setProfile] = useState<Profile>();
  const [form, setForm] = useState<Draft>({});
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<WeighIn[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const historyRequest = useRef(0);
  const [next, setNext] = useState<string | null>(null);
  const [logged, setLogged] = useState<WeighIn>();
  const [estimate, setEstimate] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoadError("");
    try {
      setProfile(await getProfile(token));
    } catch (problem) {
      setLoadError(problem instanceof Error ? problem.message : "Could not load Profile.");
    }
  }, [token]);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  useFocusEffect(useCallback(() => {
    if (!section) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!busy) { setSection(undefined); setForm({}); setError(""); }
      return true;
    });
    return () => back.remove();
  }, [section, busy]));

  async function loadHistory(before?: string) {
    if (!token) return;
    const requestId = ++historyRequest.current;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const page = await listProfileWeights(token, before);
      if (requestId !== historyRequest.current) return;
      setHistory(current => before ? [...current, ...page.items] : page.items);
      setNext(page.next);
    } catch (problem) {
      if (requestId === historyRequest.current) {
        setHistoryError(problem instanceof Error ? problem.message : "Could not load weigh-ins.");
      }
    } finally {
      if (requestId === historyRequest.current) setHistoryLoading(false);
    }
  }

  function open(nextSection: Section) {
    setError("");
    setEstimate(false);
    setLogged(undefined);
    setSection(nextSection);
    const body = profile?.body;
    switch (nextSection) {
      case "account":
        setForm({ name: session?.record.name ?? "", email: session?.record.email ?? "" });
        break;
      case "body":
        setForm({ age: String(body?.age ?? ""), heightCm: String(body?.heightCm ?? ""),
          sex: body?.sex ?? "", activity: body?.activity ?? "" });
        break;
      case "weight":
        setForm({ loggedOn: editableDate(), weightKg: "" });
        setHistory([]);
        setNext(null);
        void loadHistory();
        break;
      case "targets":
      case "water":
        setForm(targetDraft(profile?.target ?? null));
        break;
    }
  }

  function edit(field: string, value: string) {
    setForm(current => ({ ...current, [field]: value }));
    setLogged(undefined);
  }

  async function handleSave() {
    if (!session || !section || busy) return;
    setBusy(true);
    setError("");
    try {
      if (section === "account") {
        if (form.newPassword && form.newPassword !== form.confirmPassword) throw new Error("New passwords must match.");
        const updated = await saveProfile(session.token, "account", {
          name: form.name, email: form.email, currentPassword: form.currentPassword,
          newPassword: form.newPassword || null,
        });
        setSession({ ...session, ...updated });
      } else if (section === "body") {
        await saveProfile(session.token, "body", {
          age: parseDiaryDecimal(form.age), heightCm: parseDiaryDecimal(form.heightCm), sex: form.sex, activity: form.activity,
        });
      } else if (section === "weight") {
        const entry = { loggedOn: form.loggedOn.trim(), weightKg: parseDiaryDecimal(form.weightKg) };
        if (!Number.isFinite(entry.weightKg)) throw new Error("Enter a valid weight.");
        await saveProfile(session.token, "weights", entry);
        setLogged(entry);
        await Promise.all([refresh(), loadHistory()]);
        return;
      } else {
        const waterMl = form.waterMl.trim() ? parseDiaryDecimal(form.waterMl) : null;
        if (section === "water" && waterMl !== null && !Number.isFinite(waterMl)) throw new Error("Enter a valid water target.");
        const base = { effectiveOn: form.effectiveOn.trim() };
        if (section === "water") {
          await saveProfile(session.token, "targets", { ...base, waterMl });
        } else {
          const goalWeightKg = form.goalWeightKg.trim() ? parseDiaryDecimal(form.goalWeightKg) : null;
          if (goalWeightKg !== null && !Number.isFinite(goalWeightKg)) throw new Error("Enter a valid goal weight.");
          await saveProfile(session.token, "targets", {
            ...base, goal: form.goal || null, goalWeightKg, caloriesKcal: parseDiaryDecimal(form.caloriesKcal),
            proteinPct: parseDiaryDecimal(form.proteinPct), carbsPct: parseDiaryDecimal(form.carbsPct),
            fatPct: parseDiaryDecimal(form.fatPct),
          });
        }
      }
      if (section !== "account") await refresh();
      setForm({});
      setSection(undefined);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function reviewEstimate() {
    if (!token || !profile?.body || !profile.target?.goal || !logged || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await estimateTargets(token, { ...profile.body, goal: profile.target.goal, weightKg: logged.weightKg });
      setForm({ ...targetDraft(profile.target), caloriesKcal: String(result.caloriesKcal) });
      setSection("targets");
      setEstimate(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not calculate a new target.");
    } finally {
      setBusy(false);
    }
  }

  const back = <Pressable accessibilityRole="button" accessibilityLabel="Back to Profile" disabled={busy}
    className="h-11 w-11 items-center justify-center" onPress={() => { setSection(undefined); setForm({}); setError(""); }}>
    <SymbolView name={{ android: "arrow_back", ios: "arrow.left", web: "arrow_back" }} size={24} tintColor="#0F4D39" />
  </Pressable>;
  const field = (key: string, label: string, options?: { numeric?: boolean; secret?: boolean; email?: boolean }) =>
    <Field key={key} label={label} value={form[key] ?? ""} change={value => edit(key, value)} {...options} />;


  if (section) {
    const calorieValue = parseDiaryDecimal(form.caloriesKcal ?? "");
    const macroTotal = macros.reduce((sum, item) => sum + parseDiaryDecimal(form[item.field] ?? ""), 0);
    return <Screen key={section} title={titles[section]} leading={back} scrollRef={scrollRef}>
      {section === "account" && <>
        {field("name", "Name")}
        {field("email", "Email", { email: true })}
        <Text className="text-sm text-forest-deep">Enter your current password to change your email or password.</Text>
        {field("currentPassword", "Current password", { secret: true })}
        {field("newPassword", "New password (optional)", { secret: true })}
        {field("confirmPassword", "Confirm new password", { secret: true })}
      </>}
      {section === "body" && <>
        {field("age", "Age", { numeric: true })}
        {field("heightCm", "Height (cm)", { numeric: true })}
        <Choices label="Sex used for estimates" options={sexes} value={form.sex} change={value => edit("sex", value)} />
        <Choices label="Activity level" options={activities} value={form.activity} change={value => edit("activity", value)} />
      </>}
      {section === "weight" && <>
        <WeightChart entries={history} />
        <ProfileDateField label="Weigh-in date" value={form.loggedOn} direction="past" disabled={busy}
          onSelect={day => edit("loggedOn", day)} />
        {field("weightKg", "Weight (kg)", { numeric: true })}
        <Text className="text-sm text-forest-deep">Saving another weight for the same date updates that entry.</Text>
        {logged && <Text accessibilityLiveRegion="polite" className="font-semibold text-forest">Weight saved.</Text>}
        {logged && profile?.body && profile.body.age >= 18 && profile.target?.goal &&
          <ProfileButton label="Review recalculated targets" disabled={busy} onPress={() => { void reviewEstimate(); }} />}
        {logged && <ProfileButton label="Done" disabled={busy} onPress={() => setSection(undefined)} />}
        {error && <Text accessibilityRole="alert" className="text-red-700">{error}</Text>}
        {!logged && <ProfileButton label={busy ? "Saving…" : "Save weight"} disabled={busy} onPress={() => { void handleSave(); }} />}
        <Text accessibilityRole="header" className="text-lg font-bold text-[#102127]">Weight History</Text>
        {!history.length && !historyLoading && !historyError &&
          <Text className="text-forest-deep">No weights logged yet.</Text>}
        {history.map(entry => <Pressable key={entry.loggedOn} accessibilityRole="button"
          accessibilityHint="Edit this weigh-in" disabled={busy} onPress={() => {
            setForm({ loggedOn: entry.loggedOn, weightKg: String(entry.weightKg) });
            setLogged(undefined);
            setError("");
            scrollRef.current?.scrollTo({ y: 0, animated: true });
          }}
          className="flex-row items-center justify-between gap-3 rounded-xl border border-forest/20 p-4">
          <Text className="flex-1 text-forest-deep">{dayLabel(entry.loggedOn)}</Text>
          <Text className="font-bold text-forest-deep">{number(entry.weightKg)} kg</Text>
        </Pressable>)}
        {historyLoading && <Text className="text-forest-deep">Loading weigh-ins…</Text>}
        {historyError && <Text accessibilityRole="alert" className="text-red-700">{historyError}</Text>}
        {!historyLoading && (next || historyError) && (
          <ProfileButton label={historyError ? "Retry history" : "Load older entries"}
            disabled={busy} onPress={() => { void loadHistory(next ?? undefined); }} />
        )}
      </>}
      {(section === "targets" || section === "water") && <>
        {estimate && <Text className="font-semibold text-forest">Review your estimated calories and confirm when ready.</Text>}
        {profile?.target && <Text className="text-sm text-forest-deep">Current target since {dayLabel(profile.target.effectiveOn)}</Text>}
        {profile?.scheduled.map(target => <Pressable key={target.effectiveOn} accessibilityRole="button"
          className="rounded-xl border border-forest/20 p-3" onPress={() => {
            setEstimate(false);
            setForm({ ...targetDraft(target), effectiveOn: target.effectiveOn });
          }}>
          <Text className="font-semibold text-forest-deep">Scheduled · {dayLabel(target.effectiveOn)}</Text>
          <Text className="text-forest-deep">{number(target.caloriesKcal)} kcal · {target.waterMl ? number(target.waterMl) + " ml water" : "No water target"}</Text>
        </Pressable>)}
        <ProfileDateField label="Effective date" value={form.effectiveOn} direction="future" disabled={busy}
          onSelect={day => edit("effectiveOn", day)} />
      </>}
      {section === "targets" && <>
        <Choices label="Goal" options={goalChoices} value={form.goal} change={value => edit("goal", value)} />
        {field("goalWeightKg", "Goal weight (kg, optional)", { numeric: true })}
        {field("caloriesKcal", "Daily calories (kcal)", { numeric: true })}
        {macros.map(({ field: key, label, factor }) => {
          const percent = parseDiaryDecimal(form[key] ?? "");
          return <View key={key} className="gap-1">
            {field(key, label + " (%)", { numeric: true })}
            {Number.isFinite(percent * calorieValue) &&
              <Text className="text-sm text-forest-deep">{number(calorieValue * percent / (100 * factor))} g/day</Text>}
          </View>;
        })}
        <Text className={macroTotal === 100 ? "text-forest-deep" : "text-red-700"}>
          Macro total {Number.isFinite(macroTotal) ? number(macroTotal) : "—"}% · Target 100%
        </Text>
      </>}
      {section === "water" && <>
        {field("waterMl", "Daily water target (ml, optional)", { numeric: true })}
        <Text className="text-sm text-forest-deep">Leave blank to clear the water target from the effective date.</Text>
      </>}
      {section !== "weight" && error && <Text accessibilityRole="alert" className="text-red-700">{error}</Text>}
      {section !== "weight" && (
        <ProfileButton label={busy ? "Saving…" : estimate ? "Confirm targets" : "Save"}
          disabled={busy} onPress={() => { void handleSave(); }} />
      )}
    </Screen>;
  }

  const body = profile?.body;
  const target = profile?.target;
  const weight = profile?.latestWeight;
  const rows: { id: Section; subtitle: string }[] = [
    { id: "targets", subtitle: target
      ? [goalChoices[target.goal as keyof typeof goalChoices], number(target.caloriesKcal) + " kcal",
        "P " + target.proteinPct + "% / C " + target.carbsPct + "% / F " + target.fatPct + "%"].filter(Boolean).join(" · ")
      : "Set your nutrition targets" },
    { id: "body", subtitle: body ? "Age " + body.age + " · " + (sexes[body.sex as keyof typeof sexes] ?? body.sex) + " · " + number(body.heightCm) + " cm" : "Add your body details" },
    { id: "weight", subtitle: weight ? number(weight.weightKg) + " kg · " + dayLabel(weight.loggedOn) : "Log a weigh-in" },
    { id: "water", subtitle: target?.waterMl ? number(target.waterMl) + " ml/day" : "Set a daily water target" },
    { id: "account", subtitle: "Update name, email or password" },
  ];

  return <Screen title="Profile">
    <Pressable accessibilityRole="button" accessibilityLabel="Edit account" onPress={() => open("account")}
      className="flex-row items-center gap-4 py-2">
      <Image source={avatar} accessible={false} className="h-14 w-14 rounded-full" resizeMode="contain" />
      <View className="flex-1">
        <Text className="text-xl font-bold text-[#102127]">{session?.record.name || "Your account"}</Text>
        {session?.record.email && <Text className="text-forest-deep">{session.record.email}</Text>}
      </View>
      <SymbolView name={{ android: "chevron_right", ios: "chevron.right", web: "chevron_right" }} size={22} tintColor="#102127" />
    </Pressable>
    {loadError && <>
      <Text accessibilityRole="alert" className="text-red-700">{loadError}</Text>
      <ProfileButton label="Retry Profile" disabled={busy} onPress={() => { void refresh(); }} />
    </>}
    {!profile && !loadError && <Text className="text-forest-deep">Loading profile…</Text>}
    <View className="gap-2">
      {rows.map(row => <Pressable key={row.id} accessibilityRole="button"
        disabled={!profile && row.id !== "account"} onPress={() => open(row.id)}
        className="min-h-16 flex-row items-center gap-4 rounded-2xl border border-forest/15 bg-[#FFFCF7] p-3 disabled:opacity-50">
        <Image source={icons[row.id]} accessible={false} className="h-8 w-8" resizeMode="contain" />
        <View className="flex-1">
          <Text className="text-lg font-bold text-[#102127]">{titles[row.id]}</Text>
          <Text className="text-sm text-forest-deep">{row.subtitle}</Text>
        </View>
        <SymbolView name={{ android: "chevron_right", ios: "chevron.right", web: "chevron_right" }} size={22} tintColor="#102127" />
      </Pressable>)}
    </View>
    <Pressable accessibilityRole="button" onPress={() => setSession(null)} className="min-h-12 flex-row items-center gap-3 px-3">
      <SymbolView name={{ android: "logout", ios: "rectangle.portrait.and.arrow.right", web: "logout" }} size={24} tintColor="#B91C1C" />
      <Text className="font-bold text-red-700">Sign Out</Text>
    </Pressable>
  </Screen>;
}
