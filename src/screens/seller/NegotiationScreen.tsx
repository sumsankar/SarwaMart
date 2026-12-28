import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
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
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { StatusPill } from '../../components/ui/StatusPill';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { NegotiationSkeleton } from '../../components/ui/Skeleton';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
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

interface NormalizedMessage {
  id: string;
  type: 'text' | 'offer' | 'system';
  isMine: boolean;
  text?: string;
  pricePerUnit?: number;
  quantity?: number;
  uom?: string;
  offerStatus?: string;
  createdAt: string;
  raw?: any;
}

export const NegotiationScreen: React.FC = () => {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const t = useT();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { role, selectedItem, selectedRequest, token, apiBaseUrl, showToast, user } = useAppStore();

  const sourceType: 1 | 2 =
    route.params?.sourceType ?? (selectedRequest && !selectedItem ? 2 : 1);
  const sourceId: string = String(
    route.params?.sourceId ||
    selectedItem?.bidId ||
    selectedItem?.id ||
    selectedRequest?.proposalId ||
    selectedRequest?.id ||
    ''
  );
  const uom: string =
    route.params?.unit || selectedItem?.uom || selectedRequest?.uom || 'kg';

  const [threadId, setThreadId] = useState<string>(route.params?.threadId || '');
  const [threadStatus, setThreadStatus] = useState<string>('Negotiating');
  const [openToCounter, setOpenToCounter] = useState<boolean>(
    route.params?.openToCounter !== undefined
      ? Boolean(route.params.openToCounter)
      : selectedRequest?.openToCounter !== undefined
        ? Boolean(selectedRequest.openToCounter)
        : true
  );
  const [messages, setMessages] = useState<NormalizedMessage[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [msg, setMsg] = useState<string>('');
  const [sendingMsg, setSendingMsg] = useState<boolean>(false);

  // Offer / Counter Modal state
  const [offerModalMode, setOfferModalMode] = useState<'counter' | 'newOffer' | null>(null);
  const [targetOfferMessageId, setTargetOfferMessageId] = useState<string | null>(null);
  const [offerPrice, setOfferPrice] = useState<string>(
    String(route.params?.initialPrice || selectedItem?.askingPrice || selectedRequest?.targetPrice || '250')
  );
  const [offerQty, setOfferQty] = useState<string>(
    String(route.params?.initialQuantity || selectedItem?.remainingQuantity || selectedRequest?.remainingQuantity || '100')
  );
  const [offerNote, setOfferNote] = useState<string>('');
  const [submittingOffer, setSubmittingOffer] = useState<boolean>(false);

  // Confirm Accept Modal & HTTP 409 Conflict state
  const [confirmAcceptMsg, setConfirmAcceptMsg] = useState<NormalizedMessage | null>(null);
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [conflictMessage, setConflictMessage] = useState('');
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [downpaymentTimeLeft, setDownpaymentTimeLeft] = useState<number | null>(null);
  const [confirmingContract, setConfirmingContract] = useState<boolean>(false);

  const myUserId = String(user?.id || user?.userId || '').toLowerCase();

  const normalizeMessages = useCallback(
    (rawList: any[]): NormalizedMessage[] => {
      if (!Array.isArray(rawList)) return [];
      return rawList.map((m: any, idx: number) => {
        const msgId = String(m.id || m.messageId || `msg_${idx}`);
        const rawType = String(m.messageType || m.type || 'Text').toLowerCase();
        const senderId = String(m.senderUserId || m.senderId || m.createdBy || '').toLowerCase();
        const senderRole = String(m.senderRole || m.from || '').toLowerCase();

        const isMine = Boolean(
          (Boolean(myUserId) && senderId === myUserId) ||
          (senderRole && senderRole === role)
        );

        const timeLabel = m.createdAt
          ? (() => {
            const d = new Date(m.createdAt);
            return isNaN(d.getTime())
              ? String(m.createdAt)
              : d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
          })()
          : m.time || 'Now';

        if (rawType.includes('system')) {
          return {
            id: msgId,
            type: 'system',
            isMine: false,
            text: m.text || m.message || m.content || 'System update',
            createdAt: timeLabel,
            raw: m,
          };
        }

        if (rawType.includes('offer') || rawType.includes('counter') || m.pricePerUnit !== undefined) {
          const numPrice = Number(
            m.pricePerUnit ??
            (typeof m.price === 'string' ? m.price.replace(/[^0-9.]/g, '') : m.price) ??
            0
          );
          const numQty = Number(
            m.quantity ??
            (typeof m.qty === 'string' ? m.qty.replace(/[^0-9.]/g, '') : m.qty) ??
            0
          );
          return {
            id: msgId,
            type: 'offer',
            isMine,
            pricePerUnit: numPrice,
            quantity: numQty,
            uom: m.uom || uom,
            text: m.note || m.text || undefined,
            offerStatus: String(m.offerStatus || m.status || 'OfferSent'),
            createdAt: timeLabel,
            raw: m,
          };
        }

        return {
          id: msgId,
          type: 'text',
          isMine,
          text: m.text || m.message || m.content || '',
          createdAt: timeLabel,
          raw: m,
        };
      });
    },
    [myUserId, role, uom]
  );

  const loadThreadAndMessages = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        let activeThreadId = threadId;
        if (!activeThreadId && sourceId) {
          const threadRes = await getNegotiationThread(token, apiBaseUrl, sourceType, sourceId);
          activeThreadId = String(threadRes?.id || threadRes?.threadId || '');
          if (activeThreadId) setThreadId(activeThreadId);
          if (threadRes?.status) setThreadStatus(String(threadRes.status));
          if (threadRes?.openToCounter !== undefined) {
            setOpenToCounter(Boolean(threadRes.openToCounter));
          }
        }

        if (activeThreadId) {
          const msgRes = await fetchThreadMessages(token, apiBaseUrl, activeThreadId, 1, 100);
          const rawArr = Array.isArray(msgRes)
            ? msgRes
            : msgRes?.items || msgRes?.messages || msgRes?.data || [];
          setMessages(normalizeMessages(rawArr));
          if (msgRes?.threadStatus || msgRes?.status) {
            setThreadStatus(String(msgRes.threadStatus || msgRes.status));
          }
        }
      } catch (err: any) {
        if (!silent) {
          console.warn('[NegotiationScreen] loadThreadAndMessages note:', err.message);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [threadId, sourceId, sourceType, token, apiBaseUrl, normalizeMessages]
  );

  // Initial load + 8-second polling while focused (§10.2)
  useEffect(() => {
    loadThreadAndMessages(false);
    const interval = setInterval(() => {
      loadThreadAndMessages(true);
    }, 8000);
    return () => clearInterval(interval);
  }, [loadThreadAndMessages]);

  // Identify the latest offer message to enforce strict turn-taking (§10.3)
  const latestOfferId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].type === 'offer') {
        return messages[i].id;
      }
    }
    return null;
  }, [messages]);

  const latestOffer = useMemo(
    () => messages.find(m => m.id === latestOfferId) || null,
    [messages, latestOfferId]
  );

  const isEnterprise = user?.accountType === 'Enterprise' || user?.type === 'Enterprise';
  const currentPriceVal = latestOffer?.pricePerUnit || parseFloat(offerPrice) || 250;
  const currentQtyVal = latestOffer?.quantity || parseFloat(offerQty) || 100;
  const dealMetrics = calculateDealMetrics(currentPriceVal, currentQtyVal, isEnterprise);

  const handleSendText = async () => {
    const clean = msg.trim();
    if (!clean) return;
    setMsg('');
    setSendingMsg(true);

    // Optimistic append
    const tempId = `local_${Date.now()}`;
    setMessages(prev => [
      ...prev,
      { id: tempId, type: 'text', isMine: true, text: clean, createdAt: 'Now' },
    ]);

    try {
      if (threadId) {
        await sendTextMessage(token, apiBaseUrl, threadId, clean);
        await loadThreadAndMessages(true);
      }
    } catch (err: any) {
      showToast(err.message || 'Could not send message.', 'error');
    } finally {
      setSendingMsg(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const handleSubmitOfferOrCounter = async () => {
    const p = parseFloat(offerPrice);
    const q = parseFloat(offerQty);
    if (isNaN(p) || p <= 0) {
      showToast('Enter a valid price greater than ₹0.', 'error');
      return;
    }
    if (isNaN(q) || q <= 0) {
      showToast('Enter a valid quantity greater than 0.', 'error');
      return;
    }

    setSubmittingOffer(true);
    try {
      if (offerModalMode === 'counter' && threadId && targetOfferMessageId) {
        await apiCounterOffer(token, apiBaseUrl, threadId, targetOfferMessageId, {
          pricePerUnit: p,
          quantity: q,
          note: offerNote.trim() || undefined,
        });
      } else if (threadId) {
        await submitFormalOffer(token, apiBaseUrl, threadId, {
          pricePerUnit: p,
          quantity: q,
          note: offerNote.trim() || undefined,
        });
      } else if (sourceType === 1 && sourceId) {
        await counterBid(token, apiBaseUrl, sourceId, {
          pricePerUnit: p,
          quantity: q,
        });
      }

      setMessages(prev => [
        ...prev,
        {
          id: `offer_${Date.now()}`,
          type: 'offer',
          isMine: true,
          pricePerUnit: p,
          quantity: q,
          uom,
          text: offerNote.trim() || undefined,
          offerStatus: 'OfferSent',
          createdAt: 'Now',
        },
      ]);

      setOfferModalMode(null);
      setOfferNote('');
      showToast(`Offer sent: ₹${p}/${uom} for ${q} ${uom}`, 'success');
      loadThreadAndMessages(true);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err: any) {
      showToast(err.message || 'Failed to send offer.', 'error');
    } finally {
      setSubmittingOffer(false);
    }
  };

  const handleAcceptOffer = async (messageId: string, confirmPartial = false) => {
    try {
      let acceptRes: any = null;
      if (threadId) {
        acceptRes = await apiAcceptOffer(
          token,
          apiBaseUrl,
          threadId,
          messageId,
          confirmPartial
        );
        if (acceptRes?.isConflict) {
          setConfirmAcceptMsg(null);
          setConflictMessage(acceptRes.message);
          setActiveMessageId(messageId);
          setShowConflictModal(true);
          return;
        }
      }
      setConfirmAcceptMsg(null);
      setShowConflictModal(false);
      setThreadStatus('Accepted');
      setDownpaymentTimeLeft(DOWNPAYMENT_TIMER_SECONDS);
      showToast('Offer accepted! Buyer has 60 minutes to pay downpayment.', 'success');
      loadThreadAndMessages(true);

      // Per BUYER_JOURNEY_SPEC.md §13: when buyer accepts an offer, go to Downpayment detail
      if (role === 'buyer') {
        const returnedDealId =
          acceptRes?.dealId || acceptRes?.value?.dealId || acceptRes?.id;
        nav.navigate('DownpaymentDetail', {
          dealId: returnedDealId ? String(returnedDealId) : undefined,
        });
      }
    } catch (err: any) {
      const msgText = err?.message || 'Failed to accept offer.';
      showToast(msgText, 'error');
      Alert.alert('Cannot Accept Offer', msgText);
    }
  };

  // Per BUYER_JOURNEY_SPEC.md §13: Reject ends the whole bid/proposal and sets it to Declined
  const handleRejectOffer = (messageId: string) => {
    const entityWord = sourceType === 2 ? 'proposal' : 'bid';
    Alert.alert(
      'Reject Offer?',
      `Reject this offer? This ends the negotiation and your ${entityWord} is closed. To keep negotiating, send a counter instead.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject Offer',
          style: 'destructive',
          onPress: async () => {
            try {
              if (threadId) {
                await apiRejectOffer(token, apiBaseUrl, threadId, messageId);
              }
              setThreadStatus('Declined');
              showToast('Offer rejected. Negotiation closed.', 'info');
              loadThreadAndMessages(true);
            } catch (err: any) {
              const msgText = err?.message || 'Failed to reject offer.';
              showToast(msgText, 'error');
              Alert.alert('Error', msgText);
            }
          },
        },
      ]
    );
  };

  const handleConfirmContract = async () => {
    if (!threadId) return;
    setConfirmingContract(true);
    try {
      await apiConfirmContract(token, apiBaseUrl, threadId);
      setThreadStatus('Confirmed');
      showToast('Transaction contract confirmed!', 'success');
      loadThreadAndMessages(true);
    } catch (err: any) {
      showToast(err.message || 'Could not confirm contract.', 'error');
    } finally {
      setConfirmingContract(false);
    }
  };

  const counterparty =
    route.params?.counterpartyName ||
    (role === 'seller'
      ? (typeof selectedRequest?.buyer === 'object' && selectedRequest?.buyer !== null
          ? String(
              (selectedRequest.buyer as any).displayName ||
                (selectedRequest.buyer as any).name ||
                'Verified Buyer'
            )
          : String(selectedRequest?.buyer || 'Verified Buyer'))
      : 'Verified Seller');
  const itemTitle =
    route.params?.itemTitle ||
    (selectedItem
      ? `${selectedItem.name} · ${selectedItem.qty || ''}`
      : selectedRequest
        ? `${selectedRequest.product} · ${selectedRequest.qty || ''}`
        : 'Negotiation Thread');

  const isThreadAccepted = /accept/i.test(threadStatus);
  const sellerCounterBlocked =
    role === 'seller' && sourceType === 2 && openToCounter === false;
  const { effectiveBottomInset, keyboardHeight, onContainerLayout } = useKeyboardInset();

  return (
    <View style={styles.container} onLayout={onContainerLayout}>
      <AppBar />

      {/* Curved Royal Marine Navy Deal Header + Pinned Context */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.dealCrest}
      >
        <View style={styles.crestTopRow}>
          <TouchableOpacity
            onPress={() => nav.goBack()}
            style={styles.backGlassBtn}
            activeOpacity={0.8}
          >
            <Icon name="chevronL" size={18} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.crestEyebrow}>
              {t(sourceType === 2 ? 'PROPOSAL NEGOTIATION' : 'BID NEGOTIATION')}
            </Text>
            <Text style={styles.crestTitle} numberOfLines={1}>
              {counterparty}
            </Text>
          </View>
          <StatusPill status={threadStatus} role={role} />
        </View>

        {/* Embedded Pinned Deal Context Card */}
        <View style={styles.pinnedCard}>
          <View style={styles.pinnedInfo}>
            <Text style={styles.pinnedTitle} numberOfLines={1}>
              {itemTitle}
            </Text>
            <Text style={styles.pinnedSub} numberOfLines={1}>
              ₹{currentPriceVal.toLocaleString('en-IN')}/{uom} · {currentQtyVal} {uom} (₹
              {(currentPriceVal * currentQtyVal).toLocaleString('en-IN')})
            </Text>
          </View>
          {!isThreadAccepted ? (
            sellerCounterBlocked ? (
              <View style={[styles.newOfferBtn, { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
                <Icon name="lock" size={12} color="#FFFFFF" />
                <Text style={styles.newOfferBtnText}>{t('Locked')}</Text>
              </View>
            ) : (
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.newOfferWrap}
                onPress={() => {
                  setTargetOfferMessageId(latestOfferId);
                  setOfferModalMode('newOffer');
                }}
              >
                <LinearGradient
                  colors={['#FFA000', '#E58E00']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.newOfferBtn}
                >
                  <Icon name="repeat" size={13} color="#FFFFFF" />
                  <Text style={styles.newOfferBtnText}>{t('Send Offer')}</Text>
                </LinearGradient>
              </TouchableOpacity>
            )
          ) : (
            <TouchableOpacity
              style={[styles.newOfferBtn, { backgroundColor: T.green }]}
              disabled={confirmingContract}
              onPress={handleConfirmContract}
              activeOpacity={0.85}
            >
              <Icon name="checkCircle" size={13} color="#FFFFFF" />
              <Text style={styles.newOfferBtnText}>
                {t(confirmingContract ? 'Confirming…' : 'Confirm Contract')}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </LinearGradient>

      {/* 60-Minute Downpayment Timer Banner when Accepted (§8 / Q1) */}
      {(downpaymentTimeLeft !== null || isThreadAccepted) && (
        <View style={styles.timerBanner}>
          <Icon name="clock" size={15} color="#fff" />
          <Text style={styles.timerText}>
            60-Min Downpayment Window · Buyer settles{' '}
            <Text style={styles.timerBold}>
              ₹{dealMetrics.downpaymentRequired.toLocaleString('en-IN')}
            </Text>
          </Text>
          <CountdownTimer seedSeconds={downpaymentTimeLeft ?? 3600} compact />
        </View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, paddingBottom: effectiveBottomInset }}
      >
        {loading && messages.length === 0 ? (
          <NegotiationSkeleton />
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.thread}
            contentContainerStyle={styles.threadContent}
          >
            {messages.length === 0 ? (
              <View style={styles.systemWrap}>
                <Text style={styles.systemText}>
                  No messages yet. Send a message or formal offer below.
                </Text>
              </View>
            ) : (
              messages.map(m => {
                if (m.type === 'system') {
                  return (
                    <View key={m.id} style={styles.systemWrap}>
                      <Text style={styles.systemText}>{m.text}</Text>
                    </View>
                  );
                }

                if (m.type === 'text') {
                  return (
                    <View
                      key={m.id}
                      style={[styles.bubbleWrap, m.isMine && styles.bubbleWrapRight]}
                    >
                      <View
                        style={[
                          styles.bubble,
                          m.isMine ? styles.bubbleMine : styles.bubbleOther,
                        ]}
                      >
                        <Text
                          style={[
                            styles.bubbleText,
                            m.isMine && styles.bubbleTextMine,
                          ]}
                        >
                          {m.text}
                        </Text>
                        <Text
                          style={[
                            styles.bubbleTime,
                            m.isMine && styles.bubbleTimeMine,
                          ]}
                        >
                          {m.createdAt}
                        </Text>
                      </View>
                    </View>
                  );
                }

                // Offer / CounterOffer Card
                const isLatestOffer = m.id === latestOfferId;
                const offerCleanSt = String(m.offerStatus || 'OfferSent')
                  .toLowerCase()
                  .replace(/[\s_-]/g, '');
                const isOfferActive =
                  offerCleanSt === 'offersent' ||
                  offerCleanSt === 'pending' ||
                  offerCleanSt === 'countered';
                const canRespondToOffer =
                  isLatestOffer && isOfferActive && !m.isMine && !isThreadAccepted;

                const totalVal = (m.pricePerUnit || 0) * (m.quantity || 0);

                return (
                  <View
                    key={m.id}
                    style={[styles.offerWrap, m.isMine && styles.offerWrapRight]}
                  >
                    <View
                      style={[
                        styles.offerCard,
                        { borderColor: m.isMine ? T.navy : T.amber },
                      ]}
                    >
                      <View
                        style={[
                          styles.offerHeader,
                          {
                            backgroundColor: m.isMine
                              ? T.navy
                              : `${T.amber}18`,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.offerLabel,
                            {
                              color: m.isMine
                                ? 'rgba(255,255,255,0.85)'
                                : T.amber,
                            },
                          ]}
                        >
                          {m.isMine
                            ? 'YOUR OFFER'
                            : `${role === 'seller' ? 'BUYER' : 'SELLER'} OFFER`}
                        </Text>
                        <StatusPill status={m.offerStatus || 'OfferSent'} role={role} />
                      </View>

                      <View style={styles.offerBody}>
                        <Text style={styles.offerPrice}>
                          ₹{(m.pricePerUnit || 0).toLocaleString('en-IN')}/{m.uom || uom}
                        </Text>
                        <Text style={styles.offerDetail}>
                          {m.quantity} {m.uom || uom} · Total:{' '}
                          <Text style={styles.offerTotal}>
                            ₹{totalVal.toLocaleString('en-IN')}
                          </Text>
                        </Text>
                        {m.text ? (
                          <Text style={styles.offerNote}>“{m.text}”</Text>
                        ) : null}
                        <Text style={styles.offerTime}>{m.createdAt}</Text>

                        {/* §10.3 Turn-taking enforcement */}
                        {isLatestOffer && m.isMine && isOfferActive && !isThreadAccepted && (
                          <View style={styles.awaitingRow}>
                            <Icon name="clock" size={12} color={T.amber} />
                            <Text style={styles.awaitingText}>
                              Waiting for counterparty’s response
                            </Text>
                          </View>
                        )}

                        {canRespondToOffer && (
                          <View style={styles.offerActionsRow}>
                            <TouchableOpacity
                              style={[styles.actionBtn, styles.approveBtn]}
                              onPress={() => setConfirmAcceptMsg(m)}
                            >
                              <Icon name="check" size={14} color="#fff" />
                              <Text style={styles.actionBtnText}>Accept</Text>
                            </TouchableOpacity>
                            {!sellerCounterBlocked && (
                              <TouchableOpacity
                                style={[styles.actionBtn, styles.counterBtn]}
                                onPress={() => {
                                  setTargetOfferMessageId(m.id);
                                  setOfferPrice(String(m.pricePerUnit || ''));
                                  setOfferQty(String(m.quantity || ''));
                                  setOfferModalMode('counter');
                                }}
                              >
                                <Icon name="repeat" size={14} color="#fff" />
                                <Text style={styles.actionBtnText}>Counter</Text>
                              </TouchableOpacity>
                            )}
                            <TouchableOpacity
                              style={[styles.actionBtn, styles.rejectBtn]}
                              onPress={() => handleRejectOffer(m.id)}
                            >
                              <Icon name="x" size={14} color="#fff" />
                              <Text style={styles.actionBtnText}>Reject</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        )}

        {/* Bottom Text Composer */}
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
          <TouchableOpacity
            style={styles.sendBtn}
            disabled={sendingMsg}
            onPress={handleSendText}
          >
            <Icon name="send" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Send / Counter Offer Modal */}
      <Modal
        visible={Boolean(offerModalMode)}
        transparent
        animationType="fade"
        onRequestClose={() => setOfferModalMode(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.modalOverlay,
            Platform.OS === 'android' && keyboardHeight > 0
              ? { paddingBottom: keyboardHeight }
              : null,
          ]}
        >
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={() => setOfferModalMode(null)}
            />
            <View style={styles.counterBox}>
              <View style={styles.counterHeader}>
                <Text style={styles.counterTitle}>
                  {offerModalMode === 'counter' ? 'Submit Counter-Offer' : 'Send Formal Offer'}
                </Text>
                <TouchableOpacity onPress={() => setOfferModalMode(null)}>
                  <Icon name="x" size={18} color={T.text2} />
                </TouchableOpacity>
              </View>
              <View style={{ gap: 10, marginVertical: 12 }}>
                <View>
                  <Text style={styles.inputLabel}>Price per {uom} (₹) *</Text>
                  <TextInput
                    style={styles.counterInput}
                    keyboardType="decimal-pad"
                    placeholder="e.g. 245"
                    value={offerPrice}
                    onChangeText={setOfferPrice}
                  />
                </View>
                <View>
                  <Text style={styles.inputLabel}>Quantity ({uom}) *</Text>
                  <TextInput
                    style={styles.counterInput}
                    keyboardType="decimal-pad"
                    placeholder="e.g. 200"
                    value={offerQty}
                    onChangeText={setOfferQty}
                  />
                </View>
                <View>
                  <Text style={styles.inputLabel}>Note (Optional)</Text>
                  <TextInput
                    style={styles.counterInput}
                    placeholder="Add delivery or packing note…"
                    value={offerNote}
                    onChangeText={setOfferNote}
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <TouchableOpacity
                  onPress={() => setOfferModalMode(null)}
                  style={styles.cancelBtn}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSubmitOfferOrCounter}
                  disabled={submittingOffer}
                  style={styles.submitCounterBtn}
                >
                  <Icon name="repeat" size={14} color="#fff" />
                  <Text style={styles.submitCounterBtnText}>
                    {submittingOffer ? 'Sending…' : 'Send Offer'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Accept Offer Confirmation Sheet */}
      <Modal
        visible={Boolean(confirmAcceptMsg)}
        transparent
        animationType="slide"
        onRequestClose={() => setConfirmAcceptMsg(null)}
      >
        <View style={styles.modalOverlayBottom}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Accept Offer & Confirm Deal</Text>
            <Text style={styles.modalSub}>
              Financial & 60-minute buyer downpayment summary
            </Text>
            {[
              ['Quantity', `${confirmAcceptMsg?.quantity || currentQtyVal} ${uom}`],
              ['Unit Price', `₹${confirmAcceptMsg?.pricePerUnit || currentPriceVal}/${uom}`],
              ['Subtotal', `₹${dealMetrics.subtotal.toLocaleString('en-IN')}`],
              ['Platform Fee (2.5%)', `₹${dealMetrics.serviceCharge.toLocaleString('en-IN')}`],
              [
                `Buyer Downpayment (${dealMetrics.downpaymentPercent}%)`,
                `₹${dealMetrics.downpaymentRequired.toLocaleString('en-IN')} (due in 60m)`,
              ],
            ].map(([k, v], i) => (
              <View key={k} style={[styles.dealRow, i < 4 && styles.dealRowBorder]}>
                <Text style={styles.dealKey}>{k}</Text>
                <Text style={styles.dealVal}>{v}</Text>
              </View>
            ))}
            <View style={styles.modalActions}>
              <Button
                label="Back"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => setConfirmAcceptMsg(null)}
              />
              <Button
                label="Accept Offer"
                style={{ flex: 1.5 }}
                onPress={() =>
                  confirmAcceptMsg && handleAcceptOffer(confirmAcceptMsg.id, false)
                }
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* HTTP 409 Conflict Stock Availability Modal */}
      <Modal
        visible={showConflictModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowConflictModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.counterBox}>
            <View style={styles.counterHeader}>
              <Text style={[styles.counterTitle, { color: T.danger }]}>
                Partial Stock Confirmation (409)
              </Text>
              <TouchableOpacity onPress={() => setShowConflictModal(false)}>
                <Icon name="x" size={18} color={T.text2} />
              </TouchableOpacity>
            </View>
            <View style={{ marginVertical: 12, gap: 8 }}>
              <Text style={{ fontSize: 13, color: T.text1, lineHeight: 18 }}>
                {conflictMessage}
              </Text>
              <Text style={{ fontSize: 11, color: T.text3 }}>
                Would you like to accept the remaining available quantity for this deal?
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setShowConflictModal(false)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => activeMessageId && handleAcceptOffer(activeMessageId, true)}
                style={[styles.submitCounterBtn, { backgroundColor: T.green }]}
              >
                <Icon name="checkCircle" size={14} color="#fff" />
                <Text style={styles.submitCounterBtnText}>Accept Partial Qty</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  dealCrest: {
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 10,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  crestTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  crestEyebrow: { fontSize: 9.5, fontWeight: '900', color: '#FCD34D', letterSpacing: 0.9 },
  crestTitle: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
  pinnedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  pinnedInfo: { flex: 1, gap: 2 },
  pinnedTitle: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  pinnedSub: { fontSize: 11.5, color: 'rgba(255,255,255,0.86)', fontWeight: '600' },
  newOfferWrap: { borderRadius: 10, overflow: 'hidden' },
  newOfferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8.5,
    borderRadius: 10,
  },
  newOfferBtnText: { fontSize: 11.5, fontWeight: '900', color: '#FFFFFF' },

  timerBanner: {
    backgroundColor: T.amber,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  timerText: { flex: 1, fontSize: 11, color: '#fff', fontWeight: '700' },
  timerBold: { fontWeight: '900', color: '#fff' },

  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  thread: { flex: 1 },
  threadContent: { padding: 16, gap: 10, paddingBottom: 16 },
  systemWrap: {
    alignSelf: 'center',
    backgroundColor: `${T.navy}08`,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 5,
  },
  systemText: { fontSize: 11, color: T.text3, textAlign: 'center', fontWeight: '600' },
  bubbleWrap: { alignItems: 'flex-start' },
  bubbleWrapRight: { alignItems: 'flex-end' },
  bubble: { maxWidth: '78%', padding: 12, borderRadius: 14 },
  bubbleMine: { backgroundColor: T.navy, borderBottomRightRadius: 4 },
  bubbleOther: {
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    borderBottomLeftRadius: 4,
  },
  bubbleText: { fontSize: 14, lineHeight: 20, color: T.text1 },
  bubbleTextMine: { color: '#fff' },
  bubbleTime: { fontSize: 10, color: T.text3, marginTop: 4, textAlign: 'right' },
  bubbleTimeMine: { color: 'rgba(255,255,255,0.65)' },

  offerWrap: { alignItems: 'flex-start' },
  offerWrapRight: { alignItems: 'flex-end' },
  offerCard: {
    width: 265,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    backgroundColor: T.card,
  },
  offerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  offerLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  offerBody: { padding: 12, gap: 3 },
  offerPrice: { fontSize: 20, fontWeight: '900', color: T.navy },
  offerDetail: { fontSize: 12, color: T.text2, fontWeight: '600' },
  offerTotal: { fontWeight: '800', color: T.green },
  offerNote: { fontSize: 12, fontStyle: 'italic', color: T.text2, marginTop: 2 },
  offerTime: { fontSize: 10, color: T.text3, marginTop: 2 },
  offerActionsRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  awaitingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: `${T.amber}12`,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
  },
  awaitingText: { fontSize: 11, fontWeight: '700', color: T.amber, flex: 1 },
  actionBtn: {
    flex: 1,
    height: 34,
    borderRadius: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  approveBtn: { backgroundColor: '#16A34A' },
  counterBtn: { backgroundColor: '#D97706' },
  rejectBtn: { backgroundColor: '#DC2626' },
  actionBtnText: { fontSize: 11, fontWeight: '800', color: '#fff' },

  inputBar: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    paddingBottom: 16,
    backgroundColor: T.card,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
    alignItems: 'center',
  },
  inputBox: {
    flex: 1,
    backgroundColor: T.bg,
    borderRadius: 22,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: T.hairline,
    minHeight: 44,
    justifyContent: 'center',
  },
  input: { fontSize: 14, color: T.text1, maxHeight: 80 },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: T.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 29, 55, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalOverlayBottom: {
    flex: 1,
    backgroundColor: 'rgba(10, 29, 55, 0.52)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    paddingBottom: 30,
    width: '100%',
  },
  modalTitle: { fontSize: 18, fontWeight: '900', color: T.text1, marginBottom: 4 },
  modalSub: { fontSize: 12, color: T.text2, marginBottom: 16 },
  dealRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  dealRowBorder: { borderBottomWidth: 1, borderBottomColor: T.hairline },
  dealKey: { fontSize: 13, color: T.text2, fontWeight: '600' },
  dealVal: { fontSize: 13, fontWeight: '800', color: T.text1 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 18 },

  counterBox: {
    backgroundColor: T.card,
    borderRadius: 16,
    padding: 16,
    width: '100%',
    maxWidth: 340,
  },
  counterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  counterTitle: { fontSize: 15, fontWeight: '800', color: T.navy },
  inputLabel: { fontSize: 11, fontWeight: '700', color: T.text2, marginBottom: 4 },
  counterInput: {
    height: 42,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
    color: T.text1,
  },
  cancelBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  submitCounterBtn: {
    flex: 1.5,
    height: 40,
    borderRadius: 8,
    backgroundColor: T.amber,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  submitCounterBtnText: { fontSize: 12, fontWeight: '800', color: '#fff' },
});
