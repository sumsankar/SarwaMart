import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { SegTabs } from '../../components/ui/SegTabs';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';
import {
  getMyProposals,
  withdrawSellerProposal,
} from '../../services/sellerService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const PROPOSAL_TABS = ['All', 'Pending', 'Countered', 'Accepted', 'Declined', 'Withdrawn'];

function matchesProposalTab(status: string, tab: string): boolean {
  if (tab === 'All') return true;
  const s = String(status || 'Pending').toLowerCase().replace(/[\s_-]/g, '');
  if (tab === 'Pending') return s === 'pending' || s === 'open' || s === 'submitted';
  if (tab === 'Countered') return s.includes('counter') || s === 'negotiating';
  if (tab === 'Accepted') return s === 'accepted' || s === 'partiallyaccepted';
  if (tab === 'Declined') return s === 'declined' || s === 'rejected';
  if (tab === 'Withdrawn') return s === 'withdrawn' || s === 'cancelled';
  return true;
}

export const MyProposalsScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const { token, apiBaseUrl, showToast, setSelectedRequest } = useAppStore();

  const [seg, setSeg] = useState(route.params?.initialTab || 'All');
  const [proposals, setProposals] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);

  const loadProposals = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);

      try {
        const data = await getMyProposals(token, apiBaseUrl, 1, 50);
        const rawList = Array.isArray(data)
          ? data
          : data?.items || data?.data || data?.proposals || [];

        const mapped = rawList.map((p: any, idx: number) => {
          const uom = p.uom || p.requestUom || 'kg';
          const pricePerUnit = Number(p.pricePerUnit ?? p.offeredPrice ?? p.price ?? 0);
          const quantityOffered = Number(p.quantityOffered ?? p.quantity ?? 0);
          const targetPrice = Number(p.targetPrice ?? p.requestTargetPrice ?? 0);
          const deliveryDays = Number(p.deliveryDays ?? 3);
          const status = String(p.status || 'Pending');
          const anonBuyer =
            p.buyerCode ||
            p.anonymizedBuyer ||
            (p.buyerId
              ? `Buyer #${String(p.buyerId).slice(-4).toUpperCase()}`
              : `Buyer #${4600 + idx}`);

          return {
            ...p,
            id: String(p.id || p.proposalId || idx),
            requestId: String(p.requestId || ''),
            requestTitle:
              p.requestName || p.requestTitle || p.productName || p.product || 'Buyer Request',
            sub: p.subcategoryName || p.categoryName || 'Seafood',
            buyer: anonBuyer,
            loc: p.region || p.location || 'India',
            uom,
            pricePerUnit,
            quantityOffered,
            targetPrice,
            deliveryDays,
            status,
            note: p.note || '',
            createdAt: p.createdAt
              ? new Date(p.createdAt).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                })
              : 'Recent',
          };
        });
        setProposals(mapped);
      } catch (err) {
        console.warn('[MyProposalsScreen] loadProposals error:', err);
        setProposals([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, apiBaseUrl]
  );

  useEffect(() => {
    loadProposals();
  }, [loadProposals]);

  const filtered = useMemo(
    () => proposals.filter(p => matchesProposalTab(p.status, seg)),
    [proposals, seg]
  );

  const activeCount = useMemo(
    () =>
      proposals.filter(
        p =>
          matchesProposalTab(p.status, 'Pending') ||
          matchesProposalTab(p.status, 'Countered')
      ).length,
    [proposals]
  );
  const acceptedCount = useMemo(
    () => proposals.filter(p => matchesProposalTab(p.status, 'Accepted')).length,
    [proposals]
  );

  const handleWithdraw = (prop: any) => {
    Alert.alert(
      'Withdraw Proposal?',
      `Withdraw your proposal of ₹${prop.pricePerUnit}/${prop.uom} for "${prop.requestTitle}"?`,
      [
        { text: 'Keep Proposal', style: 'cancel' },
        {
          text: 'Withdraw',
          style: 'destructive',
          onPress: async () => {
            setWithdrawingId(prop.id);
            try {
              await withdrawSellerProposal(token, apiBaseUrl, prop.id);
              showToast('Proposal withdrawn.', 'info');
              loadProposals(true);
            } catch (err: any) {
              showToast(err.message || 'Could not withdraw proposal.', 'error');
            } finally {
              setWithdrawingId(null);
            }
          },
        },
      ]
    );
  };

  const renderItem = useCallback(
    ({ item: prop }: { item: any }) => {
      const diff =
        prop.targetPrice > 0
          ? Math.round(((prop.pricePerUnit - prop.targetPrice) / prop.targetPrice) * 100)
          : 0;
      const diffColor = diff > 0 ? T.amber : diff < 0 ? T.green : T.text3;
      const diffLabel =
        prop.targetPrice > 0
          ? diff > 0
            ? `+${diff}% vs target`
            : diff < 0
            ? `${diff}% vs target`
            : 'Matches target'
          : '';

      const isPending = matchesProposalTab(prop.status, 'Pending');
      const isWithdrawn = matchesProposalTab(prop.status, 'Withdrawn');

      return (
        <View style={styles.card}>
          <View style={styles.accent} />
          <View style={styles.cardBody}>
            {/* Buyer + Request Header */}
            <TouchableOpacity
              style={styles.topRow}
              activeOpacity={0.85}
              onPress={() => {
                setSelectedRequest({
                  id: prop.requestId,
                  product: prop.requestTitle,
                  sub: prop.sub,
                  buyer: prop.buyer,
                  loc: prop.loc,
                  uom: prop.uom,
                  targetPrice: prop.targetPrice,
                });
                nav.navigate('BuyerRequestDetail', { requestId: prop.requestId });
              }}
            >
              <View style={styles.imgBox}>
                <Text style={styles.emoji}>{productIcon(prop.sub || prop.requestTitle)}</Text>
              </View>
              <View style={styles.topInfo}>
                <View style={styles.nameRow}>
                  <Text style={styles.product} numberOfLines={1}>
                    {prop.requestTitle}
                  </Text>
                  <StatusPill status={prop.status} role="seller" />
                </View>
                <Text style={styles.sub}>
                  {prop.sub}
                  {prop.targetPrice > 0 ? ` · Target ₹${prop.targetPrice}/${prop.uom}` : ''}
                </Text>
                <View style={styles.locRow}>
                  <Text style={styles.buyer}>{prop.buyer}</Text>
                  <Text style={styles.locText}> · {prop.loc}</Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* Your Proposal Block */}
            <View style={styles.propBlock}>
              <View style={styles.propLabelRow}>
                <Text style={styles.propLabel}>YOUR PROPOSAL</Text>
                {diffLabel ? (
                  <Text style={[styles.propDiff, { color: diffColor }]}>{diffLabel}</Text>
                ) : null}
              </View>
              <View style={styles.propPriceRow}>
                <Text style={styles.propPrice}>
                  ₹{prop.pricePerUnit.toLocaleString('en-IN')}/{prop.uom}
                </Text>
                <View style={styles.qtyChip}>
                  <Icon name="package" size={11} color={T.navy} />
                  <Text style={styles.qtyChipText}>
                    {prop.quantityOffered} {prop.uom}
                  </Text>
                </View>
                <View style={styles.qtyChip}>
                  <Icon name="clock" size={11} color={T.navy} />
                  <Text style={styles.qtyChipText}>{prop.deliveryDays}d delivery</Text>
                </View>
              </View>
              {prop.note ? <Text style={styles.propNote}>“{prop.note}”</Text> : null}
              <Text style={styles.propMeta}>Submitted {prop.createdAt}</Text>
            </View>

            {/* Action Buttons (§11.3) */}
            <View style={styles.footer}>
              {!isWithdrawn && (
                <TouchableOpacity
                  style={styles.negotiateBtn}
                  onPress={() =>
                    nav.navigate('Negotiation', {
                      sourceType: 2,
                      sourceId: prop.id,
                      counterpartyName: prop.buyer,
                      itemTitle: `${prop.requestTitle} · ${prop.quantityOffered} ${prop.uom}`,
                      unit: prop.uom,
                      initialPrice: prop.pricePerUnit,
                      initialQuantity: prop.quantityOffered,
                    })
                  }
                >
                  <Icon name="msgCircle" size={14} color="#fff" />
                  <Text style={styles.negotiateBtnText}>Open Negotiation</Text>
                </TouchableOpacity>
              )}

              {isPending && (
                <TouchableOpacity
                  style={styles.withdrawBtn}
                  disabled={withdrawingId === prop.id}
                  onPress={() => handleWithdraw(prop)}
                >
                  <Icon name="x" size={13} color={T.danger} />
                  <Text style={styles.withdrawBtnText}>
                    {withdrawingId === prop.id ? 'Withdrawing…' : 'Withdraw'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      );
    },
    [nav, withdrawingId, setSelectedRequest] // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <View style={styles.container}>
      <AppBar />

      {/* Stats Strip */}
      <View style={styles.statsStrip}>
        <View style={styles.statCell}>
          <Text style={styles.statLabel}>Active</Text>
          <Text style={styles.statVal}>{activeCount}</Text>
        </View>
        <View style={[styles.statCell, styles.statCellBorder]}>
          <Text style={styles.statLabel}>Accepted</Text>
          <Text style={styles.statVal}>{acceptedCount}</Text>
        </View>
        <View style={[styles.statCell, styles.statCellBorder]}>
          <Text style={styles.statLabel}>Total Submitted</Text>
          <Text style={styles.statVal}>{proposals.length}</Text>
        </View>
      </View>

      <SegTabs tabs={PROPOSAL_TABS} active={seg} onSelect={setSeg} />

      <Text style={styles.countText}>
        Showing {filtered.length} {filtered.length === 1 ? 'proposal' : 'proposals'}
      </Text>

      {loading && proposals.length === 0 ? (
        <View style={styles.empty}>
          <ActivityIndicator size="large" color={T.navy} />
          <Text style={styles.emptySub}>Loading your proposals…</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={p => String(p.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadProposals(true)}
              tintColor={T.navy}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconWrap}>
                <Icon name="send" size={26} color={T.amber} />
              </View>
              <Text style={styles.emptyTitle}>
                No {seg === 'All' ? '' : `${seg.toLowerCase()} `}proposals
              </Text>
              <Text style={styles.emptySub}>
                Browse open buyer requests and submit your first proposal.
              </Text>
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={() => nav.navigate('SellerTabs', { screen: 'Requests' })}
              >
                <Text style={styles.emptyBtnText}>Browse Buyer Requests</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  statsStrip: {
    flexDirection: 'row',
    margin: 12,
    marginHorizontal: 16,
    padding: 14,
    backgroundColor: T.navy,
    borderRadius: 12,
  },
  statCell: { flex: 1 },
  statCellBorder: {
    paddingLeft: 14,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.22)',
  },
  statLabel: { fontSize: 11, color: 'rgba(255,255,255,0.75)', marginBottom: 2, fontWeight: '600' },
  statVal: { fontSize: 20, fontWeight: '900', color: '#fff', fontVariant: ['tabular-nums'] },

  countText: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
    fontSize: 12,
    color: T.text3,
    fontWeight: '600',
  },
  list: { padding: 16, paddingTop: 6, paddingBottom: 28, gap: 12 },

  card: {
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    overflow: 'hidden',
  },
  accent: { height: 3, backgroundColor: T.amber },
  cardBody: { padding: 14, gap: 10 },

  topRow: { flexDirection: 'row', gap: 12 },
  imgBox: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: `${T.amber}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 30 },
  topInfo: { flex: 1, gap: 3, justifyContent: 'center' },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  product: { fontSize: 16, fontWeight: '800', color: T.text1, flex: 1 },
  sub: { fontSize: 12, color: T.text2, fontWeight: '600' },
  locRow: { flexDirection: 'row', alignItems: 'center' },
  buyer: { fontSize: 12, color: T.amber, fontWeight: '800' },
  locText: { fontSize: 11, color: T.text3, flexShrink: 1 },

  propBlock: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: `${T.navy}06`,
    borderWidth: 1,
    borderColor: `${T.navy}18`,
    gap: 6,
  },
  propLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  propLabel: { fontSize: 10, fontWeight: '900', color: T.navy, letterSpacing: 0.6 },
  propDiff: { fontSize: 11, fontWeight: '800' },
  propPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  propPrice: { fontSize: 20, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  qtyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: `${T.navy}10`,
  },
  qtyChipText: { fontSize: 11, fontWeight: '800', color: T.navy },
  propNote: { fontSize: 12, fontStyle: 'italic', color: T.text2 },
  propMeta: { fontSize: 11, color: T.text3, fontWeight: '600' },

  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  negotiateBtn: {
    flex: 1.5,
    height: 38,
    borderRadius: 9,
    backgroundColor: T.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  negotiateBtnText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  withdrawBtn: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: `${T.danger}40`,
    backgroundColor: `${T.danger}08`,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  withdrawBtnText: { fontSize: 12, fontWeight: '800', color: T.danger },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 8 },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${T.amber}15`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19 },
  emptyBtn: {
    marginTop: 10,
    height: 44,
    paddingHorizontal: 24,
    backgroundColor: T.amber,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },
});
