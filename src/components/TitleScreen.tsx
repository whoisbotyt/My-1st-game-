import React, { useEffect } from 'react';
import { Play, Globe, Plus, LogIn, User, History, Settings, BookOpen } from 'lucide-react';
import { createInitialGameState } from '../game/engine.ts';
import type { GameSettings } from '../game/types.ts';
import { BoardView } from './BoardView.tsx';

// Curated mid-game preview position rendered calmly beside the title lockup
function buildPreviewState() {
  const s = createInitialGameState('offline', 'preview', 0);
  s.phase = 'movement';
  const reds = ['O0', 'O1', 'O2', 'M0', 'M2', 'I5', 'I6', 'O7', 'M3'];
  const purples = ['O4', 'O5', 'O6', 'M6', 'M4', 'I1', 'I2', 'O3', 'M7'];
  for (const id of reds) s.board[id] = 'red';
  for (const id of purples) s.board[id] = 'purple';
  s.highlightedLines = [
    { id: 'O0-O1-O2', player: 'red', nodes: ['O0', 'O1', 'O2'] },
    { id: 'O6-O5-O4', player: 'purple', nodes: ['O6', 'O5', 'O4'] },
  ];
  return s;
}

const PREVIEW_STATE = buildPreviewState();

interface TitleScreenProps {
  settings: GameSettings;
  onPlayOffline: () => void;
  onOpenOnline: (tab: 'menu' | 'create' | 'join') => void;
  onOpenProfile: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenRules: () => void;
}

