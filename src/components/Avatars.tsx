import React from 'react';
import type { PieceStyleId, PlayerId } from '../game/types.ts';

export const AVATAR_OPTIONS = [
  { id: 'crown', label: 'Crown' },
  { id: 'shield', label: 'Shield' },
  { id: 'flame', label: 'Flame' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'lotus', label: 'Lotus' },
  { id: 'star', label: 'Star' },
  { id: 'compass', label: 'Compass' },
  { id: 'tower', label: 'Tower' },
] as const;

export function AvatarIcon({
  id,
  className = 'w-5 h-5',
}: {
  id: string;
  className?: string;
}) {
  switch (id) {
    case 'crown':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3 17l2-9 4.5 4L12 5l2.5 7L19 8l2 9H3z" fill="currentColor" opacity="0.92" />
          <rect x="3" y="18.5" width="18" height="2" rx="1" fill="currentColor" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 2.5L4.5 5.8v5.8c0 4.8 3.2 9.1 7.5 10.4 4.3-1.3 7.5-5.6 7.5-10.4V5.8L12 2.5z" fill="currentColor" opacity="0.92" />
          <path d="M12 6.5v11" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'flame':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12.5 2.5c1 3.8-1.5 5.2-1.5 7.7 0 1.4 1 2.4 2.3 2.4 1.2 0 2-1.2 2.2-2.6 2.2 2 3 4.5 3 6.6A6.5 6.5 0 0 1 12 22a6.5 6.5 0 0 1-6.5-6.4c0-3.4 2.4-5.7 3.8-8.1 1-1.7 1.8-3.4 3.2-5z" fill="currentColor" opacity="0.92" />
        </svg>
      );
    case 'diamond':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 3l8 9-8 9-8-9 8-9z" fill="currentColor" opacity="0.92" />
          <path d="M12 6.5l4.8 5.5L12 17.5 7.2 12 12 6.5z" fill="rgba(255,255,255,0.22)" />
        </svg>
      );
    case 'lotus':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 4c2.4 3.3 3.2 6.8 0 11-3.2-4.2-2.4-7.7 0-11z" fill="currentColor" />
          <path d="M6.2 9.2c3.2 0.8 5.2 3.1 5.8 6.8-3.4-0.3-5.6-2.5-5.8-6.8z" fill="currentColor" opacity="0.82" />
          <path d="M17.8 9.2c-3.2 0.8-5.2 3.1-5.8 6.8 3.4-0.3 5.6-2.5 5.8-6.8z" fill="currentColor" opacity="0.82" />
          <rect x="6" y="18" width="12" height="1.8" rx="0.9" fill="currentColor" opacity="0.7" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 2.8l2.7 5.8 6.3.7-4.7 4.4 1.2 6.3L12 17l-5.5 3 1.2-6.3L3 9.3l6.3-.7L12 2.8z" fill="currentColor" opacity="0.92" />
        </svg>
      );
    case 'compass':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.9" />
          <path d="M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3 5.3-2.3z" fill="currentColor" />
        </svg>
      );
    case 'tower':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6 4h3v3h2V4h2v3h2V4h3v5l-2 2v7l2 2H6l2-2v-7L6 9V4z" fill="currentColor" opacity="0.92" />
        </svg>
      );
  }
}

