import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AppBar } from '../../components/ui/AppBar';
import { Header } from '../../components/ui/Header';
import { PlaceBidModal } from '../../components/ui/PlaceBidModal';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';

export const PlaceBidScreen: React.FC = () => {
  const nav = useNavigation<any>();
  const { selectedItem: item } = useAppStore();

  return (
    <View style={styles.container}>
      <AppBar />
      <Header noSafeArea title="Place a Bid" onBack={() => nav.goBack()} />
      <PlaceBidModal
        visible={true}
        item={item}
        onClose={() => nav.goBack()}
        onSuccess={() => nav.goBack()}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: T.bg,
  },
});
