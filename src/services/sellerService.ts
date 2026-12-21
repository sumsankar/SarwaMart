import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseApiError, isAquaProductType, sameGuid } from './registrationService';

export const getApiUrl = (endpoint: string, base: string) => {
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

async function getAuthHeaders(token?: string | null, isMultipart = false): Promise<Record<string, string>> {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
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
// §1 Product-Type & Seller Profile Helpers (Sea Food vs Aqua Food)
// ============================================================================

export interface SellerSupplyLocation {
  id: string;
  name: string;
  districtId?: string;
  districtName?: string;
  stateId?: string;
  stateName?: string;
  kind: 'coastalPort' | 'inlandAquaFarm';
}

export interface SellerCategoryItem {
  id: string;
  name: string;
  productTypeId?: string;
  iconUrl?: string;
  subcategories?: SellerSubcategoryItem[];
}

export interface SellerSubcategoryItem {
  id: string;
  name: string;
  categoryId: string;
  categoryName?: string;
}

export function isSellerAqua(user: any): boolean {
  const ptName =
    user?.productTypeName ||
    user?.productType?.name ||
    user?.businessProfile?.productTypeName ||
    '';
  return isAquaProductType(String(ptName));
}

export function getSellerProductTypeLabel(user: any): 'Aqua Food' | 'Sea Food' {
  return isSellerAqua(user) ? 'Aqua Food' : 'Sea Food';
}

export function getSellerSupplyLocationLabel(user: any): 'Inland Aqua Farm' | 'Coastal Port' {
  return isSellerAqua(user) ? 'Inland Aqua Farm' : 'Coastal Port';
}

export function getSellerSupplyLocations(user: any): SellerSupplyLocation[] {
  if (!user) return [];
  const aqua = isSellerAqua(user);
  const rawPorts =
    user.coastalPorts ||
    user.businessProfile?.coastalPorts ||
    user.ports ||
    [];
  const rawFarms =
    user.inlandAquaFarms ||
    user.businessProfile?.inlandAquaFarms ||
    user.aquaFarms ||
    user.farms ||
    [];

  const parseList = (arr: any[], kind: 'coastalPort' | 'inlandAquaFarm'): SellerSupplyLocation[] => {
    if (!Array.isArray(arr)) return [];
    return arr
      .map((item: any, idx: number) => {
        if (typeof item === 'string') {
          return { id: `loc_${idx}`, name: item, kind };
        }
        const id = String(item.id || item.coastalPortId || item.inlandAquaFarmId || item.portId || item.farmId || `loc_${idx}`);
        const name = String(item.name || item.coastalPortName || item.inlandAquaFarmName || item.portName || item.farmName || '').trim();
        return {
          id,
          name,
          districtId: item.districtId ? String(item.districtId) : undefined,
          districtName: item.districtName || item.district || undefined,
          stateId: item.stateId ? String(item.stateId) : undefined,
          stateName: item.stateName || item.state || undefined,
          kind,
        };
      })
      .filter(loc => loc.name.length > 0);
  };

  const primary = aqua ? parseList(rawFarms, 'inlandAquaFarm') : parseList(rawPorts, 'coastalPort');
  if (primary.length > 0) return primary;
  // Fallback if backend returned the other array or combined operatingRegions
  const secondary = aqua ? parseList(rawPorts, 'coastalPort') : parseList(rawFarms, 'inlandAquaFarm');
  if (secondary.length > 0) return secondary;
  if (Array.isArray(user.operatingRegions) && user.operatingRegions.length > 0) {
    return parseList(user.operatingRegions, aqua ? 'inlandAquaFarm' : 'coastalPort');
  }
  const rawDistricts = user.operatingDistricts || user.businessProfile?.operatingDistricts || user.districts || [];
  if (Array.isArray(rawDistricts) && rawDistricts.length > 0) {
    return parseList(rawDistricts, aqua ? 'inlandAquaFarm' : 'coastalPort');
  }
  const branchName =
    user.branchName ||
    user.selectedBranch?.name ||
    user.branch?.name ||
    user.businessProfile?.branchName;
  if (branchName && String(branchName).trim().length > 0) {
    return [
      {
        id: String(user.branchId || user.selectedBranch?.id || user.branch?.id || 'branch_0'),
        name: String(branchName).trim(),
        stateName: user.selectedBranch?.stateName || user.branch?.stateName || undefined,
        kind: aqua ? 'inlandAquaFarm' : 'coastalPort',
      },
    ];
  }
  return [];
}

export async function fetchSellerSupplyLocationsWithFallback(
  token: string | null,
  apiBaseUrl: string,
  user: any
): Promise<SellerSupplyLocation[]> {
  const fromUser = getSellerSupplyLocations(user);
  if (fromUser.length > 0) return fromUser;

  const headers = await getAuthHeaders(token);
  const aqua = isSellerAqua(user);

  // Try /api/v1/auth/me or /api/v1/registration/status for ports/farms/branch
  try {
    const meRes = await fetch(getApiUrl('/api/v1/auth/me', apiBaseUrl), { headers });
    if (meRes.ok) {
      const meData = await meRes.json();
      const unwrapped = meData?.value ?? meData?.data ?? meData;
      const locs = getSellerSupplyLocations(unwrapped);
      if (locs.length > 0) return locs;
    }
  } catch {
    // continue
  }

  try {
    const brRes = await fetch(getApiUrl('/api/v1/branches?page=1&pageSize=100', apiBaseUrl), { headers });
    if (brRes.ok) {
      const brData = await brRes.json();
      const raw = brData?.value ?? brData;
      const list = Array.isArray(raw) ? raw : raw?.items || raw?.data || [];
      if (Array.isArray(list) && list.length > 0) {
        return list
          .map((b: any, idx: number) => ({
            id: String(b.id || `br_${idx}`),
            name: String(b.name || b.city || '').trim(),
            districtName: b.city || b.districtName || undefined,
            stateName: b.stateName || b.state || undefined,
            kind: (aqua ? 'inlandAquaFarm' : 'coastalPort') as 'coastalPort' | 'inlandAquaFarm',
          }))
          .filter((b: SellerSupplyLocation) => b.name.length > 0);
      }
    }
  } catch {
    // ignore
  }

  return [];
}

function parseNestedSubcategories(c: any, catId: string, catName?: string): SellerSubcategoryItem[] {
  const rawSubs =
    c?.subcategories ||
    c?.subCategories ||
    c?.subs ||
    c?.children ||
    c?.varieties ||
    c?.items ||
    [];
  if (!Array.isArray(rawSubs)) return [];
  return rawSubs
    .map((s: any, idx: number) => {
      if (typeof s === 'string') {
        return {
          id: s,
          name: s,
          categoryId: catId,
          categoryName: catName,
        };
      }
      const id = String(s.id || s.subcategoryId || s.subCategoryId || `sub_${catId}_${idx}`);
      const name = String(s.name || s.subcategoryName || s.subCategoryName || s.title || '').trim();
      return {
        id,
        name,
        categoryId: String(s.categoryId || s.parentCategoryId || catId),
        categoryName: s.categoryName || catName,
      };
    })
    .filter((s: SellerSubcategoryItem) => s.id.length > 0 && s.name.length > 0);
}

export function getSellerCategories(user: any): SellerCategoryItem[] {
  if (!user) return [];
  const raw =
    user.categories ||
    user.businessProfile?.categories ||
    user.selectedCategories ||
    [];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c: any, idx: number) => {
      if (typeof c === 'string') return { id: c, name: c, subcategories: [] };
      const id = String(c.id || c.categoryId || `cat_${idx}`);
      const name = String(c.name || c.categoryName || c.title || '').trim();
      const subcategories = parseNestedSubcategories(c, id, name);
      return {
        id,
        name,
        productTypeId: c.productTypeId ? String(c.productTypeId) : undefined,
        iconUrl: c.iconUrl || c.imageUrl || undefined,
        subcategories,
      };
    })
    .filter(c => c.name.length > 0);
}

