import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { AndroidImportance, TriggerType } from '@notifee/react-native';
import {
  ANDROID_CHANNEL_URGENT,
  ANDROID_NOTIFICATION_LARGE_ICON,
  ANDROID_NOTIFICATION_SMALL_ICON,
  ensureNotificationChannels,
} from './notificationService';
import { parseApiError, isAquaProductType, sameGuid } from './registrationService';
import {
  extractEntityId,
  fetchSellerCategoriesWithSubcategories,
  getApiUrl,
  SellerCategoryItem,
  SellerSubcategoryItem,
} from './sellerService';

async function getAuthHeaders(token?: string | null, isMultipart = false): Promise<Record<string, string>> {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token')) ||
      (await AsyncStorage.getItem('sm_token'));
  }
  const headers: Record<string, string> = {};
  if (!isMultipart) {
    headers['Content-Type'] = 'application/json';
  }
  if (activeToken) {
    headers['Authorization'] = `Bearer ${activeToken}`;
  }
  return headers;
}

// ============================================================================
// §1 Buyer Product-Type, Operating Footprint & Payment Agreement Helpers
// ============================================================================

export interface BuyerOperatingState {
  id: string;
  name: string;
  code?: string;
}

export interface BuyerOperatingDistrict {
  id: string;
  name: string;
  stateId: string;
  stateName?: string;
}

export function isBuyerAqua(user: any): boolean {
  const ptName =
    user?.productTypeName ||
    user?.productType?.name ||
    user?.businessProfile?.productTypeName ||
    '';
  return isAquaProductType(String(ptName));
}

export function getBuyerProductTypeLabel(user: any): 'Aqua Food' | 'Sea Food' {
  return isBuyerAqua(user) ? 'Aqua Food' : 'Sea Food';
}

export function getBuyerPaymentAgreementLabel(user: any): string {
  const raw =
    user?.paymentAgreementType ||
    user?.paymentAgreement ||
    user?.businessProfile?.paymentAgreementType ||
    '';
  if (/30/.test(String(raw))) return 'Downpayment 30%';
  return 'Downpayment 15%';
}

export function getBuyerDownpaymentPercent(user: any): 15 | 30 {
  const raw =
    user?.paymentAgreementType ||
    user?.paymentAgreement ||
    user?.businessProfile?.paymentAgreementType ||
    '';
  return /30/.test(String(raw)) ? 30 : 15;
}

export function getBuyerOperatingStates(user: any): BuyerOperatingState[] {
  if (!user) return [];
  const raw =
    user.operatingStates ||
    user.businessProfile?.operatingStates ||
    user.states ||
    [];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s: any, idx: number) => {
      if (typeof s === 'string') {
        return { id: s, name: s };
      }
      const id = String(s.id || s.stateId || `st_${idx}`);
      const name = String(s.name || s.stateName || '').trim();
      return { id, name, code: s.code };
    })
    .filter(s => s.id.length > 0 && s.name.length > 0);
}

export function getBuyerOperatingDistricts(user: any, filterStateIds?: string[]): BuyerOperatingDistrict[] {
  if (!user) return [];
  const raw =
    user.operatingDistricts ||
    user.businessProfile?.operatingDistricts ||
    user.districts ||
    [];
  if (!Array.isArray(raw)) return [];

  const states = getBuyerOperatingStates(user);
  const list: BuyerOperatingDistrict[] = raw
    .map((d: any, idx: number) => {
      if (typeof d === 'string') {
        return {
          id: d,
          name: d,
          stateId: states[0]?.id || '',
          stateName: states[0]?.name,
        };
      }
      const id = String(d.id || d.districtId || `dt_${idx}`);
      const name = String(d.name || d.districtName || '').trim();
      const stateId = String(d.stateId || states[0]?.id || '');
      const matchedState = states.find(s => sameGuid(s.id, stateId));
      return {
        id,
        name,
        stateId,
        stateName: d.stateName || matchedState?.name || undefined,
      };
    })
    .filter(d => d.id.length > 0 && d.name.length > 0);

  if (filterStateIds && filterStateIds.length > 0) {
    return list.filter(
      d => !d.stateId || filterStateIds.some(stId => sameGuid(stId, d.stateId))
    );
  }
  return list;
}

