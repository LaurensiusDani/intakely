import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Screen } from "../../components/Screen";
import { WeightChart, type WeighIn } from "../../components/WeightChart";
import { dayLabel } from "../../diary/calendar";
import { diaryNumber } from "../../diary/nutrition";
import { getProfile, getReport, listProfileWeights } from "../../services/ApiService";
import { useSession } from "../../session";

const periods = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "thisWeek", label: "This Week" },
  { id: "lastWeek", label: "Last Week" },
] as const;
type Period = (typeof periods)[number]["id"];
type Metric = "caloriesKcal" | "proteinG" | "carbsG" | "fatG";
type Stats = { total: number | null; average: number | null; completeDays: number; comparableDays: number;
  comparableAverage: number | null; targetAverage: number | null };
type ReportDay = {
  day: string; entries: number; intake: Partial<Record<Metric, number>>;
  known: Partial<Record<Metric, number>>; target: Record<Metric, number> | null;
};
type Report = {
  daysLogged: number; daily: ReportDay[]; summary: Record<Metric, Stats>;
  macroDays: number; macroPercentages: Record<Exclude<Metric, "caloriesKcal">, number> | null;
};
const macroRows = [
  { id: "proteinG", label: "Protein", color: "#176B50" },
  { id: "carbsG", label: "Carbs", color: "#80BC63" },
  { id: "fatG", label: "Fat", color: "#E8A638" },
] as const;
const number = diaryNumber.format;
const compactNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format;
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const historyDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const sectionTitle = "text-xl font-bold text-[#102127]";
const note = "text-sm text-forest-deep";
const card = "gap-3 rounded-2xl border border-forest/15 bg-[#FFFCF7] p-4";

function dayCount(count: number) {
  return count + (count === 1 ? " day" : " days");
}

function Retry({ message, onPress }: { message: string; onPress: () => void }) {
  return <View className="gap-2">
    <Text accessibilityRole="alert" className="text-red-700">{message}</Text>
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-11 self-start justify-center">
      <Text className="font-bold text-forest">Retry</Text>
    </Pressable>
  </View>;
}

