import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { DetailScreenSkeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';
import {
  createSellerProposal,
  getBuyerRequestById,
  getMyProposals,
} from '../../services/sellerService';
import { sameGuid } from '../../services/registrationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

export const BuyerRequestDetailScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const { selectedRequest, setSelectedRequest, token, apiBaseUrl, showToast } = useAppStore();

  const requestIdParam =
    route.params?.requestId ||
    route.params?.request?.id ||
    selectedRequest?.id;

  const [req, setReq] = useState<any>(route.params?.request || selectedRequest || null);
  const [existingProposal, setExistingProposal] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  // Proposal Bottom Sheet state (§9.3)
  const [showProposalSheet, setShowProposalSheet] = useState<boolean>(
    Boolean(route.params?.openProposalSheet)
  );
  const [pricePerUnit, setPricePerUnit] = useState<string>('');
  const [quantityOffered, setQuantityOffered] = useState<string>('');
  const [deliveryDays, setDeliveryDays] = useState<string>('3');
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loadRequestAndProposal = useCallback(async () => {
    if (!requestIdParam) return;
    setLoading(true);
    try {
      const [detailRes, proposalsRes] = await Promise.all([
        getBuyerRequestById(token, apiBaseUrl, String(requestIdParam)).catch(() => null),
        getMyProposals(token, apiBaseUrl, 1, 50).catch(() => ({ items: [] })),
      ]);

      if (detailRes) {
        const merged = { ...req, ...detailRes };
        setReq(merged);
        setSelectedRequest(merged);
        if (!pricePerUnit && (merged.targetPrice || merged.expectedPrice)) {
          setPricePerUnit(String(merged.targetPrice || merged.expectedPrice));
        }
        if (!quantityOffered && (merged.remainingQuantity || merged.quantity)) {
          setQuantityOffered(String(merged.remainingQuantity || merged.quantity));
        }
      }

      const rawProps = Array.isArray(proposalsRes)
        ? proposalsRes
        : proposalsRes?.items || proposalsRes?.data || proposalsRes?.proposals || [];
      const found = rawProps.find((p: any) =>
        sameGuid(String(p.requestId || ''), String(requestIdParam))
      );
      if (found) {
        setExistingProposal(found);
      }
    } catch (e) {
      console.warn('[BuyerRequestDetailScreen] load error:', e);
    } finally {
      setLoading(false);
    }
  }, [requestIdParam, token, apiBaseUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (req) {
      if (!pricePerUnit && req.targetPrice) setPricePerUnit(String(req.targetPrice));
      if (!quantityOffered && (req.remQty || req.remainingQuantity || req.quantity)) {
        setQuantityOffered(String(req.remQty || req.remainingQuantity || req.quantity));
      }
    }
    loadRequestAndProposal();
  }, [loadRequestAndProposal]);

  if (!req) {
    return (
      <View style={styles.container}>
        <AppBar />
        <Header noSafeArea title="Buyer Request" onBack={() => nav.goBack()} />
        {loading ? (
          <ScrollView showsVerticalScrollIndicator={false}>
            <DetailScreenSkeleton withHeroImage={false} />
          </ScrollView>
        ) : (
          <View style={styles.fallback}>
            <Text style={styles.fallbackText}>This buyer request is no longer available.</Text>
          </View>
        )}
      </View>
    );
  }

  const uom = req.uom || 'kg';
  const totalQty = Number(req.totalQty ?? req.quantity ?? 100);
  const remQty = Number(req.remQty ?? req.remainingQuantity ?? totalQty);
  const targetPrice = Number(req.targetPrice ?? req.expectedPrice ?? 0);
  const priceDisplay =
    targetPrice > 0 ? `₹${targetPrice.toLocaleString('en-IN')}/${uom}` : req.price || 'Open';
  const buyerLabel =
    req.buyer ||
    req.buyerCode ||
    (req.buyerId ? `Buyer #${String(req.buyerId).slice(-4).toUpperCase()}` : 'Verified Buyer');
  const productTitle = req.product || req.name || req.productName || 'Buyer Requirement';
  const categorySub = req.sub || req.subcategoryName || req.categoryName || 'Seafood';
  const locDisplay = req.loc || req.region || req.location || 'India';
  const expSecs = req.expSecs || 28800;

  const handleSubmitProposal = async () => {
    const p = parseFloat(pricePerUnit);
    const q = parseFloat(quantityOffered);
    const d = parseInt(deliveryDays, 10);

    if (isNaN(p) || p <= 0) {
      showToast('Enter a valid price per unit greater than ₹0.', 'error');
      return;
    }
    if (isNaN(q) || q <= 0 || q > remQty) {
      showToast(`Quantity offered must be between 1 and ${remQty} ${uom}.`, 'error');
      return;
    }
    if (isNaN(d) || d < 1 || d > 90) {
      showToast('Delivery timeline must be between 1 and 90 days.', 'error');
      return;
    }
    if (note.length > 500) {
      showToast('Note cannot exceed 500 characters.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createSellerProposal(token, apiBaseUrl, {
        requestId: String(req.id),
        pricePerUnit: Number(p.toFixed(2)),
        quantityOffered: Number(q.toFixed(3)),
        deliveryDays: d,
        note: note.trim() || undefined,
      });
      setExistingProposal(
        created || {
          id: `prop_${Date.now()}`,
          requestId: req.id,
          pricePerUnit: p,
          quantityOffered: q,
          deliveryDays: d,
          note: note.trim(),
          status: 'Pending',
        }
      );
      setShowProposalSheet(false);
      showToast('Proposal submitted successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not submit proposal.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const totalProposalVal =
    (parseFloat(pricePerUnit) || 0) * (parseFloat(quantityOffered) || 0);

  return (
    <View style={styles.container}>
      <AppBar />
      <Header
        noSafeArea
        title="Buyer Request"
        onBack={() => nav.goBack()}
        right={<StatusPill status={req.status || 'Open'} />}
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={styles.heroEmoji}>{productIcon(categorySub)}</Text>
        </View>

        <View style={styles.body}>
          {/* Title + Target Price */}
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.product}>{productTitle}</Text>
              <Text style={styles.sub}>{categorySub} · Buyer Requirement</Text>
            </View>
            <View style={styles.priceBlock}>
              <Text style={styles.priceLabel}>TARGET PRICE</Text>
              <Text style={styles.price}>{priceDisplay}</Text>
            </View>
          </View>

          {/* Closes-in strip */}
          <View style={styles.strip}>
            <View style={styles.stripLeft}>
              <Icon name="clock" size={14} color={T.amber} />
              <Text style={styles.stripText}>Request closes in</Text>
            </View>
            <CountdownTimer seedSeconds={expSecs} compact />
          </View>

          {/* Specs grid */}
          <Card style={styles.cardNoMargin}>
            <View style={styles.grid}>
              {[
                ['Quantity Needed', `${remQty} of ${totalQty} ${uom}`],
                ['Target Price', priceDisplay],
                ['Category', categorySub],
                ['Delivery Region', locDisplay],
              ].map(([k, v]) => (
                <View key={k} style={styles.gridCell}>
                  <Text style={styles.gridKey}>{k}</Text>
                  <Text style={styles.gridVal}>{v}</Text>
                </View>
              ))}
            </View>
          </Card>

          {/* Anonymized Buyer Card */}
          <Card style={styles.cardNoMargin}>
            <View style={styles.buyerInner}>
              <View style={styles.buyerAvatar}>
                <Icon name="user" size={20} color={T.amber} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.buyerName}>{buyerLabel}</Text>
                <View style={styles.buyerMeta}>
                  <Text style={styles.buyerVerified}>✓ Verified SarwaMart Buyer</Text>
                </View>
              </View>
            </View>
          </Card>

          {/* Buyer's Requirements / Notes */}
          {req.note || req.description ? (
            <View style={styles.noteWrap}>
              <Text style={styles.sectionLabel}>Buyer’s Requirements & Notes</Text>
              <View style={styles.noteCard}>
                <Icon name="info" size={16} color={T.amber} />
                <Text style={styles.noteText}>{req.note || req.description}</Text>
              </View>
            </View>
          ) : null}

          {/* Existing Submitted Proposal Card (if already submitted) */}
          {existingProposal ? (
            <Card style={styles.submittedPropCard}>
              <View style={styles.submittedPropHeader}>
                <Text style={styles.submittedPropTitle}>YOUR SUBMITTED PROPOSAL</Text>
                <StatusPill status={existingProposal.status || 'Pending'} role="seller" />
              </View>
              <View style={styles.submittedPropBody}>
                <Text style={styles.submittedPropPrice}>
                  ₹{Number(existingProposal.pricePerUnit || 0).toLocaleString('en-IN')}/{uom}
                </Text>
                <Text style={styles.submittedPropSub}>
                  {existingProposal.quantityOffered} {uom} · Delivery in{' '}
                  {existingProposal.deliveryDays || 3} days
                </Text>
                {existingProposal.note ? (
                  <Text style={styles.submittedPropNote}>“{existingProposal.note}”</Text>
                ) : null}
              </View>
              <Button
                label="Open Proposal Negotiation →"
                fullWidth
                size="sm"
                onPress={() =>
                  nav.navigate('Negotiation', {
                    sourceType: 2,
                    sourceId: String(existingProposal.id),
                    counterpartyName: buyerLabel,
                    itemTitle: `${productTitle} · ${existingProposal.quantityOffered} ${uom}`,
                    unit: uom,
                    initialPrice: Number(existingProposal.pricePerUnit || targetPrice),
                    initialQuantity: Number(existingProposal.quantityOffered || remQty),
                  })
                }
              />
            </Card>
          ) : (
            <View style={styles.hint}>
              <Icon name="send" size={14} color={T.navy} />
              <Text style={styles.hintText}>
                Submit a proposal with your offered price, quantity, and delivery timeline. The buyer will review and may counter or accept.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Sticky Bottom CTA */}
      <View style={styles.cta}>
        <View style={{ flex: 1 }}>
          <Text style={styles.ctaSub}>Remaining needed</Text>
          <Text style={styles.ctaCat}>
            {remQty} {uom} · Target {priceDisplay}
          </Text>
        </View>
        {existingProposal ? (
          <Button
            label="View Negotiation"
            onPress={() =>
              nav.navigate('Negotiation', {
                sourceType: 2,
                sourceId: String(existingProposal.id),
                counterpartyName: buyerLabel,
                itemTitle: `${productTitle} · ${existingProposal.quantityOffered} ${uom}`,
                unit: uom,
              })
            }
            style={styles.ctaBtn}
          />
        ) : (
          <Button
            label="Submit Proposal"
            onPress={() => setShowProposalSheet(true)}
            style={styles.ctaBtn}
          />
        )}
      </View>

      {/* §9.3 Submit Proposal Bottom Sheet */}
      <Modal
        visible={showProposalSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowProposalSheet(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetOverlay}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setShowProposalSheet(false)}
          />
          <View style={styles.sheetBox}>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Submit Proposal</Text>
                <Text style={styles.sheetSubtitle}>
                  {productTitle} · {buyerLabel}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowProposalSheet(false)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 12, marginVertical: 14 }}>
              <View>
                <Text style={styles.fieldLabel}>
                  Your Price per {uom} (₹) * (Buyer Target: {priceDisplay})
                </Text>
                <TextInput
                  value={pricePerUnit}
                  onChangeText={setPricePerUnit}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 280"
                  style={styles.sheetInput}
                />
              </View>

              <View>
                <Text style={styles.fieldLabel}>
                  Quantity Offered ({uom}) * (Max remaining: {remQty} {uom})
                </Text>
                <TextInput
                  value={quantityOffered}
                  onChangeText={setQuantityOffered}
                  keyboardType="decimal-pad"
                  placeholder={`Max ${remQty}`}
                  style={styles.sheetInput}
                />
              </View>

              <View>
                <Text style={styles.fieldLabel}>Delivery Timeline (Days) * (1–90)</Text>
                <TextInput
                  value={deliveryDays}
                  onChangeText={setDeliveryDays}
                  keyboardType="number-pad"
                  placeholder="e.g. 3"
                  style={styles.sheetInput}
                />
              </View>

              <View>
                <Text style={styles.fieldLabel}>Note to Buyer (Optional, max 500 chars)</Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Add quality, grade, or cold-chain delivery details…"
                  multiline
                  maxLength={500}
                  style={[styles.sheetInput, { height: 68, paddingTop: 10 }]}
                />
              </View>

              {totalProposalVal > 0 && (
                <View style={styles.proposalTotalStrip}>
                  <Text style={styles.proposalTotalLabel}>Total Proposal Value:</Text>
                  <Text style={styles.proposalTotalVal}>
                    ₹{totalProposalVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </Text>
                </View>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                label="Cancel"
                variant="secondary"
                onPress={() => setShowProposalSheet(false)}
                style={{ flex: 1 }}
              />
              <Button
                label={submitting ? 'Submitting…' : 'Send Proposal'}
                disabled={submitting}
                onPress={handleSubmitProposal}
                style={{ flex: 1.4 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  fallbackText: { fontSize: 14, color: T.text3 },

  hero: {
    height: 150,
    backgroundColor: `${T.amber}12`,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  heroEmoji: { fontSize: 72 },

  body: { padding: 16, gap: 14 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  product: { fontSize: 22, fontWeight: '900', color: T.text1 },
  sub: { fontSize: 13, color: T.text2, marginTop: 2, fontWeight: '600' },
  priceBlock: { alignItems: 'flex-end' },
  priceLabel: { fontSize: 9, color: T.text3, fontWeight: '800', letterSpacing: 0.5 },
  price: { fontSize: 20, fontWeight: '900', color: T.amber, fontVariant: ['tabular-nums'] },

  strip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    backgroundColor: `${T.amber}12`,
    borderWidth: 1,
    borderColor: `${T.amber}30`,
  },
  stripLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stripText: { fontSize: 13, color: T.text2, fontWeight: '600' },

  cardNoMargin: { marginBottom: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 14, gap: 12 },
  gridCell: { width: '47%' },
  gridKey: { fontSize: 10, color: T.text3, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase' },
  gridVal: { fontSize: 14, fontWeight: '800', color: T.text1, marginTop: 2 },

  buyerInner: { padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center' },
  buyerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: `${T.amber}20`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyerName: { fontSize: 15, fontWeight: '800', color: T.text1 },
  buyerMeta: { flexDirection: 'row', gap: 8, marginTop: 2 },
  buyerVerified: { fontSize: 12, color: T.green, fontWeight: '700' },

  noteWrap: { gap: 8 },
  sectionLabel: { fontSize: 12, fontWeight: '800', color: T.text3, textTransform: 'uppercase', letterSpacing: 0.4 },
  noteCard: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    borderLeftWidth: 4,
    borderLeftColor: T.amber,
  },
  noteText: { flex: 1, fontSize: 13, color: T.text1, lineHeight: 19 },

  submittedPropCard: {
    padding: 14,
    gap: 10,
    borderColor: T.navy,
    borderWidth: 1.5,
    marginBottom: 0,
  },
  submittedPropHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  submittedPropTitle: { fontSize: 10, fontWeight: '900', color: T.navy, letterSpacing: 0.5 },
  submittedPropBody: { gap: 3 },
  submittedPropPrice: { fontSize: 20, fontWeight: '900', color: T.navy },
  submittedPropSub: { fontSize: 12, fontWeight: '700', color: T.text2 },
  submittedPropNote: { fontSize: 12, fontStyle: 'italic', color: T.text3, marginTop: 2 },

  hint: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: `${T.navy}06`,
    borderWidth: 1,
    borderColor: `${T.navy}15`,
    alignItems: 'flex-start',
  },
  hintText: { flex: 1, fontSize: 12, color: T.text2, lineHeight: 17 },

  cta: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: T.card,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ctaSub: { fontSize: 11, color: T.text3, fontWeight: '600' },
  ctaCat: { fontSize: 13, fontWeight: '800', color: T.text1 },
  ctaBtn: { height: 46, borderRadius: 12, paddingHorizontal: 18 },

  sheetOverlay: { flex: 1, backgroundColor: T.overlay, justifyContent: 'flex-end' },
  sheetBox: {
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
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  sheetTitle: { fontSize: 17, fontWeight: '900', color: T.text1 },
  sheetSubtitle: { fontSize: 12, color: T.text2, marginTop: 2 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: T.text2, marginBottom: 4 },
  sheetInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    paddingHorizontal: 12,
    fontSize: 14,
    color: T.text1,
  },
  proposalTotalStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    backgroundColor: `${T.green}12`,
    borderWidth: 1,
    borderColor: `${T.green}30`,
  },
  proposalTotalLabel: { fontSize: 12, fontWeight: '700', color: T.green },
  proposalTotalVal: { fontSize: 16, fontWeight: '900', color: T.green, fontVariant: ['tabular-nums'] },
});
