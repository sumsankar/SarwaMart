import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { Icon } from '../../components/ui/Icon';
import { ListCardSkeleton } from '../../components/ui/Skeleton';
import {
  MarketCard,
  formatMarketExpiryLabel,
  resolveMarketExpiryProps,
} from '../../components/ui/MarketCard';
import { Button } from '../../components/ui/Button';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useT } from '../../i18n';
import { useAppStore } from '../../store/appStore';
import {
  getOpenBuyerRequests,
  getSellerCategories,
  getSellerProductTypeLabel,
} from '../../services/sellerService';
import { sameGuid } from '../../services/registrationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

export const BuyerRequestsListScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const t = useT();
  const { setSelectedRequest, apiBaseUrl, token, user } = useAppStore();

  const [search, setSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const sellerCategories = useMemo(() => getSellerCategories(user), [user]);
  const productTypeLabel = getSellerProductTypeLabel(user);

  const fetchBuyerRequests = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);

      try {
        const data = await getOpenBuyerRequests(token, apiBaseUrl, {
          page: 1,
          pageSize: 30,
          categoryId: selectedCategoryId || undefined,
          productTypeId: user?.productTypeId ? String(user.productTypeId) : undefined,
        });
        const rawList = Array.isArray(data)
          ? data
          : data?.items || data?.data || data?.requests || [];

        const mapped = rawList
          .filter((r: any) => {
            if (user?.productTypeId && r.productTypeId) {
              return sameGuid(r.productTypeId, user.productTypeId);
            }
            return true;
          })
          .map((r: any, idx: number) => {
            const uom = r.uom || 'kg';
            const totalQty = Number(r.quantity ?? r.totalQuantity ?? 0);
            const remQty = Number(r.remainingQuantity ?? totalQty);
            const targetPrice = Number(r.targetPrice ?? r.expectedPrice ?? r.pricePerUnit ?? 0);
            const expiresAt = r.expiresAt || r.validUntil;
            const expSecs = expiresAt
              ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
              : 43200;
            const buyerObj =
              r.buyer && typeof r.buyer === 'object' ? (r.buyer as Record<string, any>) : null;
            const anonBuyer = String(
              buyerObj?.displayName ||
                buyerObj?.name ||
                r.buyerCode ||
                r.anonymizedBuyer ||
                (typeof r.buyer === 'string' && r.buyer.trim() ? r.buyer : '') ||
                (buyerObj?.buyerId || r.buyerId
                  ? `Buyer #${String(buyerObj?.buyerId || r.buyerId).slice(-4).toUpperCase()}`
                  : `Buyer #${4800 + idx}`)
            );

            return {
              ...r,
              id: String(r.id || r.requestId || idx),
              buyer: anonBuyer,
              verified: true,
              loc: r.region || r.location || r.loc || 'India',
              time: r.createdAt
                ? new Date(r.createdAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                  })
                : 'Recent',
              product: r.name || r.productName || r.product || `${productTypeLabel} Request`,
              sub: r.subcategoryName || r.categoryName || r.sub || productTypeLabel,
              totalQty,
              remQty,
              uom,
              qty: `${remQty} ${uom}`,
              targetPrice,
              price:
                targetPrice > 0
                  ? `₹${targetPrice.toLocaleString('en-IN')}/${uom}`
                  : 'Open Price',
              note: r.description || r.note || '',
              expSecs,
            };
          });

        setItems(mapped);
      } catch (err) {
        console.warn('[BuyerRequestsListScreen] fetchBuyerRequests error:', err);
        setItems([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiBaseUrl, token, selectedCategoryId, user?.productTypeId, productTypeLabel]
  );

  useEffect(() => {
    fetchBuyerRequests();
  }, [fetchBuyerRequests]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(r => {
      if (selectedCategoryId && r.categoryId && !sameGuid(r.categoryId, selectedCategoryId)) {
        return false;
      }
      if (!q) return true;
      return (
        String(r.product || '').toLowerCase().includes(q) ||
        String(r.sub || '').toLowerCase().includes(q) ||
        String(r.buyer || '').toLowerCase().includes(q) ||
        String(r.loc || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, selectedCategoryId]);

  const renderItem = useCallback(
    ({ item: req }: { item: any }) => {
      const openDetail = (openProposalSheet = false) => {
        setSelectedRequest(req);
        nav.navigate('BuyerRequestDetail', {
          requestId: req.id,
          request: req,
          openProposalSheet,
        });
      };

      const expiryProps = resolveMarketExpiryProps(req);
      const expiryDateText = formatMarketExpiryLabel(req);

      return (
        <MarketCard
          variant="request"
          layout="list"
          title={req.product}
          meta={`${req.sub} · ${req.remQty} ${req.uom} needed`}
          secondaryMeta={req.note || `${req.loc} · ${req.time}`}
          speciesHint={req.sub || req.product}
          topLeftBadge={req.buyer}
          topRightBadge="Buying Demand"
          expiresAt={expiryProps.expiresAt}
          seedSeconds={expiryProps.seedSeconds}
          expiryLabel={expiryDateText}
          priceLabel={req.price}
          priceSubLabel={`Target · ${req.loc}`}
          ctaLabel="Submit Proposal →"
          ctaTone="navy"
          onCtaPress={() => openDetail(true)}
          onPress={() => openDetail(false)}
        />
      );
    },
    [nav, setSelectedRequest]
  );

  return (
    <View style={styles.container}>
      <AppBar />

      {/* Curved Royal Marine Navy Crest + Search + Category Filter */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <View style={styles.titleBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroEyebrow}>{t('OPEN MARKET DEMAND')}</Text>
            <Text style={styles.pageTitle}>{t('Buyer Requests')}</Text>
          </View>
          <View style={styles.ptChip}>
            <Text style={styles.ptChipText}>{t(productTypeLabel)}</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Icon name="search" size={15} color={T.navy} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('Search product, subcategory, region…')}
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

        {sellerCategories.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catFilterScroll}
          >
            <TouchableOpacity
              style={[styles.catChip, !selectedCategoryId && styles.catChipActive]}
              onPress={() => setSelectedCategoryId('')}
              activeOpacity={0.82}
            >
              <Text style={[styles.catChipText, !selectedCategoryId && styles.catChipTextActive]}>
                {t('All Categories')}
              </Text>
            </TouchableOpacity>
            {sellerCategories.map(c => {
              const active = sameGuid(c.id, selectedCategoryId);
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.catChip, active && styles.catChipActive]}
                  onPress={() => setSelectedCategoryId(active ? '' : c.id)}
                  activeOpacity={0.82}
                >
                  <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </LinearGradient>

      <Text style={styles.countText}>
        {t('Showing')} {filteredItems.length} {t(filteredItems.length === 1 ? 'request' : 'requests')}
      </Text>

      {loading && items.length === 0 ? (
        <ListCardSkeleton count={4} />
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={r => String(r.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchBuyerRequests(true)}
              tintColor={T.navy}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconWrap}>
                <Icon name="search" size={26} color={T.amber} />
              </View>
              <Text style={styles.emptyTitle}>{t('No open buyer requests found')}</Text>
              <Text style={styles.emptySub}>
                {t('Pull down to refresh or clear your category/search filters.')}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  heroCrest: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 11,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  titleBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FCD34D',
    letterSpacing: 1,
  },
  pageTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.3 },
  ptChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  ptChipText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },

  searchBox: {
    height: 44,
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    paddingHorizontal: 12,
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

  catFilterScroll: { paddingHorizontal: 16, gap: 7 },
  catChip: {
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  catChipActive: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  catChipText: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.88)' },
  catChipTextActive: { color: T.navy, fontWeight: '900' },

  countText: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    fontSize: 12,
    color: T.text3,
    fontWeight: '600',
  },
  listContent: { padding: 16, paddingTop: 6, paddingBottom: 28, gap: 12 },

  card: {
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    overflow: 'hidden',
  },
  accent: { height: 3, backgroundColor: T.amber },
  cardBody: { padding: 14, gap: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  buyerBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: `${T.amber}18`,
  },
  buyerBadgeText: { fontSize: 11, fontWeight: '800', color: T.amber },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontSize: 11, color: T.text3 },

  productRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: `${T.navy}10`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { fontSize: 28 },
  productInfo: { flex: 1, gap: 2 },
  product: { fontSize: 16, fontWeight: '900', color: T.text1 },
  productMeta: { fontSize: 12, color: T.text2, fontWeight: '600' },
  targetLabel: { fontSize: 9, fontWeight: '800', color: T.text3, letterSpacing: 0.4 },
  priceRight: { fontSize: 16, fontWeight: '900', color: T.amber },
  note: { fontSize: 12, color: T.text2, lineHeight: 17 },

  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
  },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timerLabel: { fontSize: 11, color: T.text3, fontWeight: '600' },

  empty: {
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16, fontWeight: '900', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text2, textAlign: 'center', lineHeight: 19 },
});
