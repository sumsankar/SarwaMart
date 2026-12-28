import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Icon } from './Icon';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';
import { useT } from '../../i18n';

type Nav = NativeStackNavigationProp<RootStackParams>;

interface Props {
  activeTab?: string;
}

const BUYER_TABS = [
  { name: 'Home', icon: 'home' },
  { name: 'Market', icon: 'package' },
  { name: 'My Bids', icon: 'gavel' },
  { name: 'My Requests', icon: 'edit' },
  { name: 'Payments', icon: 'invoice' },
] as const;

const SELLER_TABS = [
  { name: 'Home', icon: 'home' },
  { name: 'My Listings', icon: 'package' },
  { name: 'Requests', icon: 'search' },
  { name: 'Proposals', icon: 'send' },
  { name: 'Invoices', icon: 'invoice' },
] as const;

export const RoleBottomBar: React.FC<Props> = ({ activeTab }) => {
  const t = useT();
  const nav = useNavigation<Nav>();
  const role = useAppStore(s => s.role);
  const token = useAppStore(s => s.token);
  const dueDownpaymentsCount = useAppStore(s => s.dueDownpaymentsCount);

  if (!token) return null;

  const isBuyer = role === 'buyer';
  const tabs = isBuyer ? BUYER_TABS : SELLER_TABS;

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeWrap}>
      <View style={styles.bar}>
        {tabs.map(tab => {
          const active = activeTab === tab.name;
          const color = active ? T.navy : T.text3;
          const showBadge = isBuyer && tab.name === 'Payments' && dueDownpaymentsCount > 0;
          return (
            <TouchableOpacity
              key={tab.name}
              style={styles.tabBtn}
              activeOpacity={0.78}
              onPress={() =>
                nav.navigate(isBuyer ? 'BuyerTabs' : 'SellerTabs', {
                  screen: tab.name,
                })
              }
            >
              <View style={styles.iconWrap}>
                <Icon name={tab.icon} size={21} color={color} />
                {showBadge ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {dueDownpaymentsCount > 9 ? '9+' : dueDownpaymentsCount}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.label, { color }]} numberOfLines={1}>
                {t(tab.name)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeWrap: {
    backgroundColor: T.card,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
  },
  bar: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: T.card,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 6,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -11,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: T.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
});
