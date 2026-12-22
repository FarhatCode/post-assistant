import type { DayPrayerTimes, ScenarioPayload, ScenarioId } from '@shared/types';
import { dateISO, parseHHMM, addDays, startOfDay } from '@shared/time';
import { fetchTodayTimes } from './prayerTimes';
import { settingsStore, firedStore, logStore } from './store';
import { getMainWindow, revealMainWindow, createMainWindow } from './window';
import { getAdhanPath, playAdhanMarker } from './adhanPlayer';

type TimerHandle = ReturnType<typeof setTimeout>;

interface ArmedScenario {
  id: ScenarioId;
  at: number;
  timer: TimerHandle;
}

let armed: ArmedScenario[] = [];
let refreshTimer: TimerHandle | null = null;
let lastDayKey = '';

export interface ScheduleContext {
  times: DayPrayerTimes;
}

function sendScenario(payload: ScenarioPayload): void {
  let win = getMainWindow();
  if (!win || win.isDestroyed()) {
    win = createMainWindow();
  }
  revealMainWindow();
  playAdhanMarker();
  win?.webContents.send('scenario:start', {
    ...payload,
    adhanPath: getAdhanPath(),
    adhanMuted: settingsStore.get('adhanMuted'),
    adhanVolume: settingsStore.get('adhanVolume')
  });
}

function clearArmed(): void {
  for (const a of armed) clearTimeout(a.timer);
  armed = [];
}

function armAt(id: ScenarioId, when: Date, times: DayPrayerTimes): void {
  const now = Date.now();
  const delay = when.getTime() - now;
  const day = dateISO(when);
  const key = `${day}:${id}`;

  if (firedStore.wasFired(day, id)) return;
  if (delay < 0) {
    // уже прошло — не стреляем задним числом (кроме окна +5 минут после ифтара)
    if (id === 'iftar' && delay > -5 * 60_000) {
      // окно 5 минут после — показать можно
    } else {
      return;
    }
  }
  const timeoutDelay = Math.max(delay, 0);
  const timer = setTimeout(() => {
    if (firedStore.wasFired(dateISO(), id)) return;
    firedStore.markFired(dateISO(), id);
    const payload: ScenarioPayload = {
      id,
      firedAt: new Date().toISOString(),
      times,
      meta: {
        imsak: times.times.imsak,
        fajr: times.times.bamdat,
        maghrib: times.times.aqsham,
        isha: times.times.ishaisani ?? times.times.ishtibaq ?? ''
      }
    };
    sendScenario(payload);
    if (id === 'night') {
      // план на завтра — напоминание вечером накануне уже в календаре
    }
  }, timeoutDelay);
  armed.push({ id, at: when.getTime(), timer });
  void key;
}

/** Вечернее напоминание накануне о завтрашнем посте */
function eveningReminderKey(): string {
  return `${dateISO()}:evening`;
}

export async function scheduleToday(force = false): Promise<void> {
  const day = dateISO();
  if (!force && day === lastDayKey && armed.length > 0) return;
  lastDayKey = day;

  clearArmed();

  const settings = settingsStore.getSettings();
  const times = await fetchTodayTimes(settings.cityId);
  const offsetMs = settings.timeOffsetMin * 60_000;

  const base = startOfDay();
  const imsak = parseHHMM(times.times.imsak, base).getTime() + offsetMs;
  const fajr = parseHHMM(times.times.bamdat, base).getTime() + offsetMs;
  const maghrib = parseHHMM(times.times.aqsham, base).getTime() + offsetMs;
  const ishaRaw = times.times.ishaisani ?? times.times.ishtibaq ?? '';
  const isha = ishaRaw
    ? parseHHMM(ishaRaw, base).getTime() + offsetMs
    : maghrib + 60 * 60_000;

  const suhoorLead = settings.suhoorLeadMin;
  // Сухур: за N минут до Фаджра
  armAt('suhoor', new Date(fajr - suhoorLead * 60_000), times);
  // Жёсткое напоминание за 15 мин до имсака (если окно больше 15)
  if (suhoorLead > 15) {
    armAt('suhoor', new Date(imsak - 15 * 60_000), times);
  }
  // Ифтар — в Магриб
  armAt('iftar', new Date(maghrib), times);
  // Ночь — после Иша
  armAt('night', new Date(isha), times);

  // Вечернее напоминание о завтрашнем посте: за eveningReminderOffsetMin до Магриба
  if (settings.eveningReminder) {
    const eveningAt = new Date(maghrib - settings.eveningReminderOffsetMin * 60_000);
    if (!firedStore.wasFired(day, 'evening')) {
      const delay = eveningAt.getTime() - Date.now();
      if (delay >= 0) {
        const timer = setTimeout(() => {
          firedStore.markFired(dateISO(), 'evening');
          const win = getMainWindow();
          const planned = logStore
            .getAll()
            .filter((e) => e.dateISO === dateISO(addDays(new Date(), 1)) && e.planned);
          win?.webContents.send('evening:reminder', {
            date: dateISO(addDays(new Date(), 1)),
            plannedCount: planned.length
          });
        }, delay);
        armed.push({ id: 'night', at: eveningAt.getTime(), timer });
      }
    }
  }

  // Следующая полночь — перевооружение
  if (refreshTimer) clearTimeout(refreshTimer);
  const now = new Date();
  const nextMidnight = startOfDay(addDays(now, 1));
  const msToMidnight = nextMidnight.getTime() - now.getTime() + 5_000;
  refreshTimer = setTimeout(() => {
    void scheduleToday(true);
  }, Math.max(msToMidnight, 60_000));
}

export async function initScheduler(): Promise<void> {
  await scheduleToday(true);

  // Периодическая сверка каждые 5 минут (напр. после сна ПК)
  setInterval(() => {
    void scheduleToday();
  }, 5 * 60_000);
}

export function disarmAll(): void {
  clearArmed();
}

export function rearm(): void {
  void scheduleToday(true);
}
