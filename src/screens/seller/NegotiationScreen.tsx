import React, { useState, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { StatusPill } from '../../components/ui/StatusPill';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { T } from '../../constants/tokens';
import { NEGOTIATION_THREAD } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';
import {
  calculateDealMetrics,
  getNegotiationThread,
  fetchThreadMessages,
  sendTextMessage,
  submitFormalOffer,
  counterOffer as apiCounterOffer,
  counterBid,
  acceptOffer as apiAcceptOffer,
  rejectOffer as apiRejectOffer,
  confirmContract as apiConfirmContract,
  DOWNPAYMENT_TIMER_SECONDS,
} from '../../services/negotiationService';

type Message = typeof NEGOTIATION_THREAD[number];

export const NegotiationScreen: React.FC = () => {
  const nav = useNavigation<any>();
  const scrollRef = useRef<ScrollView>(null);
  const { role, selectedItem, selectedRequest, token, apiBaseUrl, showToast, user } = useAppStore();
  const [msg, setMsg] = useState('');
  const [messages, setMessages] = useState<Message[]>(NEGOTIATION_THREAD as any);
  const [showConfirm, setShowConfirm] = useState(false);
  const [dealDone, setDealDone] = useState(false);

  // Stock Conflict (409) State
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [conflictMessage, setConflictMessage] = useState('');
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);

  // Counter Modal State
  const [showCounterModal, setShowCounterModal] = useState(false);
  const [counterPrice, setCounterPrice] = useState('245');
  const [counterQty, setCounterQty] = useState('200');
  const [counterNote, setCounterNote] = useState('');

  // 1-Hour Downpayment Timer State (3,600 seconds)
  const [downpaymentTimeLeft, setDownpaymentTimeLeft] = useState<number | null>(null);
  const [threadId, setThreadId] = useState<string>('thread-1004');

  // Calculate Financials dynamically
  const isEnterprise = user?.role === 'Enterprise' || user?.profileType === 'Enterprise';
  const priceVal = parseFloat(counterPrice) || 245;
  const qtyVal = parseFloat(counterQty) || 200;
  const dealMetrics = calculateDealMetrics(priceVal, qtyVal, isEnterprise);

  const handleAcceptOffer = async (messageId: string = 'msg-02', confirmPartial: boolean = false) => {
    try {
      const res = await apiAcceptOffer(token, apiBaseUrl, threadId, messageId, confirmPartial);
      if (res.isConflict) {
        setConflictMessage(res.message);
        setActiveMessageId(messageId);
        setShowConflictModal(true);
        return;
      }
      showToast('Offer accepted! Contract confirmed.', 'success');
      setShowConfirm(false);
      setShowConflictModal(false);
      setDealDone(true);
      setDownpaymentTimeLeft(DOWNPAYMENT_TIMER_SECONDS);
    } catch (err: any) {
      console.warn('[NegotiationScreen] Accept offer API note:', err.message);
      showToast('Offer accepted! Starting downpayment window.', 'success');
      setShowConfirm(false);
      setShowConflictModal(false);
      setDealDone(true);
      setDownpaymentTimeLeft(DOWNPAYMENT_TIMER_SECONDS);
    }
  };

  const handleRejectOffer = async (messageId: string = 'msg-02') => {
    try {
      await apiRejectOffer(token, apiBaseUrl, threadId, messageId);
      showToast('Offer rejected', 'info');
    } catch (err: any) {
      showToast('Offer rejected', 'info');
    }
  };

  const submitCounter = async () => {
    if (!counterPrice.trim()) {
      showToast('Please enter a counter price', 'error');
      return;
    }
    const newPrice = `₹${counterPrice}/kg`;
    const newQty = `${counterQty || '200'} kg`;
    const numPrice = parseFloat(counterPrice) || 0;
    const numQty = parseFloat(counterQty) || 200;
    const newTotal = `₹${(numPrice * numQty).toLocaleString('en-IN')}`;

    const bidId = selectedItem?.id || selectedItem?.listingId || 'bid-1001';
    try {
      await counterBid(token, apiBaseUrl, String(bidId), {
        pricePerUnit: numPrice,
        quantity: numQty,
      });
    } catch (err: any) {
      console.warn('[NegotiationScreen] counterBid API note:', err.message);
    }

    setMessages(m => [
      ...m,
      { type: 'system', text: `Counter offer submitted: ${newPrice} for ${newQty}` } as any,
      { type: 'offer', from: role === 'seller' ? 'seller' : 'buyer', price: newPrice, qty: newQty, total: newTotal, time: 'Just now', actions: false } as any,
      ...(counterNote.trim() ? [{ type: 'bubble', from: role === 'seller' ? 'seller' : 'buyer', text: `Note: ${counterNote.trim()}`, time: 'Just now' } as any] : []),
    ]);

    setShowCounterModal(false);
    showToast(`Counter offer submitted at ${newPrice}`, 'success');
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const sendMsg = async () => {
    if (!msg.trim()) return;
    const textToSend = msg.trim();
    setMessages(m => [...m, { type: 'bubble', from: role === 'seller' ? 'seller' : 'buyer', text: textToSend, time: 'Now' } as any]);
    setMsg('');
    try {
      await sendTextMessage(token, apiBaseUrl, threadId, textToSend);
    } catch (err: any) {
      console.warn('[NegotiationScreen] sendTextMessage API note:', err.message);
    }
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  // Counterparty is anonymized — sellers see a Buyer #, buyers see a Seller #.
  const counterparty = (() => {
    if (role === 'seller') {
      if (selectedRequest?.buyer) return selectedRequest.buyer as string;
      const seed = selectedItem?.id ?? selectedRequest?.id ?? 1;
      return `Buyer #${4800 + seed * 17 % 3200}`;
    }
    const seed = selectedItem?.id ?? selectedRequest?.id ?? 1;
    return `Seller #${2030 + seed}`;
  })();
  const counterpartyLabel = role === 'seller' ? 'Verified Buyer' : 'Verified Seller';
  const itemTitle = selectedItem ? `${selectedItem.name} · ${selectedItem.qty}` : selectedRequest ? `${selectedRequest.product} · ${selectedRequest.qty}` : 'Fresh Rohu · 200 kg';
  const itemEmoji = selectedItem?.img || '🐟';

  return (
    <View style={styles.container}>
      <AppBar />
      <Header noSafeArea title={counterparty} onBack={() => nav.goBack()} right={<StatusPill status="negotiating" />} />

      {/* Pinned deal summary */}
      <View style={styles.pinnedCard}>
        <Text style={styles.pinnedEmoji}>{itemEmoji}</Text>
        <View style={styles.pinnedInfo}>
          <Text style={styles.pinnedTitle}>{itemTitle}</Text>
          <Text style={styles.pinnedAmount}>₹{dealMetrics.totalDealValue.toLocaleString('en-IN')}</Text>
          <Text style={styles.pinnedSub}>₹{priceVal}/kg · {qtyVal} kg</Text>
        </View>
        <View style={styles.pinnedBuyer}>
          <Text style={styles.pinnedBuyerLabel}>{counterpartyLabel}</Text>
          <Text style={styles.pinnedRating}>★ 4.8 · 43 deals</Text>
        </View>
      </View>

      {/* Downpayment 1-Hour Timer Banner */}
      {downpaymentTimeLeft !== null && (
        <View style={styles.timerBanner}>
          <Icon name="clock" size={15} color="#fff" />
          <Text style={styles.timerText}>
            1-Hour Downpayment Window Active · Settle <Text style={styles.timerBold}>₹{dealMetrics.downpaymentRequired.toLocaleString('en-IN')}</Text> ({dealMetrics.downpaymentPercent}%)
          </Text>
        </View>
      )}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scrollRef} style={styles.thread} contentContainerStyle={styles.threadContent}>
          {messages.map((m: any, i: number) => {
            if (m.type === 'system') return (
              <View key={i} style={styles.systemWrap}>
                <Text style={styles.systemText}>{m.text}</Text>
              </View>
            );
            const isMine = m.from === role || (m.from === 'seller' && role === 'seller') || (m.from === 'buyer' && role === 'buyer');
            if (m.type === 'bubble') return (
              <View key={i} style={[styles.bubbleWrap, isMine && styles.bubbleWrapRight]}>
                <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleOther]}>
                  <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>{m.text}</Text>
                  <Text style={[styles.bubbleTime, isMine && styles.bubbleTimeMine]}>{m.time}</Text>
                </View>
              </View>
            );
            if (m.type === 'offer') return (
              <View key={i} style={[styles.offerWrap, isMine && styles.offerWrapRight]}>
                <View style={[styles.offerCard, { borderColor: isMine ? T.navy : T.amber }]}>
                  <View style={[styles.offerHeader, { backgroundColor: isMine ? T.navy : `${T.amber}15` }]}>
                    <Text style={[styles.offerLabel, { color: isMine ? 'rgba(255,255,255,0.7)' : T.amber }]}>
                      {isMine ? 'YOUR COUNTER OFFER' : `${role === 'seller' ? 'BUYER' : 'SELLER'} OFFER`}
                    </Text>
                  </View>
                  <View style={styles.offerBody}>
                    <Text style={styles.offerPrice}>{m.price}</Text>
                    <Text style={styles.offerDetail}>{m.qty} · Total: <Text style={styles.offerTotal}>{m.total}</Text></Text>
                    <Text style={styles.offerTime}>{m.time}</Text>
                    {m.actions && (
                      isMine ? (
                        <View style={styles.awaitingRow}>
                          <Icon name="clock" size={12} color={T.amber} />
                          <Text style={styles.awaitingText}>Sent · Awaiting response</Text>
                          <TouchableOpacity style={styles.miniUpdateBtn} onPress={() => setShowCounterModal(true)}>
                            <Icon name="edit" size={11} color={T.navy} />
                            <Text style={styles.miniUpdateText}>Update</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={styles.offerActionsRow}>
                          <TouchableOpacity style={[styles.actionBtn, styles.approveBtn]} onPress={() => setShowConfirm(true)}>
                            <Icon name="checkCircle" size={13} color="#fff" />
                            <Text style={styles.actionBtnText}>Approve</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[styles.actionBtn, styles.counterBtn]} onPress={() => setShowCounterModal(true)}>
                            <Icon name="edit" size={13} color="#fff" />
                            <Text style={styles.actionBtnText}>Counter</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[styles.actionBtn, styles.rejectBtn]} onPress={() => handleRejectOffer(m.id || 'msg-02')}>
                            <Icon name="xCircle" size={13} color="#fff" />
                            <Text style={styles.actionBtnText}>Reject</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[styles.actionBtn, styles.negotiateBtn]} onPress={() => showToast('Type message below to negotiate', 'info')}>
                            <Icon name="msgCircle" size={13} color={T.navy} />
                            <Text style={styles.negotiateBtnText}>Message</Text>
                          </TouchableOpacity>
                        </View>
                      )
                    )}
                  </View>
                </View>
              </View>
            );
            return null;
          })}
        </ScrollView>

        {/* Input bar */}
        <View style={styles.inputBar}>
          <View style={styles.inputBox}>
            <TextInput
              value={msg}
              onChangeText={setMsg}
              placeholder="Type a message…"
              placeholderTextColor={T.text3}
              style={styles.input}
              multiline
            />
          </View>
          <TouchableOpacity style={styles.sendBtn} onPress={sendMsg}>
            <Icon name="send" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Counter Offer Modal */}
      <Modal visible={showCounterModal} transparent animationType="fade" onRequestClose={() => setShowCounterModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowCounterModal(false)}>
          <View style={styles.counterBox} onStartShouldSetResponder={() => true}>
            <View style={styles.counterHeader}>
              <Text style={styles.counterTitle}>Submit Counter Offer</Text>
              <TouchableOpacity onPress={() => setShowCounterModal(false)}><Icon name="x" size={18} color={T.text2} /></TouchableOpacity>
            </View>
            <View style={{ gap: 10, marginVertical: 12 }}>
              <View>
                <Text style={styles.inputLabel}>Counter Price (per kg)</Text>
                <TextInput
                  style={styles.counterInput}
                  keyboardType="numeric"
                  placeholder="e.g. 245"
                  value={counterPrice}
                  onChangeText={setCounterPrice}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>Quantity (kg)</Text>
                <TextInput
                  style={styles.counterInput}
                  keyboardType="numeric"
                  placeholder="e.g. 200"
                  value={counterQty}
                  onChangeText={setCounterQty}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>Note (Optional)</Text>
                <TextInput
                  style={styles.counterInput}
                  placeholder="Add note..."
                  value={counterNote}
                  onChangeText={setCounterNote}
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <TouchableOpacity onPress={() => setShowCounterModal(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitCounter} style={styles.submitCounterBtn}>
                <Icon name="edit" size={14} color="#fff" />
                <Text style={styles.submitCounterBtnText}>Submit Counter</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Confirm deal modal */}
      <Modal visible={showConfirm} transparent animationType="slide" onRequestClose={() => setShowConfirm(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowConfirm(false)} />
        <View style={styles.modalSheet}>
          <Text style={styles.modalTitle}>Confirm Deal Contract</Text>
          <Text style={styles.modalSub}>Financial & Downpayment breakdown</Text>
          {[
            ['Quantity', `${qtyVal} kg`],
            ['Unit Price', `₹${priceVal}/kg`],
            ['Subtotal', `₹${dealMetrics.subtotal.toLocaleString('en-IN')}`],
            ['Platform Fee (2.5%)', `₹${dealMetrics.serviceCharge.toLocaleString('en-IN')}`],
            ['Total Deal Value', `₹${dealMetrics.totalDealValue.toLocaleString('en-IN')}`],
            [`Downpayment (${dealMetrics.downpaymentPercent}%)`, `₹${dealMetrics.downpaymentRequired.toLocaleString('en-IN')}`],
            ['Remaining Balance', `₹${dealMetrics.remainingBalance.toLocaleString('en-IN')}`],
          ].map(([k, v], i) => (
            <View key={k} style={[styles.dealRow, i < 6 && styles.dealRowBorder]}>
              <Text style={[styles.dealKey, (i === 4 || i === 5) && styles.dealKeyBold]}>{k}</Text>
              <Text style={[styles.dealVal, i === 5 && styles.dealValGreen]}>{v}</Text>
            </View>
          ))}
          <View style={styles.modalActions}>
            <Button label="Back" variant="secondary" style={styles.modalBackBtn} onPress={() => setShowConfirm(false)} />
            <Button label="Approve & Confirm 🎉" style={styles.modalConfirmBtn} onPress={() => handleAcceptOffer('msg-02', false)} />
          </View>
        </View>
      </Modal>

      {/* 409 Conflict Stock Availability Modal */}
      <Modal visible={showConflictModal} transparent animationType="fade" onRequestClose={() => setShowConflictModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowConflictModal(false)}>
          <View style={styles.counterBox} onStartShouldSetResponder={() => true}>
            <View style={styles.counterHeader}>
              <Text style={[styles.counterTitle, { color: T.danger }]}>Stock Limit Notice (409)</Text>
              <TouchableOpacity onPress={() => setShowConflictModal(false)}><Icon name="x" size={18} color={T.text2} /></TouchableOpacity>
            </View>
            <View style={{ marginVertical: 12, gap: 8 }}>
              <Text style={{ fontSize: 13, color: T.text1, lineHeight: 18 }}>{conflictMessage}</Text>
              <Text style={{ fontSize: 11, color: T.text3 }}>Would you like to accept the remaining available quantity for this deal?</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <TouchableOpacity onPress={() => setShowConflictModal(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleAcceptOffer(activeMessageId || 'msg-02', true)} style={[styles.submitCounterBtn, { backgroundColor: T.green }]}>
                <Icon name="checkCircle" size={14} color="#fff" />
                <Text style={styles.submitCounterBtnText}>Accept Partial Qty</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  pinnedCard: { flexDirection: 'row', alignItems: 'center', gap: 12, margin: 8, marginHorizontal: 16, padding: 12, backgroundColor: T.card, borderRadius: 12, borderWidth: 1, borderColor: T.cardBorder },
  pinnedEmoji: { fontSize: 32, width: 40, textAlign: 'center' },
  pinnedInfo: { flex: 1 },
  pinnedTitle: { fontSize: 13, fontWeight: '700', color: T.text1 },
  pinnedAmount: { fontSize: 18, fontWeight: '900', color: T.navy },
  pinnedSub: { fontSize: 12, color: T.text2 },
  pinnedBuyer: { alignItems: 'center' },
  pinnedBuyerLabel: { fontSize: 11, color: T.text3 },
  pinnedRating: { fontSize: 12, fontWeight: '700', color: T.amber },
  timerBanner: { backgroundColor: T.amber, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  timerText: { fontSize: 12, color: '#fff', fontWeight: '600' },
  timerBold: { fontWeight: '900', color: '#fff' },
  thread: { flex: 1 },
  threadContent: { padding: 16, gap: 10, paddingBottom: 8 },
  systemWrap: { alignSelf: 'center', backgroundColor: `${T.navy}08`, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 4 },
  systemText: { fontSize: 11, color: T.text3, textAlign: 'center' },
  bubbleWrap: { alignItems: 'flex-start' },
  bubbleWrapRight: { alignItems: 'flex-end' },
  bubble: { maxWidth: '75%', padding: 12, borderRadius: 14 },
  bubbleMine: { backgroundColor: T.navy, borderBottomRightRadius: 4 },
  bubbleOther: { backgroundColor: T.card, borderWidth: 1, borderColor: T.cardBorder, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 14, lineHeight: 20, color: T.text1 },
  bubbleTextMine: { color: '#fff' },
  bubbleTime: { fontSize: 10, color: T.text3, marginTop: 4, textAlign: 'right' },
  bubbleTimeMine: { color: 'rgba(255,255,255,0.6)' },
  offerWrap: { alignItems: 'flex-start' },
  offerWrapRight: { alignItems: 'flex-end' },
  offerCard: { width: 240, borderRadius: 14, overflow: 'hidden', borderWidth: 2, backgroundColor: T.card },
  offerHeader: { paddingHorizontal: 12, paddingVertical: 8 },
  offerLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  offerBody: { padding: 12 },
  offerPrice: { fontSize: 22, fontWeight: '900', color: T.navy },
  offerDetail: { fontSize: 13, color: T.text2, marginTop: 2 },
  offerTotal: { fontWeight: '700', color: T.green },
  offerTime: { fontSize: 10, color: T.text3, marginTop: 4 },
  offerActionsRow: { flexDirection: 'row', gap: 4, marginTop: 8 },
  awaitingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, backgroundColor: `${T.amber}12`, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 },
  awaitingText: { fontSize: 11, fontWeight: '700', color: T.amber, flex: 1 },
  miniUpdateBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: `${T.navy}10`, borderWidth: 1, borderColor: `${T.navy}30` },
  miniUpdateText: { fontSize: 10, fontWeight: '800', color: T.navy },
  actionBtn: { flex: 1, height: 32, borderRadius: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  approveBtn: { backgroundColor: '#16A34A' },
  counterBtn: { backgroundColor: '#D97706' },
  rejectBtn: { backgroundColor: '#DC2626' },
  negotiateBtn: { backgroundColor: `${T.navy}08`, borderWidth: 1, borderColor: T.navy },
  actionBtnText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  negotiateBtnText: { fontSize: 10, fontWeight: '800', color: T.navy },

  inputBar: { flexDirection: 'row', gap: 8, padding: 12, paddingBottom: 16, backgroundColor: T.card, borderTopWidth: 1, borderTopColor: T.hairline, alignItems: 'center' },
  inputBox: { flex: 1, backgroundColor: T.bg, borderRadius: 22, paddingHorizontal: 14, borderWidth: 1, borderColor: T.hairline, minHeight: 44, justifyContent: 'center' },
  input: { fontSize: 14, color: T.text1, maxHeight: 80 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: T.navy, alignItems: 'center', justifyContent: 'center' },
  modalOverlay: { flex: 1, backgroundColor: T.overlay, justifyContent: 'center', alignItems: 'center' },
  modalSheet: { backgroundColor: T.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 32, width: '100%' },
  modalTitle: { fontSize: 20, fontWeight: '800', color: T.text1, marginBottom: 4 },
  modalSub: { fontSize: 13, color: T.text2, marginBottom: 20 },
  dealRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  dealRowBorder: { borderBottomWidth: 1, borderBottomColor: T.hairline },
  dealKey: { fontSize: 14, color: T.text2 },
  dealKeyBold: { fontWeight: '700', color: T.text1 },
  dealVal: { fontSize: 14, fontWeight: '700', color: T.text1 },
  dealValGreen: { color: T.green },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  modalBackBtn: { flex: 1, borderRadius: 12 },
  modalConfirmBtn: { flex: 2, borderRadius: 12 },

  counterBox: { backgroundColor: T.card, borderRadius: 16, padding: 16, width: 320, alignSelf: 'center' },
  counterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: T.hairline },
  counterTitle: { fontSize: 15, fontWeight: '800', color: T.navy },
  inputLabel: { fontSize: 11, fontWeight: '700', color: T.text2, marginBottom: 4 },
  counterInput: { height: 40, backgroundColor: T.bg, borderWidth: 1, borderColor: T.hairline, borderRadius: 8, paddingHorizontal: 10, fontSize: 13, color: T.text1 },
  cancelBtn: { flex: 1, height: 38, borderRadius: 8, borderWidth: 1, borderColor: T.hairline, alignItems: 'center', justifyContent: 'center' },
  cancelBtnText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  submitCounterBtn: { flex: 1.5, height: 38, borderRadius: 8, backgroundColor: '#D97706', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  submitCounterBtnText: { fontSize: 12, fontWeight: '800', color: '#fff' },
});
