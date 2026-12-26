import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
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
      </View>
    );
  }

  if (loadError) {
    const isSessionError = /session|sign in|unauthorized|expired/i.test(loadError);
    return (
      <View style={styles.errorStateCard}>
        <Icon name="alert" size={24} color={T.danger} />
        <Text style={styles.errorStateText}>{loadError}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity onPress={onRetry} style={styles.retryBtn} activeOpacity={0.8}>
            <Icon name="refresh" size={14} color={T.navy} />
            <Text style={styles.retryBtnText}>{tr('Retry')}</Text>
          </TouchableOpacity>
          {isSessionError && onSignInAgain ? (
            <TouchableOpacity
              onPress={onSignInAgain}
              style={[styles.retryBtn, { backgroundColor: T.navy }]}
              activeOpacity={0.8}
            >
              <Text style={[styles.retryBtnText, { color: '#FFFFFF' }]}>{tr('Sign In Again')}</Text>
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
            style={[styles.card, isActive && styles.cardActive]}
            activeOpacity={0.86}
            accessibilityRole="radio"
            accessibilityState={{ selected: isActive }}
          >
            <View style={styles.cardHeaderRow}>
              <View style={[styles.badgePill, isActive && styles.badgePillActive]}>
                <Text style={[styles.badgeText, isActive && styles.badgeTextActive]}>
                  {c.badge}
                </Text>
              </View>
              <View style={[styles.radioCircle, isActive && styles.radioCircleActive]}>
                {isActive && <Icon name="check" size={13} color="#FFFFFF" />}
              </View>
            </View>

            <View style={styles.mainRow}>
              <View style={[styles.iconBox, isActive && styles.iconBoxActive]}>
                <Icon name={c.icon} size={22} color={isActive ? T.navy : T.text2} />
              </View>
              <View style={styles.textCol}>
                <Text style={[styles.cardTitle, isActive && styles.cardTitleActive]}>
                  {c.title}
                </Text>
                <Text style={styles.cardDesc}>{c.desc}</Text>
              </View>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  loaderBox: { paddingVertical: 48, alignItems: 'center', justifyContent: 'center' },
  errorStateCard: {
    backgroundColor: T.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: T.cardBorder,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    ...T.shadowSoft,
  },
  errorStateText: { fontSize: 13, color: T.text2, textAlign: 'center', lineHeight: 19 },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.navy,
    backgroundColor: `${T.navy}08`,
  },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: T.navy },

  cardsGap: { gap: 14 },
  card: {
    backgroundColor: T.card,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: T.cardBorder,
    padding: 18,
    gap: 12,
    ...T.shadowSoft,
  },
  cardActive: {
    borderColor: T.navy,
    backgroundColor: `${T.navy}08`,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badgePill: {
    backgroundColor: T.hairline,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgePillActive: {
    backgroundColor: `${T.navy}16`,
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: T.text3, letterSpacing: 0.4 },
  badgeTextActive: { color: T.navy },
  radioCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: T.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.card,
  },
  radioCircleActive: {
    backgroundColor: T.navy,
    borderColor: T.navy,
  },
  mainRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: {
    backgroundColor: `${T.navy}14`,
    borderColor: T.navy,
  },
  textCol: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 18, fontWeight: '800', color: T.text1 },
  cardTitleActive: { color: T.navy },
  cardDesc: { fontSize: 13, color: T.text2, lineHeight: 19 },
});

