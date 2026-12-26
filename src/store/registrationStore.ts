import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BranchMasterItem,
  CategoryMasterItem,
  DistrictMasterItem,
  ProductTypeMasterItem,
  RegistrationStatusResponse,
  RoleMasterItem,
  StateMasterItem,
  SupplyLocationMasterItem,
  sameGuid,
} from '../services/registrationService';

export interface SupplyLocationEntry {
  id: string;
  name: string;
  stateId: string;
  stateName: string;
  districtId: string;
  districtName: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  pincode: string;
  comments: string;
}

export interface RegistrationWizardDraft {
  currentStep: number;
  completedSteps: number[];
  role: 'Seller' | 'Buyer' | null;
  accountType: 'Individual' | 'Business';
  name: string;
  email: string;
  address: string;
  city: string;
  stateId: string;
  stateName: string;
  pincode: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  branchCity: string;
  branchStateId: string;
  branchStateName: string;
  productTypeId: string;
  productTypeName: string;
  operatingStateIds: string[];
  operatingDistrictIds: string[];
  selectedCoastalPortIds: string[];
  selectedInlandAquaFarmIds: string[];
  supplyLocations: SupplyLocationEntry[];
  categoryIds: string[];
  subcategoryIds: string[];
}

interface RegistrationStoreState extends RegistrationWizardDraft {
  status: string;
  isLocked: boolean;
  rejectionReason: string | null;

  // Master data
  roles: RoleMasterItem[];
  states: StateMasterItem[];
  branches: BranchMasterItem[];
  productTypes: ProductTypeMasterItem[];
  districts: DistrictMasterItem[];
  coastalPorts: SupplyLocationMasterItem[];
  inlandAquaFarms: SupplyLocationMasterItem[];
  categories: CategoryMasterItem[];

  setStep: (step: number) => void;
  markStepCompleted: (step: number) => void;
  setMasterRoles: (roles: RoleMasterItem[]) => void;
  setMasterStates: (states: StateMasterItem[]) => void;
  setMasterBranches: (branches: BranchMasterItem[]) => void;
  setMasterProductTypes: (types: ProductTypeMasterItem[]) => void;
  setMasterDistricts: (districts: DistrictMasterItem[]) => void;
  setMasterCoastalPorts: (ports: SupplyLocationMasterItem[]) => void;
  setMasterInlandAquaFarms: (farms: SupplyLocationMasterItem[]) => void;
  setMasterCategories: (categories: CategoryMasterItem[]) => void;

  setWizardRole: (role: 'Seller' | 'Buyer') => void;
  setWizardAccountType: (accountType: 'Individual' | 'Business') => void;
  setProfileField: (
    field: 'name' | 'email' | 'address' | 'city' | 'stateId' | 'stateName' | 'pincode',
    value: string
  ) => void;
  setBranchSelection: (branch: BranchMasterItem) => void;
  setProductType: (id: string, name: string) => void;
  toggleOperatingState: (stateId: string) => void;
  toggleOperatingDistrict: (districtId: string) => void;
  setOperatingDistricts: (districtIds: string[]) => void;
  toggleCoastalPort: (portId: string) => void;
  toggleInlandAquaFarm: (farmId: string) => void;
  saveSupplyLocation: (entry: SupplyLocationEntry, editIndex?: number | null) => void;
  removeSupplyLocation: (index: number) => void;
  toggleCategory: (cat: CategoryMasterItem) => void;
  toggleVariety: (subId: string, catId: string) => void;

  applyStatusResponse: (statusData: RegistrationStatusResponse, profileData?: any) => void;
  saveDraft: (userKey?: string) => Promise<void>;
  loadDraft: (userKey?: string) => Promise<void>;
  clearDraft: (userKey?: string) => Promise<void>;
  resetWizard: () => void;
}

const DRAFT_KEY_BASE = 'sm_bp_draft';

