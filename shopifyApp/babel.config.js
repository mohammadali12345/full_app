module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ["babel-preset-expo", { jsxImportSource: "nativewind" }],
      // Preset (not a flat plugin): expands to JSX importSource + Tailwind compile pipeline
      "nativewind/babel",
    ],
    plugins: [
      // Must be last — https://docs.swmansion.com/react-native-reanimated/docs/fundamentals/installation/#babel-plugin
      "react-native-reanimated/plugin",
    ],
  };
};