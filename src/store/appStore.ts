import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { notificationService } from '../services/notificationService';

type Role = 'seller' | 'buyer';

export interface UserProfile {
  id?: string;
  fullName?: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  phone?: string;
  mobile?: string;
  email?: string;
  companyName?: string;
  businessName?: string;
  role?: string;
  tradeRole?: string;
  userRole?: string;
  accountType?: string;
  type?: string;
  productTypeId?: string;
  productTypeName?: string;
  branchId?: string;
  branchName?: string;
  branchPhone?: string;
  branchAddress?: string;
  region?: string;
  stateId?: string | number;
  stateName?: string;
  districtId?: string | number;
  districtName?: string;
  city?: string;
  pincode?: string;
  address?: string;
  coastalPorts?: any[];
  inlandAquaFarms?: any[];
  operatingStates?: any[];
  operatingDistricts?: any[];
  paymentAgreementType?: string;
  categories?: any[];
  subcategories?: any[];
  kycStatus?: string;
  gstNumber?: string;
  panNumber?: string;
  aadhaarNumber?: string;
  documents?: any[];
  bankDetails?: {
    accountHolderName?: string;
    accountNumber?: string;
    ifscCode?: string;
    bankName?: string;
    branchName?: string;
    upiId?: string;
  };
  dealsCount?: number | string;
  totalDeals?: number | string;
  deals?: number | string;
  completedDeals?: number | string;
  rating?: number | string;
  userRating?: number | string;
  createdAt?: string;
  createdDate?: string;
  memberSince?: string;
  joiningDate?: string;
  registeredOn?: string;
  listingsCount?: number | string;
  requestsCount?: number | string;
  [key: string]: any;
}

interface AppState {
  role: Role;
  isLoggedIn: boolean;
  token: string | null;
  registeredPhone: string;
  registrationStatus: string | null;
  user: UserProfile | null;
  unreadNotificationCount: number;
  dueDownpaymentsCount: number;
  selectedItem: any;
  selectedRequest: any;
  toast: { msg: string; visible: boolean; type: 'success' | 'error' | 'info' };
  apiBaseUrl: string;
  setRole: (role: Role) => void;
  setLoggedIn: (val: boolean) => void;
  setToken: (token: string | null) => void;
  setRegisteredPhone: (phone: string) => void;
  setRegistrationStatus: (status: string | null) => void;
  setUser: (user: UserProfile | null) => void;
  setUnreadNotificationCount: (count: number) => void;
  setDueDownpaymentsCount: (count: number) => void;
  refreshUnreadCount: () => Promise<void>;
  refreshDueDownpaymentsCount: () => Promise<void>;
  fetchUserProfile: (tokenOverride?: string) => Promise<UserProfile | null>;
  loadToken: () => Promise<void>;
  setSelectedItem: (item: any) => void;
  setSelectedRequest: (req: any) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  hideToast: () => void;
  setApiBaseUrl: (url: string) => void;
  loadApiBaseUrl: () => Promise<void>;
  logout: () => Promise<void>;
}

const DEFAULT_API_BASE = 'https://sarwamart-api-g3bhexcsggetc4eu.canadacentral-01.azurewebsites.net/';

const getApiUrl = (endpoint: string, base: string) => {
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  let resolvedBase = cleanBase;
  if (Platform.OS === 'android') {
    if (resolvedBase.includes('localhost')) {
      resolvedBase = resolvedBase.replace('localhost', '10.0.2.2');
    } else if (resolvedBase.includes('127.0.0.1')) {
      resolvedBase = resolvedBase.replace('127.0.0.1', '10.0.2.2');
    }
  }
  return `${resolvedBase}${cleanEndpoint}`;
};

