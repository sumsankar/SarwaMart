import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';

const NOTIF_CONSENT_KEY = '@sarwamart_notification_consent_prompted';
const NOTIF_GRANTED_KEY = '@sarwamart_notification_permission_granted';

export const notificationService = {
  /**
   * Check whether the user has already been prompted for notification consent.
   */
  async hasPromptedConsent(): Promise<boolean> {
    try {
      const val = await AsyncStorage.getItem(NOTIF_CONSENT_KEY);
      return val === 'true';
    } catch {
      return false;
    }
  },

  /**
   * Mark that consent prompt was shown to user.
   */
  async markConsentPrompted(granted: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(NOTIF_CONSENT_KEY, 'true');
      await AsyncStorage.setItem(NOTIF_GRANTED_KEY, granted ? 'true' : 'false');
    } catch {
      // Suppress storage errors
    }
  },

  /**
   * Check existing notification permission status on bare React Native.
   */
  async checkPermissionStatus(): Promise<boolean> {
    try {
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        return await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
        );
      }
      const saved = await AsyncStorage.getItem(NOTIF_GRANTED_KEY);
      return saved === 'true';
    } catch {
      return false;
    }
  },

  /**
   * Request native OS notification permission cleanly without Expo dependencies.
   */
  async requestPermission(): Promise<boolean> {
    try {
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
        const granted = result === PermissionsAndroid.RESULTS.GRANTED;
        await this.markConsentPrompted(granted);
        return granted;
      }

      await this.markConsentPrompted(true);
      return true;
    } catch {
      await this.markConsentPrompted(true);
      return true;
    }
  },
};
