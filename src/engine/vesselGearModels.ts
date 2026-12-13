import * as THREE from 'three';
import { VesselId } from '../types/game';

interface MarinePbrMaps {
  brushedBump: THREE.CanvasTexture;
  brushedRough: THREE.CanvasTexture;
  deckBump: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
}

let cachedMaps: MarinePbrMaps | null = null;

function makeCanvas(N = 128): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  return [c, c.getContext('2d')!];
}

function finalize(c: HTMLCanvasElement, repeat = 3): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

function getMarineMaps(): MarinePbrMaps | null {
  if (typeof document === 'undefined') return null;
  if (cachedMaps) return cachedMaps;
  const N = 128;

  // Brushed Marine Stainless / Bronze
  const [bc, bCtx] = makeCanvas(N);
  const [rc, rCtx] = makeCanvas(N);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, N, N);
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, N, N);
  for (let i = 0; i < 150; i++) {
    const x = (i * 43) % N;
    const y = (i * 19) % N;
    const w = 16 + (i % 24);
    bCtx.fillStyle = i % 3 === 0 ? 'rgba(200,200,200,0.34)' : 'rgba(65,65,65,0.34)';
    bCtx.fillRect(x, y, w, 1);
    rCtx.fillStyle = i % 4 === 0 ? 'rgba(130,130,130,0.4)' : 'rgba(55,55,55,0.4)';
    rCtx.fillRect(x, y, w, 1.2);
  }

  // Marine Diamond-Plate Non-Skid Deck
  const [dc, dCtx] = makeCanvas(N);
  dCtx.fillStyle = '#686868';
  dCtx.fillRect(0, 0, N, N);
  const step = 10;
  for (let y = 0; y < N; y += step) {
    for (let x = 0; x < N; x += step) {
      dCtx.save();
      dCtx.translate(x + 5, y + 5);
      dCtx.rotate(((x + y) / step) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
      dCtx.fillStyle = '#d4d4d4';
      dCtx.fillRect(-3.2, -1.1, 6.4, 2.2);
      dCtx.restore();
    }
  }

  // Oiled Teak Wood Handle / Gaff Shaft
  const [wc, wCtx] = makeCanvas(N);
  wCtx.fillStyle = '#808080';
  wCtx.fillRect(0, 0, N, N);
  for (let i = 0; i < 64; i++) {
    wCtx.fillStyle = i % 3 === 0 ? '#5c5c5c' : '#a4a4a4';
    wCtx.fillRect((i * 2.1) % N, 0, 1.4, N);
  }

  cachedMaps = {
    brushedBump: finalize(bc, 3),
    brushedRough: finalize(rc, 3),
    deckBump: finalize(dc, 4),
    woodBump: finalize(wc, 2),
  };
  return cachedMaps;
}

export interface MarineGearMaterials {
  steel: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  gunmetal: THREE.MeshStandardMaterial;
  teak: THREE.MeshStandardMaterial;
  nonSkid: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial;
  glowCyan: THREE.MeshBasicMaterial;
}

export function createMarineGearMaterials(accentHex: string | number = 0x22d3ee): MarineGearMaterials {
  const m = getMarineMaps();
  return {
    steel: new THREE.MeshStandardMaterial({
      color: 0xdbe4ee,
      bumpMap: m?.brushedBump ?? null,
      bumpScale: 0.01,
      roughnessMap: m?.brushedRough ?? null,
      metalness: 0.92,
      roughness: 0.18,
      envMapIntensity: 1.5,
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      bumpMap: m?.brushedBump ?? null,
      bumpScale: 0.008,
      roughnessMap: m?.brushedRough ?? null,
      metalness: 0.88,
      roughness: 0.22,
      envMapIntensity: 1.38,
    }),
    gunmetal: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      bumpMap: m?.brushedBump ?? null,
      bumpScale: 0.012,
      roughnessMap: m?.brushedRough ?? null,
      metalness: 0.78,
      roughness: 0.34,
      envMapIntensity: 1.15,
    }),
    teak: new THREE.MeshStandardMaterial({
      color: 0x8f4d22,
      bumpMap: m?.woodBump ?? null,
      bumpScale: 0.015,
      roughness: 0.68,
      metalness: 0.05,
    }),
    nonSkid: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      bumpMap: m?.deckBump ?? null,
      bumpScale: 0.016,
      metalness: 0.45,
      roughness: 0.52,
      envMapIntensity: 0.95,
    }),
    hazard: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      bumpMap: m?.brushedBump ?? null,
      bumpScale: 0.008,
      metalness: 0.52,
      roughness: 0.3,
    }),
    glowCyan: new THREE.MeshBasicMaterial({ color: accentHex }),
  };
}

/**
 * Multi-vane PBR Bow Skimmer Drum + Pillow-Block Brackets + Side Funnel Vanes.
 */
