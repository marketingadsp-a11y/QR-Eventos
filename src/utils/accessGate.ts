import type { AppView } from '../types/event';

export const ORGANIZER_PIN_LENGTH = 4;
const ORGANIZER_ACCESS_CODE = '0120';
const SESSION_UNLOCK_KEY = 'everest_organizer_unlocked_v1';

export function isProtectedOrganizerView(view: AppView): boolean {
  return view === 'control' || view === 'proyeccion' || view === 'qr';
}

export function sanitizePinInput(raw: string): string {
  return (raw || '').replace(/\D+/g, '').slice(0, ORGANIZER_PIN_LENGTH);
}

export function verifyOrganizerPin(input: string): boolean {
  return sanitizePinInput(input) === ORGANIZER_ACCESS_CODE;
}

export function readOrganizerUnlockedSession(): boolean {
  try {
    return window.sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeOrganizerUnlockedSession(unlocked: boolean): void {
  try {
    if (unlocked) {
      window.sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
    } else {
      window.sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
