import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Linking } from 'react-native';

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

export interface InvoiceQueryParams {
  page?: number;
  pageSize?: number;
  direction?: string;
  status?: string;
  from?: string;
  to?: string;
  search?: string;
}

export interface InvoiceSearchBody {
  direction?: string;
  status?: string;
  from?: string;
  to?: string;
  seller?: string;
  buyer?: string;
  productName?: string;
  invoiceNumber?: string;
  amount?: number;
}

// 1. Get Invoices - GET /api/v1/invoices?page=1&pageSize=20
export async function fetchInvoices(
  token: string | null,
  apiBaseUrl: string,
  params: InvoiceQueryParams = {}
) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const queryParts: string[] = [];
  queryParts.push(`page=${params.page ?? 1}`);
  queryParts.push(`pageSize=${params.pageSize ?? 20}`);
  if (params.direction) queryParts.push(`direction=${encodeURIComponent(params.direction)}`);
  if (params.status && params.status !== 'All') queryParts.push(`status=${encodeURIComponent(params.status)}`);
  if (params.from) queryParts.push(`from=${encodeURIComponent(params.from)}`);
  if (params.to) queryParts.push(`to=${encodeURIComponent(params.to)}`);
  if (params.search && params.search.trim()) {
    queryParts.push(`search=${encodeURIComponent(params.search.trim())}`);
  }

  const url = getApiUrl(`/api/v1/invoices?${queryParts.join('&')}`, apiBaseUrl);
  console.log(`[invoiceService] 🚀 GET ${url}`);

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errText = await res.text();
    console.warn(`[invoiceService] ❌ GET /api/v1/invoices failed status ${res.status}:`, errText);
    throw new Error(`Failed to fetch invoices (${res.status}): ${errText}`);
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    const data = await res.json();
    return data;
  }
  const text = await res.text();
  return text ? { items: [], message: text } : { items: [] };
}

// 2. Get Invoice Status Counts - POST /api/v1/invoices/status-counts
export async function fetchInvoiceStatusCounts(
  token: string | null,
  apiBaseUrl: string,
  body: InvoiceSearchBody = {}
) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const url = getApiUrl('/api/v1/invoices/status-counts', apiBaseUrl);
  console.log(`[invoiceService] 🚀 POST /api/v1/invoices/status-counts`, body);

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.warn(`[invoiceService] ❌ POST /api/v1/invoices/status-counts failed status ${res.status}:`, errText);
    throw new Error(`Failed to fetch invoice status counts (${res.status}): ${errText}`);
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await res.json();
  }
  const text = await res.text();
  return text ? { message: text } : {};
}

// 3. Get Invoice Details By ID - GET /api/v1/invoices/{id}
export async function fetchInvoiceById(
  token: string | null,
  apiBaseUrl: string,
  id: string
) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const cleanId = String(id).replace(/^inv-?/i, '').replace(/^#/g, '').trim();
  const url = getApiUrl(`/api/v1/invoices/${cleanId}`, apiBaseUrl);
  console.log(`[invoiceService] 🚀 GET /api/v1/invoices/${cleanId}`);

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch invoice details (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 4. Download / Share Invoice PDF - GET /api/v1/invoices/{id}/pdf
export async function downloadInvoicePdf(
  token: string | null,
  apiBaseUrl: string,
  id: string,
  invoiceNumber?: string
): Promise<boolean> {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = {};
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const cleanId = String(id).replace(/^inv-?/i, '').replace(/^#/g, '').trim();
  const url = getApiUrl(`/api/v1/invoices/${cleanId}/pdf`, apiBaseUrl);
  console.log(`[invoiceService] 🚀 GET ${url}`);

  // On a phone the browser / PDF viewer can't send our login, so ask the API for a short-lived
  // (5-minute) link to this invoice's PDF and open that; the viewer can then save or share it.
  if (Platform.OS !== 'web') {
    const linkRes = await fetch(getApiUrl(`/api/v1/invoices/${cleanId}/pdf-link`, apiBaseUrl), {
      method: 'POST',
      headers,
    });
    if (!linkRes.ok) {
      const errJson: any = await linkRes.json().catch(() => null);
      throw new Error(
        errJson?.message || errJson?.detail || errJson?.title || `Could not download the invoice (${linkRes.status}).`
      );
    }
    const link: any = await linkRes.json().catch(() => ({}));
    if (!link?.url) throw new Error('Could not download the invoice. Please try again.');
    const pdfLink = /^https?:\/\//i.test(link.url) ? link.url : getApiUrl(link.url, apiBaseUrl);
    await Linking.openURL(pdfLink);
    return true;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Invoice PDF is not available yet (${res.status})${errText ? `: ${errText}` : ''}`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = await res.json().catch(() => ({}));
    const pdfUrl = json.url || json.pdfUrl || json.downloadUrl;
    if (pdfUrl) {
      await Linking.openURL(pdfUrl);
      return true;
    }
  }

  if (Platform.OS === 'web' && typeof (globalThis as any).document !== 'undefined') {
    const doc = (globalThis as any).document;
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = blobUrl;
    a.download = `${invoiceNumber || `Invoice-${cleanId}`}.pdf`;
    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);
    return true;
  }

  return false;
}