function Disclosure({ expanded, label, toggle }: { expanded: boolean; label: string; toggle: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={toggle}
    className="min-h-11 flex-row items-center justify-between gap-2 rounded-xl bg-forest-soft px-3">
    <Text className="font-semibold text-forest-deep">{label}</Text>
    <Text accessible={false} className="text-lg text-forest-deep">{expanded ? "−" : "+"}</Text>
  </Pressable>;
}

function IntakeReport({ report }: { report: Report }) {
  const [selectedDay, setSelectedDay] = useState<string>();
  const [macroDetails, setMacroDetails] = useState(false);
  const selected = report.daily.find(day => day.day === selectedDay) ?? report.daily[report.daily.length - 1];
  const calories = report.summary.caloriesKcal;
  const hasTargets = report.daily.some(day => day.target !== null);
  const peak = Math.max(1, ...report.daily.map(day => Math.max(day.intake.caloriesKcal ?? 0, day.target?.caloriesKcal ?? 0)));
  const first = report.daily[0].day;
  const last = report.daily[report.daily.length - 1].day;
  const formatDate = (value: string) => shortDate.format(new Date(value));

  return <>
    <Text className={note}>{formatDate(first)}{first !== last ? " – " + formatDate(last) : ""} · {report.daysLogged} of {report.daily.length} days logged</Text>
    <View className={card}>
      <Text accessibilityRole="header" className={sectionTitle}>Calories</Text>
      {calories.total === null
        ? <Text className={note}>No food logged in this period.</Text>
        : <>
          <Text className="text-3xl font-bold text-forest-deep">{number(calories.total)} kcal</Text>
          {calories.average !== null && <Text className={note}>Avg. {number(calories.average)} kcal/day</Text>}
        </>}
      <View className="flex-row gap-2">
        {report.daily.map(day => {
          const kcal = day.intake.caloriesKcal;
          const target = day.target?.caloriesKcal;
          const active = day.day === selected.day;
          return <Pressable key={day.day} accessibilityRole="button" accessibilityState={{ selected: active }}
            accessibilityLabel={dayLabel(day.day) + (kcal === undefined ? ", no food logged" : ", " + number(kcal) + " calories") +
              (target === undefined ? "" : ", target " + number(target))}
            onPress={() => setSelectedDay(day.day)} className="flex-1 items-center gap-1">
            <View className="h-[96px] w-full items-center justify-end border-b border-forest/25">
              {kcal !== undefined && <View className={active ? "w-1/2 rounded-t bg-forest" : "w-1/2 rounded-t bg-forest-tint"}
                style={{ height: Math.max(2, kcal / peak * 96) }} />}
              {target !== undefined && <View className="absolute left-0 right-0 h-[2px] bg-[#A36D18]"
                style={{ bottom: Math.min(95, target / peak * 96) }} />}
            </View>
            <Text className={active ? "text-xs font-bold text-forest" : "text-xs text-forest-deep"}>
              {weekday.format(new Date(day.day))}
            </Text>
          </Pressable>;
        })}
      </View>
      <View className="gap-1 rounded-xl bg-forest-soft/70 px-3 py-2" accessibilityLiveRegion="polite">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <Text className="font-bold text-forest-deep">{formatDate(selected.day)}</Text>
          <Text className="font-bold text-forest-deep">
            {selected.intake.caloriesKcal === undefined ? "No food logged" : number(selected.intake.caloriesKcal) + " kcal"}
          </Text>
        </View>
        {selected.target && <View className="flex-row items-center gap-2">
          <View className="h-0.5 w-4 rounded-full bg-[#A36D18]" />
          <Text className={note}>Target {number(selected.target.caloriesKcal)} kcal</Text>
        </View>}
        {!selected.target && <Text className={note}>
          {hasTargets ? "No target on this day · Gold marks show targets" : "No target set for this period"}
        </Text>}
      </View>
    </View>
    <View className={card}>
      <Text accessibilityRole="header" className={sectionTitle}>Macros</Text>
      {report.macroPercentages && (
        <View className="h-3 flex-row overflow-hidden rounded-full">
          {macroRows.map(row => <View key={row.id} style={{
            flex: report.macroPercentages?.[row.id] ?? 0, backgroundColor: row.color,
          }} />)}
        </View>
      )}
      {report.daysLogged === 0 && <Text className={note}>Log food to see macros.</Text>}
      {report.daysLogged > 0 && <>
        <Text className={note}>
          Daily average{report.macroPercentages ? " · Share of macro calories" : ""}
        </Text>
        {macroRows.map(({ id, label, color }) => {
          const stats = report.summary[id];
          const share = report.macroPercentages?.[id];
          return <View key={id} className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
              <Text className="font-bold text-[#102127]">{label}</Text>
            </View>
            <Text className="font-semibold text-forest-deep">
              {stats.average === null ? "Unavailable" : compactNumber(stats.average) + " g/day"}
              {share !== undefined ? " · " + compactNumber(share) + "%" : ""}
            </Text>
          </View>;
        })}
        {macroRows.some(row => report.summary[row.id].completeDays < report.daysLogged) &&
          <Text className={note}>Some logged foods have missing macros.</Text>}
        <Disclosure expanded={macroDetails} label={macroDetails ? "Hide macro details" : "Show macro details"}
          toggle={() => setMacroDetails(current => !current)} />
        {macroDetails && <View className="gap-3 border-t border-forest/15 pt-3">
          {report.macroPercentages && <Text className={note}>{dayCount(report.macroDays)} with all macros.</Text>}
          {macroRows.map(({ id, label }) => {
            const stats = report.summary[id];
            return <View key={id} className="gap-1">
              <Text className="font-bold text-[#102127]">{label}</Text>
              <Text className={note}>
                {stats.total === null ? "Total unavailable" : number(stats.total) + " g total"}
                {stats.total !== null && stats.completeDays < report.daysLogged ? " (partial)" : ""}
                {" · " + stats.completeDays + " of " + report.daysLogged + " days counted"}
              </Text>
              {stats.comparableAverage !== null && stats.targetAverage !== null && <Text className={note}>
                {number(stats.comparableAverage)} vs {number(stats.targetAverage)} g/day target · {dayCount(stats.comparableDays)}
              </Text>}
            </View>;
          })}
          {selected.entries > 0 && <View className="gap-1 rounded-xl bg-forest-soft/70 p-3">
            <Text className="font-bold text-forest-deep">{formatDate(selected.day)} · Logged vs target</Text>
            {macroRows.map(({ id, label }) => {
              const amount = selected.intake[id];
              return <Text key={id} className={note}>
                {label} · {amount === undefined ? "Unavailable" : number(amount) + " g"}
                {amount !== undefined && selected.known[id] !== selected.entries ? " (partial)" : ""}
                {selected.target ? " · Target " + number(selected.target[id]) + " g" : ""}
              </Text>;
            })}
          </View>}
        </View>}
      </>}
    </View>
  </>;
}

function ReportsWeight({ token, days }: { token: string; days: ReportDay[] }) {
  const [entries, setEntries] = useState<WeighIn[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [goal, setGoal] = useState<number | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; before?: string }>();
  const [retry, setRetry] = useState(0);
  const [loadedRetry, setLoadedRetry] = useState(-1);
  const generation = useRef(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    generation.current++;
    setLoading(true);
    setError(undefined);
    void listProfileWeights(token).then(page => {
      if (active) { setEntries(page.items); setNext(page.next); }
    }).catch(() => { if (active) setError({ message: "Could not load weight history." }); })
      .finally(() => { if (active) { setLoadedRetry(retry); setLoading(false); } });
    void getProfile(token).then(profile => { if (active) setGoal(profile.target?.goalWeightKg ?? null); })
      .catch(() => { if (active) setGoal(null); });
    return () => { active = false; generation.current++; };
  }, [token, retry]));

  async function loadOlder(before: string) {
    if (loading) return;
    const request = ++generation.current;
    setLoading(true);
    setError(undefined);
    try {
      const page = await listProfileWeights(token, before);
      if (request !== generation.current) return;
      setEntries(current => [...current, ...page.items]);
      setNext(page.next);
    } catch {
      if (request === generation.current) setError({ message: "Could not load older weigh-ins.", before });
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }

  const latest = entries[0];
  const periodEntries = entries.filter(entry =>
    days.length > 0 && entry.loggedOn >= days[0].day && entry.loggedOn <= days[days.length - 1].day);
  const change = periodEntries.length > 1 ? periodEntries[0].weightKg - periodEntries[periodEntries.length - 1].weightKg : null;
  return <View className="gap-3">
    <Text accessibilityRole="header" className={sectionTitle}>Weight</Text>
    {change !== null && <Text className="font-semibold text-forest-deep">
      {change > 0 ? "+" : ""}{number(change)} kg this period
    </Text>}
    {goal !== null && <Text className={note}>
      Goal {number(goal)} kg{latest ? " · " + number(Math.abs(goal - latest.weightKg)) + " kg from goal" : ""}
    </Text>}
    {(loading || loadedRetry !== retry) && <Text className={note}>Loading weigh-ins…</Text>}
    {error && loadedRetry === retry && <Retry message={error.message} onPress={() => {
      if (error.before) void loadOlder(error.before);
      else setRetry(value => value + 1);
    }} />}
    {!entries.length && !loading && loadedRetry === retry && !error && <Text className={note}>No weigh-ins yet. Log one in Profile.</Text>}
    {entries.length > 0 && <>
      <WeightChart entries={entries} />
      <Disclosure expanded={showHistory} label={showHistory ? "Hide weight history" : "Show weight history"}
        toggle={() => setShowHistory(current => !current)} />
      {showHistory && <>
        <View className="rounded-xl border border-forest/15 px-3">
          {entries.map(entry => <View key={entry.loggedOn} className="min-h-11 flex-row items-center justify-between gap-3 py-2">
            <Text className="flex-1 text-forest-deep">{historyDate.format(new Date(entry.loggedOn))}</Text>
            <Text className="font-semibold text-forest-deep">{number(entry.weightKg)} kg</Text>
          </View>)}
        </View>
        {next && !loading && !error && <Pressable accessibilityRole="button" onPress={() => { void loadOlder(next); }}
          className="min-h-11 self-start justify-center">
          <Text className="font-bold text-forest">Load older entries</Text>
        </Pressable>}
      </>}
    </>}
  </View>;
}