export function getSellerSubcategories(user: any, categoryId?: string): SellerSubcategoryItem[] {
  if (!user) return [];
  const raw =
    user.subcategories ||
    user.subCategories ||
    user.businessProfile?.subcategories ||
    user.businessProfile?.subCategories ||
    [];
  const list: SellerSubcategoryItem[] = [];
  if (Array.isArray(raw)) {
    raw.forEach((s: any, idx: number) => {
      const id = String(s.id || s.subcategoryId || s.subCategoryId || `sub_${idx}`);
      const name = String(s.name || s.subcategoryName || s.subCategoryName || s.title || '').trim();
      const catId = String(s.categoryId || s.parentCategoryId || '');
      if (name) {
        list.push({ id, name, categoryId: catId, categoryName: s.categoryName });
      }
    });
  }
  // Also check nested subcategories inside user.categories
  const rawCats = user.categories || user.businessProfile?.categories || [];
  if (Array.isArray(rawCats)) {
    rawCats.forEach((c: any) => {
      const catId = String(c.id || c.categoryId || '');
      const catName = String(c.name || c.categoryName || '').trim();
      const nested = parseNestedSubcategories(c, catId, catName);
      nested.forEach(s => {
        if (!list.some(existing => sameGuid(existing.id, s.id))) {
          list.push(s);
        }
      });
    });
  }
  if (categoryId) {
    // Only return subcategories that explicitly match categoryId
    return list.filter(s => Boolean(s.categoryId) && sameGuid(s.categoryId, categoryId));
  }
  return list;
}

function extractCategoryList(rawData: any): SellerCategoryItem[] {
  const data = rawData?.value ?? rawData;
  const arr = Array.isArray(data)
    ? data
    : Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data?.categories)
    ? data.categories
    : Array.isArray(data?.results)
    ? data.results
    : [];

  return arr
    .map((c: any, idx: number) => {
      const id = String(c.id || c.categoryId || `cat_${idx}`);
      const name = String(c.name || c.categoryName || c.title || '').trim();
      const subcategories = parseNestedSubcategories(c, id, name);
      return {
        id,
        name,
        productTypeId: c.productTypeId ? String(c.productTypeId) : undefined,
        iconUrl: c.iconUrl || c.imageUrl || undefined,
        subcategories,
      };
    })
    .filter((c: SellerCategoryItem) => c.id.length > 0 && c.name.length > 0);
}

