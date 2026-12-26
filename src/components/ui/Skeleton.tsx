import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, ScrollView, ViewStyle, DimensionValue } from 'react-native';

interface SkeletonBoxProps {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: ViewStyle;
  tone?: 'neutral' | 'navy' | 'amber';
}

const TONE_BG = {
  neutral: '#E2E8F0',
  navy: '#DBEAFE',
  amber: '#FDE68A',
};

/**
 * Single animated shimmer block using native driver for smooth 60fps pulsing.
 */
export const SkeletonBox: React.FC<SkeletonBoxProps> = ({
  width = '100%',
  height = 14,
  radius = 8,
  style,
  tone = 'neutral',
}) => {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: TONE_BG[tone],
          opacity: pulse,
        },
        style,
      ]}
    />
  );
};

/**
 * Horizontal editorial cards skeleton — used in PublicLandingScreen (Seller Stock & Buyer Orders)
 * and dashboard horizontal carousels.
 */
export const CarouselCardsSkeleton: React.FC<{
  count?: number;
  tone?: 'neutral' | 'navy' | 'amber';
}> = ({ count = 2, tone = 'neutral' }) => (
  <ScrollView
    horizontal
    scrollEnabled={false}
    showsHorizontalScrollIndicator={false}
    contentContainerStyle={styles.carouselRow}
  >
    {Array.from({ length: count }).map((_, idx) => (
      <View key={idx} style={styles.carouselCard}>
        <SkeletonBox width="100%" height={112} radius={0} tone={tone} />
        <View style={styles.carouselCardBody}>
          <SkeletonBox width="82%" height={15} radius={6} />
          <SkeletonBox width="62%" height={11} radius={5} />
          <SkeletonBox width="70%" height={11} radius={5} tone={tone} />
          <View style={styles.carouselFooter}>
            <View style={{ gap: 5, flex: 1 }}>
              <SkeletonBox width="65%" height={13} radius={5} />
              <SkeletonBox width="45%" height={10} radius={4} />
            </View>
            <SkeletonBox width={62} height={30} radius={9} tone={tone} />
          </View>
        </View>
      </View>
    ))}
  </ScrollView>
);

/**
 * 2x2 Dashboard KPI Grid Skeleton (SellerHome / BuyerHome).
 */
