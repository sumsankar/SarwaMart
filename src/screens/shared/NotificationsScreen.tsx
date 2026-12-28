import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { Icon } from '../../components/ui/Icon';
import { NotificationListSkeleton } from '../../components/ui/Skeleton';
import { RoleBottomBar } from '../../components/ui/RoleBottomBar';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useAppStore } from '../../store/appStore';
import {
  fetchUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/sellerService';

type Nav = NativeStackNavigationProp<RootStackParams>;

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  referenceType?: string;
  referenceId?: string;
  createdAt: string;
  group: 'Today' | 'Yesterday' | 'Earlier';
  timeDisplay: string;
  icon: string;
  color: string;
}

function classifyNotificationStyle(refType?: string, title?: string): { icon: string; color: string } {
  const r = String(refType || '').toLowerCase();
  const t = String(title || '').toLowerCase();
  if (r.includes('bid') || t.includes('bid')) return { icon: 'gavel', color: T.amber };
  if (r.includes('proposal') || t.includes('proposal') || t.includes('counter')) {
    return { icon: 'msgCircle', color: T.navy };
  }
  if (r.includes('invoice') || t.includes('invoice') || t.includes('settle')) {
    return { icon: 'receipt', color: T.green };
  }
  if (r.includes('listing') || t.includes('approv')) {
    return { icon: 'checkCircle', color: T.green };
  }
  if (t.includes('reject') || t.includes('disput') || t.includes('expire')) {
    return { icon: 'alert', color: T.danger };
  }
  return { icon: 'bell', color: T.navy };
}

function computeGroupAndTime(createdAtRaw?: string): {
  group: 'Today' | 'Yesterday' | 'Earlier';
  timeDisplay: string;
} {
  if (!createdAtRaw) return { group: 'Today', timeDisplay: 'Just now' };
  const d = new Date(createdAtRaw);
  if (isNaN(d.getTime())) return { group: 'Today', timeDisplay: String(createdAtRaw) };

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 24 * 3600 * 1000;
  const ts = d.getTime();

  const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  if (ts >= todayStart) {
    return { group: 'Today', timeDisplay: timeStr };
  }
  if (ts >= yesterdayStart) {
    return { group: 'Yesterday', timeDisplay: timeStr };
  }
  return {
    group: 'Earlier',
    timeDisplay: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
  };
}

