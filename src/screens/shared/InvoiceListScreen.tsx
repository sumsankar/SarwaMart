import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { SegTabs } from '../../components/ui/SegTabs';
import { StatusPill } from '../../components/ui/StatusPill';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { Icon } from '../../components/ui/Icon';
import { ListCardSkeleton } from '../../components/ui/Skeleton';
import { T } from '../../constants/tokens';
import { Invoice } from '../../constants/mockData';
import { useT } from '../../i18n';
import { useAppStore } from '../../store/appStore';
import { downloadInvoicePdf, fetchInvoices, fetchInvoiceStatusCounts } from '../../services/invoiceService';
import { MyDownpaymentItem, getMyDownpayments } from '../../services/buyerService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const PAGE_SIZE = 20;
const fmtINR = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

const getSourceLabel = (inv: Invoice, role: string): string => {
  if (role === 'seller') {
    return inv.source === 'bid' ? 'Item Sold' : 'Request Fulfilled';
  }
  return inv.source === 'bid' ? 'Won Bid' : 'Request Fulfilled';
};

const sourceIcon = (inv: Invoice): string => (inv.source === 'bid' ? 'gavel' : 'edit');

export interface StatusCountItem {
  status: string;
  count: number;
  label: string;
}

export const InvoiceListScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const tr = useT();
  const { role, token, apiBaseUrl, setDueDownpaymentsCount } = useAppStore();
  const showToast = useAppStore(s => s.showToast);
  // The invoice whose PDF is being fetched, so its button shows a loading state
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownload = useCallback(
    async (inv: Invoice) => {
      const invoiceId = String((inv as any).raw?.id || inv.id || '');
      if (!invoiceId || downloadingId) return;
      setDownloadingId(invoiceId);
      try {
        await downloadInvoicePdf(token, apiBaseUrl, invoiceId, String(inv.invoiceNumber || ''));
      } catch (err: any) {
        showToast(err?.message || 'Could not download the invoice. Please try again.', 'error');
      } finally {
        setDownloadingId(null);
      }
    },
    [token, apiBaseUrl, downloadingId, showToast]
  );

  const isBuyer = role === 'buyer';
  const [paymentSegment, setPaymentSegment] = useState<'Downpayments' | 'Invoices'>(
    route.params?.initialSegment || (isBuyer ? 'Downpayments' : 'Invoices')
  );
  const [dpFilter, setDpFilter] = useState<'Due' | 'Paid' | 'Missed'>('Due');
  const [downpayments, setDownpayments] = useState<MyDownpaymentItem[]>([]);
  const [loadingDp, setLoadingDp] = useState<boolean>(false);

  const [seg, setSeg] = useState(route.params?.initialTab || 'All');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<'All' | '30d' | 'Month'>('All');
  const [items, setItems] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [apiStatusItems, setApiStatusItems] = useState<StatusCountItem[]>([]);
  const [totalOpenApi, setTotalOpenApi] = useState<number | null>(null);
  const [totalSettledApi, setTotalSettledApi] = useState<number | null>(null);

  // Per BUYER_JOURNEY_SPEC.md §12: Buyer sees Receivable-direction invoices (what buyer owes)
  const apiDirection = 'Receivable';
  const accentColor = isBuyer ? T.amber : T.navy;

  useEffect(() => {
    if (route.params?.initialSegment) {
      setPaymentSegment(route.params.initialSegment);
    }
    if (route.params?.initialTab) {
      setSeg(route.params.initialTab);
      if (isBuyer && !route.params?.initialSegment) {
        setPaymentSegment('Invoices');
      }
    }
  }, [route.params?.initialSegment, route.params?.initialTab, isBuyer]);

  const loadDownpayments = useCallback(async () => {
    if (!isBuyer) return;
    setLoadingDp(true);
    try {
      const list = await getMyDownpayments(token, apiBaseUrl);
      setDownpayments(list);
      const dueCount = list.filter(d => {
        const st = String(d.downpaymentStatus || '').toLowerCase();
        return st === 'pending' || st === 'claimed';
      }).length;
      setDueDownpaymentsCount(dueCount);
    } catch {
      setDownpayments([]);
    } finally {
      setLoadingDp(false);
    }
  }, [isBuyer, token, apiBaseUrl, setDueDownpaymentsCount]);

  useEffect(() => {
    if (isBuyer) {
      loadDownpayments();
    }
  }, [isBuyer, loadDownpayments]);

  const dueDownpaymentsCount = useMemo(
    () =>
      downpayments.filter(d => {
        const st = String(d.downpaymentStatus || '').toLowerCase();
        return st === 'pending' || st === 'claimed';
      }).length,
    [downpayments]
  );

  const filteredDownpayments = useMemo(() => {
    return downpayments.filter(d => {
      const st = String(d.downpaymentStatus || '')
        .toLowerCase()
        .replace(/[\s_-]/g, '');
      if (dpFilter === 'Due') return st === 'pending' || st === 'claimed';
      if (dpFilter === 'Paid') return st === 'paid';
      return st === 'expired' || st === 'insufficientquantity' || st === 'cancelled';
    });
  }, [downpayments, dpFilter]);

  const defaultStatusTabs: StatusCountItem[] = useMemo(() => {
    const pendingC = items.filter(i => String(i.status).toLowerCase() === 'pending').length;
    const settledC = items.filter(i => /settle|paid/i.test(String(i.status))).length;
    const disputedC = items.filter(i => /disput/i.test(String(i.status))).length;
    const allC = items.length;
    return [
      { status: 'All', count: allC, label: `All (${allC})` },
      { status: 'Pending', count: pendingC, label: `Pending (${pendingC})` },
      { status: 'Settled', count: settledC, label: `Settled (${settledC})` },
      { status: 'Disputed', count: disputedC, label: `Disputed (${disputedC})` },
    ];
  }, [items]);

  const activeStatusTabs = useMemo(
    () => (apiStatusItems.length > 0 ? apiStatusItems : defaultStatusTabs),
    [apiStatusItems, defaultStatusTabs]
  );

  const dynamicTabLabels = useMemo(
    () => activeStatusTabs.map(t => t.label),
    [activeStatusTabs]
  );

  const selectedStatusObj = useMemo(() => {
    return (
      activeStatusTabs.find(
        t =>
          t.label === seg ||
          t.status.toLowerCase() === seg.toLowerCase() ||
          t.label.toLowerCase().startsWith(seg.split(' ')[0].toLowerCase())
      ) || activeStatusTabs[0]
    );
  }, [activeStatusTabs, seg]);

  const currentStatusFilter = selectedStatusObj ? selectedStatusObj.status : 'All';

  const computeDateBounds = useCallback(() => {
    const now = new Date();
    const toIso = (d: Date) => d.toISOString().split('T')[0];
    if (dateFilter === '30d') {
      const start = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
      return { from: toIso(start), to: toIso(now) };
    }
    if (dateFilter === 'Month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: toIso(start), to: toIso(now) };
    }
    return { from: undefined, to: undefined };
  }, [dateFilter]);

  const mapApiInvoice = useCallback(
    (raw: any, idx: number): Invoice => {
      const invNumber =
        raw.invoiceNumber ||
        raw.number ||
        raw.code ||
        raw.invoiceNo ||
        raw.id ||
        `INV-2026-${idx + 100}`;
      const rawId = raw.id || raw.invoiceId || invNumber;
      const rawDirection = String(
        raw.direction || (isBuyer ? 'payable' : 'receivable')
      ).toLowerCase();
      const isPayable =
        rawDirection.includes('payable') || rawDirection.includes('inbound') || isBuyer;

      const counterPartyVal = isBuyer
        ? raw.sellerCode || raw.counterParty || 'Verified Seller'
        : raw.buyerCode ||
          raw.anonymizedBuyer ||
          (raw.buyerId
            ? `Buyer #${String(raw.buyerId).slice(-4).toUpperCase()}`
            : raw.counterParty || 'Verified Buyer');

      const anonymizedBidVal =
        raw.anonymizedBidId ||
        raw.anonymizedBidNo ||
        raw.bidCode ||
        (raw.bidId ? `#${String(raw.bidId).slice(-6)}` : null);

      const prodVal =
        raw.productName ||
        raw.itemTitle ||
        raw.listingTitle ||
        raw.requestTitle ||
        'Seafood / Aqua Trade';
      const amtNum = Number(
        raw.sellerReceivable ?? raw.amount ?? raw.totalAmount ?? raw.total ?? raw.totalPrice ?? 0
      );

      const rawStatusStr = String(raw.status || 'Pending');
      const dueDateVal =
        raw.dueDate ||
        raw.dueIn ||
        raw.paymentDueDate ||
        (raw.daysOverdue ? `${raw.daysOverdue} days overdue` : 'Due in 7 days');
      const dateVal = raw.createdAt || raw.createdOn || raw.date || raw.placedAt || 'Recent';

      return {
        id: String(rawId),
        invoiceNumber: String(invNumber),
        counterParty: String(counterPartyVal),
        anonymizedBidId: anonymizedBidVal ? String(anonymizedBidVal) : undefined,
        direction: isPayable ? 'payable' : 'receivable',
        party: String(counterPartyVal),
        product: prodVal,
        amount: `₹${amtNum.toLocaleString('en-IN')}`,
        amountNum: amtNum,
        dueIn: dueDateVal,
        date:
          typeof dateVal === 'string' && dateVal.includes('T')
            ? dateVal.split('T')[0]
            : String(dateVal),
        status: rawStatusStr as any,
        source: raw.source || (raw.bidId ? 'bid' : 'request'),
        raw,
      };
    },
    [isBuyer]
  );

  const loadStatusCounts = useCallback(async () => {
    try {
      const bounds = computeDateBounds();
      const data = await fetchInvoiceStatusCounts(token, apiBaseUrl, {
        direction: apiDirection,
        from: bounds.from,
        to: bounds.to,
      });

      if (data) {
        const itemsList: StatusCountItem[] = [];
        let totalAllCount = 0;

        const countsArray = Array.isArray(data)
          ? data
          : Array.isArray(data?.counts)
          ? data.counts
          : null;

        if (countsArray) {
          countsArray.forEach((item: any) => {
            const rawStatus = String(item.status || item.key || item.name || '').trim();
            const countVal = Number(item.count ?? item.total ?? item.value ?? 0);
            if (rawStatus) {
              const formattedStatus = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
              itemsList.push({
                status: formattedStatus,
                count: countVal,
                label: `${formattedStatus} (${countVal})`,
              });
              totalAllCount += countVal;
            }
          });
          if (data.totalCount !== undefined && data.totalCount !== null) {
            totalAllCount = Number(data.totalCount);
          }
        } else if (typeof data === 'object') {
          totalAllCount = Number(data.allCount ?? data.totalCount ?? data.total ?? 0);
          Object.keys(data).forEach(key => {
            if (
              [
                'allCount',
                'totalCount',
                'totalPayable',
                'totalReceivable',
                'totalSettled',
                'pendingAmount',
                'paidAmount',
                'counts',
                'message',
              ].includes(key)
            ) {
              return;
            }
            const countVal = Number(data[key]);
            if (!isNaN(countVal)) {
              const formattedStatus = key.charAt(0).toUpperCase() + key.slice(1);
              itemsList.push({
                status: formattedStatus,
                count: countVal,
                label: `${formattedStatus} (${countVal})`,
              });
            }
          });
          if (totalAllCount === 0 && itemsList.length > 0) {
            totalAllCount = itemsList.reduce((sum, i) => sum + i.count, 0);
          }
        }

        if (itemsList.length > 0) {
          setApiStatusItems([
            { status: 'All', count: totalAllCount, label: `All (${totalAllCount})` },
            ...itemsList,
          ]);
        }

        if (
          data.totalReceivable !== undefined ||
          data.totalPayable !== undefined ||
          data.pendingAmount !== undefined
        ) {
          setTotalOpenApi(
            Number(data.totalReceivable ?? data.totalPayable ?? data.pendingAmount ?? 0)
          );
        }
        if (data.totalSettled !== undefined || data.paidAmount !== undefined) {
          setTotalSettledApi(Number(data.totalSettled ?? data.paidAmount ?? 0));
        }
      }
    } catch (err: any) {
      console.warn('[InvoiceListScreen] Status counts fetch note:', err.message);
    }
  }, [token, apiBaseUrl, apiDirection, computeDateBounds]);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        await loadStatusCounts();
        const bounds = computeDateBounds();
        let res = await fetchInvoices(token, apiBaseUrl, {
          page: 1,
          pageSize: PAGE_SIZE,
          status: currentStatusFilter !== 'All' ? currentStatusFilter : undefined,
          direction: apiDirection,
          from: bounds.from,
          to: bounds.to,
          search: search.trim() || undefined,
        });

        let rawItems = Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.invoices)
          ? res.invoices
          : Array.isArray(res)
          ? res
          : [];

        if (rawItems.length === 0) {
          const resFallback = await fetchInvoices(token, apiBaseUrl, {
            page: 1,
            pageSize: PAGE_SIZE,
            status: currentStatusFilter !== 'All' ? currentStatusFilter : undefined,
            from: bounds.from,
            to: bounds.to,
            search: search.trim() || undefined,
          }).catch(() => null);
          const fallbackItems = Array.isArray(resFallback?.items)
            ? resFallback.items
            : Array.isArray(resFallback?.data)
            ? resFallback.data
            : Array.isArray(resFallback)
            ? resFallback
            : [];
          if (fallbackItems.length > 0) {
            res = resFallback;
            rawItems = fallbackItems;
          }
        }

        const mapped = rawItems.map(mapApiInvoice);
        setItems(mapped);
        setTotalCount(res?.totalCount ?? res?.total ?? mapped.length);
      } catch (err: any) {
        console.warn('[InvoiceListScreen] fetch error:', err.message);
        setItems([]);
        setTotalCount(0);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setPage(1);
      }
    },
    [
      token,
      apiBaseUrl,
      currentStatusFilter,
      apiDirection,
      mapApiInvoice,
      loadStatusCounts,
      computeDateBounds,
      search,
    ]
  );

  useEffect(() => {
    loadData();
  }, [currentStatusFilter, role, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      i =>
        String(i.invoiceNumber || '').toLowerCase().includes(q) ||
        String(i.product || '').toLowerCase().includes(q) ||
        String(i.counterParty || '').toLowerCase().includes(q)
    );
  }, [items, search]);

  const totalOpen = useMemo(
    () =>
      totalOpenApi ??
      items
        .filter(i => String(i.status).toLowerCase() === 'pending')
        .reduce((s, i) => s + i.amountNum, 0),
    [totalOpenApi, items]
  );
  const totalSettled = useMemo(
    () =>
      totalSettledApi ??
      items
        .filter(i => /settle|paid/i.test(String(i.status)))
        .reduce((s, i) => s + i.amountNum, 0),
    [totalSettledApi, items]
  );

  const hasMore = items.length < totalCount;

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    try {
      const bounds = computeDateBounds();
      const res = await fetchInvoices(token, apiBaseUrl, {
        page: nextPage,
        pageSize: PAGE_SIZE,
        status: currentStatusFilter !== 'All' ? currentStatusFilter : undefined,
        direction: apiDirection,
        from: bounds.from,
        to: bounds.to,
      });
      const rawItems = Array.isArray(res?.items)
        ? res.items
        : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
        ? res
        : [];
      if (rawItems.length > 0) {
        const mapped = rawItems.map(mapApiInvoice);
        setItems(prev => [...prev, ...mapped]);
        setPage(nextPage);
      }
    } catch (e) {
      // ignore
    } finally {
      setLoadingMore(false);
    }
  }, [
    loadingMore,
    hasMore,
    page,
    computeDateBounds,
    token,
    apiBaseUrl,
    currentStatusFilter,
    apiDirection,
    mapApiInvoice,
  ]);

  const renderItem = useCallback(
    ({ item: inv }: { item: Invoice }) => {
      const isPaid = /settle|paid|complete/i.test(String(inv.status));
      const isDisputed = /disput/i.test(String(inv.status));
      const isOverdue = !isPaid && String(inv.dueIn || '').toLowerCase().startsWith('overdue');

      const dueColor = isOverdue || isDisputed ? T.danger : T.amber;
      const dueIcon = isOverdue || isDisputed ? 'alert' : 'clock';
      const stripColor = isPaid
        ? T.green
        : isDisputed
        ? T.danger
        : isBuyer
        ? T.amber
        : T.navy;

      const amountLabel = isBuyer ? 'AMOUNT TO PAY' : 'NET RECEIVABLE';
      const amountColor = isBuyer ? T.amber : T.navy;
      const sourceText = getSourceLabel(inv, role);

      return (
        <TouchableOpacity
          onPress={() =>
            nav.navigate('InvoiceDetail', {
              invoiceId: inv.raw?.id || inv.id,
              invoice: inv,
            })
          }
          style={styles.card}
          activeOpacity={0.88}
        >
          <View style={[styles.accent, { backgroundColor: stripColor }]} />
          <View style={styles.cardBody}>
            <View style={styles.topRow}>
              <View style={styles.idCol}>
                <Text style={styles.idLabel}>INVOICE</Text>
                <Text style={styles.idText}>{inv.invoiceNumber || inv.id}</Text>
              </View>
              <StatusPill status={inv.status} />
            </View>

            <View style={styles.midSection}>
              <View style={styles.counterpartyRow}>
                <Text style={styles.party} numberOfLines={1}>
                  {inv.counterParty || inv.party}
                </Text>
                {inv.anonymizedBidId ? (
                  <View style={styles.bidTag}>
                    <Text style={styles.bidTagText}>{inv.anonymizedBidId}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.product} numberOfLines={1}>
                {inv.product}
              </Text>
            </View>

            <View style={styles.amountRow}>
              <View>
                <Text style={styles.amountLabel}>{amountLabel}</Text>
                <Text style={[styles.amount, { color: amountColor }]}>{inv.amount}</Text>
              </View>

              <View style={styles.dueBlock}>
                {!isPaid && (
                  <View
                    style={[
                      styles.dueChip,
                      { backgroundColor: `${dueColor}15`, borderColor: `${dueColor}40` },
                    ]}
                  >
                    <Icon name={dueIcon} size={10} color={dueColor} />
                    <Text style={[styles.dueText, { color: dueColor }]}>{inv.dueIn}</Text>
                  </View>
                )}
                <Text style={styles.dateText}>
                  {isPaid ? `Settled on ${inv.date}` : inv.date}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.footer}>
              <View style={styles.footerLeft}>
                {!isBuyer && !isPaid && !isDisputed && (
                  <View style={styles.awaitNote}>
                    <Icon name="clock" size={11} color={T.amber} />
                    <Text style={styles.awaitText}>Awaiting Settlement Payout</Text>
                  </View>
                )}
                {isDisputed && (
                  <View style={styles.disputeNote}>
                    <Icon name="alert" size={11} color={T.danger} />
                    <Text style={styles.disputeText}>Disputed — Contact Branch</Text>
                  </View>
                )}
                {isPaid && (
                  <View style={styles.paidNote}>
                    <Icon name="checkCircle" size={11} color={T.green} />
                    <Text style={styles.paidText}>
                      {isBuyer ? 'Paid in Full' : 'Settled in Full'}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.sourceChipInline}>
                <Icon name={sourceIcon(inv)} size={10} color={T.text3} />
                <Text style={styles.sourceTextInline}>{tr(sourceText)}</Text>
              </View>

              <TouchableOpacity
                onPress={() => handleDownload(inv)}
                disabled={Boolean(downloadingId)}
                style={styles.pdfBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={`Download invoice ${inv.invoiceNumber || ''} as PDF`}
              >
                <Icon name="download" size={12} color={T.navy} />
                <Text style={styles.viewText}>
                  {downloadingId === String((inv as any).raw?.id || inv.id) ? '…' : 'PDF'}
                </Text>
              </TouchableOpacity>

              <View style={styles.viewRow}>
                <Text style={styles.viewText}>{tr('View')}</Text>
                <Icon name="chevronR" size={12} color={T.navy} />
              </View>
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [nav, isBuyer, role, handleDownload, downloadingId]
  );

  return (
    <View style={styles.container}>
      <AppBar />

      {/* Curved Royal Marine Navy Settlements Crest */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <View style={styles.heroTopRow}>
          <View>
            <Text style={styles.heroEyebrow}>
              {tr(isBuyer ? 'PAYMENTS & INVOICES' : 'SETTLEMENTS & PAYOUTS')}
            </Text>
            <Text style={styles.heroTitle}>
              {tr(isBuyer ? 'Payments' : 'My Invoices')}
            </Text>
          </View>
          <View style={styles.roleHeroPill}>
            <Text style={styles.roleHeroPillText}>
              {tr(isBuyer ? 'Buyer Desk' : 'Seller Desk')}
            </Text>
          </View>
        </View>

        {/* Buyer Payments Tab Switcher: Downpayments vs Invoices (§3 & §11) */}
        {isBuyer && (
          <View style={styles.buyerSegmentBar}>
            <TouchableOpacity
              style={[
                styles.buyerSegBtn,
                paymentSegment === 'Downpayments' && styles.buyerSegBtnActive,
              ]}
              onPress={() => setPaymentSegment('Downpayments')}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.buyerSegText,
                  paymentSegment === 'Downpayments' && styles.buyerSegTextActive,
                ]}
              >
                {tr('Downpayments')}
              </Text>
              {dueDownpaymentsCount > 0 && (
                <View style={styles.dueRedBadge}>
                  <Text style={styles.dueRedBadgeText}>{dueDownpaymentsCount}</Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.buyerSegBtn,
                paymentSegment === 'Invoices' && styles.buyerSegBtnActive,
              ]}
              onPress={() => setPaymentSegment('Invoices')}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.buyerSegText,
                  paymentSegment === 'Invoices' && styles.buyerSegTextActive,
                ]}
              >
                {tr('Invoices')}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </LinearGradient>

      {isBuyer && paymentSegment === 'Downpayments' ? (
        <>
          <SegTabs
            tabs={['Due', 'Paid', 'Missed']}
            active={dpFilter}
            onSelect={t => setDpFilter(t as 'Due' | 'Paid' | 'Missed')}
          />

          <Text style={styles.countText}>
            Showing {filteredDownpayments.length}{' '}
            {filteredDownpayments.length === 1 ? 'downpayment' : 'downpayments'}
          </Text>

          {loadingDp && downpayments.length === 0 ? (
            <ListCardSkeleton count={4} />
          ) : (
            <FlatList
              data={filteredDownpayments}
              keyExtractor={d => d.dealId}
              contentContainerStyle={styles.list}
              refreshControl={
                <RefreshControl
                  refreshing={loadingDp}
                  onRefresh={loadDownpayments}
                  tintColor={T.navy}
                />
              }
              renderItem={({ item: dp }) => {
                const stClean = String(dp.downpaymentStatus || '')
                  .toLowerCase()
                  .replace(/[\s_-]/g, '');
                const isPending = stClean === 'pending';
                const expSecs = dp.downpaymentDueAt
                  ? Math.max(
                      0,
                      Math.floor(
                        (new Date(dp.downpaymentDueAt).getTime() - Date.now()) / 1000
                      )
                    )
                  : 0;

                return (
                  <TouchableOpacity
                    style={styles.card}
                    activeOpacity={0.86}
                    onPress={() =>
                      nav.navigate('DownpaymentDetail', {
                        dealId: dp.dealId,
                        deal: dp,
                      })
                    }
                  >
                    <View
                      style={[
                        styles.accent,
                        {
                          backgroundColor:
                            dpFilter === 'Paid'
                              ? T.green
                              : dpFilter === 'Missed'
                              ? T.danger
                              : T.amber,
                        },
                      ]}
                    />
                    <View style={styles.cardBody}>
                      <View style={styles.topRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.party} numberOfLines={1}>
                            {dp.productName}
                          </Text>
                          <Text style={styles.product}>
                            {dp.quantityFinal} {dp.uom || 'kg'} · {dp.sellerName}
                          </Text>
                        </View>
                        <StatusPill status={dp.downpaymentStatus} role="buyer" />
                      </View>

                      <View style={styles.amountRow}>
                        <View>
                          <Text style={styles.amountLabel}>{tr('DOWNPAYMENT DUE')}</Text>
                          <Text style={[styles.amount, { color: T.navy }]}>
                            ₹{Number(dp.downpaymentAmount || 0).toLocaleString('en-IN')}
                          </Text>
                          <Text style={styles.dateText}>
                            {tr('Total payable')}: ₹{Number(dp.buyerPayable || dp.subtotal || 0).toLocaleString('en-IN')}
                          </Text>
                        </View>
                        {isPending && expSecs > 0 ? (
                          <CountdownTimer seedSeconds={expSecs} compact />
                        ) : null}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <View style={[styles.emptyIconWrap, { backgroundColor: `${T.navy}12` }]}>
                    <Icon name="clock" size={26} color={T.navy} />
                  </View>
                  <Text style={styles.emptyTitle}>
                    No {dpFilter.toLowerCase()} downpayments
                  </Text>
                  <Text style={styles.emptySub}>
                    When a bid or proposal is accepted, you have 60 minutes to complete the downpayment here.
                  </Text>
                </View>
              }
            />
          )}
        </>
      ) : (
        <>
          {/* Totals Strip */}
          <View style={[styles.totals, { backgroundColor: accentColor }]}>
            <View style={styles.totalCell}>
              <Text style={styles.totalLabel}>
                {tr(isBuyer ? 'Total Due' : 'Total Receivable (Pending)')}
              </Text>
              <Text style={styles.totalVal}>{fmtINR(totalOpen)}</Text>
            </View>
            <View style={[styles.totalCell, styles.totalCellBorder]}>
              <Text style={styles.totalLabel}>{tr(isBuyer ? 'Paid' : 'Settled Revenue')}</Text>
              <Text style={styles.totalVal}>{fmtINR(totalSettled)}</Text>
            </View>
          </View>

          {/* Search + Date Range Bar (§12.2) */}
          <View style={styles.searchFilterRow}>
            <View style={styles.searchBox}>
              <Icon name="search" size={15} color={T.text3} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={tr('Search invoice # or product…')}
                placeholderTextColor={T.text3}
                style={styles.searchInput}
                returnKeyType="search"
                onSubmitEditing={() => loadData(false)}
              />
              {search.length > 0 && (
                <TouchableOpacity onPress={() => setSearch('')}>
                  <Text style={styles.clearText}>✕</Text>
                </TouchableOpacity>
              )}
            </View>
            {(['All', '30d', 'Month'] as const).map(df => {
              const active = dateFilter === df;
              return (
                <TouchableOpacity
                  key={df}
                  style={[styles.dateChip, active && styles.dateChipActive]}
                  onPress={() => setDateFilter(df)}
                >
                  <Text style={[styles.dateChipText, active && styles.dateChipTextActive]}>
                    {tr(df)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <SegTabs
            tabs={dynamicTabLabels}
            active={selectedStatusObj?.label || 'All'}
            onSelect={setSeg}
          />

          <Text style={styles.countText}>
            Showing {filteredItems.length} {filteredItems.length === 1 ? 'invoice' : 'invoices'}
          </Text>

          {loading && items.length === 0 ? (
            <ListCardSkeleton count={4} />
          ) : (
            <FlatList
              data={filteredItems}
              keyExtractor={i => i.id}
              renderItem={renderItem}
              contentContainerStyle={styles.list}
              onEndReached={loadMore}
              onEndReachedThreshold={0.4}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => loadData(true)}
                  tintColor={accentColor}
                />
              }
              ListEmptyComponent={
                <View style={styles.empty}>
                  <View style={[styles.emptyIconWrap, { backgroundColor: `${accentColor}15` }]}>
                    <Icon name="invoice" size={26} color={accentColor} />
                  </View>
                  <Text style={styles.emptyTitle}>
                    No {currentStatusFilter === 'All' ? '' : `${currentStatusFilter.toLowerCase()} `}invoices
                  </Text>
                  <Text style={styles.emptySub}>
                    Invoices appear here once a downpayment is recorded or a direct purchase completes.
                  </Text>
                </View>
              }
            />
          )}
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  heroCrest: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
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
  },
  heroEyebrow: { fontSize: 10, fontWeight: '900', color: '#FCD34D', letterSpacing: 1 },
  heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.3 },
  roleHeroPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  roleHeroPillText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  buyerSegmentBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    gap: 6,
  },
  buyerSegBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
  },
  buyerSegBtnActive: { backgroundColor: '#FFFFFF' },
  buyerSegText: { fontSize: 13, fontWeight: '800', color: 'rgba(255,255,255,0.88)' },
  buyerSegTextActive: { color: T.navy, fontWeight: '900' },
  dueRedBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: T.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dueRedBadgeText: { fontSize: 10, fontWeight: '900', color: '#fff' },
  totals: {
    flexDirection: 'row',
    margin: 12,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
  },
  totalCell: { flex: 1 },
  totalCellBorder: {
    paddingLeft: 16,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.2)',
  },
  totalLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.75)',
    marginBottom: 4,
    fontWeight: '600',
  },
  totalVal: { fontSize: 18, fontWeight: '900', color: '#fff', fontVariant: ['tabular-nums'] },

  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  searchBox: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: T.card,
    borderRadius: 9,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  searchInput: { flex: 1, fontSize: 12, color: T.text1, paddingVertical: 0 },
  clearText: { fontSize: 13, color: T.text3, paddingHorizontal: 4 },
  dateChip: {
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  dateChipText: { fontSize: 11, fontWeight: '700', color: T.text2 },
  dateChipTextActive: { color: '#fff' },

  countText: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    fontSize: 12,
    color: T.text3,
    fontWeight: '600',
  },
  list: { padding: 16, paddingTop: 6, paddingBottom: 28, gap: 10 },

  card: {
    borderRadius: 12,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    overflow: 'hidden',
  },
  accent: { height: 3 },
  cardBody: { padding: 12, gap: 6 },

  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  idCol: { gap: 1 },
  idLabel: { fontSize: 9, fontWeight: '800', color: T.text3, letterSpacing: 0.5 },
  idText: { fontSize: 13, fontWeight: '800', color: T.navy, fontVariant: ['tabular-nums'] },

  midSection: { gap: 2, marginTop: 2 },
  counterpartyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  party: { fontSize: 15, fontWeight: '800', color: T.text1, flex: 1 },
  bidTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: `${T.navy}12`,
    borderWidth: 1,
    borderColor: `${T.navy}30`,
  },
  bidTagText: { fontSize: 10, fontWeight: '800', color: T.navy },
  product: { fontSize: 12, color: T.text2, fontWeight: '500' },

  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 8,
    backgroundColor: T.bg,
    marginTop: 4,
  },
  amountLabel: { fontSize: 9, fontWeight: '800', color: T.text3, letterSpacing: 0.5 },
  amount: { fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'], marginTop: 1 },
  dueBlock: { alignItems: 'flex-end', gap: 3 },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  dueText: { fontSize: 10, fontWeight: '700' },
  dateText: { fontSize: 10, color: T.text3, fontWeight: '600' },

  divider: { height: 1, backgroundColor: T.hairline, marginTop: 2 },

  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 },
  footerLeft: { flex: 1 },
  awaitNote: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  awaitText: { fontSize: 11, color: T.amber, fontWeight: '700' },
  disputeNote: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  disputeText: { fontSize: 11, color: T.danger, fontWeight: '700' },
  paidNote: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  paidText: { fontSize: 11, color: T.green, fontWeight: '700' },

  sourceChipInline: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 10 },
  sourceTextInline: { fontSize: 11, color: T.text3, fontWeight: '600' },

  viewRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  viewText: { fontSize: 11, fontWeight: '800', color: T.navy },
  pdfBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, marginRight: 12 },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 8 },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19, maxWidth: 280 },

  loadingContainer: { paddingVertical: 60, alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 13, color: T.text3, fontWeight: '600' },
});
