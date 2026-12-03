import type {
  AppBridgeAPI,
  AppSettings,
  Auth42Status,
  FortyTwoCursusSnapshot,
  LeaderboardResponse,
  PrayerName,
  PrayerTimeEntry,
  SalahNotificationResult,
  SalahScheduleResult,
  SalahSettings,
} from '../ipc/channels';

const SETTINGS_STORAGE_KEY = '42_workspace_settings_v1';
const SALAH_CACHE_KEY = '42_workspace_salah_cache_v1';
const PRAYER_ORDER: PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  defaultCampusId: 16,
  defaultCursusId: 21,
  salah: {
    city: 'Khouribga',
    country: 'Morocco',
    method: 3,
    notifyBeforeMinutes: 10,
    enabled: true,
  },
};

function readBrowserSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      salah: {
        ...DEFAULT_SETTINGS.salah,
        ...(parsed.salah ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function buildTodayDateParts(): { isoDate: string; aladhanDate: string } {
  const now = new Date();
  const y = String(now.getFullYear());
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return { isoDate: `${y}-${m}-${d}`, aladhanDate: `${d}-${m}-${y}` };
}

function parsePrayerTimestamp(timeStr: string, isoDate: string, timeZone?: string): number {
  const clean = timeStr.replace(/\s*\(.*\)$/, '').trim();
  const [hStr, mStr] = clean.split(':');
  const targetH = Number(hStr) || 0;
  const targetM = Number(mStr) || 0;

  if (timeZone) {
    try {
      const [y, m, d] = isoDate.split('-').map(Number);
      const utcGuess = Date.UTC(y, (m || 1) - 1, d || 1, targetH, targetM, 0, 0);
      const zonedParts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date(utcGuess));

      const zy = Number(zonedParts.find((p) => p.type === 'year')?.value ?? y);
      const zm = Number(zonedParts.find((p) => p.type === 'month')?.value ?? m);
      const zd = Number(zonedParts.find((p) => p.type === 'day')?.value ?? d);
      const zh = Number(zonedParts.find((p) => p.type === 'hour')?.value ?? targetH) % 24;
      const zmin = Number(zonedParts.find((p) => p.type === 'minute')?.value ?? targetM);

      const zonedAsUtc = Date.UTC(zy, zm - 1, zd, zh, zmin, 0, 0);
      const offsetMs = zonedAsUtc - utcGuess;
      return utcGuess - offsetMs;
    } catch {
      // Fallback to browser local clock below
    }
  }

  const dt = new Date();
  dt.setHours(targetH, targetM, 0, 0);
  return dt.getTime();
}

async function fetchBrowserSalahTimes(settings: SalahSettings): Promise<SalahScheduleResult> {
  const { isoDate, aladhanDate } = buildTodayDateParts();
  let cached: SalahScheduleResult | null = null;
  try {
    const raw = window.localStorage.getItem(SALAH_CACHE_KEY);
    if (raw) cached = JSON.parse(raw) as SalahScheduleResult;
  } catch {
    cached = null;
  }

  if (
    cached &&
    cached.dateLabel === isoDate &&
    cached.city.toLowerCase() === settings.city.toLowerCase() &&
    cached.country.toLowerCase() === settings.country.toLowerCase() &&
    cached.method === settings.method &&
    cached.prayers.length === 5
  ) {
    return {
      ...cached,
      source: 'offline-cache',
    };
  }

  const params = new URLSearchParams({
    city: settings.city,
    country: settings.country,
    method: String(settings.method),
  });

  try {
    const proxyRes = await fetch(`/api/salah/times?${params.toString()}`);
    if (proxyRes.ok) {
      const contentType = proxyRes.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const result = (await proxyRes.json()) as SalahScheduleResult;
        if (result.prayers && result.prayers.length === 5) {
          try {
            window.localStorage.setItem(SALAH_CACHE_KEY, JSON.stringify(result));
          } catch {
            // Ignore quota failures
          }
          return result;
        }
      }
    }
  } catch {
    // Fallback to direct Aladhan dated request below
  }

  try {
    const res = await fetch(
      `https://api.aladhan.com/v1/timingsByCity/${aladhanDate}?${params.toString()}`,
    );
    if (!res.ok) throw new Error(`Aladhan HTTP ${res.status}`);
    const json = (await res.json()) as {
      data?: { timings?: Record<string, string>; meta?: { timezone?: string } };
    };
    const timings = json.data?.timings;
    if (!timings) throw new Error('Aladhan response missing timings.');
    const cityTz = json.data?.meta?.timezone;

    const prayers: PrayerTimeEntry[] = PRAYER_ORDER.map((name) => {
      const clean = (timings[name] || '00:00').replace(/\s*\(.*\)$/, '').trim();
      return { name, time24: clean, timestamp: parsePrayerTimestamp(clean, isoDate, cityTz) };
    });

    const result: SalahScheduleResult = {
      dateLabel: isoDate,
      city: settings.city,
      country: settings.country,
      method: settings.method,
      prayers,
      source: 'aladhan',
    };
    try {
      window.localStorage.setItem(SALAH_CACHE_KEY, JSON.stringify(result));
    } catch {
      // Ignore quota failures
    }
    return result;
  } catch (err) {
    if (cached && cached.prayers.length === 5) {
      return {
        ...cached,
        source: 'offline-cache',
        error: err instanceof Error ? err.message : 'Offline cache active.',
      };
    }
    return {
      dateLabel: isoDate,
      city: settings.city,
      country: settings.country,
      method: settings.method,
      prayers: [],
      source: 'fallback',
      error: err instanceof Error ? err.message : 'Unable to fetch prayer times.',
    };
  }
}

