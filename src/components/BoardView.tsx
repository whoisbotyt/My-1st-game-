import React, { useMemo } from 'react';
import {
  BOARD_EDGES,
  BOARD_NODE_MAP,
  BOARD_NODES,
  BOARD_SIZE,
  describeNode,
} from '../game/board.ts';
import { getLegalMovesForPiece } from '../game/engine.ts';
import type {
  BoardThemeId,
  GameState,
  PieceStyleId,
  PlayerId,
} from '../game/types.ts';
import { PieceSvg } from './Avatars.tsx';

interface BoardPalette {
  frameOuter: string;
  frameInner: string;
  surfaceBg: string;
  surfaceOverlay?: string;
  lineColor: string;
  lineShadow: string;
  nodeEmptyFill: string;
  nodeEmptyStroke: string;
  labelColor: string;
  useWalnutTex?: boolean;
}

const BOARD_PALETTES: Record<BoardThemeId, BoardPalette> = {
  walnut: {
    frameOuter: '#2A1D14',
    frameInner: '#B7925E',
    surfaceBg: '#463020',
    surfaceOverlay: 'rgba(20, 12, 6, 0.24)',
    lineColor: '#DFBF87',
    lineShadow: 'rgba(18, 10, 4, 0.6)',
    nodeEmptyFill: '#2E1F15',
    nodeEmptyStroke: '#DFBF87',
    labelColor: 'rgba(240, 218, 178, 0.65)',
    useWalnutTex: true,
  },
  slate: {
    frameOuter: '#141920',
    frameInner: '#7B8CA1',
    surfaceBg: '#1F2933',
    surfaceOverlay: 'rgba(10, 15, 22, 0.22)',
    lineColor: '#A9BACD',
    lineShadow: 'rgba(0, 0, 0, 0.5)',
    nodeEmptyFill: '#171E26',
    nodeEmptyStroke: '#A9BACD',
    labelColor: 'rgba(195, 210, 228, 0.62)',
  },
  ivory: {
    frameOuter: '#5D4632',
    frameInner: '#A88961',
    surfaceBg: '#EFE7D8',
    surfaceOverlay: 'rgba(120, 95, 62, 0.04)',
    lineColor: '#4E3928',
    lineShadow: 'rgba(255, 252, 246, 0.55)',
    nodeEmptyFill: '#DED2BD',
    nodeEmptyStroke: '#4E3928',
    labelColor: 'rgba(78, 57, 40, 0.68)',
  },
  felt: {
    frameOuter: '#2D1D14',
    frameInner: '#C5A267',
    surfaceBg: '#144B37',
    surfaceOverlay: 'rgba(0, 0, 0, 0.14)',
    lineColor: '#E1C894',
    lineShadow: 'rgba(8, 32, 23, 0.55)',
    nodeEmptyFill: '#0D3627',
    nodeEmptyStroke: '#E1C894',
    labelColor: 'rgba(225, 200, 148, 0.68)',
  },
};

export interface BoardViewProps {
  state: GameState;
  selectedNodeId: string | null;
  interactivePlayer: PlayerId | null; // null = view-only (e.g. opponent turn online)
  boardTheme: BoardThemeId;
  pieceStyle: PieceStyleId;
  showNodeLabels: boolean;
  onNodeClick: (nodeId: string) => void;
  compactPreview?: boolean;
}

