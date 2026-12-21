import type { GameSettings, MatchHistoryRecord } from '../game/types.ts';

const SETTINGS_KEY = 'guti12_settings_v1';
const HISTORY_KEY = 'guti12_history_v1';
const SESSION_KEY = 'guti12_online_session_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  theme: 'dark',
  boardTheme: 'walnut',
  pieceStyle: 'lacquer',
  soundEnabled: true,
  soundVolume: 0.65,
  animationSpeed: 'normal',
  showNodeLabels: true,
  redProfile: { name: 'Player 1', avatar: 'crown' },
  purpleProfile: { name: 'Player 2', avatar: 'shield' },
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      redProfile: {
        name: String(parsed.redProfile?.name || DEFAULT_SETTINGS.redProfile.name).slice(0, 28),
        avatar: String(parsed.redProfile?.avatar || DEFAULT_SETTINGS.redProfile.avatar).slice(0, 16),
      },
      purpleProfile: {
        name: String(parsed.purpleProfile?.name || DEFAULT_SETTINGS.purpleProfile.name).slice(0, 28),
        avatar: String(parsed.purpleProfile?.avatar || DEFAULT_SETTINGS.purpleProfile.avatar).slice(0, 16),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalHistory(): MatchHistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MatchHistoryRecord[]).slice(0, 50) : [];
  } catch {
    return [];
  }
}

export function appendLocalHistory(record: MatchHistoryRecord): MatchHistoryRecord[] {
  const existing = loadLocalHistory();
  const next = [record, ...existing.filter((r) => r.id !== record.id)].slice(0, 50);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export interface StoredOnlineSession {
  sessionId: string;
  lastRoomId: string | null;
  lastRole: 'red' | 'purple' | null;
  reconnectToken: string | null;
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export function loadOnlineSession(): StoredOnlineSession {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredOnlineSession>;
      if (parsed.sessionId && typeof parsed.sessionId === 'string') {
        return {
          sessionId: parsed.sessionId,
          lastRoomId: parsed.lastRoomId || null,
          lastRole: parsed.lastRole === 'red' || parsed.lastRole === 'purple' ? parsed.lastRole : null,
          reconnectToken: parsed.reconnectToken || null,
        };
      }
    }
  } catch {
    // Ignore
  }
  const fresh: StoredOnlineSession = {
    sessionId: generateId('p'),
    lastRoomId: null,
    lastRole: null,
    reconnectToken: null,
  };
  saveOnlineSession(fresh);
  return fresh;
}

export function saveOnlineSession(session: StoredOnlineSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore
  }
}
