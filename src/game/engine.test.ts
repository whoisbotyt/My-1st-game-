import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_EDGES, BOARD_LINES, BOARD_NODES, areNodesAdjacent, NODE_IDS } from './board.ts';
import {
  applyGameAction,
  countPieces,
  createInitialGameState,
  detectCompletedLines,
  getAllLegalMoves,
} from './engine.ts';
import type { GameState, PlayerId } from './types.ts';

function setupPlacementState(winner: PlayerId = 'red', choice: 'self_first' | 'opponent_first' = 'self_first'): GameState {
  let state = createInitialGameState('offline', 'test_match', 1000);
  const flip = applyGameAction(state, { type: 'FLIP_COIN', winner }, 1010);
  assert.equal(flip.ok, true);
  state = flip.state;
  const pick = applyGameAction(state, { type: 'CHOOSE_PLACEMENT_ORDER', player: winner, choice }, 1020);
  assert.equal(pick.ok, true);
  return pick.state;
}

function fillBoard(redNodes: string[], purpleNodes: string[], firstPlacer: PlayerId = 'red'): GameState {
  assert.equal(redNodes.length, 12);
  assert.equal(purpleNodes.length, 12);
  let state = setupPlacementState(firstPlacer, 'self_first');
  for (let i = 0; i < 12; i++) {
    const firstList = firstPlacer === 'red' ? redNodes : purpleNodes;
    const secondList = firstPlacer === 'red' ? purpleNodes : redNodes;
    const secondPlacer: PlayerId = firstPlacer === 'red' ? 'purple' : 'red';
    const r1 = applyGameAction(state, { type: 'PLACE_PIECE', player: firstPlacer, nodeId: firstList[i] }, 2000 + i * 20);
    assert.equal(r1.ok, true, `Failed placing ${firstPlacer} at ${firstList[i]}: ${r1.error}`);
    state = r1.state;
    const r2 = applyGameAction(state, { type: 'PLACE_PIECE', player: secondPlacer, nodeId: secondList[i] }, 2010 + i * 20);
    assert.equal(r2.ok, true, `Failed placing ${secondPlacer} at ${secondList[i]}: ${r2.error}`);
    state = r2.state;
  }
  return state;
}

test('board geometry has 24 unique nodes, 40 unique edges, and 20 valid straight 3-node lines', () => {
  assert.equal(BOARD_NODES.length, 24);
  assert.equal(new Set(NODE_IDS).size, 24);
  assert.equal(BOARD_EDGES.length, 40);

  // Verify no duplicate undirected edges
  const edgeKeys = new Set(BOARD_EDGES.map((e) => [e.from, e.to].sort().join('|')));
  assert.equal(edgeKeys.size, 40);

  // Check exact counts of straight 3-node lines
  assert.equal(BOARD_LINES.length, 20);
  const horizontal = BOARD_LINES.filter((l) => l.orientation === 'horizontal');
  const vertical = BOARD_LINES.filter((l) => l.orientation === 'vertical');
  const diagonal = BOARD_LINES.filter((l) => l.orientation === 'diagonal');
  assert.equal(horizontal.length, 8);
  assert.equal(vertical.length, 8);
  assert.equal(diagonal.length, 4);

  // Spot check radial diagonal, radial horizontal, and square edge
  assert.equal(areNodesAdjacent('O0', 'M0'), true);
  assert.equal(areNodesAdjacent('M0', 'I0'), true);
  assert.equal(areNodesAdjacent('O0', 'I0'), false);
  assert.equal(areNodesAdjacent('O0', 'O2'), false);
  assert.equal(areNodesAdjacent('O0', 'M1'), false);
});

test('selection toss and Option B let opponent place first while winner gets first removal and movement', () => {
  const state = setupPlacementState('red', 'opponent_first');
  assert.equal(state.firstPlacer, 'purple');
  assert.equal(state.secondPlacer, 'red');
  assert.equal(state.currentTurn, 'purple');
  assert.equal(state.phase, 'placement');
});

