const { defineConfig } = require("eslint/config");
const expo = require("eslint-config-expo/flat");
module.exports = defineConfig([
  expo,
  { ignores: ["dist/*", ".expo/*"] },
  // Shared values are mutated by design.
  { rules: { "react-hooks/immutability": "off", "react/no-unescaped-entities": "off" } },
]);
