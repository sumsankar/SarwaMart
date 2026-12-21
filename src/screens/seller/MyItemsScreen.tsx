import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Image,
  Alert,
  ScrollView,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';
import {
  cancelListing,
  getEffectiveListingStatus,
  getMyListings,
  submitListingForApproval,
} from '../../services/sellerService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const STATUS_TABS = [
  { key: 'All', label: 'All' },
  { key: 'Draft', label: 'Draft' },
  { key: 'Pending', label: 'Pending' },
  { key: 'Live', label: 'Live' },
  { key: 'Partially sold', label: 'Partially sold' },
  { key: 'Sold out', label: 'Sold out' },
  { key: 'Rejected', label: 'Rejected' },
  { key: 'Expired', label: 'Expired' },
  { key: 'Cancelled', label: 'Cancelled' },
] as const;

function matchesStatusTab(effectiveStatus: string, tabKey: string): boolean {
  if (tabKey === 'All') return true;
  if (tabKey === 'Draft') return effectiveStatus === 'Draft';
  if (tabKey === 'Pending') return effectiveStatus === 'PendingApproval';
  if (tabKey === 'Live') return effectiveStatus === 'Live';
  if (tabKey === 'Partially sold') return effectiveStatus === 'PartiallyAllocated';
  if (tabKey === 'Sold out') return effectiveStatus === 'SoldOut';
  if (tabKey === 'Rejected') return effectiveStatus === 'Rejected';
  if (tabKey === 'Expired') return effectiveStatus === 'Expired';
  if (tabKey === 'Cancelled') return effectiveStatus === 'Cancelled';
  return true;
}