export function BoardView({
  state,
  selectedNodeId,
  interactivePlayer,
  boardTheme,
  pieceStyle,
  showNodeLabels,
  onNodeClick,
  compactPreview = false,
}: BoardViewProps) {
  const palette = BOARD_PALETTES[boardTheme];

  const validDestinations = useMemo(() => {
    if (
      state.phase !== 'movement' ||
      !selectedNodeId ||
      !interactivePlayer ||
      state.currentTurn !== interactivePlayer ||
      state.board[selectedNodeId] !== interactivePlayer
    ) {
      return new Set<string>();
    }
    return new Set(getLegalMovesForPiece(state.board, selectedNodeId));
  }, [state.board, state.currentTurn, state.phase, selectedNodeId, interactivePlayer]);

  const isRemovalPhase =
    (state.phase === 'initial_removal' || state.phase === 'movement_removal') &&
    Boolean(interactivePlayer) &&
    state.currentTurn === interactivePlayer;

  const isPlacementPhase =
    state.phase === 'placement' &&
    Boolean(interactivePlayer) &&
    state.currentTurn === interactivePlayer;

  const isMovementTurn =
    state.phase === 'movement' &&
    Boolean(interactivePlayer) &&
    state.currentTurn === interactivePlayer;

  const opponentOfInteractive: PlayerId | null = interactivePlayer
    ? interactivePlayer === 'red'
      ? 'purple'
      : 'red'
    : null;

  return (
    <div
      className={`relative w-full aspect-square select-none ${
        compactPreview ? 'pointer-events-none' : ''
      }`}
      data-testid="game-board"
    >
      <svg
        viewBox={`0 0 ${BOARD_SIZE} ${BOARD_SIZE}`}
        className="w-full h-full block drop-shadow-[0_24px_48px_rgba(0,0,0,0.52)]"
        role="group"
        aria-label="12 Guti 24-intersection strategic game board"
      >
        <defs>
          {palette.useWalnutTex && (
            <pattern
              id="guti-walnut-tex"
              patternUnits="userSpaceOnUse"
              width={BOARD_SIZE}
              height={BOARD_SIZE}
            >
              <image
                href="/src/assets/images/board_surface_walnut_1797722127457.jpg"
                x="0"
                y="0"
                width={BOARD_SIZE}
                height={BOARD_SIZE}
                preserveAspectRatio="xMidYMid slice"
              />
            </pattern>
          )}
          <radialGradient id="guti-board-vignette" cx="50%" cy="46%" r="64%">
            <stop offset="0%" stopColor="rgba(255,244,224,0.06)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.28)" />
          </radialGradient>
        </defs>

        {/* Outer bevelled board frame */}
        <rect
          x="10"
          y="10"
          width={BOARD_SIZE - 20}
          height={BOARD_SIZE - 20}
          rx="20"
          fill={palette.frameOuter}
        />
        {/* Brass/metal inlay border */}
        <rect
          x="22"
          y="22"
          width={BOARD_SIZE - 44}
          height={BOARD_SIZE - 44}
          rx="14"
          fill="none"
          stroke={palette.frameInner}
          strokeWidth="2.2"
          opacity="0.72"
        />
        {/* Playable board slab */}
        <rect
          x="30"
          y="30"
          width={BOARD_SIZE - 60}
          height={BOARD_SIZE - 60}
          rx="10"
          fill={palette.useWalnutTex ? 'url(#guti-walnut-tex)' : palette.surfaceBg}
        />
        {palette.surfaceOverlay && (
          <rect
            x="30"
            y="30"
            width={BOARD_SIZE - 60}
            height={BOARD_SIZE - 60}
            rx="10"
            fill={palette.surfaceOverlay}
          />
        )}
        <rect
          x="30"
          y="30"
          width={BOARD_SIZE - 60}
          height={BOARD_SIZE - 60}
          rx="10"
          fill="url(#guti-board-vignette)"
        />

        {/* Recessed shadow under connecting lines */}
        <g stroke={palette.lineShadow} strokeWidth="6.5" strokeLinecap="round">
          {BOARD_EDGES.map((edge) => {
            const a = BOARD_NODE_MAP[edge.from];
            const b = BOARD_NODE_MAP[edge.to];
            return <line key={`s_${edge.id}`} x1={a.x} y1={a.y + 1.5} x2={b.x} y2={b.y + 1.5} />;
          })}
        </g>

        {/* Crisp straight connecting lines (3 concentric squares + 4 orthogonal + 4 corner diagonals) */}
        <g stroke={palette.lineColor} strokeWidth="3.6" strokeLinecap="round">
          {BOARD_EDGES.map((edge) => {
            const a = BOARD_NODE_MAP[edge.from];
            const b = BOARD_NODE_MAP[edge.to];
            return (
              <line
                key={edge.id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                opacity={edge.kind === 'radial-diagonal' ? 0.92 : 0.96}
              />
            );
          })}
        </g>

        {/* Subtle ornamental center diamond inside the inner square (non-playable focal eye) */}
        <g opacity="0.28" style={{ pointerEvents: 'none' }}>
          <polygon
            points="350,322 378,350 350,378 322,350"
            fill="none"
            stroke={palette.lineColor}
            strokeWidth="1.6"
          />
          <circle cx="350" cy="350" r="4" fill={palette.lineColor} />
        </g>

        {/* Highlighted completed lines (glowing brass/red/purple lines) */}
        <g style={{ pointerEvents: 'none' }}>
          {state.highlightedLines.map((line) => {
            const start = BOARD_NODE_MAP[line.nodes[0]];
            const end = BOARD_NODE_MAP[line.nodes[2]];
            const color = line.player === 'red' ? '#FF5A6E' : '#B57BFF';
            return (
              <g key={`hl_${line.id}_${line.player}`} className="anim-line-glow">
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke={color}
                  strokeWidth="14"
                  strokeLinecap="round"
                  opacity="0.28"
                />
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke={color}
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  opacity="0.96"
                />
              </g>
            );
          })}
        </g>

        {/* Last move directional line hint */}
        {state.lastMovedFrom && state.lastMovedTo && (
          <line
            x1={BOARD_NODE_MAP[state.lastMovedFrom].x}
            y1={BOARD_NODE_MAP[state.lastMovedFrom].y}
            x2={BOARD_NODE_MAP[state.lastMovedTo].x}
            y2={BOARD_NODE_MAP[state.lastMovedTo].y}
            stroke="#F5D58E"
            strokeWidth="4.5"
            strokeDasharray="6 6"
            strokeLinecap="round"
            opacity="0.72"
            style={{ pointerEvents: 'none' }}
          />
        )}

        {/* All 24 playable intersection nodes */}
        {BOARD_NODES.map((node) => {
          const occupant = state.board[node.id];
          const isSelected = selectedNodeId === node.id;
          const isValidDest = validDestinations.has(node.id);
          const isRemovable =
            isRemovalPhase && occupant !== null && occupant === opponentOfInteractive;
          const isPlaceable = isPlacementPhase && occupant === null;
          const isSelectableOwn =
            isMovementTurn && occupant !== null && occupant === interactivePlayer;
          const isInteractive = isPlaceable || isRemovable || isSelectableOwn || isValidDest;
          const isLastMovedTo = state.lastMovedTo === node.id;
          const isJustPlaced = state.lastPlacedNode === node.id;

          let actionHint = 'No action';
          if (isPlaceable) actionHint = 'Place piece';
          else if (isRemovable) actionHint = 'Remove opponent piece';
          else if (isValidDest) actionHint = `Move ${selectedNodeId} here`;
          else if (isSelectableOwn) actionHint = isSelected ? 'Selected piece' : 'Select piece to move';

          const occLabel =
            occupant === 'red' ? 'Red piece' : occupant === 'purple' ? 'Purple piece' : 'Empty';

          return (
            <g
              key={node.id}
              role={compactPreview ? undefined : 'button'}
              tabIndex={compactPreview || !isInteractive ? -1 : 0}
              aria-label={`${describeNode(node.id)} ${node.id} — ${occLabel} — ${actionHint}`}
              aria-disabled={!isInteractive}
              data-node-id={node.id}
              data-occupant={occupant || 'empty'}
              onClick={() => {
                if (!compactPreview) onNodeClick(node.id);
              }}
              onKeyDown={(e) => {
                if (compactPreview) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNodeClick(node.id);
                }
              }}
              className={
                compactPreview
                  ? ''
                  : isInteractive
                    ? 'cursor-pointer focus:outline-none group'
                    : 'cursor-default focus:outline-none'
              }
            >
              {/* Invisible generous hit target (>= 44px touch equivalent) */}
              <circle cx={node.x} cy={node.y} r="32" fill="transparent" />

              {/* Base intersection socket */}
              <circle
                cx={node.x}
                cy={node.y}
                r={node.kind === 'corner' ? 11.5 : 10}
                fill={palette.nodeEmptyFill}
                stroke={palette.nodeEmptyStroke}
                strokeWidth="2.4"
              />

              {/* Subtle hover ring for placement */}
              {isPlaceable && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="19"
                  fill="rgba(245, 213, 142, 0.08)"
                  stroke={interactivePlayer === 'red' ? '#E1394C' : '#9353E8'}
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  opacity="0.5"
                  className="transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                />
              )}

              {/* Valid movement destination highlight */}
              {isValidDest && (
                <>
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="18"
                    fill="rgba(16, 185, 129, 0.22)"
                    stroke="#34D399"
                    strokeWidth="2.8"
                  />
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="23"
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="1.6"
                    className="anim-pulse-ring"
                  />
                  <circle cx={node.x} cy={node.y} r="5.5" fill="#6EE7B7" />
                </>
              )}

              {/* Rendered playing piece */}
              {occupant && (
                <g className={isJustPlaced ? 'anim-place' : undefined}>
                  <PieceSvg
                    player={occupant}
                    style={pieceStyle}
                    cx={node.x}
                    cy={node.y}
                    radius={22}
                    selected={isSelected}
                    removable={isRemovable}
                    isLastMove={isLastMovedTo}
                  />
                </g>
              )}

              {/* Subtle node coordinate label offset clear of connecting lines */}
              {showNodeLabels && !compactPreview && (() => {
                let lx = node.x;
                let ly = node.y + (node.gridY === 0 ? -28 : 37);
                if (node.gridY > 0 && node.gridY < 6) {
                  if (node.positionIndex === 7 || node.positionIndex === 0 || node.positionIndex === 6) {
                    lx = node.x - 24;
                    ly = node.y + 4;
                  } else if (node.positionIndex === 3 || node.positionIndex === 2 || node.positionIndex === 4) {
                    lx = node.x + 24;
                    ly = node.y + 4;
                  } else if (node.positionIndex === 1) {
                    lx = node.x + 22;
                    ly = node.y - 16;
                  } else if (node.positionIndex === 5) {
                    lx = node.x + 22;
                    ly = node.y + 22;
                  }
                }
                return (
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                    fill={palette.labelColor}
                    stroke={palette.surfaceBg}
                    strokeWidth="3.5"
                    strokeLinejoin="round"
                    style={{
                      pointerEvents: 'none',
                      userSelect: 'none',
                      paintOrder: 'stroke fill',
                    }}
                  >
                    {node.id}
                  </text>
                );
              })()}
            </g>
          );
        })}

        {/* Capturing dissolve ghost animation */}
        {state.lastRemovedNode && (
          <g
            key={`rem_${state.lastRemovedNode.seq}`}
            className="anim-capture"
            style={{ pointerEvents: 'none' }}
          >
            <PieceSvg
              player={state.lastRemovedNode.player}
              style={pieceStyle}
              cx={BOARD_NODE_MAP[state.lastRemovedNode.nodeId].x}
              cy={BOARD_NODE_MAP[state.lastRemovedNode.nodeId].y}
              radius={22}
            />
          </g>
        )}
      </svg>
    </div>
  );
}
