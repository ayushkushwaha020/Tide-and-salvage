import { DEBRIS_TIER_META, RELICS, TOTAL_ZONES } from '../data/gameData';
import { DebrisTier, RelicInstance } from '../types/game';

export const DOCK_POS = { x: 0, z: 0 };
export const DOCK_CLEAR_RADIUS = 9.0;
export const DOCK_INTERACT_RADIUS = 6.5;
export const ZONE_BASE_RADIUS = 24;
export const ZONE_RING_WIDTH = 13;

export function getZoneBounds(zone: number): { innerRadius: number; outerRadius: number } {
  const clamped = Math.max(1, Math.min(TOTAL_ZONES, zone));
  if (clamped === 1) {
    return { innerRadius: DOCK_CLEAR_RADIUS, outerRadius: ZONE_BASE_RADIUS };
  }
  return {
    innerRadius: ZONE_BASE_RADIUS + (clamped - 2) * ZONE_RING_WIDTH,
    outerRadius: ZONE_BASE_RADIUS + (clamped - 1) * ZONE_RING_WIDTH,
  };
}

export function getVisibleZones(currentZone: number): number[] {
  const zones: number[] = [];
  if (currentZone > 1) zones.push(currentZone - 1);
  zones.push(currentZone);
  if (currentZone < TOTAL_ZONES) zones.push(currentZone + 1);
  return zones;
}

export type DebrisKind = 'plastic' | 'drum' | 'crate';

export interface ZoneFieldData {
  zone: number;
  count: number;
  posX: Float32Array;
  posZ: Float32Array;
  yaw: Float32Array;
  phase: Float32Array;
  kind: Uint8Array; // 0=plastic, 1=drum, 2=crate
  tier: Uint8Array; // 0=normal, 1=golden ambergris, 2=bio-coral pod
  initialMass: Float32Array;
  mass: Float32Array;
  totalInitialMass: number;
  kgPerUnit: number;
  spatialBuckets: Map<number, number[]>;
}

const CELL_SIZE = 3.0;
const KEY_STRIDE = 1024;
function spatialKey(cx: number, cz: number): number {
  return (cx + 512) * KEY_STRIDE + (cz + 512);
}

export class OceanDebrisField {
  public readonly zones: Map<number, ZoneFieldData> = new Map();
  private readonly _changedByZone = new Map<number, number[]>();
  private readonly _candidates: { zone: number; idx: number; dist: number }[] = [];

  constructor(savedZoneMass?: Record<number, number[]>) {
    for (let z = 1; z <= TOTAL_ZONES; z++) {
      this.zones.set(z, this.buildZone(z, savedZoneMass?.[z]));
    }
  }

  private buildZone(zone: number, saved?: number[]): ZoneFieldData {
    const { innerRadius, outerRadius } = getZoneBounds(zone);
    const targetCount = zone === 1 ? 360 : 320;
    const area = Math.PI * (outerRadius * outerRadius - innerRadius * innerRadius);
    const step = Math.max(1.8, Math.sqrt(area / targetCount));

    const items: {
      x: number;
      z: number;
      yaw: number;
      phase: number;
      kind: number;
      tier: DebrisTier;
      init: number;
    }[] = [];
    const steps = Math.ceil((outerRadius * 2) / step);
    for (let gz = 0; gz < steps; gz++) {
      for (let gx = 0; gx < steps; gx++) {
        const bx = -outerRadius + (gx + 0.5) * step;
        const bz = -outerRadius + (gz + 0.5) * step;
        const r = Math.hypot(bx, bz);
        if (r > outerRadius - 0.9 || r < innerRadius + 0.7) continue;

        const hash = Math.sin((gx + zone * 29) * 12.9898 + (gz + zone * 19) * 78.233) * 43758.5453;
        const f1 = hash - Math.floor(hash);
        const f2 = hash * 1.61 - Math.floor(hash * 1.61);
        const f3 = hash * 2.43 - Math.floor(hash * 2.43);

        const wx = bx + (f1 - 0.5) * step * 0.48;
        const wz = bz + (f2 - 0.5) * step * 0.48;
        const wr = Math.hypot(wx, wz);
        if (wr > outerRadius - 0.8 || wr < innerRadius + 0.5) continue;

        const kindRoll = f2;
        const kind = kindRoll > 0.82 ? 2 : kindRoll > 0.55 ? 1 : 0;
        let tier: DebrisTier = 0;
        if (items.length >= 8) {
          if (f3 > 0.942) tier = 1; // Golden Ambergris (~5.8%)
          else if (f3 > 0.892) tier = 2; // Bio-Coral Pod (~5.0%)
        }
        const init =
          (kind === 2 ? 1.5 : kind === 1 ? 1.2 : 0.9) *
          (1 + (zone - 1) * 0.05) *
          (tier === 1 ? 1.15 : 1.0);

        items.push({
          x: wx,
          z: wz,
          yaw: f1 * Math.PI * 2,
          phase: f2 * Math.PI * 2,
          kind,
          tier,
          init,
        });
      }
    }

    const count = items.length;
    const posX = new Float32Array(count);
    const posZ = new Float32Array(count);
    const yaw = new Float32Array(count);
    const phase = new Float32Array(count);
    const kind = new Uint8Array(count);
    const tier = new Uint8Array(count);
    const initialMass = new Float32Array(count);
    const mass = new Float32Array(count);
    const spatialBuckets = new Map<number, number[]>();

    let totalInitialMass = 0;
    const useSaved = Array.isArray(saved) && saved.length === count;

    for (let i = 0; i < count; i++) {
      const it = items[i];
      posX[i] = it.x;
      posZ[i] = it.z;
      yaw[i] = it.yaw;
      phase[i] = it.phase;
      kind[i] = it.kind;
      tier[i] = it.tier;
      initialMass[i] = it.init;
      const sv = useSaved ? saved[i] : it.init;
      mass[i] =
        typeof sv === 'number' && Number.isFinite(sv) && sv >= 0 ? Math.min(it.init, sv) : it.init;
      totalInitialMass += it.init;

      const cx = Math.floor(it.x / CELL_SIZE);
      const cz = Math.floor(it.z / CELL_SIZE);
      const key = spatialKey(cx, cz);
      let bucket = spatialBuckets.get(key);
      if (!bucket) {
        bucket = [];
        spatialBuckets.set(key, bucket);
      }
      bucket.push(i);
    }

    return {
      zone,
      count,
      posX,
      posZ,
      yaw,
      phase,
      kind,
      tier,
      initialMass,
      mass,
      totalInitialMass,
      kgPerUnit: 1.0 * Math.pow(1.25, zone - 1),
      spatialBuckets,
    };
  }