export async function fetchBuyerFootprintWithFallback(
  token: string | null,
  apiBaseUrl: string,
  user: any
): Promise<{ states: BuyerOperatingState[]; districts: BuyerOperatingDistrict[] }> {
  let states = getBuyerOperatingStates(user);
  let districts = getBuyerOperatingDistricts(user);

  if (states.length > 0 && districts.length > 0) {
    return { states, districts };
  }

  const headers = await getAuthHeaders(token);

  // 1. Check /api/v1/auth/me
  try {
    const meRes = await fetch(getApiUrl('/api/v1/auth/me', apiBaseUrl), { headers });
    if (meRes.ok) {
      const meRaw = await meRes.json();
      const meData = meRaw?.value ?? meRaw?.data ?? meRaw;
      const s = getBuyerOperatingStates(meData);
      const d = getBuyerOperatingDistricts(meData);
      if (s.length > 0) states = s;
      if (d.length > 0) districts = d;
      if (states.length > 0 && districts.length > 0) {
        return { states, districts };
      }
    }
  } catch {
    // continue
  }

  // 2. Fallback to master /api/v1/states and /api/v1/districts if buyer has legacy unrestricted footprint (§1)
  if (states.length === 0) {
    try {
      const stRes = await fetch(getApiUrl('/api/v1/states', apiBaseUrl), { headers });
      if (stRes.ok) {
        const stData = await stRes.json();
        const arr = Array.isArray(stData) ? stData : stData?.items || stData?.value || stData?.data || [];
        states = arr
          .map((s: any, idx: number) => ({
            id: String(s.id || s.stateId || `st_${idx}`),
            name: String(s.name || s.stateName || '').trim(),
            code: s.code,
          }))
          .filter((s: BuyerOperatingState) => s.name.length > 0);
      }
    } catch {
      // ignore
    }
  }

  if (districts.length === 0) {
    try {
      const dtRes = await fetch(getApiUrl('/api/v1/districts', apiBaseUrl), { headers });
      if (dtRes.ok) {
        const dtData = await dtRes.json();
        const arr = Array.isArray(dtData) ? dtData : dtData?.items || dtData?.value || dtData?.data || [];
        districts = arr
          .map((d: any, idx: number) => {
            const stateId = String(d.stateId || '');
            const matchedState = states.find(s => sameGuid(s.id, stateId));
            return {
              id: String(d.id || d.districtId || `dt_${idx}`),
              name: String(d.name || d.districtName || '').trim(),
              stateId,
              stateName: d.stateName || matchedState?.name,
            };
          })
          .filter((d: BuyerOperatingDistrict) => d.name.length > 0);
      }
    } catch {
      // ignore
    }
  }

  return { states, districts };
}

export async function fetchBuyerCategoriesWithSubcategories(
  token: string | null,
  apiBaseUrl: string,
  user: any
): Promise<SellerCategoryItem[]> {
  return fetchSellerCategoriesWithSubcategories(token, apiBaseUrl, user);
}

// ============================================================================
// §4 F1: Buyer Dashboard APIs
// ============================================================================

export type BuyerDashboardMetricKey =
  | 'active-bids'
  | 'open-requests'
  | 'downpayments-due'
  | 'outstanding-invoices'
  | string;

export interface BuyerDashboardFilterParams {
  from?: string;
  to?: string;
  categoryId?: string;
  page?: number;
  pageSize?: number;
}

function toDateOnlyParam(value?: string): string | undefined {
  if (!value) return undefined;
  const trimmed = String(value).trim();
  if (!trimmed) return undefined;
  return trimmed.includes('T') ? trimmed.split('T')[0] : trimmed;
}

export async function getBuyerDashboardOverview(
  token: string | null,
  apiBaseUrl: string,
  params: BuyerDashboardFilterParams = {}
) {
  const headers = await getAuthHeaders(token);
  const query: string[] = [];
  const fromDate = toDateOnlyParam(params.from);
  const toDate = toDateOnlyParam(params.to);
  if (fromDate) query.push(`from=${encodeURIComponent(fromDate)}`);
  if (toDate) query.push(`to=${encodeURIComponent(toDate)}`);
  if (params.categoryId) query.push(`categoryId=${encodeURIComponent(params.categoryId)}`);
  const qs = query.length > 0 ? `?${query.join('&')}` : '';

  const url = getApiUrl(`/api/v1/buyer/dashboard/overview${qs}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load buyer dashboard (${res.status})`));
  }
  const data = await res.json();
  return data?.value ?? data;
}

