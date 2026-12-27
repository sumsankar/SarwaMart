import { Platform } from 'react-native';
import { telemetry } from './telemetryService';

export const NETWORK_ERROR_MSG = "Couldn't reach SarwaMart. Check your connection and try again.";

export interface RoleMasterItem {
  id?: string;
  name: 'Seller' | 'Buyer' | string;
}

export interface StateMasterItem {
  id: string;
  name: string;
  code?: string;
}

export interface DistrictMasterItem {
  id: string;
  name: string;
  stateId: string;
  stateName?: string;
}

export interface SupplyLocationMasterItem {
  id: string;
  name: string;
  stateId: string;
  stateName?: string;
  districtId: string;
  districtName?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  pincode?: string;
  comments?: string | null;
}

export interface BranchMasterItem {
  id: string;
  name: string;
  code?: string;
  city?: string;
  stateId?: string;
  stateName?: string;
  address?: string;
  phone?: string;
}

export interface ProductTypeMasterItem {
  id: string;
  name: string;
  description?: string;
}

export interface SubcategoryMasterItem {
  id: string;
  name: string;
}

export interface CategoryMasterItem {
  id: string;
  name: string;
  productTypeId?: string;
  subcategories: SubcategoryMasterItem[];
}

export interface RegistrationStatusResponse {
  currentStep?: number;
  completedSteps?: number[];
  status?: 'Registered' | 'Rejected' | 'UnderReview' | 'Active' | string;
  role?: 'Seller' | 'Buyer' | string | null;
  accountType?: 'Individual' | 'Business' | string | null;
  selectedBranch?: {
    id: string;
    code?: string;
    name: string;
    city?: string;
    stateId?: string;
    stateName?: string;
  } | null;
  canSubmit?: boolean;
  isLocked?: boolean;
  rejectionReason?: string | null;
  [key: string]: any;
}

export interface NewCoastalPortPayload {
  name: string;
  districtId: string;
  city: string;
  pincode: string;
  comments: string | null;
}

export interface NewInlandAquaFarmPayload {
  name: string;
  districtId: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  pincode: string;
  comments: string | null;
}

export interface OperationsSavePayload {
  productTypeId: string;
  operatingStateIds: string[];
  operatingDistrictIds: string[];
  coastalPortIds: string[];
  inlandAquaFarmIds: string[];
  newCoastalPorts: NewCoastalPortPayload[];
  newInlandAquaFarms: NewInlandAquaFarmPayload[];
}

export interface ApiSaveResult<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export const sameGuid = (a?: string | null, b?: string | null): boolean => {
  if (!a || !b) return false;
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
};

export const isAquaProductType = (name?: string | null): boolean => {
  if (!name) return false;
  return /aqua|inland|farm/i.test(name);
};

export const getApiUrl = (endpoint: string, base: string): string => {
  let resolvedBase = (base || '').trim();
  if (resolvedBase.endsWith('/')) {
    resolvedBase = resolvedBase.slice(0, -1);
  }
  let cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  if (!cleanEndpoint.startsWith('/api/v1') && !cleanEndpoint.startsWith('/api/')) {
    cleanEndpoint = `/api/v1${cleanEndpoint}`;
  }
  if (Platform.OS === 'android') {
    if (resolvedBase.includes('localhost')) {
      resolvedBase = resolvedBase.replace('localhost', '10.0.2.2');
    } else if (resolvedBase.includes('127.0.0.1')) {
      resolvedBase = resolvedBase.replace('127.0.0.1', '10.0.2.2');
    }
  }
  return `${resolvedBase}${cleanEndpoint}`;
};

const buildHeaders = (token?: string | null): Record<string, string> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
  }
  return headers;
};

