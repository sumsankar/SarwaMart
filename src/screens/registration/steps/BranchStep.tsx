import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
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
        <Text style={styles.loaderText}>Finding SarwaMart branches…</Text>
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
      {branches.length > 6 && (
        <View style={styles.searchBox}>
          <Icon name="search" size={16} color={T.navy} />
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
          const metaLine = [b.city, b.stateName].filter(Boolean).join(', ');

          return (
            <TouchableOpacity
              key={b.id}
              onPress={() => onSelectBranch(b)}
              style={[styles.cardOuter, isActive && styles.cardOuterActive]}
              activeOpacity={0.88}
              accessibilityRole="radio"
              accessibilityState={{ selected: isActive }}
            >
              <LinearGradient
                colors={isActive ? ['#EBF3FF', '#FFFFFF'] : ['#FFFFFF', '#FFFFFF']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.cardInner}
              >
                <View style={[styles.iconBox, isActive && styles.iconBoxActive]}>
                  <Icon name="mapPin" size={20} color={isActive ? '#FFFFFF' : T.navy} />
                </View>

                <View style={styles.textCol}>
                  <View style={styles.titleRow}>
                    <Text style={[styles.branchTitle, isActive && styles.branchTitleActive]}>
                      {b.name}
                    </Text>
                    {b.code ? (
                      <View style={[styles.codeBadge, isActive && styles.codeBadgeActive]}>
                        <Text style={[styles.codeBadgeText, isActive && styles.codeBadgeTextActive]}>
                          {b.code}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {metaLine ? <Text style={styles.metaText}>{metaLine}</Text> : null}
                </View>

                <View style={[styles.radioCircle, isActive && styles.radioCircleActive]}>
                  {isActive && <Icon name="check" size={13} color="#FFFFFF" />}
                </View>
              </LinearGradient>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 12 },
  loaderBox: { paddingVertical: 56, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, fontWeight: '600', color: T.text2 },
  stateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: T.navy,
    backgroundColor: '#EFF6FF',
  },
  retryBtnText: { fontSize: 13, fontWeight: '800', color: T.navy },

  searchBox: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: T.text1 },

  cardsGap: { gap: 11 },
  cardOuter: {
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardOuterActive: {
    borderColor: T.navy,
    shadowOpacity: 0.14,
  },
  cardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: {
    backgroundColor: T.navy,
  },
  textCol: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  branchTitle: { fontSize: 15.5, fontWeight: '900', color: T.text1 },
  branchTitleActive: { color: T.navy },
  codeBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  codeBadgeActive: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#BFDBFE' },
  codeBadgeText: { fontSize: 10, fontWeight: '800', color: T.text2 },
  codeBadgeTextActive: { color: T.navy },
  metaText: { fontSize: 12.5, color: T.text2, fontWeight: '600' },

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
  radioCircleActive: {
    backgroundColor: T.navy,
    borderColor: T.navy,
  },
});
