import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  Animated,
  useWindowDimensions,
  Linking,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { T } from '../../constants/tokens';
import { APP_VERSION_LABEL } from '../../constants/appVersion';
import { useAppStore } from '../../store/appStore';
import { useOfflineStore } from '../../store/offlineStore';
import { telemetry } from '../../services/telemetryService';
import { useT } from '../../i18n';
import { getSellerProductTypeLabel, isSellerAqua } from '../../services/sellerService';

type Nav = NativeStackNavigationProp<RootStackParams>;

interface Props {
  open: boolean;
  onClose: () => void;
}

const SELLER_ITEMS = [
  { icon: 'home', label: 'Home', route: 'SellerTabs', params: { screen: 'Home' } },
  { icon: 'package', label: 'My Listings', route: 'SellerTabs', params: { screen: 'My Listings' } },
  { icon: 'search', label: 'Buyer Requests', route: 'SellerTabs', params: { screen: 'Requests' } },
  { icon: 'send', label: 'My Proposals', route: 'SellerTabs', params: { screen: 'Proposals' } },
  { icon: 'fish', label: 'Market (Live Listings)', route: 'ItemsForBidList', params: { readOnly: true } },
  { icon: 'invoice', label: 'Invoices', route: 'SellerTabs', params: { screen: 'Invoices' } },
  { icon: 'bell', label: 'Notifications', route: 'Notifications' },
  { icon: 'user', label: 'My Profile', route: 'Profile' },
  { icon: 'globe', label: 'Language', route: 'Language' },
];

const BUYER_ITEMS = [
  { icon: 'home', label: 'Home', route: 'BuyerTabs', params: { screen: 'Home' } },
  { icon: 'package', label: 'Market', route: 'BuyerTabs', params: { screen: 'Market' } },
  { icon: 'gavel', label: 'My Bids', route: 'BuyerTabs', params: { screen: 'My Bids' } },
  { icon: 'edit', label: 'My Requests', route: 'BuyerTabs', params: { screen: 'My Requests' } },
  { icon: 'invoice', label: 'Payments', route: 'BuyerTabs', params: { screen: 'Payments' } },
  { icon: 'bell', label: 'Notifications', route: 'Notifications' },
  { icon: 'user', label: 'My Profile', route: 'Profile' },
  { icon: 'globe', label: 'Language', route: 'Language' },
];

