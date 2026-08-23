import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, Platform, ActivityIndicator, Modal, TextInput, KeyboardAvoidingView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { Icon } from '../../components/ui/Icon';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { StatusPill } from '../../components/ui/StatusPill';
import { SegTabs } from '../../components/ui/SegTabs';
import { T } from '../../constants/tokens';
import { bidsForItem, ItemBid } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';
import { counterOffer as apiCounterOffer, counterBid, sendTextMessage, rejectOffer as apiRejectOffer, acceptOffer as apiAcceptOffer, getBidsForListing, getBidHistory, getThreadMessages, getNegotiationThread, acceptBidApi, declineBidApi, getBidActionPermissions } from '../../services/negotiationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const getApiUrl = (endpoint: string, base: string) => {
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  let resolvedBase = cleanBase;
  if (Platform.OS === 'android') {
    if (resolvedBase.includes('localhost')) {
      resolvedBase = resolvedBase.replace('localhost', '10.0.2.2');
    } else if (resolvedBase.includes('127.0.0.1')) {
      resolvedBase = resolvedBase.replace('127.0.0.1', '10.0.2.2');
    }
  }
  return `${resolvedBase}${cleanEndpoint}`;
};

const formatUom = (uomStr?: string): string => {
  if (!uomStr) return 'kg';
  let s = String(uomStr).trim();
  s = s.replace(/kilograms?\s*\((?:kg|kgs)\)/gi, 'kg');
  s = s.replace(/kilograms?/gi, 'kg');
  s = s.replace(/\((?:kg|kgs)\)/gi, 'kg');
  s = s.replace(/^\(|\)$/g, '').trim();
  if (s.toLowerCase() === 'kg' || s.toLowerCase() === 'kgs') return 'kg';
  if (s.toLowerCase() === 'tonnes' || s.toLowerCase() === 'tons' || s.toLowerCase() === 'tonne' || s.toLowerCase() === 'ton') return 'ton';
  if (s.toLowerCase() === 'quintals' || s.toLowerCase() === 'quintal') return 'quintal';
  return s || 'kg';
};

const formatUomLong = (uomStr?: string): string => {
  if (!uomStr) return 'Kilograms (kg)';
  const u = String(uomStr).toLowerCase().trim();
  if (u.includes('kg') || u.includes('kilo')) return 'Kilograms (kg)';
  if (u.includes('ton') || u.includes('mt')) return 'Metric Tons (MT)';
  if (u.includes('quintal') || u.includes('qtl')) return 'Quintals (qtl)';
  if (u.includes('box') || u.includes('crate')) return 'Boxes / Crates';
  if (u.includes('piece') || u.includes('pc')) return 'Pieces (pcs)';
  return uomStr;
};

const getItemImageUri = (item: any): string | null => {
  if (!item) return null;

  if (typeof item.imageUrl === 'string' && item.imageUrl) return item.imageUrl;
  if (typeof item.defaultImageThumbnailUrl === 'string' && item.defaultImageThumbnailUrl) return item.defaultImageThumbnailUrl;
  if (typeof item.thumbnailUrl === 'string' && item.thumbnailUrl) return item.thumbnailUrl;
  if (typeof item.defaultImageUrl === 'string' && item.defaultImageUrl) return item.defaultImageUrl;
  if (typeof item.coverImageUrl === 'string' && item.coverImageUrl) return item.coverImageUrl;
  if (typeof item.primaryImageUrl === 'string' && item.primaryImageUrl) return item.primaryImageUrl;

  if (typeof item.img === 'string' && item.img) {
    if (item.img.startsWith('http') || item.img.startsWith('data:') || item.img.includes('/images/') || item.img.includes('.jpg') || item.img.includes('.png')) {
      return item.img;
    }
  }

  if (Array.isArray(item.images) && item.images.length > 0) {
    const coverObj = item.images.find((img: any) => img && (img.isCover || img.isDefault || img.isPrimary));
    const targetObj = coverObj || item.images[0];

    if (typeof targetObj === 'string') {
      return targetObj.startsWith('data:') || targetObj.startsWith('http') || targetObj.includes('/images/')
        ? targetObj
        : `data:image/jpeg;base64,${targetObj}`;
    }

    if (targetObj && typeof targetObj === 'object') {
      const url = targetObj.imageUrl || targetObj.url || targetObj.thumbnailUrl || targetObj.defaultImageUrl || targetObj.imagePath;
      if (url && typeof url === 'string') return url;

      const base64 = targetObj.base64Data || targetObj.base64 || targetObj.data;
      if (base64 && typeof base64 === 'string') {
        return base64.startsWith('data:') ? base64 : `data:image/jpeg;base64,${base64}`;
      }
    }
  }

  return null;
};

const productIcon = (nameStr?: string) => {
  const n = String(nameStr || '').toLowerCase();
  if (n.includes('prawn') || n.includes('shrimp') || n.includes('vannamei')) return '🦐';
  if (n.includes('crab')) return '🦀';
  if (n.includes('lobster')) return '🦞';
  if (n.includes('squid')) return '🦑';
  return '🐟';
};

const NEGOTIATION_STATUS_MAP: Record<string, ItemBid['status']> = {
  pending: 'pending', open: 'pending', new: 'pending',
  negotiating: 'negotiating', inprogress: 'negotiating', 'in-progress': 'negotiating', active: 'negotiating',
  countered: 'countered', counteroffer: 'countered', counter: 'countered',
  sellercountered: 'seller_countered', sellercounter: 'seller_countered', seller_countered: 'seller_countered',
  buyercountered: 'buyer_countered', buyercounter: 'buyer_countered', buyer_countered: 'buyer_countered',
  accepted: 'accepted', approved: 'accepted', won: 'accepted',
  declined: 'declined', rejected: 'declined', closed: 'declined', expired: 'declined',
};

const extractNegotiationList = (payload: any): any[] => {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (typeof payload === 'object') {
    if (Array.isArray(payload.items)) return payload.items;
    if (Array.isArray(payload.data)) return payload.data;
    if (Array.isArray(payload.negotiations)) return payload.negotiations;
    if (Array.isArray(payload.bids)) return payload.bids;
    if (Array.isArray(payload.content)) return payload.content;
    if (payload.id || payload.listingId || payload.pricePerUnit || payload.status) {
      return [payload];
    }
  }
  return [];
};

const shortId = (uuid: any, idx: number): string => {
  const s = String(uuid || '');
  return s.length >= 6 ? s.slice(0, 6).toUpperCase() : String(idx + 1001);
};

const safeParseNumber = (val: any): number => {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.]/g, '');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
};

