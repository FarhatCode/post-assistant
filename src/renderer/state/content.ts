import type { ContentCard } from '@shared/types';
import suhoor from '@content/cards/suhoor.json';
import iftar from '@content/cards/iftar.json';
import night from '@content/cards/night.json';

type CardFile = { cards: ContentCard[] };

const ALL: ContentCard[] = [
  ...(suhoor as CardFile).cards,
  ...(iftar as CardFile).cards,
  ...(night as CardFile).cards
];

export function cardsFor(scenario: 'suhoor' | 'iftar' | 'night'): ContentCard[] {
  return ALL.filter((c) => c.scenario === scenario).sort(
    (a, b) => a.order - b.order || b.priority - a.priority
  );
}

/** Детерминированный «случайный» выбор по дате (без повторов N дней через lastShown) */
export function pickCard(
  scenario: 'suhoor' | 'iftar' | 'night',
  dateISO: string,
  lastShownMap: Record<string, string> = {}
): ContentCard {
  const list = cardsFor(scenario);
  if (list.length === 0) {
    return {
      id: 'empty',
      scenario,
      title: 'Нет карточки',
      body: '',
      sourceName: '',
      sourceUrl: 'https://asar-forum.com',
      tags: [],
      priority: 3,
      order: 0
    };
  }
  const notRecent = list.filter((c) => {
    const last = lastShownMap[`${scenario}:${c.id}`];
    return !last || last !== dateISO;
  });
  const pool = notRecent.length ? notRecent : list;
  // хеш из даты
  let h = 0;
  for (let i = 0; i < dateISO.length; i++) {
    h = (h * 31 + dateISO.charCodeAt(i)) >>> 0;
  }
  return pool[h % pool.length];
}

export function pickNightCard(
  dateISO: string,
  lastShownMap: Record<string, string> = {}
): ContentCard {
  return pickCard('night', dateISO, lastShownMap);
}

export { ALL as ALL_CARDS };
