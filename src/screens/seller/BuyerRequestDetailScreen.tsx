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
  Image,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { DetailScreenSkeleton } from '../../components/ui/Skeleton';
import { RoleBottomBar } from '../../components/ui/RoleBottomBar';
import { getSpeciesPhoto, formatMarketExpiryLabel } from '../../components/ui/MarketCard';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { Button } from '../../components/ui/Button';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useT } from '../../i18n';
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
  const tr = useT();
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
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();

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
  const buyerObj =
    req.buyer && typeof req.buyer === 'object' ? (req.buyer as Record<string, any>) : null;
  const buyerLabel = String(
    buyerObj?.displayName ||
      buyerObj?.name ||
      buyerObj?.buyerCode ||
      (typeof req.buyer === 'string' && req.buyer.trim() ? req.buyer : '') ||
      (typeof req.buyerName === 'string' && req.buyerName.trim() ? req.buyerName : '') ||
      req.buyerCode ||
      (buyerObj?.buyerId || req.buyerId
        ? `Buyer #${String(buyerObj?.buyerId || req.buyerId).slice(-4).toUpperCase()}`
        : 'Verified Buyer')
  );
  const productTitle = String(req.product || req.name || req.productName || 'Buyer Requirement');
  const categorySub = String(req.sub || req.subcategoryName || req.categoryName || 'Seafood');
  const locDisplay = String(req.loc || req.region || req.location || 'India');
  const expSecs = Number(req.expSecs || 28800);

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
  const speciesPhoto = getSpeciesPhoto(categorySub || productTitle);
  const expiryDateText = formatMarketExpiryLabel(req);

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
        contentContainerStyle={{ paddingBottom: 112 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial Hero Banner with Species Photo + Gradient Scrim */}
        <View style={styles.heroWrap}>
          {speciesPhoto ? (
            <Image source={speciesPhoto} style={styles.heroImg} resizeMode="cover" />
          ) : (
            <LinearGradient
              colors={['#0A3A82', '#104698', '#0A2758']}
              style={StyleSheet.absoluteFill}
            />
          )}
          <LinearGradient
            colors={['rgba(10,29,55,0.28)', 'rgba(10,29,55,0.88)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.heroOverlay}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.heroBuyerPill}>
                <Icon name="user" size={11} color="#FEF3C7" />
                <Text style={styles.heroBuyerPillText}>{buyerLabel}</Text>
              </View>
              <View style={styles.heroTimerChip}>
                <CountdownTimer seedSeconds={expSecs} compact />
              </View>
            </View>

            <View style={styles.heroBottomRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.heroEyebrow}>BUYING DEMAND · {categorySub.toUpperCase()}</Text>
                <Text style={styles.heroProductTitle} numberOfLines={2}>
                  {productTitle}
                </Text>
                {expiryDateText ? (
                  <Text style={styles.heroExpirySub}>Closes: {expiryDateText}</Text>
                ) : null}
              </View>
              <View style={styles.heroPricePill}>
                <Text style={styles.heroPriceLabel}>TARGET</Text>
                <Text style={styles.heroPriceVal}>{priceDisplay}</Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        <View style={styles.body}>
          {/* Specs Matrix Card */}
          <View style={styles.elevatedCard}>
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
          </View>

          {/* Anonymized Buyer Verification Card */}
          <View style={styles.elevatedCard}>
            <View style={styles.buyerInner}>
              <View style={styles.buyerAvatar}>
                <Icon name="shield" size={18} color="#D97706" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.buyerName}>{buyerLabel}</Text>
                <Text style={styles.buyerVerified}>✓ Verified SarwaMart Buying Desk</Text>
              </View>
              <View style={styles.locBadge}>
                <Icon name="mapPin" size={11} color={T.navy} />
                <Text style={styles.locBadgeText} numberOfLines={1}>
                  {locDisplay}
                </Text>
              </View>
            </View>
          </View>

          {/* Buyer's Requirements / Notes */}
          {req.note || req.description ? (
            <View style={styles.noteWrap}>
              <Text style={styles.sectionLabel}>{tr('Buyer’s Requirements & Notes')}</Text>
              <View style={styles.noteCard}>
                <Icon name="info" size={16} color="#D97706" />
                <Text style={styles.noteText}>{req.note || req.description}</Text>
              </View>
            </View>
          ) : null}

          {/* Existing Submitted Proposal Card */}
          {existingProposal ? (
            <View style={styles.submittedPropCard}>
              <View style={styles.submittedPropHeader}>
                <Text style={styles.submittedPropTitle}>{tr('YOUR SUBMITTED PROPOSAL')}</Text>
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
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.gradBtnWrap}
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
              >
                <LinearGradient
                  colors={['#0A3A82', '#144FA4']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.gradBtn}
                >
                  <Icon name="msgCircle" size={14} color="#FFFFFF" />
                  <Text style={styles.gradBtnText}>{tr('Open Proposal Negotiation →')}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.hint}>
              <Icon name="send" size={14} color={T.navy} />
              <Text style={styles.hintText}>
                {tr('Submit a proposal with your offered price, quantity, and delivery timeline. The buyer will review and may counter or accept.')}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Sticky Bottom CTA */}
      <View style={styles.cta}>
        <View style={{ flex: 1 }}>
          <Text style={styles.ctaSub}>{tr('REMAINING NEEDED')}</Text>
          <Text style={styles.ctaCat} numberOfLines={1}>
            {remQty} {uom} · {priceDisplay}
          </Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.ctaBtnWrap}
          onPress={() =>
            existingProposal
              ? nav.navigate('Negotiation', {
                  sourceType: 2,
                  sourceId: String(existingProposal.id),
                  counterpartyName: buyerLabel,
                  itemTitle: `${productTitle} · ${existingProposal.quantityOffered} ${uom}`,
                  unit: uom,
                })
              : setShowProposalSheet(true)
          }
        >
          <LinearGradient
            colors={existingProposal ? ['#0A3A82', '#144FA4'] : ['#FFA000', '#E58E00']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.ctaBtnGrad}
          >
            <Text style={styles.ctaBtnText}>
              {tr(existingProposal ? 'Negotiate →' : 'Submit Proposal →')}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      <RoleBottomBar activeTab="Requests" />

      {/* §9.3 Submit Proposal Bottom Sheet */}
      <Modal
        visible={showProposalSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowProposalSheet(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.sheetOverlay, { paddingBottom: effectiveBottomInset }]}
          onLayout={onContainerLayout}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setShowProposalSheet(false)}
          />
          <View style={styles.sheetBox}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{tr('Submit Proposal')}</Text>
                <Text style={styles.sheetSubtitle} numberOfLines={1}>
                  {productTitle} · {buyerLabel}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowProposalSheet(false)}
                style={styles.sheetCloseBtn}
              >
                <Icon name="x" size={16} color={T.text2} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 420 }}
            >
              <View style={{ gap: 12, paddingVertical: 14 }}>
                <View>
                  <Text style={styles.fieldLabel}>
                    Your Price per {uom} (₹) * (Target: {priceDisplay})
                  </Text>
                  <TextInput
                    value={pricePerUnit}
                    onChangeText={setPricePerUnit}
                    keyboardType="decimal-pad"
                    placeholder="e.g. 280"
                    placeholderTextColor="#94A3B8"
                    style={styles.sheetInput}
                  />
                </View>

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Qty ({uom}) * (Max {remQty})</Text>
                    <TextInput
                      value={quantityOffered}
                      onChangeText={setQuantityOffered}
                      keyboardType="decimal-pad"
                      placeholder={`Max ${remQty}`}
                      placeholderTextColor="#94A3B8"
                      style={styles.sheetInput}
                    />
                  </View>
                  <View style={{ flex: 0.9 }}>
                    <Text style={styles.fieldLabel}>Delivery (Days) *</Text>
                    <TextInput
                      value={deliveryDays}
                      onChangeText={setDeliveryDays}
                      keyboardType="number-pad"
                      placeholder="e.g. 3"
                      placeholderTextColor="#94A3B8"
                      style={styles.sheetInput}
                    />
                  </View>
                </View>

                <View>
                  <Text style={styles.fieldLabel}>Note to Buyer (Optional)</Text>
                  <TextInput
                    value={note}
                    onChangeText={setNote}
                    placeholder="Quality, grade, or cold-chain delivery details…"
                    placeholderTextColor="#94A3B8"
                    multiline
                    maxLength={500}
                    style={[styles.sheetInput, { height: 68, paddingTop: 10 }]}
                  />
                </View>

                {totalProposalVal > 0 && (
                  <View style={styles.proposalTotalStrip}>
                    <Text style={styles.proposalTotalLabel}>Total Proposal Value</Text>
                    <Text style={styles.proposalTotalVal}>
                      ₹{totalProposalVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </Text>
                  </View>
                )}
              </View>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10, paddingTop: 8 }}>
              <Button
                label="Cancel"
                variant="secondary"
                onPress={() => setShowProposalSheet(false)}
                style={{ flex: 1 }}
              />
              <Button
                label={submitting ? 'Submitting…' : 'Send Proposal →'}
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
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  fallbackText: { fontSize: 14, color: T.text3 },

  heroWrap: {
    height: 186,
    backgroundColor: '#0A3A82',
    position: 'relative',
    overflow: 'hidden',
  },
  heroImg: { width: '100%', height: '100%' },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    justifyContent: 'space-between',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroBuyerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,160,0,0.28)',
    borderWidth: 1,
    borderColor: 'rgba(252,211,77,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroBuyerPillText: { fontSize: 11, fontWeight: '800', color: '#FEF3C7' },
  heroTimerChip: {
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 8,
  },
  heroBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroEyebrow: { fontSize: 10, fontWeight: '900', color: '#FCD34D', letterSpacing: 0.8 },
  heroProductTitle: { fontSize: 21, fontWeight: '900', color: '#FFFFFF', lineHeight: 25 },
  heroExpirySub: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.84)' },
  heroPricePill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: 'flex-end',
  },
  heroPriceLabel: { fontSize: 9, fontWeight: '800', color: T.text3, letterSpacing: 0.5 },
  heroPriceVal: { fontSize: 16, fontWeight: '900', color: '#D97706', fontVariant: ['tabular-nums'] },

  body: { paddingHorizontal: 16, marginTop: -16, gap: 12 },
  elevatedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 14, gap: 12 },
  gridCell: { width: '47%' },
  gridKey: {
    fontSize: 10,
    color: T.text3,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  gridVal: { fontSize: 14, fontWeight: '800', color: T.text1, marginTop: 2 },

  buyerInner: { padding: 14, flexDirection: 'row', gap: 11, alignItems: 'center' },
  buyerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyerName: { fontSize: 14.5, fontWeight: '800', color: T.text1 },
  buyerVerified: { fontSize: 11.5, color: T.green, fontWeight: '700', marginTop: 1 },
  locBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    maxWidth: 120,
  },
  locBadgeText: { fontSize: 11, fontWeight: '700', color: T.navy },

  noteWrap: { gap: 6 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: T.text3,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  noteCard: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderLeftWidth: 4,
    borderLeftColor: T.amber,
  },
  noteText: { flex: 1, fontSize: 13, color: T.text1, lineHeight: 19 },

  submittedPropCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    gap: 10,
    borderColor: T.navy,
    borderWidth: 1.5,
  },
  submittedPropHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  submittedPropTitle: { fontSize: 10.5, fontWeight: '900', color: T.navy, letterSpacing: 0.6 },
  submittedPropBody: { gap: 3 },
  submittedPropPrice: { fontSize: 20, fontWeight: '900', color: T.navy },
  submittedPropSub: { fontSize: 12.5, fontWeight: '700', color: T.text2 },
  submittedPropNote: { fontSize: 12, fontStyle: 'italic', color: T.text3, marginTop: 2 },
  gradBtnWrap: { borderRadius: 12, overflow: 'hidden' },
  gradBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  gradBtnText: { fontSize: 13.5, fontWeight: '900', color: '#FFFFFF' },

  hint: {
    flexDirection: 'row',
    gap: 9,
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'flex-start',
  },
  hintText: { flex: 1, fontSize: 12, color: T.text2, lineHeight: 17.5 },

  cta: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 6,
  },
  ctaSub: { fontSize: 10, color: T.text3, fontWeight: '800', letterSpacing: 0.5 },
  ctaCat: { fontSize: 13.5, fontWeight: '900', color: T.text1, marginTop: 1 },
  ctaBtnWrap: { borderRadius: 13, overflow: 'hidden' },
  ctaBtnGrad: {
    height: 48,
    paddingHorizontal: 20,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaBtnText: { fontSize: 14, fontWeight: '900', color: '#FFFFFF' },

  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10, 29, 55, 0.52)', justifyContent: 'flex-end' },
  sheetBox: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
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
    gap: 10,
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
  sheetSubtitle: { fontSize: 12, color: T.text2, marginTop: 2 },
  fieldLabel: { fontSize: 11.5, fontWeight: '800', color: T.text2, marginBottom: 5 },
  sheetInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    fontSize: 14.5,
    fontWeight: '700',
    color: T.text1,
  },
  proposalTotalStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 13,
    borderRadius: 13,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  proposalTotalLabel: { fontSize: 12.5, fontWeight: '800', color: T.green },
  proposalTotalVal: {
    fontSize: 17,
    fontWeight: '900',
    color: T.green,
    fontVariant: ['tabular-nums'],
  },
});
