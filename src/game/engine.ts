import { areNodesAdjacent, BOARD_ADJACENCY, BOARD_LINE_MAP, BOARD_LINES, BOARD_NODE_MAP, NODE_IDS } from './board.ts';
import type {
  ActionResult,
  EndReason,
  GameAction,
  GameMode,
  GameState,
  MoveRecord,
  PlacementChoice,
  PlayerId,
  PlayerStats,
} from './types.ts';

export const PIECES_PER_PLAYER = 12;
export const LOSS_PIECE_THRESHOLD = 2;

export function getOpponent(player: PlayerId): PlayerId {
  return player === 'red' ? 'purple' : 'red';
}

export function createEmptyBoard(): Record<string, PlayerId | null> {
  const board: Record<string, PlayerId | null> = {};
  for (const id of NODE_IDS) {
    board[id] = null;
  }
  return board;
}

function emptyStats(): PlayerStats {
  return {
    placed: 0,
    remaining: 0,
    points: 0,
    captured: 0,
    linesCompleted: 0,
    movesMade: 0,
  };
}

export function createInitialGameState(
  mode: GameMode,
  id = `match_${Date.now()}`,
  now = Date.now(),
): GameState {
  return {
    id,
    mode,
    phase: 'selection',
    board: createEmptyBoard(),
    selectionWinner: null,
    firstPlacer: null,
    secondPlacer: null,
    currentTurn: 'red',
    pendingRemovals: 0,
    removalStage: 'none',
    initialScore: null,
    activeLines: {
      red: [],
      purple: [],
    },
    highlightedLines: [],
    stats: {
      red: emptyStats(),
      purple: emptyStats(),
    },
    lastPlacedNode: null,
    lastMovedFrom: null,
    lastMovedTo: null,
    lastRemovedNode: null,
    winner: null,
    loser: null,
    endReason: null,
    startedAt: null,
    endedAt: null,
    history: [],
    nextSeq: 1,
    notice: {
      id: 1,
      kind: 'phase',
      player: null,
      title: 'Match Selection',
      detail: 'Flip the coin to decide who chooses the placement order.',
    },
    turnNumber: 0,
    consecutivePasses: 0,
    version: 1,
  };
}

/**
 * Returns IDs of every currently completed valid straight 3-node line for a player.
 */
export function detectCompletedLines(
  board: Readonly<Record<string, PlayerId | null>>,
  player: PlayerId,
): string[] {
  const result: string[] = [];
  for (const line of BOARD_LINES) {
    const [a, b, c] = line.nodes;
    if (board[a] === player && board[b] === player && board[c] === player) {
      result.push(line.id);
    }
  }
  return result;
}

export function countPieces(
  board: Readonly<Record<string, PlayerId | null>>,
  player: PlayerId,
): number {
  let count = 0;
  for (const id of NODE_IDS) {
    if (board[id] === player) count += 1;
  }
  return count;
}

export function getLegalMovesForPiece(
  board: Readonly<Record<string, PlayerId | null>>,
  nodeId: string,
): string[] {
  const neighbors = BOARD_ADJACENCY[nodeId];
  if (!neighbors) return [];
  return neighbors.filter((neighborId) => board[neighborId] === null);
}

export function getAllLegalMoves(
  board: Readonly<Record<string, PlayerId | null>>,
  player: PlayerId,
): Array<{ from: string; to: string }> {
  const moves: Array<{ from: string; to: string }> = [];
  for (const id of NODE_IDS) {
    if (board[id] === player) {
      for (const to of getLegalMovesForPiece(board, id)) {
        moves.push({ from: id, to });
      }
    }
  }
  return moves;
}

export function playerHasLegalMove(
  board: Readonly<Record<string, PlayerId | null>>,
  player: PlayerId,
): boolean {
  for (const id of NODE_IDS) {
    if (board[id] === player) {
      const neighbors = BOARD_ADJACENCY[id];
      for (const nId of neighbors) {
        if (board[nId] === null) return true;
      }
    }
  }
  return false;
}

