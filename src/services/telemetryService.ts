import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Share } from 'react-native';
import {
  getCrashlytics,
  log as crashLog,
  recordError as crashRecordError,
  setAttributes as crashSetAttributes,
  setCrashlyticsCollectionEnabled,
  setUserId as crashSetUserId,
} from '@react-native-firebase/crashlytics';
import {
  getAnalytics,
  logEvent as analyticsLogEvent,
  logScreenView as analyticsLogScreenView,
  setAnalyticsCollectionEnabled,
  setUserId as analyticsSetUserId,
  setUserProperties as analyticsSetUserProperties,
} from '@react-native-firebase/analytics';
import { APP_BUILD_NUMBER, APP_VERSION, APP_VERSION_LABEL } from '../constants/appVersion';

const DIAGNOSTIC_LOG_KEY = '@sarwamart_diagnostic_ring_v1';
const MAX_RING_ENTRIES = 150;
const SENSITIVE_KEY_RE =
  /pin|otp|pass|token|auth|secret|bank|account|ifsc|phone|mobile|email|pan|gst|aadhaar/i;

export interface DiagnosticEntry {
  ts: string;
  kind: 'screen' | 'event' | 'api_error' | 'error' | 'offline';
  name: string;
  detail?: string;
}

export interface TelemetryUserContext {
  userId?: string | null;
  role?: string | null;
  accountType?: string | null;
  productType?: string | null;
  branchName?: string | null;
  language?: string | null;
  isOnline?: boolean;
}

function sanitizeEventName(raw: string): string {
  const cleaned = String(raw || 'unknown_event')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  if (!cleaned) return 'app_event';
  const prefixed = /^[a-z]/.test(cleaned) ? cleaned : `ev_${cleaned}`;
  return prefixed.slice(0, 40);
}

function sanitizeParams(
  params?: Record<string, unknown>
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!params || typeof params !== 'object') return out;

  for (const [rawKey, rawVal] of Object.entries(params)) {
    if (SENSITIVE_KEY_RE.test(rawKey)) continue;
    if (rawVal === undefined || rawVal === null) continue;
    const key = sanitizeEventName(rawKey);
    if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      out[key] = rawVal;
    } else if (typeof rawVal === 'boolean') {
      out[key] = rawVal;
    } else {
      out[key] = String(rawVal).slice(0, 100);
    }
  }
  return out;
}

function sanitizeEndpoint(urlOrPath: string): string {
  try {
    const withoutQuery = String(urlOrPath || '').split('?')[0];
    const withoutHost = withoutQuery.replace(/^https?:\/\/[^/]+/i, '');
    // Replace UUIDs and long numeric IDs with placeholders so analytics groups cleanly
    return withoutHost
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
      .replace(/\/\d{4,}/g, '/:id')
      .slice(0, 100);
  } catch {
    return '/unknown';
  }
}

class TelemetryService {
  private initialized = false;
  private ring: DiagnosticEntry[] = [];
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private currentScreen = 'Splash';
  private context: TelemetryUserContext = { isOnline: true };

  private getCrashlyticsSafe() {
    try {
      return getCrashlytics();
    } catch {
      return null;
    }
  }

  private getAnalyticsSafe() {
    try {
      return getAnalytics();
    } catch {
      return null;
    }
  }

  private pushRing(entry: Omit<DiagnosticEntry, 'ts'>) {
    const full: DiagnosticEntry = {
      ts: new Date().toISOString(),
      ...entry,
    };
    this.ring.push(full);
    if (this.ring.length > MAX_RING_ENTRIES) {
      this.ring = this.ring.slice(this.ring.length - MAX_RING_ENTRIES);
    }

    // Debounce AsyncStorage writes so rapid navigation/events never stall JS thread
    if (!this.persistTimer) {
      this.persistTimer = setTimeout(() => {
        this.persistTimer = null;
        AsyncStorage.setItem(DIAGNOSTIC_LOG_KEY, JSON.stringify(this.ring)).catch(() => {});
      }, 1200);
    }
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    // 1. Hydrate local diagnostic ring buffer
    try {
      const raw = await AsyncStorage.getItem(DIAGNOSTIC_LOG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.ring = [...parsed.slice(-MAX_RING_ENTRIES), ...this.ring].slice(-MAX_RING_ENTRIES);
        }
      }
    } catch {
      // ignore hydration errors
    }