export default function ReportsScreen() {
  const { session } = useSession();
  const token = session?.token;
  const [period, setPeriod] = useState<Period>("thisWeek");
  const [result, setResult] = useState<{ period: Period; revision: number; report?: Report; error?: string }>();
  const [retry, setRetry] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!token) return;
    let active = true;
    setResult(undefined);
    void getReport(token, period).then(report => { if (active) setResult({ period, revision: retry, report }); })
      .catch(problem => {
        if (active) setResult({ period, revision: retry, error: problem instanceof Error ? problem.message : "Could not load Reports." });
      });
    return () => { active = false; };
  }, [period, token, retry]));

  const current = result?.period === period && result.revision === retry ? result : undefined;
  return <Screen title="Reports">
    <View className="flex-row flex-wrap gap-2">
      {periods.map(({ id, label }) => <Pressable key={id} accessibilityRole="button"
        accessibilityState={{ selected: id === period }} onPress={() => setPeriod(id)}
        className={id === period ? "min-h-11 justify-center rounded-full bg-forest px-3"
          : "min-h-11 justify-center rounded-full bg-forest-soft px-3"}>
        <Text className={id === period ? "font-bold text-white" : "font-semibold text-forest-deep"}>{label}</Text>
      </Pressable>)}
    </View>
    {!current && <Text accessibilityLiveRegion="polite" className={note}>Loading nutrition report…</Text>}
    {current?.error && <Retry message={current.error} onPress={() => setRetry(value => value + 1)} />}
    {current?.report && <IntakeReport key={period} report={current.report} />}
    {token && <ReportsWeight token={token} days={current?.report?.daily ?? []} />}
  </Screen>;
}
