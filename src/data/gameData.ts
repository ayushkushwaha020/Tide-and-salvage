import {
  CaptainDef,
  CaptainId,
  DebrisTier,
  DockUpgradeDef,
  DockUpgradeId,
  DroneUpgradeDef,
  DroneUpgradeId,
  RelicDef,
  SkillBranch,
  SkillDef,
  UpgradeDef,
  UpgradeId,
  VesselDef,
  VesselId,
} from '../types/game';

export const CAPTAINS: CaptainDef[] = [
  {
    id: 'coastal_skipper',
    name: 'Coastal Skipper',
    tagline: 'Yellow rain slicker, navy oilskins & classic harbor sou-wester.',
    coatColor: 0xeab308,
    shirtColor: 0xf8fafc,
    pantsColor: 0x1e3a5f,
    hatColor: 0xca8a04,
    accentColor: 0x0284c7,
    skinColor: 0xf2c1a0,
    swatchHex: '#eab308',
    headStyle: 'souwester',
  },
  {
    id: 'deep_diver',
    name: 'Abyssal Diver',
    tagline: 'Brass copper dive helmet with cyan visor & heavy neoprene suit.',
    coatColor: 0xea580c,
    shirtColor: 0x22d3ee,
    pantsColor: 0x1e293b,
    hatColor: 0xd97706,
    accentColor: 0x22d3ee,
    skinColor: 0xe2a885,
    swatchHex: '#f97316',
    headStyle: 'helmet',
  },
  {
    id: 'reef_scientist',
    name: 'Marine Ranger',
    tagline: 'Coral-teal field vest, crisp captain cap & polaroid sea shades.',
    coatColor: 0x0d9488,
    shirtColor: 0xfef3c7,
    pantsColor: 0x334155,
    hatColor: 0x0284c7,
    accentColor: 0xfbbf24,
    skinColor: 0xd39472,
    swatchHex: '#14b8a6',
    headStyle: 'cap',
  },
  {
    id: 'crimson_corsair',
    name: 'Storm Buccaneer',
    tagline: 'Crimson sea coat, gold trim & windswept ocean tricorn.',
    coatColor: 0xbe123c,
    shirtColor: 0xfef9c3,
    pantsColor: 0x18181b,
    hatColor: 0x292524,
    accentColor: 0xfacc15,
    skinColor: 0xf1c2a3,
    swatchHex: '#e11d48',
    headStyle: 'tricorn',
  },
];

export const CAPTAIN_MAP: Record<CaptainId, CaptainDef> = CAPTAINS.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<CaptainId, CaptainDef>,
);

export const SAVE_KEY = 'tide_and_salvage_v1';
export const TOTAL_ZONES = 15;
export const ZONE_UNLOCK_COST = 200;
export const DRONE_PURCHASE_COST = 160;

export const DOCK_UPGRADES: DockUpgradeDef[] = [
  {
    id: 'lighthouseBeacon',
    name: 'Harbor Lighthouse Tower',
    description: 'Constructs a striped lighthouse with a sweeping beacon, boosting dock haul +$12/lv.',
    baseCost: 90,
    costScale: 1.85,
    maxLevel: 5,
    unitLabel: (lvl) => `+$${lvl * 12} haul bonus`,
  },
  {
    id: 'solarArray',
    name: 'Offshore Solar Floats',
    description: 'Deploys twin solar pontoons by the dock, increasing all salvage payouts +18%/lv.',
    baseCost: 120,
    costScale: 1.9,
    maxLevel: 4,
    unitLabel: (lvl) => `+${lvl * 18}% salvage price`,
  },
  {
    id: 'compactorCrane',
    name: 'Hydraulic Compactor Crane',
    description: 'Upgrades dock machinery & boosts maritime contract rewards +22% per rank.',
    baseCost: 165,
    costScale: 1.95,
    maxLevel: 4,
    unitLabel: (lvl) => `+${lvl * 22}% contracts`,
  },
];

export const DOCK_UPGRADE_MAP: Record<DockUpgradeId, DockUpgradeDef> = DOCK_UPGRADES.reduce(
  (acc, u) => {
    acc[u.id] = u;
    return acc;
  },
  {} as Record<DockUpgradeId, DockUpgradeDef>,
);

