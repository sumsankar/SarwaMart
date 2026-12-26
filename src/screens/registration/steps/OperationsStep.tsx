import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  ScrollView,
} from 'react-native';
import { Icon } from '../../../components/ui/Icon';
import { T } from '../../../constants/tokens';
import { useI18n } from '../../../constants/i18n';
import {
  DistrictMasterItem,
  ProductTypeMasterItem,
  StateMasterItem,
  SupplyLocationMasterItem,
  isAquaProductType,
  sameGuid,
} from '../../../services/registrationService';
import { SupplyLocationEntry } from '../../../store/registrationStore';
import { SupplyLocationSheet } from './SupplyLocationSheet';

interface Props {
  role: 'Seller' | 'Buyer' | null;
  productTypes: ProductTypeMasterItem[];
  states: StateMasterItem[];
  districts: DistrictMasterItem[];
  coastalPorts: SupplyLocationMasterItem[];
  inlandAquaFarms: SupplyLocationMasterItem[];
  loadingProductTypes: boolean;
  loadingDistricts: boolean;
  loadingSupplyLocations: boolean;
  selectedProductTypeId: string;
  selectedProductTypeName: string;
  operatingStateIds: string[];
  operatingDistrictIds: string[];
  selectedCoastalPortIds: string[];
  selectedInlandAquaFarmIds: string[];
  supplyLocations: SupplyLocationEntry[];
  onSelectProductType: (id: string, name: string) => void;
  onToggleState: (stateId: string) => void;
  onToggleDistrict: (districtId: string) => void;
  onSetDistricts: (districtIds: string[]) => void;
  onToggleCoastalPort: (portId: string) => void;
  onToggleInlandAquaFarm: (farmId: string) => void;
  onSaveLocation: (entry: SupplyLocationEntry, editIndex?: number | null) => void;
  onRemoveLocation: (index: number) => void;
  onRetryDistricts: () => void;
  onRetrySupplyLocations: () => void;
}