const mapNegotiationToBid = (raw: any, idx: number, item: any): ItemBid => {
  if (!raw) return null as any;

  const uom = formatUom(raw.uom || raw.unit || raw.unitOfMeasure || item?.uom || 'kg');

  // Check nested counter offer DTO
  const nestedCounter = raw.latestCounterOffer || raw.counterOffer || raw.counter || raw.latestOffer || {};

  // Status mapping
  const rawStatus = String(raw.status || raw.negotiationStatus || raw.bidStatus || 'pending').toLowerCase().replace(/\s+/g, '');
  const mappedStatus = NEGOTIATION_STATUS_MAP[rawStatus] || (rawStatus.includes('counter') ? 'countered' : 'pending');
  const buyer = raw.buyer || raw.buyerInfo || {};

  // Extract Counter Price
  const rawCounterPriceVal = 
    raw.counterPricePerUnit ?? 
    raw.counter_price_per_unit ?? 
    raw.counterPriceNum ?? 
    raw.counterPrice ?? 
    raw.counterPriceUnit ?? 
    raw.sellerCounterPricePerUnit ?? 
    raw.buyerCounterPricePerUnit ?? 
    raw.lastCounterPrice ??
    raw.lastCounterPricePerUnit ??
    nestedCounter.counterPricePerUnit ?? 
    nestedCounter.counter_price_per_unit ??
    nestedCounter.pricePerUnit ?? 
    nestedCounter.price_per_unit ??
    nestedCounter.counterPrice ??
    nestedCounter.price ?? 
    undefined;

  // Extract Counter Quantity
  const rawCounterQtyVal =
    raw.counterQuantity ?? 
    raw.counter_quantity ?? 
    raw.counterQtyNum ?? 
    raw.counterQty ?? 
    raw.counterQuantityRequested ?? 
    raw.sellerCounterQuantity ?? 
    raw.buyerCounterQuantity ?? 
    raw.lastCounterQuantity ??
    raw.lastCounterQty ??
    nestedCounter.counterQuantity ?? 
    nestedCounter.counter_quantity ??
    nestedCounter.quantityRequested ?? 
    nestedCounter.quantity_requested ??
    nestedCounter.quantity ?? 
    nestedCounter.qty ?? 
    undefined;

  let counterPriceNum = safeParseNumber(rawCounterPriceVal);
  let counterQtyNum = safeParseNumber(rawCounterQtyVal);

  // Extract Original Bid Price
  const rawPriceVal = 
    raw.originalPricePerUnit ?? 
    raw.initialPricePerUnit ?? 
    raw.pricePerUnit ?? 
    raw.price_per_unit ?? 
    raw.bidPricePerUnit ?? 
    raw.price ?? 
    raw.bidPrice ?? 
    raw.offerPrice ?? 
    raw.amount ?? 
    undefined;

  let priceNum = safeParseNumber(rawPriceVal);

  // Extract Original Bid Quantity
  const rawQtyVal =
    raw.originalQuantity ?? 
    raw.initialQuantity ?? 
    raw.quantityRequested ?? 
    raw.quantity_requested ?? 
    raw.quantity ?? 
    raw.qty ?? 
    raw.bidQuantity ?? 
    raw.offerQuantity ?? 
    undefined;

  let qtyNum = safeParseNumber(rawQtyVal);

  // Array history fallback for counter offer details
  const historyList = Array.isArray(raw.history) ? raw.history : Array.isArray(raw.messages) ? raw.messages : Array.isArray(raw.offers) ? raw.offers : [];
  if (historyList.length > 0) {
    const counterMsg = [...historyList].reverse().find((m: any) => {
      const typeStr = String(m.type || m.actionType || m.messageType || '').toLowerCase();
      const p = safeParseNumber(m.counterPricePerUnit ?? m.pricePerUnit ?? m.priceNum ?? m.price ?? 0);
      return (typeStr.includes('counter') || p > 0);
    });
    if (counterMsg) {
      if (!counterPriceNum) {
        counterPriceNum = safeParseNumber(counterMsg.counterPricePerUnit ?? counterMsg.pricePerUnit ?? counterMsg.priceNum ?? counterMsg.price ?? 0);
      }
      if (!counterQtyNum) {
        counterQtyNum = safeParseNumber(counterMsg.counterQuantity ?? counterMsg.quantityRequested ?? counterMsg.quantity ?? counterMsg.qty ?? 0);
      }
    }
  }

  // Handle case where originalPricePerUnit holds initial bid and pricePerUnit holds current counter price
  if (raw.originalPricePerUnit && raw.pricePerUnit && safeParseNumber(raw.originalPricePerUnit) !== safeParseNumber(raw.pricePerUnit)) {
    if (!counterPriceNum || counterPriceNum === priceNum) {
      counterPriceNum = safeParseNumber(raw.pricePerUnit);
      priceNum = safeParseNumber(raw.originalPricePerUnit);
    }
  }

  const totalAmountNum = safeParseNumber(raw.totalAmount ?? raw.total) || (priceNum * qtyNum);
  const counterTotalNum = safeParseNumber(raw.counterTotalAmount) || (counterPriceNum > 0 && counterQtyNum > 0 ? counterPriceNum * counterQtyNum : (counterPriceNum > 0 ? counterPriceNum * (qtyNum || 1) : 0));

  const hasCounter = mappedStatus.includes('counter') || counterPriceNum > 0 || counterQtyNum > 0 || !!rawCounterPriceVal || !!rawCounterQtyVal;

  const priceDisplay = raw.priceDisplay 
    ? formatUom(raw.priceDisplay) 
    : (priceNum > 0 ? `₹${priceNum.toLocaleString('en-IN')}/${uom}` : (rawPriceVal ? String(rawPriceVal) : '₹0/kg'));

  const qtyDisplay = raw.qtyDisplay 
    ? formatUom(raw.qtyDisplay) 
    : (qtyNum > 0 ? `${qtyNum.toLocaleString('en-IN')} ${uom}` : (rawQtyVal ? String(rawQtyVal) : '0 kg'));

  const totalAmountDisplay = raw.totalAmountDisplay || `₹${totalAmountNum.toLocaleString('en-IN')}`;

  const counterPriceDisplay = raw.counterPriceDisplay || (counterPriceNum > 0 ? `₹${counterPriceNum.toLocaleString('en-IN')}/${uom}` : (rawCounterPriceVal ? String(rawCounterPriceVal) : undefined));
  const counterQtyDisplay = raw.counterQtyDisplay || (counterQtyNum > 0 ? `${counterQtyNum.toLocaleString('en-IN')} ${uom}` : (rawCounterQtyVal ? String(rawCounterQtyVal) : undefined));
  const counterTotalDisplay = raw.counterTotalDisplay || (counterTotalNum > 0 ? `₹${counterTotalNum.toLocaleString('en-IN')}` : undefined);

  const rawBidId = 
    raw.bidId ?? 
    raw.bidCode ?? 
    raw.bidNo ?? 
    raw.bidNumber ?? 
    raw.id ?? 
    raw.negotiationId ?? 
    raw.uuid ?? 
    undefined;

  const rawAnonymizedBuyer = 
    raw.anonymizedBuyer ?? 
    raw.anonymizedBuyerName ?? 
    raw.buyerAnonymized ?? 
    raw.buyerAnonymizedName ?? 
    buyer.anonymizedBuyer ?? 
    buyer.anonymizedName ?? 
    buyer.anonymizedCode ?? 
    raw.buyerCode ?? 
    undefined;

  const bidIdVal = rawBidId !== undefined && rawBidId !== null ? String(rawBidId) : '';
  const anonymizedBuyerVal = rawAnonymizedBuyer !== undefined && rawAnonymizedBuyer !== null ? String(rawAnonymizedBuyer) : '';

  const buyerNameVal = 
    anonymizedBuyerVal || 
    raw.buyerName || 
    buyer.name || 
    raw.buyerCompanyName || 
    (raw.buyerId ? `Buyer #${raw.buyerId}` : `Buyer #${idx + 1001}`);

  const rawRealId = raw.id ?? raw.bidId ?? raw.negotiationId ?? raw.uuid;
  const rawThreadId = raw.threadId || raw.thread_id || raw.negotiationThreadId || raw.negotiation_thread_id;
  const msgCount = Number(raw.negotiationMessagesCount ?? raw.negotiation_messages_count ?? raw.messageCount ?? raw.messagesCount ?? raw.exchanges ?? raw.threadCount ?? (hasCounter ? 1 : 0));

  return {
    id: idx + 1,
    realId: rawRealId ? String(rawRealId) : undefined,
    threadId: rawThreadId ? String(rawThreadId) : (rawRealId ? String(rawRealId) : undefined),
    bidId: bidIdVal || undefined,
    raw,
    negotiationMessagesCount: msgCount,
    exchanges: msgCount,
    itemId: Number(item?.id) || 0,
    buyerName: buyerNameVal,
    anonymizedBuyer: anonymizedBuyerVal || undefined,
    buyerRegion: raw.buyerRegion || buyer.region || raw.region || 'India',
    buyerRating: Number(raw.buyerRating ?? buyer.rating ?? 4.5),
    buyerDeals: Number(raw.buyerDeals ?? buyer.deals ?? 0),
    buyerVerified: !!(raw.buyerVerified ?? buyer.verified),
    price: priceDisplay,
    priceNum,
    qty: qtyDisplay,
    totalAmount: totalAmountDisplay,
    totalAmountNum,
    note: raw.note || raw.message || raw.comment || '',
    time: raw.time || raw.placedAt || raw.createdAt || '',
    status: mappedStatus,
    counterPrice: counterPriceDisplay,
    counterPriceNum: counterPriceNum || undefined,
    counterQty: counterQtyDisplay,
    counterQtyNum: counterQtyNum || undefined,
    counterTotal: counterTotalDisplay,
    counterBy: raw.counterBy || nestedCounter.senderRole || (rawStatus.includes('seller') ? 'Seller' : 'Buyer'),
    counterNote: raw.counterNote || raw.counterMessage || raw.counterComment || nestedCounter.note || undefined,
  };
};

const STATUS_COLOR: Record<ItemBid['status'], { bg: string; fg: string; label: string }> = {
  pending:          { bg: '#FFF3E0', fg: '#BA7517', label: 'Pending' },
  negotiating:      { bg: '#E8F0FE', fg: '#1B5E9C', label: 'Negotiating' },
  countered:        { bg: '#E8F0FE', fg: '#1B5E9C', label: 'Countered' },
  seller_countered: { bg: `${T.amber}15`, fg: T.amber, label: 'Awaiting Buyer' },
  buyer_countered:  { bg: `${T.navy}15`, fg: T.navy, label: 'Buyer Countered' },
  accepted:         { bg: '#E6F4EC', fg: '#2D7A35', label: 'Accepted' },
  declined:         { bg: '#FDECEA', fg: '#A32D2D', label: 'Declined' },
};

