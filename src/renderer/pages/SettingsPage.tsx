import { useEffect, useState } from 'react';
import type { Settings } from '@shared/types';
import type { CityListItem } from './cityTypes';

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
}

export function SettingsPage({ settings, onChange }: Props) {
  const [q, setQ] = useState('');
  const [cities, setCities] = useState<CityListItem[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!q.trim()) {
      setCities([]);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const list = await window.api.searchCities(q);
        if (!cancelled) setCities(list);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <div className="page settings">
      <h2 className="settings__title">Настройки</h2>

      <section className="settings__section">
        <h3>Город и время намаза</h3>
        <p className="settings__hint">
          Источник: namaztimes.kz API. Сейчас:{' '}
          <strong>{settings.cityName}</strong> (id {settings.cityId})
        </p>
        <input
          className="settings__input"
          placeholder="Поиск города…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {searching ? <div className="settings__hint">Поиск…</div> : null}
        <ul className="city-list">
          {cities.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={`city-list__item${c.id === settings.cityId ? ' is-active' : ''}`}
                onClick={() => {
                  onChange({ cityId: c.id, cityName: c.name });
                  setQ('');
                  setCities([]);
                }}
              >
                {c.name}
              </button>
            </li>
          ))}
        </ul>
        <label className="settings__row">
          <span>Сдвиг времени, мин</span>
          <input
            type="number"
            min={-60}
            max={60}
            value={settings.timeOffsetMin}
            onChange={(e) => onChange({ timeOffsetMin: Number(e.target.value) })}
          />
        </label>
      </section>

      <section className="settings__section">
        <h3>Сухур</h3>
        <label className="settings__row">
          <span>Напоминать за N минут до Фаджра</span>
          <select
            value={settings.suhoorLeadMin}
            onChange={(e) => onChange({ suhoorLeadMin: Number(e.target.value) })}
          >
            <option value={15}>15</option>
            <option value={20}>20</option>
            <option value={30}>30</option>
          </select>
        </label>
      </section>

      <section className="settings__section">
        <h3>Звук азана</h3>
        <label className="settings__row">
          <span>Громкость: {Math.round(settings.adhanVolume * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.adhanVolume}
            onChange={(e) => onChange({ adhanVolume: Number(e.target.value) })}
          />
        </label>
        <label className="settings__row settings__row--check">
          <input
            type="checkbox"
            checked={settings.adhanMuted}
            onChange={(e) => onChange({ adhanMuted: e.target.checked })}
          />
          <span>Без звука (mute)</span>
        </label>
      </section>

      <section className="settings__section">
        <h3>Календарь и напоминания</h3>
        <label className="settings__row settings__row--check">
          <input
            type="checkbox"
            checked={settings.eveningReminder}
            onChange={(e) => onChange({ eveningReminder: e.target.checked })}
          />
          <span>Вечернее напоминание накануне о завтрашнем посте</span>
        </label>
        <label className="settings__row">
          <span>За сколько минут до Магриба</span>
          <input
            type="number"
            min={10}
            max={180}
            value={settings.eveningReminderOffsetMin}
            onChange={(e) =>
              onChange({ eveningReminderOffsetMin: Number(e.target.value) })
            }
          />
        </label>
        <label className="settings__row settings__row--check">
          <input
            type="checkbox"
            checked={settings.showCalendarOnStart}
            onChange={(e) => onChange({ showCalendarOnStart: e.target.checked })}
          />
          <span>Открывать календарь при старте</span>
        </label>
      </section>

      <section className="settings__section">
        <h3>Внешний вид</h3>
        <label className="settings__row">
          <span>Тема</span>
          <select
            value={settings.theme}
            onChange={(e) =>
              onChange({ theme: e.target.value as Settings['theme'] })
            }
          >
            <option value="light">Светлая</option>
            <option value="dark">Тёмная</option>
            <option value="cream">Кремовая</option>
          </select>
        </label>
        <label className="settings__row">
          <span>Размер окна</span>
          <select
            value={settings.sizeMode}
            onChange={(e) =>
              onChange({ sizeMode: e.target.value as Settings['sizeMode'] })
            }
          >
            <option value="mm">Мм (270×200 мм → 1024×757 px)</option>
            <option value="px">Пиксели вручную</option>
          </select>
        </label>
        {settings.sizeMode === 'px' ? (
          <>
            <label className="settings__row">
              <span>Ширина, px</span>
              <input
                type="number"
                min={320}
                max={4000}
                value={settings.customWidthPx ?? 1024}
                onChange={(e) =>
                  onChange({ customWidthPx: Number(e.target.value) })
                }
              />
            </label>
            <label className="settings__row">
              <span>Высота, px</span>
              <input
                type="number"
                min={240}
                max={3000}
                value={settings.customHeightPx ?? 757}
                onChange={(e) =>
                  onChange({ customHeightPx: Number(e.target.value) })
                }
              />
            </label>
          </>
        ) : null}
      </section>

      <section className="settings__section">
        <h3>Система</h3>
        <label className="settings__row settings__row--check">
          <input
            type="checkbox"
            checked={settings.autostart}
            onChange={(e) => onChange({ autostart: e.target.checked })}
          />
          <span>Запускать вместе с Windows</span>
        </label>
        <p className="settings__hint">
          Приложение живёт в трее и не отображается в панели задач. Окно всегда
          поверх других программ, сворачивается кнопкой «−».
        </p>
      </section>
    </div>
  );
}
