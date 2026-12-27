import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
} from 'react-native';
import { Icon } from './Icon';
import { Button } from './Button';
import { T } from '../../constants/tokens';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppStore } from '../../store/appStore';
import { placeBuyerBid, updateBuyerBid, isBuyerAqua } from '../../services/buyerService';

export interface PlaceBidModalProps {
  visible: boolean;
  item: any;
  editBid?: {
    id: string;
    pricePerUnit: number;
    quantityRequested: number;
    note?: string;
  } | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const PlaceBidModal: React.FC<PlaceBidModalProps> = ({
  visible,
  item,
  editBid = null,
  onClose,
  onSuccess,
}) => {
  const { token, apiBaseUrl, showToast, user } = useAppStore();
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();
  const aqua = isBuyerAqua(user);

  const uom = String(item?.uom || item?.unit || 'kg').trim();
  const askingPrice = Number(
    item?.pricePerUnit ?? item?.askingPrice ?? item?.priceNum ?? 0
  );
  const totalQty = Number(item?.quantity ?? item?.totalQuantity ?? 100);
  const remainingQty = Number(
    item?.remainingQuantity ?? item?.availableQuantity ?? item?.remQty ?? totalQty
  );
  const allowPartialBids = item?.allowPartialBids !== false;
  const rawMinBid = Number(item?.minBidQuantity ?? item?.minQuantity ?? 0);

  // Effective minimum per §6.1: min(minBidQuantity, remaining)
  const effectiveMinQty = useMemo(() => {
    if (!allowPartialBids) return remainingQty;
    if (rawMinBid > 0) return Math.min(rawMinBid, remainingQty);
    return 0.001;
  }, [allowPartialBids, rawMinBid, remainingQty]);

  const [qtyMode, setQtyMode] = useState<'full' | 'partial'>('full');
  const [priceInput, setPriceInput] = useState<string>('');
  const [qtyInput, setQtyInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!visible) return;
    setErrorMsg('');
    if (editBid) {
      setPriceInput(String(editBid.pricePerUnit || askingPrice || ''));
      setQtyInput(String(editBid.quantityRequested || remainingQty || ''));
      setQtyMode(
        allowPartialBids && editBid.quantityRequested < remainingQty ? 'partial' : 'full'
      );
      setNoteInput(editBid.note || '');
    } else {
      setPriceInput(askingPrice > 0 ? String(askingPrice) : '');
      setQtyInput(String(remainingQty));
      setQtyMode('full');
      setNoteInput('');
    }
  }, [visible, item, editBid, askingPrice, remainingQty, allowPartialBids]);

  const parsedPrice = parseFloat(priceInput);
  const parsedQty = !allowPartialBids || qtyMode === 'full' ? remainingQty : parseFloat(qtyInput);
  const totalAmount =
    !isNaN(parsedPrice) && parsedPrice > 0 && !isNaN(parsedQty) && parsedQty > 0
      ? parsedPrice * parsedQty
      : 0;

  const handleSelectQtyMode = (mode: 'full' | 'partial') => {
    if (!allowPartialBids && mode === 'partial') return;
    setQtyMode(mode);
    setErrorMsg('');
    if (mode === 'full') {
      setQtyInput(String(remainingQty));
    } else {
      const prefill = rawMinBid > 0 ? Math.min(rawMinBid, remainingQty) : remainingQty;
      setQtyInput(String(prefill));
    }
  };

  const validateAndConfirm = () => {
    setErrorMsg('');

    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      const msg = 'Price per unit must be greater than ₹0.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (!allowPartialBids && parsedQty !== remainingQty) {
      const msg = 'This listing does not allow partial bids. You must bid for the full quantity.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (isNaN(parsedQty) || parsedQty <= 0) {
      const msg = 'Quantity must be a positive number greater than 0.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (parsedQty > remainingQty) {
      const msg = `Requested quantity (${parsedQty}) exceeds available quantity (${remainingQty}).`;
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (allowPartialBids && rawMinBid > 0 && parsedQty < effectiveMinQty) {
      const msg = `Minimum bid quantity is ${effectiveMinQty} ${uom}.`;
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (noteInput.length > 500) {
      const msg = 'Note cannot exceed 500 characters.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    const formattedPrice = parsedPrice.toLocaleString('en-IN');
    const formattedTotal = totalAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 });

    // Confirm step per §6.1
    Alert.alert(
      editBid ? 'Update Bid?' : 'Confirm Bid',
      `Place bid of ₹${formattedPrice}/${uom} for ${parsedQty} ${uom}? Total ₹${formattedTotal}. If the seller accepts, you must pay a downpayment within 60 minutes.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: editBid ? 'Update bid' : 'Place bid',
          onPress: executeSubmit,
        },
      ]
    );
  };

  const executeSubmit = async () => {
    const listingId = String(item?.id || item?.listingId || '');
    if (!listingId && !editBid?.id) {
      setErrorMsg('Listing ID is missing.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      if (editBid?.id) {
        await updateBuyerBid(token, apiBaseUrl, editBid.id, {
          pricePerUnit: Number(parsedPrice.toFixed(2)),
          quantityRequested: Number(parsedQty.toFixed(3)),
          note: noteInput.trim() || undefined,
        });
        showToast('Your bid has been updated!', 'success');
      } else {
        await placeBuyerBid(token, apiBaseUrl, {
          listingId,
          pricePerUnit: Number(parsedPrice.toFixed(2)),
          quantityRequested: Number(parsedQty.toFixed(3)),
          note: noteInput.trim() || undefined,
        });
        showToast('Your bid has been placed successfully!', 'success');
      }
      onClose();
      if (onSuccess) onSuccess();
    } catch (err: any) {
      // §6.1 Never fake success: stay on the sheet and show detail word for word
      const msg = err?.message || 'Failed to place bid. Please try again.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      Alert.alert('Bid Not Placed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const itemName = item?.name || item?.productName || item?.title || 'Listing';
  const coverImg =
    item?.coverImg ||
    item?.primaryImageUrl ||
    item?.imageUrl ||
    (Array.isArray(item?.images) && item.images.length > 0
      ? item.images[0]?.url || item.images[0]?.imageUrl
      : null);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.overlay, { paddingBottom: effectiveBottomInset }]}
        onLayout={onContainerLayout}
      >
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.iconCircle}>
                <Icon name="gavel" size={18} color={T.navy} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{editBid ? 'Edit Your Bid' : 'Place a Bid'}</Text>
                <Text style={styles.subtitle} numberOfLines={1}>
                  {itemName}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Icon name="x" size={20} color={T.text2} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Error Banner (Server detail word-for-word) */}
            {errorMsg ? (
              <View style={styles.errorBanner}>
                <Icon name="alert" size={16} color={T.danger} />
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Listing Summary */}
            <View style={styles.itemSummary}>
              <View style={styles.thumbBox}>
                {coverImg && String(coverImg).startsWith('http') ? (
                  <Image source={{ uri: coverImg }} style={styles.thumbImg} />
                ) : (
                  <Text style={{ fontSize: 24 }}>{aqua ? '🦐' : '🐟'}</Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryName} numberOfLines={1}>
                  {itemName}
                </Text>
                <Text style={styles.summaryMeta}>
                  {remainingQty} {uom} available · Asking ₹{askingPrice.toLocaleString('en-IN')}/{uom}
                </Text>
              </View>
            </View>

            {/* Price Per Unit (§6.1) */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Price per unit (₹ / {uom}) *</Text>
              <TextInput
                value={priceInput}
                onChangeText={setPriceInput}
                placeholder={String(askingPrice || '350')}
                placeholderTextColor={T.text3}
                keyboardType="decimal-pad"
                style={styles.input}
              />
              <Text style={styles.hintText}>
                Seller's asking price ₹{askingPrice.toLocaleString('en-IN')}/{uom}
              </Text>
            </View>

            {/* Quantity (§6.1) */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Quantity ({uom}) *</Text>
              <View style={styles.chipsRow}>
                <TouchableOpacity
                  style={[styles.modeChip, qtyMode === 'full' && styles.modeChipActive]}
                  onPress={() => handleSelectQtyMode('full')}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      qtyMode === 'full' && styles.modeChipTextActive,
                    ]}
                  >
                    Full lot ({remainingQty} {uom})
                  </Text>
                </TouchableOpacity>

                {allowPartialBids && (
                  <TouchableOpacity
                    style={[styles.modeChip, qtyMode === 'partial' && styles.modeChipActive]}
                    onPress={() => handleSelectQtyMode('partial')}
                  >
                    <Text
                      style={[
                        styles.modeChipText,
                        qtyMode === 'partial' && styles.modeChipTextActive,
                      ]}
                    >
                      Partial
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {!allowPartialBids ? (
                <View style={styles.lockedQtyBox}>
                  <Icon name="lock" size={14} color={T.navy} />
                  <Text style={styles.lockedQtyText}>
                    {remainingQty} {uom} — Seller sells the full lot only
                  </Text>
                </View>
              ) : qtyMode === 'partial' ? (
                <>
                  <TextInput
                    value={qtyInput}
                    onChangeText={setQtyInput}
                    placeholder={`Min ${effectiveMinQty} — Max ${remainingQty}`}
                    placeholderTextColor={T.text3}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />
                  <Text style={styles.hintText}>
                    Min {effectiveMinQty} {uom} · Max {remainingQty} {uom} available
                  </Text>
                </>
              ) : null}
            </View>

            {/* Note (§6.1) */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Note (Optional)</Text>
              <TextInput
                value={noteInput}
                onChangeText={setNoteInput}
                placeholder="Any delivery, packing, or quality remarks for the seller…"
                placeholderTextColor={T.text3}
                multiline
                numberOfLines={2}
                maxLength={500}
                style={[styles.input, styles.textArea]}
              />
              <Text style={styles.charCount}>{noteInput.length}/500</Text>
            </View>

            {/* Live Summary (§6.1) */}
            <View style={styles.liveSummaryCard}>
              <Text style={styles.liveSummaryFormula}>
                {isNaN(parsedQty) ? 0 : parsedQty} {uom} × ₹
                {isNaN(parsedPrice) ? 0 : parsedPrice.toLocaleString('en-IN')} ={' '}
                <Text style={styles.liveSummaryTotal}>
                  ₹{totalAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </Text>
              </Text>
              <Text style={styles.liveSummaryNote}>
                Service charges and downpayment are calculated when the seller accepts
              </Text>
            </View>

            <View style={styles.footerRow}>
              <Button
                label="Cancel"
                variant="secondary"
                onPress={onClose}
                style={{ flex: 1 }}
              />
              <Button
                label={
                  submitting
                    ? 'Submitting…'
                    : editBid
                      ? 'Update bid'
                      : 'Place bid'
                }
                disabled={submitting}
                onPress={validateAndConfirm}
                style={{ flex: 1.4 }}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: T.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    marginBottom: 12,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '900', color: T.text1 },
  subtitle: { fontSize: 12, color: T.text2, fontWeight: '600' },

  body: { gap: 14, paddingBottom: 16 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: T.danger, lineHeight: 17 },

  itemSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  thumbBox: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: '100%', height: '100%' },
  summaryName: { fontSize: 14, fontWeight: '800', color: T.text1 },
  summaryMeta: { fontSize: 12, color: T.text2, fontWeight: '600', marginTop: 2 },

  fieldGroup: { gap: 6 },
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
  textArea: { height: 72, paddingTop: 10, textAlignVertical: 'top', fontSize: 13 },
  hintText: { fontSize: 11, color: T.text3, fontWeight: '600' },
  charCount: { fontSize: 11, color: T.text3, textAlign: 'right' },

  chipsRow: { flexDirection: 'row', gap: 8 },
  modeChip: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    alignItems: 'center',
  },
  modeChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  modeChipText: { fontSize: 13, fontWeight: '700', color: T.text2 },
  modeChipTextActive: { color: '#fff', fontWeight: '800' },

  lockedQtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: `${T.navy}08`,
    borderWidth: 1,
    borderColor: `${T.navy}20`,
  },
  lockedQtyText: { fontSize: 13, fontWeight: '700', color: T.navy },

  liveSummaryCard: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 4,
  },
  liveSummaryFormula: { fontSize: 15, fontWeight: '800', color: T.text1 },
  liveSummaryTotal: { fontSize: 18, fontWeight: '900', color: T.navy },
  liveSummaryNote: { fontSize: 11, color: '#92400E', fontWeight: '600' },

  footerRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
