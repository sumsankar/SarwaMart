import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  FlatList,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Input } from '../../../components/ui/Input';
import { Icon } from '../../../components/ui/Icon';
import { T } from '../../../constants/tokens';
import { useI18n } from '../../../constants/i18n';
import { StateMasterItem, sameGuid } from '../../../services/registrationService';

interface Props {
  accountType: 'Individual' | 'Business';
  mobileNumber: string;
  name: string;
  email: string;
  address: string;
  city: string;
  stateId: string;
  stateName: string;
  pincode: string;
  states: StateMasterItem[];
  loadingStates: boolean;
  statesError?: string;
  onRetryStates: () => void;
  onChangeField: (
    field: 'name' | 'email' | 'address' | 'city' | 'stateId' | 'stateName' | 'pincode',
    value: string
  ) => void;
}

export const ProfileStep: React.FC<Props> = ({
  accountType,
  mobileNumber,
  name,
  email,
  address,
  city,
  stateId,
  stateName,
  pincode,
  states,
  loadingStates,
  statesError,
  onRetryStates,
  onChangeField,
}) => {
  const { tr } = useI18n();
  const [stateModalOpen, setStateModalOpen] = useState(false);
  const [stateSearch, setStateSearch] = useState('');

  const isBusiness = accountType === 'Business';
  const nameLabel = isBusiness ? tr('Business / contact name') : tr('Full name');
  const namePlaceholder = isBusiness ? tr('e.g. Sri Lakshmi Traders') : tr('e.g. Rajesh Kumar');

  const filteredStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    if (!q) return states;
    return states.filter(s => s.name.toLowerCase().includes(q));
  }, [states, stateSearch]);

  const resolvedStateName = useMemo(() => {
    if (stateName) return stateName;
    if (stateId) {
      const found = states.find(s => sameGuid(s.id, stateId));
      if (found) return found.name;
    }
    return '';
  }, [stateId, stateName, states]);

  return (
    <View style={styles.container}>
      {/* Contact Details Card */}
      <View style={styles.formCard}>
        <Input
          label={`${nameLabel} *`}
          value={name}
          onChangeText={v => onChangeField('name', v)}
          placeholder={namePlaceholder}
          maxLength={150}
        />

        {/* Mobile number read-only row */}
        <View style={styles.mobileGroup}>
          <Text style={styles.fieldLabel}>{tr('Mobile number')}</Text>
          <View style={styles.readOnlyMobileRow}>
            <Text style={styles.mobileValueText}>
              +91 {mobileNumber || '—'}
            </Text>
            <View style={styles.verifiedBadge}>
              <Icon name="checkCircle" size={12} color={T.green} />
              <Text style={styles.verifiedBadgeText}>{tr('Verified')}</Text>
            </View>
          </View>
        </View>

        <Input
          label={tr('Email (optional)')}
          value={email}
          onChangeText={v => onChangeField('email', v)}
          placeholder="name@company.com"
          keyboardType="email-address"
          maxLength={254}
        />
      </View>

      {/* Address Section */}
      <View style={styles.formCard}>
        <View style={styles.sectionSubHeader}>
          <View style={styles.pinIconWrap}>
            <Icon name="mapPin" size={15} color={T.navy} />
          </View>
          <Text style={styles.sectionSubTitle}>{tr('Address')}</Text>
        </View>

        <Input
          label={`${tr('Street address')} *`}
          value={address}
          onChangeText={v => onChangeField('address', v)}
          placeholder={tr('Door no., street, area, landmark')}
          multiline
          numberOfLines={2}
          maxLength={500}
        />

        <Input
          label={`${tr('City')} *`}
          value={city}
          onChangeText={v => onChangeField('city', v)}
          placeholder={tr('e.g. Hyderabad')}
          maxLength={100}
        />

        {/* State Picker */}
        <View style={styles.pickerGroup}>
          <Text style={styles.fieldLabel}>{`${tr('State')} *`}</Text>
          <TouchableOpacity
            onPress={() => {
              setStateSearch('');
              setStateModalOpen(true);
            }}
            style={[styles.pickerBtn, Boolean(stateId) && styles.pickerBtnSelected]}
            activeOpacity={0.8}
          >
            <Text style={[styles.pickerBtnValue, !resolvedStateName && styles.pickerBtnPlaceholder]}>
              {resolvedStateName || tr('Select state')}
            </Text>
            <Icon name="chevronD" size={16} color={T.navy} />
          </TouchableOpacity>
        </View>

        <Input
          label={`${tr('Pincode')} *`}
          value={pincode}
          onChangeText={v => onChangeField('pincode', v.replace(/\D/g, '').slice(0, 6))}
          placeholder={tr('6 digits')}
          keyboardType="numeric"
          maxLength={6}
        />
      </View>

      {/* State Picker Bottom Sheet with Search */}
      <Modal
        visible={stateModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setStateModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{tr('Select state')}</Text>
              <TouchableOpacity
                onPress={() => setStateModalOpen(false)}
                style={styles.closeBtn}
              >
                <Icon name="x" size={18} color={T.text2} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchBox}>
              <Icon name="search" size={15} color={T.text3} />
              <TextInput
                value={stateSearch}
                onChangeText={setStateSearch}
                placeholder="Search state..."
                placeholderTextColor={T.text3}
                style={styles.searchInput}
              />
              {stateSearch.length > 0 && (
                <TouchableOpacity onPress={() => setStateSearch('')}>
                  <Icon name="x" size={14} color={T.text3} />
                </TouchableOpacity>
              )}
            </View>

            {loadingStates ? (
              <View style={styles.modalCenter}>
                <ActivityIndicator size="large" color={T.navy} />
              </View>
            ) : statesError ? (
              <View style={styles.modalCenter}>
                <Text style={styles.errorText}>{statesError}</Text>
                <TouchableOpacity onPress={onRetryStates} style={styles.retryBtn}>
                  <Icon name="refresh" size={14} color={T.navy} />
                  <Text style={styles.retryBtnText}>{tr('Retry')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <FlatList
                data={filteredStates}
                keyExtractor={item => item.id}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={
                  <View style={styles.modalCenter}>
                    <Text style={styles.emptyText}>
                      {stateSearch
                        ? `No states match "${stateSearch}".`
                        : 'No states available.'}
                    </Text>
                  </View>
                }
                renderItem={({ item }) => {
                  const selected = sameGuid(stateId, item.id);
                  return (
                    <TouchableOpacity
                      style={[styles.stateItem, selected && styles.stateItemSelected]}
                      onPress={() => {
                        onChangeField('stateId', item.id);
                        onChangeField('stateName', item.name);
                        setStateModalOpen(false);
                      }}
                    >
                      <Text style={[styles.stateItemText, selected && styles.stateItemTextSelected]}>
                        {item.name}
                      </Text>
                      {selected && <Icon name="check" size={16} color={T.navy} />}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 14 },
  formCard: {
    backgroundColor: T.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.cardBorder,
    padding: 18,
    gap: 14,
    ...T.shadowSoft,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: T.text2,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  mobileGroup: { gap: 6 },
  readOnlyMobileRow: {
    height: 52,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.hairline,
    backgroundColor: T.bg,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mobileValueText: { fontSize: 15, fontWeight: '700', color: T.text1 },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${T.green}16`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  verifiedBadgeText: { fontSize: 11, fontWeight: '800', color: T.green },

  sectionSubHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  pinIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: `${T.navy}12`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionSubTitle: { fontSize: 15, fontWeight: '800', color: T.text1 },

  pickerGroup: { gap: 6 },
  pickerBtn: {
    height: 52,
    backgroundColor: T.card,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.hairline,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerBtnSelected: { borderColor: T.navyAccent },
  pickerBtnValue: { fontSize: 15, color: T.text1, fontWeight: '600' },
  pickerBtnPlaceholder: { color: T.text3, fontWeight: '400' },

  modalOverlay: {
    flex: 1,
    backgroundColor: T.overlay,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: T.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    padding: 20,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  modalTitle: { fontSize: 18, fontWeight: '900', color: T.text1 },
  closeBtn: { padding: 4 },
  searchBox: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: T.text1 },
  modalCenter: { paddingVertical: 32, alignItems: 'center', gap: 12 },
  errorText: { fontSize: 13, color: T.danger, textAlign: 'center' },
  emptyText: { fontSize: 13, color: T.text3, textAlign: 'center' },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.navy,
  },
  retryBtnText: { fontSize: 12, fontWeight: '700', color: T.navy },
  stateItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    borderRadius: 8,
  },
  stateItemSelected: { backgroundColor: `${T.navy}08` },
  stateItemText: { fontSize: 15, color: T.text1, fontWeight: '500' },
  stateItemTextSelected: { color: T.navy, fontWeight: '800' },
});