export async function getBuyerDashboardUrgentActions(
  token: string | null,
  apiBaseUrl: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/buyer/dashboard/urgent-actions', apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) return { downpaymentCountdowns: [], pendingCounterOffers: [], newProposals: [] };
  const data = await res.json();
  return data?.value ?? data;
}

export async function getBuyerDashboardPipeline(
  token: string | null,
  apiBaseUrl: string,
  params: BuyerDashboardFilterParams = {}
) {
  const headers = await getAuthHeaders(token);
  const query: string[] = [];
  if (params.from) query.push(`from=${encodeURIComponent(params.from)}`);
  if (params.to) query.push(`to=${encodeURIComponent(params.to)}`);
  if (params.categoryId) query.push(`categoryId=${encodeURIComponent(params.categoryId)}`);
  const qs = query.length > 0 ? `?${query.join('&')}` : '';

  const url = getApiUrl(`/api/v1/buyer/dashboard/pipeline${qs}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.value ?? data;
}

export async function getBuyerDashboardDrilldown(
  token: string | null,
  apiBaseUrl: string,
  metric: BuyerDashboardMetricKey,
  params: BuyerDashboardFilterParams = {}
) {
  const headers = await getAuthHeaders(token);
  const query: string[] = [];
  const fromDate = toDateOnlyParam(params.from);
  const toDate = toDateOnlyParam(params.to);
  if (fromDate) query.push(`from=${encodeURIComponent(fromDate)}`);
  if (toDate) query.push(`to=${encodeURIComponent(toDate)}`);
  if (params.categoryId) query.push(`categoryId=${encodeURIComponent(params.categoryId)}`);
  query.push(`page=${params.page ?? 1}`);
  query.push(`pageSize=${params.pageSize ?? 20}`);
  const qs = `?${query.join('&')}`;

  const url = getApiUrl(`/api/v1/buyer/dashboard/drilldown/${metric}${qs}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load drilldown (${res.status})`));
  }
  const data = await res.json();
  return data?.value ?? data;
}

// ============================================================================
// §5 & §6 F2 / F3: Market Feed & Buyer Listing Detail APIs
// ============================================================================

export interface MarketListingsQuery {
  page?: number;
  pageSize?: number;
  categoryId?: string;
  subcategoryId?: string;
  search?: string;
  freshness?: string;
  grade?: string;
  minPrice?: number | string;
  maxPrice?: number | string;
}

/**
 * Per BUYER_JOURNEY_SPEC.md §5:
 * GET /api/v1/listings?page=&pageSize=20&categoryId=&subcategoryId=&search=&freshness=&grade=&minPrice=&maxPrice=
 * Never send productTypeId or status.
 */
export async function getMarketListings(
  token: string | null,
  apiBaseUrl: string,
  params: MarketListingsQuery = {}
) {
  const headers = await getAuthHeaders(token);
  const q: string[] = [];
  q.push(`page=${params.page ?? 1}`);
  q.push(`pageSize=${params.pageSize ?? 20}`);
  if (params.categoryId) q.push(`categoryId=${encodeURIComponent(params.categoryId)}`);
  if (params.subcategoryId) q.push(`subcategoryId=${encodeURIComponent(params.subcategoryId)}`);
  if (params.search && params.search.trim()) q.push(`search=${encodeURIComponent(params.search.trim())}`);
  if (params.freshness) q.push(`freshness=${encodeURIComponent(params.freshness)}`);
  if (params.grade) q.push(`grade=${encodeURIComponent(params.grade)}`);
  if (params.minPrice !== undefined && params.minPrice !== '' && Number(params.minPrice) > 0) {
    q.push(`minPrice=${encodeURIComponent(String(params.minPrice))}`);
  }
  if (params.maxPrice !== undefined && params.maxPrice !== '' && Number(params.maxPrice) > 0) {
    q.push(`maxPrice=${encodeURIComponent(String(params.maxPrice))}`);
  }

  const url = getApiUrl(`/api/v1/listings?${q.join('&')}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load market listings (${res.status})`));
  }
  const data = await res.json();
  return data?.value ?? data;
}

export interface BuyerListingDetailResult {
  isForbiddenProductType?: boolean;
  forbiddenMessage?: string;
  listing?: any;
}

export async function getBuyerListingDetail(
  token: string | null,
  apiBaseUrl: string,
  listingId: string
): Promise<BuyerListingDetailResult> {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/listings/${encodeURIComponent(listingId)}`, apiBaseUrl);
  const res = await fetch(url, { headers });

  if (res.status === 403) {
    const msg = await parseApiError(
      res,
      'You are not allowed to bid on or buy a listing of a different product type.'
    );
    return {
      isForbiddenProductType: true,
      forbiddenMessage: msg,
    };
  }

  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load listing (${res.status})`));
  }

  const raw = await res.json();
  const listing =
    raw?.value && typeof raw.value === 'object' && !Array.isArray(raw.value)
      ? raw.value
      : raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? raw.data
      : raw;

  return { listing };
}

// ============================================================================
// §6.1, §6.2 & §7: Buyer Bids & Direct Purchases APIs
// ============================================================================

export interface CreateBuyerBidPayload {
  listingId: string;
  pricePerUnit: number;
  quantityRequested: number;
  note?: string;
}

export interface UpdateBuyerBidPayload {
  pricePerUnit: number;
  quantityRequested: number;
  note?: string;
}

export async function placeBuyerBid(
  token: string | null,
  apiBaseUrl: string,
  payload: CreateBuyerBidPayload
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/bids', apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      listingId: String(payload.listingId),
      pricePerUnit: Number(payload.pricePerUnit),
      quantityRequested: Number(payload.quantityRequested),
      note: payload.note?.trim() || null,
    }),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to place bid (${res.status})`));
  }
  const text = await res.text().catch(() => '');
  if (text && text.trim()) {
    try {
      const parsed = JSON.parse(text);
      const id = extractEntityId(parsed);
      return { ...(typeof parsed === 'object' ? parsed : {}), id };
    } catch {
      return { id: text.trim().replace(/^"|"$/g, '') };
    }
  }
  return { success: true };
}