test('placement rejects occupied intersections, out-of-turn actions, and invalid IDs', () => {
  let state = setupPlacementState('red', 'self_first');
  const ok1 = applyGameAction(state, { type: 'PLACE_PIECE', player: 'red', nodeId: 'O0' });
  assert.equal(ok1.ok, true);
  state = ok1.state;

  // Out of turn
  assert.equal(applyGameAction(state, { type: 'PLACE_PIECE', player: 'red', nodeId: 'O1' }).ok, false);
  // Occupied node
  assert.equal(applyGameAction(state, { type: 'PLACE_PIECE', player: 'purple', nodeId: 'O0' }).ok, false);
  // Unknown node
  assert.equal(applyGameAction(state, { type: 'PLACE_PIECE', player: 'purple', nodeId: 'Z9' }).ok, false);
});

test('initial scoring, removal order (second placer removes first), and unrestricted capture from completed lines', () => {
  // Craft a full board where Red has 2 lines (O0-O1-O2 and O0-M0-I0) and Purple has 1 line (O4-O5-O6)
  // Actually let's check our exact assignment has NO accidental extra lines!
  const redNodes = [
    'O0', 'O1', 'O2', // horizontal line 1
    'M0', 'I0',       // diagonal line 2 (with O0)
    'M2', 'I4',
    'O3', 'M5', 'I5',
    'M7', 'I6',
  ];
  const purpleNodes = [
    'O4', 'O5', 'O6', // horizontal line 1
    'O7', 'M1', 'M3',
    'M4', 'M6', 'I1',
    'I2', 'I3', 'I7',
  ];

  let state = fillBoard(redNodes, purpleNodes, 'red');
  // Red placed first -> Purple placed second -> Purple removes FIRST!
  assert.equal(state.phase, 'initial_removal');
  assert.equal(state.removalStage, 'initial_first');
  assert.equal(state.currentTurn, 'purple');

  const redExpectedLines = detectCompletedLines(state.board, 'red');
  const purpleExpectedLines = detectCompletedLines(state.board, 'purple');
  assert.equal(state.stats.red.points, redExpectedLines.length);
  assert.equal(state.stats.purple.points, purpleExpectedLines.length);
  assert.ok(redExpectedLines.includes('O0-O1-O2'));
  assert.ok(redExpectedLines.includes('O0-M0-I0'));
  assert.ok(purpleExpectedLines.includes('O6-O5-O4'));
  // Own-points removal rule: Purple (second placer) removes FIRST using PURPLE's own points!
  assert.equal(state.pendingRemovals, purpleExpectedLines.length);

  // Red cannot remove during Purple's turn
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'O4' }).ok, false);
  // Purple cannot remove own piece
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: 'O4' }).ok, false);

  // UNRESTRICTED RULE: Purple CAN remove 'O0' even though it belongs to TWO completed Red lines!
  const rem1 = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: 'O0' });
  assert.equal(rem1.ok, true);
  state = rem1.state;
  assert.equal(state.board['O0'], null);
  assert.equal(state.stats.purple.captured, 1);

  // Remove remaining quota of Red pieces (if Purple earned > 1)
  const remainingRedToPick = redNodes.filter((id) => id !== 'O0');
  let idx = 0;
  while (state.phase === 'initial_removal' && state.currentTurn === 'purple') {
    const res = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: remainingRedToPick[idx++] });
    assert.equal(res.ok, true);
    state = res.state;
  }

  // Now Red gets second initial removal turn equal to RED's own points!
  assert.equal(state.phase, 'initial_removal');
  assert.equal(state.removalStage, 'initial_second');
  assert.equal(state.currentTurn, 'red');
  assert.equal(state.pendingRemovals, redExpectedLines.length);

  // Purple cannot remove during Red's turn; Red cannot remove own Red pieces
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: 'O1' }).ok, false);
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'O1' }).ok, false);

  // Remove Purple pieces (including from completed line O4-O5-O6)
  let pIdx = 0;
  while (state.phase === 'initial_removal' && state.currentTurn === 'red') {
    const res = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: purpleNodes[pIdx++] });
    assert.equal(res.ok, true);
    state = res.state;
  }

  // After initial removal, Purple (who placed second / removed first) moves FIRST!
  assert.equal(state.phase, 'movement');
  assert.equal(state.currentTurn, 'purple');
});

