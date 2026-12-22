import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TitleBar } from './components/TitleBar';
import { MenuPopup } from './components/MenuPopup';
import { ContentCardView } from './components/ContentCard';
import { CountdownBadge } from './components/CountdownBadge';
import { SuhoorPopup } from './scenarios/SuhoorPopup';
import { IftarPopup } from './scenarios/IftarPopup';
import { NightPopup } from './scenarios/NightPopup';
import { CalendarScreen } from './calendar/CalendarScreen';
import { SettingsPage } from './pages/SettingsPage';
import { useAppStore } from './state/store';
import { cardsFor, pickCard } from './state/content';
import { dateISO, parseHHMM, addDays } from '@shared/time';
import type { FastingLogEntry } from '@shared/types';
import type { ActivePopup } from './state/store';

export default function App() {
  const {
    mode,
    settings,
    times,
    log,
    popup,
    menuOpen,
    setMode,
    setSettings,
    setTimes,
    setLog,
    setPopup,
    setMenuOpen,
    setReady
  } = useAppStore();

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [evening, setEvening] = useState<string | null>(null);

  // Тема
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  // Загрузка настроек и times
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!window.api) {
          console.error('[app] window.api missing — skip IPC load');
          return;
        }
        const s = await window.api.getSettings();
        if (alive) setSettings(s);
        const t = await window.api.getTimes();
        if (alive) setTimes(t);
        const l = await window.api.logGetAll();
        if (alive) setLog(l);
      } catch (e) {
        console.error(e);
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // IPC сценариев
  useEffect(() => {
    if (!window.api) {
      console.error('[app] window.api missing — preload failed');
      return;
    }
    const off = window.api.onScenario((payload) => {
      setPopup({
        scenario: payload.id,
        index: 0,
        snoozeCount: 0,
        payload
      });
    });
    const offNav = window.api.onNavigate((m) => {
      if (m === 'settings') setMode('settings');
      if (m === 'calendar') setMode('calendar');
    });
    const offEv = window.api.onEveningReminder((data) => {
      setEvening(
        data.plannedCount > 0
          ? `Завтра (${data.date}) запланировано постов: ${data.plannedCount}`
          : `Завтра (${data.date}) — не забудьте выбрать пост в календаре`
      );
      setTimeout(() => setEvening(null), 12_000);
    });
    return () => {
      off();
      offNav();
      offEv();
    };
  }, []);

  // Тик для отсчёта
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Esc закрывает меню
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSettingsPatch = useCallback(
    async (patch: Partial<typeof settings>) => {
      const next = await window.api.setSettings(patch);
      setSettings(next);
      if (patch.cityId !== undefined) {
        try {
          const t = await window.api.getTimes();
          setTimes(t);
        } catch {
          /* ignore */
        }
      }
    },
    []
  );

  const handleToggleLog = useCallback(
    async (di: string, fastTypeId: string, checked: boolean) => {
      const entry: FastingLogEntry = {
        dateISO: di,
        fastTypeId,
        planned: checked,
        completed: checked
      };
      const next = await window.api.logUpsert(entry);
      setLog(next);
    },
    []
  );

  const minimize = () => {
    void window.api.hideWindow();
  };

  // ——— Главный контент-превью: карточка дня / календарь / настройки ———
  const homeCard = useMemo(() => {
    const today = dateISO();
    return pickCard('night', today, {});
  }, []);

  const countdowns = useMemo(() => {
    if (!times) return null;
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    const imsak = parseHHMM(times.times.imsak, base).getTime();
    const fajr = parseHHMM(times.times.bamdat, base).getTime();
    const maghrib = parseHHMM(times.times.aqsham, base).getTime();
    const ishaRaw = times.times.ishaisani ?? times.times.ishtibaq ?? '';
    const isha = ishaRaw ? parseHHMM(ishaRaw, base).getTime() : maghrib + 3600_000;
    const n = now;
    if (n < imsak) {
      return { label: 'До окончания сухура:', ms: imsak - n };
    }
    if (n < fajr) {
      return { label: 'До Фаджра:', ms: fajr - n };
    }
    if (n < maghrib) {
      return { label: 'До ифтара:', ms: maghrib - n };
    }
    if (n < isha) {
      return { label: 'До Иша:', ms: isha - n };
    }
    return { label: 'До полуночи:', ms: endOfNight(n) };
  }, [times, now]);

  const suhoorCard = useMemo(
    () => pickCard('suhoor', dateISO(), {}),
    [now]
  );
  // включаем now в deps только чтобы карточка обновлялась в течение дня — хватит раза в минуту
  const suhoorCardStable = useMemo(
    () => suhoorCard,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dateISO()]
  );

  const centerTitle =
    mode === 'settings'
      ? 'Настройки'
      : mode === 'calendar'
        ? 'Календарь постов'
        : 'Напоминание';

  return (
    <div className="window">
      <TitleBar
        title={centerTitle}
        center={
          countdowns && mode !== 'settings' ? (
            <CountdownBadge label={countdowns.label} remainingMs={countdowns.ms} />
          ) : undefined
        }
        onMenu={() => setMenuOpen(!menuOpen)}
        onMinimize={minimize}
      />

      <MenuPopup
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onNavigate={(m) => setMode(m)}
        onQuit={() => void window.api.quit()}
      />

      <main className="content">
        {evening ? (
          <div className="evening-banner" role="status">
            {evening}
          </div>
        ) : null}

        {mode === 'settings' ? (
          <SettingsPage settings={settings} onChange={handleSettingsPatch} />
        ) : mode === 'calendar' ? (
          <CalendarScreen
            log={log}
            islamicDate={times?.islamicDate ?? null}
            onToggle={handleToggleLog}
            onSelectDay={setSelectedDate}
            selectedDate={selectedDate}
          />
        ) : (
          <ContentCardView card={homeCard} />
        )}

        {/* Сценарные попапы поверх всего */}
        {popup?.scenario === 'suhoor' ? (
          <SuhoorPopup
            card={suhoorCardStable}
            imsak={popup.payload.meta?.imsak ?? times?.times.imsak}
            fajr={popup.payload.meta?.fajr ?? times?.times.bamdat}
            leadMin={settings.suhoorLeadMin}
            snoozeCount={popup.snoozeCount}
            onSnooze={() =>
              setPopup({
                ...popup,
                snoozeCount: popup.snoozeCount + 1
              })
            }
            onClose={() => setPopup(null)}
          />
        ) : null}

        {popup?.scenario === 'iftar' ? (
          <IftarPopup
            cards={cardsFor('iftar')}
            index={popup.index}
            muted={popup.payload.adhanMuted ?? settings.adhanMuted}
            volume={popup.payload.adhanVolume ?? settings.adhanVolume}
            adhanPath={popup.payload.adhanPath}
            onIndex={(i) => setPopup({ ...popup, index: i })}
            onClose={() => setPopup(null)}
            onToggleMute={() => {
              void handleSettingsPatch({
                adhanMuted: !(popup.payload.adhanMuted ?? settings.adhanMuted)
              });
              if (popup.payload) {
                setPopup({
                  ...popup,
                  payload: {
                    ...popup.payload,
                    adhanMuted: !(popup.payload.adhanMuted ?? settings.adhanMuted)
                  }
                });
              }
            }}
          />
        ) : null}

        {popup?.scenario === 'night' ? (
          <NightCardBridge
            popup={popup}
            log={log}
            onClose={() => setPopup(null)}
            onToggleLog={handleToggleLog}
          />
        ) : null}
      </main>
    </div>
  );
}

function endOfNight(now: number): number {
  const d = new Date(now);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return next.getTime() - now;
}

function NightCardBridge({
  popup,
  log,
  onClose,
  onToggleLog
}: {
  popup: NonNullable<ActivePopup>;
  log: FastingLogEntry[];
  onClose: () => void;
  onToggleLog: (di: string, typeId: string, checked: boolean) => void;
}) {
  const today = dateISO();
  const tomorrow = dateISO(addDays(new Date(), 1));
  const card = useMemo(
    () => pickCard('night', dateISO(), {}),
    []
  );
  const dayChecked = log.some(
    (e) => e.dateISO === today && e.completed
  );
  const tomorrowPlanned = log.some(
    (e) => e.dateISO === tomorrow && e.planned
  );

  return (
    <NightPopup
      card={card}
      dayChecked={dayChecked}
      tomorrowPlanned={tomorrowPlanned}
      onToggleDay={(checked) => onToggleLog(today, 'daily_review', checked)}
      onToggleTomorrow={(checked) =>
        onToggleLog(tomorrow, 'mon_thu', checked)
      }
      onClose={onClose}
    />
  );
}
