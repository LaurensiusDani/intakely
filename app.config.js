module.exports = ({ config }) => {
  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      ["expo-location", { locationWhenInUsePermission: "Allow Intakely to find nearby stops and fill in your starting point for route estimates." }],
    ],
  };
};
