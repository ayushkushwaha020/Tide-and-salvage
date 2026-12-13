import React, { useRef } from 'react';
import {
  CAPTAINS,
  DOCK_UPGRADES,
  DRONE_PURCHASE_COST,
  DRONE_UPGRADES,
  getUpgradeCost,
  UPGRADES,
  VESSELS,
} from '../data/gameData';
import { useModalFocusTrap } from '../hooks/useModalFocusTrap';
import {
  CaptainId,
  DockUpgradeId,
  DroneUpgradeId,
  GameStatsSnapshot,
  UpgradeId,
  VesselId,
} from '../types/game';
import { Anchor, Bot, Check, Compass, Lock, Ship, User, Wrench, X } from 'lucide-react';
import { VesselIcon } from './VesselIcon';

interface ShopModalProps {
  stats: GameStatsSnapshot;
  onClose: () => void;
  onSelectCaptain: (id: CaptainId) => void;
  onBuyOrEquipVessel: (id: VesselId) => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onBuyDockUpgrade: (id: DockUpgradeId) => void;
  onBuyDrone: () => void;
  onBuyDroneUpgrade: (id: DroneUpgradeId, unitIndex?: number) => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  stats,
  onClose,
  onSelectCaptain,
  onBuyOrEquipVessel,
  onBuyUpgrade,
  onBuyDockUpgrade,
  onBuyDrone,
  onBuyDroneUpgrade,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(modalRef, true);

