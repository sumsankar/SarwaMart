import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import LinearGradient from "react-native-linear-gradient";

interface Banner {
  bg: [string, string];
  tag: string;
  title: string;
  cta: string;
  emoji: string;
}

const DEFAULT_BANNERS: Banner[] = [
  { bg: ['#1B3770', '#2D5FA8'], tag: 'Direct From Farm', title: 'Source Fresh Seafood\nDirectly From Farmers', cta: 'Explore Now →', emoji: '🐟' },
  { bg: ['#2D7A35', '#52A85E'], tag: 'Verified Sellers', title: 'Trusted Aqua Farmers\nAcross India', cta: 'View Listings →', emoji: '🦐' },
  { bg: ['#E8921A', '#C4780F'], tag: 'Best Prices', title: 'Bid & Get the\nBest Market Price', cta: 'Join Free →', emoji: '🦀' },
];

export const BannerCarousel: React.FC<{
  banners?: Banner[];
  compact?: boolean;
  onPressCta?: (index: number) => void;
}> = ({ banners, compact = false, onPressCta }) => {
  const list = (banners && banners.length > 0) ? banners : DEFAULT_BANNERS;
  const [cur, setCur] = useState(0);

  useEffect(() => {
    if (list.length <= 1) return;
    const t = setInterval(() => setCur(c => (c + 1) % list.length), 4000);
    return () => clearInterval(t);
  }, [list.length]);

  const b = list[cur] || list[0] || DEFAULT_BANNERS[0];
  const bgColors = b?.bg || ['#1B3770', '#2D5FA8'];

  return (
    <View style={[styles.wrapper, compact && styles.wrapperCompact]}>
      <TouchableOpacity
        activeOpacity={onPressCta ? 0.9 : 1}
        disabled={!onPressCta}
        onPress={() => onPressCta?.(cur)}
      >
        <LinearGradient
          colors={bgColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.banner, compact && styles.bannerCompact]}
        >
          <View style={styles.content}>
            <View style={styles.topMetaRow}>
              <Text style={[styles.tag, compact && styles.tagCompact]}>{b.tag}</Text>
              {compact && (
                <View style={styles.ctaChipInline}>
                  <Text style={styles.ctaTextCompact}>{b.cta}</Text>
                </View>
              )}
            </View>
            <Text
              style={[styles.title, compact && styles.titleCompact]}
              numberOfLines={compact ? 1 : 2}
            >
              {compact ? b.title.replace(/\n/g, ' ') : b.title}
            </Text>
            {!compact && (
              <View style={styles.ctaChip}>
                <Text style={styles.ctaText}>{b.cta}</Text>
              </View>
            )}
          </View>
          <Text style={[styles.emoji, compact && styles.emojiCompact]}>{b.emoji}</Text>
        </LinearGradient>
      </TouchableOpacity>
      <View style={[styles.dots, compact && styles.dotsCompact]}>
        {list.map((_, i) => (
          <TouchableOpacity key={i} onPress={() => setCur(i)} hitSlop={6}>
            <View style={[styles.dot, i === cur && styles.dotActive]} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginHorizontal: 16, marginVertical: 12, borderRadius: 14, overflow: 'hidden', position: 'relative' },
  wrapperCompact: { marginHorizontal: 0, marginVertical: 0, borderRadius: 12 },
  banner: { height: 140, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 12 },
  bannerCompact: { height: 74, paddingHorizontal: 14, paddingBottom: 12, gap: 10 },
  content: { flex: 1 },
  topMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 3 },
  tag: { fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.8)', marginBottom: 4 },
  tagCompact: { fontSize: 10.5, fontWeight: '700', color: 'rgba(255,255,255,0.88)', marginBottom: 0, textTransform: 'uppercase', letterSpacing: 0.4 },
  title: { fontSize: 18, fontWeight: '800', color: '#fff', lineHeight: 23 },
  titleCompact: { fontSize: 14.5, fontWeight: '800', lineHeight: 19 },
  ctaChip: { marginTop: 10, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 },
  ctaChipInline: { backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
  ctaText: { fontSize: 12, color: '#fff', fontWeight: '600' },
  ctaTextCompact: { fontSize: 10, color: '#fff', fontWeight: '700' },
  emoji: { fontSize: 52 },
  emojiCompact: { fontSize: 32 },
  dots: { position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', gap: 5 },
  dotsCompact: { bottom: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotActive: { width: 20, backgroundColor: '#fff' },
});
