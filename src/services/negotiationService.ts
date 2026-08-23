import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

// Financial & Business Logic Constants
export const SERVICE_CHARGE_PERCENT = 2.5;
export const DOWNPAYMENT_STANDARD_PERCENT = 10;
export const DOWNPAYMENT_ENTERPRISE_PERCENT = 30;
export const DOWNPAYMENT_TIMER_SECONDS = 3600; // 1 Hour Timer

export interface DealFinancials {
  subtotal: number;
  serviceCharge: number;
  totalDealValue: number;
  downpaymentPercent: number;
  downpaymentRequired: number;
  remainingBalance: number;
}

export function calculateDealMetrics(
  pricePerUnit: number,
  quantity: number,
  isEnterprise: boolean = false
): DealFinancials {
  const subtotal = pricePerUnit * quantity;
  const serviceCharge = (subtotal * SERVICE_CHARGE_PERCENT) / 100;
  const totalDealValue = subtotal + serviceCharge;
  const downpaymentPercent = isEnterprise ? DOWNPAYMENT_ENTERPRISE_PERCENT : DOWNPAYMENT_STANDARD_PERCENT;
  const downpaymentRequired = (totalDealValue * downpaymentPercent) / 100;
  const remainingBalance = totalDealValue - downpaymentRequired;

  return {
    subtotal,
    serviceCharge,
    totalDealValue,
    downpaymentPercent,
    downpaymentRequired,
    remainingBalance,
  };
}

export interface BidActionPermissions {
  canAccept: boolean;
  canCounter: boolean;
  canReject: boolean;
  canPayDownpayment: boolean;
  counterButtonText: string;
  statusMessage: string;
}

export function getBidActionPermissions(
  bid: {
    status?: string;
    buyerId?: string;
    sellerId?: string;
    latestOfferSenderId?: string;
    senderRole?: string;
    counterBy?: string;
  } | null | undefined,
  currentUserId: string = '',
  userRole: 'Buyer' | 'Seller' | 'Admin' = 'Buyer'
): BidActionPermissions {
  if (!bid) {
    return {
      canAccept: false,
      canCounter: false,
      canReject: false,
      canPayDownpayment: false,
      counterButtonText: 'Counter Offer',
      statusMessage: 'No active bid',
    };
  }

  const rawStatus = String(bid.status || 'Pending').trim();
  const statusClean = rawStatus.toLowerCase().replace(/[^a-z]/g, '');

  // Terminal states - no negotiation actions allowed
  if (['accepted', 'partiallyaccepted', 'declined', 'rejected', 'expired', 'cancelled', 'settled', 'sold'].includes(statusClean)) {
    const isAccepted = statusClean === 'accepted' || statusClean === 'partiallyaccepted';
    return {
      canAccept: false,
      canCounter: false,
      canReject: false,
      canPayDownpayment: isAccepted && userRole === 'Buyer',
      counterButtonText: 'Counter Offer',
      statusMessage: isAccepted ? 'Awaiting Downpayment' : rawStatus,
    };
  }

  // Determine if the current user sent the latest active offer
  let isLatestOfferOwn = false;

  if (bid.latestOfferSenderId && currentUserId) {
    isLatestOfferOwn = String(bid.latestOfferSenderId).toLowerCase() === String(currentUserId).toLowerCase();
  } else if (bid.counterBy) {
    const counterByClean = String(bid.counterBy).toLowerCase();
    isLatestOfferOwn = (userRole.toLowerCase() === counterByClean);
  } else if (bid.senderRole) {
    isLatestOfferOwn = (userRole.toLowerCase() === String(bid.senderRole).toLowerCase());
  } else if (statusClean === 'pending' || statusClean === 'open') {
    // For pending bid, Buyer is the sender of the initial bid
    isLatestOfferOwn = userRole === 'Buyer';
  } else if (statusClean.includes('sellercounter')) {
    isLatestOfferOwn = userRole === 'Seller';
  } else if (statusClean.includes('buyercounter')) {
    isLatestOfferOwn = userRole === 'Buyer';
  }

  if (isLatestOfferOwn) {
    // Current user placed the latest offer/counter -> Must wait for counterparty
    return {
      canAccept: false,
      canCounter: false,
      canReject: false,
      canPayDownpayment: false,
      counterButtonText: 'Counter Offer',
      statusMessage: 'Awaiting Counterparty Response',
    };
  } else {
    // Current user received the latest offer/counter -> Can Accept, Counter Again, or Reject
    const isCounterState = statusClean.includes('counter') || statusClean === 'negotiating';
    return {
      canAccept: true,
      canCounter: true,
      canReject: true,
      canPayDownpayment: false,
      counterButtonText: isCounterState ? 'Counter Again' : 'Counter Offer',
      statusMessage: 'Response Required',
    };
  }
}

