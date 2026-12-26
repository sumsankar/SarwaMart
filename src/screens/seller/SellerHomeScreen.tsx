import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  FlatList,
  RefreshControl,
  Image,
  TextInput,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { KpiGridSkeleton, ListCardSkeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';
import {
  DashboardMetricKey,
  getSellerCategories,
  getSellerDashboardDrilldown,
  getSellerDashboardOverview,
  getSellerProductTypeLabel,
  isSellerAqua,
  getMyTopListings,
  getOpenBuyerRequests,
  getEffectiveListingStatus,
} from '../../services/sellerService';
import { getReceivedBids } from '../../services/negotiationService';
import { fetchInvoices } from '../../services/invoiceService';

type Nav = NativeStackNavigationProp<RootStackParams>;

type DatePreset = 'Today' | '7 days' | '30 days' | 'This month' | 'Custom';
const DATE_PRESETS: DatePreset[] = ['Today', '7 days', '30 days', 'This month', 'Custom'];

function computeDateRange(preset: DatePreset, customFrom: string, customTo: string): { from?: string; to?: string } {
  const now = new Date();
  const toIsoDate = (d: Date) => d.toISOString().split('T')[0];

  if (preset === 'Today') {
    const today = toIsoDate(now);
    return { from: today, to: today };
  }
  if (preset === '7 days') {
    const start = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
    return { from: toIsoDate(start), to: toIsoDate(now) };
  }
  if (preset === '30 days') {
    const start = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
    return { from: toIsoDate(start), to: toIsoDate(now) };
  }
  if (preset === 'This month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toIsoDate(start), to: toIsoDate(now) };
  }
  return {
    from: customFrom.trim() || undefined,
    to: customTo.trim() || undefined,
  };
}

const fmtINR = (val: number) => `₹${Math.round(val || 0).toLocaleString('en-IN')}`;

export const SellerHomeScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const { setSelectedItem, setSelectedRequest, apiBaseUrl, token, user, fetchUserProfile } = useAppStore();

  const [refreshing, setRefreshing] = useState(false);
  const [loadingDashboard, setLoadingDashboard] = useState(true);

  // Filter state
  const [datePreset, setDatePreset] = useState<DatePreset>('30 days');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [showCustomDateModal, setShowCustomDateModal] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [showCategorySheet, setShowCategorySheet] = useState(false);

  // Dashboard Overview KPIs
  const [kpis, setKpis] = useState({
    activeListings: 0,
    bidsReceived: 0,
    proposalsSubmitted: 0,
    settledSalesRevenue: 0,
  });

  // Sales Pipeline counts (4 stages per §4.7)
  const [pipeline, setPipeline] = useState({
    offerAccepted: 0,
    downpaymentVerified: 0,
    contractAndDispatch: 0,
    invoiceSettled: 0,
  });

  // Needs Attention state (§4.4)
  const [attention, setAttention] = useState({
    bidsAwaitingReply: 0,
    buyerCounters: 0,
    dealsAwaitingDownpayment: 0,
    earliestDownpaymentSeconds: 0,
    disputedInvoices: 0,
  });

  // Live Listings & Buyer Requests
  const [liveListings, setLiveListings] = useState<any[]>([]);
  const [buyerRequests, setBuyerRequests] = useState<any[]>([]);

  // Drilldown Bottom Sheet state (§4.3)
  const [drilldownMetric, setDrilldownMetric] = useState<DashboardMetricKey | null>(null);
  const [drilldownTitle, setDrilldownTitle] = useState('');
  const [drilldownItems, setDrilldownItems] = useState<any[]>([]);
  const [loadingDrilldown, setLoadingDrilldown] = useState(false);

  const sellerCategories = useMemo(() => getSellerCategories(user), [user]);
  const selectedCategoryName = useMemo(() => {
    if (!selectedCategoryId) return 'All categories';
    return sellerCategories.find(c => c.id === selectedCategoryId)?.name || 'Selected category';
  }, [selectedCategoryId, sellerCategories]);

  const productTypeLabel = getSellerProductTypeLabel(user);
  const aqua = isSellerAqua(user);
  const sellerName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Seller');
  const firstName = sellerName.split(' ')[0] || 'Seller';
  const branchName = user?.branchName || 'SarwaMart Branch';

  const loadDashboardAll = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoadingDashboard(true);

    const range = computeDateRange(datePreset, customFrom, customTo);

    try {
      // 1. Load Top / Mine Listings
      const listingsPromise = getMyTopListings(token, apiBaseUrl).catch(() => ({ items: [] }));

      // 2. Load Open Buyer Requests filtered by seller's productTypeId
      const requestsPromise = getOpenBuyerRequests(token, apiBaseUrl, {
        page: 1,
        pageSize: 10,
        productTypeId: user?.productTypeId ? String(user.productTypeId) : undefined,
        categoryId: selectedCategoryId || undefined,
      }).catch(() => ({ items: [] }));

      // 3. Load Dashboard Overview
      const overviewPromise = getSellerDashboardOverview(token, apiBaseUrl, {
        from: range.from,
        to: range.to,
        categoryId: selectedCategoryId || undefined,
      }).catch(() => null);

      // 4. Load Received Bids & Invoices for Needs Attention fallback/enrichment
      const bidsPromise = getReceivedBids(token, apiBaseUrl, undefined, 1, 50).catch(() => ({ items: [] }));
      const invoicesPromise = fetchInvoices(token, apiBaseUrl, {
        page: 1,
        pageSize: 20,
        direction: 'Receivable',
      }).catch(() => ({ items: [] }));

      const [listingsRes, requestsRes, overviewRes, bidsRes, invoicesRes] = await Promise.all([
        listingsPromise,
        requestsPromise,
        overviewPromise,
        bidsPromise,
        invoicesPromise,
      ]);

      // Parse listings
      const rawListings = Array.isArray(listingsRes)
        ? listingsRes
        : listingsRes?.items || listingsRes?.data || listingsRes?.listings || [];
      const mappedListings = rawListings.slice(0, 10).map((item: any, idx: number) => {
        const totalQty = Number(item.quantity ?? item.totalQuantity ?? 0);
        const remQty = Number(item.remainingQuantity ?? item.availableQuantity ?? totalQty);
        const uom = item.uom || 'kg';
        const price = Number(item.askingPrice ?? item.pricePerUnit ?? item.price ?? 0);
        const expiresAt = item.expiresAt || item.expiryDate;
        const expSecs = expiresAt
          ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
          : 86400;
        const primaryImg =
          item.primaryImageUrl ||
          item.imageUrl ||
          item.defaultImageThumbnailUrl ||
          (Array.isArray(item.images) && item.images.length > 0
            ? (item.images.find((im: any) => im.isPrimary)?.url || item.images[0]?.url || item.images[0]?.imageUrl)
            : null);

        return {
          ...item,
          id: String(item.id || item.listingId || idx),
          itemNo: item.itemNo || item.listingNumber || item.code || undefined,
          name: item.name || item.productName || item.title || 'Seafood Listing',
          sub: item.subcategoryName || item.categoryName || 'Fish',
          totalQty,
          remQty,
          uom,
          qty: `${remQty} / ${totalQty} ${uom}`,
          askingPrice: price,
          price: `₹${price.toLocaleString('en-IN')}/${uom}`,
          status: getEffectiveListingStatus(item),
          bids: Number(item.bidsCount ?? item.bidCount ?? item.bids ?? 0),
          primaryImg,
          expSecs,
          region: item.region || item.location || branchName,
        };
      });
      setLiveListings(mappedListings);

      // Parse buyer requests
      const rawRequests = Array.isArray(requestsRes)
        ? requestsRes
        : requestsRes?.items || requestsRes?.data || requestsRes?.requests || [];
      const mappedRequests = rawRequests
        .filter((r: any) => {
          if (user?.productTypeId && r.productTypeId) {
            return String(r.productTypeId).toLowerCase() === String(user.productTypeId).toLowerCase();
          }
          return true;
        })
        .slice(0, 10)
        .map((r: any, idx: number) => {
          const uom = r.uom || 'kg';
          const remQty = Number(r.remainingQuantity ?? r.quantity ?? 0);
          const targetPrice = Number(r.targetPrice ?? r.expectedPrice ?? r.pricePerUnit ?? 0);
          const expiresAt = r.expiresAt || r.validUntil;
          const expSecs = expiresAt
            ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
            : 43200;
          const anonBuyer =
            r.buyerCode ||
            r.anonymizedBuyer ||
            (r.buyerId ? `Buyer #${String(r.buyerId).slice(-4).toUpperCase()}` : `Buyer #${4200 + idx}`);

          return {
            ...r,
            id: String(r.id || r.requestId || idx),
            buyer: anonBuyer,
            product: r.name || r.productName || r.title || 'Buyer Requirement',
            sub: r.subcategoryName || r.categoryName || 'Seafood',
            remQty,
            uom,
            qty: `${remQty} ${uom}`,
            targetPrice,
            price: targetPrice > 0 ? `₹${targetPrice.toLocaleString('en-IN')}/${uom}` : 'Open price',
            loc: r.region || r.location || 'India',
            expSecs,
            note: r.description || r.note || '',
          };
        });
      setBuyerRequests(mappedRequests);

      // Parse received bids & invoices for Needs Attention + fallback KPIs
      const rawBids = Array.isArray(bidsRes)
        ? bidsRes
        : bidsRes?.items || bidsRes?.data || bidsRes?.bids || [];
      const rawInvoices = Array.isArray(invoicesRes)
        ? invoicesRes
        : invoicesRes?.items || invoicesRes?.data || invoicesRes?.invoices || [];

      const pendingBidsCount = rawBids.filter((b: any) => {
        const s = String(b.status || '').toLowerCase();
        return s === 'pending' || s === 'open';
      }).length;

      const buyerCounterCount = rawBids.filter((b: any) => {
        const s = String(b.status || '').toLowerCase();
        return s.includes('buyercounter') || (s.includes('counter') && String(b.counterBy || '').toLowerCase() === 'buyer');
      }).length;

      const awaitingDownpaymentBids = rawBids.filter((b: any) => {
        const s = String(b.status || '').toLowerCase();
        return s === 'accepted' || s === 'partiallyaccepted' || s.includes('awaitingdownpayment');
      });

      let earliestDpSecs = 0;
      if (awaitingDownpaymentBids.length > 0) {
        const first = awaitingDownpaymentBids[0];
        const dueStr = first.downpaymentDueAt || first.paymentDueAt;
        if (dueStr) {
          earliestDpSecs = Math.max(0, Math.floor((new Date(dueStr).getTime() - Date.now()) / 1000));
        } else if (first.acceptedAt || first.updatedAt) {
          const accTime = new Date(first.acceptedAt || first.updatedAt).getTime();
          earliestDpSecs = Math.max(0, Math.floor((accTime + 60 * 60 * 1000 - Date.now()) / 1000));
        } else {
          earliestDpSecs = 3600;
        }
      }

      const disputedInvCount = rawInvoices.filter((inv: any) =>
        String(inv.status || '').toLowerCase().includes('disput')
      ).length;
      const settledInvoices = rawInvoices.filter((inv: any) =>
        /settle|paid|complete/i.test(String(inv.status || ''))
      );
      const settledRevenueFallback = settledInvoices.reduce(
        (sum: number, inv: any) => sum + Number(inv.totalAmount ?? inv.amount ?? 0),
        0
      );

      // Populate KPIs from overview API or computed live data
      const liveListingsCount = mappedListings.filter(
        (l: any) => l.status === 'Live' || l.status === 'PartiallyAllocated'
      ).length;

      setKpis({
        activeListings: Number(
          overviewRes?.activeListings ??
            overviewRes?.activeListingsCount ??
            overviewRes?.kpis?.activeListings ??
            liveListingsCount
        ),
        bidsReceived: Number(
          overviewRes?.bidsReceived ??
            overviewRes?.bidsReceivedCount ??
            overviewRes?.kpis?.bidsReceived ??
            rawBids.length
        ),
        proposalsSubmitted: Number(
          overviewRes?.proposalsSubmitted ??
            overviewRes?.proposalsSubmittedCount ??
            overviewRes?.kpis?.proposalsSubmitted ??
            0
        ),
        settledSalesRevenue: Number(
          overviewRes?.settledSalesRevenue ??
            overviewRes?.settledSales ??
            overviewRes?.totalRevenue ??
            overviewRes?.kpis?.settledSales ??
            settledRevenueFallback
        ),
      });

      setPipeline({
        offerAccepted: Number(
          overviewRes?.pipeline?.offerAccepted ??
            overviewRes?.offerAcceptedCount ??
            awaitingDownpaymentBids.length
        ),
        downpaymentVerified: Number(
          overviewRes?.pipeline?.downpaymentVerified ??
            overviewRes?.downpaymentVerifiedCount ??
            0
        ),
        contractAndDispatch: Number(
          overviewRes?.pipeline?.contractAndDispatch ??
            overviewRes?.contractConfirmedCount ??
            0
        ),
        invoiceSettled: Number(
          overviewRes?.pipeline?.invoiceSettled ??
            overviewRes?.settledInvoicesCount ??
            settledInvoices.length
        ),
      });

      setAttention({
        bidsAwaitingReply: Number(overviewRes?.needsAttention?.bidsAwaitingReply ?? pendingBidsCount),
        buyerCounters: Number(overviewRes?.needsAttention?.buyerCounters ?? buyerCounterCount),
        dealsAwaitingDownpayment: Number(
          overviewRes?.needsAttention?.dealsAwaitingDownpayment ?? awaitingDownpaymentBids.length
        ),
        earliestDownpaymentSeconds: earliestDpSecs,
        disputedInvoices: Number(overviewRes?.needsAttention?.disputedInvoices ?? disputedInvCount),
      });
    } catch (err) {
      console.warn('[SellerHomeScreen] loadDashboardAll error:', err);
    } finally {
      setLoadingDashboard(false);
      setRefreshing(false);
    }
  }, [token, apiBaseUrl, datePreset, customFrom, customTo, selectedCategoryId, user?.productTypeId, branchName]);

  useEffect(() => {
    if (!user?.productTypeName) {
      fetchUserProfile();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadDashboardAll();
  }, [loadDashboardAll]);

  const openDrilldown = async (metric: DashboardMetricKey, title: string) => {
    setDrilldownMetric(metric);
    setDrilldownTitle(title);
    setLoadingDrilldown(true);
    setDrilldownItems([]);

    try {
      const range = computeDateRange(datePreset, customFrom, customTo);
      const data = await getSellerDashboardDrilldown(token, apiBaseUrl, metric, {
        from: range.from,
        to: range.to,
        categoryId: selectedCategoryId || undefined,
        page: 1,
        pageSize: 20,
      });
      const list = Array.isArray(data)
        ? data
        : data?.items || data?.data || data?.rows || [];
      setDrilldownItems(list);
    } catch (e) {
      // Fallback to local items when drilldown endpoint is empty/unavailable
      if (metric === 'active-listings') {
        setDrilldownItems(liveListings);
      } else {
        setDrilldownItems([]);
      }
    } finally {
      setLoadingDrilldown(false);
    }
  };

  const handleDrilldownRowPress = (row: any) => {
    const metric = drilldownMetric;
    setDrilldownMetric(null);
    if (metric === 'active-listings') {
      setSelectedItem(row);
      nav.navigate('ItemDetailSeller', { listingId: String(row.id || row.listingId), item: row });
    } else if (metric === 'bids-received') {
      nav.navigate('Negotiation', {
        sourceType: 1,
        sourceId: String(row.id || row.bidId),
        itemTitle: row.listingName || row.productName,
      });
    } else if (metric === 'proposals-submitted') {
      nav.navigate('Negotiation', {
        sourceType: 2,
        sourceId: String(row.id || row.proposalId),
        itemTitle: row.requestName || row.productName,
      });
    } else if (metric === 'settled-sales') {
      nav.navigate('InvoiceDetail', { invoiceId: String(row.id || row.invoiceId), invoice: row });
    }
  };

  const handleDrilldownViewAll = () => {
    const metric = drilldownMetric;
    setDrilldownMetric(null);
    if (metric === 'active-listings' || metric === 'bids-received') {
      nav.navigate('SellerTabs', { screen: 'My Listings' });
    } else if (metric === 'proposals-submitted') {
      nav.navigate('SellerTabs', { screen: 'Proposals' });
    } else if (metric === 'settled-sales') {
      nav.navigate('SellerTabs', { screen: 'Invoices' });
    }
  };

  const totalAttentionCount =
    attention.bidsAwaitingReply +
    attention.buyerCounters +
    attention.dealsAwaitingDownpayment +
    attention.disputedInvoices;

  return (
    <View style={styles.container}>
      <AppBar showCreateListing />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDashboardAll(true)}
            tintColor={T.navy}
          />
        }
      >
        {/* §4.1 Top Greeting Block */}
        <View style={styles.greetingBar}>
          <View style={styles.greetingLeft}>
            <Text style={styles.greetingTitle} numberOfLines={1}>
              Hello, {firstName}
            </Text>
            <View style={styles.greetingChips}>
              <View style={[styles.ptChip, { backgroundColor: aqua ? '#CCFBF1' : '#E0F2FE' }]}>
                <Text style={[styles.ptChipText, { color: aqua ? '#0F766E' : T.navy }]}>
                  {aqua ? '🦐 ' : '🐟 '}
                  {productTypeLabel}
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.branchTag}>
            <Icon name="mapPin" size={12} color={T.navy} />
            <Text style={styles.branchTagText} numberOfLines={1}>
              {branchName}
            </Text>
          </View>
        </View>

        {/* §4.2 Filter Bar (Date Range + Category Filter) */}
        <View style={styles.filterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScroll}
          >
            {DATE_PRESETS.map(preset => {
              const active = datePreset === preset;
              return (
                <TouchableOpacity
                  key={preset}
                  onPress={() => {
                    if (preset === 'Custom') {
                      setDatePreset('Custom');
                      setShowCustomDateModal(true);
                    } else {
                      setDatePreset(preset);
                    }
                  }}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {preset}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <View style={styles.filterDivider} />

            <TouchableOpacity
              onPress={() => setShowCategorySheet(true)}
              style={[
                styles.filterChip,
                Boolean(selectedCategoryId) && styles.filterChipActive,
              ]}
              activeOpacity={0.8}
            >
              <Icon
                name="fish"
                size={12}
                color={selectedCategoryId ? '#fff' : T.navy}
              />
              <Text
                style={[
                  styles.filterChipText,
                  Boolean(selectedCategoryId) && styles.filterChipTextActive,
                ]}
              >
                {selectedCategoryName}
              </Text>
              <Icon
                name="chevronD"
                size={12}
                color={selectedCategoryId ? '#fff' : T.text3}
              />
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* §4.3 Summary Tiles (2x2 Grid) */}
        {loadingDashboard ? (
          <KpiGridSkeleton />
        ) : (
        <View style={styles.kpiGrid}>
          {[
            {
              key: 'active-listings' as DashboardMetricKey,
              label: 'Active listings',
              val: String(kpis.activeListings),
              sub: 'Live & partially sold',
              icon: 'package',
              color: T.navy,
            },
            {
              key: 'bids-received' as DashboardMetricKey,
              label: 'Bids received',
              val: String(kpis.bidsReceived),
              sub: 'In selected period',
              icon: 'gavel',
              color: T.amber,
            },
            {
              key: 'proposals-submitted' as DashboardMetricKey,
              label: 'Proposals submitted',
              val: String(kpis.proposalsSubmitted),
              sub: 'On buyer requests',
              icon: 'send',
              color: T.info,
            },
            {
              key: 'settled-sales' as DashboardMetricKey,
              label: 'Settled sales revenue',
              val: fmtINR(kpis.settledSalesRevenue),
              sub: 'Paid invoices',
              icon: 'invoice',
              color: T.green,
            },
          ].map(tile => (
            <TouchableOpacity
              key={tile.key}
              style={styles.kpiTile}
              activeOpacity={0.85}
              onPress={() => openDrilldown(tile.key, tile.label)}
            >
              <View style={styles.kpiTop}>
                <View style={[styles.kpiIconBox, { backgroundColor: `${tile.color}15` }]}>
                  <Icon name={tile.icon} size={16} color={tile.color} />
                </View>
                <Icon name="chevronR" size={14} color={T.text3} />
              </View>
              <Text style={styles.kpiValue} numberOfLines={1}>
                {loadingDashboard ? '—' : tile.val}
              </Text>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                {tile.label}
              </Text>
              <Text style={styles.kpiSub} numberOfLines={1}>
                {tile.sub}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        )}

        {/* §4.4 "Needs Attention" Block */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Needs Attention</Text>
            {totalAttentionCount > 0 && (
              <View style={styles.attentionCountPill}>
                <Text style={styles.attentionCountText}>{totalAttentionCount} pending</Text>
              </View>
            )}
          </View>

          {totalAttentionCount === 0 ? (
            <View style={styles.caughtUpCard}>
              <View style={styles.caughtUpIcon}>
                <Icon name="checkCircle" size={18} color={T.green} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.caughtUpTitle}>All caught up</Text>
                <Text style={styles.caughtUpSub}>
                  No pending bids, buyer counters, or disputed invoices right now.
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.attentionList}>
              {attention.bidsAwaitingReply > 0 && (
                <TouchableOpacity
                  style={styles.attentionRow}
                  activeOpacity={0.85}
                  onPress={() => nav.navigate('SellerTabs', { screen: 'My Listings' })}
                >
                  <View style={[styles.attentionIcon, { backgroundColor: `${T.amber}18` }]}>
                    <Icon name="gavel" size={16} color={T.amber} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attentionRowTitle}>
                      {attention.bidsAwaitingReply} {attention.bidsAwaitingReply === 1 ? 'bid awaiting' : 'bids awaiting'} your reply
                    </Text>
                    <Text style={styles.attentionRowSub}>Tap to review and accept, counter, or decline</Text>
                  </View>
                  <Icon name="chevronR" size={16} color={T.amber} />
                </TouchableOpacity>
              )}

              {attention.buyerCounters > 0 && (
                <TouchableOpacity
                  style={styles.attentionRow}
                  activeOpacity={0.85}
                  onPress={() => nav.navigate('SellerTabs', { screen: 'My Listings' })}
                >
                  <View style={[styles.attentionIcon, { backgroundColor: '#F3E8FF' }]}>
                    <Icon name="repeat" size={16} color="#7E22CE" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attentionRowTitle}>
                      {attention.buyerCounters} counter-offer{attention.buyerCounters === 1 ? '' : 's'} from buyers
                    </Text>
                    <Text style={styles.attentionRowSub}>Your turn to respond in negotiation</Text>
                  </View>
                  <Icon name="chevronR" size={16} color="#7E22CE" />
                </TouchableOpacity>
              )}

              {attention.dealsAwaitingDownpayment > 0 && (
                <TouchableOpacity
                  style={styles.attentionRow}
                  activeOpacity={0.85}
                  onPress={() => nav.navigate('SellerTabs', { screen: 'My Listings' })}
                >
                  <View style={[styles.attentionIcon, { backgroundColor: `${T.info}18` }]}>
                    <Icon name="clock" size={16} color={T.info} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attentionRowTitle}>
                      {attention.dealsAwaitingDownpayment} deal{attention.dealsAwaitingDownpayment === 1 ? '' : 's'} awaiting buyer downpayment
                    </Text>
                    <Text style={styles.attentionRowSub}>60-minute buyer settlement window active</Text>
                  </View>
                  {attention.earliestDownpaymentSeconds > 0 ? (
                    <CountdownTimer seedSeconds={attention.earliestDownpaymentSeconds} compact />
                  ) : (
                    <Icon name="chevronR" size={16} color={T.info} />
                  )}
                </TouchableOpacity>
              )}

              {attention.disputedInvoices > 0 && (
                <TouchableOpacity
                  style={styles.attentionRow}
                  activeOpacity={0.85}
                  onPress={() => nav.navigate('InvoiceList', { initialTab: 'Disputed' })}
                >
                  <View style={[styles.attentionIcon, { backgroundColor: `${T.danger}18` }]}>
                    <Icon name="alert" size={16} color={T.danger} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attentionRowTitle}>
                      {attention.disputedInvoices} disputed invoice{attention.disputedInvoices === 1 ? '' : 's'}
                    </Text>
                    <Text style={styles.attentionRowSub}>View invoice details and contact your branch</Text>
                  </View>
                  <Icon name="chevronR" size={16} color={T.danger} />
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* §4.5 "My Live Listings" Horizontal Carousel */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text style={styles.sectionTitle}>My Live Listings</Text>
              <Text style={styles.sectionSubtitle}>Active stock open for buyers</Text>
            </View>
            <TouchableOpacity
              onPress={() => nav.navigate('SellerTabs', { screen: 'My Listings' })}
              style={styles.viewAllBtn}
            >
              <Text style={styles.viewAllText}>View all →</Text>
            </TouchableOpacity>
          </View>

          {liveListings.length === 0 ? (
            <Card style={styles.emptyCarouselCard}>
              <View style={styles.emptyCarouselInner}>
                <View style={styles.emptyIconCircle}>
                  <Icon name="package" size={24} color={T.navy} />
                </View>
                <Text style={styles.emptyCardTitle}>You have no live listings</Text>
                <Text style={styles.emptyCardSub}>
                  List your {productTypeLabel.toLowerCase()} harvest to start receiving bids and direct orders.
                </Text>
                <Button
                  label="+ Create your first listing"
                  onPress={() => nav.navigate('CreateItem', { mode: 'create' })}
                  size="sm"
                  style={{ marginTop: 8 }}
                />
              </View>
            </Card>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalScroll}
            >
              {liveListings.map(item => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.listingCard}
                  activeOpacity={0.88}
                  onPress={() => {
                    setSelectedItem(item);
                    nav.navigate('ItemDetailSeller', { listingId: item.id, item });
                  }}
                >
                  <View style={styles.listingCardAccent} />
                  <View style={styles.listingCardBody}>
                    <View style={styles.listingTopRow}>
                      <View style={styles.listingThumb}>
                        {item.primaryImg && String(item.primaryImg).startsWith('http') ? (
                          <Image source={{ uri: item.primaryImg }} style={styles.listingThumbImg} />
                        ) : (
                          <Text style={{ fontSize: 28 }}>{productIcon(item.sub || item.name)}</Text>
                        )}
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        {item.itemNo ? (
                          <Text style={styles.itemNoText} numberOfLines={1}>
                            {item.itemNo}
                          </Text>
                        ) : null}
                        <Text style={styles.listingName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.listingSub} numberOfLines={1}>
                          {item.sub}
                        </Text>
                      </View>
                      <StatusPill status={item.status} />
                    </View>

                    <View style={styles.listingPriceRow}>
                      <View>
                        <Text style={styles.listingPrice}>{item.price}</Text>
                        <Text style={styles.listingStock}>
                          {item.remQty} / {item.totalQty} {item.uom} left
                        </Text>
                      </View>
                      {item.bids > 0 && (
                        <View style={styles.bidCountPill}>
                          <Icon name="gavel" size={11} color="#fff" />
                          <Text style={styles.bidCountText}>
                            {item.bids} {item.bids === 1 ? 'bid' : 'bids'}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.listingFooterRow}>
                      <Text style={styles.expiresLabel}>Expires in</Text>
                      <CountdownTimer seedSeconds={item.expSecs || 43200} compact />
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        {/* §4.6 "New Buyer Requests" Horizontal Carousel */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text style={styles.sectionTitle}>New Buyer Requests</Text>
              <Text style={styles.sectionSubtitle}>Open {productTypeLabel} requirements</Text>
            </View>
            <TouchableOpacity
              onPress={() => nav.navigate('SellerTabs', { screen: 'Requests' })}
              style={styles.viewAllBtn}
            >
              <Text style={styles.viewAllText}>View all →</Text>
            </TouchableOpacity>
          </View>

          {buyerRequests.length === 0 ? (
            <Card style={styles.emptyCarouselCard}>
              <View style={styles.emptyCarouselInner}>
                <Icon name="search" size={22} color={T.amber} />
                <Text style={styles.emptyCardTitle}>No open buyer requests right now</Text>
                <Text style={styles.emptyCardSub}>
                  We will notify you when buyers post new {productTypeLabel.toLowerCase()} requirements.
                </Text>
              </View>
            </Card>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalScroll}
            >
              {buyerRequests.map(req => (
                <TouchableOpacity
                  key={req.id}
                  style={styles.requestCard}
                  activeOpacity={0.88}
                  onPress={() => {
                    setSelectedRequest(req);
                    nav.navigate('BuyerRequestDetail', { requestId: req.id, request: req });
                  }}
                >
                  <View style={[styles.listingCardAccent, { backgroundColor: T.amber }]} />
                  <View style={styles.listingCardBody}>
                    <View style={styles.reqHeaderRow}>
                      <View style={styles.reqBuyerBadge}>
                        <Text style={styles.reqBuyerBadgeText}>{req.buyer}</Text>
                      </View>
                      <View style={styles.reqLocRow}>
                        <Icon name="mapPin" size={11} color={T.text3} />
                        <Text style={styles.reqLocText} numberOfLines={1}>
                          {req.loc}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.reqProductRow}>
                      <View style={styles.reqEmojiBox}>
                        <Text style={{ fontSize: 26 }}>{productIcon(req.sub || req.product)}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.listingName} numberOfLines={1}>
                          {req.product}
                        </Text>
                        <Text style={styles.listingSub} numberOfLines={1}>
                          {req.sub} · {req.qty} needed
                        </Text>
                      </View>
                    </View>

                    <View style={styles.reqPriceStrip}>
                      <View>
                        <Text style={styles.reqPriceLabel}>Target Price</Text>
                        <Text style={styles.reqPriceVal}>{req.price}</Text>
                      </View>
                      <CountdownTimer seedSeconds={req.expSecs || 28800} compact />
                    </View>

                    <Button
                      label="Submit proposal"
                      size="sm"
                      fullWidth
                      onPress={() => {
                        setSelectedRequest(req);
                        nav.navigate('BuyerRequestDetail', {
                          requestId: req.id,
                          request: req,
                          openProposalSheet: true,
                        });
                      }}
                    />
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        {/* §4.7 Sales Pipeline (Compact 4-Step Strip) */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Sales Pipeline</Text>
          <Card style={styles.pipelineCard}>
            <View style={styles.pipelineRow}>
              {[
                { step: '1', label: 'Offer accepted', count: pipeline.offerAccepted, color: T.amber },
                { step: '2', label: 'Downpayment verified', count: pipeline.downpaymentVerified, color: T.info },
                { step: '3', label: 'Contract & dispatch', count: pipeline.contractAndDispatch, color: T.navy },
                { step: '4', label: 'Invoice settled', count: pipeline.invoiceSettled, color: T.green },
              ].map((s, idx) => (
                <React.Fragment key={s.step}>
                  <View style={styles.pipelineStep}>
                    <View style={[styles.pipelineCircle, { backgroundColor: `${s.color}18`, borderColor: s.color }]}>
                      <Text style={[styles.pipelineCount, { color: s.color }]}>{s.count}</Text>
                    </View>
                    <Text style={styles.pipelineLabel}>{s.label}</Text>
                  </View>
                  {idx < 3 && <View style={styles.pipelineConnector} />}
                </React.Fragment>
              ))}
            </View>
          </Card>
        </View>
      </ScrollView>

      {/* Category Filter Sheet */}
      <Modal
        visible={showCategorySheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCategorySheet(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setShowCategorySheet(false)}
          />
          <View style={styles.sheetContainer}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter by Category</Text>
              <TouchableOpacity onPress={() => setShowCategorySheet(false)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[styles.catOption, !selectedCategoryId && styles.catOptionActive]}
              onPress={() => {
                setSelectedCategoryId('');
                setShowCategorySheet(false);
              }}
            >
              <Text style={[styles.catOptionText, !selectedCategoryId && styles.catOptionTextActive]}>
                All categories
              </Text>
              {!selectedCategoryId && <Icon name="check" size={16} color={T.navy} />}
            </TouchableOpacity>
            {sellerCategories.map(cat => {
              const active = selectedCategoryId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.catOption, active && styles.catOptionActive]}
                  onPress={() => {
                    setSelectedCategoryId(cat.id);
                    setShowCategorySheet(false);
                  }}
                >
                  <Text style={[styles.catOptionText, active && styles.catOptionTextActive]}>
                    {cat.name}
                  </Text>
                  {active && <Icon name="check" size={16} color={T.navy} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* Custom Date Range Modal */}
      <Modal
        visible={showCustomDateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCustomDateModal(false)}
      >
        <View style={styles.sheetOverlay}>
          <View style={styles.customDateBox}>
            <Text style={styles.sheetTitle}>Custom Date Range</Text>
            <Text style={styles.customDateHint}>Enter dates in YYYY-MM-DD format</Text>
            <View style={{ gap: 10, marginVertical: 12 }}>
              <View>
                <Text style={styles.inputLabel}>From Date</Text>
                <TextInput
                  value={customFrom}
                  onChangeText={setCustomFrom}
                  placeholder="2026-01-01"
                  placeholderTextColor={T.text3}
                  style={styles.dateInput}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>To Date</Text>
                <TextInput
                  value={customTo}
                  onChangeText={setCustomTo}
                  placeholder="2026-12-31"
                  placeholderTextColor={T.text3}
                  style={styles.dateInput}
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                label="Cancel"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => setShowCustomDateModal(false)}
              />
              <Button
                label="Apply"
                style={{ flex: 1 }}
                onPress={() => {
                  setShowCustomDateModal(false);
                  loadDashboardAll();
                }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* §4.3 Drilldown Bottom Sheet */}
      <Modal
        visible={Boolean(drilldownMetric)}
        transparent
        animationType="slide"
        onRequestClose={() => setDrilldownMetric(null)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setDrilldownMetric(null)}
          />
          <View style={[styles.sheetContainer, { maxHeight: '75%' }]}>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>{drilldownTitle}</Text>
                <Text style={styles.customDateHint}>
                  {datePreset} · {selectedCategoryName}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setDrilldownMetric(null)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>

            {loadingDrilldown ? (
              <ListCardSkeleton count={3} compact style={{ paddingHorizontal: 0 }} />
            ) : (
              <FlatList
                data={drilldownItems}
                keyExtractor={(item, index) => String(item.id || index)}
                renderItem={({ item }) => {
                  const title =
                    item.name ||
                    item.productName ||
                    item.listingName ||
                    item.invoiceNumber ||
                    'Record';
                  const sub =
                    item.subcategoryName ||
                    item.buyerCode ||
                    item.counterParty ||
                    item.region ||
                    '';
                  const rightVal =
                    item.price ||
                    (item.askingPrice ? `₹${item.askingPrice}/${item.uom || 'kg'}` : '') ||
                    (item.pricePerUnit ? `₹${item.pricePerUnit}/${item.uom || 'kg'}` : '') ||
                    (item.totalAmount ? fmtINR(Number(item.totalAmount)) : '');

                  return (
                    <TouchableOpacity
                      style={styles.drilldownRow}
                      onPress={() => handleDrilldownRowPress(item)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.drilldownRowTitle} numberOfLines={1}>
                          {title}
                        </Text>
                        {sub ? (
                          <Text style={styles.drilldownRowSub} numberOfLines={1}>
                            {sub}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        {rightVal ? (
                          <Text style={styles.drilldownRowVal}>{rightVal}</Text>
                        ) : null}
                        {item.status ? <StatusPill status={item.status} /> : null}
                      </View>
                    </TouchableOpacity>
                  );
                }}
                ListEmptyComponent={
                  <View style={{ padding: 28, alignItems: 'center' }}>
                    <Text style={styles.customDateHint}>
                      No records found for this period.
                    </Text>
                  </View>
                }
              />
            )}

            <TouchableOpacity style={styles.drilldownFooterBtn} onPress={handleDrilldownViewAll}>
              <Text style={styles.drilldownFooterText}>View all →</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  greetingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: T.card,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    gap: 10,
  },
  greetingLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  greetingTitle: { fontSize: 18, fontWeight: '900', color: T.text1 },
  greetingChips: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ptChip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12 },
  ptChipText: { fontSize: 11, fontWeight: '800' },
  branchTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: `${T.navy}08`,
    maxWidth: 150,
  },
  branchTagText: { fontSize: 11, fontWeight: '700', color: T.navy },

  filterSection: { paddingTop: 10, paddingBottom: 4 },
  filterScroll: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  filterChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  filterChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  filterChipTextActive: { color: '#fff' },
  filterDivider: { width: 1, height: 20, backgroundColor: T.cardBorder, marginHorizontal: 2 },

  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
  kpiTile: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: T.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: T.cardBorder,
    ...T.shadowSoft,
  },
  kpiTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  kpiIconBox: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  kpiValue: { fontSize: 22, fontWeight: '900', color: T.text1, fontVariant: ['tabular-nums'] },
  kpiLabel: { fontSize: 12, fontWeight: '800', color: T.text1, marginTop: 2 },
  kpiSub: { fontSize: 11, color: T.text3, marginTop: 1 },

  sectionBlock: { paddingHorizontal: 16, marginTop: 18, gap: 10 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: T.text1 },
  sectionSubtitle: { fontSize: 11, color: T.text3, fontWeight: '600', marginTop: 1 },
  viewAllBtn: { paddingVertical: 4, paddingLeft: 8 },
  viewAllText: { fontSize: 12, fontWeight: '800', color: T.navy },

  attentionCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: `${T.amber}20`,
  },
  attentionCountText: { fontSize: 11, fontWeight: '800', color: T.amber },
  caughtUpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  caughtUpIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  caughtUpTitle: { fontSize: 13, fontWeight: '800', color: '#065F46' },
  caughtUpSub: { fontSize: 11, color: '#047857', marginTop: 1 },

  attentionList: { gap: 8 },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: T.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  attentionIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  attentionRowTitle: { fontSize: 13, fontWeight: '800', color: T.text1 },
  attentionRowSub: { fontSize: 11, color: T.text2, marginTop: 1 },

  horizontalScroll: { gap: 12, paddingRight: 8 },
  listingCard: {
    width: 280,
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    overflow: 'hidden',
  },
  requestCard: {
    width: 280,
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    overflow: 'hidden',
  },
  listingCardAccent: { height: 3, backgroundColor: T.navy },
  listingCardBody: { padding: 13, gap: 10 },
  listingTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  listingThumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: `${T.navy}08`,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  listingThumbImg: { width: '100%', height: '100%' },
  itemNoText: { fontSize: 10, fontWeight: '800', color: T.navy, letterSpacing: 0.3 },
  listingName: { fontSize: 15, fontWeight: '800', color: T.text1 },
  listingSub: { fontSize: 12, color: T.text2, fontWeight: '600' },
  listingPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    backgroundColor: T.bg,
  },
  listingPrice: { fontSize: 17, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  listingStock: { fontSize: 11, color: T.text2, fontWeight: '600', marginTop: 1 },
  bidCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: T.amber,
  },
  bidCountText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  listingFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  expiresLabel: { fontSize: 11, color: T.text3, fontWeight: '600' },

  reqHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reqBuyerBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: `${T.amber}18`,
  },
  reqBuyerBadgeText: { fontSize: 11, fontWeight: '800', color: T.amber },
  reqLocRow: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 140 },
  reqLocText: { fontSize: 11, color: T.text3, fontWeight: '600' },
  reqProductRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reqEmojiBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: `${T.amber}12`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqPriceStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    backgroundColor: T.bg,
  },
  reqPriceLabel: { fontSize: 10, color: T.text3, fontWeight: '700', textTransform: 'uppercase' },
  reqPriceVal: { fontSize: 16, fontWeight: '900', color: T.amber, fontVariant: ['tabular-nums'] },

  emptyCarouselCard: { padding: 18 },
  emptyCarouselInner: { alignItems: 'center', gap: 6 },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyCardTitle: { fontSize: 15, fontWeight: '800', color: T.text1 },
  emptyCardSub: { fontSize: 12, color: T.text2, textAlign: 'center', lineHeight: 18 },

  pipelineCard: { padding: 14 },
  pipelineRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  pipelineStep: { flex: 1, alignItems: 'center', gap: 6 },
  pipelineCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pipelineCount: { fontSize: 15, fontWeight: '900', fontVariant: ['tabular-nums'] },
  pipelineLabel: { fontSize: 10, fontWeight: '700', color: T.text2, textAlign: 'center', lineHeight: 13 },
  pipelineConnector: { width: 16, height: 2, backgroundColor: T.cardBorder, marginTop: 18 },

  sheetOverlay: { flex: 1, backgroundColor: T.overlay, justifyContent: 'flex-end' },
  sheetContainer: {
    backgroundColor: T.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 28,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    marginBottom: 8,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  catOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  catOptionActive: { backgroundColor: `${T.navy}08` },
  catOptionText: { fontSize: 14, fontWeight: '600', color: T.text1 },
  catOptionTextActive: { fontWeight: '800', color: T.navy },

  customDateBox: {
    backgroundColor: T.card,
    marginHorizontal: 24,
    marginBottom: '40%',
    borderRadius: 18,
    padding: 20,
  },
  customDateHint: { fontSize: 12, color: T.text3, marginTop: 2 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: T.text2, marginBottom: 4 },
  dateInput: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    paddingHorizontal: 12,
    fontSize: 14,
    color: T.text1,
  },

  drilldownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    gap: 10,
  },
  drilldownRowTitle: { fontSize: 14, fontWeight: '700', color: T.text1 },
  drilldownRowSub: { fontSize: 12, color: T.text3, marginTop: 2 },
  drilldownRowVal: { fontSize: 14, fontWeight: '800', color: T.navy },
  drilldownFooterBtn: {
    marginTop: 12,
    height: 44,
    borderRadius: 10,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drilldownFooterText: { fontSize: 13, fontWeight: '800', color: T.navy },
});
