import { Tray, Menu, nativeImage, app } from 'electron';
import { APP_NAME } from '@shared/constants';
import { getMainWindow, hideMainWindow, revealMainWindow } from './window';
import { quitApp } from './store';

let tray: Tray | null = null;

const TRAY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAKklEQVR42mNgGAWjYBSMglEwCkbBKBgFo2AUjIJRMApGwSgYBaNgFIwCAAgQAAF/lPurAAAAAElFTkSuQmCC';

function loadTrayImage(iconPath?: string): Electron.NativeImage {
  if (iconPath) {
    try {
      const img = nativeImage.createFromPath(iconPath);
      if (!img.isEmpty()) return img.resize({ width: 16, height: 16 });
    } catch {
      /* fallback ниже */
    }
  }
  const buf = Buffer.from(TRAY_PNG_BASE64, 'base64');
  return nativeImage.createFromBuffer(buf);
}

export function createTray(iconPath?: string): Tray {
  const image = loadTrayImage(iconPath);
  tray = new Tray(image);
  tray.setToolTip(APP_NAME);

  const menu = Menu.buildFromTemplate([
    {
      label: 'Открыть календарь',
      click: () => revealMainWindow()
    },
    {
      label: 'Настройки',
      click: () => {
        revealMainWindow();
        getMainWindow()?.webContents.send('navigate', 'settings');
      }
    },
    { type: 'separator' },
    {
      label: 'Свернуть',
      click: () => hideMainWindow()
    },
    { type: 'separator' },
    {
      label: 'Выход',
      click: () => quitApp()
    }
  ]);

  tray.setContextMenu(menu);
  tray.on('double-click', () => revealMainWindow());

  app.on('before-quit', () => {
    tray?.destroy();
    tray = null;
  });

  return tray;
}

export function destroyTray(): void {
  tray?.destroy();
  tray = null;
}