export const ItemDetailSellerScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const { selectedItem, token, apiBaseUrl, setSelectedItem, showToast } = useAppStore();
  const [detailedItem, setDetailedItem] = useState<any>(selectedItem);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [apiBids, setApiBids] = useState<ItemBid[] | null>(null);
  const [loadingBids, setLoadingBids] = useState(false);
  // Popup Modal State for Bid Messages
  const [selectedBidForModal, setSelectedBidForModal] = useState<any>(null);
  const [showBidModal, setShowBidModal] = useState(false);
  const [modalMessages, setModalMessages] = useState<any[]>([]);
  const [modalReply, setModalReply] = useState('');
  const [latestSenderSide, setLatestSenderSide] = useState<string | null>(null);

  const openBidMessagesModal = async (bid: any) => {
    if (!bid) return;
    const buyerName = bid.buyerName || 'Buyer Offer';
    const price = bid.price || '₹0';
    const qty = bid.qty || '0 kg';
    const totalAmount = bid.totalAmount || bid.total || `₹${((bid.priceNum || 0) * 100).toLocaleString('en-IN')}`;
    const status = bid.status || 'pending';
    const time = bid.time || 'Today, 10:15 AM';
    const note = bid.note;
    const exchanges = bid.exchanges || 0;

    const normalizedBid = {
      ...bid,
      buyerName,
      price,
      qty,
      totalAmount,
      status,
      time,
      note,
      exchanges,
    };

    setSelectedBidForModal(normalizedBid);
    setModalReply('');
    setLatestSenderSide(null);
    setShowBidModal(true);

    let msgs: any[] = [
      { id: '1', type: 'system', text: `Bid received from ${buyerName} · ${time}` },
      { id: '2', type: 'offer', price, qty, total: totalAmount, time },
    ];
    if (note) {
      msgs.push({ id: '3', type: 'bubble', from: 'buyer', text: `Buyer Note: ${note}`, time });
    }

    if (bid.counterPrice) {
      msgs.push({
        id: '4',
        type: 'offer',
        title: `${bid.counterBy || 'Seller'} Counter Offer`,
        price: bid.counterPrice,
        qty: bid.counterQty || bid.qty,
        total: bid.counterTotal || bid.totalAmount,
        time,
        senderRole: String(bid.counterBy || 'seller').toLowerCase(),
        note: bid.counterNote,
      });
    }

    try {
      const candidateId = bid.threadId || bid.thread_id || bid.negotiationThreadId || bid.realId || bid.raw?.threadId || bid.raw?.id || bid.raw?.bidId || bid.bidId || bid.id;
      let threadId = String(candidateId || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
      if (!threadId || threadId.startsWith('Bid') || threadId === 'undefined') {
        threadId = String(bid.realId || bid.raw?.id || bid.raw?.bidId || bid.id || '');
      }

      let threadMsgsRaw: any = null;

      try {
        console.log(`[ItemDetailSellerScreen] 🚀 Calling GET /api/v1/negotiation/thread/${threadId}/messages?page=1&pageSize=100`);
        threadMsgsRaw = await getThreadMessages(token, apiBaseUrl, String(threadId), 1, 100);
      } catch (err1) {
        console.log('[ItemDetailSellerScreen] Direct getThreadMessages note:', err1);
        try {
          const lookupId = String(bid.realId || bid.raw?.id || bid.raw?.bidId || bid.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
          const threadRes = await getNegotiationThread(token, apiBaseUrl, 1, lookupId);
          const altId = threadRes?.id || threadRes?.threadId || threadRes?.negotiationThreadId;
          if (altId) {
            threadId = String(altId);
            console.log(`[ItemDetailSellerScreen] 🚀 Calling GET /api/v1/negotiation/thread/${threadId}/messages?page=1&pageSize=100 (resolved)`);
            threadMsgsRaw = await getThreadMessages(token, apiBaseUrl, String(threadId), 1, 100);
          }
        } catch (err2) {
          console.warn('[ItemDetailSellerScreen] getNegotiationThread fallback note:', err2);
        }
      }

      console.log(`[ItemDetailSellerScreen] 📥 Response from GET thread messages:`, JSON.stringify(threadMsgsRaw, null, 2));

      const rawItems = extractNegotiationList(threadMsgsRaw);

      if (rawItems.length > 0) {
        const lastMsg = rawItems[rawItems.length - 1];
        const sSide = String(lastMsg?.senderSide ?? lastMsg?.senderRole ?? lastMsg?.role ?? lastMsg?.from ?? '').toLowerCase();
        setLatestSenderSide(sSide);

        const offerIndices = rawItems
          .map((it: any, i: number) => {
            const p = safeParseNumber(it.pricePerUnit ?? it.priceNum ?? it.price ?? 0);
            const t = String(it.type || it.actionType || it.messageType || '').toLowerCase();
            return (t.includes('counter') || t.includes('offer') || t.includes('bid') || p > 0) ? i : -1;
          })
          .filter((i: number) => i !== -1);
        const lastOfferIdx = offerIndices.length > 0 ? offerIndices[offerIndices.length - 1] : -1;

        msgs = rawItems.map((item: any, idx: number) => {
          const itemType = String(item.type || item.actionType || item.messageType || '').toLowerCase();
          const senderRoleRaw = String(item.senderSide ?? item.senderRole ?? item.role ?? item.from ?? (itemType.includes('seller') ? 'seller' : 'buyer')).toLowerCase();
          const isSellerRole = senderRoleRaw.includes('seller') || senderRoleRaw === '2';
          const roleLabel = isSellerRole ? 'Seller' : 'Buyer';

          const itemPriceNum = safeParseNumber(item.pricePerUnit ?? item.priceNum ?? item.price ?? item.counterPricePerUnit ?? 0);
          const itemQtyNum = safeParseNumber(item.quantity ?? item.quantityRequested ?? item.qty ?? item.counterQuantity ?? 0);
          const itemTotalNum = safeParseNumber(item.totalAmount ?? (itemPriceNum * itemQtyNum));
          const uom = formatUom(selectedItem?.uom || selectedItem?.unit || 'kg');
          const isLatestOffer = item.isLatestOffer === true || (item.isLatestOffer !== false && idx === lastOfferIdx);

          if (itemType.includes('counter') || itemType.includes('offer') || itemType.includes('bid') || itemPriceNum > 0) {
            const pStr = itemPriceNum > 0 ? `₹${itemPriceNum.toLocaleString('en-IN')}/${uom}` : (item.priceDisplay || bid.price);
            const qStr = itemQtyNum > 0 ? `${itemQtyNum.toLocaleString('en-IN')} ${uom}` : (item.qtyDisplay || bid.qty);
            const tStr = itemTotalNum > 0 ? `₹${itemTotalNum.toLocaleString('en-IN')}` : bid.totalAmount;
            const noteText = item.note || item.message || item.text || item.comment || '';

            return {
              id: String(item.id || idx),
              type: 'offer',
              title: itemType.includes('counter') ? `${roleLabel} Counter Offer` : `${roleLabel} Offer`,
              price: pStr,
              qty: qStr,
              total: tStr,
              time: item.timestamp || item.createdOn || item.createdAt || item.time || 'Just now',
              senderRole: isSellerRole ? 'seller' : 'buyer',
              note: noteText,
              isLatestOffer,
            };
          }

          if (itemType.includes('accept') || itemType.includes('decline') || itemType.includes('reject') || itemType === 'system') {
            return {
              id: String(item.id || idx),
              type: 'system',
              text: item.text || item.message || item.note || `Bid ${itemType}`,
              time: item.timestamp || item.createdOn || item.createdAt || 'Just now',
            };
          }

          return {
            id: String(item.id || idx),
            type: 'bubble',
            from: isSellerRole ? 'seller' : 'buyer',
            text: item.text || item.message || item.body || item.note || 'Message received',
            time: item.timestamp || item.createdOn || item.createdAt || 'Just now',
          };
        });
      }
    } catch (err: any) {
      console.warn('[ItemDetailSellerScreen] getThreadMessages note:', err?.message || err);
    }

    setModalMessages(msgs);
  };

  const sendModalMessage = async () => {
    if (!modalReply.trim()) return;
    const textToSend = modalReply.trim();
    const newMsg = {
      id: String(Date.now()),
      type: 'bubble',
      from: 'seller',
      text: textToSend,
      time: 'Just now',
    };
    setModalMessages(prev => [...prev, newMsg]);
    setModalReply('');

    try {
      const threadId = selectedBidForModal?.threadId || 'thread-1004';
      await sendTextMessage(token, apiBaseUrl, threadId, textToSend);
    } catch (err: any) {
      console.warn('[ItemDetailSellerScreen] sendTextMessage note:', err.message);
    }

    showToast('Message sent to buyer', 'success');
  };

  // Counter Offer Modal State
  const [showCounterModal, setShowCounterModal] = useState(false);
  const [counterPriceInput, setCounterPriceInput] = useState('');
  const [counterQtyInput, setCounterQtyInput] = useState('');
  const [counterNoteInput, setCounterNoteInput] = useState('');
  const [targetBidForCounter, setTargetBidForCounter] = useState<any>(null);

  const openCounterModal = (bid: any, offerCtx?: any) => {
    setTargetBidForCounter(bid);

    // Find latest offer message from active modalMessages if present
    const activeMessages = modalMessages && modalMessages.length > 0 ? modalMessages : [];
    const latestOfferMsg = offerCtx || [...activeMessages].reverse().find(m => m.type === 'offer' || m.isLatestOffer);

    // Extract Price from offerCtx, latestOfferMsg, bid counter values, or original bid
    const rawPrice = 
      latestOfferMsg?.priceNum ?? 
      latestOfferMsg?.pricePerUnit ?? 
      latestOfferMsg?.price ?? 
      bid?.counterPriceNum ?? 
      bid?.counterPricePerUnit ?? 
      bid?.counterPrice ?? 
      bid?.priceNum ?? 
      bid?.pricePerUnit ?? 
      bid?.price ?? 
      '';

    const cleanPrice = String(rawPrice).replace(/[^0-9.]/g, '');
    const numPrice = parseFloat(cleanPrice);
    const defaultPrice = !isNaN(numPrice) && numPrice > 0 ? String(numPrice) : '';

    // Extract Quantity from offerCtx, latestOfferMsg, bid counter values, or original bid
    const rawQty = 
      latestOfferMsg?.qtyNum ?? 
      latestOfferMsg?.quantity ?? 
      latestOfferMsg?.qty ?? 
      bid?.counterQtyNum ?? 
      bid?.counterQuantity ?? 
      bid?.counterQty ?? 
      bid?.qtyNum ?? 
      bid?.quantityRequested ?? 
      bid?.qty ?? 
      '';

    const cleanQty = String(rawQty).replace(/[^0-9.]/g, '');
    const numQty = parseFloat(cleanQty);
    const defaultQty = !isNaN(numQty) && numQty > 0 ? String(numQty) : '';

    setCounterPriceInput(defaultPrice);
    setCounterQtyInput(defaultQty);
    setCounterNoteInput('');
    setShowCounterModal(true);
  };

  const submitCounterOffer = async () => {
    if (!counterPriceInput.trim()) {
      showToast('Please enter a counter price', 'error');
      return;
    }
    const cleanUnit = formatUom(item?.uom || item?.unit || 'kg');
    const newPriceStr = `₹${parseFloat(counterPriceInput).toLocaleString('en-IN')}/${cleanUnit}`;
    const newQtyStr = `${counterQtyInput || '100'} ${cleanUnit}`;
    const numPrice = parseFloat(counterPriceInput) || 0;
    const numQty = parseFloat(counterQtyInput) || 100;
    const totalStr = `₹${(numPrice * numQty).toLocaleString('en-IN')}`;

    const targetObj = targetBidForCounter || selectedBidForModal;
    
    // Clean raw thread & offer IDs
    const rawCandidateThreadId = targetObj?.threadId || targetObj?.thread_id || targetObj?.negotiationThreadId || targetObj?.realId || targetObj?.raw?.threadId || targetObj?.raw?.id || targetObj?.raw?.bidId || targetObj?.id;
    let cleanThreadId = String(rawCandidateThreadId || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();

    const activeMessages = modalMessages && modalMessages.length > 0 ? modalMessages : [];
    const latestOfferMsg = [...activeMessages].reverse().find(m => m.type === 'offer' || m.isLatestOffer);
    const rawOfferMsgId = latestOfferMsg?.id || targetObj?.realId || targetObj?.raw?.id || targetObj?.raw?.bidId || targetObj?.id || '1';
    let cleanOfferId = String(rawOfferMsgId).replace(/^bid-?/i, '').replace(/^#/g, '').trim();

    console.log(`[ItemDetailSellerScreen] 🚀 Submitting counter offer: threadId=${cleanThreadId}, offerId=${cleanOfferId}, price=${numPrice}, qty=${numQty}`);

    try {
      // Primary API: PUT /api/v1/negotiation/thread/{threadId}/offer/{messageId}/counter
      await apiCounterOffer(token, apiBaseUrl, cleanThreadId, cleanOfferId, {
        pricePerUnit: numPrice,
        quantity: numQty,
        note: counterNoteInput.trim() || undefined,
      });
      showToast('Counter offer sent successfully', 'success');
    } catch (err1: any) {
      console.warn('[ItemDetailSellerScreen] PUT thread counter error, trying bid counter fallback:', err1?.message || err1);
      try {
        const fallbackBidId = String(targetObj?.realId || targetObj?.raw?.id || targetObj?.raw?.bidId || targetObj?.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await counterBid(token, apiBaseUrl, fallbackBidId, {
          pricePerUnit: numPrice,
          quantity: numQty,
        });
        showToast('Counter offer sent successfully', 'success');
      } catch (err2: any) {
        console.error('[ItemDetailSellerScreen] Fallback counter bid error:', err2?.message || err2);
        showToast(`Failed to send counter offer: ${err1?.message || err2?.message || 'Error'}`, 'error');
      }
    }

    if (selectedBidForModal) {
      setSelectedBidForModal((prev: any) => ({
        ...prev,
        counterPrice: newPriceStr,
        counterQty: newQtyStr,
        counterTotal: totalStr,
        counterBy: 'Seller',
        status: 'seller_countered',
      }));
      setModalMessages((prev: any[]) => {
        const updated = prev.map(m => (m.type === 'offer' ? { ...m, isLatestOffer: false } : m));
        return [
          ...updated,
          { id: String(Date.now()), type: 'system', text: `Seller counter offer sent: ${newPriceStr}` },
          { id: String(Date.now() + 1), type: 'offer', title: 'Seller Counter Offer', price: newPriceStr, qty: newQtyStr, total: totalStr, time: 'Just now', senderRole: 'seller', isLatestOffer: true },
          ...(counterNoteInput.trim() ? [{ id: String(Date.now() + 2), type: 'bubble', from: 'seller', text: `Note: ${counterNoteInput.trim()}`, time: 'Just now' }] : []),
        ];
      });
    }

    setShowCounterModal(false);
    showToast(`Counter offer sent at ${newPriceStr}`, 'success');

    // Reload bids from API once counter is placed
    fetchNegotiations();
  };

  // Accept Confirmation Modal State
  const [showAcceptModal, setShowAcceptModal] = useState(false);
  const [targetBidForAccept, setTargetBidForAccept] = useState<any>(null);
  const [targetOfferForAccept, setTargetOfferForAccept] = useState<any>(null);

  const getAcceptSummary = (bid: any, offerMsg?: any) => {
    const rawUom = item?.uom || item?.unit || 'kg';
    const longUom = formatUomLong(rawUom);

    const priceValRaw = offerMsg?.price || bid?.counterPrice || bid?.price || '0';
    const qtyValRaw = offerMsg?.qty || bid?.counterQty || bid?.qty || '0';
    const totalValRaw = offerMsg?.total || bid?.counterTotal || bid?.totalAmount || '0';

    const pNum = parseFloat(String(priceValRaw).replace(/[^0-9.]/g, ''));
    const qNum = parseFloat(String(qtyValRaw).replace(/[^0-9.]/g, ''));
    const tNum = parseFloat(String(totalValRaw).replace(/[^0-9.]/g, '')) || (pNum * qNum);

    const priceText = !isNaN(pNum) && pNum > 0 ? `₹${pNum.toLocaleString('en-IN')} / ${longUom}` : String(priceValRaw);
    const qtyText = !isNaN(qNum) && qNum > 0 ? `${qNum.toLocaleString('en-IN')} ${longUom}` : String(qtyValRaw);
    const totalText = !isNaN(tNum) && tNum > 0 ? `₹${tNum.toLocaleString('en-IN')}` : String(totalValRaw);

    return {
      price: priceText,
      qty: qtyText,
      total: totalText,
    };
  };

  const openAcceptConfirmModal = (bid: any, offerMsg?: any) => {
    setTargetBidForAccept(bid);
    setTargetOfferForAccept(offerMsg);
    setShowAcceptModal(true);
  };

  const confirmAcceptDeal = async () => {
    setShowAcceptModal(false);
    const bidToAccept = targetBidForAccept || selectedBidForModal;
    await executeAcceptBid(bidToAccept, targetOfferForAccept);
  };

  const executeAcceptBid = async (bid: any, offerMsg?: any) => {
    try {
      const cleanThreadId = String(bid?.threadId || bid?.raw?.threadId || bid?.raw?.thread_id || bid?.realId || bid?.raw?.id || selectedBidForModal?.threadId || selectedBidForModal?.realId || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
      const cleanOfferId = String(offerMsg?.id || bid?.raw?.lastOfferMessageId || bid?.raw?.messageId || bid?.realId || bid?.raw?.id || bid?.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();

      if (cleanThreadId && cleanOfferId && !cleanOfferId.startsWith('msg-') && cleanOfferId !== 'undefined') {
        console.log(`[ItemDetailSellerScreen] Executing PUT /api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanOfferId}/accept`);
        await apiAcceptOffer(token, apiBaseUrl, cleanThreadId, cleanOfferId);
      } else {
        const rawIdCandidate = bid?.realId || bid?.raw?.id || bid?.raw?.bidId || bid?.id || selectedBidForModal?.id;
        const cleanBidId = String(rawIdCandidate || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await acceptBidApi(token, apiBaseUrl, cleanBidId);
      }
    } catch (err: any) {
      console.warn('[ItemDetailSellerScreen] accept offer error, trying fallback:', err.message);
      try {
        const rawIdCandidate = bid?.realId || bid?.raw?.id || bid?.raw?.bidId || bid?.id || selectedBidForModal?.id;
        const cleanBidId = String(rawIdCandidate || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await acceptBidApi(token, apiBaseUrl, cleanBidId);
      } catch (fallbackErr: any) {
        console.error('[ItemDetailSellerScreen] accept bid fallback error:', fallbackErr.message);
      }
    }

    if (selectedBidForModal) {
      setSelectedBidForModal((prev: any) => ({ ...prev, status: 'accepted' }));
      setModalMessages((prev: any[]) => [
        ...prev,
        { id: String(Date.now()), type: 'system', text: 'Deal accepted! Offer finalized.' },
      ]);
    }
    showToast('Deal accepted successfully', 'success');
    fetchNegotiations();
  };

  const handleRejectBid = async (bid: any, offerMsg?: any) => {
    try {
      const cleanThreadId = String(bid?.threadId || bid?.raw?.threadId || bid?.raw?.thread_id || bid?.realId || bid?.raw?.id || selectedBidForModal?.threadId || selectedBidForModal?.realId || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
      const cleanOfferId = String(offerMsg?.id || bid?.raw?.lastOfferMessageId || bid?.raw?.messageId || bid?.realId || bid?.raw?.id || bid?.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();

      if (cleanThreadId && cleanOfferId && !cleanOfferId.startsWith('msg-') && cleanOfferId !== 'undefined') {
        console.log(`[ItemDetailSellerScreen] Executing PUT /api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanOfferId}/reject`);
        await apiRejectOffer(token, apiBaseUrl, cleanThreadId, cleanOfferId);
      } else {
        const rawIdCandidate = bid?.realId || bid?.raw?.id || bid?.raw?.bidId || bid?.id || selectedBidForModal?.id;
        const cleanBidId = String(rawIdCandidate || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await declineBidApi(token, apiBaseUrl, cleanBidId);
      }
    } catch (err: any) {
      console.warn('[ItemDetailSellerScreen] reject offer error, trying fallback:', err.message);
      try {
        const rawIdCandidate = bid?.realId || bid?.raw?.id || bid?.raw?.bidId || bid?.id || selectedBidForModal?.id;
        const cleanBidId = String(rawIdCandidate || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await declineBidApi(token, apiBaseUrl, cleanBidId);
      } catch (fallbackErr: any) {
        console.error('[ItemDetailSellerScreen] reject bid fallback error:', fallbackErr.message);
      }
    }

    if (selectedBidForModal) {
      setSelectedBidForModal((prev: any) => ({ ...prev, status: 'declined' }));
      setModalMessages((prev: any[]) => [
        ...prev,
        { id: String(Date.now()), type: 'system', text: 'Offer rejected' },
      ]);
    }
    showToast('Offer rejected', 'info');
    fetchNegotiations();
  };

  const [seg, setSeg] = useState('All');

  const item = detailedItem || selectedItem;

  // GET listing details by listing ID: GET /api/v1/listings/{id}
  useEffect(() => {
    const fetchListingDetail = async () => {
      const listingId = selectedItem?.id || selectedItem?.listingId;
      if (!listingId) return;

      setLoadingDetail(true);
      try {
        const activeToken = token ||
          (await AsyncStorage.getItem('sm_access_token')) ||
          (await AsyncStorage.getItem('sm_auth_token'));
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

        let url = getApiUrl(`/api/v1/listings/${listingId}`, apiBaseUrl);
        console.log(`[ItemDetailSellerScreen] 🚀 GET LISTING BY ID: ${url}`);
        let res = await fetch(url, { headers });

        if (!res.ok) {
          url = getApiUrl(`/api/v1/listings/public/${listingId}`, apiBaseUrl);
          console.log(`[ItemDetailSellerScreen] 🔄 Fallback GET public listing BY ID: ${url}`);
          res = await fetch(url);
        }

        if (res.ok) {
          const data = await res.json();
          console.log('[ItemDetailSellerScreen] GET listing by ID success payload:', data);
          const merged = { ...selectedItem, ...data };
          setDetailedItem(merged);
          setSelectedItem(merged);
        } else {
          console.warn(`[ItemDetailSellerScreen] GET listing by ID returned status ${res.status}`);
        }
      } catch (err) {
        console.warn('[ItemDetailSellerScreen] Error fetching listing by ID:', err);
      } finally {
        setLoadingDetail(false);
      }
    };

    fetchListingDetail();
  }, [selectedItem?.id, selectedItem?.listingId]);

  // GET bids/negotiations for this listing: GET /api/v1/bids/listing/{id}
  const fetchNegotiations = React.useCallback(async () => {
    const listingId = selectedItem?.id || selectedItem?.listingId;
    if (!listingId) return;

    setLoadingBids(true);
    try {
      const data = await getBidsForListing(token, apiBaseUrl, String(listingId));
      console.log('[ItemDetailSellerScreen] GET negotiation bids success payload:', data);
      const list = extractNegotiationList(data);
      setApiBids(list.map((raw, idx) => mapNegotiationToBid(raw, idx, selectedItem)));
    } catch (err) {
      console.warn('[ItemDetailSellerScreen] Error fetching negotiation bids:', err);
      setApiBids(null);
    } finally {
      setLoadingBids(false);
    }
  }, [selectedItem?.id, selectedItem?.listingId, selectedItem, token, apiBaseUrl]);

  useEffect(() => {
    fetchNegotiations();
  }, [fetchNegotiations]);

  const bids = useMemo(() => {
    return apiBids || [];
  }, [apiBids]);
  const filtered = useMemo(() => {
    if (seg === 'All') return bids;
    return bids.filter((b: ItemBid) => b.status.toLowerCase() === seg.toLowerCase());
  }, [seg, bids]);

  const highestBid = bids[0];

  if (!item) {
    return (
      <View style={styles.container}>
        <AppBar />
        <Header noSafeArea title="Item" onBack={() => nav.goBack()} />
        <View style={styles.fallback}>
          <Text style={styles.fallbackText}>This item is no longer available.</Text>
        </View>
      </View>
    );
  }

  const imgUri = getItemImageUri(item);

  return (
    <View style={styles.container}>
      <AppBar />
      <Header noSafeArea title={item.name || item.title || 'Item Detail'} onBack={() => nav.goBack()} right={
        <TouchableOpacity hitSlop={8}><Icon name="more" size={20} color={T.text1} /></TouchableOpacity>
      } />

      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {/* Compact Hero Card */}
        <View style={styles.heroCardContainer}>
          <View style={styles.compactHeroCard}>
            {/* Left Image Box */}
            <View style={styles.compactImgBox}>
              {imgUri ? (
                <Image source={{ uri: imgUri }} style={styles.compactImg} resizeMode="cover" />
              ) : (
                <Text style={styles.compactEmoji}>{productIcon(item.subcategoryName || item.categoryName || item.subcategory || item.name)}</Text>
              )}
            </View>

            {/* Right Info Box */}
            {(() => {
              const saleTypeVal = item.saleType || item.tradeType || item.listingType || item.type || 'Auction';
              const categoryVal = item.categoryName || item.category || 'Shrimp & Prawns';
              const subcategoryVal = item.subcategoryName || item.subcategory || item.sub || 'Vannamei Shrimp';

              return (
                <View style={styles.compactHeroInfo}>
                  {/* Status & Sale Type Row */}
                  <View style={styles.compactStatusRow}>
                    <StatusPill status={item.status || item.listingStatus || item.approvalStatus} />
                    <View style={styles.saleTypeBadge}>
                      <Text style={styles.saleTypeBadgeText}>⚡ {saleTypeVal}</Text>
                    </View>
                  </View>

                  {/* Listing Name */}
                  <Text style={styles.itemName} numberOfLines={1}>{item.name || item.title || 'Seafood Listing'}</Text>

                  {/* Category & Subcategory below Listing Name */}
                  <View style={styles.categorySubRow}>
                    <Text style={styles.categorySubText}>
                      {categoryVal} <Text style={styles.dotSeparator}>•</Text> <Text style={styles.subTextBold}>{subcategoryVal}</Text>
                    </Text>
                  </View>

                  {/* Grade, Freshness & Location Tag Row */}
                  <View style={styles.tagRow}>
                    {item.grade && (
                      <View style={styles.gradeTag}>
                        <Text style={styles.gradeTagText}>{item.grade.startsWith('Gr') ? item.grade : `Gr. ${item.grade}`}</Text>
                      </View>
                    )}
                    {item.freshness && (
                      <View style={styles.freshnessTag}>
                        <Text style={styles.freshnessTagText}>❄️ {item.freshness === 'FreshOnIce' ? 'Fresh on Ice' : item.freshness}</Text>
                      </View>
                    )}
                    {(item.allowPartialBids || item.allowPartialFill || (item.minBidQuantity ?? item.minQuantity ?? item.minQty ?? item.minimumBidQuantity) != null) && (
                      <View style={styles.partialFillTag}>
                        <Text style={styles.partialFillTagText}>
                          Partial Fill (Min {item.minBidQuantity ?? item.minQuantity ?? item.minQty ?? item.minimumBidQuantity ?? 10} {formatUom(item.uom || item.unit)})
                        </Text>
                      </View>
                    )}
                    <View style={styles.locRow}>
                      <Icon name="mapPin" size={11} color={T.text3} />
                      <Text style={styles.locText} numberOfLines={1}>{item.region || item.branchName || item.port || 'Kakinada Port'}</Text>
                    </View>
                  </View>
                </View>
              );
            })()}
          </View>
        </View>

        <View style={styles.body}>
          {/* Executive Financial Metrics Bar */}
          {(() => {
            const cleanUom = formatUom(item.uom || item.unit);
            const rawQtyStr = item.quantity ? `${item.quantity} ${cleanUom}` : (item.quantityRemaining ? `${item.quantityRemaining} ${cleanUom}` : (item.qty ? String(item.qty).replace(/kilograms|\((?:kg|kgs)\)/gi, 'kg') : `100 ${cleanUom}`));
            const qtyStr = rawQtyStr.replace(/kilograms/gi, 'kg').replace(/\(kg\)/gi, 'kg');
            const qtyNum = parseFloat(String(item.quantity || item.quantityRemaining || item.qty || '0').replace(/[^0-9.]/g, '')) || 0;
            const unitPriceNum = item.pricePerUnit ?? (item.priceNum ?? (item.price ? parseFloat(String(item.price).replace(/[^0-9.]/g, '')) : 0));
            const totalVal = qtyNum * unitPriceNum;
            const displayTotal = totalVal > 0 ? `₹${totalVal.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}` : 'N/A';
            const priceDisplay = item.pricePerUnit ? `₹${item.pricePerUnit.toFixed(2)}/${cleanUom}` : (item.price ? String(item.price).replace(/kilograms/gi, 'kg').replace(/\(kg\)/gi, 'kg') : '₹0.00');

            return (
              <View style={styles.metricsBar}>
                <View style={styles.metricCell}>
                  <Text style={styles.metricLabel}>Order Quantity</Text>
                  <Text style={styles.metricValQty}>{qtyStr}</Text>
                </View>

                <View style={[styles.metricCell, styles.metricBorder]}>
                  <Text style={styles.metricLabel}>Starting Price</Text>
                  <Text style={styles.metricValPrice}>{priceDisplay}</Text>
                </View>

                <View style={styles.metricCell}>
                  <Text style={styles.metricLabel}>Est. Total Value</Text>
                  <Text style={styles.metricValGreen}>{displayTotal}</Text>
                </View>
              </View>
            );
          })()}

          {/* Status / countdown strip */}
          {item.status === 'live' && (
            <View style={styles.strip}>
              <View style={styles.stripLeft}>
                <Icon name="clock" size={14} color={T.green} />
                <Text style={styles.stripText}>Closes in</Text>
              </View>
              <CountdownTimer seedSeconds={item.id * 7823 + 3601} compact />
            </View>
          )}



          {/* Dimensions Section */}
          {(() => {
            const getParsedDimensions = (itemData: any): [string, string][] => {
              const dims: [string, string][] = [];
              const rawDims = itemData?.dimensions || itemData?.dimension || itemData?.dimensionValues || itemData?.listingDimensions;

              if (!rawDims) return dims;

              if (Array.isArray(rawDims)) {
                rawDims.forEach((d: any) => {
                  if (typeof d === 'string' || typeof d === 'number') {
                    dims.push(['Dimension', String(d)]);
                  } else if (d && typeof d === 'object') {
                    const k = d.name || d.dimensionName || d.key || d.title || d.label || d.specKey || 'Dimension';
                    const v = d.value || d.val || d.dimensionValue || d.size || d.specValue;
                    const unit = d.uom || d.unit ? ` ${formatUom(d.uom || d.unit)}` : '';
                    if (k && v !== undefined && v !== null) {
                      dims.push([String(k), `${v}${unit}`]);
                    }
                  }
                });
              } else if (typeof rawDims === 'object') {
                Object.entries(rawDims).forEach(([k, v]) => {
                  if (k && v !== undefined && v !== null && typeof v !== 'function') {
                    const keyFormatted = k.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
                    dims.push([keyFormatted, typeof v === 'object' ? JSON.stringify(v) : String(v)]);
                  }
                });
              } else if (typeof rawDims === 'string' || typeof rawDims === 'number') {
                dims.push(['Dimensions', String(rawDims)]);
              }

              return dims;
            };

            const dimList = getParsedDimensions(item);
            if (dimList.length === 0) return null;

            return (
              <Card style={styles.cardNoMargin}>
                <Text style={styles.specsHeaderTitle}>Product Dimensions</Text>
                <View style={styles.grid}>
                  {dimList.map(([k, v], i) => (
                    <View key={`${k}_${i}`} style={styles.gridCell}>
                      <Text style={styles.gridKey}>{k}</Text>
                      <Text style={styles.gridVal}>{v}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            );
          })()}
        </View>

        {/* Bids Received */}
        <View style={styles.bidsHeaderWrap}>
          <View style={styles.bidsTitleRow}>
            <View style={styles.titleAccent} />
            <Text style={styles.bidsTitle}>Bids Received</Text>
            <View style={styles.bidsCountBadge}>
              <Text style={styles.bidsCountText}>{bids.length}</Text>
            </View>
          </View>
          {highestBid && (
            <Text style={styles.highest}>
              Highest <Text style={styles.highestPrice}>{highestBid.price}</Text>
            </Text>
          )}
        </View>

        {bids.length > 0 && (
          <SegTabs tabs={['All', 'Pending', 'Negotiating', 'Countered', 'Accepted']} active={seg} onSelect={setSeg} />
        )}

        <View style={styles.bidsList}>
          {loadingBids && bids.length === 0 ? (
            <View style={styles.empty}>
              <ActivityIndicator size="small" color={T.navy} />
              <Text style={styles.emptySub}>Loading bids…</Text>
            </View>
          ) : bids.length === 0 ? (
            <View style={styles.empty}>
              <View style={styles.emptyIconWrap}>
                <Icon name="gavel" size={26} color={T.amber} />
              </View>
              <Text style={styles.emptyTitle}>No bids yet</Text>
              <Text style={styles.emptySub}>You'll be notified the moment a buyer places a bid on this item.</Text>
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No {seg.toLowerCase()} bids</Text>
            </View>
          ) : (
            filtered.map((b: ItemBid) => (
              <BidCard
                key={b.id}
                bid={b}
                startingPriceNum={item.priceNum}
                onView={() => openBidMessagesModal(b)}
                onAccept={() => openAcceptConfirmModal(b)}
                onCounter={() => openCounterModal(b)}
                onDecline={() => handleRejectBid(b)}
              />
            ))
          )}
        </View>
      </ScrollView>

      {/* Bid Messages Popup Modal */}
      <Modal
        visible={showBidModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBidModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setShowBidModal(false)}
          />
          <View style={styles.modalSheet}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name="msgCircle" size={18} color={T.navy} />
                <View>
                  <Text style={styles.modalTitle}>Bid Messages</Text>
                  <Text style={styles.modalSubtitle}>{selectedBidForModal?.buyerName || 'Negotiation Thread'}</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowBidModal(false)}
                style={styles.modalCloseBtn}
                hitSlop={8}
              >
                <Icon name="x" size={16} color={T.text2} />
              </TouchableOpacity>
            </View>

            {/* Pinned Bid Info Banner */}
            {selectedBidForModal && (
              <View style={styles.modalBidBanner}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalBidPrice}>{selectedBidForModal.price}</Text>
                  <Text style={styles.modalBidQty}>{selectedBidForModal.qty} · Total: {selectedBidForModal.totalAmount}</Text>
                </View>
                <StatusPill status={selectedBidForModal.status} />
              </View>
            )}

            {/* Messages Scroll Area */}
            <ScrollView style={styles.modalMessagesList} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
              {modalMessages.map(m => {
                if (m.type === 'system') {
                  return (
                    <View key={m.id} style={styles.modalSystemMsg}>
                      <Text style={styles.modalSystemText}>{m.text}</Text>
                    </View>
                  );
                }
                if (m.type === 'offer') {
                  const isSellerSender = m.senderRole === 'seller';
                  const isBuyerSender = m.senderRole === 'buyer';
                  const showActions = m.isLatestOffer;

                  return (
                    <View key={m.id} style={[styles.modalOfferCard, isSellerSender && { borderColor: `${T.navy}40`, backgroundColor: `${T.navy}05` }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[styles.modalOfferLabel, isSellerSender && { color: T.navy }]}>
                          {m.title || 'OFFER DETAILS'}
                        </Text>
                        <Text style={styles.modalTimeText}>{m.time}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                        <Text style={styles.modalOfferPrice}>{m.price}</Text>
                        <Text style={styles.modalOfferQty}>{m.qty}</Text>
                      </View>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: T.green, marginTop: 2 }}>Est. Total: {m.total}</Text>
                      {m.note ? (
                        <Text style={{ fontSize: 11, fontStyle: 'italic', color: T.text2, borderTopWidth: 1, borderTopColor: T.hairline, paddingTop: 4, marginTop: 4 }}>
                          "{m.note}"
                        </Text>
                      ) : null}

                      {/* Inline Actions ONLY for isLatestOffer when deal is active */}
                      {(() => {
                        const isAccepted = selectedBidForModal?.status === 'accepted' || m.status === 'accepted';
                        const isDeclined = selectedBidForModal?.status === 'declined' || m.status === 'declined';

                        if (isAccepted) {
                          return (
                            <View style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#E6F4EC', borderRadius: 8, alignItems: 'center', marginTop: 8 }}>
                              <Text style={{ fontSize: 12, fontWeight: '800', color: '#2D7A35' }}>✓ Accepted - Deal Finalized</Text>
                            </View>
                          );
                        }

                        if (isDeclined) {
                          return (
                            <View style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#FDECEA', borderRadius: 8, alignItems: 'center', marginTop: 8 }}>
                              <Text style={{ fontSize: 12, fontWeight: '800', color: '#A32D2D' }}>✕ Offer Declined</Text>
                            </View>
                          );
                        }

                        if (showActions) {
                          return (
                            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.06)' }}>
                              {isBuyerSender ? (
                                <>
                                  <TouchableOpacity 
                                    onPress={() => openAcceptConfirmModal(selectedBidForModal, m)} 
                                    style={[styles.actionBtn, styles.approveBtn]} 
                                    activeOpacity={0.85}
                                    accessibilityLabel="Approve"
                                  >
                                    <Icon name="thumbsUp" size={16} color="#fff" />
                                  </TouchableOpacity>

                                  <TouchableOpacity 
                                    onPress={() => openCounterModal(selectedBidForModal)} 
                                    style={[styles.actionBtn, styles.counterBtn]} 
                                    activeOpacity={0.85}
                                    accessibilityLabel="Counter"
                                  >
                                    <Icon name="repeat" size={16} color="#fff" />
                                  </TouchableOpacity>

                                  <TouchableOpacity 
                                    onPress={() => handleRejectBid(selectedBidForModal)} 
                                    style={[styles.actionBtn, styles.rejectBtn]} 
                                    activeOpacity={0.85}
                                    accessibilityLabel="Reject"
                                  >
                                    <Icon name="thumbsDown" size={16} color="#fff" />
                                  </TouchableOpacity>
                                </>
                              ) : (
                                <View style={{ flex: 1, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: `${T.amber}15`, borderRadius: 6, alignItems: 'center' }}>
                                  <Text style={{ fontSize: 11, fontWeight: '600', color: T.amber }}>Awaiting Buyer Response...</Text>
                                </View>
                              )}
                            </View>
                          );
                        }

                        return null;
                      })()}
                    </View>
                  );
                }
                const isUser = m.from === 'seller';
                return (
                  <View key={m.id} style={[styles.modalBubbleRow, isUser ? { justifyContent: 'flex-end' } : { justifyContent: 'flex-start' }]}>
                    <View style={[styles.modalBubble, isUser ? styles.modalBubbleUser : styles.modalBubbleOther]}>
                      <Text style={[styles.modalBubbleText, isUser ? styles.modalBubbleTextUser : styles.modalBubbleTextOther]}>{m.text}</Text>
                      <Text style={[styles.modalBubbleTime, isUser ? styles.modalBubbleTimeUser : styles.modalBubbleTimeOther]}>{m.time}</Text>
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            {/* Modal Reply Bar */}
            {selectedBidForModal?.status === 'accepted' || selectedBidForModal?.status === 'declined' ? (
              <View style={{ paddingVertical: 12, alignItems: 'center', borderTopWidth: 1, borderTopColor: T.hairline }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: T.text3 }}>Deal is finalized. No further actions allowed.</Text>
              </View>
            ) : (
              <View style={styles.modalReplyBar}>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Type a response to buyer..."
                  placeholderTextColor={T.text3}
                  value={modalReply}
                  onChangeText={setModalReply}
                  onSubmitEditing={sendModalMessage}
                />
                <TouchableOpacity style={styles.modalSendBtn} onPress={sendModalMessage} activeOpacity={0.8}>
                  <Icon name="send" size={16} color="#fff" />
                </TouchableOpacity>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Counter Offer Modal */}
      <Modal visible={showCounterModal} transparent animationType="fade" onRequestClose={() => setShowCounterModal(false)}>
        <TouchableOpacity style={styles.centerModalOverlay} activeOpacity={1} onPress={() => setShowCounterModal(false)}>
          <View style={styles.counterBox} onStartShouldSetResponder={() => true}>
            <View style={styles.counterHeader}>
              <Text style={styles.counterTitle}>Seller Counter Offer</Text>
              <TouchableOpacity onPress={() => setShowCounterModal(false)}><Icon name="x" size={18} color={T.text2} /></TouchableOpacity>
            </View>
            <View style={{ gap: 10, marginVertical: 12 }}>
              <View>
                <Text style={styles.inputLabel}>Counter Price (per {formatUom(item?.uom || item?.unit)})</Text>
                <TextInput
                  style={styles.counterInput}
                  keyboardType="numeric"
                  placeholder="e.g. 245"
                  value={counterPriceInput}
                  onChangeText={setCounterPriceInput}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>Quantity</Text>
                <TextInput
                  style={styles.counterInput}
                  keyboardType="numeric"
                  placeholder="e.g. 200"
                  value={counterQtyInput}
                  onChangeText={setCounterQtyInput}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>Note for Buyer (Optional)</Text>
                <TextInput
                  style={styles.counterInput}
                  placeholder="Add note for buyer..."
                  value={counterNoteInput}
                  onChangeText={setCounterNoteInput}
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <TouchableOpacity onPress={() => setShowCounterModal(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitCounterOffer} style={styles.submitCounterBtn}>
                <Icon name="repeat" size={14} color="#fff" />
                <Text style={styles.submitCounterBtnText}>Send Counter</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Accept Deal Confirmation Modal */}
      <Modal visible={showAcceptModal} transparent animationType="fade" onRequestClose={() => setShowAcceptModal(false)}>
        <TouchableOpacity style={styles.centerModalOverlay} activeOpacity={1} onPress={() => setShowAcceptModal(false)}>
          <View style={styles.acceptConfirmBox} onStartShouldSetResponder={() => true}>
            <View style={styles.acceptConfirmHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: `${T.green}15`, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="checkCircle" size={18} color={T.green} />
                </View>
                <Text style={styles.acceptConfirmTitle} numberOfLines={2}>
                  Accept offer from {targetBidForAccept?.anonymizedBuyer || targetBidForAccept?.buyerName || 'Buyer'}?
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowAcceptModal(false)}><Icon name="x" size={18} color={T.text2} /></TouchableOpacity>
            </View>

            {(() => {
              const summary = getAcceptSummary(targetBidForAccept || selectedBidForModal, targetOfferForAccept);

              return (
                <View style={styles.acceptConfirmDetailsCard}>
                  <View style={styles.acceptDetailRow}>
                    <Text style={styles.acceptDetailLabel}>Price:</Text>
                    <Text style={styles.acceptDetailValue}>{summary.price}</Text>
                  </View>
                  <View style={styles.acceptDetailRow}>
                    <Text style={styles.acceptDetailLabel}>Quantity:</Text>
                    <Text style={styles.acceptDetailValue}>{summary.qty}</Text>
                  </View>
                  <View style={[styles.acceptDetailRow, { borderBottomWidth: 0, paddingTop: 6 }]}>
                    <Text style={[styles.acceptDetailLabel, { fontWeight: '700', color: T.text1 }]}>Total:</Text>
                    <Text style={[styles.acceptDetailValue, { fontSize: 16, fontWeight: '800', color: T.green }]}>{summary.total}</Text>
                  </View>
                </View>
              );
            })()}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity onPress={() => setShowAcceptModal(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmAcceptDeal} style={styles.confirmAcceptBtn}>
                <Icon name="check" size={14} color="#fff" />
                <Text style={styles.confirmAcceptBtnText}>Confirm Accept</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

interface BidCardProps {
  bid: ItemBid;
  startingPriceNum: number;
  onView: () => void;
  onAccept: () => void;
  onCounter: () => void;
  onDecline: () => void;
}

const BidCard: React.FC<BidCardProps> = ({ bid, startingPriceNum, onView, onAccept, onCounter, onDecline }) => {
  const displayName = bid.anonymizedBuyer || bid.buyerName;
  const rawBidIdStr = bid.bidId ? String(bid.bidId) : '';
  const bidIdDisplay = rawBidIdStr ? (rawBidIdStr.startsWith('Bid') || rawBidIdStr.startsWith('#') ? rawBidIdStr : `Bid #${rawBidIdStr}`) : undefined;
  const status = STATUS_COLOR[bid.status];
  const diff = startingPriceNum > 0 ? Math.round(((bid.priceNum - startingPriceNum) / startingPriceNum) * 100) : 0;
  const diffColor = diff > 0 ? T.green : diff < 0 ? T.danger : T.text3;
  const diffLabel = diff > 0 ? `+${diff}% over starting` : diff < 0 ? `${diff}% below starting` : 'matches starting';

  return (
    <TouchableOpacity onPress={onView} style={styles.bCard} activeOpacity={0.85}>
      <View style={styles.bAccent} />
      <View style={styles.bBody}>
        {/* Buyer header */}
        <View style={styles.bHeader}>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <View style={styles.bNameRow}>
              {bidIdDisplay ? <Text style={styles.bName} numberOfLines={1}>{bidIdDisplay}</Text> : null}
              <Text style={bidIdDisplay ? styles.bMetaInline : styles.bName} numberOfLines={1}>
                {bidIdDisplay ? `• ${displayName}` : displayName}
              </Text>
              {bid.buyerVerified && <Text style={styles.bVerified}>✓</Text>}
            </View>
            <View style={styles.bMetaRow}>
              <Icon name="mapPin" size={10} color={T.text3} />
              <Text style={styles.bLoc}>{bid.buyerRegion}</Text>
              {bid.time ? <Text style={styles.bTime}> · {bid.time}</Text> : null}
            </View>
          </View>
          <View style={[styles.bStatus, { backgroundColor: status.bg }]}>
            <Text style={[styles.bStatusText, { color: status.fg }]}>{status.label}</Text>
          </View>
        </View>

        {/* Offer Row: pricePerUnit & quantityRequested + COUNTER DETAILS */}
        {(() => {
          const uomUnit = formatUom(bid.price.includes('/') ? bid.price.split('/')[1] : 'kg');
          const counterPriceVal = bid.counterPrice || (bid.counterPriceNum ? `₹${bid.counterPriceNum.toLocaleString('en-IN')}/${uomUnit}` : undefined);
          const counterQtyVal = bid.counterQty || (bid.counterQtyNum ? `${bid.counterQtyNum.toLocaleString('en-IN')} ${uomUnit}` : (bid.counterPrice ? bid.qty : undefined));
          const hasCounterData = !!counterPriceVal;
          const isCountered = (bid.status === 'seller_countered' || bid.status === 'buyer_countered' || bid.status === 'countered' || String(bid.status).toLowerCase().includes('counter')) && hasCounterData;

          if (isCountered) {
            return (
              <View style={styles.myBidCompareContainer}>
                {/* Left: Original Bid */}
                <View style={[styles.myBidCompareCol, styles.myBidOriginalCol]}>
                  <Text style={styles.myBidColHeader}>ORIGINAL BID</Text>
                  <Text style={[styles.myBidPrice, styles.myBidPriceStrikethrough]}>
                    {bid.price}
                  </Text>
                  <View style={styles.myBidQtyChip}>
                    <Icon name="package" size={11} color={T.text3} />
                    <Text style={[styles.myBidQtyText, { color: T.text3 }]}>{bid.qty}</Text>
                  </View>
                </View>

                {/* Arrow Divider */}
                <View style={styles.counterArrowSep}>
                  <Icon name="chevronR" size={12} color={T.amber} />
                </View>

                {/* Right: Counter Offer (BESIDE PRICE & QTY) */}
                <View style={styles.myBidCompareColCounter}>
                  <View style={styles.counterBadgeHeader}>
                    <Icon name="repeat" size={9} color="#fff" />
                    <Text style={styles.counterBadgeHeaderText}>
                      {bid.counterBy ? `${bid.counterBy.toUpperCase()} COUNTER` : 'COUNTER OFFER'}
                    </Text>
                  </View>
                  <Text style={styles.counterHighlightPrice}>
                    {counterPriceVal}
                  </Text>
                  {counterQtyVal ? (
                    <View style={styles.counterQtyChipActive}>
                      <Icon name="package" size={11} color={T.navy} />
                      <Text style={styles.counterQtyChipTextActive}>{counterQtyVal}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          }

          return (
            <View style={styles.bOfferRow}>
              <View style={styles.bPriceBlock}>
                <Text style={styles.bColLabel}>BID</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={styles.bPrice}>{bid.price}</Text>
                  {diff !== 0 && <Text style={[styles.bDiff, { color: diffColor }]}>({diffLabel})</Text>}
                </View>
              </View>
              <View style={styles.bQtyBlock}>
                <Text style={styles.bColLabel}>QTY · TOTAL</Text>
                <Text style={styles.bQty}>{bid.qty} <Text style={styles.bTotal}>({bid.totalAmount})</Text></Text>
              </View>
            </View>
          );
        })()}

        {bid.note ? <Text style={styles.bNote} numberOfLines={1}>{bid.note}</Text> : null}

        {/* Actions Grid based on negotiationMessagesCount */}
        {(() => {
          const perms = getBidActionPermissions(bid, '', 'Seller');
          const msgCount = Number(bid.negotiationMessagesCount ?? bid.exchanges ?? (bid.counterPrice ? 1 : 0));

          // If negotiationMessagesCount > 0, thread messages already exist.
          // Show View Thread & Messages button to view history in modal popup.
          if (msgCount > 0) {
            return (
              <View style={styles.bActionsGrid}>
                <TouchableOpacity 
                  style={[styles.actionBtn, styles.negotiateBtn, { flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center' }]} 
                  onPress={onView} 
                  activeOpacity={0.85}
                  accessibilityLabel="View Thread & Messages"
                >
                  <Icon name="msgCircle" size={16} color={T.navy} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: T.navy }}>View Thread & Messages</Text>
                </TouchableOpacity>
              </View>
            );
          }

          // If negotiationMessagesCount === 0, show action buttons directly on the card
          return (
            <View style={styles.bActionsGrid}>
              {perms.canAccept && (
                <TouchableOpacity 
                  style={[styles.actionBtn, styles.approveBtn]} 
                  onPress={onAccept} 
                  activeOpacity={0.85}
                  accessibilityLabel="Approve"
                >
                  <Icon name="thumbsUp" size={16} color="#fff" />
                </TouchableOpacity>
              )}

              {perms.canCounter && (
                <TouchableOpacity 
                  style={[styles.actionBtn, styles.counterBtn]} 
                  onPress={onCounter} 
                  activeOpacity={0.85}
                  accessibilityLabel="Counter"
                >
                  <Icon name="repeat" size={16} color="#fff" />
                </TouchableOpacity>
              )}

              {perms.canReject && (
                <TouchableOpacity 
                  style={[styles.actionBtn, styles.rejectBtn]} 
                  onPress={onDecline} 
                  activeOpacity={0.85}
                  accessibilityLabel="Reject"
                >
                  <Icon name="thumbsDown" size={16} color="#fff" />
                </TouchableOpacity>
              )}

              {!perms.canAccept && !perms.canCounter && !perms.canReject && (
                <View style={{ flex: 1.5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: `${T.amber}15`, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: T.amber }}>{perms.statusMessage}</Text>
                </View>
              )}

              <TouchableOpacity 
                style={[styles.actionBtn, styles.negotiateBtn]} 
                onPress={onView} 
                activeOpacity={0.85}
                accessibilityLabel="Negotiate"
              >
                <Icon name="msgCircle" size={16} color={T.navy} />
              </TouchableOpacity>
            </View>
          );
        })()}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  fallbackText: { fontSize: 14, color: T.text3 },

  // COMPACT HERO CARD
  heroCardContainer: { paddingHorizontal: 16, paddingTop: 14 },
  compactHeroCard: { flexDirection: 'row', backgroundColor: T.card, borderRadius: 16, borderWidth: 1, borderColor: T.hairline, padding: 12, gap: 14, alignItems: 'center', elevation: 2, shadowColor: '#0F172A', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  compactImgBox: { width: 104, height: 104, borderRadius: 12, backgroundColor: `${T.navy}08`, borderWidth: 1, borderColor: `${T.navy}15`, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  compactImg: { width: '100%', height: '100%' },
  compactEmoji: { fontSize: 48 },
  compactHeroInfo: { flex: 1, gap: 4 },
  compactStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  saleTypeBadge: { backgroundColor: `${T.navy}10`, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, borderColor: `${T.navy}20` },
  saleTypeBadgeText: { fontSize: 11, fontWeight: '800', color: T.navy },

  itemName: { fontSize: 16, fontWeight: '900', color: T.text1, lineHeight: 21 },
  categorySubRow: { marginTop: 1, marginBottom: 2 },
  categorySubText: { fontSize: 12, color: T.text2, fontWeight: '600' },
  dotSeparator: { color: T.text3, marginHorizontal: 2 },
  subTextBold: { color: T.navy, fontWeight: '800' },

  tagRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 2 },
  subTag: { backgroundColor: `${T.navy}10`, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  subTagText: { fontSize: 11, fontWeight: '700', color: T.navy },
  gradeTag: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#CBD5E1' },
  gradeTagText: { fontSize: 11, fontWeight: '700', color: T.text2 },
  freshnessTag: { backgroundColor: '#3B82F615', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#3B82F635' },
  freshnessTagText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  partialFillTag: { backgroundColor: `${T.amber}15`, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: `${T.amber}35` },
  partialFillTagText: { fontSize: 11, fontWeight: '700', color: T.amber },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
  locText: { fontSize: 11, color: T.text3, fontWeight: '600', flexShrink: 1 },

  body: { padding: 16, gap: 14 },

  // METRICS BAR
  metricsBar: { flexDirection: 'row', backgroundColor: T.card, borderRadius: 14, borderWidth: 1, borderColor: T.hairline, paddingVertical: 12, paddingHorizontal: 8, marginBottom: 2 },
  metricCell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  metricBorder: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: T.hairline },
  metricLabel: { fontSize: 10, fontWeight: '700', color: T.text3, textTransform: 'uppercase', letterSpacing: 0.3, marginBottom: 2 },
  metricValQty: { fontSize: 15, fontWeight: '900', color: T.navy },
  metricValPrice: { fontSize: 15, fontWeight: '900', color: T.navy },
  metricValGreen: { fontSize: 15, fontWeight: '900', color: T.green },
  metricValBids: { fontSize: 15, fontWeight: '900', color: T.amber },

  strip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderRadius: 10, backgroundColor: `${T.green}10`, borderWidth: 1, borderColor: `${T.green}25` },
  stripLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stripText: { fontSize: 13, color: T.text2, fontWeight: '600' },

  cardNoMargin: { marginBottom: 0, padding: 14 },
  specsHeaderTitle: { fontSize: 12, fontWeight: '800', color: T.navy, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCell: { width: '48%', backgroundColor: '#F8FAFC', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  gridKey: { fontSize: 10, color: T.text3, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase' },
  gridVal: { fontSize: 13, fontWeight: '800', color: T.text1, marginTop: 3 },

  bidsHeaderWrap: { paddingHorizontal: 16, paddingTop: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bidsTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  titleAccent: { width: 4, height: 18, borderRadius: 2, backgroundColor: T.amber },
  bidsTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  bidsCountBadge: { minWidth: 24, height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: `${T.amber}15`, alignItems: 'center', justifyContent: 'center' },
  bidsCountText: { fontSize: 12, fontWeight: '900', color: T.amber },
  highest: { fontSize: 12, color: T.text3, fontWeight: '600' },
  highestPrice: { color: T.green, fontWeight: '900' },

  bidsList: { paddingHorizontal: 16, paddingTop: 8, gap: 12 },

  empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24, gap: 8, backgroundColor: T.card, borderRadius: 14, borderWidth: 1, borderColor: T.hairline, borderStyle: 'dashed' },
  emptyIconWrap: { width: 56, height: 56, borderRadius: 28, backgroundColor: `${T.amber}15`, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 12, color: T.text3, textAlign: 'center', lineHeight: 17, maxWidth: 260 },

  // Bid card - compact & small
  bCard: { borderRadius: 10, backgroundColor: T.card, borderWidth: 1, borderColor: T.cardBorder, overflow: 'hidden' },
  bAccent: { height: 2, backgroundColor: T.amber },
  bBody: { padding: 10, gap: 6 },
  bHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: `${T.amber}15`, alignItems: 'center', justifyContent: 'center' },
  bAvatarText: { fontSize: 11, fontWeight: '800', color: T.amber },
  bNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bName: { fontSize: 13, fontWeight: '800', color: T.text1, flexShrink: 1 },
  bVerified: { fontSize: 11, color: T.green, fontWeight: '900' },
  bMetaInline: { fontSize: 10, color: T.text3, fontWeight: '600' },
  bMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  bRating: { fontSize: 10, color: T.amber, fontWeight: '700' },
  bDeals: { fontSize: 10, color: T.text3 },
  bTime: { fontSize: 10, color: T.text3 },
  bStatus: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  bStatusText: { fontSize: 10, fontWeight: '800' },

  bOfferRow: { flexDirection: 'row', borderRadius: 8, backgroundColor: T.bg, paddingHorizontal: 10, paddingVertical: 6, gap: 8, alignItems: 'center' },
  bPriceBlock: { flex: 1, gap: 1 },
  bQtyBlock: { flex: 1, gap: 1, borderLeftWidth: 1, borderLeftColor: T.hairline, paddingLeft: 8 },
  bColLabel: { fontSize: 9, color: T.text3, fontWeight: '800', letterSpacing: 0.4 },
  bPrice: { fontSize: 14, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  bQty: { fontSize: 12, fontWeight: '800', color: T.text1 },
  bTotal: { fontSize: 10, color: T.green, fontWeight: '800' },
  bDiff: { fontSize: 10, fontWeight: '700' },

  // Side-by-Side Comparison Layout Styles (identical to Buyer Live Bids)
  myBidCompareContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', padding: 8, gap: 6, marginVertical: 4 },
  myBidCompareCol: { flex: 1, gap: 2 },
  myBidOriginalCol: { opacity: 0.85 },
  myBidColHeader: { fontSize: 8, fontWeight: '800', color: T.text3, letterSpacing: 0.4 },
  myBidPrice: { fontSize: 13, fontWeight: '900', color: T.navy },
  myBidPriceStrikethrough: { textDecorationLine: 'line-through', color: T.text3, fontSize: 12 },
  myBidQtyChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  myBidQtyText: { fontSize: 10, fontWeight: '700' },
  counterArrowSep: { width: 22, height: 22, borderRadius: 11, backgroundColor: `${T.amber}15`, alignItems: 'center', justifyContent: 'center' },
  myBidCompareColCounter: { flex: 1.2, backgroundColor: `${T.amber}10`, borderRadius: 8, padding: 6, borderWidth: 1, borderColor: `${T.amber}30`, gap: 2 },
  counterBadgeHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: T.amber, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, alignSelf: 'flex-start' },
  counterBadgeHeaderText: { fontSize: 8, fontWeight: '900', color: '#fff', letterSpacing: 0.3 },
  counterHighlightPrice: { fontSize: 14, fontWeight: '900', color: T.navy, marginTop: 1 },
  counterQtyChipActive: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  counterQtyChipTextActive: { fontSize: 10, fontWeight: '800', color: T.navy },

  bLocRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  bLoc: { fontSize: 10, color: T.text3 },
  bNote: { fontSize: 11, color: T.text2, lineHeight: 15 },

  bActions: { flexDirection: 'row', gap: 6, marginTop: 2 },
  bDecline: { flex: 1, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: T.hairline },
  bDeclineText: { fontSize: 11, fontWeight: '700', color: T.text2 },
  bCounter: { flex: 1, height: 32, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: `${T.navy}10`, borderWidth: 1, borderColor: `${T.navy}30` },
  bCounterText: { fontSize: 11, fontWeight: '800', color: T.navy },
  bAccept: { flex: 1.2, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: T.green, flexDirection: 'row', gap: 3 },
  bAcceptText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  bThread: { flex: 1.5, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: T.navy, flexDirection: 'row', gap: 4, backgroundColor: `${T.navy}06` },
  bThreadText: { fontSize: 11, fontWeight: '800', color: T.navy },

  bActionsGrid: { flexDirection: 'row', gap: 5, marginTop: 4 },
  actionBtn: { flex: 1, height: 34, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  approveBtn: { backgroundColor: '#16A34A' },
  counterBtn: { backgroundColor: '#D97706' },
  rejectBtn: { backgroundColor: '#DC2626' },
  negotiateBtn: { backgroundColor: `${T.navy}08`, borderWidth: 1, borderColor: T.navy },
  actionBtnText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  negotiateBtnText: { fontSize: 11, fontWeight: '800', color: T.navy },

  // Modal Popup Styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'flex-end' },
  centerModalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'center', alignItems: 'center' },
  modalBackdrop: { flex: 1 },
  modalSheet: { backgroundColor: T.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '80%', paddingHorizontal: 16, paddingTop: 16, paddingBottom: Platform.OS === 'ios' ? 28 : 16 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: T.hairline },
  modalTitle: { fontSize: 15, fontWeight: '800', color: T.text1 },
  modalSubtitle: { fontSize: 11, color: T.text3, fontWeight: '600' },
  modalCloseBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: T.bg, alignItems: 'center', justifyContent: 'center' },

  modalBidBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: `${T.navy}08`, borderRadius: 10, padding: 10, marginVertical: 10, borderWidth: 1, borderColor: `${T.navy}15` },
  modalBidPrice: { fontSize: 16, fontWeight: '900', color: T.navy },
  modalBidQty: { fontSize: 11, color: T.text2, fontWeight: '600' },

  modalMessagesList: { flexGrow: 0, maxHeight: 260 },
  modalSystemMsg: { alignSelf: 'center', backgroundColor: '#F1F5F9', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginVertical: 4 },
  modalSystemText: { fontSize: 10, fontWeight: '700', color: T.text3 },

  modalOfferCard: { backgroundColor: '#F8FAFC', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', marginVertical: 4 },
  modalOfferLabel: { fontSize: 9, fontWeight: '800', color: T.text3, letterSpacing: 0.4 },
  modalOfferPrice: { fontSize: 15, fontWeight: '900', color: T.navy, marginTop: 2 },
  modalOfferQty: { fontSize: 11, color: T.text2, fontWeight: '600' },
  modalTimeText: { fontSize: 10, color: T.text3 },

  modalBubbleRow: { flexDirection: 'row', marginVertical: 3 },
  modalBubble: { maxWidth: '82%', padding: 10, borderRadius: 12 },
  modalBubbleUser: { backgroundColor: T.navy, borderBottomRightRadius: 2 },
  modalBubbleOther: { backgroundColor: '#F1F5F9', borderBottomLeftRadius: 2, borderWidth: 1, borderColor: '#E2E8F0' },
  modalBubbleText: { fontSize: 12, lineHeight: 17 },
  modalBubbleTextUser: { color: '#fff' },
  modalBubbleTextOther: { color: T.text1 },
  modalBubbleTime: { fontSize: 9, marginTop: 4, textAlign: 'right' },
  modalBubbleTimeUser: { color: 'rgba(255,255,255,0.7)' },
  modalBubbleTimeOther: { color: T.text3 },

  modalActionsToolbar: { flexDirection: 'row', gap: 5, paddingVertical: 8, borderTopWidth: 1, borderTopColor: T.hairline },

  modalReplyBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: T.hairline },
  modalInput: { flex: 1, height: 40, backgroundColor: T.bg, borderRadius: 20, borderWidth: 1, borderColor: T.hairline, paddingHorizontal: 14, fontSize: 13, color: T.text1 },
  modalSendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: T.navy, alignItems: 'center', justifyContent: 'center' },



  // Counter Modal Styles
  counterBox: { backgroundColor: T.card, borderRadius: 16, padding: 16, width: 320, alignSelf: 'center' },
  counterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: T.hairline },
  counterTitle: { fontSize: 15, fontWeight: '800', color: T.navy },
  inputLabel: { fontSize: 11, fontWeight: '700', color: T.text2, marginBottom: 4 },
  counterInput: { height: 40, backgroundColor: T.bg, borderWidth: 1, borderColor: T.hairline, borderRadius: 8, paddingHorizontal: 10, fontSize: 13, color: T.text1 },
  cancelBtn: { flex: 1, height: 38, borderRadius: 8, borderWidth: 1, borderColor: T.hairline, alignItems: 'center', justifyContent: 'center' },
  cancelBtnText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  submitCounterBtn: { flex: 1.5, height: 38, borderRadius: 8, backgroundColor: '#D97706', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  submitCounterBtnText: { fontSize: 12, fontWeight: '800', color: '#fff' },

  // Accept Confirmation Modal Styles
  acceptConfirmBox: { backgroundColor: T.card, borderRadius: 16, padding: 18, width: 340, alignSelf: 'center' },
  acceptConfirmHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: T.hairline },
  acceptConfirmTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },
  acceptConfirmDetailsCard: { backgroundColor: T.bg, borderRadius: 10, padding: 12, marginVertical: 12, borderWidth: 1, borderColor: T.hairline, gap: 8 },
  acceptDetailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: `${T.hairline}80` },
  acceptDetailLabel: { fontSize: 12, color: T.text2, fontWeight: '600' },
  acceptDetailValue: { fontSize: 12, color: T.text1, fontWeight: '700' },
  confirmAcceptBtn: { flex: 1.5, height: 38, borderRadius: 8, backgroundColor: T.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  confirmAcceptBtnText: { fontSize: 12, fontWeight: '800', color: '#fff' },
});