export function PieceSvg({
  player,
  style,
  cx,
  cy,
  radius = 22,
  selected = false,
  removable = false,
  isLastMove = false,
  className = '',
}: {
  player: PlayerId;
  style: PieceStyleId;
  cx: number;
  cy: number;
  radius?: number;
  selected?: boolean;
  removable?: boolean;
  isLastMove?: boolean;
  className?: string;
}) {
  const isRed = player === 'red';
  const baseFill = isRed ? '#B91C2E' : '#6D28D9';
  const topFill = isRed ? '#E1394C' : '#9353E8';
  const rimStroke = isRed ? '#6A0E19' : '#3B117A';
  const sheen = isRed ? 'rgba(255, 224, 220, 0.55)' : 'rgba(238, 222, 255, 0.55)';
  const accentRing = isRed ? '#F7C6B9' : '#DEC8FF';

  return (
    <g
      className={className}
      style={{
        transform: selected ? 'translateY(-3px) scale(1.07)' : 'translateY(0) scale(1)',
        transformBox: 'fill-box',
        transformOrigin: 'center',
        transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Grounded contact shadow */}
      <ellipse
        cx={cx}
        cy={cy + (selected ? 8 : 4.5)}
        rx={radius * (selected ? 0.96 : 0.98)}
        ry={radius * (selected ? 0.8 : 0.86)}
        fill="rgba(0,0,0,0.44)"
      />

      {/* Capture / removable target ring (unrestricted capture visual cue) */}
      {removable && (
        <>
          <circle
            cx={cx}
            cy={cy}
            r={radius + 8}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="2.4"
            strokeDasharray="6 4"
            className="anim-pulse-ring"
          />
          <circle
            cx={cx}
            cy={cy}
            r={radius + 5.5}
            fill="rgba(245,158,11,0.14)"
            stroke="#FBBF24"
            strokeWidth="1.8"
          />
        </>
      )}

      {/* Selected piece outer halo */}
      {selected && (
        <circle
          cx={cx}
          cy={cy}
          r={radius + 7}
          fill="rgba(245,213,142,0.22)"
          stroke="#F5D58E"
          strokeWidth="2.6"
        />
      )}

      {/* Last move indicator ring */}
      {isLastMove && !selected && !removable && (
        <circle
          cx={cx}
          cy={cy}
          r={radius + 4.5}
          fill="none"
          stroke="rgba(245,213,142,0.68)"
          strokeWidth="1.8"
        />
      )}

      {style === 'monolith' ? (
        <g>
          <polygon
            points={`${cx},${cy - radius} ${cx + radius * 0.92},${cy - radius * 0.35} ${cx + radius * 0.62},${cy + radius * 0.85} ${cx - radius * 0.62},${cy + radius * 0.85} ${cx - radius * 0.92},${cy - radius * 0.35}`}
            fill={baseFill}
            stroke={rimStroke}
            strokeWidth="2.5"
          />
          <polygon
            points={`${cx},${cy - radius * 0.72} ${cx + radius * 0.66},${cy - radius * 0.24} ${cx + radius * 0.44},${cy + radius * 0.56} ${cx - radius * 0.44},${cy + radius * 0.56} ${cx - radius * 0.66},${cy - radius * 0.24}`}
            fill={topFill}
          />
          <circle cx={cx} cy={cy - 1} r={radius * 0.22} fill={sheen} />
        </g>
      ) : style === 'gem' ? (
        <g>
          <circle cx={cx} cy={cy} r={radius} fill={baseFill} stroke={rimStroke} strokeWidth="2.6" />
          <polygon
            points={`${cx},${cy - radius * 0.78} ${cx + radius * 0.78},${cy} ${cx},${cy + radius * 0.78} ${cx - radius * 0.78},${cy}`}
            fill={topFill}
            stroke={accentRing}
            strokeWidth="1.4"
            opacity="0.92"
          />
          <polygon
            points={`${cx},${cy - radius * 0.58} ${cx + radius * 0.32},${cy - radius * 0.14} ${cx},${cy + radius * 0.1} ${cx - radius * 0.32},${cy - radius * 0.14}`}
            fill={sheen}
          />
        </g>
      ) : style === 'ringed' ? (
        <g>
          <circle cx={cx} cy={cy} r={radius} fill={baseFill} stroke={rimStroke} strokeWidth="2.5" />
          <circle cx={cx} cy={cy - 0.5} r={radius * 0.8} fill={topFill} stroke={accentRing} strokeWidth="2.2" />
          <circle cx={cx} cy={cy - 0.5} r={radius * 0.42} fill={baseFill} stroke={accentRing} strokeWidth="1.3" opacity="0.9" />
          <circle cx={cx - radius * 0.22} cy={cy - radius * 0.26} r={radius * 0.16} fill={sheen} />
        </g>
      ) : (
        /* Default: carved 'lacquer' piece */
        <g>
          <circle cx={cx} cy={cy} r={radius} fill={baseFill} stroke={rimStroke} strokeWidth="2.4" />
          <circle cx={cx} cy={cy - 1.2} r={radius * 0.82} fill={topFill} />
          <circle
            cx={cx}
            cy={cy - 1}
            r={radius * 0.62}
            fill="none"
            stroke={accentRing}
            strokeWidth="1.3"
            opacity="0.58"
          />
          <circle
            cx={cx}
            cy={cy - 1}
            r={radius * 0.34}
            fill={baseFill}
            opacity="0.5"
          />
          <path
            d={`M ${cx - radius * 0.48} ${cy - radius * 0.34} A ${radius * 0.58} ${radius * 0.48} 0 0 1 ${cx + radius * 0.34} ${cy - radius * 0.5}`}
            fill="none"
            stroke={sheen}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Subtle player initial mark on removable highlight for non-hue-only clarity */}
      <text
        x={cx}
        y={cy + 3.5}
        textAnchor="middle"
        fontSize="10"
        fontWeight="700"
        fill="rgba(255,255,255,0.82)"
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        {removable ? '×' : isRed ? '' : ''}
      </text>
    </g>
  );
}