const INITIAL_DRAFT: RegistrationWizardDraft = {
  currentStep: 1,
  completedSteps: [],
  role: 'Seller',
  accountType: 'Individual',
  name: '',
  email: '',
  address: '',
  city: '',
  stateId: '',
  stateName: '',
  pincode: '',
  branchId: '',
  branchName: '',
  branchCode: '',
  branchCity: '',
  branchStateId: '',
  branchStateName: '',
  productTypeId: '',
  productTypeName: '',
  operatingStateIds: [],
  operatingDistrictIds: [],
  selectedCoastalPortIds: [],
  selectedInlandAquaFarmIds: [],
  supplyLocations: [],
  categoryIds: [],
  subcategoryIds: [],
};

const pickDraftFields = (s: RegistrationWizardDraft): RegistrationWizardDraft => ({
  currentStep: s.currentStep,
  completedSteps: s.completedSteps,
  role: s.role,
  accountType: s.accountType,
  name: s.name,
  email: s.email,
  address: s.address,
  city: s.city,
  stateId: s.stateId,
  stateName: s.stateName,
  pincode: s.pincode,
  branchId: s.branchId,
  branchName: s.branchName,
  branchCode: s.branchCode,
  branchCity: s.branchCity,
  branchStateId: s.branchStateId,
  branchStateName: s.branchStateName,
  productTypeId: s.productTypeId,
  productTypeName: s.productTypeName,
  operatingStateIds: s.operatingStateIds,
  operatingDistrictIds: s.operatingDistrictIds,
  selectedCoastalPortIds: s.selectedCoastalPortIds,
  selectedInlandAquaFarmIds: s.selectedInlandAquaFarmIds,
  supplyLocations: s.supplyLocations,
  categoryIds: s.categoryIds,
  subcategoryIds: s.subcategoryIds,
});