export interface PlaceBidPayload {
  listingId: string;
  pricePerUnit: number;
  quantityRequested: number;
  note?: string;
}

export interface DirectPurchasePayload {
  listingId: string;
  pricePerUnit: number;
  quantity: number;
}

export interface AdminPlaceBidPayload {
  listingId: string;
  buyerId: string;
  pricePerUnit: number;
  quantityRequested: number;
  note?: string;
}

export interface SubmitProposalPayload {
  requestId: string;
  pricePerUnit: number;
  quantityOffered: number;
  deliveryInfo?: string;
  note?: string;
}

export interface OfferPayload {
  pricePerUnit: number;
  quantity: number;
  note?: string;
}

export interface CounterBidPayload {
  pricePerUnit: number;
  quantity: number;
}

export interface SettleDownpaymentPayload {
  transactionId: string;
  paymentMethod: string;
  remarks?: string;
}

export interface AdminApproveDownpaymentPayload {
  amount: number;
  transactionId: string;
  transactionDate?: string;
  paymentMethod: string;
  remarks?: string;
}

// 1. Place a Bid (Buyer) - POST /api/v1/bids
export async function placeBid(token: string | null, apiBaseUrl: string, payload: PlaceBidPayload) {
  const url = getApiUrl('/api/v1/bids', apiBaseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const bodyData = {
    listingId: String(payload.listingId),
    pricePerUnit: Number(payload.pricePerUnit),
    quantityRequested: Number(payload.quantityRequested),
    ...(payload.note ? { note: String(payload.note).trim() } : {}),
  };

  console.log(`[negotiationService] 🚀 POST /api/v1/bids to ${url}`, bodyData);

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(bodyData),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.warn(`[negotiationService] ❌ POST /api/v1/bids failed status ${res.status}:`, errText);
    throw new Error(`Failed to place bid (${res.status}): ${errText}`);
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await res.json();
  }
  const text = await res.text();
  return text ? { message: text } : { success: true };
}

// Get Logged In Seller Bids Received - GET /api/v1/bids/received?listingId={listingId}&page=1&pageSize=100
export async function getReceivedBids(token: string | null, apiBaseUrl: string, listingId?: string, page = 1, pageSize = 100) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const queryParams = [];
  if (listingId) queryParams.push(`listingId=${encodeURIComponent(listingId)}`);
  queryParams.push(`page=${page}`);
  queryParams.push(`pageSize=${pageSize}`);
  const queryString = `?${queryParams.join('&')}`;

  let url = getApiUrl(`/api/v1/bids/received${queryString}`, apiBaseUrl);
  console.log(`[negotiationService] 🚀 GET /api/v1/bids/received${queryString}`);
  let res = await fetch(url, { headers });

  if (!res.ok && listingId) {
    url = getApiUrl(`/api/v1/bids/listing/${listingId}`, apiBaseUrl);
    console.log(`[negotiationService] 🔄 Fallback GET /api/v1/bids/listing/${listingId}`);
    res = await fetch(url, { headers });
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch received bids (${res.status}): ${errText}`);
  }
  const data = await res.json();
  console.log(`[negotiationService] 📥 Response from /api/v1/bids/received${queryString}:`, JSON.stringify(data, null, 2));
  return data;
}

// Get Bids for a Specific Listing - GET /api/v1/bids/received?listingId={listingId}&page=1&pageSize=100 with fallbacks
export async function getBidsForListing(token: string | null, apiBaseUrl: string, listingId: string) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  let url = getApiUrl(`/api/v1/bids/received?listingId=${encodeURIComponent(listingId)}&page=1&pageSize=100`, apiBaseUrl);
  console.log(`[negotiationService] 🚀 GET /api/v1/bids/received?listingId=${listingId}&page=1&pageSize=100`);
  let res = await fetch(url, { headers });

  if (!res.ok) {
    url = getApiUrl(`/api/v1/bids/listing/${listingId}`, apiBaseUrl);
    console.log(`[negotiationService] 🔄 Fallback GET /api/v1/bids/listing/${listingId}`);
    res = await fetch(url, { headers });
  }

  if (!res.ok) {
    url = getApiUrl(`/api/v1/listings/${listingId}/negotiation`, apiBaseUrl);
    console.log(`[negotiationService] 🔄 Fallback GET /api/v1/listings/${listingId}/negotiation`);
    res = await fetch(url, { headers });
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch listing bids (${res.status}): ${errText}`);
  }
  const data = await res.json();
  console.log(`[negotiationService] 📥 Response from GET listing bids:`, JSON.stringify(data, null, 2));
  return data;
}