    // 2. Enable Firebase Crashlytics & Analytics collection + base build attributes
    const cl = this.getCrashlyticsSafe();
    if (cl) {
      try {
        await setCrashlyticsCollectionEnabled(cl, true);
        await crashSetAttributes(cl, {
          app_version: APP_VERSION,
          build_number: String(APP_BUILD_NUMBER),
          platform: Platform.OS,
          os_version: String(Platform.Version),
        });
        crashLog(cl, `App started ${APP_VERSION_LABEL} (${Platform.OS} ${Platform.Version})`);
      } catch {
        // ignore if Firebase is unavailable
      }
    }

    const an = this.getAnalyticsSafe();
    if (an) {
      try {
        await setAnalyticsCollectionEnabled(an, true);
        await analyticsSetUserProperties(an, {
          app_version: APP_VERSION,
          build_number: String(APP_BUILD_NUMBER),
        });
      } catch {
        // ignore if Firebase is unavailable
      }
    }

    // 3. Hook global uncaught JS exceptions into Crashlytics + local ring buffer
    const errorUtils = (globalThis as any)?.ErrorUtils;
    if (errorUtils && typeof errorUtils.getGlobalHandler === 'function') {
      const previousHandler = errorUtils.getGlobalHandler();
      errorUtils.setGlobalHandler((error: any, isFatal?: boolean) => {
        this.recordError(error, isFatal ? 'fatal_js_exception' : 'unhandled_js_exception');
        if (typeof previousHandler === 'function') {
          previousHandler(error, isFatal);
        }
      });
    }

