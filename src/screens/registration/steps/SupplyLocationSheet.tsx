import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { Icon } from '../../../components/ui/Icon';
import { T } from '../../../constants/tokens';
import {
  DistrictMasterItem,
  StateMasterItem,
  sameGuid,
} from '../../../services/registrationService';
import { SupplyLocationEntry } from '../../../store/registrationStore';
import { useKeyboardInset } from '../../../hooks/useKeyboardInset';

interface Props {
  visible: boolean;
  isAqua: boolean;
  allowedStates: StateMasterItem[];
  allowedDistricts: DistrictMasterItem[];
  existingLocations: SupplyLocationEntry[];
  editingEntry?: SupplyLocationEntry | null;
  editingIndex?: number | null;
  onClose: () => void;
  onSave: (entry: SupplyLocationEntry, editIndex?: number | null) => void;
}

export const SupplyLocationSheet: React.FC<Props> = ({
  visible,
  isAqua,
  allowedStates,
  allowedDistricts,
  existingLocations,
  editingEntry,
  editingIndex,
  onClose,
  onSave,
}) => {
  const unitWord = isAqua ? 'farm' : 'port';
  const [name, setName] = useState('');
  const [stateId, setStateId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [comments, setComments] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [stateDropdownOpen, setStateDropdownOpen] = useState(false);
  const [districtDropdownOpen, setDistrictDropdownOpen] = useState(false);
  const { keyboardHeight, effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  // Districts filtered to chosen state and chosen operatingDistrictIds
  const districtsForState = useMemo(() => {
    if (!stateId) return [];
    return allowedDistricts.filter(d => sameGuid(d.stateId, stateId));
  }, [allowedDistricts, stateId]);

  useEffect(() => {
    if (!visible) return;
    setErrorMsg('');
    setStateDropdownOpen(false);
    setDistrictDropdownOpen(false);

    if (editingEntry) {
      setName(editingEntry.name);
      setStateId(editingEntry.stateId);
      setDistrictId(editingEntry.districtId);
      setAddressLine1(editingEntry.addressLine1 || '');
      setAddressLine2(editingEntry.addressLine2 || '');
      setCity(editingEntry.city);
      setPincode(editingEntry.pincode);
      setComments(editingEntry.comments || '');
    } else {
      setName('');
      setAddressLine1('');
      setAddressLine2('');
      setCity('');
      setPincode('');
      setComments('');

      // §5d Form defaults: if only one state is chosen, prefill State with it.
      // If that state has only one chosen district, prefill District too.
      if (allowedStates.length === 1) {
        const defaultState = allowedStates[0];
        setStateId(defaultState.id);
        const matchingDistricts = allowedDistricts.filter(d =>
          sameGuid(d.stateId, defaultState.id)
        );
        if (matchingDistricts.length === 1) {
          setDistrictId(matchingDistricts[0].id);
        } else {
          setDistrictId('');
        }
      } else {
        setStateId('');
        setDistrictId('');
      }
    }
  }, [visible, editingEntry, allowedStates, allowedDistricts]);

  const selectedStateObj = useMemo(
    () => allowedStates.find(s => sameGuid(s.id, stateId)),
    [allowedStates, stateId]
  );

  const selectedDistrictObj = useMemo(
    () => districtsForState.find(d => sameGuid(d.id, districtId)),
    [districtsForState, districtId]
  );

  const handleSave = () => {
    setErrorMsg('');
    const trimmedName = name.trim();
    const trimmedAddr1 = addressLine1.trim();
    const trimmedAddr2 = addressLine2.trim();
    const trimmedCity = city.trim();
    const trimmedPin = pincode.trim();
    const trimmedComments = comments.trim();

    // §5d Form messages in exact order:
    if (!trimmedName) {
      setErrorMsg(`Enter the ${unitWord} name.`);
      return;
    }

    // Duplicate name check (case-insensitive)
    const duplicate = existingLocations.some(
      (loc, idx) =>
        idx !== editingIndex &&
        loc.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      setErrorMsg(`You have already added "${trimmedName}".`);
      return;
    }

    if (!stateId) {
      setErrorMsg('Select the state.');
      return;
    }

    if (!districtId) {
      setErrorMsg('Select the district.');
      return;
    }

    if (isAqua && !trimmedAddr1) {
      setErrorMsg('Enter the farm address.');
      return;
    }

    if (!trimmedCity) {
      setErrorMsg('Enter the city.');
      return;
    }

    if (!/^\d{6}$/.test(trimmedPin)) {
      setErrorMsg('Enter a valid 6-digit pincode.');
      return;
    }

    onSave(
      {
        id: editingEntry?.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: trimmedName,
        stateId,
        stateName: selectedStateObj?.name || '',
        districtId,
        districtName: selectedDistrictObj?.name || '',
        addressLine1: isAqua ? trimmedAddr1 : '',
        addressLine2: isAqua ? trimmedAddr2 : '',
        city: trimmedCity,
        pincode: trimmedPin,
        comments: trimmedComments,
      },
      editingIndex
    );
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View
        style={[styles.overlay, { paddingBottom: effectiveBottomInset }]}
        onLayout={onContainerLayout}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardWrap}
        >
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.header}>
              <View style={styles.headerTitleRow}>
                <View style={[styles.iconCircle, isAqua && styles.iconCircleAqua]}>
                  <Icon
                    name={isAqua ? 'droplet' : 'anchor'}
                    size={18}
                    color={isAqua ? T.green : T.navy}
                  />
                </View>
                <Text style={styles.sheetTitle}>
                  {editingEntry ? `Edit ${unitWord}` : `Add a ${unitWord}`}
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.75}>
                <Icon name="x" size={16} color={T.text2} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[
                styles.body,
                keyboardHeight > 0 && { paddingBottom: 24 },
              ]}
            >
              <Input
                label="Name *"
                value={name}
                onChangeText={v => {
                  setName(v);
                  setErrorMsg('');
                }}
                placeholder={
                  isAqua ? 'e.g. Sri Sai Aqua Farm' : 'e.g. Kakinada Fishing Harbour'
                }
                maxLength={150}
              />

              {/* State Picker (limited to operating states) */}
              <View style={styles.pickerGroup}>
                <Text style={styles.fieldLabel}>State *</Text>
                <TouchableOpacity
                  onPress={() => {
                    setStateDropdownOpen(!stateDropdownOpen);
                    setDistrictDropdownOpen(false);
                  }}
                  style={[styles.pickerBtn, Boolean(stateId) && styles.pickerBtnActive]}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.pickerBtnText,
                      !selectedStateObj && styles.pickerBtnPlaceholder,
                    ]}
                  >
                    {selectedStateObj?.name || 'Select state'}
                  </Text>
                  <Icon
                    name={stateDropdownOpen ? 'chevronU' : 'chevronD'}
                    size={16}
                    color={T.navy}
                  />
                </TouchableOpacity>
                {stateDropdownOpen && (
                  <View style={styles.inlineDropdown}>
                    {allowedStates.map(s => {
                      const active = sameGuid(s.id, stateId);
                      return (
                        <TouchableOpacity
                          key={s.id}
                          style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                          onPress={() => {
                            if (!sameGuid(stateId, s.id)) {
                              setStateId(s.id);
                              const dForS = allowedDistricts.filter(d =>
                                sameGuid(d.stateId, s.id)
                              );
                              setDistrictId(dForS.length === 1 ? dForS[0].id : '');
                            }
                            setStateDropdownOpen(false);
                            setErrorMsg('');
                          }}
                        >
                          <Text
                            style={[
                              styles.dropdownItemText,
                              active && styles.dropdownItemTextActive,
                            ]}
                          >
                            {s.name}
                          </Text>
                          {active && <Icon name="check" size={14} color={T.navy} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* District Picker (limited to operating districts in chosen state) */}
              <View style={styles.pickerGroup}>
                <Text style={styles.fieldLabel}>District *</Text>
                <TouchableOpacity
                  disabled={!stateId}
                  onPress={() => {
                    if (!stateId) return;
                    setDistrictDropdownOpen(!districtDropdownOpen);
                    setStateDropdownOpen(false);
                  }}
                  style={[
                    styles.pickerBtn,
                    !stateId && styles.pickerBtnDisabled,
                    Boolean(districtId) && styles.pickerBtnActive,
                  ]}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.pickerBtnText,
                      (!stateId || !selectedDistrictObj) && styles.pickerBtnPlaceholder,
                    ]}
                  >
                    {!stateId
                      ? 'Select a state first'
                      : selectedDistrictObj?.name || 'Select district'}
                  </Text>
                  <Icon
                    name={districtDropdownOpen ? 'chevronU' : 'chevronD'}
                    size={16}
                    color={!stateId ? T.text3 : T.navy}
                  />
                </TouchableOpacity>
                {districtDropdownOpen && stateId && (
                  <View style={styles.inlineDropdown}>
                    {districtsForState.map(d => {
                      const active = sameGuid(d.id, districtId);
                      return (
                        <TouchableOpacity
                          key={d.id}
                          style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                          onPress={() => {
                            setDistrictId(d.id);
                            setDistrictDropdownOpen(false);
                            setErrorMsg('');
                          }}
                        >
                          <Text
                            style={[
                              styles.dropdownItemText,
                              active && styles.dropdownItemTextActive,
                            ]}
                          >
                            {d.name}
                          </Text>
                          {active && <Icon name="check" size={14} color={T.navy} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>

              {isAqua && (
                <>
                  <Input
                    label="Address line 1 *"
                    value={addressLine1}
                    onChangeText={v => {
                      setAddressLine1(v);
                      setErrorMsg('');
                    }}
                    placeholder="Survey no., village"
                    maxLength={200}
                  />
                  <Input
                    label="Address line 2 (optional)"
                    value={addressLine2}
                    onChangeText={setAddressLine2}
                    placeholder="Mandal, landmark"
                    maxLength={200}
                  />
                </>
              )}

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Input
                    label="City / town *"
                    value={city}
                    onChangeText={v => {
                      setCity(v);
                      setErrorMsg('');
                    }}
                    placeholder="e.g. Kakinada"
                    maxLength={100}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Input
                    label="Pincode *"
                    value={pincode}
                    onChangeText={v => {
                      setPincode(v.replace(/\D/g, '').slice(0, 6));
                      setErrorMsg('');
                    }}
                    placeholder="6 digits"
                    keyboardType="numeric"
                    maxLength={6}
                  />
                </View>
              </View>

              <Input
                label="Notes (optional)"
                value={comments}
                onChangeText={setComments}
                placeholder="Anything that helps our team identify it"
                multiline
                numberOfLines={2}
                maxLength={1000}
              />

              {errorMsg ? (
                <View style={styles.errorBanner} accessibilityRole="alert">
                  <Icon name="alert" size={15} color={T.danger} />
                  <Text style={styles.errorBannerText}>{errorMsg}</Text>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.footerRow}>
              <Button
                label="Cancel"
                variant="secondary"
                onPress={onClose}
                style={{ flex: 1 }}
              />
              <Button
                label={editingEntry ? 'Save changes' : `Add ${unitWord}`}
                onPress={handleSave}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: T.overlay,
    justifyContent: 'flex-end',
  },
  keyboardWrap: { width: '100%', maxHeight: '90%' },
  sheet: {
    backgroundColor: T.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
    maxHeight: '100%',
    gap: 12,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F6',
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleAqua: {
    backgroundColor: '#ECFDF5',
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: T.text1, letterSpacing: -0.2 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { gap: 12, paddingVertical: 6 },
  pickerGroup: { gap: 6 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: T.text2,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  pickerBtn: {
    height: 50,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.hairline,
    backgroundColor: T.card,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerBtnActive: { borderColor: T.navyAccent },
  pickerBtnDisabled: { backgroundColor: T.bg },
  pickerBtnText: { fontSize: 15, color: T.text1, fontWeight: '600' },
  pickerBtnPlaceholder: { color: T.text3, fontWeight: '400' },
  inlineDropdown: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    maxHeight: 160,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  dropdownItemActive: { backgroundColor: `${T.navy}10` },
  dropdownItemText: { fontSize: 14, color: T.text1, fontWeight: '500' },
  dropdownItemTextActive: { color: T.navy, fontWeight: '700' },
  row2: { flexDirection: 'row', gap: 10 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: { flex: 1, fontSize: 13, fontWeight: '600', color: T.danger },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
  },
});

