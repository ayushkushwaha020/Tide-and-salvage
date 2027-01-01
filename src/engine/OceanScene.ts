import * as THREE from 'three';
import { soundEngine } from '../audio/soundEngine';
import { publishRiftTelemetry } from './riftTelemetry';
import {
  CAPTAINS,
  CAPTAIN_MAP,
  DEBRIS_TIER_META,
  DOCK_UPGRADE_MAP,
  DRONE_PURCHASE_COST,
  DRONE_UPGRADE_MAP,
  getUpgradeCost,
  getZoneUnlockCost,
  SAVE_KEY,
  SKILL_MAP,
  TOTAL_ZONES,
  UPGRADE_MAP,
  VESSEL_MAP,
  xpNeededForLevel,
} from '../data/gameData';
import {
  CaptainId,
  DebrisTier,
  DockUpgradeId,
  DroneUpgradeId,
  GameStatsSnapshot,
  MaritimeContractSnapshot,
  PovMode,
  RelicInstance,
  ToastItem,
  UpgradeId,
  VesselId,
} from '../types/game';
import { buildOceanEnvironment, OceanEnvironmentProps, SalvageBoatRig } from './boatAndProps';
import { createOceanWaterTexture, createOceanWaveBumpTexture } from './proceduralTextures';
import { SeaHazardManager } from './seaHazard';
import {
  DOCK_CLEAR_RADIUS,
  DOCK_INTERACT_RADIUS,
  DOCK_POS,
  generateRelics,
  getVisibleZones,
  getZoneBounds,
  OceanDebrisField,
  ZoneFieldData,
} from './oceanField';
import { DroneState, SkimmerDrone } from './SkimmerDrone';

export interface SaveState {
  version: number;
  cash: number;
  totalEarned: number;
  totalKgRecycled: number;
  holdKg: number;
  currentZone: number;
  pendingZoneUnlock: boolean;
  allZonesCleared: boolean;
  level: number;
  xp: number;
  skillPoints: number;
  equippedVessel: VesselId;
  unlockedVessels: VesselId[];
  captainId?: CaptainId;
  upgrades: Record<UpgradeId, number>;
  dockUpgrades?: Record<DockUpgradeId, number>;
  hasDrone: boolean;
  droneUpgrades: Record<DroneUpgradeId, number>;
  droneFleet?: Record<DroneUpgradeId, number>[];
  droneCycles: number;
  droneState: DroneState;
  droneCarryKg: number;
  droneTripsInCycle: number;
  droneCarriedInCycleKg: number;
  skills: Record<string, number>;
  foundRelicIds: string[];
  revealedRelicIds: string[];
  zoneMass: Record<number, number[]>;
}

interface SplashParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  colorHex: number;
}

interface RenderedZoneSlot {
  plasticMesh: THREE.InstancedMesh;
  drumMesh: THREE.InstancedMesh;
  crateMesh: THREE.InstancedMesh;
}

function disposeObjectTree(root: THREE.Object3D) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      obj.dispose();
    }
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
      if (obj.geometry) geos.add(obj.geometry);
      if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
      else if (obj.material) mats.add(obj.material);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

