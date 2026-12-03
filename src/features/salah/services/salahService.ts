import type { PrayerTimeEntry, SalahScheduleResult, SalahSettings } from '../../../shared/ipc/channels';
import { getAppBridge } from '../../../shared/services/bridge';
import type { NextPrayerSummary } from '../types';

export async function loadSalahSchedule(settings: SalahSettings): Promise<SalahScheduleResult> {
  return getAppBridge().getSalahTimes(settings);
}

export function computeNextPrayer(
  prayers: PrayerTimeEntry[],
  nowMs: number = Date.now(),
): NextPrayerSummary {
  if (prayers.length === 0) {
    return { next: null, remainingMs: 0 };
  }

  const upcoming = prayers.find((p) => p.timestamp > nowMs);
  if (upcoming) {
    return { next: upcoming, remainingMs: upcoming.timestamp - nowMs };
  }

  // After Isha: next prayer is tomorrow's Fajr
  const tomorrowFajrTimestamp = prayers[0].timestamp + 24 * 60 * 60 * 1000;
  return {
    next: { ...prayers[0], timestamp: tomorrowFajrTimestamp },
    remainingMs: tomorrowFajrTimestamp - nowMs,
  };
}

export function playSalahChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25]; // C5 -> E5 soft chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.5);
    });
  } catch {
    // Ignore autoplay blocks
  }
}

export function getBrowserNotificationLabel(isElectron: boolean): {
  label: string;
  tone: 'success' | 'neutral' | 'danger';
} {
  if (isElectron) {
    return { label: 'Native OS Host', tone: 'success' };
  }
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return { label: 'In-App Chime Fallback', tone: 'neutral' };
  }
  if (Notification.permission === 'granted') {
    return { label: 'Browser Alerts Granted', tone: 'success' };
  }
  if (Notification.permission === 'denied') {
    return { label: 'Browser Blocked · Fallback Active', tone: 'danger' };
  }
  return { label: 'Permission Prompt Pending', tone: 'neutral' };
}
