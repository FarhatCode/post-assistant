import { useMemo, useState } from 'react';
import type { FastingLogEntry, FastType } from '@shared/types';
import {
  MONTHS_RU,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  SEVERITY_LABELS,
  LEGEND_ITEMS
} from '@shared/constants';
import { dateISO, addDays, startOfDay } from '@shared/time';
import { fastTypesForDate, getFastType, rulesFor } from './rules';

interface Props {
  log: FastingLogEntry[];
  islamicDate?: string | null;
  onToggle: (dateISO: string, fastTypeId: string, checked: boolean) => void;
  onSelectDay: (dateISO: string) => void;
  selectedDate: string | null;
}

type ViewMode = 'grid' | 'list';

export function CalendarScreen({
  log,
  islamicDate,
  onToggle,
  onSelectDay,
  selectedDate
}: Props) {
  const today = startOfDay();
  const [cursor, setCursor] = useState(() =>
    new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [mode, setMode] = useState<ViewMode>('grid');

  const logMap = useMemo(() => {
    const m = new Map<string, FastingLogEntry[]>();
    for (const e of log) {
      const list = m.get(e.dateISO) ?? [];
      list.push(e);
      m.set(e.dateISO, list);
    }
    return m;
  }, [log]);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startPad = first.getDay(); // 0=вс
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const out: Array<{ date: Date; inMonth: boolean }> = [];
    for (let i = 0; i < startPad; i++) {
      const d = new Date(year, month, i - startPad + 1);
      out.push({ date: d, inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      out.push({ date: new Date(year, month, day), inMonth: true });
    }
    while (out.length % 7 !== 0) {
      const last = out[out.length - 1]?.date ?? first;
      out.push({ date: addDays(last, 1), inMonth: false });
    }
    return out;
  }, [cursor]);

  const listDays = useMemo(() => {
    const out: Date[] = [];
    for (let i = 0; i < 30; i++) out.push(addDays(today, i));
    return out;
  }, [today]);

  const monthLabel = `${MONTHS_RU[cursor.getMonth()]} ${cursor.getFullYear()}`;

  const prev = () =>
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1));
  const next = () =>
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1));
  const toToday = () =>
    setCursor(new Date(today.getFullYear(), today.getMonth(), 1));

  return (
    <div className="page calendar">
      <div className="cal-toolbar">
        <div className="cal-nav">
          <button type="button" className="btn" onClick={prev} aria-label="Предыдущий месяц">
            ‹
          </button>
          <button type="button" className="btn cal-nav__label" onClick={toToday}>
            {monthLabel}
          </button>
          <button type="button" className="btn" onClick={next} aria-label="Следующий месяц">
            ›
          </button>
        </div>
        <div className="cal-views">
          <button
            type="button"
            className={`btn${mode === 'grid' ? ' btn--primary' : ''}`}
            onClick={() => setMode('grid')}
          >
            Месяц
          </button>
          <button
            type="button"
            className={`btn${mode === 'list' ? ' btn--primary' : ''}`}
            onClick={() => setMode('list')}
          >
            Список
          </button>
        </div>
      </div>

      <div className="cal-legend" aria-label="Легенда">
        {LEGEND_ITEMS.map((item) => (
          <span key={item.label}>
            <i style={{ background: item.color }} /> {item.label}
          </span>
        ))}
        <span>
          <i className="legend-check" /> выполнен
        </span>
      </div>

      {mode === 'grid' ? (
        <div className="cal-grid" role="grid">
          {['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'].map((w) => (
            <div key={w} className="cal-grid__head" role="columnheader">
              {w}
            </div>
          ))}
          {cells.map(({ date, inMonth }, idx) => {
            const di = dateISO(date);
            const isToday = di === dateISO(today);
            const types = fastTypesForDate(date, { islamicDate: islamicDate ?? null });
            const entries = logMap.get(di) ?? [];
            const completed = entries.some((e) => e.completed);
            const planned = entries.some((e) => e.planned);
            return (
              <button
                key={`${di}-${idx}`}
                type="button"
                role="gridcell"
                className={[
                  'cal-cell',
                  inMonth ? '' : 'cal-cell--muted',
                  isToday ? 'cal-cell--today' : '',
                  selectedDate === di ? 'cal-cell--selected' : ''
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => onSelectDay(di)}
                title={types.map((t) => t.name).join(', ') || undefined}
              >
                <span className="cal-cell__day">{date.getDate()}</span>
                <span className="cal-cell__dots">
                  {types.slice(0, 4).map((t) => (
                    <i
                      key={t.id}
                      className="cal-dot"
                      style={{ background: t.color || CATEGORY_COLORS[t.category] }}
                      title={`${t.name} — ${CATEGORY_LABELS[t.category]}`}
                    />
                  ))}
                </span>
                {completed ? (
                  <span className="cal-cell__check" aria-label="выполнен">
                    ✓
                  </span>
                ) : planned ? (
                  <span className="cal-cell__plan" aria-label="в плане">
                    ○
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="cal-list">
          {listDays.map((d) => {
            const di = dateISO(d);
            const types = fastTypesForDate(d, { islamicDate: islamicDate ?? null });
            const entries = logMap.get(di) ?? [];
            return (
              <div key={di} className="cal-list__row">
                <div
                  className={`cal-list__date${di === dateISO(today) ? ' is-today' : ''}`}
                  onClick={() => onSelectDay(di)}
                >
                  <strong>
                    {d.getDate()} {MONTHS_RU[d.getMonth()].slice(0, 3).toLowerCase()}
                  </strong>
                  <span>
                    {['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][d.getDay()]}
                  </span>
                </div>
                <div className="cal-list__types">
                  {types.length === 0 ? (
                    <span className="cal-list__empty">—</span>
                  ) : (
                    types.map((t) => (
                      <span
                        key={t.id}
                        className="fast-badge"
                        style={{
                          background: withAlpha(t.color || '#2E7D32', 0.14),
                          color: t.color || '#2E7D32'
                        }}
                      >
                        {t.name}
                      </span>
                    ))
                  )}
                </div>
                <div className="cal-list__checks">
                  {types
                    .filter((t) => t.category !== 'forbidden')
                    .slice(0, 2)
                    .map((t) => {
                      const e = entries.find((x) => x.fastTypeId === t.id);
                      return (
                        <label key={t.id} className="mini-check" title={t.name}>
                          <input
                            type="checkbox"
                            checked={!!e?.completed}
                            onChange={(ev) => onToggle(di, t.id, ev.target.checked)}
                          />
                        </label>
                      );
                    })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedDate ? (
        <DayDetail
          dateISO={selectedDate}
          logEntries={logMap.get(selectedDate) ?? []}
          islamicDate={islamicDate}
          onToggle={onToggle}
        />
      ) : (
        <div className="cal-hint">
          Выберите день — увидите типы постов, правила и ссылки на asar-forum.
        </div>
      )}
    </div>
  );
}

function DayDetail({
  dateISO: di,
  logEntries,
  islamicDate,
  onToggle
}: {
  dateISO: string;
  logEntries: FastingLogEntry[];
  islamicDate?: string | null;
  onToggle: Props['onToggle'];
}) {
  const d = new Date(`${di}T12:00:00`);
  const types = fastTypesForDate(d, { islamicDate: islamicDate ?? null });
  const open = (url: string) => window.api?.openExternal(url);

  return (
    <aside className="day-detail" aria-label="Детали дня">
      <div className="day-detail__head">
        <strong>{di}</strong>
      </div>
      {types.length === 0 ? (
        <p className="day-detail__empty">Нет типов постов для этой даты.</p>
      ) : (
        types.map((t: FastType) => (
          <div key={t.id} className="day-detail__card">
            <div className="day-detail__title">
              <span
                className="dot"
                style={{ background: t.color || CATEGORY_COLORS[t.category] }}
              />
              <span>{t.name}</span>
              <span className="chip">{CATEGORY_LABELS[t.category]}</span>
              <span className="chip chip--pri">приоритет {t.priority}</span>
            </div>
            {t.note ? <p className="day-detail__note">{t.note}</p> : null}
            <div className="day-detail__rules">
              {rulesFor(t).map((r) => (
                <div key={r.id} className={`rule rule--${r.severity}`}>
                  <div className="rule__title">
                    {r.title}
                    <span className="rule__sev">
                      {SEVERITY_LABELS[r.severity] ?? r.severity}
                    </span>
                  </div>
                  <p>{r.detail}</p>
                  {r.sourceUrl ? (
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        open(r.sourceUrl!);
                      }}
                    >
                      Источник
                    </a>
                  ) : null}
                </div>
              ))}
              <a
                href="#"
                className="day-detail__src"
                onClick={(e) => {
                  e.preventDefault();
                  open(t.sourceUrl);
                }}
              >
                asar-forum.com ↗
              </a>
            </div>
            {t.category !== 'forbidden' ? (
              <label className="mini-check day-detail__check">
                <input
                  type="checkbox"
                  checked={logEntries.some(
                    (e) => e.fastTypeId === t.id && e.completed
                  )}
                  onChange={(e) => onToggle(di, t.id, e.target.checked)}
                />{' '}
                Выполнено
              </label>
            ) : null}
          </div>
        ))
      )}
    </aside>
  );
}

function withAlpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

void getFastType;
void startOfDay;
