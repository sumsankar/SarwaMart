import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { SegTabs } from '../../components/ui/SegTabs';
import { StatusPill } from '../../components/ui/StatusPill';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { purchaseDownpaymentState, purchasePillStatus, secondsUntil } from '../../utils/directPurchase';
import { PlaceBidModal } from '../../components/ui/PlaceBidModal';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';
import {
  MyDownpaymentItem,
  cancelBuyerBid,
  getMyBuyerBids,
  getMyDirectPurchases,
  getMyDownpayments,
} from '../../services/buyerService';

type Nav = NativeStackNavigationProp<RootStackParams>;

type TabKey = 'Active' | 'Won' | 'Closed';

export const MyBidsScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const { token, apiBaseUrl, showToast, setSelectedItem } = useAppStore();

  const [tab, setTab] = useState<TabKey>(
    (route.params?.initialTab as TabKey) || 'Active'
  );
  const [bids, setBids] = useState<any[]>([]);
  const [directPurchases, setDirectPurchases] = useState<any[]>([]);
  const [downpayments, setDownpayments] = useState<MyDownpaymentItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Edit Pending Bid Sheet (§7)
  const [editingBid, setEditingBid] = useState<any | null>(null);

  const loadAll = useCallback(
    async (isPull = false) => {
      if (!isPull) setLoading(true);
      try {
        const [bidsRes, dpRes, downpaymentsRes] = await Promise.all([
          getMyBuyerBids(token, apiBaseUrl, { page: 1, pageSize: 100 }).catch(() => ({
            items: [],
          })),
          getMyDirectPurchases(token, apiBaseUrl, 1, 50).catch(() => ({ items: [] })),
          getMyDownpayments(token, apiBaseUrl).catch(() => []),
        ]);

        const rawBids = Array.isArray(bidsRes)
          ? bidsRes
          : bidsRes?.items || bidsRes?.data || bidsRes?.bids || [];
        setBids(rawBids);

        const rawDp = Array.isArray(dpRes)
          ? dpRes
          : dpRes?.items || dpRes?.data || [];
        setDirectPurchases(rawDp);

        setDownpayments(Array.isArray(downpaymentsRes) ? downpaymentsRes : []);
      } catch (err: any) {
        console.warn('[MyBidsScreen] loadAll error:', err?.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, apiBaseUrl]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const classifyBidTab = (statusRaw: string): TabKey => {
    const s = String(statusRaw || 'Pending')
      .toLowerCase()
      .replace(/[\s_-]/g, '');
    if (s === 'accepted' || s === 'partiallyaccepted' || s === 'won') {
      return 'Won';
    }
    if (
      s === 'declined' ||
      s === 'rejected' ||
      s === 'expired' ||
      s === 'cancelled' ||
      s === 'withdrawn'
    ) {
      return 'Closed';
    }
    return 'Active';
  };

  const tabItems = useMemo(() => {
    const mappedBids = bids.map((b: any, idx: number) => {
      const id = String(b.id || b.bidId || `bid_${idx}`);
      const listingId = String(b.listingId || b.itemId || '');
      const listingName =
        b.listingName || b.itemName || b.productName || b.title || 'Seafood Listing';
      const categoryLabel =
        [b.categoryName || b.category, b.subcategoryName || b.subcategory]
          .filter(Boolean)
          .join(' • ') || 'Seafood';
      const sellerLabel =
        b.sellerName ||
        b.anonymizedSeller ||
        b.sellerCode ||
        (b.sellerId ? `Seller #${String(b.sellerId).slice(-4).toUpperCase()}` : 'Seller #4F2A');
      const uom = String(b.uom || b.unit || 'kg').trim();
      const pricePerUnit = Number(b.pricePerUnit ?? b.price ?? 0);
      const quantityRequested = Number(b.quantityRequested ?? b.quantity ?? 0);
      const quantityAllocated = Number(
        b.quantityAllocated ?? b.quantityFinal ?? quantityRequested
      );
      const counterPricePerUnit = Number(
        b.counterPricePerUnit ??
          b.sellerCounterPricePerUnit ??
          b.latestCounterOffer?.pricePerUnit ??
          0
      );
      const counterQuantity = Number(
        b.counterQuantity ??
          b.sellerCounterQuantity ??
          b.latestCounterOffer?.quantity ??
          quantityRequested
      );
      const status = String(b.status || 'Pending');
      const stClean = status.toLowerCase().replace(/[\s_-]/g, '');
      const isPending = stClean === 'pending' || stClean === 'open';
      const isCounterOrNeg = stClean.includes('counter') || stClean === 'negotiating';
      const isWon = stClean === 'accepted' || stClean === 'partiallyaccepted';

      // Ribbon "Your reply needed" when latest offer came from seller (§7)
      const latestSenderRole = String(
        b.latestOfferSenderRole ||
          b.counterBy ||
          b.latestCounterOffer?.senderRole ||
          (stClean.includes('seller') || stClean === 'countered' ? 'Seller' : '')
      ).toLowerCase();
      const replyNeeded = isCounterOrNeg && latestSenderRole !== 'buyer';

      // Try to match downpayment deal when won (§11 / gap B3)
      const matchedDeal = isWon
        ? downpayments.find(
            d =>
              (b.dealId && d.dealId === String(b.dealId)) ||
              d.productName.toLowerCase() === listingName.toLowerCase()
          )
        : null;

      return {
        kind: 'bid' as const,
        raw: b,
        id,
        listingId,
        listingName,
        categoryLabel,
        sellerLabel,
        uom,
        pricePerUnit,
        quantityRequested,
        quantityAllocated,
        totalAmount: pricePerUnit * quantityRequested,
        counterPricePerUnit,
        counterQuantity,
        status,
        isPending,
        isCounterOrNeg,
        isWon,
        replyNeeded,
        placedByAdmin: Boolean(b.placedByAdmin),
        updatedAt: b.updatedAt || b.placedAt || b.createdAt || 'Recently',
        threadId: b.negotiationThreadId || b.threadId,
        dealId: b.dealId || matchedDeal?.dealId,
        matchedDeal,
        tabKey: classifyBidTab(status),
      };
    });

    if (tab === 'Active') {
      return mappedBids.filter(it => it.tabKey === 'Active');
    }
    if (tab === 'Closed') {
      return mappedBids.filter(it => it.tabKey === 'Closed');
    }

    // Won tab includes Accepted / PartiallyAccepted bids + Direct Purchases (§7)
    const wonBids = mappedBids.filter(it => it.tabKey === 'Won');
    const mappedPurchases = directPurchases.map((p: any, idx: number) => {
      const uom = String(p.uom || p.unit || 'kg').trim();
      const price = Number(p.pricePerUnit ?? p.price ?? 0);
      const qty = Number(p.quantityPurchased ?? p.quantityFinal ?? p.quantity ?? 0);
      return {
        kind: 'directPurchase' as const,
        dealId: p.dealId ? String(p.dealId) : undefined,
        dpState: purchaseDownpaymentState(p.downpaymentStatus),
        dpDueAt: p.downpaymentDueAt as string | undefined,
        raw: p,
        id: `dp_${p.id || p.dealId || idx}`,
        listingId: String(p.listingId || p.itemId || ''),
        listingName: p.listingName || p.productName || p.itemName || 'Direct Purchase',
        categoryLabel: p.categoryName || 'Direct Sale',
        sellerLabel: p.sellerName || p.anonymizedSeller || 'Verified Seller',
        uom,
        pricePerUnit: price,
        quantityFinal: qty,
        totalAmount: Number(p.buyerPayable ?? p.subtotal ?? price * qty),
        createdAt: p.createdAt || p.purchasedAt || 'Recently',
        invoiceId:
          p.invoiceId ||
          (Array.isArray(p.invoices) && p.invoices[0]?.id
            ? String(p.invoices[0].id)
            : undefined),
      };
    });

    return [...wonBids, ...mappedPurchases];
  }, [bids, directPurchases, downpayments, tab]);

  const handleCancelBid = (bidItem: any) => {
    Alert.alert(
      'Cancel Bid?',
      'Cancel this bid? The seller will no longer see it.',
      [
        { text: 'Keep Bid', style: 'cancel' },
        {
          text: 'Cancel bid',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelBuyerBid(token, apiBaseUrl, bidItem.id);
              showToast('Bid cancelled.', 'info');
              loadAll(true);
            } catch (err: any) {
              const msg = err?.message || 'Failed to cancel bid.';
              showToast(msg, 'error');
              Alert.alert('Could Not Cancel Bid', msg);
            }
          },
        },
      ]
    );
  };

  const renderCard = ({ item }: { item: any }) => {
    // Direct Purchase Card (§7)
    if (item.kind === 'directPurchase') {
      return (
        <View style={styles.card}>
          <View style={[styles.accent, { backgroundColor: T.green }]} />
          <View style={styles.cardBody}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.listingName}
                </Text>
                <Text style={styles.subText}>
                  {item.categoryLabel} · {item.sellerLabel}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <View style={styles.directSalePill}>
                  <Text style={styles.directSalePillText}>Direct Purchase</Text>
                </View>
                <StatusPill status={purchasePillStatus(item.dpState)} role="buyer" />
              </View>
            </View>

            <View style={styles.termsBox}>
              <Text style={styles.termsMain}>
                ₹{item.pricePerUnit.toLocaleString('en-IN')}/{item.uom} × {item.quantityFinal}{' '}
                {item.uom} ={' '}
                <Text style={styles.termsTotal}>
                  ₹{item.totalAmount.toLocaleString('en-IN')}
                </Text>
              </Text>
              <Text style={styles.metaTime}>
                Purchased {new Date(item.createdAt).toLocaleDateString() || item.createdAt}
              </Text>
            </View>

            {item.dpState === 'due' && secondsUntil(item.dpDueAt) > 0 && (
              <View style={styles.actionsRow}>
                <Icon name="clock" size={14} color={T.amber} />
                <Text style={styles.subText}>Downpayment due in</Text>
                <CountdownTimer seedSeconds={secondsUntil(item.dpDueAt)} compact />
              </View>
            )}

            <View style={styles.actionsRow}>
              {item.dpState === 'due' || item.dpState === 'verifying' ? (
                <Button
                  label={item.dpState === 'due' ? 'Pay downpayment' : 'View downpayment'}
                  size="sm"
                  onPress={() =>
                    item.dealId
                      ? nav.navigate('DownpaymentDetail', { dealId: item.dealId })
                      : nav.navigate('InvoiceList', { initialSegment: 'Downpayments' })
                  }
                />
              ) : item.dpState === 'confirmed' ? (
              <Button
                label="View invoice"
                size="sm"
                variant="secondary"
                onPress={() =>
                  item.invoiceId
                    ? nav.navigate('InvoiceDetail', { invoiceId: item.invoiceId })
                    : nav.navigate('InvoiceList', { initialSegment: 'Invoices' })
                }
              />
              ) : (
                <Text style={styles.subText}>
                  {item.dpState === 'expired'
                    ? 'Cancelled: the downpayment was not paid in time.'
                    : 'Cancelled: the quantity was no longer available.'}
                </Text>
              )}
            </View>
          </View>
        </View>
      );
    }

    // Bid Card (§7)
    const dp = item.matchedDeal as MyDownpaymentItem | null;
    const dpStatus = String(dp?.downpaymentStatus || '').toLowerCase();
    const dpDueSecs = dp?.downpaymentDueAt
      ? Math.max(0, Math.floor((new Date(dp.downpaymentDueAt).getTime() - Date.now()) / 1000))
      : 0;

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.88}
        onPress={() => {
          if (item.listingId) {
            setSelectedItem({ id: item.listingId, name: item.listingName });
            nav.navigate('ItemDetailBuyer', { listingId: item.listingId });
          }
        }}
      >
        <View
          style={[
            styles.accent,
            item.replyNeeded && { backgroundColor: T.amber },
            item.isWon && { backgroundColor: T.green },
          ]}
        />

        {/* Amber "Your reply needed" Ribbon (§7) */}
        {item.replyNeeded && (
          <View style={styles.replyRibbon}>
            <Icon name="alert" size={12} color="#92400E" />
            <Text style={styles.replyRibbonText}>Your reply needed</Text>
          </View>
        )}

        <View style={styles.cardBody}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title} numberOfLines={1}>
                {item.listingName}
              </Text>
              <Text style={styles.subText}>
                {item.categoryLabel} · {item.sellerLabel}
              </Text>
            </View>
            <StatusPill status={item.status} role="buyer" />
          </View>

          {item.placedByAdmin && (
            <View style={styles.adminChip}>
              <Icon name="shield" size={11} color={T.navy} />
              <Text style={styles.adminChipText}>Placed by admin</Text>
            </View>
          )}

          {/* My Price × Quantity = Total (§7) */}
          <View style={styles.termsBox}>
            <Text style={styles.termsMain}>
              ₹{item.pricePerUnit.toLocaleString('en-IN')}/{item.uom} ×{' '}
              {item.quantityRequested} {item.uom} ={' '}
              <Text style={styles.termsTotal}>
                ₹{item.totalAmount.toLocaleString('en-IN')}
              </Text>
            </Text>

            {/* Counter Terms (§7: "Seller countered: ₹{p} × {q}") */}
            {item.counterPricePerUnit > 0 && (
              <View style={styles.counterRow}>
                <Icon name="repeat" size={12} color="#6B21A8" />
                <Text style={styles.counterText}>
                  Seller countered: ₹{item.counterPricePerUnit.toLocaleString('en-IN')} ×{' '}
                  {item.counterQuantity} {item.uom}
                </Text>
              </View>
            )}

            {/* Allocated Quantity once won (§7) */}
            {item.isWon && (
              <Text style={styles.allocatedText}>
                Allocated quantity: {item.quantityAllocated} {item.uom}
              </Text>
            )}

            <Text style={styles.metaTime}>Updated {item.updatedAt}</Text>
          </View>

          {/* Won Bid Downpayment State (§7 & §11) */}
          {item.isWon && (
            <View style={styles.dpBox}>
              {dp ? (
                dpStatus === 'paid' ? (
                  <View style={styles.rowBetween}>
                    <Text style={styles.dpPaidText}>✓ Downpayment received</Text>
                    <Button
                      label="View invoice"
                      size="sm"
                      variant="secondary"
                      onPress={() =>
                        dp.invoiceId
                          ? nav.navigate('InvoiceDetail', { invoiceId: dp.invoiceId })
                          : nav.navigate('InvoiceList', { initialSegment: 'Invoices' })
                      }
                    />
                  </View>
                ) : (
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dpDueText}>
                        Pay ₹{Number(dp.downpaymentAmount || 0).toLocaleString('en-IN')}
                      </Text>
                      {dpDueSecs > 0 && <CountdownTimer seedSeconds={dpDueSecs} compact />}
                    </View>
                    <Button
                      label="Pay Downpayment"
                      size="sm"
                      onPress={() =>
                        nav.navigate('DownpaymentDetail', {
                          dealId: dp.dealId,
                          deal: dp,
                        })
                      }
                    />
                  </View>
                )
              ) : (
                <View style={styles.rowBetween}>
                  <Text style={styles.dpDueText}>Downpayment due — open Payments</Text>
                  <Button
                    label="Open Payments"
                    size="sm"
                    onPress={() =>
                      item.dealId
                        ? nav.navigate('DownpaymentDetail', {
                            dealId: String(item.dealId),
                          })
                        : nav.navigate('InvoiceList', { initialSegment: 'Downpayments' })
                    }
                  />
                </View>
              )}
            </View>
          )}

          {/* Actions for Pending / Countered / Negotiating (§7) */}
          {(item.isPending || item.isCounterOrNeg) && (
            <View style={styles.actionsRow}>
              {item.isPending && (
                <>
                  <Button
                    label="Edit"
                    size="sm"
                    variant="secondary"
                    onPress={() => setEditingBid(item)}
                  />
                  <Button
                    label="Cancel bid"
                    size="sm"
                    variant="danger"
                    onPress={() => handleCancelBid(item)}
                  />
                </>
              )}
              <Button
                label="Open chat"
                size="sm"
                onPress={() =>
                  nav.navigate('Negotiation', {
                    sourceType: 1,
                    sourceId: item.id,
                    threadId: item.threadId,
                    counterpartyName: item.sellerLabel,
                    itemTitle: item.listingName,
                    unit: item.uom,
                  })
                }
              />
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <AppBar />
      <SegTabs
        tabs={['Active', 'Won', 'Closed']}
        active={tab}
        onSelect={t => setTab(t as TabKey)}
      />

      {loading && bids.length === 0 ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={T.navy} />
          <Text style={styles.subText}>Loading your bids & purchases…</Text>
        </View>
      ) : (
        <FlatList
          data={tabItems}
          keyExtractor={it => String(it.id)}
          renderItem={renderCard}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadAll(true);
              }}
              tintColor={T.navy}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconWrap}>
                <Icon name="gavel" size={26} color={T.navy} />
              </View>
              <Text style={styles.emptyTitle}>No {tab.toLowerCase()} bids yet</Text>
              <Text style={styles.emptySub}>
                Browse live listings in the Market to place bids or buy directly.
              </Text>
              <Button
                label="Browse Market"
                onPress={() => nav.navigate('BuyerTabs', { screen: 'Market' })}
              />
            </View>
          }
        />
      )}

      {/* Edit Pending Bid Modal (§7) */}
      <PlaceBidModal
        visible={Boolean(editingBid)}
        item={
          editingBid
            ? {
                id: editingBid.listingId,
                name: editingBid.listingName,
                uom: editingBid.uom,
                pricePerUnit: editingBid.pricePerUnit,
                quantity: editingBid.raw?.listingQuantity || editingBid.quantityRequested * 2,
                remainingQuantity:
                  editingBid.raw?.remainingQuantity ||
                  editingBid.raw?.listingQuantity ||
                  Math.max(editingBid.quantityRequested, 1000),
                allowPartialBids: editingBid.raw?.allowPartialBids !== false,
                minBidQuantity: editingBid.raw?.minBidQuantity || 1,
              }
            : null
        }
        editBid={
          editingBid
            ? {
                id: editingBid.id,
                pricePerUnit: editingBid.pricePerUnit,
                quantityRequested: editingBid.quantityRequested,
                note: editingBid.raw?.note,
              }
            : null
        }
        onClose={() => setEditingBid(null)}
        onSuccess={() => loadAll(true)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  listContent: { padding: 16, gap: 12, paddingBottom: 32 },

  card: {
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    overflow: 'hidden',
  },
  accent: { height: 3, backgroundColor: T.navy },
  replyRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 5,
    backgroundColor: '#FEF3C7',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  replyRibbonText: { fontSize: 11, fontWeight: '900', color: '#92400E' },

  cardBody: { padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 15, fontWeight: '800', color: T.text1 },
  subText: { fontSize: 12, color: T.text2, fontWeight: '600' },

  adminChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: `${T.navy}10`,
  },
  adminChipText: { fontSize: 10, fontWeight: '800', color: T.navy },

  directSalePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#DCFCE7',
  },
  directSalePillText: { fontSize: 11, fontWeight: '800', color: '#15803D' },

  termsBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 6,
  },
  termsMain: { fontSize: 14, fontWeight: '700', color: T.text1 },
  termsTotal: { fontSize: 16, fontWeight: '900', color: T.navy },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#F3E8FF',
  },
  counterText: { fontSize: 13, fontWeight: '800', color: '#6B21A8' },
  allocatedText: { fontSize: 12, fontWeight: '800', color: T.green },
  metaTime: { fontSize: 11, color: T.text3, fontWeight: '600' },

  dpBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  dpDueText: { fontSize: 13, fontWeight: '800', color: '#92400E' },
  dpPaidText: { fontSize: 13, fontWeight: '800', color: T.green },

  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 10 },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19 },
});