function normalizeUserProfile(raw: any): UserProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const bp = raw.businessProfile || raw.profile || {};
  return {
    ...raw,
    productTypeId: raw.productTypeId || bp.productTypeId || raw.productType?.id,
    productTypeName: raw.productTypeName || bp.productTypeName || raw.productType?.name,
    branchId: raw.branchId || bp.branchId || raw.branch?.id,
    branchName: raw.branchName || bp.branchName || raw.branch?.name,
    branchPhone: raw.branchPhone || bp.branchPhone || raw.branch?.phone || raw.branch?.contactPhone,
    branchAddress: raw.branchAddress || bp.branchAddress || raw.branch?.address,
    coastalPorts: raw.coastalPorts || bp.coastalPorts || raw.ports || [],
    inlandAquaFarms: raw.inlandAquaFarms || bp.inlandAquaFarms || raw.aquaFarms || raw.farms || [],
    operatingStates: raw.operatingStates || bp.operatingStates || raw.states || [],
    operatingDistricts: raw.operatingDistricts || bp.operatingDistricts || raw.districts || [],
    paymentAgreementType: raw.paymentAgreementType || bp.paymentAgreementType || raw.paymentAgreement || 'Downpayment15',
    categories: raw.categories || bp.categories || raw.selectedCategories || [],
    subcategories: raw.subcategories || raw.subCategories || bp.subcategories || bp.subCategories || [],
    kycStatus: raw.kycStatus || bp.kycStatus || raw.verificationStatus || 'Verified',
    gstNumber: raw.gstNumber || raw.gstin || bp.gstNumber || bp.gstin,
    panNumber: raw.panNumber || raw.pan || bp.panNumber || bp.pan,
    aadhaarNumber: raw.aadhaarNumber || raw.aadhaar || bp.aadhaarNumber,
    documents: raw.documents || bp.documents || raw.kycDocuments || [],
    bankDetails: raw.bankDetails || bp.bankDetails || raw.bankAccount || {
      accountHolderName: raw.accountHolderName || bp.accountHolderName,
      accountNumber: raw.accountNumber || bp.accountNumber,
      ifscCode: raw.ifscCode || bp.ifscCode,
      bankName: raw.bankName || bp.bankName,
      branchName: raw.bankBranchName || bp.bankBranchName,
      upiId: raw.upiId || bp.upiId,
    },
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  role: 'seller',
  isLoggedIn: false,
  token: null,
  registeredPhone: '',
  registrationStatus: null,
  user: null,
  unreadNotificationCount: 0,
  dueDownpaymentsCount: 0,
  selectedItem: null,
  selectedRequest: null,
  toast: { msg: '', visible: false, type: 'success' },
  apiBaseUrl: DEFAULT_API_BASE,

  setRole: (role) => {
    set({ role });
    AsyncStorage.setItem('sm_role', role);
  },

  setLoggedIn: (val) => {
    set({ isLoggedIn: val });
    AsyncStorage.setItem('sm_logged_in', val ? '1' : '0');
  },

  setToken: (token) => {
    set({ token });
    if (token) {
      AsyncStorage.setItem('sm_auth_token', token);
      AsyncStorage.setItem('sm_access_token', token);
    } else {
      AsyncStorage.removeItem('sm_auth_token');
      AsyncStorage.removeItem('sm_access_token');
    }
  },

  setRegisteredPhone: (phone) => {
    const cleanPhone = (phone || '').trim();
    set({ registeredPhone: cleanPhone });
    if (cleanPhone) {
      AsyncStorage.setItem('sm_registered_phone', cleanPhone);
    } else {
      AsyncStorage.removeItem('sm_registered_phone');
    }
  },

  setRegistrationStatus: (status) => {
    set({ registrationStatus: status });
    if (status) {
      AsyncStorage.setItem('sm_registration_status', status);
    } else {
      AsyncStorage.removeItem('sm_registration_status');
    }
  },

  setUser: (rawUser) => {
    const user = normalizeUserProfile(rawUser);
    const userPhone = user?.phoneNumber || user?.phone || user?.mobile;
    if (userPhone) {
      set({ user, registeredPhone: String(userPhone) });
      AsyncStorage.setItem('sm_registered_phone', String(userPhone));
    } else {
      set({ user });
    }
    if (user) {
      AsyncStorage.setItem('sm_user_profile', JSON.stringify(user));
    } else {
      AsyncStorage.removeItem('sm_user_profile');
    }
  },

  setUnreadNotificationCount: (count) => {
    set({ unreadNotificationCount: Math.max(0, count) });
  },

  setDueDownpaymentsCount: (count) => {
    set({ dueDownpaymentsCount: Math.max(0, count) });
  },

  refreshDueDownpaymentsCount: async () => {
    const state = get();
    const activeToken =
      state.token ||
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
    if (!activeToken) return;

    try {
      const url = getApiUrl('/api/v1/deals/downpayments/mine', state.apiBaseUrl);
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${activeToken}`,
          'Content-Type': 'application/json',
        },
      });
      if (res.ok) {
        const raw = await res.json();
        const unwrapped = raw?.value ?? raw;
        const list = Array.isArray(unwrapped)
          ? unwrapped
          : Array.isArray(unwrapped?.items)
          ? unwrapped.items
          : Array.isArray(unwrapped?.data)
          ? unwrapped.data
          : [];
        const dueCount = list.filter((d: any) => {
          const st = String(d.downpaymentStatus || d.status || '').toLowerCase();
          return st === 'pending' || st === 'claimed';
        }).length;
        set({ dueDownpaymentsCount: dueCount });
      }
    } catch {
      // ignore background badge refresh errors
    }
  },

  refreshUnreadCount: async () => {
    const state = get();
    const activeToken =
      state.token ||
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
    if (!activeToken) return;

    try {
      const url = getApiUrl('/api/v1/notifications?unreadOnly=true&page=1&pageSize=30', state.apiBaseUrl);
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${activeToken}`,
          'Content-Type': 'application/json',
        },
      });
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.data)
          ? data.data
          : [];
        const total = Number(data?.unreadCount ?? data?.totalCount ?? items.length);
        set({ unreadNotificationCount: isNaN(total) ? items.length : total });
      }
    } catch (e) {
      // ignore background badge refresh errors
    }
  },

  fetchUserProfile: async (tokenOverride?: string) => {
    const state = get();
    const activeToken =
      tokenOverride ||
      state.token ||
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
    if (!activeToken) return null;

    try {
      const url = getApiUrl('/api/v1/auth/me', state.apiBaseUrl);
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${activeToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (res.ok) {
        const meData = await res.json();
        const normalized = normalizeUserProfile(meData);
        state.setUser(normalized);

        const userRoleStr = (
          meData.role ||
          meData.tradeRole ||
          meData.userRole ||
          meData.type ||
          ''
        ).toLowerCase();
        if (userRoleStr.includes('buyer') || userRoleStr.includes('trader')) {
          state.setRole('buyer');
        } else if (userRoleStr.includes('seller') || userRoleStr.includes('farmer')) {
          state.setRole('seller');
        }

        state.refreshUnreadCount();
        return normalized;
      }
    } catch (err) {
      console.warn('Error fetching /api/v1/auth/me in store:', err);
    }
    return null;
  },

  loadToken: async () => {
    const savedToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
    const savedProfile = await AsyncStorage.getItem('sm_user_profile');
    const savedPhone = await AsyncStorage.getItem('sm_registered_phone');
    let userObj: UserProfile | null = null;
    if (savedProfile) {
      try {
        userObj = normalizeUserProfile(JSON.parse(savedProfile));
      } catch (e) {}
    }
    const resolvedPhone =
      savedPhone || userObj?.phoneNumber || userObj?.phone || userObj?.mobile || '';
    if (savedToken) {
      set({ token: savedToken, user: userObj, registeredPhone: resolvedPhone });
      get().fetchUserProfile(savedToken);
    } else if (userObj || resolvedPhone) {
      set({ user: userObj, registeredPhone: resolvedPhone });
    }
  },

  setSelectedItem: (item) => set({ selectedItem: item }),
  setSelectedRequest: (req) => set({ selectedRequest: req }),

  showToast: (msg, type = 'success') => {
    set({ toast: { msg, visible: true, type } });
    setTimeout(() => set(s => ({ toast: { ...s.toast, visible: false } })), 2500);
  },

  hideToast: () => set(s => ({ toast: { ...s.toast, visible: false } })),

  setApiBaseUrl: (url) => {
    set({ apiBaseUrl: url });
    AsyncStorage.setItem('sm_api_base', url);
  },

  loadApiBaseUrl: async () => {
    const saved = await AsyncStorage.getItem('sm_api_base');
    if (saved) {
      if (
        saved === 'https://localhost:7096' ||
        saved === 'https://10.0.2.2:7096' ||
        saved.includes('7096') ||
        saved.includes('5157') ||
        saved.includes('localhost') ||
        saved.includes('10.0.2.2')
      ) {
        set({ apiBaseUrl: DEFAULT_API_BASE });
        await AsyncStorage.setItem('sm_api_base', DEFAULT_API_BASE);
      } else {
        set({ apiBaseUrl: saved });
      }
    } else {
      set({ apiBaseUrl: DEFAULT_API_BASE });
    }
  },

  logout: async () => {
    const currentToken = get().token;
    const currentBaseUrl = get().apiBaseUrl;
    if (currentToken) {
      await notificationService.unregisterDeviceToken(currentToken, currentBaseUrl);
    }
    await AsyncStorage.removeItem('sm_role');
    await AsyncStorage.removeItem('sm_logged_in');
    await AsyncStorage.removeItem('sm_auth_token');
    await AsyncStorage.removeItem('sm_access_token');
    await AsyncStorage.removeItem('sm_refresh_token');
    await AsyncStorage.removeItem('sm_user_profile');
    await AsyncStorage.removeItem('sm_registered_phone');
    set({
      isLoggedIn: false,
      role: 'seller',
      token: null,
      registeredPhone: '',
      user: null,
      unreadNotificationCount: 0,
    });
  },
}));
