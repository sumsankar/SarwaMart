import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  AuthorizationStatus,
  getInitialNotification,
  getMessaging,
  getToken,
  hasPermission,
  isDeviceRegisteredForRemoteMessages,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  registerDeviceForRemoteMessages,
  requestPermission,
  setBackgroundMessageHandler,
  type FirebaseMessagingTypes,
} from '@react-native-firebase/messaging';
import notifee, { AndroidImportance, EventType } from '@notifee/react-native';
import { APP_BUILD_NUMBER, APP_VERSION } from '../constants/appVersion';
import { navigateFromPushData } from '../navigation/navigationRef';

const NOTIF_CONSENT_KEY = '@sarwamart_notification_consent_prompted';
const NOTIF_GRANTED_KEY = '@sarwamart_notification_permission_granted';
const DEVICE_INSTALL_ID_KEY = '@sarwamart_device_install_id';
const LAST_FCM_TOKEN_KEY = '@sarwamart_last_fcm_token';

export const ANDROID_CHANNEL_TRADES = 'sarwamart_trades';
export const ANDROID_CHANNEL_URGENT = 'sarwamart_urgent';
export const ANDROID_NOTIFICATION_SMALL_ICON = 'ic_stat_sarwamart';
export const ANDROID_NOTIFICATION_LARGE_ICON = 'ic_notif_logo';

function buildApiUrl(endpoint: string, base: string): string {
  const cleanBase = base.trim().replace(/\/+$/, '');
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  let resolved = cleanBase;
  if (Platform.OS === 'android') {
    if (resolved.includes('localhost')) resolved = resolved.replace('localhost', '10.0.2.2');
    else if (resolved.includes('127.0.0.1')) resolved = resolved.replace('127.0.0.1', '10.0.2.2');
  }
  return `${resolved}${cleanEndpoint}`;
}

function generateUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = Math.floor(Math.random() * 16);
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function getOrCreateDeviceId(): Promise<string> {
  try {
    const existing = await AsyncStorage.getItem(DEVICE_INSTALL_ID_KEY);
    if (existing) return existing;
    const created = generateUuidV4();
    await AsyncStorage.setItem(DEVICE_INSTALL_ID_KEY, created);
    return created;
  } catch {
    return generateUuidV4();
  }
}

export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await notifee.createChannel({
      id: ANDROID_CHANNEL_TRADES,
      name: 'Bids, Proposals & Orders',
      description: 'Live bids, buyer proposals, listing approvals, and invoice updates.',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      vibration: true,
    });
    await notifee.createChannel({
      id: ANDROID_CHANNEL_URGENT,
      name: 'Urgent Escrow Downpayments',
      description: 'Time-sensitive 60-minute escrow payment alerts and reminders.',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      vibration: true,
    });
  } catch {
    // ignore channel setup errors
  }
}

async function displayForegroundRemoteMessage(
  remoteMessage: FirebaseMessagingTypes.RemoteMessage
): Promise<void> {
  await ensureNotificationChannels();
  const title =
    remoteMessage.notification?.title ||
    (remoteMessage.data?.title as string) ||
    'SarwaMart Alert';
  const body =
    remoteMessage.notification?.body ||
    (remoteMessage.data?.body as string) ||
    (remoteMessage.data?.message as string) ||
    '';

  const requestedChannel = String(remoteMessage.data?.channelId || '');
  const refType = String(
    remoteMessage.data?.referenceType || remoteMessage.data?.type || ''
  ).toLowerCase();
  const channelId =
    requestedChannel === ANDROID_CHANNEL_URGENT || refType.includes('downpayment')
      ? ANDROID_CHANNEL_URGENT
      : ANDROID_CHANNEL_TRADES;

  const stringData: Record<string, string> = {};
  if (remoteMessage.data) {
    for (const [k, v] of Object.entries(remoteMessage.data)) {
      if (v !== undefined && v !== null) stringData[k] = String(v);
    }
  }

  await notifee.displayNotification({
    title,
    body,
    data: stringData,
    android: {
      channelId,
      importance: AndroidImportance.HIGH,
      smallIcon: ANDROID_NOTIFICATION_SMALL_ICON,
      largeIcon: ANDROID_NOTIFICATION_LARGE_ICON,
      circularLargeIcon: true,
      pressAction: { id: 'default' },
      color: '#0A3A82',
    },
  });
}

