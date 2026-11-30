import type { TypingDurationMs, TypingSessionRecord, TypingWordMode } from '../types';

const DURATION_KEY = '42_workspace_typing_duration_v1';
const MODE_KEY = '42_workspace_typing_mode_v1';
const HISTORY_KEY = '42_workspace_typing_history_v1';
const MAX_HISTORY_RECORDS = 25;

export function loadPreferredDuration(): TypingDurationMs {
  try {
    const raw = Number(window.localStorage.getItem(DURATION_KEY));
    if (raw === 15000 || raw === 30000 || raw === 60000) return raw;
  } catch {
    // ignore storage failures
  }
  return 15000;
}

export function savePreferredDuration(duration: TypingDurationMs): void {
  try {
    window.localStorage.setItem(DURATION_KEY, String(duration));
  } catch {
    // ignore storage failures
  }
}

export function loadPreferredWordMode(): TypingWordMode {
  try {
    const raw = window.localStorage.getItem(MODE_KEY);
    if (raw === 'standard' || raw === 'code42') return raw;
  } catch {
    // ignore storage failures
  }
  return 'standard';
}

export function savePreferredWordMode(mode: TypingWordMode): void {
  try {
    window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    // ignore storage failures
  }
}

export function loadTypingHistory(): TypingSessionRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendTypingHistory(record: TypingSessionRecord): TypingSessionRecord[] {
  const existing = loadTypingHistory();
  const next = [record, ...existing].slice(0, MAX_HISTORY_RECORDS);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage failures
  }
  return next;
}

export function clearTypingHistory(): void {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore storage failures
  }
}