export const parseApiError = async (
  response: Response,
  fallback = 'Something went wrong. Please try again.'
): Promise<string> => {
  let resolved = fallback;
  try {
    const text = await response.text();
    if (text) {
      try {
        const json = JSON.parse(text);
        if (typeof json.detail === 'string' && json.detail.trim()) resolved = json.detail.trim();
        else if (typeof json.message === 'string' && json.message.trim()) resolved = json.message.trim();
        else if (typeof json.error === 'string' && json.error.trim()) resolved = json.error.trim();
        else if (json.errors && typeof json.errors === 'object') {
          const firstKey = Object.keys(json.errors)[0];
          if (firstKey) {
            const val = json.errors[firstKey];
            if (Array.isArray(val) && val.length > 0) resolved = String(val[0]);
            else if (typeof val === 'string') resolved = val;
          }
        } else if (typeof json.title === 'string' && json.title.trim()) {
          resolved = json.title.trim();
        }
      } catch {
        const trimmed = text.trim();
        if (trimmed.length > 0 && trimmed.length < 250) {
          resolved = trimmed;
        }
      }
    }
  } catch {
    // Ignore parse error
  }
  telemetry.trackApiError(response.url || 'api', response.status, resolved);
  return resolved;
};

const extractArray = (data: any): any[] => {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.data)) return data.data;
  if (data && Array.isArray(data.results)) return data.results;
  return [];
};