export const MyItemsScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const { setSelectedItem, apiBaseUrl, token, showToast } = useAppStore();

  const [seg, setSeg] = useState<string>(route.params?.initialTab || 'All');
  const [search, setSearch] = useState('');
  const [allListings, setAllListings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (route.params?.initialTab) {
      setSeg(route.params.initialTab);
    }
  }, [route.params?.initialTab]);

  const fetchListings = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);

    try {
      const data = await getMyListings(token, apiBaseUrl, 1, 100);
      const rawArray = Array.isArray(data)
        ? data
        : data?.items || data?.data || data?.listings || [];

      const mapped = rawArray.map((item: any, idx: number) => {
        const effectiveStatus = getEffectiveListingStatus(item);
        const totalQty = Number(item.quantity ?? item.totalQuantity ?? 0);
        const remQty = Number(item.remainingQuantity ?? item.availableQuantity ?? totalQty);
        const uom = item.uom || 'kg';
        const askingPrice = Number(item.askingPrice ?? item.pricePerUnit ?? item.price ?? 0);
        const isDirectSale =
          Boolean(item.isDirectSale) ||
          String(item.saleType || '').toLowerCase() === 'directsale';

        const primaryImg =
          item.primaryImageUrl ||
          item.imageUrl ||
          item.defaultImageThumbnailUrl ||
          (Array.isArray(item.images) && item.images.length > 0
            ? item.images.find((im: any) => im.isPrimary)?.url ||
              item.images[0]?.url ||
              item.images[0]?.imageUrl
            : null);

        const expiresAt = item.expiresAt || item.expiryDate;
        const expSecs = expiresAt
          ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
          : 0;

        return {
          ...item,
          id: String(item.id || item.listingId || idx),
          itemNo: item.itemNo || item.listingNumber || item.code || undefined,
          name: item.name || item.productName || item.title || 'Listing',
          sub: item.subcategoryName || item.categoryName || 'Seafood',
          totalQty,
          remQty,
          uom,
          qty: `${remQty} of ${totalQty} ${uom} left`,
          askingPrice,
          priceNum: askingPrice,
          price: `₹${askingPrice.toLocaleString('en-IN')}/${uom}`,
          effectiveStatus,
          status: effectiveStatus,
          bids: Number(item.bidsCount ?? item.bidCount ?? item.bids ?? 0),
          primaryImg,
          grade: item.grade || 'A',
          freshness: item.freshness || 'FreshOnIce',
          region: item.region || item.location || 'India',
          isDirectSale,
          saleType: isDirectSale ? 'DirectSale' : 'Bid',
          rejectionReason: item.rejectionReason || item.adminNote || item.remarks || '',
          expSecs,
        };
      });
      setAllListings(mapped);
    } catch (err: any) {
      console.warn('[MyItemsScreen] fetchListings error:', err.message);
      setAllListings([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiBaseUrl, token]);

  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    STATUS_TABS.forEach(t => {
      counts[t.key] = allListings.filter(l => matchesStatusTab(l.effectiveStatus, t.key)).length;
    });
    return counts;
  }, [allListings]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allListings.filter(item => {
      if (!matchesStatusTab(item.effectiveStatus, seg)) return false;
      if (!q) return true;
      return (
        String(item.name || '').toLowerCase().includes(q) ||
        String(item.sub || '').toLowerCase().includes(q) ||
        String(item.itemNo || '').toLowerCase().includes(q) ||
        String(item.region || '').toLowerCase().includes(q)
      );
    });
  }, [allListings, seg, search]);

  const handleSubmitDraft = async (item: any) => {
    setActionBusyId(item.id);
    try {
      await submitListingForApproval(token, apiBaseUrl, item.id);
      showToast('Listing submitted for admin approval!', 'success');
      fetchListings(true);
    } catch (err: any) {
      const msg = err.message || 'Failed to submit listing.';
      showToast(msg, 'error');
      Alert.alert('Submission Error', msg);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancelListing = (item: any) => {
    const isLive = item.effectiveStatus === 'Live' || item.effectiveStatus === 'PartiallyAllocated';
    Alert.alert(
      isLive ? 'Cancel Remaining Stock?' : 'Cancel Listing?',
      isLive
        ? `This will cancel the remaining ${item.remQty} ${item.uom} of "${item.name}". Existing accepted deals remain active.`
        : `Are you sure you want to cancel "${item.name}"?`,
      [
        { text: 'Keep Listing', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            setActionBusyId(item.id);
            try {
              await cancelListing(token, apiBaseUrl, item.id);
              showToast('Listing cancelled.', 'info');
              fetchListings(true);
            } catch (err: any) {
              showToast(err.message || 'Could not cancel listing.', 'error');
            } finally {
              setActionBusyId(null);
            }
          },
        },
      ]
    );
  };

  const renderItem = useCallback(
    ({ item }: { item: any }) => {
      const st = item.effectiveStatus;
      const isLiveOrPartial = st === 'Live' || st === 'PartiallyAllocated';
      const isDraft = st === 'Draft';
      const isPending = st === 'PendingApproval';
      const isRejectedOrExpired = st === 'Rejected' || st === 'Expired';
      const busy = actionBusyId === item.id;

      const openDetail = () => {
        setSelectedItem(item);
        nav.navigate('ItemDetailSeller', { listingId: item.id, item });
      };

      return (
        <TouchableOpacity onPress={openDetail} style={styles.card} activeOpacity={0.88}>
          <View
            style={[
              styles.accent,
              st === 'Rejected' || st === 'Cancelled'
                ? { backgroundColor: T.danger }
                : isDraft
                ? { backgroundColor: T.text3 }
                : isPending
                ? { backgroundColor: T.amber }
                : { backgroundColor: T.navy },
            ]}
          />
          <View style={styles.cardBody}>
            {/* Top Row: Thumbnail + Name + StatusPill */}
            <View style={styles.topRow}>
              <View style={styles.imgBox}>
                {item.primaryImg && String(item.primaryImg).startsWith('http') ? (
                  <Image source={{ uri: item.primaryImg }} style={styles.thumbImg} />
                ) : (
                  <Text style={styles.emoji}>{productIcon(item.sub || item.name)}</Text>
                )}
              </View>
              <View style={styles.topInfo}>
                <View style={styles.nameRow}>
                  <View style={{ flex: 1 }}>
                    {item.itemNo ? (
                      <Text style={styles.itemNoText}>{item.itemNo}</Text>
                    ) : null}
                    <Text style={styles.name} numberOfLines={1}>
                      {item.name}
                    </Text>
                  </View>
                  <StatusPill status={st} />
                </View>
                <Text style={styles.sub} numberOfLines={1}>
                  {item.sub} · {item.qty}
                </Text>
                <View style={styles.locRow}>
                  <Icon name="mapPin" size={11} color={T.text3} />
                  <Text style={styles.locText} numberOfLines={1}>
                    {item.region}
                  </Text>
                </View>
              </View>
            </View>

            {/* Price & Bid Count Strip */}
            <View style={styles.priceStrip}>
              <View>
                <Text style={styles.priceLabel}>ASKING PRICE</Text>
                <Text style={styles.price}>{item.price}</Text>
              </View>
              <View style={styles.priceRightCol}>
                {item.bids > 0 && (
                  <View style={styles.bidsPill}>
                    <Icon name="gavel" size={11} color="#fff" />
                    <Text style={styles.bidsPillText}>
                      {item.bids} {item.bids === 1 ? 'bid' : 'bids'}
                    </Text>
                  </View>
                )}
                {isLiveOrPartial && item.expSecs > 0 && (
                  <CountdownTimer seedSeconds={item.expSecs} compact />
                )}
              </View>
            </View>

            {/* Spec Tags */}
            <View style={styles.tagsRow}>
              <View style={styles.tag}>
                <Text style={styles.tagText}>Grade {item.grade}</Text>
              </View>
              <View style={styles.tag}>
                <Text style={styles.tagText}>{item.freshness}</Text>
              </View>
              <View style={[styles.tag, item.isDirectSale && styles.directSaleTag]}>
                <Text style={[styles.tagText, item.isDirectSale && { color: T.green }]}>
                  {item.isDirectSale ? 'Direct Sale' : 'Open for Bids'}
                </Text>
              </View>
              {item.allowPartialBids && item.minBidQuantity ? (
                <View style={styles.tag}>
                  <Text style={styles.tagText}>
                    Min bid: {item.minBidQuantity} {item.uom}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Rejection Reason Banner */}
            {st === 'Rejected' && item.rejectionReason ? (
              <View style={styles.rejectionBanner}>
                <Icon name="alert" size={14} color={T.danger} />
                <Text style={styles.rejectionText}>
                  Rejected: {item.rejectionReason}
                </Text>
              </View>
            ) : null}

            {/* §6.4 Status-Specific Action Bar */}
            <View style={styles.actionsBar}>
              {isDraft && (
                <>
                  <TouchableOpacity
                    style={styles.actionBtnOutline}
                    disabled={busy}
                    onPress={() =>
                      nav.navigate('CreateItem', {
                        mode: 'edit',
                        listingId: item.id,
                        initialListing: item,
                      })
                    }
                  >
                    <Icon name="edit" size={13} color={T.navy} />
                    <Text style={styles.actionBtnOutlineText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtnPrimary}
                    disabled={busy}
                    onPress={() => handleSubmitDraft(item)}
                  >
                    <Icon name="send" size={13} color="#fff" />
                    <Text style={styles.actionBtnPrimaryText}>
                      {busy ? 'Submitting…' : 'Submit for approval'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtnDanger}
                    disabled={busy}
                    onPress={() => handleCancelListing(item)}
                  >
                    <Icon name="trash" size={13} color={T.danger} />
                  </TouchableOpacity>
                </>
              )}

              {isPending && (
                <>
                  <TouchableOpacity
                    style={styles.actionBtnOutline}
                    disabled={busy}
                    onPress={() =>
                      nav.navigate('CreateItem', {
                        mode: 'edit',
                        listingId: item.id,
                        initialListing: item,
                      })
                    }
                  >
                    <Icon name="edit" size={13} color={T.navy} />
                    <Text style={styles.actionBtnOutlineText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtnDangerFull}
                    disabled={busy}
                    onPress={() => handleCancelListing(item)}
                  >
                    <Icon name="x" size={13} color={T.danger} />
                    <Text style={styles.actionBtnDangerText}>Cancel submission</Text>
                  </TouchableOpacity>
                </>
              )}

              {isLiveOrPartial && (
                <>
                  <TouchableOpacity style={styles.actionBtnPrimary} onPress={openDetail}>
                    <Icon name="gavel" size={13} color="#fff" />
                    <Text style={styles.actionBtnPrimaryText}>
                      View bids ({item.bids})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtnDangerFull}
                    disabled={busy}
                    onPress={() => handleCancelListing(item)}
                  >
                    <Text style={styles.actionBtnDangerText}>Cancel stock</Text>
                  </TouchableOpacity>
                </>
              )}

              {isRejectedOrExpired && (
                <>
                  <TouchableOpacity
                    style={styles.actionBtnPrimary}
                    onPress={() =>
                      nav.navigate('CreateItem', {
                        mode: 'duplicate',
                        listingId: item.id,
                        initialListing: item,
                      })
                    }
                  >
                    <Icon name="repeat" size={13} color="#fff" />
                    <Text style={styles.actionBtnPrimaryText}>Duplicate as new listing</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.actionBtnOutline} onPress={openDetail}>
                    <Text style={styles.actionBtnOutlineText}>Details</Text>
                  </TouchableOpacity>
                </>
              )}

              {(st === 'SoldOut' || st === 'Cancelled') && (
                <TouchableOpacity style={styles.actionBtnOutline} onPress={openDetail}>
                  <Text style={styles.actionBtnOutlineText}>View listing & deals →</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [nav, setSelectedItem, actionBusyId] // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <View style={styles.container}>
      <AppBar showCreateListing />

      {/* Page Title + Search Bar */}
      <View style={styles.topHeader}>
        <Text style={styles.pageTitle}>My Listings</Text>
        <View style={styles.searchBox}>
          <Icon name="search" size={16} color={T.text3} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by product, item #, subcategory, port/farm…"
            placeholderTextColor={T.text3}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')} hitSlop={8}>
              <Text style={styles.clearText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* §6.2 9 Status Filter Tabs with Count Badges */}
      <View style={styles.tabsWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScroll}
        >
          {STATUS_TABS.map(t => {
            const active = seg === t.key;
            const count = tabCounts[t.key] ?? 0;
            return (
              <TouchableOpacity
                key={t.key}
                onPress={() => setSeg(t.key)}
                style={[styles.statusTab, active && styles.statusTabActive]}
                activeOpacity={0.8}
              >
                <Text style={[styles.statusTabText, active && styles.statusTabTextActive]}>
                  {t.label}
                </Text>
                <View style={[styles.tabCountBadge, active && styles.tabCountBadgeActive]}>
                  <Text style={[styles.tabCountText, active && styles.tabCountTextActive]}>
                    {count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <Text style={styles.countText}>
        Showing {filteredItems.length} {filteredItems.length === 1 ? 'listing' : 'listings'}
      </Text>

      {loading && allListings.length === 0 ? (
        <View style={styles.empty}>
          <ActivityIndicator size="large" color={T.navy} />
          <Text style={styles.emptySub}>Loading your listings…</Text>
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={i => String(i.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchListings(true)}
              tintColor={T.navy}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconWrap}>
                <Icon name="package" size={26} color={T.navy} />
              </View>
              <Text style={styles.emptyTitle}>
                No {seg === 'All' ? '' : `${seg.toLowerCase()} `}listings
              </Text>
              <Text style={styles.emptySub}>
                Create a listing to start receiving bids and direct purchases from verified buyers.
              </Text>
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={() => nav.navigate('CreateItem', { mode: 'create' })}
              >
                <Text style={styles.emptyBtnText}>+ Create Listing</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  topHeader: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: T.card,
    gap: 10,
  },
  pageTitle: { fontSize: 20, fontWeight: '900', color: T.text1 },
  searchBox: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: T.bg,
    borderRadius: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  searchInput: { flex: 1, fontSize: 13, color: T.text1, paddingVertical: 0 },
  clearText: { color: T.text3, fontSize: 14, paddingHorizontal: 4 },

  tabsWrapper: {
    backgroundColor: T.card,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    paddingVertical: 10,
  },
  tabsScroll: { paddingHorizontal: 16, gap: 8 },
  statusTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  statusTabActive: { backgroundColor: T.navy, borderColor: T.navy },
  statusTabText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  statusTabTextActive: { color: '#fff', fontWeight: '800' },
  tabCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    backgroundColor: T.cardBorder,
  },
  tabCountBadgeActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  tabCountText: { fontSize: 10, fontWeight: '800', color: T.text2 },
  tabCountTextActive: { color: '#fff' },

  countText: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    fontSize: 12,
    color: T.text3,
    fontWeight: '600',
  },
  list: { padding: 16, paddingTop: 6, paddingBottom: 28, gap: 12 },

  card: {
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    overflow: 'hidden',
  },
  accent: { height: 3, backgroundColor: T.navy },
  cardBody: { padding: 14, gap: 10 },
  topRow: { flexDirection: 'row', gap: 12 },
  imgBox: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: '100%', height: '100%' },
  emoji: { fontSize: 34 },
  topInfo: { flex: 1, gap: 3, justifyContent: 'center' },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  itemNoText: { fontSize: 10, fontWeight: '800', color: T.navy, letterSpacing: 0.3 },
  name: { fontSize: 16, fontWeight: '800', color: T.text1 },
  sub: { fontSize: 12, color: T.text2, fontWeight: '600' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locText: { fontSize: 11, color: T.text3, flexShrink: 1 },

  priceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    backgroundColor: T.bg,
  },
  priceLabel: { fontSize: 9, fontWeight: '800', color: T.text3, letterSpacing: 0.5 },
  price: { fontSize: 18, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  priceRightCol: { alignItems: 'flex-end', gap: 4 },
  bidsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: T.amber,
  },
  bidsPillText: { color: '#fff', fontSize: 11, fontWeight: '800' },

  tagsRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: `${T.navy}08`,
    borderWidth: 1,
    borderColor: `${T.navy}18`,
  },
  directSaleTag: { backgroundColor: `${T.green}12`, borderColor: `${T.green}30` },
  tagText: { fontSize: 11, fontWeight: '700', color: T.navy },

  rejectionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  rejectionText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#B91C1C' },

  actionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
  },
  actionBtnPrimary: {
    flex: 1.5,
    height: 38,
    borderRadius: 9,
    backgroundColor: T.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  actionBtnPrimaryText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  actionBtnOutline: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: T.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
  },
  actionBtnOutlineText: { fontSize: 12, fontWeight: '800', color: T.navy },
  actionBtnDanger: {
    width: 38,
    height: 38,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: `${T.danger}40`,
    backgroundColor: `${T.danger}08`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnDangerFull: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: `${T.danger}40`,
    backgroundColor: `${T.danger}08`,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
  },
  actionBtnDangerText: { fontSize: 12, fontWeight: '800', color: T.danger },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 8 },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19 },
  emptyBtn: {
    marginTop: 10,
    height: 44,
    paddingHorizontal: 24,
    backgroundColor: T.navy,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },
});
