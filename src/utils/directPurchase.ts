/**
 * Direct Sale purchases are held for the buyer's downpayment like an accepted bid: the API sends the
 * deal's downpaymentStatus (and downpaymentDueAt) on each purchase. These helpers turn that into what
 * the purchase cards show.
 */
export type PurchaseDownpaymentState = 'due' | 'verifying' | 'confirmed' | 'expired' | 'unavailable';

export function purchaseDownpaymentState(downpaymentStatus?: string | null): PurchaseDownpaymentState {
  switch (String(downpaymentStatus || '').toLowerCase()) {
    case 'pending':
      return 'due';
    case 'claimed':
      return 'verifying';
    case 'expired':
      return 'expired';
    case 'insufficientquantity':
      return 'unavailable';
    default:
      // Paid, or a purchase made before purchases needed a downpayment
      return 'confirmed';
  }
}

/** Status for StatusPill */
export function purchasePillStatus(state: PurchaseDownpaymentState): string {
  switch (state) {
    case 'due':
      return 'AwaitingDownpayment';
    case 'verifying':
      return 'Claimed';
    case 'expired':
      return 'Expired';
    case 'unavailable':
      return 'InsufficientQuantity';
    default:
      return 'Confirmed';
  }
}

export function secondsUntil(dueAt?: string | null): number {
  if (!dueAt) return 0;
  const t = new Date(dueAt).getTime();
  return isNaN(t) ? 0 : Math.max(0, Math.floor((t - Date.now()) / 1000));
}
