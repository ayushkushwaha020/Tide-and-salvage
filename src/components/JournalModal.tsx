import React, { useRef, useState } from 'react';
import { BRANCH_META, RELICS, SKILLS } from '../data/gameData';
import { useModalFocusTrap } from '../hooks/useModalFocusTrap';
import { GameStatsSnapshot, SkillBranch } from '../types/game';
import { Award, BookOpen, Compass, Lock, RotateCcw, Sparkles, X } from 'lucide-react';

interface JournalModalProps {
  stats: GameStatsSnapshot;
  onClose: () => void;
  onBuySkill: (id: string) => void;
  onRespecSkills: () => void;
}

const BRANCHES: SkillBranch[] = ['skimmer', 'logistics', 'reef', 'navigation'];

export const JournalModal: React.FC<JournalModalProps> = ({
  stats,
  onClose,
  onBuySkill,
  onRespecSkills,
}) => {
  const [tab, setTab] = useState<'skills' | 'relics'>('skills');
  const modalRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(modalRef, true);

  return (
    <div
      ref={modalRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sonar-log-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="flex max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-slate-950/95 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/80 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 id="sonar-log-title" className="text-base font-bold text-slate-100 sm:text-lg">
                Captain’s Sonar Log &amp; Skills
              </h2>
              <p className="text-xs text-slate-400">
                Level {stats.level} • {stats.foundRelicIds.length}/{RELICS.length} Relics •{' '}
                {stats.reefFishCount} Reef Fish Thriving
                {!stats.isTouchDevice ? ' • Esc / J to close' : ''}
              </p>
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2" role="tablist" aria-label="Sonar Log Sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'skills'}
              onClick={() => setTab('skills')}
              className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                tab === 'skills'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Skills
                {stats.skillPoints > 0 && (
                  <span className="rounded-full bg-slate-950 px-1.5 text-[10px] text-cyan-300">
                    {stats.skillPoints} SP
                  </span>
                )}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'relics'}
              onClick={() => setTab('relics')}
              className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                tab === 'relics'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5" />
                Relics ({stats.foundRelicIds.length}/{RELICS.length})
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Sonar Log"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="touch-pan-y flex-1 overflow-y-auto p-4 sm:p-6" role="tabpanel">
          {tab === 'skills' ? (
            <div>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
                <div>
                  <div className="text-sm font-semibold text-slate-100">
                    Skill Points: <span className="text-cyan-400">{stats.skillPoints} SP</span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Free respec anytime your cargo hold is empty.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onRespecSkills}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Respec
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                {BRANCHES.map((branch) => {
                  const meta = BRANCH_META[branch];
                  const list = SKILLS.filter((s) => s.branch === branch).sort(
                    (a, b) => a.tier - b.tier,
                  );
                  return (
                    <div
                      key={branch}
                      className={`flex flex-col gap-3 rounded-xl border p-3.5 ${meta.border} ${meta.bg}`}
                    >
                      <div
                        className={`text-center text-xs font-bold uppercase tracking-wider ${meta.accent}`}
                      >
                        {meta.label}
                      </div>
                      {list.map((skill) => {
                        const rank = stats.skills[skill.id] || 0;
                        const isMax = rank >= skill.maxRank;
                        const reqMet = !skill.requires || (stats.skills[skill.requires] || 0) >= 1;
                        const canBuy = reqMet && !isMax && stats.skillPoints >= skill.costPerRank;
                        return (
                          <div
                            key={skill.id}
                            className={`rounded-lg border p-3 ${
                              isMax
                                ? 'border-cyan-400/60 bg-slate-900/90'
                                : reqMet
                                  ? 'border-slate-700 bg-slate-900/80'
                                  : 'border-slate-800/80 bg-slate-950/60 opacity-65'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold uppercase text-slate-400">
                                {skill.tier === 3 ? 'Capstone' : `Tier ${skill.tier}`}
                              </span>
                              <span className="text-[11px] font-semibold text-cyan-300">
                                {rank}/{skill.maxRank}
                              </span>
                            </div>
                            <div className="mt-1 text-sm font-bold text-slate-100">{skill.name}</div>
                            <p className="mt-1 text-xs leading-snug text-slate-300">
                              {skill.description}
                            </p>
                            <button
                              type="button"
                              onClick={() => onBuySkill(skill.id)}
                              disabled={!canBuy}
                              className={`mt-2.5 min-h-[44px] w-full rounded-md py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                                isMax
                                  ? 'bg-cyan-500/20 text-cyan-300 cursor-default'
                                  : canBuy
                                    ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {isMax ? (
                                'Mastered'
                              ) : !reqMet ? (
                                <span className="flex items-center justify-center gap-1">
                                  <Lock className="h-3 w-3" /> Locked
                                </span>
                              ) : (
                                `Learn (${skill.costPerRank} SP)`
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {RELICS.map((r) => {
                const found = stats.foundRelicIds.includes(r.id);
                return (
                  <div
                    key={r.id}
                    className={`rounded-xl border p-4 ${
                      found
                        ? 'border-cyan-500/40 bg-slate-900/80'
                        : 'border-slate-800 bg-slate-900/30 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: found ? r.color : '#334155' }}
                        />
                        <span className="font-bold text-slate-100">
                          {found ? r.name : '??? Sunken Relic'}
                        </span>
                      </div>
                      {found && <Award className="h-4 w-4 text-cyan-400" />}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      {found
                        ? r.lore
                        : 'Skim dense plastic patches completely to uncover sunken relics.'}
                    </p>
                    <div className="mt-3 flex items-center gap-3 text-[11px] font-semibold">
                      <span className="text-emerald-400">+${r.rewardCash}</span>
                      <span className="text-amber-300">+{r.rewardXp} XP</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
