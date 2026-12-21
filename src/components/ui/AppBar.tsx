import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Logo } from './Logo';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';
import { AppDrawer } from './AppDrawer';

type Nav = NativeStackNavigationProp<RootStackParams>;

interface AppBarProps {
  showCreateListing?: boolean;
  showPostRequirement?: boolean;
}

export const AppBar: React.FC<AppBarProps> = ({
  showCreateListing = false,
  showPostRequirement = false,
}) => {
  const nav = useNavigation<Nav>();
  const { role, user, unreadNotificationCount, refreshUnreadCount, refreshDueDownpaymentsCount } = useAppStore();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    refreshUnreadCount();
    if (role === 'buyer') {
      refreshDueDownpaymentsCount();
    }
  }, [refreshUnreadCount, refreshDueDownpaymentsCount, role]);

  const rawName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : null);
  const userName = rawName || (role === 'seller' ? 'Seller' : 'Buyer');
  const badgeText =
    unreadNotificationCount > 9
      ? '9+'
      : unreadNotificationCount > 0
      ? String(unreadNotificationCount)
      : null;

  return (
    <>
      <SafeAreaView edges={['top']} style={styles.safe}>
        <View style={styles.bar}>
          <TouchableOpacity onPress={() => setDrawerOpen(true)} hitSlop={8}>
            <Icon name="menu" size={22} color={T.navy} />
          </TouchableOpacity>
          <Logo width={104} dark />
          <View style={styles.right}>
            {showCreateListing && role === 'seller' && (
              <TouchableOpacity
                onPress={() => nav.navigate('CreateItem', { mode: 'create' })}
                style={styles.createBtn}
                activeOpacity={0.85}
              >
                <Icon name="plus" size={13} color="#fff" />
                <Text style={styles.createBtnText}>Create Listing</Text>
              </TouchableOpacity>
            )}
            {(showPostRequirement || showCreateListing) && role === 'buyer' && (
              <TouchableOpacity
                onPress={() => nav.navigate('CreateRequest', { mode: 'create' })}
                style={styles.createBtn}
                activeOpacity={0.85}
              >
                <Icon name="plus" size={13} color="#fff" />
                <Text style={styles.createBtnText}>Post requirement</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => nav.navigate('Notifications')}
              style={styles.bellWrap}
              hitSlop={8}
            >
              <Icon name="bell" size={22} color={T.navy} />
              {badgeText ? (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{badgeText}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => nav.navigate('Profile')} hitSlop={4}>
              <Avatar name={userName} size={32} bg={T.navy} />
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
      <AppDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
};

const styles = StyleSheet.create({
  safe: { backgroundColor: T.card, borderBottomWidth: 1, borderBottomColor: T.hairline },
  bar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  right: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: T.amber,
  },
  createBtnText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  bellWrap: { position: 'relative', padding: 2 },
  notifBadge: {
    position: 'absolute',
    top: -3,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: T.amber,
    borderWidth: 1.5,
    borderColor: T.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadgeText: { fontSize: 9, fontWeight: '900', color: '#fff' },
});
