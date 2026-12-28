import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { CountdownTimer, parseDurationStringToSeconds } from './CountdownTimer';
import { StatusPill } from './StatusPill';
import { Icon } from './Icon';
import { T } from '../../constants/tokens';
import { productIcon } from '../../constants/mockData';
import { useT } from '../../i18n';

const SPECIES_PHOTOS = {
  prawns: require('../../../assets/species/prawns.jpg'),
  rohu: require('../../../assets/species/rohu.jpg'),
  fish: require('../../../assets/species/fish.jpg'),
  pomfret: require('../../../assets/species/pomfret.jpg'),
};

export const getSpeciesPhoto = (name?: string | null) => {
  const n = String(name || '').toLowerCase();
  if (
    n.includes('prawn') ||
    n.includes('shrimp') ||
    n.includes('vannamei') ||
    n.includes('scampi')
  ) {
    return SPECIES_PHOTOS.prawns;
  }
  if (
    n.includes('rohu') ||
    n.includes('catla') ||
    n.includes('carp') ||
    n.includes('aqua') ||
    n.includes('freshwater')
  ) {
    return SPECIES_PHOTOS.rohu;
  }
  if (n.includes('pomfret')) {
    return SPECIES_PHOTOS.pomfret;
  }
  if (
    n.includes('fish') ||
    n.includes('seer') ||
    n.includes('mackerel') ||
    n.includes('tuna') ||
    n.includes('salmon')
  ) {
    return SPECIES_PHOTOS.fish;
  }
  return null;
};

export const getSeedSecondsFromId = (guid?: string) => {
  if (!guid) return 3600;
  let code = 0;
  for (let i = 0; i < guid.length; i++) {
    code += guid.charCodeAt(i);
  }
  return (code % 3600) + 1200;
};