/**
 * Unrestricted removal rule: ANY opponent piece anywhere on the board can be removed,
 * even if it belongs to a completed line.
 */
export function getRemovableNodes(
  board: Readonly<Record<string, PlayerId | null>>,
  remover: PlayerId,
): string[] {
  const opponent = getOpponent(remover);
  return NODE_IDS.filter((id) => board[id] === opponent);
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    board: { ...state.board },
    activeLines: {
      red: [...state.activeLines.red],
      purple: [...state.activeLines.purple],
    },
    highlightedLines: state.highlightedLines.map((h) => ({ ...h })),
    stats: {
      red: { ...state.stats.red },
      purple: { ...state.stats.purple },
    },
    initialScore: state.initialScore
      ? {
          ...state.initialScore,
          redLines: [...state.initialScore.redLines],
          purpleLines: [...state.initialScore.purpleLines],
        }
      : null,
    history: [...state.history],
    notice: state.notice ? { ...state.notice } : null,
    lastRemovedNode: state.lastRemovedNode ? { ...state.lastRemovedNode } : null,
  };
}

function pushHistory(
  state: GameState,
  entry: Omit<MoveRecord, 'id' | 'timestamp'>,
  now: number,
): void {
  state.history.push({
    ...entry,
    id: state.nextSeq,
    timestamp: now,
  });
  state.nextSeq += 1;
}

function setNotice(
  state: GameState,
  kind: 'score' | 'phase' | 'pass' | 'capture' | 'info' | 'warning',
  player: PlayerId | null,
  title: string,
  detail: string,
): void {
  state.notice = {
    id: state.nextSeq,
    kind,
    player,
    title,
    detail,
  };
}

function buildHighlights(lineIds: string[], player: PlayerId) {
  return lineIds
    .map((id) => BOARD_LINE_MAP[id])
    .filter((line): line is NonNullable<typeof line> => Boolean(line))
    .map((line) => ({ id: line.id, player, nodes: line.nodes }));
}

function finishGame(
  state: GameState,
  winner: PlayerId | null,
  loser: PlayerId | null,
  reason: EndReason,
  now: number,
): void {
  state.phase = 'gameover';
  state.winner = winner;
  state.loser = loser;
  state.endReason = reason;
  state.endedAt = now;
  state.pendingRemovals = 0;
  state.removalStage = 'none';
  if (winner) {
    const label = winner === 'red' ? 'Red' : 'Purple';
    setNotice(
      state,
      'phase',
      winner,
      `${label} Wins`,
      reason === 'resignation'
        ? 'Victory by resignation.'
        : reason === 'abandoned'
          ? 'Opponent left the match.'
          : `${loser === 'red' ? 'Red' : 'Purple'} has ${countPieces(state.board, loser!)} pieces remaining.`,
    );
    pushHistory(
      state,
      {
        type: 'victory',
        player: winner,
        note:
          reason === 'resignation'
            ? `${label} wins by resignation.`
            : `${label} wins the match!`,
      },
      now,
    );
  } else {
    setNotice(
      state,
      'phase',
      null,
      'Match Drawn',
      'Neither player has a legal move available.',
    );
    pushHistory(
      state,
      {
        type: 'draw',
        player: null,
        note: 'Draw — neither player can make a legal move.',
      },
      now,
    );
  }
}

function checkElimination(state: GameState, now: number): boolean {
  const redRemaining = countPieces(state.board, 'red');
  const purpleRemaining = countPieces(state.board, 'purple');
  state.stats.red.remaining = redRemaining;
  state.stats.purple.remaining = purpleRemaining;

  if (redRemaining <= LOSS_PIECE_THRESHOLD && purpleRemaining <= LOSS_PIECE_THRESHOLD) {
    finishGame(state, null, null, 'draw', now);
    return true;
  }
  if (redRemaining <= LOSS_PIECE_THRESHOLD) {
    finishGame(state, 'purple', 'red', 'elimination', now);
    return true;
  }
  if (purpleRemaining <= LOSS_PIECE_THRESHOLD) {
    finishGame(state, 'red', 'purple', 'elimination', now);
    return true;
  }
  return false;
}

