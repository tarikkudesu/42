import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC_CHANNELS,
  type AppBridgeAPI,
  type AppSettings,
  type CleanerExecuteRequest,
  type LeaderboardQuery,
  type SalahSettings,
  type Save42CredentialsRequest,
} from '../../src/shared/ipc/channels.js';

const appBridge: AppBridgeAPI = {
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO),
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch),
  getAuthStatus: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_42_STATUS),
  loginWith42: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_42_LOGIN),
  logout42: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_42_LOGOUT),
  save42Credentials: (req: Save42CredentialsRequest) =>
    ipcRenderer.invoke(IPC_CHANNELS.AUTH_42_SAVE_CREDENTIALS, req),
  clear42Credentials: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_42_CLEAR_CREDENTIALS),
  getUserCursus: (forceRefresh?: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.XP_GET_CURSUS, forceRefresh === true),
  lookupUserCursus: (login: string) => ipcRenderer.invoke(IPC_CHANNELS.XP_LOOKUP_USER, login),
  fetchLeaderboard: (query: LeaderboardQuery) =>
    ipcRenderer.invoke(IPC_CHANNELS.LEADERBOARD_FETCH, query),
  scanCleaner: (includeWipe: boolean) => ipcRenderer.invoke(IPC_CHANNELS.CLEANER_SCAN, includeWipe),
  executeCleaner: (req: CleanerExecuteRequest) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLEANER_EXECUTE, req),
  getSalahTimes: (settings: SalahSettings) =>
    ipcRenderer.invoke(IPC_CHANNELS.SALAH_GET_TIMES, settings),
  testSalahNotification: () => ipcRenderer.invoke(IPC_CHANNELS.SALAH_TEST_NOTIFICATION),
  updateTrayStatus: (label: string) => ipcRenderer.send(IPC_CHANNELS.TRAY_UPDATE_STATUS, label),
  openPgnFile: () => ipcRenderer.invoke(IPC_CHANNELS.PGN_OPEN_FILE),
  getStockfishAssets: () => ipcRenderer.invoke(IPC_CHANNELS.STOCKFISH_GET_ASSETS),
};

contextBridge.exposeInMainWorld('appBridge', appBridge);