/**
 * Loads the seller's categories along with their nested subcategories.
 * Calls GET /api/v1/categories/mine first (per SELLER_JOURNEY_SPEC.md §5),
 * and enriches/falls back with GET /api/v1/categories?productTypeId=... so
 * every returned category has its `subcategories` array populated.
 */
export async function fetchSellerCategoriesWithSubcategories(
  token: string | null,
  apiBaseUrl: string,
  user: any
): Promise<SellerCategoryItem[]> {
  const headers = await getAuthHeaders(token);
  const profileCats = getSellerCategories(user);
  const profileSubs = getSellerSubcategories(user);

  let mineCats: SellerCategoryItem[] = [];
  try {
    const mineUrl = getApiUrl('/api/v1/categories/mine', apiBaseUrl);
    const mineRes = await fetch(mineUrl, { headers });
    if (mineRes.ok) {
      const mineData = await mineRes.json();
      mineCats = extractCategoryList(mineData);
    }
  } catch (e) {
    // fallback handled below
  }

  // Check if mineCats already has subcategories for every category
  const baseCats = mineCats.length > 0 ? mineCats : profileCats;
  const allHaveSubs =
    baseCats.length > 0 &&
    baseCats.every(c => Array.isArray(c.subcategories) && c.subcategories.length > 0);

  if (allHaveSubs) {
    return baseCats;
  }

  // Fetch master categories (filtered by productTypeId when available) to get nested subcategories
  let masterCats: SellerCategoryItem[] = [];
  try {
    const ptId =
      user?.productTypeId ||
      user?.businessProfile?.productTypeId ||
      user?.productType?.id ||
      '';
    const ptQuery = ptId ? `?productTypeId=${encodeURIComponent(String(ptId))}` : '?includeInactive=false';
    const masterUrl = getApiUrl(`/api/v1/categories${ptQuery}`, apiBaseUrl);
    const masterRes = await fetch(masterUrl, { headers });
    if (masterRes.ok) {
      const masterData = await masterRes.json();
      masterCats = extractCategoryList(masterData);
    }
  } catch (e) {
    // ignore
  }

  // If productTypeId query returned empty or user didn't have productTypeId, try /api/v1/categories
  if (masterCats.length === 0) {
    try {
      const allUrl = getApiUrl('/api/v1/categories?includeInactive=false', apiBaseUrl);
      const allRes = await fetch(allUrl, { headers });
      if (allRes.ok) {
        const allData = await allRes.json();
        masterCats = extractCategoryList(allData);
      }
    } catch (e) {
      // ignore
    }
  }

  // If seller has mapped categories (from /categories/mine or /auth/me), enrich them with subcategories from masterCats
  if (baseCats.length > 0) {
    return baseCats.map(cat => {
      const match = masterCats.find(
        mc => sameGuid(mc.id, cat.id) || mc.name.toLowerCase() === cat.name.toLowerCase()
      );
      const mergedSubs: SellerSubcategoryItem[] = [...(cat.subcategories || [])];

      // Add any subcategories from user profile that match this category
      profileSubs
        .filter(ps => sameGuid(ps.categoryId, cat.id))
        .forEach(ps => {
          if (!mergedSubs.some(existing => sameGuid(existing.id, ps.id))) {
            mergedSubs.push(ps);
          }
        });

      // If still empty or master has subcategories, merge from master category
      if (match?.subcategories && match.subcategories.length > 0) {
        // If seller restricted specific subcategories in profileSubs, filter master subcategories if any match
        const sellerAllowedSubIds = new Set(profileSubs.map(ps => ps.id.toLowerCase()));
        const matchingSellerSubsInMaster = match.subcategories.filter(ms =>
          sellerAllowedSubIds.has(ms.id.toLowerCase())
        );
        const subsToAdd =
          matchingSellerSubsInMaster.length > 0 ? matchingSellerSubsInMaster : match.subcategories;

        subsToAdd.forEach(ms => {
          if (!mergedSubs.some(existing => sameGuid(existing.id, ms.id))) {
            mergedSubs.push({
              ...ms,
              categoryId: cat.id,
              categoryName: cat.name,
            });
          }
        });
      }

      return {
        ...cat,
        id: match?.id || cat.id,
        productTypeId: cat.productTypeId || match?.productTypeId,
        iconUrl: cat.iconUrl || match?.iconUrl,
        subcategories: mergedSubs,
      };
    });
  }

  // Filter masterCats by productTypeId if available
  const ptId = user?.productTypeId || user?.businessProfile?.productTypeId;
  if (ptId && masterCats.some(c => Boolean(c.productTypeId))) {
    const filtered = masterCats.filter(c => !c.productTypeId || sameGuid(c.productTypeId, ptId));
    if (filtered.length > 0) return filtered;
  }

  return masterCats;
}

