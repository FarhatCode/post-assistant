/** Общие типы приложения (main + preload + renderer) */

export type ScenarioId = 'suhoor' | 'iftar' | 'night';

export type ScenarioPhase = 'idle' | 'pending' | 'done';

/** Времена намазов, приведённые к нужным сценариям */
export interface PrayerTimes {
  /** Имсак — конец сухура */
  imsak: string;
  /** Фаджр (bamdat) */
  bamdat: string;
  /** Магриб / ифтар (aqsham) */
  aqsham: string;
  /** Иша (ishaisani, fallback ishtibaq) */
  ishaisani?: string;
  /** Запасной Иша (ishtibaq) */
  ishtibaq?: string;
}

/** Сырой ответ namaztimes.kz */
export interface NamazTimesResponse {
  islamic_date: string;
  date: string;
  praytimes: Record<string, string>;
  attributes: {
    ID: string;
    countryID: string;
    CityName: string;
    qiblaangle?: string;
    magdeg?: string;
    [key: string]: string | undefined;
  };
}

export interface CityInfo {
  id: number;
  name: string;
  countryId?: number;
  regionId?: number;
}

/** Полный ответ по городу на день */
export interface DayPrayerTimes {
  cityId: number;
  cityName: string;
  gregorianDate: string;
  islamicDate: string;
  times: PrayerTimes;
  updatedAt: string;
  source: 'api' | 'cache';
}

export type FastCategory =
  | 'sunnah'
  | 'nafl'
  | 'recommended'
  | 'forbidden'
  | 'event'
  | 'ramadan'
  | 'obligatory';

export type FastPriority = 1 | 2 | 3;

export type RuleSeverity =
  | 'obligatory'
  | 'recommended'
  | 'discouraged'
  | 'forbidden'
  | 'informational';

export type Recurrence =
  | { kind: 'weekly'; weekdays: number[] }
  | { kind: 'weeklyExcept'; weekdays: number[]; exceptLastWeek?: boolean }
  | { kind: 'monthDay'; hijriMonth: number; days: number[] }
  | { kind: 'hijriRange'; hijriMonth: number; from: number; to: number }
  | { kind: 'afterRamadan'; count: number }
  | { kind: 'weekdaysInRamadan'; weekdays: number[] }
  | { kind: 'date'; hijriDate: string }
  | { kind: 'whiteDays' }
  | { kind: 'none' };

export interface FastType {
  id: string;
  name: string;
  category: FastCategory;
  priority: FastPriority;
  color: string;
  ruleIds: string[];
  sourceUrl: string;
  recurrence: Recurrence;
  note?: string;
}

export interface FastRule {
  id: string;
  fastTypeIds: string[];
  severity: RuleSeverity;
  title: string;
  detail: string;
  sourceUrl?: string;
}

export type ContentScenario = 'suhoor' | 'iftar' | 'night' | 'calendar-eve';

export interface ContentCard {
  id: string;
  scenario: ContentScenario;
  title: string;
  body: string;
  arabic?: string;
  translit?: string;
  sourceName: string;
  sourceUrl: string;
  tags: string[];
  priority: 1 | 2 | 3;
  order: number;
}

/** Запись учёта поста */
export interface FastingLogEntry {
  /** YYYY-MM-DD */
  dateISO: string;
  fastTypeId: string;
  planned: boolean;
  completed: boolean;
}

export type ThemeId = 'light' | 'dark' | 'cream';

export interface Settings {
  theme: ThemeId;
  cityId: number;
  cityName: string;
  /** Сколько минут до Фаджра показывать сухур-окно (15..30) */
  suhoorLeadMin: number;
  /** Ручной офсект времени, минут */
  timeOffsetMin: number;
  /** Режим размера окна */
  sizeMode: 'mm' | 'px';
  /** Кастомный размер в px (если sizeMode = px) */
  customWidthPx?: number;
  customHeightPx?: number;
  adhanVolume: number;
  adhanMuted: boolean;
  autostart: boolean;
  showCalendarOnStart: boolean;
  /** Напоминание накануне вечером о завтрашнем посте */
  eveningReminder: boolean;
  eveningReminderOffsetMin: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  cityId: 8359,
  cityName: 'Астана',
  suhoorLeadMin: 30,
  timeOffsetMin: 0,
  sizeMode: 'mm',
  adhanVolume: 0.8,
  adhanMuted: false,
  autostart: false,
  showCalendarOnStart: true,
  eveningReminder: true,
  eveningReminderOffsetMin: 45
};

/** Payload сценария, уходящий в renderer */
export interface ScenarioPayload {
  id: ScenarioId;
  /** Время срабатывания ISO */
  firedAt: string;
  times: DayPrayerTimes | null;
  /** Для ночи: план на завтра */
  tomorrowFastIds?: string[];
  /** Доп. данные (строки времени) */
  meta?: Record<string, string>;
}

export type WindowMode = 'calendar' | 'settings' | 'content';
