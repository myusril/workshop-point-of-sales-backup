const transformAllow = [
  "react-native",
  "@react-native",
  "@react-native-community",
  "expo",
  "expo-.*",
  "@expo",
  "@expo-google-fonts",
  "react-navigation",
  "@react-navigation",
  "@sentry/react-native",
  "native-base",
  "react-native-svg",
  "lucide-react-native",
  "react-native-safe-area-context",
  "react-native-screens",
  "@gluestack-ui",
  "@gluestack-style",
  "react-native-web",
].join("|");

module.exports = {
  preset: "jest-expo",
  testTimeout: 15000,
  setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],
  testMatch: ["<rootDir>/src/tests/**/*.test.ts?(x)"],
  transformIgnorePatterns: [
    `/node_modules/(?!(\\.pnpm/[^/]+/node_modules/)?(${transformAllow}))`,
  ],
};