export const DEBRIS_TIER_META: Record<
  DebrisTier,
  { name: string; colorHex: number; valueMult: number }
> = {
  0: { name: 'Standard Salvage', colorHex: 0xffffff, valueMult: 1.0 },
  1: { name: 'Golden Ambergris Buoy', colorHex: 0xfacc15, valueMult: 3.2 },
  2: { name: 'Bio-Coral Recovery Pod', colorHex: 0x2dd4bf, valueMult: 2.0 },
};

export function getZoneUnlockCost(currentZone: number): number {
  const z = Math.max(1, Math.min(TOTAL_ZONES, Math.floor(currentZone)));
  return Math.round((ZONE_UNLOCK_COST * Math.pow(1.45, z - 1)) / 25) * 25;
}

export const VESSELS: VesselDef[] = [
  {
    id: 'skiff',
    name: 'Timber Skiff',
    cost: 0,
    skimKgPerSec: 1.4,
    skimRadius: 1.9,
    speed: 7.2,
    isMotorized: false,
    tagline: 'Nimble wooden hull with a hand-hauled bow net.',
    color: '#f59e0b',
  },
  {
    id: 'catamaran',
    name: 'Twin-Hull Skimmer',
    cost: 45,
    skimKgPerSec: 2.8,
    skimRadius: 2.5,
    speed: 8.4,
    isMotorized: true,
    tagline: 'Wide catamaran pontoons funnel floating plastic straight into the hold.',
    color: '#22d3ee',
  },
  {
    id: 'trawler',
    name: 'Hydro-Vac Trawler',
    cost: 240,
    skimKgPerSec: 5.5,
    skimRadius: 3.2,
    speed: 9.4,
    isMotorized: true,
    tagline: 'Deck-mounted vortex intake clears dense oil drums and drift nets.',
    color: '#38bdf8',
  },
  {
    id: 'sweeper',
    name: 'Magnetic Reef Sweeper',
    cost: 1100,
    skimKgPerSec: 11.5,
    skimRadius: 4.1,
    speed: 10.6,
    isMotorized: true,
    tagline: 'Twin hydro-booms and magnetic grapple pull heavy salvage effortlessly.',
    color: '#a855f7',
  },
  {
    id: 'guardian',
    name: 'Ocean Guardian Cruiser',
    cost: 5200,
    skimKgPerSec: 24.0,
    skimRadius: 5.4,
    speed: 12.0,
    isMotorized: true,
    tagline: 'Flagship eco-catamaran. Restores entire coral rings in seconds.',
    color: '#34d399',
  },
];

export const VESSEL_MAP: Record<VesselId, VesselDef> = VESSELS.reduce(
  (acc, v) => {
    acc[v.id] = v;
    return acc;
  },
  {} as Record<VesselId, VesselDef>,
);

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'hold',
    name: 'Cargo Hold Barge',
    description: 'Increases debris storage before unloading at the Floating Dock.',
    baseCost: 15,
    costScale: 1.66,
    maxLevel: 12,
    unitLabel: (lvl) => `${(6.0 * Math.pow(1.45, lvl)).toFixed(1)} kg`,
  },
  {
    id: 'turbine',
    name: 'Vortex Intake Pump',
    description: '+25% skimming rate per level.',
    baseCost: 22,
    costScale: 1.72,
    maxLevel: 10,
    unitLabel: (lvl) => `+${lvl * 25}% skim`,
  },
  {
    id: 'boom',
    name: 'Floating Boom Span',
    description: '+12% capture net radius per level.',
    baseCost: 28,
    costScale: 1.78,
    maxLevel: 8,
    unitLabel: (lvl) => `+${lvl * 12}% span`,
  },
  {
    id: 'recycle',
    name: 'Eco-Bounty Contract',
    description: 'Increases recycling payout by +$0.40/kg at the Dock.',
    baseCost: 20,
    costScale: 1.7,
    maxLevel: 12,
    unitLabel: (lvl) => `$${(1.2 + lvl * 0.4).toFixed(2)}/kg`,
  },
  {
    id: 'engine',
    name: 'Twin Outboard Jets',
    description: '+10% boat cruising speed per level.',
    baseCost: 18,
    costScale: 1.65,
    maxLevel: 6,
    unitLabel: (lvl) => `+${lvl * 10}% speed`,
  },
];

