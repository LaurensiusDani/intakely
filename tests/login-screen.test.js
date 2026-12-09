import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AccountScreen from "../src/app/index";
import { signIn, signUp } from "../src/services/ApiService";

const mockSetSession = jest.fn();

jest.mock("../src/services/ApiService", () => ({ signIn: jest.fn(), signUp: jest.fn() }));
jest.mock("../src/session", () => ({ useSession: () => ({ session: null, setSession: mockSetSession }) }));
jest.mock("expo-router", () => ({ Redirect: () => null }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));

beforeEach(() => jest.clearAllMocks());

test("sign in refuses an empty form without calling the API", async () => {
  await render(<AccountScreen />);
  await fireEvent.press(screen.getByText("Sign In"));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter your email and password.");
  expect(signIn).not.toHaveBeenCalled();
});

test("sign in trims the email and stores the returned session", async () => {
  const session = { token: "t", onboardingComplete: true };
  signIn.mockResolvedValue(session);
  await render(<AccountScreen />);
  await fireEvent.changeText(screen.getByLabelText("Email"), "  demo@intakely.test ");
  await fireEvent.changeText(screen.getByLabelText("Password"), "secret123");
  await fireEvent.press(screen.getByText("Sign In"));
  await waitFor(() => expect(mockSetSession).toHaveBeenCalledWith(session));
  expect(signIn).toHaveBeenCalledWith("demo@intakely.test", "secret123");
});

test("a failed sign in shows the server message", async () => {
  signIn.mockRejectedValue(new Error("Invalid email or password."));
  await render(<AccountScreen />);
  await fireEvent.changeText(screen.getByLabelText("Email"), "demo@intakely.test");
  await fireEvent.changeText(screen.getByLabelText("Password"), "wrong-pass");
  await fireEvent.press(screen.getByText("Sign In"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
  expect(mockSetSession).not.toHaveBeenCalled();
});

test("create account requires a name and a password of at least 8 characters", async () => {
  await render(<AccountScreen />);
  await fireEvent.press(screen.getByText("Create account"));
  await fireEvent.changeText(screen.getByLabelText("Full Name"), "Demo User");
  await fireEvent.changeText(screen.getByLabelText("Email"), "demo@intakely.test");
  await fireEvent.changeText(screen.getByLabelText("Password"), "short");
  await fireEvent.press(screen.getByText("Create Account"));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter your name, email, and a password of at least 8 characters.");
  expect(signUp).not.toHaveBeenCalled();
});

test("create account registers, then signs the new user in", async () => {
  const session = { token: "t", onboardingComplete: false };
  signUp.mockResolvedValue({});
  signIn.mockResolvedValue(session);
  await render(<AccountScreen />);
  await fireEvent.press(screen.getByText("Create account"));
  await fireEvent.changeText(screen.getByLabelText("Full Name"), " Demo User ");
  await fireEvent.changeText(screen.getByLabelText("Email"), "demo@intakely.test");
  await fireEvent.changeText(screen.getByLabelText("Password"), "secret123");
  await fireEvent.press(screen.getByText("Create Account"));
  await waitFor(() => expect(mockSetSession).toHaveBeenCalledWith(session));
  expect(signUp).toHaveBeenCalledWith({ name: "Demo User", email: "demo@intakely.test", password: "secret123" });
});
