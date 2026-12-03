import { describe, expect, it } from 'vitest';
import { getUpgradeCost, TOTAL_ZONES, UPGRADE_MAP, xpNeededForLevel } from '../../data/gameData';
import {
  generateRelics,
  getVisibleZones,
  getZoneBounds,
  OceanDebrisField,
} from '../oceanField';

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

  it('places relics near generated debris and never auto-reveals empty coordinates', () => {
    const field = new OceanDebrisField();
    const relics = generateRelics([], [], field);
    expect(relics.length).toBeGreaterThan(0);
    expect(field.getLocalDebrisAt(9999, 9999, 1)).toBe(1);
  });

  it('computes safe finite XP and upgrade costs', () => {
    expect(xpNeededForLevel(1)).toBe(40);
    expect(xpNeededForLevel(Number.NaN)).toBe(40);
    expect(getUpgradeCost(UPGRADE_MAP.hold, 0)).toBe(15);
  });
});
