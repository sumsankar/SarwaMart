import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootNavigator } from './src/navigation/RootNavigator';
import { Toast } from './src/components/ui/Toast';
import { useAppStore } from './src/store/appStore';

function GlobalToast() {
  const toast = useAppStore(s => s.toast);
  return <Toast message={toast.msg} visible={toast.visible} type={toast.type} />;
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <RootNavigator />
        <GlobalToast />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
