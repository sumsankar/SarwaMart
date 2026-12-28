import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { DetailScreenSkeleton } from '../../components/ui/Skeleton';
import { StatusPill } from '../../components/ui/StatusPill';
import { RoleBottomBar } from '../../components/ui/RoleBottomBar';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppStore } from '../../store/appStore';
import {
  acceptSellerProposal,
  cancelBuyerRequest,
  counterSellerProposal,
  declineSellerProposal,
  getBuyerProductTypeLabel,
  getBuyerRequestDetail,
  getEffectiveRequestStatus,
  getProposalsForRequest,
  isBuyerAqua,
  submitBuyerRequest,
} from '../../services/buyerService';

type Nav = NativeStackNavigationProp<RootStackParams>;

function proposalSortWeight(statusRaw: string): number {
  const s = String(statusRaw || '').toLowerCase().replace(/[\s_-]/g, '');
  if (s === 'pending' || s === 'open') return 1;
  if (s === 'negotiating') return 2;
  if (s.includes('counter')) return 3;
  if (s === 'accepted' || s === 'partiallyaccepted') return 4;
  return 5;
}

export const MyRequestDetailScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const t = useT();
  const { selectedRequest, token, apiBaseUrl, user, showToast, refreshDueDownpaymentsCount } =
    useAppStore();

  const requestIdParam: string = String(
    route.params?.requestId ||
    route.params?.request?.id ||
    selectedRequest?.id ||
    selectedRequest?.requestId ||
    ''
  );

  const [req, setReq] = useState<any>(route.params?.request || selectedRequest || null);
  const [proposals, setProposals] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Counter Proposal Bottom Sheet (§10)
  const [counterTarget, setCounterTarget] = useState<any | null>(null);
  const [counterPrice, setCounterPrice] = useState<string>('');
  const [counterQty, setCounterQty] = useState<string>('');
  const [counterError, setCounterError] = useState<string>('');
  const [submittingCounter, setSubmittingCounter] = useState<boolean>(false);
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  const aqua = isBuyerAqua(user);
  const productTypeLabel = getBuyerProductTypeLabel(user);

  const loadAll = useCallback(
    async (isPull = false) => {
      if (!requestIdParam) {
        setLoading(false);
        return;
      }
      if (!isPull) setLoading(true);
      try {
        const [reqRes, propRes] = await Promise.all([
          getBuyerRequestDetail(token, apiBaseUrl, requestIdParam).catch(() => null),
          getProposalsForRequest(token, apiBaseUrl, requestIdParam, 1, 100).catch(() => ({
            items: [],
          })),
        ]);

        if (reqRes) {
          setReq((prev: any) => ({ ...prev, ...reqRes }));
        }

        const rawProposals = Array.isArray(propRes)
          ? propRes
          : propRes?.items || propRes?.data || propRes?.proposals || [];

        const mappedProposals = rawProposals.map((p: any, idx: number) => {
          const id = String(p.id || p.proposalId || idx);
          const sellerLabel =
            p.sellerName ||
            p.anonymizedSeller ||
            p.sellerCode ||
            (p.sellerId ? `Seller #${String(p.sellerId).slice(-4).toUpperCase()}` : 'Seller #8B1C');
          const pricePerUnit = Number(p.pricePerUnit ?? p.price ?? 0);
          const quantityOffered = Number(p.quantityOffered ?? p.quantity ?? 0);
          const quantityAllocated = Number(
            p.quantityAllocated ?? p.quantityFinal ?? quantityOffered
          );
          const status = String(p.status || 'Pending');
          return {
            ...p,
            id,
            sellerLabel,
            rating: Number(p.rating ?? p.sellerRating ?? 4.8),
            isVerified: p.isVerified !== false && p.sellerVerified !== false,
            pricePerUnit,
            quantityOffered,
            quantityAllocated,
            totalAmount: pricePerUnit * quantityOffered,
            note: p.note || p.remarks || '',
            deliveryInfo: p.deliveryInfo || p.deliveryPref || '',
            status,
            placedByAdmin: Boolean(p.placedByAdmin),
            negotiationThreadId: p.negotiationThreadId || p.threadId,
            dealId: p.dealId,
            createdAt: p.updatedAt || p.createdAt || 'Recently',
          };
        });

        // Sort per §10: Pending -> Negotiating -> Countered -> rest; within each group by lowest price
        mappedProposals.sort((a: any, b: any) => {
          const wa = proposalSortWeight(a.status);
          const wb = proposalSortWeight(b.status);
          if (wa !== wb) return wa - wb;
          return a.pricePerUnit - b.pricePerUnit;
        });

        setProposals(mappedProposals);
      } catch (err: any) {
        console.warn('[MyRequestDetailScreen] loadAll error:', err?.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [requestIdParam, token, apiBaseUrl]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const effectiveStatus = useMemo(() => getEffectiveRequestStatus(req), [req]);
  const isDraft = effectiveStatus === 'Draft';
  const isPending = effectiveStatus === 'PendingApproval';
  const isLive = effectiveStatus === 'Live';
  const isPartial = effectiveStatus === 'PartiallyFulfilled';
  const isRejected = effectiveStatus === 'Rejected';
  const isExpired = effectiveStatus === 'Expired';
  const isCancelled = effectiveStatus === 'Cancelled';

  const uom = String(req?.uom || 'kg').trim();
  const totalQty = Number(req?.quantity ?? req?.totalQuantity ?? 100);
  const remQty = Number(req?.remainingQuantity ?? req?.availableQuantity ?? totalQty);
  const targetPrice = Number(req?.expectedPricePerUnit ?? req?.targetPrice ?? 0);
  const openToCounter = req?.openToCounter !== false;
  const allowPartialFill = req?.allowPartialFill !== false;
  const minProposalQty = Number(req?.minProposalQuantity ?? 20);

  const expSecs = useMemo(() => {
    const exp = req?.expiresAt || req?.expiryDate || req?.validUntil;
    if (!exp) return 43200;
    return Math.max(0, Math.floor((new Date(exp).getTime() - Date.now()) / 1000));
  }, [req]);

  const sourcingStatesLabel = useMemo(() => {
    const arr = req?.operatingStates || req?.sourcingStates || [];
    if (Array.isArray(arr) && arr.length > 0) {
      return arr
        .map((s: any) => (typeof s === 'string' ? s : s.name || s.stateName))
        .filter(Boolean)
        .join(', ');
    }
    return user?.stateName || 'Operating State';
  }, [req, user]);

  const sourcingDistrictsLabel = useMemo(() => {
    const arr = req?.operatingDistricts || req?.sourcingDistricts || req?.districts || [];
    if (Array.isArray(arr) && arr.length > 0) {
      return arr
        .map((d: any) => (typeof d === 'string' ? d : d.name || d.districtName))
        .filter(Boolean)
        .join(', ');
    }
    return req?.location || req?.region || 'Operating Districts';
  }, [req]);

  const photosList: string[] = useMemo(() => {
    const urls: string[] = [];
    if (Array.isArray(req?.images)) {
      req.images.forEach((im: any) => {
        const u = im.url || im.imageUrl || im.thumbnailUrl;
        if (u && typeof u === 'string') urls.push(u);
      });
    }
    return urls;
  }, [req]);

  // Accept Proposal Flow with HTTP 409 Partial Quantity Confirmation (§10)
  const handleConfirmAccept = (proposal: any) => {
    const qty = proposal.quantityOffered;
    const price = proposal.pricePerUnit;
    const total = (qty * price).toLocaleString('en-IN', { maximumFractionDigits: 2 });

    Alert.alert(
      'Accept Proposal?',
      `Accept ${qty} ${uom} at ₹${price.toLocaleString('en-IN')}/${uom}? Total ₹${total}. You must pay a downpayment within 60 minutes or the deal is cancelled.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept',
          onPress: () => executeAcceptProposal(proposal, false),
        },
      ]
    );
  };

  const executeAcceptProposal = async (proposal: any, confirmPartial: boolean) => {
    setBusyAction(`accept_${proposal.id}`);
    try {
      const res = await acceptSellerProposal(
        token,
        apiBaseUrl,
        proposal.id,
        confirmPartial
      );

      // §10 step 2: HTTP 409 PARTIAL_QUANTITY_CONFIRMATION_REQUIRED
      if (res.isConflict) {
        const avail = Number(res.availableQuantity ?? remQty);
        const offered = Number(res.offeredQuantity ?? proposal.quantityOffered);
        Alert.alert(
          'Partial Quantity Confirmation',
          `Only ${avail} ${uom} is still needed (seller offered ${offered} ${uom}). Accept ${avail} ${uom} instead?`,
          [
            { text: 'No', style: 'cancel' },
            {
              text: 'Yes, Accept',
              onPress: () => executeAcceptProposal(proposal, true),
            },
          ]
        );
        return;
      }

      refreshDueDownpaymentsCount();
      showToast('Proposal accepted! Complete your downpayment within 60 minutes.', 'success');
      await loadAll(true);

      // §10 step 4: Go straight to Downpayment detail with countdown running
      nav.navigate('DownpaymentDetail', {
        dealId: res.dealId ? String(res.dealId) : undefined,
        deal: res.dealId
          ? {
            dealId: String(res.dealId),
            productName: req?.name || 'Accepted Proposal Deal',
            quantityFinal: Number(
              res.quantityFinal ?? (confirmPartial ? remQty : proposal.quantityOffered)
            ),
            uom,
            subtotal: Number(
              res.subtotal ??
              (confirmPartial ? remQty : proposal.quantityOffered) *
              proposal.pricePerUnit
            ),
            buyerPayable: Number(
              res.buyerPayable ??
              res.subtotal ??
              (confirmPartial ? remQty : proposal.quantityOffered) *
              proposal.pricePerUnit
            ),
            downpaymentAmount: Number(res.downpaymentAmount ?? 0),
            downpaymentStatus: 'Pending',
            downpaymentDueAt:
              res.downpaymentDueAt ||
              new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            sellerName: proposal.sellerLabel,
          }
          : undefined,
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to accept proposal.';
      showToast(msg, 'error');
      Alert.alert('Cannot Accept Proposal', msg);
    } finally {
      setBusyAction(null);
    }
  };

  // Counter Proposal Flow (§10)
  const openCounterSheet = (proposal: any) => {
    setCounterTarget(proposal);
    setCounterPrice(String(proposal.pricePerUnit));
    setCounterQty(String(Math.min(proposal.quantityOffered, remQty)));
    setCounterError('');
  };

  const handleSubmitCounter = async () => {
    if (!counterTarget) return;
    setCounterError('');

    const p = parseFloat(counterPrice);
    const q = parseFloat(counterQty);
    if (isNaN(p) || p <= 0) {
      const msg = 'Price per unit must be greater than ₹0.';
      setCounterError(msg);
      return;
    }
    if (isNaN(q) || q <= 0 || q > remQty) {
      const msg = `Quantity must be greater than 0 and at most ${remQty} ${uom}.`;
      setCounterError(msg);
      return;
    }

    setSubmittingCounter(true);
    try {
      await counterSellerProposal(token, apiBaseUrl, counterTarget.id, {
        pricePerUnit: Number(p.toFixed(2)),
        quantity: Number(q.toFixed(3)),
      });
      setCounterTarget(null);
      showToast('Counter offer sent to seller!', 'success');
      loadAll(true);
    } catch (err: any) {
      const msg = err?.message || 'Failed to send counter offer.';
      setCounterError(msg);
      showToast(msg, 'error');
      Alert.alert('Counter Failed', msg);
    } finally {
      setSubmittingCounter(false);
    }
  };

  // Decline Proposal Flow (§10)
  const handleDeclineProposal = (proposal: any) => {
    Alert.alert(
      'Decline Proposal?',
      'Decline this proposal? The seller will be notified.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Decline',
          style: 'destructive',
          onPress: async () => {
            setBusyAction(`decline_${proposal.id}`);
            try {
              await declineSellerProposal(token, apiBaseUrl, proposal.id);
              showToast('Proposal declined.', 'info');
              loadAll(true);
            } catch (err: any) {
              const msg = err?.message || 'Failed to decline proposal.';
              showToast(msg, 'error');
              Alert.alert('Error', msg);
            } finally {
              setBusyAction(null);
            }
          },
        },
      ]
    );
  };

  // Request lifecycle actions (§9)
  const handleSubmitDraftRequest = async () => {
    if (!requestIdParam) return;
    try {
      await submitBuyerRequest(token, apiBaseUrl, requestIdParam);
      showToast('Request submitted for approval!', 'success');
      loadAll(true);
    } catch (err: any) {
      const msg = err?.message || 'Could not submit request.';
      showToast(msg, 'error');
      Alert.alert('Error', msg);
    }
  };

  const handleCancelRequest = () => {
    if (!requestIdParam) return;
    const promptMsg = isLive
      ? 'Cancel this request? Sellers can no longer send proposals.'
      : 'Cancel this request?';
    Alert.alert('Cancel Request?', promptMsg, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelBuyerRequest(token, apiBaseUrl, requestIdParam);
            showToast('Request cancelled.', 'info');
            loadAll(true);
          } catch (err: any) {
            const msg = err?.message || 'Could not cancel request.';
            showToast(msg, 'error');
            Alert.alert('Error', msg);
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <AppBar />
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <TouchableOpacity
          style={styles.backGlassBtn}
          onPress={() => nav.goBack()}
          activeOpacity={0.8}
        >
          <Icon name="back" size={18} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroEyebrow}>{t('BUYER REQUIREMENT')}</Text>
          <Text style={styles.heroTitle} numberOfLines={1}>
            {req?.name || t('Requirement Detail')}
          </Text>
        </View>
      </LinearGradient>

      {loading && !req ? (
        <ScrollView showsVerticalScrollIndicator={false}>
          <DetailScreenSkeleton withHeroImage={false} />
        </ScrollView>
      ) : !req ? (
        <View style={styles.centerWrap}>
          <Text style={styles.emptyTitle}>{t('Requirement not found')}</Text>
          <Button label="Go Back" variant="secondary" onPress={() => nav.goBack()} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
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
        >
          {/* 1. Header Card (§10) */}
          <Card style={styles.card}>
            <View style={styles.rowBetween}>
              {req.itemNo ? (
                <Text style={styles.itemNoBadge}>{req.itemNo}</Text>
              ) : (
                <Text style={styles.itemNoBadge}>{productTypeLabel}</Text>
              )}
              <StatusPill status={effectiveStatus} role="buyer" />
            </View>

            <Text style={styles.titleText}>{req.name || req.productName || req.product}</Text>

            <View style={styles.qtyBanner}>
              <View>
                <Text style={styles.qtyCaption}>{t('QUANTITY STILL NEEDED')}</Text>
                <Text style={styles.qtyHero}>
                  {remQty} / {totalQty} {uom} {t('needed')}
                </Text>
              </View>
              {(isLive || isPartial) && (
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <Text style={styles.qtyCaption}>{t('ENDS IN')}</Text>
                  <CountdownTimer seedSeconds={expSecs} compact />
                </View>
              )}
            </View>

            {/* Lifecycle Action Buttons (§9) */}
            <View style={styles.reqActionsRow}>
              {isDraft && (
                <>
                  <Button
                    label="Edit"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      nav.navigate('CreateRequest', {
                        mode: 'edit',
                        requestId: requestIdParam,
                        initialRequest: req,
                      })
                    }
                  />
                  <Button
                    label="Submit for approval"
                    size="sm"
                    onPress={handleSubmitDraftRequest}
                  />
                  <Button
                    label="Cancel"
                    size="sm"
                    variant="danger"
                    onPress={handleCancelRequest}
                  />
                </>
              )}
              {isPending && (
                <>
                  <Button
                    label="Edit"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      nav.navigate('CreateRequest', {
                        mode: 'edit',
                        requestId: requestIdParam,
                        initialRequest: req,
                      })
                    }
                  />
                  <Button
                    label="Cancel"
                    size="sm"
                    variant="danger"
                    onPress={handleCancelRequest}
                  />
                </>
              )}
              {isLive && (
                <Button
                  label="Cancel request"
                  size="sm"
                  variant="danger"
                  onPress={handleCancelRequest}
                />
              )}
              {(isRejected || isExpired || isCancelled) && (
                <Button
                  label={isCancelled ? 'Duplicate' : 'Duplicate as new request'}
                  size="sm"
                  variant="secondary"
                  onPress={() =>
                    nav.navigate('CreateRequest', {
                      mode: 'duplicate',
                      requestId: requestIdParam,
                      initialRequest: req,
                    })
                  }
                />
              )}
            </View>
          </Card>

          {/* 4. Rejection Reason if Rejected (§10) */}
          {isRejected && (req.rejectionReason || req.adminNote) ? (
            <Card style={[styles.card, styles.rejectionCard]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name="alert" size={18} color={T.danger} />
                <Text style={styles.rejectionTitle}>Rejection Reason</Text>
              </View>
              <Text style={styles.rejectionBody}>
                {req.rejectionReason || req.adminNote}
              </Text>
            </Card>
          ) : null}

          {/* 2. Facts Grid (§10) */}
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Requirement Facts</Text>
            <View style={styles.factsGrid}>
              {[
                [
                  'Category / Variety',
                  [req.categoryName || req.category, req.subcategoryName || req.subcategory]
                    .filter(Boolean)
                    .join(' • ') || productTypeLabel,
                ],
                [
                  'Target Price',
                  targetPrice > 0
                    ? `₹${targetPrice.toLocaleString('en-IN')} / ${uom}`
                    : 'Open price',
                ],
                ['Delivery Preference', req.deliveryPref || 'Either'],
                ['Sourcing States', sourcingStatesLabel],
                ['Sourcing Districts', sourcingDistrictsLabel],
                [
                  'Partial Fill',
                  allowPartialFill
                    ? `Allowed (Min ${minProposalQty} ${uom})`
                    : 'Full quantity only',
                ],
                [
                  'Open to Counter',
                  openToCounter ? 'Yes (Negotiable)' : 'No counter offers',
                ],
                ['Validity', `${req.validityHours || 24} hours`],
              ].map(([k, v]) => (
                <View key={k} style={styles.factCell}>
                  <Text style={styles.factKey}>{k}</Text>
                  <Text style={styles.factVal}>{v}</Text>
                </View>
              ))}
            </View>
          </Card>

          {/* 3. Description and Photos (§10) */}
          {(req.description || req.note || photosList.length > 0) && (
            <Card style={styles.card}>
              <Text style={styles.sectionTitle}>Requirements & Quality Specs</Text>
              {req.description || req.note ? (
                <Text style={styles.descText}>{req.description || req.note}</Text>
              ) : null}
              {photosList.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10, paddingTop: 6 }}
                >
                  {photosList.map((u, idx) => (
                    <Image
                      key={`${u}_${idx}`}
                      source={{ uri: u }}
                      style={styles.reqPhoto}
                    />
                  ))}
                </ScrollView>
              )}
            </Card>
          )}

          {/* 5. Proposals Received (§10) */}
          <View style={styles.proposalsHeaderRow}>
            <Text style={styles.sectionTitle}>Proposals Received</Text>
            <View style={styles.proposalsCountPill}>
              <Text style={styles.proposalsCountText}>{proposals.length}</Text>
            </View>
          </View>

          {proposals.length === 0 ? (
            <Card style={styles.emptyProposalsCard}>
              <Icon name="send" size={26} color={T.amber} />
              <Text style={styles.emptyTitle}>No proposals yet</Text>
              <Text style={styles.subText}>
                {isLive
                  ? 'Verified sellers operating in your selected districts will send proposals here.'
                  : 'Proposals appear once your requirement is approved and Live.'}
              </Text>
            </Card>
          ) : (
            <View style={{ gap: 12 }}>
              {proposals.map(p => {
                const stClean = String(p.status || '')
                  .toLowerCase()
                  .replace(/[\s_-]/g, '');
                const isPropPending = stClean === 'pending' || stClean === 'open';
                const isPropNeg = stClean === 'negotiating';
                const isPropCountered = stClean.includes('counter');
                const isPropAccepted =
                  stClean === 'accepted' || stClean === 'partiallyaccepted';

                const priceDiff =
                  targetPrice > 0 ? Number((p.pricePerUnit - targetPrice).toFixed(2)) : 0;

                return (
                  <Card key={p.id} style={styles.proposalCard}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.sellerName}>{p.sellerLabel}</Text>
                          {p.isVerified && (
                            <View style={styles.verifiedBadge}>
                              <Text style={styles.verifiedBadgeText}>✓ Verified</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.sellerMeta}>
                          ★ {p.rating.toFixed(1)} · {p.createdAt}
                        </Text>
                      </View>
                      <StatusPill status={p.status} role="buyer" />
                    </View>

                    {p.placedByAdmin && (
                      <View style={styles.adminChip}>
                        <Icon name="shield" size={11} color={T.navy} />
                        <Text style={styles.adminChipText}>Placed by admin</Text>
                      </View>
                    )}

                    {/* Price × Qty = Total + Target Comparison (§10) */}
                    <View style={styles.offerTermsBox}>
                      <Text style={styles.offerFormula}>
                        ₹{p.pricePerUnit.toLocaleString('en-IN')}/{uom} ×{' '}
                        {p.quantityOffered} {uom} ={' '}
                        <Text style={styles.offerTotal}>
                          ₹{p.totalAmount.toLocaleString('en-IN')}
                        </Text>
                      </Text>

                      {targetPrice > 0 && (
                        <Text
                          style={[
                            styles.targetDeltaText,
                            {
                              color:
                                priceDiff < 0
                                  ? T.green
                                  : priceDiff > 0
                                    ? T.danger
                                    : T.text2,
                            },
                          ]}
                        >
                          {priceDiff < 0
                            ? `₹${Math.abs(priceDiff).toLocaleString('en-IN')} below target`
                            : priceDiff > 0
                              ? `₹${priceDiff.toLocaleString('en-IN')} above target`
                              : 'Matches target price'}
                        </Text>
                      )}
                    </View>

                    {p.deliveryInfo ? (
                      <Text style={styles.deliveryLine}>Delivery: {p.deliveryInfo}</Text>
                    ) : null}
                    {p.note ? <Text style={styles.noteLine}>"{p.note}"</Text> : null}

                    {/* Buyer Actions per §10 Table */}
                    {(isPropPending || isPropNeg) && (
                      <View style={styles.proposalActions}>
                        <Button
                          label={
                            busyAction === `accept_${p.id}` ? 'Accepting…' : 'Accept'
                          }
                          size="sm"
                          disabled={Boolean(busyAction)}
                          onPress={() => handleConfirmAccept(p)}
                        />
                        <Button
                          label="Counter"
                          size="sm"
                          variant="secondary"
                          disabled={Boolean(busyAction)}
                          onPress={() => openCounterSheet(p)}
                        />
                        <Button
                          label="Decline"
                          size="sm"
                          variant="danger"
                          disabled={Boolean(busyAction)}
                          onPress={() => handleDeclineProposal(p)}
                        />
                        <Button
                          label="Open chat"
                          size="sm"
                          variant="secondary"
                          onPress={() =>
                            nav.navigate('Negotiation', {
                              sourceType: 2,
                              sourceId: p.id,
                              threadId: p.negotiationThreadId,
                              counterpartyName: p.sellerLabel,
                              itemTitle: req.name,
                              unit: uom,
                            })
                          }
                        />
                      </View>
                    )}

                    {/* Countered (Buyer countered; waiting for seller — §10) */}
                    {isPropCountered && !isPropNeg && (
                      <View style={styles.proposalActions}>
                        <Button
                          label="Open chat"
                          size="sm"
                          onPress={() =>
                            nav.navigate('Negotiation', {
                              sourceType: 2,
                              sourceId: p.id,
                              threadId: p.negotiationThreadId,
                              counterpartyName: p.sellerLabel,
                              itemTitle: req.name,
                              unit: uom,
                            })
                          }
                        />
                        <Button
                          label="Accept"
                          size="sm"
                          variant="secondary"
                          disabled={Boolean(busyAction)}
                          onPress={() => handleConfirmAccept(p)}
                        />
                        <Button
                          label="Decline"
                          size="sm"
                          variant="danger"
                          disabled={Boolean(busyAction)}
                          onPress={() => handleDeclineProposal(p)}
                        />
                      </View>
                    )}

                    {/* Accepted / PartiallyAccepted (§10 & §11) */}
                    {isPropAccepted && (
                      <View style={styles.acceptedBox}>
                        <Text style={styles.acceptedText}>
                          Allocated: {p.quantityAllocated} {uom} · Downpayment & Invoice
                        </Text>
                        <Button
                          label="Downpayment & Payments"
                          size="sm"
                          onPress={() =>
                            p.dealId
                              ? nav.navigate('DownpaymentDetail', {
                                dealId: String(p.dealId),
                              })
                              : nav.navigate('BuyerTabs', {
                                screen: 'Payments',
                                params: { initialSegment: 'Downpayments' },
                              })
                          }
                        />
                      </View>
                    )}
                  </Card>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      <RoleBottomBar activeTab="My Requests" />

      {/* Counter Proposal Bottom Sheet (§10) */}
      <Modal
        visible={Boolean(counterTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setCounterTarget(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalOverlay, { paddingBottom: effectiveBottomInset }]}
          onLayout={onContainerLayout}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setCounterTarget(null)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Counter {counterTarget?.sellerLabel}
              </Text>
              <TouchableOpacity onPress={() => setCounterTarget(null)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 12 }}>
              {counterError ? (
                <View style={styles.errorBanner}>
                  <Icon name="alert" size={16} color={T.danger} />
                  <Text style={styles.errorBannerText}>{counterError}</Text>
                </View>
              ) : null}

              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>Counter Price per {uom} (₹) *</Text>
                <TextInput
                  value={counterPrice}
                  onChangeText={setCounterPrice}
                  placeholder="e.g. 420"
                  placeholderTextColor={T.text3}
                  keyboardType="decimal-pad"
                  style={styles.input}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>
                  Quantity ({uom}) * — Max {remQty} {uom} remaining
                </Text>
                <TextInput
                  value={counterQty}
                  onChangeText={setCounterQty}
                  placeholder={String(remQty)}
                  placeholderTextColor={T.text3}
                  keyboardType="decimal-pad"
                  style={styles.input}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                <Button
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setCounterTarget(null)}
                  style={{ flex: 1 }}
                />
                <Button
                  label={submittingCounter ? 'Sending…' : 'Send Counter'}
                  disabled={submittingCounter}
                  onPress={handleSubmitCounter}
                  style={{ flex: 1.4 }}
                />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  heroCrest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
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
  heroEyebrow: { fontSize: 10, fontWeight: '900', color: '#FCD34D', letterSpacing: 1 },
  heroTitle: { fontSize: 18, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.2 },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  subText: { fontSize: 13, color: T.text3, textAlign: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { padding: 16, gap: 12, marginBottom: 0 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },

  itemNoBadge: { fontSize: 11, fontWeight: '800', color: T.navy, letterSpacing: 0.5 },
  titleText: { fontSize: 20, fontWeight: '900', color: T.text1 },
  qtyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    backgroundColor: `${T.amber}12`,
    borderWidth: 1,
    borderColor: `${T.amber}30`,
  },
  qtyCaption: { fontSize: 10, fontWeight: '800', color: T.text3, letterSpacing: 0.5 },
  qtyHero: { fontSize: 17, fontWeight: '900', color: T.text1, marginTop: 2 },
  reqActionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  rejectionCard: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1.5,
  },
  rejectionTitle: { fontSize: 15, fontWeight: '900', color: '#991B1B' },
  rejectionBody: { fontSize: 13, color: '#B91C1C', fontWeight: '600', lineHeight: 19 },

  sectionTitle: { fontSize: 15, fontWeight: '900', color: T.text1 },
  factsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  factCell: { width: '47%', gap: 2 },
  factKey: { fontSize: 11, color: T.text3, fontWeight: '700' },
  factVal: { fontSize: 13, color: T.text1, fontWeight: '800' },

  descText: { fontSize: 13, color: T.text2, lineHeight: 19 },
  reqPhoto: { width: 90, height: 90, borderRadius: 10 },

  proposalsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  proposalsCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: T.navy,
  },
  proposalsCountText: { fontSize: 11, fontWeight: '900', color: '#fff' },
  emptyProposalsCard: { padding: 24, alignItems: 'center', gap: 8, marginBottom: 0 },

  proposalCard: { padding: 14, gap: 10, marginBottom: 0 },
  sellerName: { fontSize: 15, fontWeight: '800', color: T.text1 },
  verifiedBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#DCFCE7',
  },
  verifiedBadgeText: { fontSize: 10, fontWeight: '800', color: '#15803D' },
  sellerMeta: { fontSize: 11, color: T.text3, fontWeight: '600', marginTop: 2 },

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

  offerTermsBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 4,
  },
  offerFormula: { fontSize: 14, fontWeight: '700', color: T.text1 },
  offerTotal: { fontSize: 17, fontWeight: '900', color: T.navy },
  targetDeltaText: { fontSize: 12, fontWeight: '800' },

  deliveryLine: { fontSize: 12, color: T.text2, fontWeight: '700' },
  noteLine: { fontSize: 12, color: T.text2, fontStyle: 'italic' },
  proposalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },

  acceptedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    gap: 8,
  },
  acceptedText: { flex: 1, fontSize: 12, fontWeight: '800', color: '#166534' },

  modalOverlay: { flex: 1, backgroundColor: T.overlay, justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: T.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    marginBottom: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: T.text2 },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '700',
    color: T.text1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: T.danger },
});