export const OperationsStep: React.FC<Props> = ({
  role,
  productTypes,
  states,
  districts,
  coastalPorts,
  inlandAquaFarms,
  loadingProductTypes,
  loadingDistricts,
  loadingSupplyLocations,
  selectedProductTypeId,
  selectedProductTypeName,
  operatingStateIds,
  operatingDistrictIds,
  selectedCoastalPortIds,
  selectedInlandAquaFarmIds,
  supplyLocations,
  onSelectProductType,
  onToggleState,
  onToggleDistrict,
  onSetDistricts,
  onToggleCoastalPort,
  onToggleInlandAquaFarm,
  onSaveLocation,
  onRemoveLocation,
  onRetryDistricts,
  onRetrySupplyLocations,
}) => {
  const { tr } = useI18n();
  const [stateQuery, setStateQuery] = useState('');
  const [districtQuery, setDistrictQuery] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const isSeller = role !== 'Buyer';
  const isAqua = isAquaProductType(selectedProductTypeName);
  const unitSingular = isAqua ? 'farm' : 'port';
  const sectionTitle5d = isAqua
    ? 'Inland Aqua Farms you trade from'
    : 'Coastal Ports you trade from';

  // Filtered operating states
  const filteredStates = useMemo(() => {
    const q = stateQuery.trim().toLowerCase();
    if (!q) return states;
    return states.filter(s => s.name.toLowerCase().includes(q));
  }, [states, stateQuery]);

  // Districts belonging to the selected operating states
  const districtsInSelectedStates = useMemo(() => {
    if (operatingStateIds.length === 0) return [];
    return districts
      .filter(d => operatingStateIds.some(sId => sameGuid(sId, d.stateId)))
      .map(d => {
        const st = states.find(s => sameGuid(s.id, d.stateId));
        return {
          ...d,
          stateName: d.stateName || st?.name || '',
        };
      });
  }, [districts, operatingStateIds, states]);

  // Districts filtered by search query
  const visibleDistricts = useMemo(() => {
    const q = districtQuery.trim().toLowerCase();
    if (!q) return districtsInSelectedStates;
    return districtsInSelectedStates.filter(
      d =>
        d.name.toLowerCase().includes(q) ||
        (d.stateName && d.stateName.toLowerCase().includes(q))
    );
  }, [districtsInSelectedStates, districtQuery]);

  // Check if all visible districts are selected
  const allVisibleDistrictsSelected = useMemo(() => {
    if (visibleDistricts.length === 0) return false;
    return visibleDistricts.every(d =>
      operatingDistrictIds.some(selId => sameGuid(selId, d.id))
    );
  }, [visibleDistricts, operatingDistrictIds]);

  const handleToggleAllVisibleDistricts = () => {
    if (allVisibleDistrictsSelected) {
      // Clear visible districts
      const next = operatingDistrictIds.filter(
        selId => !visibleDistricts.some(vd => sameGuid(vd.id, selId))
      );
      onSetDistricts(next);
    } else {
      // Select all visible districts
      const next = [...operatingDistrictIds];
      visibleDistricts.forEach(vd => {
        if (!next.some(selId => sameGuid(selId, vd.id))) {
          next.push(vd.id);
        }
      });
      onSetDistricts(next);
    }
  };

  const chosenStateObjects = useMemo(
    () => states.filter(s => operatingStateIds.some(id => sameGuid(id, s.id))),
    [states, operatingStateIds]
  );

  const chosenDistrictObjects = useMemo(
    () =>
      districtsInSelectedStates.filter(d =>
        operatingDistrictIds.some(id => sameGuid(id, d.id))
      ),
    [districtsInSelectedStates, operatingDistrictIds]
  );

  // Master ports or farms matching the selected operating states & districts
  const masterLocationsForSelection = useMemo(() => {
    if (!selectedProductTypeId || operatingDistrictIds.length === 0) return [];
    const sourceList = isAqua ? inlandAquaFarms : coastalPorts;
    return sourceList.filter(loc => {
      const matchesDistrict =
        loc.districtId && operatingDistrictIds.some(dId => sameGuid(dId, loc.districtId));
      const matchesState =
        !loc.stateId || operatingStateIds.some(sId => sameGuid(sId, loc.stateId));
      return matchesDistrict && matchesState;
    });
  }, [
    selectedProductTypeId,
    isAqua,
    inlandAquaFarms,
    coastalPorts,
    operatingDistrictIds,
    operatingStateIds,
  ]);

  const visibleMasterLocations = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    if (!q) return masterLocationsForSelection;
    return masterLocationsForSelection.filter(
      loc =>
        loc.name.toLowerCase().includes(q) ||
        (loc.districtName && loc.districtName.toLowerCase().includes(q)) ||
        (loc.city && loc.city.toLowerCase().includes(q))
    );
  }, [masterLocationsForSelection, locationQuery]);

  const selectedMasterIds = isAqua ? selectedInlandAquaFarmIds : selectedCoastalPortIds;
  const totalSelectedLocationCount = selectedMasterIds.length + supplyLocations.length;

  return (
    <View style={styles.container}>
      {/* 5a. Product Type */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{`${tr('Product type')} *`}</Text>
          <Text style={styles.sectionHint}>{tr('What do you primarily trade in?')}</Text>
        </View>

        {loadingProductTypes ? (
          <ActivityIndicator size="small" color={T.navy} style={{ marginVertical: 16 }} />
        ) : (
          <View style={styles.cardsGap}>
            {productTypes.map(pt => {
              const active = sameGuid(selectedProductTypeId, pt.id);
              const ptIsAqua = isAquaProductType(pt.name);
              const fallbackDesc = ptIsAqua
                ? tr('Sourced from inland aqua farms.')
                : tr('Sourced from coastal ports.');
              return (
                <TouchableOpacity
                  key={pt.id}
                  onPress={() => onSelectProductType(pt.id, pt.name)}
                  style={[styles.optionCard, active && styles.optionCardActive]}
                  activeOpacity={0.86}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <View style={[styles.iconBox, active && styles.iconBoxActive]}>
                    <Icon
                      name={ptIsAqua ? 'droplet' : 'anchor'}
                      size={20}
                      color={active ? T.navy : T.text2}
                    />
                  </View>
                  <View style={styles.optionTextCol}>
                    <Text style={[styles.optionTitle, active && styles.optionTitleActive]}>
                      {pt.name}
                    </Text>
                    <Text style={styles.optionDesc}>{pt.description || fallbackDesc}</Text>
                  </View>
                  <View style={[styles.radioCircle, active && styles.radioCircleActive]}>
                    {active && <Icon name="check" size={13} color="#FFFFFF" />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* 5b. Operating States */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>{`${tr('Operating states')} *`}</Text>
            <Text style={styles.sectionHint}>{tr('States where you buy or sell.')}</Text>
          </View>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>
              {tr('{0} selected', operatingStateIds.length)}
            </Text>
          </View>
        </View>

        {states.length > 8 && (
          <View style={styles.searchBox}>
            <Icon name="search" size={15} color={T.text3} />
            <TextInput
              value={stateQuery}
              onChangeText={setStateQuery}
              placeholder="Search states..."
              placeholderTextColor={T.text3}
              style={styles.searchInput}
            />
            {stateQuery.length > 0 && (
              <TouchableOpacity onPress={() => setStateQuery('')}>
                <Icon name="x" size={14} color={T.text3} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {filteredStates.length === 0 ? (
          <View style={styles.emptyHintBox}>
            <Text style={styles.emptyHintText}>
              {stateQuery ? `No states match "${stateQuery}".` : 'No states available.'}
            </Text>
          </View>
        ) : (
          <View style={styles.chipsWrap}>
            {filteredStates.map(s => {
              const selected = operatingStateIds.some(id => sameGuid(id, s.id));
              return (
                <TouchableOpacity
                  key={s.id}
                  onPress={() => onToggleState(s.id)}
                  style={[styles.chip, selected && styles.chipSelected]}
                  activeOpacity={0.8}
                >
                  {selected && <Icon name="check" size={12} color={T.navy} />}
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {s.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* 5c. Operating Districts */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>{`${tr('Operating districts')} *`}</Text>
            <Text style={styles.sectionHint}>
              {tr('Districts within your selected states.')}
            </Text>
          </View>
          {districtsInSelectedStates.length > 1 && (
            <TouchableOpacity onPress={handleToggleAllVisibleDistricts} hitSlop={6}>
              <Text style={styles.toggleAllLink}>
                {allVisibleDistrictsSelected ? tr('Clear all') : tr('Select all')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {operatingStateIds.length === 0 ? (
          <View style={styles.emptyHintBox}>
            <Text style={styles.emptyHintText}>
              {tr('Select at least one operating state to see its districts.')}
            </Text>
          </View>
        ) : loadingDistricts ? (
          <ActivityIndicator size="small" color={T.navy} style={{ marginVertical: 16 }} />
        ) : districtsInSelectedStates.length === 0 ? (
          <View style={styles.emptyHintBox}>
            <Text style={styles.emptyHintText}>
              {tr('No districts are set up for the selected states yet.')}
            </Text>
            <TouchableOpacity onPress={onRetryDistricts} style={styles.miniRetryBtn}>
              <Icon name="refresh" size={12} color={T.navy} />
              <Text style={styles.miniRetryText}>{tr('Retry')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {districtsInSelectedStates.length > 12 && (
              <View style={styles.searchBox}>
                <Icon name="search" size={15} color={T.text3} />
                <TextInput
                  value={districtQuery}
                  onChangeText={setDistrictQuery}
                  placeholder="Search districts..."
                  placeholderTextColor={T.text3}
                  style={styles.searchInput}
                />
                {districtQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setDistrictQuery('')}>
                    <Icon name="x" size={14} color={T.text3} />
                  </TouchableOpacity>
                )}
              </View>
            )}

            <ScrollView
              style={styles.districtsScrollCap}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.chipsWrap}>
                {visibleDistricts.map(d => {
                  const selected = operatingDistrictIds.some(id => sameGuid(id, d.id));
                  const chipLabel =
                    operatingStateIds.length > 1 && d.stateName
                      ? `${d.name} · ${d.stateName}`
                      : d.name;
                  return (
                    <TouchableOpacity
                      key={d.id}
                      onPress={() => onToggleDistrict(d.id)}
                      style={[styles.chip, selected && styles.chipSelected]}
                      activeOpacity={0.8}
                    >
                      {selected && <Icon name="check" size={12} color={T.navy} />}
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                        {chipLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </>
        )}
      </View>

      {/* 5d. Coastal Ports / Inland Aqua Farms */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>
              {`${
                selectedProductTypeId
                  ? sectionTitle5d
                  : 'Coastal Ports / Inland Aqua Farms'
              }${isSeller ? ' *' : ''}`}
            </Text>
            <Text style={styles.sectionHint}>
              {!selectedProductTypeId
                ? 'Choose your product type, operating states, and districts to enable available ports or farms.'
                : isSeller
                ? `Select existing ${unitSingular}s in your chosen districts or add a new ${unitSingular}.`
                : `Optional for buyers: select or add the ${unitSingular}s you usually source from.`}
            </Text>
          </View>
          {Boolean(selectedProductTypeId) && operatingDistrictIds.length > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>
                {tr('{0} selected', totalSelectedLocationCount)}
              </Text>
            </View>
          )}
        </View>

        {!selectedProductTypeId ? (
          <View style={styles.emptyHintBox}>
            <Text style={styles.emptyHintText}>
              {tr('Select a product type above first.')}
            </Text>
          </View>
        ) : operatingDistrictIds.length === 0 ? (
          <View style={styles.emptyHintBox}>
            <Text style={styles.emptyHintText}>
              {tr('Select your operating districts first.')}
            </Text>
          </View>
        ) : (
          <View style={styles.locationsWrap}>
            {/* Available master ports/farms for the chosen state(s) & district(s) */}
            {loadingSupplyLocations ? (
              <ActivityIndicator size="small" color={T.navy} style={{ marginVertical: 12 }} />
            ) : masterLocationsForSelection.length > 0 ? (
              <>
                {masterLocationsForSelection.length > 6 && (
                  <View style={styles.searchBox}>
                    <Icon name="search" size={15} color={T.text3} />
                    <TextInput
                      value={locationQuery}
                      onChangeText={setLocationQuery}
                      placeholder={`Search ${unitSingular}s...`}
                      placeholderTextColor={T.text3}
                      style={styles.searchInput}
                    />
                    {locationQuery.length > 0 && (
                      <TouchableOpacity onPress={() => setLocationQuery('')}>
                        <Icon name="x" size={14} color={T.text3} />
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                <View style={styles.chipsWrap}>
                  {visibleMasterLocations.map(loc => {
                    const selected = selectedMasterIds.some(id => sameGuid(id, loc.id));
                    const subMeta = loc.districtName || loc.city || '';
                    const chipLabel = subMeta ? `${loc.name} · ${subMeta}` : loc.name;
                    return (
                      <TouchableOpacity
                        key={loc.id}
                        onPress={() =>
                          isAqua
                            ? onToggleInlandAquaFarm(loc.id)
                            : onToggleCoastalPort(loc.id)
                        }
                        style={[styles.chip, selected && styles.chipSelected]}
                        activeOpacity={0.8}
                      >
                        <Icon
                          name={selected ? 'check' : isAqua ? 'droplet' : 'anchor'}
                          size={12}
                          color={selected ? T.navy : T.text3}
                        />
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {chipLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            ) : (
              <View style={styles.emptyHintBox}>
                <Text style={styles.emptyHintText}>
                  {`No existing ${unitSingular}s are listed for the selected district(s) yet. Add your ${unitSingular} below.`}
                </Text>
                <TouchableOpacity onPress={onRetrySupplyLocations} style={styles.miniRetryBtn}>
                  <Icon name="refresh" size={12} color={T.navy} />
                  <Text style={styles.miniRetryText}>{tr('Reload')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* User-added custom ports/farms */}
            {supplyLocations.map((loc, idx) => {
              const isEditingThis = sheetOpen && editingIndex === idx;
              return (
                <View
                  key={loc.id || idx}
                  style={[
                    styles.locationCard,
                    isEditingThis && styles.locationCardEditing,
                  ]}
                >
                  <View style={styles.locIconBox}>
                    <Icon
                      name={isAqua ? 'droplet' : 'anchor'}
                      size={18}
                      color={T.navy}
                    />
                  </View>
                  <View style={styles.locTextCol}>
                    <View style={styles.locTitleRow}>
                      <Text style={styles.locName}>{loc.name}</Text>
                      {isEditingThis && (
                        <Text style={styles.editingBadge}>Editing…</Text>
                      )}
                    </View>
                    <Text style={styles.locMeta}>
                      {[loc.city, loc.districtName, loc.pincode]
                        .filter(Boolean)
                        .join(', ')}
                    </Text>
                  </View>
                  <View style={styles.locActions}>
                    <TouchableOpacity
                      onPress={() => {
                        setEditingIndex(idx);
                        setSheetOpen(true);
                      }}
                      style={styles.locIconBtn}
                      hitSlop={6}
                    >
                      <Icon name="pencil" size={15} color={T.navy} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => onRemoveLocation(idx)}
                      style={styles.locIconBtn}
                      hitSlop={6}
                    >
                      <Icon name="x" size={16} color={T.danger} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}

            <TouchableOpacity
              onPress={() => {
                setEditingIndex(null);
                setSheetOpen(true);
              }}
              style={styles.addLocationBtn}
              activeOpacity={0.82}
            >
              <Icon name="plus" size={16} color={T.navy} />
              <Text style={styles.addLocationBtnText}>
                {totalSelectedLocationCount > 0
                  ? `Add another ${unitSingular}`
                  : `Add a new ${unitSingular}`}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <SupplyLocationSheet
        visible={sheetOpen}
        isAqua={isAqua}
        allowedStates={chosenStateObjects}
        allowedDistricts={chosenDistrictObjects}
        existingLocations={supplyLocations}
        editingEntry={editingIndex !== null ? supplyLocations[editingIndex] : null}
        editingIndex={editingIndex}
        onClose={() => {
          setSheetOpen(false);
          setEditingIndex(null);
        }}
        onSave={onSaveLocation}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 14 },
  sectionCard: {
    backgroundColor: T.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.cardBorder,
    padding: 16,
    gap: 12,
    ...T.shadowSoft,
  },
  sectionHeader: { gap: 3 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  sectionHint: { fontSize: 12, color: T.text2, lineHeight: 17 },
  countBadge: {
    backgroundColor: `${T.navy}12`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  countBadgeText: { fontSize: 11, fontWeight: '800', color: T.navy },
  toggleAllLink: { fontSize: 12, fontWeight: '800', color: T.navy },

  cardsGap: { gap: 10 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: T.cardBorder,
    backgroundColor: T.card,
  },
  optionCardActive: {
    borderColor: T.navy,
    backgroundColor: `${T.navy}08`,
  },
  iconBox: {
    width: 42,
    height: 42,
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
  optionTextCol: { flex: 1, gap: 2 },
  optionTitle: { fontSize: 15, fontWeight: '800', color: T.text1 },
  optionTitleActive: { color: T.navy },
  optionDesc: { fontSize: 12, color: T.text2, lineHeight: 17 },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: T.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.card,
  },
  radioCircleActive: { backgroundColor: T.navy, borderColor: T.navy },

  searchBox: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: T.text1 },

  emptyHintBox: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.hairline,
    alignItems: 'center',
    gap: 8,
  },
  emptyHintText: { fontSize: 12, color: T.text2, textAlign: 'center' },
  miniRetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.navy,
  },
  miniRetryText: { fontSize: 11, fontWeight: '700', color: T.navy },

  districtsScrollCap: { maxHeight: 210 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: T.bg,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
  },
  chipSelected: {
    backgroundColor: `${T.navy}12`,
    borderColor: T.navy,
  },
  chipText: { fontSize: 12, fontWeight: '600', color: T.text2 },
  chipTextSelected: { color: T.navy, fontWeight: '800' },

  locationsWrap: { gap: 10 },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
  },
  locationCardEditing: {
    opacity: 0.55,
    borderColor: T.amber,
  },
  locIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: `${T.navy}12`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locTextCol: { flex: 1, gap: 2 },
  locTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  locName: { fontSize: 14, fontWeight: '800', color: T.text1 },
  editingBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: T.amber,
    backgroundColor: `${T.amber}18`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  locMeta: { fontSize: 12, color: T.text2 },
  locActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  locIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLocationBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.navy,
    backgroundColor: `${T.navy}06`,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  addLocationBtnText: { fontSize: 14, fontWeight: '800', color: T.navy },
});

