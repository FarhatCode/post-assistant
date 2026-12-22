import type { ReactNode } from 'react';

interface Props {
  title: string;
  onMenu: () => void;
  onMinimize: () => void;
  center?: ReactNode;
  right?: ReactNode;
}

export function TitleBar({ title, onMenu, onMinimize, center, right }: Props) {
  return (
    <header className="titlebar">
      <div className="titlebar__left">
        <button
          type="button"
          className="icon-btn"
          title="Меню"
          aria-label="Меню"
          onClick={onMenu}
        >
          ☰
        </button>
      </div>
      <div className="titlebar__title">{center ?? title}</div>
      <div className="titlebar__right">
        {right}
        <button
          type="button"
          className="icon-btn icon-btn--min"
          title="Свернуть"
          aria-label="Свернуть"
          onClick={onMinimize}
        >
          −
        </button>
      </div>
    </header>
  );
}
