import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
  Linking,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { Avatar } from '../../components/ui/Avatar';
import { Icon } from '../../components/ui/Icon';
import { DetailScreenSkeleton } from '../../components/ui/Skeleton';
import { StatusPill } from '../../components/ui/StatusPill';
import { RoleBottomBar } from '../../components/ui/RoleBottomBar';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useAppStore } from '../../store/appStore';
import { downloadInvoicePdf, fetchInvoiceById } from '../../services/invoiceService';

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
    } catch (e) {}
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
  const t = useT();
  const { role, token, apiBaseUrl, user, showToast } = useAppStore();

  const routeInvoiceId = route.params?.invoiceId;
  const initialInvoice = route.params?.invoice;

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [detail, setDetail] = useState<any>(initialInvoice || null);

  const loadInvoiceDetails = async (isRefresh = false) => {
    const targetId = routeInvoiceId || detail?.id || detail?.invoiceId;
    if (!targetId) {
      setLoading(false);
      return;
    }

    if (isRefresh) setRefreshing(true);
    else if (!detail) setLoading(true);

    try {
      const data = await fetchInvoiceById(token, apiBaseUrl, String(targetId));
      if (data) {
        setDetail((prev: any) => ({ ...prev, ...data }));
      }
    } catch (err: any) {
      console.warn('[InvoiceDetailScreen] API fetch error:', err.message);
      if (!detail && initialInvoice) {
        setDetail(initialInvoice);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadInvoiceDetails();
  }, [routeInvoiceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const isBuyer = role === 'buyer';
  const invoiceNumberDisplay =
    detail?.invoiceNumber ||
    detail?.number ||
    detail?.code ||
    detail?.invoiceNo ||
    detail?.id ||
    'INV-2026-00412';

  const statusStr = String(detail?.status || 'Pending');
  const isSettled = /settle|paid|complete/i.test(statusStr);

  const utrDisplay = detail?.utr || detail?.transactionId || detail?.utrNumber || 'Pending UTR';
  const rawSettledAt = detail?.settledAt || detail?.paidAt || detail?.date || detail?.createdAt;
  const settledAtDisplay = formatDateStr(rawSettledAt);

  // §12.3 Counterparty anonymized for Seller (never expose buyer phone/email)
  const partyHeaderTitle = isBuyer ? 'Seller Details' : 'Buyer Details (Anonymized)';
  const partyData = isBuyer
    ? detail?.seller || detail?.sellerInfo || {}
    : detail?.buyer || detail?.buyerInfo || {};

  const partyName = isBuyer
    ? detail?.sellerCode || detail?.counterParty || 'Verified Seller'
    : detail?.buyerCode ||
      detail?.anonymizedBuyer ||
      (detail?.buyerId
        ? `Buyer #${String(detail.buyerId).slice(-4).toUpperCase()}`
        : detail?.counterParty || 'Verified Buyer');

  const partyLocation =
    partyData.location ||
    partyData.city ||
    partyData.stateName ||
    detail?.region ||
    'SarwaMart Verified Trade Network';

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
            description:
              detail?.product || detail?.productName || detail?.itemTitle || 'Trade Line Item',
            amount: fmtINR(detail?.amountNum || detail?.amount || 0),
          },
        ];

  const rawServiceCharges = Array.isArray(detail?.serviceCharges)
    ? detail.serviceCharges
    : Array.isArray(detail?.charges)
    ? detail.charges
    : [];

  const totalAmountDisplay = fmtINR(
    detail?.sellerReceivable ||
      detail?.totalAmount ||
      detail?.grandTotal ||
      detail?.amountNum ||
      detail?.amount ||
      0
  );

  const paymentHistoryList = Array.isArray(detail?.paymentHistory)
    ? detail.paymentHistory
    : Array.isArray(detail?.payments)
    ? detail.payments
    : [];

  const rawTimeline = Array.isArray(detail?.timeline)
    ? detail.timeline
    : Array.isArray(detail?.history)
    ? detail.history
    : [];

  const timelineList =
    rawTimeline.length > 0
      ? rawTimeline
      : [
          { label: 'Deal Confirmed', done: true, occurredAt: detail?.createdAt },
          { label: 'Invoice Generated', done: true, occurredAt: detail?.createdAt },
          {
            label: isSettled ? 'Payment Settled' : 'Awaiting Settlement',
            done: isSettled,
            occurredAt: isSettled ? rawSettledAt : 'Pending',
          },
        ];

  const handleDownloadPdf = async () => {
    const targetId = routeInvoiceId || detail?.id || detail?.invoiceId;
    if (!targetId) return;
    setDownloadingPdf(true);
    try {
      await downloadInvoicePdf(token, apiBaseUrl, String(targetId), String(invoiceNumberDisplay));
    } catch (err: any) {
      showToast(err.message || 'Invoice PDF is not available yet.', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleContactBranch = () => {
    const branchPhone = user?.branchPhone || '+911800123456';
    Linking.openURL(`tel:${branchPhone}`);
  };

  return (
    <View style={styles.container}>
      <AppBar />

      {/* Curved Royal Marine Navy Invoice Header Crest */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <TouchableOpacity
          onPress={() => nav.goBack()}
          style={styles.backGlassBtn}
          activeOpacity={0.8}
        >
          <Icon name="chevronL" size={18} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroEyebrow}>{t('INVOICE STATEMENT')}</Text>
          <Text style={styles.heroTitle} numberOfLines={1}>
            {String(invoiceNumberDisplay)}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.pdfGlassBtn}
          activeOpacity={0.82}
          disabled={downloadingPdf}
          onPress={handleDownloadPdf}
        >
          <Icon name="download" size={14} color="#FFFFFF" />
          <Text style={styles.pdfGlassText}>{downloadingPdf ? '…' : 'PDF'}</Text>
        </TouchableOpacity>
      </LinearGradient>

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
          <DetailScreenSkeleton withHeroImage={false} />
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
                  <Text
                    style={[
                      styles.statusTitle,
                      { color: isSettled ? T.green : T.amber },
                    ]}
                  >
                    {t(statusStr).toUpperCase()}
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

            {/* Anonymized Counterparty Details Section */}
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

                {rawServiceCharges.length > 0 && (
                  <View style={styles.serviceSection}>
                    <Text style={styles.serviceSectionTitle}>SERVICE CHARGES & TAXES</Text>
                    {rawServiceCharges.map((sc: any, i: number) => {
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
                  <Text style={styles.lineTotalLabel}>
                    {isBuyer ? 'Grand Total Payable' : 'Net Seller Receivable'}
                  </Text>
                  <Text style={styles.lineTotalVal}>{totalAmountDisplay}</Text>
                </View>
              </View>
            </Card>

            {/* Payment History Section */}
            {paymentHistoryList.length > 0 && (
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
                        <Text style={styles.paymentUtrText}>
                          UTR: {ph.utr || utrDisplay}
                        </Text>
                        <Text style={styles.paymentDateText}>
                          {formatDateStr(ph.date || ph.timestamp || rawSettledAt)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </Card>
            )}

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
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: step.done !== false ? T.green : T.amber },
                        ]}
                      >
                        <Icon name="check" size={10} color="#fff" />
                      </View>
                      {i < timelineList.length - 1 && (
                        <View
                          style={[
                            styles.line,
                            { backgroundColor: step.done !== false ? T.green : T.cardBorder },
                          ]}
                        />
                      )}
                    </View>
                    <View style={styles.timelineContent}>
                      <Text style={styles.stepLabel}>
                        {step.label || step.title || step.status}
                      </Text>
                      <Text style={styles.stepTime}>
                        {formatDateStr(step.occurredAt || step.time || step.date)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </Card>

            {/* §12.3 Need help? Contact branch */}
            <TouchableOpacity
              style={styles.contactBranchBtn}
              activeOpacity={0.85}
              onPress={handleContactBranch}
            >
              <Icon name="phone" size={15} color={T.navy} />
              <Text style={styles.contactBranchText}>
                Need help with this invoice? Contact {user?.branchName || 'your branch'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
      <RoleBottomBar activeTab={isBuyer ? 'Payments' : 'Invoices'} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  heroCrest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  backGlassBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEyebrow: { fontSize: 9.5, fontWeight: '900', color: '#FCD34D', letterSpacing: 0.9 },
  heroTitle: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
  pdfGlassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: T.amber,
  },
  pdfGlassText: { fontSize: 12, fontWeight: '900', color: '#FFFFFF' },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  loadingBox: { paddingVertical: 60, alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 13, color: T.text3, fontWeight: '600' },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: `${T.navy}10`,
  },
  pdfText: { fontSize: 12, fontWeight: '800', color: T.navy },

  statusBanner: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  statusTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusTitle: { fontSize: 14, fontWeight: '800', letterSpacing: 0.3 },
  statusSub: { fontSize: 12, color: T.text2, marginTop: 4 },
  utrBlock: { marginTop: 4, gap: 2 },
  utrText: { fontSize: 12, fontWeight: '800', color: T.navy },
  settledText: { fontSize: 11, color: T.text2, fontWeight: '500' },

  cardSection: { padding: 14, borderRadius: 14, marginBottom: 0 },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    paddingBottom: 10,
  },
  cardHeaderTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },

  buyerInner: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  buyerNameText: { fontSize: 15, fontWeight: '800', color: T.text1 },
  buyerMetaText: { fontSize: 12, color: T.text2, marginTop: 2, fontWeight: '500' },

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
  lineAmountText: {
    fontSize: 13,
    fontWeight: '800',
    color: T.navy,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
    lineHeight: 18,
  },

  serviceSection: { marginTop: 8, paddingTop: 4 },
  serviceSectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: T.text3,
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  lineTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    marginTop: 4,
  },
  lineTotalLabel: { fontSize: 14, fontWeight: '800', color: T.text1 },
  lineTotalVal: { fontSize: 18, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },

  paymentHistorySection: { gap: 8 },
  paymentCard: { padding: 12, borderRadius: 10, backgroundColor: T.bg, gap: 4 },
  paymentCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  paymentMethodText: { fontSize: 13, fontWeight: '700', color: T.text1 },
  paymentAmountText: { fontSize: 14, fontWeight: '800', color: T.navy, fontVariant: ['tabular-nums'] },
  paymentCardSub: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  paymentUtrText: { fontSize: 11, color: T.text2, fontWeight: '600' },
  paymentDateText: { fontSize: 11, color: T.text3, fontWeight: '500' },

  timelineSection: { paddingTop: 4, gap: 0 },
  timelineRow: { flexDirection: 'row', gap: 12 },
  timelineLeft: { alignItems: 'center', width: 22 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  line: { width: 2, flex: 1, minHeight: 24, marginVertical: 2 },
  timelineContent: { flex: 1, paddingBottom: 16, justifyContent: 'flex-start' },
  stepLabel: { fontSize: 13, fontWeight: '700', color: T.text1, lineHeight: 18 },
  stepTime: { fontSize: 11, color: T.text3, marginTop: 2, fontWeight: '500' },

  contactBranchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: T.navy,
    backgroundColor: `${T.navy}08`,
  },
  contactBranchText: { fontSize: 13, fontWeight: '800', color: T.navy },
});
