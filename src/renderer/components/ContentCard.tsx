import type { ContentCard } from '@shared/types';

interface Props {
  card: ContentCard;
  extra?: React.ReactNode;
}

function linkify(text: string, onOpen: (url: string) => void, fallbackUrl: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) => {
    if (/^https?:\/\//i.test(p)) {
      return (
        <a
          key={i}
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onOpen(p);
          }}
        >
          {p}
        </a>
      );
    }
    // переносы строк из JSON
    return (
      <span key={i}>
        {p.split('\n').map((line, j, arr) => (
          <span key={j}>
            {line}
            {j < arr.length - 1 ? <br /> : null}
          </span>
        ))}
      </span>
    );
  });
}

export function ContentCardView({ card, extra }: Props) {
  const open = (url: string) => window.api?.openExternal(url);
  return (
    <article className="content-card">
      <h1 className="content-card__title">{card.title}</h1>
      {card.arabic ? (
        <div className="content-card__arabic">{card.arabic}</div>
      ) : null}
      {card.translit ? <div className="content-card__translit">{card.translit}</div> : null}
      <div className="content-card__body">
        {linkify(card.body, open, card.sourceUrl)}
      </div>
      {extra}
      <footer className="content-card__source">
        Источник:{' '}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            open(card.sourceUrl);
          }}
        >
          {card.sourceName || 'asar-forum.com'}
        </a>
      </footer>
    </article>
  );
}