// Get Logged In Buyer Bids - GET /api/v1/bids/mine?listingId={listingId}
export async function getMyBids(token: string | null, apiBaseUrl: string, listingId?: string) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const query = listingId ? `?listingId=${encodeURIComponent(listingId)}` : '';
  const url = getApiUrl(`/api/v1/bids/mine${query}`, apiBaseUrl);
  console.log(`[negotiationService] 🚀 GET /api/v1/bids/mine${query}`);
  const res = await fetch(url, { headers });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch my bids (${res.status}): ${errText}`);
  }
  const data = await res.json();
  console.log(`[negotiationService] 📥 Response from /api/v1/bids/mine${query}:`, JSON.stringify(data, null, 2));
  return data;
}

// 2. Submit Bid on Behalf of Buyer (Admin) - POST /api/v1/admin/bids
export async function placeAdminBid(token: string | null, apiBaseUrl: string, payload: AdminPlaceBidPayload) {
  const url = getApiUrl('/api/v1/admin/bids', apiBaseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to submit admin bid (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 3. Submit Proposal for Buyer Request (Seller) - POST /api/v1/proposals
export async function submitProposal(token: string | null, apiBaseUrl: string, payload: SubmitProposalPayload) {
  const url = getApiUrl('/api/v1/proposals', apiBaseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to submit proposal (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 4. Get / Initialize Negotiation Thread - GET /api/v1/negotiation/thread/{sourceType}/{sourceId}
// sourceType: 1 = Bid, 2 = Proposal
export async function getNegotiationThread(
  token: string | null,
  apiBaseUrl: string,
  sourceType: 1 | 2,
  sourceId: string
) {
  const url = getApiUrl(`/api/v1/negotiation/thread/${sourceType}/${sourceId}`, apiBaseUrl);
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to get negotiation thread (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 5. Fetch Thread Messages History - GET /api/v1/negotiation/thread/{threadId}/messages
export async function fetchThreadMessages(
  token: string | null,
  apiBaseUrl: string,
  threadId: string,
  page: number = 1,
  pageSize: number = 100
) {
  const url = getApiUrl(`/api/v1/negotiation/thread/${threadId}/messages?page=${page}&pageSize=${pageSize}`, apiBaseUrl);
  console.log(`[negotiationService] 🚀 GET /api/v1/negotiation/thread/${threadId}/messages?page=${page}&pageSize=${pageSize}`);
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch thread messages (${res.status}): ${errText}`);
  }
  const data = await res.json();
  console.log(`[negotiationService] 📥 Response from GET thread messages:`, JSON.stringify(data, null, 2));
  return data;
}
export const getThreadMessages = fetchThreadMessages;

