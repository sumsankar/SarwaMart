import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { StatusPill } from '../../components/ui/StatusPill';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';
import {
  cancelBuyerRequest,
  getBuyerProductTypeLabel,
  getEffectiveRequestStatus,
  getMyBuyerRequests,
  isBuyerAqua,
  submitBuyerRequest,
} from '../../services/buyerService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const STATUS_TABS: { key: string; label: string }[] = [
  { key: 'All', label: 'All' },
  { key: 'Draft', label: 'Draft' },
  { key: 'PendingApproval', label: 'Pending' },
  { key: 'Live', label: 'Live' },
  { key: 'PartiallyFulfilled', label: 'Partially filled' },
  { key: 'Fulfilled', label: 'Fulfilled' },
  { key: 'Rejected', label: 'Rejected' },
  { key: 'Expired', label: 'Expired' },
  { key: 'Cancelled', label: 'Cancelled' },
];

function shortenDistricts(rawDistricts: any, fallbackLoc?: string): string {
  if (Array.isArray(rawDistricts) && rawDistricts.length > 0) {
    const names = rawDistricts
      .map((d: any) =>
        typeof d === 'string'
          ? d
          : String(d.name || d.districtName || '').trim()
      )
      .filter(Boolean);
    if (names.length === 0) return fallbackLoc || 'Operating Region';
    if (names.length <= 2) return names.join(', ');
    return `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
  }
  return fallbackLoc || 'Operating Region';
}

export const MyRequestsScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const { setSelectedRequest, apiBaseUrl, token, user, showToast } = useAppStore();

  const [activeTab, setActiveTab] = useState<string>(route.params?.initialTab || 'All');
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const aqua = isBuyerAqua(user);
  const productTypeLabel = getBuyerProductTypeLabel(user);

  const loadRequests = useCallback(
    async (isPull = false) => {
      if (!isPull) setLoading(true);
      try {
        const res = await getMyBuyerRequests(token, apiBaseUrl, {
          page: 1,
          pageSize: 50,
        });
        const rawList = Array.isArray(res)
          ? res
          : res?.items || res?.data || res?.requests || [];

        const mapped = rawList.map((r: any, idx: number) => {
          const id = String(r.id || r.requestId || idx);
          const totalQty = Number(r.quantity ?? r.totalQuantity ?? 100);
          const remQty = Number(r.remainingQuantity ?? r.availableQuantity ?? totalQty);
          const uom = String(r.uom || 'kg').trim();
          const targetPrice = Number(r.expectedPricePerUnit ?? r.targetPrice ?? 0);
          const effectiveStatus = getEffectiveRequestStatus(r);
          const expiresAt = r.expiresAt || r.expiryDate || r.validUntil;
          const expSecs = expiresAt
            ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
            : 43200;
          const coverImg =
            r.primaryImageUrl ||
            r.imageUrl ||
            r.categoryIconUrl ||
            (Array.isArray(r.images) && r.images.length > 0
              ? r.images[0]?.url || r.images[0]?.imageUrl
              : null);

          const districtsLabel = shortenDistricts(
            r.operatingDistricts || r.sourcingDistricts || r.districts,
            r.location || r.region
          );

          return {
            ...r,
            id,
            itemNo: r.itemNo || r.requestNumber || r.code || undefined,
            name: r.name || r.productName || r.product || 'Procurement Request',
            categoryLine:
              [r.categoryName || r.category, r.subcategoryName || r.subcategory]
                .filter(Boolean)
                .join(' / ') || productTypeLabel,
            totalQty,
            remQty,
            uom,
            targetPrice,
            effectiveStatus,
            proposalsCount: Number(r.proposalsCount ?? r.proposalCount ?? r.proposals ?? 0),
            districtsLabel,
            rejectionReason: r.rejectionReason || r.adminNote || '',
            coverImg,
            expSecs,
          };
        });
        setRequests(mapped);
      } catch (err: any) {
        console.warn('[MyRequestsScreen] loadRequests error:', err?.message);
        setRequests([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, apiBaseUrl, productTypeLabel]
  );

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = { All: requests.length };
    STATUS_TABS.forEach(t => {
      if (t.key !== 'All') {
        counts[t.key] = requests.filter(r => r.effectiveStatus === t.key).length;
      }
    });
    return counts;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (activeTab === 'All') return requests;
    return requests.filter(r => r.effectiveStatus === activeTab);
  }, [requests, activeTab]);

  const handleSubmitDraft = async (req: any) => {
    setBusyId(req.id);
    try {
      await submitBuyerRequest(token, apiBaseUrl, req.id);
      showToast('Request submitted for approval!', 'success');
      loadRequests(true);
    } catch (err: any) {
      const msg = err?.message || 'Failed to submit request.';
      showToast(msg, 'error');
      Alert.alert('Submission Error', msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelRequest = (req: any) => {
    const isLive = req.effectiveStatus === 'Live';
    const promptMsg = isLive
      ? 'Cancel this request? Sellers can no longer send proposals.'
      : 'Cancel this request?';

    Alert.alert('Cancel Request?', promptMsg, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          setBusyId(req.id);
          try {
            await cancelBuyerRequest(token, apiBaseUrl, req.id);
            showToast('Request cancelled.', 'info');
            loadRequests(true);
          } catch (err: any) {
            const msg = err?.message || 'Failed to cancel request.';
            showToast(msg, 'error');
            Alert.alert('Could Not Cancel Request', msg);
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  const renderItem = ({ item: req }: { item: any }) => {
    const st = req.effectiveStatus;
    const isDraft = st === 'Draft';
    const isPending = st === 'PendingApproval';
    const isLive = st === 'Live';
    const isPartial = st === 'PartiallyFulfilled';
    const isFulfilled = st === 'Fulfilled';
    const isRejected = st === 'Rejected';
    const isExpired = st === 'Expired';
    const isCancelled = st === 'Cancelled';
    const busy = busyId === req.id;

    const openDetail = () => {
      setSelectedRequest(req);
      nav.navigate('MyRequestDetail', { requestId: req.id, request: req });
    };

    return (
      <TouchableOpacity onPress={openDetail} style={styles.card} activeOpacity={0.86}>
        <View
          style={[
            styles.accent,
            isRejected || isCancelled
              ? { backgroundColor: T.danger }
              : isDraft
              ? { backgroundColor: T.text3 }
              : isLive || isPartial
              ? { backgroundColor: T.green }
              : { backgroundColor: T.amber },
          ]}
        />
        <View style={styles.cardBody}>
          {/* Top Row: Cover, Name, Item No & Status Pill (§9) */}
          <View style={styles.topRow}>
            <View style={styles.imgBox}>
              {req.coverImg && String(req.coverImg).startsWith('http') ? (
                <Image source={{ uri: req.coverImg }} style={styles.coverImg} />
              ) : (
                <Text style={styles.emoji}>{aqua ? '🦐' : '🐟'}</Text>
              )}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.title} numberOfLines={1}>
                  {req.name}
                </Text>
                <StatusPill status={st} role="buyer" />
              </View>
              {req.itemNo ? (
                <Text style={styles.itemNoText}>{req.itemNo}</Text>
              ) : null}
              <Text style={styles.categoryText}>{req.categoryLine}</Text>
              <View style={styles.locRow}>
                <Icon name="mapPin" size={12} color={T.text3} />
                <Text style={styles.locText} numberOfLines={1}>
                  {req.districtsLabel}
                </Text>
              </View>
            </View>
          </View>

          {/* Quantity still needed + Target price / Open price + Countdown (§9) */}
          <View style={styles.infoBox}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.infoLabel}>QUANTITY NEEDED</Text>
                <Text style={styles.infoVal}>
                  {req.remQty} of {req.totalQty} {req.uom} still needed
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.infoLabel}>TARGET PRICE</Text>
                <Text style={styles.priceVal}>
                  {req.targetPrice > 0
                    ? `₹${req.targetPrice.toLocaleString('en-IN')}/${req.uom}`
                    : 'Open price'}
                </Text>
              </View>
            </View>

            {(isLive || isPartial) && (
              <View style={styles.countdownRow}>
                <Text style={styles.infoLabel}>ENDS IN</Text>
                <CountdownTimer seedSeconds={req.expSecs} compact />
              </View>
            )}
          </View>

          {/* Rejection Reason Red Card (§9) */}
          {isRejected && req.rejectionReason ? (
            <View style={styles.rejectionCard}>
              <Icon name="alert" size={14} color={T.danger} />
              <Text style={styles.rejectionText}>{req.rejectionReason}</Text>
            </View>
          ) : null}

          {/* Proposal Count Badge & Lifecycle Actions (§9) */}
          <View style={styles.footerRow}>
            <View
              style={[
                styles.proposalBadge,
                req.proposalsCount > 0 && styles.proposalBadgeHighlight,
              ]}
            >
              <Icon
                name="send"
                size={12}
                color={req.proposalsCount > 0 ? '#fff' : T.text2}
              />
              <Text
                style={[
                  styles.proposalBadgeText,
                  req.proposalsCount > 0 && { color: '#fff' },
                ]}
              >
                {req.proposalsCount} {req.proposalsCount === 1 ? 'proposal' : 'proposals'}
              </Text>
            </View>

            <View style={styles.actionsWrap}>
              {isDraft && (
                <>
                  <Button
                    label="Edit"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      nav.navigate('CreateRequest', {
                        mode: 'edit',
                        requestId: req.id,
                        initialRequest: req,
                      })
                    }
                  />
                  <Button
                    label={busy ? '…' : 'Submit'}
                    size="sm"
                    disabled={busy}
                    onPress={() => handleSubmitDraft(req)}
                  />
                  <Button
                    label="Cancel"
                    size="sm"
                    variant="danger"
                    disabled={busy}
                    onPress={() => handleCancelRequest(req)}
                  />
                </>
              )}

              {isPending && (
                <>
                  <Button
                    label="Edit"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      nav.navigate('CreateRequest', {
                        mode: 'edit',
                        requestId: req.id,
                        initialRequest: req,
                      })
                    }
                  />
                  <Button
                    label="Cancel"
                    size="sm"
                    variant="danger"
                    disabled={busy}
                    onPress={() => handleCancelRequest(req)}
                  />
                </>
              )}

              {isLive && (
                <>
                  <Button
                    label="View proposals"
                    size="sm"
                    onPress={openDetail}
                  />
                  <Button
                    label="Cancel request"
                    size="sm"
                    variant="danger"
                    disabled={busy}
                    onPress={() => handleCancelRequest(req)}
                  />
                </>
              )}

              {isPartial && (
                <Button
                  label="View proposals and deals"
                  size="sm"
                  onPress={openDetail}
                />
              )}

              {isFulfilled && (
                <Button
                  label="View deals"
                  size="sm"
                  onPress={openDetail}
                />
              )}

              {(isRejected || isExpired || isCancelled) && (
                <Button
                  label={isCancelled ? 'Duplicate' : 'Duplicate as new request'}
                  size="sm"
                  variant="secondary"
                  onPress={() =>
                    nav.navigate('CreateRequest', {
                      mode: 'duplicate',
                      requestId: req.id,
                      initialRequest: req,
                    })
                  }
                />
              )}
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <AppBar showPostRequirement />

      {/* 9 Status Tabs (§9) */}
      <View style={styles.tabsBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {STATUS_TABS.map(t => {
            const active = activeTab === t.key;
            const count = tabCounts[t.key] ?? 0;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabChip, active && styles.tabChipActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Text style={[styles.tabChipText, active && styles.tabChipTextActive]}>
                  {t.label} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading && requests.length === 0 ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={T.navy} />
          <Text style={styles.subText}>Loading your requirements…</Text>
        </View>
      ) : (
        <FlatList
          data={filteredRequests}
          keyExtractor={r => String(r.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadRequests(true);
              }}
              tintColor={T.navy}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconWrap}>
                <Icon name="edit" size={26} color={T.amber} />
              </View>
              <Text style={styles.emptyTitle}>
                No {activeTab === 'All' ? '' : `${activeTab.toLowerCase()} `}requests found
              </Text>
              <Text style={styles.emptySub}>
                Post a {productTypeLabel.toLowerCase()} requirement and verified sellers in your operating districts will send proposals.
              </Text>
              <Button
                label="+ Post requirement"
                onPress={() => nav.navigate('CreateRequest', { mode: 'create' })}
              />
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  subText: { fontSize: 13, color: T.text3 },

  tabsBar: {
    backgroundColor: T.card,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    paddingVertical: 10,
  },
  tabsRow: { paddingHorizontal: 16, gap: 8 },
  tabChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  tabChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  tabChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  tabChipTextActive: { color: '#fff', fontWeight: '800' },

  listContent: { padding: 16, gap: 14, paddingBottom: 32 },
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
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: `${T.amber}15`,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverImg: { width: '100%', height: '100%' },
  emoji: { fontSize: 32 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 15, fontWeight: '800', color: T.text1, flex: 1 },
  itemNoText: { fontSize: 11, fontWeight: '800', color: T.navy },
  categoryText: { fontSize: 12, fontWeight: '600', color: T.text2 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  locText: { fontSize: 11, color: T.text3, fontWeight: '600', flex: 1 },

  infoBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 8,
  },
  infoLabel: { fontSize: 10, fontWeight: '800', color: T.text3, letterSpacing: 0.4 },
  infoVal: { fontSize: 13, fontWeight: '800', color: T.text1, marginTop: 2 },
  priceVal: { fontSize: 15, fontWeight: '900', color: T.amber, marginTop: 2 },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
  },

  rejectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  rejectionText: { flex: 1, fontSize: 12, fontWeight: '700', color: T.danger },

  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  proposalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  proposalBadgeHighlight: { backgroundColor: T.amber, borderColor: T.amber },
  proposalBadgeText: { fontSize: 12, fontWeight: '800', color: T.text2 },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 10 },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${T.amber}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19 },
});