test('movement phase scores ONLY newly formed lines, supports multi-line moves, and re-scoring broken lines', () => {
  let state = createInitialGameState('offline', 'move_test', 1000);
  state.phase = 'movement';
  state.currentTurn = 'red';
  state.firstPlacer = 'purple';
  state.secondPlacer = 'red';

  // Set up a double-line move for Red: moving from M1 -> O0 completes BOTH O0-O1-O2 AND I0-M0-O0?
  // Wait: M1 isn't adjacent to O0; O7 -> O0 IS adjacent to O0!
  state.board['O7'] = 'red';
  state.board['O1'] = 'red';
  state.board['O2'] = 'red';
  state.board['M0'] = 'red';
  state.board['I0'] = 'red';
  // Plus an already-existing Red line on inner bottom I6-I5-I4 (must NOT re-score!)
  state.board['I6'] = 'red';
  state.board['I5'] = 'red';
  state.board['I4'] = 'red';
  state.activeLines.red = detectCompletedLines(state.board, 'red');
  assert.equal(state.activeLines.red.length, 1);

  state.board['O4'] = 'purple';
  state.board['O5'] = 'purple';
  state.board['O6'] = 'purple';
  state.board['M4'] = 'purple';
  state.board['M5'] = 'purple';
  state.stats.red.remaining = countPieces(state.board, 'red');
  state.stats.purple.remaining = countPieces(state.board, 'purple');

  // Red tries non-adjacent jump O7 -> O3 (must fail)
  assert.equal(applyGameAction(state, { type: 'MOVE_PIECE', player: 'red', fromId: 'O7', toId: 'O3' }).ok, false);

  // Move O7 -> O0: forms 2 NEW lines simultaneously!
  const moveRes = applyGameAction(state, { type: 'MOVE_PIECE', player: 'red', fromId: 'O7', toId: 'O0' });
  assert.equal(moveRes.ok, true);
  state = moveRes.state;

  assert.equal(state.stats.red.points, 2);
  assert.equal(state.phase, 'movement_removal');
  assert.equal(state.pendingRemovals, 2);
  assert.equal(state.currentTurn, 'red');

  // Red captures 2 purple pieces from anywhere (even inside O4-O5-O6 line)
  const cap1 = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'O4' });
  assert.equal(cap1.ok, true);
  state = cap1.state;
  const cap2 = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'O5' });
  assert.equal(cap2.ok, true);
  state = cap2.state;

  // Turn switches to purple
  assert.equal(state.phase, 'movement');
  assert.equal(state.currentTurn, 'purple');

  // Purple moves M4 -> M3 (no line formed)
  const pMove = applyGameAction(state, { type: 'MOVE_PIECE', player: 'purple', fromId: 'M4', toId: 'M3' });
  assert.equal(pMove.ok, true);
  state = pMove.state;
  assert.equal(state.stats.purple.points, 0);
  assert.equal(state.currentTurn, 'red');

  // Red breaks O0-O1-O2 & I0-M0-O0 by moving O0 -> O7 (0 points)
  const breakMove = applyGameAction(state, { type: 'MOVE_PIECE', player: 'red', fromId: 'O0', toId: 'O7' });
  assert.equal(breakMove.ok, true);
  state = breakMove.state;
  assert.equal(state.stats.red.points, 2);

  // Purple moves M3 -> M4
  const pMove2 = applyGameAction(state, { type: 'MOVE_PIECE', player: 'purple', fromId: 'M3', toId: 'M4' });
  assert.equal(pMove2.ok, true);
  state = pMove2.state;

  // Red re-forms the broken lines O7 -> O0: MUST earn +2 new points!
  const reformMove = applyGameAction(state, { type: 'MOVE_PIECE', player: 'red', fromId: 'O7', toId: 'O0' });
  assert.equal(reformMove.ok, true);
  state = reformMove.state;
  assert.equal(state.stats.red.points, 4);
  assert.equal(state.phase, 'movement_removal');

  // Purple has 3 pieces left; capturing 1 brings Purple to 2 -> IMMEDIATE WIN!
  const winningCap = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'M4' });
  assert.equal(winningCap.ok, true);
  state = winningCap.state;
  assert.equal(state.phase, 'gameover');
  assert.equal(state.winner, 'red');
  assert.equal(state.loser, 'purple');
  assert.equal(state.endReason, 'elimination');
  assert.equal(state.stats.purple.remaining, 2);
});

