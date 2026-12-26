import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Icon } from '../../../components/ui/Icon';
import { T } from '../../../constants/tokens';
import { useI18n } from '../../../constants/i18n';
import { ProductTypeMasterItem, RoleMasterItem } from '../../../services/registrationService';

interface Props {
  selectedRole: 'Seller' | 'Buyer' | null;
  onSelectRole: (role: 'Seller' | 'Buyer') => void;
  roles: RoleMasterItem[];
  productTypes: ProductTypeMasterItem[];
  loading: boolean;
  loadError?: string;
  onRetry: () => void;
  onSignInAgain?: () => void;
}

export const RoleStep: React.FC<Props> = ({
  selectedRole,
  onSelectRole,
  productTypes,
  loading,
  loadError,
  onRetry,
  onSignInAgain,
}) => {
  const { tr } = useI18n();

  const productTypesLabel =
    productTypes.length > 0
      ? productTypes.map(pt => pt.name).join(' & ')
      : 'products';

  if (loading) {
    return (
      <View style={styles.loaderBox}>
        <ActivityIndicator size="large" color={T.navy} />
        <Text style={styles.loaderText}>Loading trading roles…</Text>
      </View>
    );
  }

  if (loadError) {
    const isSessionError = /session|sign in|unauthorized|expired/i.test(loadError);
    return (
      <View style={styles.errorStateCard}>
        <View style={styles.errorIconCircle}>
          <Icon name="alert" size={24} color={T.danger} />
        </View>
        <Text style={styles.errorStateText}>{loadError}</Text>
        <View style={styles.errorActionsRow}>
          <TouchableOpacity onPress={onRetry} style={styles.retryBtn} activeOpacity={0.8}>
            <Icon name="refresh" size={14} color={T.navy} />
            <Text style={styles.retryBtnText}>{tr('Retry')}</Text>
          </TouchableOpacity>
          {isSessionError && onSignInAgain ? (
            <TouchableOpacity
              onPress={onSignInAgain}
              style={styles.signInAgainBtn}
              activeOpacity={0.85}
            >
              <Text style={styles.signInAgainText}>{tr('Sign In Again')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  }

  const cards: Array<{
    key: 'Seller' | 'Buyer';
    icon: string;
    badge: string;
    title: string;
    desc: string;
    tags: string[];
    accent: string;
    activeGrad: [string, string];
  }> = [
    {
      key: 'Seller',
      icon: 'store',
      badge: 'SELLER / SUPPLIER',
      title: tr('I want to sell'),
      desc: tr(
        'Post fresh {0} stock, receive bids from verified buyers and close deals.',
        productTypesLabel
      ),
      tags: ['Post Fresh Stock', 'Receive Live Bids'],
      accent: T.navy,
      activeGrad: ['#EBF3FF', '#FFFFFF'],
    },
    {
      key: 'Buyer',
      icon: 'cart',
      badge: 'BUYER / TRADER',
      title: tr('I want to buy'),
      desc: tr(
        'Browse live {0} listings, place bids and post your purchase requirements.',
        productTypesLabel
      ),
      tags: ['Browse Live Lots', 'Post Bulk Orders'],
      accent: '#D97706',
      activeGrad: ['#FFFBEB', '#FFFFFF'],
    },
  ];

  return (
    <View style={styles.cardsGap}>
      {cards.map(c => {
        const isActive = selectedRole === c.key;
        return (
          <TouchableOpacity
            key={c.key}
            onPress={() => onSelectRole(c.key)}
            activeOpacity={0.88}
            accessibilityRole="radio"
            accessibilityState={{ selected: isActive }}
            style={[
              styles.cardOuter,
              isActive && { borderColor: c.accent, shadowColor: c.accent, shadowOpacity: 0.14 },
            ]}
          >
            <LinearGradient
              colors={isActive ? c.activeGrad : ['#FFFFFF', '#FFFFFF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardInner}
            >
              <View style={styles.cardHeaderRow}>
                <View
                  style={[
                    styles.badgePill,
                    isActive && { backgroundColor: `${c.accent}18` },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      isActive && { color: c.accent },
                    ]}
                  >
                    {c.badge}
                  </Text>
                </View>

                <View
                  style={[
                    styles.radioCircle,
                    isActive && { backgroundColor: c.accent, borderColor: c.accent },
                  ]}
                >
                  {isActive && <Icon name="check" size={13} color="#FFFFFF" />}
                </View>
              </View>

              <View style={styles.mainRow}>
                <View
                  style={[
                    styles.iconBox,
                    isActive && {
                      backgroundColor: c.accent,
                      borderColor: c.accent,
                    },
                  ]}
                >
                  <Icon name={c.icon} size={23} color={isActive ? '#FFFFFF' : T.navy} />
                </View>
                <View style={styles.textCol}>
                  <Text style={[styles.cardTitle, isActive && { color: c.accent }]}>
                    {c.title}
                  </Text>
                  <Text style={styles.cardDesc}>{c.desc}</Text>
                </View>
              </View>

              <View style={styles.tagsRow}>
                {c.tags.map(tag => (
                  <View
                    key={tag}
                    style={[
                      styles.featureChip,
                      isActive && { borderColor: `${c.accent}35`, backgroundColor: '#FFFFFF' },
                    ]}
                  >
                    <Icon name="checkCircle" size={11} color={isActive ? c.accent : T.green} />
                    <Text style={styles.featureChipText}>{tag}</Text>
                  </View>
                ))}
              </View>
            </LinearGradient>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  loaderBox: { paddingVertical: 56, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, fontWeight: '600', color: T.text2 },
  errorStateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 24,
    alignItems: 'center',
    gap: 12,
    ...T.shadowSoft,
  },
  errorIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorStateText: { fontSize: 13.5, fontWeight: '600', color: T.text2, textAlign: 'center', lineHeight: 20 },
  errorActionsRow: { flexDirection: 'row', gap: 10 },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: T.navy,
    backgroundColor: '#EFF6FF',
  },
  retryBtnText: { fontSize: 13, fontWeight: '800', color: T.navy },
  signInAgainBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: T.navy,
  },
  signInAgainText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },

  cardsGap: { gap: 14 },
  cardOuter: {
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  cardInner: { padding: 18, gap: 14 },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badgePill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { fontSize: 10, fontWeight: '900', color: T.text3, letterSpacing: 0.5 },
  radioCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  mainRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 18, fontWeight: '900', color: T.text1 },
  cardDesc: { fontSize: 13, color: T.text2, lineHeight: 19 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 2 },
  featureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  featureChipText: { fontSize: 11.5, fontWeight: '700', color: T.text2 },
});
