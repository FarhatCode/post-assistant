import { useEffect, useRef, useState } from 'react';
import type { ContentCard } from '@shared/types';

interface Props {
  cards: ContentCard[];
  index: number;
  muted: boolean;
  volume: number;
  adhanPath?: string;
  onIndex: (i: number) => void;
  onClose: () => void;
  onToggleMute: () => void;
}

export function IftarPopup({
  cards,
  index,
  muted,
  volume,
  adhanPath,
  onIndex,
  onClose,
  onToggleMute
}: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const card = cards[index] ?? cards[0];
  const total = cards.length;

  useEffect(() => {
    if (muted || !adhanPath) return;
    const audio = new Audio(adhanPath);
    audio.volume = Math.min(1, Math.max(0, volume));
    audioRef.current = audio;
    const p = audio.play();
    if (p) {
      p.then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
    return () => {
      audio.pause();
      audioRef.current = null;
      setPlaying(false);
    };
  }, [adhanPath, muted, volume]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onIndex((index + 1) % Math.max(total, 1));
      if (e.key === 'ArrowLeft')
        onIndex((index - 1 + total) % Math.max(total, 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, total, onClose, onIndex]);

  if (!card) return null;
  const open = (url: string) => window.api?.openExternal(url);

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Ифтар">
      <div className="popup">
        <div className="popup__header">
          <span className="popup__badge">Ифтар</span>
          <h2 className="popup__title">Дуа при разговении</h2>
        </div>

        <div className="carousel">
          <div className="popup__meta" style={{ paddingBottom: 0 }}>
            <strong>{card.title}</strong>
          </div>
          {card.arabic ? (
            <div className="content-card__arabic" style={{ margin: '0 18px' }}>
              {card.arabic}
            </div>
          ) : null}
          {card.translit ? (
            <div
              className="content-card__translit"
              style={{ margin: '0 18px 4px' }}
            >
              {card.translit}
            </div>
          ) : null}
          <div className="popup__body" style={{ minHeight: 120 }}>
            {card.body.split('\n').map((line, i) => (
              <p key={i}>{line || ' '}</p>
            ))}
          </div>
        </div>

        <div className="carousel__nav">
          <button
            type="button"
            className="btn"
            aria-label="Предыдущее дуа"
            onClick={() => onIndex((index - 1 + total) % Math.max(total, 1))}
          >
            ←
          </button>
          <span className="carousel__counter">
            {index + 1} / {total}
          </span>
          <button
            type="button"
            className="btn"
            aria-label="Следующее дуа"
            onClick={() => onIndex((index + 1) % Math.max(total, 1))}
          >
            →
          </button>
        </div>
        <div className="carousel__dots">
          {cards.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className={`carousel__dot${i === index ? ' carousel__dot--active' : ''}`}
              aria-label={`Карточка ${i + 1}`}
              onClick={() => onIndex(i)}
            />
          ))}
        </div>

        <div className="popup__footer">
          <span className="popup__source">
            <button
              type="button"
              className="btn"
              onClick={onToggleMute}
              title={muted ? 'Включить азан' : 'Выключить азан'}
            >
              {muted ? '🔇 Азан: выкл' : playing || !muted ? '🔊 Азан' : '🔊 Азан'}
            </button>
          </span>
          <span className="popup__source">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                open(card.sourceUrl);
              }}
            >
              {card.sourceName}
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
