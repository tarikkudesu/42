import { execFile } from 'node:child_process';
import { Notification } from 'electron';
import type {
  PrayerName,
  PrayerTimeEntry,
  SalahNotificationResult,
  SalahScheduleResult,
  SalahSettings,
} from '../../src/shared/ipc/channels.js';
import { appStore, getSettings } from './store.cjs';
import { updateTrayPrayerStatus } from './tray.cjs';

const PRAYER_ORDER: PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const firedAlerts = new Set<string>();
let schedulerTimer: NodeJS.Timeout | null = null;

function buildTodayDateParts(timeZone?: string): { isoDate: string; aladhanDate: string } {
  try {
    if (timeZone) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date());
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) {
        return { isoDate: `${y}-${m}-${d}`, aladhanDate: `${d}-${m}-${y}` };
      }
    }
  } catch {
    // Fallback to OS clock
  }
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
      return utcGuess - (zonedAsUtc - utcGuess);
    } catch {
      // Fallback below
    }
  }

  const dt = new Date();
  dt.setHours(targetH, targetM, 0, 0);
  return dt.getTime();
}

export async function getSalahTimes(settings: SalahSettings): Promise<SalahScheduleResult> {
  const { isoDate, aladhanDate } = buildTodayDateParts();
  const cached = appStore.get('salahCache');

  if (
    cached &&
    cached.dateLabel === isoDate &&
    cached.city.toLowerCase() === settings.city.toLowerCase() &&
    cached.country.toLowerCase() === settings.country.toLowerCase() &&
    cached.method === settings.method &&
    cached.prayers.length === 5
  ) {
    return { ...cached, source: 'offline-cache' };
  }

  try {
    const params = new URLSearchParams({
      city: settings.city,
      country: settings.country,
      method: String(settings.method),
    });

    const res = await fetch(
      `https://api.aladhan.com/v1/timingsByCity/${aladhanDate}?${params.toString()}`,
      { signal: AbortSignal.timeout(12_000) },
    );

    if (!res.ok) {
      throw new Error(`Aladhan API returned HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      data?: { timings?: Record<string, string>; meta?: { timezone?: string } };
    };

    const timings = json.data?.timings;
    if (!timings) {
      throw new Error('Aladhan response missing timings.');
    }

    const cityTz = json.data?.meta?.timezone;
    const { isoDate: cityIsoDate } = buildTodayDateParts(cityTz);

    const prayers: PrayerTimeEntry[] = PRAYER_ORDER.map((name) => {
      const raw = (timings[name] || '00:00').replace(/\s*\(.*\)$/, '').trim();
      return {
        name,
        time24: raw,
        timestamp: parsePrayerTimestamp(raw, cityIsoDate, cityTz),
      };
    });

    const result: SalahScheduleResult = {
      dateLabel: isoDate,
      city: settings.city,
      country: settings.country,
      method: settings.method,
      prayers,
      source: 'aladhan',
    };

    appStore.set('salahCache', result);
    return result;
  } catch (err) {
    if (cached && cached.prayers.length === 5) {
      return {
        ...cached,
        source: 'offline-cache',
        error: err instanceof Error ? err.message : 'Using cached prayer times.',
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

async function checkAndNotifySalah(): Promise<void> {
  const settings = getSettings();
  const schedule = await getSalahTimes(settings.salah);
  if (schedule.prayers.length === 0) {
    updateTrayPrayerStatus('Salah schedule unavailable');
    return;
  }

  const now = Date.now();
  const upcoming = schedule.prayers.find((p) => p.timestamp > now);
  if (upcoming) {
    const minsLeft = Math.max(0, Math.round((upcoming.timestamp - now) / 60_000));
    updateTrayPrayerStatus(`Next: ${upcoming.name} at ${upcoming.time24} (${minsLeft}m)`);
  } else {
    updateTrayPrayerStatus(`Next: Fajr tomorrow (${schedule.prayers[0].time24})`);
  }

  if (!settings.salah.enabled) return;

  const offsetMs = Math.max(0, settings.salah.notifyBeforeMinutes) * 60_000;
  for (const prayer of schedule.prayers) {
    if (offsetMs > 0) {
      const preTrigger = prayer.timestamp - offsetMs;
      const preKey = `${schedule.dateLabel}:${prayer.name}:pre:${settings.salah.notifyBeforeMinutes}`;
      if (now >= preTrigger && now < preTrigger + 60_000 && !firedAlerts.has(preKey)) {
        firedAlerts.add(preKey);
        void sendSalahOsNotification(
          `${prayer.name} in ${settings.salah.notifyBeforeMinutes} minutes`,
          `${prayer.name} at ${prayer.time24} (${schedule.city})`,
        );
      }
    }

    const exactKey = `${schedule.dateLabel}:${prayer.name}:exact`;
    if (now >= prayer.timestamp && now < prayer.timestamp + 60_000 && !firedAlerts.has(exactKey)) {
      firedAlerts.add(exactKey);
      void sendSalahOsNotification(
        `Time for ${prayer.name}`,
        `${prayer.time24} · ${schedule.city}`,
      );
    }
  }
}

export async function sendSalahOsNotification(
  title: string,
  body: string,
): Promise<SalahNotificationResult> {
  if (Notification.isSupported()) {
    try {
      const note = new Notification({ title, body });
      note.show();
      return {
        ok: true,
        channel: 'electron',
        permission: 'granted',
        message: 'Native OS notification dispatched.',
      };
    } catch {
      // Fall through to OS fallback
    }
  }

  if (process.platform === 'linux') {
    const sent = await new Promise<boolean>((resolve) => {
      execFile('notify-send', ['--app-name=42 Workspace', title, body], { timeout: 3000 }, (err) => {
        resolve(!err);
      });
    });
    if (sent) {
      return {
        ok: true,
        channel: 'notify-send',
        permission: 'granted',
        message: 'Linux desktop notification dispatched via notify-send.',
      };
    }
  }

  return {
    ok: false,
    channel: 'in-app-fallback',
    permission: 'unsupported',
    message:
      process.platform === 'linux'
        ? 'Linux OS notification daemon is unavailable (ensure libnotify / notification-daemon is running). In-app audio alert active.'
        : 'OS notifications are blocked or unsupported in this session. Check System Settings -> Notifications for 42 Workspace.',
  };
}

export function startSalahScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
  }
  void checkAndNotifySalah();
  schedulerTimer = setInterval(() => {
    void checkAndNotifySalah();
  }, 20_000);
}

export function stopSalahScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
