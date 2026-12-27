import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import {
  createListing,
  extractEntityId,
  submitListingForApproval,
  uploadListingImages,
} from '../services/sellerService';
import { claimDownpayment } from '../services/buyerService';
import { telemetry } from '../services/telemetryService';
import { useAppStore, UserProfile } from './appStore';

const LEGACY_GLOBAL_OUTBOX_KEY = '@sarwamart_offline_outbox_v1';
const OUTBOX_STORAGE_PREFIX = '@sarwamart_offline_outbox_v2_';
const CACHE_PREFIX = '@sarwamart_cache_v1_';

export type OutboxPriority = 'P0' | 'P1' | 'P2';
export type OutboxItemType = 'downpayment_claim' | 'create_listing' | 'create_request';

export interface OutboxItem {
  id: string;
  ownerUserId: string;
  priority: OutboxPriority;
  type: OutboxItemType;
  title: string;
  subtitle: string;
  payload: any;
  status: 'queued' | 'syncing' | 'failed';
  errorMessage?: string;
  createdAt: string;
}

interface OfflineState {
  isOnline: boolean;
  connectionType: string;
  syncing: boolean;
  activeUserKey: string | null;
  outbox: OutboxItem[];
  lastSyncedAt: string | null;
  init: () => () => void;
  setActiveUser: (userKey: string | null) => Promise<void>;
  hydrateOutboxForUser: (userKey: string | null) => Promise<void>;
  enqueue: (
    item: Omit<OutboxItem, 'id' | 'ownerUserId' | 'status' | 'createdAt'>
  ) => Promise<OutboxItem | null>;
  removeItem: (id: string) => Promise<void>;
  syncOutbox: () => Promise<void>;
}

/**
 * Resolves a stable per-user isolation key from the currently signed-in account.
 * Returns null when logged out so no user's offline queue is ever exposed.
 */
export function resolveOfflineUserKey(
  user?: UserProfile | null,
  registeredPhone?: string | null,
  token?: string | null
): string | null {
  if (!token) return null;
  const rawId = user?.id || user?.userId;
  if (rawId && String(rawId).trim().length > 0) {
    return `uid_${String(rawId).trim().toLowerCase()}`;
  }
  const rawPhone = String(
    user?.phone || user?.phoneNumber || user?.mobile || registeredPhone || ''
  ).replace(/\D/g, '');
  if (rawPhone.length >= 10) {
    return `phone_${rawPhone.slice(-10)}`;
  }
  return null;
}

function outboxStorageKeyFor(userKey: string): string {
  return `${OUTBOX_STORAGE_PREFIX}${userKey}`;
}

async function persistOutboxForUser(userKey: string, items: OutboxItem[]) {
  try {
    const ownedOnly = items.filter(i => i.ownerUserId === userKey);
    await AsyncStorage.setItem(outboxStorageKeyFor(userKey), JSON.stringify(ownedOnly));
  } catch {
    // ignore storage write failures
  }
}

export async function saveCachedSnapshot<T>(
  key: string,
  data: T,
  userScope?: string | null
): Promise<void> {
  try {
    const scopedKey = userScope ? `${CACHE_PREFIX}${userScope}_${key}` : `${CACHE_PREFIX}${key}`;
    await AsyncStorage.setItem(
      scopedKey,
      JSON.stringify({ updatedAt: Date.now(), data })
    );
  } catch {
    // ignore cache write errors
  }
}

