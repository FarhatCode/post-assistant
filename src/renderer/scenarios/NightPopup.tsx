import { useEffect } from 'react';
import type { ContentCard } from '@shared/types';

interface Props {
  card: ContentCard;
  dayChecked: boolean;
  tomorrowPlanned: boolean;
  onToggleDay: (checked: boolean) => void;
  onToggleTomorrow: (checked: boolean) => void;
  onClose: () => void;
}

export function NightPopup({
  card,
  dayChecked,
  tomorrowPlanned,
  onToggleDay,
  onToggleTomorrow,
  onClose
}: Props) {
  const open = (url: string) => window.api?.openExternal(url);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Ночь">
      <div className="popup">
        <div className="popup__header">
          <span className="popup__badge">Ночь</span>
          <h2 className="popup__title">{card.title}</h2>
        </div>
        <div className="popup__body">
          {card.body.split('\n').map((line, i) => (
            <p key={i}>{line || ' '}</p>
          ))}
        </div>
        <div style={{ padding: '0 18px 10px', display: 'grid', gap: 8 }}>
          <label className="day-check">
            <input
              type="checkbox"
              checked={dayChecked}
              onChange={(e) => onToggleDay(e.target.checked)}
            />
            <span>Сегодняшний день отмечен</span>
          </label>
          <label className="day-check">
            <input
              type="checkbox"
              checked={tomorrowPlanned}
              onChange={(e) => onToggleTomorrow(e.target.checked)}
            />
            <span>Запланировать пост на завтра</span>
          </label>
        </div>
        <div className="popup__footer">
          <span className="popup__source">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                open(card.sourceUrl);
              }}
            >
              {card.sourceName || 'asar-forum.com'}
            </a>
          </span>
          <div className="popup__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={onClose}
              autoFocus
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