export async function updateBuyerBid(
  token: string | null,
  apiBaseUrl: string,
  bidId: string,
  payload: UpdateBuyerBidPayload
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/bids/${encodeURIComponent(bidId)}`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      pricePerUnit: Number(payload.pricePerUnit),
      quantityRequested: Number(payload.quantityRequested),
      note: payload.note?.trim() || null,
    }),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to update bid (${res.status})`));
  }
  const text = await res.text().catch(() => '');
  if (text && text.trim()) {
    try {
      return JSON.parse(text);
    } catch {
      return { id: bidId, success: true };
    }
  }
  return { id: bidId, success: true };
}

export async function cancelBuyerBid(
  token: string | null,
  apiBaseUrl: string,
  bidId: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/bids/${encodeURIComponent(bidId)}`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to cancel bid (${res.status})`));
  }
  return { id: bidId, status: 'Declined', success: true };
}

export async function getMyBuyerBids(
  token: string | null,
  apiBaseUrl: string,
  params: { page?: number; pageSize?: number; status?: string; listingId?: string } = {}
) {
  const headers = await getAuthHeaders(token);
  const q: string[] = [];
  q.push(`page=${params.page ?? 1}`);
  q.push(`pageSize=${params.pageSize ?? 50}`);
  if (params.status) q.push(`status=${encodeURIComponent(params.status)}`);
  if (params.listingId) q.push(`listingId=${encodeURIComponent(params.listingId)}`);

  const url = getApiUrl(`/api/v1/bids/mine?${q.join('&')}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load your bids (${res.status})`));
  }
  const data = await res.json();
  return data?.value ?? data;
}

export interface DirectPurchaseResponse {
  dealId?: string;
  quantityFinal?: number;
  pricePerUnit?: number;
  subtotal?: number;
  buyerPayable?: number;
  invoices?: any[];
  [key: string]: any;
}

