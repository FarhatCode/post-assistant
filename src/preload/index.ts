import { contextBridge, ipcRenderer } from 'electron';
import type {
  DayPrayerTimes,
  FastingLogEntry,
  ScenarioPayload,
  Settings
} from '@shared/types';

export interface ElectronAPI {
  getSettings(): Promise<Settings>;
  setSettings(patch: Partial<Settings>): Promise<Settings>;
  getTimes(): Promise<DayPrayerTimes>;
  searchCities(q: string): Promise<Array<{ id: number; name: string }>>;
  logGetAll(): Promise<FastingLogEntry[]>;
  logUpsert(entry: FastingLogEntry): Promise<FastingLogEntry[]>;
  logRemove(dateISO: string, fastTypeId: string): Promise<FastingLogEntry[]>;
  hideWindow(): Promise<void>;
  showWindow(): Promise<void>;
  openExternal(url: string): Promise<void>;
  quit(): Promise<void>;
  rearm(): Promise<void>;
  navigate(mode: string): Promise<void>;
  onScenario(cb: (payload: ScenarioPayload & { adhanPath?: string; adhanMuted?: boolean; adhanVolume?: number }) => void): () => void;
  onEveningReminder(cb: (data: { date: string; plannedCount: number }) => void): () => void;
  onNavigate(cb: (mode: string) => void): () => void;
}

const api: ElectronAPI = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  getTimes: () => ipcRenderer.invoke('times:get'),
  searchCities: (q) => ipcRenderer.invoke('cities:search', q),
  logGetAll: () => ipcRenderer.invoke('log:getAll'),
  logUpsert: (entry) => ipcRenderer.invoke('log:upsert', entry),
  logRemove: (dateISO, fastTypeId) =>
    ipcRenderer.invoke('log:remove', dateISO, fastTypeId),
  hideWindow: () => ipcRenderer.invoke('window:hide'),
  showWindow: () => ipcRenderer.invoke('window:show'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  quit: () => ipcRenderer.invoke('app:quit'),
  rearm: () => ipcRenderer.invoke('app:rearm'),
  navigate: (mode) => ipcRenderer.invoke('navigate', mode),
  onScenario: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, payload: ScenarioPayload & { adhanPath?: string; adhanMuted?: boolean; adhanVolume?: number }) =>
      cb(payload);
    ipcRenderer.on('scenario:start', handler);
    return () => ipcRenderer.removeListener('scenario:start', handler);
  },
  onEveningReminder: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, data: { date: string; plannedCount: number }) =>
      cb(data);
    ipcRenderer.on('evening:reminder', handler);
    return () => ipcRenderer.removeListener('evening:reminder', handler);
  },
  onNavigate: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, mode: string) => cb(mode);
    ipcRenderer.on('navigate', handler);
    return () => ipcRenderer.removeListener('navigate', handler);
  }
};

contextBridge.exposeInMainWorld('api', api);