/**
 * Call once at app entrypoint (index.js / index.ts) to handle background/quit FCM events.
 */
export function registerBackgroundPushHandlers(): void {
  try {
    const msgInstance = getMessaging();
    setBackgroundMessageHandler(msgInstance, async remoteMessage => {
      if (!remoteMessage.notification && remoteMessage.data) {
        await displayForegroundRemoteMessage(remoteMessage);
      }
    });
  } catch {
    // ignore if Firebase is not configured on this build target
  }

  try {
    notifee.onBackgroundEvent(async ({ type, detail }) => {
      if (type === EventType.PRESS && detail.notification?.data) {
        navigateFromPushData(detail.notification.data as Record<string, any>);
      }
    });
  } catch {
    // ignore
  }
}

export const notificationService = {
  async hasPromptedConsent(): Promise<boolean> {
    try {
      const val = await AsyncStorage.getItem(NOTIF_CONSENT_KEY);
      return val === 'true';
    } catch {
      return false;
    }
  },

  async markConsentPrompted(granted: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(NOTIF_CONSENT_KEY, 'true');
      await AsyncStorage.setItem(NOTIF_GRANTED_KEY, granted ? 'true' : 'false');
    } catch {
      // ignore
    }
  },

  async checkPermissionStatus(): Promise<boolean> {
    try {
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        return await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
        );
      }
      const authStatus = await hasPermission(getMessaging());
      return (
        authStatus === AuthorizationStatus.AUTHORIZED ||
        authStatus === AuthorizationStatus.PROVISIONAL
      );
    } catch {
      return false;
    }
  },

  async requestPermission(): Promise<boolean> {
    try {
      await ensureNotificationChannels();

      let granted = true;
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        const result = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          {
            title: 'SarwaMart Trade Alerts',
            message:
              'Allow notifications for live bid updates, buyer proposals, and 60-minute escrow payment reminders.',
            buttonPositive: 'Allow',
            buttonNegative: 'Not Now',
          }
        );
        granted = result === PermissionsAndroid.RESULTS.GRANTED;
      } else if (Platform.OS === 'ios') {
        const authStatus = await requestPermission(getMessaging());
        granted =
          authStatus === AuthorizationStatus.AUTHORIZED ||
          authStatus === AuthorizationStatus.PROVISIONAL;
      }

      await this.markConsentPrompted(granted);
      return granted;
    } catch {
      await this.markConsentPrompted(true);
      return false;
    }
  },

  async getFcmToken(): Promise<string | null> {
    try {
      const msgInstance = getMessaging();
      if (Platform.OS === 'ios' && !isDeviceRegisteredForRemoteMessages(msgInstance)) {
        await registerDeviceForRemoteMessages(msgInstance);
      }
      const token = await getToken(msgInstance);
      if (token) {
        await AsyncStorage.setItem(LAST_FCM_TOKEN_KEY, token);
      }
      return token || null;
    } catch (err) {
      console.warn('[notificationService] Failed to obtain FCM token:', err);
      return null;
    }
  },

  /**
   * Registers the current device's FCM token with the SarwaMart backend.
   * Sends extended metadata (deviceId, appVersion, buildNumber, language) and falls back
   * automatically to { token, platform } if the backend DTO hasn't added the new fields yet.
   */
  async registerDeviceToken(
    authToken: string | null,
    apiBaseUrl: string,
    language: string = 'en',
    tokenOverride?: string
  ): Promise<boolean> {
    if (!authToken || !apiBaseUrl) return false;
    try {
      await ensureNotificationChannels();
      const fcmToken = tokenOverride || (await this.getFcmToken());
      if (!fcmToken) return false;

      const deviceId = await getOrCreateDeviceId();
      const url = buildApiUrl('/api/v1/devices/register', apiBaseUrl);
      const headers = {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      };

      const enrichedBody = {
        token: fcmToken,
        platform: Platform.OS,
        deviceId,
        appVersion: APP_VERSION,
        buildNumber: APP_BUILD_NUMBER,
        language,
      };

      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(enrichedBody),
      });

      if (res.ok) return true;

      if (res.status === 400) {
        const fallbackRes = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ token: fcmToken, platform: Platform.OS }),
        });
        return fallbackRes.ok;
      }

      return false;
    } catch (err) {
      console.warn('[notificationService] registerDeviceToken failed:', err);
      return false;
    }
  },

  /**
   * Unregisters the FCM token right before logout so another user signing in on a shared
   * device never receives the previous user's notifications.
   */
  async unregisterDeviceToken(authToken: string | null, apiBaseUrl: string): Promise<void> {
    if (!authToken || !apiBaseUrl) return;
    try {
      const fcmToken =
        (await AsyncStorage.getItem(LAST_FCM_TOKEN_KEY)) || (await this.getFcmToken());
      if (!fcmToken) return;

      const headers = {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      };

      const postUrl = buildApiUrl('/api/v1/devices/unregister', apiBaseUrl);
      const postRes = await fetch(postUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ token: fcmToken }),
      }).catch(() => null);

      if (postRes && postRes.ok) return;

      const deleteUrl = buildApiUrl(
        `/api/v1/devices/${encodeURIComponent(fcmToken)}`,
        apiBaseUrl
      );
      await fetch(deleteUrl, { method: 'DELETE', headers }).catch(() => {});
    } catch {
      // never block logout on network failures
    }
  },

  /**
   * Initializes foreground message rendering, token refresh syncing, and push deep-link taps.
   */
  initPushListeners(options: {
    getAuthContext: () => {
      token: string | null;
      apiBaseUrl: string;
      role: 'seller' | 'buyer';
      language: string;
    };
    onNotificationReceived?: () => void;
  }): () => void {
    ensureNotificationChannels();
    const msgInstance = getMessaging();

    const unsubMessage = onMessage(msgInstance, async remoteMessage => {
      await displayForegroundRemoteMessage(remoteMessage);
      options.onNotificationReceived?.();
    });

    const unsubTokenRefresh = onTokenRefresh(msgInstance, async newToken => {
      await AsyncStorage.setItem(LAST_FCM_TOKEN_KEY, newToken).catch(() => {});
      const ctx = options.getAuthContext();
      if (ctx.token) {
        await this.registerDeviceToken(ctx.token, ctx.apiBaseUrl, ctx.language, newToken);
      }
    });

    const unsubOpened = onNotificationOpenedApp(msgInstance, remoteMessage => {
      const ctx = options.getAuthContext();
      navigateFromPushData(remoteMessage.data as Record<string, any>, ctx.role);
    });

    const unsubNotifee = notifee.onForegroundEvent(({ type, detail }) => {
      if (type === EventType.PRESS && detail.notification?.data) {
        const ctx = options.getAuthContext();
        navigateFromPushData(detail.notification.data as Record<string, any>, ctx.role);
      }
    });

    getInitialNotification(msgInstance)
      .then(initialMsg => {
        if (initialMsg?.data) {
          const ctx = options.getAuthContext();
          setTimeout(() => {
            navigateFromPushData(initialMsg.data as Record<string, any>, ctx.role);
          }, 800);
        }
      })
      .catch(() => {});

    return () => {
      unsubMessage();
      unsubTokenRefresh();
      unsubOpened();
      unsubNotifee();
    };
  },
};