export async function createDirectPurchase(
  token: string | null,
  apiBaseUrl: string,
  payload: { listingId: string; quantity: number }
): Promise<DirectPurchaseResponse> {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/direct-purchases', apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      listingId: String(payload.listingId),
      quantity: Number(payload.quantity),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to complete purchase (${res.status})`));
  }
  const data = await res.json().catch(() => ({}));
  return data?.value ?? data;
}

export async function getMyDirectPurchases(
  token: string | null,
  apiBaseUrl: string,
  page = 1,
  pageSize = 50
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/direct-purchases/mine?page=${page}&pageSize=${pageSize}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) return { items: [] };
  const data = await res.json().catch(() => ({ items: [] }));
  return data?.value ?? data;
}

// ============================================================================
// §8, §9 & §10: Buyer Requests & Proposals Received APIs
// ============================================================================

export type RequestDeliveryPref = 'Either' | 'Pickup' | 'Delivery';
export type RequestUom = 'kg' | 'ton' | 'box';
export type RequestValidityHours = 12 | 24 | 36 | 48 | 60 | 72;

export interface CreateOrUpdateBuyerRequestPayload {
  name: string;
  description: string;
  categoryId: string;
  subcategoryId: string;
  quantity: number;
  uom: RequestUom;
  expectedPricePerUnit: number | null;
  deliveryPref: RequestDeliveryPref;
  allowPartialFill: boolean;
  minProposalQuantity: number | null;
  openToCounter: boolean;
  validityHours: RequestValidityHours;
  operatingStateIds: string[];
  operatingDistrictIds: string[];
  categoryIconUrl?: string;
}

export function getEffectiveRequestStatus(req: any): string {
  if (!req) return 'Draft';
  const raw = req.status;
  const s = String(raw || '').toLowerCase().replace(/[\s_-]/g, '');

  // Check client-side expiry for Live or PartiallyFulfilled
  if (s === 'live' || s === '3' || s.includes('partially')) {
    const exp = req.expiresAt || req.expiryDate || req.validUntil;
    if (exp) {
      const t = new Date(exp).getTime();
      if (!isNaN(t) && t < Date.now()) return 'Expired';
    }
  }

  if (raw === 1 || s === 'draft') return 'Draft';
  if (raw === 2 || s.includes('pending') || s.includes('submit') || s.includes('approval')) return 'PendingApproval';
  if (raw === 3 || s === 'live' || s === 'active' || s === 'open') return 'Live';
  if (raw === 4 || s.includes('reject')) return 'Rejected';
  if (raw === 5 || s.includes('partially')) return 'PartiallyFulfilled';
  if (raw === 6 || s === 'fulfilled' || s === 'completed' || s === 'sold' || s === 'soldout') return 'Fulfilled';
  if (raw === 7 || s.includes('expire')) return 'Expired';
  if (raw === 8 || s.includes('cancel')) return 'Cancelled';
  return String(raw || 'Draft');
}

export async function createBuyerRequest(
  token: string | null,
  apiBaseUrl: string,
  payload: CreateOrUpdateBuyerRequestPayload
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/requests', apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to create request (${res.status})`));
  }

  let parsed: any = {};
  const rawText = await res.text().catch(() => '');
  if (rawText && rawText.trim()) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText.trim().replace(/^"|"$/g, '');
    }
  }

  let extractedId = extractEntityId(parsed) || parsed?.requestId || parsed?.value?.requestId || '';
  if (!extractedId) {
    const loc = res.headers.get('location') || res.headers.get('Location') || '';
    if (loc) {
      const seg = loc.split('/').filter(Boolean).pop();
      if (seg) extractedId = seg.trim();
    }
  }

  if (typeof parsed === 'object' && parsed !== null) {
    return {
      ...parsed,
      ...(typeof parsed.value === 'object' && parsed.value !== null ? parsed.value : {}),
      id: extractedId || parsed.id || parsed.requestId,
      requestId: extractedId || parsed.requestId || parsed.id,
    };
  }
  return { id: extractedId, requestId: extractedId, value: parsed };
}

export async function updateBuyerRequest(
  token: string | null,
  apiBaseUrl: string,
  requestId: string,
  payload: CreateOrUpdateBuyerRequestPayload
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/requests/${encodeURIComponent(requestId)}`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to update request (${res.status})`));
  }
  const rawText = await res.text().catch(() => '');
  if (rawText && rawText.trim()) {
    try {
      const parsed = JSON.parse(rawText);
      if (typeof parsed === 'object' && parsed !== null) {
        return { id: requestId, requestId, success: true, ...parsed };
      }
    } catch {
      // ignore
    }
  }
  return { id: requestId, requestId, success: true };
}

async function resolveBase64(image: { uri: string; base64?: string }): Promise<string> {
  if (image.base64 && image.base64.length > 0) {
    return image.base64.startsWith('data:')
      ? image.base64
      : `data:image/jpeg;base64,${image.base64}`;
  }
  if (image.uri && image.uri.startsWith('data:')) {
    return image.uri;
  }
  try {
    const resp = await fetch(image.uri);
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image data'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

export async function uploadBuyerRequestImages(
  token: string | null,
  apiBaseUrl: string,
  requestId: string,
  images: { uri: string; name?: string; base64?: string; isPrimary?: boolean }[]
) {
  if (!images || images.length === 0) return { success: true };
  const ordered = [...images].sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));

  const encodedImages: { fileName: string; base64Data: string }[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const img = ordered[i];
    const fileName = `request_${requestId}_${i + 1}.jpg`;
    const base64Data = await resolveBase64(img);
    if (base64Data) {
      encodedImages.push({ fileName, base64Data });
    }
  }

  if (encodedImages.length === 0) return { success: true };

  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/requests/${encodeURIComponent(requestId)}/images`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ images: encodedImages }),
  });

  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to upload request photos (${res.status})`));
  }
  return { success: true };
}

