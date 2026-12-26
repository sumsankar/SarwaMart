import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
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

  const branchDisplay =
    [branchName, [branchCity, branchStateName].filter(Boolean).join(', ')]
      .filter(Boolean)
      .join(' — ') || '—';

  const stateNamesList =
    operatingStateIds
      .map(id => states.find(s => sameGuid(s.id, id))?.name)
      .filter(Boolean)
      .join(', ') || '—';

  const districtNamesList =
    operatingDistrictIds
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
      {/* Rejection Banner or Ready-to-Submit Status Banner */}
      {Boolean(rejectionReason) ? (
        <View style={styles.rejectionBanner}>
          <View style={styles.rejectionHeader}>
            <Icon name="alert" size={16} color="#B45309" />
            <Text style={styles.rejectionTitle}>
              {tr('Changes requested by your branch officer')}
            </Text>
          </View>
          <Text style={styles.rejectionText}>{rejectionReason}</Text>
        </View>
      ) : (
        <LinearGradient
          colors={['#ECFDF5', '#F0FDF4']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.readyBanner}
        >
          <View style={styles.readyIconCircle}>
            <Icon name="checkCircle" size={18} color={T.green} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.readyTitle}>Application Ready</Text>
            <Text style={styles.readySub}>
              Review your details below or tap Edit on any card before submitting.
            </Text>
          </View>
        </LinearGradient>
      )}

      {/* 1. Role & account */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleGroup}>
            <View style={[styles.cardIconBox, { backgroundColor: '#EFF6FF' }]}>
              <Icon name="store" size={14} color={T.navy} />
            </View>
            <Text style={styles.cardTitle}>Role & account</Text>
          </View>
          <TouchableOpacity onPress={() => onGoToStep(1)} style={styles.editPill} hitSlop={8}>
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
          <View style={styles.cardTitleGroup}>
            <View style={[styles.cardIconBox, { backgroundColor: '#F0FDF4' }]}>
              <Icon name="user" size={14} color={T.green} />
            </View>
            <Text style={styles.cardTitle}>{tr('Profile')}</Text>
          </View>
          <TouchableOpacity onPress={() => onGoToStep(3)} style={styles.editPill} hitSlop={8}>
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
          <View style={styles.cardTitleGroup}>
            <View style={[styles.cardIconBox, { backgroundColor: '#FFFBEB' }]}>
              <Icon name="mapPin" size={14} color="#D97706" />
            </View>
            <Text style={styles.cardTitle}>{tr('Sawramart Nearest Branch')}</Text>
          </View>
          <TouchableOpacity onPress={() => onGoToStep(4)} style={styles.editPill} hitSlop={8}>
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
          <View style={styles.cardTitleGroup}>
            <View style={[styles.cardIconBox, { backgroundColor: '#EFF6FF' }]}>
              <Icon name={isAqua ? 'droplet' : 'anchor'} size={14} color={T.navy} />
            </View>
            <Text style={styles.cardTitle}>{tr('Operations')}</Text>
          </View>
          <TouchableOpacity onPress={() => onGoToStep(5)} style={styles.editPill} hitSlop={8}>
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
          <View style={styles.cardTitleGroup}>
            <View style={[styles.cardIconBox, { backgroundColor: '#FFFBEB' }]}>
              <Icon name="package" size={14} color="#D97706" />
            </View>
            <Text style={styles.cardTitle}>{tr('Product Focus')}</Text>
          </View>
          <TouchableOpacity onPress={() => onGoToStep(6)} style={styles.editPill} hitSlop={8}>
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
        <Icon name="clock" size={17} color="#B45309" />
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
  container: { gap: 12 },
  readyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    padding: 13,
  },
  readyIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyTitle: { fontSize: 14, fontWeight: '900', color: '#15803D' },
  readySub: { fontSize: 12, color: '#166534', lineHeight: 16, marginTop: 1 },

  rejectionBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    padding: 14,
    gap: 6,
  },
  rejectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rejectionTitle: { fontSize: 14, fontWeight: '800', color: '#B45309', flex: 1 },
  rejectionText: { fontSize: 13, color: '#92400E', lineHeight: 19 },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 15,
    gap: 11,
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cardTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  cardIconBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 14.5, fontWeight: '900', color: T.text1 },
  editPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  editLink: { fontSize: 12, fontWeight: '800', color: T.navy },

  rowsList: { gap: 8 },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: { fontSize: 12, color: T.text3, fontWeight: '700', width: 120 },
  rowValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: T.text1,
    textAlign: 'right',
    lineHeight: 18,
  },

  nextStepsNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 14,
  },
  nextStepsText: { flex: 1, fontSize: 12.5, color: '#92400E', lineHeight: 18 },
  nextStepsBold: { fontWeight: '900', color: '#78350F' },
});
