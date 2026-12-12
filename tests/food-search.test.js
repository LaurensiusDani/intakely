import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import AddFood from "../src/app/food-search";
import { logDiaryFood, searchFoods } from "../src/services/ApiService";

jest.mock("expo-router", () => ({
  Redirect: () => null,
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ day: "2026-12-01", meal: "lunch" }),
}));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("../src/session", () => ({
  useSession: () => ({ session: { token: "t", onboardingComplete: true, record: { id: "u1" } } }),
}));
jest.mock("../src/services/ApiService", () => ({
  searchFoods: jest.fn(),
  logDiaryFood: jest.fn(async () => ({})),
  listSavedFoods: jest.fn(async () => []),
}));

const tempeh = {
  fdcId: 172467, name: "Tempeh", referenceUnit: "g", referenceQuantity: 100,
  referenceCaloriesKcal: 192, referenceProteinG: 20.3, referenceCarbsG: 7.6, referenceFatG: 10.8,
};

beforeEach(() => {
  jest.clearAllMocks();
  searchFoods.mockResolvedValue([tempeh]);
});

async function findTempeh() {
  await render(<AddFood />);
  await fireEvent.changeText(screen.getByLabelText("Search foods"), "tempeh");
  expect(await screen.findByText("Tempeh")).toBeTruthy();
}

test("searching shows the foods the USDA search returns", async () => {
  await findTempeh();
  expect(searchFoods).toHaveBeenCalledWith("t", "tempeh");
  expect(screen.getByText("192 kcal · 20.3 g protein")).toBeTruthy();
});

test("a search with no results says so", async () => {
  searchFoods.mockResolvedValue([]);
  await render(<AddFood />);
  await fireEvent.changeText(screen.getByLabelText("Search foods"), "zzzz");
  expect(await screen.findByText("No foods found. Try another name.")).toBeTruthy();
});

test("a selected food is logged with the changed portion, then the screen closes", async () => {
  await findTempeh();
  await fireEvent.press(screen.getByRole("checkbox"));
  await fireEvent.press(screen.getByRole("tab", { name: "Cart (1)" }));
  await fireEvent.changeText(screen.getByLabelText("Portion in g for Tempeh"), "150");
  await fireEvent.press(screen.getByText("Add 1 food (288 kcal)"));
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(logDiaryFood).toHaveBeenCalledWith("t", expect.objectContaining({
    loggedOn: "2026-12-01", meal: "lunch", quantity: 150, unit: "g",
    fdcId: 172467, name: "Tempeh", referenceQuantity: 100, referenceCaloriesKcal: 192,
  }));
});

test("a portion of zero cannot be saved", async () => {
  await findTempeh();
  await fireEvent.press(screen.getByRole("checkbox"));
  await fireEvent.press(screen.getByRole("tab", { name: "Cart (1)" }));
  await fireEvent.changeText(screen.getByLabelText("Portion in g for Tempeh"), "0");
  expect(screen.getByText("Enter a valid portion within the Diary limits.")).toBeTruthy();
  await fireEvent.press(screen.getByText("Add food"));
  expect(logDiaryFood).not.toHaveBeenCalled();
});
