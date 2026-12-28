import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Alert,
  ScrollView,
  Image,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { ListCardSkeleton } from '../../components/ui/Skeleton';
import { getSpeciesPhoto } from '../../components/ui/MarketCard';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useT } from '../../i18n';
import { useAppStore } from '../../store/appStore';
import { getMyProposals, withdrawSellerProposal } from '../../services/sellerService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const PROPOSAL_TABS = ['All', 'Pending', 'Countered', 'Accepted', 'Declined', 'Withdrawn'];

function matchesProposalTab(status: string, tab: string): boolean {
  if (tab === 'All') return true;
  const s = String(status || 'Pending')
    .toLowerCase()
    .replace(/[\s_-]/g, '');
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
  const tr = useT();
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
              p.requestName ||
              p.requestTitle ||
              p.productName ||
              p.product ||
              'Buyer Request',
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
      const diffColor = diff > 0 ? '#B45309' : diff < 0 ? T.green : T.text3;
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
      const speciesImg = getSpeciesPhoto(prop.sub || prop.requestTitle);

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
                {speciesImg ? (
                  <Image source={speciesImg} style={styles.imgFill} resizeMode="cover" />
                ) : (
                  <Text style={styles.emoji}>{productIcon(prop.sub || prop.requestTitle)}</Text>
                )}
              </View>
              <View style={styles.topInfo}>
                <View style={styles.nameRow}>
                  <Text style={styles.product} numberOfLines={1}>
                    {prop.requestTitle}
                  </Text>
                  <StatusPill status={prop.status} role="seller" />
                </View>
                <Text style={styles.sub} numberOfLines={1}>
                  {prop.sub}
                  {prop.targetPrice > 0 ? ` · Target ₹${prop.targetPrice}/${prop.uom}` : ''}
                </Text>
                <View style={styles.locRow}>
                  <View style={styles.buyerPill}>
                    <Text style={styles.buyerPillText}>{prop.buyer}</Text>
                  </View>
                  <Icon name="mapPin" size={10} color={T.text3} />
                  <Text style={styles.locText} numberOfLines={1}>
                    {prop.loc}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* Your Proposal Highlight Block */}
            <View style={styles.propBlock}>
              <View style={styles.propLabelRow}>
                <Text style={styles.propLabel}>YOUR QUOTE</Text>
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
                  <Text style={styles.qtyChipText}>{prop.deliveryDays}d</Text>
                </View>
              </View>
              {prop.note ? <Text style={styles.propNote}>“{prop.note}”</Text> : null}
              <Text style={styles.propMeta}>Submitted {prop.createdAt}</Text>
            </View>

            {/* Action Buttons (§11.3) */}
            <View style={styles.footer}>
              {!isWithdrawn && (
                <TouchableOpacity
                  style={styles.negotiateBtnWrap}
                  activeOpacity={0.88}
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
                  <LinearGradient
                    colors={['#0A3A82', '#144FA4']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.negotiateBtn}
                  >
                    <Icon name="msgCircle" size={14} color="#FFFFFF" />
                    <Text style={styles.negotiateBtnText}>Open Negotiation</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}

              {isPending && (
                <TouchableOpacity
                  style={styles.withdrawBtn}
                  disabled={withdrawingId === prop.id}
                  onPress={() => handleWithdraw(prop)}
                  activeOpacity={0.82}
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

      {/* Curved Royal Marine Navy Header Crest */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <View style={styles.heroTopRow}>
          <View>
            <Text style={styles.heroEyebrow}>{tr('OUTGOING OFFERS')}</Text>
            <Text style={styles.heroTitle}>{tr('My Proposals')}</Text>
          </View>
          <TouchableOpacity
            style={styles.browsePill}
            activeOpacity={0.85}
            onPress={() => nav.navigate('SellerTabs', { screen: 'Requests' })}
          >
            <Icon name="search" size={12} color="#FFFFFF" />
            <Text style={styles.browsePillText}>{tr('Find Orders')}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScroll}
        >
          {PROPOSAL_TABS.map(t => {
            const active = seg === t;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => setSeg(t)}
                style={[styles.tabChip, active && styles.tabChipActive]}
                activeOpacity={0.82}
              >
                <Text style={[styles.tabChipText, active && styles.tabChipTextActive]}>
                  {tr(t)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </LinearGradient>

      {/* Floating 3-Column Summary Strip */}
      <View style={styles.statsWrap}>
        <View style={styles.statsCard}>
          <View style={styles.statCell}>
            <Text style={[styles.statVal, { color: '#D97706' }]}>{activeCount}</Text>
            <Text style={styles.statLabel}>{tr('Active')}</Text>
          </View>
          <View style={[styles.statCell, styles.statDivider]}>
            <Text style={[styles.statVal, { color: T.green }]}>{acceptedCount}</Text>
            <Text style={styles.statLabel}>{tr('Accepted')}</Text>
          </View>
          <View style={[styles.statCell, styles.statDivider]}>
            <Text style={[styles.statVal, { color: T.navy }]}>{proposals.length}</Text>
            <Text style={styles.statLabel}>{tr('Submitted')}</Text>
          </View>
        </View>
      </View>

      <Text style={styles.countText}>
        {tr('Showing')} {filtered.length} {tr(filtered.length === 1 ? 'proposal' : 'proposals')}
      </Text>

      {loading && proposals.length === 0 ? (
        <ListCardSkeleton count={4} />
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
                <Icon name="send" size={24} color="#D97706" />
              </View>
              <Text style={styles.emptyTitle}>
                {seg === 'All' ? tr('No proposals yet') : `${tr('No')} ${tr(seg)} ${tr('proposals')}`}
              </Text>
              <Text style={styles.emptySub}>
                {tr('Browse open buyer requests and submit your first proposal.')}
              </Text>
              <TouchableOpacity
                style={styles.emptyBtnWrap}
                activeOpacity={0.88}
                onPress={() => nav.navigate('SellerTabs', { screen: 'Requests' })}
              >
                <LinearGradient
                  colors={['#FFA000', '#E58E00']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.emptyBtn}
                >
                  <Text style={styles.emptyBtnText}>{tr('Browse Buyer Requests →')}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  heroCrest: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingTop: 12,
    paddingBottom: 30,
    gap: 11,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  heroEyebrow: { fontSize: 10, fontWeight: '900', color: '#FCD34D', letterSpacing: 1 },
  heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.3 },
  browsePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  browsePillText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },

  tabsScroll: { paddingHorizontal: 16, gap: 7 },
  tabChip: {
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  tabChipActive: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  tabChipText: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.88)' },
  tabChipTextActive: { color: T.navy, fontWeight: '900' },

  statsWrap: { paddingHorizontal: 16, marginTop: -20 },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  statCell: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: '#EEF2F6' },
  statVal: { fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 11, color: T.text2, fontWeight: '700' },

  countText: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    fontSize: 12,
    color: T.text3,
    fontWeight: '600',
  },
  list: { padding: 16, paddingTop: 6, paddingBottom: 28, gap: 12 },

  card: {
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
    overflow: 'hidden',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  accent: { height: 3, backgroundColor: T.amber },
  cardBody: { padding: 14, gap: 10 },

  topRow: { flexDirection: 'row', gap: 12 },
  imgBox: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  imgFill: { width: '100%', height: '100%' },
  emoji: { fontSize: 28 },
  topInfo: { flex: 1, gap: 3, justifyContent: 'center' },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  product: { fontSize: 15.5, fontWeight: '900', color: T.text1, flex: 1 },
  sub: { fontSize: 12, color: T.text2, fontWeight: '600' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  buyerPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FEF3C7',
  },
  buyerPillText: { fontSize: 10.5, fontWeight: '800', color: '#B45309' },
  locText: { fontSize: 11, color: T.text3, flexShrink: 1 },

  propBlock: {
    padding: 12,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  propLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  propLabel: { fontSize: 10, fontWeight: '900', color: T.navy, letterSpacing: 0.6 },
  propDiff: { fontSize: 11, fontWeight: '800' },
  propPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  propPrice: {
    fontSize: 19,
    fontWeight: '900',
    color: T.navy,
    fontVariant: ['tabular-nums'],
  },
  qtyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
  },
  qtyChipText: { fontSize: 11, fontWeight: '800', color: T.navy },
  propNote: { fontSize: 12, fontStyle: 'italic', color: T.text2 },
  propMeta: { fontSize: 11, color: T.text3, fontWeight: '600' },

  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  negotiateBtnWrap: { flex: 1.5, borderRadius: 11, overflow: 'hidden' },
  negotiateBtn: {
    height: 40,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  negotiateBtnText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  withdrawBtn: {
    flex: 1,
    height: 40,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  withdrawBtnText: { fontSize: 12, fontWeight: '800', color: T.danger },

  empty: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16, fontWeight: '900', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text2, textAlign: 'center', lineHeight: 19 },
  emptyBtnWrap: { marginTop: 10, borderRadius: 13, overflow: 'hidden' },
  emptyBtn: {
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBtnText: { fontSize: 14, fontWeight: '900', color: '#FFFFFF' },
});
