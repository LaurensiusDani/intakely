import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert } from "react-native";
import DiaryEntryScreen from "../src/app/diary-entry/[id]";
import { deleteDiaryEntry, getDiaryEntry, updateDiaryServing } from "../src/services/ApiService";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
  useLocalSearchParams: () => ({ id: "entry1" }),
}));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("../src/session", () => ({
  useSession: () => ({ session: { token: "t", onboardingComplete: true, record: { id: "u1" } } }),
}));
jest.mock("../src/services/ApiService", () => ({
  getDiaryEntry: jest.fn(),
  updateDiaryServing: jest.fn(async () => ({})),
  deleteDiaryEntry: jest.fn(async () => null),
}));

const entry = {
  id: "entry1", loggedOn: "2026-12-01", meal: "lunch", name: "Tempeh", quantity: 100, unit: "g",
  caloriesKcal: 192, referenceQuantity: 100, referenceCaloriesKcal: 192, referenceUnit: "g",
  referenceProteinG: 20, referenceCarbsG: 8, referenceFatG: 11,
};

beforeEach(() => {
  jest.clearAllMocks();
  getDiaryEntry.mockResolvedValue(entry);
});

test("changing the amount updates the calories and saves the new serving", async () => {
  await render(<DiaryEntryScreen />);
  expect(await screen.findByText("192 kcal")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Amount in g"), "150");
  expect(screen.getByText("288 kcal")).toBeTruthy();
  await fireEvent.press(screen.getByText("Save amount"));
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(updateDiaryServing).toHaveBeenCalledWith("t", "entry1", 150, "g");
});

test("deleting asks for confirmation, removes the entry, and closes", async () => {
  jest.spyOn(Alert, "alert").mockImplementation((title, message, buttons) => buttons[1].onPress());
  await render(<DiaryEntryScreen />);
  await fireEvent.press(await screen.findByText("Delete from Lunch"));
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(Alert.alert).toHaveBeenCalledWith("Delete food?", "Remove Tempeh from Lunch?", expect.any(Array));
  expect(deleteDiaryEntry).toHaveBeenCalledWith("t", "entry1");
});

test("a failed save keeps the screen open and shows the error", async () => {
  updateDiaryServing.mockRejectedValue(new Error("The service is unavailable. Try again."));
  await render(<DiaryEntryScreen />);
  await fireEvent.press(await screen.findByText("Save amount"));
  expect(await screen.findByRole("alert")).toHaveTextContent("The service is unavailable. Try again.");
  expect(router.back).not.toHaveBeenCalled();
});
