import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootNavigator } from './src/navigation/RootNavigator';
import { Toast } from './src/components/ui/Toast';
import { useAppStore } from './src/store/appStore';
import { useOfflineStore } from './src/store/offlineStore';

function GlobalToast() {
  const toast = useAppStore(s => s.toast);
  return <Toast message={toast.msg} visible={toast.visible} type={toast.type} />;
}

export default function App() {
  const initOfflineEngine = useOfflineStore(s => s.init);

  useEffect(() => {
    const unsubscribe = initOfflineEngine();
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [initOfflineEngine]);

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
