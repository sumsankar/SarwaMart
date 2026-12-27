import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootStackParams } from './RootNavigator';

export const navigationRef = createNavigationContainerRef<RootStackParams>();

export function navigateFromPushData(
  data?: Record<string, any> | null,
  role: 'seller' | 'buyer' = 'seller'
) {
  if (!data || !navigationRef.isReady()) return;

  const refType = String(data.referenceType || data.entityType || data.type || '').toLowerCase();
  const refId = String(data.referenceId || data.entityId || data.dealId || data.id || '').trim();
  const threadId = data.threadId ? String(data.threadId) : undefined;

  if (refType.includes('downpayment') || refType.includes('deal')) {
    if (refId) {
      navigationRef.navigate('DownpaymentDetail', { dealId: refId });
      return;
    }
    navigationRef.navigate('BuyerTabs', {
      screen: 'Payments',
      params: { initialSegment: 'Downpayments' },
    });
    return;
  }

  if (threadId || refType.includes('negotiat') || refType.includes('counter')) {
    navigationRef.navigate('Negotiation', {
      sourceType: refType.includes('proposal') ? 2 : 1,
      sourceId: refId || undefined,
      threadId,
    });
    return;
  }

  if (refType.includes('bid')) {
    if (role === 'buyer') {
      navigationRef.navigate('BuyerTabs', { screen: 'My Bids' });
    } else if (refId) {
      navigationRef.navigate('Negotiation', { sourceType: 1, sourceId: refId });
    } else {
      navigationRef.navigate('Notifications');
    }
    return;
  }

  if (refType.includes('proposal')) {
    if (role === 'seller') {
      navigationRef.navigate('SellerTabs', { screen: 'Proposals' });
    } else if (refId) {
      navigationRef.navigate('Negotiation', { sourceType: 2, sourceId: refId });
    } else {
      navigationRef.navigate('Notifications');
    }
    return;
  }

  if (refType.includes('listing')) {
    if (refId) {
      if (role === 'seller') {
        navigationRef.navigate('ItemDetailSeller', { listingId: refId });
      } else {
        navigationRef.navigate('ItemDetailBuyer', { listingId: refId });
      }
      return;
    }
  }

  if (refType.includes('request')) {
    if (refId) {
      if (role === 'buyer') {
        navigationRef.navigate('MyRequestDetail', { requestId: refId });
      } else {
        navigationRef.navigate('BuyerRequestDetail', { requestId: refId });
      }
      return;
    }
  }

  if (refType.includes('invoice')) {
    if (refId) {
      navigationRef.navigate('InvoiceDetail', { invoiceId: refId });
      return;
    }
    if (role === 'buyer') {
      navigationRef.navigate('BuyerTabs', {
        screen: 'Payments',
        params: { initialSegment: 'Invoices' },
      });
    } else {
      navigationRef.navigate('SellerTabs', {
        screen: 'Invoices',
        params: { initialSegment: 'Invoices' },
      });
    }
    return;
  }

  navigationRef.navigate('Notifications');
}
