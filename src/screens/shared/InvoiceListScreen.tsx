import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, RefreshControl, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { SegTabs } from '../../components/ui/SegTabs';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { T } from '../../constants/tokens';
import { invoicesForRole, Invoice } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';
import { fetchInvoices, fetchInvoiceStatusCounts } from '../../services/invoiceService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const PAGE_SIZE = 20;

const fmtINR = (n: number) => `₹${n.toLocaleString('en-IN')}`;

const SEG_FILTERS: Record<string, (i: Invoice) => boolean> = {
  All: () => true,
  Pending: i => i.status === 'pending',
  Settled: i => i.status === 'settled',
  Disputed: i => i.status === 'disputed',
};

const sourceLabel = (inv: Invoice): string => {
  if (inv.direction === 'payable') return inv.source === 'bid' ? 'Won bid' : 'Request fulfilled';
  return inv.source === 'bid' ? 'Item sold' : 'Request fulfilled';
};

const sourceIcon = (inv: Invoice): string => (inv.source === 'bid' ? 'gavel' : 'edit');

export interface StatusCountItem {
  status: string;
  count: number;
  label: string;
}

export const InvoiceListScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const { role, token, apiBaseUrl } = useAppStore();
  const [seg, setSeg] = useState('All');
  const [items, setItems] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Dynamic status items parsed directly from API response
  const [apiStatusItems, setApiStatusItems] = useState<StatusCountItem[]>([]);
  const [totalOpenApi, setTotalOpenApi] = useState<number | null>(null);
  const [totalSettledApi, setTotalSettledApi] = useState<number | null>(null);

  const isBuyer = role === 'buyer';
  const directionLabel = isBuyer ? 'You owe' : 'You receive';
  const accentColor = isBuyer ? T.amber : T.navy;

  const myInvoices = useMemo(() => invoicesForRole(role), [role]);

  // Fallback status tabs if API status counts are loading/empty
  const defaultStatusTabs: StatusCountItem[] = useMemo(() => {
    const pendingC = myInvoices.filter(i => i.status === 'pending').length;
    const settledC = myInvoices.filter(i => i.status === 'settled').length;
    const disputedC = myInvoices.filter(i => i.status === 'disputed').length;
    const allC = myInvoices.length;
    return [
      { status: 'All', count: allC, label: `All (${allC})` },
      { status: 'Pending', count: pendingC, label: `Pending (${pendingC})` },
      { status: 'Settled', count: settledC, label: `Settled (${settledC})` },
      { status: 'Disputed', count: disputedC, label: `Disputed (${disputedC})` },
    ];
  }, [myInvoices]);

  const activeStatusTabs = useMemo(() => {
    return apiStatusItems.length > 0 ? apiStatusItems : defaultStatusTabs;
  }, [apiStatusItems, defaultStatusTabs]);

  const dynamicTabLabels = useMemo(() => activeStatusTabs.map(t => t.label), [activeStatusTabs]);

  const selectedStatusObj = useMemo(() => {
    return (
      activeStatusTabs.find(
        t => t.label === seg || t.status === seg || t.label.startsWith(seg.split(' ')[0])
      ) || activeStatusTabs[0]
    );
  }, [activeStatusTabs, seg]);

  const currentStatusFilter = selectedStatusObj ? selectedStatusObj.status : 'All';

  const localAll = useMemo(() => {
    if (currentStatusFilter === 'All') return myInvoices;
    return myInvoices.filter(i => String(i.status).toLowerCase() === currentStatusFilter.toLowerCase());
  }, [myInvoices, currentStatusFilter]);

  const totalOpen = useMemo(
    () => totalOpenApi ?? myInvoices.filter(i => i.status === 'pending').reduce((s, i) => s + i.amountNum, 0),
    [totalOpenApi, myInvoices],
  );
  const totalSettled = useMemo(
    () => totalSettledApi ?? myInvoices.filter(i => i.status === 'settled').reduce((s, i) => s + i.amountNum, 0),
    [totalSettledApi, myInvoices],
  );

  const mapApiInvoice = useCallback((raw: any, idx: number): Invoice => {
    const invNumber = raw.invoiceNumber || raw.number || raw.code || raw.invoiceNo || raw.id || `INV-2025-${idx + 100}`;
    const rawId = raw.id || raw.invoiceId || invNumber;
    const rawDirection = String(raw.direction || (isBuyer ? 'payable' : 'receivable')).toLowerCase();
    const isPayable = rawDirection.includes('payable') || rawDirection.includes('inbound') || isBuyer;

    const partyVal = isPayable
      ? (raw.sellerName || raw.sellerCompanyName || raw.sellerInfo?.name || raw.sellerCode || 'SarwaMart Seller')
      : (raw.buyerName || raw.buyerCompanyName || raw.buyerInfo?.name || raw.buyerCode || 'SarwaMart Buyer');

    const prodVal = raw.productName || raw.itemTitle || raw.listingTitle || raw.requestTitle || 'Agricultural Commodity';
    const amtNum = Number(raw.amount ?? raw.totalAmount ?? raw.total ?? raw.totalPrice ?? 0);

    const rawStatusStr = String(raw.status || 'pending');
    const lowerStatus = rawStatusStr.toLowerCase();
    let mappedStatus: Invoice['status'] = 'pending';
    if (lowerStatus.includes('paid') || lowerStatus.includes('settled') || lowerStatus.includes('completed')) {
      mappedStatus = 'settled';
    } else if (lowerStatus.includes('disput')) {
      mappedStatus = 'disputed';
    } else {
      mappedStatus = 'pending';
    }

    const dueDateVal = raw.dueDate || raw.dueIn || raw.paymentDueDate || (raw.daysOverdue ? `${raw.daysOverdue} days overdue` : 'Due in 7 days');
    const dateVal = raw.createdAt || raw.createdOn || raw.date || raw.placedAt || 'Today';

    return {
      id: String(rawId),
      invoiceNumber: String(invNumber),
      direction: isPayable ? 'payable' : 'receivable',
      party: partyVal,
      product: prodVal,
      amount: `₹${amtNum.toLocaleString('en-IN')}`,
      amountNum: amtNum,
      dueIn: dueDateVal,
      date: typeof dateVal === 'string' && dateVal.includes('T') ? dateVal.split('T')[0] : String(dateVal),
      status: (rawStatusStr || mappedStatus) as any,
      source: raw.source || (raw.bidId ? 'bid' : 'request'),
      raw,
    };
  }, [isBuyer]);

  const loadStatusCounts = useCallback(async () => {
    try {
      const data = await fetchInvoiceStatusCounts(token, apiBaseUrl, {
        direction: isBuyer ? 'Inbound' : 'Outbound',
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
          totalAllCount = Number(data.allCount ?? data.totalCount ?? data.total ?? data.all ?? 0);

          Object.keys(data).forEach(key => {
            if (['allCount', 'totalCount', 'totalPayable', 'totalSettled', 'pendingAmount', 'paidAmount', 'counts', 'message'].includes(key)) {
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
          const fullTabs: StatusCountItem[] = [
            { status: 'All', count: totalAllCount, label: `All (${totalAllCount})` },
            ...itemsList,
          ];
          setApiStatusItems(fullTabs);
        }

        if (data.totalPayable !== undefined || data.pendingAmount !== undefined) {
          setTotalOpenApi(Number(data.totalPayable ?? data.pendingAmount ?? 0));
        }
        if (data.totalSettled !== undefined || data.paidAmount !== undefined) {
          setTotalSettledApi(Number(data.totalSettled ?? data.paidAmount ?? 0));
        }
      }
    } catch (err: any) {
      console.warn('[InvoiceListScreen] Status counts fetch note:', err.message);
    }
  }, [token, apiBaseUrl, isBuyer]);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      await loadStatusCounts();
      const res = await fetchInvoices(token, apiBaseUrl, {
        page: 1,
        pageSize: PAGE_SIZE,
        status: currentStatusFilter !== 'All' ? currentStatusFilter : undefined,
        direction: isBuyer ? 'Inbound' : 'Outbound',
      });

      const rawItems = Array.isArray(res?.items) ? res.items : (Array.isArray(res) ? res : []);
      if (rawItems.length > 0) {
        const mapped = rawItems.map(mapApiInvoice);
        setItems(mapped);
        setTotalCount(res.totalCount ?? mapped.length);
      } else {
        setItems(localAll.slice(0, PAGE_SIZE));
        setTotalCount(localAll.length);
      }
    } catch (err: any) {
      console.warn('[InvoiceListScreen] Invoices API fetch error, using fallback:', err.message);
      setItems(localAll.slice(0, PAGE_SIZE));
      setTotalCount(localAll.length);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setPage(1);
    }
  }, [token, apiBaseUrl, currentStatusFilter, isBuyer, mapApiInvoice, loadStatusCounts, localAll]);

  useEffect(() => {
    loadData();
  }, [currentStatusFilter, role]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasMore = items.length < totalCount;

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;

    try {
      const res = await fetchInvoices(token, apiBaseUrl, {
        page: nextPage,
        pageSize: PAGE_SIZE,
        status: currentStatusFilter !== 'All' ? currentStatusFilter : undefined,
        direction: isBuyer ? 'Inbound' : 'Outbound',
      });

      const rawItems = Array.isArray(res?.items) ? res.items : [];
      if (rawItems.length > 0) {
        const mapped = rawItems.map(mapApiInvoice);
        setItems(prev => [...prev, ...mapped]);
        setPage(nextPage);
      } else {
        setItems(prev => [...prev, ...localAll.slice(prev.length, prev.length + PAGE_SIZE)]);
      }
    } catch (err) {
      setItems(prev => [...prev, ...localAll.slice(prev.length, prev.length + PAGE_SIZE)]);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, currentStatusFilter, isBuyer, token, apiBaseUrl, mapApiInvoice, localAll]);

  const renderItem = useCallback(({ item: inv }: { item: Invoice }) => {
    const isPaid = inv.status === 'settled';
    const isDisputed = inv.status === 'disputed';
    const isOverdue = inv.dueIn.toLowerCase().startsWith('overdue');
    const dueColor = isOverdue ? T.danger : isPaid ? T.green : isDisputed ? T.danger : T.amber;
    const dueIcon = isOverdue ? 'alert' : isPaid ? 'checkCircle' : isDisputed ? 'alert' : 'clock';
    const stripColor = isPaid ? T.green : isDisputed ? T.danger : (inv.direction === 'payable' ? T.amber : T.navy);
    const partyLabel = inv.direction === 'payable' ? 'Pay to' : 'Received from';
    const amountLabel = inv.direction === 'payable' ? 'AMOUNT TO PAY' : 'AMOUNT TO RECEIVE';
    const amountColor = inv.direction === 'payable' ? T.amber : T.navy;

    return (
      <TouchableOpacity onPress={() => nav.navigate('InvoiceDetail')} style={styles.card} activeOpacity={0.85}>
        <View style={[styles.accent, { backgroundColor: stripColor }]} />
        <View style={styles.cardBody}>
          <View style={styles.topRow}>
            <View style={styles.idCol}>
              <Text style={styles.idLabel}>INVOICE</Text>
              <Text style={styles.idText}>{inv.invoiceNumber || inv.id}</Text>
            </View>
            <StatusPill status={inv.status} />
          </View>

          <View style={styles.sourceRow}>
            <View style={[styles.sourceChip, { backgroundColor: `${stripColor}12`, borderColor: `${stripColor}35` }]}>
              <Icon name={sourceIcon(inv)} size={11} color={stripColor} />
              <Text style={[styles.sourceText, { color: stripColor }]}>{sourceLabel(inv)}</Text>
            </View>
            <Text style={styles.directionText}>{directionLabel}</Text>
          </View>

          <Text style={styles.partyLabel}>{partyLabel}</Text>
          <Text style={styles.party} numberOfLines={1}>{inv.party}</Text>
          <Text style={styles.product} numberOfLines={1}>{inv.product}</Text>

          <View style={styles.amountRow}>
            <View>
              <Text style={styles.amountLabel}>{amountLabel}</Text>
              <Text style={[styles.amount, { color: amountColor }]}>{inv.amount}</Text>
            </View>
            <View style={styles.dueBlock}>
              <View style={[styles.dueChip, { backgroundColor: `${dueColor}15`, borderColor: `${dueColor}40` }]}>
                <Icon name={dueIcon} size={11} color={dueColor} />
                <Text style={[styles.dueText, { color: dueColor }]}>{inv.dueIn}</Text>
              </View>
              <Text style={styles.dateText}>{inv.date}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.footer}>
            <View style={styles.footerLeft}>
              {!isPaid && !isDisputed && inv.direction === 'payable' && (
                <View style={styles.payBtn}>
                  <Icon name="send" size={12} color="#fff" />
                  <Text style={styles.payBtnText}>Pay Now</Text>
                </View>
              )}
              {!isPaid && !isDisputed && inv.direction === 'receivable' && (
                <View style={styles.awaitNote}>
                  <Icon name="clock" size={12} color={T.amber} />
                  <Text style={styles.awaitText}>Awaiting payout</Text>
                </View>
              )}
              {isDisputed && (
                <View style={styles.disputeNote}>
                  <Icon name="alert" size={12} color={T.danger} />
                  <Text style={styles.disputeText}>Resolution pending</Text>
                </View>
              )}
              {isPaid && (
                <View style={styles.paidNote}>
                  <Icon name="checkCircle" size={12} color={T.green} />
                  <Text style={styles.paidText}>{inv.direction === 'payable' ? 'Paid in full' : 'Settled in full'}</Text>
                </View>
              )}
            </View>
            <View style={styles.viewRow}>
              <Text style={styles.viewText}>View</Text>
              <Icon name="chevronR" size={14} color={T.navy} />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  }, [nav, directionLabel]);

  const onRefresh = useCallback(() => {
    loadData(true);
  }, [loadData]);

  return (
    <View style={styles.container}>
      <AppBar />
      <Header noSafeArea title="My Invoices" onBack={() => nav.goBack()} />

      {/* Totals strip — labels flip based on role */}
      <View style={[styles.totals, { backgroundColor: accentColor }]}>
        <View style={styles.totalCell}>
          <Text style={styles.totalLabel}>{isBuyer ? 'Total Payable' : 'Total Receivable'}</Text>
          <Text style={styles.totalVal}>{fmtINR(totalOpen)}</Text>
        </View>
        <View style={[styles.totalCell, styles.totalCellBorder]}>
          <Text style={styles.totalLabel}>{isBuyer ? 'Paid' : 'Settled'}</Text>
          <Text style={styles.totalVal}>{fmtINR(totalSettled)}</Text>
        </View>
      </View>

      <View style={styles.subtitleRow}>
        <Icon name={isBuyer ? 'send' : 'download'} size={13} color={accentColor} />
        <Text style={styles.subtitle}>
          {isBuyer
            ? 'Invoices you owe SarwaMart for goods received'
            : 'Invoices SarwaMart owes you for delivered goods'}
        </Text>
      </View>

      <SegTabs tabs={dynamicTabLabels} active={selectedStatusObj.label} onSelect={setSeg} />

      <Text style={styles.countText}>
        Showing {items.length} of {totalCount} {totalCount === 1 ? 'invoice' : 'invoices'}
      </Text>

      {loading && items.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={accentColor} />
          <Text style={styles.loadingText}>Loading invoices…</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={i => i.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accentColor} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={[styles.emptyIconWrap, { backgroundColor: `${accentColor}15` }]}>
                <Icon name="invoice" size={26} color={accentColor} />
              </View>
              <Text style={styles.emptyTitle}>
                No {currentStatusFilter === 'All' ? '' : `${currentStatusFilter.toLowerCase()} `}invoices
              </Text>
              <Text style={styles.emptySub}>
                {isBuyer
                  ? 'Invoices appear here once a bid you placed is accepted or your request is fulfilled.'
                  : 'Invoices appear here once a deal closes.'}
              </Text>
            </View>
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoading}>
                <ActivityIndicator color={accentColor} />
                <Text style={styles.footerText}>Loading more…</Text>
              </View>
            ) : !hasMore && items.length > 0 ? (
              <View style={styles.footerEnd}>
                <Text style={styles.footerEndText}>You're all caught up</Text>
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  totals: { flexDirection: 'row', margin: 12, marginHorizontal: 16, marginBottom: 4, padding: 14, borderRadius: 14 },
  totalCell: { flex: 1 },
  totalCellBorder: { paddingLeft: 16, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.2)' },
  totalLabel: { fontSize: 11, color: 'rgba(255,255,255,0.7)', marginBottom: 4, fontWeight: '600' },
  totalVal: { fontSize: 18, fontWeight: '900', color: '#fff', fontVariant: ['tabular-nums'] },

  subtitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  subtitle: { fontSize: 11, color: T.text3, flex: 1, fontWeight: '600' },

  countText: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4, fontSize: 12, color: T.text3, fontWeight: '600' },
  list: { padding: 16, paddingTop: 8, gap: 12 },

  card: { borderRadius: 14, backgroundColor: T.card, borderWidth: 1, borderColor: T.cardBorder, overflow: 'hidden' },
  accent: { height: 3 },
  cardBody: { padding: 14, gap: 6 },

  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  idCol: { gap: 2 },
  idLabel: { fontSize: 10, fontWeight: '800', color: T.text3, letterSpacing: 0.4 },
  idText: { fontSize: 13, fontWeight: '800', color: T.navy, fontVariant: ['tabular-nums'] },

  sourceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  sourceChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
  sourceText: { fontSize: 11, fontWeight: '800' },
  directionText: { fontSize: 11, color: T.text3, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },

  partyLabel: { fontSize: 10, fontWeight: '800', color: T.text3, letterSpacing: 0.4, marginTop: 6 },
  party: { fontSize: 16, fontWeight: '800', color: T.text1 },
  product: { fontSize: 12, color: T.text2, fontWeight: '600' },

  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 10, backgroundColor: T.bg, marginTop: 6 },
  amountLabel: { fontSize: 10, fontWeight: '800', color: T.text3, letterSpacing: 0.4 },
  amount: { fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'], marginTop: 2 },
  dueBlock: { alignItems: 'flex-end', gap: 4 },
  dueChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, borderWidth: 1 },
  dueText: { fontSize: 11, fontWeight: '800' },
  dateText: { fontSize: 11, color: T.text3, fontWeight: '600' },

  divider: { height: 1, backgroundColor: T.hairline, marginTop: 4 },

  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  footerLeft: { flex: 1 },
  payBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: T.amber, alignSelf: 'flex-start' },
  payBtnText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  awaitNote: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  awaitText: { fontSize: 11, color: T.amber, fontWeight: '700' },
  disputeNote: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  disputeText: { fontSize: 11, color: T.danger, fontWeight: '700' },
  paidNote: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  paidText: { fontSize: 11, color: T.green, fontWeight: '700' },
  viewRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  viewText: { fontSize: 12, fontWeight: '800', color: T.navy },

  footerLoading: { paddingVertical: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  footerText: { fontSize: 13, color: T.text3 },
  footerEnd: { paddingVertical: 24, alignItems: 'center' },
  footerEndText: { fontSize: 12, color: T.text3 },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 8 },
  emptyIconWrap: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19, maxWidth: 280 },

  loadingContainer: { paddingVertical: 60, alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 13, color: T.text3, fontWeight: '600' },
});