export function buildBowSkimmerReel(
  width: number,
  radius: number,
  mats: MarineGearMaterials,
  isSkiff: boolean,
): { mount: THREE.Group; rotor: THREE.Group } {
  const mount = new THREE.Group();

  // Bearing bracket arms + angled deflector wing plates on left & right
  for (const sx of [-width * 0.52, width * 0.52]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.32), mats.gunmetal);
    bracket.position.set(sx, 0.05, 0.12);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.42), mats.hazard);
    wing.position.set(sx * 1.04, 0, -0.06);
    wing.rotation.y = sx < 0 ? 0.32 : -0.32;
    mount.add(bracket, wing);
  }

  // Exposed rotating paddlewheel drum (spinned around local X via boatAndProps `intakeRotor.rotation.x`)
  const rotor = new THREE.Group();
  mount.add(rotor);

  const coreShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, width, 12),
    isSkiff ? mats.teak : mats.bronze,
  );
  coreShaft.rotation.z = Math.PI / 2;
  rotor.add(coreShaft);

  for (const rz of [-width * 0.45, 0, width * 0.45]) {
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.95, radius * 0.95, 0.04, 14),
      mats.gunmetal,
    );
    flange.rotation.z = Math.PI / 2;
    flange.position.x = rz;
    rotor.add(flange);
  }

  const vaneCount = isSkiff ? 5 : 6;
  for (let i = 0; i < vaneCount; i++) {
    const a = (i / vaneCount) * Math.PI * 2;
    const vane = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.92, 0.025, radius * 0.65),
      i % 2 === 0 ? mats.steel : mats.bronze,
    );
    vane.position.set(0, Math.cos(a) * radius * 0.72, Math.sin(a) * radius * 0.72);
    vane.rotation.x = a;
    rotor.add(vane);
  }

  return { mount, rotor };
}

/**
 * 3-Blade Pitched Marine Bronze Propeller + Cone Hub.
 */
export function buildSternPropeller(scale: number, mats: MarineGearMaterials): THREE.Group {
  const prop = new THREE.Group();
  const hub = new THREE.Mesh(
    new THREE.ConeGeometry(0.075 * scale, 0.16 * scale, 10),
    mats.steel,
  );
  hub.rotation.x = Math.PI / 2;
  prop.add(hub);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.z = a;
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.085 * scale, 0.2 * scale, 0.024 * scale),
      mats.bronze,
    );
    blade.position.y = 0.11 * scale;
    blade.rotation.y = 0.45;
    bladeHolder.add(blade);
    prop.add(bladeHolder);
  }
  return prop;
}

/**
 * Captain's Handheld Brass & Ash Salvage Gaff Hook (for Skiff) or Ship's Wheel Helm.
 */
export function buildCaptainSalvageGaff(mats: MarineGearMaterials): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.15, 8), mats.teak);
  pole.rotation.x = Math.PI / 2;
  pole.position.z = -0.35;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 10), mats.bronze);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = -0.9;

  const hookShape = new THREE.Shape();
  hookShape.moveTo(0, 0.88);
  hookShape.quadraticCurveTo(0.14, 1.02, 0.03, 1.12);
  hookShape.quadraticCurveTo(-0.1, 1.16, -0.14, 1.03);
  hookShape.lineTo(-0.09, 1.01);
  hookShape.quadraticCurveTo(-0.06, 1.1, 0.02, 1.07);
  hookShape.quadraticCurveTo(0.09, 1.0, -0.02, 0.9);
  hookShape.closePath();

  const hookGeo = new THREE.ExtrudeGeometry(hookShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    bevelSegments: 2,
  });
  hookGeo.rotateX(-Math.PI / 2);
  hookGeo.translate(0, -0.007, 0);
  const hook = new THREE.Mesh(hookGeo, mats.steel);
  g.add(pole, collar, hook);
  return g;
}

export function buildShipsHelmWheel(mats: MarineGearMaterials): THREE.Group {
  const wheel = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.34, 8), mats.gunmetal);
  stand.position.y = 0.17;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 8, 16), mats.teak);
  rim.position.set(0, 0.38, -0.04);
  const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8), mats.bronze);
  centerHub.rotation.x = Math.PI / 2;
  centerHub.position.set(0, 0.38, -0.04);
  wheel.add(stand, rim, centerHub);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.44, 6), mats.bronze);
    spoke.position.set(0, 0.38, -0.04);
    spoke.rotation.z = a;
    wheel.add(spoke);
  }
  return wheel;
}

export function getVesselAccentColor(vesselId: VesselId): number {
  switch (vesselId) {
    case 'skiff':
      return 0xf59e0b;
    case 'catamaran':
      return 0x22d3ee;
    case 'trawler':
      return 0x38bdf8;
    case 'sweeper':
      return 0xa855f7;
    case 'guardian':
      return 0x34d399;
  }
}
