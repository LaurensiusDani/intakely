module.exports = ({ config }) => {
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      ["expo-location", { locationWhenInUsePermission: "Allow Intakely to find nearby stops and fill in your starting point for route estimates." }],
      ...(androidGoogleMapsApiKey ? [["react-native-maps", { androidGoogleMapsApiKey }]] : []),
    ],
  };
};
