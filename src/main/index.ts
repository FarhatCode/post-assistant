import { app, BrowserWindow, screen } from 'electron';
import { join } from 'path';
import { appendFileSync } from 'fs';
import { createMainWindow } from './window';
import { createTray } from './tray';
import { initScheduler } from './scheduler';
import { settingsStore } from './store';
import { applyAutostart } from './autostart';
import { registerIpc } from './ipc';

function bootLog(line: string): void {
  try {
    appendFileSync(join(process.cwd(), 'app-debug.log'), `${new Date().toISOString()} boot ${line}\n`);
  } catch {
    /* ignore */
  }
}

bootLog(`start argv=${process.argv.join(' ')}`);

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const wins = BrowserWindow.getAllWindows();
    const win = wins[0];
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    bootLog('ready');
    registerIpc();

    const iconPath = join(app.getAppPath(), 'assets', 'icons', 'tray.png');
    createMainWindow(iconPath);
    bootLog('window created');
    createTray(iconPath);
    applyAutostart(settingsStore.get('autostart'));

    await initScheduler();
    bootLog('scheduler ready');

    // Смена DPI/монитора — вернуть окно в правый верхний угол
    screen.on('display-metrics-changed', () => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win) {
        const work = screen.getPrimaryDisplay().workArea;
        const { width, height } = win.getBounds();
        const gap = 136;
        win.setPosition(
          Math.max(work.x, work.x + work.width - width - gap),
          Math.max(work.y, work.y + gap)
        );
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow(iconPath);
      }
    });
  });

  // Не выходим при закрытии всех окон — живём в трее
  app.on('window-all-closed', () => {
    /* no-op: tray */
  });
}