/**
 * Resolves subcategories for a chosen categoryId from cached categories, user profile,
 * or API endpoints (/api/v1/categories/mine, /api/v1/categories, /api/v1/categories/{id}/subcategories, /api/v1/subcategories).
 */
export async function fetchSubcategoriesForCategory(
  token: string | null,
  apiBaseUrl: string,
  categoryId: string,
  cachedCategories: SellerCategoryItem[],
  user: any
): Promise<SellerSubcategoryItem[]> {
  if (!categoryId) return [];

  // 1. Check cachedCategories first
  const cachedCat = cachedCategories.find(c => sameGuid(c.id, categoryId));
  if (cachedCat?.subcategories && cachedCat.subcategories.length > 0) {
    return cachedCat.subcategories;
  }

  // 2. Check user profile subcategories explicitly linked to this categoryId
  const profileSubs = getSellerSubcategories(user, categoryId);
  if (profileSubs.length > 0) {
    return profileSubs;
  }

  const headers = await getAuthHeaders(token);

  // 3. Re-fetch categories with nested subcategories and extract matching category
  try {
    const allCats = await fetchSellerCategoriesWithSubcategories(token, apiBaseUrl, user);
    const foundCat = allCats.find(
      c =>
        sameGuid(c.id, categoryId) ||
        (cachedCat?.name && c.name.toLowerCase() === cachedCat.name.toLowerCase())
    );
    if (foundCat?.subcategories && foundCat.subcategories.length > 0) {
      return foundCat.subcategories;
    }
  } catch (e) {
    // continue to endpoint fallbacks
  }

  // 4. Try /api/v1/categories/{categoryId}/subcategories and /api/v1/subcategories?categoryId={categoryId}
  const candidateEndpoints = [
    `/api/v1/categories/${encodeURIComponent(categoryId)}/subcategories`,
    `/api/v1/categories/${encodeURIComponent(categoryId)}`,
    `/api/v1/subcategories?categoryId=${encodeURIComponent(categoryId)}&includeInactive=false`,
  ];

  for (const endpoint of candidateEndpoints) {
    try {
      const url = getApiUrl(endpoint, apiBaseUrl);
      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        const nested = parseNestedSubcategories(data, categoryId, cachedCat?.name);
        if (nested.length > 0) return nested;

        const arr = Array.isArray(data) ? data : data?.items || data?.data || [];
        if (Array.isArray(arr) && arr.length > 0) {
          const mapped: SellerSubcategoryItem[] = arr
            .map((s: any, idx: number) => ({
              id: String(s.id || s.subcategoryId || s.subCategoryId || `sub_${idx}`),
              name: String(s.name || s.subcategoryName || s.subCategoryName || s.title || '').trim(),
              categoryId: String(s.categoryId || categoryId),
              categoryName: cachedCat?.name,
            }))
            .filter((s: SellerSubcategoryItem) => s.name.length > 0);
          if (mapped.length > 0) return mapped;
        }
      }
    } catch (e) {
      // try next candidate
    }
  }

  return [];
}

export function isListingExpiredClientSide(listing: any): boolean {
  if (!listing) return false;
  const statusStr = String(listing.status || '').toLowerCase();
  if (statusStr === 'expired' || statusStr === '7') return true;
  if (statusStr === 'live' || statusStr === '3' || statusStr.includes('partially') || statusStr === '5') {
    const expiresAt = listing.expiresAt || listing.expiryDate || listing.validUntil;
    if (expiresAt) {
      const expTime = new Date(expiresAt).getTime();
      if (!isNaN(expTime) && expTime < Date.now()) {
        return true;
      }
    }
  }
  return false;
}

export function getEffectiveListingStatus(listing: any): string {
  if (!listing) return 'Draft';
  if (isListingExpiredClientSide(listing)) return 'Expired';
  const raw = listing.status;
  if (raw === 1 || String(raw).toLowerCase() === 'draft') return 'Draft';
  if (raw === 2 || /pending|submit|approval/i.test(String(raw))) return 'PendingApproval';
  if (raw === 3 || /^live$|^active$|^published$/i.test(String(raw))) return 'Live';
  if (raw === 4 || /reject/i.test(String(raw))) return 'Rejected';
  if (raw === 5 || /partially/i.test(String(raw))) return 'PartiallyAllocated';
  if (raw === 6 || /sold/i.test(String(raw))) return 'SoldOut';
  if (raw === 7 || /expire/i.test(String(raw))) return 'Expired';
  if (raw === 8 || /cancel/i.test(String(raw))) return 'Cancelled';
  return String(raw || 'Draft');
}

// ============================================================================
// §4 F1: Seller Dashboard APIs
// ============================================================================

export type DashboardMetricKey =
  | 'active-listings'
  | 'bids-received'
  | 'proposals-submitted'
  | 'settled-sales';

export interface DashboardFilterParams {
  from?: string;
  to?: string;
  categoryId?: string;
  page?: number;
  pageSize?: number;
}

