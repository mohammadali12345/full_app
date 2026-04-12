const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

/** Tailwind pipeline for NativeWind v4 — same input as `import "../global.css"` in `app/_layout.tsx`. */
module.exports = withNativeWind(config, { input: "./global.css" });