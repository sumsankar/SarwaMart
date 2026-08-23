import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, Platform, ActivityIndicator, Modal, TextInput, KeyboardAvoidingView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { Icon } from '../../components/ui/Icon';
import { Button } from '../../components/ui/Button';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { StatusPill } from '../../components/ui/StatusPill';
import { SegTabs } from '../../components/ui/SegTabs';
import { PlaceBidModal } from '../../components/ui/PlaceBidModal';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';
import { counterOffer as apiCounterOffer, counterBid, sendTextMessage, rejectOffer as apiRejectOffer, acceptOffer as apiAcceptOffer, getBidsForListing, getMyBids, getBidHistory, getThreadMessages, getNegotiationThread, acceptBidApi, declineBidApi, getBidActionPermissions } from '../../services/negotiationService';
import { useDownpaymentTimer } from '../../hooks/useDownpaymentTimer';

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

export type ItemBidStatus = 'pending' | 'negotiating' | 'countered' | 'seller_countered' | 'buyer_countered' | 'accepted' | 'declined';

interface ListingBid {
  id: string;
  bidId?: string;
  negotiationMessagesCount?: number;
  buyerName: string;
  anonymizedBuyer?: string;
  sellerName?: string;
  anonymizedSeller?: string;
  buyerRegion: string;
  buyerRating: number;
  buyerDeals: number;
  buyerVerified: boolean;
  price: string;
  priceNum: number;
  qty: string;
  totalAmount: string;
  note: string;
  time: string;
  placedAt?: string;
  status: ItemBidStatus;
  exchanges: number;
  counterPrice?: string;
  counterPriceNum?: number;
  counterQty?: string;
  counterQtyNum?: number;
  counterTotal?: string;
  counterBy?: string;
  counterNote?: string;
}

const NEGOTIATION_STATUS_MAP: Record<string, ItemBidStatus> = {
  pending: 'pending', open: 'pending', new: 'pending',
  negotiating: 'negotiating', inprogress: 'negotiating', 'in-progress': 'negotiating', active: 'negotiating',
  countered: 'countered', counteroffer: 'countered', counter: 'countered',
  sellercountered: 'seller_countered', sellercounter: 'seller_countered', seller_countered: 'seller_countered',
  buyercountered: 'buyer_countered', buyercounter: 'buyer_countered', buyer_countered: 'buyer_countered',
  accepted: 'accepted', approved: 'accepted', won: 'accepted',
  declined: 'declined', rejected: 'declined', closed: 'declined', expired: 'declined',
};