export const AppDrawer: React.FC<Props> = ({ open, onClose }) => {
  const t = useT();
  const nav = useNavigation<Nav>();
  const { role, user, logout } = useAppStore();
  const pendingOutboxCount = useOfflineStore(s => s.outbox.length);
  const isSeller = role === 'seller';
  const items = isSeller ? SELLER_ITEMS : BUYER_ITEMS;

  const rawName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : null);
  const userName = rawName || (isSeller ? 'Seller' : 'Buyer');

  const userPhone = user?.phoneNumber || user?.phone || user?.mobile || '';
  const userCompany = user?.companyName || user?.businessName || '';
  const accountType = user?.accountType || user?.type || 'Individual';
  const productTypeLabel = getSellerProductTypeLabel(user);
  const aqua = isSellerAqua(user);
  const branchName = user?.branchName || 'SarwaMart Branch';
  const branchPhone = user?.branchPhone || '+911800123456';

  const { width: screenW } = useWindowDimensions();
  const panelW = screenW * 0.8;
  const translateX = useRef(new Animated.Value(-panelW)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(translateX, {
        toValue: open ? 0 : -panelW,
        duration: 240,
        useNativeDriver: true,
      }),
      Animated.timing(overlayOpacity, {
        toValue: open ? 1 : 0,
        duration: 240,
        useNativeDriver: true,
      }),
    ]).start();
  }, [open, panelW, translateX, overlayOpacity]);

  const handleHelpSupport = () => {
    onClose();
    Alert.alert(
      'Help & Branch Support',
      `Assigned Branch: ${branchName}\nNeed help with listings, deals, or settlements?`,
      [
        { text: 'Close', style: 'cancel' },
        {
          text: 'Share Diagnostic Log',
          onPress: () => {
            telemetry
              .shareDiagnosticReport({ pendingOutboxCount })
              .catch(() => {});
          },
        },
        {
          text: 'Call Branch',
          onPress: () => Linking.openURL(`tel:${branchPhone}`),
        },
      ]
    );
  };

  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} activeOpacity={1} />
      </Animated.View>
      <Animated.View style={[styles.panel, { width: panelW, transform: [{ translateX }] }]}>
        <View style={styles.header}>
          <Avatar name={userName} size={60} bg="rgba(255,255,255,0.2)" />
          <Text style={styles.name} numberOfLines={1}>{userName}</Text>
          {userCompany ? (
            <Text style={styles.subDetail} numberOfLines={1}>🏢 {userCompany}</Text>
          ) : null}
          {userPhone ? (
            <Text style={styles.subDetail} numberOfLines={1}>📱 {userPhone}</Text>
          ) : null}
          <View style={styles.badges}>
            <View style={[styles.roleBadge, { backgroundColor: isSeller ? `${T.amber}30` : `${T.green}30` }]}>
              <Text style={[styles.roleBadgeText, { color: isSeller ? T.amber : T.green }]}>
                {t(isSeller ? 'Seller' : 'Buyer')}
              </Text>
            </View>
            <View style={[styles.ptBadge, { backgroundColor: aqua ? 'rgba(20,184,166,0.25)' : 'rgba(56,189,248,0.25)' }]}>
              <Text style={styles.ptBadgeText}>{t(productTypeLabel)}</Text>
            </View>
            <View style={styles.indBadge}>
              <Text style={styles.indBadgeText}>{t(accountType)}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => { onClose(); nav.navigate('Profile'); }}>
            <Text style={styles.viewProfile}>{t('View profile →')}</Text>
          </TouchableOpacity>
        </View>
        <ScrollView style={{ flex: 1 }}>
          {items.map(item => (
            <TouchableOpacity
              key={item.label}
              onPress={() => {
                onClose();
                nav.navigate(item.route as any, (item as any).params);
              }}
              style={styles.item}
            >
              <Icon name={item.icon} size={20} color={T.navy} />
              <Text style={styles.itemLabel}>{t(item.label)}</Text>
              <Icon name="chevronR" size={14} color={T.text3} />
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.item} onPress={handleHelpSupport}>
            <Icon name="help" size={20} color={T.navy} />
            <Text style={styles.itemLabel}>{t('Help & Support')}</Text>
            <Icon name="chevronR" size={14} color={T.text3} />
          </TouchableOpacity>
        </ScrollView>
        <View style={styles.footer}>
          <Text style={styles.version}>{APP_VERSION_LABEL} · SarwaMart India</Text>
          <TouchableOpacity
            onPress={async () => {
              onClose();
              await logout();
              nav.reset({ index: 0, routes: [{ name: 'PublicLanding' }] });
            }}
            style={styles.logoutBtn}
          >
            <Icon name="logout" size={16} color={T.danger} />
            <Text style={styles.logoutText}>{t('Logout')}</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: T.overlay },
  panel: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    backgroundColor: T.card,
    flexDirection: 'column',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 16,
  },
  header: { backgroundColor: T.navy, padding: 20, paddingTop: 56, gap: 6 },
  name: { fontSize: 18, fontWeight: '800', color: '#fff', marginTop: 10 },
  subDetail: { fontSize: 12, color: 'rgba(255,255,255,0.75)', fontWeight: '600' },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 2 },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  roleBadgeText: { fontSize: 11, fontWeight: '700' },
  ptBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  ptBadgeText: { fontSize: 11, fontWeight: '700', color: '#fff' },
  indBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.12)' },
  indBadgeText: { fontSize: 11, color: 'rgba(255,255,255,0.85)' },
  viewProfile: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 4, fontWeight: '600' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  itemLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: T.text1 },
  footer: { padding: 20, borderTopWidth: 1, borderTopColor: T.hairline, gap: 10 },
  version: { fontSize: 11, color: T.text3 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.danger,
  },
  logoutText: { color: T.danger, fontSize: 14, fontWeight: '700' },
});
