module.exports = ({ config }) => {
  const rawAppEnv = (
    process.env.EXPO_PUBLIC_APP_ENV ||
    process.env.APP_VARIANT ||
    config.extra?.stage ||
    "development"
  ).trim();

  const appEnv =
    rawAppEnv === "production"
      ? "production"
      : rawAppEnv === "staging"
      ? "staging"
      : "development";

  const isProd = appEnv === "production";
  const isStaging = appEnv === "staging";

  const baseBundleId = "com.fethiaksit.herevemarket";
  const appIdentifier = isProd
    ? baseBundleId
    : isStaging
    ? `${baseBundleId}.staging`
    : `${baseBundleId}.dev`;

  const displayName = isProd
    ? config.name
    : isStaging
    ? `${config.name} (Staging)`
    : `${config.name} (Dev)`;

  const iosGoogleMapsApiKey = (
    process.env.GOOGLE_MAPS_IOS_API_KEY ||
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY ||
    ""
  ).trim();

  const androidGoogleMapsApiKey = (
    process.env.GOOGLE_MAPS_ANDROID_API_KEY ||
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY ||
    ""
  ).trim();

  const existingPlugins = Array.isArray(config.plugins) ? config.plugins : [];
  const filteredPlugins = existingPlugins.filter((entry) => {
    const name = Array.isArray(entry) ? entry[0] : entry;
    return name !== "expo-location" && name !== "react-native-maps";
  });

  const mapsPluginConfig = {};
  if (iosGoogleMapsApiKey) {
    mapsPluginConfig.iosGoogleMapsApiKey = iosGoogleMapsApiKey;
  }
  if (androidGoogleMapsApiKey) {
    mapsPluginConfig.androidGoogleMapsApiKey = androidGoogleMapsApiKey;
  }

  const plugins = [
    ...filteredPlugins,
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "Teslimat adresinizi haritada işaretlemek ve otomatik doldurmak için konumunuza yalnızca adres seçimi sırasında erişilir.",
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
      },
    ],
    ...(Object.keys(mapsPluginConfig).length > 0
      ? [["react-native-maps", mapsPluginConfig]]
      : ["react-native-maps"]),
  ];

  return {
    ...config,
    name: config.name,
    plugins,
    ios: {
      ...config.ios,
      bundleIdentifier: appIdentifier,
      infoPlist: {
        ...config.ios?.infoPlist,
        CFBundleDisplayName: displayName,
        NSLocationWhenInUseUsageDescription:
          "Teslimat adresinizi haritada işaretlemek ve otomatik doldurmak için konumunuza yalnızca adres seçimi sırasında erişilir.",
      },
    },
    android: {
      ...config.android,
      package: appIdentifier,
      ...(androidGoogleMapsApiKey
        ? {
            config: {
              ...config.android?.config,
              googleMaps: {
                apiKey: androidGoogleMapsApiKey,
              },
            },
          }
        : {}),
    },
    extra: {
      ...config.extra,
      stage: appEnv,
      googleMapsIosConfigured: Boolean(iosGoogleMapsApiKey),
      googleMapsAndroidConfigured: Boolean(androidGoogleMapsApiKey),
      apiBaseUrls: {
        development: "http://10.0.2.2:8080",
        staging: "https://api.herevemarket.com/staging",
        production: "https://api.herevemarket.com",
      },
    },
  };
};
