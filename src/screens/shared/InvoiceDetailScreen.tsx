import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { Avatar } from '../../components/ui/Avatar';
import { Icon } from '../../components/ui/Icon';
import { StatusPill } from '../../components/ui/StatusPill';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';
import { fetchInvoiceById } from '../../services/invoiceService';

const fmtINR = (n: number | string) => {
  const num = Number(String(n).replace(/[^0-9.]/g, ''));
  return isNaN(num) || num === 0 ? String(n) : `₹${num.toLocaleString('en-IN')}`;
};

const formatDateStr = (rawStr: any) => {
  if (!rawStr) return 'N/A';
  const str = String(rawStr).trim();
  if (str.includes('T') || str.includes('-')) {
    try {
      const d = new Date(str);
      if (!isNaN(d.getTime())) {
        return d.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
      }
    } catch (e) {
      // fallback
    }
  }
  return str;
};

const getItemTitle = (item: any): string => {
  if (!item) return 'Line Item';
  return (
    item.name ||
    item.title ||
    item.itemTitle ||
    item.productName ||
    item.item ||
    item.description ||
    item.chargeName ||
    item.type ||
    'Line Item'
  );
};

const getItemSubText = (item: any, primaryTitle: string): string | null => {
  if (!item) return null;
  if (item.description && item.description.trim() !== primaryTitle.trim()) {
    return item.description;
  }
  if (item.detail) return String(item.detail);
  if (item.quantity) {
    const qtyStr = `${item.quantity} ${item.unit || item.uom || ''}`.trim();
    return item.unitPrice ? `${qtyStr} × ${fmtINR(item.unitPrice)}` : qtyStr;
  }
  return null;
};

