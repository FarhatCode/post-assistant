import type { FastCategory, FastPriority, RuleSeverity } from './types';

export const APP_NAME = 'Пост — напоминания и календарь';
export const APP_ID = 'com.asar.postassistant';

export const ASAR_FORUM = 'https://asar-forum.com';

/** Цвета календарной сетки (как в ТЗ) */
export const CALENDAR_COLORS = {
  /** зелёный — желательный пост */
  recommended: '#2E7D32',
  /** красный — запрещённый день */
  forbidden: '#C62828',
  /** синий — событие (Рамадан и т.п.) */
  event: '#1565C0',
  nafl: '#43A047',
  sunnah: '#2E7D32',
  ramadan: '#1565C0',
  /** янтарный — спорный/особый */
  warn: '#F9A825',
  /** фиолетовый — месяцы с оговорками */
  cautious: '#8E24AA',
  /** бирюза — событие типа Арафа */
  teal: '#00838F',
  /** сине-фиолет — побуждение */
  violet: '#5E35B1'
} as const;

export const CATEGORY_COLORS: Record<FastCategory, string> = {
  sunnah: CALENDAR_COLORS.sunnah,
  nafl: CALENDAR_COLORS.nafl,
  recommended: CALENDAR_COLORS.recommended,
  forbidden: CALENDAR_COLORS.forbidden,
  event: CALENDAR_COLORS.event,
  ramadan: CALENDAR_COLORS.ramadan,
  obligatory: '#B71C1C'
};

export const CATEGORY_LABELS: Record<FastCategory, string> = {
  sunnah: 'Сунна',
  nafl: 'Нафль',
  recommended: 'Желательный',
  forbidden: 'Запрещённый',
  event: 'Событие',
  ramadan: 'Рамадан',
  obligatory: 'Обязательный'
};

export const SEVERITY_LABELS: Record<RuleSeverity, string> = {
  obligatory: 'Обязательно',
  recommended: 'Желательно',
  discouraged: 'Нежелательно',
  forbidden: 'Запрещено',
  informational: 'Справочно'
};

export const PRIORITY_LABELS: Record<FastPriority, string> = {
  1: 'Высший',
  2: 'Средний',
  3: 'Низкий'
};

/** Легенда календаря */
export const LEGEND_ITEMS: Array<{ color: string; label: string }> = [
  { color: '#2E7D32', label: 'желательный' },
  { color: '#43A047', label: 'нафль' },
  { color: '#1565C0', label: 'событие / Рамадан' },
  { color: '#C62828', label: 'запрещённый' },
  { color: '#F9A825', label: 'спорный / внимание' },
  { color: '#8E24AA', label: 'запретные месяцы' }
];

export const MONTHS_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь'
];

/** Ключи localStorage / store для кэша API */
export const CACHE_PREFIX = 'namaztimes:';

export const NAMAZ_API_BASE = 'https://namaztimes.kz/api/praytimes';

/** Ссылка из ТЗ — сухур */
export const SUHOOR_SOURCE_URL = `${ASAR_FORUM}/viewtopic.php?t=170&start=10`;
