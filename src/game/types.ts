export type PlayerId = 'red' | 'purple';

export type BoardRing = 'outer' | 'middle' | 'inner';

export type NodeKind = 'corner' | 'midpoint';

export interface BoardNode {
  id: string;
  ring: BoardRing;
  ringIndex: number; // 0=outer, 1=middle, 2=inner
  positionIndex: number; // 0..7 clockwise from top-left
  kind: NodeKind;
  gridX: number; // 0..6
  gridY: number; // 0..6
  x: number; // SVG viewBox X (0..700)
  y: number; // SVG viewBox Y (0..700)
  label: string;
}

export interface BoardEdge {
  id: string;
  from: string;
  to: string;
  kind: 'perimeter' | 'radial-orthogonal' | 'radial-diagonal';
}

export type LineOrientation = 'horizontal' | 'vertical' | 'diagonal';

export interface BoardLine {
  id: string;
  nodes: readonly [string, string, string];
  orientation: LineOrientation;
}

export type GamePhase =
  | 'selection'
  | 'placement'
  | 'initial_removal'
  | 'movement'
  | 'movement_removal'
  | 'gameover';

export type GameMode = 'offline' | 'online';

export type EndReason = 'elimination' | 'resignation' | 'draw' | 'abandoned' | null;

export type PlacementChoice = 'self_first' | 'opponent_first';

export interface MoveRecord {
  id: number;
  type:
    | 'selection_flip'
    | 'selection_choice'
    | 'place'
    | 'initial_score'
    | 'remove'
    | 'move'
    | 'pass'
    | 'resign'
    | 'victory'
    | 'draw';
  player: PlayerId | null;
  from?: string;
  to?: string;
  target?: string;
  pointsEarned?: number;
  lineIds?: string[];
  note: string;
  timestamp: number;
}

export interface PlayerStats {
  placed: number;
  remaining: number;
  points: number;
  captured: number;
  linesCompleted: number;
  movesMade: number;
}

export interface InitialScoreSummary {
  redLines: string[];
  purpleLines: string[];
  redPoints: number;
  purplePoints: number;
  firstRemover: PlayerId;
  secondRemover: PlayerId;
  firstRemoverQuota: number;
  secondRemoverQuota: number;
}

export interface PendingBanner {
  id: number;
  kind: 'score' | 'phase' | 'pass' | 'capture' | 'info' | 'warning';
  player: PlayerId | null;
  title: string;
  detail: string;
}

export interface GameState {
  id: string;
  mode: GameMode;
  phase: GamePhase;
  board: Record<string, PlayerId | null>;
  // Initial coin flip / selection
  selectionWinner: PlayerId | null;
  firstPlacer: PlayerId | null;
  secondPlacer: PlayerId | null;
  // Turn tracking
  currentTurn: PlayerId;
  // Removal queue (handles both initial removal and movement removal)
  pendingRemovals: number;
  removalStage: 'none' | 'initial_first' | 'initial_second' | 'movement';
  initialScore: InitialScoreSummary | null;
  // Previously completed lines for each player (prevents double-scoring unchanged lines)
  activeLines: Record<PlayerId, string[]>;
  // Lines highlighted from the latest calculation or move
  highlightedLines: Array<{ id: string; player: PlayerId; nodes: readonly [string, string, string] }>;
  // Stats
  stats: Record<PlayerId, PlayerStats>;
  // Last action details for UI animation
  lastPlacedNode: string | null;
  lastMovedFrom: string | null;
  lastMovedTo: string | null;
  lastRemovedNode: { nodeId: string; player: PlayerId; seq: number } | null;
  // Outcome
  winner: PlayerId | null;
  loser: PlayerId | null;
  endReason: EndReason;
  // Timing & history
  startedAt: number | null;
  endedAt: number | null;
  history: MoveRecord[];
  nextSeq: number;
  notice: PendingBanner | null;
  turnNumber: number;
  consecutivePasses: number;
  version: number;
}

export type GameAction =
  | { type: 'FLIP_COIN'; winner?: PlayerId }
  | { type: 'CHOOSE_PLACEMENT_ORDER'; player: PlayerId; choice: PlacementChoice }
  | { type: 'PLACE_PIECE'; player: PlayerId; nodeId: string }
  | { type: 'REMOVE_PIECE'; player: PlayerId; nodeId: string }
  | { type: 'MOVE_PIECE'; player: PlayerId; fromId: string; toId: string }
  | { type: 'RESIGN'; player: PlayerId };

export interface ActionResult {
  ok: boolean;
  error?: string;
  state: GameState;
  events?: Array<'select' | 'place' | 'move' | 'line' | 'capture' | 'pass' | 'victory' | 'defeat' | 'flip'>;
}

export interface PlayerProfile {
  name: string;
  avatar: string;
}

export type BoardThemeId = 'walnut' | 'slate' | 'ivory' | 'felt';
export type PieceStyleId = 'lacquer' | 'ringed' | 'gem' | 'monolith';
export type AnimationSpeed = 'fast' | 'normal' | 'calm';

export interface GameSettings {
  theme: 'dark' | 'light';
  boardTheme: BoardThemeId;
  pieceStyle: PieceStyleId;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  animationSpeed: AnimationSpeed;
  showNodeLabels: boolean;
  redProfile: PlayerProfile;
  purpleProfile: PlayerProfile;
}

export interface MatchHistoryRecord {
  id: string;
  mode: GameMode;
  roomId?: string;
  redName: string;
  purpleName: string;
  winner: PlayerId | 'draw';
  endReason: EndReason;
  redRemaining: number;
  purpleRemaining: number;
  redPoints: number;
  purplePoints: number;
  redCaptured: number;
  purpleCaptured: number;
  durationSec: number;
  playedAt: number;
}

export interface OnlinePlayerMeta {
  sessionId: string;
  uid?: string | null;
  name: string;
  avatar: string;
  connected: boolean;
  lastSeen: number;
  wantsRematch?: boolean;
}

export interface OnlineRoomSnapshot {
  roomId: string;
  status: 'waiting' | 'playing' | 'finished' | 'abandoned';
  isPrivate: boolean;
  maxPlayers: number;
  playerCount: number;
  connectedCount: number;
  isFull: boolean;
  createdAt: number;
  updatedAt: number;
  players: {
    red: OnlinePlayerMeta | null;
    purple: OnlinePlayerMeta | null;
  };
  gameState: GameState | null;
}
