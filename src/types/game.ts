export type PovMode = 'first' | 'second' | 'third';

export type VesselId =
  | 'skiff'
  | 'catamaran'
  | 'trawler'
  | 'sweeper'
  | 'guardian';

export interface VesselDef {
  id: VesselId;
  name: string;
  cost: number;
  skimKgPerSec: number;
  skimRadius: number;
  speed: number;
  isMotorized: boolean;
  tagline: string;
  color: string;
}

export type UpgradeId = 'hold' | 'boom' | 'turbine' | 'recycle' | 'engine';
export type DroneUpgradeId = 'droneSpeed' | 'droneHold' | 'droneBonus';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  baseCost: number;
  costScale: number;
  maxLevel: number;
  unitLabel: (level: number) => string;
}

export interface DroneUpgradeDef {
  id: DroneUpgradeId;
  name: string;
  description: string;
  baseCost: number;
  costScale: number;
  maxLevel: number;
  unitLabel: (level: number) => string;
}

export type SkillBranch = 'skimmer' | 'logistics' | 'reef' | 'navigation';

export interface SkillDef {
  id: string;
  branch: SkillBranch;
  tier: 1 | 2 | 3;
  name: string;
  description: string;
  maxRank: number;
  costPerRank: number;
  requires?: string;
}

export interface RelicDef {
  id: string;
  name: string;
  lore: string;
  rewardCash: number;
  rewardXp: number;
  color: string;
  shape: 'chest' | 'ring' | 'gem' | 'compass';
}

export interface RelicInstance {
  def: RelicDef;
  x: number;
  z: number;
  collected: boolean;
  revealed: boolean;
}

export interface ToastItem {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'cyan' | 'emerald' | 'amber' | 'rose';
}

export interface GameStatsSnapshot {
  cash: number;
  totalEarned: number;
  totalKgRecycled: number;
  holdKg: number;
  holdCapacity: number;
  zoneClearedPct: number;
  currentZone: number;
  totalZones: number;
  zoneUnlockCost: number;
  pendingZoneUnlock: boolean;
  allZonesCleared: boolean;
  level: number;
  xp: number;
  xpToNext: number;
  skillPoints: number;
  equippedVessel: VesselId;
  unlockedVessels: VesselId[];
  upgrades: Record<UpgradeId, number>;
  hasDrone: boolean;
  droneUpgrades: Record<DroneUpgradeId, number>;
  droneStateLabel: string;
  droneCarryKg: number;
  droneCycles: number;
  skills: Record<string, number>;
  foundRelicIds: string[];
  nearDock: boolean;
  nearRelicDistance: number | null;
  overdriveActive: number;
  overdriveCooldown: number;
  isPlaying: boolean;
  isTouchDevice: boolean;
  povMode: PovMode;
  effectiveSkimRate: number;
  effectiveRadius: number;
  effectivePricePerKg: number;
  effectiveSpeed: number;
  reefFishCount: number;
  skimCombo: number;
  boatX: number;
  boatZ: number;
  boatYaw: number;
  zoneRadius: number;
  dockDistance: number;
}
