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

  const existingPlugins = Array.isArray(config.plugins) ? config.plugins : [];
  const filteredPlugins = existingPlugins.filter((entry) => {
    const name = Array.isArray(entry) ? entry[0] : entry;
    return (
      name !== "expo-location" &&
      name !== "react-native-maps" &&
      name !== "expo-notifications"
    );
  });

  const enableIosPushCapability =
    isProd || process.env.ENABLE_IOS_PUSH_CAPABILITY === "true";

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
    ...(enableIosPushCapability
      ? [
          [
            "expo-notifications",
            {
              icon: "./assets/icon.png",
              color: "#14532D",
            },
          ],
        ]
      : []),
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
    },
    extra: {
      ...config.extra,
      stage: appEnv,
      apiBaseUrls: {
        development: "http://10.0.2.2:8080",
        staging: "https://api.herevemarket.com/staging",
        production: "https://api.herevemarket.com",
      },
    },
  };
};
