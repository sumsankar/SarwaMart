import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Image,
  Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { Card } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { DetailScreenSkeleton, ListCardSkeleton } from '../../components/ui/Skeleton';
import { RoleBottomBar } from '../../components/ui/RoleBottomBar';
import { getSpeciesPhoto } from '../../components/ui/MarketCard';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { Button } from '../../components/ui/Button';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { purchaseDownpaymentState, purchasePillStatus } from '../../utils/directPurchase';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useT } from '../../i18n';
import { useAppStore } from '../../store/appStore';
import {
  AcceptBidResult,
  acceptSellerBid,
  cancelListing,
  getEffectiveListingStatus,
  getListingById,
  getReceivedDirectPurchases,
  getSellerSupplyLocationLabel,
  submitListingForApproval,
} from '../../services/sellerService';
import {
  counterBid,
  declineBidApi,
  getBidHistory,
  getBidsForListing,
} from '../../services/negotiationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const BID_FILTER_TABS = ['All', 'Needs action', 'Countered', 'Accepted', 'Declined'] as const;
type BidFilterTab = (typeof BID_FILTER_TABS)[number];

const fmtINR = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function computeDownpaymentSecondsLeft(dueAt?: string, acceptedAt?: string): number {
  if (dueAt) {
    const t = new Date(dueAt).getTime();
    if (!isNaN(t)) {
      return Math.max(0, Math.floor((t - Date.now()) / 1000));
    }
  }
  if (acceptedAt) {
    const t = new Date(acceptedAt).getTime();
    if (!isNaN(t)) {
      return Math.max(0, Math.floor((t + 60 * 60 * 1000 - Date.now()) / 1000));
    }
  }
  return 3600; // 60 minutes per confirmed Q1 decision
}