export function TitleScreen({
  settings,
  onPlayOffline,
  onOpenOnline,
  onOpenProfile,
  onOpenHistory,
  onOpenSettings,
  onOpenRules,
}: TitleScreenProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPlayOffline();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onPlayOffline]);

  return (
    <div className="relative min-h-screen w-full overflow-hidden flex flex-col justify-between bg-[#120F0D] text-[#F5EFE6]">
      {/* Generated luxury dark walnut & brass tabletop backdrop */}
      <img
        src="/src/assets/images/arena_table_bg_1797722126397.jpg"
        alt=""
        referrerPolicy="no-referrer"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
      />
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#0F0C0A]/92 via-[#120F0D]/72 to-[#0F0C0A]/55 pointer-events-none"
        aria-hidden="true"
      />

      {/* Main split showcase */}
      <main className="relative z-10 flex-1 w-full max-w-[1280px] mx-auto px-6 sm:px-10 py-10 flex flex-col lg:flex-row items-center justify-center gap-10 lg:gap-16">
        {/* Left negative-space lockup & menu CTAs */}
        <section className="w-full lg:w-[46%] flex flex-col items-start">
          {/* Bespoke inline SVG title crest lockup */}
          <div className="mb-6">
            <svg
              viewBox="0 0 380 112"
              className="w-[290px] sm:w-[360px] h-auto"
              role="img"
              aria-label="12 Guti Arena"
            >
              {/* Concentric square emblem mark */}
              <g transform="translate(0, 12)">
                <rect x="4" y="4" width="68" height="68" rx="4" fill="none" stroke="#C8A26A" strokeWidth="2.5" />
                <rect x="17" y="17" width="42" height="42" rx="2" fill="none" stroke="#C8A26A" strokeWidth="1.8" opacity="0.82" />
                <rect x="29" y="29" width="18" height="18" rx="1" fill="none" stroke="#C8A26A" strokeWidth="1.5" opacity="0.65" />
                <line x1="4" y1="4" x2="29" y2="29" stroke="#C8A26A" strokeWidth="1.6" opacity="0.7" />
                <line x1="72" y1="4" x2="47" y2="29" stroke="#C8A26A" strokeWidth="1.6" opacity="0.7" />
                <line x1="4" y1="72" x2="29" y2="47" stroke="#C8A26A" strokeWidth="1.6" opacity="0.7" />
                <line x1="72" y1="72" x2="47" y2="47" stroke="#C8A26A" strokeWidth="1.6" opacity="0.7" />
                <circle cx="4" cy="4" r="4" fill="#E1394C" />
                <circle cx="72" cy="72" r="4" fill="#9353E8" />
                <circle cx="38" cy="38" r="3" fill="#F5D58E" />
              </g>
              <text
                x="96"
                y="54"
                fill="#F5EFE6"
                fontFamily="Cinzel, Georgia, serif"
                fontSize="44"
                fontWeight="700"
                letterSpacing="3"
              >
                12 GUTI
              </text>
              <text
                x="99"
                y="82"
                fill="#D4B07A"
                fontFamily="Cinzel, Georgia, serif"
                fontSize="20"
                fontWeight="600"
                letterSpacing="9.5"
              >
                ARENA
              </text>
            </svg>
          </div>

          <p className="text-sm sm:text-base text-[#D3C7B8] max-w-md leading-relaxed mb-8">
            Three concentric squares. Twenty-four intersections. Form lines of three, capture any opponent piece anywhere, and hold more than two pieces to claim the board.
          </p>

          {/* Primary CTAs */}
          <div className="w-full max-w-sm space-y-3">
            <button
              type="button"
              data-start="true"
              onClick={onPlayOffline}
              className="w-full py-3.5 px-6 rounded-xl bg-[#B91C2E] hover:bg-[#9E1626] text-white font-semibold text-sm tracking-wide transition-colors cursor-pointer flex items-center justify-center gap-2.5 shadow-lg whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Offline (2 Players)
            </button>

            <button
              type="button"
              onClick={() => onOpenOnline('menu')}
              className="w-full py-3.5 px-6 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white font-semibold text-sm tracking-wide transition-colors cursor-pointer flex items-center justify-center gap-2.5 shadow-lg whitespace-nowrap"
            >
              <Globe className="w-4 h-4" />
              Play Online (1 vs 1)
            </button>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onOpenOnline('create')}
                className="py-2.5 px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-[#C8A26A]/35 text-[#F5EFE6] text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#F5D58E]" />
                Create Room
              </button>
              <button
                type="button"
                onClick={() => onOpenOnline('join')}
                className="py-2.5 px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-[#C8A26A]/35 text-[#F5EFE6] text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-[#F5D58E]" />
                Join Room
              </button>
            </div>
          </div>

          {/* Flat utility links */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-8 text-xs font-medium text-[#C8BAA6]">
            <button
              type="button"
              onClick={onOpenProfile}
              className="inline-flex items-center gap-1.5 hover:text-[#F5D58E] transition-colors cursor-pointer whitespace-nowrap"
            >
              <User className="w-3.5 h-3.5" /> Profile
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1.5 hover:text-[#F5D58E] transition-colors cursor-pointer whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" /> Match History
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 hover:text-[#F5D58E] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" /> Settings
            </button>
            <button
              type="button"
              onClick={onOpenRules}
              className="inline-flex items-center gap-1.5 hover:text-[#F5D58E] transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" /> Rules
            </button>
          </div>
        </section>

        {/* Right centerpiece: live 24-node board preview */}
        <section className="w-full max-w-[380px] sm:max-w-[440px] lg:max-w-[500px] lg:w-[50%] flex items-center justify-center">
          <BoardView
            state={PREVIEW_STATE}
            selectedNodeId={null}
            interactivePlayer={null}
            boardTheme={settings.boardTheme}
            pieceStyle={settings.pieceStyle}
            showNodeLabels={false}
            onNodeClick={() => {}}
            compactPreview
          />
        </section>
      </main>

      {/* Single flat bottom control-hint line */}
      <footer className="relative z-10 w-full py-4 px-6 text-center text-xs text-[#B8A996] tracking-wide">
        Click Intersection to Place / Move · Any Opponent Piece May Be Captured · Press Enter to Start Offline
      </footer>
    </div>
  );
}
