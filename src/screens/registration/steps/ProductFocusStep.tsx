import React, { useState } from 'react';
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
import { productIcon } from '../../../constants/mockData';
import { CategoryMasterItem, sameGuid } from '../../../services/registrationService';

interface Props {
  productTypeName: string;
  categories: CategoryMasterItem[];
  selectedCategoryIds: string[];
  selectedSubcategoryIds: string[];
  loading: boolean;
  loadError?: string;
  onRetry: () => void;
  onToggleCategory: (cat: CategoryMasterItem) => void;
  onToggleVariety: (subId: string, catId: string) => void;
}

export const ProductFocusStep: React.FC<Props> = ({
  productTypeName,
  categories,
  selectedCategoryIds,
  selectedSubcategoryIds,
  loading,
  loadError,
  onRetry,
  onToggleCategory,
  onToggleVariety,
}) => {
  const { tr } = useI18n();
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (catId: string) => {
    setExpandedIds(prev => ({ ...prev, [catId]: !prev[catId] }));
  };

  if (loading) {
    return (
      <View style={styles.loaderBox}>
        <ActivityIndicator size="large" color={T.navy} />
        <Text style={styles.loaderText}>Loading product catalogue…</Text>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.stateCard}>
        <Icon name="alert" size={24} color={T.danger} />
        <Text style={styles.stateText}>
          {tr('Unable to load product categories. Please go back and try again.')}
        </Text>
        <TouchableOpacity onPress={onRetry} style={styles.retryBtn} activeOpacity={0.8}>
          <Icon name="refresh" size={14} color={T.navy} />
          <Text style={styles.retryBtnText}>{tr('Retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (categories.length === 0) {
    return (
      <View style={styles.stateCard}>
        <Icon name="package" size={24} color={T.text3} />
        <Text style={styles.stateText}>
          {`No categories are available for ${productTypeName || 'this product type'} yet.`}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Navy Gradient Catalogue Summary Banner */}
      <LinearGradient
        colors={['#0A3A82', '#144FA4']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.summaryBanner}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryEyebrow}>CATALOGUE SELECTION</Text>
          <Text style={styles.summaryTitle}>
            {tr('{0} catalogue', productTypeName || 'Product')}
          </Text>
        </View>
        <View style={styles.summaryCountPill}>
          <Text style={styles.summaryCountText}>
            {selectedCategoryIds.length} cat · {selectedSubcategoryIds.length} var
          </Text>
        </View>
      </LinearGradient>

      {/* Expandable Category Accordion Cards */}
      <View style={styles.rowsGap}>
        {categories.map(cat => {
          const isCatSelected = selectedCategoryIds.some(id => sameGuid(id, cat.id));
          const totalSubs = cat.subcategories.length;
          const selectedSubsInCat = cat.subcategories.filter(sub =>
            selectedSubcategoryIds.some(id => sameGuid(id, sub.id))
          ).length;

          const subLine =
            totalSubs === 0
              ? tr('All varieties')
              : isCatSelected
              ? tr('{0} of {1} varieties', selectedSubsInCat, totalSubs)
              : tr('{0} varieties', totalSubs);

          const isExpanded = Boolean(expandedIds[cat.id]);

          return (
            <View
              key={cat.id}
              style={[styles.categoryCard, isCatSelected && styles.categoryCardSelected]}
            >
              <View style={styles.categoryHeaderRow}>
                <TouchableOpacity
                  style={styles.categoryCheckArea}
                  activeOpacity={0.82}
                  onPress={() => {
                    const willSelect = !isCatSelected;
                    onToggleCategory(cat);
                    if (willSelect && totalSubs > 0) {
                      setExpandedIds(prev => ({ ...prev, [cat.id]: true }));
                    }
                  }}
                >
                  <View style={[styles.checkbox, isCatSelected && styles.checkboxSelected]}>
                    {isCatSelected && <Icon name="check" size={13} color="#FFFFFF" />}
                  </View>
                  <View style={[styles.catEmojiBadge, isCatSelected && styles.catEmojiBadgeSelected]}>
                    <Text style={styles.catEmojiText}>{productIcon(cat.name)}</Text>
                  </View>
                  <View style={styles.categoryTitleCol}>
                    <Text
                      style={[
                        styles.categoryTitle,
                        isCatSelected && styles.categoryTitleSelected,
                      ]}
                    >
                      {cat.name}
                    </Text>
                    <Text style={styles.categorySubLine}>{subLine}</Text>
                  </View>
                </TouchableOpacity>

                {totalSubs > 0 && (
                  <TouchableOpacity
                    onPress={() => toggleExpand(cat.id)}
                    style={[styles.expandBtn, isExpanded && styles.expandBtnActive]}
                    hitSlop={8}
                  >
                    <Icon
                      name={isExpanded ? 'chevronU' : 'chevronD'}
                      size={16}
                      color={isExpanded ? '#FFFFFF' : T.navy}
                    />
                  </TouchableOpacity>
                )}
              </View>

              {isExpanded && totalSubs > 0 && (
                <View style={styles.varietiesBox}>
                  <View style={styles.varietiesWrap}>
                    {cat.subcategories.map(sub => {
                      const isSubSelected = selectedSubcategoryIds.some(id =>
                        sameGuid(id, sub.id)
                      );
                      return (
                        <TouchableOpacity
                          key={sub.id}
                          onPress={() => onToggleVariety(sub.id, cat.id)}
                          style={[
                            styles.varietyChip,
                            isSubSelected && styles.varietyChipSelected,
                          ]}
                          activeOpacity={0.8}
                        >
                          <View
                            style={[
                              styles.miniCheck,
                              isSubSelected && styles.miniCheckSelected,
                            ]}
                          >
                            {isSubSelected && (
                              <Icon name="check" size={10} color="#FFFFFF" />
                            )}
                          </View>
                          <Text
                            style={[
                              styles.varietyChipText,
                              isSubSelected && styles.varietyChipTextSelected,
                            ]}
                          >
                            {sub.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 14 },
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

  summaryBanner: {
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryEyebrow: { fontSize: 9.5, fontWeight: '900', color: '#FCD34D', letterSpacing: 0.7 },
  summaryTitle: { fontSize: 15.5, fontWeight: '900', color: '#FFFFFF', marginTop: 1 },
  summaryCountPill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  summaryCountText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },

  rowsGap: { gap: 11 },
  categoryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  categoryCardSelected: {
    borderColor: T.navy,
    backgroundColor: '#FAFCFF',
  },
  categoryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  categoryCheckArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: T.navy,
    borderColor: T.navy,
  },
  catEmojiBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catEmojiBadgeSelected: {
    backgroundColor: '#EFF6FF',
  },
  catEmojiText: { fontSize: 20 },
  categoryTitleCol: { flex: 1, gap: 2 },
  categoryTitle: { fontSize: 15.5, fontWeight: '900', color: T.text1 },
  categoryTitleSelected: { color: T.navy },
  categorySubLine: { fontSize: 12, color: T.text2, fontWeight: '600' },
  expandBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandBtnActive: {
    backgroundColor: T.navy,
  },

  varietiesBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  varietiesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  varietyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  varietyChipSelected: {
    backgroundColor: T.green,
    borderColor: T.green,
  },
  miniCheck: {
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCheckSelected: { backgroundColor: 'rgba(255,255,255,0.28)', borderColor: '#FFFFFF' },
  varietyChipText: { fontSize: 12.5, fontWeight: '700', color: T.text2 },
  varietyChipTextSelected: { color: '#FFFFFF', fontWeight: '800' },
});
