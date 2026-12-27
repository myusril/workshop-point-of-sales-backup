const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["node_modules/**", ".expo/**", "dist/**", "coverage/**", "babel.config.js", "eslint.config.js", "jest.config.js", "jest.setup.js"],
  },
]);
