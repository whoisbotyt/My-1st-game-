import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  Volume2,
  VolumeX,
  Settings,
  LogOut,
  History,
  Flag,
  BookOpen,
  Wifi,
  WifiOff,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  applyGameAction,
  createInitialGameState,
  getPhaseLabel,
} from './game/engine.ts';
import type {
  GameAction,
  GameSettings,
  GameState,
  MatchHistoryRecord,
  OnlineRoomSnapshot,
  PlacementChoice,
  PlayerId,
} from './game/types.ts';
import { arenaAudio } from './lib/audio.ts';
import {
  fetchUserProfile,
  loadCloudMatches,
  saveMatchToCloud,
  saveUserProfile,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
} from './lib/firebase.ts';
import {
  type ConnectionState,
  createOnlineRoom,
  joinOnlineRoom,
  matchmakeOnlineRoom,
  OnlineRoomClient,
} from './lib/multiplayer.ts';
import {
  appendLocalHistory,
  loadLocalHistory,
  loadOnlineSession,
  loadSettings,
  saveOnlineSession,
  saveSettings,
} from './lib/storage.ts';
import { AvatarIcon } from './components/Avatars.tsx';
import { BoardView } from './components/BoardView.tsx';
import {
  HistoryModal,
  ProfileModal,
  RulesModal,
  SettingsModal,
  VictoryModal,
} from './components/DrawersAndModals.tsx';
import { OnlineLobbyModal } from './components/OnlineLobbyModal.tsx';
import { SelectionModal } from './components/SelectionModal.tsx';
import { TitleScreen } from './components/TitleScreen.tsx';

