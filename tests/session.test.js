import { render, screen } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import { Text } from "react-native";
import AccountScreen from "../src/app/index";
import { refreshSession } from "../src/services/ApiService";
import { SessionProvider, useSession } from "../src/session";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}));
jest.mock("../src/services/ApiService", () => ({
  refreshSession: jest.fn(),
  setUnauthorizedHandler: jest.fn(),
  signIn: jest.fn(),
  signUp: jest.fn(),
}));
jest.mock("expo-router", () => ({ Redirect: ({ href }) => require("react").createElement(require("react-native").Text, null, "redirect " + href) }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));

const saved = { token: "old", onboardingComplete: true, record: { id: "u1", email: "demo@intakely.test" } };
const fresh = { ...saved, token: "new" };

function Probe() {
  const { ready, session } = useSession();
  return <Text>{!ready ? "loading" : session ? "signed in with " + session.token : "signed out"}</Text>;
}

beforeEach(() => jest.clearAllMocks());

test("a saved session is restored on launch and its token refreshed", async () => {
  SecureStore.getItemAsync.mockResolvedValue(JSON.stringify(saved));
  refreshSession.mockResolvedValue(fresh);
  await render(<SessionProvider><Probe /></SessionProvider>);
  expect(await screen.findByText("signed in with new")).toBeTruthy();
  expect(refreshSession).toHaveBeenCalledWith("old");
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("intakely.session", JSON.stringify(fresh));
});

test("the saved session is kept when the refresh fails offline", async () => {
  SecureStore.getItemAsync.mockResolvedValue(JSON.stringify(saved));
  refreshSession.mockRejectedValue(new TypeError("Network request failed"));
  await render(<SessionProvider><Probe /></SessionProvider>);
  expect(await screen.findByText("signed in with old")).toBeTruthy();
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});

test("without a saved session the app starts signed out", async () => {
  SecureStore.getItemAsync.mockResolvedValue(null);
  await render(<SessionProvider><Probe /></SessionProvider>);
  expect(await screen.findByText("signed out")).toBeTruthy();
  expect(refreshSession).not.toHaveBeenCalled();
});

test("reopening the app with a saved session skips the login screen and opens Diary", async () => {
  SecureStore.getItemAsync.mockResolvedValue(JSON.stringify(saved));
  refreshSession.mockResolvedValue(fresh);
  await render(<SessionProvider><AccountScreen /></SessionProvider>);
  expect(await screen.findByText("redirect /diary")).toBeTruthy();
  expect(screen.queryByText("Sign In")).toBeNull();
});