export async function deleteBuyerRequestImage(
  token: string | null,
  apiBaseUrl: string,
  requestId: string,
  imageId: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(
    `/api/v1/requests/${encodeURIComponent(requestId)}/images/${encodeURIComponent(imageId)}`,
    apiBaseUrl
  );
  const res = await fetch(url, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to delete photo (${res.status})`));
  }
  return { success: true };
}

export async function submitBuyerRequest(
  token: string | null,
  apiBaseUrl: string,
  requestId: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/requests/${encodeURIComponent(requestId)}/submit`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to submit request for approval (${res.status})`));
  }
  const text = await res.text().catch(() => '');
  if (text && text.trim()) {
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed === 'object' && parsed !== null) {
        return { id: requestId, status: 'PendingApproval', success: true, ...parsed };
      }
    } catch {
      // ignore
    }
  }
  return { id: requestId, status: 'PendingApproval', success: true };
}

export async function cancelBuyerRequest(
  token: string | null,
  apiBaseUrl: string,
  requestId: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/requests/${encodeURIComponent(requestId)}`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to cancel request (${res.status})`));
  }
  return { id: requestId, status: 'Cancelled', success: true };
}

export async function getMyBuyerRequests(
  token: string | null,
  apiBaseUrl: string,
  params: { page?: number; pageSize?: number; status?: string } = {}
) {
  const headers = await getAuthHeaders(token);
  const q: string[] = [];
  q.push(`page=${params.page ?? 1}`);
  q.push(`pageSize=${params.pageSize ?? 20}`);
  if (params.status) q.push(`status=${encodeURIComponent(params.status)}`);

  const url = getApiUrl(`/api/v1/requests/mine?${q.join('&')}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load your requests (${res.status})`));
  }
  const data = await res.json();
  return data?.value ?? data;
}

export async function getMyTopBuyerRequests(
  token: string | null,
  apiBaseUrl: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/requests/mine/top', apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    return getMyBuyerRequests(token, apiBaseUrl, { page: 1, pageSize: 5 });
  }
  const data = await res.json();
  return data?.value ?? data;
}

export async function getBuyerRequestDetail(
  token: string | null,
  apiBaseUrl: string,
  requestId: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/requests/${encodeURIComponent(requestId)}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load request details (${res.status})`));
  }
  const raw = await res.json();
  return raw?.value && typeof raw.value === 'object' && !Array.isArray(raw.value)
    ? raw.value
    : raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
    ? raw.data
    : raw;
}

export async function getProposalsForRequest(
  token: string | null,
  apiBaseUrl: string,
  requestId: string,
  page = 1,
  pageSize = 100
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(
    `/api/v1/proposals/request/${encodeURIComponent(requestId)}?page=${page}&pageSize=${pageSize}`,
    apiBaseUrl
  );
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load proposals (${res.status})`));
  }
  const data = await res.json();
  return data?.value ?? data;
}

export interface AcceptProposalResult {
  isConflict?: boolean;
  conflictCode?: string;
  availableQuantity?: number;
  offeredQuantity?: number;
  message?: string;
  dealId?: string;
  quantityFinal?: number;
  subtotal?: number;
  buyerPayable?: number;
  downpaymentAmount?: number;
  downpaymentDueAt?: string;
  [key: string]: any;
}

export async function acceptSellerProposal(
  token: string | null,
  apiBaseUrl: string,
  proposalId: string,
  confirmPartialQuantity = false
): Promise<AcceptProposalResult> {
  const headers = await getAuthHeaders(token);
  const qs = confirmPartialQuantity ? '?confirmPartialQuantity=true' : '';
  const url = getApiUrl(`/api/v1/proposals/${encodeURIComponent(proposalId)}/accept${qs}`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
  });

  if (res.status === 409) {
    const rawErr = await res.json().catch(() => ({}));
    const code = String(rawErr?.title || rawErr?.code || rawErr?.errorCode || '');
    const detail = String(rawErr?.detail || rawErr?.message || '');
    if (
      !confirmPartialQuantity &&
      (code === 'PARTIAL_QUANTITY_CONFIRMATION_REQUIRED' ||
        /PARTIAL_QUANTITY_CONFIRMATION_REQUIRED/i.test(detail))
    ) {
      return {
        isConflict: true,
        conflictCode: 'PARTIAL_QUANTITY_CONFIRMATION_REQUIRED',
        availableQuantity: rawErr?.availableQuantity ?? rawErr?.remainingQuantity,
        offeredQuantity: rawErr?.offeredQuantity ?? rawErr?.requestedQuantity,
        message: detail,
      };
    }
    throw new Error(detail || code || 'Proposal cannot be accepted due to a quantity conflict.');
  }

  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to accept proposal (${res.status})`));
  }

  const data = await res.json().catch(() => ({}));
  const unwrapped = data?.value ?? data;
  return {
    ...unwrapped,
    dealId: unwrapped?.dealId || unwrapped?.id || extractEntityId(unwrapped),
  };
}

