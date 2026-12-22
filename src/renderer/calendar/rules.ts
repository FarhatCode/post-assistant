import registry from '@content/fasts/registry.json';
import rules from '@content/fasts/rules.json';
import type { FastRule, FastType, Recurrence } from '@shared/types';
import { dateISO, addDays } from '@shared/time';

export const FAST_TYPES: FastType[] = (
  registry as { fastTypes: FastType[] }
).fastTypes;

export const FAST_RULES: FastRule[] = (rules as { rules: FastRule[] }).rules;

export function getFastType(id: string): FastType | undefined {
  return FAST_TYPES.find((f) => f.id === id);
}

export function rulesFor(type: FastType): FastRule[] {
  return FAST_RULES.filter((r) => r.fastTypeIds.includes(type.id));
}

export function rulesByIds(ids: string[]): FastRule[] {
  return ids
    .map((id) => FAST_RULES.find((r) => r.id === id))
    .filter((r): r is FastRule => !!r);
}

/** Упрощённая исламская дата из API (H-MM-DD) */
export function parseHijri(iso: string | undefined): {
  month: number;
  day: number;
} | null {
  if (!iso) return null;
  const m = /^(\d{3,4})-(\d{1,2})-(\d{1,2})$/.exec(iso.trim());
  if (!m) return null;
  return { month: parseInt(m[2], 10), day: parseInt(m[3], 10) };
}

/** Дни недели: 0=вс … 6=сб — в JS Date.getDay() */
function weekdayOf(d: Date): number {
  return d.getDay();
}

function hijriApprox(d: Date): { month: number; day: number } {
  // Грубая синодическая аппроксимация для сетки (без астрономии):
  // эпоха: 16 июля 622 г. (1 Мухаррам ≈ 16.07.622 по JD)
  const epoch = Date.UTC(622, 6, 16);
  const ms = d.getTime() - epoch + d.getTimezoneOffset() * 60000;
  const days = Math.floor(ms / 86400000);
  const lunar = 29.530588 * days;
  const month = ((Math.floor(lunar / 29.530588) % 12) + 12) % 12 || 12;
  const monthIndex = ((Math.floor(lunar / 29.530588) % 12) + 12) % 12;
  const day = Math.max(1, Math.floor(lunar - monthIndex * 29.530588) + 1);
  return { month: month === 0 ? 12 : month, day: Math.min(30, day) };
}

/** Насколько «к середине месяца» мы по грубой аппроксимации — белые дни 13–15 */
function isWhiteDay(d: Date): boolean {
  const h = hijriApprox(d);
  return h.day >= 13 && h.day <= 15;
}

/**
 * Типы постов, действующие для заданной даты (по recurrence).
 * Для monthDay/hijriRange используется приближение хиджры —
 * точные даты месяцев берутся из API islamic_date при наличии.
 */
export function fastTypesForDate(
  d: Date,
  opts?: { islamicDate?: string | null }
): FastType[] {
  const out: FastType[] = [];
  const wd = weekdayOf(d);
  const hij = parseHijri(opts?.islamicDate ?? undefined) ?? hijriApprox(d);

  for (const t of FAST_TYPES) {
    if (matchesRecurrence(t.recurrence, d, wd, hij)) {
      out.push(t);
    }
  }

  // Пятница отдельно — помечаем forbidden-тип friday_alone как событие дня (мягкая метка)
  // (сам тип уже попадает по weekly)

  return out;
}

function matchesRecurrence(
  r: Recurrence,
  d: Date,
  wd: number,
  hij: { month: number; day: number }
): boolean {
  switch (r.kind) {
    case 'weekly':
      return r.weekdays.includes(wd);
    case 'weeklyExcept': {
      if (!r.weekdays.includes(wd)) return false;
      if (r.exceptLastWeek) {
        const day = d.getDate();
        // последняя неделя месяца
        const next = new Date(d);
        next.setDate(day + 7);
        if (next.getMonth() !== d.getMonth()) return false;
      }
      return true;
    }
    case 'monthDay':
      return r.hijriMonth === hij.month && r.days.includes(hij.day);
    case 'hijriRange':
      return r.hijriMonth === hij.month && hij.day >= r.from && hij.day <= r.to;
    case 'whiteDays':
      return isWhiteDay(d);
    case 'weekdaysInRamadan':
      return false; // Рамадан отмечается вручную / по точному хиджре
    case 'afterRamadan':
      return false;
    case 'date':
      return false;
    case 'none':
    default:
      return false;
  }
}

/** Завтра какие типы планировать (для evening reminder) */
export function fastTypesForTomorrow(): FastType[] {
  return fastTypesForDate(addDays(new Date(), 1));
}

export { dateISO };