  public getZoneClearedPct(zone: number): number {
    const data = this.zones.get(zone);
    if (!data || data.totalInitialMass <= 0) return 100;
    let rem = 0;
    for (let i = 0; i < data.count; i++) rem += data.mass[i];
    return Math.max(0, Math.min(100, (1 - rem / data.totalInitialMass) * 100));
  }

  public getOceanClearedPct(): number {
    let totalInit = 0;
    let totalRem = 0;
    for (let z = 1; z <= TOTAL_ZONES; z++) {
      const data = this.zones.get(z);
      if (!data) continue;
      totalInit += data.totalInitialMass;
      for (let i = 0; i < data.count; i++) totalRem += data.mass[i];
    }
    if (totalInit <= 0) return 100;
    const pct = (1 - totalRem / totalInit) * 100;
    return pct < 0.001 ? 0 : Math.min(100, pct);
  }

  public hasRemainingMassUpTo(maxZone: number): boolean {
    for (let z = 1; z <= maxZone; z++) {
      const data = this.zones.get(z);
      if (!data) continue;
      for (let i = 0; i < data.count; i++) {
        if (data.mass[i] > 0.001) return true;
      }
    }
    return false;
  }

  public snapTinyRemainderIfComplete(zone: number): boolean {
    if (this.getZoneClearedPct(zone) < 98.0) return false;
    return this.clearZone(zone);
  }

  public clearZone(zone: number): boolean {
    const data = this.zones.get(zone);
    if (!data) return false;
    let changed = false;
    for (let i = 0; i < data.count; i++) {
      if (data.mass[i] > 0) {
        data.mass[i] = 0;
        changed = true;
      }
    }
    return changed;
  }

  /**
   * Relocates a debris piece inside spatialBuckets when vacuum pull moves it across cells.
   */
  public relocateDebris(data: ZoneFieldData, idx: number, newX: number, newZ: number) {
    const oldCx = Math.floor(data.posX[idx] / CELL_SIZE);
    const oldCz = Math.floor(data.posZ[idx] / CELL_SIZE);
    const newCx = Math.floor(newX / CELL_SIZE);
    const newCz = Math.floor(newZ / CELL_SIZE);

    data.posX[idx] = newX;
    data.posZ[idx] = newZ;

    if (oldCx === newCx && oldCz === newCz) return;

    const oldBucket = data.spatialBuckets.get(spatialKey(oldCx, oldCz));
    if (oldBucket) {
      const pos = oldBucket.indexOf(idx);
      if (pos !== -1) {
        oldBucket[pos] = oldBucket[oldBucket.length - 1];
        oldBucket.pop();
      }
    }

    const nKey = spatialKey(newCx, newCz);
    let newBucket = data.spatialBuckets.get(nKey);
    if (!newBucket) {
      newBucket = [];
      data.spatialBuckets.set(nKey, newBucket);
    }
    newBucket.push(idx);
  }