export class OceanScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private animFrameId = 0;
  private clock = new THREE.Clock();

  private readonly isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches ||
      ('ontouchstart' in window && window.innerWidth < 1024));
  private readonly isLowPowerMobile =
    typeof window !== 'undefined' && (window.innerWidth < 768 || this.isTouchDevice);

  // World & Data
  private field: OceanDebrisField;
  private currentZone = 1;
  private pendingZoneUnlock = false;
  private allZonesCleared = false;
  private relics: RelicInstance[] = [];
  private relicMeshes = new Map<string, { group: THREE.Group; beacon: THREE.Mesh }>();
  private envProps!: OceanEnvironmentProps;
  private buoyGroup = new THREE.Group();
  private oceanMesh!: THREE.Mesh;
  private oceanMat!: THREE.MeshLambertMaterial | THREE.MeshPhongMaterial;
  private oceanTex!: THREE.CanvasTexture;
  private oceanBumpTex: THREE.CanvasTexture | null = null;
  private skyMesh!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private sunLight!: THREE.DirectionalLight;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private bestRunSec: number | null = null;

  // Shared debris assets + 3-zone render window
  private plasticGeo!: THREE.BufferGeometry;
  private drumGeo!: THREE.BufferGeometry;
  private crateGeo!: THREE.BufferGeometry;
  private debrisMat!: THREE.MeshLambertMaterial;
  private renderedZones = new Map<number, RenderedZoneSlot>();
  private bobUniforms = { uTime: { value: 0 } };
  private oceanZoneUniforms = {
    uInnerClearR: { value: 9.0 },
    uOuterZoneR: { value: 24.0 },
    uCleanFrac: { value: 0.0 },
    uAllCleared: { value: 0.0 },
  };
  private dummy = new THREE.Object3D();

  // Scratch vectors (zero per-frame heap allocations)
  private readonly _fwd = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _move = new THREE.Vector3();
  private readonly _desiredPos = new THREE.Vector3();
  private readonly _desiredLook = new THREE.Vector3();
  private readonly _pColor = new THREE.Color();

  // Boat, Drone & Camera
  private boatRig = new SalvageBoatRig();
  private drone = new SkimmerDrone();
  private povMode: PovMode = 'third';
  private boatPos = new THREE.Vector3(-10.5, 0, 2.0);
  private camYaw = 0.35;
  private camPitch = -0.26;
  private boatYaw = 0.35;
  private camPosSmooth = new THREE.Vector3(-13.2, 4.6, 8.8);
  private camLookSmooth = new THREE.Vector3(-10.5, 0.5, 2.0);

  // Inputs & Lifecycle
  private keys = new Set<string>();
  private pointerLocked = false;
  private touchPlayActive = false;
  private modalOpen = false;
  private contextLost = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchBoost = false;
  private isMovingNow = false;
  private isBoostingNow = false;
  private isSkimmingNow = false;
  private currentTurnRate = 0;

  // Particles (pre-allocated compact pool)
  private particles: SplashParticle[] = [];
  private particleCount = 0;
  private particleMesh!: THREE.InstancedMesh;
  private readonly MAX_PARTICLES = 180;
  private hasInteracted = false;

  // Pre-allocated update option bags
  private readonly _boatUpdateOpts = {
    speedNorm: 0,
    turnRate: 0,
    holdRatio: 0,
    skimRadius: 1.9,
    isSkimming: false,
    overdrive: false,
    firstPerson: false,
  };
  private readonly _droneUpdateOpts = {
    enabled: false,
    speed: 6.5,
    perTripCapacity: 3,
    boatX: 0,
    boatZ: 0,
    holdKg: 0,
    onPickupFromHold: (req: number) => this.droneOnPickup(req),
    onDeliverToDock: (kg: number) => this.droneOnDeliver(kg),
    onCycleBonus: () => this.droneOnBonus(),
  };

  // Economy & Progression
  private cash = 0;
  private totalEarned = 0;
  private totalKgRecycled = 0;
  private holdKg = 0;
  private holdBonusKg = 0;
  private level = 1;
  private xp = 0;
  private skillPoints = 0;
  private captainId: CaptainId = 'coastal_skipper';
  private equippedVessel: VesselId = 'skiff';
  private unlockedVessels: Set<VesselId> = new Set(['skiff']);
  private upgrades: Record<UpgradeId, number> = {
    hold: 0,
    boom: 0,
    turbine: 0,
    recycle: 0,
    engine: 0,
  };
  private dockUpgrades: Record<DockUpgradeId, number> = {
    lighthouseBeacon: 0,
    solarArray: 0,
    compactorCrane: 0,
  };
  private hasDrone = false;
  private droneUpgrades: Record<DroneUpgradeId, number> = {
    droneSpeed: 0,
    droneHold: 0,
    droneBonus: 0,
  };
  private droneFleet: Record<DroneUpgradeId, number>[] = [];
  private extraDrones: SkimmerDrone[] = [];
  private skills: Record<string, number> = {};
  private foundRelicIds = new Set<string>();

  // Timers & Addictive Loops
  private overdriveActive = 0;
  private overdriveCooldown = 0;
  private feverMult = 1.0;
  private feverTimer = 0;
  private sessionPlaySeconds = 0;
  private seaHazards = new SeaHazardManager();
  private activeContract: (MaritimeContractSnapshot & { kind: 'skim' | 'recycle' | 'combo' }) | null =
    null;
  private contractCooldown = 3.0;
  private contractCounter = 0;
  private sanctuaryAccum = 0;
  private skimCombo = 0;
  private skimComboTimer = 0;
  private skimComboTickTimer = 0;
  private dragOrbitActive = false;
  private lastActiveCoral = -1;
  private lastActiveFish = -1;
  private lastShadowX = Number.NaN;
  private lastShadowZ = Number.NaN;
  private saveTimer = 0;
  private uiSyncTimer = 0;
  private relicCheckTimer = 0;
  private wakeTimer = 0;
  private mobileFrameAccum = 0;
  private clearedPctCache = 0;
  private lastEmittedActive = false;
  private lastQuotaToastAt = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Bound drone callbacks
  private readonly droneOnPickup = (reqKg: number) => {
    const take = Math.min(this.holdKg, reqKg);
    this.holdKg = Math.max(0, this.holdKg - take);
    return take;
  };
  private readonly droneOnDeliver = (kg: number) => {
    const earned = kg * this.getEffectivePricePerKg() * this.feverMult;
    this.cash += earned;
    this.totalEarned += earned;
    this.totalKgRecycled += kg;
    this.advanceContract('recycle', kg);
    this.grantXp(kg * 3.0);
    soundEngine.playRecycle();
    this.checkZoneCompletion();
  };
  private readonly droneOnBonus = () => {
    const bonus = Math.round(14 * (1 + (this.droneUpgrades.droneBonus || 0) * 0.18));
    this.cash += bonus;
    this.totalEarned += bonus;
    soundEngine.playUpgrade();
    this.onToast({
      title: 'Drone Eco-Bounty!',
      subtitle: `2-trip sorting cycle completed • +$${bonus}`,
      tone: 'cyan',
    });
    this.checkZoneCompletion();
  };

  private onStatsUpdate: (stats: GameStatsSnapshot) => void;
  private onToast: (toast: Omit<ToastItem, 'id'>) => void;
  private onOpenModal: (modal: 'shop' | 'journal' | null) => void;
  private onToggleMute?: () => void;
  private onContextLostChange?: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    callbacks: {
      onStatsUpdate: (stats: GameStatsSnapshot) => void;
      onToast: (toast: Omit<ToastItem, 'id'>) => void;
      onOpenModal: (modal: 'shop' | 'journal' | null) => void;
      onToggleMute?: () => void;
      onContextLostChange?: (lost: boolean) => void;
    },
  ) {
    this.container = container;
    this.onStatsUpdate = callbacks.onStatsUpdate;
    this.onToast = callbacks.onToast;
    this.onOpenModal = callbacks.onOpenModal;
    this.onToggleMute = callbacks.onToggleMute;
    this.onContextLostChange = callbacks.onContextLostChange;

    const saved = this.loadSave();
    let revealedIds: string[] = [];
    if (saved) {
      this.cash = saved.cash;
      this.totalEarned = saved.totalEarned;
      this.totalKgRecycled = saved.totalKgRecycled;
      this.holdKg = saved.holdKg;
      this.currentZone = saved.currentZone;
      this.pendingZoneUnlock = saved.pendingZoneUnlock;
      this.allZonesCleared = saved.allZonesCleared;
      this.level = saved.level;
      this.xp = saved.xp;
      this.skillPoints = saved.skillPoints;
      this.equippedVessel = saved.equippedVessel;
      this.unlockedVessels = new Set(saved.unlockedVessels);
      if (saved.captainId) this.captainId = saved.captainId;
      this.upgrades = saved.upgrades;
      if (saved.dockUpgrades) this.dockUpgrades = saved.dockUpgrades;
      this.hasDrone = saved.hasDrone;
      this.droneUpgrades = saved.droneUpgrades;
      this.droneFleet =
        saved.droneFleet && saved.droneFleet.length > 0
          ? saved.droneFleet
          : saved.hasDrone
            ? [{ ...saved.droneUpgrades }]
            : [];
      if (this.droneFleet.length > 0) {
        this.hasDrone = true;
        this.droneUpgrades = { ...this.droneFleet[0] };
      }
      this.drone.restoreState(
        saved.droneState,
        saved.droneCarryKg,
        saved.droneTripsInCycle,
        saved.droneCycles,
        saved.droneCarriedInCycleKg,
      );
      this.skills = saved.skills;
      this.foundRelicIds = new Set(saved.foundRelicIds);
      revealedIds = saved.revealedRelicIds;
      this.field = new OceanDebrisField(saved.zoneMass);
    } else {
      this.field = new OceanDebrisField();
    }

    this.relics = generateRelics(Array.from(this.foundRelicIds), revealedIds, this.field);
    this.clearedPctCache = this.field.getZoneClearedPct(this.currentZone);

    const w = container.clientWidth || window.innerWidth || 360;
    const h = container.clientHeight || window.innerHeight || 640;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isLowPowerMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.isLowPowerMobile ? 1.15 : 1.5),
    );
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x7dd3fc, 0.0038);

    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.2, 560);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.buildSkyLightsAndOcean();
    this.envProps = buildOceanEnvironment(this.scene);
    this.initDebrisAssets();
    this.clearCompletedZonesUpTo(this.allZonesCleared ? TOTAL_ZONES : this.currentZone - 1);
    this.syncRenderedZones();
    this.rebuildZoneBuoys();
    this.buildRelicMeshes();
    this.buildParticlePool();

    this.boatRig.setVessel(this.equippedVessel);
    this.boatRig.setCaptain(this.captainId);
    this.boatRig.root.position.copy(this.boatPos);
    this.scene.add(this.boatRig.root);
    this.scene.add(this.drone.root);
    this.syncExtraDrones();
    this.scene.add(this.seaHazards.root);
    this.scene.add(this.buoyGroup);
    this.envProps.updateDockTier(
      this.dockUpgrades.lighthouseBeacon,
      this.dockUpgrades.solarArray,
      this.dockUpgrades.compactorCrane,
    );
    this.seaHazards.reset(getZoneBounds(this.currentZone).outerRadius);
    this.rollNewContract();

    this.bindEvents();
    this.checkZoneCompletion();
    this.emitStats();
    this.animate();
  }

  private sanitizeFinite(val: unknown, fallback: number, min = 0, max = 1e12): number {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Math.max(min, Math.min(max, val));
  }

  private loadSave(): SaveState | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw) as Record<string, unknown>;
      if (!p || typeof p !== 'object' || Array.isArray(p)) return null;

      const equippedVessel: VesselId =
        typeof p.equippedVessel === 'string' &&
        Object.prototype.hasOwnProperty.call(VESSEL_MAP, p.equippedVessel)
          ? (p.equippedVessel as VesselId)
          : 'skiff';

      const unlockedSet = new Set<VesselId>(['skiff', equippedVessel]);
      if (Array.isArray(p.unlockedVessels)) {
        for (const v of p.unlockedVessels) {
          if (typeof v === 'string' && Object.prototype.hasOwnProperty.call(VESSEL_MAP, v)) {
            unlockedSet.add(v as VesselId);
          }
        }
      }

      const upgrades: Record<UpgradeId, number> = {
        hold: 0,
        boom: 0,
        turbine: 0,
        recycle: 0,
        engine: 0,
      };
      if (p.upgrades && typeof p.upgrades === 'object') {
        const rawU = p.upgrades as Record<string, unknown>;
        for (const id of Object.keys(upgrades) as UpgradeId[]) {
          upgrades[id] = Math.floor(this.sanitizeFinite(rawU[id], 0, 0, UPGRADE_MAP[id].maxLevel));
        }
      }

      const droneUpgrades: Record<DroneUpgradeId, number> = {
        droneSpeed: 0,
        droneHold: 0,
        droneBonus: 0,
      };
      if (p.droneUpgrades && typeof p.droneUpgrades === 'object') {
        const rawD = p.droneUpgrades as Record<string, unknown>;
        for (const id of Object.keys(droneUpgrades) as DroneUpgradeId[]) {
          droneUpgrades[id] = Math.floor(
            this.sanitizeFinite(rawD[id], 0, 0, DRONE_UPGRADE_MAP[id].maxLevel),
          );
        }
      }

      const droneFleet: Record<DroneUpgradeId, number>[] = [];
      if (Array.isArray(p.droneFleet)) {
        for (const item of p.droneFleet) {
          if (!item || typeof item !== 'object') continue;
          const rawItem = item as Record<string, unknown>;
          const u: Record<DroneUpgradeId, number> = {
            droneSpeed: 0,
            droneHold: 0,
            droneBonus: 0,
          };
          for (const id of Object.keys(u) as DroneUpgradeId[]) {
            u[id] = Math.floor(
              this.sanitizeFinite(rawItem[id], 0, 0, DRONE_UPGRADE_MAP[id].maxLevel),
            );
          }
          droneFleet.push(u);
        }
      }

      const skills: Record<string, number> = {};
      if (p.skills && typeof p.skills === 'object') {
        const rawS = p.skills as Record<string, unknown>;
        for (const id of Object.keys(SKILL_MAP)) {
          if (Object.prototype.hasOwnProperty.call(rawS, id)) {
            const rank = Math.floor(this.sanitizeFinite(rawS[id], 0, 0, SKILL_MAP[id].maxRank));
            if (rank > 0) skills[id] = rank;
          }
        }
      }

      const zoneMass: Record<number, number[]> = {};
      if (p.zoneMass && typeof p.zoneMass === 'object') {
        const rawZ = p.zoneMass as Record<string, unknown>;
        for (let z = 1; z <= TOTAL_ZONES; z++) {
          const arr = rawZ[String(z)];
          if (Array.isArray(arr)) {
            zoneMass[z] = arr.map((v) =>
              typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 1,
            );
          }
        }
      }

      const rawDS = p.droneState;
      const droneState: DroneState =
        rawDS === 'idle' ||
        rawDS === 'to_boat' ||
        rawDS === 'to_dock' ||
        rawDS === 'returning_bonus'
          ? rawDS
          : 'idle';

      const dockUpgrades: Record<DockUpgradeId, number> = {
        lighthouseBeacon: 0,
        solarArray: 0,
        compactorCrane: 0,
      };
      if (p.dockUpgrades && typeof p.dockUpgrades === 'object') {
        const rawM = p.dockUpgrades as Record<string, unknown>;
        for (const id of Object.keys(dockUpgrades) as DockUpgradeId[]) {
          dockUpgrades[id] = Math.floor(
            this.sanitizeFinite(rawM[id], 0, 0, DOCK_UPGRADE_MAP[id].maxLevel),
          );
        }
      }

      const captainId: CaptainId =
        typeof p.captainId === 'string' &&
        Object.prototype.hasOwnProperty.call(CAPTAIN_MAP, p.captainId)
          ? (p.captainId as CaptainId)
          : 'coastal_skipper';

      return {
        version: 1,
        cash: this.sanitizeFinite(p.cash, 0),
        totalEarned: this.sanitizeFinite(p.totalEarned, 0),
        totalKgRecycled: this.sanitizeFinite(p.totalKgRecycled, 0),
        holdKg: this.sanitizeFinite(p.holdKg, 0),
        currentZone: Math.floor(this.sanitizeFinite(p.currentZone, 1, 1, TOTAL_ZONES)),
        pendingZoneUnlock: Boolean(p.pendingZoneUnlock),
        allZonesCleared: Boolean(p.allZonesCleared),
        level: Math.floor(this.sanitizeFinite(p.level, 1, 1, 200)),
        xp: this.sanitizeFinite(p.xp, 0),
        skillPoints: Math.floor(this.sanitizeFinite(p.skillPoints, 0, 0, 1000)),
        equippedVessel,
        unlockedVessels: Array.from(unlockedSet),
        captainId,
        upgrades,
        dockUpgrades,
        hasDrone: Boolean(p.hasDrone) || droneFleet.length > 0,
        droneUpgrades: droneFleet[0] ?? droneUpgrades,
        droneFleet,
        droneCycles: Math.floor(this.sanitizeFinite(p.droneCycles, 0)),
        droneState,
        droneCarryKg: this.sanitizeFinite(p.droneCarryKg, 0),
        droneTripsInCycle: Math.floor(this.sanitizeFinite(p.droneTripsInCycle, 0, 0, 2)),
        droneCarriedInCycleKg: this.sanitizeFinite(p.droneCarriedInCycleKg, 0),
        skills,
        foundRelicIds: Array.isArray(p.foundRelicIds)
          ? p.foundRelicIds.filter((x): x is string => typeof x === 'string')
          : [],
        revealedRelicIds: Array.isArray(p.revealedRelicIds)
          ? p.revealedRelicIds.filter((x): x is string => typeof x === 'string')
          : [],
        zoneMass,
      };
    } catch {
      return null;
    }
  }

  public saveGame() {
    this.hasInteracted = true;
    try {
      const zoneMass: Record<number, number[]> = {};
      for (const [z, data] of this.field.zones.entries()) {
        const arr = new Array<number>(data.mass.length);
        for (let i = 0; i < data.mass.length; i++) arr[i] = Math.round(data.mass[i] * 1000) / 1000;
        zoneMass[z] = arr;
      }
      const state: SaveState = {
        version: 1,
        cash: Math.round(this.cash * 100) / 100,
        totalEarned: Math.round(this.totalEarned * 100) / 100,
        totalKgRecycled: Math.round(this.totalKgRecycled * 1000) / 1000,
        holdKg: Math.round(this.holdKg * 1000) / 1000,
        currentZone: this.currentZone,
        pendingZoneUnlock: this.pendingZoneUnlock,
        allZonesCleared: this.allZonesCleared,
        level: this.level,
        xp: Math.round(this.xp * 100) / 100,
        skillPoints: this.skillPoints,
        equippedVessel: this.equippedVessel,
        unlockedVessels: Array.from(this.unlockedVessels),
        captainId: this.captainId,
        upgrades: { ...this.upgrades },
        dockUpgrades: { ...this.dockUpgrades },
        hasDrone: this.hasDrone,
        droneUpgrades: { ...this.droneUpgrades },
        droneFleet: this.droneFleet.map((u) => ({ ...u })),
        droneCycles: this.drone.cyclesCompleted,
        droneState: this.drone.state,
        droneCarryKg: Math.round(this.drone.carryKg * 1000) / 1000,
        droneTripsInCycle: this.drone.tripsInCycle,
        droneCarriedInCycleKg: Math.round(this.drone.getCarriedInCycleKg() * 1000) / 1000,
        skills: { ...this.skills },
        foundRelicIds: Array.from(this.foundRelicIds),
        revealedRelicIds: this.relics
          .filter((r) => r.revealed && !r.collected)
          .map((r) => r.def.id),
        zoneMass,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      const now = performance.now();
      if (now - this.lastQuotaToastAt > 30000) {
        this.lastQuotaToastAt = now;
        this.onToast({
          title: 'Auto-Save Skipped',
          subtitle: 'Browser storage is full or restricted.',
          tone: 'rose',
        });
      }
    }
  }

  public resetSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore
    }
    this.cash = 0;
    this.totalEarned = 0;
    this.totalKgRecycled = 0;
    this.holdKg = 0;
    this.holdBonusKg = 0;
    this.currentZone = 1;
    this.pendingZoneUnlock = false;
    this.allZonesCleared = false;
    this.level = 1;
    this.xp = 0;
    this.skillPoints = 0;
    this.equippedVessel = 'skiff';
    this.unlockedVessels = new Set(['skiff']);
    this.upgrades = { hold: 0, boom: 0, turbine: 0, recycle: 0, engine: 0 };
    this.dockUpgrades = { lighthouseBeacon: 0, solarArray: 0, compactorCrane: 0 };
    this.envProps?.updateDockTier(0, 0, 0);
    this.seaHazards.reset(getZoneBounds(1).outerRadius);
    this.feverMult = 1.0;
    this.feverTimer = 0;
    this.sessionPlaySeconds = 0;
    this.rollNewContract();
    this.hasDrone = false;
    this.droneUpgrades = { droneSpeed: 0, droneHold: 0, droneBonus: 0 };
    this.droneFleet = [];
    this.syncExtraDrones();
    this.drone.reset();
    this.skills = {};
    this.foundRelicIds.clear();
    this.overdriveActive = 0;
    this.overdriveCooldown = 0;
    this.sanctuaryAccum = 0;
    this.skimCombo = 0;
    this.skimComboTimer = 0;
    this.skimComboTickTimer = 0;
    this.lastActiveCoral = -1;
    this.lastActiveFish = -1;
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchBoost = false;
    this.isSkimmingNow = false;
    this.dragOrbitActive = false;
    this.hasInteracted = true;
    this.particleCount = 0;
    if (this.particleMesh) this.particleMesh.count = 0;

    this.field = new OceanDebrisField();
    this.relics = generateRelics([], [], this.field);
    this.clearedPctCache = 0;

    this.boatPos.set(-10.5, 0, 2.0);
    this.boatYaw = 0.35;
    this.camYaw = 0.35;
    this.camPitch = -0.26;
    this.camPosSmooth.set(-13.2, 4.6, 8.8);
    this.camLookSmooth.set(-10.5, 0.5, 2.0);

    this.boatRig.setVessel(this.equippedVessel);
    for (const { group, beacon } of this.relicMeshes.values()) {
      this.scene.remove(group, beacon);
      disposeObjectTree(group);
      disposeObjectTree(beacon);
    }
    this.relicMeshes.clear();
    this.buildRelicMeshes();

    for (const slot of this.renderedZones.values()) {
      this.scene.remove(slot.plasticMesh, slot.drumMesh, slot.crateMesh);
      slot.plasticMesh.dispose();
      slot.drumMesh.dispose();
      slot.crateMesh.dispose();
    }
    this.renderedZones.clear();
    this.syncRenderedZones();
    this.rebuildZoneBuoys();

    this.emitStats();
    this.onToast({
      title: 'Fresh Ocean Sector',
      subtitle: 'Zone 1 ready. Steer through floating plastic to clean the reef!',
      tone: 'cyan',
    });
  }

  private buildSkyLightsAndOcean() {
    const sunDir = new THREE.Vector3(55, 48, 42).normalize();
    const skyGeo = new THREE.SphereGeometry(360, 28, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        sunDir: { value: sunDir },
        uCycle: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 sunDir;
        uniform float uCycle;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 dayHorizon = vec3(0.72, 0.92, 0.98);
          vec3 dayZenith = vec3(0.08, 0.34, 0.68);
          vec3 goldHorizon = vec3(0.99, 0.72, 0.48);
          vec3 goldZenith = vec3(0.18, 0.28, 0.56);
          vec3 horizon = mix(dayHorizon, goldHorizon, uCycle);
          vec3 zenith = mix(dayZenith, goldZenith, uCycle);
          vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.72, h));
          // Volumetric-look layered voxel sky clouds
          vec2 cloudUv = vDir.xz / max(0.14, vDir.y + 0.16);
          float c1 = sin(cloudUv.x * 1.3 + uCycle * 1.1) * cos(cloudUv.y * 1.1 - uCycle * 0.7);
          float c2 = sin(cloudUv.x * 2.9 - cloudUv.y * 2.2) * 0.45;
          float cMask = smoothstep(0.30, 0.80, c1 * 0.65 + c2 * 0.35) * smoothstep(0.04, 0.24, h) * (1.0 - smoothstep(0.55, 0.9, h));
          vec3 cCol = mix(vec3(0.98, 0.99, 1.0), vec3(1.0, 0.86, 0.74), uCycle);
          col = mix(col, cCol, cMask * 0.56);
          float sun = max(dot(normalize(vDir), sunDir), 0.0);
          col += mix(vec3(1.0, 0.92, 0.72), vec3(1.0, 0.66, 0.36), uCycle) * pow(sun, 9.0) * (0.52 + 0.2 * uCycle);
          col += vec3(1.0, 0.97, 0.88) * smoothstep(0.995, 0.9992, sun) * 1.65;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMat = skyMat;
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyMesh);

    this.scene.add(new THREE.HemisphereLight(0xf0f9ff, 0x0f172a, 1.38));

    const coolFill = new THREE.DirectionalLight(0x7dd3fc, 0.68);
    coolFill.position.set(-32, 16, -24);
    this.scene.add(coolFill);

    const sun = new THREE.DirectionalLight(0xfffbeb, 2.3);
    sun.position.copy(sunDir).multiplyScalar(64);
    sun.castShadow = true;
    const shadowSize = this.isLowPowerMobile ? 512 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.near = 8;
    sun.shadow.camera.far = 160;
    const d = this.isLowPowerMobile ? 24 : 32;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vP;
          void main(){
            vec3 sky = mix(vec3(0.84, 0.94, 1.0), vec3(0.18, 0.56, 0.94), clamp(vP.y * 1.4, 0.0, 1.0));
            vec3 sea = vec3(0.06, 0.36, 0.48);
            gl_FragColor = vec4(vP.y >= 0.0 ? sky : mix(vec3(0.55, 0.82, 0.92), sea, clamp(-vP.y * 2.0, 0.0, 1.0)), 1.0);
          }
        `,
      }),
    );
    envScene.add(envSky);
    this.envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.78;
    envSky.geometry.dispose();
    (envSky.material as THREE.Material).dispose();
    pmrem.dispose();

    const oceanGeo = new THREE.PlaneGeometry(900, 900, 1, 1);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanTex = createOceanWaterTexture();
    if (this.isLowPowerMobile) {
      this.oceanMat = new THREE.MeshLambertMaterial({
        color: 0x0c7890,
        map: this.oceanTex,
      });
    } else {
      this.oceanBumpTex = createOceanWaveBumpTexture();
      this.oceanMat = new THREE.MeshPhongMaterial({
        color: 0x0c7890,
        map: this.oceanTex,
        bumpMap: this.oceanBumpTex,
        bumpScale: 0.09,
        specular: 0x38bdf8,
        shininess: 38,
      });
    }

    // Minecraft-shader-inspired water surface: spatial clear-to-muddy transition + Fresnel & caustics
    this.oceanMat.customProgramCacheKey = () =>
      this.isLowPowerMobile ? 'mc-ocean-shader-mob-v3' : 'mc-ocean-shader-hq-v3';
    this.oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.bobUniforms.uTime;
      shader.uniforms.uSunDir = { value: sunDir };
      shader.uniforms.uInnerClearR = this.oceanZoneUniforms.uInnerClearR;
      shader.uniforms.uOuterZoneR = this.oceanZoneUniforms.uOuterZoneR;
      shader.uniforms.uCleanFrac = this.oceanZoneUniforms.uCleanFrac;
      shader.uniforms.uAllCleared = this.oceanZoneUniforms.uAllCleared;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vOceanWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vOceanWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform vec3 uSunDir;
          uniform float uInnerClearR;
          uniform float uOuterZoneR;
          uniform float uCleanFrac;
          uniform float uAllCleared;
          varying vec3 vOceanWorldPos;`,
        )
        .replace(
          '#include <tonemapping_fragment>',
          `vec2 wXZ = vOceanWorldPos.xz;
          float rDist = length(wXZ);
          float enterZone = smoothstep(uInnerClearR - 3.5, uInnerClearR + 4.0, rDist);
          float pastZone = smoothstep(uOuterZoneR - 2.5, uOuterZoneR + 3.0, rDist);
          float zoneDirt = (1.0 - uCleanFrac * 0.85) * enterZone;
          float dirtFactor = (1.0 - uAllCleared) * clamp(mix(zoneDirt, 1.0, pastZone), 0.0, 1.0);
          vec3 murkyWater = vec3(0.06, 0.11, 0.07);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, murkyWater, dirtFactor * 0.80);

          float w1 = sin(wXZ.x * 0.48 + sin(wXZ.y * 0.31) + uTime * 1.45) * cos(wXZ.y * 0.44 - uTime * 1.15);
          float w2 = sin((wXZ.x * 0.72 - wXZ.y * 0.64) + cos(wXZ.x * 0.35) - uTime * 1.9);
          float caustic = smoothstep(0.32, 0.95, 0.5 + 0.28 * w1 + 0.22 * w2);
          vec3 viewDirW = normalize(cameraPosition - vOceanWorldPos);
          // Calibrated to Roblox SmoothWaterFSUnified Fresnel reflection curve: clamp(0.78 - 2.5*dot, 0, 1) + 0.30
          float rbxFresnel = (clamp(0.78 - 2.5 * abs(viewDirW.y), 0.0, 1.0) + 0.30) * 0.48;
          vec3 skyTint = mix(vec3(0.42, 0.78, 0.98), vec3(0.20, 0.26, 0.20), dirtFactor);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, skyTint, rbxFresnel * (1.0 - 0.35 * dirtFactor));
          gl_FragColor.rgb += vec3(0.08, 0.26, 0.32) * caustic * (0.36 * (1.0 - dirtFactor * 0.78));
          vec3 waveN = normalize(vec3(w1 * 0.11, 1.0, w2 * 0.11));
          vec3 halfV = normalize(uSunDir + viewDirW);
          float sunGlint = pow(max(dot(waveN, halfV), 0.0), 54.0) * (0.38 + 0.48 * caustic);
          gl_FragColor.rgb += vec3(1.0, 0.95, 0.82) * sunGlint * (0.24 * (1.0 - dirtFactor * 0.7));
          float dockDist = rDist;
          float foamRing = smoothstep(0.65, 0.0, abs(dockDist - 4.9 + sin(atan(wXZ.y, wXZ.x) * 8.0 + uTime * 2.0) * 0.16));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.75, 0.92, 1.0), foamRing * 0.38);
          #include <tonemapping_fragment>`,
        );
    };
    this.oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
    this.oceanMesh.receiveShadow = true;
    this.scene.add(this.oceanMesh);
  }

  private initDebrisAssets() {
    this.plasticGeo = new THREE.CylinderGeometry(0.12, 0.2, 0.48, 7);
    this.plasticGeo.rotateZ(Math.PI / 2);
    this.drumGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.72, 10);
    this.drumGeo.rotateZ(Math.PI / 2);
    this.crateGeo = new THREE.BoxGeometry(0.62, 0.36, 0.62);

    this.debrisMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.debrisMat.customProgramCacheKey = () => 'ocean-debris-bob-v1';
    this.debrisMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.bobUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = vec3( position );
          #ifdef USE_INSTANCING
            vec3 instC = instanceMatrix[3].xyz;
            float bob = sin(uTime * 2.2 + instC.x * 0.35 + instC.z * 0.28) * 0.08;
            transformed.y += bob;
          #endif`,
        );
    };
  }

  private syncRenderedZones() {
    const visible = getVisibleZones(this.currentZone);
    const visSet = new Set(visible);

    for (const [z, slot] of this.renderedZones.entries()) {
      if (!visSet.has(z)) {
        this.scene.remove(slot.plasticMesh, slot.drumMesh, slot.crateMesh);
        slot.plasticMesh.dispose();
        slot.drumMesh.dispose();
        slot.crateMesh.dispose();
        this.renderedZones.delete(z);
      }
    }

    for (const z of visible) {
      if (this.renderedZones.has(z)) continue;
      const data = this.field.zones.get(z);
      if (!data || data.count === 0) continue;

      const plasticMesh = new THREE.InstancedMesh(this.plasticGeo, this.debrisMat, data.count);
      const drumMesh = new THREE.InstancedMesh(this.drumGeo, this.debrisMat, data.count);
      const crateMesh = new THREE.InstancedMesh(this.crateGeo, this.debrisMat, data.count);
      plasticMesh.frustumCulled = false;
      drumMesh.frustumCulled = false;
      crateMesh.frustumCulled = false;

      const c = new THREE.Color();
      for (let i = 0; i < data.count; i++) {
        const tier = data.tier[i] as DebrisTier;
        if (tier !== 0) {
          c.setHex(DEBRIS_TIER_META[tier].colorHex);
          plasticMesh.setColorAt(i, c);
          drumMesh.setColorAt(i, c);
          crateMesh.setColorAt(i, c);
        } else {
          c.setHex(i % 3 === 0 ? 0x38bdf8 : i % 3 === 1 ? 0xf8fafc : 0x22d3ee);
          plasticMesh.setColorAt(i, c);
          c.setHex(i % 2 === 0 ? 0xef4444 : 0xf97316);
          drumMesh.setColorAt(i, c);
          c.setHex(0xb45309);
          crateMesh.setColorAt(i, c);
        }
      }
      if (plasticMesh.instanceColor) plasticMesh.instanceColor.needsUpdate = true;
      if (drumMesh.instanceColor) drumMesh.instanceColor.needsUpdate = true;
      if (crateMesh.instanceColor) crateMesh.instanceColor.needsUpdate = true;

      const slot: RenderedZoneSlot = { plasticMesh, drumMesh, crateMesh };
      this.renderedZones.set(z, slot);
      const maxCleared = this.allZonesCleared ? TOTAL_ZONES : this.currentZone - 1;
      if (z <= maxCleared) {
        this.field.clearZone(z);
      }
      this.updateAllDebrisForZone(data, slot);
      this.scene.add(plasticMesh, drumMesh, crateMesh);
    }
  }

  private updateSingleDebris(data: ZoneFieldData, slot: RenderedZoneSlot, idx: number) {
    const m = data.mass[idx];
    const k = data.kind[idx];
    if (m <= 0.001) {
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      slot.plasticMesh.setMatrixAt(idx, this.dummy.matrix);
      slot.drumMesh.setMatrixAt(idx, this.dummy.matrix);
      slot.crateMesh.setMatrixAt(idx, this.dummy.matrix);
      return;
    }

    const ratio = Math.max(0.4, m / data.initialMass[idx]);
    this.dummy.position.set(data.posX[idx], 0.08, data.posZ[idx]);
    this.dummy.rotation.set(0, data.yaw[idx], 0);
    this.dummy.scale.set(ratio, ratio, ratio);
    this.dummy.updateMatrix();

    if (k === 0) {
      slot.plasticMesh.setMatrixAt(idx, this.dummy.matrix);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      slot.drumMesh.setMatrixAt(idx, this.dummy.matrix);
      slot.crateMesh.setMatrixAt(idx, this.dummy.matrix);
    } else if (k === 1) {
      slot.drumMesh.setMatrixAt(idx, this.dummy.matrix);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      slot.plasticMesh.setMatrixAt(idx, this.dummy.matrix);
      slot.crateMesh.setMatrixAt(idx, this.dummy.matrix);
    } else {
      slot.crateMesh.setMatrixAt(idx, this.dummy.matrix);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      slot.plasticMesh.setMatrixAt(idx, this.dummy.matrix);
      slot.drumMesh.setMatrixAt(idx, this.dummy.matrix);
    }
  }

  private updateAllDebrisForZone(data: ZoneFieldData, slot: RenderedZoneSlot) {
    for (let i = 0; i < data.count; i++) this.updateSingleDebris(data, slot, i);
    slot.plasticMesh.instanceMatrix.needsUpdate = true;
    slot.drumMesh.instanceMatrix.needsUpdate = true;
    slot.crateMesh.instanceMatrix.needsUpdate = true;
  }

  private rebuildZoneBuoys() {
    disposeObjectTree(this.buoyGroup);
    while (this.buoyGroup.children.length > 0) this.buoyGroup.remove(this.buoyGroup.children[0]);

    const { outerRadius } = getZoneBounds(this.currentZone);
    const buoyCount = Math.min(48, Math.max(18, Math.round((outerRadius * 2 * Math.PI) / 9)));
    const buoyGeo = new THREE.CylinderGeometry(0.18, 0.3, 0.9, 8);
    const buoyMat = new THREE.MeshLambertMaterial({ color: 0xf43f5e });
    const mesh = new THREE.InstancedMesh(buoyGeo, buoyMat, buoyCount);
    mesh.frustumCulled = false;

    for (let i = 0; i < buoyCount; i++) {
      const a = (i / buoyCount) * Math.PI * 2;
      this.dummy.position.set(Math.cos(a) * outerRadius, 0.3, Math.sin(a) * outerRadius);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.buoyGroup.add(mesh);
  }

  private buildRelicMeshes() {
    for (const r of this.relics) {
      if (r.collected) continue;
      const group = new THREE.Group();
      group.position.set(r.x, 0.45, r.z);

      const geo =
        r.def.shape === 'ring'
          ? new THREE.TorusGeometry(0.28, 0.08, 10, 20)
          : r.def.shape === 'chest'
            ? new THREE.BoxGeometry(0.45, 0.32, 0.35)
            : r.def.shape === 'compass'
              ? new THREE.CylinderGeometry(0.28, 0.28, 0.1, 16)
              : new THREE.OctahedronGeometry(0.3, 0);

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshLambertMaterial({
          color: r.def.color,
          emissive: r.def.color,
          emissiveIntensity: 0.45,
        }),
      );
      group.add(mesh);
      group.visible = r.revealed;
      this.scene.add(group);

      const beaconGeo = new THREE.CylinderGeometry(0.08, 0.25, 16, 10, 1, true);
      beaconGeo.translate(0, 8, 0);
      const beacon = new THREE.Mesh(
        beaconGeo,
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      beacon.position.set(r.x, 0, r.z);
      beacon.visible = false;
      this.scene.add(beacon);

      this.relicMeshes.set(r.def.id, { group, beacon });
    }
  }

  private buildParticlePool() {
    const geo = new THREE.BoxGeometry(0.14, 0.1, 0.14);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, this.MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._pColor.setHex(0xffffff);
    this.particles = [];
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      this.particles.push({
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        colorHex: 0xffffff,
      });
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, this._pColor);
    }
    this.particleCount = 0;
    this.particleMesh.count = 0;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  // --- Computed Stats ---

  public getHoldCapacity(): number {
    const holdLvl = this.upgrades.hold || 0;
    const skillRank = this.skills.log_barge || 0;
    return 6.0 * Math.pow(1.45, holdLvl) * (1 + skillRank * 0.2);
  }

  public getEffectiveSkimRate(): number {
    const base = VESSEL_MAP[this.equippedVessel].skimKgPerSec;
    const upg = 1 + (this.upgrades.turbine || 0) * 0.25;
    const sk = 1 + (this.skills.skim_vortex || 0) * 0.15;
    const od = this.overdriveActive > 0 ? 2.8 : 1.0;
    return base * upg * sk * od;
  }

  public getEffectiveRadius(): number {
    const base = VESSEL_MAP[this.equippedVessel].skimRadius;
    const upg = 1 + (this.upgrades.boom || 0) * 0.12;
    const sk = 1 + (this.skills.skim_wide || 0) * 0.12;
    const od = this.overdriveActive > 0 ? 1.45 : 1.0;
    return base * upg * sk * od;
  }

  public getEffectivePricePerKg(): number {
    const base = 1.2 + (this.upgrades.recycle || 0) * 0.4;
    const sk = 1 + (this.skills.reef_bounty || 0) * 0.15;
    const solarMult = 1 + (this.dockUpgrades.solarArray || 0) * 0.18;
    return base * sk * solarMult;
  }

  public setCaptain(id: CaptainId) {
    const def = CAPTAIN_MAP[id];
    if (!def) return;
    this.captainId = id;
    this.boatRig.setCaptain(id);
    soundEngine.playUpgrade();
    this.onToast({
      title: `Captain Switched: ${def.name}`,
      subtitle: def.tagline,
      tone: 'cyan',
    });
    this.saveGame();
    this.emitStats();
  }

  public cycleCaptain() {
    const idx = CAPTAINS.findIndex((c) => c.id === this.captainId);
    const next = CAPTAINS[(idx + 1) % CAPTAINS.length];
    this.setCaptain(next.id);
  }

  public buyDockUpgrade(id: DockUpgradeId) {
    const def = DOCK_UPGRADE_MAP[id];
    if (!def) return;
    const cur = this.dockUpgrades[id] || 0;
    const cost = getUpgradeCost(def, cur);
    if (cur >= def.maxLevel || this.cash < cost) return;
    this.cash -= cost;
    this.dockUpgrades[id] = cur + 1;
    this.envProps.updateDockTier(
      this.dockUpgrades.lighthouseBeacon,
      this.dockUpgrades.solarArray,
      this.dockUpgrades.compactorCrane,
    );
    soundEngine.playRelic();
    this.onToast({
      title: `${def.name} Lv ${cur + 1}!`,
      subtitle: 'Harbor Recycling Dock upgraded!',
      tone: 'emerald',
    });
    this.saveGame();
    this.emitStats();
  }

  public getEffectiveSpeed(): number {
    const base = VESSEL_MAP[this.equippedVessel].speed;
    return base * (1 + (this.upgrades.engine || 0) * 0.1);
  }

  private clearCompletedZonesUpTo(maxClearedZone: number) {
    for (let z = 1; z <= maxClearedZone; z++) {
      if (this.field.clearZone(z)) {
        const data = this.field.zones.get(z);
        const slot = this.renderedZones.get(z);
        if (data && slot) this.updateAllDebrisForZone(data, slot);
      }
    }
  }

  private checkZoneCompletion() {
    if (this.currentZone >= TOTAL_ZONES) {
      if (!this.allZonesCleared && this.field.snapTinyRemainderIfComplete(this.currentZone)) {
        this.clearCompletedZonesUpTo(TOTAL_ZONES - 1);
        const data = this.field.zones.get(this.currentZone);
        const slot = this.renderedZones.get(this.currentZone);
        if (data && slot) this.updateAllDebrisForZone(data, slot);
        this.clearedPctCache = 100;
        this.allZonesCleared = true;
        const runSec = Math.round(this.sessionPlaySeconds);
        if (this.bestRunSec === null || runSec < this.bestRunSec) this.bestRunSec = runSec;
        soundEngine.playRelic();
        this.onToast({
          title: 'All 15 Ocean Zones Restored!',
          subtitle: 'Coral reef ecosystem fully thriving!',
          tone: 'emerald',
        });
        this.syncRiftTelemetry();
        this.saveGame();
        this.emitStats();
      }
      return;
    }

    if (!this.pendingZoneUnlock) {
      if (!this.field.snapTinyRemainderIfComplete(this.currentZone)) return;
      this.clearCompletedZonesUpTo(this.currentZone - 1);
      const data = this.field.zones.get(this.currentZone);
      const slot = this.renderedZones.get(this.currentZone);
      if (data && slot) this.updateAllDebrisForZone(data, slot);
      this.clearedPctCache = 100;
      this.pendingZoneUnlock = true;
      this.saveGame();
    }

    const unlockCost = getZoneUnlockCost(this.currentZone);
    if (this.pendingZoneUnlock && this.cash >= unlockCost) {
      this.cash -= unlockCost;
      this.pendingZoneUnlock = false;
      this.clearCompletedZonesUpTo(this.currentZone);
      this.currentZone += 1;
      this.syncRenderedZones();
      this.rebuildZoneBuoys();
      this.seaHazards.reset(getZoneBounds(this.currentZone).outerRadius);
      this.clearedPctCache = this.field.getZoneClearedPct(this.currentZone);
      soundEngine.playRelic();
      this.onToast({
        title: `Zone ${this.currentZone} Reef Opened!`,
        subtitle: 'Buoy perimeter expanded into deeper waters.',
        tone: 'emerald',
      });
      this.syncRiftTelemetry();
      this.saveGame();
      this.emitStats();
      return;
    }

    // Softlock prevention if cash < unlockCost with zero salvage/income left
    if (
      this.pendingZoneUnlock &&
      this.cash < unlockCost &&
      this.holdKg <= 0.05 &&
      this.drone.carryKg < 0.05 &&
      (this.skills.reef_sanctuary || 0) < 1 &&
      !this.field.hasRemainingMassUpTo(this.currentZone)
    ) {
      const { outerRadius } = getZoneBounds(this.currentZone);
      const hasRelic = this.relics.some(
        (r) => !r.collected && Math.hypot(r.x, r.z) <= outerRadius,
      );
      if (!hasRelic) {
        this.pendingZoneUnlock = false;
        this.clearCompletedZonesUpTo(this.currentZone);
        this.currentZone += 1;
        this.syncRenderedZones();
        this.rebuildZoneBuoys();
        this.clearedPctCache = this.field.getZoneClearedPct(this.currentZone);
        soundEngine.playRelic();
        this.onToast({
          title: 'Marine Grant: Next Zone Opened!',
          subtitle: 'Eco-council waived the buoy expansion fee.',
          tone: 'emerald',
        });
        this.saveGame();
        this.emitStats();
      }
    }
  }

  // --- UI Actions ---

  public setModalOpen(open: boolean) {
    this.modalOpen = open;
    if (open) {
      this.keys.clear();
      this.touchBoost = false;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.dragOrbitActive = false;
    }
    this.emitStats();
  }

  public setPovMode(mode: PovMode) {
    this.povMode = mode;
    this.emitStats();
  }

  public requestPlay(preferTouch = false) {
    soundEngine.unlock();
    this.hasInteracted = true;
    this.touchPlayActive = true;
    this.emitStats();
    if (preferTouch || this.isTouchDevice || typeof this.renderer.domElement.requestPointerLock !== 'function') {
      return;
    }
    try {
      const res = this.renderer.domElement.requestPointerLock() as unknown;
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {
          this.touchPlayActive = true;
          this.emitStats();
        });
      }
    } catch {
      this.touchPlayActive = true;
      this.emitStats();
    }
  }

  public exitPlay() {
    this.touchPlayActive = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchBoost = false;
    this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.emitStats();
  }

  public setTouchMove(x: number, y: number) {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public addTouchLook(dx: number, dy: number) {
    if (!this.isActivePlay()) return;
    this.camYaw -= dx * 0.0045;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch - dy * 0.0035, -0.75, -0.08);
  }

  public setTouchBoost(active: boolean) {
    this.touchBoost = active;
  }

  public buyOrEquipVessel(id: VesselId) {
    const def = VESSEL_MAP[id];
    if (!def) return;
    if (this.unlockedVessels.has(id)) {
      this.equippedVessel = id;
      this.boatRig.setVessel(id);
      soundEngine.playUpgrade();
      this.saveGame();
      this.emitStats();
      return;
    }
    if (this.cash < def.cost) return;
    this.cash -= def.cost;
    this.unlockedVessels.add(id);
    this.equippedVessel = id;
    this.boatRig.setVessel(id);
    soundEngine.playUpgrade();
    this.onToast({
      title: `Launched ${def.name}!`,
      subtitle: `${def.skimKgPerSec.toFixed(1)} kg/s • ${def.skimRadius.toFixed(1)}m boom`,
      tone: 'cyan',
    });
    this.saveGame();
    this.emitStats();
  }

  public buyUpgrade(id: UpgradeId) {
    const def = UPGRADE_MAP[id];
    if (!def) return;
    const cur = this.upgrades[id] || 0;
    const cost = getUpgradeCost(def, cur);
    if (cur >= def.maxLevel || this.cash < cost) return;
    this.cash -= cost;
    this.upgrades[id] = cur + 1;
    soundEngine.playUpgrade();
    this.saveGame();
    this.emitStats();
  }

  private isDroneUnitMaxed(u: Record<DroneUpgradeId, number>): boolean {
    for (const id of Object.keys(DRONE_UPGRADE_MAP) as DroneUpgradeId[]) {
      if ((u[id] || 0) < DRONE_UPGRADE_MAP[id].maxLevel) return false;
    }
    return true;
  }

  private isDroneUnitActive(unitIdx: number): boolean {
    const unit = this.droneFleet[unitIdx];
    if (!unit) return false;
    if (unitIdx === 0) return true;
    return (unit.droneSpeed || 0) + (unit.droneHold || 0) + (unit.droneBonus || 0) >= 1;
  }

  private syncExtraDrones() {
    const desiredExtra = Math.min(11, Math.max(0, this.droneFleet.length - 1));
    while (this.extraDrones.length < desiredExtra) {
      const d = new SkimmerDrone();
      if (this.scene) this.scene.add(d.root);
      this.extraDrones.push(d);
    }
    while (this.extraDrones.length > desiredExtra) {
      const popped = this.extraDrones.pop();
      if (popped) {
        this.scene?.remove(popped.root);
        popped.dispose();
      }
    }
  }

  public buyDrone() {
    const count = this.droneFleet.length;
    if (count > 0 && !this.isDroneUnitMaxed(this.droneFleet[count - 1])) return;
    const cost = count === 0 ? DRONE_PURCHASE_COST : 0;
    if (this.cash < cost) return;
    this.cash -= cost;
    const fresh: Record<DroneUpgradeId, number> = {
      droneSpeed: 0,
      droneHold: 0,
      droneBonus: 0,
    };
    this.droneFleet.push(fresh);
    this.hasDrone = true;
    this.droneUpgrades = { ...this.droneFleet[0] };
    this.syncExtraDrones();
    soundEngine.playRelic();
    this.onToast({
      title:
        count === 0
          ? 'Autonomous Skimmer Drone #1 Deployed!'
          : `Skimmer Drone #${this.droneFleet.length} Slot Unlocked!`,
      subtitle:
        count === 0
          ? 'Shuttles salvaged plastic from your barge to the Recycling Dock.'
          : `Buy its initial upgrade (${Math.pow(2, count)}x price) to launch into the sea.`,
      tone: 'cyan',
    });
    this.saveGame();
    this.emitStats();
  }

  public buyDroneUpgrade(
    id: DroneUpgradeId,
    unitIndex = Math.max(0, this.droneFleet.length - 1),
  ) {
    if (this.droneFleet.length === 0) return;
    const idx = Math.max(0, Math.min(this.droneFleet.length - 1, unitIndex));
    const unit = this.droneFleet[idx];
    const def = DRONE_UPGRADE_MAP[id];
    if (!def || !unit) return;
    const cur = unit[id] || 0;
    const cost = getUpgradeCost(def, cur, Math.pow(2, idx));
    if (cur >= def.maxLevel || this.cash < cost) return;
    this.cash -= cost;
    unit[id] = cur + 1;
    this.droneUpgrades = { ...this.droneFleet[0] };
    soundEngine.playUpgrade();
    this.saveGame();
    this.emitStats();
  }

  public buySkill(skillId: string) {
    const def = SKILL_MAP[skillId];
    if (!def) return;
    const cur = this.skills[skillId] || 0;
    if (cur >= def.maxRank || this.skillPoints < def.costPerRank) return;
    if (def.requires && (this.skills[def.requires] || 0) < 1) return;
    this.skillPoints -= def.costPerRank;
    this.skills[skillId] = cur + 1;
    soundEngine.playUpgrade();
    this.saveGame();
    this.emitStats();
  }

  public respecSkills() {
    if (this.holdKg > 0.1) {
      this.onToast({
        title: 'Unload Cargo Hold First',
        subtitle: 'Recycle at the Floating Dock before resetting skills.',
        tone: 'rose',
      });
      return;
    }
    let refund = 0;
    for (const [id, rank] of Object.entries(this.skills)) {
      const def = SKILL_MAP[id];
      refund += rank * (def ? def.costPerRank : 1);
    }
    this.skills = {};
    this.overdriveActive = 0;
    this.overdriveCooldown = 0;
    this.skillPoints += refund;
    soundEngine.playUpgrade();
    this.saveGame();
    this.emitStats();
  }

  public recycleAtDock() {
    if (this.holdKg <= 0.05) return;
    if (Math.hypot(this.boatPos.x - DOCK_POS.x, this.boatPos.z - DOCK_POS.z) > DOCK_INTERACT_RADIUS) {
      return;
    }
    const kg = this.holdKg;
    this.boostFever(0.28);
    const price = this.getEffectivePricePerKg();
    const lighthouseBonus = (this.dockUpgrades.lighthouseBeacon || 0) * 12;
    const avgRareMult = kg > 0 ? 1 + this.holdBonusKg / kg : 1;
    const earned = kg * price * avgRareMult * this.feverMult + lighthouseBonus;

    this.holdKg = 0;
    this.holdBonusKg = 0;
    this.cash += earned;
    this.totalEarned += earned;
    this.totalKgRecycled += kg;
    this.advanceContract('recycle', kg);
    this.grantXp(kg * 3.0);

    soundEngine.playRecycle();
    this.spawnTrailParticles(this.boatPos.x, 0.7, this.boatPos.z, DOCK_POS.x, DOCK_POS.z, 0x38bdf8, 6);
    this.syncRiftTelemetry();
    this.onToast({
      title: `Recycled ${kg.toFixed(1)} kg Salvage`,
      subtitle: `+$${earned.toFixed(2)} (x${this.feverMult.toFixed(2)} Fever)`,
      tone: 'emerald',
    });
    this.checkZoneCompletion();
    this.saveGame();
    this.emitStats();
  }

  public triggerOverdrive() {
    if ((this.skills.skim_overdrive || 0) < 1) {
      if (this.overdriveCooldown > 0 || this.overdriveActive > 0) return;
      this.overdriveActive = 6;
      this.overdriveCooldown = 18;
      soundEngine.playOverdrive();
      this.onToast({
        title: 'HYDRO SURGE BOOST!',
        subtitle: '+65% skim burst for 6s (Unlock Turbine Overdrive in Skills [J]!)',
        tone: 'cyan',
      });
      this.emitStats();
      return;
    }
    if (this.overdriveCooldown > 0 || this.overdriveActive > 0) return;
    this.overdriveActive = 12;
    this.overdriveCooldown = 32;
    soundEngine.playOverdrive();
    this.onToast({
      title: 'TURBINE OVERDRIVE!',
      subtitle: '2.8x skim speed & +45% boom width for 12s',
      tone: 'cyan',
    });
    this.emitStats();
  }

  private grantXp(rawXp: number) {
    if (!Number.isFinite(rawXp) || rawXp <= 0) return;
    const mult = 1 + (this.skills.nav_xp || 0) * 0.25;
    this.xp += rawXp * mult;
    let up = false;
    let guard = 0;
    while (guard < 50 && this.xp >= xpNeededForLevel(this.level)) {
      this.xp -= xpNeededForLevel(this.level);
      this.level += 1;
      this.skillPoints += 1;
      up = true;
      guard++;
    }
    if (up) {
      soundEngine.playRelic();
      this.onToast({
        title: `Captain Level ${this.level}!`,
        subtitle: '+1 Skill Point earned (Open Sonar Log)',
        tone: 'amber',
      });
    }
  }

  private isActivePlay(): boolean {
    return !this.modalOpen && !this.contextLost && (this.pointerLocked || this.touchPlayActive);
  }

  // --- Events ---

  private onKeyDown = (e: KeyboardEvent) => {
    soundEngine.unlock();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    if (e.code === 'KeyB') {
      this.exitPlay();
      this.onOpenModal('shop');
      return;
    }
    if (e.code === 'KeyJ') {
      this.exitPlay();
      this.onOpenModal('journal');
      return;
    }
    if (this.modalOpen) return;

    if (e.code === 'Escape' && this.touchPlayActive) {
      this.exitPlay();
      return;
    }

    if (e.code === 'KeyM') {
      this.onToggleMute?.();
      return;
    }
    if (e.code === 'KeyV') {
      const next: PovMode =
        this.povMode === 'third' ? 'first' : this.povMode === 'first' ? 'second' : 'third';
      this.setPovMode(next);
      return;
    }
    if (e.code === 'KeyC') {
      this.cycleCaptain();
      return;
    }
    if (e.code === 'Digit1') {
      this.setPovMode('first');
      return;
    }
    if (e.code === 'Digit2') {
      this.setPovMode('second');
      return;
    }
    if (e.code === 'Digit3') {
      this.setPovMode('third');
      return;
    }

    this.keys.add(e.code);
    if (!this.isActivePlay()) return;

    if (e.code === 'KeyF') this.recycleAtDock();
    else if (e.code === 'KeyQ') this.triggerOverdrive();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0 || this.pointerLocked || this.isTouchDevice || this.modalOpen) return;
    if (this.touchPlayActive) {
      this.dragOrbitActive = true;
    }
  };

  private onMouseUp = () => {
    this.dragOrbitActive = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.modalOpen) return;
    if (!this.pointerLocked && !this.dragOrbitActive) return;
    this.camYaw -= e.movementX * 0.0024;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch - e.movementY * 0.002, -0.75, -0.08);
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) this.keys.clear();
    this.emitStats();
  };

  private onPointerLockError = () => {
    if (!this.modalOpen) {
      this.touchPlayActive = true;
      this.emitStats();
    }
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.touchBoost = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.dragOrbitActive = false;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.onWindowBlur();
      this.saveGame();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.onWindowBlur();
    this.onContextLostChange?.(true);
    this.emitStats();
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.oceanTex.needsUpdate = true;
    if (this.oceanBumpTex) this.oceanBumpTex.needsUpdate = true;
    this.boatRig.restoreTextures();
    this.envProps.restoreTextures();
    this.onContextLostChange?.(false);
    this.onResize();
    this.emitStats();
  };

  private onResize = () => {
    if (!this.container) return;
    const w = this.container.clientWidth || window.innerWidth || 360;
    const h = this.container.clientHeight || window.innerHeight || 640;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(this.container);
    }
  }

  public dispose() {
    cancelAnimationFrame(this.animFrameId);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    if (this.hasInteracted) this.saveGame();
    for (const slot of this.renderedZones.values()) {
      slot.plasticMesh.dispose();
      slot.drumMesh.dispose();
      slot.crateMesh.dispose();
    }
    this.renderedZones.clear();
    this.plasticGeo?.dispose();
    this.drumGeo?.dispose();
    this.crateGeo?.dispose();
    this.debrisMat?.dispose();
    disposeObjectTree(this.buoyGroup);
    disposeObjectTree(this.oceanMesh);
    this.oceanTex?.dispose();
    this.oceanBumpTex?.dispose();
    disposeObjectTree(this.skyMesh);
    if (this.particleMesh) {
      this.particleMesh.geometry.dispose();
      (this.particleMesh.material as THREE.Material).dispose();
      this.particleMesh.dispose();
    }
    for (const { group, beacon } of this.relicMeshes.values()) {
      disposeObjectTree(group);
      disposeObjectTree(beacon);
    }
    this.relicMeshes.clear();
    this.envRT?.dispose();
    this.envRT = null;
    this.boatRig.dispose();
    this.drone.dispose();
    for (const d of this.extraDrones) d.dispose();
    this.extraDrones.length = 0;
    this.seaHazards.dispose();
    this.envProps?.dispose();
    this.sunLight?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // --- Main Loop ---

  private animate = () => {
    this.animFrameId = requestAnimationFrame(this.animate);
    if (this.contextLost) return;

    const rawDt = Math.min(0.05, this.clock.getDelta());
    if (this.isLowPowerMobile) {
      this.mobileFrameAccum += rawDt;
      if (this.mobileFrameAccum < 0.0135) return;
    }
    const dt = this.isLowPowerMobile ? Math.min(0.05, this.mobileFrameAccum) : rawDt;
    this.mobileFrameAccum = 0;

    const elapsed = this.clock.elapsedTime;
    const active = this.isActivePlay();
    this.bobUniforms.uTime.value = elapsed;
    const coralUni = this.scene.userData.coralTimeUniform as { value: number } | undefined;
    if (coralUni) coralUni.value = elapsed;

    if (active) {
      this.updateTimers(dt);
      this.updateContracts(dt);
      this.updateRelics(dt, elapsed);
      this.updateSkimming(dt);
      this.seaHazards.root.visible = false;
      if (this.hasDrone) this.updateDrone(dt, elapsed);
    }
    this.updateBoatMovement(dt);
    this.updateCamera(dt);
    this.updateShadowFrustum();
    const bOpts = this._boatUpdateOpts;
    bOpts.speedNorm = this.isMovingNow ? (this.isBoostingNow ? 1.35 : 1.0) : 0;
    bOpts.turnRate = this.currentTurnRate;
    bOpts.holdRatio = this.holdKg / Math.max(0.1, this.getHoldCapacity());
    bOpts.skimRadius = this.getEffectiveRadius();
    bOpts.isSkimming = this.isSkimmingNow;
    bOpts.overdrive = this.overdriveActive > 0;
    bOpts.firstPerson = this.povMode === 'first';
    this.boatRig.update(dt, elapsed, bOpts);
    this.updateEnvironment(dt, elapsed);
    this.updateParticles(dt);

    if (active) {
      this.saveTimer += dt;
      if (this.saveTimer > 5) {
        this.saveTimer = 0;
        this.saveGame();
      }
    }

    this.uiSyncTimer += dt;
    if (active !== this.lastEmittedActive || (active && this.uiSyncTimer > 0.15)) {
      this.uiSyncTimer = 0;
      this.lastEmittedActive = active;
      this.emitStats();
    }

    this.renderer.render(this.scene, this.camera);
  };

  private boostFever(delta: number) {
    this.feverTimer = 10.0;
    this.feverMult = Math.min(3.0, Math.round((this.feverMult + delta) * 100) / 100);
    soundEngine.playComboChime(this.feverMult);
  }

  private rollNewContract() {
    this.contractCounter += 1;
    const roll = this.contractCounter % 3;
    const craneMult = 1 + (this.dockUpgrades.compactorCrane || 0) * 0.22;
    const scale = (1 + (this.currentZone - 1) * 0.38) * craneMult;
    if (roll === 1) {
      const tgtKg = Math.round((5 + this.currentZone * 3) * 10) / 10;
      this.activeContract = {
        id: `mc_${this.contractCounter}`,
        kind: 'skim',
        title: `Harbor Cleanup: Skim ${tgtKg} kg Salvage`,
        progress: 0,
        target: tgtKg,
        timeRemaining: 50,
        rewardCash: Math.round(60 * scale),
        rewardXp: 25,
      };
    } else if (roll === 2) {
      const tgtRec = Math.round((4.5 + this.currentZone * 2.5) * 10) / 10;
      this.activeContract = {
        id: `mc_${this.contractCounter}`,
        kind: 'recycle',
        title: `Dock Quota: Recycle ${tgtRec} kg at Dock`,
        progress: 0,
        target: tgtRec,
        timeRemaining: 58,
        rewardCash: Math.round(80 * scale),
        rewardXp: 30,
      };
    } else {
      const tgtCombo = Math.min(12, 5 + Math.floor(this.currentZone / 2));
      this.activeContract = {
        id: `mc_${this.contractCounter}`,
        kind: 'combo',
        title: `Streak Surge: Reach ${tgtCombo}x Skim Combo`,
        progress: 0,
        target: tgtCombo,
        timeRemaining: 45,
        rewardCash: Math.round(65 * scale),
        rewardXp: 28,
      };
    }
  }

  private advanceContract(kind: 'skim' | 'recycle' | 'combo', amount: number) {
    if (!this.activeContract || this.activeContract.kind !== kind) return;
    if (kind === 'combo') {
      this.activeContract.progress = Math.max(this.activeContract.progress, amount);
    } else {
      this.activeContract.progress = Math.min(
        this.activeContract.target,
        Math.round((this.activeContract.progress + amount) * 10) / 10,
      );
    }
    if (this.activeContract.progress >= this.activeContract.target) {
      const bonusCash = this.activeContract.rewardCash;
      const bonusXp = this.activeContract.rewardXp;
      this.cash += bonusCash;
      this.totalEarned += bonusCash;
      this.grantXp(bonusXp);
      this.boostFever(0.42);
      soundEngine.playRelic();
      this.onToast({
        title: `MARITIME CONTRACT DONE! +$${bonusCash}`,
        subtitle: `+${bonusXp} XP & Fever x${this.feverMult.toFixed(2)}`,
        tone: 'emerald',
      });
      this.activeContract = null;
      this.contractCooldown = 4.5;
      this.checkZoneCompletion();
    }
  }

  private updateContracts(dt: number) {
    if (this.activeContract) {
      this.activeContract.timeRemaining -= dt;
      if (this.activeContract.timeRemaining <= 0) {
        this.activeContract = null;
        this.contractCooldown = 4.5;
      }
    } else {
      this.contractCooldown -= dt;
      if (this.contractCooldown <= 0) {
        this.rollNewContract();
      }
    }
  }

  private updateTimers(dt: number) {
    this.sessionPlaySeconds += dt;
    if (this.overdriveActive > 0) this.overdriveActive = Math.max(0, this.overdriveActive - dt);
    if (this.overdriveCooldown > 0) this.overdriveCooldown = Math.max(0, this.overdriveCooldown - dt);
    if (this.feverTimer > 0) {
      this.feverTimer -= dt;
      if (this.feverTimer <= 0) {
        this.feverTimer = 0;
        this.feverMult = 1.0;
      }
    }
    if (this.skimComboTimer > 0) {
      this.skimComboTimer -= dt;
      if (this.skimComboTimer <= 0) {
        this.skimCombo = 0;
        this.skimComboTickTimer = 0;
      }
    }

    if ((this.skills.reef_sanctuary || 0) >= 1) {
      const oceanPct = this.field.getOceanClearedPct();
      if (oceanPct > 0.5) {
        this.sanctuaryAccum += dt;
        if (this.sanctuaryAccum >= 1.0) {
          const grant = (oceanPct / 100) * 32.0;
          this.cash += grant;
          this.totalEarned += grant;
          this.sanctuaryAccum -= 1.0;
          this.checkZoneCompletion();
        }
      }
    }
  }

  private updateBoatMovement(dt: number) {
    const fwd = this._fwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = this._right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const move = this._move.set(0, 0, 0);

    if (this.isActivePlay()) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(fwd);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(fwd);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);

      if (Math.abs(this.touchMoveX) > 0.08 || Math.abs(this.touchMoveY) > 0.08) {
        move.addScaledVector(fwd, this.touchMoveY);
        move.addScaledVector(right, this.touchMoveX);
      }
    }

    const boost =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touchBoost ||
      Math.hypot(this.touchMoveX, this.touchMoveY) > 0.85;
    this.isBoostingNow = boost;
    this.isMovingNow = move.lengthSq() > 0;

    let turnRate = 0;
    if (this.isMovingNow) {
      move.normalize();
      const targetYaw = Math.atan2(-move.x, -move.z);
      let diff = targetYaw - this.boatYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      turnRate = diff;
      this.boatYaw += diff * (1 - Math.exp(-8 * dt));

      const spd = this.getEffectiveSpeed() * (boost ? 1.45 : 1.0);
      this.boatPos.x += move.x * spd * dt;
      this.boatPos.z += move.z * spd * dt;

      // Clamp to active ocean zone buoy perimeter & keep clear of dock center
      const maxR = getZoneBounds(this.currentZone).outerRadius - 1.2;
      const dist = Math.hypot(this.boatPos.x, this.boatPos.z);
      if (dist > maxR) {
        this.boatPos.x = (this.boatPos.x / dist) * maxR;
        this.boatPos.z = (this.boatPos.z / dist) * maxR;
      } else if (dist < 4.2 && dist > 0.001) {
        this.boatPos.x = (this.boatPos.x / dist) * 4.2;
        this.boatPos.z = (this.boatPos.z / dist) * 4.2;
      }

      this.wakeTimer += dt;
      if (this.wakeTimer > (boost ? 0.045 : 0.085)) {
        this.wakeTimer = 0;
        this.spawnParticles(
          this.boatPos.x - Math.sin(this.boatYaw) * -1.4,
          this.boatPos.z - Math.cos(this.boatYaw) * -1.4,
          1,
          0xe0f2fe,
        );
      }
    }
    this.currentTurnRate = turnRate;
    this.boatRig.root.position.copy(this.boatPos);
    this.boatRig.root.rotation.y = this.boatYaw;
  }

  private updateCamera(dt: number) {
    const fwd = this._fwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    if (this.povMode === 'first') {
      const bobY = Math.sin(this.bobUniforms.uTime.value * 2.4) * 0.035;
      this.camera.position.set(this.boatPos.x, 1.35 + bobY, this.boatPos.z);
      this.camera.rotation.y = this.camYaw;
      this.camera.rotation.x = THREE.MathUtils.clamp(this.camPitch + 0.12, -0.5, 0.35);
      this.camPosSmooth.copy(this.camera.position);
      this.skyMesh.position.set(this.camera.position.x, 0, this.camera.position.z);
      this.camera.updateMatrixWorld();
      return;
    }

    const alpha = 1 - Math.exp(-10 * dt);
    const desiredPos = this._desiredPos;
    const desiredLook = this._desiredLook;

    if (this.povMode === 'second') {
      // 2nd-person elevated bow-quartering camera looking back toward your vessel
      const right = this._right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      desiredPos
        .copy(this.boatPos)
        .addScaledVector(fwd, 5.8)
        .addScaledVector(right, 2.6)
        .setY(Math.max(2.6, 4.0 - this.camPitch * 2.5));
      desiredLook.copy(this.boatPos).addScaledVector(fwd, 1.4).setY(0.75);
    } else {
      // 3rd-person chase camera
      desiredPos
        .copy(this.boatPos)
        .addScaledVector(fwd, -7.8)
        .setY(Math.max(2.0, 4.6 - this.camPitch * 4.5));
      desiredLook
        .copy(this.boatPos)
        .addScaledVector(fwd, 3.2)
        .setY(0.6);
    }

    this.camPosSmooth.lerp(desiredPos, alpha);
    this.camLookSmooth.lerp(desiredLook, alpha);
    this.camera.position.set(this.camPosSmooth.x, this.camPosSmooth.y, this.camPosSmooth.z);
    this.camera.lookAt(this.camLookSmooth);
    this.skyMesh.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.camera.updateMatrixWorld();
  }

  private updateShadowFrustum() {
    if (!this.sunLight) return;
    const frustumW = (this.isLowPowerMobile ? 24 : 32) * 2;
    const size = this.isLowPowerMobile ? 512 : 1024;
    const texel = frustumW / size;
    const sx = Math.round(this.boatPos.x / texel) * texel;
    const sz = Math.round(this.boatPos.z / texel) * texel;
    if (sx === this.lastShadowX && sz === this.lastShadowZ) return;
    this.lastShadowX = sx;
    this.lastShadowZ = sz;
    this.sunLight.target.position.set(sx, 0, sz);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.position.set(sx + 42, 36, sz + 32);
  }

  private updateSkimming(dt: number) {
    const cap = this.getHoldCapacity();
    const space = Math.max(0, cap - this.holdKg);
    if (space <= 0.01) {
      this.isSkimmingNow = false;
      return;
    }

    const autoRatio = Math.min(
      0.7,
      (this.skills.log_shredder || 0) * 0.12 + (this.skills.log_buoylink || 0) * 0.4,
    );
    const maxRaw = space / Math.max(0.3, 1 - autoRatio);
    const comboMult = 1 + Math.min(0.4, Math.max(0, this.skimCombo - 1) * 0.04);
    const budget = Math.min(this.getEffectiveSkimRate() * comboMult * dt, maxRaw);

    const { kgSkimmed, weightedValueMult, collectedRareTiers, changedByZone } = this.field.skimAt(
      this.currentZone,
      this.boatPos.x,
      this.boatPos.z,
      this.getEffectiveRadius(),
      budget,
    );

    if (kgSkimmed > 0) {
      this.isSkimmingNow = true;
      this.skimComboTimer = 2.2;
      this.skimComboTickTimer += dt;
      if (this.skimCombo === 0) {
        this.skimCombo = 1;
        this.skimComboTickTimer = 0;
      } else if (this.skimComboTickTimer >= 0.4) {
        this.skimComboTickTimer -= 0.4;
        if (this.skimCombo < 12) this.skimCombo += 1;
      }
      this.advanceContract('combo', this.skimCombo);
      this.advanceContract('skim', kgSkimmed);
      this.boostFever(Math.min(0.18, kgSkimmed * 0.03));

      const autoKg = kgSkimmed * autoRatio;
      const holdAdd = kgSkimmed - autoKg;
      this.holdKg = Math.min(cap, this.holdKg + holdAdd);
      if (weightedValueMult > 1.001) {
        this.holdBonusKg += holdAdd * (weightedValueMult - 1.0);
      }

      for (const rt of collectedRareTiers) {
        if (rt === 1) {
          this.boostFever(0.32);
          this.onToast({
            title: '✨ GOLDEN AMBERGRIS BUOY!',
            subtitle: 'High-value luxury salvage (3.2x Cash at Dock)!',
            tone: 'amber',
          });
        } else if (rt === 2) {
          this.grantXp(15);
          this.overdriveCooldown = Math.max(0, this.overdriveCooldown - 6);
          this.boostFever(0.26);
          this.onToast({
            title: '🩵 BIO-CORAL RECOVERY POD!',
            subtitle: '+15 XP & -6s Turbine Overdrive cooldown!',
            tone: 'cyan',
          });
        }
      }

      if (autoKg > 0) {
        const earned = autoKg * this.getEffectivePricePerKg() * weightedValueMult * this.feverMult;
        this.cash += earned;
        this.totalEarned += earned;
        this.totalKgRecycled += autoKg;
        this.grantXp(autoKg * 3.0);
      }
      for (const [z, indices] of changedByZone.entries()) {
        const data = this.field.zones.get(z);
        const slot = this.renderedZones.get(z);
        if (!data || !slot) continue;
        const bounds = getZoneBounds(z);
        const minZoneR = Math.max(DOCK_CLEAR_RADIUS, bounds.innerRadius + 0.5);
        const maxZoneR = bounds.outerRadius - 0.5;
        for (const idx of indices) {
          // Vacuum suction pull: keep debris strictly within its own zone bounds so cleared waters stay spotless.
          if (data.mass[idx] > 0.001) {
            const nx = data.posX[idx] + (this.boatPos.x - data.posX[idx]) * Math.min(0.45, dt * 6);
            const nz = data.posZ[idx] + (this.boatPos.z - data.posZ[idx]) * Math.min(0.45, dt * 6);
            const r = Math.hypot(nx, nz);
            if (r >= minZoneR && r <= maxZoneR) {
              this.field.relocateDebris(data, idx, nx, nz);
            }
          }
          this.updateSingleDebris(data, slot, idx);
        }
        slot.plasticMesh.instanceMatrix.needsUpdate = true;
        slot.drumMesh.instanceMatrix.needsUpdate = true;
        slot.crateMesh.instanceMatrix.needsUpdate = true;
      }
      this.clearedPctCache = this.field.getZoneClearedPct(this.currentZone);
      soundEngine.playSkimPop(VESSEL_MAP[this.equippedVessel].isMotorized, this.skimCombo);
      this.spawnTrailParticles(
        this.boatPos.x + (Math.random() - 0.5) * 1.4,
        0.2,
        this.boatPos.z + (Math.random() - 0.5) * 1.4,
        this.boatPos.x,
        this.boatPos.z,
        0x22d3ee,
        3,
      );
      this.checkZoneCompletion();
    } else {
      this.isSkimmingNow = false;
    }
  }

  private updateDrone(dt: number, elapsed: number) {
    const primary = this.droneFleet[0] ?? this.droneUpgrades;
    const overflowBoost = 1 + Math.max(0, this.droneFleet.length - 12) * 0.25;
    const dOpts = this._droneUpdateOpts;
    dOpts.enabled = this.hasDrone && this.isDroneUnitActive(0);
    dOpts.speed = 6.5 * (1 + (primary.droneSpeed || 0) * 0.25) * overflowBoost;
    dOpts.perTripCapacity =
      this.getHoldCapacity() * (0.5 + (primary.droneHold || 0) * 0.05) * overflowBoost;
    dOpts.boatX = this.boatPos.x;
    dOpts.boatZ = this.boatPos.z;
    dOpts.holdKg = this.holdKg;
    this.drone.update(dt, elapsed, dOpts);

    for (let i = 0; i < this.extraDrones.length; i++) {
      const unitIdx = i + 1;
      const unit = this.droneFleet[unitIdx];
      if (!unit) continue;
      const active = this.isDroneUnitActive(unitIdx);
      const ang = unitIdx * 1.15;
      this.extraDrones[i].update(dt, elapsed, {
        enabled: active,
        speed: 6.5 * (1 + (unit.droneSpeed || 0) * 0.25),
        perTripCapacity: this.getHoldCapacity() * (0.5 + (unit.droneHold || 0) * 0.05),
        boatX: this.boatPos.x + Math.cos(ang) * 0.85,
        boatZ: this.boatPos.z + Math.sin(ang) * 0.85,
        holdKg: this.holdKg,
        onPickupFromHold: this.droneOnPickup,
        onDeliverToDock: this.droneOnDeliver,
        onCycleBonus: this.droneOnBonus,
      });
    }
  }

  private updateRelics(dt: number, elapsed: number) {
    const hasFlare = (this.skills.nav_beacon || 0) >= 1;
    this.relicCheckTimer += dt;
    const checkDebris = this.relicCheckTimer >= 0.35;
    if (checkDebris) this.relicCheckTimer = 0;

    const maxR = getZoneBounds(this.currentZone).outerRadius;

    for (const r of this.relics) {
      if (r.collected) continue;
      const entry = this.relicMeshes.get(r.def.id);
      if (!entry) continue;

      const inZone = Math.hypot(r.x, r.z) <= maxR;
      entry.beacon.visible = hasFlare && inZone;

      if (!r.revealed && checkDebris && inZone) {
        if (this.field.getLocalDebrisAt(r.x, r.z, this.currentZone) <= 0.25) {
          r.revealed = true;
          this.onToast({
            title: `Sunken Relic Surfaced: ${r.def.name}!`,
            subtitle: 'Sail over it to recover!',
            tone: 'amber',
          });
        }
      }

      if (r.revealed) {
        entry.group.visible = true;
        entry.group.rotation.y = elapsed * 1.6;
        entry.group.position.y = 0.45 + Math.sin(elapsed * 2.8) * 0.1;

        if (Math.hypot(this.boatPos.x - r.x, this.boatPos.z - r.z) <= 2.8) {
          r.collected = true;
          this.foundRelicIds.add(r.def.id);
          entry.group.visible = false;
          entry.beacon.visible = false;

          const mult = 1 + (this.skills.reef_relic || 0) * 0.35;
          const cashReward = Math.round(r.def.rewardCash * mult);
          this.cash += cashReward;
          this.totalEarned += cashReward;
          this.grantXp(r.def.rewardXp);
          soundEngine.playRelic();

          this.onToast({
            title: `Recovered: ${r.def.name}`,
            subtitle: `+$${cashReward} & +${r.def.rewardXp} XP • "${r.def.lore}"`,
            tone: 'emerald',
          });
          this.checkZoneCompletion();
          this.saveGame();
          this.emitStats();
        }
      }
    }
  }

  private updateEnvironment(dt: number, elapsed: number) {
    this.envProps.radarSpinner.rotation.y += dt * 1.4;
    this.envProps.lighthouseBeacon.rotation.y += dt * 1.1;
    this.envProps.clouds.position.x = Math.sin(elapsed * 0.025) * 20;
    (this.envProps.dockRing.material as THREE.MeshBasicMaterial).opacity =
      0.4 + Math.sin(elapsed * 3) * 0.18;

    // Gentle scrolling water caustics & counter-scrolling wave bump
    this.oceanTex.offset.x = (elapsed * 0.02) % 1;
    this.oceanTex.offset.y = (elapsed * 0.014) % 1;
    if (this.oceanBumpTex) {
      this.oceanBumpTex.offset.x = (-elapsed * 0.015) % 1;
      this.oceanBumpTex.offset.y = (elapsed * 0.018) % 1;
    }
    if (this.skyMat) {
      const cyc = 0.5 - 0.5 * Math.cos(((elapsed % 300) / 300) * Math.PI * 2);
      this.skyMat.uniforms.uCycle.value = cyc;
    }

    // Update live Harbor LED Billboard
    const activeFish = this.getActiveFishCount();
    this.envProps.dockBoard.update(
      this.holdKg,
      this.getEffectivePricePerKg(),
      this.clearedPctCache,
      activeFish,
    );

    // Update spatial water clarity shader (clear inside cleared zones -> dark muddy outside)
    const activeBounds = getZoneBounds(this.currentZone);
    this.oceanZoneUniforms.uInnerClearR.value =
      this.currentZone <= 1 ? DOCK_CLEAR_RADIUS : activeBounds.innerRadius;
    this.oceanZoneUniforms.uOuterZoneR.value = activeBounds.outerRadius;
    this.oceanZoneUniforms.uCleanFrac.value = this.clearedPctCache / 100;
    this.oceanZoneUniforms.uAllCleared.value = this.allZonesCleared ? 1.0 : 0.0;
    this.oceanMat.color.setHex(0x0c7890);

    // Bloom dense coral reef clusters around cleared zones (GPU vertex shader handles bobbing)
    const coralTotal = this.envProps.coralCoords.length;
    const cleanProgress = (this.currentZone - 1 + this.clearedPctCache / 100) / TOTAL_ZONES;
    const activeCoral = Math.min(
      coralTotal,
      Math.max(48, Math.round(cleanProgress * coralTotal * 1.25)),
    );
    if (activeCoral !== this.lastActiveCoral) {
      this.lastActiveCoral = activeCoral;
      this.envProps.coralMesh.count = activeCoral;
    }

    // Animate visible reef fish school proportionally to cleaned percentage
    if (activeFish !== this.lastActiveFish) {
      this.lastActiveFish = activeFish;
      this.envProps.fishMesh.count = activeFish;
    }
    for (let i = 0; i < activeFish; i++) {
      const ang = this.envProps.fishAngles[i] + elapsed * this.envProps.fishSpeeds[i];
      const rad = this.envProps.fishRadii[i];
      this.dummy.position.set(Math.cos(ang) * rad, 0.05, Math.sin(ang) * rad);
      this.dummy.rotation.set(0, -ang, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.envProps.fishMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (activeFish > 0) {
      this.envProps.fishMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private getActiveFishCount(): number {
    const score = (this.currentZone - 1) * 6 + Math.round((this.clearedPctCache / 100) * 14);
    return Math.min(this.envProps.fishRadii.length, Math.max(18, 16 + score));
  }

  private spawnParticles(wx: number, wz: number, count: number, colorHex: number) {
    for (let i = 0; i < count; i++) {
      const slot =
        this.particleCount < this.MAX_PARTICLES
          ? this.particleCount++
          : Math.floor(Math.random() * this.MAX_PARTICLES);
      const p = this.particles[slot];
      p.x = wx + (Math.random() - 0.5) * 1.1;
      p.y = 0.25 + Math.random() * 0.4;
      p.z = wz + (Math.random() - 0.5) * 1.1;
      p.vx = (Math.random() - 0.5) * 2.4;
      p.vy = 1.5 + Math.random() * 2.0;
      p.vz = (Math.random() - 0.5) * 2.4;
      p.life = 0;
      p.maxLife = 0.4 + Math.random() * 0.35;
      p.colorHex = colorHex;
    }
  }

  private spawnTrailParticles(
    sx: number,
    sy: number,
    sz: number,
    tx: number,
    tz: number,
    colorHex: number,
    count = 4,
  ) {
    const dx = tx - sx;
    const dz = tz - sz;
    for (let i = 0; i < count; i++) {
      const slot =
        this.particleCount < this.MAX_PARTICLES
          ? this.particleCount++
          : Math.floor(Math.random() * this.MAX_PARTICLES);
      const p = this.particles[slot];
      const maxLife = 0.32 + i * 0.04;
      p.x = sx + (Math.random() - 0.5) * 0.35;
      p.y = sy + Math.random() * 0.25;
      p.z = sz + (Math.random() - 0.5) * 0.35;
      p.vx = dx / maxLife + (Math.random() - 0.5) * 0.6;
      p.vy = 2.0 + Math.random() * 0.7;
      p.vz = dz / maxLife + (Math.random() - 0.5) * 0.6;
      p.life = 0;
      p.maxLife = maxLife;
      p.colorHex = colorHex;
    }
  }

  private syncRiftTelemetry() {
    const badges: string[] = [];
    if (this.totalKgRecycled >= 10) badges.push('First Salvage');
    if (this.hasDrone) badges.push('Skimmer Drone');
    if (this.feverMult >= 2.0) badges.push('Fever x2');
    if (this.currentZone >= 5) badges.push('Sector 5+');
    if (this.allZonesCleared) badges.push('Reef Guardian');
    publishRiftTelemetry({
      gameId: 'tide-and-salvage',
      title: 'Tide & Salvage',
      scoreLabel: 'Kg Recycled',
      scoreValue: Math.round(this.totalKgRecycled),
      bestMilestone: this.currentZone,
      bestRunSec: this.bestRunSec,
      badges,
      updatedAt: new Date().toISOString(),
    });
  }

  private updateParticles(dt: number) {
    if (this.particleCount === 0) return;

    for (let i = this.particleCount - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        const lastIdx = this.particleCount - 1;
        if (i !== lastIdx) {
          const tmp = this.particles[i];
          this.particles[i] = this.particles[lastIdx];
          this.particles[lastIdx] = tmp;
        }
        this.particleCount = lastIdx;
        continue;
      }
      p.vy -= 6.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.03, p.y + p.vy * dt);
      p.z += p.vz * dt;
    }

    this.particleMesh.count = this.particleCount;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      const s = 1 - p.life / p.maxLife;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.life * 6, p.life * 4, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this._pColor.setHex(p.colorHex);
      this.particleMesh.setColorAt(i, this._pColor);
    }

    if (this.particleCount > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private emitStats() {
    const distDock = Math.hypot(this.boatPos.x - DOCK_POS.x, this.boatPos.z - DOCK_POS.z);
    const pingRange = 10 + (this.skills.nav_sonar || 0) * 8;
    const maxR = getZoneBounds(this.currentZone).outerRadius;
    let nearestRelic: number | null = null;
    for (const r of this.relics) {
      if (r.collected) continue;
      if (Math.hypot(r.x, r.z) > maxR) continue;
      const d = Math.hypot(this.boatPos.x - r.x, this.boatPos.z - r.z);
      if (d <= pingRange && (nearestRelic === null || d < nearestRelic)) nearestRelic = d;
    }

    this.onStatsUpdate({
      cash: this.cash,
      totalEarned: this.totalEarned,
      totalKgRecycled: this.totalKgRecycled,
      holdKg: this.holdKg,
      holdCapacity: this.getHoldCapacity(),
      zoneClearedPct: this.clearedPctCache,
      currentZone: this.currentZone,
      totalZones: TOTAL_ZONES,
      zoneUnlockCost: getZoneUnlockCost(this.currentZone),
      pendingZoneUnlock: this.pendingZoneUnlock,
      allZonesCleared: this.allZonesCleared,
      level: this.level,
      xp: this.xp,
      xpToNext: xpNeededForLevel(this.level),
      skillPoints: this.skillPoints,
      captainId: this.captainId,
      equippedVessel: this.equippedVessel,
      unlockedVessels: Array.from(this.unlockedVessels),
      upgrades: { ...this.upgrades },
      dockUpgrades: { ...this.dockUpgrades },
      hasDrone: this.hasDrone,
      droneUpgrades: { ...this.droneUpgrades },
      droneFleet: this.droneFleet.map((u) => ({ ...u })),
      droneStateLabel: this.drone.getStateLabel(),
      droneCarryKg: this.drone.carryKg,
      droneCycles: this.drone.cyclesCompleted,
      skills: { ...this.skills },
      foundRelicIds: Array.from(this.foundRelicIds),
      nearDock: distDock <= DOCK_INTERACT_RADIUS,
      nearRelicDistance: nearestRelic,
      overdriveActive: this.overdriveActive,
      overdriveCooldown: this.overdriveCooldown,
      feverMult: this.feverMult,
      feverRemaining: this.feverTimer,
      activeOilSlicks: 0,
      whirlpoolDistance: null,
      activeContract: this.activeContract
        ? {
            id: this.activeContract.id,
            title: this.activeContract.title,
            progress: this.activeContract.progress,
            target: this.activeContract.target,
            timeRemaining: this.activeContract.timeRemaining,
            rewardCash: this.activeContract.rewardCash,
            rewardXp: this.activeContract.rewardXp,
          }
        : null,
      isPlaying: this.isActivePlay(),
      isTouchDevice: this.isTouchDevice,
      povMode: this.povMode,
      effectiveSkimRate: this.getEffectiveSkimRate(),
      effectiveRadius: this.getEffectiveRadius(),
      effectivePricePerKg: this.getEffectivePricePerKg(),
      effectiveSpeed: this.getEffectiveSpeed(),
      reefFishCount: this.getActiveFishCount(),
      skimCombo: this.skimCombo,
      boatX: this.boatPos.x,
      boatZ: this.boatPos.z,
      boatYaw: this.boatYaw,
      zoneRadius: maxR,
      dockDistance: distDock,
    });
  }
}