export const UPGRADE_MAP: Record<UpgradeId, UpgradeDef> = UPGRADES.reduce(
  (acc, u) => {
    acc[u.id] = u;
    return acc;
  },
  {} as Record<UpgradeId, UpgradeDef>,
);

export const DRONE_UPGRADES: DroneUpgradeDef[] = [
  {
    id: 'droneSpeed',
    name: 'Hydrofoil Thrusters',
    description: '+25% autonomous drone travel speed.',
    baseCost: 40,
    costScale: 1.65,
    maxLevel: 10,
    unitLabel: (lvl) => `${(6.5 * (1 + lvl * 0.25)).toFixed(1)} m/s`,
  },
  {
    id: 'droneHold',
    name: 'Drone Tow Pod',
    description: 'Carries more of your hold per shuttle trip.',
    baseCost: 55,
    costScale: 1.7,
    maxLevel: 8,
    unitLabel: (lvl) => `${Math.round((0.5 + lvl * 0.05) * 100)}% hold/trip`,
  },
  {
    id: 'droneBonus',
    name: 'Sorting Barge Bonus',
    description: '+18% bonus payout every 2 shuttle deliveries.',
    baseCost: 70,
    costScale: 1.75,
    maxLevel: 8,
    unitLabel: (lvl) => `+${lvl * 18}% bonus`,
  },
];

export const DRONE_UPGRADE_MAP: Record<DroneUpgradeId, DroneUpgradeDef> = DRONE_UPGRADES.reduce(
  (acc, u) => {
    acc[u.id] = u;
    return acc;
  },
  {} as Record<DroneUpgradeId, DroneUpgradeDef>,
);

export const SKILLS: SkillDef[] = [
  {
    id: 'skim_vortex',
    branch: 'skimmer',
    tier: 1,
    name: 'Hydro Vortex',
    description: '+15% debris intake speed per rank.',
    maxRank: 3,
    costPerRank: 1,
  },
  {
    id: 'skim_wide',
    branch: 'skimmer',
    tier: 2,
    name: 'Wide Boom Nets',
    description: '+12% skimmer capture radius per rank.',
    maxRank: 2,
    costPerRank: 1,
    requires: 'skim_vortex',
  },
  {
    id: 'skim_overdrive',
    branch: 'skimmer',
    tier: 3,
    name: 'Turbine Overdrive [Q]',
    description: 'Capstone: Press Q for 2.8x skim speed & +45% boom width for 12s (32s CD).',
    maxRank: 1,
    costPerRank: 2,
    requires: 'skim_wide',
  },
  {
    id: 'log_barge',
    branch: 'logistics',
    tier: 1,
    name: 'Compacted Bales',
    description: '+20% cargo hold capacity per rank.',
    maxRank: 3,
    costPerRank: 1,
  },
  {
    id: 'log_shredder',
    branch: 'logistics',
    tier: 2,
    name: 'Onboard Shredder',
    description: 'Auto-processes 12% of skimmed plastic into instant cash per rank.',
    maxRank: 2,
    costPerRank: 1,
    requires: 'log_barge',
  },
  {
    id: 'log_buoylink',
    branch: 'logistics',
    tier: 3,
    name: 'Subsea Pipeline',
    description: 'Capstone: 40% of all skimmed salvage teleports straight to the Dock!',
    maxRank: 1,
    costPerRank: 2,
    requires: 'log_shredder',
  },
  {
    id: 'reef_bounty',
    branch: 'reef',
    tier: 1,
    name: 'Clean Sea Grant',
    description: '+15% cash earned per kg recycled.',
    maxRank: 3,
    costPerRank: 1,
  },
  {
    id: 'reef_relic',
    branch: 'reef',
    tier: 2,
    name: 'Maritime Appraiser',
    description: '+35% cash payout from sunken relics per rank.',
    maxRank: 2,
    costPerRank: 1,
    requires: 'reef_bounty',
  },
  {
    id: 'reef_sanctuary',
    branch: 'reef',
    tier: 3,
    name: 'Reef Sanctuary',
    description: 'Capstone: Earn passive eco-grant $/sec scaling with cleared ocean %.',
    maxRank: 1,
    costPerRank: 2,
    requires: 'reef_relic',
  },
  {
    id: 'nav_sonar',
    branch: 'navigation',
    tier: 1,
    name: 'Sonar Ping',
    description: 'Extends HUD ping range for sunken relics (+8m per rank).',
    maxRank: 3,
    costPerRank: 1,
  },
  {
    id: 'nav_xp',
    branch: 'navigation',
    tier: 2,
    name: 'Oceanography Log',
    description: '+25% XP gained from recycling & relics per rank.',
    maxRank: 2,
    costPerRank: 1,
    requires: 'nav_sonar',
  },
  {
    id: 'nav_beacon',
    branch: 'navigation',
    tier: 3,
    name: 'Deep Sonar Flare',
    description: 'Capstone: Projects glowing cyan beacons over remaining sunken relics.',
    maxRank: 1,
    costPerRank: 2,
    requires: 'nav_xp',
  },
];

