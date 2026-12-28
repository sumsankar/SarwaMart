import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  RefreshControl,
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
import { getSpeciesPhoto } from '../../components/ui/MarketCard';
import { StatusPill } from '../../components/ui/StatusPill';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { PlaceBidModal } from '../../components/ui/PlaceBidModal';
import { RoleBottomBar } from '../../components/ui/RoleBottomBar';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppStore } from '../../store/appStore';
import {
  DirectPurchaseResponse,
  cancelBuyerBid,
  createDirectPurchase,
  getBuyerListingDetail,
  getBuyerProductTypeLabel,
  getMyBuyerBids,
  getMyDirectPurchases,
  isBuyerAqua,
} from '../../services/buyerService';
import { getEffectiveListingStatus } from '../../services/sellerService';
import { sameGuid } from '../../services/registrationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

export const ItemDetailBuyerScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const t = useT();
  const { selectedItem, token, apiBaseUrl, role, user, showToast } = useAppStore();

  const isReadOnly = role === 'seller' || Boolean(route.params?.readOnly);
  const listingIdParam: string = String(
    route.params?.listingId ||
    route.params?.item?.id ||
    selectedItem?.id ||
    selectedItem?.listingId ||
    ''
  );

  const [listing, setListing] = useState<any>(route.params?.item || selectedItem || null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // HTTP 403 Product-Type Mismatch Blocked State (§1)
  const [forbiddenMessage, setForbiddenMessage] = useState<string>('');

  // My Activity on this listing (§6)
  const [myBids, setMyBids] = useState<any[]>([]);
  const [myPurchases, setMyPurchases] = useState<any[]>([]);

  // Place Bid / Edit Bid Modal (§6.1)
  const [bidModalOpen, setBidModalOpen] = useState<boolean>(
    Boolean(route.params?.openBidModal) && !isReadOnly
  );
  const [editingBid, setEditingBid] = useState<any | null>(null);

  // Buy Now Modal & Result Sheet (§6.2)
  const [buyNowOpen, setBuyNowOpen] = useState<boolean>(
    Boolean(route.params?.openBuyNowModal) && !isReadOnly
  );
  const [buyQtyMode, setBuyQtyMode] = useState<'full' | 'partial'>('full');
  const [buyQtyInput, setBuyQtyInput] = useState<string>('');
  const [buyError, setBuyError] = useState<string>('');
  const [submittingBuy, setSubmittingBuy] = useState<boolean>(false);
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();
  const [purchaseResult, setPurchaseResult] = useState<DirectPurchaseResponse | null>(null);

  const [selectedImageIdx, setSelectedImageIdx] = useState<number>(0);

  const aqua = isBuyerAqua(user);
  const productTypeLabel = getBuyerProductTypeLabel(user);

  const loadAll = useCallback(
    async (isPull = false) => {
      if (!listingIdParam) {
        setLoading(false);
        return;
      }
      if (!isPull) setLoading(true);
      try {
        const detailRes = await getBuyerListingDetail(token, apiBaseUrl, listingIdParam);
        if (detailRes.isForbiddenProductType) {
          setForbiddenMessage(
            detailRes.forbiddenMessage ||
            'You are not allowed to bid on or buy a listing of a different product type.'
          );
          setLoading(false);
          setRefreshing(false);
          return;
        }

        if (detailRes.listing) {
          setListing((prev: any) => ({ ...prev, ...detailRes.listing }));
        }

        if (!isReadOnly) {
          const [bidsRes, dpRes] = await Promise.all([
            getMyBuyerBids(token, apiBaseUrl, {
              listingId: listingIdParam,
              page: 1,
              pageSize: 50,
            }).catch(() => ({ items: [] })),
            getMyDirectPurchases(token, apiBaseUrl, 1, 50).catch(() => ({ items: [] })),
          ]);

          const rawBids = Array.isArray(bidsRes)
            ? bidsRes
            : bidsRes?.items || bidsRes?.data || bidsRes?.bids || [];
          const matchingBids = rawBids.filter((b: any) => {
            const bLid = String(b.listingId || b.itemId || '');
            return !bLid || sameGuid(bLid, listingIdParam) || bLid === listingIdParam;
          });
          setMyBids(matchingBids);

          const rawDp = Array.isArray(dpRes)
            ? dpRes
            : dpRes?.items || dpRes?.data || [];
          const matchingDp = rawDp.filter((p: any) => {
            const pLid = String(p.listingId || p.itemId || '');
            return sameGuid(pLid, listingIdParam) || pLid === listingIdParam;
          });
          setMyPurchases(matchingDp);
        }
      } catch (err: any) {
        console.warn('[ItemDetailBuyerScreen] loadAll error:', err?.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [listingIdParam, token, apiBaseUrl, isReadOnly]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const effectiveStatus = useMemo(
    () => getEffectiveListingStatus(listing),
    [listing]
  );
  const isLiveOrPartial =
    effectiveStatus === 'Live' || effectiveStatus === 'PartiallyAllocated';

  const uom = String(listing?.uom || listing?.unit || 'kg').trim();
  const totalQty = Number(listing?.quantity ?? listing?.totalQuantity ?? 100);
  const remQty = Number(
    listing?.remainingQuantity ?? listing?.availableQuantity ?? listing?.remQty ?? totalQty
  );
  const pricePerUnit = Number(
    listing?.pricePerUnit ?? listing?.askingPrice ?? listing?.priceNum ?? 0
  );
  const isDirectSale =
    Boolean(listing?.isDirectSale) ||
    String(listing?.saleType || '').toLowerCase() === 'directsale';
  const allowPartialBids = listing?.allowPartialBids !== false;
  const minBidQuantity = Number(listing?.minBidQuantity ?? 0);
  const effectiveMinQty = useMemo(() => {
    if (!allowPartialBids) return remQty;
    if (minBidQuantity > 0) return Math.min(minBidQuantity, remQty);
    return 0.001;
  }, [allowPartialBids, minBidQuantity, remQty]);

  const tradeBlockedReason: string | null = listing?.tradeBlockedReason || null;

  // Check if buyer already has an active (Pending / Countered / Negotiating) bid on this listing (§6)
  const myActiveBid = useMemo(() => {
    return myBids.find(b => {
      const st = String(b.status || '').toLowerCase().replace(/[\s_-]/g, '');
      return (
        st === 'pending' ||
        st === 'open' ||
        st.includes('counter') ||
        st === 'negotiating'
      );
    });
  }, [myBids]);

  const galleryImages: string[] = useMemo(() => {
    const urls: string[] = [];
    if (Array.isArray(listing?.images) && listing.images.length > 0) {
      const sorted = [...listing.images].sort(
        (a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0)
      );
      sorted.forEach((im: any) => {
        const u = im.url || im.imageUrl || im.thumbnailUrl;
        if (u && typeof u === 'string') urls.push(u);
      });
    }
    if (urls.length === 0) {
      const fallbackUrl =
        listing?.primaryImageUrl ||
        listing?.imageUrl ||
        listing?.defaultImageThumbnailUrl ||
        listing?.coverImg;
      if (fallbackUrl && String(fallbackUrl).startsWith('http')) {
        urls.push(String(fallbackUrl));
      }
    }
    return urls;
  }, [listing]);

  const expSecs = useMemo(() => {
    const exp = listing?.expiresAt || listing?.expiryDate;
    if (!exp) return 43200;
    return Math.max(0, Math.floor((new Date(exp).getTime() - Date.now()) / 1000));
  }, [listing]);

  const sellerLabel = useMemo(() => {
    return (
      listing?.sellerName ||
      listing?.anonymizedSeller ||
      listing?.sellerCode ||
      (listing?.sellerId
        ? `Seller #${String(listing.sellerId).slice(-4).toUpperCase()}`
        : 'Seller #4F2A')
    );
  }, [listing]);

  const sellerRating = Number(listing?.sellerRating ?? listing?.rating ?? 4.8);
  const sellerVerified = listing?.sellerVerified !== false && listing?.isVerified !== false;

  // Initialize Buy Now quantity when sheet opens
  useEffect(() => {
    if (buyNowOpen) {
      setBuyError('');
      setBuyQtyMode('full');
      setBuyQtyInput(String(remQty));
    }
  }, [buyNowOpen, remQty]);

  const parsedBuyQty =
    !allowPartialBids || buyQtyMode === 'full' ? remQty : parseFloat(buyQtyInput);
  const buyTotal =
    !isNaN(parsedBuyQty) && parsedBuyQty > 0 ? parsedBuyQty * pricePerUnit : 0;

  const handleConfirmBuyNow = () => {
    setBuyError('');

    if (!allowPartialBids && parsedBuyQty !== remQty) {
      const msg =
        'This listing does not allow partial purchases. You must buy the full quantity.';
      setBuyError(msg);
      showToast(msg, 'error');
      return;
    }

    if (isNaN(parsedBuyQty) || parsedBuyQty <= 0) {
      const msg = 'Quantity must be a positive number greater than 0.';
      setBuyError(msg);
      showToast(msg, 'error');
      return;
    }

    if (parsedBuyQty > remQty) {
      const msg = `Requested quantity (${parsedBuyQty}) exceeds available quantity (${remQty}).`;
      setBuyError(msg);
      showToast(msg, 'error');
      return;
    }

    if (allowPartialBids && minBidQuantity > 0 && parsedBuyQty < effectiveMinQty) {
      const msg = `Minimum purchase quantity is ${effectiveMinQty} ${uom}.`;
      setBuyError(msg);
      showToast(msg, 'error');
      return;
    }

    // Confirm step per §6.2
    Alert.alert(
      'Confirm Direct Purchase',
      `Buy ${parsedBuyQty} ${uom} at ₹${pricePerUnit.toLocaleString('en-IN')}/${uom} for ₹${buyTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}? A downpayment is due within 1 hour. If it isn't paid in time, the purchase is cancelled and the quantity goes back on sale.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Buy now',
          onPress: executeBuyNow,
        },
      ]
    );
  };

  const executeBuyNow = async () => {
    setSubmittingBuy(true);
    setBuyError('');
    try {
      const res = await createDirectPurchase(token, apiBaseUrl, {
        listingId: listingIdParam,
        quantity: Number(parsedBuyQty.toFixed(3)),
      });
      setBuyNowOpen(false);
      setPurchaseResult(res);
      showToast(
        res?.downpaymentAmount
          ? 'Purchase placed. Pay the downpayment within 1 hour to confirm it.'
          : 'Purchase complete! Invoice generated.',
        'success'
      );
      loadAll(true);
    } catch (err: any) {
      const msg = err?.message || 'Failed to complete direct purchase.';
      setBuyError(msg);
      showToast(msg, 'error');
      Alert.alert('Purchase Failed', msg);
    } finally {
      setSubmittingBuy(false);
    }
  };

  const handleCancelPendingBid = (bid: any) => {
    Alert.alert(
      'Cancel Bid?',
      'Cancel this bid? The seller will no longer see it.',
      [
        { text: 'Keep Bid', style: 'cancel' },
        {
          text: 'Cancel bid',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelBuyerBid(token, apiBaseUrl, String(bid.id || bid.bidId));
              showToast('Bid cancelled.', 'info');
              loadAll(true);
            } catch (err: any) {
              const msg = err?.message || 'Could not cancel bid.';
              showToast(msg, 'error');
              Alert.alert('Error', msg);
            }
          },
        },
      ]
    );
  };

  // HTTP 403 Product-Type Mismatch Full-Screen Blocked State (§1)
  if (forbiddenMessage) {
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
            <Text style={styles.heroEyebrow}>{t('ACCESS RESTRICTED')}</Text>
            <Text style={styles.heroTitle} numberOfLines={1}>{t('Listing Blocked')}</Text>
          </View>
        </LinearGradient>
        <View style={styles.forbiddenWrap}>
          <Card style={styles.forbiddenCard}>
            <View style={styles.forbiddenIconCircle}>
              <Icon name="lock" size={28} color={T.danger} />
            </View>
            <Text style={styles.forbiddenTitle}>{t('Product Type Mismatch')}</Text>
            <Text style={styles.forbiddenBody}>{forbiddenMessage}</Text>
            <Button label="← Back to Market" onPress={() => nav.goBack()} fullWidth />
          </Card>
        </View>
      </View>
    );
  }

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
          <Text style={styles.heroEyebrow}>{t(productTypeLabel).toUpperCase()} · {t('MARKET LOT')}</Text>
          <Text style={styles.heroTitle} numberOfLines={1}>
            {listing?.name || t('Listing Detail')}
          </Text>
        </View>
      </LinearGradient>

      {loading && !listing ? (
        <ScrollView showsVerticalScrollIndicator={false}>
          <DetailScreenSkeleton withHeroImage />
        </ScrollView>
      ) : !listing ? (
        <View style={styles.centerWrap}>
          <Text style={styles.emptyTitle}>{t('Listing not found')}</Text>
          <Button label="Go Back" variant="secondary" onPress={() => nav.goBack()} />
        </View>
      ) : (
        <>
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
            {/* 1. Gallery (§6) */}
            <View style={styles.galleryBox}>
              {galleryImages.length > 0 ? (
                <>
                  <Image
                    source={{ uri: galleryImages[selectedImageIdx] || galleryImages[0] }}
                    style={styles.heroImg}
                    resizeMode="cover"
                  />
                  {galleryImages.length > 1 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.thumbStrip}
                    >
                      {galleryImages.map((u, idx) => (
                        <TouchableOpacity
                          key={`${u}_${idx}`}
                          onPress={() => setSelectedImageIdx(idx)}
                          style={[
                            styles.thumbTile,
                            selectedImageIdx === idx && styles.thumbTileActive,
                          ]}
                        >
                          <Image source={{ uri: u }} style={styles.thumbTileImg} />
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                </>
              ) : getSpeciesPhoto(listing?.subcategoryName || listing?.categoryName || listing?.name) ? (
                <Image
                  source={getSpeciesPhoto(
                    listing?.subcategoryName || listing?.categoryName || listing?.name
                  )}
                  style={styles.heroImg}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.heroPlaceholder}>
                  <Text style={{ fontSize: 64 }}>{aqua ? '🦐' : '🐟'}</Text>
                </View>
              )}
            </View>

            <View style={styles.contentWrap}>
              {/* 2. Header: Name, Item Number, Status Pill, Countdown (§6) */}
              <Card style={styles.card}>
                <View style={styles.rowBetween}>
                  {listing.itemNo ? (
                    <Text style={styles.itemNoBadge}>{listing.itemNo}</Text>
                  ) : (
                    <Text style={styles.itemNoBadge}>{productTypeLabel}</Text>
                  )}
                  <StatusPill status={effectiveStatus} role="buyer" />
                </View>

                <Text style={styles.titleText}>{listing.name || listing.productName}</Text>

                <View style={styles.priceBannerRow}>
                  <View>
                    <Text style={styles.priceCaption}>
                      {isDirectSale ? 'DIRECT SALE PRICE' : 'SELLER ASKING PRICE'}
                    </Text>
                    <Text style={styles.priceHero}>
                      ₹{pricePerUnit.toLocaleString('en-IN')} / {uom}
                    </Text>
                  </View>
                  {isLiveOrPartial && (
                    <View style={{ alignItems: 'flex-end', gap: 3 }}>
                      <Text style={styles.priceCaption}>ENDS IN</Text>
                      <CountdownTimer seedSeconds={expSecs} compact />
                    </View>
                  )}
                </View>

                {listing.description ? (
                  <Text style={styles.descText}>{listing.description}</Text>
                ) : null}
              </Card>

              {/* 3. Facts Grid (§6) */}
              <Card style={styles.card}>
                <Text style={styles.sectionTitle}>Listing Facts</Text>
                <View style={styles.factsGrid}>
                  {[
                    [
                      'Category / Variety',
                      [listing.categoryName || listing.category, listing.subcategoryName || listing.subcategory]
                        .filter(Boolean)
                        .join(' • ') || productTypeLabel,
                    ],
                    [
                      `${aqua ? 'Aquafood' : 'Seafood'} Freshness & Grade`,
                      `${listing.freshness || 'FreshOnIce'} · Grade ${listing.grade || 'A'}`,
                    ],
                    [
                      `Sourcing ${aqua ? 'Aqua Farm' : 'Coastal Port'}`,
                      `${aqua ? '💧' : '⚓'} ${listing.region || listing.location || 'Regional Hub'}`,
                    ],
                    ['Available Quantity', `${remQty} of ${totalQty} ${uom}`],
                    ['Price', `₹${pricePerUnit.toLocaleString('en-IN')} / ${uom}`],
                    ['Sale Type', isDirectSale ? 'Direct sale (Fixed price)' : 'Open for bids'],
                    [
                      isDirectSale ? 'Minimum Purchase' : 'Minimum Bid',
                      allowPartialBids
                        ? `${effectiveMinQty} ${uom}`
                        : `Full lot (${remQty} ${uom})`,
                    ],
                    ['Partial Allowed', allowPartialBids ? 'Yes (Partial OK)' : 'No (Full lot only)'],
                    ['Branch', listing.branchName || user?.branchName || 'SarwaMart Branch'],
                  ].map(([k, v]) => (
                    <View key={k} style={styles.factCell}>
                      <Text style={styles.factKey}>{k}</Text>
                      <Text style={styles.factVal}>{v}</Text>
                    </View>
                  ))}
                </View>
              </Card>

              {/* 4. Specifications / Dimensions (§6) */}
              {Array.isArray(listing.dimensions) && listing.dimensions.length > 0 && (
                <Card style={styles.card}>
                  <Text style={styles.sectionTitle}>Product Specifications</Text>
                  {listing.dimensions.map((d: any, idx: number) => (
                    <View
                      key={d.dimensionId || d.id || idx}
                      style={[styles.specRow, idx > 0 && styles.specRowBorder]}
                    >
                      <Text style={styles.specKey}>
                        {d.dimensionName || d.name || d.label || `Spec ${idx + 1}`}
                      </Text>
                      <Text style={styles.specVal}>
                        {d.value} {d.unit || ''}
                      </Text>
                    </View>
                  ))}
                </Card>
              )}

              {/* 5. Seller Card (Anonymised, Rating, Verified Badge — §6) */}
              <Card style={styles.card}>
                <Text style={styles.sectionTitle}>Seller</Text>
                <View style={styles.sellerRow}>
                  <View style={styles.sellerAvatar}>
                    <Text style={styles.sellerAvatarText}>S</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={styles.sellerName}>{sellerLabel}</Text>
                      {sellerVerified && (
                        <View style={styles.verifiedPill}>
                          <Text style={styles.verifiedPillText}>✓ Verified</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.sellerMeta}>
                      ★ {sellerRating.toFixed(1)} rating · Identity protected by SarwaMart
                    </Text>
                  </View>
                </View>
              </Card>

              {/* 6. My Activity on this listing (§6) */}
              {!isReadOnly && (myBids.length > 0 || myPurchases.length > 0) && (
                <Card style={styles.card}>
                  <Text style={styles.sectionTitle}>My Activity on this Listing</Text>
                  {myBids.map((b: any, idx: number) => {
                    const bId = String(b.id || b.bidId || idx);
                    const bPrice = Number(b.pricePerUnit ?? b.price ?? 0);
                    const bQty = Number(b.quantityRequested ?? b.quantity ?? 0);
                    const bStatus = String(b.status || 'Pending');
                    const stClean = bStatus.toLowerCase().replace(/[\s_-]/g, '');
                    const isPending = stClean === 'pending' || stClean === 'open';
                    const isCounterOrNeg =
                      stClean.includes('counter') || stClean === 'negotiating';
                    const isWon =
                      stClean === 'accepted' || stClean === 'partiallyaccepted';
                    const counterP = Number(b.counterPricePerUnit ?? 0);
                    const counterQ = Number(b.counterQuantity ?? 0);

                    return (
                      <View key={bId} style={styles.activityItem}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.activityTitle}>
                            My Bid: ₹{bPrice.toLocaleString('en-IN')}/{uom} × {bQty} {uom}
                          </Text>
                          <StatusPill status={bStatus} role="buyer" />
                        </View>
                        <Text style={styles.activitySub}>
                          Total: ₹{(bPrice * bQty).toLocaleString('en-IN')}
                        </Text>
                        {counterP > 0 && (
                          <View style={styles.counterNotice}>
                            <Text style={styles.counterNoticeText}>
                              Seller countered: ₹{counterP.toLocaleString('en-IN')}/{uom} ×{' '}
                              {counterQ || bQty} {uom}
                            </Text>
                          </View>
                        )}

                        <View style={styles.activityActions}>
                          {isPending && (
                            <>
                              <Button
                                label="Edit"
                                size="sm"
                                variant="secondary"
                                onPress={() => {
                                  setEditingBid({
                                    id: bId,
                                    pricePerUnit: bPrice,
                                    quantityRequested: bQty,
                                    note: b.note,
                                  });
                                  setBidModalOpen(true);
                                }}
                              />
                              <Button
                                label="Cancel bid"
                                size="sm"
                                variant="danger"
                                onPress={() => handleCancelPendingBid(b)}
                              />
                            </>
                          )}
                          {(isPending || isCounterOrNeg) && (
                            <Button
                              label="Open chat"
                              size="sm"
                              onPress={() =>
                                nav.navigate('Negotiation', {
                                  sourceType: 1,
                                  sourceId: bId,
                                  threadId: b.negotiationThreadId,
                                  counterpartyName: sellerLabel,
                                  itemTitle: listing.name,
                                  unit: uom,
                                })
                              }
                            />
                          )}
                          {isWon && (
                            <Button
                              label="Downpayment & Payments"
                              size="sm"
                              onPress={() =>
                                b.dealId
                                  ? nav.navigate('DownpaymentDetail', {
                                    dealId: String(b.dealId),
                                  })
                                  : nav.navigate('BuyerTabs', {
                                    screen: 'Payments',
                                    params: { initialSegment: 'Downpayments' },
                                  })
                              }
                            />
                          )}
                        </View>
                      </View>
                    );
                  })}

                  {myPurchases.map((p: any, idx: number) => {
                    const pPrice = Number(p.pricePerUnit ?? pricePerUnit);
                    const pQty = Number(p.quantityFinal ?? p.quantity ?? 0);
                    return (
                      <View key={p.id || p.dealId || `dp_${idx}`} style={styles.activityItem}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.activityTitle}>
                            Direct Purchase: {pQty} {uom} at ₹{pPrice.toLocaleString('en-IN')}/{uom}
                          </Text>
                          <StatusPill status="Paid" role="buyer" />
                        </View>
                        <Button
                          label="View invoice"
                          size="sm"
                          variant="secondary"
                          onPress={() =>
                            nav.navigate('BuyerTabs', {
                              screen: 'Payments',
                              params: { initialSegment: 'Invoices' },
                            })
                          }
                        />
                      </View>
                    );
                  })}
                </Card>
              )}

              {/* 7. Action Area Table (§6) */}
              {!isReadOnly && (
                <>
                  {tradeBlockedReason ? (
                    <Card style={[styles.card, styles.blockedActionCard]}>
                      <View style={styles.blockedHeaderRow}>
                        <Icon name="lock" size={20} color={T.danger} />
                        <Text style={styles.blockedActionTitle}>
                          {isDirectSale
                            ? "You can't buy this listing"
                            : "You can't bid on this listing"}
                        </Text>
                      </View>
                      <Text style={styles.blockedActionReason}>{tradeBlockedReason}</Text>
                    </Card>
                  ) : !isLiveOrPartial ? (
                    <Card style={[styles.card, styles.closedActionCard]}>
                      <Icon name="info" size={18} color={T.text2} />
                      <Text style={styles.closedActionText}>
                        This listing is {effectiveStatus}. Bidding is closed.
                      </Text>
                    </Card>
                  ) : myActiveBid ? (
                    <Card style={[styles.card, styles.activeBidCard]}>
                      <Text style={styles.activeBidNoticeTitle}>
                        You already have an active bid on this listing.
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                        <Button
                          label="View my bid"
                          variant="secondary"
                          onPress={() => nav.navigate('MyBids')}
                          style={{ flex: 1 }}
                        />
                        <Button
                          label="Open chat"
                          onPress={() =>
                            nav.navigate('Negotiation', {
                              sourceType: 1,
                              sourceId: String(myActiveBid.id || myActiveBid.bidId),
                              threadId: myActiveBid.negotiationThreadId,
                              counterpartyName: sellerLabel,
                              itemTitle: listing.name,
                              unit: uom,
                            })
                          }
                          style={{ flex: 1 }}
                        />
                      </View>
                    </Card>
                  ) : null}
                </>
              )}
            </View>
          </ScrollView>

          {/* Bottom Primary CTA Bar when eligible */}
          {!isReadOnly && !tradeBlockedReason && isLiveOrPartial && !myActiveBid && (
            <View style={styles.bottomBar}>
              {isDirectSale ? (
                <Button
                  label={`Buy now · ₹${pricePerUnit.toLocaleString('en-IN')}/${uom}`}
                  variant="success"
                  icon="checkCircle"
                  fullWidth
                  onPress={() => setBuyNowOpen(true)}
                />
              ) : (
                <Button
                  label="Place bid"
                  icon="gavel"
                  fullWidth
                  onPress={() => {
                    setEditingBid(null);
                    setBidModalOpen(true);
                  }}
                />
              )}
            </View>
          )}
        </>
      )}

      <RoleBottomBar activeTab="Market" />

      {/* Place / Edit Bid Modal (§6.1) */}
      <PlaceBidModal
        visible={bidModalOpen}
        item={listing}
        editBid={editingBid}
        onClose={() => {
          setBidModalOpen(false);
          setEditingBid(null);
        }}
        onSuccess={() => loadAll(true)}
      />

      {/* Buy Now Sheet (§6.2 Direct Sale) */}
      <Modal
        visible={buyNowOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBuyNowOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalOverlay, { paddingBottom: effectiveBottomInset }]}
          onLayout={onContainerLayout}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setBuyNowOpen(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Buy Now (Direct Sale)</Text>
              <TouchableOpacity onPress={() => setBuyNowOpen(false)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 14 }}>
              {buyError ? (
                <View style={styles.errorBanner}>
                  <Icon name="alert" size={16} color={T.danger} />
                  <Text style={styles.errorBannerText}>{buyError}</Text>
                </View>
              ) : null}

              <View style={styles.buyPriceInfo}>
                <Text style={styles.buyPriceLabel}>Fixed Price</Text>
                <Text style={styles.buyPriceVal}>
                  ₹{pricePerUnit.toLocaleString('en-IN')} / {uom}
                </Text>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>Quantity ({uom}) *</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[
                      styles.modeChip,
                      buyQtyMode === 'full' && styles.modeChipActive,
                    ]}
                    onPress={() => {
                      setBuyQtyMode('full');
                      setBuyQtyInput(String(remQty));
                    }}
                  >
                    <Text
                      style={[
                        styles.modeChipText,
                        buyQtyMode === 'full' && styles.modeChipTextActive,
                      ]}
                    >
                      Full lot ({remQty} {uom})
                    </Text>
                  </TouchableOpacity>
                  {allowPartialBids && (
                    <TouchableOpacity
                      style={[
                        styles.modeChip,
                        buyQtyMode === 'partial' && styles.modeChipActive,
                      ]}
                      onPress={() => {
                        setBuyQtyMode('partial');
                        setBuyQtyInput(String(effectiveMinQty));
                      }}
                    >
                      <Text
                        style={[
                          styles.modeChipText,
                          buyQtyMode === 'partial' && styles.modeChipTextActive,
                        ]}
                      >
                        Partial
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {!allowPartialBids ? (
                  <Text style={styles.hintText}>
                    Locked to full available quantity ({remQty} {uom}).
                  </Text>
                ) : buyQtyMode === 'partial' ? (
                  <>
                    <TextInput
                      value={buyQtyInput}
                      onChangeText={setBuyQtyInput}
                      placeholder={`Min ${effectiveMinQty} — Max ${remQty}`}
                      placeholderTextColor={T.text3}
                      keyboardType="decimal-pad"
                      style={styles.input}
                    />
                    <Text style={styles.hintText}>
                      Min {effectiveMinQty} {uom} · Max {remQty} {uom}
                    </Text>
                  </>
                ) : null}
              </View>

              <View style={styles.buySummaryCard}>
                <Text style={styles.buySummaryText}>
                  {isNaN(parsedBuyQty) ? 0 : parsedBuyQty} {uom} × ₹
                  {pricePerUnit.toLocaleString('en-IN')} ={' '}
                  <Text style={{ fontWeight: '900', color: T.green }}>
                    ₹{buyTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </Text>
                </Text>
                <Text style={styles.hintText}>
                  Direct purchases complete instantly with no downpayment window.
                </Text>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setBuyNowOpen(false)}
                  style={{ flex: 1 }}
                />
                <Button
                  label={submittingBuy ? 'Processing…' : 'Buy now'}
                  variant="success"
                  disabled={submittingBuy}
                  onPress={handleConfirmBuyNow}
                  style={{ flex: 1.4 }}
                />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Direct Purchase Result Sheet (§6.2) */}
      <Modal
        visible={Boolean(purchaseResult)}
        transparent
        animationType="fade"
        onRequestClose={() => setPurchaseResult(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
              <View style={styles.successCircle}>
                <Icon name="checkCircle" size={32} color={T.green} />
              </View>
              <Text style={styles.modalTitle}>
                {purchaseResult?.downpaymentAmount ? 'Downpayment Required' : 'Purchase Complete'}
              </Text>
              {purchaseResult?.downpaymentAmount ? (
                <Text style={styles.resultBodyText}>
                  Pay a downpayment of ₹
                  {Number(purchaseResult.downpaymentAmount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  {purchaseResult.downpaymentDueAt
                    ? ` by ${new Date(purchaseResult.downpaymentDueAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : ' within 1 hour'}{' '}
                  to confirm this purchase of ₹
                  {Number(
                    purchaseResult?.buyerPayable ?? purchaseResult?.subtotal ?? buyTotal
                  ).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  . If it isn't paid in time, the purchase is cancelled and the quantity goes back on sale.
                </Text>
              ) : (
                <Text style={styles.resultBodyText}>
                  Purchase complete. You pay ₹
                  {Number(
                    purchaseResult?.buyerPayable ?? purchaseResult?.subtotal ?? buyTotal
                  ).toLocaleString('en-IN', { maximumFractionDigits: 2 })}{' '}
                  (includes service charges).
                </Text>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Button
                label={purchaseResult?.downpaymentAmount ? 'Later' : 'Done'}
                variant="secondary"
                onPress={() => setPurchaseResult(null)}
                style={{ flex: 1 }}
              />
              {purchaseResult?.downpaymentAmount ? (
                <Button
                  label="Pay downpayment"
                  onPress={() => {
                    const dealId = purchaseResult?.dealId ? String(purchaseResult.dealId) : undefined;
                    setPurchaseResult(null);
                    if (dealId) {
                      nav.navigate('DownpaymentDetail', { dealId });
                    } else {
                      nav.navigate('BuyerTabs', {
                        screen: 'Payments',
                        params: { initialSegment: 'Downpayments' },
                      });
                    }
                  }}
                  style={{ flex: 1.4 }}
                />
              ) : (
                <Button
                  label="View invoice"
                  onPress={() => {
                    const invList = Array.isArray(purchaseResult?.invoices)
                      ? purchaseResult!.invoices
                      : [];
                    const recInv =
                      invList.find(
                        (i: any) =>
                          String(i.direction || '').toLowerCase() === 'receivable'
                      ) || invList[0];
                    setPurchaseResult(null);
                    if (recInv?.id || recInv?.invoiceId) {
                      nav.navigate('InvoiceDetail', {
                        invoiceId: String(recInv.id || recInv.invoiceId),
                        invoice: recInv,
                      });
                    } else {
                      nav.navigate('BuyerTabs', {
                        screen: 'Payments',
                        params: { initialSegment: 'Invoices' },
                      });
                    }
                  }}
                  style={{ flex: 1.4 }}
                />
              )}
            </View>
          </View>
        </View>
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
  scroll: { paddingBottom: 32 },

  forbiddenWrap: { flex: 1, justifyContent: 'center', padding: 20 },
  forbiddenCard: { padding: 24, alignItems: 'center', gap: 12, marginBottom: 0 },
  forbiddenIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  forbiddenTitle: { fontSize: 18, fontWeight: '900', color: T.text1, textAlign: 'center' },
  forbiddenBody: {
    fontSize: 14,
    color: T.danger,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 20,
  },

  galleryBox: { backgroundColor: T.card, borderBottomWidth: 1, borderBottomColor: T.hairline },
  heroImg: { width: '100%', height: 220 },
  heroPlaceholder: {
    width: '100%',
    height: 180,
    backgroundColor: `${T.navy}08`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbStrip: { padding: 10, gap: 8 },
  thumbTile: {
    width: 56,
    height: 56,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbTileActive: { borderColor: T.amber },
  thumbTileImg: { width: '100%', height: '100%' },

  contentWrap: { padding: 16, gap: 14 },
  card: { padding: 16, gap: 10, marginBottom: 0 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemNoBadge: { fontSize: 11, fontWeight: '800', color: T.navy, letterSpacing: 0.5 },
  titleText: { fontSize: 20, fontWeight: '900', color: T.text1 },

  priceBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  priceCaption: { fontSize: 10, fontWeight: '800', color: T.text3, letterSpacing: 0.5 },
  priceHero: { fontSize: 22, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  descText: { fontSize: 13, color: T.text2, lineHeight: 19 },

  sectionTitle: { fontSize: 15, fontWeight: '900', color: T.text1 },
  factsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  factCell: { width: '47%', gap: 2 },
  factKey: { fontSize: 11, color: T.text3, fontWeight: '700' },
  factVal: { fontSize: 13, color: T.text1, fontWeight: '800' },

  specRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  specRowBorder: { borderTopWidth: 1, borderTopColor: T.hairline },
  specKey: { fontSize: 13, color: T.text2, fontWeight: '600' },
  specVal: { fontSize: 13, color: T.text1, fontWeight: '800' },

  sellerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sellerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${T.navy}12`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sellerAvatarText: { fontSize: 16, fontWeight: '900', color: T.navy },
  sellerName: { fontSize: 15, fontWeight: '800', color: T.text1 },
  verifiedPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: '#DCFCE7',
  },
  verifiedPillText: { fontSize: 10, fontWeight: '800', color: '#15803D' },
  sellerMeta: { fontSize: 12, color: T.text2, marginTop: 2, fontWeight: '600' },

  activityItem: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 6,
  },
  activityTitle: { fontSize: 14, fontWeight: '800', color: T.text1, flex: 1 },
  activitySub: { fontSize: 12, color: T.text2, fontWeight: '700' },
  counterNotice: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#F3E8FF',
  },
  counterNoticeText: { fontSize: 12, fontWeight: '800', color: '#6B21A8' },
  activityActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },

  blockedActionCard: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1.5,
  },
  blockedHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  blockedActionTitle: { fontSize: 15, fontWeight: '900', color: '#991B1B' },
  blockedActionReason: { fontSize: 13, color: '#B91C1C', lineHeight: 19, fontWeight: '600' },

  closedActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F1F5F9',
  },
  closedActionText: { fontSize: 13, fontWeight: '700', color: T.text2, flex: 1 },

  activeBidCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1.5,
  },
  activeBidNoticeTitle: { fontSize: 14, fontWeight: '800', color: '#92400E' },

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
  buyPriceInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    backgroundColor: T.bg,
  },
  buyPriceLabel: { fontSize: 12, fontWeight: '700', color: T.text2 },
  buyPriceVal: { fontSize: 17, fontWeight: '900', color: T.navy },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: T.text2 },
  modeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    alignItems: 'center',
  },
  modeChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  modeChipText: { fontSize: 13, fontWeight: '700', color: T.text2 },
  modeChipTextActive: { color: '#fff', fontWeight: '800' },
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
  hintText: { fontSize: 11, color: T.text3, fontWeight: '600' },
  buySummaryCard: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    gap: 4,
  },
  buySummaryText: { fontSize: 15, fontWeight: '800', color: T.text1 },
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
  successCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultBodyText: {
    fontSize: 14,
    color: T.text1,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 20,
  },
});
