import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  RefreshControl,
  Image,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { Header } from '../../components/ui/Header';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { ListCardSkeleton } from '../../components/ui/Skeleton';
import {
  MarketCard,
  MarketCardTag,
  formatMarketExpiryLabel,
  resolveMarketExpiryProps,
} from '../../components/ui/MarketCard';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppStore } from '../../store/appStore';
import {
  fetchBuyerCategoriesWithSubcategories,
  getBuyerProductTypeLabel,
  getMarketListings,
  isBuyerAqua,
} from '../../services/buyerService';
import { SellerCategoryItem } from '../../services/sellerService';
import { sameGuid } from '../../services/registrationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const ONLY_TRADEABLE_STORAGE_KEY = 'sm_only_tradeable_listings';
const PAGE_SIZE = 20;

const FRESHNESS_FILTERS: { code: string; label: string }[] = [
  { code: '', label: 'All' },
  { code: 'Live', label: 'Live' },
  { code: 'FreshOnIce', label: 'Fresh on Ice' },
  { code: 'Frozen', label: 'Frozen' },
  { code: 'Processed', label: 'Processed' },
];

const GRADE_FILTERS: { code: string; label: string }[] = [
  { code: '', label: 'All' },
  { code: 'A', label: 'Grade A' },
  { code: 'B', label: 'Grade B' },
  { code: 'C', label: 'Grade C' },
  { code: 'Ungraded', label: 'Ungraded' },
];

