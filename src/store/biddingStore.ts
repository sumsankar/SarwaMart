import { create } from 'zustand';
import {
  placeBid,
  counterBid,
  acceptBidApi,
  declineBidApi,
  getMyBids,
  settleDownpayment,
  expireDeal,
  PlaceBidPayload,
  CounterBidPayload,
  SettleDownpaymentPayload,
} from '../services/negotiationService';

export interface BidItem {
  id: string;
  listingId: string;
  listingName?: string;
  buyerId?: string;
  pricePerUnit: number;
  quantity: number;
  status: 'Pending' | 'Negotiating' | 'Countered' | 'Accepted' | 'Declined' | 'Expired' | 'Cancelled' | 'PartiallyAccepted' | 'Settled';
  counterPricePerUnit?: number;
  counterQuantity?: number;
  counterBy?: string;
  counterNote?: string;
  latestOfferSenderId?: string;
  acceptedAt?: string;
  createdAt: string;
}

interface BiddingState {
  myBids: BidItem[];
  loading: boolean;
  error: string | null;
  fetchMyBids: (
    token: string | null,
    apiBaseUrl: string,
    params?: { listingId?: string; status?: string; page?: number; pageSize?: number }
  ) => Promise<void>;
  placeBid: (token: string | null, apiBaseUrl: string, payload: PlaceBidPayload) => Promise<boolean>;
  counterBid: (token: string | null, apiBaseUrl: string, bidId: string, payload: CounterBidPayload) => Promise<boolean>;
  acceptBid: (token: string | null, apiBaseUrl: string, bidId: string, confirmPartial?: boolean) => Promise<boolean>;
  declineBid: (token: string | null, apiBaseUrl: string, bidId: string) => Promise<boolean>;
  settleDownpayment: (token: string | null, apiBaseUrl: string, bidId: string, payload: SettleDownpaymentPayload) => Promise<boolean>;
  expireDeal: (token: string | null, apiBaseUrl: string, dealId: string) => Promise<boolean>;
}

export const useBiddingStore = create<BiddingState>((set, get) => ({
  myBids: [],
  loading: false,
  error: null,

  fetchMyBids: async (token, apiBaseUrl, params) => {
    set({ loading: true, error: null });
    try {
      const data = await getMyBids(token, apiBaseUrl, params?.listingId);
      const rawList = Array.isArray(data) ? data : data?.items || data?.bids || data?.data || [];
      set({ myBids: rawList });
    } catch (err: any) {
      console.error('[biddingStore] Failed to fetch my bids:', err);
      set({ error: err.message || 'Failed to fetch bids' });
    } finally {
      set({ loading: false });
    }
  },

  placeBid: async (token, apiBaseUrl, payload) => {
    try {
      await placeBid(token, apiBaseUrl, payload);
      await get().fetchMyBids(token, apiBaseUrl, { listingId: payload.listingId });
      return true;
    } catch (err: any) {
      console.error('[biddingStore] Failed to place bid:', err);
      return false;
    }
  },

  counterBid: async (token, apiBaseUrl, bidId, payload) => {
    try {
      await counterBid(token, apiBaseUrl, bidId, payload);
      await get().fetchMyBids(token, apiBaseUrl);
      return true;
    } catch (err: any) {
      console.error('[biddingStore] Failed to counter bid:', err);
      return false;
    }
  },

  acceptBid: async (token, apiBaseUrl, bidId, confirmPartial = false) => {
    try {
      await acceptBidApi(token, apiBaseUrl, bidId, confirmPartial);
      await get().fetchMyBids(token, apiBaseUrl);
      return true;
    } catch (err: any) {
      console.error('[biddingStore] Failed to accept bid:', err);
      return false;
    }
  },

  declineBid: async (token, apiBaseUrl, bidId) => {
    try {
      await declineBidApi(token, apiBaseUrl, bidId);
      await get().fetchMyBids(token, apiBaseUrl);
      return true;
    } catch (err: any) {
      console.error('[biddingStore] Failed to decline bid:', err);
      return false;
    }
  },

  settleDownpayment: async (token, apiBaseUrl, bidId, payload) => {
    try {
      await settleDownpayment(token, apiBaseUrl, bidId, payload);
      await get().fetchMyBids(token, apiBaseUrl);
      return true;
    } catch (err: any) {
      console.error('[biddingStore] Failed to settle downpayment:', err);
      return false;
    }
  },

  expireDeal: async (token, apiBaseUrl, dealId) => {
    try {
      await expireDeal(token, apiBaseUrl, dealId);
      await get().fetchMyBids(token, apiBaseUrl);
      return true;
    } catch (err: any) {
      console.error('[biddingStore] Failed to expire deal:', err);
      return false;
    }
  },
}));
