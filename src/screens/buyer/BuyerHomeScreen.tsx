import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Image,
  Modal,
  FlatList,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { ListCardSkeleton, KpiGridSkeleton } from '../../components/ui/Skeleton';
import { StatusPill } from '../../components/ui/StatusPill';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';
import {
  BuyerDashboardMetricKey,
  fetchBuyerCategoriesWithSubcategories,
  getBuyerDashboardDrilldown,
  getBuyerDashboardOverview,
  getBuyerDashboardPipeline,
  getBuyerDashboardUrgentActions,
  getBuyerProductTypeLabel,
  getEffectiveRequestStatus,
  getMarketListings,
  getMyBuyerBids,
  getMyDownpayments,
  getMyTopBuyerRequests,
  isBuyerAqua,
} from '../../services/buyerService';
import { SellerCategoryItem } from '../../services/sellerService';
import { fetchInvoices } from '../../services/invoiceService';

type Nav = NativeStackNavigationProp<RootStackParams>;

type DatePreset = 'today' | '7d' | '30d' | 'month';

const DATE_PRESETS: { key: DatePreset; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 Days' },
  { key: '30d', label: '30 Days' },
  { key: 'month', label: 'This Month' },
];

function computeDateRange(preset: DatePreset): { from: string; to: string } {
  const now = new Date();
  const to = now.toISOString();
  const start = new Date(now);
  if (preset === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (preset === '7d') {
    start.setDate(start.getDate() - 7);
  } else if (preset === '30d') {
    start.setDate(start.getDate() - 30);
  } else if (preset === 'month') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
  }
  return { from: start.toISOString(), to };
}