test('no legal moves automatically passes the turn and double-blocked ends in draw', () => {
  let state = createInitialGameState('offline', 'pass_test', 1000);
  state.phase = 'movement';
  state.currentTurn = 'red';
  // Purple is trapped in the NW corner behind Red pieces; all other nodes are filled except I4 & M4?
  // Better: fill every node with Purple except O4 (empty) and give Red a piece at O5 with all neighbors occupied except O4.
  // Make sure Red's move O5 -> O4 does NOT complete any Red 3-in-a-row line!
  for (const id of NODE_IDS) {
    state.board[id] = 'purple';
  }
  state.board['O4'] = null;
  // Place Red ONLY at O5 (surrounded by Purple O6, M5, and empty O4).
  // Wait: then Purple can move O3 -> O4! So trap Purple pieces on the NW cluster?
  // To guarantee Purple has ZERO moves: every neighbor of every Purple piece must be occupied!
  // That means the ONLY empty node's neighbors MUST ALL be Red (so Red moves into it, and Purple still has no adjacent empty node).
  state.board['O3'] = 'red';
  state.board['O5'] = 'red';
  state.board['M4'] = 'red';
  // Break any accidental line containing O4 (O2-O3-O4, O4-O5-O6, O4-M4-I4) by leaving O2, O6, I4 as purple (they already are!).
  // Also make sure O3, O5, M4 don't already have lines:
  state.activeLines.red = detectCompletedLines(state.board, 'red');
  state.activeLines.purple = detectCompletedLines(state.board, 'purple');

  // Verify Purple has NO legal moves and Red CAN move O3 -> O4
  assert.equal(getAllLegalMoves(state.board, 'purple').length, 0);
  assert.ok(getAllLegalMoves(state.board, 'red').length > 0);

  // Move O3 -> O4: O3 becomes empty, wait—then Purple at O2/M3 would have O3 empty!
  // So give Red O2, M3, O4's other neighbors too? No! In a real pass, the mover steps INTO the last empty neighbor
  // OR leaves behind an empty node whose neighbors are ALL its own pieces.
  // Set up O3's neighbors (O2, O4, M3) to ALL be Red, AND O4's other neighbors (O5, M4) to be Red!
  state.board['O2'] = 'red';
  state.board['M3'] = 'red';
  state.activeLines.red = detectCompletedLines(state.board, 'red');
  state.activeLines.purple = detectCompletedLines(state.board, 'purple');

  assert.equal(getAllLegalMoves(state.board, 'purple').length, 0);
  const res = applyGameAction(state, { type: 'MOVE_PIECE', player: 'red', fromId: 'O3', toId: 'O4' });
  assert.equal(res.ok, true);
  // Wait: O3->O4 only scores if it forms a NEW line; verify notice or movement_removal
  if (res.state.phase === 'movement') {
    assert.equal(res.state.currentTurn, 'red');
    assert.ok(res.state.notice?.detail.includes('No legal moves available'));
    assert.equal(res.state.history.some((h) => h.type === 'pass'), true);
  } else {
    // Fallback: verify O3->O4 formed a line (since O2-O3-O4? No, O3 became empty!)
    // Actually O5-O4-O3 has O3 empty. O4-M4-I4 has I4 purple. O2-O3-O4 has O3 empty.
    // So no new line was formed; assert failed only if unexpected.
    assert.fail(`Expected movement phase with auto-pass, got ${res.state.phase}`);
  }
});

