import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, TextInput, RefreshControl } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { AppBar } from '../../components/ui/AppBar';
import { Header } from '../../components/ui/Header';
import { Icon } from '../../components/ui/Icon';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { SELLER_ITEMS } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';

type Nav = NativeStackNavigationProp<RootStackParams>;
type Item = (typeof SELLER_ITEMS)[number];

const PAGE_SIZE = 10;
const LOAD_DELAY_MS = 600;

export const ItemsForBidListScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const { setSelectedItem, apiBaseUrl, token } = useAppStore();
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPublicListings = useCallback(async () => {
    setLoading(true);
    try {
      let url = `${apiBaseUrl.replace(/\/$/, '')}/api/v1/listings/public`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      let res = await fetch(url, { headers });
      if (!res.ok) {
        url = `${apiBaseUrl.replace(/\/$/, '')}/api/v1/listings`;
        res = await fetch(url, { headers });
      }

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const rawList = Array.isArray(data) ? data : (data.items || data.data || data.listings || []);
        const mapped = rawList.map((i: any, idx: number) => ({
          id: i.id || idx,
          name: i.name || i.title || 'Listing Item',
          sub: i.subcategoryName || i.categoryName || i.subcategory || 'Seafood',
          qty: i.quantity ? `${i.quantity} ${i.uom || 'kg'}` : (i.qty || '100 kg'),
          priceNum: Number(i.pricePerUnit || i.priceNum || 0),
          price: i.pricePerUnit ? `₹${i.pricePerUnit}/${i.uom || 'kg'}` : (i.price || '₹0/kg'),
          status: i.status || 'live',
          bids: Number(i.bidsCount || i.bids || 0),
          img: i.imageUrl || i.defaultImageThumbnailUrl || '🐟',
          grade: i.grade || 'A',
          freshness: i.freshness || 'Fresh on ice',
          region: i.region || i.location || 'India',
          uom: i.uom || 'kg',
          ...i,
        }));
        setItems(mapped);
      } else {
        setItems([]);
      }
    } catch (err) {
      console.warn('[ItemsForBidListScreen] fetchPublicListings error:', err);
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiBaseUrl, token]);

  useEffect(() => {
    fetchPublicListings();
  }, [fetchPublicListings]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchPublicListings();
  }, [fetchPublicListings]);

  const q = search.trim().toLowerCase();
  const filteredItems = items.filter(i =>
    !q || String(i.name || '').toLowerCase().includes(q) || String(i.sub || '').toLowerCase().includes(q) || String(i.region || '').toLowerCase().includes(q)
  );

  const renderItem = useCallback(({ item }: { item: Item }) => (
    <TouchableOpacity
      onPress={() => { setSelectedItem(item); nav.navigate('ItemDetailBuyer'); }}
      style={styles.card}
      activeOpacity={0.85}
    >
      <View style={styles.accent} />
      <View style={styles.cardBody}>
        <View style={styles.topRow}>
          <View style={styles.imgBox}>
            <Text style={styles.emoji}>{item.img}</Text>
          </View>
          <View style={styles.topInfo}>
            <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.sub}>{item.sub} · {item.qty}</Text>
            <View style={styles.locRow}>
              <Icon name="mapPin" size={12} color={T.text3} />
              <Text style={styles.locText} numberOfLines={1}>{item.region}</Text>
            </View>
          </View>
          {item.bids > 0 && (
            <View style={styles.bidsBadge}>
              <Icon name="gavel" size={11} color="#fff" />
              <Text style={styles.bidsBadgeText}>{item.bids}</Text>
            </View>
          )}
        </View>

        <View style={styles.priceRow}>
          <Text style={styles.price}>{item.price}</Text>
          <CountdownTimer seedSeconds={item.id * 9341 + 2700} compact />
        </View>

        <View style={styles.tagsRow}>
          <View style={styles.tag}>
            <Icon name="shield" size={10} color={T.navy} />
            <Text style={styles.tagText}>Grade {item.grade}</Text>
          </View>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{item.freshness}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <TouchableOpacity onPress={() => { setSelectedItem(item); nav.navigate('ItemDetailBuyer', { openBidModal: true }); }} style={styles.bidBtn} activeOpacity={0.85}>
          <Icon name="gavel" size={14} color="#fff" />
          <Text style={styles.bidBtnText}>Place a Bid</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  ), [nav, setSelectedItem]);

  return (
    <View style={styles.container}>
      <AppBar />
      <Header noSafeArea title="Items for Bid" onBack={() => nav.goBack()} />

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Icon name="search" size={16} color={T.text3} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search products, sellers, regions…"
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

      <Text style={styles.countText}>
        Showing {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
      </Text>

      <FlatList
        data={filteredItems}
        keyExtractor={i => String(i.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.navy} />}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  searchRow: { paddingHorizontal: 16, paddingTop: 12 },
  searchBox: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.card, borderRadius: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: T.hairline },
  searchInput: { flex: 1, fontSize: 14, color: T.text1, paddingVertical: 0 },
  clearText: { color: T.text3, fontSize: 14, paddingHorizontal: 4 },
  countText: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4, fontSize: 12, color: T.text3, fontWeight: '600' },
  listContent: { padding: 16, paddingTop: 8, gap: 12 },

  card: { borderRadius: 14, backgroundColor: T.card, borderWidth: 1, borderColor: T.cardBorder, overflow: 'hidden' },
  accent: { height: 3, backgroundColor: T.navy },
  cardBody: { padding: 14, gap: 10 },
  topRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  imgBox: { width: 72, height: 72, borderRadius: 12, backgroundColor: `${T.navy}10`, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 40 },
  topInfo: { flex: 1, gap: 3, justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: '800', color: T.text1 },
  sub: { fontSize: 12, color: T.text2, fontWeight: '600' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  locText: { fontSize: 11, color: T.text3, flexShrink: 1 },
  bidsBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: T.amber },
  bidsBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },

  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  price: { fontSize: 20, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },

  tagsRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: `${T.navy}08`, borderWidth: 1, borderColor: `${T.navy}20` },
  tagText: { fontSize: 11, fontWeight: '700', color: T.navy },

  divider: { height: 1, backgroundColor: T.hairline },
  bidBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 42, borderRadius: 10, backgroundColor: T.amber },
  bidBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },

  footerLoading: { paddingVertical: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  footerText: { fontSize: 13, color: T.text3 },
  footerEnd: { paddingVertical: 24, alignItems: 'center' },
  footerEndText: { fontSize: 12, color: T.text3 },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 8 },
  emptyIconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: `${T.navy}10`, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.text1, textAlign: 'center' },
  emptySub: { fontSize: 13, color: T.text3, textAlign: 'center', lineHeight: 19 },
});