export const BuyerHomeScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const {
    user,
    token,
    apiBaseUrl,
    setSelectedItem,
    setSelectedRequest,
    setDueDownpaymentsCount,
  } = useAppStore();

  const [datePreset, setDatePreset] = useState<DatePreset>('30d');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [buyerCategories, setBuyerCategories] = useState<SellerCategoryItem[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Dashboard state
  const [kpis, setKpis] = useState({
    activeBids: 0,
    openRequests: 0,
    downpaymentsDueAmount: 0,
    downpaymentsDueCount: 0,
    outstandingInvoicesAmount: 0,
    outstandingInvoicesCount: 0,
  });
  const [downpaymentCountdowns, setDownpaymentCountdowns] = useState<any[]>([]);
  const [urgentItems, setUrgentItems] = useState<any[]>([]);
  const [freshListings, setFreshListings] = useState<any[]>([]);
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [pipeline, setPipeline] = useState({
    offerAccepted: 0,
    downpaymentVerified: 0,
    contractAndDispatch: 0,
    invoiceSettled: 0,
  });

  // Drilldown modal
  const [drilldownMetric, setDrilldownMetric] = useState<{
    key: BuyerDashboardMetricKey;
    title: string;
  } | null>(null);
  const [drilldownItems, setDrilldownItems] = useState<any[]>([]);
  const [loadingDrilldown, setLoadingDrilldown] = useState<boolean>(false);

  const aqua = isBuyerAqua(user);
  const productTypeLabel = getBuyerProductTypeLabel(user);
  const userName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : null) ||
    'Buyer';
  const branchName = user?.branchName || user?.selectedBranch?.name || 'SarwaMart Branch';

  // Load buyer's mapped categories for filter bar (§4)
  useEffect(() => {
    fetchBuyerCategoriesWithSubcategories(token, apiBaseUrl, user)
      .then(cats => {
        if (cats.length > 0) setBuyerCategories(cats);
      })
      .catch(() => {});
  }, [token, apiBaseUrl, user]);

  const loadDashboard = useCallback(
    async (isPull = false) => {
      if (!isPull) setLoading(true);
      const range = computeDateRange(datePreset);

      try {
        const [
          overviewRes,
          urgentRes,
          pipelineRes,
          listingsRes,
          requestsRes,
          downpaymentsRes,
          bidsRes,
          invoicesRes,
        ] = await Promise.all([
          getBuyerDashboardOverview(token, apiBaseUrl, {
            from: range.from,
            to: range.to,
            categoryId: selectedCategoryId || undefined,
          }).catch(() => null),
          getBuyerDashboardUrgentActions(token, apiBaseUrl).catch(() => null),
          getBuyerDashboardPipeline(token, apiBaseUrl, {
            from: range.from,
            to: range.to,
            categoryId: selectedCategoryId || undefined,
          }).catch(() => null),
          getMarketListings(token, apiBaseUrl, {
            page: 1,
            pageSize: 10,
            categoryId: selectedCategoryId || undefined,
          }).catch(() => ({ items: [] })),
          getMyTopBuyerRequests(token, apiBaseUrl).catch(() => ({ items: [] })),
          getMyDownpayments(token, apiBaseUrl).catch(() => []),
          getMyBuyerBids(token, apiBaseUrl, { page: 1, pageSize: 30 }).catch(() => ({ items: [] })),
          fetchInvoices(token, apiBaseUrl, {
            page: 1,
            pageSize: 30,
            direction: 'Receivable',
          }).catch(() => ({ items: [] })),
        ]);

        // 1. Parse Fresh Market Listings (up to 10)
        const rawListings = Array.isArray(listingsRes)
          ? listingsRes
          : listingsRes?.items || listingsRes?.data || listingsRes?.listings || [];
        const mappedListings = rawListings.slice(0, 10).map((item: any, idx: number) => {
          const totalQty = Number(item.quantity ?? item.totalQuantity ?? 0);
          const remQty = Number(item.remainingQuantity ?? item.availableQuantity ?? totalQty);
          const uom = item.uom || 'kg';
          const price = Number(item.pricePerUnit ?? item.askingPrice ?? item.price ?? 0);
          const expiresAt = item.expiresAt || item.expiryDate;
          const expSecs = expiresAt
            ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
            : 43200;
          const coverImg =
            item.primaryImageUrl ||
            item.imageUrl ||
            item.defaultImageThumbnailUrl ||
            (Array.isArray(item.images) && item.images.length > 0
              ? item.images.find((im: any) => im.isPrimary)?.url ||
                item.images[0]?.url ||
                item.images[0]?.imageUrl
              : null);
          const isDirect =
            Boolean(item.isDirectSale) ||
            String(item.saleType || '').toLowerCase() === 'directsale';

          return {
            ...item,
            id: String(item.id || item.listingId || idx),
            itemNo: item.itemNo || item.listingNumber || undefined,
            name: item.name || item.productName || 'Seafood Listing',
            categoryName: item.categoryName || item.category || '',
            subcategoryName: item.subcategoryName || item.subcategory || '',
            remQty,
            totalQty,
            uom,
            pricePerUnit: price,
            isDirectSale: isDirect,
            allowPartialBids: item.allowPartialBids !== false,
            minBidQuantity: Number(item.minBidQuantity ?? 0),
            region: item.region || item.location || branchName,
            sellerLabel:
              item.sellerName ||
              item.anonymizedSeller ||
              (item.sellerId ? `Seller #${String(item.sellerId).slice(-4).toUpperCase()}` : 'Verified Seller'),
            sellerRating: Number(item.sellerRating ?? item.rating ?? 4.8),
            bidsCount: Number(item.bidsCount ?? item.bidCount ?? 0),
            coverImg,
            expSecs,
            tradeBlockedReason: item.tradeBlockedReason || null,
          };
        });
        setFreshListings(mappedListings);

        // 2. Parse My Requests (up to 5)
        const rawReqs = Array.isArray(requestsRes)
          ? requestsRes
          : requestsRes?.items || requestsRes?.data || requestsRes?.requests || [];
        const mappedReqs = rawReqs.slice(0, 5).map((r: any, idx: number) => {
          const totalQty = Number(r.quantity ?? r.totalQuantity ?? 0);
          const remQty = Number(r.remainingQuantity ?? totalQty);
          const uom = r.uom || 'kg';
          const targetPrice = Number(r.expectedPricePerUnit ?? r.targetPrice ?? 0);
          return {
            ...r,
            id: String(r.id || r.requestId || idx),
            itemNo: r.itemNo || r.requestNumber || undefined,
            name: r.name || r.productName || r.title || 'Procurement Requirement',
            sub: r.subcategoryName || r.categoryName || 'Seafood',
            remQty,
            totalQty,
            uom,
            targetPrice,
            effectiveStatus: getEffectiveRequestStatus(r),
            proposalsCount: Number(r.proposalsCount ?? r.proposalCount ?? r.proposals ?? 0),
          };
        });
        setMyRequests(mappedReqs);

        // 3. Parse Pinned Downpayment Countdowns (§4 & §11)
        const dueDps = (Array.isArray(downpaymentsRes) ? downpaymentsRes : []).filter(d => {
          const st = String(d.downpaymentStatus || '').toLowerCase();
          return st === 'pending' || st === 'claimed';
        });
        setDueDownpaymentsCount(dueDps.length);

        const rawCountdowns =
          Array.isArray(urgentRes?.downpaymentCountdowns) &&
          urgentRes.downpaymentCountdowns.length > 0
            ? urgentRes.downpaymentCountdowns
            : dueDps;
        setDownpaymentCountdowns(rawCountdowns);

        // 4. Parse Needs Attention (pendingCounterOffers + newProposals)
        const rawBids = Array.isArray(bidsRes)
          ? bidsRes
          : bidsRes?.items || bidsRes?.data || [];
        const rawInvoices = Array.isArray(invoicesRes)
          ? invoicesRes
          : invoicesRes?.items || invoicesRes?.data || [];

        const attention: any[] = [];
        const serverCounters = urgentRes?.pendingCounterOffers || overviewRes?.pendingCounterOffers || [];
        const serverProposals = urgentRes?.newProposals || overviewRes?.newProposals || [];

        if (Array.isArray(serverCounters) && serverCounters.length > 0) {
          serverCounters.forEach((c: any, idx: number) => {
            attention.push({
              id: `cnt_${c.bidId || c.id || idx}`,
              kind: 'counter',
              title: `Seller countered on ${c.listingName || c.productName || 'listing'}`,
              subtitle: `₹${Number(c.counterPricePerUnit ?? c.pricePerUnit ?? 0).toLocaleString('en-IN')}/${c.uom || 'kg'} · Tap to respond`,
              bidId: String(c.bidId || c.id || ''),
              threadId: c.negotiationThreadId || c.threadId,
            });
          });
        } else {
          // Fallback from buyer's bids where seller countered
          rawBids
            .filter((b: any) => {
              const st = String(b.status || '').toLowerCase();
              return st.includes('counter') || st === 'negotiating';
            })
            .slice(0, 4)
            .forEach((b: any, idx: number) => {
              attention.push({
                id: `bid_cnt_${b.id || idx}`,
                kind: 'counter',
                title: `Counter offer on ${b.listingName || b.itemName || 'listing'}`,
                subtitle: `₹${Number(b.counterPricePerUnit ?? b.pricePerUnit ?? 0).toLocaleString('en-IN')}/${b.uom || 'kg'} · Open negotiation`,
                bidId: String(b.id || b.bidId || ''),
                threadId: b.negotiationThreadId || b.threadId,
              });
            });
        }

        if (Array.isArray(serverProposals) && serverProposals.length > 0) {
          serverProposals.forEach((p: any, idx: number) => {
            attention.push({
              id: `prop_${p.proposalId || p.id || idx}`,
              kind: 'proposal',
              title: `New proposal on ${p.requestName || p.productName || 'your request'}`,
              subtitle: `₹${Number(p.pricePerUnit ?? 0).toLocaleString('en-IN')}/${p.uom || 'kg'} for ${p.quantityOffered ?? p.quantity ?? ''} ${p.uom || 'kg'}`,
              requestId: String(p.requestId || p.id || ''),
            });
          });
        } else {
          mappedReqs
            .filter((r: any) => r.proposalsCount > 0 && r.effectiveStatus === 'Live')
            .forEach((r: any) => {
              attention.push({
                id: `req_prop_${r.id}`,
                kind: 'proposal',
                title: `${r.proposalsCount} proposal${r.proposalsCount === 1 ? '' : 's'} on ${r.name}`,
                subtitle: 'Review and accept or counter seller offers',
                requestId: r.id,
                request: r,
              });
            });
        }
        setUrgentItems(attention);

        // 5. KPI Summary Tiles
        const activeBidsCount =
          overviewRes?.activeBidsCount ??
          overviewRes?.activeBids ??
          rawBids.filter((b: any) => {
            const st = String(b.status || '').toLowerCase();
            return st === 'pending' || st.includes('counter') || st === 'negotiating';
          }).length;

        const openReqsCount =
          overviewRes?.openRequestsCount ??
          overviewRes?.openRequests ??
          mappedReqs.filter((r: any) =>
            ['Live', 'PartiallyFulfilled', 'PendingApproval'].includes(r.effectiveStatus)
          ).length;

        const dpDueAmt =
          overviewRes?.downpaymentsDueAmount ??
          overviewRes?.downpaymentsDue ??
          dueDps.reduce((sum, d) => sum + Number(d.downpaymentAmount || 0), 0);

        const unpaidInvoices = rawInvoices.filter((inv: any) => {
          const st = String(inv.status || '').toLowerCase();
          return st !== 'settled' && st !== 'paid' && st !== 'cancelled';
        });
        const outInvAmt =
          overviewRes?.outstandingInvoicesAmount ??
          overviewRes?.outstandingInvoices ??
          unpaidInvoices.reduce(
            (sum: number, inv: any) =>
              sum + Number(inv.balanceDue ?? inv.dueAmount ?? inv.totalAmount ?? 0),
            0
          );

        setKpis({
          activeBids: Number(activeBidsCount || 0),
          openRequests: Number(openReqsCount || 0),
          downpaymentsDueAmount: Number(dpDueAmt || 0),
          downpaymentsDueCount: dueDps.length,
          outstandingInvoicesAmount: Number(outInvAmt || 0),
          outstandingInvoicesCount: unpaidInvoices.length,
        });

        // 6. Purchase Pipeline
        const pipeSrc = pipelineRes || overviewRes?.pipeline || {};
        setPipeline({
          offerAccepted: Number(pipeSrc.offerAccepted ?? dueDps.length),
          downpaymentVerified: Number(
            pipeSrc.downpaymentVerified ??
              (Array.isArray(downpaymentsRes)
                ? downpaymentsRes.filter(d => String(d.downpaymentStatus).toLowerCase() === 'paid').length
                : 0)
          ),
          contractAndDispatch: Number(pipeSrc.contractAndDispatch ?? unpaidInvoices.length),
          invoiceSettled: Number(
            pipeSrc.invoiceSettled ??
              rawInvoices.filter((inv: any) => {
                const st = String(inv.status || '').toLowerCase();
                return st === 'settled' || st === 'paid';
              }).length
          ),
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, apiBaseUrl, datePreset, selectedCategoryId, branchName, setDueDownpaymentsCount]
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const openDrilldown = async (key: BuyerDashboardMetricKey, title: string) => {
    setDrilldownMetric({ key, title });
    setLoadingDrilldown(true);
    setDrilldownItems([]);
    try {
      const range = computeDateRange(datePreset);
      const res = await getBuyerDashboardDrilldown(token, apiBaseUrl, key, {
        from: range.from,
        to: range.to,
        categoryId: selectedCategoryId || undefined,
      });
      const list = Array.isArray(res) ? res : res?.items || res?.data || [];
      setDrilldownItems(list);
    } catch {
      setDrilldownItems([]);
    } finally {
      setLoadingDrilldown(false);
    }
  };

  const isEmptyBuyer = useMemo(
    () =>
      !loading &&
      kpis.activeBids === 0 &&
      kpis.openRequests === 0 &&
      myRequests.length === 0 &&
      downpaymentCountdowns.length === 0,
    [loading, kpis.activeBids, kpis.openRequests, myRequests.length, downpaymentCountdowns.length]
  );

  return (
    <View style={styles.container}>
      <AppBar showPostRequirement />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadDashboard(true);
            }}
            tintColor={T.navy}
          />
        }
      >
        {/* 1. Greeting Banner (§4) */}
        <TouchableOpacity
          style={styles.greetingCard}
          activeOpacity={0.88}
          onPress={() => nav.navigate('Profile')}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.greetingTitle}>Hello, {userName}</Text>
            <View style={styles.greetingMetaRow}>
              <View
                style={[
                  styles.ptChip,
                  { backgroundColor: aqua ? 'rgba(20,184,166,0.25)' : 'rgba(56,189,248,0.25)' },
                ]}
              >
                <Text style={styles.ptChipText}>
                  {aqua ? '💧 Aqua Food' : '⚓ Sea Food'} ({productTypeLabel})
                </Text>
              </View>
              <View style={styles.branchChip}>
                <Icon name="mapPin" size={11} color="#fff" />
                <Text style={styles.branchChipText} numberOfLines={1}>
                  {branchName}
                </Text>
              </View>
            </View>
          </View>
          <Icon name="chevronR" size={18} color="rgba(255,255,255,0.75)" />
        </TouchableOpacity>

        {/* 2. Pinned Payment Due Block (§4 & §11) */}
        {downpaymentCountdowns.length > 0 && (
          <View style={styles.pinnedDpWrap}>
            {downpaymentCountdowns.map((dp: any, idx: number) => {
              const dueAt = dp.downpaymentDueAt || dp.dueAt;
              const expSecs = dueAt
                ? Math.max(0, Math.floor((new Date(dueAt).getTime() - Date.now()) / 1000))
                : 3600;
              const isClaimed = String(dp.downpaymentStatus || '').toLowerCase() === 'claimed';
              return (
                <TouchableOpacity
                  key={dp.dealId || dp.id || `dp_${idx}`}
                  style={styles.pinnedDpCard}
                  activeOpacity={0.88}
                  onPress={() =>
                    nav.navigate('DownpaymentDetail', {
                      dealId: String(dp.dealId || dp.id),
                      deal: dp,
                    })
                  }
                >
                  <View style={styles.pinnedDpLeft}>
                    <View style={styles.pinnedDpTitleRow}>
                      <Icon name="alert" size={15} color="#fff" />
                      <Text style={styles.pinnedDpBadge}>
                        {isClaimed ? 'VERIFICATION PENDING' : 'PAYMENT DUE'}
                      </Text>
                    </View>
                    <Text style={styles.pinnedDpProduct} numberOfLines={1}>
                      {dp.productName || dp.listingName || 'Accepted Deal'}
                    </Text>
                    <Text style={styles.pinnedDpAmt}>
                      Downpayment: ₹{Number(dp.downpaymentAmount || 0).toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <View style={styles.pinnedDpRight}>
                    {!isClaimed && <CountdownTimer seedSeconds={expSecs} compact />}
                    <View style={styles.payNowPill}>
                      <Text style={styles.payNowPillText}>
                        {isClaimed ? 'View Status →' : 'Pay Now →'}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* 3. Date Range & Category Filter Bar (§4) */}
        <View style={styles.filterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {DATE_PRESETS.map(p => {
              const active = datePreset === p.key;
              return (
                <TouchableOpacity
                  key={p.key}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setDatePreset(p.key)}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {buyerCategories.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              <TouchableOpacity
                style={[styles.catChip, !selectedCategoryId && styles.catChipActive]}
                onPress={() => setSelectedCategoryId('')}
              >
                <Text style={[styles.catChipText, !selectedCategoryId && styles.catChipTextActive]}>
                  All Categories
                </Text>
              </TouchableOpacity>
              {buyerCategories.map(cat => {
                const active = selectedCategoryId === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.catChip, active && styles.catChipActive]}
                    onPress={() => setSelectedCategoryId(active ? '' : cat.id)}
                  >
                    <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* 4. Summary KPI Tiles (§4) */}
        {loading ? (
          <KpiGridSkeleton />
        ) : (
        <View style={styles.kpiGrid}>
          <TouchableOpacity
            style={styles.kpiTile}
            activeOpacity={0.85}
            onPress={() => openDrilldown('active-bids', 'Active Bids')}
          >
            <View style={[styles.kpiIconBox, { backgroundColor: `${T.navy}12` }]}>
              <Icon name="gavel" size={18} color={T.navy} />
            </View>
            <Text style={styles.kpiVal}>{kpis.activeBids}</Text>
            <Text style={styles.kpiLabel}>Active bids</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.kpiTile}
            activeOpacity={0.85}
            onPress={() => openDrilldown('open-requests', 'Open Requests')}
          >
            <View style={[styles.kpiIconBox, { backgroundColor: `${T.amber}18` }]}>
              <Icon name="edit" size={18} color={T.amber} />
            </View>
            <Text style={styles.kpiVal}>{kpis.openRequests}</Text>
            <Text style={styles.kpiLabel}>Open requests</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.kpiTile}
            activeOpacity={0.85}
            onPress={() =>
              nav.navigate('InvoiceList', { initialSegment: 'Downpayments' })
            }
          >
            <View style={[styles.kpiIconBox, { backgroundColor: '#FEE2E2' }]}>
              <Icon name="clock" size={18} color={T.danger} />
            </View>
            <Text style={[styles.kpiVal, kpis.downpaymentsDueAmount > 0 && { color: T.danger }]}>
              ₹{kpis.downpaymentsDueAmount.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.kpiLabel}>
              Downpayments due ({kpis.downpaymentsDueCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.kpiTile}
            activeOpacity={0.85}
            onPress={() =>
              nav.navigate('InvoiceList', { initialSegment: 'Invoices' })
            }
          >
            <View style={[styles.kpiIconBox, { backgroundColor: '#DCFCE7' }]}>
              <Icon name="invoice" size={18} color={T.green} />
            </View>
            <Text style={styles.kpiVal}>
              ₹{kpis.outstandingInvoicesAmount.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.kpiLabel}>
              Outstanding invoices ({kpis.outstandingInvoicesCount})
            </Text>
          </TouchableOpacity>
        </View>
        )}

        {/* Empty State (§4: no bids and no requests) */}
        {isEmptyBuyer && (
          <Card style={styles.emptyOnboardCard}>
            <Text style={styles.emptyOnboardTitle}>
              Start sourcing {productTypeLabel} on SarwaMart
            </Text>
            <Text style={styles.emptyOnboardSub}>
              Browse live listings from verified sellers in your operating region or post a custom procurement requirement.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <Button
                label="Browse market"
                onPress={() => nav.navigate('BuyerTabs', { screen: 'Market' })}
                style={{ flex: 1 }}
              />
              <Button
                label="Post a requirement"
                variant="secondary"
                onPress={() => nav.navigate('CreateRequest', { mode: 'create' })}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        )}

        {/* 5. Needs Attention (§4) */}
        {urgentItems.length > 0 && (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Needs Attention</Text>
              <View style={styles.urgentBadge}>
                <Text style={styles.urgentBadgeText}>{urgentItems.length}</Text>
              </View>
            </View>
            <View style={{ gap: 8 }}>
              {urgentItems.map(item => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.attentionCard}
                  activeOpacity={0.86}
                  onPress={() => {
                    if (item.kind === 'counter') {
                      nav.navigate('Negotiation', {
                        sourceType: 1,
                        sourceId: item.bidId,
                        threadId: item.threadId,
                      });
                    } else {
                      if (item.request) setSelectedRequest(item.request);
                      nav.navigate('MyRequestDetail', {
                        requestId: item.requestId,
                        request: item.request,
                      });
                    }
                  }}
                >
                  <View
                    style={[
                      styles.attentionIcon,
                      {
                        backgroundColor:
                          item.kind === 'counter' ? '#F3E8FF' : `${T.amber}18`,
                      },
                    ]}
                  >
                    <Icon
                      name={item.kind === 'counter' ? 'repeat' : 'send'}
                      size={16}
                      color={item.kind === 'counter' ? '#6B21A8' : T.amber}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attentionTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.attentionSub} numberOfLines={1}>
                      {item.subtitle}
                    </Text>
                  </View>
                  <Icon name="chevronR" size={16} color={T.text3} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* 6. Purchase Pipeline (§4) */}
        <Card style={styles.pipelineCard}>
          <Text style={styles.sectionTitle}>Purchase Pipeline</Text>
          <View style={styles.pipelineRow}>
            {[
              {
                label: 'Offer accepted',
                count: pipeline.offerAccepted,
                color: T.amber,
                onPress: () => nav.navigate('MyBids', { initialTab: 'Won' }),
              },
              {
                label: 'Downpayment verified',
                count: pipeline.downpaymentVerified,
                color: T.info,
                onPress: () =>
                  nav.navigate('InvoiceList', { initialSegment: 'Downpayments' }),
              },
              {
                label: 'Contract & dispatch',
                count: pipeline.contractAndDispatch,
                color: T.navy,
                onPress: () =>
                  nav.navigate('InvoiceList', { initialSegment: 'Invoices' }),
              },
              {
                label: 'Invoice settled',
                count: pipeline.invoiceSettled,
                color: T.green,
                onPress: () =>
                  nav.navigate('InvoiceList', {
                    initialSegment: 'Invoices',
                    initialTab: 'Settled',
                  }),
              },
            ].map((step, idx) => (
              <TouchableOpacity
                key={step.label}
                style={styles.pipelineStep}
                onPress={step.onPress}
              >
                <View style={[styles.pipelineCircle, { borderColor: step.color }]}>
                  <Text style={[styles.pipelineCount, { color: step.color }]}>
                    {step.count}
                  </Text>
                </View>
                <Text style={styles.pipelineLabel} numberOfLines={2}>
                  {idx + 1}. {step.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        {/* 7. Fresh in the Market (§4: up to 10 listing cards) */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Fresh in the Market</Text>
            <TouchableOpacity
              onPress={() => nav.navigate('BuyerTabs', { screen: 'Market' })}
            >
              <Text style={styles.seeAllLink}>See all →</Text>
            </TouchableOpacity>
          </View>

          {loading && freshListings.length === 0 ? (
            <ListCardSkeleton count={3} withThumb style={{ paddingHorizontal: 0, paddingVertical: 4 }} />
          ) : freshListings.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>
                No live {productTypeLabel.toLowerCase()} listings right now.
              </Text>
            </Card>
          ) : (
            <View style={{ gap: 10 }}>
              {freshListings.map(item => {
                const blocked = Boolean(item.tradeBlockedReason);
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.marketCard, blocked && { opacity: 0.55 }]}
                    activeOpacity={0.86}
                    onPress={() => {
                      setSelectedItem(item);
                      nav.navigate('ItemDetailBuyer', {
                        listingId: item.id,
                        item,
                      });
                    }}
                  >
                    <View style={styles.marketCardTop}>
                      <View style={styles.thumbBox}>
                        {item.coverImg && String(item.coverImg).startsWith('http') ? (
                          <Image source={{ uri: item.coverImg }} style={styles.thumbImg} />
                        ) : (
                          <Text style={styles.thumbEmoji}>{aqua ? '🦐' : '🐟'}</Text>
                        )}
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.itemName} numberOfLines={1}>
                            {item.name}
                          </Text>
                          {item.itemNo ? (
                            <Text style={styles.itemNoText}>{item.itemNo}</Text>
                          ) : null}
                        </View>
                        <Text style={styles.itemSub} numberOfLines={1}>
                          {[item.categoryName, item.subcategoryName].filter(Boolean).join(' • ') ||
                            productTypeLabel}
                        </Text>
                        <Text style={styles.itemMeta} numberOfLines={1}>
                          {aqua ? '💧' : '⚓'} {item.region} · {item.sellerLabel} ★{' '}
                          {item.sellerRating.toFixed(1)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.marketCardBottom}>
                      <View>
                        <Text style={styles.priceText}>
                          ₹{item.pricePerUnit.toLocaleString('en-IN')} / {item.uom}
                        </Text>
                        <Text style={styles.qtyText}>
                          {item.remQty} of {item.totalQty} {item.uom} available
                        </Text>
                      </View>
                      {blocked ? (
                        <View style={styles.blockedChip}>
                          <Icon name="lock" size={12} color={T.text2} />
                          <Text style={styles.blockedChipText}>Outside your region</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={[
                            styles.ctaPill,
                            item.isDirectSale && { backgroundColor: T.green },
                          ]}
                          onPress={() => {
                            setSelectedItem(item);
                            nav.navigate('ItemDetailBuyer', {
                              listingId: item.id,
                              item,
                              openBidModal: !item.isDirectSale,
                              openBuyNowModal: item.isDirectSale,
                            });
                          }}
                        >
                          <Text style={styles.ctaPillText}>
                            {item.isDirectSale ? 'Buy now' : 'Place bid'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* 8. My Requests (§4: up to 5) */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>My Requests</Text>
            <TouchableOpacity
              onPress={() => nav.navigate('BuyerTabs', { screen: 'My Requests' })}
            >
              <Text style={styles.seeAllLink}>See all →</Text>
            </TouchableOpacity>
          </View>

          {myRequests.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>
                You haven't posted any {productTypeLabel.toLowerCase()} requirements yet.
              </Text>
              <Button
                label="+ Post a requirement"
                size="sm"
                onPress={() => nav.navigate('CreateRequest', { mode: 'create' })}
              />
            </Card>
          ) : (
            <View style={{ gap: 10 }}>
              {myRequests.map(req => (
                <TouchableOpacity
                  key={req.id}
                  style={styles.requestCard}
                  activeOpacity={0.86}
                  onPress={() => {
                    setSelectedRequest(req);
                    nav.navigate('MyRequestDetail', {
                      requestId: req.id,
                      request: req,
                    });
                  }}
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {req.name}
                    </Text>
                    <StatusPill status={req.effectiveStatus} role="buyer" />
                  </View>
                  <Text style={styles.itemSub}>
                    {req.sub} · {req.remQty} of {req.totalQty} {req.uom} still needed
                  </Text>
                  <View style={styles.rowBetween}>
                    <Text style={styles.reqTargetText}>
                      {req.targetPrice > 0
                        ? `Target: ₹${req.targetPrice.toLocaleString('en-IN')}/${req.uom}`
                        : 'Open price'}
                    </Text>
                    <View style={styles.proposalBadge}>
                      <Icon name="send" size={11} color={T.navy} />
                      <Text style={styles.proposalBadgeText}>
                        {req.proposalsCount}{' '}
                        {req.proposalsCount === 1 ? 'proposal' : 'proposals'}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Drilldown Modal */}
      <Modal
        visible={Boolean(drilldownMetric)}
        transparent
        animationType="slide"
        onRequestClose={() => setDrilldownMetric(null)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setDrilldownMetric(null)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{drilldownMetric?.title}</Text>
              <TouchableOpacity onPress={() => setDrilldownMetric(null)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>
            {loadingDrilldown ? (
              <ListCardSkeleton count={3} compact style={{ paddingHorizontal: 0 }} />
            ) : drilldownItems.length === 0 ? (
              <View style={styles.loaderBox}>
                <Text style={styles.emptyCardText}>No records for this period.</Text>
              </View>
            ) : (
              <FlatList
                data={drilldownItems}
                keyExtractor={(it, idx) => String(it.id || idx)}
                renderItem={({ item }) => (
                  <View style={styles.drillRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemName}>
                        {item.name || item.productName || item.listingName || 'Record'}
                      </Text>
                      <Text style={styles.itemSub}>
                        {item.status || ''} · ₹
                        {Number(item.amount ?? item.pricePerUnit ?? 0).toLocaleString('en-IN')}
                      </Text>
                    </View>
                    {item.status ? <StatusPill status={item.status} role="buyer" /> : null}
                  </View>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  scroll: { padding: 16, gap: 16, paddingBottom: 32 },

  greetingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    backgroundColor: T.navy,
    gap: 12,
  },
  greetingTitle: { fontSize: 18, fontWeight: '900', color: '#fff' },
  greetingMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  ptChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  ptChipText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  branchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  branchChipText: { fontSize: 11, fontWeight: '700', color: '#fff' },

  pinnedDpWrap: { gap: 10 },
  pinnedDpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#991B1B',
    gap: 12,
  },
  pinnedDpLeft: { flex: 1, gap: 3 },
  pinnedDpTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pinnedDpBadge: { fontSize: 10, fontWeight: '900', color: '#FCA5A5', letterSpacing: 0.6 },
  pinnedDpProduct: { fontSize: 15, fontWeight: '900', color: '#fff' },
  pinnedDpAmt: { fontSize: 13, fontWeight: '700', color: '#FEF2F2' },
  pinnedDpRight: { alignItems: 'flex-end', gap: 6 },
  payNowPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#fff',
  },
  payNowPillText: { fontSize: 11, fontWeight: '900', color: '#991B1B' },

  filterSection: { gap: 8 },
  filterRow: { gap: 8 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  filterChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  filterChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  filterChipTextActive: { color: '#fff', fontWeight: '800' },

  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  catChipActive: { backgroundColor: T.amber, borderColor: T.amber },
  catChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  catChipTextActive: { color: '#fff', fontWeight: '800' },

  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiTile: {
    width: '48%',
    padding: 14,
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 6,
  },
  kpiIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiVal: { fontSize: 20, fontWeight: '900', color: T.text1, fontVariant: ['tabular-nums'] },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: T.text2 },

  emptyOnboardCard: { padding: 16, gap: 8, marginBottom: 0 },
  emptyOnboardTitle: { fontSize: 16, fontWeight: '900', color: T.text1 },
  emptyOnboardSub: { fontSize: 13, color: T.text2, lineHeight: 19 },

  sectionBlock: { gap: 10 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: T.text1 },
  seeAllLink: { fontSize: 13, fontWeight: '800', color: T.navy },
  urgentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: T.danger,
  },
  urgentBadgeText: { fontSize: 11, fontWeight: '900', color: '#fff' },

  attentionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  attentionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },
  attentionSub: { fontSize: 12, color: T.text2, marginTop: 2 },

  pipelineCard: { padding: 14, gap: 12, marginBottom: 0 },
  pipelineRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  pipelineStep: { flex: 1, alignItems: 'center', gap: 6 },
  pipelineCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.bg,
  },
  pipelineCount: { fontSize: 15, fontWeight: '900' },
  pipelineLabel: { fontSize: 11, fontWeight: '700', color: T.text2, textAlign: 'center' },

  loaderBox: { padding: 24, alignItems: 'center', justifyContent: 'center' },
  emptyCard: { padding: 16, alignItems: 'center', gap: 10, marginBottom: 0 },
  emptyCardText: { fontSize: 13, color: T.text3, textAlign: 'center' },

  marketCard: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 10,
  },
  marketCardTop: { flexDirection: 'row', gap: 12 },
  thumbBox: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbEmoji: { fontSize: 28 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemName: { fontSize: 15, fontWeight: '800', color: T.text1, flex: 1 },
  itemNoText: { fontSize: 11, fontWeight: '700', color: T.text3 },
  itemSub: { fontSize: 12, fontWeight: '600', color: T.text2 },
  itemMeta: { fontSize: 11, color: T.text3, fontWeight: '600' },
  marketCardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
  },
  priceText: { fontSize: 17, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  qtyText: { fontSize: 11, color: T.text2, fontWeight: '600' },
  ctaPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: T.amber,
  },
  ctaPillText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  blockedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  blockedChipText: { fontSize: 11, fontWeight: '700', color: T.text2 },

  requestCard: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 6,
  },
  reqTargetText: { fontSize: 14, fontWeight: '800', color: T.amber },
  proposalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: `${T.navy}10`,
  },
  proposalBadgeText: { fontSize: 12, fontWeight: '800', color: T.navy },

  modalOverlay: { flex: 1, backgroundColor: T.overlay, justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: T.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    marginBottom: 8,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  drillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    gap: 10,
  },
});
