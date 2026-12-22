import Store from 'electron-store';
import type { FastingLogEntry, Settings } from '@shared/types';
import { DEFAULT_SETTINGS } from '@shared/types';

interface StoreSchema {
  settings: Settings;
  log: FastingLogEntry[];
  /** последние показанные карточки: "scenario:cardId" -> dateISO */
  lastShownCards: Record<string, string>;
  /** кэш times: cityId -> DayPrayerTimes */
  timesCache: Record<string, unknown>;
  /** срабатывавшие сценарии: "dateISO:scenario" -> true */
  firedToday: Record<string, boolean>;
}

const store = new Store<StoreSchema>({
  name: 'post-assistant',
  defaults: {
    settings: DEFAULT_SETTINGS,
    log: [],
    lastShownCards: {},
    timesCache: {},
    firedToday: {}
  }
});

export const settingsStore = {
  getSettings(): Settings {
    const s = store.get('settings');
    return { ...DEFAULT_SETTINGS, ...s };
  },
  get<K extends keyof Settings>(key: K): Settings[K] {
    return this.getSettings()[key];
  },
  setSettings(patch: Partial<Settings>): Settings {
    const next = { ...this.getSettings(), ...patch };
    store.set('settings', next);
    return next;
  },
  set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    const next = { ...this.getSettings(), [key]: value };
    store.set('settings', next);
  }
};

export const logStore = {
  getAll(): FastingLogEntry[] {
    return store.get('log', []);
  },
  upsert(entry: FastingLogEntry): FastingLogEntry[] {
    const list = this.getAll().filter(
      (e) => !(e.dateISO === entry.dateISO && e.fastTypeId === entry.fastTypeId)
    );
    list.push(entry);
    store.set('log', list);
    return list;
  },
  remove(dateISO: string, fastTypeId: string): FastingLogEntry[] {
    const list = this.getAll().filter(
      (e) => !(e.dateISO === dateISO && e.fastTypeId === fastTypeId)
    );
    store.set('log', list);
    return list;
  },
  byDate(dateISO: string): FastingLogEntry[] {
    return this.getAll().filter((e) => e.dateISO === dateISO);
  }
};

export const cardStore = {
  getLastShown(): Record<string, string> {
    return store.get('lastShownCards', {});
  },
  markShown(scenario: string, cardId: string, dateISO: string): void {
    const all = this.getLastShown();
    all[`${scenario}:${cardId}`] = dateISO;
    store.set('lastShownCards', all);
  },
  get(key: string): string | undefined {
    return this.getLastShown()[key];
  }
};

export const timesCacheStore = {
  get(cityId: number): unknown | undefined {
    const cache = store.get('timesCache', {});
    return cache[String(cityId)];
  },
  set(cityId: number, value: unknown): void {
    const cache = { ...store.get('timesCache', {}) };
    cache[String(cityId)] = value;
    store.set('timesCache', cache);
  }
};

export const firedStore = {
  wasFired(dateISO: string, scenario: string): boolean {
    const all = store.get('firedToday', {});
    return all[`${dateISO}:${scenario}`] === true;
  },
  markFired(dateISO: string, scenario: string): void {
    const all = { ...store.get('firedToday', {}) };
    const prefix = `${dateISO}:`;
    for (const k of Object.keys(all)) {
      if (!k.startsWith(prefix)) delete all[k];
    }
    all[`${dateISO}:${scenario}`] = true;
    store.set('firedToday', all);
  },
  resetDay(dateISO: string): void {
    const all = { ...store.get('firedToday', {}) };
    for (const k of Object.keys(all)) {
      if (!k.startsWith(`${dateISO}:`)) delete all[k];
    }
    store.set('firedToday', all);
  }
};

export function quitApp(): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { app } = require('electron') as typeof import('electron');
  app.quit();
}

export { store };
