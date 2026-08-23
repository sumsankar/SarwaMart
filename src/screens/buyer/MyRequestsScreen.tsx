import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { SegTabs } from '../../components/ui/SegTabs';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { MY_REQUESTS, productIcon } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';

type Nav = NativeStackNavigationProp<RootStackParams>;
type Request = (typeof MY_REQUESTS)[number];

const PAGE_SIZE = 10;
const LOAD_DELAY_MS = 600;

export const MyRequestsScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const { setSelectedRequest, apiBaseUrl, token } = useAppStore();
  const [seg, setSeg] = useState('All');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchMyRequests = useCallback(async () => {
    setLoading(true);
    try {
      const url = `${apiBaseUrl.replace(/\/$/, '')}/api/v1/requests/mine`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const rawList = Array.isArray(data) ? data : (data.items || data.data || data.requests || []);
        const mapped = rawList.map((r: any, idx: number) => ({
          id: r.id || idx,
          buyer: r.buyerName || r.buyer || `Buyer #${r.buyerId || idx}`,
          verified: !!r.verified,
          loc: r.location || r.region || r.loc || 'India',
          time: r.time || r.createdAt || 'Just now',
          product: r.name || r.productName || r.product || 'Seafood Request',
          sub: r.subcategoryName || r.categoryName || r.sub || 'Fish',
          qty: r.quantity ? `${r.quantity} ${r.uom || 'kg'}` : (r.qty || '100 kg'),
          price: r.targetPrice ? `₹${r.targetPrice}/${r.uom || 'kg'}` : (r.price || '₹0/kg'),
          status: r.status || 'live',
          proposals: Number(r.proposalsCount || r.proposals || 0),
          note: r.note || r.description || '',
          ...r,
        }));
        setItems(mapped);
      } else {
        setItems([]);
      }
    } catch (err) {
      console.warn('[MyRequestsScreen] fetchMyRequests error:', err);
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiBaseUrl, token]);

  useEffect(() => {
    fetchMyRequests();
  }, [fetchMyRequests]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchMyRequests();
  }, [fetchMyRequests]);

  const loadMore = () => {};

  const filteredItems = items.filter(r => {
    if (seg === 'All') return true;
    if (seg === 'Proposals') return Number(r.proposals || 0) > 0;
    return String(r.status || '').toLowerCase() === seg.toLowerCase();
  });

  const openDetail = (req: Request) => { setSelectedRequest(req); nav.navigate('MyRequestDetail'); };

  const totalProposals = items.reduce((sum, r) => sum + Number(r.proposals || 0), 0);
  const activeRequests = items.filter(r => String(r.status || '').toLowerCase() === 'live').length;

  const renderItem = useCallback(({ item: req }: { item: any }) => {
    const isLive = String(req.status || '').toLowerCase() === 'live';
    return (
      <TouchableOpacity onPress={() => openDetail(req)} style={styles.card} activeOpacity={0.85}>
        <View style={styles.accent} />
        <View style={styles.cardBody}>
          <View style={styles.topRow}>
            <View style={styles.imgBox}>
              <Text style={styles.emoji}>{productIcon(req.sub || req.product)}</Text>
            </View>
            <View style={styles.topInfo}>
              <View style={styles.nameRow}>
                <Text style={styles.product} numberOfLines={1}>{req.product}</Text>
                <StatusPill status={req.status} />
              </View>
              <Text style={styles.sub}>{req.sub} · {req.qty}</Text>
              <View style={styles.locRow}>
                <Icon name="mapPin" size={11} color={T.text3} />
                <Text style={styles.locText} numberOfLines={1}>{req.loc}</Text>
              </View>
            </View>
          </View>

          <View style={styles.priceRow}>
            <View>
              <Text style={styles.priceLabel}>Expected</Text>
              <Text style={styles.price}>{req.price}</Text>
            </View>
            <View style={styles.timerBlock}>
              <Text style={styles.timerLabel}>{isLive ? 'Closes in' : 'Status'}</Text>
              {isLive ? (
                <CountdownTimer seedSeconds={Number(req.id || 1) * 4127 + 5400} compact />
              ) : (
                <Text style={styles.expiryText}>{req.status}</Text>
              )}
            </View>
          </View>

          <View style={styles.metaRow}>
            <Icon name="clock" size={11} color={T.text3} />
            <Text style={styles.metaText}>Posted {req.time}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.footer}>
            {req.proposals > 0 ? (
              <View style={styles.proposalsWrap}>
                <Icon name="send" size={13} color={T.amber} />
                <Text style={styles.proposalsText}>
                  <Text style={styles.proposalsNum}>{req.proposals}</Text>{' '}
                  {req.proposals === 1 ? 'proposal' : 'proposals'} received
                </Text>
              </View>
            ) : (
              <Text style={styles.noProposalsText}>Awaiting proposals</Text>
            )}
            <View style={styles.viewRow}>
              <Text style={styles.viewText}>View</Text>
              <Icon name="chevronR" size={14} color={T.amber} />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  }, [setSelectedRequest, nav]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={styles.container}>
      <AppBar />
      <Header noSafeArea
        title="My Requests"
        onBack={() => nav.goBack()}
        right={
          <TouchableOpacity style={styles.addBtn} onPress={() => nav.navigate('CreateRequest')}>
            <Icon name="plus" size={18} color="#fff" />
          </TouchableOpacity>
        }
      />
      <SegTabs tabs={['All', 'Live', 'Proposals', 'Sold', 'Expired']} active={seg} onSelect={setSeg} />

      {/* Stats strip */}
      <View style={styles.statsStrip}>
        <View style={styles.statCell}>
          <Text style={styles.statLabel}>Active Requests</Text>
          <Text style={styles.statVal}>{activeRequests}</Text>
        </View>
        <View style={[styles.statCell, styles.statCellBorder]}>
          <Text style={styles.statLabel}>Total Proposals</Text>
          <Text style={styles.statVal}>{totalProposals}</Text>
        </View>
      </View>

      <Text style={styles.countText}>
        Showing {filteredItems.length} {filteredItems.length === 1 ? 'request' : 'requests'}
      </Text>

      <FlatList
        data={filteredItems}
        keyExtractor={r => String(r.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.amber} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIconWrap}>
              <Icon name="edit" size={26} color={T.amber} />
            </View>
            <Text style={styles.emptyTitle}>
              No {seg === 'All' ? '' : `${seg.toLowerCase()} `}requests yet
            </Text>
            <Text style={styles.emptySub}>
              {seg === 'Proposals'
                ? "You'll see requests here once sellers start sending proposals."
                : 'Post a request and verified sellers will respond.'}
            </Text>
            {seg === 'All' && (
              <TouchableOpacity style={styles.emptyBtn} onPress={() => nav.navigate('CreateRequest')}>
                <Text style={styles.emptyBtnText}>Post a Request</Text>
              </TouchableOpacity>
            )}
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  addBtn: { width: 36, height: 36, borderRadius: 8, backgroundColor: T.amber, alignItems: 'center', justifyContent: 'center' },

  statsStrip: { flexDirection: 'row', margin: 12, marginHorizontal: 16, padding: 14, backgroundColor: T.navy, borderRadius: 12 },
  statCell: { flex: 1 },
  statCellBorder: { paddingLeft: 16, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.2)' },
  statLabel: { fontSize: 11, color: 'rgba(255,255,255,0.6)', marginBottom: 2, fontWeight: '600' },
  statVal: { fontSize: 22, fontWeight: '900', color: '#fff' },

  countText: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4, fontSize: 12, color: T.text3, fontWeight: '600' },
  list: { padding: 16, paddingTop: 8, gap: 12 },

  card: { borderRadius: 14, backgroundColor: T.card, borderWidth: 1, borderColor: T.cardBorder, overflow: 'hidden' },
  accent: { height: 3, backgroundColor: T.amber },
  cardBody: { padding: 14, gap: 10 },

  topRow: { flexDirection: 'row', gap: 12 },
  imgBox: { width: 64, height: 64, borderRadius: 12, backgroundColor: `${T.amber}15`, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 36 },
  topInfo: { flex: 1, gap: 3, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  product: { fontSize: 16, fontWeight: '800', color: T.text1, flex: 1 },
  sub: { fontSize: 12, color: T.text2, fontWeight: '600' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  locText: { fontSize: 11, color: T.text3, flexShrink: 1 },

  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 10, backgroundColor: `${T.amber}08`, borderWidth: 1, borderColor: `${T.amber}20` },
  priceLabel: { fontSize: 10, color: T.text3, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  price: { fontSize: 18, fontWeight: '900', color: T.amber, fontVariant: ['tabular-nums'], marginTop: 2 },
  timerBlock: { alignItems: 'flex-end', gap: 4 },
  timerLabel: { fontSize: 10, color: T.text3, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  expiryText: { fontSize: 12, color: T.text2, fontWeight: '700' },

  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 11, color: T.text3, fontWeight: '600' },

  divider: { height: 1, backgroundColor: T.hairline },

  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  proposalsWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  proposalsText: { fontSize: 12, color: T.text2, fontWeight: '600' },
  proposalsNum: { color: T.amber, fontWeight: '900' },
  noProposalsText: { fontSize: 12, color: T.text3, fontStyle: 'italic' },
  viewRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  viewText: { fontSize: 12, fontWeight: '800', color: T.amber },

  footerLoading: { paddingVertical: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  footerText: { fontSize: 13, color: T.text3 },
  footerEnd: { paddingVertical: 24, alignItems: 'center' },
  footerEndText: { fontSize: 12, color: T.text3 },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 8 },
  emptyIconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: `${T.amber}15`, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19, maxWidth: 280 },
  emptyBtn: { marginTop: 10, height: 44, paddingHorizontal: 24, backgroundColor: T.amber, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  emptyBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },
});
