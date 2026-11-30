import { app, Menu, nativeImage, Tray } from 'electron';
import type { BrowserWindow } from 'electron';

let tray: Tray | null = null;
let windowRef: (() => BrowserWindow | null) | null = null;
let quitHandler: (() => void) | null = null;
let lastPrayerText = 'Next prayer: Loading...';

function rebuildMenu(): void {
  if (!tray) return;
  const contextMenu = Menu.buildFromTemplate([
    { label: lastPrayerText, enabled: false },
    { type: 'separator' },
    {
      label: 'Open Dashboard',
      click: () => {
        const win = windowRef?.();
        if (win) {
          win.show();
          win.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        quitHandler?.();
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(contextMenu);
}

export function initSystemTray(
  getWindow: () => BrowserWindow | null,
  onQuitRequested: () => void,
): Tray {
  windowRef = getWindow;
  quitHandler = onQuitRequested;

  const icon = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAI0lEQVQ4T2NkYGD4z0ABYBw1gGE0DBhGwwC6A0YNGDUABgYAp3AQEV7vK0oAAAAASUVORK5CYII=',
  );

  tray = new Tray(icon);
  tray.setToolTip('42 Workspace — Background Salah Reminders Active');
  rebuildMenu();

  tray.on('click', () => {
    const win = windowRef?.();
    if (win) {
      if (win.isVisible()) {
        win.focus();
      } else {
        win.show();
      }
    }
  });

  return tray;
}

export function updateTrayPrayerStatus(label: string): void {
  lastPrayerText = label;
  if (!tray) return;
  tray.setToolTip(`42 Workspace — ${label}`);
  rebuildMenu();
}
