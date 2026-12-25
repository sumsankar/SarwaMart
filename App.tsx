import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootNavigator } from './src/navigation/RootNavigator';
import { Toast } from './src/components/ui/Toast';
import { useAppStore } from './src/store/appStore';
import { useOfflineStore } from './src/store/offlineStore';
import { useI18n } from './src/constants/i18n';
import { notificationService } from './src/services/notificationService';

function GlobalToast() {
  const toast = useAppStore(s => s.toast);
  return <Toast message={toast.msg} visible={toast.visible} type={toast.type} />;
}

export default function App() {
  const initOfflineEngine = useOfflineStore(s => s.init);
  const token = useAppStore(s => s.token);
  const apiBaseUrl = useAppStore(s => s.apiBaseUrl);
  const lang = useI18n(s => s.lang);

  useEffect(() => {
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

  // Register/refresh FCM device token on login, startup (authenticated), and language switch
  useEffect(() => {
    if (!token) return;
    notificationService.registerDeviceToken(token, apiBaseUrl, lang || 'en');
  }, [token, apiBaseUrl, lang]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <RootNavigator />
        <GlobalToast />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
