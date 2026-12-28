import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Image,
  Linking,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  pickImagesFromGallery,
  captureImageFromCamera,
} from '../../utils/mediaPicker';
import LinearGradient from 'react-native-linear-gradient';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Icon } from '../../components/ui/Icon';
import { DetailScreenSkeleton } from '../../components/ui/Skeleton';
import { StatusPill } from '../../components/ui/StatusPill';
import { RoleBottomBar } from '../../components/ui/RoleBottomBar';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppStore } from '../../store/appStore';
import { useOfflineStore } from '../../store/offlineStore';
import {
  DownpaymentMethod,
  MyDownpaymentItem,
  claimDownpayment,
  expireDeal,
  getBuyerDownpaymentPercent,
  getMyDownpayments,
  scheduleDownpaymentReminder,
} from '../../services/buyerService';
import { sameGuid } from '../../services/registrationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const PAYMENT_METHODS: { key: DownpaymentMethod; label: string }[] = [
  { key: 'Upi', label: 'UPI' },
  { key: 'BankTransfer', label: 'Bank transfer (IMPS/NEFT/RTGS)' },
  { key: 'Cash', label: 'Cash at branch' },
];

export const DownpaymentDetailScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const t = useT();
  const { token, apiBaseUrl, user, showToast, refreshDueDownpaymentsCount } = useAppStore();

  const dealIdParam: string | undefined = route.params?.dealId;
  const initialDeal: MyDownpaymentItem | undefined = route.params?.deal;

  const [deal, setDeal] = useState<MyDownpaymentItem | null>(initialDeal || null);
  const [loading, setLoading] = useState<boolean>(!initialDeal);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(3600);

  // Claim Modal ("I've paid" per §11 / Q2 / B1)
  const [showClaimModal, setShowClaimModal] = useState<boolean>(false);
  const [method, setMethod] = useState<DownpaymentMethod>('Upi');
  const [reference, setReference] = useState<string>('');
  const [paidAtInput, setPaidAtInput] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [proofImage, setProofImage] = useState<{
    uri: string;
    fileName: string;
    base64Data: string;
  } | null>(null);
  const [claimError, setClaimError] = useState<string>('');
  const [submittingClaim, setSubmittingClaim] = useState<boolean>(false);
  const [releasingDeal, setReleasingDeal] = useState<boolean>(false);
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  const dpPercent = getBuyerDownpaymentPercent(user);

  const loadDeal = useCallback(async () => {
    try {
      const list = await getMyDownpayments(token, apiBaseUrl);
      refreshDueDownpaymentsCount();
      if (dealIdParam) {
        const found = list.find(d => sameGuid(d.dealId, dealIdParam) || d.dealId === dealIdParam);
        if (found) {
          setDeal(found);
          return;
        }
      }
      if (!deal && list.length > 0) {
        setDeal(list[0]);
      }
    } catch (err: any) {
      if (!deal) {
        showToast(err.message || 'Could not load downpayment details.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [token, apiBaseUrl, dealIdParam, deal, refreshDueDownpaymentsCount, showToast]);

  useEffect(() => {
    loadDeal();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Schedule 15-min local notification reminder when Pending (§11)
  useEffect(() => {
    if (
      deal &&
      String(deal.downpaymentStatus || '').toLowerCase() === 'pending' &&
      deal.downpaymentDueAt
    ) {
      scheduleDownpaymentReminder(
        deal.dealId,
        deal.productName,
        deal.downpaymentAmount,
        deal.downpaymentDueAt
      );
    }
  }, [deal]);

  // Live countdown ticker to downpaymentDueAt
  useEffect(() => {
    if (!deal?.downpaymentDueAt) {
      setRemainingSeconds(0);
      return;
    }
    const updateRemaining = () => {
      const dueMs = new Date(deal.downpaymentDueAt!).getTime();
      if (isNaN(dueMs)) {
        setRemainingSeconds(0);
        return;
      }
      const diffSecs = Math.max(0, Math.floor((dueMs - Date.now()) / 1000));
      setRemainingSeconds(diffSecs);
    };
    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [deal?.downpaymentDueAt]);

  const statusClean = useMemo(
    () => String(deal?.downpaymentStatus || 'Pending').toLowerCase().replace(/[\s_-]/g, ''),
    [deal?.downpaymentStatus]
  );

  const isPending = statusClean === 'pending';
  const isClaimed = statusClean === 'claimed';
  const isPaid = statusClean === 'paid';
  const isExpired = statusClean === 'expired';
  const isInsufficientQty = statusClean === 'insufficientquantity';
  const isWindowOpen = isPending && (!deal?.downpaymentDueAt || remainingSeconds > 0);
  const isUnderTenMinutes = isWindowOpen && remainingSeconds > 0 && remainingSeconds < 600;

  const dealReferenceCode = useMemo(() => {
    const rawId = String(deal?.dealId || dealIdParam || '000000').replace(/-/g, '');
    return `DEAL-${rawId.slice(-6).toUpperCase()}`;
  }, [deal?.dealId, dealIdParam]);

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}m : ${String(s).padStart(2, '0')}s`;
  };

  const openClaimSheet = () => {
    setClaimError('');
    setPaidAtInput(new Date().toISOString());
    setShowClaimModal(true);
  };

  const handlePickProof = async (fromCamera: boolean) => {
    try {
      const res = fromCamera
        ? await captureImageFromCamera({ quality: 0.7, includeBase64: true })
        : await pickImagesFromGallery({ selectionLimit: 1, quality: 0.7, includeBase64: true });

      if ('permissionDenied' in res && res.permissionDenied) {
        Alert.alert(
          'Permission Required',
          'Camera permission is required to attach a receipt.'
        );
        return;
      }

      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        if (asset.base64) {
          setProofImage({
            uri: asset.uri,
            fileName: asset.fileName || `receipt_${Date.now()}.jpg`,
            base64Data: asset.base64.startsWith('data:')
              ? asset.base64
              : `data:image/jpeg;base64,${asset.base64}`,
          });
        }
      }
    } catch {
      Alert.alert('Error', 'Could not select proof image.');
    }
  };

  const handleSubmitClaim = async () => {
    if (!deal) return;
    setClaimError('');

    const cleanRef = reference.trim();
    if (cleanRef.length < 6 || cleanRef.length > 50) {
      const msg = 'Transaction reference must be between 6 and 50 characters.';
      setClaimError(msg);
      Alert.alert('Invalid Reference', msg);
      return;
    }

    if ((method === 'Upi' || method === 'BankTransfer') && !/^[a-zA-Z0-9]+$/.test(cleanRef)) {
      const msg = 'For UPI and bank transfer, reference can contain letters and digits only.';
      setClaimError(msg);
      Alert.alert('Invalid Reference', msg);
      return;
    }

    const paidDate = paidAtInput ? new Date(paidAtInput) : new Date();
    if (isNaN(paidDate.getTime())) {
      const msg = 'Please provide a valid payment date and time.';
      setClaimError(msg);
      return;
    }
    if (paidDate.getTime() > Date.now() + 60000) {
      const msg = 'Paid at time cannot be in the future.';
      setClaimError(msg);
      Alert.alert('Invalid Time', msg);
      return;
    }
    if (deal.createdAt) {
      const createdMs = new Date(deal.createdAt).getTime();
      if (!isNaN(createdMs) && paidDate.getTime() < createdMs - 60000) {
        const msg = 'Paid at time cannot be before the deal was created.';
        setClaimError(msg);
        Alert.alert('Invalid Time', msg);
        return;
      }
    }

    setSubmittingClaim(true);
    const claimPayload = {
      method,
      reference: cleanRef,
      paidAt: paidDate.toISOString(),
      note: note.trim() || undefined,
      proofImage: proofImage
        ? { fileName: proofImage.fileName, base64Data: proofImage.base64Data }
        : null,
    };

    const offlineState = useOfflineStore.getState();
    const queueOfflineClaim = async () => {
      await offlineState.enqueue({
        priority: 'P0',
        type: 'downpayment_claim',
        title: `Escrow Downpayment · ${dealReferenceCode}`,
        subtitle: `${method} ref ${cleanRef} · ₹${Number(deal.downpaymentAmount || 0).toLocaleString('en-IN')}`,
        payload: {
          dealId: deal.dealId,
          claimPayload,
        },
      });
      setShowClaimModal(false);
      setDeal(prev =>
        prev
          ? {
              ...prev,
              downpaymentStatus: 'Claimed',
              claim: {
                method,
                reference: cleanRef,
                paidAt: paidDate.toISOString(),
                note: note.trim(),
              },
            }
          : prev
      );
      showToast('Saved offline (Priority P0) — will auto-sync when signal returns.', 'info');
    };

    if (!offlineState.isOnline) {
      await queueOfflineClaim();
      setSubmittingClaim(false);
      return;
    }

    try {
      await claimDownpayment(token, apiBaseUrl, deal.dealId, claimPayload);

      setShowClaimModal(false);
      setDeal(prev =>
        prev
          ? {
              ...prev,
              downpaymentStatus: 'Claimed',
              claim: {
                method,
                reference: cleanRef,
                paidAt: paidDate.toISOString(),
                note: note.trim(),
              },
            }
          : prev
      );
      showToast('Payment reported. Your branch is verifying it.', 'success');
      loadDeal();
    } catch (err: any) {
      const msg = err?.message || 'Failed to report payment.';
      if (/network|fetch|timed out|internet|offline/i.test(msg)) {
        await queueOfflineClaim();
      } else {
        setClaimError(msg);
        showToast(msg, 'error');
        Alert.alert('Could Not Report Payment', msg);
      }
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleReleaseDeal = () => {
    if (!deal) return;
    Alert.alert(
      'Release Deal?',
      'Release this deal and mark it expired? Contact your branch about your refund.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Release Deal',
          style: 'destructive',
          onPress: async () => {
            setReleasingDeal(true);
            try {
              await expireDeal(token, apiBaseUrl, deal.dealId);
              showToast('Deal released.', 'info');
              loadDeal();
            } catch (err: any) {
              const msg = err?.message || 'Could not release deal.';
              showToast(msg, 'error');
              Alert.alert('Error', msg);
            } finally {
              setReleasingDeal(false);
            }
          },
        },
      ]
    );
  };

  const callBranch = () => {
    const phone = user?.branchPhone || '+911800123456';
    Linking.openURL(`tel:${phone}`);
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
          <Text style={styles.heroEyebrow}>{t('ESCROW SETTLEMENT')}</Text>
          <Text style={styles.heroTitle} numberOfLines={1}>
            {t('Downpayment Detail')}
          </Text>
        </View>
      </LinearGradient>

      {loading && !deal ? (
        <ScrollView showsVerticalScrollIndicator={false}>
          <DetailScreenSkeleton withHeroImage={false} />
        </ScrollView>
      ) : !deal ? (
        <View style={styles.centerWrap}>
          <Icon name="alert" size={28} color={T.text3} />
          <Text style={styles.emptyTitle}>{t('Downpayment Not Found')}</Text>
          <Button label="Go Back" variant="secondary" onPress={() => nav.goBack()} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Header Card */}
          <Card style={styles.card}>
            <View style={styles.headerTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.refCode}>{dealReferenceCode}</Text>
                <Text style={styles.productTitle}>{deal.productName}</Text>
                <Text style={styles.sellerLine}>
                  {deal.quantityFinal} {deal.uom || 'kg'} · {deal.sellerName || 'Seller'}
                </Text>
              </View>
              <StatusPill status={deal.downpaymentStatus} role="buyer" />
            </View>

            {/* Amounts Breakdown (§11) */}
            <View style={styles.amountsBox}>
              <View style={styles.amountRow}>
                <Text style={styles.amountLabel}>{t('Deal value')}</Text>
                <Text style={styles.amountVal}>
                  ₹{Number(deal.subtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </Text>
              </View>
              <View style={styles.amountRow}>
                <Text style={styles.amountLabel}>{t('You pay (incl. service charges)')}</Text>
                <Text style={styles.amountVal}>
                  ₹{Number(deal.buyerPayable || deal.subtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </Text>
              </View>
              <View style={[styles.amountRow, styles.amountRowHighlight]}>
                <Text style={styles.dpLabel}>{t('Downpayment')} ({dpPercent}%)</Text>
                <Text style={styles.dpVal}>
                  ₹{Number(deal.downpaymentAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </Text>
              </View>
            </View>
          </Card>

          {/* Status-Specific Banner & Countdown (§11) */}
          {isPending && (
            <Card
              style={[
                styles.card,
                isUnderTenMinutes ? styles.countdownCardUrgent : styles.countdownCardNormal,
              ]}
            >
              <View style={styles.countdownHeader}>
                <Icon
                  name="clock"
                  size={20}
                  color={isUnderTenMinutes ? T.danger : T.amber}
                />
                <Text
                  style={[
                    styles.countdownTitle,
                    isUnderTenMinutes && { color: T.danger },
                  ]}
                >
                  {t(isWindowOpen ? '60-Minute Downpayment Window' : 'Downpayment Window Closed')}
                </Text>
              </View>
              {isWindowOpen ? (
                <>
                  <Text
                    style={[
                      styles.countdownDigits,
                      isUnderTenMinutes && { color: T.danger },
                    ]}
                  >
                    {formatCountdown(remainingSeconds)}
                  </Text>
                  <Text style={styles.countdownHint}>
                    Pay ₹{Number(deal.downpaymentAmount || 0).toLocaleString('en-IN')} before{' '}
                    {deal.downpaymentDueAt
                      ? new Date(deal.downpaymentDueAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'the window closes'}
                  </Text>
                </>
              ) : (
                <Text style={styles.expiredBodyText}>
                  The 60-minute window has closed. Waiting for the system to release the deal.
                </Text>
              )}

              {deal.claim?.rejectionReason ? (
                <View style={styles.rejectionAlert}>
                  <Icon name="alert" size={16} color={T.danger} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rejectionTitle}>
                      Payment Not Found — {deal.claim.rejectionReason}
                    </Text>
                    <Text style={styles.rejectionSub}>
                      Your window was extended by 15 minutes so you can fix and re-submit the reference.
                    </Text>
                  </View>
                </View>
              ) : null}
            </Card>
          )}

          {isClaimed && (
            <Card style={[styles.card, styles.claimedCard]}>
              <View style={styles.statusBannerHeader}>
                <Icon name="clock" size={20} color="#B45309" />
                <Text style={styles.claimedTitle}>Verification pending</Text>
              </View>
              <Text style={styles.claimedBody}>
                Payment reported. Your branch is verifying it.
              </Text>
              {deal.claim?.reference ? (
                <View style={styles.claimMetaBox}>
                  <Text style={styles.claimMetaLine}>
                    Reference: <Text style={{ fontWeight: '800' }}>{deal.claim.reference}</Text>
                  </Text>
                  {deal.claim.method ? (
                    <Text style={styles.claimMetaLine}>Method: {deal.claim.method}</Text>
                  ) : null}
                </View>
              ) : null}
            </Card>
          )}

          {isPaid && (
            <Card style={[styles.card, styles.paidCard]}>
              <View style={styles.statusBannerHeader}>
                <Icon name="checkCircle" size={22} color={T.green} />
                <Text style={styles.paidTitle}>
                  Downpayment received{' '}
                  {deal.downpaymentPaidAt
                    ? new Date(deal.downpaymentPaidAt).toLocaleString()
                    : ''}
                </Text>
              </View>
              <Button
                label="View invoice"
                onPress={() =>
                  deal.invoiceId
                    ? nav.navigate('InvoiceDetail', { invoiceId: deal.invoiceId })
                    : nav.navigate('BuyerTabs', {
                        screen: 'Payments',
                        params: { initialSegment: 'Invoices' },
                      })
                }
                style={{ marginTop: 8 }}
              />
            </Card>
          )}

          {isExpired && (
            <Card style={[styles.card, styles.expiredCard]}>
              <View style={styles.statusBannerHeader}>
                <Icon name="alert" size={20} color={T.danger} />
                <Text style={styles.expiredTitle}>Downpayment Window Missed</Text>
              </View>
              <Text style={styles.expiredBodyText}>
                The 60-minute window passed and this deal was cancelled.
              </Text>
            </Card>
          )}

          {isInsufficientQty && (
            <Card style={[styles.card, styles.expiredCard]}>
              <View style={styles.statusBannerHeader}>
                <Icon name="alert" size={20} color={T.danger} />
                <Text style={styles.expiredTitle}>Quantity Unavailable</Text>
              </View>
              <Text style={styles.expiredBodyText}>
                Your payment was recorded, but the quantity is no longer available. Contact your branch about your refund.
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <Button
                  label={releasingDeal ? 'Releasing…' : 'Release deal'}
                  variant="danger"
                  disabled={releasingDeal}
                  onPress={handleReleaseDeal}
                  style={{ flex: 1 }}
                />
                <Button
                  label="Call branch"
                  variant="secondary"
                  onPress={callBranch}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          )}

          {/* How to Pay (§11 / Gap B2) */}
          {(isPending || isClaimed) && (
            <Card style={styles.card}>
              <Text style={styles.sectionTitle}>How to Pay ({user?.branchName || 'Your Branch'})</Text>
              <View style={styles.remarkBanner}>
                <Icon name="info" size={16} color={T.navy} />
                <Text style={styles.remarkText}>
                  Use the deal reference <Text style={{ fontWeight: '900' }}>{dealReferenceCode}</Text> as the payment remark.
                </Text>
              </View>

              {user?.bankDetails?.upiId || user?.bankDetails?.accountNumber ? (
                <View style={styles.bankInfoBox}>
                  {user.bankDetails.upiId ? (
                    <Text style={styles.bankLine}>UPI ID: {user.bankDetails.upiId}</Text>
                  ) : null}
                  {user.bankDetails.accountNumber ? (
                    <Text style={styles.bankLine}>
                      Account: {user.bankDetails.accountNumber} ({user.bankDetails.ifscCode || ''})
                    </Text>
                  ) : null}
                </View>
              ) : (
                <Text style={styles.howToPayBody}>
                  Pay your branch and share the transaction reference with your branch officer.
                </Text>
              )}

              <Button
                label="Call branch"
                variant="secondary"
                icon="phone"
                onPress={callBranch}
              />
            </Card>
          )}
        </ScrollView>
      )}

      {/* Bottom Action Bar for Pending Downpayment */}
      {deal && isPending && (
        <View style={styles.bottomBar}>
          <Button
            label="I've paid — Report Payment"
            disabled={!isWindowOpen}
            onPress={openClaimSheet}
            fullWidth
          />
        </View>
      )}

      {/* Persistent Buyer Bottom Navigation Menu */}
      <RoleBottomBar activeTab="Payments" />

      {/* "I've Paid" Claim Modal (§11 / Q2 / B1) */}
      <Modal
        visible={showClaimModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowClaimModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalOverlay, { paddingBottom: effectiveBottomInset }]}
          onLayout={onContainerLayout}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setShowClaimModal(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Report Downpayment</Text>
              <TouchableOpacity onPress={() => setShowClaimModal(false)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 16 }}>
              {claimError ? (
                <View style={styles.errorBanner}>
                  <Icon name="alert" size={16} color={T.danger} />
                  <Text style={styles.errorBannerText}>{claimError}</Text>
                </View>
              ) : null}

              {/* Payment Method Chips */}
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>Payment method *</Text>
                <View style={styles.chipsWrap}>
                  {PAYMENT_METHODS.map(pm => {
                    const active = method === pm.key;
                    return (
                      <TouchableOpacity
                        key={pm.key}
                        style={[styles.methodChip, active && styles.methodChipActive]}
                        onPress={() => setMethod(pm.key)}
                      >
                        <Text style={[styles.methodChipText, active && styles.methodChipTextActive]}>
                          {pm.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Transaction Reference */}
              <Input
                label="Transaction reference *"
                value={reference}
                onChangeText={setReference}
                placeholder={
                  method === 'Cash'
                    ? 'Cash receipt / voucher number'
                    : '12-digit UPI ref / UTR'
                }
                maxLength={50}
              />

              {/* Paid At Quick Time Chips */}
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>When did you pay? *</Text>
                <View style={styles.chipsWrap}>
                  {[
                    { label: 'Just now', minsAgo: 0 },
                    { label: '15 mins ago', minsAgo: 15 },
                    { label: '30 mins ago', minsAgo: 30 },
                  ].map(opt => (
                    <TouchableOpacity
                      key={opt.label}
                      style={styles.methodChip}
                      onPress={() =>
                        setPaidAtInput(
                          new Date(Date.now() - opt.minsAgo * 60 * 1000).toISOString()
                        )
                      }
                    >
                      <Text style={styles.methodChipText}>{opt.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Input
                  value={paidAtInput}
                  onChangeText={setPaidAtInput}
                  placeholder="YYYY-MM-DDTHH:mm:ssZ"
                />
              </View>

              {/* Screenshot / Receipt */}
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>Screenshot / receipt (Optional · max 5 MB)</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity
                    style={styles.proofBtn}
                    onPress={() => handlePickProof(true)}
                  >
                    <Icon name="camera" size={16} color={T.navy} />
                    <Text style={styles.proofBtnText}>Camera</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.proofBtn}
                    onPress={() => handlePickProof(false)}
                  >
                    <Icon name="plus" size={16} color={T.navy} />
                    <Text style={styles.proofBtnText}>Gallery</Text>
                  </TouchableOpacity>
                </View>
                {proofImage ? (
                  <View style={styles.proofPreviewRow}>
                    <Image source={{ uri: proofImage.uri }} style={styles.proofThumb} />
                    <Text style={styles.proofName} numberOfLines={1}>
                      {proofImage.fileName}
                    </Text>
                    <TouchableOpacity onPress={() => setProofImage(null)}>
                      <Icon name="x" size={16} color={T.danger} />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>

              {/* Note */}
              <Input
                label="Note (Optional)"
                value={note}
                onChangeText={setNote}
                placeholder="Any remarks for the branch officer…"
                maxLength={300}
                multiline
                numberOfLines={2}
              />

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                <Button
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setShowClaimModal(false)}
                  style={{ flex: 1 }}
                />
                <Button
                  label={submittingClaim ? 'Submitting…' : 'Submit Claim'}
                  disabled={submittingClaim}
                  onPress={handleSubmitClaim}
                  style={{ flex: 1.4 }}
                />
              </View>
            </ScrollView>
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
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  subText: { fontSize: 13, color: T.text3 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { padding: 16, gap: 12, marginBottom: 0 },

  headerTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  refCode: { fontSize: 11, fontWeight: '800', color: T.navy, letterSpacing: 0.6 },
  productTitle: { fontSize: 18, fontWeight: '900', color: T.text1, marginTop: 2 },
  sellerLine: { fontSize: 13, fontWeight: '600', color: T.text2, marginTop: 2 },

  amountsBox: {
    marginTop: 4,
    padding: 12,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 8,
  },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  amountRowHighlight: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: T.cardBorder,
  },
  amountLabel: { fontSize: 13, color: T.text2, fontWeight: '600' },
  amountVal: { fontSize: 14, color: T.text1, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dpLabel: { fontSize: 14, color: T.navy, fontWeight: '900' },
  dpVal: { fontSize: 20, color: T.navy, fontWeight: '900', fontVariant: ['tabular-nums'] },

  countdownCardNormal: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A', borderWidth: 1.5 },
  countdownCardUrgent: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1.5 },
  countdownHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countdownTitle: { fontSize: 14, fontWeight: '800', color: '#B45309' },
  countdownDigits: {
    fontSize: 32,
    fontWeight: '900',
    color: T.navy,
    textAlign: 'center',
    marginVertical: 4,
    fontVariant: ['tabular-nums'],
  },
  countdownHint: { fontSize: 12, color: T.text2, textAlign: 'center', fontWeight: '600' },

  rejectionAlert: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    marginTop: 6,
  },
  rejectionTitle: { fontSize: 13, fontWeight: '800', color: '#991B1B' },
  rejectionSub: { fontSize: 12, color: '#B91C1C', marginTop: 2 },

  claimedCard: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D', borderWidth: 1.5 },
  statusBannerHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  claimedTitle: { fontSize: 15, fontWeight: '900', color: '#B45309' },
  claimedBody: { fontSize: 13, color: '#92400E', fontWeight: '600' },
  claimMetaBox: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.75)',
    gap: 3,
  },
  claimMetaLine: { fontSize: 12, color: T.text1 },

  paidCard: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0', borderWidth: 1.5 },
  paidTitle: { fontSize: 15, fontWeight: '800', color: '#166534', flex: 1 },

  expiredCard: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1.5 },
  expiredTitle: { fontSize: 15, fontWeight: '800', color: '#991B1B' },
  expiredBodyText: { fontSize: 13, color: '#B91C1C', lineHeight: 19, fontWeight: '600' },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: T.text1 },
  remarkBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: `${T.navy}08`,
    borderWidth: 1,
    borderColor: `${T.navy}20`,
  },
  remarkText: { flex: 1, fontSize: 12, color: T.navy, fontWeight: '600' },
  bankInfoBox: { gap: 4 },
  bankLine: { fontSize: 13, fontWeight: '700', color: T.text1 },
  howToPayBody: { fontSize: 13, color: T.text2, lineHeight: 19 },

  bottomBar: {
    padding: 16,
    backgroundColor: T.card,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
  },

  modalOverlay: { flex: 1, backgroundColor: T.overlay, justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: T.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '85%',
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
  modalTitle: { fontSize: 17, fontWeight: '900', color: T.text1 },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: T.text2 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  methodChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
  },
  methodChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  methodChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  methodChipTextActive: { color: '#fff', fontWeight: '800' },

  proofBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.navy,
    backgroundColor: `${T.navy}06`,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  proofBtnText: { fontSize: 12, fontWeight: '800', color: T.navy },
  proofPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  proofThumb: { width: 40, height: 40, borderRadius: 6 },
  proofName: { flex: 1, fontSize: 12, color: T.text1, fontWeight: '600' },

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