function enterMovementPhase(
  state: GameState,
  startingPlayer: PlayerId,
  now: number,
  events: NonNullable<ActionResult['events']>,
): void {
  state.phase = 'movement';
  state.removalStage = 'none';
  state.pendingRemovals = 0;
  state.currentTurn = startingPlayer;
  state.turnNumber += 1;
  state.consecutivePasses = 0;

  // Check immediate legal moves for the starting player
  advanceTurnWithPassCheck(state, startingPlayer, now, events, true);
}

function advanceTurnWithPassCheck(
  state: GameState,
  nextPlayer: PlayerId,
  now: number,
  events: NonNullable<ActionResult['events']>,
  isMovementStart = false,
): void {
  state.currentTurn = nextPlayer;

  if (playerHasLegalMove(state.board, nextPlayer)) {
    state.consecutivePasses = 0;
    if (isMovementStart) {
      const label = nextPlayer === 'red' ? 'Red' : 'Purple';
      setNotice(
        state,
        'phase',
        nextPlayer,
        'Movement Phase',
        `${label} (first remover) moves first. Slide one piece to a connected empty position.`,
      );
    }
    return;
  }

  // Player has no legal moves -> auto-pass
  const opp = getOpponent(nextPlayer);
  events.push('pass');
  pushHistory(
    state,
    {
      type: 'pass',
      player: nextPlayer,
      note: 'No legal moves available. Turn passed.',
    },
    now,
  );

  if (!playerHasLegalMove(state.board, opp)) {
    finishGame(state, null, null, 'draw', now);
    return;
  }

  state.currentTurn = opp;
  state.consecutivePasses += 1;
  const blockedLabel = nextPlayer === 'red' ? 'Red' : 'Purple';
  setNotice(
    state,
    'pass',
    opp,
    'No Legal Moves',
    `No legal moves available for ${blockedLabel}. Turn passed.`,
  );
}

function computeInitialScoringAndTransition(
  state: GameState,
  now: number,
  events: NonNullable<ActionResult['events']>,
): void {
  const redLines = detectCompletedLines(state.board, 'red');
  const purpleLines = detectCompletedLines(state.board, 'purple');
  const redPoints = redLines.length;
  const purplePoints = purpleLines.length;

  state.activeLines.red = redLines;
  state.activeLines.purple = purpleLines;
  state.stats.red.points = redPoints;
  state.stats.purple.points = purplePoints;
  state.stats.red.linesCompleted = redPoints;
  state.stats.purple.linesCompleted = purplePoints;
  state.highlightedLines = [
    ...buildHighlights(redLines, 'red'),
    ...buildHighlights(purpleLines, 'purple'),
  ];

  // Crucial custom rule:
  // Second placer gets FIRST removal turn (and FIRST movement turn).
  // Each player removes opponent pieces equal to THAT SAME player's own earned points.
  const firstRemover = state.secondPlacer!;
  const secondRemover = state.firstPlacer!;
  const firstRemoverQuota = firstRemover === 'red' ? redPoints : purplePoints;
  const secondRemoverQuota = secondRemover === 'red' ? redPoints : purplePoints;

  state.initialScore = {
    redLines,
    purpleLines,
    redPoints,
    purplePoints,
    firstRemover,
    secondRemover,
    firstRemoverQuota,
    secondRemoverQuota,
  };

  pushHistory(
    state,
    {
      type: 'initial_score',
      player: null,
      pointsEarned: redPoints + purplePoints,
      lineIds: [...redLines, ...purpleLines],
      note: `Initial lines scored — Red: ${redPoints} pt${redPoints === 1 ? '' : 's'}, Purple: ${purplePoints} pt${purplePoints === 1 ? '' : 's'}.`,
    },
    now,
  );

  if (redPoints > 0 || purplePoints > 0) {
    events.push('line');
  }

  // Decide initial removal start (second placer removes first if they earned points)
  if (firstRemoverQuota > 0) {
    state.phase = 'initial_removal';
    state.removalStage = 'initial_first';
    state.currentTurn = firstRemover;
    state.pendingRemovals = Math.min(
      firstRemoverQuota,
      countPieces(state.board, getOpponent(firstRemover)),
    );
    const rLabel = firstRemover === 'red' ? 'Red' : 'Purple';
    const oLabel = getOpponent(firstRemover) === 'red' ? 'Red' : 'Purple';
    setNotice(
      state,
      'capture',
      firstRemover,
      'Initial Piece Removal',
      `${rLabel} earned ${firstRemoverQuota} pt${firstRemoverQuota === 1 ? '' : 's'} — remove ${state.pendingRemovals} ${oLabel} piece${state.pendingRemovals === 1 ? '' : 's'} from any position.`,
    );
  } else if (secondRemoverQuota > 0) {
    state.phase = 'initial_removal';
    state.removalStage = 'initial_second';
    state.currentTurn = secondRemover;
    state.pendingRemovals = Math.min(
      secondRemoverQuota,
      countPieces(state.board, getOpponent(secondRemover)),
    );
    const rLabel = secondRemover === 'red' ? 'Red' : 'Purple';
    const oLabel = getOpponent(secondRemover) === 'red' ? 'Red' : 'Purple';
    setNotice(
      state,
      'capture',
      secondRemover,
      'Initial Piece Removal',
      `${rLabel} earned ${secondRemoverQuota} pt${secondRemoverQuota === 1 ? '' : 's'} — remove ${state.pendingRemovals} ${oLabel} piece${state.pendingRemovals === 1 ? '' : 's'} from any position.`,
    );
  } else {
    // Neither player formed an initial line; jump straight to movement with second placer first
    enterMovementPhase(state, firstRemover, now, events);
  }
}

