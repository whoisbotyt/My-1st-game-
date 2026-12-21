import React from 'react';
import {
  X,
  Trophy,
  RotateCcw,
  Home,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  LogOut,
  LogIn,
  History,
} from 'lucide-react';
import type {
  AnimationSpeed,
  BoardThemeId,
  GameSettings,
  GameState,
  MatchHistoryRecord,
  OnlineRoomSnapshot,
  PieceStyleId,
  PlayerId,
} from '../game/types.ts';
import { AVATAR_OPTIONS, AvatarIcon } from './Avatars.tsx';

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function VictoryModal({
  state,
  redName,
  purpleName,
  onlineSnapshot,
  myRole,
  onPlayAgain,
  onReturnHome,
}: {
  state: GameState;
  redName: string;
  purpleName: string;
  onlineSnapshot: OnlineRoomSnapshot | null;
  myRole: PlayerId | null;
  onPlayAgain: () => void;
  onReturnHome: () => void;
}) {
  const winnerName =
    state.winner === 'red' ? redName : state.winner === 'purple' ? purpleName : 'Draw';
  const loserName =
    state.loser === 'red' ? redName : state.loser === 'purple' ? purpleName : '—';
  const durationSec =
    state.startedAt && state.endedAt
      ? Math.max(1, Math.round((state.endedAt - state.startedAt) / 1000))
      : 0;

  const isOnline = Boolean(onlineSnapshot);
  const iWantRematch = myRole && onlineSnapshot?.players[myRole]?.wantsRematch;
  const oppRole: PlayerId | null = myRole ? (myRole === 'red' ? 'purple' : 'red') : null;
  const oppWantsRematch = oppRole && onlineSnapshot?.players[oppRole]?.wantsRematch;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/68"
      role="dialog"
      aria-modal="true"
      aria-label="Match result"
    >
      <div className="anim-fade-up w-full max-w-lg rounded-2xl bg-[#FBF9F5] dark:bg-[#1B1714] text-[#221A14] dark:text-[#F4EEE4] border border-[#C8A26A]/55 shadow-2xl p-6 sm:p-7">
        <div className="text-center pb-5 border-b border-[#E5DCCD] dark:border-[#2E241C]">
          <div
            className={`w-14 h-14 mx-auto rounded-full flex items-center justify-center border-2 ${
              state.winner === 'red'
                ? 'bg-[#B91C2E] border-[#F5D58E] text-[#F5D58E]'
                : state.winner === 'purple'
                  ? 'bg-[#6D28D9] border-[#F5D58E] text-[#F5D58E]'
                  : 'bg-[#8B6B43] border-[#F5D58E] text-white'
            }`}
          >
            <Trophy className="w-7 h-7" />
          </div>
          <p className="text-xs font-medium tracking-widest uppercase text-[#8B6B43] dark:text-[#C8A26A] mt-3">
            {state.endReason === 'resignation'
              ? 'Victory by Resignation'
              : state.endReason === 'abandoned'
                ? 'Opponent Disconnected'
                : state.endReason === 'draw'
                  ? 'Match Drawn'
                  : 'Match Complete'}
          </p>
          <h2 className="font-display text-3xl font-bold mt-1">
            {state.winner ? `${winnerName} Wins` : 'Stalemate Draw'}
          </h2>
          {state.winner && (
            <p className="text-sm text-[#6B5B4C] dark:text-[#A99C8A] mt-1">
              Defeated {loserName} · Duration <span className="font-mono-num">{formatDuration(durationSec)}</span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 my-5">
          <div className="p-4 rounded-xl bg-[#EFE7D8] dark:bg-[#13100E] border border-[#D8CBB7] dark:border-[#342921]">
            <div className="text-xs font-semibold text-[#B91C2E] dark:text-[#F87171] truncate">{redName}</div>
            <div className="mt-2.5 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#6B5B4C] dark:text-[#A99C8A]">Remaining</span>
                <span className="font-mono-num font-bold">{state.stats.red.remaining}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B5B4C] dark:text-[#A99C8A]">Points</span>
                <span className="font-mono-num font-bold">{state.stats.red.points}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B5B4C] dark:text-[#A99C8A]">Captured</span>
                <span className="font-mono-num font-bold">{state.stats.red.captured}</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#EFE7D8] dark:bg-[#13100E] border border-[#D8CBB7] dark:border-[#342921]">
            <div className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] truncate">{purpleName}</div>
            <div className="mt-2.5 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#6B5B4C] dark:text-[#A99C8A]">Remaining</span>
                <span className="font-mono-num font-bold">{state.stats.purple.remaining}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B5B4C] dark:text-[#A99C8A]">Points</span>
                <span className="font-mono-num font-bold">{state.stats.purple.points}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B5B4C] dark:text-[#A99C8A]">Captured</span>
                <span className="font-mono-num font-bold">{state.stats.purple.captured}</span>
              </div>
            </div>
          </div>
        </div>

        {isOnline && oppWantsRematch && !iWantRematch && (
          <div className="mb-4 px-3.5 py-2 rounded-lg bg-emerald-500/12 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-300 text-center">
            Your opponent requested a rematch.
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            disabled={Boolean(isOnline && iWantRematch)}
            className="flex-1 py-3 px-4 rounded-xl bg-[#B91C2E] hover:bg-[#9E1626] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            {isOnline ? (iWantRematch ? 'Waiting for Opponent...' : 'Request Rematch') : 'Play Again'}
          </button>
          <button
            type="button"
            onClick={onReturnHome}
            className="py-3 px-4 rounded-xl border border-[#D8CBB7] dark:border-[#3D3127] hover:bg-black/5 dark:hover:bg-white/5 font-medium text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            Return to Home
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  settings,
  onChange,
  onClose,
}: {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}) {
  const boards: Array<{ id: BoardThemeId; label: string; swatch: string }> = [
    { id: 'walnut', label: 'Walnut', swatch: 'bg-[#463020]' },
    { id: 'slate', label: 'Slate', swatch: 'bg-[#1F2933]' },
    { id: 'ivory', label: 'Ivory', swatch: 'bg-[#EFE7D8]' },
    { id: 'felt', label: 'Felt', swatch: 'bg-[#144B37]' },
  ];

  const pieceStyles: Array<{ id: PieceStyleId; label: string }> = [
    { id: 'lacquer', label: 'Lacquer' },
    { id: 'ringed', label: 'Ringed' },
    { id: 'gem', label: 'Faceted' },
    { id: 'monolith', label: 'Monolith' },
  ];

  const speeds: Array<{ id: AnimationSpeed; label: string }> = [
    { id: 'fast', label: 'Fast' },
    { id: 'normal', label: 'Normal' },
    { id: 'calm', label: 'Calm' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Game settings"
    >
      <div className="anim-fade-up w-full max-w-lg max-h-[88vh] overflow-y-auto arena-scroll rounded-2xl bg-[#FBF9F5] dark:bg-[#1B1714] text-[#221A14] dark:text-[#F4EEE4] border border-[#D8CBB7] dark:border-[#3D3127] shadow-2xl p-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#E5DCCD] dark:border-[#2E241C]">
          <h2 className="font-display text-2xl font-bold">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-[#6B5B4C] dark:text-[#A99C8A] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="pt-5 space-y-5 text-sm">
          {/* Light / Dark theme */}
          <div className="flex items-center justify-between gap-4">
            <span className="font-medium">Appearance</span>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EFE7D8] dark:bg-[#13100E]">
              <button
                type="button"
                onClick={() => onChange({ ...settings, theme: 'light' })}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                  settings.theme === 'light'
                    ? 'bg-white text-[#221A14] shadow-sm'
                    : 'text-[#6B5B4C] dark:text-[#A99C8A]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" /> Light
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...settings, theme: 'dark' })}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                  settings.theme === 'dark'
                    ? 'bg-[#2C241E] text-[#F5D58E] shadow-sm'
                    : 'text-[#6B5B4C] dark:text-[#A99C8A]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" /> Dark
              </button>
            </div>
          </div>

          {/* Board theme */}
          <div>
            <div className="font-medium mb-2">Board Surface</div>
            <div className="grid grid-cols-4 gap-2">
              {boards.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onChange({ ...settings, boardTheme: b.id })}
                  className={`p-2.5 rounded-xl border text-xs font-medium flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                    settings.boardTheme === b.id
                      ? 'border-[#C8A26A] bg-[#C8A26A]/15'
                      : 'border-[#D8CBB7] dark:border-[#342921] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span className={`w-7 h-7 rounded-md border border-black/20 ${b.swatch}`} />
                  <span>{b.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Piece style */}
          <div>
            <div className="font-medium mb-2">Piece Style</div>
            <div className="grid grid-cols-4 gap-2">
              {pieceStyles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChange({ ...settings, pieceStyle: p.id })}
                  className={`py-2 px-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    settings.pieceStyle === p.id
                      ? 'border-[#C8A26A] bg-[#C8A26A]/15 text-[#8B6B43] dark:text-[#F5D58E]'
                      : 'border-[#D8CBB7] dark:border-[#342921] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sound controls */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-medium">Sound Effects</span>
              <button
                type="button"
                onClick={() => onChange({ ...settings, soundEnabled: !settings.soundEnabled })}
                className="px-3 py-1.5 rounded-lg border border-[#D8CBB7] dark:border-[#3D3127] text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              >
                {settings.soundEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-emerald-500" /> On
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#9B1C28]" /> Off
                  </>
                )}
              </button>
            </div>
            <input
              type="range"
              aria-label="Sound volume"
              min={0}
              max={1}
              step={0.05}
              value={settings.soundVolume}
              onChange={(e) => onChange({ ...settings, soundVolume: Number(e.target.value) })}
              className="w-full accent-[#C8A26A] cursor-pointer"
            />
          </div>

          {/* Animation speed & labels */}
          <div className="flex items-center justify-between gap-4">
            <span className="font-medium">Animation Speed</span>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EFE7D8] dark:bg-[#13100E]">
              {speeds.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChange({ ...settings, animationSpeed: s.id })}
                  className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    settings.animationSpeed === s.id
                      ? 'bg-white dark:bg-[#2C241E] text-[#221A14] dark:text-[#F5D58E] shadow-sm'
                      : 'text-[#6B5B4C] dark:text-[#A99C8A]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between cursor-pointer">
            <span className="font-medium">Show Intersection IDs (O0–I7)</span>
            <input
              type="checkbox"
              checked={settings.showNodeLabels}
              onChange={(e) => onChange({ ...settings, showNodeLabels: e.target.checked })}
              className="w-4 h-4 accent-[#C8A26A]"
            />
          </label>

          {/* Local player names */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5DCCD] dark:border-[#2E241C]">
            <div>
              <label htmlFor="p1-name-input" className="block text-xs font-medium text-[#B91C2E] dark:text-[#F87171] mb-1">
                Player 1 (Red)
              </label>
              <input
                id="p1-name-input"
                type="text"
                maxLength={28}
                value={settings.redProfile.name}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    redProfile: { ...settings.redProfile, name: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#EFE7D8] dark:bg-[#13100E] border border-[#D8CBB7] dark:border-[#342921] text-sm focus:outline-none focus:border-[#C8A26A]"
              />
            </div>
            <div>
              <label htmlFor="p2-name-input" className="block text-xs font-medium text-[#6D28D9] dark:text-[#C4B5FD] mb-1">
                Player 2 (Purple)
              </label>
              <input
                id="p2-name-input"
                type="text"
                maxLength={28}
                value={settings.purpleProfile.name}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    purpleProfile: { ...settings.purpleProfile, name: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#EFE7D8] dark:bg-[#13100E] border border-[#D8CBB7] dark:border-[#342921] text-sm focus:outline-none focus:border-[#C8A26A]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProfileModal({
  settings,
  authUser,
  authBusy,
  onSignIn,
  onSignOut,
  onUpdateProfile,
  onClose,
}: {
  settings: GameSettings;
  authUser: { uid: string; displayName: string | null; email: string | null } | null;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateProfile: (name: string, avatar: string) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Player profile"
    >
      <div className="anim-fade-up w-full max-w-md rounded-2xl bg-[#FBF9F5] dark:bg-[#1B1714] text-[#221A14] dark:text-[#F4EEE4] border border-[#D8CBB7] dark:border-[#3D3127] shadow-2xl p-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#E5DCCD] dark:border-[#2E241C]">
          <h2 className="font-display text-2xl font-bold">Player Profile</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="p-2 rounded-lg text-[#6B5B4C] dark:text-[#A99C8A] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="pt-5 space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#B91C2E] text-white flex items-center justify-center border-2 border-[#C8A26A]">
              <AvatarIcon id={settings.redProfile.avatar} className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold truncate">{settings.redProfile.name}</div>
              <div className="text-xs text-[#6B5B4C] dark:text-[#A99C8A] truncate">
                {authUser ? `Signed in as ${authUser.displayName || authUser.email}` : 'Guest mode · Cloud sync optional'}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="profile-name" className="block text-xs font-medium mb-1.5 text-[#5C4E41] dark:text-[#BEB2A1]">
              Display Name
            </label>
            <input
              id="profile-name"
              type="text"
              maxLength={28}
              value={settings.redProfile.name}
              onChange={(e) => onUpdateProfile(e.target.value, settings.redProfile.avatar)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFE7D8] dark:bg-[#13100E] border border-[#D8CBB7] dark:border-[#342921] text-sm focus:outline-none focus:border-[#C8A26A]"
            />
          </div>

          <div>
            <div className="text-xs font-medium mb-2 text-[#5C4E41] dark:text-[#BEB2A1]">Avatar Crest</div>
            <div className="grid grid-cols-4 gap-2">
              {AVATAR_OPTIONS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => onUpdateProfile(settings.redProfile.name, av.id)}
                  className={`py-2.5 rounded-xl border flex flex-col items-center gap-1 text-xs cursor-pointer transition-colors ${
                    settings.redProfile.avatar === av.id
                      ? 'border-[#C8A26A] bg-[#C8A26A]/15 text-[#8B6B43] dark:text-[#F5D58E]'
                      : 'border-[#D8CBB7] dark:border-[#342921] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <AvatarIcon id={av.id} className="w-5 h-5" />
                  <span>{av.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-[#E5DCCD] dark:border-[#2E241C]">
            {authUser ? (
              <button
                type="button"
                onClick={onSignOut}
                disabled={authBusy}
                className="w-full py-2.5 px-4 rounded-xl border border-[#D8CBB7] dark:border-[#3D3127] hover:bg-black/5 dark:hover:bg-white/5 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="w-full py-3 px-4 rounded-xl bg-[#C8A26A] hover:bg-[#B89056] text-[#18120C] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {authBusy ? 'Signing In...' : 'Sign In with Google to Sync History'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HistoryModal({
  records,
  isCloudSynced,
  onClose,
}: {
  records: MatchHistoryRecord[];
  isCloudSynced: boolean;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Match history"
    >
      <div className="anim-fade-up w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-[#FBF9F5] dark:bg-[#1B1714] text-[#221A14] dark:text-[#F4EEE4] border border-[#D8CBB7] dark:border-[#3D3127] shadow-2xl p-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#E5DCCD] dark:border-[#2E241C]">
          <div>
            <h2 className="font-display text-2xl font-bold">Match History</h2>
            <p className="text-xs text-[#6B5B4C] dark:text-[#A99C8A] mt-0.5">
              {isCloudSynced ? 'Synced with Firebase Cloud' : 'Stored locally on this device'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close match history"
            className="p-2 rounded-lg text-[#6B5B4C] dark:text-[#A99C8A] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="pt-4 overflow-y-auto arena-scroll space-y-2.5 flex-1">
          {records.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6B5B4C] dark:text-[#A99C8A]">
              <History className="w-8 h-8 mx-auto mb-2 opacity-40" />
              No completed matches yet. Finish a game to record it here.
            </div>
          ) : (
            records.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-xl bg-[#EFE7D8] dark:bg-[#13100E] border border-[#D8CBB7] dark:border-[#342921] text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">
                    {r.redName} vs {r.purpleName}
                  </span>
                  <span className="text-xs font-medium text-[#8B6B43] dark:text-[#C8A26A] whitespace-nowrap">
                    {r.mode === 'online' ? `Online${r.roomId ? ` · ${r.roomId}` : ''}` : 'Offline'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#6B5B4C] dark:text-[#A99C8A] mt-1.5">
                  <span>
                    Winner:{' '}
                    <strong className="text-[#221A14] dark:text-[#F4EEE4]">
                      {r.winner === 'red' ? r.redName : r.winner === 'purple' ? r.purpleName : 'Draw'}
                    </strong>
                  </span>
                  <span className="font-mono-num">
                    Pts {r.redPoints}–{r.purplePoints} · {formatDuration(r.durationSec)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="12 Guti Arena Rules"
    >
      <div className="anim-fade-up w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-[#FBF9F5] dark:bg-[#1B1714] text-[#221A14] dark:text-[#F4EEE4] border border-[#D8CBB7] dark:border-[#3D3127] shadow-2xl p-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#E5DCCD] dark:border-[#2E241C]">
          <h2 className="font-display text-2xl font-bold">Official 12 Guti Rules</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="p-2 rounded-lg text-[#6B5B4C] dark:text-[#A99C8A] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <ol className="pt-4 space-y-3.5 text-sm leading-relaxed text-[#4E4033] dark:text-[#CDC2B2] overflow-y-auto arena-scroll pr-1">
          <li>
            <strong className="text-[#221A14] dark:text-white">1. Board & Pieces:</strong> Three concentric squares with 24 intersections connected horizontally, vertically, and diagonally at the corners. 12 Red vs 12 Purple pieces.
          </li>
          <li>
            <strong className="text-[#221A14] dark:text-white">2. Selection Order:</strong> Toss winner chooses Option A (place first) or Option B (opponent places first). The player who places <strong>second</strong> receives the <strong>first removal</strong> and <strong>first move</strong>.
          </li>
          <li>
            <strong className="text-[#221A14] dark:text-white">3. Placement Phase:</strong> Players alternate placing 1 piece on any empty intersection until all 24 positions are filled.
          </li>
          <li>
            <strong className="text-[#221A14] dark:text-white">4. Initial Scoring & Removal:</strong> Every straight connected line of 3 same-color pieces earns 1 point. The second placer removes first, removing opponent pieces equal to <strong>their own</strong> earned points; then the first placer removes opponent pieces equal to <strong>their own</strong> earned points.
          </li>
          <li className="p-3 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/35 text-[#221A14] dark:text-[#FDE68A]">
            <strong>5. Unrestricted Capture Rule:</strong> You may remove <strong>ANY</strong> opponent piece from <strong>ANY</strong> position on the board — even if it is part of a completed line. There are no safe zones or protected pieces.
          </li>
          <li>
            <strong className="text-[#221A14] dark:text-white">6. Movement & Scoring:</strong> Slide 1 piece exactly 1 step along a connected line to an empty node (no jumping). Forming 1 or more <em>new</em> straight lines earns 1 point per line and immediately removes that many opponent pieces.
          </li>
          <li>
            <strong className="text-[#221A14] dark:text-white">7. Winning Condition:</strong> As soon as a player has only <strong>2 pieces remaining</strong>, that player loses immediately. If a player has no legal move, their turn passes automatically.
          </li>
        </ol>
      </div>
    </div>
  );
}
