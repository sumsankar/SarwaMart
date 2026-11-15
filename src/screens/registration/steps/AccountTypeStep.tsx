import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Icon } from '../../../components/ui/Icon';
import { T } from '../../../constants/tokens';
import { useI18n } from '../../../constants/i18n';

interface Props {
  selectedAccountType: 'Individual' | 'Business';
  onSelectAccountType: (accountType: 'Individual' | 'Business') => void;
}

export const AccountTypeStep: React.FC<Props> = ({
  selectedAccountType,
  onSelectAccountType,
}) => {
  const { tr } = useI18n();

  const cards: Array<{
    key: 'Individual' | 'Business';
    icon: string;
    badge: string;
    title: string;
    desc: string;
  }> = [
    {
      key: 'Individual',
      icon: 'person',
      badge: 'INDIVIDUAL',
      title: tr('Individual proprietor'),
      desc: tr('Personal trading, fishing or small-scale farming.'),
    },
    {
      key: 'Business',
      icon: 'building',
      badge: 'BUSINESS ENTITY',
      title: tr('Registered business'),
      desc: tr('Companies, processing units, farms or wholesalers.'),
    },
  ];

  return (
    <View style={styles.cardsGap}>
      {cards.map(c => {
        const isActive = selectedAccountType === c.key;
        return (
          <TouchableOpacity
            key={c.key}
            onPress={() => onSelectAccountType(c.key)}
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