// 6. Send Text Message - POST /api/v1/negotiation/thread/{threadId}/message
export async function sendTextMessage(
  token: string | null,
  apiBaseUrl: string,
  threadId: string,
  text: string
) {
  const url = getApiUrl(`/api/v1/negotiation/thread/${threadId}/message`, apiBaseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to send message (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 7. Submit Formal Offer - POST /api/v1/negotiation/thread/{threadId}/offer
export async function submitFormalOffer(
  token: string | null,
  apiBaseUrl: string,
  threadId: string,
  offer: OfferPayload
) {
  const url = getApiUrl(`/api/v1/negotiation/thread/${threadId}/offer`, apiBaseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(offer),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to submit formal offer (${res.status}): ${errText}`);
  }
  return await res.json();
}

// Counter a Bid (Seller or Buyer) - POST /api/v1/bids/{id}/counter
export async function counterBid(
  token: string | null,
  apiBaseUrl: string,
  bidId: string,
  payload: CounterBidPayload
) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const url = getApiUrl(`/api/v1/bids/${bidId}/counter`, apiBaseUrl);
  const bodyData = {
    pricePerUnit: Number(payload.pricePerUnit),
    quantity: Number(payload.quantity),
  };

  console.log(`[negotiationService] 🚀 POST /api/v1/bids/${bidId}/counter to ${url}`, bodyData);

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(bodyData),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.warn(`[negotiationService] ❌ POST /api/v1/bids/${bidId}/counter status ${res.status}:`, errText);
    throw new Error(`Failed to place counter bid (${res.status}): ${errText}`);
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await res.json();
  }
  const text = await res.text();
  return text ? { message: text } : { success: true };
}

// Get Bid Negotiation History - GET /api/v1/bids/{id}/history
export async function getBidHistory(token: string | null, apiBaseUrl: string, bidId: string) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const url = getApiUrl(`/api/v1/bids/${bidId}/history`, apiBaseUrl);
  console.log(`[negotiationService] 🚀 GET /api/v1/bids/${bidId}/history`);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch bid history (${res.status}): ${errText}`);
  }
  return await res.json();
}

// Accept a Bid - POST /api/v1/bids/{id}/accept
export async function acceptBidApi(token: string | null, apiBaseUrl: string, bidId: string, confirmPartialQuantity: boolean = false) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const query = confirmPartialQuantity ? '?confirmPartialQuantity=true' : '';
  const url = getApiUrl(`/api/v1/bids/${bidId}/accept${query}`, apiBaseUrl);
  console.log(`[negotiationService] 🚀 POST /api/v1/bids/${bidId}/accept`);
  const res = await fetch(url, { method: 'POST', headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to accept bid (${res.status}): ${errText}`);
  }
  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await res.json();
  }
  const text = await res.text();
  return text ? { message: text } : { success: true };
}

// Decline a Bid - POST /api/v1/bids/{id}/decline
export async function declineBidApi(token: string | null, apiBaseUrl: string, bidId: string) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const url = getApiUrl(`/api/v1/bids/${bidId}/decline`, apiBaseUrl);
  console.log(`[negotiationService] 🚀 POST /api/v1/bids/${bidId}/decline`);
  const res = await fetch(url, { method: 'POST', headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to decline bid (${res.status}): ${errText}`);
  }
  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await res.json();
  }
  const text = await res.text();
  return text ? { message: text } : { success: true };
}

// 8. Counter an Existing Offer - PUT /api/v1/negotiation/thread/{threadId}/offer/{messageId}/counter
export async function counterOffer(
  token: string | null,
  apiBaseUrl: string,
  threadId: string,
  messageId: string,
  offer: OfferPayload
) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const cleanThreadId = String(threadId).replace(/^bid-?/i, '').replace(/^#/g, '').trim();
  const cleanMessageId = String(messageId).replace(/^bid-?/i, '').replace(/^#/g, '').trim();

  const url = getApiUrl(`/api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanMessageId}/counter`, apiBaseUrl);

  const bodyData = {
    pricePerUnit: Number(offer.pricePerUnit),
    quantity: Number(offer.quantity ?? 1),
    ...(offer.note ? { note: String(offer.note).trim() } : {}),
  };

  console.log(`[negotiationService] 🚀 PUT /api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanMessageId}/counter`, bodyData);

  const res = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify(bodyData),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.warn(`[negotiationService] ❌ PUT /api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanMessageId}/counter failed status ${res.status}:`, errText);
    throw new Error(`Failed to counter offer (${res.status}): ${errText}`);
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    const data = await res.json();
    console.log(`[negotiationService] 📥 Response from PUT counter offer:`, JSON.stringify(data, null, 2));
    return data;
  }
  const text = await res.text();
  return text ? { message: text } : { success: true };
}

