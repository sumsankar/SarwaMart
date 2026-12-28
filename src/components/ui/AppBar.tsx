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
import { useOfflineStore } from '../../store/offlineStore';
import { useI18n, LangKey } from '../../constants/i18n';
import { useT } from '../../i18n';
import { AppDrawer } from './AppDrawer';
import { SyncQueueModal } from './SyncQueueModal';

type Nav = NativeStackNavigationProp<RootStackParams>;

interface AppBarProps {
  showCreateListing?: boolean;
  showPostRequirement?: boolean;
}

const LANG_ORDER: LangKey[] = ['en', 'te', 'hi'];
const LANG_SHORT: Record<LangKey, string> = { en: 'EN', te: 'తె', hi: 'हि' };

export const AppBar: React.FC<AppBarProps> = ({
  showCreateListing = false,
  showPostRequirement = false,
}) => {
  const nav = useNavigation<Nav>();
  const { role, user, unreadNotificationCount, refreshUnreadCount, refreshDueDownpaymentsCount } =
    useAppStore();
  const { isOnline, syncing, outbox, activeUserKey } = useOfflineStore();
  const { lang, setLang } = useI18n();
  const t = useT();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  useEffect(() => {
    if (isOnline) {
      refreshUnreadCount();
      if (role === 'buyer') {
        refreshDueDownpaymentsCount();
      }
    }
  }, [refreshUnreadCount, refreshDueDownpaymentsCount, role, isOnline]);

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

  const cycleLanguage = () => {
    const idx = LANG_ORDER.indexOf(lang);
    const next = LANG_ORDER[(idx + 1) % LANG_ORDER.length];
    setLang(next);
  };

  const userOutbox = activeUserKey
    ? outbox.filter(item => item.ownerUserId === activeUserKey)
    : [];
  const pendingCount = userOutbox.length;

  return (
    <>
      <SafeAreaView edges={['top']} style={styles.safe}>
        <View style={styles.bar}>
          <View style={styles.left}>
            <TouchableOpacity onPress={() => setDrawerOpen(true)} hitSlop={10} style={styles.menuBtn}>
              <Icon name="menu" size={22} color={T.navy} />
            </TouchableOpacity>
            <Logo width={132} dark />
          </View>

          <View style={styles.right}>
            {/* Subtle Offline-First Sync Pill */}
            <TouchableOpacity
              onPress={() => setSyncModalOpen(true)}
              style={[
                styles.syncPill,
                !isOnline
                  ? styles.syncPillOffline
                  : syncing
                  ? styles.syncPillSyncing
                  : styles.syncPillOnline,
              ]}
              activeOpacity={0.8}
              hitSlop={6}
            >
              <View
                style={[
                  styles.syncDot,
                  {
                    backgroundColor: !isOnline
                      ? T.amber
                      : syncing
                      ? T.navyAccent
                      : T.green,
                  },
                ]}
              />
              <Text
                style={[
                  styles.syncText,
                  {
                    color: !isOnline
                      ? '#92400E'
                      : syncing
                      ? T.navy
                      : '#065F46',
                  },
                ]}
              >
                {syncing
                  ? t('Sync')
                  : !isOnline
                  ? pendingCount > 0
                    ? `${t('Offline')} · ${pendingCount}`
                    : t('Offline')
                  : pendingCount > 0
                  ? `${pendingCount}`
                  : t('Live')}
              </Text>
            </TouchableOpacity>

            {/* Quick EN / తెలుగు / हिन्दी Toggle */}
            <TouchableOpacity
              onPress={cycleLanguage}
              style={styles.langPill}
              activeOpacity={0.8}
              hitSlop={6}
            >
              <Text style={styles.langText}>{LANG_SHORT[lang] || 'EN'}</Text>
            </TouchableOpacity>

            {showCreateListing && role === 'seller' && (
              <TouchableOpacity
                onPress={() => nav.navigate('CreateItem', { mode: 'create' })}
                style={styles.createBtn}
                activeOpacity={0.85}
                hitSlop={4}
              >
                <Icon name="plus" size={15} color="#fff" />
              </TouchableOpacity>
            )}
            {(showPostRequirement || showCreateListing) && role === 'buyer' && (
              <TouchableOpacity
                onPress={() => nav.navigate('CreateRequest', { mode: 'create' })}
                style={styles.createBtn}
                activeOpacity={0.85}
                hitSlop={4}
              >
                <Icon name="plus" size={15} color="#fff" />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => nav.navigate('Notifications')}
              style={styles.bellWrap}
              hitSlop={8}
            >
              <Icon name="bell" size={20} color={T.navy} />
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

        {!isOnline || syncing || pendingCount > 0 ? (
          <TouchableOpacity
            onPress={() => setSyncModalOpen(true)}
            activeOpacity={0.85}
            style={[
              styles.offlineBanner,
              syncing ? styles.offlineBannerSyncing : styles.offlineBannerOffline,
            ]}
          >
            <Icon
              name={syncing ? 'refresh' : 'alert'}
              size={13}
              color={syncing ? '#FFFFFF' : '#92400E'}
            />
            <Text
              style={[
                styles.offlineBannerText,
                { color: syncing ? '#FFFFFF' : '#92400E' },
              ]}
              numberOfLines={1}
            >
              {syncing
                ? t('Syncing offline records to SarwaMart…')
                : !isOnline
                ? pendingCount > 0
                  ? `${t('Offline')} · ${pendingCount}`
                  : t('Offline mode · Viewing cached trade data')
                : `${pendingCount} ${t('Pending')}`}
            </Text>
            <Icon
              name="chevronR"
              size={14}
              color={syncing ? '#FFFFFF' : '#92400E'}
            />
          </TouchableOpacity>
        ) : null}
      </SafeAreaView>

      <AppDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <SyncQueueModal visible={syncModalOpen} onClose={() => setSyncModalOpen(false)} />
    </>
  );
};

const styles = StyleSheet.create({
  safe: { backgroundColor: T.card, borderBottomWidth: 1, borderBottomColor: T.cardBorder },
  bar: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuBtn: { padding: 2 },
  right: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  syncPillOnline: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  syncPillOffline: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  syncPillSyncing: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
  syncDot: { width: 6, height: 6, borderRadius: 3 },
  syncText: { fontSize: 10.5, fontWeight: '800' },
  langPill: {
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langText: { fontSize: 11, fontWeight: '800', color: T.navy },
  createBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: T.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  offlineBannerOffline: {
    backgroundColor: '#FEF3C7',
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
  },
  offlineBannerSyncing: { backgroundColor: T.navy },
  offlineBannerText: { flex: 1, fontSize: 11.5, fontWeight: '700' },
});
