import { BrowserWindow, screen, shell } from 'electron';
import { join } from 'path';
import { appendFileSync } from 'fs';
import {
  DEFAULT_GAP,
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  resolveWindowSize,
  topRightPosition
} from '@shared/geometry';
import { settingsStore } from './store';

let mainWindow: BrowserWindow | null = null;

function debugLog(line: string): void {
  try {
    appendFileSync(join(process.cwd(), 'app-debug.log'), `${new Date().toISOString()} ${line}\n`);
  } catch {
    /* ignore */
  }
}

export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}

export function createMainWindow(iconPath?: string): BrowserWindow {
  const settings = settingsStore.getSettings();
  const { width, height } = resolveWindowSize(settings);
  const work = screen.getPrimaryDisplay().workArea;
  const pos = topRightPosition(work, width, height, DEFAULT_GAP);

  mainWindow = new BrowserWindow({
    width: width || DEFAULT_WINDOW_WIDTH,
    height: height || DEFAULT_WINDOW_HEIGHT,
    x: pos.x,
    y: pos.y,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    minWidth: 320,
    minHeight: 240,
    backgroundColor: '#FFFFFF',
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  // Выше обычного topmost (screen-saver level)
  mainWindow.setAlwaysOnTop(true, 'screen-saver');

  // Не показывать в панели задач
  mainWindow.setMenuBarVisibility?.(false);

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    debugLog('ready-to-show');
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.webContents.on(
    'console-message',
    (_e, level, message, line, sourceId) => {
      debugLog(`console[${level}] ${message} (${sourceId}:${line})`);
      if (level >= 2 || /error|failed|uncaught/i.test(message)) {
        console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`);
      }
    }
  );

  mainWindow.webContents.on('did-finish-load', () => {
    debugLog('did-finish-load');
  });

  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    debugLog(`did-fail-load ${code} ${desc} ${url}`);
    console.error(`[load] fail ${code} ${desc} ${url}`);
  });

  mainWindow.webContents.on('preload-error', (_e, preloadPath, error) => {
    debugLog(`preload-error ${preloadPath}: ${error?.message ?? error}`);
    console.error(`[preload] ${preloadPath}:`, error);
  });

  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    debugLog(`render-process-gone ${details.reason} ${details.exitCode}`);
    console.error('[crash]', details.reason, details.exitCode);
  });

  mainWindow.webContents.on('did-fail-provisional-load', (_e, code, desc) => {
    debugLog(`did-fail-provisional-load ${code} ${desc}`);
  });

  // Внешние ссылки — в браузере
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  return mainWindow;
}

/** Показать окно поверх всех (сценарии) */
export function revealMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  }
  const win = mainWindow;
  if (!win) return;
  win.setAlwaysOnTop(true, 'screen-saver');
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

/** Свернуть в трей (кнопка «−») */
export function hideMainWindow(): void {
  mainWindow?.hide();
}

export function closeToTray(): void {
  // окно скрыто, приложение живёт
  hideMainWindow();
}
