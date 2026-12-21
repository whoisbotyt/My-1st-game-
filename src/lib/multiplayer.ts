import type { GameAction, OnlineRoomSnapshot, PlayerId } from '../game/types.ts';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface RoomCredentials {
  roomId: string;
  role: PlayerId;
  sessionId: string;
  reconnectToken: string;
  snapshot: OnlineRoomSnapshot;
}

export async function createOnlineRoom(params: {
  name: string;
  avatar: string;
  sessionId: string;
  uid?: string | null;
  isPrivate?: boolean;
}): Promise<RoomCredentials> {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not create room.');
  }
  return data as RoomCredentials;
}

export async function joinOnlineRoom(
  roomId: string,
  params: {
    name: string;
    avatar: string;
    sessionId: string;
    uid?: string | null;
    reconnectToken?: string | null;
  },
): Promise<RoomCredentials> {
  const cleanId = roomId.trim();
  const res = await fetch(`/api/rooms/${encodeURIComponent(cleanId)}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not join room.');
  }
  return data as RoomCredentials;
}

export async function matchmakeOnlineRoom(params: {
  name: string;
  avatar: string;
  sessionId: string;
  uid?: string | null;
}): Promise<RoomCredentials & { matched: boolean }> {
  const res = await fetch('/api/rooms/matchmake', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Matchmaking failed.');
  }
  return data as RoomCredentials & { matched: boolean };
}

export interface RoomSocketCallbacks {
  onConnectionChange: (state: ConnectionState) => void;
  onSnapshot: (
    snapshot: OnlineRoomSnapshot,
    events: Array<'select' | 'place' | 'move' | 'line' | 'capture' | 'pass' | 'victory' | 'defeat' | 'flip'>,
    notice: string | null,
  ) => void;
  onError: (message: string) => void;
  onClosed: (message: string) => void;
}

export class OnlineRoomClient {
  private ws: WebSocket | null = null;
  private creds: RoomCredentials;
  private profile: { name: string; avatar: string };
  private callbacks: RoomSocketCallbacks;
  private intentionallyClosed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;

  constructor(
    creds: RoomCredentials,
    profile: { name: string; avatar: string },
    callbacks: RoomSocketCallbacks,
  ) {
    this.creds = creds;
    this.profile = profile;
    this.callbacks = callbacks;
  }

  connect(): void {
    this.intentionallyClosed = false;
    this.openSocket(false);
  }

  private openSocket(isReconnect: boolean): void {
    if (this.intentionallyClosed) return;
    this.cleanupSocket();

    this.callbacks.onConnectionChange(isReconnect ? 'reconnecting' : 'connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      ws.send(
        JSON.stringify({
          type: 'room:auth',
          roomId: this.creds.roomId,
          sessionId: this.creds.sessionId,
          reconnectToken: this.creds.reconnectToken,
          name: this.profile.name,
          avatar: this.profile.avatar,
        }),
      );
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 15000);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.type === 'room:authed') {
          this.callbacks.onConnectionChange('connected');
          this.callbacks.onSnapshot(msg.snapshot, [], null);
        } else if (msg.type === 'room:state') {
          this.callbacks.onSnapshot(msg.snapshot, msg.events || [], msg.notice || null);
        } else if (msg.type === 'error') {
          this.callbacks.onError(msg.message || 'Server rejected action.');
        } else if (msg.type === 'room:closed') {
          this.intentionallyClosed = true;
          this.callbacks.onConnectionChange('disconnected');
          this.callbacks.onClosed(msg.message || 'Room closed.');
        }
      } catch {
        // Ignore malformed payloads
      }
    };

    ws.onclose = () => {
      this.clearPing();
      if (this.intentionallyClosed) {
        this.callbacks.onConnectionChange('disconnected');
        return;
      }
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose will trigger reconnection
    };
  }

  private scheduleReconnect(): void {
    if (this.intentionallyClosed) return;
    this.callbacks.onConnectionChange('reconnecting');
    const delay = Math.min(8000, 800 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.openSocket(true);
    }, delay);
  }

  sendAction(action: GameAction): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.callbacks.onError('Reconnecting to server. Please try again in a moment.');
      return;
    }
    this.ws.send(JSON.stringify({ type: 'game:action', action }));
  }

  requestRematch(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'game:rematch' }));
  }

  leaveRoom(): void {
    this.intentionallyClosed = true;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' }));
    }
    this.cleanupSocket();
    this.callbacks.onConnectionChange('disconnected');
  }

  destroy(): void {
    this.intentionallyClosed = true;
    this.cleanupSocket();
  }

  private clearPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private cleanupSocket(): void {
    this.clearPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}