export async function getSellerDashboardOverview(
  token: string | null,
  apiBaseUrl: string,
  params: DashboardFilterParams = {}
) {
  const headers = await getAuthHeaders(token);
  const query: string[] = [];
  if (params.from) query.push(`from=${encodeURIComponent(params.from)}`);
  if (params.to) query.push(`to=${encodeURIComponent(params.to)}`);
  if (params.categoryId) query.push(`categoryId=${encodeURIComponent(params.categoryId)}`);
  const qs = query.length > 0 ? `?${query.join('&')}` : '';

  const url = getApiUrl(`/api/v1/seller/dashboard/overview${qs}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load dashboard overview (${res.status})`));
  }
  return await res.json();
}

export async function getSellerDashboardDrilldown(
  token: string | null,
  apiBaseUrl: string,
  metric: DashboardMetricKey,
  params: DashboardFilterParams = {}
) {
  const headers = await getAuthHeaders(token);
  const query: string[] = [];
  if (params.from) query.push(`from=${encodeURIComponent(params.from)}`);
  if (params.to) query.push(`to=${encodeURIComponent(params.to)}`);
  if (params.categoryId) query.push(`categoryId=${encodeURIComponent(params.categoryId)}`);
  query.push(`page=${params.page ?? 1}`);
  query.push(`pageSize=${params.pageSize ?? 20}`);
  const qs = `?${query.join('&')}`;

  const url = getApiUrl(`/api/v1/seller/dashboard/drilldown/${metric}${qs}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load drilldown (${res.status})`));
  }
  return await res.json();
}

// ============================================================================
// §5 & §6 F2 / F3: Seller Listings & Dynamic Subcategory Dimensions APIs
// ============================================================================

export type ListingUom = 'kg' | 'ton' | 'box';
export type ListingFreshness = 'Live' | 'FreshOnIce' | 'Frozen' | 'Processed';
export type ListingGrade = 'A' | 'B' | 'C' | 'Ungraded';
export type ListingSaleType = 'DirectSale' | 'Bid';
export type ListingValidityHours = 12 | 24 | 36 | 48 | 60 | 72;

export interface SubcategoryDimensionDef {
  id: string;
  subcategoryDimensionId: string;
  dimensionId?: string;
  name: string;
  label: string;
  controlType:
    | 'Textbox'
    | 'Checkbox'
    | 'DropdownList'
    | 'RadioButtonList'
    | 'RadioButton'
    | 'CheckboxList'
    | 'Upload'
    | string;
  isMandatory: boolean;
  options: { id: string; value: string; label: string }[];
  unit?: string;
  placeholder?: string;
}

export interface CreateOrUpdateListingPayload {
  categoryId: string;
  subcategoryId: string | null;
  name: string;
  description: string;
  quantity: number;
  uom: ListingUom;
  pricePerUnit: number;
  askingPrice: number;
  freshness: ListingFreshness;
  grade: ListingGrade;
  region: string;
  branchId?: string | null;
  saleType: ListingSaleType;
  isDirectSale: boolean;
  allowPartialBids: boolean;
  minBidQuantity: number | null;
  validityHours: ListingValidityHours;
  categoryIconUrl?: string;
  dimensions: {
    dimensionId: string;
    subcategoryDimensionId?: string;
    value: string;
  }[];
}

export function extractEntityId(resData: any): string {
  if (!resData) return '';
  if (typeof resData === 'string') {
    return resData.trim().replace(/^"|"$/g, '');
  }
  if (typeof resData.value === 'string') {
    return resData.value.trim();
  }
  const candidates = [
    resData.id,
    resData.listingId,
    resData.proposalId,
    resData.bidId,
    resData.dealId,
    resData.value?.id,
    resData.value?.listingId,
    resData.data?.id,
    resData.data?.listingId,
    resData.data?.value,
    resData.result?.id,
    resData.result?.listingId,
    resData.result,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) return c.trim();
    if (typeof c === 'number') return String(c);
  }
  return '';
}

