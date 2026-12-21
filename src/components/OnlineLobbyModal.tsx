import React, { useState } from 'react';
import { Copy, Check, Link2, Shuffle, Users, Plus, LogIn, X, Wifi, WifiOff } from 'lucide-react';
import type { OnlinePlayerMeta, OnlineRoomSnapshot, PlayerId } from '../game/types.ts';
import type { ConnectionState } from '../lib/multiplayer.ts';

interface OnlineLobbyModalProps {
  initialTab?: 'menu' | 'create' | 'join';
  activeSnapshot: OnlineRoomSnapshot | null;
  myRole: PlayerId | null;
  connectionState: ConnectionState;
  loading: boolean;
  error: string | null;
  onCreateRoom: (isPrivate: boolean) => void;
  onJoinRoom: (roomId: string) => void;
  onMatchmake: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

function PlayerSlotRow({
  role,
  label,
  slot,
  isMe,
}: {
  role: PlayerId;
  label: string;
  slot: OnlinePlayerMeta | null;
  isMe: boolean;
}) {
  const dotClass = role === 'red' ? 'bg-[#E1394C]' : 'bg-[#9353E8]';
  const roleTextClass =
    role === 'red'
      ? 'text-[#B91C2E] dark:text-[#F87171]'
      : 'text-[#6D28D9] dark:text-[#C4B5FD]';

  let statusLabel = 'Empty';
  let statusClass = 'text-[#8C7E6C] dark:text-[#8E8172]';
  if (slot) {
    if (slot.connected) {
      statusLabel = 'Connected';
      statusClass = 'text-emerald-600 dark:text-emerald-400';
    } else {
      statusLabel = 'Connecting...';
      statusClass = 'text-amber-600 dark:text-amber-400';
    }
  }

  return (
    <div
      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
        slot
          ? 'bg-[#FBF9F5] dark:bg-[#1E1915] border-[#D8CBB7] dark:border-[#3A2F26]'
          : 'bg-[#F3EDE2]/60 dark:bg-[#16120F] border-dashed border-[#CFC0AA] dark:border-[#342921]'
      }`}
      data-testid={`lobby-slot-${role}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={`w-3 h-3 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
        <div className="min-w-0">
          <div className={`text-[11px] font-semibold uppercase tracking-wider ${roleTextClass}`}>
            {label}
          </div>
          <div className="text-sm font-medium truncate text-[#221A14] dark:text-[#F4EEE4]">
            {slot ? (
              <>
                {slot.name}
                {isMe && (
                  <span className="ml-1.5 text-xs font-normal text-[#8B6B43] dark:text-[#F5D58E]">
                    (You)
                  </span>
                )}
              </>
            ) : (
              <span className="text-[#8C7E6C] dark:text-[#8E8172] font-normal">
                Waiting for opponent...
              </span>
            )}
          </div>
        </div>
      </div>
      <span className={`text-xs font-medium shrink-0 ${statusClass}`}>{statusLabel}</span>
    </div>
  );
}

export function OnlineLobbyModal({
  initialTab = 'menu',
  activeSnapshot,
  myRole,
  connectionState,
  loading,
  error,
  onCreateRoom,
  onJoinRoom,
  onMatchmake,
  onLeaveRoom,
  onClose,
}: OnlineLobbyModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [view, setView] = useState<'menu' | 'join'>(initialTab === 'join' ? 'join' : 'menu');

  const isWaiting = Boolean(
    activeSnapshot && !activeSnapshot.gameState && activeSnapshot.status !== 'abandoned',
  );

  const maxPlayers = activeSnapshot?.maxPlayers ?? 2;
  const playerCount = activeSnapshot?.playerCount ?? 0;
  const connectedCount = activeSnapshot?.connectedCount ?? 0;
  const isFull = activeSnapshot ? activeSnapshot.isFull || playerCount >= maxPlayers : false;

  const shareUrl = activeSnapshot
    ? `${window.location.origin}${window.location.pathname}?room=${activeSnapshot.roomId}`
    : '';

  const copyText = async (text: string, which: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // Clipboard fallback not required in restricted frames
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Online 1 vs 1 multiplayer"
    >
      <div className="anim-fade-up w-full max-w-md rounded-2xl bg-[#FBF9F5] dark:bg-[#1B1714] text-[#221A14] dark:text-[#F4EEE4] border border-[#D8CBB7] dark:border-[#3D3127] shadow-2xl p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E5DCCD] dark:border-[#2E241C]">
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-[#8B6B43] dark:text-[#C8A26A]">
              Online 1 vs 1 · Strictly 2 Players
            </p>
            <h2 className="font-display text-2xl font-bold mt-0.5">
              {isWaiting
                ? isFull
                  ? 'Room Full — Starting'
                  : 'Waiting for Opponent'
                : 'Multiplayer Arena'}
            </h2>
          </div>
          <button
            type="button"
            onClick={isWaiting ? onLeaveRoom : onClose}
            aria-label="Close multiplayer modal"
            className="p-2 rounded-lg text-[#6B5B4C] dark:text-[#A99C8A] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 px-3.5 py-2.5 rounded-lg bg-[#B91C2E]/12 border border-[#B91C2E]/35 text-sm text-[#9B1C28] dark:text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        {isWaiting && activeSnapshot ? (
          <div className="pt-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-[#6B5B4C] dark:text-[#A99C8A]">
              <span className="font-mono-num font-semibold" data-testid="room-player-count">
                {playerCount}/{maxPlayers} Players
                {isFull && (
                  <span
                    className="ml-2 text-[#B91C2E] dark:text-[#F87171] tracking-wide"
                    data-testid="room-full-label"
                  >
                    FULL
                  </span>
                )}
              </span>
              <span className="inline-flex items-center gap-1.5">
                {connectionState === 'connected' ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Live ({connectedCount}/{maxPlayers})</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-500" />
                    <span>{connectionState}</span>
                  </>
                )}
              </span>
            </div>

            {/* Strictly 2 player slots */}
            <div className="space-y-2" aria-label="Room player slots">
              <PlayerSlotRow
                role="red"
                label="Player 1 · Red"
                slot={activeSnapshot.players.red}
                isMe={myRole === 'red'}
              />
              <PlayerSlotRow
                role="purple"
                label="Player 2 · Purple"
                slot={activeSnapshot.players.purple}
                isMe={myRole === 'purple'}
              />
            </div>

            <div className="p-4 rounded-xl bg-[#EFE7D8] dark:bg-[#13100E] border border-[#D8CBB7] dark:border-[#342921] text-center">
              <div className="text-xs uppercase tracking-widest text-[#7A6A58] dark:text-[#A89A89]">
                5-Digit Room Code
              </div>
              <div
                className="font-mono-num text-4xl font-bold tracking-[0.22em] mt-1.5 text-[#221A14] dark:text-[#F5D58E]"
                data-testid="room-code-display"
              >
                {activeSnapshot.roomId}
              </div>
              <p className="text-xs text-[#6B5B4C] dark:text-[#A99C8A] mt-2">
                {isFull
                  ? 'Room is FULL (2/2). The match starts automatically once both players are connected.'
                  : activeSnapshot.isPrivate
                    ? 'Share this code or invite link with one opponent. No third player can join.'
                    : 'Searching for one opponent — friends can also join directly with this code.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => copyText(activeSnapshot.roomId, 'code')}
                className="py-2.5 px-3 rounded-xl border border-[#D8CBB7] dark:border-[#3D3127] hover:bg-black/5 dark:hover:bg-white/5 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                {copiedCode ? 'Copied Code' : 'Copy Code'}
              </button>
              <button
                type="button"
                onClick={() => copyText(shareUrl, 'link')}
                className="py-2.5 px-3 rounded-xl border border-[#D8CBB7] dark:border-[#3D3127] hover:bg-black/5 dark:hover:bg-white/5 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-4 h-4 text-emerald-500" /> : <Link2 className="w-4 h-4" />}
                {copiedLink ? 'Link Copied' : 'Invite Link'}
              </button>
            </div>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="w-full py-2.5 px-4 rounded-xl text-sm font-medium text-[#7A6A58] dark:text-[#A99C8A] hover:text-[#B91C2E] dark:hover:text-[#FCA5A5] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              Cancel Room & Exit
            </button>
          </div>
        ) : view === 'join' ? (
          <form
            className="pt-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (/^[0-9]{5}$/.test(joinCode.trim())) {
                onJoinRoom(joinCode.trim());
              }
            }}
          >
            <div>
              <label
                htmlFor="room-code-input"
                className="block text-sm font-medium mb-2 text-[#42362B] dark:text-[#E2D7C6]"
              >
                Enter 5-Digit Room ID
              </label>
              <input
                id="room-code-input"
                type="text"
                inputMode="numeric"
                maxLength={5}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                placeholder="12345"
                autoFocus
                className="w-full px-4 py-3.5 rounded-xl bg-[#EFE7D8] dark:bg-[#13100E] border border-[#CFC0AA] dark:border-[#3D3127] font-mono-num text-2xl text-center tracking-[0.25em] focus:outline-none focus:border-[#C8A26A]"
              />
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setView('menu')}
                className="px-4 py-3 rounded-xl border border-[#D8CBB7] dark:border-[#3D3127] text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading || joinCode.trim().length !== 5}
                className="flex-1 py-3 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                {loading ? 'Joining...' : 'Join Room'}
              </button>
            </div>
          </form>
        ) : (
          <div className="pt-5 space-y-3">
            <p className="text-sm text-[#5C4E41] dark:text-[#BEB2A1] pb-1">
              Each room supports exactly 2 players (Red vs Purple). Disconnected players can reconnect to their original slot.
            </p>
            <button
              type="button"
              onClick={() => onCreateRoom(true)}
              disabled={loading}
              className="w-full p-4 rounded-xl bg-[#B91C2E] hover:bg-[#9E1626] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-3">
                <Plus className="w-5 h-5" />
                <span className="text-left">
                  <span className="block">Create Private Room</span>
                  <span className="block text-xs font-normal text-white/80">
                    Generates a 5-digit code & shareable invite link
                  </span>
                </span>
              </span>
              <Users className="w-4 h-4 opacity-80" />
            </button>

            <button
              type="button"
              onClick={() => setView('join')}
              disabled={loading}
              className="w-full p-4 rounded-xl border border-[#D8CBB7] dark:border-[#3D3127] hover:border-[#C8A26A] hover:bg-[#C8A26A]/10 text-left transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-3">
                <LogIn className="w-5 h-5 text-[#6D28D9] dark:text-[#B57BFF]" />
                <span>
                  <span className="block font-semibold text-sm">Join Room by ID</span>
                  <span className="block text-xs text-[#6B5B4C] dark:text-[#A99C8A]">
                    Enter a friend&apos;s 5-digit room code
                  </span>
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={onMatchmake}
              disabled={loading}
              className="w-full p-4 rounded-xl border border-[#D8CBB7] dark:border-[#3D3127] hover:border-[#C8A26A] hover:bg-[#C8A26A]/10 text-left transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-3">
                <Shuffle className="w-5 h-5 text-[#C8A26A]" />
                <span>
                  <span className="block font-semibold text-sm">Random Matchmaking</span>
                  <span className="block text-xs text-[#6B5B4C] dark:text-[#A99C8A]">
                    Pair automatically with the next open player
                  </span>
                </span>
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
