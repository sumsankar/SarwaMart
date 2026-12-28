import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ErrorBoundary } from './src/components/ui/ErrorBoundary';
import { Toast } from './src/components/ui/Toast';
import { useAppStore } from './src/store/appStore';
import { useOfflineStore } from './src/store/offlineStore';
import { useLanguageStore } from './src/stores/languageStore';
import { useI18n } from './src/constants/i18n';
import { notificationService } from './src/services/notificationService';
import { telemetry } from './src/services/telemetryService';

function GlobalToast() {
  const toast = useAppStore(s => s.toast);
  return <Toast message={toast.msg} visible={toast.visible} type={toast.type} />;
}

export default function App() {
  const initOfflineEngine = useOfflineStore(s => s.init);
  const isOnline = useOfflineStore(s => s.isOnline);
  const token = useAppStore(s => s.token);
  const user = useAppStore(s => s.user);
  const role = useAppStore(s => s.role);
  const apiBaseUrl = useAppStore(s => s.apiBaseUrl);
  const lang = useI18n(s => s.lang);

  useEffect(() => {
    useLanguageStore.getState().hydrateLanguage();
    telemetry.init();
    const unsubscribeOffline = initOfflineEngine();
    const unsubscribePush = notificationService.initPushListeners({
      getAuthContext: () => {
        const appState = useAppStore.getState();
        return {
          token: appState.token,
          apiBaseUrl: appState.apiBaseUrl,
          role: appState.role,
          language: useI18n.getState().lang || 'en',
        };
      },
      onNotificationReceived: () => {
        const appState = useAppStore.getState();
        if (appState.token) {
          appState.refreshUnreadCount();
          if (appState.role === 'buyer') {
            appState.refreshDueDownpaymentsCount();
          }
        }
      },
    });

    return () => {
      if (typeof unsubscribeOffline === 'function') unsubscribeOffline();
      if (typeof unsubscribePush === 'function') unsubscribePush();
    };
  }, [initOfflineEngine]);

  // Sync sanitized user/device context to Crashlytics & Analytics
  useEffect(() => {
    telemetry.setUserContext({
      userId: token ? String(user?.id || user?.userId || '') || null : null,
      role: token ? role : 'guest',
      accountType: user?.accountType || user?.type || null,
      productType:
        user?.productTypeName ||
        (typeof user?.productType === 'string' ? user.productType : null),
      branchName: user?.branchName || user?.branch?.name || null,
      language: lang || 'en',
      isOnline,
    });
  }, [token, user, role, lang, isOnline]);

  // Register/refresh FCM device token on login, startup (authenticated), and language switch
  useEffect(() => {
    if (!token) return;
    notificationService.registerDeviceToken(token, apiBaseUrl, lang || 'en');
  }, [token, apiBaseUrl, lang]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ErrorBoundary>
          <RootNavigator />
        </ErrorBoundary>
        <GlobalToast />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