export async function getSubcategoryDimensions(
  token: string | null,
  apiBaseUrl: string,
  subcategoryId: string,
  categoryId?: string
): Promise<SubcategoryDimensionDef[]> {
  if (!subcategoryId && !categoryId) return [];
  const headers = await getAuthHeaders(token);

  const candidateUrls: string[] = [];
  if (categoryId) {
    const subParam = subcategoryId ? `?subcategoryId=${encodeURIComponent(subcategoryId)}` : '';
    candidateUrls.push(`/api/v1/categories/${encodeURIComponent(categoryId)}/dimensions${subParam}`);
  }
  if (subcategoryId) {
    candidateUrls.push(
      `/api/v1/subcategories/${encodeURIComponent(subcategoryId)}/dimensions?includeInactive=false`
    );
  }

  let rawList: any[] = [];
  for (const endpoint of candidateUrls) {
    try {
      const url = getApiUrl(endpoint, apiBaseUrl);
      const res = await fetch(url, { headers });
      if (res.ok) {
        const rawData = await res.json().catch(() => []);
        const data = rawData?.value ?? rawData;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.dimensions)
          ? data.dimensions
          : [];
        if (list.length > 0) {
          rawList = list;
          break;
        }
      }
    } catch {
      // try next candidate
    }
  }

  const sorted = [...rawList].sort(
    (a, b) => Number(a?.sortOrder ?? 999) - Number(b?.sortOrder ?? 999)
  );

  return sorted.map((d: any, idx: number) => {
    const primaryId = String(d.id || d.dimensionId || d.subcategoryDimensionId || `dim_${idx}`);
    const subDimId = String(d.subcategoryDimensionId || d.id || d.dimensionId || `dim_${idx}`);
    const name = String(d.dimensionName || d.name || d.label || d.title || `Specification ${idx + 1}`);
    const rawCtrl = String(d.controlType || d.inputType || d.type || 'Textbox').trim();

    // Parse options from sourceValues / options array or comma/pipe string
    const rawOpts =
      d.sourceValues ||
      d.options ||
      d.values ||
      d.allowedValues ||
      d.dimensionValues ||
      d.dimensionOptions ||
      d.dropdownValues ||
      [];
    let options: { id: string; value: string; label: string }[] = [];
    if (Array.isArray(rawOpts)) {
      options = rawOpts
        .map((o: any, oIdx: number) => {
          if (typeof o === 'string') {
            return { id: `${subDimId}_opt_${oIdx}`, value: o.trim(), label: o.trim() };
          }
          const val = String(o.value ?? o.name ?? o.label ?? o.optionValue ?? '').trim();
          const lbl = String(o.label ?? o.name ?? o.value ?? o.optionText ?? val).trim();
          return {
            id: String(o.id || `${subDimId}_opt_${oIdx}`),
            value: val,
            label: lbl,
          };
        })
        .filter(o => o.value.length > 0);
    } else if (typeof rawOpts === 'string' && rawOpts.trim().length > 0) {
      options = rawOpts
        .split(/[,|;]/)
        .map(s => s.trim())
        .filter(Boolean)
        .map((s, oIdx) => ({ id: `${subDimId}_opt_${oIdx}`, value: s, label: s }));
    }

    // Per SELLER_JOURNEY_SPEC.md §5 Step 2: RadioButton is Yes / No chips
    if (rawCtrl.toLowerCase() === 'radiobutton' && options.length === 0) {
      options = [
        { id: `${subDimId}_yes`, value: 'Yes', label: 'Yes' },
        { id: `${subDimId}_no`, value: 'No', label: 'No' },
      ];
    }

    return {
      id: primaryId,
      subcategoryDimensionId: subDimId,
      dimensionId: String(d.id || d.dimensionId || primaryId),
      name,
      label: name,
      controlType: rawCtrl,
      isMandatory: Boolean(d.isMandatory ?? d.isRequired ?? d.required ?? false),
      options,
      unit: d.unit || d.uom || undefined,
      placeholder: d.placeholder || `Enter ${name.toLowerCase()}`,
    };
  });
}

export async function getMyListings(
  token: string | null,
  apiBaseUrl: string,
  page = 1,
  pageSize = 50
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/listings/mine?page=${page}&pageSize=${pageSize}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load your listings (${res.status})`));
  }
  const data = await res.json();
  return data?.value ?? data;
}

export async function getMyTopListings(token: string | null, apiBaseUrl: string) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/listings/mine/top', apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    // Fallback to /listings/mine?page=1&pageSize=10
    return await getMyListings(token, apiBaseUrl, 1, 10);
  }
  const data = await res.json();
  return data?.value ?? data;
}

export async function getListingById(token: string | null, apiBaseUrl: string, id: string) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/listings/${id}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load listing details (${res.status})`));
  }
  const data = await res.json();
  return data?.value && typeof data.value === 'object' && !Array.isArray(data.value)
    ? data.value
    : data?.data && typeof data.data === 'object' && !Array.isArray(data.data)
    ? data.data
    : data;
}

export async function createListing(
  token: string | null,
  apiBaseUrl: string,
  payload: CreateOrUpdateListingPayload
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/listings', apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to create listing (${res.status})`));
  }

  let parsed: any = {};
  const rawText = await res.text().catch(() => '');
  if (rawText && rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText.trim().replace(/^"|"$/g, '');
    }
  }

  let extractedId = extractEntityId(parsed);
  if (!extractedId) {
    const locHeader = res.headers.get('location') || res.headers.get('Location') || '';
    if (locHeader) {
      const lastSeg = locHeader.split('/').filter(Boolean).pop();
      if (lastSeg) extractedId = lastSeg.trim();
    }
  }

  if (typeof parsed === 'object' && parsed !== null) {
    return {
      ...parsed,
      ...(typeof parsed.value === 'object' && parsed.value !== null ? parsed.value : {}),
      id: extractedId || parsed.id || parsed.listingId,
      listingId: extractedId || parsed.listingId || parsed.id,
    };
  }
  return { id: extractedId, listingId: extractedId, value: parsed };
}

export async function updateListing(
  token: string | null,
  apiBaseUrl: string,
  id: string,
  payload: CreateOrUpdateListingPayload
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/listings/${id}`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to update listing (${res.status})`));
  }
  const rawText = await res.text().catch(() => '');
  if (rawText && rawText.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawText);
      if (typeof parsed === 'object' && parsed !== null) {
        return { id, listingId: id, success: true, ...parsed };
      }
    } catch {
      // ignore
    }
  }
  return { id, listingId: id, success: true };
}

