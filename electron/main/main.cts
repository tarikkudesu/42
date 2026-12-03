import 'dotenv/config';
import { app, BrowserWindow, Menu, session, shell } from 'electron';
import * as path from 'node:path';
import { registerIpcHandlers } from './ipc.cjs';
import { startSalahScheduler, stopSalahScheduler } from './salah.cjs';
import { initSystemTray } from './tray.cjs';

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;

if (process.platform === 'win32') {
  app.setAppUserModelId('com.fortytwoworkspace.app');
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: '42 Workspace',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Keep running in the system tray so Salah reminders continue firing when closed
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged ? 'http://localhost:3000' : null);
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../../../dist/index.html'));
  }
}

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.webRequest.onBeforeSendHeaders(
      { urls: ['https://cdn.intra.42.fr/*'] },
      (details, callback) => {
        delete details.requestHeaders.Referer;
        callback({ requestHeaders: details.requestHeaders });
      },
    );
    registerIpcHandlers(() => mainWindow);
    initSystemTray(
      () => mainWindow,
      () => {
        isQuitting = true;
      },
    );
    startSalahScheduler();
    createWindow();

    app.on('activate', () => {
      if (mainWindow) {
        mainWindow.show();
      } else {
        createWindow();
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopSalahScheduler();
  });
}
