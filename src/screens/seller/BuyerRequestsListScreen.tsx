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
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { Icon } from '../../components/ui/Icon';
import { Button } from '../../components/ui/Button';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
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
            const anonBuyer =
              r.buyerCode ||
              r.anonymizedBuyer ||
              (r.buyerId
                ? `Buyer #${String(r.buyerId).slice(-4).toUpperCase()}`
                : `Buyer #${4800 + idx}`);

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

      return (
        <TouchableOpacity
          onPress={() => openDetail(false)}
          style={styles.card}
          activeOpacity={0.88}
        >
          <View style={styles.accent} />
          <View style={styles.cardBody}>
            <View style={styles.headerRow}>
              <View style={styles.buyerBadge}>
                <Text style={styles.buyerBadgeText}>{req.buyer}</Text>
              </View>
              <View style={styles.metaRow}>
                <Icon name="mapPin" size={11} color={T.text3} />
                <Text style={styles.meta} numberOfLines={1}>
                  {req.loc} · {req.time}
                </Text>
              </View>
            </View>

            <View style={styles.productRow}>
              <View style={styles.iconBox}>
                <Text style={styles.iconText}>{productIcon(req.sub || req.product)}</Text>
              </View>
              <View style={styles.productInfo}>
                <Text style={styles.product} numberOfLines={1}>
                  {req.product}
                </Text>
                <Text style={styles.productMeta}>
                  {req.sub} · {req.remQty} {req.uom} needed
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.targetLabel}>TARGET</Text>
                <Text style={styles.priceRight} numberOfLines={1}>
                  {req.price}
                </Text>
              </View>
            </View>

            {req.note ? (
              <Text style={styles.note} numberOfLines={2}>
                {req.note}
              </Text>
            ) : null}

            <View style={styles.footerRow}>
              <View style={styles.timerRow}>
                <Text style={styles.timerLabel}>Closes in</Text>
                <CountdownTimer seedSeconds={req.expSecs || 28800} compact />
              </View>
              <Button
                label="Submit Proposal →"
                onPress={() => openDetail(true)}
                size="sm"
              />
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [nav, setSelectedRequest]
  );

  return (
    <View style={styles.container}>
      <AppBar />

      <View style={styles.topHeader}>
        <View style={styles.titleBar}>
          <Text style={styles.pageTitle}>Buyer Requests</Text>
          <View style={styles.ptChip}>
            <Text style={styles.ptChipText}>{productTypeLabel} Only</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Icon name="search" size={16} color={T.text3} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search product, subcategory, region…"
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

      {/* Category Filter Chips */}
      {sellerCategories.length > 0 && (
        <View style={styles.catFilterWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catFilterScroll}
          >
            <TouchableOpacity
              style={[styles.catChip, !selectedCategoryId && styles.catChipActive]}
              onPress={() => setSelectedCategoryId('')}
            >
              <Text style={[styles.catChipText, !selectedCategoryId && styles.catChipTextActive]}>
                All Categories
              </Text>
            </TouchableOpacity>
            {sellerCategories.map(c => {
              const active = sameGuid(c.id, selectedCategoryId);
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.catChip, active && styles.catChipActive]}
                  onPress={() => setSelectedCategoryId(active ? '' : c.id)}
                >
                  <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      <Text style={styles.countText}>
        Showing {filteredItems.length} open {filteredItems.length === 1 ? 'request' : 'requests'}
      </Text>

      {loading && items.length === 0 ? (
        <View style={styles.empty}>
          <ActivityIndicator size="large" color={T.navy} />
          <Text style={styles.emptySub}>Loading open buyer requests…</Text>
        </View>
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
              <Text style={styles.emptyTitle}>No open buyer requests found</Text>
              <Text style={styles.emptySub}>
                Pull down to refresh or clear your category/search filters.
              </Text>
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
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  titleBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pageTitle: { fontSize: 20, fontWeight: '900', color: T.text1 },
  ptChip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: `${T.navy}10`,
  },
  ptChipText: { fontSize: 11, fontWeight: '800', color: T.navy },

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

  catFilterWrap: {
    backgroundColor: T.card,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  catFilterScroll: { paddingHorizontal: 16, gap: 8 },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  catChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  catChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  catChipTextActive: { color: '#fff' },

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

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 8 },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${T.amber}15`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19 },
});