  return (
    <div
      ref={modalRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="marina-shop-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="flex max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-slate-950/95 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/80 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
              <Anchor className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 id="marina-shop-title" className="text-base font-bold text-slate-100 sm:text-lg">
                Marina Salvage Shipyard
              </h2>
              <p className="text-xs text-slate-400">
                Zone {stats.currentZone}/{stats.totalZones} • Expands on clear ($
                {stats.zoneUnlockCost})
                {!stats.isTouchDevice ? ' • Press Esc or B to close' : ''}
              </p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-right sm:px-4">
              <div className="text-[10px] font-medium uppercase tracking-wider text-emerald-300">
                Available Cash
              </div>
              <div className="text-base font-bold text-emerald-400 sm:text-lg">
                ${stats.cash.toFixed(2)}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Shipyard"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-b border-slate-800/80 bg-slate-900/40 px-4 py-2.5 text-xs sm:grid-cols-4 sm:px-6">
          <div className="text-slate-400">
            Skim Rate:{' '}
            <span className="font-semibold text-cyan-300">
              {stats.effectiveSkimRate.toFixed(1)} kg/s
            </span>
          </div>
          <div className="text-slate-400">
            Boom Span:{' '}
            <span className="font-semibold text-amber-300">
              {stats.effectiveRadius.toFixed(1)} m
            </span>
          </div>
          <div className="text-slate-400">
            Hold Cap:{' '}
            <span className="font-semibold text-slate-100">
              {stats.holdCapacity.toFixed(1)} kg
            </span>
          </div>
          <div className="text-slate-400">
            Payout:{' '}
            <span className="font-semibold text-emerald-300">
              ${stats.effectivePricePerKg.toFixed(2)}/kg
            </span>
          </div>
        </div>

        <div className="touch-pan-y grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-4 sm:p-6 lg:grid-cols-2">
          <div className="space-y-6">
            <div>
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <User className="h-4 w-4" />
                Change Captain Character
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CAPTAINS.map((cap) => {
                  const active = stats.captainId === cap.id;
                  return (
                    <button
                      type="button"
                      key={cap.id}
                      onClick={() => onSelectCaptain(cap.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-3 w-3 rounded-full border border-white/40"
                            style={{ backgroundColor: cap.swatchHex }}
                          />
                          <span className="text-xs font-bold text-slate-100">{cap.name}</span>
                        </div>
                        {active && (
                          <span className="rounded bg-cyan-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[10px] text-slate-400">{cap.tagline}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
                <Ship className="h-4 w-4" />
                Salvage Vessels
              </div>
              <div className="space-y-2.5">
              {VESSELS.map((v) => {
                const owned = stats.unlockedVessels.includes(v.id);
                const equipped = stats.equippedVessel === v.id;
                const canAfford = stats.cash >= v.cost;
                return (
                  <div
                    key={v.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                      equipped
                        ? 'border-cyan-400/70 bg-cyan-500/10'
                        : 'border-slate-800 bg-slate-900/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-slate-950/90 shadow-inner"
                        style={{ borderColor: `${v.color}55` }}
                      >
                        <VesselIcon vesselId={v.id} className="h-8 w-8" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-100">{v.name}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              v.isMotorized
                                ? 'bg-cyan-500/15 text-cyan-300'
                                : 'bg-amber-500/10 text-amber-300/90'
                            }`}
                          >
                            {v.isMotorized ? 'Motorized' : 'Manual'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{v.tagline}</p>
                        <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-slate-300">
                          <span>{v.skimKgPerSec.toFixed(1)} kg/s</span>
                          <span>•</span>
                          <span>{v.skimRadius.toFixed(1)}m boom</span>
                          <span>•</span>
                          <span>{v.speed.toFixed(1)} m/s</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBuyOrEquipVessel(v.id)}
                      disabled={!owned && !canAfford}
                      className={`min-h-[44px] shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                        equipped
                          ? 'border border-cyan-400/40 bg-cyan-500/20 text-cyan-300 cursor-default'
                          : owned
                            ? 'bg-slate-700 text-white hover:bg-slate-600'
                            : canAfford
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {equipped ? (
                        <span className="flex items-center gap-1">
                          <Check className="h-3.5 w-3.5" /> Active
                        </span>
                      ) : owned ? (
                        'Launch'
                      ) : (
                        <span className="flex items-center gap-1">
                          {!canAfford && <Lock className="h-3 w-3" />}
                          ${v.cost.toLocaleString()}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
                <Wrench className="h-4 w-4" />
                Skimmer Upgrades
              </div>
              <div className="space-y-2.5">
                {UPGRADES.map((up) => {
                  const lvl = stats.upgrades[up.id] || 0;
                  const isMax = lvl >= up.maxLevel;
                  const cost = getUpgradeCost(up, lvl);
                  const canAfford = stats.cash >= cost && !isMax;
                  return (
                    <div
                      key={up.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-100">{up.name}</span>
                          <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-amber-300">
                            Lv {lvl}/{up.maxLevel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{up.description}</p>
                        <div className="mt-1 text-[11px] text-cyan-300">
                          Current: <span className="font-semibold">{up.unitLabel(lvl)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onBuyUpgrade(up.id)}
                        disabled={!canAfford}
                        className={`min-h-[44px] shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                          isMax
                            ? 'border border-amber-500/30 bg-slate-800 text-amber-400 cursor-default'
                            : canAfford
                              ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {isMax ? 'MAXED' : `$${cost.toLocaleString()}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                <Bot className="h-4 w-4" />
                Autonomous Skimmer Drones ({stats.droneFleet.length} Unlocked)
              </div>
              <div className="space-y-3">
                {stats.droneFleet.map((unit, unitIdx) => {
                  const fleetScale = Math.pow(2, unitIdx);
                  const totalLvl =
                    (unit.droneSpeed || 0) + (unit.droneHold || 0) + (unit.droneBonus || 0);
                  const needsInitialUpgrade = unitIdx > 0 && totalLvl === 0;
                  const allMaxed = DRONE_UPGRADES.every(
                    (up) => (unit[up.id] || 0) >= up.maxLevel,
                  );

                  return (
                    <div
                      key={unitIdx}
                      className="space-y-2 rounded-xl border border-emerald-500/35 bg-emerald-950/15 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-100">
                            Skimmer Drone #{unitIdx + 1}
                          </span>
                          <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] text-emerald-300">
                            {unitIdx === 0
                              ? `1x Upgrades (${stats.droneCycles} cycles)`
                              : `${fleetScale}x Upgrade Cost`}
                          </span>
                          {needsInitialUpgrade && (
                            <span className="rounded border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-200">
                              Upgrade to Lv 1 to Launch
                            </span>
                          )}
                        </div>
                        {allMaxed && (
                          <span className="rounded border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                            MAXED
                          </span>
                        )}
                      </div>

                      {DRONE_UPGRADES.map((up) => {
                        const lvl = unit[up.id] || 0;
                        const isMax = lvl >= up.maxLevel;
                        const cost = getUpgradeCost(up, lvl, fleetScale);
                        const canAfford = stats.cash >= cost && !isMax;
                        return (
                          <div
                            key={up.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-slate-100">{up.name}</span>
                                <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-emerald-300">
                                  Lv {lvl}/{up.maxLevel}
                                </span>
                              </div>
                              <div className="mt-1 text-[11px] text-emerald-300">
                                Current: <span className="font-semibold">{up.unitLabel(lvl)}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onBuyDroneUpgrade(up.id, unitIdx)}
                              disabled={!canAfford}
                              className={`min-h-[40px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                                isMax
                                  ? 'border border-amber-500/30 bg-slate-800 text-amber-400 cursor-default'
                                  : canAfford
                                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {isMax ? 'MAXED' : `$${cost.toLocaleString()}`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}

                {(() => {
                  const nextIdx = stats.droneFleet.length;
                  const prevUnit = nextIdx > 0 ? stats.droneFleet[nextIdx - 1] : null;
                  const prevMaxed =
                    !prevUnit ||
                    DRONE_UPGRADES.every((up) => (prevUnit[up.id] || 0) >= up.maxLevel);
                  const isFirst = nextIdx === 0;
                  const nextCost = isFirst ? DRONE_PURCHASE_COST : 0;
                  const canUnlock = prevMaxed && stats.cash >= nextCost;

                  return (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-3.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-100">
                            {isFirst
                              ? 'Hydrofoil Cargo Drone #1'
                              : `Unlock Drone #${nextIdx + 1} (${Math.pow(2, nextIdx)}x Upgrades)`}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-300">
                          {isFirst
                            ? 'Shuttles plastic from your barge to the Recycling Dock; unlocks unlimited follow-on drones.'
                            : prevMaxed
                              ? 'Free fleet slot unlocked! Buy an initial upgrade (at double price) to launch it.'
                              : `Upgrade Drone #${nextIdx} to max on all stats to unlock Drone #${nextIdx + 1}.`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onBuyDrone}
                        disabled={!canUnlock}
                        className={`min-h-[44px] shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                          canUnlock
                            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {!prevMaxed
                          ? 'Locked (Max Prev)'
                          : nextCost === 0
                            ? 'UNLOCK FREE'
                            : `$${nextCost}`}
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Compass className="h-4 w-4" />
                Harbor Dock &amp; Lighthouse Upgrades
              </div>
              <div className="space-y-2.5">
                {DOCK_UPGRADES.map((up) => {
                  const lvl = stats.dockUpgrades[up.id] || 0;
                  const isMax = lvl >= up.maxLevel;
                  const cost = getUpgradeCost(up, lvl);
                  const canAfford = stats.cash >= cost && !isMax;
                  return (
                    <div
                      key={up.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-100">{up.name}</span>
                          <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-amber-300">
                            Lv {lvl}/{up.maxLevel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{up.description}</p>
                        <div className="mt-1 text-[11px] text-amber-300">
                          Current: <span className="font-semibold">{up.unitLabel(lvl)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onBuyDockUpgrade(up.id)}
                        disabled={!canAfford}
                        className={`min-h-[44px] shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                          isMax
                            ? 'border border-amber-500/30 bg-slate-800 text-amber-400 cursor-default'
                            : canAfford
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {isMax ? 'MAXED' : `$${cost.toLocaleString()}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