export const formatMarketExpiryLabel = (entry: any): string => {
  const rawIso =
    entry?.expiresAt || entry?.expiryDate || entry?.validUntil || entry?.bidEndDate;
  const rawDuration = entry?.expiry || entry?.timeRemaining;
  let targetDate: Date | null = null;

  if (rawIso) {
    const d = new Date(rawIso);
    if (!isNaN(d.getTime())) targetDate = d;
  }
  if (!targetDate && rawDuration) {
    const secs = parseDurationStringToSeconds(String(rawDuration));
    if (secs !== null) {
      targetDate = new Date(Date.now() + secs * 1000);
    } else {
      const d = new Date(rawDuration);
      if (!isNaN(d.getTime())) targetDate = d;
    }
  }
  if (!targetDate && typeof entry?.expSecs === 'number' && entry.expSecs > 0) {
    targetDate = new Date(Date.now() + entry.expSecs * 1000);
  }
  if (!targetDate) return '';

  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const day = targetDate.getDate();
  const mon = months[targetDate.getMonth()];
  let hours = targetDate.getHours();
  const mins = String(targetDate.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day} ${mon}, ${hours}:${mins} ${ampm}`;
};

export const resolveMarketExpiryProps = (entry: any) => {
  const rawExpiresAt =
    entry?.expiresAt || entry?.expiryDate || entry?.validUntil || entry?.expiry;
  if (rawExpiresAt) {
    return { expiresAt: String(rawExpiresAt), seedSeconds: undefined };
  }
  if (typeof entry?.expSecs === 'number') {
    return { expiresAt: undefined, seedSeconds: entry.expSecs };
  }
  return { expiresAt: undefined, seedSeconds: getSeedSecondsFromId(entry?.id) };
};

export interface MarketCardTag {
  label: string;
  tone?: 'neutral' | 'green' | 'amber' | 'danger' | 'navy';
}

export interface MarketCardProps {
  variant: 'listing' | 'request';
  layout?: 'carousel' | 'list';
  title: string;
  meta: string;
  secondaryMeta?: string;
  speciesHint?: string;
  imageUrl?: string | null;
  /** Top-left frosted badge (e.g. item number or anonymized buyer code) */
  topLeftBadge?: string;
  /** Top-right status rendered via StatusPill (takes precedence over topRightBadge) */
  status?: string;
  statusRole?: 'seller' | 'buyer';
  /** Top-right badge text (e.g. "✓ Gr. A" or "Buying Demand") */
  topRightBadge?: string;
  /** Bottom-right counter badge over image (e.g. "3 bids" or "2 proposals") */
  countBadge?: string;
  expiresAt?: string;
  seedSeconds?: number;
  expiryLabel?: string;
  hideTimer?: boolean;
  /** Primary bottom-left display (e.g. "₹750/kg" or "Direct Sale") */
  priceLabel: string;
  /** Caption right under priceLabel (e.g. "FreshOnIce" or "250 / 250 kg left") */
  priceSubLabel?: string;
  /** Optional quantity/availability bar (0..1) */
  progressRatio?: number;
  progressLabel?: string;
  /** Optional compact spec/status chips */
  tags?: MarketCardTag[];
  /** Optional rejection / warning notice */
  alertMessage?: string;
  /** Primary right-side CTA button */
  ctaLabel?: string;
  ctaTone?: 'amber' | 'navy' | 'green' | 'muted';
  onCtaPress?: () => void;
  /** Custom footer actions slot (used by MyItems / MyRequests lifecycle buttons) */
  footerSlot?: React.ReactNode;
  disabled?: boolean;
  onPress: () => void;
  style?: ViewStyle;
}

/**
 * Reusable Editorial Marketplace Card used consistently across Public Landing,
 * Seller Home, My Listings, Buyer Requests, Buyer Home, Market, and My Requests.
 */
export const MarketCard: React.FC<MarketCardProps> = ({
  variant,
  layout = 'carousel',
  title,
  meta,
  secondaryMeta,
  speciesHint,
  imageUrl,
  topLeftBadge,
  status,
  statusRole,
  topRightBadge,
  countBadge,
  expiresAt,
  seedSeconds,
  expiryLabel,
  hideTimer = false,
  priceLabel,
  priceSubLabel,
  progressRatio,
  progressLabel,
  tags,
  alertMessage,
  ctaLabel,
  ctaTone,
  onCtaPress,
  footerSlot,
  disabled = false,
  onPress,
  style,
}) => {
  const t = useT();
  const [imgFailed, setImgFailed] = useState(false);
  const isRequest = variant === 'request';
  const isList = layout === 'list';
  const hasRemoteImage = Boolean(
    !imgFailed && imageUrl && String(imageUrl).startsWith('http')
  );
  const localPhoto = !hasRemoteImage ? getSpeciesPhoto(speciesHint || title) : null;

  const resolvedCtaTone = ctaTone || (isRequest ? 'navy' : 'amber');
  const ctaBg =
    resolvedCtaTone === 'green'
      ? T.green
      : resolvedCtaTone === 'navy'
      ? T.navy
      : resolvedCtaTone === 'muted'
      ? '#E2E8F0'
      : T.amber;
  const ctaTextColor = resolvedCtaTone === 'muted' ? T.text2 : '#FFFFFF';

  const hasTimer = !hideTimer && (Boolean(expiresAt) || (typeof seedSeconds === 'number' && seedSeconds > 0));

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      style={[
        styles.card,
        isRequest ? styles.cardRequest : styles.cardListing,
        isList ? styles.cardList : styles.cardCarousel,
        disabled && { opacity: 0.62 },
        style,
      ]}
    >
      {/* Top Color Accent Bar */}
      <View
        style={[
          styles.topAccentBar,
          { backgroundColor: isRequest ? T.amber : T.navy },
        ]}
      />

      {/* Editorial Media Box */}
      <View
        style={[
          styles.mediaBox,
          isRequest ? styles.mediaBoxRequest : styles.mediaBoxListing,
          isList && styles.mediaBoxList,
        ]}
      >
        {hasRemoteImage ? (
          <Image
            source={{ uri: String(imageUrl) }}
            style={styles.mediaImg}
            resizeMode="cover"
            onError={() => setImgFailed(true)}
          />
        ) : localPhoto ? (
          <Image source={localPhoto} style={styles.mediaImg} resizeMode="cover" />
        ) : (
          <Text style={styles.fallbackEmoji}>{productIcon(speciesHint || title)}</Text>
        )}

        {/* Top-left chip */}
        {topLeftBadge ? (
          <View style={styles.topLeftBadge}>
            <Text style={styles.topLeftBadgeText} numberOfLines={1}>
              {topLeftBadge}
            </Text>
          </View>
        ) : null}

        {/* Top-right status pill or grade/demand badge */}
        {status ? (
          <View style={styles.topRightStatusWrap}>
            <StatusPill status={status} role={statusRole} />
          </View>
        ) : topRightBadge ? (
          <View
            style={[
              styles.topRightBadge,
              isRequest ? styles.topRightBadgeAmber : styles.topRightBadgeGreen,
            ]}
          >
            <Text style={styles.topRightBadgeText}>{topRightBadge}</Text>
          </View>
        ) : null}

        {/* Bottom-left frosted CountdownTimer */}
        {hasTimer ? (
          <View style={styles.timerChip}>
            <CountdownTimer expiresAt={expiresAt} seedSeconds={seedSeconds} compact />
          </View>
        ) : null}

        {/* Bottom-right live bid / proposal count chip */}
        {countBadge ? (
          <View
            style={[
              styles.countOverlayChip,
              { backgroundColor: isRequest ? T.navy : T.amber },
            ]}
          >
            <Icon name={isRequest ? 'send' : 'gavel'} size={10} color="#FFFFFF" />
            <Text style={styles.countOverlayText}>{countBadge}</Text>
          </View>
        ) : null}
      </View>

      {/* Card Content Body */}
      <View style={[styles.body, isList && styles.bodyList]}>
        <Text style={[styles.title, isList && styles.titleList]} numberOfLines={1}>
          {title}
        </Text>

        <Text style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>

        {secondaryMeta ? (
          <Text style={styles.secondaryMeta} numberOfLines={1}>
            {secondaryMeta}
          </Text>
        ) : null}

        {expiryLabel ? (
          <View style={styles.expiryRow}>
            <Icon name="clock" size={11} color="#B45309" />
            <Text style={styles.expiryText} numberOfLines={1}>
              {t('Expires')}: {expiryLabel}
            </Text>
          </View>
        ) : null}

        {typeof progressRatio === 'number' ? (
          <View style={styles.progressBlock}>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min(100, Math.max(6, Math.round(progressRatio * 100)))}%` as any,
                    backgroundColor: isRequest ? T.amber : T.green,
                  },
                ]}
              />
            </View>
            {progressLabel ? (
              <Text style={styles.progressLabel} numberOfLines={1}>
                {progressLabel}
              </Text>
            ) : null}
          </View>
        ) : null}

        {tags && tags.length > 0 ? (
          <View style={styles.tagsRow}>
            {tags.map((t, idx) => (
              <View
                key={`${t.label}_${idx}`}
                style={[
                  styles.tagChip,
                  t.tone === 'green' && styles.tagGreen,
                  t.tone === 'amber' && styles.tagAmber,
                  t.tone === 'danger' && styles.tagDanger,
                  t.tone === 'navy' && styles.tagNavy,
                ]}
              >
                <Text
                  style={[
                    styles.tagText,
                    t.tone === 'green' && { color: T.green },
                    t.tone === 'amber' && { color: '#B45309' },
                    t.tone === 'danger' && { color: '#991B1B' },
                    t.tone === 'navy' && { color: T.navy },
                  ]}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {alertMessage ? (
          <View style={styles.alertBanner}>
            <Icon name="alert" size={13} color={T.danger} />
            <Text style={styles.alertText} numberOfLines={2}>
              {alertMessage}
            </Text>
          </View>
        ) : null}

        {/* Price + Action Footer */}
        <View style={styles.footerRow}>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.priceText,
                isRequest ? styles.priceAmber : styles.priceNavy,
                isList && styles.priceList,
              ]}
              numberOfLines={1}
            >
              {t(priceLabel)}
            </Text>
            {priceSubLabel ? (
              <Text style={styles.priceSubText} numberOfLines={1}>
                {t(priceSubLabel)}
              </Text>
            ) : null}
          </View>

          {ctaLabel && onCtaPress ? (
            <TouchableOpacity
              onPress={onCtaPress}
              style={[styles.ctaBtn, { backgroundColor: ctaBg }]}
              activeOpacity={0.85}
            >
              <Text style={[styles.ctaText, { color: ctaTextColor }]}>{t(ctaLabel)}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {footerSlot ? <View style={styles.customFooterSlot}>{footerSlot}</View> : null}
      </View>
    </TouchableOpacity>
  );
};

interface MarketSectionShowcaseProps {
  variant: 'listing' | 'request';
  title: string;
  countLabel: string;
  actionLabel?: string;
  onActionPress?: () => void;
  children: React.ReactNode;
  style?: ViewStyle;
}

/**
 * Reusable Gradient Showcase Container for Horizontal Carousels
 * (Marine Blue gradient for Listings, Marigold Amber gradient for Buyer Requests).
 */
export const MarketSectionShowcase: React.FC<MarketSectionShowcaseProps> = ({
  variant,
  title,
  countLabel,
  actionLabel,
  onActionPress,
  children,
  style,
}) => {
  const t = useT();
  const isRequest = variant === 'request';
  return (
    <LinearGradient
      colors={
        isRequest
          ? ['#FEF3C7', '#FFFBEB', '#FFFFFF']
          : ['#EBF3FF', '#F8FAFC', '#FFFFFF']
      }
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.showcaseBox,
        isRequest ? styles.showcaseBoxAmber : styles.showcaseBoxNavy,
        style,
      ]}
    >
      <View style={styles.showcaseHeader}>
        <View style={styles.showcaseTitleGroup}>
          <Text
            style={[
              styles.showcaseTitle,
              { color: isRequest ? '#92400E' : T.navy },
            ]}
          >
            {t(title)}
          </Text>
          <View
            style={[
              styles.showcaseCountPill,
              isRequest ? styles.showcaseCountAmber : styles.showcaseCountNavy,
            ]}
          >
            <Text
              style={[
                styles.showcaseCountText,
                { color: isRequest ? '#B45309' : T.navy },
              ]}
            >
              {countLabel}
            </Text>
          </View>
        </View>

        {actionLabel && onActionPress ? (
          <TouchableOpacity
            onPress={onActionPress}
            style={[
              styles.showcaseActionPill,
              isRequest ? styles.showcaseActionAmber : styles.showcaseActionNavy,
            ]}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.showcaseActionText,
                { color: isRequest ? '#B45309' : T.navy },
              ]}
            >
              {t(actionLabel)}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {children}
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardListing: {
    borderColor: '#DBEAFE',
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  cardRequest: {
    borderColor: '#FDE68A',
    shadowColor: '#B45309',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  cardCarousel: {
    width: 224,
  },
  cardList: {
    width: '100%',
  },
  topAccentBar: {
    height: 3,
    width: '100%',
  },

  mediaBox: {
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  mediaBoxList: {
    height: 128,
  },
  mediaBoxListing: {
    backgroundColor: '#EFF6FF',
  },
  mediaBoxRequest: {
    backgroundColor: '#FFFBEB',
  },
  mediaImg: {
    width: '100%',
    height: '100%',
  },
  fallbackEmoji: {
    fontSize: 42,
  },

  topLeftBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    maxWidth: '52%',
    backgroundColor: 'rgba(10, 29, 55, 0.8)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  topLeftBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  topRightStatusWrap: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  topRightBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  topRightBadgeGreen: { backgroundColor: '#16A34A' },
  topRightBadgeAmber: { backgroundColor: '#D97706' },
  topRightBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  timerChip: {
    position: 'absolute',
    bottom: 7,
    left: 8,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
    elevation: 2,
  },
  countOverlayChip: {
    position: 'absolute',
    bottom: 7,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  countOverlayText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },

  body: {
    padding: 11,
    gap: 4,
  },
  bodyList: {
    padding: 13,
    gap: 6,
  },
  title: {
    fontSize: 13.5,
    fontWeight: '900',
    color: T.text1,
  },
  titleList: {
    fontSize: 15.5,
  },
  meta: {
    fontSize: 11.5,
    fontWeight: '600',
    color: T.text2,
  },
  secondaryMeta: {
    fontSize: 11,
    fontWeight: '500',
    color: T.text3,
  },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  expiryText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
    flex: 1,
  },

  progressBlock: {
    gap: 3,
    marginTop: 3,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: 5,
    borderRadius: 3,
  },
  progressLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: T.text2,
  },

  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  tagChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tagGreen: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  tagAmber: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  tagDanger: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  tagNavy: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
  tagText: { fontSize: 10.5, fontWeight: '700', color: T.text2 },

  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 9,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginTop: 2,
  },
  alertText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: T.danger,
  },

  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  priceText: {
    fontSize: 13.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  priceList: {
    fontSize: 16,
  },
  priceNavy: { color: T.navy },
  priceAmber: { color: '#D97706' },
  priceSubText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: T.text3,
    marginTop: 1,
  },
  ctaBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  customFooterSlot: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },

  // Reusable Showcase Container
  showcaseBox: {
    marginHorizontal: 14,
    borderRadius: 20,
    paddingVertical: 14,
    borderWidth: 1,
    gap: 11,
  },
  showcaseBoxNavy: {
    borderColor: '#BFDBFE',
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 3,
  },
  showcaseBoxAmber: {
    borderColor: '#FDE68A',
    shadowColor: '#B45309',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 3,
  },
  showcaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    gap: 8,
  },
  showcaseTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  showcaseTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  showcaseCountPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  showcaseCountNavy: { borderColor: '#BFDBFE' },
  showcaseCountAmber: { borderColor: '#FCD34D' },
  showcaseCountText: { fontSize: 11, fontWeight: '800' },
  showcaseActionPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  showcaseActionNavy: { borderColor: '#DBEAFE' },
  showcaseActionAmber: { borderColor: '#FDE68A' },
  showcaseActionText: { fontSize: 11.5, fontWeight: '800' },
});
