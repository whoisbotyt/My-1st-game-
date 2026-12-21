import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { applyGameAction, createInitialGameState } from './src/game/engine.ts';
import type { GameAction, GameState, OnlinePlayerMeta, OnlineRoomSnapshot, PlayerId } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ROOM_EXPIRY_MS = 2 * 60 * 60 * 1000; // 2 hours
const WAITING_EXPIRY_MS = 30 * 60 * 1000; // 30 minutes
const CLEANUP_INTERVAL_MS = 60 * 1000;
const HEARTBEAT_MS = 20 * 1000;
const MAX_PLAYERS = 2;
const MIN_PLAYERS_TO_START = 2;

interface ServerPlayerSlot extends OnlinePlayerMeta {
  token: string;
}

interface ServerRoom {
  roomId: string;
  status: 'waiting' | 'playing' | 'finished' | 'abandoned';
  isPrivate: boolean;
  createdAt: number;
  updatedAt: number;
  players: {
    red: ServerPlayerSlot | null;
    purple: ServerPlayerSlot | null;
  };
  gameState: GameState | null;
  sockets: {
    red: Set<WebSocket>;
    purple: Set<WebSocket>;
  };
}

interface AuthedSocket extends WebSocket {
  isAlive?: boolean;
  roomId?: string;
  role?: PlayerId;
  sessionId?: string;
}

const rooms = new Map<string, ServerRoom>();

function sanitizeName(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 32);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeAvatar(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const allowed = ['crown', 'shield', 'flame', 'diamond', 'lotus', 'star', 'compass', 'tower'];
  return allowed.includes(value) ? value : fallback;
}

function sanitizeSessionId(value: unknown): string {
  if (typeof value === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(value)) {
    return value;
  }
  return `p_${crypto.randomBytes(8).toString('hex')}`;
}

function isValidRoomId(roomId: unknown): roomId is string {
  return typeof roomId === 'string' && /^[0-9]{5}$/.test(roomId);
}

function generateRoomId(): string {
  for (let attempt = 0; attempt < 200; attempt++) {
    const id = String(crypto.randomInt(10000, 100000));
    if (!rooms.has(id)) return id;
  }
  throw new Error('Unable to allocate unique room ID.');
}

function generateToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

function toPublicPlayer(slot: ServerPlayerSlot | null): OnlinePlayerMeta | null {
  if (!slot) return null;
  return {
    sessionId: slot.sessionId,
    uid: slot.uid ?? null,
    name: slot.name,
    avatar: slot.avatar,
    connected: slot.connected,
    lastSeen: slot.lastSeen,
    wantsRematch: Boolean(slot.wantsRematch),
  };
}

function getPlayerCount(room: ServerRoom): number {
  return (room.players.red ? 1 : 0) + (room.players.purple ? 1 : 0);
}

function getConnectedCount(room: ServerRoom): number {
  return (room.players.red?.connected ? 1 : 0) + (room.players.purple?.connected ? 1 : 0);
}

function toRoomSnapshot(room: ServerRoom): OnlineRoomSnapshot {
  const playerCount = getPlayerCount(room);
  const connectedCount = getConnectedCount(room);
  return {
    roomId: room.roomId,
    status: room.status,
    isPrivate: room.isPrivate,
    maxPlayers: MAX_PLAYERS,
    playerCount,
    connectedCount,
    isFull: playerCount >= MAX_PLAYERS,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    players: {
      red: toPublicPlayer(room.players.red),
      purple: toPublicPlayer(room.players.purple),
    },
    gameState: room.gameState,
  };
}

