import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import ProfileScreen from "../src/app/(tabs)/profile";
import { todayInJakarta } from "../src/diary/calendar";
import { getProfile, listProfileWeights, saveProfile } from "../src/services/ApiService";

jest.mock("expo-router", () => ({ useFocusEffect: (effect) => require("react").useEffect(effect, [effect]) }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("../src/session", () => ({
  useSession: () => ({ session: { token: "t", onboardingComplete: true, record: { id: "u1", name: "Demo" } }, setSession: jest.fn() }),
}));
jest.mock("../src/services/ApiService", () => ({
  getProfile: jest.fn(),
  listProfileWeights: jest.fn(),
  saveProfile: jest.fn(async () => ({})),
  estimateTargets: jest.fn(),
}));

const target = { effectiveOn: "2026-11-01", caloriesKcal: 2100, proteinPct: 30, carbsPct: 45, fatPct: 25,
  goal: "maintenance", waterMl: 2000, goalWeightKg: null };
const profile = { body: { age: 17, heightCm: 170, sex: "male", activity: "moderate" },
  latestWeight: { loggedOn: "2026-11-30", weightKg: 68 }, target, scheduled: [] };

beforeEach(() => {
  jest.clearAllMocks();
  getProfile.mockResolvedValue(profile);
  listProfileWeights.mockResolvedValue({ items: [{ loggedOn: "2026-11-30", weightKg: 68 }], next: null });
});

test("changing the calorie target saves it and reloads the profile", async () => {
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByText("Maintenance · 2,100 kcal · P 30% / C 45% / F 25%"));
  await fireEvent.changeText(screen.getByLabelText("Daily calories (kcal)"), "2300");
  await fireEvent.press(screen.getByText("Save"));
  await waitFor(() => expect(screen.getByRole("header", { name: "Profile" })).toBeTruthy());
  expect(saveProfile).toHaveBeenCalledWith("t", "targets", {
    effectiveOn: todayInJakarta(), goal: "maintenance", goalWeightKg: null,
    caloriesKcal: 2300, proteinPct: 30, carbsPct: 45, fatPct: 25,
  });
  expect(getProfile).toHaveBeenCalledTimes(2);
});

test("logging a weight saves it and refreshes the weight history", async () => {
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByText("68 kg", { exact: false }));
  expect(await screen.findByRole("header", { name: "Weight History" })).toBeTruthy();
  listProfileWeights.mockResolvedValue({ items: [{ loggedOn: todayInJakarta(), weightKg: 67.5 }, { loggedOn: "2026-11-30", weightKg: 68 }], next: null });
  await fireEvent.changeText(screen.getByLabelText("Weight (kg)"), "67,5");
  await fireEvent.press(screen.getByText("Save weight"));
  expect(await screen.findByText("Weight saved.")).toBeTruthy();
  expect(saveProfile).toHaveBeenCalledWith("t", "weights", { loggedOn: todayInJakarta(), weightKg: 67.5 });
  expect(await screen.findAllByText("67.5 kg")).not.toHaveLength(0);
});

test("an invalid weight is refused without calling the API", async () => {
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByText("68 kg", { exact: false }));
  await fireEvent.changeText(await screen.findByLabelText("Weight (kg)"), "abc");
  await fireEvent.press(screen.getByText("Save weight"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid weight.");
  expect(saveProfile).not.toHaveBeenCalled();
});
