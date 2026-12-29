jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const { cleanup } = require("@testing-library/react-native");

afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.restoreAllMocks();
});
