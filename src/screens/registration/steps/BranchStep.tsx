import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { Icon } from '../../../components/ui/Icon';
import { T } from '../../../constants/tokens';
import { useI18n } from '../../../constants/i18n';
import { BranchMasterItem, sameGuid } from '../../../services/registrationService';

interface Props {
  branches: BranchMasterItem[];
  selectedBranchId: string;
  onSelectBranch: (branch: BranchMasterItem) => void;
  loading: boolean;
  loadError?: string;
  onRetry: () => void;
}

export const BranchStep: React.FC<Props> = ({
  branches,
  selectedBranchId,
  onSelectBranch,
  loading,
  loadError,
  onRetry,
}) => {
  const { tr } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredBranches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter(
      b =>
        b.name.toLowerCase().includes(q) ||
        (b.city && b.city.toLowerCase().includes(q)) ||
        (b.stateName && b.stateName.toLowerCase().includes(q)) ||
        (b.code && b.code.toLowerCase().includes(q))
    );
  }, [branches, searchQuery]);

  if (loading) {
    return (
      <View style={styles.loaderBox}>
        <ActivityIndicator size="large" color={T.navy} />
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.stateCard}>
        <Icon name="alert" size={24} color={T.danger} />
        <Text style={styles.stateText}>
          {tr('Unable to load operational branches. Please go back and try again.')}
        </Text>
        <TouchableOpacity onPress={onRetry} style={styles.retryBtn} activeOpacity={0.8}>
          <Icon name="refresh" size={14} color={T.navy} />
          <Text style={styles.retryBtnText}>{tr('Retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (branches.length === 0) {
    return (
      <View style={styles.stateCard}>
        <Icon name="mapPin" size={24} color={T.text3} />
        <Text style={styles.stateText}>
          {tr('No operational branches are available yet. Please contact support.')}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {branches.length > 8 && (
        <View style={styles.searchBox}>
          <Icon name="search" size={16} color={T.text3} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search branches by name, city or state..."
            placeholderTextColor={T.text3}
            style={styles.searchInput}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Icon name="x" size={14} color={T.text3} />
            </TouchableOpacity>
          )}
        </View>
      )}

      <View style={styles.cardsGap}>
        {filteredBranches.map(b => {
          const isActive = sameGuid(selectedBranchId, b.id);
          const metaParts = [b.city, b.stateName].filter(Boolean);
          const metaLine = metaParts.join(', ');

          return (
            <TouchableOpacity
              key={b.id}
              onPress={() => onSelectBranch(b)}
              style={[styles.card, isActive && styles.cardActive]}
              activeOpacity={0.86}
              accessibilityRole="radio"
              accessibilityState={{ selected: isActive }}
            >
              <View style={styles.mainRow}>
                <View style={[styles.iconBox, isActive && styles.iconBoxActive]}>
                  <Icon name="mapPin" size={20} color={isActive ? T.navy : T.text2} />
                </View>

                <View style={styles.textCol}>
                  <View style={styles.titleRow}>
                    <Text style={[styles.branchTitle, isActive && styles.branchTitleActive]}>
                      {b.name}
                    </Text>
                    {b.code ? (
                      <View style={styles.codeBadge}>
                        <Text style={styles.codeBadgeText}>{b.code}</Text>
                      </View>
                    ) : null}
                  </View>
                  {metaLine ? <Text style={styles.metaText}>{metaLine}</Text> : null}
                </View>

                <View style={[styles.radioCircle, isActive && styles.radioCircleActive]}>
                  {isActive && <Icon name="check" size={13} color="#FFFFFF" />}
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 14 },
  loaderBox: { paddingVertical: 48, alignItems: 'center', justifyContent: 'center' },
  stateCard: {
    backgroundColor: T.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.cardBorder,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    ...T.shadowSoft,
  },
  stateText: { fontSize: 13, color: T.text2, textAlign: 'center', lineHeight: 20 },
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

  searchBox: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.card,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: T.text1 },

  cardsGap: { gap: 12 },
  card: {
    backgroundColor: T.card,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: T.cardBorder,
    padding: 16,
    ...T.shadowSoft,
  },
  cardActive: {
    borderColor: T.navy,
    backgroundColor: `${T.navy}08`,
  },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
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
  textCol: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  branchTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  branchTitleActive: { color: T.navy },
  codeBadge: {
    backgroundColor: `${T.navy}12`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  codeBadgeText: { fontSize: 10, fontWeight: '800', color: T.navy },
  metaText: { fontSize: 13, color: T.text2, fontWeight: '500' },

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
});

