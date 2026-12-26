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
import { useKeyboardInset } from '../../../hooks/useKeyboardInset';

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
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();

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
      {/* Contact Identity Card */}
      <View style={styles.formCard}>
        <View style={styles.cardSectionHeader}>
          <View style={[styles.sectionIconCircle, { backgroundColor: '#EFF6FF' }]}>
            <Icon name="user" size={15} color={T.navy} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Contact Identity</Text>
            <Text style={styles.sectionSub}>Primary contact used for account verification</Text>
          </View>
        </View>

        <Input
          label={`${nameLabel} *`}
          value={name}
          onChangeText={v => onChangeField('name', v)}
          placeholder={namePlaceholder}
          maxLength={150}
        />

        {/* Verified Mobile Number Capsule */}
        <View style={styles.mobileGroup}>
          <Text style={styles.fieldLabel}>{tr('Mobile number')}</Text>
          <View style={styles.readOnlyMobileRow}>
            <View style={styles.mobileLeft}>
              <Text style={styles.flagEmoji}>🇮🇳</Text>
              <Text style={styles.mobileValueText}>+91 {mobileNumber || '—'}</Text>
            </View>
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

      {/* Address Card */}
      <View style={styles.formCard}>
        <View style={styles.cardSectionHeader}>
          <View style={[styles.sectionIconCircle, { backgroundColor: '#FFFBEB' }]}>
            <Icon name="mapPin" size={15} color="#D97706" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>{tr('Address')}</Text>
            <Text style={styles.sectionSub}>Used to match your nearest SarwaMart branch</Text>
          </View>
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

        {/* State Picker */}
        <View style={styles.pickerGroup}>
          <Text style={styles.fieldLabel}>{`${tr('State')} *`}</Text>
          <TouchableOpacity
            onPress={() => {
              setStateSearch('');
              setStateModalOpen(true);
            }}
            style={[styles.pickerBtn, Boolean(stateId) && styles.pickerBtnSelected]}
            activeOpacity={0.82}
          >
            <Text style={[styles.pickerBtnValue, !resolvedStateName && styles.pickerBtnPlaceholder]}>
              {resolvedStateName || tr('Select state')}
            </Text>
            <View style={styles.pickerChevronPill}>
              <Icon name="chevronD" size={15} color={T.navy} />
            </View>
          </TouchableOpacity>
        </View>

        {/* Compact 2-Column City + Pincode Row */}
        <View style={styles.twoColRow}>
          <View style={{ flex: 1.2 }}>
            <Input
              label={`${tr('City')} *`}
              value={city}
              onChangeText={v => onChangeField('city', v)}
              placeholder={tr('e.g. Hyderabad')}
              maxLength={100}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label={`${tr('Pincode')} *`}
              value={pincode}
              onChangeText={v => onChangeField('pincode', v.replace(/\D/g, '').slice(0, 6))}
              placeholder={tr('6 digits')}
              keyboardType="numeric"
              maxLength={6}
            />
          </View>
        </View>
      </View>

      {/* State Picker Bottom Sheet with Search */}
      <Modal
        visible={stateModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setStateModalOpen(false)}
      >
        <View
          style={[styles.modalOverlay, { paddingBottom: effectiveBottomInset }]}
          onLayout={onContainerLayout}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{tr('Select state')}</Text>
              <TouchableOpacity
                onPress={() => setStateModalOpen(false)}
                style={styles.closeBtn}
              >
                <Icon name="x" size={16} color={T.text2} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchBox}>
              <Icon name="search" size={15} color={T.navy} />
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
                      {selected && (
                        <View style={styles.checkDot}>
                          <Icon name="check" size={12} color="#FFFFFF" />
                        </View>
                      )}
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
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 13,
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  cardSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  sectionIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: T.text1 },
  sectionSub: { fontSize: 11.5, color: T.text3, fontWeight: '600', marginTop: 1 },

  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: T.text2,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  mobileGroup: { gap: 6 },
  readOnlyMobileRow: {
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mobileLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flagEmoji: { fontSize: 16 },
  mobileValueText: { fontSize: 15, fontWeight: '800', color: T.text1 },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  verifiedBadgeText: { fontSize: 11, fontWeight: '800', color: T.green },

  pickerGroup: { gap: 6 },
  pickerBtn: {
    height: 50,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingLeft: 14,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerBtnSelected: { borderColor: T.navy, backgroundColor: '#FFFFFF' },
  pickerBtnValue: { fontSize: 15, color: T.text1, fontWeight: '700' },
  pickerBtnPlaceholder: { color: T.text3, fontWeight: '400' },
  pickerChevronPill: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  twoColRow: { flexDirection: 'row', gap: 10 },

  modalOverlay: {
    flex: 1,
    backgroundColor: T.overlay,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    padding: 20,
    gap: 12,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
  },
  modalTitle: { fontSize: 18, fontWeight: '900', color: T.text1 },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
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
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.navy,
  },
  retryBtnText: { fontSize: 12, fontWeight: '800', color: T.navy },
  stateItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    borderRadius: 10,
  },
  stateItemSelected: { backgroundColor: '#EFF6FF' },
  stateItemText: { fontSize: 15, color: T.text1, fontWeight: '600' },
  stateItemTextSelected: { color: T.navy, fontWeight: '800' },
  checkDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: T.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