export async function submitListingForApproval(
  token: string | null,
  apiBaseUrl: string,
  id: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/listings/${id}/submit`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to submit listing for approval (${res.status})`));
  }
  const rawText = await res.text().catch(() => '');
  if (rawText && rawText.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawText);
      if (typeof parsed === 'object' && parsed !== null) {
        return { id, status: 'PendingApproval', success: true, ...parsed };
      }
    } catch {
      // ignore
    }
  }
  return { id, status: 'PendingApproval', success: true };
}

export async function cancelListing(
  token: string | null,
  apiBaseUrl: string,
  id: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/listings/${id}`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to cancel listing (${res.status})`));
  }
  return { id, status: 'Cancelled', success: true };
}

async function resolveBase64Data(image: { uri: string; base64?: string }): Promise<string> {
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
      reader.onloadend = () => {
        const result = String(reader.result || '');
        resolve(result);
      };
      reader.onerror = () => reject(new Error('Failed to read image data'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

/**
 * Batch upload images per SELLER_JOURNEY_SPEC.md §5 Step 4:
 * POST /api/v1/listings/{id}/images with { "images": [{ "fileName", "base64Data" }] }
 */
export async function uploadListingImages(
  token: string | null,
  apiBaseUrl: string,
  listingId: string,
  images: { uri: string; name?: string; mimeType?: string; base64?: string; isPrimary?: boolean }[]
) {
  if (!images || images.length === 0) return { success: true };

  // Sort so primary image is first
  const ordered = [...images].sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));

  const encodedImages: { fileName: string; base64Data: string }[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const img = ordered[i];
    const fileName = `listing_${listingId}_${i + 1}.jpg`;
    const base64Data = await resolveBase64Data(img);
    if (base64Data && base64Data.length > 0) {
      encodedImages.push({ fileName, base64Data });
    }
  }

  if (encodedImages.length === 0) return { success: true };

  const jsonHeaders = await getAuthHeaders(token, false);
  const url = getApiUrl(`/api/v1/listings/${listingId}/images`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ images: encodedImages }),
  });

  if (res.ok) {
    return { success: true };
  }

  throw new Error(await parseApiError(res, `Photo upload failed (${res.status})`));
}

export async function uploadListingImage(
  token: string | null,
  apiBaseUrl: string,
  listingId: string,
  image: { uri: string; name?: string; mimeType?: string; base64?: string },
  isPrimary: boolean
) {
  return uploadListingImages(token, apiBaseUrl, listingId, [{ ...image, isPrimary }]);
}

export async function deleteListingImage(
  token: string | null,
  apiBaseUrl: string,
  listingId: string,
  imageId: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/listings/${listingId}/images/${imageId}`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to remove photo (${res.status})`));
  }
  return { success: true };
}

// ============================================================================
// §7 & §8 F4 / F5: Bids Received, Direct Purchases & Deal Downpayment
// ============================================================================

export interface AcceptBidResult {
  isConflict?: boolean;
  conflictCode?: string;
  availableQuantity?: number;
  requestedQuantity?: number;
  message?: string;
  dealId?: string;
  quantityFinal?: number;
  subtotal?: number;
  sellerReceivable?: number;
  downpaymentAmount?: number;
  downpaymentDueAt?: string;
  acceptedAt?: string;
  raw?: any;
}

export async function acceptSellerBid(
  token: string | null,
  apiBaseUrl: string,
  bidId: string,
  confirmPartialQuantity = false
): Promise<AcceptBidResult> {
  const headers = await getAuthHeaders(token);
  const query = confirmPartialQuantity ? '?confirmPartialQuantity=true' : '';
  const url = getApiUrl(`/api/v1/bids/${bidId}/accept${query}`, apiBaseUrl);

  const res = await fetch(url, {
    method: 'POST',
    headers,
  });

  if (res.status === 409) {
    const errJson = await res.json().catch(() => ({}));
    return {
      isConflict: true,
      conflictCode: errJson.code || errJson.errorCode || 'PARTIAL_QUANTITY_CONFIRMATION_REQUIRED',
      availableQuantity: errJson.availableQuantity ?? errJson.remainingQuantity,
      requestedQuantity: errJson.requestedQuantity ?? errJson.bidQuantity,
      message:
        errJson.message ||
        errJson.detail ||
        'Only partial stock remains on this listing. Would you like to accept for the remaining available quantity?',
      raw: errJson,
    };
  }

  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to accept bid (${res.status})`));
  }

  const data = await res.json().catch(() => ({}));
  return {
    isConflict: false,
    dealId: data.dealId || data.id || data.contractId,
    quantityFinal: data.quantityFinal ?? data.acceptedQuantity ?? data.quantity,
    subtotal: data.subtotal ?? data.totalAmount,
    sellerReceivable: data.sellerReceivable ?? data.netReceivable,
    downpaymentAmount: data.downpaymentAmount ?? data.downpaymentRequired,
    downpaymentDueAt: data.downpaymentDueAt ?? data.paymentDueAt,
    acceptedAt: data.acceptedAt || new Date().toISOString(),
    raw: data,
  };
}

export async function getReceivedDirectPurchases(
  token: string | null,
  apiBaseUrl: string,
  listingId?: string,
  page = 1,
  pageSize = 20
) {
  const headers = await getAuthHeaders(token);
  const query: string[] = [`page=${page}`, `pageSize=${pageSize}`];
  if (listingId) query.push(`listingId=${encodeURIComponent(listingId)}`);
  const url = getApiUrl(`/api/v1/direct-purchases/received?${query.join('&')}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    return { items: [], totalCount: 0 };
  }
  return await res.json();
}