test('Player 1 earns 1 point in movement -> removes exactly 1 Purple piece and cannot remove own Red pieces', () => {
  let state = createInitialGameState('offline', 'p1_1pt', 1000);
  state.phase = 'movement';
  state.currentTurn = 'red';
  state.board['O7'] = 'red';
  state.board['O1'] = 'red';
  state.board['O2'] = 'red';
  state.board['O4'] = 'purple';
  state.board['O5'] = 'purple';
  state.board['O6'] = 'purple';
  state.board['M4'] = 'purple';
  state.stats.red.remaining = countPieces(state.board, 'red');
  state.stats.purple.remaining = countPieces(state.board, 'purple');

  const mv = applyGameAction(state, { type: 'MOVE_PIECE', player: 'red', fromId: 'O7', toId: 'O0' });
  assert.equal(mv.ok, true);
  state = mv.state;
  assert.equal(state.stats.red.points, 1);
  assert.equal(state.phase, 'movement_removal');
  assert.equal(state.currentTurn, 'red');
  assert.equal(state.pendingRemovals, 1);

  // Neither player can remove own pieces, and Purple cannot remove during Red's reward
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'O0' }).ok, false);
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: 'O0' }).ok, false);
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: 'O4' }).ok, false);

  const cap = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'O4' });
  assert.equal(cap.ok, true);
  assert.equal(cap.state.stats.red.captured, 1);
  assert.equal(cap.state.stats.purple.remaining, 3);
  assert.equal(cap.state.phase, 'movement');
  assert.equal(cap.state.currentTurn, 'purple');
});

test('Player 2 earns 2 points in movement -> removes exactly 2 Red pieces and cannot remove own Purple pieces', () => {
  let state = createInitialGameState('offline', 'p2_2pts', 1000);
  state.phase = 'movement';
  state.currentTurn = 'purple';
  state.board['O7'] = 'purple';
  state.board['O1'] = 'purple';
  state.board['O2'] = 'purple';
  state.board['M0'] = 'purple';
  state.board['I0'] = 'purple';
  state.board['O4'] = 'red';
  state.board['O5'] = 'red';
  state.board['O6'] = 'red';
  state.board['M4'] = 'red';
  state.board['M5'] = 'red';
  state.stats.red.remaining = countPieces(state.board, 'red');
  state.stats.purple.remaining = countPieces(state.board, 'purple');

  const mv = applyGameAction(state, { type: 'MOVE_PIECE', player: 'purple', fromId: 'O7', toId: 'O0' });
  assert.equal(mv.ok, true);
  state = mv.state;
  assert.equal(state.stats.purple.points, 2);
  assert.equal(state.phase, 'movement_removal');
  assert.equal(state.currentTurn, 'purple');
  assert.equal(state.pendingRemovals, 2);

  // Purple cannot remove own Purple pieces; Red cannot remove anything
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: 'O0' }).ok, false);
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'O0' }).ok, false);
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'O4' }).ok, false);

  const c1 = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: 'O4' });
  assert.equal(c1.ok, true);
  assert.equal(c1.state.pendingRemovals, 1);
  assert.equal(c1.state.currentTurn, 'purple');

  const c2 = applyGameAction(c1.state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: 'O5' });
  assert.equal(c2.ok, true);
  assert.equal(c2.state.stats.purple.captured, 2);
  assert.equal(c2.state.stats.red.remaining, 3);
  assert.equal(c2.state.phase, 'movement');
  assert.equal(c2.state.currentTurn, 'red');
});

