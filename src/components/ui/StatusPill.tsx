import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { STATUS_PILL } from '../../constants/tokens';
import { useT } from '../../i18n';

interface Props {
  status?: any;
  role?: 'seller' | 'buyer';
}

export const StatusPill: React.FC<Props> = ({ status, role = 'seller' }) => {
  const t = useT();
  const rawStr = String(status ?? '').trim();
  const lowerStr = rawStr.toLowerCase();
  const cleanStr = lowerStr.replace(/[\s_-]/g, '');

  // Direct lookup in STATUS_PILL by clean string / lower string / raw string / number
  let theme =
    (STATUS_PILL as any)[cleanStr] ??
    (STATUS_PILL as any)[lowerStr] ??
    (STATUS_PILL as any)[rawStr] ??
    (STATUS_PILL as any)[Number(rawStr)];

  // Fallback pattern matching if direct key wasn't found
  if (!theme) {
    if (cleanStr.includes('pending') || cleanStr.includes('submit') || cleanStr.includes('approval') || cleanStr === '2') {
      theme = STATUS_PILL.pendingapproval;
    } else if (cleanStr.includes('counter') || cleanStr.includes('negotiat') || cleanStr.includes('offer')) {
      theme = STATUS_PILL.negotiating;
    } else if (cleanStr.includes('awaitingdownpayment')) {
      theme = STATUS_PILL.awaitingdownpayment;
    } else if (cleanStr.includes('live') || cleanStr.includes('active') || cleanStr.includes('published') || cleanStr === '3') {
      theme = STATUS_PILL.live;
    } else if (cleanStr.includes('accept') || cleanStr.includes('settle') || cleanStr.includes('paid') || cleanStr.includes('confirm')) {
      theme = STATUS_PILL.accepted;
    } else if (cleanStr.includes('draft') || cleanStr === '1') {
      theme = STATUS_PILL.draft;
    } else if (cleanStr.includes('reject') || cleanStr.includes('declin') || cleanStr.includes('disput') || cleanStr === '4') {
      theme = STATUS_PILL.rejected;
    } else if (cleanStr.includes('partially') || cleanStr === '5') {
      theme = STATUS_PILL.partiallyallocated;
    } else if (cleanStr.includes('sold') || cleanStr === '6') {
      theme = STATUS_PILL.soldout;
    } else if (cleanStr.includes('expire') || cleanStr === '7') {
      theme = STATUS_PILL.expired;
    } else if (cleanStr.includes('cancel') || cleanStr.includes('withdraw') || cleanStr === '8') {
      theme = STATUS_PILL.cancelled;
    } else {
      theme = STATUS_PILL.live;
    }
  }

  // Format Human-Readable Label per SELLER_JOURNEY_SPEC.md §2.3
  let label = rawStr;
  if (cleanStr === '1' || cleanStr === 'draft') {
    label = 'Draft';
  } else if (cleanStr === '2' || cleanStr === 'pendingapproval' || cleanStr === 'submittedforapproval' || cleanStr === 'submitted') {
    label = 'Pending Approval';
  } else if (cleanStr === 'pending') {
    label = 'Pending';
  } else if (cleanStr === '3' || cleanStr === 'live' || cleanStr === 'active' || cleanStr === 'published') {
    label = 'Live';
  } else if (cleanStr === '4' || cleanStr === 'rejected') {
    label = 'Rejected';
  } else if (cleanStr === '5' || cleanStr === 'partiallyallocated' || cleanStr === 'partiallysold') {
    label = 'Partially Sold';
  } else if (cleanStr === 'partiallyfulfilled' || cleanStr === 'partiallyfilled') {
    label = 'Partially Filled';
  } else if (cleanStr === 'fulfilled') {
    label = 'Fulfilled';
  } else if (cleanStr === 'claimed') {
    label = 'Verification Pending';
  } else if (cleanStr === 'insufficientquantity') {
    label = 'Quantity Unavailable';
  } else if (cleanStr === 'partiallyaccepted') {
    label = 'Partially Accepted';
  } else if (cleanStr === '6' || cleanStr === 'soldout' || cleanStr === 'sold') {
    label = 'Sold Out';
  } else if (cleanStr === '7' || cleanStr === 'expired') {
    label = 'Expired';
  } else if (cleanStr === '8' || cleanStr === 'cancelled' || cleanStr === 'canceled') {
    label = 'Cancelled';
  } else if (cleanStr === 'withdrawn') {
    label = 'Withdrawn';
  } else if (cleanStr === 'counteredbyseller') {
    label = role === 'seller' ? 'Countered by you' : 'Countered by seller';
  } else if (cleanStr === 'counteredbybuyer') {
    label = role === 'seller' ? 'Countered by buyer' : 'Countered by you';
  } else if (cleanStr === 'awaitingdownpayment') {
    label = 'Awaiting Downpayment';
  } else if (cleanStr === 'downpaymentpaid' || cleanStr === 'confirmed') {
    label = 'Confirmed';
  } else if (cleanStr === 'settled' || cleanStr === 'paid') {
    label = 'Settled';
  } else if (cleanStr === 'disputed') {
    label = 'Disputed';
  } else if (rawStr) {
    label = rawStr
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/_/g, ' ');
    label = label.charAt(0).toUpperCase() + label.slice(1);
  } else {
    label = 'Live';
  }

  return (
    <View style={[styles.pill, { backgroundColor: theme.bg }]}>
      <View style={[styles.dot, { backgroundColor: theme.dot }]} />
      <Text style={[styles.label, { color: theme.text }]}>{t(label)}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  label: { fontSize: 11, fontWeight: '600', letterSpacing: 0.2 },
});
