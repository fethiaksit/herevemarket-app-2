import { Platform } from "react-native";
import Constants from "expo-constants";
import { registerCustomerPushToken } from "../api/marketing";

export type CustomerPushRegistrationResult = {
  nativeModuleAvailable: boolean;
  permissionGranted: boolean;
  expoPushToken: string | null;
  statusNote: string;
};

function hasLinkedExpoNotificationsNativeModule(): boolean {
  try {
    const expoModules = (globalThis as Record<string, unknown>)?.expo as
      | { modules?: Record<string, unknown> }
      | undefined;
    return Boolean(
      expoModules?.modules?.ExpoNotificationPermissionsModule ||
        expoModules?.modules?.ExpoPushTokenManager
    );
  } catch {
    return false;
  }
}

/**
 * Safely registers Expo Notifications for the customer app when native modules are linked,
 * while degrading gracefully under Fast Refresh on pre-existing dev client builds without crashing.
 */
export async function syncCustomerPushRegistration(
  accessToken?: string | null
): Promise<CustomerPushRegistrationResult> {
  if (!hasLinkedExpoNotificationsNativeModule()) {
    return {
      nativeModuleAvailable: false,
      permissionGranted: false,
      expoPushToken: null,
      statusNote:
        "Mevcut geliştirme istemcisinde native bildirim modülü derlenmemiş (Fast Refresh modu). Uygulama içi bildirimler ve izin tercihleri aktiftir.",
    };
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Notifications = require("expo-notifications") as typeof import("expo-notifications");

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("orders", {
        name: "Sipariş Bildirimleri",
        importance: Notifications.AndroidImportance.HIGH,
      });
      await Notifications.setNotificationChannelAsync("marketing", {
        name: "Kampanya ve Fırsatlar",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== "granted") {
      const asked = await Notifications.requestPermissionsAsync();
      finalStatus = asked.status;
    }

    if (finalStatus !== "granted") {
      return {
        nativeModuleAvailable: true,
        permissionGranted: false,
        expoPushToken: null,
        statusNote: "Cihaz bildirim izni verilmedi.",
      };
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ||
      Constants?.easConfig?.projectId;

    if (!projectId) {
      return {
        nativeModuleAvailable: true,
        permissionGranted: true,
        expoPushToken: null,
        statusNote:
          "Yerel bildirim izni açık; uzak APNs/FCM push teslimatı için EAS projectId ve APNs/FCM anahtarları yapılandırılmalıdır.",
      };
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    const pushToken = tokenData?.data || null;
    if (pushToken && accessToken) {
      await registerCustomerPushToken(pushToken, Platform.OS, accessToken);
    }

    return {
      nativeModuleAvailable: true,
      permissionGranted: true,
      expoPushToken: pushToken,
      statusNote: pushToken
        ? "Expo Push token kaydedildi."
        : "Uzak push token alınamadı.",
    };
  } catch {
    return {
      nativeModuleAvailable: true,
      permissionGranted: false,
      expoPushToken: null,
      statusNote:
        "Uzak APNs/FCM push servisi bu geliştirme ortamında yapılandırılmamış; uygulama içi bildirim kutusu aktiftir.",
    };
  }
}