const STATUS_COLOR: Record<ItemBidStatus, { bg: string; fg: string; label: string }> = {
  pending: { bg: '#FFF3E0', fg: '#BA7517', label: 'Pending' },
  negotiating: { bg: '#E8F0FE', fg: '#1B5E9C', label: 'Negotiating' },
  countered: { bg: `${T.amber}15`, fg: T.amber, label: 'Countered' },
  seller_countered: { bg: `${T.amber}15`, fg: T.amber, label: 'Seller Countered' },
  buyer_countered: { bg: `${T.navy}15`, fg: T.navy, label: 'Buyer Countered' },
  accepted: { bg: '#E6F4EC', fg: '#2D7A35', label: 'Accepted' },
  declined: { bg: '#FDECEA', fg: '#A32D2D', label: 'Declined' },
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
  return s.length >= 6 ? s.slice(0, 6).toUpperCase() : String(2000 + idx);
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

const mapNegotiationToListingBid = (raw: any, idx: number, uomFallback: string): ListingBid => {
  if (!raw) return null as any;

  const uom = formatUom(raw.uom || raw.unit || raw.unitOfMeasure || uomFallback || 'kg');

  // Status mapping
  const rawStatusStr = String(raw.status || raw.negotiationStatus || raw.bidStatus || raw.state || 'pending');
  const rawStatusClean = rawStatusStr.toLowerCase().replace(/[^a-z]/g, '');
  const mappedStatus = NEGOTIATION_STATUS_MAP[rawStatusClean] || (rawStatusClean.includes('counter') ? 'countered' : 'pending');
  const isCounterStatus = mappedStatus.includes('counter') || rawStatusClean.includes('counter');

  // Check nested counter offer DTO & array history/offers DTOs
  const nestedCounter = raw.latestCounterOffer || raw.counterOffer || raw.counter || raw.latestOffer || raw.lastOffer || raw.currentOffer || {};
  const historyList = Array.isArray(raw.history) ? raw.history : (Array.isArray(raw.messages) ? raw.messages : (Array.isArray(raw.offers) ? raw.offers : []));

  // Extract raw values from root or nested DTO
  let rawCounterPriceVal = 
    raw.counterPricePerUnit ??
    raw.counter_price_per_unit ??
    raw.counterPriceNum ??
    raw.counterPrice ??
    raw.counterPriceUnit ??
    raw.sellerCounterPricePerUnit ??
    raw.buyerCounterPricePerUnit ??
    raw.lastCounterPrice ??
    raw.lastCounterPricePerUnit ??
    nestedCounter.pricePerUnit ??
    nestedCounter.price_per_unit ??
    nestedCounter.counterPricePerUnit ??
    nestedCounter.counter_price_per_unit ??
    nestedCounter.counterPrice ??
    nestedCounter.price ??
    undefined;

  let rawCounterQtyVal =
    raw.counterQuantity ??
    raw.counter_quantity ??
    raw.counterQtyNum ??
    raw.counterQty ??
    raw.counterQuantityRequested ??
    raw.sellerCounterQuantity ??
    raw.buyerCounterQuantity ??
    raw.lastCounterQuantity ??
    raw.lastCounterQty ??
    nestedCounter.quantity ??
    nestedCounter.quantity_requested ??
    nestedCounter.quantityRequested ??
    nestedCounter.counterQuantity ??
    nestedCounter.counter_quantity ??
    nestedCounter.qty ??
    undefined;

  let counterBy = raw.counterBy || nestedCounter.senderRole || nestedCounter.from || (rawStatusClean.includes('seller') ? 'Seller' : rawStatusClean.includes('buyer') ? 'Buyer' : 'Seller');
  let counterNote = raw.counterNote || raw.counterMessage || raw.counterComment || nestedCounter.note || nestedCounter.message || undefined;

  // If root/nested fields are missing but historyList is available, scan history for the latest counter offer
  if ((!rawCounterPriceVal || safeParseNumber(rawCounterPriceVal) === 0) && historyList.length > 0) {
    for (let i = historyList.length - 1; i >= 0; i--) {
      const h = historyList[i];
      const hType = String(h.type || h.actionType || h.status || '').toLowerCase();
      const hRole = String(h.senderRole || h.role || h.from || '').toLowerCase();
      const hPrice = h.counterPricePerUnit ?? h.pricePerUnit ?? h.price_per_unit ?? h.price ?? h.counterPrice;
      const hQty = h.counterQuantity ?? h.quantityRequested ?? h.quantity ?? h.qty ?? h.counterQty;

      if (hType.includes('counter') || hRole.includes('seller') || (safeParseNumber(hPrice) > 0 && i > 0)) {
        rawCounterPriceVal = hPrice;
        rawCounterQtyVal = hQty;
        counterBy = hRole.includes('seller') ? 'Seller' : 'Buyer';
        counterNote = h.note || h.message || h.text || h.comment;
        break;
      }
    }
  }

  // Extract Original Price & Quantity
  const rawInitialPriceVal = raw.originalPricePerUnit ?? raw.initialPricePerUnit ?? raw.originalPrice ?? raw.initialPrice ?? raw.bidPricePerUnit ?? raw.bidPrice;
  const rawCurrentPriceVal = raw.pricePerUnit ?? raw.price_per_unit ?? raw.price ?? raw.amount;

  const rawInitialQtyVal = raw.originalQuantity ?? raw.initialQuantity ?? raw.bidQuantity;
  const rawCurrentQtyVal = raw.quantityRequested ?? raw.quantity_requested ?? raw.quantity ?? raw.qty;

  // Handle API DTO model where current price becomes counter price when status is Countered
  let priceNum = safeParseNumber(rawInitialPriceVal || rawCurrentPriceVal);
  let counterPriceNum = safeParseNumber(rawCounterPriceVal);

  if (counterPriceNum === 0 && isCounterStatus && rawInitialPriceVal && rawCurrentPriceVal && safeParseNumber(rawInitialPriceVal) !== safeParseNumber(rawCurrentPriceVal)) {
    priceNum = safeParseNumber(rawInitialPriceVal);
    counterPriceNum = safeParseNumber(rawCurrentPriceVal);
    rawCounterPriceVal = rawCurrentPriceVal;
  }

  let qtyNum = safeParseNumber(rawInitialQtyVal || rawCurrentQtyVal);
  let counterQtyNum = safeParseNumber(rawCounterQtyVal);

  if (counterQtyNum === 0 && (isCounterStatus || counterPriceNum > 0) && rawInitialQtyVal && rawCurrentQtyVal && safeParseNumber(rawInitialQtyVal) !== safeParseNumber(rawCurrentQtyVal)) {
    qtyNum = safeParseNumber(rawInitialQtyVal);
    counterQtyNum = safeParseNumber(rawCurrentQtyVal);
    rawCounterQtyVal = rawCurrentQtyVal;
  }

  const totalAmountNum = safeParseNumber(raw.totalAmount ?? raw.total) || (priceNum * qtyNum);
  const counterTotalNum = safeParseNumber(raw.counterTotalAmount) || (counterPriceNum > 0 && counterQtyNum > 0 ? counterPriceNum * counterQtyNum : (counterPriceNum > 0 ? counterPriceNum * (qtyNum || 1) : 0));

  const hasCounter = isCounterStatus || counterPriceNum > 0 || counterQtyNum > 0 || !!rawCounterPriceVal || !!rawCounterQtyVal;

  const priceDisplay = raw.priceDisplay
    ? formatUom(raw.priceDisplay)
    : (priceNum > 0 ? `₹${priceNum.toLocaleString('en-IN')}/${uom}` : (rawInitialPriceVal || rawCurrentPriceVal ? String(rawInitialPriceVal || rawCurrentPriceVal) : '₹0/kg'));

  const qtyDisplay = raw.qtyDisplay
    ? formatUom(raw.qtyDisplay)
    : (qtyNum > 0 ? `${qtyNum.toLocaleString('en-IN')} ${uom}` : (rawInitialQtyVal || rawCurrentQtyVal ? String(rawInitialQtyVal || rawCurrentQtyVal) : '0 kg'));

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

  const bidIdVal = rawBidId !== undefined && rawBidId !== null ? String(rawBidId) : undefined;

  const rawAnonymizedSeller = 
    raw.anonymizedSeller ?? 
    raw.anonymizedSellerName ?? 
    raw.sellerAnonymized ?? 
    raw.sellerAnonymizedName ?? 
    raw.anonymizedSellerCode ?? 
    raw.sellerInfo?.anonymizedSeller ?? 
    raw.sellerInfo?.anonymizedName ?? 
    raw.sellerInfo?.anonymized ?? 
    raw.sellerInfo?.sellerCode ?? 
    raw.sellerCode ?? 
    undefined;

  const anonymizedSellerVal = rawAnonymizedSeller !== undefined && rawAnonymizedSeller !== null ? String(rawAnonymizedSeller) : undefined;
  const sellerNameVal = anonymizedSellerVal || raw.sellerName || raw.sellerInfo?.name || undefined;

  const anonymizedName = 
    raw.anonymizedBuyer ?? 
    raw.anonymizedBuyerName ?? 
    raw.buyerAnonymized ?? 
    raw.buyerAnonymizedName ?? 
    raw.anonymizedBuyerCode ??
    raw.anonymizedName ?? 
    raw.buyerInfo?.anonymizedBuyer ?? 
    raw.buyerInfo?.anonymizedName ?? 
    raw.buyerInfo?.anonymized ??
    raw.buyerInfo?.buyerCode ?? 
    raw.buyerCode ?? 
    undefined;

  const buyerNameVal = 
    anonymizedName || 
    raw.buyerName || 
    raw.buyerInfo?.name || 
    `Buyer #${shortId(raw.buyerId || raw.userId, idx)}`;

  const msgCount = Number(raw.negotiationMessagesCount ?? raw.negotiation_messages_count ?? raw.messageCount ?? raw.messagesCount ?? raw.exchanges ?? raw.threadCount ?? (hasCounter ? 1 : 0));

  return {
    id: String(raw.id ?? raw.negotiationId ?? raw.bidId ?? raw.uuid ?? idx),
    bidId: bidIdVal,
    negotiationMessagesCount: msgCount,
    buyerName: buyerNameVal,
    anonymizedBuyer: anonymizedName || buyerNameVal,
    sellerName: sellerNameVal,
    anonymizedSeller: anonymizedSellerVal,
    buyerRegion: raw.buyerRegion || raw.region || 'India',
    buyerRating: Number(raw.buyerRating ?? 4.5),
    buyerDeals: Number(raw.buyerDeals ?? 0),
    buyerVerified: !!raw.buyerVerified,
    price: priceDisplay,
    priceNum,
    qty: qtyDisplay,
    totalAmount: totalAmountDisplay,
    note: raw.note || raw.message || raw.comment || '',
    time: raw.time || raw.placedAt || raw.createdAt || raw.createdOn || '',
    placedAt: raw.placedAt || raw.createdAt || raw.createdOn || raw.time || 'Just now',
    status: mappedStatus,
    exchanges: msgCount,
    counterPrice: counterPriceDisplay,
    counterPriceNum: counterPriceNum || undefined,
    counterQty: counterQtyDisplay,
    counterQtyNum: counterQtyNum || undefined,
    counterTotal: counterTotalDisplay,
    counterBy: raw.counterBy || nestedCounter.senderRole || (rawStatusClean.includes('seller') ? 'Seller' : rawStatusClean.includes('buyer') ? 'Buyer' : 'Seller'),
    counterNote: raw.counterNote || raw.counterMessage || raw.counterComment || nestedCounter.note || undefined,
  };
};

export const ItemDetailBuyerScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const { selectedItem, token, apiBaseUrl, setSelectedItem, showToast, user } = useAppStore();
  const [detailedItem, setDetailedItem] = useState<any>(selectedItem);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [listingBids, setListingBids] = useState<ListingBid[]>([]);
  const [myBid, setMyBid] = useState<ListingBid | null>(null);
  const [loadingBids, setLoadingBids] = useState(false);
  const [bidSeg, setBidSeg] = useState('All');

  // Place Bid Popup Modal State
  const [showPlaceBidModal, setShowPlaceBidModal] = useState(false);

  useEffect(() => {
    if (route.params?.openBidModal) {
      setShowPlaceBidModal(true);
    }
  }, [route.params?.openBidModal]);

  // Popup Modal State for Bid Messages
  const [selectedBidForModal, setSelectedBidForModal] = useState<any>(null);
  const [showBidModal, setShowBidModal] = useState(false);
  const [modalMessages, setModalMessages] = useState<any[]>([]);
  const [modalReply, setModalReply] = useState('');
  const [latestSenderSide, setLatestSenderSide] = useState<string | null>(null);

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

    console.log(`[ItemDetailBuyerScreen] 🚀 Submitting counter offer: threadId=${cleanThreadId}, offerId=${cleanOfferId}, price=${numPrice}, qty=${numQty}`);

    try {
      // Primary API: PUT /api/v1/negotiation/thread/{threadId}/offer/{messageId}/counter
      await apiCounterOffer(token, apiBaseUrl, cleanThreadId, cleanOfferId, {
        pricePerUnit: numPrice,
        quantity: numQty,
        note: counterNoteInput.trim() || undefined,
      });
      showToast('Counter offer sent successfully', 'success');
    } catch (err1: any) {
      console.warn('[ItemDetailBuyerScreen] PUT thread counter error, trying bid counter fallback:', err1?.message || err1);
      try {
        const fallbackBidId = String(targetObj?.realId || targetObj?.raw?.id || targetObj?.raw?.bidId || targetObj?.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await counterBid(token, apiBaseUrl, fallbackBidId, {
          pricePerUnit: numPrice,
          quantity: numQty,
        });
        showToast('Counter offer sent successfully', 'success');
      } catch (err2: any) {
        console.error('[ItemDetailBuyerScreen] Fallback counter bid error:', err2?.message || err2);
        showToast(`Failed to send counter offer: ${err1?.message || err2?.message || 'Error'}`, 'error');
      }
    }

    if (selectedBidForModal) {
      setSelectedBidForModal((prev: any) => ({
        ...prev,
        counterPrice: newPriceStr,
        counterQty: newQtyStr,
        counterTotal: totalStr,
        counterBy: 'Buyer',
        status: 'buyer_countered',
      }));
      setModalMessages((prev: any[]) => {
        const updated = prev.map(m => (m.type === 'offer' ? { ...m, isLatestOffer: false } : m));
        return [
          ...updated,
          { id: String(Date.now()), type: 'system', text: `Counter offer submitted: ${newPriceStr}` },
          { id: String(Date.now() + 1), type: 'offer', title: 'Buyer Counter Offer', price: newPriceStr, qty: newQtyStr, total: totalStr, time: 'Just now', senderRole: 'buyer', isLatestOffer: true },
          ...(counterNoteInput.trim() ? [{ id: String(Date.now() + 2), type: 'bubble', from: 'buyer', text: `Note: ${counterNoteInput.trim()}`, time: 'Just now' }] : []),
        ];
      });
    }

    setShowCounterModal(false);
    showToast(`Counter offer submitted at ${newPriceStr}`, 'success');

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
      const cleanThreadId = String(bid?.threadId || bid?.raw?.threadId || bid?.raw?.thread_id || bid?.bidId || bid?.realId || bid?.raw?.id || selectedBidForModal?.threadId || selectedBidForModal?.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
      const cleanOfferId = String(offerMsg?.id || bid?.raw?.lastOfferMessageId || bid?.raw?.messageId || bid?.bidId || bid?.realId || bid?.raw?.id || bid?.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();

      if (cleanThreadId && cleanOfferId && !cleanOfferId.startsWith('msg-') && cleanOfferId !== 'undefined') {
        console.log(`[ItemDetailBuyerScreen] Executing PUT /api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanOfferId}/accept`);
        await apiAcceptOffer(token, apiBaseUrl, cleanThreadId, cleanOfferId);
      } else {
        const rawIdCandidate = bid?.bidId || bid?.realId || bid?.raw?.id || bid?.raw?.bidId || bid?.id || selectedBidForModal?.id;
        const cleanBidId = String(rawIdCandidate || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await acceptBidApi(token, apiBaseUrl, cleanBidId);
      }
    } catch (err: any) {
      console.warn('[ItemDetailBuyerScreen] accept offer error, trying fallback:', err.message);
      try {
        const rawIdCandidate = bid?.bidId || bid?.realId || bid?.raw?.id || bid?.raw?.bidId || bid?.id || selectedBidForModal?.id;
        const cleanBidId = String(rawIdCandidate || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await acceptBidApi(token, apiBaseUrl, cleanBidId);
      } catch (fallbackErr: any) {
        console.error('[ItemDetailBuyerScreen] accept bid fallback error:', fallbackErr.message);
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
      const cleanThreadId = String(bid?.threadId || bid?.raw?.threadId || bid?.raw?.thread_id || bid?.bidId || bid?.realId || bid?.raw?.id || selectedBidForModal?.threadId || selectedBidForModal?.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
      const cleanOfferId = String(offerMsg?.id || bid?.raw?.lastOfferMessageId || bid?.raw?.messageId || bid?.bidId || bid?.realId || bid?.raw?.id || bid?.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();

      if (cleanThreadId && cleanOfferId && !cleanOfferId.startsWith('msg-') && cleanOfferId !== 'undefined') {
        console.log(`[ItemDetailBuyerScreen] Executing PUT /api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanOfferId}/reject`);
        await apiRejectOffer(token, apiBaseUrl, cleanThreadId, cleanOfferId);
      } else {
        const rawIdCandidate = bid?.bidId || bid?.realId || bid?.raw?.id || bid?.raw?.bidId || bid?.id || selectedBidForModal?.id;
        const cleanBidId = String(rawIdCandidate || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await declineBidApi(token, apiBaseUrl, cleanBidId);
      }
    } catch (err: any) {
      console.warn('[ItemDetailBuyerScreen] reject offer error, trying fallback:', err.message);
      try {
        const rawIdCandidate = bid?.bidId || bid?.realId || bid?.raw?.id || bid?.raw?.bidId || bid?.id || selectedBidForModal?.id;
        const cleanBidId = String(rawIdCandidate || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
        await declineBidApi(token, apiBaseUrl, cleanBidId);
      } catch (fallbackErr: any) {
        console.error('[ItemDetailBuyerScreen] reject bid fallback error:', fallbackErr.message);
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

  const openBidMessagesModal = async (bid: any) => {
    if (!bid) return;
    const buyerName = bid.buyerName || 'Your Active Bid';
    const price = bid.price || '₹0';
    const qty = bid.qty || '0 kg';
    const totalAmount = bid.totalAmount || bid.total || `₹${((bid.priceNum || 0) * 100).toLocaleString('en-IN')}`;
    const status = bid.status || 'pending';
    const time = bid.time || bid.placedAt || 'Today, 10:15 AM';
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
    setShowBidModal(true);

    let msgs: any[] = [
      { id: '1', type: 'system', text: `Bid submitted by ${buyerName} · ${time}` },
      { id: '2', type: 'offer', price, qty, total: totalAmount, time },
    ];
    if (note) {
      msgs.push({ id: '3', type: 'bubble', from: 'buyer', text: `Note: ${note}`, time });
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
        console.log(`[ItemDetailBuyerScreen] 🚀 Calling GET /api/v1/negotiation/thread/${threadId}/messages?page=1&pageSize=100`);
        threadMsgsRaw = await getThreadMessages(token, apiBaseUrl, String(threadId), 1, 100);
      } catch (err1) {
        console.log('[ItemDetailBuyerScreen] Direct getThreadMessages note:', err1);
        try {
          const lookupId = String(bid.realId || bid.raw?.id || bid.raw?.bidId || bid.id || '').replace(/^bid-?/i, '').replace(/^#/g, '').trim();
          const threadRes = await getNegotiationThread(token, apiBaseUrl, 1, lookupId);
          const altId = threadRes?.id || threadRes?.threadId || threadRes?.negotiationThreadId;
          if (altId) {
            threadId = String(altId);
            console.log(`[ItemDetailBuyerScreen] 🚀 Calling GET /api/v1/negotiation/thread/${threadId}/messages?page=1&pageSize=100 (resolved)`);
            threadMsgsRaw = await getThreadMessages(token, apiBaseUrl, String(threadId), 1, 100);
          }
        } catch (err2) {
          console.warn('[ItemDetailBuyerScreen] getNegotiationThread fallback note:', err2);
        }
      }

      console.log(`[ItemDetailBuyerScreen] 📥 Response from GET thread messages:`, JSON.stringify(threadMsgsRaw, null, 2));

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
      console.warn('[ItemDetailBuyerScreen] getThreadMessages note:', err?.message || err);
      try {
        const historyRaw = await getBidHistory(token, apiBaseUrl, String(bid.id));
        const historyItems = extractNegotiationList(historyRaw);

        if (historyItems.length > 0) {
          msgs = historyItems.map((item: any, idx: number) => {
            const itemType = String(item.type || item.actionType || '').toLowerCase();
            const senderRoleRaw = String(item.senderRole || item.role || item.from || (itemType.includes('seller') ? 'seller' : 'buyer')).toLowerCase();
            const isSellerRole = senderRoleRaw.includes('seller');
            const roleLabel = isSellerRole ? 'Seller' : 'Buyer';

            const itemPriceNum = safeParseNumber(item.pricePerUnit ?? item.priceNum ?? item.price ?? item.counterPricePerUnit ?? 0);
            const itemQtyNum = safeParseNumber(item.quantity ?? item.quantityRequested ?? item.qty ?? item.counterQuantity ?? 0);
            const itemTotalNum = safeParseNumber(item.totalAmount ?? (itemPriceNum * itemQtyNum));
            const uom = formatUom(selectedItem?.uom || selectedItem?.unit || 'kg');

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
      } catch (hErr) {
        console.warn('[ItemDetailBuyerScreen] getBidHistory fallback note:', hErr);
      }
    }

    setModalMessages(msgs);
  };

  const sendModalMessage = async () => {
    if (!modalReply.trim()) return;
    const textToSend = modalReply.trim();
    const newMsg = {
      id: String(Date.now()),
      type: 'bubble',
      from: 'buyer',
      text: textToSend,
      time: 'Just now',
    };
    setModalMessages(prev => [...prev, newMsg]);
    setModalReply('');

    try {
      const threadId = selectedBidForModal?.threadId || 'thread-1004';
      await sendTextMessage(token, apiBaseUrl, threadId, textToSend);
    } catch (err: any) {
      console.warn('[ItemDetailBuyerScreen] sendTextMessage note:', err.message);
    }

    showToast('Message sent to seller', 'success');
  };

  const item = detailedItem || selectedItem;
  const imgUri = getItemImageUri(item);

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
        console.log(`[ItemDetailBuyerScreen] 🚀 GET LISTING BY ID: ${url}`);
        let res = await fetch(url, { headers });

        if (!res.ok) {
          url = getApiUrl(`/api/v1/listings/public/${listingId}`, apiBaseUrl);
          console.log(`[ItemDetailBuyerScreen] 🔄 Fallback GET public listing BY ID: ${url}`);
          res = await fetch(url);
        }

        if (res.ok) {
          const data = await res.json();
          console.log('[ItemDetailBuyerScreen] GET listing by ID success payload:', data);
          const merged = { ...selectedItem, ...data };
          setDetailedItem(merged);
          setSelectedItem(merged);
        } else {
          console.warn(`[ItemDetailBuyerScreen] GET listing by ID returned status ${res.status}`);
        }
      } catch (err) {
        console.warn('[ItemDetailBuyerScreen] Error fetching listing by ID:', err);
      } finally {
        setLoadingDetail(false);
      }
    };

    fetchListingDetail();
  }, [selectedItem?.id, selectedItem?.listingId]);

  // GET bids/negotiations for this listing from API: GET /api/v1/bids/listing/{id}
  const fetchNegotiations = useCallback(async () => {
    const listingId = selectedItem?.id || selectedItem?.listingId || selectedItem?.listing_id;
    if (!listingId) return;

    setLoadingBids(true);
    try {
      // 1. Fetch listing bids from API
      const rawBids = await getBidsForListing(token, apiBaseUrl, String(listingId));
      let list = extractNegotiationList(rawBids);

      // Fallback: If listing bids returns empty, try getMyBids to populate buyer's active bid in Live Bids list
      if (list.length === 0) {
        try {
          const rawMyBids = await getMyBids(token, apiBaseUrl, String(listingId));
          const myBidsList = extractNegotiationList(rawMyBids);
          if (myBidsList.length > 0) {
            list = myBidsList;
          }
        } catch (myErr) {
          console.warn('[ItemDetailBuyerScreen] fallback getMyBids note:', myErr);
        }
      }

      const mappedListingBids = list.map((raw, idx) =>
        mapNegotiationToListingBid(raw, idx, selectedItem?.uom || 'kg')
      );
      setListingBids(mappedListingBids);

      // 2. Fetch logged-in buyer's bids from API to find myBid
      try {
        const rawMyBids = await getMyBids(token, apiBaseUrl, String(listingId));
        console.log('[ItemDetailBuyerScreen] 📥 RAW /api/v1/bids/mine response for listing:', JSON.stringify(rawMyBids, null, 2));
        const myBidsList = extractNegotiationList(rawMyBids);
        console.log('[ItemDetailBuyerScreen] 📋 Extracted myBidsList:', JSON.stringify(myBidsList, null, 2));
        const matched = myBidsList.find((b: any) => {
          const bListingId = String(b.listingId || b.listing_id || b.itemId || '').toLowerCase();
          const targetListingId = String(listingId).toLowerCase();
          return !bListingId || bListingId === targetListingId;
        }) || myBidsList[0];

        if (matched) {
          const mappedMyBid = mapNegotiationToListingBid(matched, 0, selectedItem?.uom || 'kg');
          console.log('[ItemDetailBuyerScreen] 🎯 Mapped myBid:', JSON.stringify(mappedMyBid, null, 2));
          setMyBid(mappedMyBid);
        } else {
          setMyBid(null);
        }
      } catch (errMy) {
        console.warn('[ItemDetailBuyerScreen] getMyBids API note:', errMy);
        setMyBid(null);
      }
    } catch (err) {
      console.warn('[ItemDetailBuyerScreen] Error fetching negotiation bids from API:', err);
      setListingBids([]);
      setMyBid(null);
    } finally {
      setLoadingBids(false);
    }
  }, [selectedItem?.id, selectedItem?.listingId, selectedItem?.listing_id, selectedItem?.uom, token, apiBaseUrl]);

  useEffect(() => {
    fetchNegotiations();
  }, [fetchNegotiations]);

  const acceptBid = () => {
    showToast(`Accepted at ${myBid?.price}. Invoice generated.`, 'success');
    nav.navigate('InvoiceList');
  };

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

  const saleTypeVal = item.saleType || item.tradeType || item.listingType || item.type || 'Auction';
  const isDirectSale = saleTypeVal === 'DirectSale';

  const visibleBids: ListingBid[] = listingBids.slice().sort((a, b) => b.priceNum - a.priceNum);

  const filteredBids = bidSeg === 'All' ? visibleBids : visibleBids.filter(b => {
    const s = String(b.status || '').toLowerCase();
    const seg = bidSeg.toLowerCase();
    if (seg === 'countered') return s.includes('counter');
    if (seg === 'negotiating') return s.includes('counter') || s.includes('pending') || s === 'negotiating';
    return s === seg;
  });
  const highestBid = visibleBids[0];
  const startingPriceNum = item.priceNum ?? item.pricePerUnit ?? 0;

  return (
    <View style={styles.container}>
      <AppBar />
      <Header noSafeArea
        title={item.name || item.title || 'Listing Detail'}
        onBack={() => nav.goBack()}
        right={
          <View style={styles.headerRight}>
            <TouchableOpacity hitSlop={8}><Icon name="heart" size={20} color={T.text2} /></TouchableOpacity>
            <TouchableOpacity hitSlop={8}><Icon name="share" size={20} color={T.text2} /></TouchableOpacity>
          </View>
        }
      />

      <ScrollView contentContainerStyle={{ paddingBottom: myBid ? 24 : 100 }} showsVerticalScrollIndicator={false}>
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
              <View style={styles.saleTypeImgBadge}>
                <Text style={styles.saleTypeImgBadgeText}>⚡ {saleTypeVal}</Text>
              </View>
              <View style={styles.verifiedStamp}>
                <Icon name="shield" size={10} color="#fff" />
                <Text style={styles.verifiedStampText}>Verified</Text>
              </View>
            </View>

            {/* Right Info Box */}
            {(() => {
              const categoryVal = item.categoryName || item.category || 'Shrimp & Prawns';
              const subcategoryVal = item.subcategoryName || item.subcategory || item.sub || 'Vannamei Shrimp';

              return (
                <View style={styles.compactHeroInfo}>
                  {/* Status Row */}
                  <View style={styles.compactStatusRow}>
                    <StatusPill status={item.status || item.listingStatus || item.approvalStatus || 'Live'} />
                    <View style={{ flex: 1, alignItems: 'flex-end' }}>
                      <CountdownTimer seedSeconds={item.id * 9341 + 2700} compact />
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
            const priceDisplay = item.pricePerUnit ? `₹${item.pricePerUnit.toFixed(2)}/${cleanUom}` : (item.priceNum ? `₹${item.priceNum}/${cleanUom}` : (item.price ? String(item.price).replace(/kilograms/gi, 'kg').replace(/\(kg\)/gi, 'kg') : '₹0.00'));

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

        {/* Live Bids on this listing */}
        <View style={styles.bidsHeaderWrap}>
          <View style={styles.bidsTitleRow}>
            <View style={styles.titleAccent} />
            <Text style={styles.bidsTitle}>Live Bids</Text>
            <View style={styles.bidsCountBadge}>
              <Text style={styles.bidsCountText}>{visibleBids.length}</Text>
            </View>
          </View>
          {highestBid && (
            <Text style={styles.highest}>
              Highest <Text style={styles.highestPrice}>{highestBid.price}</Text>
            </Text>
          )}
        </View>

        {visibleBids.length > 0 && (
          <SegTabs tabs={['All', 'Pending', 'Negotiating', 'Countered', 'Accepted']} active={bidSeg} onSelect={setBidSeg} />
        )}

        <View style={styles.bidsList}>
          {loadingBids && visibleBids.length === 0 ? (
            <View style={styles.empty}>
              <ActivityIndicator size="small" color={T.navy} />
              <Text style={styles.emptySub}>Loading bids…</Text>
            </View>
          ) : visibleBids.length === 0 ? (
            <View style={styles.empty}>
              <View style={styles.emptyIconWrap}>
                <Icon name="gavel" size={26} color={T.amber} />
              </View>
              <Text style={styles.emptyTitle}>No bids yet</Text>
              <Text style={styles.emptySub}>Be the first to place a bid on this listing.</Text>
            </View>
          ) : filteredBids.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No {bidSeg.toLowerCase()} bids</Text>
            </View>
          ) : (
            filteredBids.map(b => (
              <ListingBidCard key={b.id} bid={b} startingPriceNum={startingPriceNum} onPress={() => openBidMessagesModal(b)} />
            ))
          )}
        </View>
      </ScrollView>

      {/* Sticky CTA — only when no bid placed yet */}
      {!myBid && (
        <View style={styles.cta}>
          <Button
            label={isDirectSale ? 'Buy Now' : 'Place a Bid'}
            icon={isDirectSale ? 'basket' : 'gavel'}
            variant={isDirectSale ? 'secondary' : 'primary'}
            fullWidth
            onPress={() => setShowPlaceBidModal(true)}
            style={styles.ctaBtn}
          />
        </View>
      )}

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
                              {isSellerSender ? (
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
                                <View style={{ flex: 1, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: `${T.navy}15`, borderRadius: 6, alignItems: 'center' }}>
                                  <Text style={{ fontSize: 11, fontWeight: '600', color: T.navy }}>Awaiting Seller Response...</Text>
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
                const isUser = m.from === 'buyer';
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
                  placeholder="Type a message or response..."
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
              <Text style={styles.counterTitle}>Submit Counter Offer</Text>
              <TouchableOpacity onPress={() => setShowCounterModal(false)}><Icon name="x" size={18} color={T.text2} /></TouchableOpacity>
            </View>
            <View style={{ gap: 10, marginVertical: 12 }}>
              <View>
                <Text style={styles.inputLabel}>Counter Price (per {formatUom(item?.uom || item?.unit)})</Text>
                <TextInput
                  style={styles.counterInput}
                  keyboardType="numeric"
                  placeholder="e.g. 240"
                  value={counterPriceInput}
                  onChangeText={setCounterPriceInput}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>Quantity</Text>
                <TextInput
                  style={styles.counterInput}
                  keyboardType="numeric"
                  placeholder="e.g. 100"
                  value={counterQtyInput}
                  onChangeText={setCounterQtyInput}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>Note (Optional)</Text>
                <TextInput
                  style={styles.counterInput}
                  placeholder="Add note for seller..."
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
                <Text style={styles.submitCounterBtnText}>Submit Counter</Text>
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
                  Accept offer from {targetBidForAccept?.anonymizedSeller || targetBidForAccept?.sellerName || 'Seller'}?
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

      {/* Place Bid Popup Modal */}
      <PlaceBidModal
        visible={showPlaceBidModal}
        item={item}
        onClose={() => setShowPlaceBidModal(false)}
        onSuccess={() => {
          fetchNegotiations();
        }}
      />
    </View>
  );
};

interface ListingBidCardProps {
  bid: ListingBid;
  startingPriceNum: number;
  onPress: () => void;
}

const getBidShortId = (bid: any): string => {
  const rawId = String(bid?.bidId || bid?.bidCode || bid?.id || bid?.uuid || '');
  if (!rawId) return 'Bid';
  return rawId.startsWith('Bid') || rawId.startsWith('#') ? rawId : `Bid #${rawId}`;
};

const ListingBidCard: React.FC<ListingBidCardProps> = ({ bid, startingPriceNum, onPress }) => {
  const bidTitle = getBidShortId(bid);
  const participantName = bid.anonymizedSeller || bid.sellerName || bid.anonymizedBuyer || bid.buyerName;
  const status = STATUS_COLOR[bid.status] || { bg: '#FFF3E0', fg: '#BA7517', label: bid.status };
  const diff = startingPriceNum > 0 ? Math.round(((bid.priceNum - startingPriceNum) / startingPriceNum) * 100) : 0;
  const diffColor = diff > 0 ? T.green : diff < 0 ? T.danger : T.text3;
  const diffLabel = diff > 0 ? `+${diff}%` : diff < 0 ? `${diff}%` : '0%';

  return (
    <TouchableOpacity style={styles.bCard} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.bAccent} />
      <View style={styles.bBody}>
        {/* Bid Header: Bid #ID + Participant (Seller/Buyer anonymized) + Status */}
        <View style={styles.bHeader}>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <View style={styles.bNameRow}>
              <Text style={styles.bName} numberOfLines={1}>{bidTitle}</Text>
              {participantName ? <Text style={styles.bMetaInline}>• {participantName}</Text> : null}
            </View>
            <View style={styles.bMetaRow}>
              <Icon name="clock" size={10} color={T.text3} />
              <Text style={styles.bTime}>{bid.time || 'Today'}</Text>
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
          console.log("Bid:", bid);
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
                  <Icon name="arrowRight" size={12} color={T.amber} />
                </View>

                {/* Right: Counter Offer (BESIDE PRICE & QTY) */}
                <View style={styles.myBidCompareColCounter}>
                  <View style={styles.counterBadgeHeader}>
                    <Icon name="repeat" size={9} color="#fff" />
                    <Text style={styles.counterBadgeHeaderText}>
                      {bid.counterBy ? `${bid.counterBy.toUpperCase()} COUNTER` : 'SELLER COUNTER'}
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
              {/* ORIGINAL BID */}
              <View style={styles.bPriceBlock}>
                <Text style={styles.bColLabel}>PRICE PER UNIT</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={styles.bPrice}>{bid.price}</Text>
                  {diff !== 0 && <Text style={[styles.bDiff, { color: diffColor }]}>({diffLabel})</Text>}
                </View>
              </View>
              <View style={styles.bQtyBlock}>
                <Text style={styles.bColLabel}>QTY REQUIRED</Text>
                <Text style={styles.bQty}>{bid.qty}</Text>
              </View>
              {bid.totalAmount ? (
                <View style={{ flex: 1, gap: 1, borderLeftWidth: 1, borderLeftColor: T.hairline, paddingLeft: 8 }}>
                  <Text style={styles.bColLabel}>EST. TOTAL</Text>
                  <Text style={styles.bTotal}>{bid.totalAmount}</Text>
                </View>
              ) : null}
            </View>
          );
        })()}

        {bid.note ? <Text style={styles.bNote} numberOfLines={1}>{bid.note}</Text> : null}

        {/* On click prompt */}
        <View style={styles.bClickPrompt}>
          <Icon name="msgCircle" size={12} color={T.navy} />
          <Text style={styles.bClickPromptText}>Tap to view messages & negotiation thread</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  fallbackText: { fontSize: 14, color: T.text3 },
  headerRight: { flexDirection: 'row', gap: 8 },

  // COMPACT HERO CARD
  heroCardContainer: { paddingHorizontal: 16, paddingTop: 14 },
  compactHeroCard: { flexDirection: 'row', backgroundColor: T.card, borderRadius: 16, borderWidth: 1, borderColor: T.hairline, padding: 12, gap: 14, alignItems: 'center', elevation: 2, shadowColor: '#0F172A', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  compactImgBox: { width: 104, height: 104, borderRadius: 12, backgroundColor: `${T.navy}08`, borderWidth: 1, borderColor: `${T.navy}15`, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  verifiedStamp: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 3, backgroundColor: 'rgba(0, 122, 32, 0.9)' },
  verifiedStampText: { fontSize: 9, fontWeight: '800', color: '#fff', letterSpacing: 0.2 },
  saleTypeImgBadge: { position: 'absolute', top: 6, left: 6, backgroundColor: 'rgba(15, 23, 42, 0.85)', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  saleTypeImgBadgeText: { fontSize: 9, fontWeight: '800', color: '#fff' },
  compactImg: { width: '100%', height: '100%' },
  compactEmoji: { fontSize: 48 },
  compactHeroInfo: { flex: 1, gap: 4 },
  compactStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },

  itemName: { fontSize: 16, fontWeight: '900', color: T.text1, lineHeight: 21 },
  categorySubRow: { marginTop: 1, marginBottom: 2 },
  categorySubText: { fontSize: 12, color: T.text2, fontWeight: '600' },
  dotSeparator: { color: T.text3, marginHorizontal: 2 },
  subTextBold: { color: T.navy, fontWeight: '800' },

  tagRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 2 },
  gradeTag: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#CBD5E1' },
  gradeTagText: { fontSize: 11, fontWeight: '700', color: T.text2 },
  freshnessTag: { backgroundColor: '#3B82F615', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#3B82F635' },
  freshnessTagText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  partialFillTag: { backgroundColor: `${T.amber}15`, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: `${T.amber}35` },
  partialFillTagText: { fontSize: 11, fontWeight: '700', color: T.amber },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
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

  cardNoMargin: { marginBottom: 0, padding: 14 },
  specsHeaderTitle: { fontSize: 12, fontWeight: '800', color: T.navy, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },

  // Bids Received-style section (mirrors ItemDetailSellerScreen)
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

  bLocRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  bLoc: { fontSize: 10, color: T.text3 },
  bNote: { fontSize: 11, color: T.text2, lineHeight: 15 },
  bClickPrompt: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: `${T.navy}10` },
  bClickPromptText: { fontSize: 10, fontWeight: '700', color: T.navy },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCell: { width: '48%', backgroundColor: '#F8FAFC', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  gridKey: { fontSize: 10, color: T.text3, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase' },
  gridVal: { fontSize: 13, fontWeight: '800', color: T.text1, marginTop: 3 },

  cta: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, backgroundColor: T.card, borderTopWidth: 1, borderTopColor: T.hairline },
  ctaBtn: { height: 52, borderRadius: 14 },

  // Your Latest Bid card - compact
  myBidCard: { borderRadius: 10, backgroundColor: T.card, borderWidth: 1, borderColor: T.cardBorder, overflow: 'hidden' },
  myBidAccent: { height: 2, backgroundColor: T.amber },
  myBidBody: { padding: 10, gap: 6 },
  myBidHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  myBidLabel: { fontSize: 10, fontWeight: '800', color: T.text3, textTransform: 'uppercase', letterSpacing: 0.5 },
  myBidPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  myBidPrice: { fontSize: 18, fontWeight: '900', color: T.amber, fontVariant: ['tabular-nums'] },
  myBidQtyChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: `${T.amber}15` },
  myBidQtyText: { fontSize: 11, fontWeight: '800', color: T.amber },
  myBidMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  myBidMetaText: { fontSize: 11, color: T.text3 },
  myBidThreadRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  myBidThreadText: { fontSize: 11, color: T.text2, fontWeight: '600' },
  myBidThreadNum: { color: T.navy, fontWeight: '900' },
  myBidActions: { flexDirection: 'row', gap: 6, marginTop: 2 },
  myBidActionsGrid: { flexDirection: 'row', gap: 5, marginTop: 4 },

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

  // Side-by-Side Counter Styles
  myBidCompareContainer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  myBidCompareCol: { flex: 1, gap: 4 },
  myBidOriginalCol: { opacity: 0.8 },
  myBidColHeader: { fontSize: 10, fontWeight: '900', color: T.amber, letterSpacing: 0.5 },
  myBidPriceStrikethrough: { textDecorationLine: 'line-through', color: T.text3, fontSize: 16 },
  counterArrowSep: { width: 22, height: 22, borderRadius: 11, backgroundColor: `${T.amber}18`, alignItems: 'center', justifyContent: 'center' },
  myBidCompareColCounter: { flex: 1.2, padding: 8, borderRadius: 10, backgroundColor: `${T.navy}08`, borderWidth: 1, borderColor: `${T.navy}25`, gap: 4 },
  counterBadgeHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: T.navy, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start' },
  counterBadgeHeaderText: { fontSize: 8, fontWeight: '900', color: '#fff', letterSpacing: 0.5 },
  counterHighlightPrice: { fontSize: 18, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  counterQtyChipActive: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: `${T.navy}12`, alignSelf: 'flex-start' },
  counterQtyChipTextActive: { fontSize: 11, fontWeight: '800', color: T.navy },
  myBidCounterNoteText: { fontSize: 11, fontStyle: 'italic', color: T.text2, marginTop: 2, borderTopWidth: 1, borderTopColor: T.hairline, paddingTop: 4 },

  bPriceStrikethrough: { textDecorationLine: 'line-through', color: T.text3 },
  bQtyStrikethrough: { textDecorationLine: 'line-through', color: T.text3 },
  bCounterSideBlock: { paddingLeft: 8, borderLeftWidth: 1.5, borderLeftColor: `${T.amber}50`, gap: 2, justifyContent: 'center' },
  counterInlineBadge: { backgroundColor: T.navy, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3, alignSelf: 'flex-start' },
  counterInlineBadgeText: { fontSize: 8, fontWeight: '900', color: '#fff', letterSpacing: 0.5 },
  counterSidePrice: { fontSize: 15, fontWeight: '900', color: T.navy },
  counterSideQty: { fontSize: 11, fontWeight: '800', color: T.text1 },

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
