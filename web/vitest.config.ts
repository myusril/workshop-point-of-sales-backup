import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

const commonTest = {
  globals: true,
  setupFiles: ["./src/tests/setup.ts"],
  testTimeout: 20000,
  hookTimeout: 20000,
  css: false,
  isolate: false,
};

export default defineConfig({
  plugins: [react()],
  test: {
    ...commonTest,
    projects: [
      {
        extends: true,
        test: {
          ...commonTest,
          name: "node",
          environment: "node",
          include: ["src/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          ...commonTest,
          name: "jsdom",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
        },
      },
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
