import { join } from 'path';
import { existsSync } from 'fs';
import { app } from 'electron';

/**
 * Воспроизведение азана в момент ифтара.
 * Файл assets/adhan.mp3; если нет — тихий фолбэк (без звука).
 */
let audioUnlocked = false;

export function getAdhanPath(): string {
  const candidates = [
    join(app.getAppPath(), 'assets', 'adhan.mp3'),
    join(process.resourcesPath ?? '', 'assets', 'adhan.mp3'),
    join(__dirname, '../../assets/adhan.mp3')
  ];
  for (const p of candidates) {
    if (p && existsSync(p)) return p;
  }
  return '';
}

/**
 * В Electron без нативного media-плеера в main надёжнее играть из renderer.
 * Main лишь шлёт событие; здесь — резервный маркер.
 */
export function playAdhanMarker(): void {
  audioUnlocked = true;
}

export function isAdhanReady(): boolean {
  return audioUnlocked || !!getAdhanPath();
}
