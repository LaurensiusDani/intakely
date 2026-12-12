import { fireEvent, render, screen } from "@testing-library/react-native";
import { WaterTracker } from "../src/components/WaterTracker";
import { createWaterEntry, listWaterEntries, updateWaterEntry } from "../src/services/ApiService";

jest.mock("../src/services/ApiService", () => ({
  listWaterEntries: jest.fn(),
  createWaterEntry: jest.fn(async (token, entry) => ({ id: entry.id, amountMl: entry.amountMl })),
  updateWaterEntry: jest.fn(async (token, id, amountMl) => ({ id, amountMl })),
  deleteWaterEntry: jest.fn(),
}));

const props = { day: "2026-12-01", token: "t", owner: "u1", targetMl: 2000 };

beforeEach(() => {
  jest.clearAllMocks();
  listWaterEntries.mockResolvedValue([{ id: "w1", amountMl: 500 }]);
});

test("adding water saves it and raises the day's total", async () => {
  await render(<WaterTracker {...props} />);
  expect(await screen.findByText("500 / 2,000 ml")).toBeTruthy();
  await fireEvent.press(screen.getByText("+250 ml"));
  expect(await screen.findByText("750 / 2,000 ml")).toBeTruthy();
  expect(screen.getByText("1,250 ml left")).toBeTruthy();
  expect(listWaterEntries).toHaveBeenCalledWith("t", "2026-12-01");
  expect(createWaterEntry).toHaveBeenCalledWith("t", expect.objectContaining({ amountMl: 250, owner: "u1", loggedOn: "2026-12-01" }));
});

test("editing a water entry updates the total", async () => {
  await render(<WaterTracker {...props} />);
  await fireEvent.press(await screen.findByText("View entries"));
  await fireEvent.press(screen.getByLabelText("Edit water entry of 500 milliliters"));
  await fireEvent.changeText(screen.getByLabelText("Water amount in milliliters"), "300");
  await fireEvent.press(screen.getByText("Save changes"));
  expect(await screen.findByText("300 / 2,000 ml")).toBeTruthy();
  expect(updateWaterEntry).toHaveBeenCalledWith("t", "w1", 300);
});

test("an invalid custom amount is refused without calling the API", async () => {
  await render(<WaterTracker {...props} />);
  await fireEvent.press(await screen.findByText("Add custom"));
  await fireEvent.changeText(screen.getByLabelText("Water amount in milliliters"), "0");
  await fireEvent.press(screen.getByText("Add water"));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a whole amount from 1 to 10,000 ml.");
  expect(createWaterEntry).not.toHaveBeenCalled();
});
