import React, { useState } from 'react';
import { Coins, ArrowRight } from 'lucide-react';
import type { GameState, PlacementChoice, PlayerId } from '../game/types.ts';

interface SelectionModalProps {
  state: GameState;
  redName: string;
  purpleName: string;
  onlineRole: PlayerId | null; // null in offline mode
  onFlip: () => void;
  onChooseOrder: (player: PlayerId, choice: PlacementChoice) => void;
}

export function SelectionModal({
  state,
  redName,
  purpleName,
  onlineRole,
  onFlip,
  onChooseOrder,
}: SelectionModalProps) {
  const [flipping, setFlipping] = useState(false);
  const winner = state.selectionWinner;
  const winnerName = winner === 'red' ? redName : winner === 'purple' ? purpleName : '';
  const canChoose = !onlineRole || (winner !== null && onlineRole === winner);

  const handleFlip = () => {
    setFlipping(true);
    window.setTimeout(() => {
      onFlip();
      setFlipping(false);
    }, 520);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label="Match selection"
    >
      <div className="anim-fade-up w-full max-w-md rounded-2xl bg-[#FBF9F5] dark:bg-[#1B1714] text-[#221A14] dark:text-[#F4EEE4] border border-[#D8CBB7] dark:border-[#3D3127] shadow-2xl p-6 sm:p-7">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E5DCCD] dark:border-[#2E241C]">
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-[#8B6B43] dark:text-[#C8A26A]">
              Opening Selection
            </p>
            <h2 className="font-display text-2xl font-bold mt-0.5">
              {winner ? `${winnerName} Wins Toss` : 'Who Places First?'}
            </h2>
          </div>
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center border-2 ${
              winner === 'red'
                ? 'bg-[#B91C2E] border-[#F5D58E] text-white'
                : winner === 'purple'
                  ? 'bg-[#6D28D9] border-[#F5D58E] text-white'
                  : 'bg-[#8B6B43]/15 border-[#C8A26A] text-[#C8A26A]'
            } ${flipping ? 'anim-coin-flip' : ''}`}
          >
            <Coins className="w-6 h-6" />
          </div>
        </div>

        {!winner ? (
          <div className="pt-5 space-y-5">
            <p className="text-sm leading-relaxed text-[#5C4E41] dark:text-[#BEB2A1]">
              Flip the coin to decide who chooses the placement order. Remember: the player who places{' '}
              <strong className="text-[#221A14] dark:text-white">second</strong> receives the{' '}
              <strong className="text-[#221A14] dark:text-white">first removal</strong> and{' '}
              <strong className="text-[#221A14] dark:text-white">first movement</strong> turn.
            </p>
            <button
              type="button"
              onClick={handleFlip}
              disabled={flipping}
              className="w-full py-3.5 px-5 rounded-xl bg-[#B91C2E] hover:bg-[#9E1626] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
            >
              <Coins className="w-4 h-4" />
              {flipping ? 'Tossing Coin...' : 'Flip Coin'}
            </button>
          </div>
        ) : (
          <div className="pt-5 space-y-4">
            <p className="text-sm leading-relaxed text-[#5C4E41] dark:text-[#BEB2A1]">
              {canChoose
                ? `${winnerName}, choose your placement advantage. Whoever places second gets first removal and moves first.`
                : `Waiting for ${winnerName} to choose who places first...`}
            </p>

            {canChoose ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onChooseOrder(winner, 'self_first')}
                  className="w-full text-left p-4 rounded-xl border border-[#D8CBB7] dark:border-[#3D3127] hover:border-[#C8A26A] hover:bg-[#C8A26A]/10 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-sm">Option A: I will place my pieces first</div>
                    <div className="text-xs text-[#6B5B4C] dark:text-[#A99C8A] mt-0.5">
                      Opponent gets first removal and first movement turn
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 text-[#C8A26A]" />
                </button>
                <button
                  type="button"
                  onClick={() => onChooseOrder(winner, 'opponent_first')}
                  className="w-full text-left p-4 rounded-xl border border-[#D8CBB7] dark:border-[#3D3127] hover:border-[#C8A26A] hover:bg-[#C8A26A]/10 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-sm">Option B: My opponent will place their pieces first</div>
                    <div className="text-xs text-[#6B5B4C] dark:text-[#A99C8A] mt-0.5">
                      You get first removal and first movement turn
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 text-[#C8A26A]" />
                </button>
              </div>
            ) : (
              <div className="py-3 px-4 rounded-xl bg-[#EFE7D8] dark:bg-[#241E1A] text-sm text-[#5C4E41] dark:text-[#BEB2A1] text-center">
                Waiting for opponent selection...
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