const browserFallbackBridge: AppBridgeAPI = {
  async getAppInfo() {
    return {
      runtime: 'web',
      platform: typeof navigator !== 'undefined' ? navigator.platform : 'web',
      version: '0.1.0',
    };
  },
  async getSettings() {
    return readBrowserSettings();
  },
  async updateSettings(patch) {
    const current = readBrowserSettings();
    const next: AppSettings = {
      ...current,
      ...patch,
      salah: {
        ...current.salah,
        ...(patch.salah ?? {}),
      },
    };
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota failures
    }
    return next;
  },
  async getAuthStatus() {
    try {
      const res = await fetch('/api/auth42/status');
      if (res.ok) {
        return (await res.json()) as Auth42Status;
      }
    } catch {
      // Ignore network failure and return unauthenticated default
    }
    return {
      configured: false,
      authenticated: false,
      login: null,
      campusId: null,
      avatarUrl: null,
      credentialSource: 'none',
      clientIdMasked: null,
    };
  },
  async loginWith42() {
    const status = await browserFallbackBridge.getAuthStatus();
    if (!status.configured) {
      throw new Error('Configure 42 Client ID and Client Secret in Settings or .env to sign in.');
    }
    window.location.assign('/api/auth42/login');
    return status;
  },
  async logout42() {
    const res = await fetch('/api/auth42/logout', {
      method: 'POST',
      headers: { 'X-Requested-With': '42-workspace' },
    });
    if (res.ok) {
      return (await res.json()) as Auth42Status;
    }
    return {
      configured: false,
      authenticated: false,
      login: null,
      campusId: null,
      avatarUrl: null,
      credentialSource: 'none',
      clientIdMasked: null,
    };
  },
  async save42Credentials(req) {
    const res = await fetch('/api/auth42/credentials', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': '42-workspace',
      },
      body: JSON.stringify(req),
    });
    const payload = (await res.json()) as Auth42Status & { error?: string };
    if (!res.ok) {
      throw new Error(payload.error || `Failed to save credentials (${res.status}).`);
    }
    return payload;
  },
  async clear42Credentials() {
    const res = await fetch('/api/auth42/credentials', {
      method: 'DELETE',
      headers: { 'X-Requested-With': '42-workspace' },
    });
    const payload = (await res.json()) as Auth42Status & { error?: string };
    if (!res.ok) {
      throw new Error(payload.error || `Failed to clear credentials (${res.status}).`);
    }
    return payload;
  },
  async getUserCursus(forceRefresh = false) {
    try {
      const res = await fetch(`/api/xp/cursus?refresh=${forceRefresh ? '1' : '0'}`);
      if (!res.ok) return null;
      return (await res.json()) as FortyTwoCursusSnapshot | null;
    } catch {
      return null;
    }
  },
  async lookupUserCursus(login: string) {
    const clean = login.trim().toLowerCase();
    const res = await fetch(`/api/xp/lookup/${encodeURIComponent(clean)}`);
    const payload = (await res.json()) as FortyTwoCursusSnapshot & { error?: string };
    if (!res.ok) {
      throw new Error(payload.error || `42 user lookup failed (${res.status}).`);
    }
    return payload;
  },
  async fetchLeaderboard(query) {
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(query),
      });
      if (!res.ok) {
        return {
          entries: [],
          cached: false,
          fetchedAt: Date.now(),
          source: 'error',
          error: `Server returned HTTP ${res.status}.`,
        };
      }
      return (await res.json()) as LeaderboardResponse;
    } catch (err) {
      return {
        entries: [],
        cached: false,
        fetchedAt: Date.now(),
        source: 'error',
        error: err instanceof Error ? err.message : 'Unable to reach server /api/leaderboard.',
      };
    }
  },
  async scanCleaner() {
    return {
      scannedAt: Date.now(),
      platform: typeof navigator !== 'undefined' ? navigator.platform : 'web',
      availableBytes: 0,
      totalDiskBytes: 0,
      usedDiskBytes: 0,
      totalReclaimableBytes: 0,
      categories: [],
    };
  },
  async executeCleaner() {
    throw new Error('Filesystem cleaning is restricted to the Electron main process.');
  },
  getSalahTimes: fetchBrowserSalahTimes,
  async testSalahNotification(): Promise<SalahNotificationResult> {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return {
        ok: false,
        channel: 'in-app-fallback',
        permission: 'unsupported',
        message:
          'Browser Notification API is unavailable on this origin (requires HTTPS/localhost or Electron desktop app). Playing in-app alert instead.',
      };
    }

    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    if (Notification.permission === 'granted') {
      new Notification('Salah Reminder', { body: 'Browser notification test active.' });
      return {
        ok: true,
        channel: 'browser',
        permission: 'granted',
        message: 'Browser OS notification dispatched.',
      };
    }

    if (Notification.permission === 'denied') {
      return {
        ok: false,
        channel: 'in-app-fallback',
        permission: inIframe ? 'iframe-blocked' : 'denied',
        message: inIframe
          ? 'Embedded preview frames block browser OS notifications. Open this app in a standalone browser tab or run the Electron desktop app — playing in-app chime instead.'
          : 'Notifications are blocked for this site in your browser/OS settings. Enable Notifications in site permissions or run the Electron desktop app.',
      };
    }

    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        new Notification('Salah Reminder', { body: 'Browser notification test active.' });
        return {
          ok: true,
          channel: 'browser',
          permission: 'granted',
          message: 'Browser notification permission granted and dispatched.',
        };
      }
      return {
        ok: false,
        channel: 'in-app-fallback',
        permission: inIframe ? 'iframe-blocked' : perm,
        message: inIframe
          ? 'Browser suppressed permission prompt inside an embedded iframe. Open in a standalone tab or use Electron desktop for native OS alerts — in-app chime active.'
          : 'Notification permission was dismissed or blocked by browser/OS settings. Using in-app alert chime.',
      };
    } catch {
      return {
        ok: false,
        channel: 'in-app-fallback',
        permission: inIframe ? 'iframe-blocked' : 'unsupported',
        message:
          'Unable to request browser notification permission in this context. Using in-app alert fallback.',
      };
    }
  },
  updateTrayStatus() {
    // No-op in web preview
  },
  async openPgnFile() {
    return { cancelled: true };
  },
  async getStockfishAssets() {
    const base = import.meta.env.BASE_URL || './';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    const jsUrl = new URL(`${normalizedBase}stockfish/stockfish-19-lite-single.js`, window.location.href).href;
    const wasmUrl = new URL(`${normalizedBase}stockfish/stockfish-19-lite-single.wasm`, window.location.href).href;
    const [jsRes, wasmRes] = await Promise.all([fetch(jsUrl), fetch(wasmUrl)]);
    if (!jsRes.ok || !wasmRes.ok) {
      throw new Error('Failed to fetch Stockfish assets.');
    }
    const [scriptText, wasmBuf] = await Promise.all([jsRes.text(), wasmRes.arrayBuffer()]);
    return {
      scriptText,
      wasmBytes: new Uint8Array(wasmBuf),
    };
  },
};

export function getAppBridge(): AppBridgeAPI {
  if (typeof window !== 'undefined' && window.appBridge) {
    return window.appBridge;
  }
  return browserFallbackBridge;
}

export function isElectronHost(): boolean {
  return typeof window !== 'undefined' && Boolean(window.appBridge);
}
