import { app } from 'electron';

export function applyAutostart(enable: boolean): void {
  try {
    app.setLoginItemSettings({
      openAtLogin: enable,
      path: process.execPath,
      args: process.env.APPIMAGE ? [] : []
    });
  } catch (e) {
    console.error('autostart error', e);
  }
}
