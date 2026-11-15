import React, { useState } from 'react';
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
      {/* Summary Strip */}
      <View style={styles.summaryStrip}>
        <Text style={styles.summaryLeftText}>
          {tr('{0} catalogue', productTypeName || 'Product')}
        </Text>
        <View style={styles.summaryRightPill}>
          <Text style={styles.summaryRightText}>
            {tr(
              '{0} categories · {1} varieties selected',
              selectedCategoryIds.length,
              selectedSubcategoryIds.length
            )}
          </Text>
        </View>
      </View>

      {/* Category Rows */}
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
                {/* Checkbox + Category Name & Sub-line */}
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

                {/* Chevron to expand/collapse varieties */}
                {totalSubs > 0 && (
                  <TouchableOpacity
                    onPress={() => toggleExpand(cat.id)}
                    style={styles.expandBtn}
                    hitSlop={8}
                  >
                    <Icon
                      name={isExpanded ? 'chevronU' : 'chevronD'}
                      size={18}
                      color={T.navy}
                    />
                  </TouchableOpacity>
                )}
              </View>

              {/* Expanded Varieties Chips */}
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

  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: T.card,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: T.cardBorder,
    flexWrap: 'wrap',
    gap: 8,
    ...T.shadowSoft,
  },
  summaryLeftText: { fontSize: 13, fontWeight: '800', color: T.text1 },
  summaryRightPill: {
    backgroundColor: `${T.navy}12`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  summaryRightText: { fontSize: 11, fontWeight: '800', color: T.navy },

  rowsGap: { gap: 12 },
  categoryCard: {
    backgroundColor: T.card,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: T.cardBorder,
    padding: 14,
    gap: 12,
    ...T.shadowSoft,
  },
  categoryCardSelected: {
    borderColor: T.navy,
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
    gap: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: T.cardBorder,
    backgroundColor: T.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: T.navy,
    borderColor: T.navy,
  },
  categoryTitleCol: { flex: 1, gap: 2 },
  categoryTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  categoryTitleSelected: { color: T.navy },
  categorySubLine: { fontSize: 12, color: T.text2, fontWeight: '500' },
  expandBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: T.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  varietiesBox: {
    backgroundColor: T.bg,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: T.hairline,
  },
  varietiesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  varietyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: T.card,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
  },
  varietyChipSelected: {
    backgroundColor: `${T.green}14`,
    borderColor: T.green,
  },
  miniCheck: {
    width: 16,
    height: 16,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCheckSelected: { backgroundColor: T.green, borderColor: T.green },
  varietyChipText: { fontSize: 13, fontWeight: '600', color: T.text2 },
  varietyChipTextSelected: { color: T.green, fontWeight: '800' },
});

