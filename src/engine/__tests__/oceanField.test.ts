import { describe, expect, it } from 'vitest';
import { getUpgradeCost, TOTAL_ZONES, UPGRADE_MAP, xpNeededForLevel } from '../../data/gameData';
import {
  DOCK_POS,
  generateRelics,
  getVisibleZones,
  getZoneBounds,
  OceanDebrisField,
} from '../oceanField';
import { SkimmerDrone } from '../SkimmerDrone';

describe('OceanDebrisField & Progression Math', () => {
  it('computes strictly 3 visible zones [prev, current, next]', () => {
    expect(getVisibleZones(1)).toEqual([1, 2]);
    expect(getVisibleZones(5)).toEqual([4, 5, 6]);
    expect(getVisibleZones(TOTAL_ZONES)).toEqual([TOTAL_ZONES - 1, TOTAL_ZONES]);
  });

  it('computes monotonically expanding zone ring bounds', () => {
    for (let z = 1; z <= TOTAL_ZONES; z++) {
      const b = getZoneBounds(z);
      expect(b.outerRadius).toBeGreaterThan(b.innerRadius);
    }
  });

  it('sanitizes NaN/Infinity/negative saved zone mass safely', () => {
    const base = new OceanDebrisField();
    const z1 = base.zones.get(1)!;
    const corrupted = new Array<number>(z1.count).fill(0);
    corrupted[0] = Number.NaN;
    corrupted[1] = Number.POSITIVE_INFINITY;
    corrupted[2] = -5;

    const restored = new OceanDebrisField({ 1: corrupted });
    const rz1 = restored.zones.get(1)!;
    expect(Number.isFinite(rz1.mass[0])).toBe(true);
    expect(rz1.mass[0]).toBeGreaterThan(0);
    expect(Number.isFinite(rz1.mass[1])).toBe(true);
    expect(rz1.mass[2]).toBeGreaterThan(0);
  });

  it('skims local debris via spatial grid and tracks zone cleared percentage', () => {
    const field = new OceanDebrisField();
    const z1 = field.zones.get(1)!;
    const targetX = z1.posX[0];
    const targetZ = z1.posZ[0];

    const res = field.skimAt(1, targetX, targetZ, 3.0, 50);
    expect(res.kgSkimmed).toBeGreaterThan(0);
    expect(res.changedByZone.get(1)?.length).toBeGreaterThan(0);
    expect(field.getZoneClearedPct(1)).toBeGreaterThan(0);
  });

  it('snaps remaining tiny stragglers at >=98.5% cleared', () => {
    const field = new OceanDebrisField();
    const z1 = field.zones.get(1)!;
    for (let i = 1; i < z1.count; i++) z1.mass[i] = 0;
    z1.mass[0] = z1.initialMass[0] * 0.1;

    expect(field.snapTinyRemainderIfComplete(1)).toBe(true);
    expect(field.getZoneClearedPct(1)).toBe(100);
    expect(field.hasRemainingMassUpTo(1)).toBe(false);
  });

  it('places relics near generated debris and reports zero debris on empty coordinates', () => {
    const field = new OceanDebrisField();
    const relics = generateRelics([], [], field);
    expect(relics.length).toBeGreaterThan(0);
    expect(field.getLocalDebrisAt(9999, 9999, 1)).toBe(0);
  });

  it('relocates debris across spatial buckets so relocated items remain skimmable', () => {
    const field = new OceanDebrisField();
    const z1 = field.zones.get(1)!;
    // Clear all but item 0 so we test item 0 relocation cleanly
    for (let i = 1; i < z1.count; i++) z1.mass[i] = 0;

    const newX = 120;
    const newZ = 120;
    field.relocateDebris(z1, 0, newX, newZ);

    const res = field.skimAt(1, newX, newZ, 2.5, 100);
    expect(res.kgSkimmed).toBeGreaterThan(0);
    expect(z1.mass[0]).toBe(0);
  });

  it('runs SkimmerDrone two-trip cycle and triggers eco-bounty callback', () => {
    const drone = new SkimmerDrone();
    let boatHold = 20;
    let deliveredTotal = 0;
    let bonusCount = 0;

    for (let step = 0; step < 60; step++) {
      drone.update(0.25, step * 0.25, {
        enabled: true,
        speed: 40,
        perTripCapacity: 5,
        boatX: DOCK_POS.x + 8,
        boatZ: DOCK_POS.z + 8,
        holdKg: boatHold,
        onPickupFromHold: (req) => {
          const take = Math.min(req, boatHold);
          boatHold -= take;
          return take;
        },
        onDeliverToDock: (kg) => {
          deliveredTotal += kg;
        },
        onCycleBonus: () => {
          bonusCount += 1;
        },
      });
      if (bonusCount > 0) break;
    }

    expect(deliveredTotal).toBe(10);
    expect(bonusCount).toBe(1);
    expect(drone.cyclesCompleted).toBe(1);
  });

  it('computes safe finite XP and upgrade costs', () => {
    expect(xpNeededForLevel(1)).toBe(40);
    expect(xpNeededForLevel(Number.NaN)).toBe(40);
    expect(getUpgradeCost(UPGRADE_MAP.hold, 0)).toBe(15);
  });
});
