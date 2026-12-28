import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Modal,
  FlatList,
  RefreshControl,
  Image,
  TextInput,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import {
  CarouselCardsSkeleton,
  KpiGridSkeleton,
  ListCardSkeleton,
} from '../../components/ui/Skeleton';
import {
  MarketCard,
  MarketSectionShowcase,
  formatMarketExpiryLabel,
  resolveMarketExpiryProps,
} from '../../components/ui/MarketCard';
import { Button } from '../../components/ui/Button';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useT } from '../../i18n';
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

function computeDateRange(
  preset: DatePreset,
  customFrom: string,
  customTo: string
): { from?: string; to?: string } {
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

const getTimeGreeting = () => {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
};

export const SellerHomeScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const t = useT();
  const { setSelectedItem, setSelectedRequest, apiBaseUrl, token, user, fetchUserProfile } =
    useAppStore();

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

  const loadDashboardAll = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoadingDashboard(true);

      const range = computeDateRange(datePreset, customFrom, customTo);

      try {
        const listingsPromise = getMyTopListings(token, apiBaseUrl).catch(() => ({ items: [] }));

        const requestsPromise = getOpenBuyerRequests(token, apiBaseUrl, {
          page: 1,
          pageSize: 10,
          productTypeId: user?.productTypeId ? String(user.productTypeId) : undefined,
          categoryId: selectedCategoryId || undefined,
        }).catch(() => ({ items: [] }));

        const overviewPromise = getSellerDashboardOverview(token, apiBaseUrl, {
          from: range.from,
          to: range.to,
          categoryId: selectedCategoryId || undefined,
        }).catch(() => null);

        const bidsPromise = getReceivedBids(token, apiBaseUrl, undefined, 1, 50).catch(() => ({
          items: [],
        }));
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
              ? item.images.find((im: any) => im.isPrimary)?.url ||
                item.images[0]?.url ||
                item.images[0]?.imageUrl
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
              return (
                String(r.productTypeId).toLowerCase() === String(user.productTypeId).toLowerCase()
              );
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
              (r.buyerId
                ? `Buyer #${String(r.buyerId).slice(-4).toUpperCase()}`
                : `Buyer #${4200 + idx}`);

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
          return (
            s.includes('buyercounter') ||
            (s.includes('counter') && String(b.counterBy || '').toLowerCase() === 'buyer')
          );
        }).length;

        const awaitingDownpaymentBids = rawBids.filter((b: any) => {
          const s = String(b.status || '').toLowerCase();
          return (
            s === 'accepted' ||
            s === 'partiallyaccepted' ||
            s.includes('awaitingdownpayment')
          );
        });

        let earliestDpSecs = 0;
        if (awaitingDownpaymentBids.length > 0) {
          const first = awaitingDownpaymentBids[0];
          const dueStr = first.downpaymentDueAt || first.paymentDueAt;
          if (dueStr) {
            earliestDpSecs = Math.max(
              0,
              Math.floor((new Date(dueStr).getTime() - Date.now()) / 1000)
            );
          } else if (first.acceptedAt || first.updatedAt) {
            const accTime = new Date(first.acceptedAt || first.updatedAt).getTime();
            earliestDpSecs = Math.max(
              0,
              Math.floor((accTime + 60 * 60 * 1000 - Date.now()) / 1000)
            );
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
          bidsAwaitingReply: Number(
            overviewRes?.needsAttention?.bidsAwaitingReply ?? pendingBidsCount
          ),
          buyerCounters: Number(
            overviewRes?.needsAttention?.buyerCounters ?? buyerCounterCount
          ),
          dealsAwaitingDownpayment: Number(
            overviewRes?.needsAttention?.dealsAwaitingDownpayment ??
              awaitingDownpaymentBids.length
          ),
          earliestDownpaymentSeconds: earliestDpSecs,
          disputedInvoices: Number(
            overviewRes?.needsAttention?.disputedInvoices ?? disputedInvCount
          ),
        });
      } catch (err) {
        console.warn('[SellerHomeScreen] loadDashboardAll error:', err);
      } finally {
        setLoadingDashboard(false);
        setRefreshing(false);
      }
    },
    [
      token,
      apiBaseUrl,
      datePreset,
      customFrom,
      customTo,
      selectedCategoryId,
      user?.productTypeId,
      branchName,
    ]
  );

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
      const list = Array.isArray(data) ? data : data?.items || data?.data || data?.rows || [];
      setDrilldownItems(list);
    } catch {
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
      nav.navigate('ItemDetailSeller', {
        listingId: String(row.id || row.listingId),
        item: row,
      });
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
      nav.navigate('InvoiceDetail', {
        invoiceId: String(row.id || row.invoiceId),
        invoice: row,
      });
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

  const handleKpiPress = (metric: DashboardMetricKey, label: string) => {
    if (metric === 'active-listings' || metric === 'bids-received') {
      nav.navigate('SellerTabs', { screen: 'My Listings' });
    } else if (metric === 'proposals-submitted') {
      nav.navigate('SellerTabs', { screen: 'Proposals' });
    } else if (metric === 'settled-sales') {
      nav.navigate('SellerTabs', { screen: 'Invoices' });
    } else {
      openDrilldown(metric, label);
    }
  };

  const totalAttentionCount =
    attention.bidsAwaitingReply +
    attention.buyerCounters +
    attention.dealsAwaitingDownpayment +
    attention.disputedInvoices;

  const kpiCards = [
    {
      key: 'active-listings' as DashboardMetricKey,
      label: 'Active listings',
      val: String(kpis.activeListings),
      sub: 'Live & partially sold',
      icon: 'package',
      accent: T.navy,
      softBg: '#EFF6FF',
    },
    {
      key: 'bids-received' as DashboardMetricKey,
      label: 'Bids received',
      val: String(kpis.bidsReceived),
      sub: 'In selected period',
      icon: 'gavel',
      accent: '#D97706',
      softBg: '#FFFBEB',
    },
    {
      key: 'proposals-submitted' as DashboardMetricKey,
      label: 'Proposals sent',
      val: String(kpis.proposalsSubmitted),
      sub: 'On buyer orders',
      icon: 'send',
      accent: '#0284C7',
      softBg: '#F0F9FF',
    },
    {
      key: 'settled-sales' as DashboardMetricKey,
      label: 'Settled sales',
      val: fmtINR(kpis.settledSalesRevenue),
      sub: 'Paid invoices',
      icon: 'invoice',
      accent: T.green,
      softBg: '#ECFDF5',
    },
  ];

  return (
    <View style={styles.container}>
      <AppBar showCreateListing />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDashboardAll(true)}
            tintColor={T.navy}
            colors={[T.navy, T.amber]}
          />
        }
      >
        {/* 1. Curved Royal Marine Navy Command Crest */}
        <LinearGradient
          colors={['#0A3A82', '#104698', '#0A2758']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCrest}
        >
          {/* Greeting + Product Line + Branch */}
          <View style={styles.heroTopRow}>
            <View style={styles.heroGreetingCol}>
              <Text style={styles.heroEyebrow}>{t(getTimeGreeting()).toUpperCase()}</Text>
              <Text style={styles.heroName} numberOfLines={1}>
                {t('Hello')}, {firstName}
              </Text>
            </View>

            <View style={styles.heroBadgeCol}>
              <View style={[styles.productLinePill, aqua && styles.productLinePillAqua]}>
                <Text style={styles.productLinePillText}>
                  {aqua ? '🦐 ' : '🐟 '}
                  {t(productTypeLabel)}
                </Text>
              </View>
              <View style={styles.branchGlassPill}>
                <Icon name="mapPin" size={10} color="#FCD34D" />
                <Text style={styles.branchGlassText} numberOfLines={1}>
                  {branchName}
                </Text>
              </View>
            </View>
          </View>

          {/* Primary One-Tap Seller Actions */}
          <View style={styles.quickActionRow}>
            <TouchableOpacity
              style={styles.quickPrimaryWrap}
              activeOpacity={0.88}
              onPress={() => nav.navigate('CreateItem', { mode: 'create' })}
            >
              <LinearGradient
                colors={['#FFA000', '#E58E00']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.quickPrimaryBtn}
              >
                <Icon name="plus" size={16} color="#FFFFFF" />
                <Text style={styles.quickPrimaryText}>{t('Post Fresh Catch')}</Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickSecondaryBtn}
              activeOpacity={0.85}
              onPress={() => nav.navigate('SellerTabs', { screen: 'Requests' })}
            >
              <Icon name="search" size={14} color="#FFFFFF" />
              <Text style={styles.quickSecondaryText}>{t('Buyer Orders')}</Text>
              {buyerRequests.length > 0 && (
                <View style={styles.quickCountDot}>
                  <Text style={styles.quickCountText}>{buyerRequests.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Integrated Date & Category Filter Bar */}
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
                  activeOpacity={0.82}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {t(preset)}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <View style={styles.filterDivider} />

            <TouchableOpacity
              onPress={() => setShowCategorySheet(true)}
              style={[styles.filterChip, Boolean(selectedCategoryId) && styles.filterChipActive]}
              activeOpacity={0.82}
            >
              <Icon
                name="fish"
                size={12}
                color={selectedCategoryId ? T.navy : '#FCD34D'}
              />
              <Text
                style={[
                  styles.filterChipText,
                  Boolean(selectedCategoryId) && styles.filterChipTextActive,
                ]}
              >
                {t(selectedCategoryName)}
              </Text>
              <Icon
                name="chevronD"
                size={12}
                color={selectedCategoryId ? T.navy : 'rgba(255,255,255,0.75)'}
              />
            </TouchableOpacity>
          </ScrollView>
        </LinearGradient>

        {/* 2. Floating Compact 2x2 KPI Matrix (§4.3) */}
        <View style={styles.kpiDeckWrap}>
          {loadingDashboard ? (
            <KpiGridSkeleton variant="matrix" />
          ) : (
            <View style={styles.kpiMatrixCard}>
              <View style={styles.kpiMatrixRow}>
                {kpiCards.slice(0, 2).map((tile, idx) => (
                  <TouchableOpacity
                    key={tile.key}
                    style={[
                      styles.kpiCell,
                      idx === 0 && styles.kpiCellBorderRight,
                      styles.kpiCellBorderBottom,
                    ]}
                    activeOpacity={0.78}
                    onPress={() => handleKpiPress(tile.key, tile.label)}
                  >
                    <View style={[styles.kpiIconBox, { backgroundColor: tile.softBg }]}>
                      <Icon name={tile.icon} size={15} color={tile.accent} />
                    </View>
                    <View style={styles.kpiCellText}>
                      <View style={styles.kpiValRow}>
                        <Text
                          style={[styles.kpiValue, { color: tile.accent }]}
                          numberOfLines={1}
                        >
                          {tile.val}
                        </Text>
                        <Icon name="chevronR" size={12} color="#CBD5E1" />
                      </View>
                      <Text style={styles.kpiLabel} numberOfLines={1}>
                        {t(tile.label)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.kpiMatrixRow}>
                {kpiCards.slice(2, 4).map((tile, idx) => (
                  <TouchableOpacity
                    key={tile.key}
                    style={[styles.kpiCell, idx === 0 && styles.kpiCellBorderRight]}
                    activeOpacity={0.78}
                    onPress={() => handleKpiPress(tile.key, tile.label)}
                  >
                    <View style={[styles.kpiIconBox, { backgroundColor: tile.softBg }]}>
                      <Icon name={tile.icon} size={15} color={tile.accent} />
                    </View>
                    <View style={styles.kpiCellText}>
                      <View style={styles.kpiValRow}>
                        <Text
                          style={[styles.kpiValue, { color: tile.accent }]}
                          numberOfLines={1}
                        >
                          {tile.val}
                        </Text>
                        <Icon name="chevronR" size={12} color="#CBD5E1" />
                      </View>
                      <Text style={styles.kpiLabel} numberOfLines={1}>
                        {t(tile.label)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* 3. Needs Attention Strip (§4.4) */}
        <View style={styles.attentionWrap}>
          {totalAttentionCount === 0 ? (
            <LinearGradient
              colors={['#ECFDF5', '#F0FDF4']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.caughtUpStrip}
            >
              <View style={styles.caughtUpIconSmall}>
                <Icon name="checkCircle" size={15} color={T.green} />
              </View>
              <Text style={styles.caughtUpInlineText} numberOfLines={1}>
                <Text style={styles.caughtUpInlineBold}>{t('All caught up')}</Text>
                {'  ·  '}{t('No pending bids, counters, or disputes')}
              </Text>
            </LinearGradient>
          ) : (
            <View style={{ gap: 8 }}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionTitleGroup}>
                  <Text style={styles.sectionTitle}>{t('Needs Attention')}</Text>
                  <View style={styles.attentionCountPill}>
                    <Text style={styles.attentionCountText}>{totalAttentionCount} {t('action')}</Text>
                  </View>
                </View>
              </View>
              <View style={styles.attentionList}>
              {attention.bidsAwaitingReply > 0 && (
                <TouchableOpacity
                  style={styles.attentionRow}
                  activeOpacity={0.85}
                  onPress={() => nav.navigate('SellerTabs', { screen: 'My Listings' })}
                >
                  <View style={[styles.attentionAccentBar, { backgroundColor: T.amber }]} />
                  <View style={[styles.attentionIcon, { backgroundColor: '#FFFBEB' }]}>
                    <Icon name="gavel" size={16} color="#D97706" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attentionRowTitle}>
                      {attention.bidsAwaitingReply}{' '}
                      {attention.bidsAwaitingReply === 1 ? 'bid awaiting' : 'bids awaiting'} your
                      reply
                    </Text>
                    <Text style={styles.attentionRowSub}>
                      Tap to accept, counter, or decline
                    </Text>
                  </View>
                  <Icon name="chevronR" size={16} color="#D97706" />
                </TouchableOpacity>
              )}

              {attention.buyerCounters > 0 && (
                <TouchableOpacity
                  style={styles.attentionRow}
                  activeOpacity={0.85}
                  onPress={() => nav.navigate('SellerTabs', { screen: 'My Listings' })}
                >
                  <View style={[styles.attentionAccentBar, { backgroundColor: '#7E22CE' }]} />
                  <View style={[styles.attentionIcon, { backgroundColor: '#F3E8FF' }]}>
                    <Icon name="repeat" size={16} color="#7E22CE" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attentionRowTitle}>
                      {attention.buyerCounters} counter-offer
                      {attention.buyerCounters === 1 ? '' : 's'} from buyers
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
                  <View style={[styles.attentionAccentBar, { backgroundColor: T.info }]} />
                  <View style={[styles.attentionIcon, { backgroundColor: '#EFF6FF' }]}>
                    <Icon name="clock" size={16} color={T.info} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attentionRowTitle}>
                      {attention.dealsAwaitingDownpayment} deal
                      {attention.dealsAwaitingDownpayment === 1 ? '' : 's'} awaiting downpayment
                    </Text>
                    <Text style={styles.attentionRowSub}>60-minute buyer settlement window</Text>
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
                  onPress={() =>
                    nav.navigate('SellerTabs', {
                      screen: 'Invoices',
                      params: { initialTab: 'Disputed' },
                    })
                  }
                >
                  <View style={[styles.attentionAccentBar, { backgroundColor: T.danger }]} />
                  <View style={[styles.attentionIcon, { backgroundColor: '#FEF2F2' }]}>
                    <Icon name="alert" size={16} color={T.danger} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attentionRowTitle}>
                      {attention.disputedInvoices} disputed invoice
                      {attention.disputedInvoices === 1 ? '' : 's'}
                    </Text>
                    <Text style={styles.attentionRowSub}>Review details & contact branch</Text>
                  </View>
                  <Icon name="chevronR" size={16} color={T.danger} />
                </TouchableOpacity>
              )}
              </View>
            </View>
          )}
        </View>

        {/* 4. My Live Listings — Reusable Editorial Carousel (§4.5) */}
        <MarketSectionShowcase
          variant="listing"
          title={`🐟 ${t('My Live Listings')}`}
          countLabel={`${liveListings.length} ${t('live')}`}
          actionLabel="View all →"
          onActionPress={() => nav.navigate('SellerTabs', { screen: 'My Listings' })}
          style={{ marginTop: 14 }}
        >
          {loadingDashboard && liveListings.length === 0 ? (
            <CarouselCardsSkeleton count={2} tone="navy" />
          ) : liveListings.length === 0 ? (
            <View style={styles.emptyShowcaseCard}>
              <View style={styles.emptyIconCircleNavy}>
                <Icon name="package" size={24} color={T.navy} />
              </View>
              <Text style={styles.emptyCardTitle}>{t('You have no live listings')}</Text>
              <Text style={styles.emptyCardSub}>
                {t('Create a listing to start receiving bids and direct purchases from verified buyers.')}
              </Text>
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.emptyCtaWrap}
                onPress={() => nav.navigate('CreateItem', { mode: 'create' })}
              >
                <LinearGradient
                  colors={['#FFA000', '#E58E00']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.emptyCtaGrad}
                >
                  <Icon name="plus" size={15} color="#FFFFFF" />
                  <Text style={styles.emptyCtaText}>{t('Create your first listing')}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalScroll}
            >
              {liveListings.map(item => {
                const expiryProps = resolveMarketExpiryProps(item);
                const expiryDateText = formatMarketExpiryLabel(item);
                const stockRatio =
                  item.totalQty > 0 ? item.remQty / item.totalQty : 1;

                return (
                  <MarketCard
                    key={item.id}
                    variant="listing"
                    layout="carousel"
                    title={item.name}
                    meta={`${item.region || branchName} · ${item.remQty} ${item.uom}`}
                    speciesHint={item.sub || item.name}
                    imageUrl={item.primaryImg}
                    topLeftBadge={item.itemNo}
                    status={item.status}
                    countBadge={
                      item.bids > 0
                        ? `${item.bids} ${item.bids === 1 ? 'bid' : 'bids'}`
                        : undefined
                    }
                    expiresAt={expiryProps.expiresAt}
                    seedSeconds={expiryProps.seedSeconds}
                    expiryLabel={expiryDateText}
                    progressRatio={stockRatio}
                    progressLabel={`${item.remQty} / ${item.totalQty} ${item.uom} available`}
                    priceLabel={item.price}
                    priceSubLabel={item.freshness || item.sub}
                    ctaLabel="Manage →"
                    ctaTone="amber"
                    onCtaPress={() => {
                      setSelectedItem(item);
                      nav.navigate('ItemDetailSeller', { listingId: item.id, item });
                    }}
                    onPress={() => {
                      setSelectedItem(item);
                      nav.navigate('ItemDetailSeller', { listingId: item.id, item });
                    }}
                  />
                );
              })}
            </ScrollView>
          )}
        </MarketSectionShowcase>

        {/* 5. New Buyer Requests — Reusable Editorial Carousel (§4.6) */}
        <MarketSectionShowcase
          variant="request"
          title={`📦 ${t('New Buyer Requests')}`}
          countLabel={`${buyerRequests.length} ${t('open')}`}
          actionLabel="See all →"
          onActionPress={() => nav.navigate('SellerTabs', { screen: 'Requests' })}
          style={{ marginTop: 14 }}
        >
          {loadingDashboard && buyerRequests.length === 0 ? (
            <CarouselCardsSkeleton count={2} tone="amber" />
          ) : buyerRequests.length === 0 ? (
            <View style={styles.emptyShowcaseCard}>
              <View style={styles.emptyIconCircleAmber}>
                <Icon name="search" size={22} color="#D97706" />
              </View>
              <Text style={styles.emptyCardTitle}>{t('No open buyer requests right now')}</Text>
              <Text style={styles.emptyCardSub}>
                {t('Verified buying desks post bulk orders daily. Register as a seller to submit proposals.')}
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalScroll}
            >
              {buyerRequests.map(req => {
                const expiryProps = resolveMarketExpiryProps(req);
                const expiryDateText = formatMarketExpiryLabel(req);

                return (
                  <MarketCard
                    key={req.id}
                    variant="request"
                    layout="carousel"
                    title={req.product}
                    meta={`${req.qty} · ${req.loc}`}
                    speciesHint={req.sub || req.product}
                    topLeftBadge={req.buyer}
                    topRightBadge="Buying Demand"
                    expiresAt={expiryProps.expiresAt}
                    seedSeconds={expiryProps.seedSeconds}
                    expiryLabel={expiryDateText}
                    priceLabel={req.price}
                    priceSubLabel={req.sub}
                    ctaLabel="Quote →"
                    ctaTone="navy"
                    onCtaPress={() => {
                      setSelectedRequest(req);
                      nav.navigate('BuyerRequestDetail', {
                        requestId: req.id,
                        request: req,
                        openProposalSheet: true,
                      });
                    }}
                    onPress={() => {
                      setSelectedRequest(req);
                      nav.navigate('BuyerRequestDetail', { requestId: req.id, request: req });
                    }}
                  />
                );
              })}
            </ScrollView>
          )}
        </MarketSectionShowcase>

        {/* 6. Sales Pipeline Visual Stepper (§4.7) */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text style={styles.sectionTitle}>Sales Pipeline</Text>
              <Text style={styles.sectionSubtitle}>Deal progress from acceptance to payout</Text>
            </View>
          </View>

          <View style={styles.pipelineCard}>
            <View style={styles.pipelineRow}>
              {[
                {
                  step: '1',
                  label: 'Offer\naccepted',
                  count: pipeline.offerAccepted,
                  color: '#D97706',
                  bg: '#FFFBEB',
                },
                {
                  step: '2',
                  label: 'Downpay\nverified',
                  count: pipeline.downpaymentVerified,
                  color: '#0284C7',
                  bg: '#F0F9FF',
                },
                {
                  step: '3',
                  label: 'Contract &\ndispatch',
                  count: pipeline.contractAndDispatch,
                  color: T.navy,
                  bg: '#EFF6FF',
                },
                {
                  step: '4',
                  label: 'Invoice\nsettled',
                  count: pipeline.invoiceSettled,
                  color: T.green,
                  bg: '#ECFDF5',
                },
              ].map((s, idx) => (
                <React.Fragment key={s.step}>
                  <View style={styles.pipelineStep}>
                    <View
                      style={[
                        styles.pipelineCircle,
                        { backgroundColor: s.bg, borderColor: s.color },
                      ]}
                    >
                      <Text style={[styles.pipelineCount, { color: s.color }]}>{s.count}</Text>
                    </View>
                    <Text style={styles.pipelineLabel}>{s.label}</Text>
                  </View>
                  {idx < 3 && <View style={styles.pipelineConnector} />}
                </React.Fragment>
              ))}
            </View>
          </View>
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
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter by Category</Text>
              <TouchableOpacity
                onPress={() => setShowCategorySheet(false)}
                style={styles.sheetCloseBtn}
              >
                <Icon name="x" size={16} color={T.text2} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[styles.catOption, !selectedCategoryId && styles.catOptionActive]}
              onPress={() => {
                setSelectedCategoryId('');
                setShowCategorySheet(false);
              }}
            >
              <Text
                style={[styles.catOptionText, !selectedCategoryId && styles.catOptionTextActive]}
              >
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
        <View style={styles.centerModalOverlay}>
          <View style={styles.customDateBox}>
            <Text style={styles.sheetTitle}>Custom Date Range</Text>
            <Text style={styles.customDateHint}>Enter dates in YYYY-MM-DD format</Text>
            <View style={{ gap: 10, marginVertical: 14 }}>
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
          <View style={[styles.sheetContainer, { maxHeight: '76%' }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>{drilldownTitle}</Text>
                <Text style={styles.customDateHint}>
                  {datePreset} · {selectedCategoryName}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setDrilldownMetric(null)}
                style={styles.sheetCloseBtn}
              >
                <Icon name="x" size={16} color={T.text2} />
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
                      activeOpacity={0.75}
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
                        {rightVal ? <Text style={styles.drilldownRowVal}>{rightVal}</Text> : null}
                        {item.status ? <StatusPill status={item.status} /> : null}
                      </View>
                    </TouchableOpacity>
                  );
                }}
                ListEmptyComponent={
                  <View style={{ padding: 28, alignItems: 'center' }}>
                    <Text style={styles.customDateHint}>No records found for this period.</Text>
                  </View>
                }
              />
            )}

            <TouchableOpacity
              style={styles.drilldownFooterBtn}
              onPress={handleDrilldownViewAll}
              activeOpacity={0.85}
            >
              <Text style={styles.drilldownFooterText}>View all in tab →</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  scrollContent: { paddingBottom: 32 },

  // 1. Curved Royal Marine Navy Command Crest
  heroCrest: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingTop: 12,
    paddingBottom: 30,
    gap: 11,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 6,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    gap: 10,
  },
  heroGreetingCol: { flex: 1, gap: 2 },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FCD34D',
    letterSpacing: 1,
  },
  heroName: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  heroBadgeCol: {
    alignItems: 'flex-end',
    gap: 5,
    maxWidth: 168,
  },
  productLinePill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  productLinePillAqua: {
    backgroundColor: 'rgba(16, 185, 129, 0.28)',
    borderColor: 'rgba(110, 231, 183, 0.5)',
  },
  productLinePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  branchGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.2)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  branchGlassText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.88)',
  },

  // Quick One-Tap Seller Actions
  quickActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  quickPrimaryWrap: {
    flex: 1.25,
    borderRadius: 13,
    overflow: 'hidden',
    shadowColor: '#E58E00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  quickPrimaryBtn: {
    height: 44,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickPrimaryText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  quickSecondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  quickSecondaryText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  quickCountDot: {
    backgroundColor: T.amber,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickCountText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },

  // Filter Bar inside Crest
  filterScroll: {
    paddingHorizontal: 16,
    gap: 7,
    alignItems: 'center',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  filterChipActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.88)',
  },
  filterChipTextActive: {
    color: T.navy,
    fontWeight: '900',
  },
  filterDivider: {
    width: 1,
    height: 18,
    backgroundColor: 'rgba(255,255,255,0.24)',
    marginHorizontal: 2,
  },

  // 2. Floating Compact 2x2 KPI Matrix
  kpiDeckWrap: {
    paddingHorizontal: 14,
    marginTop: -20,
  },
  kpiMatrixCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  kpiMatrixRow: {
    flexDirection: 'row',
  },
  kpiCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  kpiCellBorderRight: {
    borderRightWidth: 1,
    borderRightColor: '#EEF2F6',
  },
  kpiCellBorderBottom: {
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F6',
  },
  kpiIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiCellText: { flex: 1, gap: 1 },
  kpiValRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '900',
    color: T.text1,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  kpiLabel: { fontSize: 11.5, fontWeight: '700', color: T.text2 },

  // 3. Needs Attention
  attentionWrap: { paddingHorizontal: 14, marginTop: 12 },
  caughtUpStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  caughtUpIconSmall: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  caughtUpInlineText: { flex: 1, fontSize: 12, color: '#047857', fontWeight: '500' },
  caughtUpInlineBold: { fontWeight: '800', color: '#065F46' },

  sectionBlock: { paddingHorizontal: 14, marginTop: 14, gap: 10 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: T.text1, letterSpacing: -0.2 },
  sectionSubtitle: { fontSize: 11.5, color: T.text3, fontWeight: '600', marginTop: 1 },

  attentionCountPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  attentionCountText: { fontSize: 11, fontWeight: '800', color: '#B45309' },

  caughtUpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  caughtUpIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  caughtUpTitle: { fontSize: 13.5, fontWeight: '800', color: '#065F46' },
  caughtUpSub: { fontSize: 11.5, color: '#047857', marginTop: 1, lineHeight: 16 },

  attentionList: { gap: 8 },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingRight: 13,
    paddingLeft: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  attentionAccentBar: { width: 4, alignSelf: 'stretch' },
  attentionIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionRowTitle: { fontSize: 13, fontWeight: '800', color: T.text1 },
  attentionRowSub: { fontSize: 11, color: T.text2, marginTop: 1 },

  // 4 & 5. Gradient Carousels (Listings Navy + Buyer Orders Amber)
  listingsShowcase: {
    marginHorizontal: 14,
    marginTop: 16,
    borderRadius: 22,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 12,
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 3,
  },
  ordersShowcase: {
    marginHorizontal: 14,
    marginTop: 16,
    borderRadius: 22,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 12,
    shadowColor: '#B45309',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 3,
  },
  showcaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  showcaseTitleNavy: { fontSize: 16, fontWeight: '900', color: T.navy, letterSpacing: -0.2 },
  showcaseTitleAmber: { fontSize: 16, fontWeight: '900', color: '#92400E', letterSpacing: -0.2 },
  countPillNavy: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  countPillNavyText: { fontSize: 11, fontWeight: '800', color: T.navy },
  countPillAmber: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FCD34D',
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  countPillAmberText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  viewAllPillNavy: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  viewAllNavyText: { fontSize: 11.5, fontWeight: '800', color: T.navy },
  viewAllPillAmber: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  viewAllAmberText: { fontSize: 11.5, fontWeight: '800', color: '#B45309' },

  horizontalScroll: { paddingHorizontal: 14, gap: 12, paddingBottom: 4 },
  listingCard: {
    width: 276,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    overflow: 'hidden',
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  requestCard: {
    width: 276,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
    overflow: 'hidden',
    shadowColor: '#B45309',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  listingCardTopBar: { height: 3.5, backgroundColor: T.navy },
  requestCardTopBar: { height: 3.5, backgroundColor: T.amber },
  listingCardBody: { padding: 13, gap: 10 },
  listingTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  listingThumb: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  listingThumbImg: { width: '100%', height: '100%' },
  itemNoText: { fontSize: 10, fontWeight: '800', color: T.navy, letterSpacing: 0.3 },
  listingName: { fontSize: 14.5, fontWeight: '900', color: T.text1 },
  listingSub: { fontSize: 11.5, color: T.text2, fontWeight: '600' },

  listingPriceBox: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#EEF2F6',
    gap: 6,
  },
  listingPriceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listingPrice: {
    fontSize: 17,
    fontWeight: '900',
    color: T.navy,
    fontVariant: ['tabular-nums'],
  },
  stockTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  stockFill: {
    height: 5,
    borderRadius: 3,
    backgroundColor: T.green,
  },
  listingStock: { fontSize: 11, color: T.text2, fontWeight: '600' },
  bidCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
    backgroundColor: T.amber,
  },
  bidCountText: { fontSize: 10.5, fontWeight: '900', color: '#FFFFFF' },
  listingFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  expiresWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  expiresLabel: { fontSize: 11, color: T.text3, fontWeight: '700' },

  reqHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reqBuyerBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  reqBuyerBadgeText: { fontSize: 10.5, fontWeight: '800', color: '#B45309' },
  reqLocRow: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 140 },
  reqLocText: { fontSize: 11, color: T.text3, fontWeight: '600' },
  reqProductRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reqEmojiBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqPriceStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  reqPriceLabel: { fontSize: 9.5, color: '#B45309', fontWeight: '800', letterSpacing: 0.5 },
  reqPriceVal: {
    fontSize: 16,
    fontWeight: '900',
    color: '#92400E',
    fontVariant: ['tabular-nums'],
  },
  quoteBtnWrap: { borderRadius: 11, overflow: 'hidden' },
  quoteBtnGrad: {
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteBtnText: { fontSize: 12.5, fontWeight: '900', color: '#FFFFFF' },

  emptyShowcaseCard: {
    marginHorizontal: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 6,
  },
  emptyIconCircleNavy: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyIconCircleAmber: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyCardTitle: { fontSize: 15, fontWeight: '900', color: T.text1, textAlign: 'center' },
  emptyCardSub: {
    fontSize: 12,
    color: T.text2,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  emptyCtaWrap: {
    marginTop: 8,
    borderRadius: 13,
    overflow: 'hidden',
    shadowColor: '#E58E00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  emptyCtaGrad: {
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyCtaText: { fontSize: 13.5, fontWeight: '900', color: '#FFFFFF' },

  // 6. Sales Pipeline Card
  pipelineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  pipelineRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  pipelineStep: { flex: 1, alignItems: 'center', gap: 7 },
  pipelineCircle: {
    width: 42,
    height: 42,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pipelineCount: { fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
  pipelineLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: T.text2,
    textAlign: 'center',
    lineHeight: 13.5,
  },
  pipelineConnector: {
    width: 16,
    height: 2,
    backgroundColor: '#CBD5E1',
    marginTop: 20,
    borderRadius: 1,
  },

  // Modals
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 29, 55, 0.5)',
    justifyContent: 'flex-end',
  },
  centerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 29, 55, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F6',
    marginBottom: 8,
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: { fontSize: 17, fontWeight: '900', color: T.text1 },
  catOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  catOptionActive: { backgroundColor: '#EFF6FF' },
  catOptionText: { fontSize: 14, fontWeight: '600', color: T.text1 },
  catOptionTextActive: { fontWeight: '800', color: T.navy },

  customDateBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },
  customDateHint: { fontSize: 12, color: T.text3, marginTop: 2 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: T.text2, marginBottom: 4 },
  dateInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '700',
    color: T.text1,
  },

  drilldownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F6',
    gap: 10,
  },
  drilldownRowTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },
  drilldownRowSub: { fontSize: 12, color: T.text3, marginTop: 2 },
  drilldownRowVal: { fontSize: 14, fontWeight: '900', color: T.navy },
  drilldownFooterBtn: {
    marginTop: 12,
    height: 46,
    borderRadius: 13,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drilldownFooterText: { fontSize: 13.5, fontWeight: '800', color: T.navy },
});