// ============================================================================
// §9 & §11 F6 / F8: Buyer Requests & Seller Proposals
// ============================================================================

export interface OpenRequestsQueryParams {
  page?: number;
  pageSize?: number;
  categoryId?: string;
  subcategoryId?: string;
  region?: string;
  search?: string;
  productTypeId?: string;
}

export async function getOpenBuyerRequests(
  token: string | null,
  apiBaseUrl: string,
  params: OpenRequestsQueryParams = {}
) {
  const headers = await getAuthHeaders(token);
  const query: string[] = [
    `page=${params.page ?? 1}`,
    `pageSize=${params.pageSize ?? 20}`,
  ];
  if (params.categoryId) query.push(`categoryId=${encodeURIComponent(params.categoryId)}`);
  if (params.subcategoryId) query.push(`subcategoryId=${encodeURIComponent(params.subcategoryId)}`);
  if (params.region) query.push(`region=${encodeURIComponent(params.region)}`);
  if (params.search) query.push(`search=${encodeURIComponent(params.search)}`);
  if (params.productTypeId) query.push(`productTypeId=${encodeURIComponent(params.productTypeId)}`);

  let url = getApiUrl(`/api/v1/requests?${query.join('&')}`, apiBaseUrl);
  let res = await fetch(url, { headers });
  if (!res.ok) {
    url = getApiUrl(`/api/v1/requests/public?${query.join('&')}`, apiBaseUrl);
    res = await fetch(url, { headers });
  }
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load buyer requests (${res.status})`));
  }
  return await res.json();
}

export async function getBuyerRequestById(
  token: string | null,
  apiBaseUrl: string,
  id: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/requests/${id}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load buyer request (${res.status})`));
  }
  return await res.json();
}

export interface CreateSellerProposalPayload {
  requestId: string;
  pricePerUnit: number;
  quantityOffered: number;
  deliveryDays: number;
  note?: string;
}

export async function createSellerProposal(
  token: string | null,
  apiBaseUrl: string,
  payload: CreateSellerProposalPayload
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/proposals', apiBaseUrl);
  const body = {
    requestId: payload.requestId,
    pricePerUnit: Number(payload.pricePerUnit),
    quantityOffered: Number(payload.quantityOffered),
    deliveryDays: Number(payload.deliveryDays),
    ...(payload.note?.trim() ? { note: payload.note.trim() } : {}),
  };
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to submit proposal (${res.status})`));
  }
  return await res.json();
}

export async function getMyProposals(
  token: string | null,
  apiBaseUrl: string,
  page = 1,
  pageSize = 20
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/proposals/mine?page=${page}&pageSize=${pageSize}`, apiBaseUrl);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load proposals (${res.status})`));
  }
  return await res.json();
}

export async function withdrawSellerProposal(
  token: string | null,
  apiBaseUrl: string,
  proposalId: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/proposals/${proposalId}`, apiBaseUrl);
  const res = await fetch(url, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to withdraw proposal (${res.status})`));
  }
  return { id: proposalId, status: 'Withdrawn', success: true };
}

// ============================================================================
// §13 F10: Notifications APIs
// ============================================================================

export async function fetchUserNotifications(
  token: string | null,
  apiBaseUrl: string,
  unreadOnly = false,
  page = 1,
  pageSize = 30
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(
    `/api/v1/notifications?unreadOnly=${unreadOnly ? 'true' : 'false'}&page=${page}&pageSize=${pageSize}`,
    apiBaseUrl
  );
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to load notifications (${res.status})`));
  }
  return await res.json();
}

export async function markNotificationRead(
  token: string | null,
  apiBaseUrl: string,
  id: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl(`/api/v1/notifications/${id}/read`, apiBaseUrl);
  const res = await fetch(url, { method: 'PUT', headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to mark notification read (${res.status})`));
  }
  return { id, isRead: true };
}

export async function markAllNotificationsRead(
  token: string | null,
  apiBaseUrl: string
) {
  const headers = await getAuthHeaders(token);
  const url = getApiUrl('/api/v1/notifications/read-all', apiBaseUrl);
  const res = await fetch(url, { method: 'PUT', headers });
  if (!res.ok) {
    throw new Error(await parseApiError(res, `Failed to mark all notifications read (${res.status})`));
  }
  return { success: true };
}