export const registrationService = {
  async fetchRoles(baseUrl: string, token?: string | null): Promise<RoleMasterItem[]> {
    const url = getApiUrl('/api/v1/metadata/roles', baseUrl);
    const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Unable to load roles.'));
    }
    const raw = extractArray(await res.json());
    const mapped = raw
      .map((item: any) => {
        if (typeof item === 'string') return { name: item };
        return {
          id: item.id || item.roleId,
          name: item.name || item.roleName || item.value || '',
        };
      })
      .filter((r: RoleMasterItem) => /^seller|buyer$/i.test(r.name));
    return mapped.length > 0
      ? mapped
      : [
          { id: 'seller', name: 'Seller' },
          { id: 'buyer', name: 'Buyer' },
        ];
  },

  async fetchStates(baseUrl: string, token?: string | null): Promise<StateMasterItem[]> {
    const url = getApiUrl('/api/v1/states?includeInactive=false', baseUrl);
    const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Unable to load states.'));
    }
    const raw = extractArray(await res.json());
    return raw
      .map((item: any) => ({
        id: String(item.id || item.stateId || ''),
        name: String(item.name || item.stateName || item.title || '').trim(),
        code: item.code || item.stateCode,
      }))
      .filter((s: StateMasterItem) => s.id && s.name);
  },

  async fetchBranches(baseUrl: string, token?: string | null): Promise<BranchMasterItem[]> {
    const url = getApiUrl('/api/v1/branches?page=1&pageSize=100', baseUrl);
    const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Unable to load operational branches. Please go back and try again.'));
    }
    const raw = extractArray(await res.json());
    return raw
      .map((b: any) => ({
        id: String(b.id || b.branchId || ''),
        name: String(b.name || b.branchName || '').trim(),
        code: b.code || b.branchCode,
        city: b.city || b.district || '',
        stateId: b.stateId ? String(b.stateId) : undefined,
        stateName: b.stateName || b.state || '',
        address: b.address || b.location || '',
        phone: b.phone || b.contactNumber || '',
      }))
      .filter((b: BranchMasterItem) => b.id && b.name);
  },

  async fetchProductTypes(baseUrl: string, token?: string | null): Promise<ProductTypeMasterItem[]> {
    const url = getApiUrl('/api/v1/product-types?includeInactive=false', baseUrl);
    const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Unable to load product types.'));
    }
    const raw = extractArray(await res.json());
    return raw
      .map((pt: any) => ({
        id: String(pt.id || pt.productTypeId || ''),
        name: String(pt.name || pt.productTypeName || pt.title || '').trim(),
        description: pt.description || pt.desc || '',
      }))
      .filter((pt: ProductTypeMasterItem) => pt.id && pt.name);
  },

  async fetchDistricts(
    baseUrl: string,
    token?: string | null,
    stateId?: string
  ): Promise<DistrictMasterItem[]> {
    const query = stateId ? `?stateId=${encodeURIComponent(stateId)}` : '';
    const url = getApiUrl(`/api/v1/districts${query}`, baseUrl);
    const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Unable to load districts.'));
    }
    const raw = extractArray(await res.json());
    return raw
      .map((d: any) => ({
        id: String(d.id || d.districtId || ''),
        name: String(d.name || d.districtName || '').trim(),
        stateId: String(d.stateId || stateId || ''),
        stateName: d.stateName || d.state || '',
      }))
      .filter((d: DistrictMasterItem) => d.id && d.name);
  },

  async fetchCoastalPorts(
    baseUrl: string,
    token?: string | null
  ): Promise<SupplyLocationMasterItem[]> {
    const url = getApiUrl('/api/v1/coastal-ports', baseUrl);
    const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Unable to load coastal ports.'));
    }
    const raw = extractArray(await res.json());
    return raw
      .filter((p: any) => p?.isActive !== false)
      .map((p: any) => ({
        id: String(p.id || p.coastalPortId || p.portId || ''),
        name: String(p.name || p.portName || '').trim(),
        stateId: String(p.stateId || ''),
        stateName: p.stateName || p.state || '',
        districtId: String(p.districtId || ''),
        districtName: p.districtName || p.district || '',
        city: p.city || '',
        pincode: p.pincode || '',
        comments: p.comments ?? null,
      }))
      .filter((p: SupplyLocationMasterItem) => p.id && p.name);
  },

  async fetchInlandAquaFarms(
    baseUrl: string,
    token?: string | null
  ): Promise<SupplyLocationMasterItem[]> {
    const url = getApiUrl('/api/v1/inland-aqua-farms', baseUrl);
    const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Unable to load inland aqua farms.'));
    }
    const raw = extractArray(await res.json());
    return raw
      .filter((f: any) => f?.isActive !== false)
      .map((f: any) => ({
        id: String(f.id || f.inlandAquaFarmId || f.farmId || ''),
        name: String(f.name || f.farmName || '').trim(),
        stateId: String(f.stateId || ''),
        stateName: f.stateName || f.state || '',
        districtId: String(f.districtId || ''),
        districtName: f.districtName || f.district || '',
        addressLine1: f.addressLine1 || '',
        addressLine2: f.addressLine2 || '',
        city: f.city || '',
        pincode: f.pincode || '',
        comments: f.comments ?? null,
      }))
      .filter((f: SupplyLocationMasterItem) => f.id && f.name);
  },

  async fetchCategories(
    baseUrl: string,
    token?: string | null,
    productTypeId?: string | null
  ): Promise<CategoryMasterItem[]> {
    const query = productTypeId ? `?productTypeId=${encodeURIComponent(productTypeId)}` : '';
    const url = getApiUrl(`/api/v1/categories${query}`, baseUrl);
    const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Unable to load product categories. Please go back and try again.'));
    }
    const raw = extractArray(await res.json());
    const mapped = raw
      .map((c: any) => {
        const rawSubs = c.subcategories || c.subCategories || c.subs || c.children || [];
        const subcategories: SubcategoryMasterItem[] = (Array.isArray(rawSubs) ? rawSubs : [])
          .map((s: any) => ({
            id: String(typeof s === 'string' ? s : s.id || s.subcategoryId || ''),
            name: String(typeof s === 'string' ? s : s.name || s.subcategoryName || s.title || '').trim(),
          }))
          .filter((s: SubcategoryMasterItem) => s.id && s.name);

        return {
          id: String(c.id || c.categoryId || ''),
          name: String(c.name || c.categoryName || '').trim(),
          productTypeId: c.productTypeId ? String(c.productTypeId) : undefined,
          subcategories,
        };
      })
      .filter((c: CategoryMasterItem) => c.id && c.name);

    if (productTypeId) {
      const hasProductTypeIds = mapped.some(c => Boolean(c.productTypeId));
      if (hasProductTypeIds) {
        return mapped.filter(c => !c.productTypeId || sameGuid(c.productTypeId, productTypeId));
      }
    }
    return mapped;
  },

  async fetchRegistrationStatus(
    baseUrl: string,
    token?: string | null
  ): Promise<RegistrationStatusResponse | null> {
    if (!token) return null;
    const url = getApiUrl('/api/v1/registration/status', baseUrl);
    const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
    if (!res.ok) return null;
    return await res.json();
  },

  async fetchRegistrationProfile(
    baseUrl: string,
    token?: string | null
  ): Promise<any | null> {
    if (!token) return null;
    try {
      const url = getApiUrl('/api/v1/registration/profile', baseUrl);
      const res = await fetch(url, { method: 'GET', headers: buildHeaders(token) });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  async saveRole(
    baseUrl: string,
    token: string | null | undefined,
    role: 'Seller' | 'Buyer'
  ): Promise<ApiSaveResult> {
    try {
      const url = getApiUrl('/api/v1/registration/role', baseUrl);
      const res = await fetch(url, {
        method: 'PUT',
        headers: buildHeaders(token),
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: true, status: res.status, data };
      }
      const error = await parseApiError(res);
      return { ok: false, status: res.status, error };
    } catch {
      return { ok: false, status: 0, error: NETWORK_ERROR_MSG };
    }
  },

  async saveAccountType(
    baseUrl: string,
    token: string | null | undefined,
    accountType: 'Individual' | 'Business'
  ): Promise<ApiSaveResult> {
    try {
      const url = getApiUrl('/api/v1/registration/account-type', baseUrl);
      const res = await fetch(url, {
        method: 'PUT',
        headers: buildHeaders(token),
        body: JSON.stringify({ accountType }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: true, status: res.status, data };
      }
      const error = await parseApiError(res);
      return { ok: false, status: res.status, error };
    } catch {
      return { ok: false, status: 0, error: NETWORK_ERROR_MSG };
    }
  },

  async savePersonalDetails(
    baseUrl: string,
    token: string | null | undefined,
    payload: {
      name: string;
      email: string | null;
      stateId: string;
      city: string;
      pincode: string;
      address: string;
    }
  ): Promise<ApiSaveResult> {
    try {
      const url = getApiUrl('/api/v1/registration/personal-details', baseUrl);
      const body = {
        name: payload.name,
        email: payload.email && payload.email.trim().length > 0 ? payload.email.trim() : null,
        stateId: payload.stateId,
        city: payload.city,
        pincode: payload.pincode,
        address: payload.address,
      };
      const res = await fetch(url, {
        method: 'PUT',
        headers: buildHeaders(token),
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: true, status: res.status, data };
      }
      const error = await parseApiError(res);
      return { ok: false, status: res.status, error };
    } catch {
      return { ok: false, status: 0, error: NETWORK_ERROR_MSG };
    }
  },

  async saveBranch(
    baseUrl: string,
    token: string | null | undefined,
    branchId: string
  ): Promise<ApiSaveResult> {
    try {
      const url = getApiUrl('/api/v1/registration/branch', baseUrl);
      const res = await fetch(url, {
        method: 'PUT',
        headers: buildHeaders(token),
        body: JSON.stringify({ branchId }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: true, status: res.status, data };
      }
      const error = await parseApiError(res);
      return { ok: false, status: res.status, error };
    } catch {
      return { ok: false, status: 0, error: NETWORK_ERROR_MSG };
    }
  },

  async saveOperations(
    baseUrl: string,
    token: string | null | undefined,
    payload: OperationsSavePayload
  ): Promise<ApiSaveResult> {
    try {
      const url = getApiUrl('/api/v1/registration/operations', baseUrl);
      const res = await fetch(url, {
        method: 'PUT',
        headers: buildHeaders(token),
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: true, status: res.status, data };
      }
      const error = await parseApiError(res);
      return { ok: false, status: res.status, error };
    } catch {
      return { ok: false, status: 0, error: NETWORK_ERROR_MSG };
    }
  },

  async saveProducts(
    baseUrl: string,
    token: string | null | undefined,
    payload: { categoryIds: string[]; subcategoryIds: string[] }
  ): Promise<ApiSaveResult> {
    try {
      const url = getApiUrl('/api/v1/registration/products', baseUrl);
      const body = {
        categoryIds: Array.from(new Set(payload.categoryIds)),
        subcategoryIds: Array.from(new Set(payload.subcategoryIds)),
      };
      const res = await fetch(url, {
        method: 'PUT',
        headers: buildHeaders(token),
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: true, status: res.status, data };
      }
      const error = await parseApiError(res);
      return { ok: false, status: res.status, error };
    } catch {
      return { ok: false, status: 0, error: NETWORK_ERROR_MSG };
    }
  },

  async submitRegistration(
    baseUrl: string,
    token: string | null | undefined
  ): Promise<ApiSaveResult> {
    try {
      const url = getApiUrl('/api/v1/registration/submit', baseUrl);
      const res = await fetch(url, {
        method: 'POST',
        headers: buildHeaders(token),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: true, status: res.status, data };
      }
      const error = await parseApiError(res);
      return { ok: false, status: res.status, error };
    } catch {
      return { ok: false, status: 0, error: NETWORK_ERROR_MSG };
    }
  },
};