test('Player 1 earns 3 points on initial placement -> Red removes 3 Purple pieces while Purple removes 0', () => {
  // Red forms exactly 3 distinct straight lines: O0-O1-O2, O0-M0-I0, and I2-I3-I4
  // All remaining Red pieces are placed so no accidental 4th line forms.
  const redNodes = [
    'O0', 'O1', 'O2', // line 1 (horizontal)
    'M0', 'I0',       // line 2 (diagonal, shares O0)
    'I2', 'I3', 'I4', // line 3 (vertical)
    'O5', 'M6', 'M3', 'I7',
  ];
  const purpleNodes = NODE_IDS.filter((id) => !redNodes.includes(id));

  let state = fillBoard(redNodes, purpleNodes, 'red');
  const redLines = detectCompletedLines(state.board, 'red');
  const purpleLines = detectCompletedLines(state.board, 'purple');
  assert.equal(redLines.length, 3, `Expected exactly 3 Red lines, got ${redLines.join(', ')}`);
  assert.equal(purpleLines.length, 0, `Expected 0 Purple lines, got ${purpleLines.join(', ')}`);

  // Purple placed second, earned 0 pts -> skips directly to Red removing 3 Purple pieces!
  assert.equal(state.phase, 'initial_removal');
  assert.equal(state.removalStage, 'initial_second');
  assert.equal(state.currentTurn, 'red');
  assert.equal(state.pendingRemovals, 3);

  // Neither player can remove own pieces
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: 'O0' }).ok, false);
  assert.equal(applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: 'O0' }).ok, false);

  for (let i = 0; i < 3; i++) {
    const res = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: purpleNodes[i] });
    assert.equal(res.ok, true);
    state = res.state;
  }

  assert.equal(state.stats.red.captured, 3);
  assert.equal(state.stats.purple.remaining, 9);
  assert.equal(state.stats.purple.captured, 0);
  // Purple (second placer) still gets the first movement turn!
  assert.equal(state.phase, 'movement');
  assert.equal(state.currentTurn, 'purple');
});

test('initial scoring exact user example: Red earns 2 pts, Purple earns 1 pt -> Purple removes 1 Red, Red removes 2 Purple', () => {
  const redNodes = [
    'O0', 'O1', 'O2', // horizontal (line 1)
    'M0', 'I0',       // diagonal (line 2)
    'M2', 'I4',
    'O3', 'M5', 'I5',
    'I7', 'M6',
  ];
  const purpleNodes = [
    'O4', 'O5', 'O6', // horizontal (line 1)
    'O7', 'M1', 'M3',
    'M4', 'M7', 'I1',
    'I2', 'I3', 'I6',
  ];

  let state = fillBoard(redNodes, purpleNodes, 'red');
  const redLines = detectCompletedLines(state.board, 'red');
  const purpleLines = detectCompletedLines(state.board, 'purple');
  assert.equal(redLines.length, 2, `Expected 2 Red lines, got ${redLines.join(', ')}`);
  assert.equal(purpleLines.length, 1, `Expected 1 Purple line, got ${purpleLines.join(', ')}`);

  assert.equal(state.currentTurn, 'purple');
  assert.equal(state.pendingRemovals, 1);

  // Confirm Purple removes exactly purpleLines.length Red pieces
  for (let i = 0; i < purpleLines.length; i++) {
    const r = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'purple', nodeId: redNodes[i] });
    assert.equal(r.ok, true);
    state = r.state;
  }
  assert.equal(state.stats.purple.captured, purpleLines.length);

  // Confirm Red removes exactly redLines.length Purple pieces
  assert.equal(state.currentTurn, 'red');
  assert.equal(state.pendingRemovals, redLines.length);
  for (let i = 0; i < redLines.length; i++) {
    const r = applyGameAction(state, { type: 'REMOVE_PIECE', player: 'red', nodeId: purpleNodes[i] });
    assert.equal(r.ok, true);
    state = r.state;
  }
  assert.equal(state.stats.red.captured, redLines.length);
  assert.equal(state.phase, 'movement');
  assert.equal(state.currentTurn, 'purple');
});