export async function loadCachedSnapshot<T>(
  key: string,
  userScope?: string | null
): Promise<{ updatedAt: number; data: T } | null> {
  try {
    const scopedKey = userScope ? `${CACHE_PREFIX}${userScope}_${key}` : `${CACHE_PREFIX}${key}`;
    const raw = await AsyncStorage.getItem(scopedKey);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function sortByPriority(items: OutboxItem[]): OutboxItem[] {
  const rank: Record<OutboxPriority, number> = { P0: 0, P1: 1, P2: 2 };
  return [...items].sort((a, b) => rank[a.priority] - rank[b.priority]);
}

export const useOfflineStore = create<OfflineState>((set, get) => ({
  isOnline: true,
  connectionType: 'unknown',
  syncing: false,
  activeUserKey: null,
  outbox: [],
  lastSyncedAt: null,

  hydrateOutboxForUser: async userKey => {
    if (!userKey) {
      set({ activeUserKey: null, outbox: [], syncing: false });
      return;
    }
    try {
      const raw = await AsyncStorage.getItem(outboxStorageKeyFor(userKey));
      // Guard against race if user switched while AsyncStorage read was in flight
      if (get().activeUserKey !== userKey) return;

      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const strictlyOwned = parsed.filter(
            (i: any) => i && i.ownerUserId === userKey
          ) as OutboxItem[];
          set({ outbox: sortByPriority(strictlyOwned) });
          return;
        }
      }
      set({ outbox: [] });
    } catch {
      if (get().activeUserKey === userKey) {
        set({ outbox: [] });
      }
    }
  },

  setActiveUser: async userKey => {
    const prevKey = get().activeUserKey;
    if (prevKey === userKey) return;

    // Immediately clear in-memory outbox on user switch or logout so no other user's items flash
    set({
      activeUserKey: userKey,
      outbox: [],
      syncing: false,
      lastSyncedAt: null,
    });

    if (!userKey) return;

    await get().hydrateOutboxForUser(userKey);
    if (get().isOnline && get().activeUserKey === userKey && get().outbox.length > 0) {
      get().syncOutbox();
    }
  },

  init: () => {
    // Purge legacy un-scoped global outbox key so pre-isolation entries can never leak across users
    AsyncStorage.removeItem(LEGACY_GLOBAL_OUTBOX_KEY).catch(() => {});

    const syncFromAppStore = () => {
      const appState = useAppStore.getState();
      const nextKey = resolveOfflineUserKey(
        appState.user,
        appState.registeredPhone,
        appState.token
      );
      if (nextKey !== get().activeUserKey) {
        get().setActiveUser(nextKey);
      }
    };

    syncFromAppStore();
    const unsubApp = useAppStore.subscribe(syncFromAppStore);

    const unsubNet = NetInfo.addEventListener(netState => {
      const online = Boolean(
        netState.isConnected && netState.isInternetReachable !== false
      );
      const wasOffline = !get().isOnline;
      if (online !== get().isOnline) {
        telemetry.trackEvent(
          'connectivity_changed',
          { is_online: online, connection_type: netState.type || 'unknown' },
          'offline'
        );
      }
      set({
        isOnline: online,
        connectionType: netState.type || 'unknown',
      });

      if (online && get().activeUserKey && (wasOffline || get().outbox.length > 0)) {
        get().syncOutbox();
      }
    });

    return () => {
      unsubApp();
      unsubNet();
    };
  },

  enqueue: async item => {
    const appState = useAppStore.getState();
    const userKey =
      get().activeUserKey ||
      resolveOfflineUserKey(appState.user, appState.registeredPhone, appState.token);
    if (!userKey) return null;

    if (get().activeUserKey !== userKey) {
      set({ activeUserKey: userKey });
    }

    const entry: OutboxItem = {
      ...item,
      id: `outbox_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      ownerUserId: userKey,
      status: 'queued',
      createdAt: new Date().toISOString(),
    };

    const ownedCurrent = get().outbox.filter(i => i.ownerUserId === userKey);
    const next = sortByPriority([entry, ...ownedCurrent]);
    set({ outbox: next });
    await persistOutboxForUser(userKey, next);
    telemetry.trackEvent(
      'offline_action_queued',
      { action_type: entry.type, priority: entry.priority, queue_size: next.length },
      'offline'
    );
    return entry;
  },

  removeItem: async id => {
    const userKey = get().activeUserKey;
    if (!userKey) return;
    const next = get().outbox.filter(i => i.ownerUserId === userKey && i.id !== id);
    set({ outbox: next });
    await persistOutboxForUser(userKey, next);
  },

  syncOutbox: async () => {
    const { isOnline, syncing, activeUserKey, outbox } = get();
    if (!isOnline || syncing || !activeUserKey) return;

    const ownedQueue = sortByPriority(
      outbox.filter(item => item.ownerUserId === activeUserKey)
    );
    if (ownedQueue.length === 0) return;

    const { token, apiBaseUrl, showToast, user, registeredPhone } = useAppStore.getState();
    const verifiedCurrentKey = resolveOfflineUserKey(user, registeredPhone, token);
    if (!token || verifiedCurrentKey !== activeUserKey) return;

    const syncOwnerKey = activeUserKey;
    set({ syncing: true });
    let remaining = [...ownedQueue];
    let syncedCount = 0;

    for (const item of ownedQueue) {
      // Abort immediately if offline, logged out, or another user signed in mid-sync
      const latestApp = useAppStore.getState();
      const latestKey = resolveOfflineUserKey(
        latestApp.user,
        latestApp.registeredPhone,
        latestApp.token
      );
      if (!get().isOnline || get().activeUserKey !== syncOwnerKey || latestKey !== syncOwnerKey) {
        break;
      }

      remaining = remaining.map(r =>
        r.id === item.id ? { ...r, status: 'syncing', errorMessage: undefined } : r
      );
      set({ outbox: remaining });

      try {
        if (item.type === 'downpayment_claim') {
          await claimDownpayment(
            latestApp.token,
            apiBaseUrl,
            item.payload.dealId,
            item.payload.claimPayload
          );
        } else if (item.type === 'create_listing') {
          const created = await createListing(
            latestApp.token,
            apiBaseUrl,
            item.payload.listingPayload
          );
          const createdId = extractEntityId(created);
          if (createdId && Array.isArray(item.payload.photos) && item.payload.photos.length > 0) {
            try {
              await uploadListingImages(latestApp.token, apiBaseUrl, createdId, item.payload.photos);
            } catch {
              // continue submitting listing even if photo upload fails
            }
          }
          if (createdId && item.payload.action === 'submit') {
            await submitListingForApproval(latestApp.token, apiBaseUrl, createdId);
          }
        }

        remaining = remaining.filter(r => r.id !== item.id);
        syncedCount++;
        telemetry.trackEvent(
          'offline_sync_succeeded',
          { action_type: item.type, priority: item.priority },
          'offline'
        );
      } catch (err: any) {
        telemetry.trackEvent(
          'offline_sync_failed',
          { action_type: item.type, error: String(err?.message || 'sync_failed').slice(0, 80) },
          'offline'
        );
        remaining = remaining.map(r =>
          r.id === item.id
            ? {
                ...r,
                status: 'failed',
                errorMessage: err?.message || 'Could not sync yet. Will retry.',
              }
            : r
        );
      }

      await persistOutboxForUser(syncOwnerKey, remaining);
      if (get().activeUserKey === syncOwnerKey) {
        set({ outbox: remaining });
      }
    }

    if (get().activeUserKey === syncOwnerKey) {
      set({
        syncing: false,
        lastSyncedAt: syncedCount > 0 ? new Date().toISOString() : get().lastSyncedAt,
      });

      if (syncedCount > 0) {
        showToast(
          `Synced ${syncedCount} offline ${syncedCount === 1 ? 'item' : 'items'} to SarwaMart`,
          'success'
        );
      }
    } else {
      set({ syncing: false });
    }
  },
}));