export async function counterSellerProposal(
  token: string | null,
  apiBaseUrl: string,
  proposalId: string,
  payload: { pricePerUnit: number; quantity: number }
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/proposals/${encodeURIComponent(proposalId)}/counter`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      pricePerUnit: Number(payload.pricePerUnit),
      quantity: Number(payload.quantity),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to counter proposal (${res.status})`));
  }
  const text = await res.text().catch(() => '');
  if (text && text.trim()) {
    try {
      return JSON.parse(text);
    } catch {
      return { id: proposalId, status: 'Countered', success: true };
    }
  }
  return { id: proposalId, status: 'Countered', success: true };
}

export async function declineSellerProposal(
  token: string | null,
  apiBaseUrl: string,
  proposalId: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/proposals/${encodeURIComponent(proposalId)}/decline`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to decline proposal (${res.status})`));
  }
  return { id: proposalId, status: 'Declined', success: true };
}

// ============================================================================
// §11 F8: Downpayments, Payment Claim & 15-Minute Reminder Notifications
// ============================================================================

export type DownpaymentMethod = 'Upi' | 'BankTransfer' | 'Cash';

export interface DownpaymentClaimPayload {
  method: DownpaymentMethod;
  reference: string;
  paidAt: string;
  note?: string;
  proofImage?: {
    fileName: string;
    base64Data: string;
  } | null;
}

export interface MyDownpaymentItem {
  dealId: string;
  productName: string;
  quantityFinal: number;
  uom?: string;
  subtotal: number;
  buyerPayable: number;
  downpaymentAmount: number;
  downpaymentStatus: 'Pending' | 'Claimed' | 'Paid' | 'Expired' | 'InsufficientQuantity' | string;
  downpaymentDueAt?: string;
  downpaymentPaidAt?: string;
  sellerName?: string;
  createdAt?: string;
  invoiceId?: string;
  claim?: {
    method?: string;
    reference?: string;
    paidAt?: string;
    note?: string;
    rejectionReason?: string;
  } | null;
  [key: string]: any;
}

export async function getMyDownpayments(
  token: string | null,
  apiBaseUrl: string
): Promise<MyDownpaymentItem[]> {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/deals/downpayments/mine', apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load downpayments (${res.status})`));
  }
  const raw = await res.json();
  const unwrapped = raw?.value ?? raw;
  const list = Array.isArray(unwrapped)
    ? unwrapped
    : Array.isArray(unwrapped?.items)
    ? unwrapped.items
    : Array.isArray(unwrapped?.data)
    ? unwrapped.data
    : Array.isArray(unwrapped?.downpayments)
    ? unwrapped.downpayments
    : [];

  return list.map((d: any, idx: number) => ({
    ...d,
    dealId: String(d.dealId || d.id || `deal_${idx}`),
    productName: String(d.productName || d.listingName || d.itemName || 'Seafood Deal'),
    quantityFinal: Number(d.quantityFinal ?? d.quantity ?? 0),
    uom: d.uom || 'kg',
    subtotal: Number(d.subtotal ?? 0),
    buyerPayable: Number(d.buyerPayable ?? d.totalPayable ?? d.subtotal ?? 0),
    downpaymentAmount: Number(d.downpaymentAmount ?? 0),
    downpaymentStatus: String(d.downpaymentStatus || d.status || 'Pending'),
    downpaymentDueAt: d.downpaymentDueAt || d.dueAt || undefined,
    downpaymentPaidAt: d.downpaymentPaidAt || d.paidAt || undefined,
    sellerName: String(d.sellerName || d.anonymizedSeller || d.sellerCode || 'Seller'),
    createdAt: d.createdAt || undefined,
    invoiceId: d.invoiceId ? String(d.invoiceId) : undefined,
    claim: d.claim || null,
  }));
}

