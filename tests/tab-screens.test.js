import { render, screen } from "@testing-library/react-native";
import TabsLayout from "../src/app/(tabs)/_layout";
import DiaryScreen from "../src/app/(tabs)/diary";
import ExploreScreen from "../src/app/(tabs)/explore";
import ProfileScreen from "../src/app/(tabs)/profile";
import ReportsScreen from "../src/app/(tabs)/reports";

jest.mock("expo-router/native-tabs", () => {
  const { Text } = require("react-native");
  const NativeTabs = ({ children }) => children;
  const Trigger = ({ children }) => children;
  Trigger.Label = ({ children }) => <Text>{children}</Text>;
  Trigger.Icon = () => null;
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect) => require("react").useEffect(effect, [effect]),
}));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("../src/session", () => ({
  useSession: () => ({ session: { token: "t", onboardingComplete: true, record: { id: "u1", name: "Demo" } }, setSession: jest.fn() }),
}));
jest.mock("../src/services/ApiService", () => ({
  listDiaryMonth: jest.fn(async () => []),
  getDiaryTarget: jest.fn(async () => null),
  getDiaryMonthTargets: jest.fn(async () => []),
  listWaterEntries: jest.fn(async () => []),
  getReport: jest.fn(() => new Promise(() => {})),
  getProfile: jest.fn(async () => ({ body: null, latestWeight: null, target: null, scheduled: [] })),
  listProfileWeights: jest.fn(async () => ({ items: [], next: null })),
  estimateTargets: jest.fn(),
  saveProfile: jest.fn(),
}));

test("the tab bar has Diary, Reports, Explore, and Profile", async () => {
  await render(<TabsLayout />);
  for (const label of ["Diary", "Reports", "Explore", "Profile"]) {
    expect(screen.getByText(label)).toBeTruthy();
  }
});

test.each([
  ["Diary", DiaryScreen, "Add Food"],
  ["Reports", ReportsScreen, "This Week"],
  ["Explore", ExploreScreen, "Nearby"],
  ["Profile", ProfileScreen, "Sign Out"],
])("the %s tab renders its screen", async (title, Tab, content) => {
  await render(<Tab />);
  expect(await screen.findByRole("header", { name: title })).toBeTruthy();
  expect(await screen.findByText(content, { exact: false })).toBeTruthy();
});