export const useRegistrationStore = create<RegistrationStoreState>((set, get) => ({
  ...INITIAL_DRAFT,
  status: 'Registered',
  isLocked: false,
  rejectionReason: null,

  roles: [],
  states: [],
  branches: [],
  productTypes: [],
  districts: [],
  coastalPorts: [],
  inlandAquaFarms: [],
  categories: [],

  setStep: (step) => {
    const clamped = Math.min(Math.max(step, 1), 7);
    set({ currentStep: clamped });
  },

  markStepCompleted: (step) => {
    set(s => ({
      completedSteps: Array.from(new Set([...s.completedSteps, step])).sort((a, b) => a - b),
    }));
  },

  setMasterRoles: (roles) => set({ roles }),
  setMasterStates: (states) =>
    set(s => {
      let stateName = s.stateName;
      if (s.stateId && !stateName) {
        const found = states.find(st => sameGuid(st.id, s.stateId));
        if (found) stateName = found.name;
      }
      return { states, stateName };
    }),
  setMasterBranches: (branches) =>
    set(s => {
      // §5 Step 4 Default: if nothing was saved before, select the branch in the same state as the address from step 3.
      if (!s.branchId && s.stateId) {
        const matchingBranch = branches.find(
          b =>
            (b.stateId && sameGuid(b.stateId, s.stateId)) ||
            (b.stateName && s.stateName && b.stateName.toLowerCase() === s.stateName.toLowerCase())
        );
        if (matchingBranch) {
          return {
            branches,
            branchId: matchingBranch.id,
            branchName: matchingBranch.name,
            branchCode: matchingBranch.code || '',
            branchCity: matchingBranch.city || '',
            branchStateId: matchingBranch.stateId || '',
            branchStateName: matchingBranch.stateName || '',
          };
        }
      }
      return { branches };
    }),
  setMasterProductTypes: (productTypes) =>
    set(s => {
      let productTypeName = s.productTypeName;
      if (s.productTypeId && !productTypeName) {
        const found = productTypes.find(pt => sameGuid(pt.id, s.productTypeId));
        if (found) productTypeName = found.name;
      }
      return { productTypes, productTypeName };
    }),
  setMasterDistricts: (districts) => set({ districts }),
  setMasterCoastalPorts: (coastalPorts) => set({ coastalPorts }),
  setMasterInlandAquaFarms: (inlandAquaFarms) => set({ inlandAquaFarms }),
  setMasterCategories: (categories) => set({ categories }),

  setWizardRole: (role) => set({ role }),

  setWizardAccountType: (accountType) => set({ accountType }),

  setProfileField: (field, value) => set({ [field]: value } as any),

  setBranchSelection: (branch) =>
    set({
      branchId: branch.id,
      branchName: branch.name,
      branchCode: branch.code || '',
      branchCity: branch.city || '',
      branchStateId: branch.stateId || '',
      branchStateName: branch.stateName || '',
    }),

  setProductType: (id, name) =>
    set(s => {
      if (sameGuid(s.productTypeId, id)) {
        return { productTypeId: id, productTypeName: name };
      }
      // §5 Step 5a: Changing the type clears the ports or farms added in 5d, and clears the category choices for step 6.
      return {
        productTypeId: id,
        productTypeName: name,
        selectedCoastalPortIds: [],
        selectedInlandAquaFarmIds: [],
        supplyLocations: [],
        categoryIds: [],
        subcategoryIds: [],
      };
    }),

  toggleOperatingState: (stateId) =>
    set(s => {
      const exists = s.operatingStateIds.some(id => sameGuid(id, stateId));
      if (exists) {
        const nextStates = s.operatingStateIds.filter(id => !sameGuid(id, stateId));
        const removedStateDistricts = s.districts
          .filter(d => sameGuid(d.stateId, stateId))
          .map(d => d.id);
        const nextDistricts = s.operatingDistrictIds.filter(
          dId => !removedStateDistricts.some(remId => sameGuid(remId, dId))
        );
        const nextLocations = s.supplyLocations.filter(
          loc =>
            !sameGuid(loc.stateId, stateId) &&
            !removedStateDistricts.some(remId => sameGuid(remId, loc.districtId))
        );
        const nextPortIds = s.selectedCoastalPortIds.filter(pId => {
          const port = s.coastalPorts.find(p => sameGuid(p.id, pId));
          if (!port) return true;
          return (
            !sameGuid(port.stateId, stateId) &&
            !removedStateDistricts.some(remId => sameGuid(remId, port.districtId))
          );
        });
        const nextFarmIds = s.selectedInlandAquaFarmIds.filter(fId => {
          const farm = s.inlandAquaFarms.find(f => sameGuid(f.id, fId));
          if (!farm) return true;
          return (
            !sameGuid(farm.stateId, stateId) &&
            !removedStateDistricts.some(remId => sameGuid(remId, farm.districtId))
          );
        });
        return {
          operatingStateIds: nextStates,
          operatingDistrictIds: nextDistricts,
          selectedCoastalPortIds: nextPortIds,
          selectedInlandAquaFarmIds: nextFarmIds,
          supplyLocations: nextLocations,
        };
      } else {
        return {
          operatingStateIds: [...s.operatingStateIds, stateId],
        };
      }
    }),

  toggleOperatingDistrict: (districtId) =>
    set(s => {
      const exists = s.operatingDistrictIds.some(id => sameGuid(id, districtId));
      if (exists) {
        const nextDistricts = s.operatingDistrictIds.filter(id => !sameGuid(id, districtId));
        const nextLocations = s.supplyLocations.filter(loc => !sameGuid(loc.districtId, districtId));
        const nextPortIds = s.selectedCoastalPortIds.filter(pId => {
          const port = s.coastalPorts.find(p => sameGuid(p.id, pId));
          return !port || !sameGuid(port.districtId, districtId);
        });
        const nextFarmIds = s.selectedInlandAquaFarmIds.filter(fId => {
          const farm = s.inlandAquaFarms.find(f => sameGuid(f.id, fId));
          return !farm || !sameGuid(farm.districtId, districtId);
        });
        return {
          operatingDistrictIds: nextDistricts,
          selectedCoastalPortIds: nextPortIds,
          selectedInlandAquaFarmIds: nextFarmIds,
          supplyLocations: nextLocations,
        };
      } else {
        return {
          operatingDistrictIds: [...s.operatingDistrictIds, districtId],
        };
      }
    }),

  setOperatingDistricts: (districtIds) =>
    set(s => {
      const nextLocations = s.supplyLocations.filter(loc =>
        districtIds.some(dId => sameGuid(dId, loc.districtId))
      );
      const nextPortIds = s.selectedCoastalPortIds.filter(pId => {
        const port = s.coastalPorts.find(p => sameGuid(p.id, pId));
        return !port || districtIds.some(dId => sameGuid(dId, port.districtId));
      });
      const nextFarmIds = s.selectedInlandAquaFarmIds.filter(fId => {
        const farm = s.inlandAquaFarms.find(f => sameGuid(f.id, fId));
        return !farm || districtIds.some(dId => sameGuid(dId, farm.districtId));
      });
      return {
        operatingDistrictIds: districtIds,
        selectedCoastalPortIds: nextPortIds,
        selectedInlandAquaFarmIds: nextFarmIds,
        supplyLocations: nextLocations,
      };
    }),

  toggleCoastalPort: (portId) =>
    set(s => {
      const exists = s.selectedCoastalPortIds.some(id => sameGuid(id, portId));
      return {
        selectedCoastalPortIds: exists
          ? s.selectedCoastalPortIds.filter(id => !sameGuid(id, portId))
          : [...s.selectedCoastalPortIds, portId],
      };
    }),

  toggleInlandAquaFarm: (farmId) =>
    set(s => {
      const exists = s.selectedInlandAquaFarmIds.some(id => sameGuid(id, farmId));
      return {
        selectedInlandAquaFarmIds: exists
          ? s.selectedInlandAquaFarmIds.filter(id => !sameGuid(id, farmId))
          : [...s.selectedInlandAquaFarmIds, farmId],
      };
    }),

  saveSupplyLocation: (entry, editIndex) =>
    set(s => {
      const list = [...s.supplyLocations];
      if (typeof editIndex === 'number' && editIndex >= 0 && editIndex < list.length) {
        list[editIndex] = entry;
      } else {
        list.push(entry);
      }
      return { supplyLocations: list };
    }),

  removeSupplyLocation: (index) =>
    set(s => ({
      supplyLocations: s.supplyLocations.filter((_, idx) => idx !== index),
    })),

  toggleCategory: (cat) =>
    set(s => {
      const isSelected = s.categoryIds.some(id => sameGuid(id, cat.id));
      const subIds = cat.subcategories.map(sub => sub.id);
      if (isSelected) {
        // Untick a category -> Clears it and all its varieties
        return {
          categoryIds: s.categoryIds.filter(id => !sameGuid(id, cat.id)),
          subcategoryIds: s.subcategoryIds.filter(id => !subIds.some(subId => sameGuid(subId, id))),
        };
      } else {
        // Tick a category -> Selects it and all its varieties
        const nextCats = [...s.categoryIds, cat.id];
        const nextSubs = [...s.subcategoryIds];
        subIds.forEach(subId => {
          if (!nextSubs.some(existing => sameGuid(existing, subId))) {
            nextSubs.push(subId);
          }
        });
        return {
          categoryIds: nextCats,
          subcategoryIds: nextSubs,
        };
      }
    }),

  toggleVariety: (subId, catId) =>
    set(s => {
      const isSubSelected = s.subcategoryIds.some(id => sameGuid(id, subId));
      const isCatSelected = s.categoryIds.some(id => sameGuid(id, catId));
      if (isSubSelected) {
        // Untick a variety -> Leaves the category selected, even with zero varieties
        return {
          subcategoryIds: s.subcategoryIds.filter(id => !sameGuid(id, subId)),
        };
      } else {
        // Tap a variety chip while its category is unselected -> Selects the variety, and the category with it
        return {
          categoryIds: isCatSelected ? s.categoryIds : [...s.categoryIds, catId],
          subcategoryIds: [...s.subcategoryIds, subId],
        };
      }
    }),

  applyStatusResponse: (statusData, profileData) =>
    set(s => {
      const normalizedRole =
        statusData.role && /^buyer$/i.test(String(statusData.role))
          ? 'Buyer'
          : statusData.role && /^seller$/i.test(String(statusData.role))
          ? 'Seller'
          : s.role || 'Seller';

      const normalizedAccountType =
        statusData.accountType && /^business|company$/i.test(String(statusData.accountType))
          ? 'Business'
          : statusData.accountType && /^individual$/i.test(String(statusData.accountType))
          ? 'Individual'
          : s.accountType || 'Individual';

      const isRejected =
        String(statusData.status || '').toLowerCase() === 'rejected' ||
        Boolean(statusData.rejectionReason);

      const resolvedStep = isRejected
        ? 7
        : typeof statusData.currentStep === 'number' && statusData.currentStep >= 1
        ? Math.min(Math.max(statusData.currentStep, 1), 7)
        : s.currentStep || 1;

      const branch = statusData.selectedBranch;
      const details = profileData || statusData.personalDetails || statusData;

      return {
        status: statusData.status || s.status,
        isLocked: Boolean(statusData.isLocked) || String(statusData.status || '').toLowerCase() === 'underreview',
        rejectionReason: statusData.rejectionReason || null,
        currentStep: resolvedStep,
        completedSteps: Array.isArray(statusData.completedSteps)
          ? statusData.completedSteps
          : s.completedSteps,
        role: normalizedRole,
        accountType: normalizedAccountType,
        branchId: branch?.id || s.branchId,
        branchName: branch?.name || s.branchName,
        branchCode: branch?.code || s.branchCode,
        branchCity: branch?.city || s.branchCity,
        branchStateId: branch?.stateId || s.branchStateId,
        branchStateName: branch?.stateName || s.branchStateName,
        name: details?.name || s.name,
        email: details?.email ?? s.email,
        address: details?.address || s.address,
        city: details?.city || s.city,
        stateId: details?.stateId || s.stateId,
        stateName: details?.stateName || details?.state || s.stateName,
        pincode: details?.pincode || s.pincode,
      };
    }),

  saveDraft: async (userKey) => {
    const draft = pickDraftFields(get());
    try {
      await AsyncStorage.setItem(DRAFT_KEY_BASE, JSON.stringify(draft));
      if (userKey) {
        await AsyncStorage.setItem(`${DRAFT_KEY_BASE}_${userKey}`, JSON.stringify(draft));
      }
    } catch (e) {
      console.warn('Failed to save business profile draft:', e);
    }
  },

  loadDraft: async (userKey) => {
    try {
      const raw =
        (userKey && (await AsyncStorage.getItem(`${DRAFT_KEY_BASE}_${userKey}`))) ||
        (await AsyncStorage.getItem(DRAFT_KEY_BASE));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<RegistrationWizardDraft>;
        set(s => ({
          ...s,
          ...parsed,
          role: parsed.role || s.role || 'Seller',
          accountType: parsed.accountType || s.accountType || 'Individual',
        }));
      }
    } catch (e) {
      console.warn('Failed to load business profile draft:', e);
    }
  },

  clearDraft: async (userKey) => {
    try {
      await AsyncStorage.removeItem(DRAFT_KEY_BASE);
      if (userKey) {
        await AsyncStorage.removeItem(`${DRAFT_KEY_BASE}_${userKey}`);
      }
    } catch (e) {
      console.warn('Failed to clear business profile draft:', e);
    }
  },

  resetWizard: () =>
    set({
      ...INITIAL_DRAFT,
      status: 'Registered',
      isLocked: false,
      rejectionReason: null,
    }),
}));