// 9. Accept Offer (with Partial Quantity Confirmation) - PUT /api/v1/negotiation/thread/{threadId}/offer/{messageId}/accept
// 9. Accept Offer (with Partial Quantity Confirmation) - PUT /api/v1/negotiation/thread/{threadId}/offer/{messageId}/accept
export async function acceptOffer(
  token: string | null,
  apiBaseUrl: string,
  threadId: string,
  messageId: string,
  confirmPartialQuantity: boolean = false
) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const cleanThreadId = String(threadId).replace(/^bid-?/i, '').replace(/^#/g, '').trim();
  const cleanMessageId = String(messageId).replace(/^bid-?/i, '').replace(/^#/g, '').trim();

  const query = confirmPartialQuantity ? '?confirmPartialQuantity=true' : '';
  const url = getApiUrl(`/api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanMessageId}/accept${query}`, apiBaseUrl);

  console.log(`[negotiationService] 🚀 PUT /api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanMessageId}/accept${query}`);

  const res = await fetch(url, {
    method: 'PUT',
    headers,
  });

  if (res.status === 409) {
    const errJson = await res.json().catch(() => ({ message: 'Stock availability conflict' }));
    return {
      success: false,
      isConflict: true,
      statusCode: 409,
      message: errJson.message || 'Requested quantity exceeds available stock',
    };
  }

  if (!res.ok) {
    const errText = await res.text();
    console.warn(`[negotiationService] ❌ PUT accept offer failed status ${res.status}:`, errText);
    throw new Error(`Failed to accept offer (${res.status}): ${errText}`);
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    const data = await res.json();
    console.log(`[negotiationService] 📥 Response from PUT accept offer:`, JSON.stringify(data, null, 2));
    return data;
  }
  const text = await res.text();
  return text ? { message: text } : { success: true };
}

// 10. Reject Offer - PUT /api/v1/negotiation/thread/{threadId}/offer/{messageId}/reject
export async function rejectOffer(
  token: string | null,
  apiBaseUrl: string,
  threadId: string,
  messageId: string
) {
  let activeToken = token;
  if (!activeToken) {
    activeToken =
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

  const cleanThreadId = String(threadId).replace(/^bid-?/i, '').replace(/^#/g, '').trim();
  const cleanMessageId = String(messageId).replace(/^bid-?/i, '').replace(/^#/g, '').trim();

  const url = getApiUrl(`/api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanMessageId}/reject`, apiBaseUrl);

  console.log(`[negotiationService] 🚀 PUT /api/v1/negotiation/thread/${cleanThreadId}/offer/${cleanMessageId}/reject`);

  const res = await fetch(url, {
    method: 'PUT',
    headers,
  });

  if (!res.ok) {
    const errText = await res.text();
    console.warn(`[negotiationService] ❌ PUT reject offer failed status ${res.status}:`, errText);
    throw new Error(`Failed to reject offer (${res.status}): ${errText}`);
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    const data = await res.json();
    console.log(`[negotiationService] 📥 Response from PUT reject offer:`, JSON.stringify(data, null, 2));
    return data;
  }
  const text = await res.text();
  return text ? { message: text } : { success: true };
}

// 11. Confirm Transaction Contract - POST /api/v1/negotiation/thread/{threadId}/confirm
export async function confirmContract(
  token: string | null,
  apiBaseUrl: string,
  threadId: string
) {
  const url = getApiUrl(`/api/v1/negotiation/thread/${threadId}/confirm`, apiBaseUrl);
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to confirm contract (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 12. Buyer Settle Downpayment - PUT /api/v1/invoices/bid/{bidId}/settle
export async function settleDownpayment(
  token: string | null,
  apiBaseUrl: string,
  bidId: string,
  payload: SettleDownpaymentPayload
) {
  const url = getApiUrl(`/api/v1/invoices/bid/${bidId}/settle`, apiBaseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to settle downpayment (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 13. Admin Record / Approve Pending Downpayment - POST /api/v1/admin/deals/{dealId}/downpayment
export async function adminApproveDownpayment(
  token: string | null,
  apiBaseUrl: string,
  dealId: string,
  payload: AdminApproveDownpaymentPayload
) {
  const url = getApiUrl(`/api/v1/admin/deals/${dealId}/downpayment`, apiBaseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to approve downpayment (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 14. Expire Unpaid Deal - POST /api/v1/deals/{dealId}/expire
export async function expireDeal(
  token: string | null,
  apiBaseUrl: string,
  dealId: string
) {
  const url = getApiUrl(`/api/v1/deals/${dealId}/expire`, apiBaseUrl);
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to expire deal (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 15. Direct Purchase (Buy Now) - POST /api/v1/direct-purchases
export async function placeDirectPurchase(
  token: string | null,
  apiBaseUrl: string,
  payload: DirectPurchasePayload
) {
  const url = getApiUrl('/api/v1/direct-purchases', apiBaseUrl);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to execute direct purchase (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 16. Get Buyer Top Requests - GET /api/v1/requests/mine/top
export async function getTopBuyerRequests(token: string | null, apiBaseUrl: string) {
  const url = getApiUrl('/api/v1/requests/mine/top', apiBaseUrl);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch top requests (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 17. Get Seller Top Listings - GET /api/v1/listings/mine/top
export async function getTopSellerListings(token: string | null, apiBaseUrl: string) {
  const url = getApiUrl('/api/v1/listings/mine/top', apiBaseUrl);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch top listings (${res.status}): ${errText}`);
  }
  return await res.json();
}

// 18. Get Listing Negotiation Context - GET /api/v1/listings/{id}/negotiation
export async function getListingNegotiation(token: string | null, apiBaseUrl: string, listingId: string) {
  const url = getApiUrl(`/api/v1/listings/${listingId}/negotiation`, apiBaseUrl);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch listing negotiation (${res.status}): ${errText}`);
  }
  return await res.json();
}