  public getLocalDebrisAt(x: number, z: number, maxZone = TOTAL_ZONES): number {
    const r = 3.2;
    const minCx = Math.floor((x - r) / CELL_SIZE);
    const maxCx = Math.floor((x + r) / CELL_SIZE);
    const minCz = Math.floor((z - r) / CELL_SIZE);
    const maxCz = Math.floor((z + r) / CELL_SIZE);
    const rSq = r * r;

    let sum = 0;
    let cnt = 0;
    for (let zIdx = 1; zIdx <= maxZone; zIdx++) {
      const data = this.zones.get(zIdx);
      if (!data) continue;
      for (let cz = minCz; cz <= maxCz; cz++) {
        for (let cx = minCx; cx <= maxCx; cx++) {
          const bucket = data.spatialBuckets.get(spatialKey(cx, cz));
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const i = bucket[k];
            if (data.mass[i] <= 0.001) continue;
            const dx = data.posX[i] - x;
            const dz = data.posZ[i] - z;
            if (dx * dx + dz * dz <= rSq) {
              sum += data.mass[i];
              cnt++;
            }
          }
        }
      }
    }
    return cnt > 0 ? sum / cnt : 0;
  }

  public skimAt(
    currentZone: number,
    wx: number,
    wz: number,
    radius: number,
    kgBudget: number,
  ): {
    kgSkimmed: number;
    weightedValueMult: number;
    collectedRareTiers: DebrisTier[];
    changedByZone: Map<number, number[]>;
  } {
    const changedByZone = this._changedByZone;
    changedByZone.clear();
    const collectedRareTiers: DebrisTier[] = [];
    if (kgBudget <= 0) {
      return { kgSkimmed: 0, weightedValueMult: 1, collectedRareTiers, changedByZone };
    }

    const minCx = Math.floor((wx - radius) / CELL_SIZE);
    const maxCx = Math.floor((wx + radius) / CELL_SIZE);
    const minCz = Math.floor((wz - radius) / CELL_SIZE);
    const maxCz = Math.floor((wz + radius) / CELL_SIZE);
    const rSq = radius * radius;

    const candidates = this._candidates;
    candidates.length = 0;
    for (let zIdx = 1; zIdx <= currentZone; zIdx++) {
      const data = this.zones.get(zIdx);
      if (!data) continue;
      for (let cz = minCz; cz <= maxCz; cz++) {
        for (let cx = minCx; cx <= maxCx; cx++) {
          const bucket = data.spatialBuckets.get(spatialKey(cx, cz));
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const i = bucket[k];
            if (data.mass[i] <= 0.001) continue;
            const dx = data.posX[i] - wx;
            const dz = data.posZ[i] - wz;
            const dSq = dx * dx + dz * dz;
            if (dSq <= rSq) {
              candidates.push({ zone: zIdx, idx: i, dist: Math.sqrt(dSq) });
            }
          }
        }
      }
    }

    if (candidates.length === 0) {
      return { kgSkimmed: 0, weightedValueMult: 1, collectedRareTiers, changedByZone };
    }
    candidates.sort((a, b) => a.dist - b.dist);

    let remBudget = kgBudget;
    let totalKg = 0;
    let weightedSum = 0;

    for (const c of candidates) {
      if (remBudget <= 0.0001) break;
      const data = this.zones.get(c.zone)!;
      const cur = data.mass[c.idx];
      const maxUnits = remBudget / data.kgPerUnit;
      const take = Math.min(cur, maxUnits);
      if (take > 0) {
        const clearedNow = cur - take < 0.05;
        const actualTake = clearedNow ? cur : take;
        data.mass[c.idx] = cur - actualTake;
        const kg = actualTake * data.kgPerUnit;
        const dTier = data.tier[c.idx] as DebrisTier;
        totalKg += kg;
        weightedSum += kg * DEBRIS_TIER_META[dTier].valueMult;
        remBudget -= kg;

        if (clearedNow && dTier !== 0) {
          collectedRareTiers.push(dTier);
        }

        let list = changedByZone.get(c.zone);
        if (!list) {
          list = [];
          changedByZone.set(c.zone, list);
        }
        list.push(c.idx);
      }
    }

    return {
      kgSkimmed: totalKg,
      weightedValueMult: totalKg > 0 ? weightedSum / totalKg : 1,
      collectedRareTiers,
      changedByZone,
    };
  }
}

export function generateRelics(
  foundIds: string[],
  revealedIds: string[] = [],
  field?: OceanDebrisField,
): RelicInstance[] {
  const foundSet = new Set(foundIds);
  const revealedSet = new Set(revealedIds);
  const instances: RelicInstance[] = [];

  const RELIC_ZONES = [1, 1, 2, 4, 6, 8, 10, 13];
  for (let i = 0; i < RELICS.length; i++) {
    const def = RELICS[i];
    const targetZone = RELIC_ZONES[i] ?? Math.min(TOTAL_ZONES, 2 + i);
    const { innerRadius, outerRadius } = getZoneBounds(targetZone);
    const angle = i * 2.3999632 + 0.5;
    const rad = innerRadius + (outerRadius - innerRadius) * (0.35 + ((i * 19) % 50) / 100);
    let x = Math.cos(angle) * rad;
    let z = Math.sin(angle) * rad;

    const zData = field?.zones.get(targetZone);
    if (zData && zData.count > 0) {
      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let s = 0; s < zData.count; s++) {
        const dx = zData.posX[s] - x;
        const dz = zData.posZ[s] - z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = s;
        }
      }
      x = zData.posX[bestIdx];
      z = zData.posZ[bestIdx];
    }

    instances.push({
      def,
      x,
      z,
      collected: foundSet.has(def.id),
      revealed: foundSet.has(def.id) || revealedSet.has(def.id),
    });
  }
  return instances;
}
