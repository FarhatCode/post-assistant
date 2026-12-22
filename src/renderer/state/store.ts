import { create } from 'zustand';
import type {
  DayPrayerTimes,
  FastingLogEntry,
  ScenarioPayload,
  Settings,
  WindowMode
} from '@shared/types';
import { DEFAULT_SETTINGS } from '@shared/types';

export type ActivePopup =
  | null
  | {
      scenario: 'suhoor' | 'iftar' | 'night';
      index: number;
      snoozeCount: number;
      payload: ScenarioPayload & {
        adhanPath?: string;
        adhanMuted?: boolean;
        adhanVolume?: number;
      };
    };

interface AppState {
  ready: boolean;
  mode: WindowMode;
  settings: Settings;
  times: DayPrayerTimes | null;
  log: FastingLogEntry[];
  popup: ActivePopup;
  menuOpen: boolean;
  eveningNote: string | null;
  /** счётчик тиков для обратного отсчёта */
  tick: number;

  setReady: (v: boolean) => void;
  setMode: (m: WindowMode) => void;
  setSettings: (s: Settings) => void;
  setTimes: (t: DayPrayerTimes | null) => void;
  setLog: (l: FastingLogEntry[]) => void;
  setPopup: (p: ActivePopup) => void;
  setMenuOpen: (v: boolean) => void;
  setEveningNote: (s: string | null) => void;
  bumpTick: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  ready: false,
  mode: 'calendar',
  settings: DEFAULT_SETTINGS,
  times: null,
  log: [],
  popup: null,
  menuOpen: false,
  eveningNote: null,
  tick: 0,

  setReady: (v) => set({ ready: v }),
  setMode: (m) => set({ mode: m, menuOpen: false }),
  setSettings: (s) => set({ settings: s }),
  setTimes: (t) => set({ times: t }),
  setLog: (l) => set({ log: l }),
  setPopup: (p) => set({ popup: p }),
  setMenuOpen: (v) => set({ menuOpen: v }),
  setEveningNote: (s) => set({ eveningNote: s }),
  bumpTick: () => set((st) => ({ tick: st.tick + 1 }))
}));
