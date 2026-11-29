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

  return {
    ...config,
    name: config.name,
    ios: {
      ...config.ios,
      bundleIdentifier: appIdentifier,
      infoPlist: {
        ...config.ios?.infoPlist,
        CFBundleDisplayName: displayName,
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