export const ItemsForBidListScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const t = useT();
  const { setSelectedItem, apiBaseUrl, token, role, user } = useAppStore();
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();
  const isReadOnly = role === 'seller' || Boolean(route.params?.readOnly);
  const aqua = isBuyerAqua(user);
  const productTypeLabel = getBuyerProductTypeLabel(user);

  // Search & filters
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>(route.params?.initialCategoryId || '');
  const [subcategoryId, setSubcategoryId] = useState<string>('');
  const [freshness, setFreshness] = useState<string>('');
  const [grade, setGrade] = useState<string>('');
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [onlyTradeable, setOnlyTradeable] = useState<boolean>(true);

  // Filter sheet draft
  const [filterSheetOpen, setFilterSheetOpen] = useState<boolean>(false);
  const [categories, setCategories] = useState<SellerCategoryItem[]>([]);

  // Paginated feed state
  const [items, setItems] = useState<any[]>([]);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Load persisted "Only listings I can trade on" toggle (§5)
  useEffect(() => {
    AsyncStorage.getItem(ONLY_TRADEABLE_STORAGE_KEY)
      .then(val => {
        if (val !== null) {
          setOnlyTradeable(val === '1');
        }
      })
      .catch(() => { });
  }, []);

  const toggleOnlyTradeable = () => {
    setOnlyTradeable(prev => {
      const next = !prev;
      AsyncStorage.setItem(ONLY_TRADEABLE_STORAGE_KEY, next ? '1' : '0').catch(() => { });
      return next;
    });
  };

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Load buyer's mapped categories with subcategories from /categories/mine (§5)
  useEffect(() => {
    fetchBuyerCategoriesWithSubcategories(token, apiBaseUrl, user)
      .then(cats => {
        if (cats.length > 0) setCategories(cats);
      })
      .catch(() => { });
  }, [token, apiBaseUrl, user]);

  const activeCategorySubcategories = useMemo(() => {
    if (!categoryId) return [];
    const cat = categories.find(c => sameGuid(c.id, categoryId));
    return cat?.subcategories || [];
  }, [categories, categoryId]);

  const mapListingItem = useCallback(
    (i: any, idx: number) => {
      const totalQty = Number(i.quantity ?? i.totalQuantity ?? 100);
      const remQty = Number(i.remainingQuantity ?? i.availableQuantity ?? totalQty);
      const uom = i.uom || 'kg';
      const pricePerUnit = Number(i.pricePerUnit ?? i.askingPrice ?? i.priceNum ?? 0);
      const isDirectSale =
        Boolean(i.isDirectSale) ||
        String(i.saleType || '').toLowerCase() === 'directsale';
      const allowPartialBids = i.allowPartialBids !== false;
      const minBidQuantity = Number(i.minBidQuantity ?? 0);
      const expiresAt = i.expiresAt || i.expiryDate;
      const expSecs = expiresAt
        ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
        : 43200;
      const coverImg =
        i.primaryImageUrl ||
        i.imageUrl ||
        i.defaultImageThumbnailUrl ||
        i.categoryIconUrl ||
        (Array.isArray(i.images) && i.images.length > 0
          ? i.images.find((im: any) => im.isPrimary)?.url ||
          i.images[0]?.url ||
          i.images[0]?.imageUrl
          : null);

      const sellerLabel =
        i.sellerName ||
        i.anonymizedSeller ||
        i.sellerCode ||
        (i.sellerId ? `Seller #${String(i.sellerId).slice(-4).toUpperCase()}` : 'Seller #4F2A');

      return {
        ...i,
        id: String(i.id || i.listingId || idx),
        itemNo: i.itemNo || i.listingNumber || i.code || undefined,
        name: i.name || i.productName || i.title || 'Seafood Listing',
        categoryName: i.categoryName || i.category || '',
        subcategoryName: i.subcategoryName || i.subcategory || '',
        totalQty,
        remQty,
        uom,
        pricePerUnit,
        isDirectSale,
        allowPartialBids,
        minBidQuantity,
        freshness: i.freshness || 'FreshOnIce',
        grade: i.grade || 'A',
        region: i.region || i.location || 'Coastal Hub',
        sellerLabel,
        sellerRating: Number(i.sellerRating ?? i.rating ?? 4.8),
        sellerVerified: i.sellerVerified !== false && i.isVerified !== false,
        bidsCount: Number(i.bidsCount ?? i.bidCount ?? i.bids ?? 0),
        coverImg,
        expSecs,
        tradeBlockedReason: i.tradeBlockedReason || null,
      };
    },
    []
  );

  const loadListingsPage = useCallback(
    async (targetPage: number, replace = false) => {
      if (targetPage === 1 && !refreshing) {
        setLoading(true);
      } else if (targetPage > 1) {
        setLoadingMore(true);
      }

      try {
        const res = await getMarketListings(token, apiBaseUrl, {
          page: targetPage,
          pageSize: PAGE_SIZE,
          categoryId: categoryId || undefined,
          subcategoryId: subcategoryId || undefined,
          search: debouncedSearch || undefined,
          freshness: freshness || undefined,
          grade: grade || undefined,
          minPrice: minPrice || undefined,
          maxPrice: maxPrice || undefined,
        });

        const rawList = Array.isArray(res)
          ? res
          : res?.items || res?.data || res?.listings || [];
        const mapped = rawList.map((it: any, idx: number) =>
          mapListingItem(it, (targetPage - 1) * PAGE_SIZE + idx)
        );

        setItems(prev => (replace || targetPage === 1 ? mapped : [...prev, ...mapped]));
        setPage(targetPage);
        setHasMore(mapped.length >= PAGE_SIZE);
      } catch (err) {
        if (replace || targetPage === 1) {
          setItems([]);
        }
        setHasMore(false);
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [
      token,
      apiBaseUrl,
      categoryId,
      subcategoryId,
      debouncedSearch,
      freshness,
      grade,
      minPrice,
      maxPrice,
      refreshing,
      mapListingItem,
    ]
  );

  useEffect(() => {
    loadListingsPage(1, true);
  }, [categoryId, subcategoryId, debouncedSearch, freshness, grade, minPrice, maxPrice]); // eslint-disable-line react-hooks/exhaustive-deps

  const onRefresh = () => {
    setRefreshing(true);
    loadListingsPage(1, true);
  };

  const onEndReached = () => {
    if (!loading && !loadingMore && hasMore) {
      loadListingsPage(page + 1, false);
    }
  };

  const activeFilterCount =
    (categoryId ? 1 : 0) +
    (subcategoryId ? 1 : 0) +
    (freshness ? 1 : 0) +
    (grade ? 1 : 0) +
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0);

  const visibleItems = useMemo(() => {
    if (isReadOnly || !onlyTradeable) return items;
    return items.filter(it => !it.tradeBlockedReason);
  }, [items, onlyTradeable, isReadOnly]);

  const clearAllFilters = () => {
    setCategoryId('');
    setSubcategoryId('');
    setFreshness('');
    setGrade('');
    setMinPrice('');
    setMaxPrice('');
  };

  const renderItem = useCallback(
    ({ item }: { item: any }) => {
      const blocked = !isReadOnly && Boolean(item.tradeBlockedReason);
      const ratio =
        item.totalQty > 0
          ? Math.min(1, Math.max(0, item.remQty / item.totalQty))
          : 1;

      const openDetail = (openAction = false) => {
        setSelectedItem(item);
        nav.navigate('ItemDetailBuyer', {
          listingId: item.id,
          item,
          readOnly: isReadOnly,
          openBidModal: openAction && !item.isDirectSale && !blocked,
          openBuyNowModal: openAction && item.isDirectSale && !blocked,
        });
      };

      const expiryProps = resolveMarketExpiryProps(item);
      const expiryDateText = formatMarketExpiryLabel(item);
      const specTags: MarketCardTag[] = [
        ...(item.isDirectSale ? [{ label: 'Direct sale', tone: 'green' as const }] : []),
        {
          label: item.allowPartialBids
            ? item.minBidQuantity > 0
              ? `Partial OK · min ${item.minBidQuantity} ${item.uom}`
              : 'Partial OK'
            : 'Full lot only',
        },
        { label: item.freshness },
        { label: `Grade ${item.grade}` },
        ...(blocked ? [{ label: 'Outside your region', tone: 'danger' as const }] : []),
      ];

      return (
        <MarketCard
          variant="listing"
          layout="list"
          title={item.name}
          meta={`${aqua ? '💧' : '⚓'} ${item.region} · ${[item.categoryName, item.subcategoryName].filter(Boolean).join(' • ') || productTypeLabel}`}
          secondaryMeta={`${item.sellerLabel} ★ ${item.sellerRating.toFixed(1)}${item.sellerVerified ? ' · ✓ Verified' : ''}`}
          speciesHint={item.subcategoryName || item.categoryName || item.name}
          imageUrl={item.coverImg}
          topLeftBadge={item.itemNo}
          topRightBadge={`✓ Gr. ${item.grade || 'A'}`}
          countBadge={
            item.bidsCount > 0
              ? `${item.bidsCount} ${item.bidsCount === 1 ? 'bid' : 'bids'}`
              : undefined
          }
          expiresAt={expiryProps.expiresAt}
          seedSeconds={expiryProps.seedSeconds}
          expiryLabel={expiryDateText}
          progressRatio={ratio}
          progressLabel={`${item.remQty} of ${item.totalQty} ${item.uom} available`}
          tags={specTags}
          priceLabel={`₹${item.pricePerUnit.toLocaleString('en-IN')} / ${item.uom}`}
          priceSubLabel={item.isDirectSale ? 'Fixed price' : 'Asking price'}
          ctaLabel={
            isReadOnly
              ? 'View Details →'
              : blocked
                ? 'View'
                : item.isDirectSale
                  ? 'Buy now →'
                  : 'Place bid →'
          }
          ctaTone={
            isReadOnly || blocked ? 'muted' : item.isDirectSale ? 'green' : 'amber'
          }
          disabled={blocked}
          onCtaPress={() => openDetail(!isReadOnly && !blocked)}
          onPress={() => openDetail(false)}
        />
      );
    },
    [aqua, isReadOnly, nav, productTypeLabel, setSelectedItem]
  );

  return (
    <View style={styles.container}>
      <AppBar />
      {isReadOnly && (
        <Header
          noSafeArea
          title="Market (Live Listings)"
          onBack={() => nav.goBack()}
        />
      )}

      {/* Curved Royal Marine Navy Market Crest + Search + Filter */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroEyebrow}>{t('LIVE MARKETPLACE')}</Text>
            <Text style={styles.heroTitle}>{t(productTypeLabel)} {t('Market')}</Text>
          </View>
          <View style={styles.countHeroPill}>
            <Text style={styles.countHeroText}>
              {visibleItems.length} {t(visibleItems.length === 1 ? 'lot' : 'lots')}
            </Text>
          </View>
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Icon name="search" size={15} color={T.navy} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t('Search listings, varieties, ports…')}
              placeholderTextColor="#94A3B8"
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')} hitSlop={8} style={styles.clearBtn}>
                <Icon name="x" size={12} color={T.text3} />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={styles.filterBtn}
            onPress={() => setFilterSheetOpen(true)}
            activeOpacity={0.85}
          >
            <Icon name="filter" size={16} color="#FFFFFF" />
            {activeFilterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* "Only listings I can trade on" Toggle (§5) */}
        {!isReadOnly && (
          <View style={styles.toggleBar}>
            <TouchableOpacity
              style={styles.tradeableToggle}
              onPress={toggleOnlyTradeable}
              activeOpacity={0.82}
            >
              <View style={[styles.checkbox, onlyTradeable && styles.checkboxOn]}>
                {onlyTradeable && <Icon name="check" size={11} color={T.navy} />}
              </View>
              <Text style={styles.tradeableToggleText}>{t('Only listings I can trade on')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </LinearGradient>

      {loading && items.length === 0 ? (
        <ListCardSkeleton count={4} withThumb />
      ) : (
        <FlatList
          data={visibleItems}
          keyExtractor={i => String(i.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={T.navy}
            />
          }
          ListFooterComponent={
            loadingMore ? (
              <ListCardSkeleton count={1} withThumb compact style={{ paddingHorizontal: 0 }} />
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconWrap}>
                <Icon name="package" size={26} color={T.navy} />
              </View>
              <Text style={styles.emptyTitle}>{t('No live listings match your filters')}</Text>
              <Text style={styles.emptySub}>
                {t('Try clearing your filters or unchecking "Only listings I can trade on".')}
              </Text>
              {activeFilterCount > 0 && (
                <Button
                  label="Reset Filters"
                  variant="secondary"
                  size="sm"
                  onPress={clearAllFilters}
                />
              )}
            </View>
          }
        />
      )}

      {/* Filter Bottom Sheet (§5) */}
      <Modal
        visible={filterSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterSheetOpen(false)}
      >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={[styles.sheetOverlay, { paddingBottom: effectiveBottomInset }]}
            onLayout={onContainerLayout}
          >
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              onPress={() => setFilterSheetOpen(false)}
            />
            <View style={styles.sheetBox}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>{t('Filter')} {t(productTypeLabel)} {t('Market')}</Text>
                <TouchableOpacity onPress={() => setFilterSheetOpen(false)}>
                  <Icon name="x" size={20} color={T.text2} />
                </TouchableOpacity>
              </View>

                <ScrollView
                  contentContainerStyle={{ gap: 14, paddingBottom: 20 }}
                  keyboardShouldPersistTaps="handled"
                >
                  {/* Category */}
                  {categories.length > 0 && (
                    <View style={{ gap: 6 }}>
                      <Text style={styles.filterGroupLabel}>Category</Text>
                      <View style={styles.filterChipsWrap}>
                        <TouchableOpacity
                          style={[styles.fChip, !categoryId && styles.fChipActive]}
                          onPress={() => {
                            setCategoryId('');
                            setSubcategoryId('');
                          }}
                        >
                          <Text style={[styles.fChipText, !categoryId && styles.fChipTextActive]}>
                            All
                          </Text>
                        </TouchableOpacity>
                        {categories.map(c => {
                          const active = sameGuid(c.id, categoryId);
                          return (
                            <TouchableOpacity
                              key={c.id}
                              style={[styles.fChip, active && styles.fChipActive]}
                              onPress={() => {
                                setCategoryId(active ? '' : c.id);
                                setSubcategoryId('');
                              }}
                            >
                              <Text style={[styles.fChipText, active && styles.fChipTextActive]}>
                                {c.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {/* Subcategory (Variety) */}
                  {activeCategorySubcategories.length > 0 && (
                    <View style={{ gap: 6 }}>
                      <Text style={styles.filterGroupLabel}>Variety (Subcategory)</Text>
                      <View style={styles.filterChipsWrap}>
                        <TouchableOpacity
                          style={[styles.fChip, !subcategoryId && styles.fChipActive]}
                          onPress={() => setSubcategoryId('')}
                        >
                          <Text style={[styles.fChipText, !subcategoryId && styles.fChipTextActive]}>
                            All Varieties
                          </Text>
                        </TouchableOpacity>
                        {activeCategorySubcategories.map(s => {
                          const active = sameGuid(s.id, subcategoryId);
                          return (
                            <TouchableOpacity
                              key={s.id}
                              style={[styles.fChip, active && styles.fChipActive]}
                              onPress={() => setSubcategoryId(active ? '' : s.id)}
                            >
                              <Text style={[styles.fChipText, active && styles.fChipTextActive]}>
                                {s.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {/* Freshness */}
                  <View style={{ gap: 6 }}>
                    <Text style={styles.filterGroupLabel}>
                      {aqua ? 'Aquafood' : 'Seafood'} Freshness
                    </Text>
                    <View style={styles.filterChipsWrap}>
                      {FRESHNESS_FILTERS.map(f => {
                        const active = freshness === f.code;
                        return (
                          <TouchableOpacity
                            key={f.label}
                            style={[styles.fChip, active && styles.fChipActive]}
                            onPress={() => setFreshness(f.code)}
                          >
                            <Text style={[styles.fChipText, active && styles.fChipTextActive]}>
                              {f.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {/* Grade */}
                  <View style={{ gap: 6 }}>
                    <Text style={styles.filterGroupLabel}>
                      {aqua ? 'Aquafood' : 'Seafood'} Grade
                    </Text>
                    <View style={styles.filterChipsWrap}>
                      {GRADE_FILTERS.map(g => {
                        const active = grade === g.code;
                        return (
                          <TouchableOpacity
                            key={g.label}
                            style={[styles.fChip, active && styles.fChipActive]}
                            onPress={() => setGrade(g.code)}
                          >
                            <Text style={[styles.fChipText, active && styles.fChipTextActive]}>
                              {g.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {/* Price Range */}
                  <View style={{ gap: 6 }}>
                    <Text style={styles.filterGroupLabel}>Price Range (₹ per unit)</Text>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <TextInput
                        value={minPrice}
                        onChangeText={setMinPrice}
                        placeholder="Min ₹"
                        placeholderTextColor={T.text3}
                        keyboardType="numeric"
                        style={styles.priceInput}
                      />
                      <TextInput
                        value={maxPrice}
                        onChangeText={setMaxPrice}
                        placeholder="Max ₹"
                        placeholderTextColor={T.text3}
                        keyboardType="numeric"
                        style={styles.priceInput}
                      />
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                    <Button
                      label="Reset"
                      variant="secondary"
                      onPress={clearAllFilters}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label="Apply Filters"
                      onPress={() => setFilterSheetOpen(false)}
                      style={{ flex: 1.4 }}
                    />
                  </View>
                </ScrollView>
            </View>
      </KeyboardAvoidingView>
    </Modal>
    </View >
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  heroCrest: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 10,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroEyebrow: { fontSize: 10, fontWeight: '900', color: '#FCD34D', letterSpacing: 1 },
  heroTitle: { fontSize: 21, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.3 },
  countHeroPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    paddingHorizontal: 11,
    paddingVertical: 4.5,
    borderRadius: 999,
  },
  countHeroText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBox: {
    flex: 1,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, fontWeight: '600', color: T.text1, paddingVertical: 0 },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: T.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: { fontSize: 10, fontWeight: '900', color: '#fff' },

  toggleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  tradeableToggle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  checkboxOn: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  tradeableToggleText: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.92)' },

  listContent: { padding: 16, gap: 14, paddingBottom: 32 },
  card: {
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    overflow: 'hidden',
  },
  cardGreyed: { opacity: 0.5 },
  accent: { height: 3, backgroundColor: T.navy },
  cardBody: { padding: 14, gap: 10 },
  topRow: { flexDirection: 'row', gap: 12 },
  imgBox: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverImg: { width: '100%', height: '100%' },
  emoji: { fontSize: 36 },
  topInfo: { flex: 1, gap: 3 },
  nameHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  name: { fontSize: 15, fontWeight: '800', color: T.text1, flex: 1 },
  itemNo: { fontSize: 11, fontWeight: '700', color: T.text3 },
  categoryLine: { fontSize: 12, color: T.text2, fontWeight: '600' },
  sourcingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sourcingIcon: { fontSize: 12 },
  sourcingText: { fontSize: 11, color: T.text2, fontWeight: '700', flex: 1 },
  sellerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 },
  sellerName: { fontSize: 11, fontWeight: '700', color: T.text2 },
  sellerRating: { fontSize: 11, fontWeight: '800', color: T.amber },
  verifiedBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: '#DCFCE7',
  },
  verifiedBadgeText: { fontSize: 10, fontWeight: '800', color: '#15803D' },

  priceBoxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  priceLabel: { fontSize: 10, fontWeight: '800', color: T.text3, letterSpacing: 0.4 },
  price: { fontSize: 18, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  bidCountText: { fontSize: 11, fontWeight: '700', color: T.text2 },

  qtyProgressWrap: { gap: 5 },
  qtyHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  qtyTitle: { fontSize: 11, fontWeight: '700', color: T.text3 },
  qtyValue: { fontSize: 12, fontWeight: '800', color: T.text1 },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: T.navy },

  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: `${T.navy}08`,
    borderWidth: 1,
    borderColor: `${T.navy}20`,
  },
  tagDirect: { backgroundColor: '#DCFCE7', borderColor: '#BBF7D0' },
  tagBlocked: { backgroundColor: '#FEE2E2', borderColor: '#FECACA' },
  tagText: { fontSize: 11, fontWeight: '700', color: T.navy },

  divider: { height: 1, backgroundColor: T.hairline },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 42,
    borderRadius: 10,
    backgroundColor: T.amber,
  },
  ctaBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  blockedViewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  blockedViewBtnText: { fontSize: 13, fontWeight: '800', color: T.text2 },
  readOnlyFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  readOnlyText: { fontSize: 11, color: T.text3, fontWeight: '600' },
  viewDetailLink: { fontSize: 12, color: T.navy, fontWeight: '800' },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 10 },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19 },

  sheetOverlay: { flex: 1, backgroundColor: T.overlay, justifyContent: 'flex-end' },
  sheetBox: {
    backgroundColor: T.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '80%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  filterGroupLabel: { fontSize: 12, fontWeight: '800', color: T.text2 },
  filterChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  fChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  fChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  fChipTextActive: { color: '#fff', fontWeight: '800' },
  priceInput: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    paddingHorizontal: 12,
    fontSize: 14,
    color: T.text1,
    backgroundColor: T.bg,
  },
});
