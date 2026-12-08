import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { HUD } from './components/HUD';
import { JournalModal } from './components/JournalModal';
import { MobileControls } from './components/MobileControls';
import { ShopModal } from './components/ShopModal';
import { ToastFeed } from './components/ToastFeed';
import { OceanScene } from './engine/OceanScene';
import {
  CaptainId,
  DockUpgradeId,
  DroneUpgradeId,
  GameStatsSnapshot,
  PovMode,
  ToastItem,
  UpgradeId,
  VesselId,
} from './types/game';

const HUD_SCALE_KEY = 'tide_salvage_hud_scale';

const INITIAL_STATS: GameStatsSnapshot = {
  cash: 0,
  totalEarned: 0,
  totalKgRecycled: 0,
  holdKg: 0,
  holdCapacity: 6.0,
  zoneClearedPct: 0,
  currentZone: 1,
  totalZones: 15,
  zoneUnlockCost: 200,
  pendingZoneUnlock: false,
  allZonesCleared: false,
  level: 1,
  xp: 0,
  xpToNext: 40,
  skillPoints: 0,
  captainId: 'coastal_skipper',
  equippedVessel: 'skiff',
  unlockedVessels: ['skiff'],
  upgrades: { hold: 0, boom: 0, turbine: 0, recycle: 0, engine: 0 },
  dockUpgrades: { lighthouseBeacon: 0, solarArray: 0, compactorCrane: 0 },
  hasDrone: false,
  droneUpgrades: { droneSpeed: 0, droneHold: 0, droneBonus: 0 },
  droneFleet: [],
  droneStateLabel: 'Standby at Dock',
  droneCarryKg: 0,
  droneCycles: 0,
  skills: {},
  foundRelicIds: [],
  nearDock: true,
  nearRelicDistance: null,
  overdriveActive: 0,
  overdriveCooldown: 0,
  feverMult: 1.0,
  feverRemaining: 0,
  activeOilSlicks: 0,
  whirlpoolDistance: null,
  activeContract: null,
  isPlaying: false,
  isTouchDevice:
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches ||
      ('ontouchstart' in window && window.innerWidth < 1024)),
  povMode: 'third',
  effectiveSkimRate: 1.4,
  effectiveRadius: 1.9,
  effectivePricePerKg: 1.2,
  effectiveSpeed: 7.2,
  reefFishCount: 4,
  skimCombo: 0,
  boatX: 0,
  boatZ: 7.5,
  boatYaw: Math.PI,
  zoneRadius: 24,
  dockDistance: 7.5,
};

