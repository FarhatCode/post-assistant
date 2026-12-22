import {
  NAMAZ_API_BASE,
  CACHE_PREFIX
} from '@shared/constants';
import type {
  DayPrayerTimes,
  NamazTimesResponse,
  PrayerTimes
} from '@shared/types';
import { dateISO } from '@shared/time';
import { settingsStore, timesCacheStore } from './store';

const FETCH_TIMEOUT_MS = 12_000;

function mapRawToPrayerTimes(raw: Record<string, string>): PrayerTimes {
  return {
    imsak: raw['imsak'] ?? '',
    bamdat: raw['bamdat'] ?? '',
    aqsham: raw['aqsham'] ?? '',
    ishaisani: raw['ishaisani'] || raw['ishtibaq'] || undefined,
    ishtibaq: raw['ishtibaq'] || undefined
  };
}

function toDay(
  cityId: number,
  cityName: string,
  res: NamazTimesResponse,
  source: 'api' | 'cache'
): DayPrayerTimes {
  return {
    cityId,
    cityName,
    gregorianDate: res.date,
    islamicDate: res.islamic_date,
    times: mapRawToPrayerTimes(res.praytimes ?? {}),
    updatedAt: new Date().toISOString(),
    source
  };
}

/**
 * Получить времена намазов для города (сегодня).
 * 1) Кэш (electron-store) — если свежий на сегодня
 * 2) namaztimes.kz API
 * 3) stale кэш при офлайне
 */
export async function fetchTodayTimes(
  cityId: number = settingsStore.get('cityId')
): Promise<DayPrayerTimes> {
  const cached = timesCacheStore.get(cityId) as DayPrayerTimes | undefined;
  const today = dateISO();

  if (cached && cached.gregorianDate === today && cached.times.imsak) {
    return { ...cached, source: 'cache' };
  }

  try {
    const url = `${NAMAZ_API_BASE}?id=${cityId}&type=json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PostAssistant/1.0 (desktop; electron)'
      }
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as NamazTimesResponse;
    if (!data?.praytimes) throw new Error('bad payload');
    const day = toDay(
      cityId,
      data.attributes?.CityName ?? settingsStore.get('cityName'),
      data,
      'api'
    );
    timesCacheStore.set(cityId, day);
    if (day.cityName) {
      settingsStore.setSettings({ cityName: day.cityName, cityId });
    }
    return day;
  } catch (e) {
    console.warn('namaztimes fetch failed, cache fallback:', e);
    if (cached?.times?.imsak) {
      return { ...cached, source: 'cache' };
    }
    // Последний рубеж — локальные значения-заглушки, чтобы сценарии не падали
    return {
      cityId,
      cityName: settingsStore.get('cityName'),
      gregorianDate: today,
      islamicDate: '',
      times: {
        imsak: '04:40',
        bamdat: '05:00',
        aqsham: '19:10',
        ishaisani: '20:30'
      },
      updatedAt: new Date().toISOString(),
      source: 'cache'
    };
  }
}

/** Список городов — API namaztimes (dev/26) с локальным фолбэком */
export interface CityListItem {
  id: number;
  name: string;
}

const FALLBACK_CITIES: CityListItem[] = [
  { id: 8359, name: 'Астана' },
  { id: 8408, name: 'Алматы' },
  { id: 8410, name: 'Шымкент' },
  { id: 8411, name: 'Караганда' },
  { id: 8412, name: 'Актобе' },
  { id: 8413, name: 'Тараз' },
  { id: 8414, name: 'Павлодар' },
  { id: 8415, name: 'Усть-Каменогорск' },
  { id: 8416, name: 'Семей' },
  { id: 8417, name: 'Атырау' },
  { id: 8418, name: 'Костанай' },
  { id: 8419, name: 'Петропавловск' },
  { id: 8420, name: 'Актау' },
  { id: 8421, name: 'Кызылорда' },
  { id: 8422, name: 'Уральск' },
  { id: 8423, name: 'Туркестан' },
  { id: 8424, name: 'Кокшетау' },
  { id: 8425, name: 'Темиртау' },
  { id: 8426, name: 'Экибастуз' },
  { id: 8427, name: 'Рудный' },
  { id: 8428, name: 'Балхаш' },
  { id: 8429, name: 'Жезказган' },
  { id: 8430, name: 'Сарань' },
  { id: 8431, name: 'Зыряновск' },
  { id: 8432, name: 'Талдыкорган' },
  { id: 8433, name: 'Жамбыл' },
  { id: 8434, name: 'Степногорск' },
  { id: 8435, name: 'Шахтинск' },
  { id: 8436, name: 'Аркалык' },
  { id: 8437, name: 'Кентау' },
  { id: 8438, name: 'Булаево' },
  { id: 8439, name: 'Державинск' },
  { id: 8440, name: 'Форт-Шевченко' },
  { id: 8441, name: 'Макинск' },
  { id: 8442, name: 'Атбасар' },
  { id: 8443, name: 'Доссор' },
  { id: 8444, name: 'Кульсары' },
  { id: 8445, name: 'Маңғыстау' },
  { id: 8446, name: 'Жетыбай' },
  { id: 8447, name: 'Шетпе' },
  { id: 8448, name: 'Бейнеу' },
  { id: 8449, name: 'Жаңаөзен' },
  { id: 8450, name: 'Қосшы' },
  { id: 8451, name: 'Есік' },
  { id: 8452, name: 'Капчагай' },
  { id: 8453, name: 'Отар' },
  { id: 8454, name: 'Бурное' },
  { id: 8455, name: 'Карабулак' },
  { id: 8456, name: 'Лепсинск' },
  { id: 8457, name: 'Панфилов' },
  { id: 8458, name: 'Сарыозек' },
  { id: 8459, name: 'Ушарал' },
  { id: 8460, name: 'Закан' }
];

export async function searchCities(query: string): Promise<CityListItem[]> {
  const q = query.trim().toLowerCase();
  if (!q) return FALLBACK_CITIES.slice(0, 20);
  try {
    const url = `https://namaztimes.kz/api/city?name=${encodeURIComponent(q)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as unknown;
      const list = normalizeCityList(data);
      if (list.length) return list;
    }
  } catch {
    /* offline → fallback */
  }
  return FALLBACK_CITIES.filter((c) => c.name.toLowerCase().includes(q));
}

function normalizeCityList(data: unknown): CityListItem[] {
  const out: CityListItem[] = [];
  const push = (item: Record<string, unknown>) => {
    const id = Number(item['id'] ?? item['ID'] ?? item['city_id']);
    const name = String(item['name'] ?? item['CityName'] ?? item['title'] ?? '');
    if (Number.isFinite(id) && name) out.push({ id, name });
  };
  if (Array.isArray(data)) {
    for (const x of data) {
      if (x && typeof x === 'object') push(x as Record<string, unknown>);
    }
  } else if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    for (const key of ['data', 'cities', 'items', 'results']) {
      const arr = obj[key];
      if (Array.isArray(arr)) {
        for (const x of arr) {
          if (x && typeof x === 'object') push(x as Record<string, unknown>);
        }
      }
    }
  }
  return out;
}

export { CACHE_PREFIX };