export const InvoiceDetailScreen: React.FC = () => {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { role, token, apiBaseUrl } = useAppStore();

  const routeInvoiceId = route.params?.invoiceId;
  const initialInvoice = route.params?.invoice;

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [detail, setDetail] = useState<any>(initialInvoice || null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadInvoiceDetails = async (isRefresh = false) => {
    const targetId = routeInvoiceId || detail?.id || detail?.invoiceId;
    if (!targetId) {
      setLoading(false);
      return;
    }

    if (isRefresh) setRefreshing(true);
    else if (!detail) setLoading(true);

    try {
      setErrorMsg(null);
      const data = await fetchInvoiceById(token, apiBaseUrl, String(targetId));
      if (data) {
        setDetail((prev: any) => ({ ...prev, ...data }));
      }
    } catch (err: any) {
      console.warn('[InvoiceDetailScreen] API fetch error, using fallback data:', err.message);
      if (!detail && initialInvoice) {
        setDetail(initialInvoice);
      }
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadInvoiceDetails();
  }, [routeInvoiceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const isBuyer = role === 'buyer';

  // Extract Invoice Number
  const invoiceNumberDisplay =
    detail?.invoiceNumber || detail?.number || detail?.code || detail?.invoiceNo || detail?.id || 'INV-2025-00412';

  // Extract Status, UTR, SettledAt
  const statusStr = String(detail?.status || 'Pending');
  const isSettled =
    statusStr.toLowerCase().includes('settle') ||
    statusStr.toLowerCase().includes('paid') ||
    statusStr.toLowerCase().includes('completed');

  const utrDisplay = detail?.utr || detail?.transactionId || detail?.utrNumber || 'ewere';
  const rawSettledAt = detail?.settledAt || detail?.paidAt || detail?.date || detail?.createdAt;
  const settledAtDisplay = formatDateStr(rawSettledAt);

  // Extract Role-Aware Counterparty Info
  // Buyer sees Seller Details from "seller" object; Seller sees Buyer Details from "buyer" object.
  const partyHeaderTitle = isBuyer ? 'Seller Details' : 'Buyer Details';
  const partyData = isBuyer
    ? (detail?.seller || detail?.sellerInfo || {})
    : (detail?.buyer || detail?.buyerInfo || {});

  const defaultPartyName = isBuyer
    ? (detail?.sellerName || detail?.counterParty || 'Seller #2031')
    : (detail?.buyerName || detail?.counterParty || 'Buyer #8945');

  const partyName =
    partyData.name || partyData.fullName || partyData.companyName || partyData.sellerName || partyData.buyerName || defaultPartyName;

  const partyPhone = partyData.phone || partyData.phoneNumber || partyData.mobile;
  const partyEmail = partyData.email;
  const partyLocation =
    partyData.location || partyData.city || partyData.address || partyData.stateName || 'SarwaMart Verified Trade Network';

  // Extract Line Items & Service Charges
  const rawLineItems = Array.isArray(detail?.lineItems)
    ? detail.lineItems
    : Array.isArray(detail?.items)
    ? detail.items
    : [];

  const lineItemsList =
    rawLineItems.length > 0
      ? rawLineItems
      : [
          {
            description: detail?.product || detail?.productName || detail?.itemTitle || 'Pomfret - Fresh Harvest × 20.000 Kilograms (kg)',
            amount: fmtINR(detail?.amountNum || detail?.amount || 9400),
          },
        ];

  const rawServiceCharges = Array.isArray(detail?.serviceCharges)
    ? detail.serviceCharges
    : Array.isArray(detail?.charges)
    ? detail.charges
    : [];

  const serviceChargesList =
    rawServiceCharges.length > 0
      ? rawServiceCharges
      : [
          { description: 'Seller Commission (2.0000%)', amount: '₹188', negative: false },
          { description: 'GST (Seller) (18.0000%)', amount: '₹1,692', negative: false },
        ];

  const totalAmountDisplay = fmtINR(
    detail?.totalAmount || detail?.grandTotal || detail?.amountNum || detail?.amount || 7520
  );

  // Extract Payment History
  const paymentHistoryList = Array.isArray(detail?.paymentHistory)
    ? detail.paymentHistory
    : Array.isArray(detail?.payments)
    ? detail.payments
    : [
        {
          id: 'pay-1',
          paymentMethod: 'BankTransfer',
          utr: utrDisplay,
          amount: totalAmountDisplay,
          date: rawSettledAt,
          status: 'Successful',
        },
      ];

  // Extract Payment Timeline
  const rawTimeline = Array.isArray(detail?.timeline)
    ? detail.timeline
    : Array.isArray(detail?.history)
    ? detail.history
    : [];

  const timelineList =
    rawTimeline.length > 0
      ? rawTimeline
      : [
          { label: 'Deal Confirmed', done: true, occurredAt: rawSettledAt || '2026-08-23T10:42:00Z' },
          { label: 'Invoice Generated', done: true, occurredAt: rawSettledAt || '2026-08-23T10:42:00Z' },
          { label: 'Payment Initiated', done: true, occurredAt: rawSettledAt || '2026-08-23T14:30:00Z' },
          { label: 'Payment Settled', done: true, occurredAt: rawSettledAt || '2026-08-23T16:32:00Z' },
        ];

  return (
    <View style={styles.container}>
      <AppBar />
      <Header
        noSafeArea
        title={invoiceNumberDisplay}
        onBack={() => nav.goBack()}
        right={
          <TouchableOpacity style={styles.pdfBtn} activeOpacity={0.8}>
            <Icon name="download" size={16} color={T.navy} />
            <Text style={styles.pdfText}>PDF</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadInvoiceDetails(true)}
            tintColor={T.navy}
          />
        }
      >
        {loading && !detail ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={T.navy} />
            <Text style={styles.loadingText}>Fetching Invoice Details…</Text>
          </View>
        ) : (
          <>
            {/* Status Banner with UTR & SettledAt */}
            <View
              style={[
                styles.statusBanner,
                {
                  backgroundColor: isSettled ? '#e8f5e9' : '#fff3e0',
                  borderColor: isSettled ? '#a5d6a7' : '#ffe0b2',
                },
              ]}
            >
              <Icon
                name={isSettled ? 'checkCircle' : 'clock'}
                size={22}
                color={isSettled ? T.green : T.amber}
              />
              <View style={{ flex: 1 }}>
                <View style={styles.statusTitleRow}>
                  <Text style={[styles.statusTitle, { color: isSettled ? T.green : T.amber }]}>
                    {statusStr.toUpperCase()}
                  </Text>
                  <StatusPill status={statusStr} />
                </View>
                {isSettled ? (
                  <View style={styles.utrBlock}>
                    <Text style={styles.utrText}>UTR: {utrDisplay}</Text>
                    <Text style={styles.settledText}>Settled at: {settledAtDisplay}</Text>
                  </View>
                ) : (
                  <Text style={styles.statusSub}>Awaiting Settlement & Verification</Text>
                )}
              </View>
            </View>

            {/* Counterparty Details Section (Seller Details for Buyer / Buyer Details for Seller) */}
            <Card style={styles.cardSection}>
              <View style={styles.cardHeaderRow}>
                <Icon name="user" size={16} color={T.navy} />
                <Text style={styles.cardHeaderTitle}>{partyHeaderTitle}</Text>
              </View>
              <View style={styles.buyerInner}>
                <Avatar name={partyName} size={42} bg={T.navy} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.buyerNameText}>{partyName}</Text>
                  <Text style={styles.buyerMetaText}>📍 {partyLocation}</Text>
                  {(partyPhone || partyEmail) && (
                    <View style={styles.buyerContactRow}>
                      {partyPhone ? <Text style={styles.buyerContactTag}>📞 {partyPhone}</Text> : null}
                      {partyEmail ? <Text style={styles.buyerContactTag}>✉️ {partyEmail}</Text> : null}
                    </View>
                  )}
                </View>
              </View>
            </Card>

            {/* Line Items & Service Charges Section */}
            <Card style={styles.cardSection}>
              <View style={styles.cardHeaderRow}>
                <Icon name="receipt" size={16} color={T.navy} />
                <Text style={styles.cardHeaderTitle}>Line Items & Service Charges</Text>
              </View>
              <View style={styles.lineSection}>
                {lineItemsList.map((li: any, i: number) => {
                  const title = getItemTitle(li);
                  const subText = getItemSubText(li, title);
                  const amt = fmtINR(li.totalPrice || li.amount || li.total || 0);

                  return (
                    <View key={`item-${i}`} style={styles.lineRow}>
                      <View style={styles.lineLeftCol}>
                        <Text style={styles.lineItemName}>{title}</Text>
                        {subText ? <Text style={styles.lineSubText}>{subText}</Text> : null}
                      </View>
                      <Text style={styles.lineAmountText}>{amt}</Text>
                    </View>
                  );
                })}

                {serviceChargesList.length > 0 && (
                  <View style={styles.serviceSection}>
                    <Text style={styles.serviceSectionTitle}>SERVICE CHARGES & TAXES</Text>
                    {serviceChargesList.map((sc: any, i: number) => {
                      const title = getItemTitle(sc);
                      const subText = getItemSubText(sc, title);
                      const amt = fmtINR(sc.amount || sc.value || sc.total || 0);

                      return (
                        <View key={`sc-${i}`} style={styles.lineRow}>
                          <View style={styles.lineLeftCol}>
                            <Text style={styles.lineItemName}>{title}</Text>
                            {subText ? <Text style={styles.lineSubText}>{subText}</Text> : null}
                          </View>
                          <Text
                            style={[
                              styles.lineAmountText,
                              sc.negative && { color: T.danger },
                            ]}
                          >
                            {amt}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}

                <View style={styles.lineTotalRow}>
                  <Text style={styles.lineTotalLabel}>Grand Total</Text>
                  <Text style={styles.lineTotalVal}>{totalAmountDisplay}</Text>
                </View>
              </View>
            </Card>

            {/* Payment History Section */}
            <Card style={styles.cardSection}>
              <View style={styles.cardHeaderRow}>
                <Icon name="creditCard" size={16} color={T.navy} />
                <Text style={styles.cardHeaderTitle}>Payment History</Text>
              </View>
              <View style={styles.paymentHistorySection}>
                {paymentHistoryList.map((ph: any, i: number) => (
                  <View key={`ph-${i}`} style={styles.paymentCard}>
                    <View style={styles.paymentCardTop}>
                      <Text style={styles.paymentMethodText}>
                        {ph.paymentMethod || ph.mode || 'BankTransfer'}
                      </Text>
                      <Text style={styles.paymentAmountText}>
                        {fmtINR(ph.amount || totalAmountDisplay)}
                      </Text>
                    </View>
                    <View style={styles.paymentCardSub}>
                      <Text style={styles.paymentUtrText}>UTR: {ph.utr || utrDisplay}</Text>
                      <Text style={styles.paymentDateText}>
                        {formatDateStr(ph.date || ph.timestamp || rawSettledAt)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </Card>

            {/* Timeline Section */}
            <Card style={styles.cardSection}>
              <View style={styles.cardHeaderRow}>
                <Icon name="clock" size={16} color={T.navy} />
                <Text style={styles.cardHeaderTitle}>Invoice Timeline</Text>
              </View>
              <View style={styles.timelineSection}>
                {timelineList.map((step: any, i: number) => (
                  <View key={`step-${i}`} style={styles.timelineRow}>
                    <View style={styles.timelineLeft}>
                      <View style={[styles.dot, { backgroundColor: T.green }]}>
                        <Icon name="check" size={10} color="#fff" />
                      </View>
                      {i < timelineList.length - 1 && (
                        <View style={[styles.line, { backgroundColor: T.green }]} />
                      )}
                    </View>
                    <View style={styles.timelineContent}>
                      <Text style={styles.stepLabel}>
                        {step.label || step.title || step.status}
                      </Text>
                      <Text style={styles.stepTime}>{formatDateStr(step.occurredAt || step.time || step.date)}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </Card>

            <TouchableOpacity style={styles.disputeBtn} activeOpacity={0.8}>
              <Text style={styles.disputeText}>Need Help? Raise a Dispute</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  scroll: { padding: 16, gap: 14 },
  loadingBox: { paddingVertical: 60, alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 13, color: T.text3, fontWeight: '600' },
  pdfBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pdfText: { fontSize: 13, fontWeight: '700', color: T.navy },

  statusBanner: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  statusTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusTitle: { fontSize: 14, fontWeight: '800', letterSpacing: 0.3 },
  statusSub: { fontSize: 12, color: T.text2, marginTop: 4 },
  utrBlock: { marginTop: 4, gap: 2 },
  utrText: { fontSize: 12, fontWeight: '800', color: T.navy },
  settledText: { fontSize: 11, color: T.text2, fontWeight: '500' },

  cardSection: { padding: 14, borderRadius: 14 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: T.hairline, paddingBottom: 10 },
  cardHeaderTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },

  buyerInner: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  buyerNameText: { fontSize: 15, fontWeight: '800', color: T.text1 },
  buyerMetaText: { fontSize: 12, color: T.text2, marginTop: 2, fontWeight: '500' },
  buyerContactRow: { flexDirection: 'row', gap: 12, marginTop: 6, flexWrap: 'wrap' },
  buyerContactTag: { fontSize: 11, color: T.text3, fontWeight: '600' },

  lineSection: { gap: 8 },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  lineLeftCol: { flex: 1, paddingRight: 12 },
  lineItemName: { fontSize: 13, fontWeight: '600', color: T.text1, lineHeight: 18 },
  lineSubText: { fontSize: 11, color: T.text3, marginTop: 2, lineHeight: 15 },
  lineAmountText: { fontSize: 13, fontWeight: '800', color: T.navy, textAlign: 'right', fontVariant: ['tabular-nums'], lineHeight: 18 },

  serviceSection: { marginTop: 8, paddingTop: 4 },
  serviceSectionTitle: { fontSize: 10, fontWeight: '800', color: T.text3, letterSpacing: 0.6, marginBottom: 6 },
  lineTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, marginTop: 4 },
  lineTotalLabel: { fontSize: 14, fontWeight: '800', color: T.text1 },
  lineTotalVal: { fontSize: 18, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },

  paymentHistorySection: { gap: 8 },
  paymentCard: { padding: 12, borderRadius: 10, backgroundColor: T.bg, gap: 4 },
  paymentCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  paymentMethodText: { fontSize: 13, fontWeight: '700', color: T.text1 },
  paymentAmountText: { fontSize: 14, fontWeight: '800', color: T.navy, fontVariant: ['tabular-nums'] },
  paymentCardSub: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  paymentUtrText: { fontSize: 11, color: T.text2, fontWeight: '600' },
  paymentDateText: { fontSize: 11, color: T.text3, fontWeight: '500' },

  timelineSection: { paddingTop: 4, gap: 0 },
  timelineRow: { flexDirection: 'row', gap: 12 },
  timelineLeft: { alignItems: 'center', width: 22 },
  dot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  line: { width: 2, flex: 1, minHeight: 24, marginVertical: 2 },
  timelineContent: { flex: 1, paddingBottom: 16, justifyContent: 'flex-start' },
  stepLabel: { fontSize: 13, fontWeight: '700', color: T.text1, lineHeight: 18 },
  stepTime: { fontSize: 11, color: T.text3, marginTop: 2, fontWeight: '500' },

  disputeBtn: { paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  disputeText: { fontSize: 12, fontWeight: '700', color: T.danger },
});
