export const IPC_CHANNELS = {
  APP_GET_INFO: 'app:getInfo',
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  AUTH_42_STATUS: 'auth42:status',
  AUTH_42_LOGIN: 'auth42:login',
  AUTH_42_LOGOUT: 'auth42:logout',
  AUTH_42_SAVE_CREDENTIALS: 'auth42:saveCredentials',
  AUTH_42_CLEAR_CREDENTIALS: 'auth42:clearCredentials',
  XP_GET_CURSUS: 'xp:getCursus',
  XP_LOOKUP_USER: 'xp:lookupUser',
  LEADERBOARD_FETCH: 'leaderboard:fetch',
  CLEANER_SCAN: 'cleaner:scan',
  CLEANER_EXECUTE: 'cleaner:execute',
  SALAH_GET_TIMES: 'salah:getTimes',
  SALAH_TEST_NOTIFICATION: 'salah:testNotification',
  TRAY_UPDATE_STATUS: 'tray:updateStatus',
  PGN_OPEN_FILE: 'pgn:openFile',
  STOCKFISH_GET_ASSETS: 'stockfish:getAssets',
} as const;

export type ThemeMode = 'light' | 'dark';

export type FeatureRoute =
  | 'overview'
  | 'xp-rncp'
  | 'leaderboard'
  | 'typing'
  | 'chess-puzzles'
  | 'chess-stockfish'
  | 'chess-settings'
  | 'session-cleaner'
  | 'salah'
  | 'settings';

export type SalahCalculationMethod = 2 | 3 | 4 | 5 | 12 | 13 | 15;

export interface SalahSettings {
  city: string;
  country: string;
  method: SalahCalculationMethod;
  notifyBeforeMinutes: number;
  enabled: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  defaultCampusId: number;
  defaultCursusId: number;
  salah: SalahSettings;
}

export interface Auth42Status {
  configured: boolean;
  authenticated: boolean;
  login: string | null;
  campusId: number | null;
  avatarUrl: string | null;
  credentialSource: 'host' | 'env' | 'none';
  clientIdMasked: string | null;
}

export interface Save42CredentialsRequest {
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
}

export interface FortyTwoUserProjectRecord {
  id: number;
  mark: number | null;
  is_validated: boolean;
  status?: string;
  markedAt?: number;
}

export interface FortyTwoCursusSnapshot {
  id: number;
  name: string;
  slug: string;
  level: number;
  events: number;
  projects: Record<number, FortyTwoUserProjectRecord>;
  login?: string;
  fullName?: string;
  grade?: string | null;
  correctionPoints?: number;
  wallet?: number;
  avatarUrl?: string | null;
  poolYear?: string | null;
  poolMonth?: string | null;
  campusId?: number | null;
  beginAt?: string | null;
}

export interface CleanerTargetItem {
  id: string;
  path: string;
  label: string;
  bytes: number;
}

export interface CleanerCategoryScan {
  id: string;
  label: string;
  risk: 'safe' | 'medium' | 'wipe';
  description: string;
  itemCount: number;
  totalBytes: number;
  availableOnSystem: boolean;
  paths: CleanerTargetItem[];
}

export interface CleanerScanResult {
  scannedAt: number;
  platform: string;
  availableBytes: number;
  totalDiskBytes: number;
  usedDiskBytes: number;
  totalReclaimableBytes: number;
  categories: CleanerCategoryScan[];
}

export interface CleanerExecuteRequest {
  categoryIds: string[];
  wipeAppIds: string[];
  confirmed: boolean;
}

export interface CleanerExecuteResult {
  freedBytes: number;
  deletedCount: number;
  errors: string[];
}

export type PrayerName = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export interface PrayerTimeEntry {
  name: PrayerName;
  time24: string;
  timestamp: number;
}

export interface SalahScheduleResult {
  dateLabel: string;
  city: string;
  country: string;
  method: SalahCalculationMethod;
  prayers: PrayerTimeEntry[];
  source: 'aladhan' | 'offline-cache' | 'fallback';
  error?: string;
}

export interface SalahNotificationResult {
  ok: boolean;
  channel: 'electron' | 'notify-send' | 'browser' | 'in-app-fallback';
  permission: 'granted' | 'denied' | 'default' | 'unsupported' | 'iframe-blocked';
  message: string;
}

export interface LeaderboardQuery {
  campusId: number;
  cursusId: number;
  year: number;
  month: number;
  page: number;
}

export interface LeaderboardEntry {
  rank: number;
  login: string;
  fullName: string;
  level: number;
  correctionPoints: number;
  wallet: number;
  location: string | null;
  poolYear: string | null;
  poolMonth: string | null;
  avatarUrl: string | null;
}

export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  cached: boolean;
  fetchedAt: number;
  source: 'live' | 'unconfigured' | 'error';
  error?: string;
}

export interface OpenPgnFileResult {
  cancelled: boolean;
  fileName?: string;
  fileSize?: number;
  content?: string;
}

export interface StockfishAssetsResult {
  scriptText: string;
  wasmBytes: Uint8Array;
}

export interface AppBridgeAPI {
  getAppInfo: () => Promise<{ runtime: 'electron' | 'web'; platform: string; version: string }>;
  getSettings: () => Promise<AppSettings>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  getAuthStatus: () => Promise<Auth42Status>;
  loginWith42: () => Promise<Auth42Status>;
  logout42: () => Promise<Auth42Status>;
  save42Credentials: (req: Save42CredentialsRequest) => Promise<Auth42Status>;
  clear42Credentials: () => Promise<Auth42Status>;
  getUserCursus: (forceRefresh?: boolean) => Promise<FortyTwoCursusSnapshot | null>;
  lookupUserCursus: (login: string) => Promise<FortyTwoCursusSnapshot | null>;
  fetchLeaderboard: (query: LeaderboardQuery) => Promise<LeaderboardResponse>;
  scanCleaner: (includeWipe: boolean) => Promise<CleanerScanResult>;
  executeCleaner: (req: CleanerExecuteRequest) => Promise<CleanerExecuteResult>;
  getSalahTimes: (settings: SalahSettings) => Promise<SalahScheduleResult>;
  testSalahNotification: () => Promise<SalahNotificationResult>;
  updateTrayStatus: (label: string) => void;
  openPgnFile: () => Promise<OpenPgnFileResult>;
  getStockfishAssets: () => Promise<StockfishAssetsResult>;
}

declare global {
  interface Window {
    appBridge?: AppBridgeAPI;
  }
}
