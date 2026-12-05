import React from 'react';
import { CAPTAIN_MAP, VESSEL_MAP } from '../data/gameData';
import { useModalFocusTrap } from '../hooks/useModalFocusTrap';
import { GameStatsSnapshot, PovMode } from '../types/game';
import {
  Anchor,
  BookOpen,
  Bot,
  Compass,
  Eye,
  Fish,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  User,
  Volume2,
  VolumeX,
  Waves,
  Zap,
} from 'lucide-react';

interface HUDProps {
  stats: GameStatsSnapshot;
  muted: boolean;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  hudScale: number;
  modalOpen: boolean;
  onEnterOcean: () => void;
  onExitPlay: () => void;
  onOpenShop: () => void;
  onOpenJournal: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onChangeHudScale: (next: number) => void;
  onRecycleAtDock: () => void;
  onTriggerOverdrive: () => void;
  onResetSector: () => void;
  onSetPov: (mode: PovMode) => void;
  onCycleCaptain: () => void;
}

export const HUD: React.FC<HUDProps> = ({
  stats,
  muted,
  isFullscreen,
  fullscreenSupported,
  hudScale,
  modalOpen,
  onEnterOcean,
  onExitPlay,
  onOpenShop,
  onOpenJournal,
  onToggleMute,
  onToggleFullscreen,
  onChangeHudScale,
  onRecycleAtDock,
  onTriggerOverdrive,
  onResetSector,
  onSetPov,
  onCycleCaptain,
}) => {
  const vessel = VESSEL_MAP[stats.equippedVessel];
  const holdPct = Math.min(100, (stats.holdKg / Math.max(0.1, stats.holdCapacity)) * 100);
  const holdFull = holdPct >= 99.5;
  const hasOverdrive = (stats.skills.skim_overdrive || 0) >= 1;
  const [confirmReset, setConfirmReset] = React.useState(false);
  const pauseDialogRef = React.useRef<HTMLDivElement>(null);
  useModalFocusTrap(pauseDialogRef, !stats.isPlaying && !modalOpen);

  React.useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmReset]);

  React.useEffect(() => {
    if (stats.isPlaying) setConfirmReset(false);
  }, [stats.isPlaying]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between"
      style={{
        paddingTop: 'max(0.625rem, env(safe-area-inset-top))',
        paddingRight: 'max(0.625rem, env(safe-area-inset-right))',
        paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.625rem, env(safe-area-inset-left))',
      }}
    >
      {/* Top Bar (hidden behind open Shop/Skills modals so focus stays trapped) */}
      <div className={`relative z-30 flex flex-wrap items-start justify-between gap-2 ${modalOpen ? 'hidden' : ''}`}>
        {stats.isPlaying ? (
          <div
            style={{ fontSize: `${Math.round(12 * hudScale)}px` }}
            className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-full border border-slate-700/60 bg-slate-950/65 px-3 py-1.5 shadow-lg backdrop-blur-md"
          >
            <span className="font-black text-emerald-400">${stats.cash.toFixed(0)}</span>
            <span className="text-slate-600">|</span>
            <span className="flex items-center gap-1 font-semibold text-cyan-300">
              <Waves className="h-3 w-3 shrink-0" />
              {stats.allZonesCleared
                ? 'All 15 Restored!'
                : `Z${stats.currentZone} ${stats.zoneClearedPct.toFixed(0)}%`}
            </span>
            <span className="text-slate-600">|</span>
            <span className={`font-semibold ${holdFull ? 'text-rose-400 animate-pulse' : 'text-amber-300'}`}>
              {stats.holdKg.toFixed(1)}/{stats.holdCapacity.toFixed(1)}kg
            </span>
            {stats.hasDrone && <Bot className="h-3.5 w-3.5 text-emerald-300" />}
            {stats.skimCombo >= 2 && (
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-300">
                {stats.skimCombo}x
              </span>
            )}
            {stats.feverMult > 1.01 && (
              <span className="rounded-full bg-yellow-400/20 px-2 py-0.5 text-[10px] font-black text-yellow-300">
                FEVER x{stats.feverMult.toFixed(2)}
              </span>
            )}
          </div>
        ) : (
          <div className="pointer-events-auto hidden w-64 rounded-2xl border border-slate-700/60 bg-slate-950/75 p-3.5 shadow-xl backdrop-blur-md sm:block">
            <div className="flex items-baseline justify-between">
              <div className="text-2xl font-black text-emerald-400">${stats.cash.toFixed(2)}</div>
              <div className="text-xs font-semibold text-cyan-300">
                ${stats.effectivePricePerKg.toFixed(2)}/kg
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300">
              <span>
                Zone {stats.currentZone}/{stats.totalZones}
              </span>
              <span className="font-bold text-cyan-300">
                {stats.allZonesCleared ? '100% Restored' : `${stats.zoneClearedPct.toFixed(1)}%`}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-cyan-400 transition-all duration-300"
                style={{ width: `${stats.zoneClearedPct}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
              <span className="flex items-center gap-1">
                <Fish className="h-3 w-3 text-amber-300" /> {stats.reefFishCount} reef fish
              </span>
              <span>
                {stats.pendingZoneUnlock
                  ? `Need $${stats.zoneUnlockCost}`
                  : `Expand: $${stats.zoneUnlockCost}`}
              </span>
            </div>
          </div>
        )}

        <div className="pointer-events-auto ml-auto flex flex-wrap items-start justify-end gap-1.5">
          {stats.isPlaying && (
            <>
              <button
                type="button"
                onClick={() =>
                  onSetPov(
                    stats.povMode === 'first'
                      ? 'second'
                      : stats.povMode === 'second'
                        ? 'third'
                        : 'first',
                  )
                }
                title="Cycle POV (V)"
                aria-label="Cycle camera point of view"
                className="flex min-h-[38px] items-center gap-1 rounded-full border border-slate-700/70 bg-slate-950/65 px-2.5 py-1.5 text-[11px] font-bold text-cyan-300 shadow-lg backdrop-blur-md sm:hidden"
              >
                <Eye className="h-3.5 w-3.5" />
                {stats.povMode === 'first' ? '1st' : stats.povMode === 'second' ? '2nd' : '3rd'}
              </button>

              <div className="hidden flex-col items-center sm:flex">
                <div className="flex items-center gap-1 rounded-full border border-slate-700/70 bg-slate-950/65 px-1.5 py-1 shadow-lg backdrop-blur-md">
                  <Eye className="mx-1 h-3.5 w-3.5 text-cyan-400" />
                  {(
                    [
                      { id: 'first', label: '1st', key: '1' },
                      { id: 'second', label: '2nd', key: '2' },
                      { id: 'third', label: '3rd', key: '3' },
                    ] as { id: PovMode; label: string; key: string }[]
                  ).map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => onSetPov(opt.id)}
                      aria-pressed={stats.povMode === opt.id}
                      title={`Switch to ${opt.label} POV (${opt.key})`}
                      className={`rounded-full px-2 py-1 text-[11px] font-bold transition ${
                        stats.povMode === opt.id
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {opt.label} [{opt.key}]
                    </button>
                  ))}
                </div>
                {!stats.isTouchDevice && (
                  <span className="mt-0.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-cyan-300">
                    [V] Cycle POV
                  </span>
                )}
              </div>
            </>
          )}

          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={onCycleCaptain}
              title="Switch Captain (C)"
              aria-label="Switch Captain Character"
              className="flex min-h-[38px] items-center gap-1 rounded-full border border-slate-700/70 bg-slate-950/65 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 shadow-lg backdrop-blur-md hover:border-amber-400"
            >
              <User className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{CAPTAIN_MAP[stats.captainId].name}</span>
            </button>
          </div>

          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={onOpenShop}
              title="Open Shop (B)"
              aria-label="Open Shop (B)"
              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-slate-700/70 bg-slate-950/65 px-3 py-2 text-xs font-semibold text-slate-100 shadow-lg backdrop-blur-md hover:border-cyan-400/60"
            >
              <Anchor className="h-4 w-4 text-cyan-400" />
              <span className="hidden sm:inline">Shop</span>
            </button>
            {!stats.isTouchDevice && (
              <span className="mt-0.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                [B]
              </span>
            )}
          </div>

          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={onOpenJournal}
              title="Open Skills & Log (J)"
              aria-label="Open Skills and Log (J)"
              className="relative flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-slate-700/70 bg-slate-950/65 px-3 py-2 text-xs font-semibold text-slate-100 shadow-lg backdrop-blur-md hover:border-cyan-400/60"
            >
              <BookOpen className="h-4 w-4 text-amber-400" />
              <span className="hidden sm:inline">Skills</span>
              {stats.skillPoints > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-cyan-400 text-[10px] font-black text-slate-950">
                  {stats.skillPoints}
                </span>
              )}
            </button>
            {!stats.isTouchDevice && (
              <span className="mt-0.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                [J]
              </span>
            )}
          </div>

          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={muted}
              title={muted ? 'Unmute Sound (M)' : 'Mute Sound (M)'}
              aria-label={muted ? 'Unmute Sound (M)' : 'Mute Sound (M)'}
              className="flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-slate-700/70 bg-slate-950/65 px-2.5 py-2 text-xs font-semibold text-slate-200 shadow-lg backdrop-blur-md hover:border-cyan-400/60"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
              <span className="hidden md:inline">{muted ? 'Muted' : 'Sound'}</span>
            </button>
            {!stats.isTouchDevice && (
              <span className="mt-0.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                [M]
              </span>
            )}
          </div>

          {fullscreenSupported && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-full border border-slate-700/70 bg-slate-950/65 px-2.5 py-2 text-xs font-semibold text-slate-200 shadow-lg backdrop-blur-md hover:border-cyan-400/60"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4 text-cyan-300" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
              <span className="hidden lg:inline">{isFullscreen ? 'Window' : 'Fullscreen'}</span>
            </button>
          )}

          {stats.isPlaying && (
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={onExitPlay}
                title="Pause / Menu (Esc)"
                aria-label="Pause game (Esc)"
                className="flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-slate-700/70 bg-slate-950/65 px-2.5 py-2 text-xs font-semibold text-slate-200 shadow-lg backdrop-blur-md hover:border-cyan-400/60"
              >
                <Pause className="h-4 w-4" />
                <span className="hidden md:inline">Menu</span>
              </button>
              {!stats.isTouchDevice && (
                <span className="mt-0.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                  [Esc]
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Pause / Entry Card (padded below top bar so short landscape viewports never overlap) */}
      {!stats.isPlaying && !modalOpen && (
        <div
          ref={pauseDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tide-title"
          className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-black/45 px-3 pb-3 pt-24 backdrop-blur-[2px] sm:px-4 sm:pb-4 sm:pt-20"
        >
          <div className="touch-pan-y max-h-[calc(100dvh-7rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-cyan-400/40 bg-slate-950/92 p-4 text-center shadow-2xl sm:p-6">
            <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-400">
              <Waves className="h-6 w-6" />
            </div>
            <h1 id="tide-title" className="text-xl font-black tracking-tight text-slate-100 sm:text-2xl">
              Tide &amp; Salvage
            </h1>
            <p className="mt-1 text-xs text-slate-300 sm:text-sm">
              Skim ocean plastic across 15 reef zones, deploy cargo drones, and bring marine life
              back to crystal waters.
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs sm:hidden">
              <span className="font-bold text-emerald-400">${stats.cash.toFixed(2)}</span>
              <span className="text-slate-600">•</span>
              <span className="font-semibold text-cyan-300">
                Zone {stats.currentZone}/{stats.totalZones} ({stats.zoneClearedPct.toFixed(0)}%)
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onEnterOcean}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:bg-cyan-400"
              >
                <Play className="h-4 w-4 fill-current" />
                {stats.isTouchDevice ? 'Tap to Set Sail' : 'Click to Set Sail'}
              </button>

              <button
                type="button"
                onClick={onOpenShop}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:hidden"
              >
                <Anchor className="h-4 w-4 text-cyan-400" />
                Shop
              </button>

              <button
                type="button"
                onClick={onOpenJournal}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-100 sm:hidden"
              >
                <BookOpen className="h-4 w-4 text-amber-400" />
                Skills
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  {stats.isTouchDevice ? 'HUD & Stick Size' : 'HUD Size'}: {Math.round(hudScale * 100)}%
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeHudScale(hudScale - 0.1)}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-slate-800 text-slate-200"
                    aria-label="Decrease HUD size"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeHudScale(1)}
                    className="min-h-[36px] rounded-lg bg-slate-800 px-2.5 text-[11px] font-bold text-cyan-300"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeHudScale(hudScale + 0.1)}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-slate-800 text-slate-200"
                    aria-label="Increase HUD size"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
                <div className="flex items-center gap-1">
                  {(['first', 'second', 'third'] as PovMode[]).map((m, idx) => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => onSetPov(m)}
                      aria-pressed={stats.povMode === m}
                      className={`min-h-[34px] rounded-md px-2.5 text-[11px] font-bold ${
                        stats.povMode === m
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {m === 'first' ? '1st' : m === 'second' ? '2nd' : '3rd'}
                      {!stats.isTouchDevice ? ` (${idx + 1})` : ''}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-pressed={muted}
                    className="flex min-h-[34px] items-center gap-1 rounded-md bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-200"
                  >
                    {muted ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5 text-rose-400" /> Muted
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-emerald-400" /> Sound
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-live="polite"
                    aria-label={
                      confirmReset
                        ? 'Confirm reset progress and start a new ocean sector'
                        : 'Reset progress and start a new sea'
                    }
                    onClick={() => {
                      if (confirmReset) {
                        setConfirmReset(false);
                        onResetSector();
                      } else {
                        setConfirmReset(true);
                      }
                    }}
                    className={`flex min-h-[38px] items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      confirmReset
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-800 text-rose-300 hover:bg-slate-700'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {confirmReset ? 'Confirm Reset?' : 'New Sea'}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-left text-[11px] text-slate-300">
              <div className="rounded-lg bg-slate-900/90 px-2.5 py-1.5">
                <span className="font-bold text-cyan-300">
                  {stats.isTouchDevice ? 'Left Stick' : 'WASD + Shift'}
                </span>{' '}
                — Sail / Boost
              </div>
              <div className="rounded-lg bg-slate-900/90 px-2.5 py-1.5">
                <span className="font-bold text-cyan-300">
                  {stats.isTouchDevice ? 'Swipe Screen' : 'Mouse + 1/2/3/V'}
                </span>{' '}
                — Camera &amp; POV
              </div>
              <div className="rounded-lg bg-slate-900/90 px-2.5 py-1.5">
                <span className="font-bold text-emerald-300">
                  {stats.isTouchDevice ? 'Dock Prompt' : 'F at Dock'}
                </span>{' '}
                — Recycle Cargo
              </div>
              <div className="rounded-lg bg-slate-900/90 px-2.5 py-1.5">
                <span className="font-bold text-amber-300">
                  {stats.isTouchDevice ? 'Top Buttons' : 'B / J / Q / C'}
                </span>{' '}
                — Shop / Skills / Boost / Captain
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Maritime Contracts & Ocean Hazard Alerts */}
      {stats.isPlaying && !modalOpen && (
        <div className="pointer-events-none fixed top-16 left-2.5 z-20 flex flex-col gap-1.5 sm:left-3">
          {stats.activeContract && (
            <div className="w-60 rounded-xl border border-cyan-500/40 bg-slate-950/75 px-3 py-2 shadow-lg backdrop-blur-md">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                <span>Order • +${stats.activeContract.rewardCash}</span>
                <span className="text-slate-300">{Math.ceil(stats.activeContract.timeRemaining)}s</span>
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-100">
                {stats.activeContract.title}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-cyan-400 transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        (stats.activeContract.progress / Math.max(1, stats.activeContract.target)) * 100,
                      )}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-bold text-cyan-200">
                  {stats.activeContract.progress}/{stats.activeContract.target}
                </span>
              </div>
            </div>
          )}

          {stats.activeOilSlicks > 0 && (
            <div className="w-fit animate-pulse rounded-lg border border-orange-400/60 bg-orange-950/85 px-2.5 py-1 text-[11px] font-bold text-orange-200 shadow-lg backdrop-blur-md">
              OIL SLICK ({stats.activeOilSlicks}) — Skim Over Barrel for Bonus!
            </div>
          )}

          {stats.whirlpoolDistance !== null && (
            <div className="w-fit rounded-lg border border-rose-500/70 bg-rose-950/85 px-2.5 py-1 text-[11px] font-bold text-rose-200 shadow-lg backdrop-blur-md">
              WHIRLPOOL NEARBY ({stats.whirlpoolDistance.toFixed(1)}m) — Graze Outer Rim!
            </div>
          )}
        </div>
      )}

      {/* Bottom Dock & Prompts (elevated above mobile stick/boost on touch viewports) */}
      <div className="relative z-10 flex flex-col items-center gap-2">
        <div className={`flex flex-wrap items-center justify-center gap-2 ${stats.isTouchDevice && stats.isPlaying ? 'mb-16' : ''}`}>
          {stats.isPlaying && holdPct >= 85 && !stats.nearDock && (
            <div className="flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-950/80 px-3 py-1 text-[11px] font-bold text-emerald-200 shadow-lg backdrop-blur-md">
              <Anchor className="h-3.5 w-3.5 text-emerald-400" />
              Dock {Math.round(stats.dockDistance)}m
            </div>
          )}

          {stats.nearDock && stats.holdKg > 0.05 && (
            <button
              type="button"
              onClick={onRecycleAtDock}
              className="pointer-events-auto min-h-[40px] animate-pulse rounded-xl border border-emerald-400/60 bg-emerald-500/25 px-4 py-2 text-xs font-bold text-emerald-100 shadow-lg backdrop-blur-md"
            >
              {stats.isTouchDevice ? 'Tap to Recycle' : 'Press F to Recycle'}{' '}
              {stats.holdKg.toFixed(1)} kg (+$
              {(stats.holdKg * stats.effectivePricePerKg).toFixed(2)})
            </button>
          )}

          {stats.nearRelicDistance !== null && (
            <div className="flex items-center gap-1.5 rounded-full border border-violet-400/50 bg-violet-950/75 px-3 py-1 text-[11px] font-semibold text-violet-200 shadow-lg backdrop-blur-md">
              <Compass className="h-3.5 w-3.5 text-violet-300" />
              Sonar Ping ~{stats.nearRelicDistance.toFixed(1)}m
            </div>
          )}
        </div>

        {/* Mini-Radar during active desktop play (md+ prevents tight clearance against bottom dock) */}
        {stats.isPlaying && !stats.isTouchDevice && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed hidden h-20 w-20 rounded-full border border-cyan-400/35 bg-slate-950/65 shadow-lg backdrop-blur-md md:block"
            style={{
              left: 'max(0.75rem, env(safe-area-inset-left))',
              bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
            }}
          >
            <div className="absolute inset-2 rounded-full border border-dashed border-rose-400/35" />
            <div
              title="Dock"
              className="absolute top-1/2 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400"
            />
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${50 + (stats.boatX / Math.max(1, stats.zoneRadius)) * 38}%`,
                top: `${50 + (stats.boatZ / Math.max(1, stats.zoneRadius)) * 38}%`,
                transform: `translate(-50%, -50%) rotate(${-stats.boatYaw}rad)`,
              }}
            >
              <div className="h-0 w-0 border-x-[4px] border-b-[9px] border-x-transparent border-b-cyan-300 drop-shadow" />
            </div>
          </div>
        )}

        {stats.isPlaying && !stats.isTouchDevice && (
          <div className="pointer-events-auto flex w-full max-w-[min(28rem,calc(100vw-1.5rem))] items-center gap-3 rounded-2xl border border-slate-700/50 bg-slate-950/65 px-3.5 py-2 shadow-xl backdrop-blur-md">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: vessel.color }}
                />
                <span className="truncate text-xs font-bold text-slate-100">{vessel.name}</span>
              </div>
              <div className="text-[10px] text-slate-400">
                {stats.effectiveSkimRate.toFixed(1)} kg/s • {stats.effectiveRadius.toFixed(1)}m boom
              </div>
            </div>

            <div className="w-36 sm:w-44">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className={holdFull ? 'text-rose-400 animate-pulse' : 'text-slate-300'}>
                  {holdFull ? 'HOLD FULL' : 'Hold'}
                </span>
                <span className="text-cyan-300">
                  {stats.holdKg.toFixed(1)}/{stats.holdCapacity.toFixed(1)} kg
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    holdFull ? 'bg-rose-500' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${holdPct}%` }}
                />
              </div>
            </div>

            {hasOverdrive && (
              <button
                type="button"
                onClick={onTriggerOverdrive}
                disabled={stats.overdriveCooldown > 0 || stats.overdriveActive > 0}
                aria-label="Trigger Turbine Overdrive (Q)"
                className="shrink-0 rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 disabled:opacity-50"
              >
                <span className="flex items-center gap-1">
                  <Zap className="h-3 w-3" />
                  {stats.overdriveActive > 0
                    ? `${Math.ceil(stats.overdriveActive)}s`
                    : stats.overdriveCooldown > 0
                      ? `${Math.ceil(stats.overdriveCooldown)}s`
                      : 'Q'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
