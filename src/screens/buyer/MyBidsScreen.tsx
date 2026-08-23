import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { SegTabs } from '../../components/ui/SegTabs';
import { StatusPill } from '../../components/ui/StatusPill';
import { Icon } from '../../components/ui/Icon';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { T } from '../../constants/tokens';
import { MY_BIDS, SELLER_ITEMS, BuyerBidItem } from '../../constants/mockData';
import { useAppStore } from '../../store/appStore';
import { getMyBids } from '../../services/negotiationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

type MyBid = BuyerBidItem;

const findItem = (itemId: number | string) => SELLER_ITEMS.find(i => String(i.id) === String(itemId));

export const MyBidsScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const { setSelectedItem, token, apiBaseUrl } = useAppStore();
  const [seg, setSeg] = useState('All');
  const [bidsList, setBidsList] = useState<BuyerBidItem[]>(MY_BIDS);
  const [refreshing, setRefreshing] = useState(false);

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

  const fetchUserBids = useCallback(async () => {
    try {
      const data = await getMyBids(token, apiBaseUrl);
      const rawList = extractNegotiationList(data);
      if (rawList.length > 0) {
        const mapped = rawList.map((b: any, idx: number) => {
          const uom = String(b.uom || b.unit || b.unitOfMeasure || 'kg').toLowerCase().includes('ton') ? 'MT' : 'kg';
          const nestedCounter = b.latestCounterOffer || b.counterOffer || b.counter || b.latestOffer || {};

          const counterPriceNum = Number(
            b.counterPricePerUnit ?? 
            b.counter_price_per_unit ?? 
            b.counterPriceNum ?? 
            b.counterPrice ?? 
            b.sellerCounterPricePerUnit ?? 
            b.buyerCounterPricePerUnit ?? 
            nestedCounter.pricePerUnit ?? 
            nestedCounter.price ?? 
            nestedCounter.counterPricePerUnit ?? 
            0
          );

          const counterQtyNum = Number(
            b.counterQuantity ?? 
            b.counter_quantity ?? 
            b.counterQtyNum ?? 
            b.counterQty ?? 
            b.sellerCounterQuantity ?? 
            b.buyerCounterQuantity ?? 
            nestedCounter.quantity ?? 
            nestedCounter.quantityRequested ?? 
            nestedCounter.qty ?? 
            0
          );

          const priceNum = Number(b.pricePerUnit ?? b.price_per_unit ?? b.priceNum ?? b.price ?? 0);
          const qtyNum = Number(b.quantityRequested ?? b.quantity_requested ?? b.quantity ?? b.qty ?? 100);
          const counterTotalNum = Number(b.counterTotalAmount ?? (counterPriceNum > 0 && counterQtyNum > 0 ? counterPriceNum * counterQtyNum : (counterPriceNum > 0 ? counterPriceNum * qtyNum : 0))) || 0;
          const statusStr = String(b.status || 'pending').toLowerCase();
          const hasCounter = statusStr.includes('counter') || counterPriceNum > 0;

          return {
            id: b.id || idx + 100,
            itemId: b.listingId || b.listing_id || b.itemId || idx,
            item: b.itemName || b.title || b.item || 'Listing Item',
            seller: b.sellerName || b.seller || 'Seller',
            price: b.priceDisplay || (priceNum > 0 ? `₹${priceNum.toLocaleString('en-IN')}/${uom}` : '₹0/kg'),
            priceNum,
            qty: b.qtyDisplay || `${qtyNum.toLocaleString('en-IN')} ${uom}`,
            status: b.status || 'pending',
            time: b.time || b.placedAt || b.createdAt || 'Just now',
            placedAt: b.placedAt || b.createdAt || b.time || 'Just now',
            img: b.img || '🐟',
            exchanges: Number(b.exchanges || (hasCounter ? 1 : 0)),
            counterPrice: b.counterPriceDisplay || (counterPriceNum > 0 ? `₹${counterPriceNum.toLocaleString('en-IN')}/${uom}` : undefined),
            counterPriceNum: counterPriceNum || undefined,
            counterQty: b.counterQtyDisplay || (counterQtyNum > 0 ? `${counterQtyNum.toLocaleString('en-IN')} ${uom}` : undefined),
            counterQtyNum: counterQtyNum || undefined,
            counterTotal: b.counterTotalDisplay || (counterTotalNum > 0 ? `₹${counterTotalNum.toLocaleString('en-IN')}` : undefined),
            counterBy: b.counterBy || nestedCounter.senderRole || (statusStr.includes('seller') ? 'Seller' : 'Buyer'),
            counterNote: b.counterNote || b.note || nestedCounter.note || undefined,
          };
        });
        setBidsList(mapped);
      } else {
        setBidsList([...MY_BIDS]);
      }
    } catch (err) {
      console.warn('[MyBidsScreen] getMyBids note:', err);
      setBidsList([...MY_BIDS]);
    }
  }, [token, apiBaseUrl]);

  useEffect(() => {
    fetchUserBids();
  }, [fetchUserBids]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchUserBids();
    setRefreshing(false);
  }, [fetchUserBids]);

  const filtered = seg === 'All' ? bidsList : bidsList.filter(b => b.status.toLowerCase() === seg.toLowerCase());

  const openItem = (bid: MyBid) => {
    const item = findItem(bid.itemId);
    if (item) setSelectedItem(item);
    nav.navigate('ItemDetailBuyer');
  };

  return (
    <View style={styles.container}>
      <AppBar />
      <Header noSafeArea title="My Bids" onBack={() => nav.goBack()} />
      <SegTabs tabs={['All', 'Pending', 'Negotiating', 'Live', 'Accepted']} active={seg} onSelect={setSeg} />

      <Text style={styles.countText}>
        {filtered.length} {filtered.length === 1 ? 'bid' : 'bids'}
      </Text>

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.navy} />}
      >
        {filtered.map(bid => {
          const item = findItem(bid.itemId);
          return (
            <TouchableOpacity key={bid.id} onPress={() => openItem(bid)} style={styles.card} activeOpacity={0.85}>
              <View style={styles.accent} />
              <View style={styles.body}>
                <View style={styles.topRow}>
                  <View style={styles.imgBox}>
                    <Text style={styles.emoji}>{bid.img}</Text>
                  </View>
                  <View style={styles.topInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={1}>{bid.item}</Text>
                      <StatusPill status={bid.status} />
                    </View>
                    <Text style={styles.seller} numberOfLines={1}>{bid.seller}</Text>
                    {item?.region && (
                      <View style={styles.locRow}>
                        <Icon name="mapPin" size={11} color={T.text3} />
                        <Text style={styles.locText} numberOfLines={1}>{item.region}</Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Bid & Counter Offer Summary Block (Side-by-Side) */}
                {(() => {
                  const counterPriceVal = bid.counterPrice || (bid.counterPriceNum ? `₹${bid.counterPriceNum.toLocaleString('en-IN')}/kg` : undefined);
                  const counterQtyVal = bid.counterQty || (bid.counterQtyNum ? `${bid.counterQtyNum.toLocaleString('en-IN')} kg` : bid.qty);
                  const hasCounterData = !!counterPriceVal;
                  const isCountered = (bid.status === 'seller_countered' || bid.status === 'buyer_countered' || bid.status === 'countered' || String(bid.status).toLowerCase().includes('counter')) && hasCounterData;

                  return (
                    <View style={[styles.bidBlock, isCountered && styles.bidBlockCountered]}>
                      <View style={styles.sideBySideRow}>
                        {/* LEFT: YOUR ORIGINAL BID */}
                        <View style={styles.origBidSide}>
                          <Text style={styles.bidLabel}>YOUR BID</Text>
                          <Text style={[styles.bidPrice, isCountered && styles.strikethroughPrice]}>{bid.price}</Text>
                          <View style={styles.qtyChip}>
                            <Icon name="package" size={11} color={isCountered ? T.text3 : T.amber} />
                            <Text style={[styles.qtyChipText, isCountered && { color: T.text3 }]}>{bid.qty}</Text>
                          </View>
                        </View>

                        {/* ARROW DIVIDER */}
                        {isCountered && (
                          <View style={styles.sideArrowBox}>
                            <Icon name="arrowRight" size={12} color={T.amber} />
                          </View>
                        )}

                        {/* RIGHT: COUNTER OFFER (BESIDE) */}
                        {isCountered && (
                          <View style={styles.counterBidSide}>
                            <View style={styles.counterSideHeader}>
                              <Icon name="edit" size={9} color="#fff" />
                              <Text style={styles.counterSideHeaderText}>
                                {bid.counterBy ? `${bid.counterBy.toUpperCase()} COUNTER` : 'SELLER COUNTER'}
                              </Text>
                            </View>
                            <Text style={styles.counterSidePriceVal}>
                              {counterPriceVal}
                            </Text>
                            <View style={styles.counterQtyChipActive}>
                              <Icon name="package" size={11} color={T.navy} />
                              <Text style={styles.counterQtyChipTextActive}>{counterQtyVal}</Text>
                            </View>
                          </View>
                        )}
                      </View>

                      {bid.counterNote ? (
                        <Text style={styles.counterSideNoteText}>"{bid.counterNote}"</Text>
                      ) : null}

                      <Text style={styles.bidMeta}>
                        Placed {bid.time}{bid.exchanges > 0 && (
                          <Text style={styles.bidMetaThread}> · {bid.exchanges} {bid.exchanges === 1 ? 'message' : 'messages'}</Text>
                        )}
                      </Text>
                    </View>
                  );
                })()}

                <View style={styles.footer}>
                  {item?.status === 'live' && bid.status !== 'accepted' ? (
                    <CountdownTimer seedSeconds={(typeof bid.itemId === 'number' ? bid.itemId : (parseInt(String(bid.itemId).replace(/\D/g, ''), 10) || 1)) * 9341 + 2700} compact />
                  ) : (
                    <Text style={styles.footerNote}>{bid.status === 'accepted' ? '✓ Deal accepted' : 'Bidding closed'}</Text>
                  )}
                  <View style={styles.viewRow}>
                    <Text style={styles.viewText}>View item</Text>
                    <Icon name="chevronR" size={14} color={T.navy} />
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
        {filtered.length === 0 && (
          <View style={styles.empty}>
            <View style={styles.emptyIconWrap}>
              <Icon name="gavel" size={26} color={T.amber} />
            </View>
            <Text style={styles.emptyTitle}>
              No {seg.toLowerCase() === 'all' ? '' : `${seg.toLowerCase()} `}bids yet
            </Text>
            <Text style={styles.emptySub}>Browse the catalog and place your first bid.</Text>
            <TouchableOpacity style={styles.emptyBtn} onPress={() => nav.navigate('BuyerTabs')}>
              <Text style={styles.emptyBtnText}>Browse Items</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  countText: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4, fontSize: 12, color: T.text3, fontWeight: '600' },
  list: { padding: 16, paddingTop: 8, gap: 12 },

  card: { borderRadius: 14, backgroundColor: T.card, borderWidth: 1, borderColor: T.cardBorder, overflow: 'hidden' },
  accent: { height: 3, backgroundColor: T.navy },
  body: { padding: 14, gap: 12 },

  topRow: { flexDirection: 'row', gap: 12 },
  imgBox: { width: 64, height: 64, borderRadius: 12, backgroundColor: `${T.navy}10`, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 36 },
  topInfo: { flex: 1, gap: 3, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 16, fontWeight: '800', color: T.text1, flex: 1 },
  seller: { fontSize: 12, color: T.text2, fontWeight: '600' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locText: { fontSize: 11, color: T.text3, flexShrink: 1 },

  bidBlock: { padding: 12, borderRadius: 10, backgroundColor: `${T.amber}08`, borderWidth: 1, borderColor: `${T.amber}25`, gap: 6 },
  bidBlockCountered: { backgroundColor: `${T.navy}04`, borderColor: `${T.navy}20` },
  sideBySideRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  origBidSide: { flex: 1, gap: 4 },
  strikethroughPrice: { textDecorationLine: 'line-through', color: T.text3, fontSize: 16 },
  sideArrowBox: { width: 22, height: 22, borderRadius: 11, backgroundColor: `${T.amber}18`, alignItems: 'center', justifyContent: 'center' },
  counterBidSide: { flex: 1.2, padding: 8, borderRadius: 8, backgroundColor: `${T.navy}08`, borderWidth: 1, borderColor: `${T.navy}25`, gap: 4 },
  counterSideHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: T.navy, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start' },
  counterSideHeaderText: { fontSize: 8, fontWeight: '900', color: '#fff', letterSpacing: 0.5 },
  counterSidePriceVal: { fontSize: 18, fontWeight: '900', color: T.navy, fontVariant: ['tabular-nums'] },
  counterQtyChipActive: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: `${T.navy}12`, alignSelf: 'flex-start' },
  counterQtyChipTextActive: { fontSize: 11, fontWeight: '800', color: T.navy },
  counterSideNoteText: { fontSize: 11, fontStyle: 'italic', color: T.text2, marginTop: 4, borderTopWidth: 1, borderTopColor: T.hairline, paddingTop: 4 },
  bidLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bidLabel: { fontSize: 10, fontWeight: '900', color: T.amber, letterSpacing: 0.6 },
  startingAt: { fontSize: 11, color: T.text3, fontWeight: '600' },
  bidPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bidPrice: { fontSize: 22, fontWeight: '900', color: T.amber, fontVariant: ['tabular-nums'] },
  qtyChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 7, backgroundColor: `${T.amber}18` },
  qtyChipText: { fontSize: 12, fontWeight: '800', color: T.amber },
  bidMeta: { fontSize: 12, color: T.text2, fontWeight: '600' },
  bidMetaThread: { color: T.navy, fontWeight: '800' },

  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  footerNote: { fontSize: 12, color: T.text3, fontWeight: '600' },
  viewRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  viewText: { fontSize: 12, fontWeight: '800', color: T.navy },

  empty: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyIconWrap: { width: 56, height: 56, borderRadius: 28, backgroundColor: `${T.amber}15`, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: T.navy },
  emptySub: { fontSize: 12, color: T.text3, textAlign: 'center', paddingHorizontal: 20 },
  emptyBtn: { marginTop: 12, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, backgroundColor: T.navy },
  emptyBtnText: { fontSize: 13, fontWeight: '800', color: '#fff' },
});
