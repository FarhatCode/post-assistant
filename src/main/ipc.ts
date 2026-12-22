import { ipcMain, shell, BrowserWindow, app } from 'electron';
import { settingsStore, logStore, quitApp } from './store';
import { fetchTodayTimes, searchCities } from './prayerTimes';
import { hideMainWindow, revealMainWindow, getMainWindow } from './window';
import { applyAutostart } from './autostart';
import { rearm } from './scheduler';
import type { FastingLogEntry, Settings } from '@shared/types';

export function registerIpc(): void {
  ipcMain.handle('settings:get', () => settingsStore.getSettings());

  ipcMain.handle('settings:set', (_e, patch: Partial<Settings>) => {
    const next = settingsStore.setSettings(patch);
    if (typeof patch.autostart === 'boolean') {
      applyAutostart(patch.autostart);
    }
    if (
      patch.cityId !== undefined ||
      patch.timeOffsetMin !== undefined ||
      patch.suhoorLeadMin !== undefined ||
      patch.eveningReminder !== undefined ||
      patch.eveningReminderOffsetMin !== undefined
    ) {
      rearm();
    }
    if (patch.sizeMode !== undefined || patch.customWidthPx || patch.customHeightPx) {
      const win = getMainWindow();
      if (win) {
        // размер применяется при следующем старте окна; можно пересоздать
      }
    }
    return next;
  });

  ipcMain.handle('times:get', async () => {
    return fetchTodayTimes();
  });

  ipcMain.handle('cities:search', async (_e, q: string) => {
    return searchCities(q);
  });

  ipcMain.handle('log:getAll', () => logStore.getAll());

  ipcMain.handle('log:upsert', (_e, entry: FastingLogEntry) => {
    return logStore.upsert(entry);
  });

  ipcMain.handle(
    'log:remove',
    (_e, dateISO: string, fastTypeId: string) => {
      return logStore.remove(dateISO, fastTypeId);
    }
  );

  ipcMain.handle('window:hide', () => {
    hideMainWindow();
  });

  ipcMain.handle('window:show', () => {
    revealMainWindow();
  });

  ipcMain.handle('window:setAlwaysOnTop', (_e, flag: boolean) => {
    getMainWindow()?.setAlwaysOnTop(flag, 'screen-saver');
  });

  ipcMain.handle('shell:openExternal', (_e, url: string) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      return shell.openExternal(url);
    }
  });

  ipcMain.handle('app:quit', () => quitApp());

  ipcMain.handle('app:rearm', () => {
    rearm();
  });

  ipcMain.handle('navigate', (_e, mode: string) => {
    const win = BrowserWindow.getFocusedWindow() ?? getMainWindow();
    win?.webContents.send('navigate', mode);
  });

  ipcMain.handle('adhan:path', () => {
    // путь передаётся в payload; здесь можно получить повторно
    return null;
  });

  void app;
}