export const ItemDetailSellerScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const tr = useT();
  const { selectedItem, setSelectedItem, showToast, token, apiBaseUrl, user } = useAppStore();

  const listingIdParam =
    route.params?.listingId ||
    route.params?.item?.id ||
    selectedItem?.id ||
    selectedItem?.listingId;

  const [listing, setListing] = useState<any>(route.params?.item || selectedItem || null);
  const [bids, setBids] = useState<any[]>([]);
  const [directPurchases, setDirectPurchases] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [bidFilter, setBidFilter] = useState<BidFilterTab>('All');
  const [deskTab, setDeskTab] = useState<'bids' | 'details'>('bids');
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);

  // Counter-offer bottom sheet state (§7.4)
  const [counterTargetBid, setCounterTargetBid] = useState<any | null>(null);
  const [counterPrice, setCounterPrice] = useState<string>('');
  const [counterQty, setCounterQty] = useState<string>('');
  const [submittingCounter, setSubmittingCounter] = useState<boolean>(false);

  // Accept confirmation + 409 Partial Stock conflict modal + Deal Result sheet (§7.4 & §8)
  const [acceptTargetBid, setAcceptTargetBid] = useState<any | null>(null);
  const [submittingAccept, setSubmittingAccept] = useState<boolean>(false);
  const [conflictState, setConflictState] = useState<{
    bid: any;
    availableQuantity: number;
    requestedQuantity: number;
    message: string;
  } | null>(null);
  const [dealResult, setDealResult] = useState<AcceptBidResult | null>(null);

  // Bid History modal state (§7.4)
  const [historyTargetBid, setHistoryTargetBid] = useState<any | null>(null);
  const [historyEntries, setHistoryEntries] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  const supplyLocationLabel = getSellerSupplyLocationLabel(user);

  const loadAll = useCallback(
    async (isPull = false) => {
      if (!listingIdParam) {
        setLoading(false);
        return;
      }
      if (isPull) setRefreshing(true);
      else setLoading(true);

      const idStr = String(listingIdParam);

      try {
        const [listingData, bidsData] = await Promise.all([
          getListingById(token, apiBaseUrl, idStr).catch(() => null),
          getBidsForListing(token, apiBaseUrl, idStr).catch(() => ({ items: [] })),
        ]);

        const mergedListing = listingData ? { ...listing, ...listingData } : listing;
        if (mergedListing) {
          setListing(mergedListing);
          setSelectedItem(mergedListing);
        }

        // Parse bids
        const rawBids = Array.isArray(bidsData)
          ? bidsData
          : bidsData?.items || bidsData?.data || bidsData?.bids || [];
        const mappedBids = rawBids.map((b: any, idx: number) => {
          const bidId = String(b.id || b.bidId || idx);
          const buyerLabel =
            b.buyerCode ||
            b.anonymizedBuyer ||
            (b.buyerId ? `Buyer #${String(b.buyerId).slice(-4).toUpperCase()}` : `Buyer #${4100 + idx}`);
          const pricePerUnit = Number(b.counterPrice ?? b.pricePerUnit ?? b.bidPrice ?? b.price ?? 0);
          const quantity = Number(b.counterQuantity ?? b.quantity ?? b.quantityRequested ?? 0);
          const rawStatus = String(b.status || 'Pending');

          return {
            ...b,
            id: bidId,
            buyerLabel,
            pricePerUnit,
            quantity,
            totalAmount: pricePerUnit * quantity,
            status: rawStatus,
            note: b.note || b.message || b.remarks || '',
            createdAt: b.updatedAt || b.createdAt || 'Just now',
          };
        });
        setBids(mappedBids);

        // If Direct Sale listing, also load direct purchases (§7.5)
        const isDirect =
          Boolean(mergedListing?.isDirectSale) ||
          String(mergedListing?.saleType || '').toLowerCase() === 'directsale';
        if (isDirect) {
          const dpRes = await getReceivedDirectPurchases(token, apiBaseUrl, idStr, 1, 20);
          const rawDp = Array.isArray(dpRes)
            ? dpRes
            : dpRes?.items || dpRes?.data || [];
          setDirectPurchases(rawDp);
        }
      } catch (err) {
        console.warn('[ItemDetailSellerScreen] loadAll error:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [listingIdParam, token, apiBaseUrl] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const effectiveStatus = useMemo(() => getEffectiveListingStatus(listing), [listing]);
  const uom = listing?.uom || 'kg';
  const totalQty = Number(listing?.quantity ?? listing?.totalQuantity ?? 0);
  const remQty = Number(listing?.remainingQuantity ?? listing?.availableQuantity ?? totalQty);
  const allocatedQty = Math.max(0, Number((totalQty - remQty).toFixed(3)));
  const allocRatio = totalQty > 0 ? Math.min(1, Math.max(0, allocatedQty / totalQty)) : 0;
  const askingPrice = Number(listing?.askingPrice ?? listing?.pricePerUnit ?? listing?.priceNum ?? 0);
  const minBidQty = Number(listing?.minBidQuantity ?? 0);
  const isDirectSale =
    Boolean(listing?.isDirectSale) ||
    String(listing?.saleType || '').toLowerCase() === 'directsale';

  const imagesList: string[] = useMemo(() => {
    const arr: string[] = [];
    if (Array.isArray(listing?.images) && listing.images.length > 0) {
      const sorted = [...listing.images].sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));
      sorted.forEach((im: any) => {
        const u = im.url || im.imageUrl || im.thumbnailUrl;
        if (u && typeof u === 'string') arr.push(u);
      });
    }
    if (arr.length === 0 && listing?.primaryImageUrl && String(listing.primaryImageUrl).startsWith('http')) {
      arr.push(listing.primaryImageUrl);
    }
    if (arr.length === 0 && listing?.imageUrl && String(listing.imageUrl).startsWith('http')) {
      arr.push(listing.imageUrl);
    }
    return arr;
  }, [listing]);

  const expSecs = useMemo(() => {
    const expiresAt = listing?.expiresAt || listing?.expiryDate;
    if (!expiresAt) return 43200;
    return Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  }, [listing]);

  // Filter bids per §7.3
  const filteredBids = useMemo(() => {
    return bids.filter(b => {
      const s = String(b.status || '').toLowerCase().replace(/[\s_-]/g, '');
      if (bidFilter === 'All') return true;
      if (bidFilter === 'Needs action') {
        return s === 'pending' || s === 'open' || s === 'counteredbybuyer';
      }
      if (bidFilter === 'Countered') {
        return s.includes('counter');
      }
      if (bidFilter === 'Accepted') {
        return s === 'accepted' || s === 'partiallyaccepted';
      }
      if (bidFilter === 'Declined') {
        return s === 'declined' || s === 'rejected' || s === 'expired' || s === 'withdrawn';
      }
      return true;
    });
  }, [bids, bidFilter]);

  // Listing status actions
  const handleSubmitDraft = async () => {
    if (!listing?.id) return;
    try {
      await submitListingForApproval(token, apiBaseUrl, String(listing.id));
      showToast('Listing submitted for admin approval!', 'success');
      loadAll(true);
    } catch (err: any) {
      const msg = err.message || 'Failed to submit listing.';
      showToast(msg, 'error');
      Alert.alert('Submission Error', msg);
    }
  };

  const handleCancelListing = () => {
    if (!listing?.id) return;
    Alert.alert(
      'Cancel Listing?',
      `Are you sure you want to cancel remaining stock (${remQty} ${uom}) on this listing?`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelListing(token, apiBaseUrl, String(listing.id));
              showToast('Listing cancelled.', 'info');
              loadAll(true);
            } catch (err: any) {
              showToast(err.message || 'Could not cancel listing.', 'error');
            }
          },
        },
      ]
    );
  };

  // Bid Accept flow with HTTP 409 Partial Quantity Confirmation (§7.4 & §8)
  const executeAcceptBid = async (bid: any, confirmPartial = false) => {
    setSubmittingAccept(true);
    try {
      const res = await acceptSellerBid(token, apiBaseUrl, String(bid.id), confirmPartial);
      if (res.isConflict) {
        setAcceptTargetBid(null);
        setConflictState({
          bid,
          availableQuantity: Number(res.availableQuantity ?? remQty),
          requestedQuantity: Number(res.requestedQuantity ?? bid.quantity),
          message:
            res.message ||
            `This bid asks for ${bid.quantity} ${uom}, but only ${remQty} ${uom} is left. Accept for ${remQty} ${uom}?`,
        });
        return;
      }

      setAcceptTargetBid(null);
      setConflictState(null);
      const finalQty = Number(res.quantityFinal ?? (confirmPartial ? remQty : bid.quantity));
      const subtotal = Number(res.subtotal ?? finalQty * bid.pricePerUnit);
      const sellerReceivable = Number(res.sellerReceivable ?? subtotal * 0.975);
      const dpAmount = Number(res.downpaymentAmount ?? subtotal * 0.1);

      setDealResult({
        ...res,
        quantityFinal: finalQty,
        subtotal,
        sellerReceivable,
        downpaymentAmount: dpAmount,
      });
      showToast('Bid accepted! Buyer has 60 minutes to pay downpayment.', 'success');
      loadAll(true);
    } catch (err: any) {
      showToast(err.message || 'Could not accept bid.', 'error');
    } finally {
      setSubmittingAccept(false);
    }
  };

  // Bid Counter flow (§7.4)
  const openCounterSheet = (bid: any) => {
    setCounterTargetBid(bid);
    setCounterPrice(String(bid.pricePerUnit || askingPrice));
    setCounterQty(String(Math.min(bid.quantity || remQty, remQty)));
  };

  const handleSubmitCounter = async () => {
    if (!counterTargetBid) return;
    const p = parseFloat(counterPrice);
    const q = parseFloat(counterQty);
    if (isNaN(p) || p <= 0) {
      showToast('Enter a counter price greater than ₹0.', 'error');
      return;
    }
    if (isNaN(q) || q <= 0 || q > remQty) {
      showToast(`Quantity must be between 1 and ${remQty} ${uom}.`, 'error');
      return;
    }

    setSubmittingCounter(true);
    try {
      await counterBid(token, apiBaseUrl, String(counterTargetBid.id), {
        pricePerUnit: p,
        quantity: q,
      });
      showToast(`Counter-offer (₹${p}/${uom} · ${q} ${uom}) sent to ${counterTargetBid.buyerLabel}!`, 'success');
      setCounterTargetBid(null);
      loadAll(true);
    } catch (err: any) {
      showToast(err.message || 'Could not send counter-offer.', 'error');
    } finally {
      setSubmittingCounter(false);
    }
  };

  // Bid Decline flow (§7.4)
  const handleDeclineBid = (bid: any) => {
    Alert.alert(
      'Decline Bid?',
      `Decline ${bid.buyerLabel}'s bid of ₹${bid.pricePerUnit}/${uom} for ${bid.quantity} ${uom}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Decline Bid',
          style: 'destructive',
          onPress: async () => {
            try {
              await declineBidApi(token, apiBaseUrl, String(bid.id));
              showToast('Bid declined.', 'info');
              loadAll(true);
            } catch (err: any) {
              showToast(err.message || 'Could not decline bid.', 'error');
            }
          },
        },
      ]
    );
  };

  // Bid History timeline sheet (§7.4)
  const openBidHistory = async (bid: any) => {
    setHistoryTargetBid(bid);
    setLoadingHistory(true);
    setHistoryEntries([]);
    try {
      const data = await getBidHistory(token, apiBaseUrl, String(bid.id));
      const list = Array.isArray(data)
        ? data
        : data?.items || data?.history || data?.events || [];
      setHistoryEntries(list);
    } catch (e) {
      setHistoryEntries([
        {
          action: 'Bid Placed',
          actor: bid.buyerLabel,
          pricePerUnit: bid.pricePerUnit,
          quantity: bid.quantity,
          timestamp: bid.createdAt,
        },
      ]);
    } finally {
      setLoadingHistory(false);
    }
  };

  if (!listing && loading) {
    return (
      <View style={styles.container}>
        <AppBar />
        <LinearGradient
          colors={['#0A3A82', '#104698', '#0A2758']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCrest}
        >
          <View style={styles.crestTopRow}>
            <TouchableOpacity
              style={styles.backGlassBtn}
              onPress={() => nav.goBack()}
              activeOpacity={0.8}
            >
              <Icon name="back" size={18} color="#FFFFFF" />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.crestEyebrow}>{tr('BIDS & LOT DESK')}</Text>
              <Text style={styles.crestTitle}>{tr('Loading Lot…')}</Text>
            </View>
          </View>
        </LinearGradient>
        <ScrollView showsVerticalScrollIndicator={false}>
          <DetailScreenSkeleton withHeroImage />
        </ScrollView>
        <RoleBottomBar activeTab="My Listings" />
      </View>
    );
  }

  const heroThumbUri = imagesList.length > 0 ? imagesList[0] : null;
  const fallbackSpeciesImg = getSpeciesPhoto(
    listing?.subcategoryName || listing?.sub || listing?.name
  );
  const highestBidPrice = bids.reduce(
    (max, b) => (Number(b.pricePerUnit || 0) > max ? Number(b.pricePerUnit || 0) : max),
    0
  );
  const actionableBidsCount = bids.filter(b => {
    const s = String(b.status || '').toLowerCase().replace(/[\s_-]/g, '');
    return s === 'pending' || s === 'open' || s === 'counteredbybuyer';
  }).length;
  const totalOrdersCount = isDirectSale ? directPurchases.length + bids.length : bids.length;

  return (
    <View style={styles.container}>
      <AppBar />

      {/* Curved Royal Marine Navy Bids & Lot Command Crest */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <View style={styles.crestTopRow}>
          <TouchableOpacity
            style={styles.backGlassBtn}
            onPress={() => nav.goBack()}
            activeOpacity={0.8}
          >
            <Icon name="back" size={18} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.crestEyebrow} numberOfLines={1}>
              {listing?.itemNo ? `${listing.itemNo} · ${tr('BIDS DESK')}` : tr('INCOMING BIDS & LOT DESK')}
            </Text>
            <Text style={styles.crestTitle} numberOfLines={1}>
              {listing?.name || listing?.productName || tr('Listing Bids')}
            </Text>
          </View>
          <StatusPill status={effectiveStatus} />
        </View>

        {/* Compact Lot Summary Strip inside Crest */}
        <View style={styles.crestLotStrip}>
          <View style={styles.crestThumbWrap}>
            {heroThumbUri ? (
              <Image source={{ uri: heroThumbUri }} style={styles.crestThumbImg} />
            ) : fallbackSpeciesImg ? (
              <Image source={fallbackSpeciesImg} style={styles.crestThumbImg} />
            ) : (
              <Text style={{ fontSize: 22 }}>
                {productIcon(listing?.subcategoryName || listing?.sub || listing?.name)}
              </Text>
            )}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.crestCatLine} numberOfLines={1}>
              {[listing?.categoryName, listing?.subcategoryName || listing?.sub]
                .filter(Boolean)
                .join(' · ') || 'Fresh Lot'}
            </Text>
            <View style={styles.crestMetaInline}>
              <Text style={styles.crestAskPrice}>
                ₹{askingPrice.toLocaleString('en-IN')}/{uom}
              </Text>
              <Text style={styles.crestDot}>·</Text>
              <Text style={styles.crestStockText}>
                {remQty}/{totalQty} {uom} left
              </Text>
            </View>
          </View>
          {(effectiveStatus === 'Live' || effectiveStatus === 'PartiallyAllocated') ? (
            <CountdownTimer seedSeconds={expSecs} compact />
          ) : null}
        </View>

        {/* Embedded Desk Switcher: Incoming Bids vs Lot Details */}
        <View style={styles.deskSegmentBar}>
          <TouchableOpacity
            style={[styles.deskSegBtn, deskTab === 'bids' && styles.deskSegBtnActive]}
            onPress={() => setDeskTab('bids')}
            activeOpacity={0.85}
          >
            <Icon
              name="gavel"
              size={13}
              color={deskTab === 'bids' ? T.navy : 'rgba(255,255,255,0.88)'}
            />
            <Text style={[styles.deskSegText, deskTab === 'bids' && styles.deskSegTextActive]}>
              {tr(isDirectSale ? 'Orders & Bids' : 'Incoming Bids')}
            </Text>
            <View
              style={[
                styles.deskSegCount,
                deskTab === 'bids' ? styles.deskSegCountActive : styles.deskSegCountIdle,
              ]}
            >
              <Text
                style={[
                  styles.deskSegCountText,
                  deskTab === 'bids' && { color: '#FFFFFF' },
                ]}
              >
                {totalOrdersCount}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.deskSegBtn, deskTab === 'details' && styles.deskSegBtnActive]}
            onPress={() => setDeskTab('details')}
            activeOpacity={0.85}
          >
            <Icon
              name="package"
              size={13}
              color={deskTab === 'details' ? T.navy : 'rgba(255,255,255,0.88)'}
            />
            <Text style={[styles.deskSegText, deskTab === 'details' && styles.deskSegTextActive]}>
              {tr('Lot Details & Specs')}
            </Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 28 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadAll(true)}
            tintColor={T.navy}
          />
        }
      >
        {deskTab === 'details' && (
          <>
        {/* §7.3.1 Image Carousel with Species Photo Fallback */}
        <View style={styles.heroWrap}>
          {imagesList.length > 0 ? (
            <>
              <Image source={{ uri: imagesList[activePhotoIdx] || imagesList[0] }} style={styles.heroImage} />
              {imagesList.length > 1 && (
                <View style={styles.thumbStrip}>
                  {imagesList.map((uri, i) => (
                    <TouchableOpacity
                      key={uri + i}
                      onPress={() => setActivePhotoIdx(i)}
                      style={[styles.miniThumb, activePhotoIdx === i && styles.miniThumbActive]}
                    >
                      <Image source={{ uri }} style={styles.miniThumbImg} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          ) : fallbackSpeciesImg ? (
            <Image
              source={fallbackSpeciesImg}
              style={styles.heroImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.heroEmojiBox}>
              <Text style={styles.heroEmoji}>
                {productIcon(listing?.subcategoryName || listing?.sub || listing?.name)}
              </Text>
            </View>
          )}
        </View>

        {/* §7.3.2 Status Banner */}
        <View style={styles.body}>
          {effectiveStatus === 'Draft' && (
            <View style={[styles.statusBanner, { backgroundColor: '#F3F4F6', borderColor: '#D1D5DB' }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>Draft — submit when ready</Text>
                <Text style={styles.bannerSub}>Review details or submit for admin approval.</Text>
              </View>
              <View style={styles.bannerBtns}>
                <Button
                  label="Edit"
                  size="sm"
                  variant="secondary"
                  onPress={() =>
                    nav.navigate('CreateItem', {
                      mode: 'edit',
                      listingId: String(listing.id),
                      initialListing: listing,
                    })
                  }
                />
                <Button label="Submit" size="sm" onPress={handleSubmitDraft} />
              </View>
            </View>
          )}

          {effectiveStatus === 'PendingApproval' && (
            <View style={[styles.statusBanner, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
              <Icon name="clock" size={18} color={T.amber} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.bannerTitle, { color: '#B45309' }]}>
                  Submitted — awaiting admin approval
                </Text>
                <Text style={styles.bannerSub}>
                  You can still edit or cancel before an admin approves it.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.smallEditBtn}
                onPress={() =>
                  nav.navigate('CreateItem', {
                    mode: 'edit',
                    listingId: String(listing.id),
                    initialListing: listing,
                  })
                }
              >
                <Text style={styles.smallEditBtnText}>Edit</Text>
              </TouchableOpacity>
            </View>
          )}

          {(effectiveStatus === 'Live' || effectiveStatus === 'PartiallyAllocated') && (
            <View style={[styles.statusBanner, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Icon name="checkCircle" size={18} color={T.green} />
                <View>
                  <Text style={[styles.bannerTitle, { color: '#065F46' }]}>
                    {effectiveStatus === 'PartiallyAllocated' ? 'Partially Sold · Live' : 'Live on Marketplace'}
                  </Text>
                  <Text style={styles.bannerSub}>Expires in</Text>
                </View>
              </View>
              <CountdownTimer seedSeconds={expSecs} compact />
            </View>
          )}

          {effectiveStatus === 'Rejected' && (
            <View style={[styles.statusBanner, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]}>
              <Icon name="alert" size={18} color={T.danger} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.bannerTitle, { color: '#991B1B' }]}>Listing Rejected</Text>
                <Text style={[styles.bannerSub, { color: '#B91C1C' }]}>
                  {listing?.rejectionReason || listing?.adminNote || 'Please review specs and duplicate as a new listing.'}
                </Text>
              </View>
              <Button
                label="Duplicate"
                size="sm"
                onPress={() =>
                  nav.navigate('CreateItem', {
                    mode: 'duplicate',
                    listingId: String(listing.id),
                    initialListing: listing,
                  })
                }
              />
            </View>
          )}

          {effectiveStatus === 'Expired' && (
            <View style={[styles.statusBanner, { backgroundColor: '#FFE4E6', borderColor: '#FECDD3' }]}>
              <Icon name="clock" size={18} color="#BE123C" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.bannerTitle, { color: '#9F1239' }]}>Listing Expired</Text>
                <Text style={styles.bannerSub}>Duplicate to relist with fresh validity.</Text>
              </View>
              <Button
                label="Duplicate"
                size="sm"
                onPress={() =>
                  nav.navigate('CreateItem', {
                    mode: 'duplicate',
                    listingId: String(listing.id),
                    initialListing: listing,
                  })
                }
              />
            </View>
          )}

          {/* §7.3.3 Title, Price & Quantity Allocation Progress Bar */}
          <Card style={styles.sectionCard}>
            <View style={styles.titleRow}>
              <View style={{ flex: 1 }}>
                {listing?.itemNo ? (
                  <Text style={styles.itemNoLabel}>{listing.itemNo}</Text>
                ) : null}
                <Text style={styles.productTitle}>{listing?.name || listing?.productName}</Text>
                <Text style={styles.categorySub}>
                  {[listing?.categoryName, listing?.subcategoryName || listing?.sub]
                    .filter(Boolean)
                    .join(' → ')}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.askingLabel}>ASKING PRICE</Text>
                <Text style={styles.askingPrice}>
                  ₹{askingPrice.toLocaleString('en-IN')}/{uom}
                </Text>
                <Text style={styles.totalValSub}>
                  Total: {fmtINR(totalQty * askingPrice)}
                </Text>
              </View>
            </View>

            {/* Quantity Allocation Progress Bar */}
            <View style={styles.allocBox}>
              <View style={styles.allocHeaderRow}>
                <Text style={styles.allocSoldText}>
                  {allocatedQty} {uom} sold
                </Text>
                <Text style={styles.allocRemText}>
                  {remQty} {uom} remaining of {totalQty} {uom}
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.round(allocRatio * 100)}%` }]} />
              </View>
            </View>

            {listing?.description ? (
              <Text style={styles.descText}>{listing.description}</Text>
            ) : null}
          </Card>

          {/* §7.3.4 Specs & Dynamic Dimensions Table */}
          <Card style={styles.sectionCard}>
            <Text style={styles.cardTitle}>Product Specifications & Rules</Text>
            <View style={styles.specsGrid}>
              {[
                ['Freshness', listing?.freshness || 'FreshOnIce'],
                ['Grade', `Grade ${listing?.grade || 'A'}`],
                [supplyLocationLabel, listing?.region || listing?.location || 'Mapped Port/Farm'],
                ['Sale Type', isDirectSale ? 'Direct Sale (Fixed Price)' : 'Open for Bids'],
                ['Partial Bids', listing?.allowPartialBids !== false ? 'Allowed' : 'Full Qty Only'],
                ...(minBidQty > 0 ? [['Min Bid Quantity', `${minBidQty} ${uom}`]] : []),
                ['Validity Window', `${listing?.validityHours || 24} hours`],
              ].map(([k, v]) => (
                <View key={k} style={styles.specCell}>
                  <Text style={styles.specKey}>{k}</Text>
                  <Text style={styles.specVal}>{v}</Text>
                </View>
              ))}

              {/* Dynamic Subcategory Dimensions */}
              {Array.isArray(listing?.dimensions) &&
                listing.dimensions.map((d: any, idx: number) => (
                  <View key={d.id || idx} style={styles.specCell}>
                    <Text style={styles.specKey}>
                      {d.dimensionName || d.name || d.label || `Spec ${idx + 1}`}
                    </Text>
                    <Text style={styles.specVal}>{String(d.value ?? '—')}</Text>
                  </View>
                ))}
            </View>

            {(effectiveStatus === 'Live' || effectiveStatus === 'PartiallyAllocated') && (
              <TouchableOpacity style={styles.cancelStockLink} onPress={handleCancelListing}>
                <Icon name="trash" size={14} color={T.danger} />
                <Text style={styles.cancelStockLinkText}>Cancel remaining unallocated stock</Text>
              </TouchableOpacity>
            )}
          </Card>
        </View>
          </>
        )}

        {deskTab === 'bids' && (
          <View style={styles.body}>
            {/* Executive 3-Metric Bid Pulse Strip */}
            <View style={styles.bidPulseRow}>
              <View style={[styles.bidPulseCell, styles.bidPulseBorder]}>
                <Text style={styles.bidPulseLabel}>HIGHEST OFFER</Text>
                <Text style={[styles.bidPulseVal, { color: T.navy }]} numberOfLines={1}>
                  {highestBidPrice > 0
                    ? `₹${highestBidPrice.toLocaleString('en-IN')}/${uom}`
                    : '—'}
                </Text>
              </View>
              <View style={[styles.bidPulseCell, styles.bidPulseBorder]}>
                <Text style={styles.bidPulseLabel}>NEEDS ACTION</Text>
                <Text
                  style={[
                    styles.bidPulseVal,
                    { color: actionableBidsCount > 0 ? '#D97706' : T.text2 },
                  ]}
                  numberOfLines={1}
                >
                  {actionableBidsCount} {actionableBidsCount === 1 ? 'bid' : 'bids'}
                </Text>
              </View>
              <View style={styles.bidPulseCell}>
                <Text style={styles.bidPulseLabel}>STOCK LEFT</Text>
                <Text style={[styles.bidPulseVal, { color: T.green }]} numberOfLines={1}>
                  {remQty} {uom}
                </Text>
              </View>
            </View>

          {/* §7.5 Direct Purchase Orders (when isDirectSale == true) */}
          {isDirectSale && (
            <View style={styles.bidsBlock}>
              <Text style={styles.sectionHeading}>
                Direct Purchase Orders ({directPurchases.length})
              </Text>
              {directPurchases.length === 0 ? (
                <Card style={styles.emptyBidsCard}>
                  <Text style={styles.mutedText}>
                    No direct purchase orders yet. Buyers can purchase directly at ₹{askingPrice}/{uom}.
                  </Text>
                </Card>
              ) : (
                directPurchases.map((dp: any, idx: number) => {
                  const buyerCode =
                    dp.buyerCode ||
                    (dp.buyerId ? `Buyer #${String(dp.buyerId).slice(-4).toUpperCase()}` : `Buyer #${5100 + idx}`);
                  const qty = Number(dp.quantityPurchased ?? dp.quantity ?? 0);
                  const price = Number(dp.pricePerUnit ?? askingPrice);
                  const dpState = purchaseDownpaymentState(dp.downpaymentStatus);
                  const dpSecs = dpState === 'due' ? computeDownpaymentSecondsLeft(dp.downpaymentDueAt, dp.createdAt) : 0;
                  return (
                    <Card key={dp.id || idx} style={styles.bidCard}>
                      <View style={styles.bidTopRow}>
                        <View>
                          <Text style={styles.buyerNameText}>{buyerCode}</Text>
                          <Text style={styles.bidSubMeta}>
                            Direct Purchase · {qty} {uom} × ₹{price}/{uom}
                          </Text>
                        </View>
                        <StatusPill status={purchasePillStatus(dpState)} />
                      </View>
                      {dpSecs > 0 && (
                        <View style={styles.dealCountdownStrip}>
                          <Icon name="clock" size={14} color={T.amber} />
                          <Text style={styles.dealCountdownLabel}>Downpayment due in</Text>
                          <CountdownTimer seedSeconds={dpSecs} compact />
                        </View>
                      )}
                    </Card>
                  );
                })
              )}
            </View>
          )}

          {/* §7.3.5 Bids Received Section */}
          <View style={styles.bidsBlock}>
            <View style={styles.bidsHeaderRow}>
              <Text style={styles.sectionHeading}>Bids Received ({bids.length})</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.bidFilterScroll}
            >
              {BID_FILTER_TABS.map(tab => {
                const active = bidFilter === tab;
                return (
                  <TouchableOpacity
                    key={tab}
                    style={[styles.bidFilterChip, active && styles.bidFilterChipActive]}
                    onPress={() => setBidFilter(tab)}
                  >
                    <Text style={[styles.bidFilterText, active && styles.bidFilterTextActive]}>
                      {tab}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {filteredBids.length === 0 ? (
              <Card style={styles.emptyBidsCard}>
                <Icon name="gavel" size={24} color={T.text3} />
                <Text style={styles.emptyBidsTitle}>No matching bids</Text>
                <Text style={styles.mutedText}>
                  Incoming buyer bids and counter-offers on this listing appear here.
                </Text>
              </Card>
            ) : (
              filteredBids.map(bid => {
                const cleanSt = String(bid.status || 'Pending').toLowerCase().replace(/[\s_-]/g, '');
                const isActionable =
                  cleanSt === 'pending' || cleanSt === 'open' || cleanSt === 'counteredbybuyer';
                const isCounteredBySeller = cleanSt === 'counteredbyseller';
                const isAccepted = cleanSt === 'accepted' || cleanSt === 'partiallyaccepted';

                const priceDiffPct =
                  askingPrice > 0
                    ? Math.round(((bid.pricePerUnit - askingPrice) / askingPrice) * 100)
                    : 0;
                const belowMinBid = minBidQty > 0 && bid.quantity < minBidQty;
                const dpSecs = isAccepted
                  ? computeDownpaymentSecondsLeft(bid.downpaymentDueAt, bid.acceptedAt || bid.updatedAt)
                  : 0;
                const isTopOffer =
                  highestBidPrice > 0 &&
                  Number(bid.pricePerUnit) === highestBidPrice &&
                  (isActionable || isAccepted);
                const accentStripe = isAccepted
                  ? T.green
                  : isActionable
                  ? T.amber
                  : isCounteredBySeller
                  ? '#7C3AED'
                  : '#94A3B8';
                const buyerInitials = String(bid.buyerLabel || 'B')
                  .replace(/[^A-Za-z0-9]/g, '')
                  .slice(0, 2)
                  .toUpperCase();

                return (
                  <View key={bid.id} style={styles.modernBidCard}>
                    <View style={[styles.bidAccentBar, { backgroundColor: accentStripe }]} />
                    <View style={styles.modernBidInner}>
                      <View style={styles.bidTopRow}>
                        <View style={styles.buyerAvatarBadge}>
                          <Text style={styles.buyerAvatarText}>{buyerInitials || 'BY'}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={styles.buyerNameText}>{bid.buyerLabel}</Text>
                            {isTopOffer && (
                              <View style={styles.topOfferPill}>
                                <Icon name="star" size={10} color="#B45309" />
                                <Text style={styles.topOfferText}>Top Offer</Text>
                              </View>
                            )}
                            {belowMinBid && (
                              <View style={styles.minBidWarnBadge}>
                                <Icon name="alert" size={10} color={T.danger} />
                                <Text style={styles.minBidWarnText}>
                                  Below min ({minBidQty} {uom})
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.bidTimestamp}>{bid.createdAt}</Text>
                        </View>
                        <StatusPill status={bid.status} role="seller" />
                      </View>

                      {/* Bid Price & Quantity Box */}
                      <View style={styles.bidOfferBox}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.bidOfferLabel}>OFFER PRICE</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                            <Text style={styles.bidOfferPrice}>
                              ₹{bid.pricePerUnit.toLocaleString('en-IN')}/{uom}
                            </Text>
                            {askingPrice > 0 && (
                              <View
                                style={[
                                  styles.diffPill,
                                  {
                                    backgroundColor:
                                      priceDiffPct >= 0
                                        ? '#DCFCE7'
                                        : priceDiffPct >= -5
                                        ? '#FEF3C7'
                                        : '#FEE2E2',
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.diffBadgeText,
                                    {
                                      color:
                                        priceDiffPct >= 0
                                          ? '#15803D'
                                          : priceDiffPct >= -5
                                          ? '#B45309'
                                          : '#B91C1C',
                                    },
                                  ]}
                                >
                                  {priceDiffPct > 0
                                    ? `+${priceDiffPct}%`
                                    : priceDiffPct === 0
                                    ? 'Ask match'
                                    : `${priceDiffPct}%`}
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>
                        <View style={styles.bidOfferDivider} />
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.bidOfferLabel}>QTY & TOTAL</Text>
                          <Text style={styles.bidOfferQty}>
                            {bid.quantity} {uom}
                          </Text>
                          <Text style={styles.bidOfferTotal}>{fmtINR(bid.totalAmount)}</Text>
                        </View>
                      </View>

                      {bid.note ? (
                        <View style={styles.bidNoteBox}>
                          <Icon name="msgCircle" size={12} color={T.text3} />
                          <Text style={styles.bidNote}>“{bid.note}”</Text>
                        </View>
                      ) : null}

                      {/* §8 F5: Active Deal & 60-Min Downpayment Window Card when Accepted */}
                      {isAccepted && (
                        <View style={styles.acceptedDealBox}>
                          <View style={styles.acceptedDealTop}>
                            <Icon name="clock" size={15} color={T.amber} />
                            <Text style={styles.acceptedDealTitle}>
                              Awaiting Buyer Downpayment (60-min window)
                            </Text>
                          </View>
                          <View style={styles.acceptedDealRow}>
                            <Text style={styles.acceptedDealMeta}>
                              Your Net Receivable: {fmtINR(bid.sellerReceivable ?? bid.totalAmount * 0.975)}
                            </Text>
                            <CountdownTimer seedSeconds={dpSecs} compact />
                          </View>
                        </View>
                      )}

                      {/* Waiting Banner when CounteredBySeller */}
                      {isCounteredBySeller && (
                        <View style={styles.waitingBuyerStrip}>
                          <Icon name="clock" size={13} color="#6B21A8" />
                          <Text style={styles.waitingBuyerText}>
                            Waiting for buyer’s response to your counter (₹{bid.pricePerUnit}/{uom})
                          </Text>
                        </View>
                      )}

                      {/* §7.4 Bid Action Buttons */}
                      {isActionable && (
                        <View style={styles.bidActionsRow}>
                          <TouchableOpacity
                            style={styles.bidActWrap}
                            activeOpacity={0.86}
                            onPress={() => setAcceptTargetBid(bid)}
                          >
                            <LinearGradient
                              colors={['#008A24', '#006B1C']}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 0 }}
                              style={styles.bidActBtn}
                            >
                              <Icon name="check" size={14} color="#fff" />
                              <Text style={styles.bidActBtnText}>Accept</Text>
                            </LinearGradient>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.bidActWrap}
                            activeOpacity={0.86}
                            onPress={() => openCounterSheet(bid)}
                          >
                            <LinearGradient
                              colors={['#FFA000', '#E58E00']}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 0 }}
                              style={styles.bidActBtn}
                            >
                              <Icon name="repeat" size={14} color="#fff" />
                              <Text style={styles.bidActBtnText}>Counter</Text>
                            </LinearGradient>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.bidDeclineBtn}
                            activeOpacity={0.82}
                            onPress={() => handleDeclineBid(bid)}
                          >
                            <Icon name="x" size={14} color={T.danger} />
                            <Text style={styles.bidDeclineBtnText}>Decline</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* Secondary Footer: History + Open Chat */}
                      <View style={styles.bidSecondaryFooter}>
                        <TouchableOpacity
                          style={styles.historyPillBtn}
                          activeOpacity={0.8}
                          onPress={() => openBidHistory(bid)}
                        >
                          <Icon name="clock" size={12} color={T.text2} />
                          <Text style={styles.historyPillText}>History</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.chatPillBtn}
                          activeOpacity={0.8}
                          onPress={() =>
                            nav.navigate('Negotiation', {
                              sourceType: 1,
                              sourceId: String(bid.id),
                              counterpartyName: bid.buyerLabel,
                              itemTitle: `${listing?.name || 'Listing'} · ${bid.quantity} ${uom}`,
                              unit: uom,
                              initialPrice: bid.pricePerUnit,
                              initialQuantity: bid.quantity,
                            })
                          }
                        >
                          <Icon name="msgCircle" size={12} color={T.navy} />
                          <Text style={styles.chatPillText}>Negotiate Chat</Text>
                          <Icon name="chevronR" size={12} color={T.navy} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
          </View>
        )}
      </ScrollView>

      <RoleBottomBar activeTab="My Listings" />

      {/* ====================================================================
          Accept Bid Confirmation Bottom Sheet (§7.4)
         ==================================================================== */}
      <Modal
        visible={Boolean(acceptTargetBid)}
        transparent
        animationType="slide"
        onRequestClose={() => setAcceptTargetBid(null)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setAcceptTargetBid(null)}
          />
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Accept Bid & Create Deal</Text>
            <Text style={styles.modalSubtitle}>
              Confirm accepting {acceptTargetBid?.buyerLabel}’s offer
            </Text>

            {acceptTargetBid && (
              <View style={styles.breakdownBox}>
                {[
                  ['Buyer', acceptTargetBid.buyerLabel],
                  ['Quantity', `${acceptTargetBid.quantity} ${uom}`],
                  ['Agreed Unit Price', `₹${acceptTargetBid.pricePerUnit}/${uom}`],
                  ['Gross Subtotal', fmtINR(acceptTargetBid.totalAmount)],
                  ['Est. Seller Receivable', fmtINR(acceptTargetBid.totalAmount * 0.975)],
                  ['Buyer Downpayment Window', '60 minutes from acceptance'],
                ].map(([k, v], i) => (
                  <View key={k} style={[styles.breakdownRow, i > 0 && styles.breakdownRowBorder]}>
                    <Text style={styles.breakdownKey}>{k}</Text>
                    <Text style={styles.breakdownVal}>{v}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="secondary"
                onPress={() => setAcceptTargetBid(null)}
                style={{ flex: 1 }}
              />
              <Button
                label={submittingAccept ? 'Accepting…' : 'Confirm & Accept'}
                disabled={submittingAccept}
                onPress={() => acceptTargetBid && executeAcceptBid(acceptTargetBid, false)}
                style={{ flex: 1.4 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* ====================================================================
          HTTP 409 Partial Quantity Confirmation Modal (§7.4)
         ==================================================================== */}
      <Modal
        visible={Boolean(conflictState)}
        transparent
        animationType="fade"
        onRequestClose={() => setConflictState(null)}
      >
        <View style={styles.modalOverlayCenter}>
          <View style={styles.dialogCard}>
            <View style={styles.dialogHeader}>
              <Icon name="alert" size={20} color={T.amber} />
              <Text style={styles.dialogTitle}>Partial Quantity Confirmation</Text>
            </View>
            <Text style={styles.dialogBody}>
              This bid asks for{' '}
              <Text style={{ fontWeight: '800' }}>
                {conflictState?.requestedQuantity} {uom}
              </Text>
              , but only{' '}
              <Text style={{ fontWeight: '800' }}>
                {conflictState?.availableQuantity} {uom}
              </Text>{' '}
              is left on your listing. Accept for{' '}
              <Text style={{ fontWeight: '800' }}>
                {conflictState?.availableQuantity} {uom}
              </Text>
              ?
            </Text>
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="secondary"
                onPress={() => setConflictState(null)}
                style={{ flex: 1 }}
              />
              <Button
                label={
                  submittingAccept
                    ? 'Accepting…'
                    : `Accept ${conflictState?.availableQuantity} ${uom}`
                }
                disabled={submittingAccept}
                onPress={() => conflictState && executeAcceptBid(conflictState.bid, true)}
                style={{ flex: 1.4 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* ====================================================================
          Deal Result Sheet (§7.4 & §8)
         ==================================================================== */}
      <Modal
        visible={Boolean(dealResult)}
        transparent
        animationType="slide"
        onRequestClose={() => setDealResult(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={{ alignItems: 'center', gap: 6, marginBottom: 12 }}>
              <View style={styles.successBadgeCircle}>
                <Icon name="checkCircle" size={28} color={T.green} />
              </View>
              <Text style={styles.modalTitle}>Deal Created — Awaiting Downpayment</Text>
              <Text style={styles.modalSubtitle}>
                Stock has been reserved. The buyer has 60 minutes to settle the downpayment.
              </Text>
            </View>

            {dealResult && (
              <View style={styles.breakdownBox}>
                {[
                  ['Deal Reference', String(dealResult.dealId || 'Generated')],
                  ['Final Quantity Reserved', `${dealResult.quantityFinal} ${uom}`],
                  ['Deal Subtotal', fmtINR(Number(dealResult.subtotal || 0))],
                  ['Your Net Receivable', fmtINR(Number(dealResult.sellerReceivable || 0))],
                  ['Buyer Downpayment Required', fmtINR(Number(dealResult.downpaymentAmount || 0))],
                ].map(([k, v], i) => (
                  <View key={k} style={[styles.breakdownRow, i > 0 && styles.breakdownRowBorder]}>
                    <Text style={styles.breakdownKey}>{k}</Text>
                    <Text style={styles.breakdownVal}>{v}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={[styles.dealCountdownStrip, { marginVertical: 12 }]}>
              <Icon name="clock" size={15} color={T.amber} />
              <Text style={styles.dealCountdownLabel}>Buyer downpayment countdown:</Text>
              <CountdownTimer
                seedSeconds={computeDownpaymentSecondsLeft(
                  dealResult?.downpaymentDueAt,
                  dealResult?.acceptedAt
                )}
                compact
              />
            </View>

            <Button label="Done" fullWidth onPress={() => setDealResult(null)} />
          </View>
        </View>
      </Modal>

      {/* ====================================================================
          Counter-Offer Bottom Sheet (§7.4)
         ==================================================================== */}
      <Modal
        visible={Boolean(counterTargetBid)}
        transparent
        animationType="slide"
        onRequestClose={() => setCounterTargetBid(null)}
      >
        <View
          style={[styles.modalOverlay, { paddingBottom: effectiveBottomInset }]}
          onLayout={onContainerLayout}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setCounterTargetBid(null)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetTopBar}>
              <Text style={styles.modalTitle}>Send Counter-Offer</Text>
              <TouchableOpacity onPress={() => setCounterTargetBid(null)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>
              Countering {counterTargetBid?.buyerLabel} (Offered ₹{counterTargetBid?.pricePerUnit}/{uom} for {counterTargetBid?.quantity} {uom})
            </Text>

            <View style={{ gap: 12, marginVertical: 14 }}>
              <View>
                <Text style={styles.fieldLabel}>Counter Price per {uom} (₹) *</Text>
                <TextInput
                  value={counterPrice}
                  onChangeText={setCounterPrice}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 310"
                  style={styles.sheetInput}
                />
              </View>
              <View>
                <Text style={styles.fieldLabel}>
                  Quantity ({uom}) * (Max remaining: {remQty} {uom})
                </Text>
                <TextInput
                  value={counterQty}
                  onChangeText={setCounterQty}
                  keyboardType="decimal-pad"
                  placeholder={`Max ${remQty}`}
                  style={styles.sheetInput}
                />
              </View>
            </View>

            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="secondary"
                onPress={() => setCounterTargetBid(null)}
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
      </Modal>

      {/* ====================================================================
          Bid History Timeline Bottom Sheet (§7.4)
         ==================================================================== */}
      <Modal
        visible={Boolean(historyTargetBid)}
        transparent
        animationType="slide"
        onRequestClose={() => setHistoryTargetBid(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { maxHeight: '70%' }]}>
            <View style={styles.sheetTopBar}>
              <Text style={styles.modalTitle}>
                Bid History · {historyTargetBid?.buyerLabel}
              </Text>
              <TouchableOpacity onPress={() => setHistoryTargetBid(null)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>

            {loadingHistory ? (
              <ListCardSkeleton count={3} compact style={{ paddingHorizontal: 0 }} />
            ) : (
              <ScrollView style={{ marginVertical: 12 }}>
                {historyEntries.map((ev: any, idx: number) => (
                  <View key={idx} style={styles.historyRow}>
                    <View style={styles.historyDot} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.historyAction}>
                        {ev.action || ev.status || ev.eventType || 'Offer Event'}
                      </Text>
                      <Text style={styles.historyDetail}>
                        ₹{ev.pricePerUnit ?? historyTargetBid?.pricePerUnit}/{uom} ·{' '}
                        {ev.quantity ?? historyTargetBid?.quantity} {uom}
                      </Text>
                      <Text style={styles.historyTime}>
                        {ev.timestamp || ev.createdAt || 'Recorded'}
                      </Text>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  mutedText: { fontSize: 13, color: T.text3, textAlign: 'center' },

  heroCrest: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 11,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 6,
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
  crestTitle: { fontSize: 18, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.2 },
  crestLotStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  crestThumbWrap: {
    width: 44,
    height: 44,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crestThumbImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  crestCatLine: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.78)' },
  crestMetaInline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  crestAskPrice: { fontSize: 14.5, fontWeight: '900', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  crestDot: { fontSize: 12, color: 'rgba(255,255,255,0.5)' },
  crestStockText: { fontSize: 12, fontWeight: '700', color: '#A7F3D0' },

  deskSegmentBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    gap: 6,
  },
  deskSegBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8.5,
    borderRadius: 9,
  },
  deskSegBtnActive: { backgroundColor: '#FFFFFF' },
  deskSegText: { fontSize: 12.5, fontWeight: '800', color: 'rgba(255,255,255,0.9)' },
  deskSegTextActive: { color: T.navy, fontWeight: '900' },
  deskSegCount: {
    minWidth: 20,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deskSegCountActive: { backgroundColor: T.navy },
  deskSegCountIdle: { backgroundColor: 'rgba(255,255,255,0.2)' },
  deskSegCountText: { fontSize: 10.5, fontWeight: '900', color: '#FFFFFF' },

  bidPulseRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  bidPulseCell: { flex: 1, paddingVertical: 11, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
  bidPulseBorder: { borderRightWidth: 1, borderRightColor: '#F1F5F9' },
  bidPulseLabel: { fontSize: 9, fontWeight: '800', color: T.text3, letterSpacing: 0.5 },
  bidPulseVal: { fontSize: 14, fontWeight: '900', fontVariant: ['tabular-nums'] },

  modernBidCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 3,
  },
  bidAccentBar: { width: 4 },
  modernBidInner: { flex: 1, padding: 14, gap: 11 },
  buyerAvatarBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  buyerAvatarText: { fontSize: 13, fontWeight: '900', color: T.navy },
  topOfferPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  topOfferText: { fontSize: 10, fontWeight: '800', color: '#B45309' },
  diffPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  bidOfferDivider: { width: 1, height: 32, backgroundColor: '#E2E8F0', marginHorizontal: 10 },
  bidOfferTotal: { fontSize: 12, fontWeight: '800', color: T.green, marginTop: 1 },
  bidNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bidActWrap: { flex: 1, borderRadius: 11, overflow: 'hidden' },
  bidDeclineBtn: {
    flex: 0.85,
    height: 40,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  bidDeclineBtnText: { fontSize: 12.5, fontWeight: '800', color: T.danger },
  historyPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: '#F1F5F9',
  },
  historyPillText: { fontSize: 11.5, fontWeight: '700', color: T.text2 },
  chatPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  chatPillText: { fontSize: 11.5, fontWeight: '800', color: T.navy },

  heroWrap: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  heroImage: { width: '100%', height: 220, resizeMode: 'cover' },
  thumbStrip: { flexDirection: 'row', gap: 8, padding: 10, justifyContent: 'center', backgroundColor: '#FFFFFF' },
  miniThumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  miniThumbActive: { borderColor: T.navy, borderWidth: 2 },
  miniThumbImg: { width: '100%', height: '100%' },
  heroEmojiBox: { height: 156, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EFF6FF' },
  heroEmoji: { fontSize: 72 },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },

  body: { padding: 16, gap: 14 },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  bannerTitle: { fontSize: 13, fontWeight: '800', color: T.text1 },
  bannerSub: { fontSize: 11, color: T.text2, marginTop: 1 },
  bannerBtns: { flexDirection: 'row', gap: 6 },
  smallEditBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.navy,
  },
  smallEditBtnText: { fontSize: 12, fontWeight: '800', color: T.navy },

  sectionCard: { padding: 14, gap: 12, marginBottom: 0 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  itemNoLabel: { fontSize: 11, fontWeight: '800', color: T.navy, letterSpacing: 0.4 },
  productTitle: { fontSize: 20, fontWeight: '900', color: T.text1 },
  categorySub: { fontSize: 12, fontWeight: '600', color: T.text2, marginTop: 2 },
  askingLabel: { fontSize: 9, fontWeight: '800', color: T.text3, letterSpacing: 0.5 },
  askingPrice: { fontSize: 20, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  totalValSub: { fontSize: 11, fontWeight: '700', color: T.green, marginTop: 1 },

  allocBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 6,
  },
  allocHeaderRow: { flexDirection: 'row', justifyContent: 'space-between' },
  allocSoldText: { fontSize: 12, fontWeight: '800', color: T.green },
  allocRemText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: T.cardBorder, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: T.green, borderRadius: 4 },
  descText: { fontSize: 13, color: T.text2, lineHeight: 19 },

  cardTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },
  specsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  specCell: {
    width: '47%',
    padding: 10,
    borderRadius: 8,
    backgroundColor: T.bg,
  },
  specKey: { fontSize: 10, fontWeight: '700', color: T.text3, textTransform: 'uppercase' },
  specVal: { fontSize: 13, fontWeight: '800', color: T.text1, marginTop: 2 },

  cancelStockLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
  },
  cancelStockLinkText: { fontSize: 12, fontWeight: '700', color: T.danger },

  bidsBlock: { gap: 10, marginTop: 4 },
  bidsHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionHeading: { fontSize: 16, fontWeight: '900', color: T.text1 },
  bidFilterScroll: { gap: 8, paddingBottom: 4 },
  bidFilterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  bidFilterChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  bidFilterText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  bidFilterTextActive: { color: '#fff' },

  emptyBidsCard: { padding: 24, alignItems: 'center', gap: 6 },
  emptyBidsTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },

  bidCard: { padding: 14, gap: 10, marginBottom: 0 },
  bidTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  buyerNameText: { fontSize: 15, fontWeight: '800', color: T.text1 },
  bidTimestamp: { fontSize: 11, color: T.text3, marginTop: 1 },
  bidSubMeta: { fontSize: 12, color: T.text2, marginTop: 2 },
  minBidWarnBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FEE2E2',
  },
  minBidWarnText: { fontSize: 10, fontWeight: '800', color: T.danger },

  bidOfferBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    backgroundColor: T.bg,
  },
  bidOfferLabel: { fontSize: 9, fontWeight: '800', color: T.text3, letterSpacing: 0.4 },
  bidOfferPrice: { fontSize: 18, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  diffBadgeText: { fontSize: 11, fontWeight: '800' },
  bidOfferQty: { fontSize: 13, fontWeight: '800', color: T.text1, marginTop: 2 },
  bidNote: { fontSize: 12, fontStyle: 'italic', color: T.text2 },

  acceptedDealBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 6,
  },
  acceptedDealTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  acceptedDealTitle: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  acceptedDealRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  acceptedDealMeta: { fontSize: 12, fontWeight: '700', color: T.text1 },

  waitingBuyerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 9,
    borderRadius: 8,
    backgroundColor: '#F3E8FF',
  },
  waitingBuyerText: { fontSize: 11, fontWeight: '700', color: '#6B21A8', flex: 1 },

  bidActionsRow: { flexDirection: 'row', gap: 8 },
  bidActBtn: {
    height: 40,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  bidActBtnText: { fontSize: 12.5, fontWeight: '800', color: '#fff' },

  bidSecondaryFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
  },
  secondaryLinkBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  secondaryLinkText: { fontSize: 12, fontWeight: '600', color: T.text2 },

  dealCountdownStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  dealCountdownLabel: { flex: 1, marginLeft: 6, fontSize: 12, fontWeight: '700', color: '#B45309' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(10, 29, 55, 0.52)', justifyContent: 'flex-end' },
  modalOverlayCenter: { flex: 1, backgroundColor: 'rgba(10, 29, 55, 0.52)', justifyContent: 'center', padding: 20 },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },
  sheetTopBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 17, fontWeight: '900', color: T.text1 },
  modalSubtitle: { fontSize: 12, color: T.text2, marginTop: 4 },
  breakdownBox: {
    marginVertical: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  breakdownRowBorder: { borderTopWidth: 1, borderTopColor: T.hairline },
  breakdownKey: { fontSize: 12, color: T.text2, fontWeight: '600' },
  breakdownVal: { fontSize: 13, color: T.text1, fontWeight: '800' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },

  dialogCard: { backgroundColor: T.card, borderRadius: 18, padding: 20, gap: 12 },
  dialogHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dialogTitle: { fontSize: 16, fontWeight: '900', color: T.text1 },
  dialogBody: { fontSize: 13, color: T.text2, lineHeight: 20 },

  successBadgeCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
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

  historyRow: { flexDirection: 'row', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: T.hairline },
  historyDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: T.navy, marginTop: 4 },
  historyAction: { fontSize: 13, fontWeight: '800', color: T.text1 },
  historyDetail: { fontSize: 12, fontWeight: '600', color: T.navy, marginTop: 2 },
  historyTime: { fontSize: 11, color: T.text3, marginTop: 2 },
});