export const SKILL_MAP: Record<string, SkillDef> = SKILLS.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<string, SkillDef>,
);

export const BRANCH_META: Record<
  SkillBranch,
  { label: string; accent: string; bg: string; border: string }
> = {
  skimmer: {
    label: 'Skimmer',
    accent: 'text-cyan-300',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/30',
  },
  logistics: {
    label: 'Logistics',
    accent: 'text-amber-300',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
  },
  reef: {
    label: 'Reef Eco',
    accent: 'text-emerald-300',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
  },
  navigation: {
    label: 'Sonar',
    accent: 'text-violet-300',
    bg: 'bg-violet-500/10',
    border: 'border-violet-500/30',
  },
};

export const RELICS: RelicDef[] = [
  {
    id: 'bottle_note',
    name: 'Corked Sea Bottle',
    lore: 'Contains a faded 1974 tide chart and a lucky brass coin.',
    rewardCash: 40,
    rewardXp: 35,
    color: '#38bdf8',
    shape: 'gem',
  },
  {
    id: 'brass_compass',
    name: 'Tarnished Pocket Compass',
    lore: 'Needle still snaps north despite decades in salt spray.',
    rewardCash: 70,
    rewardXp: 50,
    color: '#f59e0b',
    shape: 'compass',
  },
  {
    id: 'ship_bell',
    name: 'Bronze Fog Bell',
    lore: 'Rings clearly when cleaned of barnacles.',
    rewardCash: 115,
    rewardXp: 75,
    color: '#fbbf24',
    shape: 'ring',
  },
  {
    id: 'pearl_shell',
    name: 'Iridescent Giant Clam',
    lore: 'Sheltered a luminous pearl beneath floating drift nets.',
    rewardCash: 180,
    rewardXp: 110,
    color: '#e879f9',
    shape: 'gem',
  },
  {
    id: 'astrolabe',
    name: 'Mariner’s Astrolabe',
    lore: 'Engraved star arcs used by early reef surveyors.',
    rewardCash: 290,
    rewardXp: 160,
    color: '#22d3ee',
    shape: 'ring',
  },
  {
    id: 'captain_chest',
    name: 'Sealed Salvage Strongbox',
    lore: 'Watertight lockbox recovered from the outer reef shelf.',
    rewardCash: 480,
    rewardXp: 230,
    color: '#f97316',
    shape: 'chest',
  },
  {
    id: 'coral_crown',
    name: 'Living Coral Crown',
    lore: 'Bioluminescent reef formation thriving once sunlight returned.',
    rewardCash: 820,
    rewardXp: 340,
    color: '#34d399',
    shape: 'gem',
  },
  {
    id: 'sunken_chrono',
    name: 'Golden Chronometer',
    lore: 'Precision marine timepiece preserved in a crystal dome.',
    rewardCash: 1400,
    rewardXp: 500,
    color: '#facc15',
    shape: 'compass',
  },
];

export function getUpgradeCost(
  def: { baseCost: number; costScale: number },
  currentLevel: number,
  fleetScale = 1,
): number {
  return Math.round(def.baseCost * Math.pow(def.costScale, currentLevel) * fleetScale);
}

export function xpNeededForLevel(level: number): number {
  const safe = Number.isFinite(level) ? Math.max(1, Math.min(200, Math.floor(level))) : 1;
  return Math.round(40 * Math.pow(1.36, safe - 1));
}