export async function claimDownpayment(
  token: string | null,
  apiBaseUrl: string,
  dealId: string,
  payload: DownpaymentClaimPayload
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/deals/${encodeURIComponent(dealId)}/downpayment/claim`, apiBaseUrl);

  const body: any = {
    method: payload.method,
    reference: payload.reference.trim(),
    paidAt: payload.paidAt,
    note: payload.note?.trim() || null,
  };
  if (payload.proofImage && payload.proofImage.base64Data) {
    body.proofImage = {
      fileName: payload.proofImage.fileName || `proof_${dealId}.jpg`,
      base64Data: payload.proofImage.base64Data,
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to report downpayment (${res.status})`));
  }

  // Cancel any scheduled 15-min reminder for this deal
  await cancelDownpaymentReminder(dealId);

  const text = await res.text().catch(() => '');
  if (text && text.trim()) {
    try {
      return JSON.parse(text);
    } catch {
      return { dealId, downpaymentStatus: 'Claimed', success: true };
    }
  }
  return { dealId, downpaymentStatus: 'Claimed', success: true };
}

export async function expireDeal(
  token: string | null,
  apiBaseUrl: string,
  dealId: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/deals/${encodeURIComponent(dealId)}/expire`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to release deal (${res.status})`));
  }
  await cancelDownpaymentReminder(dealId);
  return { dealId, downpaymentStatus: 'Expired', success: true };
}

const REMINDER_STORAGE_PREFIX = 'sm_dp_reminder_';

/**
 * Schedules a local notification 15 minutes before `downpaymentDueAt` (§11):
 * "₹{amount} downpayment for {product} is due in 15 minutes"
 */
export async function scheduleDownpaymentReminder(
  dealId: string,
  productName: string,
  downpaymentAmount: number,
  downpaymentDueAt?: string
) {
  if (!dealId || !downpaymentDueAt || Platform.OS === 'web') return;
  try {
    const dueMs = new Date(downpaymentDueAt).getTime();
    if (isNaN(dueMs)) return;

    const triggerMs = dueMs - 15 * 60 * 1000;
    if (triggerMs <= Date.now() + 5000) return;

    const existingId = await AsyncStorage.getItem(`${REMINDER_STORAGE_PREFIX}${dealId}`);
    if (existingId) return;

    await ensureNotificationChannels();
    const formattedAmt = Number(downpaymentAmount || 0).toLocaleString('en-IN');
    const notifId = await notifee.createTriggerNotification(
      {
        id: `dp_${dealId}`,
        title: 'Downpayment Due in 15 Minutes',
        body: `₹${formattedAmt} downpayment for ${productName} is due in 15 minutes`,
        data: { dealId, referenceType: 'Downpayment', referenceId: dealId },
        android: {
          channelId: ANDROID_CHANNEL_URGENT,
          importance: AndroidImportance.HIGH,
          smallIcon: ANDROID_NOTIFICATION_SMALL_ICON,
          largeIcon: ANDROID_NOTIFICATION_LARGE_ICON,
          circularLargeIcon: true,
          pressAction: { id: 'default' },
          color: '#0A3A82',
        },
      },
      {
        type: TriggerType.TIMESTAMP,
        timestamp: triggerMs,
      }
    );

    await AsyncStorage.setItem(`${REMINDER_STORAGE_PREFIX}${dealId}`, notifId);
  } catch {
    // ignore local trigger scheduling errors
  }
}

export async function cancelDownpaymentReminder(dealId: string) {
  if (!dealId || Platform.OS === 'web') return;
  try {
    const existingId = await AsyncStorage.getItem(`${REMINDER_STORAGE_PREFIX}${dealId}`);
    if (existingId) {
      await notifee.cancelNotification(existingId).catch(() => {});
      await AsyncStorage.removeItem(`${REMINDER_STORAGE_PREFIX}${dealId}`);
    }
  } catch {
    // ignore
  }
}