/**
 * Pure, deterministic, authoritative 12 Guti Arena state reducer.
 * Used identically by both offline local play and the online multiplayer server.
 */
export function applyGameAction(
  prevState: GameState,
  action: GameAction,
  now = Date.now(),
): ActionResult {
  const state = cloneState(prevState);
  const events: NonNullable<ActionResult['events']> = [];

  if (action.type === 'RESIGN') {
    if (state.phase === 'gameover') {
      return { ok: false, error: 'Match is already finished.', state: prevState };
    }
    const winner = getOpponent(action.player);
    pushHistory(
      state,
      {
        type: 'resign',
        player: action.player,
        note: `${action.player === 'red' ? 'Red' : 'Purple'} resigned.`,
      },
      now,
    );
    finishGame(state, winner, action.player, 'resignation', now);
    state.version += 1;
    events.push('defeat');
    return { ok: true, state, events };
  }

  switch (action.type) {
    case 'FLIP_COIN': {
      if (state.phase !== 'selection') {
        return { ok: false, error: 'Coin flip is only available during selection.', state: prevState };
      }
      if (state.selectionWinner !== null) {
        return { ok: false, error: 'Selection winner has already been decided.', state: prevState };
      }
      const winner: PlayerId =
        action.winner === 'red' || action.winner === 'purple'
          ? action.winner
          : Math.random() < 0.5
            ? 'red'
            : 'purple';
      state.selectionWinner = winner;
      state.currentTurn = winner;
      const wLabel = winner === 'red' ? 'Red' : 'Purple';
      pushHistory(
        state,
        {
          type: 'selection_flip',
          player: winner,
          note: `${wLabel} won the selection toss.`,
        },
        now,
      );
      setNotice(
        state,
        'phase',
        winner,
        `${wLabel} Won the Toss`,
        'Choose whether to place pieces first or let your opponent place first.',
      );
      events.push('flip');
      state.version += 1;
      return { ok: true, state, events };
    }

    case 'CHOOSE_PLACEMENT_ORDER': {
      if (state.phase !== 'selection') {
        return { ok: false, error: 'Placement order can only be chosen during selection.', state: prevState };
      }
      if (!state.selectionWinner) {
        return { ok: false, error: 'Flip the coin first to decide who chooses.', state: prevState };
      }
      if (action.player !== state.selectionWinner) {
        return { ok: false, error: 'Only the toss winner may choose placement order.', state: prevState };
      }
      const choice: PlacementChoice = action.choice;
      const firstPlacer =
        choice === 'self_first' ? action.player : getOpponent(action.player);
      const secondPlacer = getOpponent(firstPlacer);

      state.firstPlacer = firstPlacer;
      state.secondPlacer = secondPlacer;
      state.currentTurn = firstPlacer;
      state.phase = 'placement';
      state.startedAt = now;
      state.turnNumber = 1;

      const fLabel = firstPlacer === 'red' ? 'Red' : 'Purple';
      const sLabel = secondPlacer === 'red' ? 'Red' : 'Purple';
      pushHistory(
        state,
        {
          type: 'selection_choice',
          player: action.player,
          note: `${fLabel} places first. ${sLabel} will get first removal and first move.`,
        },
        now,
      );
      setNotice(
        state,
        'phase',
        firstPlacer,
        'Placement Phase',
        `${fLabel} places first (1/12). ${sLabel} gets first removal and first move.`,
      );
      events.push('select');
      state.version += 1;
      return { ok: true, state, events };
    }

    case 'PLACE_PIECE': {
      if (state.phase !== 'placement') {
        return { ok: false, error: 'Not currently in the placement phase.', state: prevState };
      }
      if (action.player !== state.currentTurn) {
        return { ok: false, error: 'It is not your turn to place.', state: prevState };
      }
      if (!BOARD_NODE_MAP[action.nodeId]) {
        return { ok: false, error: 'Invalid board position.', state: prevState };
      }
      if (state.board[action.nodeId] !== null) {
        return { ok: false, error: 'That intersection is already occupied.', state: prevState };
      }
      if (state.stats[action.player].placed >= PIECES_PER_PLAYER) {
        return { ok: false, error: 'All 12 pieces have already been placed.', state: prevState };
      }

      state.board[action.nodeId] = action.player;
      state.stats[action.player].placed += 1;
      state.stats[action.player].remaining += 1;
      state.lastPlacedNode = action.nodeId;
      state.lastMovedFrom = null;
      state.lastMovedTo = null;
      events.push('place');

      const pLabel = action.player === 'red' ? 'Red' : 'Purple';
      pushHistory(
        state,
        {
          type: 'place',
          player: action.player,
          to: action.nodeId,
          note: `${pLabel} placed a piece at ${action.nodeId} (${state.stats[action.player].placed}/12).`,
        },
        now,
      );

      // Keep highlighting any newly completed lines visually? No — exact rule:
      // Calculate points after ALL 24 pieces are placed.
      const totalPlaced = state.stats.red.placed + state.stats.purple.placed;
      if (totalPlaced === PIECES_PER_PLAYER * 2) {
        computeInitialScoringAndTransition(state, now, events);
      } else {
        const next = getOpponent(action.player);
        const nextLabel = next === 'red' ? 'Red' : 'Purple';
        state.currentTurn = next;
        state.turnNumber += 1;
        setNotice(
          state,
          'phase',
          next,
          'Placement Phase',
          `${nextLabel} to place (${state.stats[next].placed + 1}/12) · ${totalPlaced}/24 occupied.`,
        );
      }

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'REMOVE_PIECE': {
      if (state.phase !== 'initial_removal' && state.phase !== 'movement_removal') {
        return { ok: false, error: 'No piece removal is required right now.', state: prevState };
      }
      if (action.player !== state.currentTurn) {
        return { ok: false, error: 'It is not your turn to remove a piece.', state: prevState };
      }
      if (!BOARD_NODE_MAP[action.nodeId]) {
        return { ok: false, error: 'Invalid board position.', state: prevState };
      }
      const opponent = getOpponent(action.player);
      if (state.board[action.nodeId] !== opponent) {
        return { ok: false, error: 'You must select an opponent piece to remove.', state: prevState };
      }
      if (state.pendingRemovals <= 0) {
        return { ok: false, error: 'No removals remaining.', state: prevState };
      }

      // Unrestricted removal: allowed even if the piece belongs to a completed line.
      state.board[action.nodeId] = null;
      state.stats[action.player].captured += 1;
      state.stats[opponent].remaining = countPieces(state.board, opponent);
      state.pendingRemovals -= 1;
      state.lastRemovedNode = {
        nodeId: action.nodeId,
        player: opponent,
        seq: state.nextSeq,
      };
      // Re-sync activeLines for BOTH players because removing a piece breaks any line it sat in.
      // (So if that line is re-formed later by a legal move, it earns a new point!)
      state.activeLines.red = detectCompletedLines(state.board, 'red');
      state.activeLines.purple = detectCompletedLines(state.board, 'purple');
      // Refresh visual highlight to reflect only intact lines during removal
      state.highlightedLines = state.highlightedLines.filter((h) => {
        const line = BOARD_LINE_MAP[h.id];
        if (!line) return false;
        const [a, b, c] = line.nodes;
        return state.board[a] === h.player && state.board[b] === h.player && state.board[c] === h.player;
      });

      const rLabel = action.player === 'red' ? 'Red' : 'Purple';
      const oLabel = opponent === 'red' ? 'Red' : 'Purple';
      pushHistory(
        state,
        {
          type: 'remove',
          player: action.player,
          target: action.nodeId,
          note: `${rLabel} removed ${oLabel} piece from ${action.nodeId}.`,
        },
        now,
      );
      events.push('capture');

      // Check immediate win condition (opponent <= 2 pieces)
      if (checkElimination(state, now)) {
        events.push('victory');
        state.version += 1;
        return { ok: true, state, events };
      }

      if (state.pendingRemovals > 0 && countPieces(state.board, opponent) > 0) {
        setNotice(
          state,
          'capture',
          action.player,
          'Remove Opponent Piece',
          `${rLabel}: remove ${state.pendingRemovals} more ${oLabel} piece${state.pendingRemovals === 1 ? '' : 's'} from any position.`,
        );
        state.version += 1;
        return { ok: true, state, events };
      }

      // Finished this removal turn -> advance according to stage
      if (state.phase === 'initial_removal') {
        const firstRemover = state.initialScore?.firstRemover ?? state.secondPlacer!;
        const secondRemover = state.initialScore?.secondRemover ?? state.firstPlacer!;
        const secondQuota = state.initialScore?.secondRemoverQuota ?? 0;

        if (state.removalStage === 'initial_first' && secondQuota > 0) {
          state.removalStage = 'initial_second';
          state.currentTurn = secondRemover;
          state.pendingRemovals = Math.min(
            secondQuota,
            countPieces(state.board, getOpponent(secondRemover)),
          );
          if (state.pendingRemovals > 0) {
            const srLabel = secondRemover === 'red' ? 'Red' : 'Purple';
            const soLabel = getOpponent(secondRemover) === 'red' ? 'Red' : 'Purple';
            setNotice(
              state,
              'capture',
              secondRemover,
              'Initial Piece Removal',
              `${srLabel} earned ${secondQuota} pt${secondQuota === 1 ? '' : 's'} — remove ${state.pendingRemovals} ${soLabel} piece${state.pendingRemovals === 1 ? '' : 's'} from any position.`,
            );
          } else {
            enterMovementPhase(state, firstRemover, now, events);
          }
        } else {
          // Both initial removals done -> first remover starts the movement phase!
          enterMovementPhase(state, firstRemover, now, events);
        }
      } else {
        // Movement removal complete -> opponent moves next
        state.phase = 'movement';
        state.removalStage = 'none';
        state.pendingRemovals = 0;
        state.turnNumber += 1;
        advanceTurnWithPassCheck(state, opponent, now, events, false);
      }

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'MOVE_PIECE': {
      if (state.phase !== 'movement') {
        return { ok: false, error: 'Not currently in the movement phase.', state: prevState };
      }
      if (action.player !== state.currentTurn) {
        return { ok: false, error: 'It is not your turn to move.', state: prevState };
      }
      if (!BOARD_NODE_MAP[action.fromId] || !BOARD_NODE_MAP[action.toId]) {
        return { ok: false, error: 'Invalid board position.', state: prevState };
      }
      if (state.board[action.fromId] !== action.player) {
        return { ok: false, error: 'You can only move your own pieces.', state: prevState };
      }
      if (state.board[action.toId] !== null) {
        return { ok: false, error: 'Destination position is already occupied.', state: prevState };
      }
      if (!areNodesAdjacent(action.fromId, action.toId)) {
        return { ok: false, error: 'Pieces can only move one step along a connected line.', state: prevState };
      }

      const prevLines = new Set(state.activeLines[action.player]);

      // Execute move
      state.board[action.fromId] = null;
      state.board[action.toId] = action.player;
      state.stats[action.player].movesMade += 1;
      state.lastPlacedNode = null;
      state.lastMovedFrom = action.fromId;
      state.lastMovedTo = action.toId;
      state.consecutivePasses = 0;

      // Detect current lines and compute newly formed lines ONLY
      const currentLines = detectCompletedLines(state.board, action.player);
      const newlyFormedLines = currentLines.filter((lineId) => !prevLines.has(lineId));
      state.activeLines[action.player] = currentLines;

      // Also refresh opponent activeLines (unchanged, defensive consistency)
      const opponent = getOpponent(action.player);
      state.activeLines[opponent] = detectCompletedLines(state.board, opponent);

      const mLabel = action.player === 'red' ? 'Red' : 'Purple';
      const oLabel = opponent === 'red' ? 'Red' : 'Purple';

      events.push('move');

      if (newlyFormedLines.length > 0) {
        const pts = newlyFormedLines.length;
        state.stats[action.player].points += pts;
        state.stats[action.player].linesCompleted += pts;
        state.highlightedLines = buildHighlights(newlyFormedLines, action.player);
        events.push('line');

        pushHistory(
          state,
          {
            type: 'move',
            player: action.player,
            from: action.fromId,
            to: action.toId,
            pointsEarned: pts,
            lineIds: newlyFormedLines,
            note: `${mLabel} moved ${action.fromId} → ${action.toId} and scored +${pts} pt${pts === 1 ? '' : 's'}!`,
          },
          now,
        );

        const oppCount = countPieces(state.board, opponent);
        state.pendingRemovals = Math.min(pts, oppCount);

        if (state.pendingRemovals > 0) {
          state.phase = 'movement_removal';
          state.removalStage = 'movement';
          setNotice(
            state,
            'score',
            action.player,
            `+${pts} Point${pts === 1 ? '' : 's'} Earned`,
            `${mLabel} formed ${pts} new line${pts === 1 ? '' : 's'}. Remove ${state.pendingRemovals} ${oLabel} piece${state.pendingRemovals === 1 ? '' : 's'} from any position.`,
          );
        } else {
          // Should never happen unless opponent already <=0
          state.turnNumber += 1;
          advanceTurnWithPassCheck(state, opponent, now, events, false);
        }
      } else {
        state.highlightedLines = [];
        pushHistory(
          state,
          {
            type: 'move',
            player: action.player,
            from: action.fromId,
            to: action.toId,
            pointsEarned: 0,
            note: `${mLabel} moved ${action.fromId} → ${action.toId}.`,
          },
          now,
        );
        state.turnNumber += 1;
        advanceTurnWithPassCheck(state, opponent, now, events, false);
      }

      state.version += 1;
      return { ok: true, state, events };
    }

    default:
      return { ok: false, error: 'Unsupported game action.', state: prevState };
  }
}

export function getPhaseLabel(state: GameState): string {
  switch (state.phase) {
    case 'selection':
      return state.selectionWinner ? 'Order Selection' : 'Coin Toss';
    case 'placement':
      return 'Piece Placement';
    case 'initial_removal':
      return 'Initial Removal';
    case 'movement':
      return 'Movement Phase';
    case 'movement_removal':
      return 'Capture Removal';
    case 'gameover':
      return state.winner ? 'Match Complete' : 'Draw';
  }
}
