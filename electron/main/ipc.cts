import { app, type BrowserWindow, dialog, ipcMain } from 'electron';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  IPC_CHANNELS,
  type AppSettings,
  type CleanerExecuteRequest,
  type LeaderboardQuery,
  type OpenPgnFileResult,
  type SalahSettings,
  type Save42CredentialsRequest,
  type StockfishAssetsResult,
} from '../../src/shared/ipc/channels.js';
import { executeCleanTargets, scanCleanTargets } from './cleaner.cjs';
import {
  clear42Credentials,
  fetchLeaderboard,
  getAuthStatus,
  getUserCursus,
  loginWith42,
  logout42,
  lookupUserCursus,
  save42Credentials,
} from './fortyTwo.cjs';
import { getSalahTimes, sendSalahOsNotification } from './salah.cjs';
import { getSettings, updateSettings } from './store.cjs';
import { updateTrayPrayerStatus } from './tray.cjs';

export function registerIpcHandlers(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, () => ({
    runtime: 'electron' as const,
    platform: process.platform,
    version: app.getVersion(),
  }));

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => getSettings());

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_event, patch: unknown) => {
    if (!patch || typeof patch !== 'object') {
      throw new Error('Invalid settings payload.');
    }
    return updateSettings(patch as Partial<AppSettings>);
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_42_STATUS, () => getAuthStatus());

  ipcMain.handle(IPC_CHANNELS.AUTH_42_LOGIN, () => loginWith42(getMainWindow()));

  ipcMain.handle(IPC_CHANNELS.AUTH_42_LOGOUT, () => logout42());

  ipcMain.handle(IPC_CHANNELS.AUTH_42_SAVE_CREDENTIALS, (_event, req: unknown) => {
    if (!req || typeof req !== 'object') {
      throw new Error('Invalid credentials payload.');
    }
    const payload = req as Partial<Save42CredentialsRequest>;
    if (typeof payload.clientId !== 'string' || typeof payload.clientSecret !== 'string') {
      throw new Error('Client ID and Client Secret are required.');
    }
    if (payload.redirectUri !== undefined && typeof payload.redirectUri !== 'string') {
      throw new Error('Invalid redirect URI.');
    }
    return save42Credentials({
      clientId: payload.clientId,
      clientSecret: payload.clientSecret,
      redirectUri: payload.redirectUri,
    });
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_42_CLEAR_CREDENTIALS, () => clear42Credentials());

  ipcMain.handle(IPC_CHANNELS.XP_GET_CURSUS, (_event, forceRefresh: unknown) =>
    getUserCursus(forceRefresh === true),
  );

  ipcMain.handle(IPC_CHANNELS.XP_LOOKUP_USER, (_event, login: unknown) => {
    if (typeof login !== 'string' || !login.trim()) {
      throw new Error('A valid 42 login is required.');
    }
    return lookupUserCursus(login);
  });

  ipcMain.handle(IPC_CHANNELS.LEADERBOARD_FETCH, (_event, query: unknown) => {
    if (!query || typeof query !== 'object') {
      throw new Error('Invalid leaderboard query.');
    }
    const q = query as LeaderboardQuery;
    if (
      !Number.isFinite(q.campusId) ||
      !Number.isFinite(q.cursusId) ||
      !Number.isFinite(q.year) ||
      !Number.isFinite(q.month) ||
      !Number.isFinite(q.page)
    ) {
      throw new Error('Invalid leaderboard filter parameters.');
    }
    return fetchLeaderboard(q);
  });

  ipcMain.handle(IPC_CHANNELS.CLEANER_SCAN, (_event, includeWipe: unknown) => {
    if (typeof includeWipe !== 'boolean') {
      throw new Error('Invalid cleaner scan parameter.');
    }
    return scanCleanTargets(includeWipe);
  });

  ipcMain.handle(IPC_CHANNELS.CLEANER_EXECUTE, (_event, req: unknown) => {
    if (!req || typeof req !== 'object') {
      throw new Error('Invalid cleaner execution payload.');
    }
    const payload = req as CleanerExecuteRequest;
    if (
      payload.confirmed !== true ||
      !Array.isArray(payload.categoryIds) ||
      !Array.isArray(payload.wipeAppIds)
    ) {
      throw new Error('Explicit user confirmation and valid target lists are required.');
    }
    return executeCleanTargets(payload);
  });

  ipcMain.handle(IPC_CHANNELS.SALAH_GET_TIMES, (_event, settings: unknown) => {
    if (!settings || typeof settings !== 'object') {
      throw new Error('Invalid Salah location settings.');
    }
    const s = settings as SalahSettings;
    if (typeof s.city !== 'string' || typeof s.country !== 'string' || !Number.isFinite(s.method)) {
      throw new Error('Invalid Salah settings.');
    }
    return getSalahTimes(s);
  });

  ipcMain.handle(IPC_CHANNELS.SALAH_TEST_NOTIFICATION, () =>
    sendSalahOsNotification(
      'Salah Reminder Active',
      'OS notifications are enabled and will fire even when the window is closed to tray.',
    ),
  );

  ipcMain.on(IPC_CHANNELS.TRAY_UPDATE_STATUS, (_event, label: unknown) => {
    if (typeof label === 'string') {
      updateTrayPrayerStatus(label.slice(0, 120));
    }
  });

  ipcMain.handle(IPC_CHANNELS.PGN_OPEN_FILE, async (): Promise<OpenPgnFileResult> => {
    const win = getMainWindow();
    const dialogOptions = {
      title: 'Select PGN Puzzle File',
      properties: ['openFile' as const],
      filters: [
        { name: 'PGN Chess Files', extensions: ['pgn', 'PGN', 'txt'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    };

    const result = win
      ? await dialog.showOpenDialog(win, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);

    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true };
    }

    const filePath = result.filePaths[0];
    const stats = await fs.stat(filePath);
    const MAX_PGN_BYTES = 128 * 1024 * 1024;
    if (stats.size > MAX_PGN_BYTES) {
      throw new Error('PGN file exceeds the 128 MB size limit.');
    }

    const content = await fs.readFile(filePath, 'utf-8');
    return {
      cancelled: false,
      fileName: path.basename(filePath),
      fileSize: stats.size,
      content,
    };
  });

  ipcMain.handle(IPC_CHANNELS.STOCKFISH_GET_ASSETS, async (): Promise<StockfishAssetsResult> => {
    const candidateDirs = [
      path.join(__dirname, '../../../dist/stockfish'),
      path.join(__dirname, '../../../public/stockfish'),
      path.join(app.getAppPath(), 'dist/stockfish'),
      path.join(app.getAppPath(), 'public/stockfish'),
    ];

    for (const dir of candidateDirs) {
      const jsPath = path.join(dir, 'stockfish-19-lite-single.js');
      const wasmPath = path.join(dir, 'stockfish-19-lite-single.wasm');
      try {
        const [scriptText, wasmBuffer] = await Promise.all([
          fs.readFile(jsPath, 'utf-8'),
          fs.readFile(wasmPath),
        ]);
        return {
          scriptText,
          wasmBytes: new Uint8Array(wasmBuffer),
        };
      } catch {
        // try next candidate directory
      }
    }

    throw new Error('Stockfish engine assets were not found in the application bundle.');
  });
}
