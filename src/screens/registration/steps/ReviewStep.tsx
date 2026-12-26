import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Icon } from '../../../components/ui/Icon';
import { T } from '../../../constants/tokens';
import { useI18n } from '../../../constants/i18n';
import {
  DistrictMasterItem,
  StateMasterItem,
  isAquaProductType,
  sameGuid,
} from '../../../services/registrationService';
import { SupplyLocationEntry } from '../../../store/registrationStore';

interface Props {
  rejectionReason: string | null;
  role: 'Seller' | 'Buyer' | null;
  accountType: 'Individual' | 'Business';
  name: string;
  mobileNumber: string;
  email: string;
  address: string;
  city: string;
  stateName: string;
  pincode: string;
  branchName: string;
  branchCity: string;
  branchStateName: string;
  productTypeName: string;
  operatingStateIds: string[];
  operatingDistrictIds: string[];
  states: StateMasterItem[];
  districts: DistrictMasterItem[];
  supplyLocations: SupplyLocationEntry[];
  selectedMasterLocationNames?: string[];
  categoryCount: number;
  varietyCount: number;
  onGoToStep: (step: number) => void;
}

export const ReviewStep: React.FC<Props> = ({
  rejectionReason,
  role,
  accountType,
  name,
  mobileNumber,
  email,
  address,
  city,
  stateName,
  pincode,
  branchName,
  branchCity,
  branchStateName,
  productTypeName,
  operatingStateIds,
  operatingDistrictIds,
  states,
  districts,
  supplyLocations,
  selectedMasterLocationNames = [],
  categoryCount,
  varietyCount,
  onGoToStep,
}) => {
  const { tr } = useI18n();
  const isAqua = isAquaProductType(productTypeName);

  const accountTypeLabel =
    accountType === 'Business' ? tr('Registered business') : tr('Individual proprietor');

  const fullAddress = [address, city, stateName, pincode].filter(Boolean).join(', ') || '—';

  const branchDisplay = [
    branchName,
    [branchCity, branchStateName].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join(' — ') || '—';

  const stateNamesList = operatingStateIds
    .map(id => states.find(s => sameGuid(s.id, id))?.name)
    .filter(Boolean)
    .join(', ') || '—';

  const districtNamesList = operatingDistrictIds
    .map(id => districts.find(d => sameGuid(d.id, id))?.name)
    .filter(Boolean)
    .join(', ') || '—';

  const combinedLocationNames = [
    ...selectedMasterLocationNames,
    ...supplyLocations.map(l => l.name),
  ].filter(Boolean);
  const locationNamesList =
    combinedLocationNames.length > 0 ? combinedLocationNames.join(', ') : '—';

  return (
    <View style={styles.container}>
      {/* Rejection Banner (§4 & §5 Step 7) */}
      {Boolean(rejectionReason) && (
        <View style={styles.rejectionBanner}>
          <View style={styles.rejectionHeader}>
            <Icon name="alert" size={16} color="#B45309" />
            <Text style={styles.rejectionTitle}>
              {tr('Changes requested by your branch officer')}
            </Text>
          </View>
          <Text style={styles.rejectionText}>{rejectionReason}</Text>
        </View>
      )}

      {/* 1. Role & account */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Role & account</Text>
          <TouchableOpacity onPress={() => onGoToStep(1)} hitSlop={8}>
            <Text style={styles.editLink}>{tr('Edit')}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.rowsList}>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Trading role</Text>
            <Text style={styles.rowValue}>{role || 'Seller'}</Text>
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Account type</Text>
            <Text style={styles.rowValue}>{accountTypeLabel}</Text>
          </View>
        </View>
      </View>

      {/* 2. Profile */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{tr('Profile')}</Text>
          <TouchableOpacity onPress={() => onGoToStep(3)} hitSlop={8}>
            <Text style={styles.editLink}>{tr('Edit')}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.rowsList}>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Name</Text>
            <Text style={styles.rowValue}>{name || '—'}</Text>
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Mobile</Text>
            <Text style={styles.rowValue}>+91 {mobileNumber || '—'}</Text>
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Email</Text>
            <Text style={styles.rowValue}>{email?.trim() ? email.trim() : '—'}</Text>
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Address</Text>
            <Text style={styles.rowValue}>{fullAddress}</Text>
          </View>
        </View>
      </View>

      {/* 3. Branch */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{tr('Sawramart Nearest Branch')}</Text>
          <TouchableOpacity onPress={() => onGoToStep(4)} hitSlop={8}>
            <Text style={styles.editLink}>{tr('Edit')}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.rowsList}>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>SarwaMart branch</Text>
            <Text style={styles.rowValue}>{branchDisplay}</Text>
          </View>
        </View>
      </View>

      {/* 4. Operations */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{tr('Operations')}</Text>
          <TouchableOpacity onPress={() => onGoToStep(5)} hitSlop={8}>
            <Text style={styles.editLink}>{tr('Edit')}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.rowsList}>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Product type</Text>
            <Text style={styles.rowValue}>{productTypeName || '—'}</Text>
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Operating states</Text>
            <Text style={styles.rowValue}>{stateNamesList}</Text>
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Operating districts</Text>
            <Text style={styles.rowValue}>{districtNamesList}</Text>
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>
              {isAqua ? 'Inland Aqua Farms' : 'Coastal Ports'}
            </Text>
            <Text style={styles.rowValue}>{locationNamesList}</Text>
          </View>
        </View>
      </View>

      {/* 5. Product focus */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{tr('Product Focus')}</Text>
          <TouchableOpacity onPress={() => onGoToStep(6)} hitSlop={8}>
            <Text style={styles.editLink}>{tr('Edit')}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.rowsList}>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Categories</Text>
            <Text style={styles.rowValue}>
              {`${categoryCount} selected (${productTypeName || '—'})`}
            </Text>
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.rowLabel}>Varieties</Text>
            <Text style={styles.rowValue}>{`${varietyCount} selected`}</Text>
          </View>
        </View>
      </View>

      {/* Next-steps amber note */}
      <View style={styles.nextStepsNote}>
        <Icon name="clock" size={18} color="#B45309" />
        <Text style={styles.nextStepsText}>
          <Text style={styles.nextStepsBold}>{tr('What happens next?')} </Text>
          {tr(
            'Your application goes to your branch officer for review, usually within 24 hours. They will contact you to confirm your details and set up payment terms and service charges.'
          )}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 14 },
  rejectionBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    padding: 14,
    gap: 6,
  },
  rejectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rejectionTitle: { fontSize: 14, fontWeight: '800', color: '#B45309', flex: 1 },
  rejectionText: { fontSize: 13, color: '#92400E', lineHeight: 19 },

  card: {
    backgroundColor: T.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.cardBorder,
    padding: 16,
    gap: 12,
    ...T.shadowSoft,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: T.text1 },
  editLink: { fontSize: 13, fontWeight: '800', color: T.navy },

  rowsList: { gap: 8 },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: { fontSize: 12, color: T.text3, fontWeight: '600', width: 125 },
  rowValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: T.text1,
    textAlign: 'right',
  },

  nextStepsNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 14,
  },
  nextStepsText: { flex: 1, fontSize: 13, color: '#92400E', lineHeight: 19 },
  nextStepsBold: { fontWeight: '800', color: '#78350F' },
});

