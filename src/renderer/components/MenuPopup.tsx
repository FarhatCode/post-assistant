interface Props {
  open: boolean;
  onClose: () => void;
  onNavigate: (mode: 'calendar' | 'settings') => void;
  onQuit: () => void;
}

export function MenuPopup({ open, onClose, onNavigate, onQuit }: Props) {
  if (!open) return null;
  return (
    <>
      <div
        style={{ position: 'absolute', inset: 0, zIndex: 150 }}
        onClick={onClose}
        aria-hidden
      />
      <nav className="menu-popup" role="menu">
        <button
          type="button"
          className="menu-popup__item"
          role="menuitem"
          onClick={() => onNavigate('calendar')}
        >
          Календарь постов
        </button>
        <button
          type="button"
          className="menu-popup__item"
          role="menuitem"
          onClick={() => onNavigate('settings')}
        >
          Настройки
        </button>
        <div className="menu-popup__sep" />
        <button
          type="button"
          className="menu-popup__item"
          role="menuitem"
          onClick={onQuit}
        >
          Выход
        </button>
      </nav>
    </>
  );
}