export const KpiGridSkeleton: React.FC<{ variant?: 'cards' | 'matrix' }> = ({
  variant = 'cards',
}) => {
  if (variant === 'matrix') {
    return (
      <View style={styles.kpiMatrixSkeleton}>
        {[0, 1].map(row => (
          <View
            key={row}
            style={[
              styles.kpiMatrixRow,
              row === 0 && { borderBottomWidth: 1, borderBottomColor: '#EEF2F6' },
            ]}
          >
            {[0, 1].map(col => (
              <View
                key={col}
                style={[
                  styles.kpiMatrixCell,
                  col === 0 && { borderRightWidth: 1, borderRightColor: '#EEF2F6' },
                ]}
              >
                <SkeletonBox width={34} height={34} radius={11} />
                <View style={{ flex: 1, gap: 6 }}>
                  <SkeletonBox width="45%" height={18} radius={6} />
                  <SkeletonBox width="80%" height={11} radius={4} />
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.kpiGrid}>
      {[0, 1, 2, 3].map(i => (
        <View key={i} style={styles.kpiCard}>
          <View style={styles.rowBetween}>
            <SkeletonBox width={36} height={36} radius={11} />
            <SkeletonBox width={16} height={16} radius={8} />
          </View>
          <SkeletonBox width="45%" height={24} radius={7} style={{ marginTop: 10 }} />
          <SkeletonBox width="75%" height={12} radius={5} style={{ marginTop: 6 }} />
          <SkeletonBox width="55%" height={10} radius={4} style={{ marginTop: 4 }} />
        </View>
      ))}
    </View>
  );
};

/**
 * Vertical Trading / Deal / Invoice / Request List Cards Skeleton.
 */
export const ListCardSkeleton: React.FC<{
  count?: number;
  withThumb?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}> = ({ count = 4, withThumb = false, compact = false, style }) => (
  <View style={[styles.listStack, style]}>
    {Array.from({ length: count }).map((_, idx) => (
      <View key={idx} style={[styles.listCard, compact && { padding: 12, gap: 8 }]}>
        <View style={styles.listTopRow}>
          {withThumb && <SkeletonBox width={56} height={56} radius={12} />}
          <View style={{ flex: 1, gap: 7 }}>
            <View style={styles.rowBetween}>
              <SkeletonBox width="62%" height={15} radius={6} />
              <SkeletonBox width={68} height={22} radius={999} />
            </View>
            <SkeletonBox width="48%" height={12} radius={5} />
            {!compact && <SkeletonBox width="74%" height={11} radius={5} />}
          </View>
        </View>
        {!compact && (
          <View style={styles.listFooterRow}>
            <SkeletonBox width="32%" height={14} radius={6} />
            <SkeletonBox width={84} height={30} radius={9} />
          </View>
        )}
      </View>
    ))}
  </View>
);

/**
 * Detail Screen Skeleton (ItemDetail, RequestDetail, DownpaymentDetail, InvoiceDetail).
 */
export const DetailScreenSkeleton: React.FC<{ withHeroImage?: boolean }> = ({
  withHeroImage = true,
}) => (
  <View style={styles.detailWrap}>
    {withHeroImage && <SkeletonBox width="100%" height={200} radius={18} />}

    {/* Primary Summary Card */}
    <View style={styles.listCard}>
      <View style={styles.rowBetween}>
        <SkeletonBox width="64%" height={20} radius={7} />
        <SkeletonBox width={74} height={24} radius={999} />
      </View>
      <SkeletonBox width="48%" height={13} radius={5} />
      <View style={styles.statStrip}>
        {[0, 1, 2].map(i => (
          <View key={i} style={styles.statStripItem}>
            <SkeletonBox width="60%" height={10} radius={4} />
            <SkeletonBox width="80%" height={16} radius={6} style={{ marginTop: 6 }} />
          </View>
        ))}
      </View>
    </View>

    {/* Secondary Details Card */}
    <View style={styles.listCard}>
      <SkeletonBox width="42%" height={15} radius={6} />
      {[0, 1, 2, 3].map(i => (
        <View key={i} style={styles.rowBetween}>
          <SkeletonBox width="35%" height={12} radius={5} />
          <SkeletonBox width="42%" height={12} radius={5} />
        </View>
      ))}
    </View>

    {/* Action CTA Bar */}
    <View style={styles.rowGap}>
      <SkeletonBox width="48%" height={48} radius={14} />
      <SkeletonBox width="48%" height={48} radius={14} />
    </View>
  </View>
);

/**
 * Notification Rows Skeleton (NotificationsScreen).
 */
export const NotificationListSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <View style={styles.listStack}>
    {Array.from({ length: count }).map((_, idx) => (
      <View key={idx} style={styles.notifCard}>
        <SkeletonBox width={40} height={40} radius={13} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.rowBetween}>
            <SkeletonBox width="66%" height={14} radius={6} />
            <SkeletonBox width={44} height={11} radius={5} />
          </View>
          <SkeletonBox width="92%" height={11} radius={5} />
          <SkeletonBox width="58%" height={11} radius={5} />
        </View>
      </View>
    ))}
  </View>
);

/**
 * Negotiation Thread Skeleton (alternating offer/message bubbles).
 */
export const NegotiationSkeleton: React.FC = () => (
  <View style={styles.negWrap}>
    {[false, true, false, true].map((isMine, idx) => (
      <View
        key={idx}
        style={[
          styles.negBubble,
          isMine ? styles.negBubbleMine : styles.negBubbleTheirs,
        ]}
      >
        <SkeletonBox width="45%" height={11} radius={4} />
        <SkeletonBox width="85%" height={15} radius={6} style={{ marginTop: 8 }} />
        <SkeletonBox width="62%" height={12} radius={5} style={{ marginTop: 6 }} />
      </View>
    ))}
  </View>
);

/**
 * Business Profile Wizard / Form Screen Skeleton.
 */
export const FormScreenSkeleton: React.FC<{ sections?: number }> = ({ sections = 2 }) => (
  <View style={styles.detailWrap}>
    {Array.from({ length: sections }).map((_, idx) => (
      <View key={idx} style={styles.listCard}>
        <View style={styles.listTopRow}>
          <SkeletonBox width={36} height={36} radius={11} />
          <View style={{ flex: 1, gap: 5 }}>
            <SkeletonBox width="48%" height={15} radius={6} />
            <SkeletonBox width="72%" height={11} radius={5} />
          </View>
        </View>
        <View style={{ gap: 12, marginTop: 4 }}>
          {[0, 1, 2].map(f => (
            <View key={f} style={{ gap: 6 }}>
              <SkeletonBox width="32%" height={11} radius={4} />
              <SkeletonBox width="100%" height={46} radius={12} />
            </View>
          ))}
        </View>
      </View>
    ))}
  </View>
);

/**
 * Role Selection Cards Skeleton (Business Profile Step 1).
 */
export const RoleCardsSkeleton: React.FC = () => (
  <View style={{ gap: 12 }}>
    {[0, 1].map(i => (
      <View key={i} style={styles.listCard}>
        <View style={styles.listTopRow}>
          <SkeletonBox width={52} height={52} radius={15} />
          <View style={{ flex: 1, gap: 6 }}>
            <SkeletonBox width="52%" height={17} radius={6} />
            <SkeletonBox width="88%" height={12} radius={5} />
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
              <SkeletonBox width={90} height={22} radius={999} />
              <SkeletonBox width={96} height={22} radius={999} />
            </View>
          </View>
        </View>
      </View>
    ))}
  </View>
);

/**
 * Branch List Skeleton (Business Profile Step 4).
 */
export const BranchListSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <View style={{ gap: 10 }}>
    {Array.from({ length: count }).map((_, i) => (
      <View key={i} style={styles.branchCard}>
        <SkeletonBox width={40} height={40} radius={12} />
        <View style={{ flex: 1, gap: 6 }}>
          <SkeletonBox width="62%" height={15} radius={6} />
          <SkeletonBox width="44%" height={11} radius={5} />
        </View>
        <SkeletonBox width={22} height={22} radius={11} />
      </View>
    ))}
  </View>
);

/**
 * Inline Wrapping Chip Row Skeleton (OperationsStep, dropdowns, product types, ports/farms).
 */
export const ChipRowSkeleton: React.FC<{ count?: number; height?: number }> = ({
  count = 6,
  height = 36,
}) => (
  <View style={styles.chipWrap}>
    {Array.from({ length: count }).map((_, i) => (
      <SkeletonBox
        key={i}
        width={i % 3 === 0 ? 116 : i % 3 === 1 ? 92 : 104}
        height={height}
        radius={999}
      />
    ))}
  </View>
);

/**
 * Category Accordion Cards Skeleton (Business Profile Step 6).
 */
export const CategoryAccordionSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <View style={{ gap: 10 }}>
    <SkeletonBox width="100%" height={56} radius={16} tone="navy" />
    {Array.from({ length: count }).map((_, i) => (
      <View key={i} style={styles.branchCard}>
        <SkeletonBox width={42} height={42} radius={13} />
        <View style={{ flex: 1, gap: 6 }}>
          <SkeletonBox width="56%" height={15} radius={6} />
          <SkeletonBox width="38%" height={11} radius={5} />
        </View>
        <SkeletonBox width={24} height={24} radius={8} />
      </View>
    ))}
  </View>
);

/**
 * Simple Picker Rows Skeleton (State Search Modal, etc.).
 */
export const PickerListSkeleton: React.FC<{ count?: number }> = ({ count = 7 }) => (
  <View style={{ gap: 12, paddingVertical: 10 }}>
    {Array.from({ length: count }).map((_, i) => (
      <View key={i} style={styles.rowBetween}>
        <SkeletonBox width={i % 2 === 0 ? '58%' : '46%'} height={15} radius={6} />
        <SkeletonBox width={18} height={18} radius={9} />
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  carouselRow: {
    paddingHorizontal: 12,
    gap: 12,
    paddingBottom: 4,
  },
  carouselCard: {
    width: 214,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  carouselCardBody: {
    padding: 11,
    gap: 7,
  },
  carouselFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },

  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiMatrixSkeleton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  kpiMatrixRow: {
    flexDirection: 'row',
  },
  kpiMatrixCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  listStack: {
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  listTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  listFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },

  detailWrap: {
    padding: 16,
    gap: 14,
  },
  statStrip: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  statStripItem: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#EEF2F6',
  },

  notifCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  negWrap: {
    padding: 16,
    gap: 14,
  },
  negBubble: {
    width: '78%',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
  },
  negBubbleTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  negBubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },

  branchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 6,
  },
});
