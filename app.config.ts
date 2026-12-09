import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant =
    process.env.APP_VARIANT ||
    process.env.EAS_BUILD_PROFILE ||
    process.env.EXPO_PUBLIC_APP_ENV ||
    "production";
  const isDev = variant === "development";

  const baseIos = config.ios ?? {};
  const baseAndroid = config.android ?? {};

  return {
    ...config,
    name: isDev ? "Her Eve Market Dev" : (config.name ?? "herevemarket"),
    slug: config.slug ?? "herevemarket",
    scheme: isDev ? "herevemarket-dev" : "herevemarket",
    ios: {
      ...baseIos,
      bundleIdentifier: isDev
        ? "com.fethiaksit.herevemarket.dev"
        : (baseIos.bundleIdentifier ?? "com.fethiaksit.herevemarket"),
      infoPlist: {
        ...(baseIos.infoPlist ?? {}),
        ITSAppUsesNonExemptEncryption: false,
        ...(isDev
          ? {
              NSLocalNetworkUsageDescription:
                "Geliştirme sunucusu ve yerel katalog API bağlantısı için yerel ağ erişimi gerekir.",
              NSAppTransportSecurity: {
                NSAllowsArbitraryLoads: true,
                NSAllowsLocalNetworking: true,
              },
            }
          : {
              NSAppTransportSecurity: {
                NSAllowsArbitraryLoads: false,
              },
            }),
      },
    },
    android: {
      ...baseAndroid,
      package: isDev
        ? "com.fethiaksit.herevemarket.dev"
        : (baseAndroid.package ?? "com.fethiaksit.herevemarket"),
    },
    extra: {
      ...(config.extra ?? {}),
      stage: isDev ? "development" : ((config.extra as Record<string, unknown>)?.stage ?? "production"),
      apiBaseUrls: {
        development: "http://192.168.111.8:18094",
        staging: "https://api.herevemarket.com/staging",
        production: "https://api.herevemarket.com",
      },
    },
  };
};
