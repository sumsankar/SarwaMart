export const MOCK_USER_SELLER = {
  id: 'u_001', name: 'Ravi Kumar', phone: '+91 98765 43210',
  role: 'seller' as const, type: 'individual', status: 'approved',
  rating: 4.8, deals: 43, memberSince: 'Nov 2023', region: 'West Godavari, AP',
};

export const MOCK_USER_BUYER = {
  id: 'u_002', name: 'Priya Nair', phone: '+91 87654 32109',
  role: 'buyer' as const, type: 'individual', status: 'approved',
  rating: 4.6, deals: 28, memberSince: 'Jan 2024', region: 'Hyderabad, AP',
};

export const SELLER_ITEMS: any[] = [];

const PRODUCT_ICON_BY_CATEGORY: Record<string, string> = {
  fish: '🐟', prawn: '🦐', crab: '🦀', lobster: '🦞', squid: '🦑',
};
export const productIcon = (sub: string) => PRODUCT_ICON_BY_CATEGORY[String(sub || '').toLowerCase()] ?? '🐠';

export const BUYER_REQUESTS: any[] = [];

export interface BuyerBidItem {
  id: number | string;
  itemId: number | string;
  item: string;
  seller: string;
  price: string;
  priceNum: number;
  qty: string;
  status: string;
  time: string;
  placedAt: string;
  img: string;
  exchanges: number;
  counterPrice?: string;
  counterPriceNum?: number;
  counterQty?: string;
  counterQtyNum?: number;
  counterTotal?: string;
  counterBy?: string;
  counterNote?: string;
}

export const MY_BIDS: BuyerBidItem[] = [];

export function getMyBidForItem(itemId: number | string) {
  return MY_BIDS.find(b => String(b.itemId) === String(itemId)) ?? null;
}

export function addMyBid(newBid: {
  itemId: number | string;
  item: string;
  seller?: string;
  price: string;
  priceNum: number;
  qty: string;
  status?: string;
  img?: string;
}) {
  const existingIdx = MY_BIDS.findIndex(b => String(b.itemId) === String(newBid.itemId));
  const newEntry = {
    id: Date.now(),
    itemId: newBid.itemId,
    item: newBid.item,
    seller: newBid.seller || 'Seller #2031',
    price: newBid.price,
    priceNum: newBid.priceNum,
    qty: newBid.qty,
    status: newBid.status || 'pending',
    time: 'Just now',
    placedAt: 'Just now',
    img: newBid.img || '🐟',
    exchanges: 0,
  };
  if (existingIdx >= 0) {
    MY_BIDS[existingIdx] = { ...MY_BIDS[existingIdx], ...newEntry };
  } else {
    MY_BIDS.unshift(newEntry);
  }
  return newEntry;
}

export const MY_REQUESTS: any[] = [];

export interface Proposal {
  id: number;
  sellerName: string;
  sellerRegion: string;
  sellerRating: number;
  sellerDeals: number;
  sellerVerified: boolean;
  delivery: string;
  price: string;
  priceNum: number;
  qty: string;
  note: string;
  time?: string;
  status: 'pending' | 'accepted' | 'declined' | 'countered';
}

export function proposalsForRequest(req: any): Proposal[] {
  return [];
}

export interface Invoice {
  id: string;
  party: string;
  product: string;
  amount: string;
  amountNum: number;
  status: 'settled' | 'pending' | 'overdue' | 'disputed';
  date: string;
  dueIn: string;
  direction: 'receivable' | 'payable';
  source: 'bid' | 'request';
  forRole?: 'seller' | 'buyer';
  invoiceNumber?: string;
  raw?: any;
}

export const BUYER_INVOICES: Invoice[] = [];
export const SELLER_INVOICES: Invoice[] = [];
export const MOCK_INVOICES: Invoice[] = [];

export interface MyProposal {
  id: number;
  requestId: number;
  price: string;
  priceNum: number;
  qty: string;
  note: string;
  status: 'pending' | 'accepted' | 'declined' | 'countered' | 'expired' | 'negotiating';
  time: string;
  placedAt: string;
  exchanges: number;
}

export const MY_PROPOSALS: MyProposal[] = [];

export const getMyProposalForRequest = (requestId: number) => MY_PROPOSALS.find(p => p.requestId === requestId) ?? null;

export interface ItemBid {
  id: number;
  realId?: string;
  threadId?: string;
  bidId?: string;
  raw?: any;
  negotiationMessagesCount?: number;
  itemId: number;
  buyerName: string;
  anonymizedBuyer?: string;
  buyerRegion: string;
  buyerRating: number;
  buyerDeals: number;
  buyerVerified: boolean;
  price: string;
  priceNum: number;
  qty: string;
  totalAmount: string;
  totalAmountNum: number;
  note: string;
  time: string;
  status: 'pending' | 'negotiating' | 'accepted' | 'declined' | 'countered' | 'seller_countered' | 'buyer_countered';
  exchanges: number;
  counterPrice?: string;
  counterPriceNum?: number;
  counterQty?: string;
  counterQtyNum?: number;
  counterTotal?: string;
  counterBy?: string;
  counterNote?: string;
}

export function bidsForItem(item: any): ItemBid[] {
  return [];
}

export const invoicesForRole = (role: 'buyer' | 'seller') => MOCK_INVOICES.filter(i => i.forRole === role);

export const MOCK_NOTIFICATIONS: any[] = [];

export const SELLER_BANNERS: any[] = [];
export const BUYER_BANNERS: any[] = [];
export const PUBLIC_BANNERS: any[] = [];

export const NEGOTIATION_THREAD: any[] = [];