function readInitialHudScale(): number {
  try {
    const raw = localStorage.getItem(HUD_SCALE_KEY);
    if (!raw) return 0.95;
    const val = parseFloat(raw);
    return Number.isFinite(val) ? Math.max(0.7, Math.min(1.3, val)) : 0.95;
  } catch {
    return 0.95;
  }
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OceanScene | null>(null);
  const toastIdRef = useRef(1);
  const resumeAfterModalRef = useRef(false);

  const [stats, setStats] = useState<GameStatsSnapshot>(INITIAL_STATS);
  const [liveTouchDevice, setLiveTouchDevice] = useState<boolean>(INITIAL_STATS.isTouchDevice);
  const [modal, setModal] = useState<'shop' | 'journal' | null>(null);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hudScale, setHudScale] = useState<number>(readInitialHudScale);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);
  const fullscreenSupported =
    typeof document !== 'undefined' &&
    !isStandalone &&
    Boolean(
      document.fullscreenEnabled ||
        (document as Document & { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled,
    );

  const pushToast = (toast: Omit<ToastItem, 'id'>) => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  };

  useEffect(() => {
    if (!mountRef.current) return;
    try {
      const game = new OceanScene(mountRef.current, {
        onStatsUpdate: setStats,
        onToast: pushToast,
        onOpenModal: (next) => {
          setModal((prev) => {
            if (prev === next) {
              if (resumeAfterModalRef.current) {
                resumeAfterModalRef.current = false;
                sceneRef.current?.requestPlay(liveTouchDevice);
              }
              return null;
            }
            return next;
          });
        },
        onToggleMute: () => {
          const next = !soundEngine.isMuted();
          soundEngine.setMuted(next);
          setMuted(next);
        },
        onContextLostChange: setContextLost,
      });
      sceneRef.current = game;
      return () => {
        game.dispose();
        sceneRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'WebGL could not be initialized on this browser.',
      );
      return undefined;
    }
  }, []);

  useEffect(() => {
    const checkTouch = () => {
      const next =
        window.matchMedia?.('(pointer: coarse)').matches ||
        ('ontouchstart' in window && window.innerWidth < 1024);
      setLiveTouchDevice(Boolean(next));
    };
    window.addEventListener('resize', checkTouch);
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', checkTouch);
    return () => {
      window.removeEventListener('resize', checkTouch);
      mq?.removeEventListener?.('change', checkTouch);
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setModalOpen(modal !== null);
  }, [modal]);

  useEffect(() => {
    const onFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, []);

  const closeModal = useCallback(() => {
    setModal(null);
    if (resumeAfterModalRef.current) {
      resumeAfterModalRef.current = false;
      sceneRef.current?.requestPlay(liveTouchDevice);
    }
  }, [liveTouchDevice]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && modal !== null) closeModal();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [modal, closeModal]);

  const handleToggleFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else if (root.requestFullscreen) {
        await root.requestFullscreen();
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
      }
    } catch {
      pushToast({
        title: 'Fullscreen Blocked',
        subtitle: 'Browser prevented fullscreen transition.',
        tone: 'amber',
      });
    }
  };

  const handleChangeHudScale = (next: number) => {
    const clamped = Math.round(Math.max(0.7, Math.min(1.3, next)) * 100) / 100;
    setHudScale(clamped);
    try {
      localStorage.setItem(HUD_SCALE_KEY, String(clamped));
    } catch {
      // ignore
    }
  };

  const handleTouchMove = useCallback((x: number, y: number) => {
    sceneRef.current?.setTouchMove(x, y);
  }, []);
  const handleTouchLook = useCallback((dx: number, dy: number) => {
    sceneRef.current?.addTouchLook(dx, dy);
  }, []);
  const handleTouchBoost = useCallback((active: boolean) => {
    sceneRef.current?.setTouchBoost(active);
  }, []);
  const handleTriggerOverdrive = useCallback(() => {
    sceneRef.current?.triggerOverdrive();
  }, []);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-slate-950">
      <div ref={mountRef} className="h-full w-full touch-none" aria-label="3D Ocean Viewport" />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-rose-500/40 bg-slate-900 p-6">
            <h1 className="text-lg font-bold text-rose-300">3D Graphics Unavailable</h1>
            <p className="mt-2 text-xs text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {contextLost && !webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-6 text-center backdrop-blur-sm">
          <div className="max-w-sm rounded-2xl border border-cyan-500/40 bg-slate-900 p-6 shadow-2xl">
            <h2 className="text-base font-bold text-cyan-300">3D Graphics Paused</h2>
            <p className="mt-2 text-xs text-slate-300">
              Your device temporarily paused WebGL graphics. Progress is saved automatically.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              Restore View
            </button>
          </div>
        </div>
      )}

      {liveTouchDevice && stats.isPlaying && modal === null && (
        <MobileControls
          stats={{ ...stats, isTouchDevice: liveTouchDevice }}
          hudScale={hudScale}
          onTouchMove={handleTouchMove}
          onTouchLook={handleTouchLook}
          onTouchBoost={handleTouchBoost}
          onTriggerOverdrive={handleTriggerOverdrive}
        />
      )}

      <HUD
        stats={{ ...stats, isTouchDevice: liveTouchDevice }}
        muted={muted}
        isFullscreen={isFullscreen}
        fullscreenSupported={fullscreenSupported}
        hudScale={hudScale}
        modalOpen={modal !== null}
        onEnterOcean={() => sceneRef.current?.requestPlay(liveTouchDevice)}
        onExitPlay={() => sceneRef.current?.exitPlay()}
        onOpenShop={() => {
          resumeAfterModalRef.current = stats.isPlaying;
          sceneRef.current?.exitPlay();
          setModal('shop');
        }}
        onOpenJournal={() => {
          resumeAfterModalRef.current = stats.isPlaying;
          sceneRef.current?.exitPlay();
          setModal('journal');
        }}
        onToggleMute={() => {
          const next = !muted;
          soundEngine.setMuted(next);
          setMuted(next);
        }}
        onToggleFullscreen={handleToggleFullscreen}
        onChangeHudScale={handleChangeHudScale}
        onRecycleAtDock={() => sceneRef.current?.recycleAtDock()}
        onTriggerOverdrive={() => sceneRef.current?.triggerOverdrive()}
        onResetSector={() => sceneRef.current?.resetSave()}
        onSetPov={(m: PovMode) => sceneRef.current?.setPovMode(m)}
        onCycleCaptain={() => sceneRef.current?.cycleCaptain()}
      />

      <ToastFeed toasts={toasts} />

      {modal === 'shop' && (
        <ShopModal
          stats={{ ...stats, isTouchDevice: liveTouchDevice }}
          onClose={closeModal}
          onSelectCaptain={(id: CaptainId) => sceneRef.current?.setCaptain(id)}
          onBuyOrEquipVessel={(id: VesselId) => sceneRef.current?.buyOrEquipVessel(id)}
          onBuyUpgrade={(id: UpgradeId) => sceneRef.current?.buyUpgrade(id)}
          onBuyDockUpgrade={(id: DockUpgradeId) => sceneRef.current?.buyDockUpgrade(id)}
          onBuyDrone={() => sceneRef.current?.buyDrone()}
          onBuyDroneUpgrade={(id: DroneUpgradeId, unitIdx?: number) =>
            sceneRef.current?.buyDroneUpgrade(id, unitIdx)
          }
        />
      )}

      {modal === 'journal' && (
        <JournalModal
          stats={{ ...stats, isTouchDevice: liveTouchDevice }}
          onClose={closeModal}
          onBuySkill={(id: string) => sceneRef.current?.buySkill(id)}
          onRespecSkills={() => sceneRef.current?.respecSkills()}
        />
      )}
    </main>
  );
}

export default App;
