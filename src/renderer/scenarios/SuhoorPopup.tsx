import type { ContentCard } from '@shared/types';
import { SUHOOR_SOURCE_URL } from '@shared/constants';
import { parseHHMM } from '@shared/time';

interface Props {
  card: ContentCard;
  imsak?: string;
  fajr?: string;
  leadMin: number;
  snoozeCount: number;
  onSnooze: () => void;
  onClose: () => void;
}

export function SuhoorPopup({
  card,
  imsak,
  fajr,
  leadMin,
  snoozeCount,
  onSnooze,
  onClose
}: Props) {
  const open = (url: string) => window.api?.openExternal(url);
  const imsakDate = imsak ? parseHHMM(imsak) : null;
  const imsakStr = imsakDate
    ? `${String(imsakDate.getHours()).padStart(2, '0')}:${String(
        imsakDate.getMinutes()
      ).padStart(2, '0')}`
    : imsak ?? '—';

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Сухур">
      <div className="popup">
        <div className="popup__header">
          <span className="popup__badge">Сухур</span>
          <h2 className="popup__title">{card.title}</h2>
        </div>
        <div className="popup__meta">
          Окончание сухура (Имсак): <strong>{imsakStr}</strong>
          {fajr ? (
            <>
              {' '}
              · Фаджр: <strong>{fajr}</strong>
            </>
          ) : null}
          <br />
          Окно напоминания: за {leadMin} мин до Фаджра
        </div>
        <div className="popup__body">
          {card.arabic ? (
            <div className="content-card__arabic">{card.arabic}</div>
          ) : null}
          {card.body.split('\n').map((line, i) => (
            <p key={i}>{line || ' '}</p>
          ))}
        </div>
        <div className="popup__footer">
          <span className="popup__source">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                open(SUHOOR_SOURCE_URL);
              }}
            >
              asar-forum.com — сухур
            </a>
          </span>
          <div className="popup__actions">
            {snoozeCount < 3 ? (
              <button type="button" className="btn" onClick={onSnooze}>
                Напомнить позже
              </button>
            ) : null}
            <button type="button" className="btn btn--primary" onClick={onClose}>
              Понятно
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
