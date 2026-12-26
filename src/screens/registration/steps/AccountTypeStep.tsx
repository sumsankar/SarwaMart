import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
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
    tags: string[];
    accent: string;
    activeGrad: [string, string];
  }> = [
    {
      key: 'Individual',
      icon: 'person',
      badge: 'INDIVIDUAL',
      title: tr('Individual proprietor'),
      desc: tr('Personal trading, fishing or small-scale farming.'),
      tags: ['Quick Personal Setup', 'Direct Mobile Trade'],
      accent: T.navy,
      activeGrad: ['#EBF3FF', '#FFFFFF'],
    },
    {
      key: 'Business',
      icon: 'building',
      badge: 'BUSINESS ENTITY',
      title: tr('Registered business'),
      desc: tr('Companies, processing units, farms or wholesalers.'),
      tags: ['Company & Team Ready', 'Bulk Trade Accounts'],
      accent: '#D97706',
      activeGrad: ['#FFFBEB', '#FFFFFF'],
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
                  <Text style={[styles.badgeText, isActive && { color: c.accent }]}>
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
                    isActive && { backgroundColor: c.accent, borderColor: c.accent },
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
