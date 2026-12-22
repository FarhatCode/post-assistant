/**
 * Геометрия окна: пересчёт миллиметров в логические пиксели Windows.
 * Windows-логический DPI = 96:  px = mm * 96 / 25.4
 */

export const MM_TO_PX = 96 / 25.4;

/** Ширина окна: 270 мм */
export const WINDOW_MM_WIDTH = 270;
/** Высота окна: 200 мм */
export const WINDOW_MM_HEIGHT = 200;
/** Отступ от правого/верхнего края: 36 мм */
export const GAP_MM = 36;

/** 270 мм → 1024 px */
export const DEFAULT_WINDOW_WIDTH = Math.round(WINDOW_MM_WIDTH * MM_TO_PX);
/** 200 мм → 757 px */
export const DEFAULT_WINDOW_HEIGHT = Math.round(WINDOW_MM_HEIGHT * MM_TO_PX);
/** 36 мм → 136 px */
export const DEFAULT_GAP = Math.round(GAP_MM * MM_TO_PX);

export function mmToPx(mm: number): number {
  return Math.round(mm * MM_TO_PX);
}

export function pxToMm(px: number): number {
  return Math.round((px * 25.4) / 96);
}

export interface DisplayWorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Позиция окна: правый верхний угол рабочей области с отступом.
 * Учитывает панель задач через workArea.
 */
export function topRightPosition(
  work: DisplayWorkArea,
  width: number = DEFAULT_WINDOW_WIDTH,
  height: number = DEFAULT_WINDOW_HEIGHT,
  gap: number = DEFAULT_GAP
): { x: number; y: number } {
  const x = work.x + work.width - width - gap;
  const y = work.y + gap;
  return {
    x: Math.max(work.x, Math.round(x)),
    y: Math.max(work.y, Math.round(y))
  };
}

export function resolveWindowSize(settings: {
  sizeMode: 'mm' | 'px';
  customWidthPx?: number;
  customHeightPx?: number;
}): { width: number; height: number } {
  if (settings.sizeMode === 'px' && settings.customWidthPx && settings.customHeightPx) {
    return {
      width: Math.max(320, Math.round(settings.customWidthPx)),
      height: Math.max(240, Math.round(settings.customHeightPx))
    };
  }
  return {
    width: DEFAULT_WINDOW_WIDTH,
    height: DEFAULT_WINDOW_HEIGHT
  };
}