function safeSend(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(
  room: ServerRoom,
  extra?: { events?: string[]; actionBy?: PlayerId | null; notice?: string },
): void {
  const snapshot = toRoomSnapshot(room);
  const message = {
    type: 'room:state',
    snapshot,
    events: extra?.events ?? [],
    actionBy: extra?.actionBy ?? null,
    notice: extra?.notice ?? null,
  };
  for (const ws of room.sockets.red) safeSend(ws, message);
  for (const ws of room.sockets.purple) safeSend(ws, message);
}

function createRoomRecord(
  creatorName: string,
  creatorAvatar: string,
  sessionId: string,
  uid: string | null,
  isPrivate: boolean,
): { room: ServerRoom; token: string } {
  const now = Date.now();
  const roomId = generateRoomId();
  const token = generateToken();
  const room: ServerRoom = {
    roomId,
    status: 'waiting',
    isPrivate,
    createdAt: now,
    updatedAt: now,
    players: {
      red: {
        sessionId,
        uid,
        name: creatorName,
        avatar: creatorAvatar,
        connected: false,
        lastSeen: now,
        wantsRematch: false,
        token,
      },
      purple: null,
    },
    gameState: null,
    sockets: {
      red: new Set(),
      purple: new Set(),
    },
  };
  rooms.set(roomId, room);
  return { room, token };
}

function startMatchInRoom(room: ServerRoom): void {
  const now = Date.now();
  room.status = 'playing';
  room.updatedAt = now;
  room.gameState = createInitialGameState('online', `room_${room.roomId}_${now}`, now);
  if (room.players.red) room.players.red.wantsRematch = false;
  if (room.players.purple) room.players.purple.wantsRematch = false;
}

function findMatchingSeatByCredentials(
  room: ServerRoom,
  sessionId: string,
  reconnectToken?: string,
): PlayerId | null {
  if (
    room.players.red &&
    room.players.red.sessionId === sessionId &&
    reconnectToken &&
    room.players.red.token === reconnectToken
  ) {
    return 'red';
  }
  if (
    room.players.purple &&
    room.players.purple.sessionId === sessionId &&
    reconnectToken &&
    room.players.purple.token === reconnectToken
  ) {
    return 'purple';
  }
  return null;
}

function cleanupRooms(): void {
  const now = Date.now();
  for (const [id, room] of rooms.entries()) {
    const anySocket = room.sockets.red.size > 0 || room.sockets.purple.size > 0;
    const idleMs = now - room.updatedAt;
    if (!anySocket && room.status === 'waiting' && idleMs > WAITING_EXPIRY_MS) {
      rooms.delete(id);
    } else if (!anySocket && idleMs > ROOM_EXPIRY_MS) {
      rooms.delete(id);
    } else if (room.status === 'abandoned' && idleMs > WAITING_EXPIRY_MS) {
      rooms.delete(id);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));
  app.set('trust proxy', 1);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  // Public room status lookup (no tokens/UIDs)
  app.get('/api/rooms/:roomId', (req, res) => {
    const roomId = req.params.roomId;
    if (!isValidRoomId(roomId)) {
      res.status(400).json({ error: 'Room ID must be exactly 5 digits.' });
      return;
    }
    const room = rooms.get(roomId);
    if (!room) {
      res.status(404).json({ error: 'Room not found or expired.' });
      return;
    }
    res.json({ snapshot: toRoomSnapshot(room) });
  });

  // Create a room
  app.post('/api/rooms', (req, res) => {
    try {
      const name = sanitizeName(req.body?.name, 'Player 1');
      const avatar = sanitizeAvatar(req.body?.avatar, 'crown');
      const sessionId = sanitizeSessionId(req.body?.sessionId);
      const uid = typeof req.body?.uid === 'string' ? req.body.uid.slice(0, 128) : null;
      const isPrivate = req.body?.isPrivate !== false;

      const { room, token } = createRoomRecord(name, avatar, sessionId, uid, isPrivate);
      res.status(201).json({
        roomId: room.roomId,
        role: 'red' as PlayerId,
        sessionId,
        reconnectToken: token,
        snapshot: toRoomSnapshot(room),
      });
    } catch {
      res.status(500).json({ error: 'Could not create room right now.' });
    }
  });

  // Join an existing room (or reconnect to an existing seat)
  app.post('/api/rooms/:roomId/join', (req, res) => {
    const roomId = req.params.roomId;
    if (!isValidRoomId(roomId)) {
      res.status(400).json({ error: 'Room ID must be exactly 5 digits.' });
      return;
    }
    const room = rooms.get(roomId);
    if (!room || room.status === 'abandoned') {
      res.status(404).json({ error: 'Room not found or has expired.' });
      return;
    }

    const name = sanitizeName(req.body?.name, 'Player 2');
    const avatar = sanitizeAvatar(req.body?.avatar, 'shield');
    const sessionId = sanitizeSessionId(req.body?.sessionId);
    const uid = typeof req.body?.uid === 'string' ? req.body.uid.slice(0, 128) : null;
    const reconnectToken =
      typeof req.body?.reconnectToken === 'string' ? req.body.reconnectToken : undefined;

    // 1. Check valid reconnection first
    const existingSeat = findMatchingSeatByCredentials(room, sessionId, reconnectToken);
    if (existingSeat && room.players[existingSeat]) {
      room.players[existingSeat]!.name = name;
      room.players[existingSeat]!.avatar = avatar;
      room.players[existingSeat]!.lastSeen = Date.now();
      room.updatedAt = Date.now();
      res.json({
        roomId: room.roomId,
        role: existingSeat,
        sessionId,
        reconnectToken: room.players[existingSeat]!.token,
        snapshot: toRoomSnapshot(room),
      });
      return;
    }

    // 2. Enforce strict 2-player maximum (no third player allowed)
    if (getPlayerCount(room) >= MAX_PLAYERS) {
      res.status(409).json({ error: 'Room is FULL (2/2 players). A third player cannot join.' });
      return;
    }

    // 3. Prevent the same session from occupying both player slots without reconnect credentials
    if (
      (room.players.red && room.players.red.sessionId === sessionId) ||
      (room.players.purple && room.players.purple.sessionId === sessionId)
    ) {
      res.status(409).json({
        error: 'You are already in this room. Open the invite link on another device or browser.',
      });
      return;
    }

    // 4. Seat newcomer as Purple (or Red if vacant)
    const seat: PlayerId = room.players.red ? 'purple' : 'red';
    const token = generateToken();
    const now = Date.now();
    room.players[seat] = {
      sessionId,
      uid,
      name,
      avatar,
      connected: false,
      lastSeen: now,
      wantsRematch: false,
      token,
    };
    room.updatedAt = now;

    // Match starts strictly when both players are connected via WebSocket (room:auth)
    broadcastRoom(room, { notice: `${name} joined (${getPlayerCount(room)}/2). Waiting for connection...` });

    res.json({
      roomId: room.roomId,
      role: seat,
      sessionId,
      reconnectToken: token,
      snapshot: toRoomSnapshot(room),
    });
  });

  // Random public matchmaking
  app.post('/api/rooms/matchmake', (req, res) => {
    const name = sanitizeName(req.body?.name, 'Challenger');
    const avatar = sanitizeAvatar(req.body?.avatar, 'diamond');
    const sessionId = sanitizeSessionId(req.body?.sessionId);
    const uid = typeof req.body?.uid === 'string' ? req.body.uid.slice(0, 128) : null;
    const now = Date.now();

    // Look for an open public waiting room (not created by this same sessionId)
    for (const room of rooms.values()) {
      if (
        !room.isPrivate &&
        room.status === 'waiting' &&
        room.players.red &&
        !room.players.purple &&
        room.players.red.sessionId !== sessionId &&
        now - room.updatedAt < WAITING_EXPIRY_MS
      ) {
        const token = generateToken();
        room.players.purple = {
          sessionId,
          uid,
          name,
          avatar,
          connected: false,
          lastSeen: now,
          wantsRematch: false,
          token,
        };
        room.updatedAt = now;
        // Match starts strictly once both players authenticate over WebSocket
        broadcastRoom(room, { notice: `Matched with ${name} (2/2). Connecting...` });
        res.json({
          roomId: room.roomId,
          role: 'purple' as PlayerId,
          sessionId,
          reconnectToken: token,
          matched: true,
          snapshot: toRoomSnapshot(room),
        });
        return;
      }
    }

    // No open room found -> create a public waiting room
    const { room, token } = createRoomRecord(name, avatar, sessionId, uid, false);
    res.status(201).json({
      roomId: room.roomId,
      role: 'red' as PlayerId,
      sessionId,
      reconnectToken: token,
      matched: false,
      snapshot: toRoomSnapshot(room),
    });
  });

  // Attach Vite middleware in development or static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 16 * 1024,
  });

  wss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as AuthedSocket;
    ws.isAlive = true;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data));
      } catch {
        safeSend(ws, { type: 'error', message: 'Malformed message.' });
        return;
      }

      const type = msg.type;

      if (type === 'room:auth') {
        const roomId = msg.roomId;
        const sessionId = msg.sessionId;
        const reconnectToken = msg.reconnectToken;
        if (!isValidRoomId(roomId) || typeof sessionId !== 'string' || typeof reconnectToken !== 'string') {
          safeSend(ws, { type: 'error', message: 'Invalid room authentication payload.' });
          return;
        }
        const room = rooms.get(roomId);
        if (!room || room.status === 'abandoned') {
          safeSend(ws, { type: 'room:closed', message: 'Room not found or expired.' });
          return;
        }
        const seat = findMatchingSeatByCredentials(room, sessionId, reconnectToken);
        if (!seat || !room.players[seat]) {
          safeSend(ws, { type: 'error', message: 'Unauthorized room credentials.' });
          return;
        }

        // Detach from any previous room socket set
        if (ws.roomId && ws.role) {
          const prev = rooms.get(ws.roomId);
          prev?.sockets[ws.role]?.delete(ws);
        }

        ws.roomId = roomId;
        ws.role = seat;
        ws.sessionId = sessionId;
        room.sockets[seat].add(ws);

        const slot = room.players[seat]!;
        slot.connected = true;
        slot.lastSeen = Date.now();
        if (typeof msg.name === 'string') slot.name = sanitizeName(msg.name, slot.name);
        if (typeof msg.avatar === 'string') slot.avatar = sanitizeAvatar(msg.avatar, slot.avatar);
        room.updatedAt = Date.now();

        if (
          getConnectedCount(room) === MIN_PLAYERS_TO_START &&
          room.players.red?.connected &&
          room.players.purple?.connected &&
          !room.gameState &&
          room.status === 'waiting'
        ) {
          startMatchInRoom(room);
          safeSend(ws, { type: 'room:authed', roomId, role: seat, snapshot: toRoomSnapshot(room) });
          broadcastRoom(room, { events: ['select'], notice: 'Both players connected (2/2). Match started!' });
          return;
        }

        safeSend(ws, { type: 'room:authed', roomId, role: seat, snapshot: toRoomSnapshot(room) });
        broadcastRoom(room);
        return;
      }

      if (type === 'ping') {
        safeSend(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      // All remaining actions require an authenticated room socket
      if (!ws.roomId || !ws.role) {
        safeSend(ws, { type: 'error', message: 'Join a room first.' });
        return;
      }
      const room = rooms.get(ws.roomId);
      if (!room) {
        safeSend(ws, { type: 'room:closed', message: 'Room no longer exists.' });
        return;
      }
      const seat = ws.role;
      const slot = room.players[seat];
      if (!slot) return;
      slot.lastSeen = Date.now();

      if (type === 'game:action') {
        if (!room.gameState) {
          safeSend(ws, { type: 'error', message: 'Waiting for opponent to join.' });
          return;
        }
        const rawAction = msg.action as Record<string, unknown> | undefined;
        if (!rawAction || typeof rawAction.type !== 'string') {
          safeSend(ws, { type: 'error', message: 'Invalid game action.' });
          return;
        }

        if (
          rawAction.type !== 'RESIGN' &&
          (!room.players.red?.connected || !room.players.purple?.connected)
        ) {
          safeSend(ws, {
            type: 'error',
            message: `Both players must be connected (${getConnectedCount(room)}/2) before playing.`,
          });
          return;
        }

        // Server strictly enforces player ownership — NEVER trusts client-submitted player role or state
        let action: GameAction | null = null;
        if (rawAction.type === 'FLIP_COIN') {
          // Use cryptographically fair server RNG for coin flip
          const winner: PlayerId = crypto.randomInt(0, 2) === 0 ? 'red' : 'purple';
          action = { type: 'FLIP_COIN', winner };
        } else if (rawAction.type === 'CHOOSE_PLACEMENT_ORDER') {
          if (rawAction.choice === 'self_first' || rawAction.choice === 'opponent_first') {
            action = { type: 'CHOOSE_PLACEMENT_ORDER', player: seat, choice: rawAction.choice };
          }
        } else if (rawAction.type === 'PLACE_PIECE') {
          if (typeof rawAction.nodeId === 'string') {
            action = { type: 'PLACE_PIECE', player: seat, nodeId: rawAction.nodeId };
          }
        } else if (rawAction.type === 'REMOVE_PIECE') {
          if (typeof rawAction.nodeId === 'string') {
            action = { type: 'REMOVE_PIECE', player: seat, nodeId: rawAction.nodeId };
          }
        } else if (rawAction.type === 'MOVE_PIECE') {
          if (typeof rawAction.fromId === 'string' && typeof rawAction.toId === 'string') {
            action = {
              type: 'MOVE_PIECE',
              player: seat,
              fromId: rawAction.fromId,
              toId: rawAction.toId,
            };
          }
        } else if (rawAction.type === 'RESIGN') {
          action = { type: 'RESIGN', player: seat };
        }

        if (!action) {
          safeSend(ws, { type: 'error', message: 'Unsupported or malformed action.' });
          return;
        }

        const result = applyGameAction(room.gameState, action, Date.now());
        if (!result.ok) {
          safeSend(ws, { type: 'error', message: result.error || 'Action rejected by server.' });
          return;
        }

        room.gameState = result.state;
        room.updatedAt = Date.now();
        if (room.gameState.phase === 'gameover') {
          room.status = 'finished';
        }
        broadcastRoom(room, { events: result.events, actionBy: seat });
        return;
      }

      if (type === 'game:rematch') {
        if (!room.players.red || !room.players.purple) return;
        if (!room.players.red.connected || !room.players.purple.connected) {
          safeSend(ws, {
            type: 'error',
            message: `Both players must be connected (${getConnectedCount(room)}/2) to start a rematch.`,
          });
          return;
        }
        slot.wantsRematch = true;
        room.updatedAt = Date.now();
        if (room.players.red.wantsRematch && room.players.purple.wantsRematch) {
          startMatchInRoom(room);
          broadcastRoom(room, { events: ['select'], notice: 'Rematch started!' });
        } else {
          broadcastRoom(room, { notice: `${slot.name} wants a rematch.` });
        }
        return;
      }

      if (type === 'room:leave') {
        room.sockets[seat].delete(ws);
        slot.connected = room.sockets[seat].size > 0;
        slot.lastSeen = Date.now();
        ws.roomId = undefined;
        ws.role = undefined;

        if (room.status === 'waiting') {
          room.status = 'abandoned';
        } else if (room.status === 'playing' && room.gameState && room.gameState.phase !== 'gameover') {
          const res = applyGameAction(room.gameState, { type: 'RESIGN', player: seat }, Date.now());
          if (res.ok) {
            room.gameState = res.state;
            room.gameState.endReason = 'abandoned';
            room.status = 'finished';
          }
        }
        room.updatedAt = Date.now();
        broadcastRoom(room, { notice: `${slot.name} left the room.` });
        return;
      }
    });

    ws.on('close', () => {
      if (!ws.roomId || !ws.role) return;
      const room = rooms.get(ws.roomId);
      if (!room) return;
      room.sockets[ws.role].delete(ws);
      const slot = room.players[ws.role];
      if (slot) {
        slot.connected = room.sockets[ws.role].size > 0;
        slot.lastSeen = Date.now();
        room.updatedAt = Date.now();
        broadcastRoom(room);
      }
    });
  });

  const heartbeatTimer = setInterval(() => {
    for (const raw of wss.clients) {
      const ws = raw as AuthedSocket;
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, HEARTBEAT_MS);

  const cleanupTimer = setInterval(cleanupRooms, CLEANUP_INTERVAL_MS);

  server.on('close', () => {
    clearInterval(heartbeatTimer);
    clearInterval(cleanupTimer);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`12 Guti Arena server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