type Screen = 'title' | 'playing';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#120F0D] text-[#F5EFE6] p-6 text-center">
          <div className="max-w-md space-y-4">
            <h1 className="font-display text-2xl font-bold">12 Guti Arena</h1>
            <p className="text-sm text-[#BEB2A1]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#B91C2E] text-white text-sm font-semibold cursor-pointer"
            >
              Reload Arena
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ArenaApp() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [screen, setScreen] = useState<Screen>('title');
  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialGameState('offline'),
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showMoveLog, setShowMoveLog] = useState(false);

  // Modals
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [onlineModalTab, setOnlineModalTab] = useState<'menu' | 'create' | 'join' | null>(null);

  // Auth & history
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [history, setHistory] = useState<MatchHistoryRecord[]>(() => loadLocalHistory());

  // Online multiplayer state
  const onlineClientRef = useRef<OnlineRoomClient | null>(null);
  const [onlineSnapshot, setOnlineSnapshot] = useState<OnlineRoomSnapshot | null>(null);
  const [myRole, setMyRole] = useState<PlayerId | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  const recordedMatchIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Sync Tailwind dark class, CSS animation timing, audio config, and body[data-state]
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');

    const speedScale =
      settings.animationSpeed === 'fast' ? 0.65 : settings.animationSpeed === 'calm' ? 1.45 : 1;
    root.style.setProperty('--anim-place-ms', `${Math.round(220 * speedScale)}ms`);
    root.style.setProperty('--anim-capture-ms', `${Math.round(280 * speedScale)}ms`);

    arenaAudio.configure(settings.soundEnabled, settings.soundVolume);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    const ds =
      screen === 'title'
        ? 'title'
        : gameState.phase === 'gameover'
          ? 'gameover'
          : 'playing';
    document.body.dataset.state = ds;
  }, [screen, gameState.phase]);

  // Subscribe to Firebase Auth and load cloud profile/matches when signed in
  useEffect(() => {
    const unsub = subscribeToAuth(async (user) => {
      setAuthUser(user);
      if (!user) {
        setHistory(loadLocalHistory());
        return;
      }
      try {
        const profile = await fetchUserProfile(user.uid);
        if (profile) {
          setSettings((prev) => ({
            ...prev,
            redProfile: {
              name: profile.displayName,
              avatar: profile.avatar,
            },
          }));
        }
        const cloud = await loadCloudMatches(user.uid);
        const local = loadLocalHistory();
        const mergedMap = new Map<string, MatchHistoryRecord>();
        for (const r of [...cloud, ...local]) {
          mergedMap.set(r.id, r);
        }
        setHistory(
          Array.from(mergedMap.values())
            .sort((a, b) => b.playedAt - a.playedAt)
            .slice(0, 50),
        );
      } catch {
        // Cloud sync failed silently while offline
      }
    });
    return () => unsub();
  }, []);

  // Save completed matches to local history + Firebase Firestore (when authenticated)
  useEffect(() => {
    if (screen !== 'playing' || gameState.phase !== 'gameover') return;
    if (recordedMatchIdsRef.current.has(gameState.id)) return;
    recordedMatchIdsRef.current.add(gameState.id);

    const redLabel = onlineSnapshot?.players.red?.name || settings.redProfile.name;
    const purpleLabel = onlineSnapshot?.players.purple?.name || settings.purpleProfile.name;
    const durationSec =
      gameState.startedAt && gameState.endedAt
        ? Math.max(1, Math.round((gameState.endedAt - gameState.startedAt) / 1000))
        : 0;

    const record: MatchHistoryRecord = {
      id: gameState.id,
      mode: gameState.mode,
      roomId: onlineSnapshot?.roomId,
      redName: redLabel,
      purpleName: purpleLabel,
      winner: gameState.winner || 'draw',
      endReason: gameState.endReason || 'elimination',
      redRemaining: gameState.stats.red.remaining,
      purpleRemaining: gameState.stats.purple.remaining,
      redPoints: gameState.stats.red.points,
      purplePoints: gameState.stats.purple.points,
      redCaptured: gameState.stats.red.captured,
      purpleCaptured: gameState.stats.purple.captured,
      durationSec,
      playedAt: Date.now(),
    };

    const next = appendLocalHistory(record);
    setHistory(next);

    if (authUser) {
      void saveMatchToCloud(record).catch(() => {});
    }
  }, [gameState, screen, onlineSnapshot, settings.redProfile.name, settings.purpleProfile.name, authUser]);

  // Connect online room helper
  const connectRoomClient = useCallback(
    (
      creds: {
        roomId: string;
        role: PlayerId;
        sessionId: string;
        reconnectToken: string;
        snapshot: OnlineRoomSnapshot;
      },
    ) => {
      onlineClientRef.current?.destroy();
      setMyRole(creds.role);
      setOnlineSnapshot(creds.snapshot);
      saveOnlineSession({
        sessionId: creds.sessionId,
        lastRoomId: creds.roomId,
        lastRole: creds.role,
        reconnectToken: creds.reconnectToken,
      });

      if (creds.snapshot.gameState) {
        setGameState(creds.snapshot.gameState);
        setScreen('playing');
        setOnlineModalTab(null);
      }

      const client = new OnlineRoomClient(
        creds,
        {
          name: settings.redProfile.name,
          avatar: settings.redProfile.avatar,
        },
        {
          onConnectionChange: (st) => setConnectionState(st),
          onSnapshot: (snap, events, notice) => {
            setOnlineSnapshot(snap);
            if (snap.gameState) {
              setGameState(snap.gameState);
              setScreen('playing');
              setOnlineModalTab(null);
            }
            if (events.length > 0) arenaAudio.playEvents(events);
            if (notice) showToast(notice);
          },
          onError: (msg) => {
            setOnlineError(msg);
            showToast(msg);
          },
          onClosed: (msg) => {
            setOnlineSnapshot(null);
            setMyRole(null);
            showToast(msg);
          },
        },
      );
      onlineClientRef.current = client;
      client.connect();
    },
    [settings.redProfile.avatar, settings.redProfile.name, showToast],
  );

  // Cleanup socket on unmount
  useEffect(() => {
    return () => {
      onlineClientRef.current?.destroy();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Handle ?autostart=1 and ?room=XXXXX deep links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && /^[0-9]{5}$/.test(roomParam)) {
      const session = loadOnlineSession();
      setOnlineModalTab('join');
      setOnlineLoading(true);
      void joinOnlineRoom(roomParam, {
        name: settings.redProfile.name,
        avatar: settings.redProfile.avatar,
        sessionId: session.sessionId,
        uid: authUser?.uid || null,
        reconnectToken: session.lastRoomId === roomParam ? session.reconnectToken : null,
      })
        .then((creds) => {
          connectRoomClient(creds);
        })
        .catch((err: Error) => {
          setOnlineError(err.message);
        })
        .finally(() => setOnlineLoading(false));
      return;
    }

    if (params.get('autostart') === '1') {
      setGameState(createInitialGameState('offline'));
      setSelectedNodeId(null);
      setScreen('playing');
    }
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartOffline = useCallback(() => {
    onlineClientRef.current?.destroy();
    onlineClientRef.current = null;
    setOnlineSnapshot(null);
    setMyRole(null);
    setConnectionState('disconnected');
    setSelectedNodeId(null);
    setGameState(createInitialGameState('offline'));
    setScreen('playing');
  }, []);

  const dispatchGameAction = useCallback(
    (action: GameAction) => {
      if (onlineSnapshot && onlineClientRef.current) {
        onlineClientRef.current.sendAction(action);
        return;
      }
      const res = applyGameAction(gameState, action);
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return;
      }
      setGameState(res.state);
      arenaAudio.playEvents(res.events);
      setSelectedNodeId(null);
    },
    [gameState, onlineSnapshot, showToast],
  );

  const handleCreateRoom = useCallback(
    async (isPrivate: boolean) => {
      setOnlineError(null);
      setOnlineLoading(true);
      try {
        const session = loadOnlineSession();
        const creds = await createOnlineRoom({
          name: settings.redProfile.name,
          avatar: settings.redProfile.avatar,
          sessionId: session.sessionId,
          uid: authUser?.uid || null,
          isPrivate,
        });
        connectRoomClient(creds);
      } catch (err) {
        setOnlineError(err instanceof Error ? err.message : 'Could not create room.');
      } finally {
        setOnlineLoading(false);
      }
    },
    [authUser?.uid, connectRoomClient, settings.redProfile.avatar, settings.redProfile.name],
  );

  const handleJoinRoom = useCallback(
    async (roomId: string) => {
      setOnlineError(null);
      setOnlineLoading(true);
      try {
        const session = loadOnlineSession();
        const creds = await joinOnlineRoom(roomId, {
          name: settings.redProfile.name,
          avatar: settings.redProfile.avatar,
          sessionId: session.sessionId,
          uid: authUser?.uid || null,
          reconnectToken: session.lastRoomId === roomId ? session.reconnectToken : null,
        });
        connectRoomClient(creds);
      } catch (err) {
        setOnlineError(err instanceof Error ? err.message : 'Could not join room.');
      } finally {
        setOnlineLoading(false);
      }
    },
    [authUser?.uid, connectRoomClient, settings.redProfile.avatar, settings.redProfile.name],
  );

  const handleMatchmake = useCallback(async () => {
    setOnlineError(null);
    setOnlineLoading(true);
    try {
      const session = loadOnlineSession();
      const creds = await matchmakeOnlineRoom({
        name: settings.redProfile.name,
        avatar: settings.redProfile.avatar,
        sessionId: session.sessionId,
        uid: authUser?.uid || null,
      });
      connectRoomClient(creds);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Matchmaking failed.');
    } finally {
      setOnlineLoading(false);
    }
  }, [authUser?.uid, connectRoomClient, settings.redProfile.avatar, settings.redProfile.name]);

  const handleLeaveOnlineRoom = useCallback(() => {
    onlineClientRef.current?.leaveRoom();
    onlineClientRef.current = null;
    setOnlineSnapshot(null);
    setMyRole(null);
    setConnectionState('disconnected');
    setOnlineModalTab(null);
    setOnlineError(null);
    setSelectedNodeId(null);
    setScreen('title');
  }, []);

  const isOnline = Boolean(onlineSnapshot);
  const interactivePlayer: PlayerId | null = isOnline
    ? myRole && gameState.currentTurn === myRole
      ? myRole
      : null
    : gameState.currentTurn;

  const handleNodeClick = useCallback(
    (nodeId: string) => {
      if (gameState.phase === 'gameover' || gameState.phase === 'selection') return;
      if (!interactivePlayer) {
        showToast("Wait for your opponent's turn.");
        return;
      }

      const occupant = gameState.board[nodeId];

      if (gameState.phase === 'placement') {
        if (occupant !== null) {
          showToast('Choose an empty intersection.');
          return;
        }
        dispatchGameAction({ type: 'PLACE_PIECE', player: interactivePlayer, nodeId });
        return;
      }

      if (gameState.phase === 'initial_removal' || gameState.phase === 'movement_removal') {
        const opp: PlayerId = interactivePlayer === 'red' ? 'purple' : 'red';
        if (occupant !== opp) {
          showToast('Select any opponent piece to remove.');
          return;
        }
        dispatchGameAction({ type: 'REMOVE_PIECE', player: interactivePlayer, nodeId });
        return;
      }

      if (gameState.phase === 'movement') {
        if (occupant === interactivePlayer) {
          setSelectedNodeId((prev) => (prev === nodeId ? null : nodeId));
          arenaAudio.playSelect();
          return;
        }
        if (occupant === null && selectedNodeId) {
          dispatchGameAction({
            type: 'MOVE_PIECE',
            player: interactivePlayer,
            fromId: selectedNodeId,
            toId: nodeId,
          });
          setSelectedNodeId(null);
          return;
        }
        showToast('Select one of your own pieces to move.');
      }
    },
    [dispatchGameAction, gameState.board, gameState.phase, interactivePlayer, selectedNodeId, showToast],
  );

  const handleRestartOrRematch = useCallback(() => {
    if (isOnline && onlineClientRef.current) {
      onlineClientRef.current.requestRematch();
      showToast('Rematch requested.');
      return;
    }
    setSelectedNodeId(null);
    setGameState(createInitialGameState('offline'));
  }, [isOnline, showToast]);

  const handleResign = useCallback(() => {
    if (gameState.phase === 'gameover') return;
    const player: PlayerId = isOnline && myRole ? myRole : gameState.currentTurn;
    dispatchGameAction({ type: 'RESIGN', player });
  }, [dispatchGameAction, gameState.currentTurn, gameState.phase, isOnline, myRole]);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        showToast(`Signed in as ${user.displayName || 'Player'}`);
        const cloud = await loadCloudMatches(user.uid);
        setHistory(cloud.length > 0 ? cloud : loadLocalHistory());
      }
    } catch {
      showToast('Sign-in was cancelled or unavailable.');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
      showToast('Signed out.');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleUpdateProfile = useCallback(
    (name: string, avatar: string) => {
      setSettings((prev) => ({
        ...prev,
        redProfile: { name, avatar },
      }));
      if (authUser) {
        const wins = history.filter((m) => m.winner === 'red').length;
        const losses = history.filter((m) => m.winner === 'purple').length;
        const draws = history.filter((m) => m.winner === 'draw').length;
        void saveUserProfile(authUser.uid, { name, avatar }, { wins, losses, draws }).catch(() => {});
      }
    },
    [authUser, history],
  );

  const redName = onlineSnapshot?.players.red?.name || settings.redProfile.name;
  const redAvatar = onlineSnapshot?.players.red?.avatar || settings.redProfile.avatar;
  const purpleName = onlineSnapshot?.players.purple?.name || settings.purpleProfile.name;
  const purpleAvatar = onlineSnapshot?.players.purple?.avatar || settings.purpleProfile.avatar;

  const recentMoves = useMemo(
    () => gameState.history.slice(-16).reverse(),
    [gameState.history],
  );

  const isRedTurn = gameState.currentTurn === 'red' && gameState.phase !== 'gameover';
  const isPurpleTurn = gameState.currentTurn === 'purple' && gameState.phase !== 'gameover';

  return (
    <div className="min-h-screen w-full bg-[#F4F0E8] dark:bg-[#120F0D] text-[#221A14] dark:text-[#F4EEE4] transition-colors duration-200">
      {screen === 'title' ? (
        <TitleScreen
          settings={settings}
          onPlayOffline={handleStartOffline}
          onOpenOnline={(tab) => {
            setOnlineError(null);
            setOnlineModalTab(tab);
          }}
          onOpenProfile={() => setShowProfile(true)}
          onOpenHistory={() => setShowHistory(true)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenRules={() => setShowRules(true)}
        />
      ) : (
        <div className="min-h-screen flex flex-col justify-between max-w-[1180px] mx-auto px-3 sm:px-6 py-3 sm:py-4 gap-3">
          {/* Top HUD: Player 1 & Player 2 unified status bar */}
          <header className="grid grid-cols-2 md:grid-cols-[1fr_auto_1fr] items-stretch gap-2.5 sm:gap-4">
            {/* Player 1 (Red) */}
            <div
              className={`rounded-xl px-2.5 sm:px-4 py-2 sm:py-2.5 border transition-colors flex items-center gap-2 sm:gap-3 min-w-0 ${
                isRedTurn
                  ? 'bg-[#B91C2E]/12 dark:bg-[#B91C2E]/22 border-[#B91C2E] dark:border-[#E1394C]'
                  : 'bg-[#FBF9F5] dark:bg-[#1B1714] border-[#D8CBB7] dark:border-[#342921]'
              }`}
              data-testid="player-red-panel"
            >
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#B91C2E] text-white flex items-center justify-center shrink-0 border-2 border-[#F5D58E]/60">
                <AvatarIcon id={redAvatar} className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-sm truncate">{redName}</span>
                  {isOnline && myRole === 'red' && (
                    <span className="text-[10px] font-medium text-[#8B6B43] dark:text-[#F5D58E] shrink-0">
                      (You)
                    </span>
                  )}
                  {isOnline && onlineSnapshot?.players.red && (
                    <span className="shrink-0 ml-auto" title={onlineSnapshot.players.red.connected ? 'Connected' : 'Disconnected'}>
                      {onlineSnapshot.players.red.connected ? (
                        <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <WifiOff className="w-3.5 h-3.5 text-amber-500" />
                      )}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#6B5B4C] dark:text-[#BEB2A1] font-mono-num mt-0.5">
                  <span>
                    {gameState.phase === 'placement'
                      ? `Placed ${gameState.stats.red.placed}/12`
                      : `Left ${gameState.stats.red.remaining}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Pts {gameState.stats.red.points}</span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span className="hidden sm:inline">Cap {gameState.stats.red.captured}</span>
                </div>
              </div>
            </div>

            {/* Center Room/Match badge */}
            <div className="hidden md:flex flex-col items-center justify-center px-3 text-center">
              <div className="font-display text-xs tracking-widest uppercase text-[#8B6B43] dark:text-[#C8A26A]">
                {isOnline && onlineSnapshot
                  ? `Room ${onlineSnapshot.roomId} · ${onlineSnapshot.playerCount}/${onlineSnapshot.maxPlayers}`
                  : '12 Guti Arena'}
              </div>
              <div className="text-xs font-medium text-[#5C4E41] dark:text-[#CFC3B2] mt-0.5 whitespace-nowrap">
                {isOnline && onlineSnapshot && onlineSnapshot.connectedCount < 2 && gameState.phase !== 'gameover'
                  ? `Waiting (${onlineSnapshot.connectedCount}/${onlineSnapshot.maxPlayers} online)`
                  : getPhaseLabel(gameState)}
              </div>
            </div>

            {/* Player 2 (Purple) */}
            <div
              className={`rounded-xl px-2.5 sm:px-4 py-2 sm:py-2.5 border transition-colors flex flex-row-reverse items-center gap-2 sm:gap-3 min-w-0 ${
                isPurpleTurn
                  ? 'bg-[#6D28D9]/12 dark:bg-[#6D28D9]/24 border-[#6D28D9] dark:border-[#9353E8]'
                  : 'bg-[#FBF9F5] dark:bg-[#1B1714] border-[#D8CBB7] dark:border-[#342921]'
              }`}
              data-testid="player-purple-panel"
            >
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#6D28D9] text-white flex items-center justify-center shrink-0 border-2 border-[#F5D58E]/60">
                <AvatarIcon id={purpleAvatar} className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0 flex-1 text-right">
                <div className="flex items-center justify-end gap-1.5 min-w-0">
                  {isOnline && onlineSnapshot?.players.purple && (
                    <span className="shrink-0 mr-auto" title={onlineSnapshot.players.purple.connected ? 'Connected' : 'Disconnected'}>
                      {onlineSnapshot.players.purple.connected ? (
                        <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <WifiOff className="w-3.5 h-3.5 text-amber-500" />
                      )}
                    </span>
                  )}
                  {isOnline && myRole === 'purple' && (
                    <span className="text-[10px] font-medium text-[#8B6B43] dark:text-[#F5D58E] shrink-0">
                      (You)
                    </span>
                  )}
                  <span className="font-semibold text-sm truncate">{purpleName}</span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-0.5 text-xs text-[#6B5B4C] dark:text-[#BEB2A1] font-mono-num mt-0.5">
                  <span className="hidden sm:inline">Cap {gameState.stats.purple.captured}</span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span>Pts {gameState.stats.purple.points}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {gameState.phase === 'placement'
                      ? `Placed ${gameState.stats.purple.placed}/12`
                      : `Left ${gameState.stats.purple.remaining}`}
                  </span>
                </div>
              </div>
            </div>
          </header>

          {/* Compact live phase / score / capture notice strip */}
          {gameState.notice && gameState.phase !== 'selection' && (
            <div
              className="w-full max-w-[640px] mx-auto px-4 py-2 rounded-xl bg-[#FBF9F5] dark:bg-[#1B1714] border border-[#D8CBB7] dark:border-[#342921] flex items-center justify-between gap-3 text-xs sm:text-sm"
              role="status"
              data-testid="game-notice"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`font-semibold whitespace-nowrap ${
                    gameState.currentTurn === 'red'
                      ? 'text-[#B91C2E] dark:text-[#F87171]'
                      : 'text-[#6D28D9] dark:text-[#C4B5FD]'
                  }`}
                >
                  {gameState.notice.title}
                </span>
                <span aria-hidden="true" className="text-[#9E8F7C]">·</span>
                <span className="text-[#5C4E41] dark:text-[#CFC3B2] truncate">
                  {gameState.notice.detail}
                </span>
              </div>
              {(gameState.phase === 'initial_removal' || gameState.phase === 'movement_removal') && (
                <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
                  Remove {gameState.pendingRemovals}
                </span>
              )}
            </div>
          )}

          {/* Centerpiece 24-node interactive board */}
          <main className="flex-1 flex items-center justify-center min-h-0">
            <div className="w-full max-w-[min(88vw,590px,calc(100vh-250px))] min-w-[270px] mx-auto">
              <BoardView
                state={gameState}
                selectedNodeId={selectedNodeId}
                interactivePlayer={interactivePlayer}
                boardTheme={settings.boardTheme}
                pieceStyle={settings.pieceStyle}
                showNodeLabels={settings.showNodeLabels}
                onNodeClick={handleNodeClick}
              />
            </div>
          </main>

          {/* Bottom unified control strip */}
          <footer className="rounded-xl bg-[#FBF9F5] dark:bg-[#1B1714] border border-[#D8CBB7] dark:border-[#342921] px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-3 h-3 rounded-full shrink-0 ${
                  gameState.currentTurn === 'red' ? 'bg-[#E1394C]' : 'bg-[#9353E8]'
                }`}
                aria-hidden="true"
              />
              <span className="text-xs sm:text-sm font-semibold whitespace-nowrap">
                {gameState.currentTurn === 'red' ? redName : purpleName}&apos;s Turn
              </span>
              <span aria-hidden="true" className="text-[#9E8F7C] hidden sm:inline">·</span>
              <span className="text-xs text-[#6B5B4C] dark:text-[#A99C8A] hidden sm:inline whitespace-nowrap">
                {getPhaseLabel(gameState)}
                {isOnline && connectionState !== 'connected' ? ` (${connectionState})` : ''}
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => setShowMoveLog((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg border border-[#D8CBB7] dark:border-[#342921] hover:bg-black/5 dark:hover:bg-white/5 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5" />
                Log
                {showMoveLog ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                }
                aria-label={settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                className="p-2 rounded-lg border border-[#D8CBB7] dark:border-[#342921] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                {settings.soundEnabled ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[#9B1C28]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowRules(true)}
                aria-label="Open rules"
                className="p-2 rounded-lg border border-[#D8CBB7] dark:border-[#342921] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                aria-label="Open settings"
                className="p-2 rounded-lg border border-[#D8CBB7] dark:border-[#342921] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>
              {isOnline && gameState.phase !== 'gameover' && (
                <button
                  type="button"
                  onClick={handleResign}
                  aria-label="Resign match"
                  title="Resign"
                  className="p-2 rounded-lg border border-[#D8CBB7] dark:border-[#342921] hover:bg-[#B91C2E]/15 text-[#B91C2E] dark:text-[#FCA5A5] cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                </button>
              )}
              {!isOnline && (
                <button
                  type="button"
                  onClick={handleRestartOrRematch}
                  aria-label="Restart match"
                  title="Restart"
                  className="p-2 rounded-lg border border-[#D8CBB7] dark:border-[#342921] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isOnline) handleLeaveOnlineRoom();
                  else setScreen('title');
                }}
                aria-label="Exit to home"
                title="Exit"
                className="px-2.5 py-1.5 rounded-lg border border-[#D8CBB7] dark:border-[#342921] hover:bg-black/5 dark:hover:bg-white/5 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exit</span>
              </button>
            </div>
          </footer>

          {/* Collapsible move history panel */}
          {showMoveLog && (
            <div className="rounded-xl bg-[#FBF9F5] dark:bg-[#1B1714] border border-[#D8CBB7] dark:border-[#342921] p-3 max-h-40 overflow-y-auto arena-scroll text-xs space-y-1">
              {recentMoves.length === 0 ? (
                <div className="text-[#7A6A58] dark:text-[#A99C8A]">No moves recorded yet.</div>
              ) : (
                recentMoves.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 py-0.5">
                    <span className="text-[#4E4033] dark:text-[#CFC3B2]">{m.note}</span>
                    <span className="font-mono-num text-[#8C7E6C] shrink-0">#{m.id}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Selection phase dialog */}
      {screen === 'playing' && gameState.phase === 'selection' && (
        <SelectionModal
          state={gameState}
          redName={redName}
          purpleName={purpleName}
          onlineRole={isOnline ? myRole : null}
          onFlip={() => dispatchGameAction({ type: 'FLIP_COIN' })}
          onChooseOrder={(player: PlayerId, choice: PlacementChoice) =>
            dispatchGameAction({ type: 'CHOOSE_PLACEMENT_ORDER', player, choice })
          }
        />
      )}

      {/* Victory / Draw dialog */}
      {screen === 'playing' && gameState.phase === 'gameover' && (
        <VictoryModal
          state={gameState}
          redName={redName}
          purpleName={purpleName}
          onlineSnapshot={onlineSnapshot}
          myRole={myRole}
          onPlayAgain={handleRestartOrRematch}
          onReturnHome={() => {
            if (isOnline) handleLeaveOnlineRoom();
            else setScreen('title');
          }}
        />
      )}

      {/* Online multiplayer lobby / waiting room */}
      {(onlineModalTab !== null || (onlineSnapshot !== null && !onlineSnapshot.gameState)) && (
        <OnlineLobbyModal
          initialTab={onlineModalTab ?? 'menu'}
          activeSnapshot={onlineSnapshot}
          myRole={myRole}
          connectionState={connectionState}
          loading={onlineLoading}
          error={onlineError}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onMatchmake={handleMatchmake}
          onLeaveRoom={handleLeaveOnlineRoom}
          onClose={() => {
            setOnlineModalTab(null);
            setOnlineError(null);
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showProfile && (
        <ProfileModal
          settings={settings}
          authUser={authUser}
          authBusy={authBusy}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onUpdateProfile={handleUpdateProfile}
          onClose={() => setShowProfile(false)}
        />
      )}

      {showHistory && (
        <HistoryModal
          records={history}
          isCloudSynced={Boolean(authUser)}
          onClose={() => setShowHistory(false)}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

      {/* Subtle transient toast notification */}
      {toast && (
        <div
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#1F1915] text-[#F5EFE6] border border-[#C8A26A]/50 shadow-xl text-xs sm:text-sm font-medium whitespace-nowrap anim-fade-up pointer-events-none"
          role="alert"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ArenaApp />
    </AppErrorBoundary>
  );
}