export const NotificationsScreen: React.FC = () => {
  const t = useT();
  const nav = useNavigation<Nav>();
  const { token, apiBaseUrl, role, setUnreadNotificationCount, showToast } = useAppStore();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);

      try {
        const res = await fetchUserNotifications(token, apiBaseUrl, unreadOnly, 1, 30);
        const rawList = Array.isArray(res)
          ? res
          : res?.items || res?.data || res?.notifications || [];

        const mapped: NotificationItem[] = rawList.map((n: any, idx: number) => {
          const refType = n.referenceType || n.entityType || n.type || '';
          const title = n.title || n.subject || 'Notification';
          const body = n.body || n.message || n.description || '';
          const isRead = Boolean(n.isRead ?? n.read ?? false);
          const { group, timeDisplay } = computeGroupAndTime(n.createdAt || n.timestamp);
          const { icon, color } = classifyNotificationStyle(refType, title);

          return {
            id: String(n.id || n.notificationId || idx),
            title,
            body,
            isRead,
            referenceType: refType,
            referenceId: n.referenceId || n.entityId ? String(n.referenceId || n.entityId) : undefined,
            createdAt: n.createdAt || '',
            group,
            timeDisplay,
            icon,
            color,
          };
        });

        setItems(mapped);
        const unreadC = mapped.filter(m => !m.isRead).length;
        setUnreadNotificationCount(unreadC);
      } catch (err) {
        console.warn('[NotificationsScreen] load error:', err);
        setItems([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, apiBaseUrl, unreadOnly, setUnreadNotificationCount]
  );

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead(token, apiBaseUrl);
      setItems(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadNotificationCount(0);
      showToast('All notifications marked as read.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not mark notifications read.', 'error');
    }
  };

  // §13.2 Deep-link routing by referenceType + referenceId
  const handlePressNotification = async (item: NotificationItem) => {
    if (!item.isRead) {
      setItems(prev => prev.map(n => (n.id === item.id ? { ...n, isRead: true } : n)));
      setUnreadNotificationCount(Math.max(0, items.filter(n => !n.isRead && n.id !== item.id).length));
      markNotificationRead(token, apiBaseUrl, item.id).catch(() => { });
    }

    const refType = String(item.referenceType || '').toLowerCase();
    const refId = item.referenceId;
    const titleLower = String(item.title || '').toLowerCase();

    // Buyer-specific title routing per BUYER_JOURNEY_SPEC.md §14
    if (role === 'buyer') {
      if (
        titleLower.includes('downpayment') ||
        titleLower.includes('payment not found') ||
        refType === 'deal'
      ) {
        nav.navigate('DownpaymentDetail', { dealId: refId });
        return;
      }
      if (
        titleLower.includes('request now live') ||
        titleLower.includes('request rejected') ||
        titleLower.includes('request expired') ||
        titleLower.includes('new proposal') ||
        refType === 'request'
      ) {
        nav.navigate('MyRequestDetail', { requestId: refId });
        return;
      }
      if (
        titleLower.includes('bid was declined') ||
        titleLower.includes('bid no longer available') ||
        titleLower.includes('offer declined')
      ) {
        nav.navigate('MyBids', { initialTab: 'Closed' });
        return;
      }
      if (
        titleLower.includes('bid active again') ||
        titleLower.includes('bid quantity adjusted') ||
        titleLower.includes('bid placed on your behalf')
      ) {
        nav.navigate('MyBids', { initialTab: 'Active' });
        return;
      }
      if (
        titleLower.includes('new offer in negotiation') ||
        titleLower.includes('seller countered your bid')
      ) {
        nav.navigate('Negotiation', {
          sourceType: refType === 'proposal' ? 2 : 1,
          sourceId: refId,
        });
        return;
      }
    }

    if (refType === 'listing' && refId) {
      if (role === 'seller') {
        nav.navigate('ItemDetailSeller', { listingId: refId });
      } else {
        nav.navigate('ItemDetailBuyer', { listingId: refId });
      }
    } else if (refType === 'request' && refId) {
      if (role === 'seller') {
        nav.navigate('BuyerRequestDetail', { requestId: refId });
      } else {
        nav.navigate('MyRequestDetail', { requestId: refId });
      }
    } else if (refType === 'bid' && refId) {
      nav.navigate('Negotiation', { sourceType: 1, sourceId: refId });
    } else if (refType === 'proposal' && refId) {
      nav.navigate('Negotiation', { sourceType: 2, sourceId: refId });
    } else if (refType === 'deal' && refId) {
      if (role === 'seller') {
        nav.navigate('ItemDetailSeller', { listingId: refId });
      } else {
        nav.navigate('DownpaymentDetail', { dealId: refId });
      }
    } else if ((refType === 'invoice' || titleLower.includes('invoice') || titleLower.includes('dispute resolved')) && refId) {
      nav.navigate('InvoiceDetail', { invoiceId: refId });
    } else if (refType === 'registration') {
      nav.navigate('Profile');
    }
  };

  const groupedSections = useMemo(() => {
    const order: ('Today' | 'Yesterday' | 'Earlier')[] = ['Today', 'Yesterday', 'Earlier'];
    return order
      .map(label => ({
        label,
        items: items.filter(i => i.group === label),
      }))
      .filter(g => g.items.length > 0);
  }, [items]);

  return (
    <View style={styles.container}>
      <AppBar />
      <Header
        noSafeArea
        title="Notifications"
        onBack={() => nav.goBack()}
        right={
          <TouchableOpacity onPress={handleMarkAllRead}>
            <Text style={styles.markRead}>{t('Mark all read')}</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.filterBar}>
        <TouchableOpacity
          style={[styles.filterPill, !unreadOnly && styles.filterPillActive]}
          onPress={() => setUnreadOnly(false)}
        >
          <Text style={[styles.filterPillText, !unreadOnly && styles.filterPillTextActive]}>
            {t('All')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterPill, unreadOnly && styles.filterPillActive]}
          onPress={() => setUnreadOnly(true)}
        >
          <Text style={[styles.filterPillText, unreadOnly && styles.filterPillTextActive]}>
            {t('Unread Only')}
          </Text>
        </TouchableOpacity>
      </View>

      {loading && items.length === 0 ? (
        <NotificationListSkeleton count={6} />
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadNotifications(true)}
              tintColor={T.navy}
            />
          }
          contentContainerStyle={{ paddingBottom: 32 }}
        >
          {groupedSections.length === 0 ? (
            <View style={styles.empty}>
              <View style={styles.emptyIconCircle}>
                <Icon name="bell" size={26} color={T.navy} />
              </View>
              <Text style={styles.emptyTitle}>
                {unreadOnly ? 'No unread notifications' : 'No notifications yet'}
              </Text>
              <Text style={styles.emptySub}>
                Alerts for new bids, buyer counters, deal approvals, and invoice settlements appear here.
              </Text>
            </View>
          ) : (
            groupedSections.map(group => (
              <View key={group.label}>
                <Text style={styles.groupLabel}>{group.label}</Text>
                {group.items.map(item => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.notifRow, !item.isRead && styles.notifUnread]}
                    activeOpacity={0.75}
                    onPress={() => handlePressNotification(item)}
                  >
                    {!item.isRead && <View style={styles.unreadBar} />}
                    <View style={[styles.iconBox, { backgroundColor: `${item.color}15` }]}>
                      <Icon name={item.icon} size={20} color={item.color} />
                    </View>
                    <View style={styles.notifText}>
                      <Text
                        style={[
                          styles.notifTitle,
                          !item.isRead && styles.notifTitleUnread,
                        ]}
                      >
                        {item.title}
                      </Text>
                      <Text style={styles.notifBody}>{item.body}</Text>
                    </View>
                    <Text style={styles.notifTime}>{item.timeDisplay}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ))
          )}
        </ScrollView>
      )}
      <RoleBottomBar />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  markRead: { fontSize: 12, fontWeight: '800', color: T.amber },
  filterBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: T.card,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  filterPillActive: { backgroundColor: T.navy, borderColor: T.navy },
  filterPillText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  filterPillTextActive: { color: '#fff' },

  groupLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: T.text3,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  notifRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: T.card,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    position: 'relative',
  },
  notifUnread: { backgroundColor: `${T.navy}06` },
  unreadBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: T.navy,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifText: { flex: 1 },
  notifTitle: { fontSize: 14, fontWeight: '600', color: T.text1 },
  notifTitleUnread: { fontWeight: '800' },
  notifBody: { fontSize: 12, color: T.text2, marginTop: 2, lineHeight: 17 },
  notifTime: { fontSize: 11, color: T.text3, flexShrink: 0, fontWeight: '600' },

  empty: { alignItems: 'center', paddingVertical: 64, paddingHorizontal: 28, gap: 8 },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19 },
});
