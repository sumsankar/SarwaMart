import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { T } from '../../constants/tokens';
import { Icon } from './Icon';
import { useOfflineStore } from '../../store/offlineStore';
import { useAppStore } from '../../store/appStore';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export const SyncQueueModal: React.FC<Props> = ({ visible, onClose }) => {
  const { isOnline, syncing, outbox, activeUserKey, syncOutbox, removeItem } = useOfflineStore();
  const { user, registeredPhone } = useAppStore();
  const branchName =
    user?.branchName || (user as any)?.branches?.[0]?.name || 'SarwaMart Branch Desk';
  const userOutbox = activeUserKey
    ? outbox.filter(item => item.ownerUserId === activeUserKey)
    : [];
  const accountLabel =
    user?.fullName || user?.name || registeredPhone || 'Current account';

  const handleCallBranch = () => {
    Linking.openURL('tel:18001204488').catch(() => {});
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} activeOpacity={1} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Offline Sync Queue</Text>
              <Text style={styles.sub}>
                {accountLabel} ·{' '}
                {isOnline
                  ? 'Isolated to your account'
                  : 'Items stay private on device until signal returns'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <Icon name="x" size={18} color={T.text2} />
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.statusCard,
              {
                backgroundColor: isOnline ? '#ECFDF5' : '#FFFBEB',
                borderColor: isOnline ? '#A7F3D0' : '#FDE68A',
              },
            ]}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isOnline ? T.green : T.amber },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: isOnline ? '#065F46' : '#92400E' },
              ]}
            >
              {syncing
                ? 'Syncing queued items now…'
                : isOnline
                ? 'Network Online — Auto-sync active'
                : 'No Internet — Viewing cached data & queueing writes'}
            </Text>
          </View>

          <ScrollView style={styles.list} contentContainerStyle={{ gap: 10 }}>
            {userOutbox.length === 0 ? (
              <View style={styles.emptyBox}>
                <View style={styles.emptyCircle}>
                  <Icon name="checkCircle" size={24} color={T.green} />
                </View>
                <Text style={styles.emptyTitle}>All records are synced</Text>
                <Text style={styles.emptySub}>
                  Any listings or downpayment claims you submit offline will appear here privately and sync automatically.
                </Text>
              </View>
            ) : (
              userOutbox.map(item => (
                <View
                  key={item.id}
                  style={[
                    styles.itemCard,
                    item.priority === 'P0' && styles.itemCardPriority,
                  ]}
                >
                  <View style={styles.itemTop}>
                    <View
                      style={[
                        styles.priorityTag,
                        {
                          backgroundColor:
                            item.priority === 'P0' ? T.amber : `${T.navy}14`,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.priorityText,
                          { color: item.priority === 'P0' ? '#FFFFFF' : T.navy },
                        ]}
                      >
                        {item.priority === 'P0' ? 'PRIORITY P0 · ESCROW' : 'QUEUED OFFLINE'}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => removeItem(item.id)} hitSlop={8}>
                      <Icon name="trash" size={14} color={T.text3} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  <Text style={styles.itemSub}>{item.subtitle}</Text>
                  {item.errorMessage ? (
                    <Text style={styles.errorText}>{item.errorMessage}</Text>
                  ) : null}
                </View>
              ))
            )}
          </ScrollView>

          <View style={styles.actions}>
            {userOutbox.length > 0 && isOnline ? (
              <TouchableOpacity
                style={styles.syncBtn}
                onPress={syncOutbox}
                disabled={syncing}
                activeOpacity={0.85}
              >
                {syncing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Icon name="refresh" size={15} color="#FFFFFF" />
                )}
                <Text style={styles.syncBtnText}>
                  {syncing ? 'Syncing…' : 'Sync Queue Now'}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.callBtn}
              onPress={handleCallBranch}
              activeOpacity={0.85}
            >
              <Icon name="help" size={16} color={T.navy} />
              <Text style={styles.callBtnText}>Call {branchName} (Works Offline)</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: T.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: '82%',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: T.cardBorder,
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  title: { fontSize: 17, fontWeight: '800', color: T.text1 },
  sub: { fontSize: 12, color: T.text2, marginTop: 2 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: T.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { flex: 1, fontSize: 12, fontWeight: '700' },
  list: { maxHeight: 280 },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    backgroundColor: T.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  emptyCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },
  emptySub: { fontSize: 12, color: T.text2, textAlign: 'center', marginTop: 4, lineHeight: 17 },
  itemCard: {
    padding: 13,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
    gap: 4,
  },
  itemCardPriority: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priorityTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  priorityText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  itemTitle: { fontSize: 13.5, fontWeight: '800', color: T.text1, marginTop: 2 },
  itemSub: { fontSize: 12, color: T.text2 },
  errorText: { fontSize: 11, color: T.danger, fontWeight: '600', marginTop: 2 },
  actions: { marginTop: 14, gap: 10 },
  syncBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: T.green,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  syncBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  callBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: `${T.navy}0E`,
    borderWidth: 1,
    borderColor: `${T.navy}25`,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  callBtnText: { fontSize: 13, fontWeight: '700', color: T.navy },
});