    this.pushRing({
      kind: 'event',
      name: 'app_init',
      detail: `${APP_VERSION_LABEL} · ${Platform.OS} ${Platform.Version}`,
    });
  }

  async setUserContext(next: TelemetryUserContext): Promise<void> {
    this.context = { ...this.context, ...next };
    const safeUid = next.userId ? `u_${String(next.userId).trim().slice(0, 36)}` : 'guest';
    const role = String(this.context.role || 'guest').slice(0, 24);
    const accountType = String(this.context.accountType || 'unknown').slice(0, 24);
    const productType = String(this.context.productType || 'unknown').slice(0, 24);
    const branchName = String(this.context.branchName || 'unassigned').slice(0, 36);
    const language = String(this.context.language || 'en').slice(0, 12);
    const isOnline = String(Boolean(this.context.isOnline));

    const cl = this.getCrashlyticsSafe();
    if (cl) {
      try {
        await crashSetUserId(cl, safeUid);
        await crashSetAttributes(cl, {
          role,
          account_type: accountType,
          product_type: productType,
          branch_name: branchName,
          language,
          is_online: isOnline,
          current_screen: this.currentScreen,
        });
      } catch {
        // ignore
      }
    }

    const an = this.getAnalyticsSafe();
    if (an) {
      try {
        await analyticsSetUserId(an, safeUid === 'guest' ? null : safeUid);
        await analyticsSetUserProperties(an, {
          role,
          account_type: accountType,
          product_type: productType,
          language,
        });
      } catch {
        // ignore
      }
    }
  }

  trackScreen(screenName: string): void {
    const clean = String(screenName || '').trim();
    if (!clean || clean === this.currentScreen) return;
    this.currentScreen = clean;

    this.pushRing({ kind: 'screen', name: clean });

    const cl = this.getCrashlyticsSafe();
    if (cl) {
      try {
        crashLog(cl, `Screen -> ${clean}`);
        crashSetAttributes(cl, { current_screen: clean }).catch(() => {});
      } catch {
        // ignore
      }
    }

    const an = this.getAnalyticsSafe();
    if (an) {
      analyticsLogScreenView(an, {
        screen_name: clean,
        screen_class: clean,
      }).catch(() => {});
    }
  }

  trackEvent(
    eventName: string,
    params?: Record<string, unknown>,
    kind: DiagnosticEntry['kind'] = 'event'
  ): void {
    const safeName = sanitizeEventName(eventName);
    const safeParams = sanitizeParams(params);
    const detailStr = Object.keys(safeParams).length
      ? Object.entries(safeParams)
          .map(([k, v]) => `${k}=${v}`)
          .join(', ')
          .slice(0, 140)
      : undefined;

    this.pushRing({ kind, name: safeName, detail: detailStr });

    const cl = this.getCrashlyticsSafe();
    if (cl) {
      try {
        crashLog(cl, detailStr ? `Event ${safeName}: ${detailStr}` : `Event ${safeName}`);
      } catch {
        // ignore
      }
    }

    const an = this.getAnalyticsSafe();
    if (an) {
      analyticsLogEvent(an, safeName as any, {
        screen: this.currentScreen,
        ...safeParams,
      }).catch(() => {});
    }
  }

  trackApiError(
    endpoint: string,
    status: number | string,
    message?: string,
    durationMs?: number
  ): void {
    const cleanPath = sanitizeEndpoint(endpoint);
    const statusNum = Number(status) || 0;
    const shortMsg = String(message || 'Request failed').slice(0, 120);
    const detail = `${statusNum || status} ${cleanPath}${durationMs ? ` (${durationMs}ms)` : ''} · ${shortMsg}`;

    this.pushRing({ kind: 'api_error', name: cleanPath, detail });

    const cl = this.getCrashlyticsSafe();
    if (cl) {
      try {
        crashLog(cl, `API Error: ${detail}`);
        // Record 5xx and network/timeout failures as non-fatal Crashlytics issues
        if (statusNum === 0 || statusNum >= 500) {
          crashRecordError(
            cl,
            new Error(`API ${statusNum || 'NETWORK'} ${cleanPath}: ${shortMsg}`),
            'ApiFailure'
          );
        }
      } catch {
        // ignore
      }
    }

    const an = this.getAnalyticsSafe();
    if (an) {
      analyticsLogEvent(an, 'api_error' as any, {
        endpoint: cleanPath.slice(0, 100),
        status_code: statusNum,
        screen: this.currentScreen,
        is_online: Boolean(this.context.isOnline),
      }).catch(() => {});
    }
  }

  recordError(error: unknown, context = 'handled_error'): void {
    const errObj =
      error instanceof Error
        ? error
        : new Error(typeof error === 'string' ? error : JSON.stringify(error || 'Unknown error'));
    const safeCtx = sanitizeEventName(context);

    this.pushRing({
      kind: 'error',
      name: safeCtx,
      detail: errObj.message.slice(0, 140),
    });

    const cl = this.getCrashlyticsSafe();
    if (cl) {
      try {
        crashLog(cl, `Error [${safeCtx}] on ${this.currentScreen}: ${errObj.message.slice(0, 160)}`);
        crashRecordError(cl, errObj, safeCtx);
      } catch {
        // ignore
      }
    }
  }

  getRecentLogs(limit = 40): DiagnosticEntry[] {
    return this.ring.slice(-limit);
  }

  buildDiagnosticReport(extra?: { pendingOutboxCount?: number }): string {
    const recent = this.getRecentLogs(40);
    const lines = [
      `SarwaMart Diagnostic Report`,
      `App: ${APP_VERSION_LABEL}`,
      `Device: ${Platform.OS} ${Platform.Version}`,
      `Screen: ${this.currentScreen}`,
      `Role: ${this.context.role || 'guest'} · ${this.context.accountType || '-'} · ${this.context.productType || '-'}`,
      `Branch: ${this.context.branchName || 'Unassigned'}`,
      `Connectivity: ${this.context.isOnline ? 'Online' : 'Offline'} · Pending offline items: ${extra?.pendingOutboxCount ?? 0}`,
      `Generated: ${new Date().toISOString()}`,
      `--- Recent Activity (${recent.length}) ---`,
      ...recent.map(entry => {
        const t = entry.ts.slice(11, 19);
        return `[${t}] ${entry.kind.toUpperCase()} ${entry.name}${entry.detail ? ` — ${entry.detail}` : ''}`;
      }),
    ];
    return lines.join('\n');
  }

  async shareDiagnosticReport(extra?: { pendingOutboxCount?: number }): Promise<void> {
    const report = this.buildDiagnosticReport(extra);
    this.trackEvent('diagnostic_report_shared', {
      log_count: this.getRecentLogs(40).length,
      pending_outbox: extra?.pendingOutboxCount ?? 0,
    });
    await Share.share({
      title: `SarwaMart Support Log (${APP_VERSION_LABEL})`,
      message: report,
    });
  }
}

export const telemetry = new TelemetryService();
