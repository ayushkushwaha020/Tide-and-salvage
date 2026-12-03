import * as THREE from 'three';
import { VESSEL_MAP } from '../data/gameData';
import { VesselId } from '../types/game';
import { DOCK_INTERACT_RADIUS, DOCK_POS } from './oceanField';

export class SalvageBoatRig {
  public readonly root = new THREE.Group();
  private hullGroup = new THREE.Group();
  private cargoPile!: THREE.Mesh;
  private boomRing!: THREE.Mesh;
  private intakeRotor: THREE.Object3D | null = null;
  private tiltTarget = 0;

  constructor() {
    this.buildRing();
    this.setVessel('skiff');
  }

  private buildRing() {
    const geo = new THREE.RingGeometry(0.92, 1.0, 44);
    geo.rotateX(-Math.PI / 2);
    this.boomRing = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    this.boomRing.position.y = 0.08;
    this.root.add(this.boomRing);
    this.root.add(this.hullGroup);
  }

  public setVessel(vesselId: VesselId) {
    this.disposeGroup(this.hullGroup);
    while (this.hullGroup.children.length > 0) {
      this.hullGroup.remove(this.hullGroup.children[0]);
    }
    this.intakeRotor = null;

    const def = VESSEL_MAP[vesselId];
    const hullMat = new THREE.MeshLambertMaterial({ color: def.color });
    const deckMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const trimMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const isCatamaran = vesselId === 'catamaran' || vesselId === 'guardian';
    const scale =
      vesselId === 'skiff'
        ? 0.9
        : vesselId === 'catamaran'
          ? 1.05
          : vesselId === 'trawler'
            ? 1.15
            : vesselId === 'sweeper'
              ? 1.25
              : 1.4;

    if (isCatamaran) {
      const pontoonGeo = new THREE.BoxGeometry(0.42 * scale, 0.34, 2.7 * scale);
      for (const px of [-0.62 * scale, 0.62 * scale]) {
        const p = new THREE.Mesh(pontoonGeo, hullMat);
        p.position.set(px, 0.14, 0);
        p.castShadow = true;
        this.hullGroup.add(p);
      }
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(1.55 * scale, 0.14, 2.2 * scale),
        deckMat,
      );
      deck.position.set(0, 0.34, 0);
      deck.castShadow = true;
      this.hullGroup.add(deck);
    } else {
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(1.35 * scale, 0.44, 2.5 * scale),
        hullMat,
      );
      hull.position.set(0, 0.18, 0);
      hull.castShadow = true;
      this.hullGroup.add(hull);

      const bow = new THREE.Mesh(
        new THREE.ConeGeometry(0.75 * scale, 0.9 * scale, 4),
        hullMat,
      );
      bow.rotation.x = Math.PI / 2;
      bow.rotation.y = Math.PI / 4;
      bow.scale.set(1.1, 1, 0.45);
      bow.position.set(0, 0.2, -1.55 * scale);
      this.hullGroup.add(bow);
    }

    // Cabin wheelhouse (aft)
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(0.85 * scale, 0.65, 0.85 * scale),
      deckMat,
    );
    cabin.position.set(0, 0.68, 0.55 * scale);
    cabin.castShadow = true;
    this.hullGroup.add(cabin);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.74 * scale, 0.26, 0.1),
      glassMat,
    );
    visor.position.set(0, 0.78, 0.55 * scale - 0.42 * scale);
    this.hullGroup.add(visor);

    // Bow skimmer intake bar / rotor
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 1.3 * scale, 10),
      trimMat,
    );
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.18, -1.25 * scale);
    this.hullGroup.add(bar);
    this.intakeRotor = bar;

    // Cargo hold scrap pile (scales up with hold ratio)
    this.cargoPile = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.45 * scale, 0),
      new THREE.MeshLambertMaterial({ color: 0xfacc15 }),
    );
    this.cargoPile.position.set(0, 0.48, -0.35 * scale);
    this.cargoPile.visible = false;
    this.hullGroup.add(this.cargoPile);
  }

  public update(
    dt: number,
    elapsed: number,
    opts: {
      speedNorm: number;
      turnRate: number;
      holdRatio: number;
      skimRadius: number;
      isSkimming: boolean;
      overdrive: boolean;
      firstPerson: boolean;
    },
  ) {
    // Wave bobbing & pitch/roll banking
    const bob = Math.sin(elapsed * 2.4) * 0.06 + Math.cos(elapsed * 1.7) * 0.03;
    this.hullGroup.position.y = bob;
    this.hullGroup.rotation.x = -opts.speedNorm * 0.06 + Math.cos(elapsed * 2.1) * 0.025;
    this.tiltTarget = THREE.MathUtils.clamp(-opts.turnRate * 0.18, -0.22, 0.22);
    this.hullGroup.rotation.z += (this.tiltTarget - this.hullGroup.rotation.z) * (1 - Math.exp(-8 * dt));
    this.hullGroup.visible = !opts.firstPerson;

    if (this.intakeRotor) {
      this.intakeRotor.rotation.x += dt * (opts.isSkimming ? 14 : 2.5);
    }

    if (opts.holdRatio > 0.02) {
      this.cargoPile.visible = true;
      const s = 0.45 + opts.holdRatio * 0.75;
      this.cargoPile.scale.set(s * 1.15, s * 0.75, s);
    } else {
      this.cargoPile.visible = false;
    }

    this.boomRing.scale.set(opts.skimRadius, 1, opts.skimRadius);
    const mat = this.boomRing.material as THREE.MeshBasicMaterial;
    mat.color.setHex(opts.holdRatio >= 0.99 ? 0xf43f5e : opts.overdrive ? 0xfacc15 : 0x22d3ee);
    mat.opacity = opts.isSkimming ? 0.85 : 0.45 + Math.sin(elapsed * 3) * 0.1;
  }

  private disposeGroup(root: THREE.Object3D) {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry) geos.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
        else if (obj.material) mats.add(obj.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  public dispose() {
    this.disposeGroup(this.root);
  }
}

export interface OceanEnvironmentProps {
  dockRing: THREE.Mesh;
  radarSpinner: THREE.Group;
  clouds: THREE.Group;
  fishMesh: THREE.InstancedMesh;
  fishAngles: Float32Array;
  fishRadii: Float32Array;
  fishSpeeds: Float32Array;
  dispose: () => void;
}

export function buildOceanEnvironment(scene: THREE.Scene): OceanEnvironmentProps {
  const created: THREE.Object3D[] = [];
  const dummy = new THREE.Object3D();

  // 1. Floating Recycling Dock at (0, 0, 0)
  const dock = new THREE.Group();
  dock.position.set(DOCK_POS.x, 0, DOCK_POS.z);
  created.push(dock);

  const woodMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const accentMat = new THREE.MeshLambertMaterial({ color: 0x06b6d4 });
  const yellowMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });

  const platform = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.5, 6.4), woodMat);
  platform.position.y = 0.2;
  platform.receiveShadow = true;
  platform.castShadow = true;
  dock.add(platform);

  // Corner flotation pontoons
  const floatGeo = new THREE.CylinderGeometry(0.45, 0.45, 6.6, 10);
  floatGeo.rotateZ(Math.PI / 2);
  for (const fz of [-2.8, 2.8]) {
    const f = new THREE.Mesh(floatGeo, yellowMat);
    f.position.set(0, 0.05, fz);
    dock.add(f);
  }

  // Recycling Hopper Silo & Crane Arm
  const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 3.2, 12), accentMat);
  silo.position.set(-1.3, 1.85, -1.3);
  silo.castShadow = true;
  dock.add(silo);

  const craneMast = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 0.35), steelMat);
  craneMast.position.set(1.4, 2.1, -1.2);
  craneMast.castShadow = true;
  dock.add(craneMast);

  const craneArm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.25), yellowMat);
  craneArm.position.set(0.4, 3.8, -1.2);
  craneArm.rotation.z = 0.15;
  dock.add(craneArm);

  const radarSpinner = new THREE.Group();
  radarSpinner.position.set(-1.3, 3.65, -1.3);
  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.16), yellowMat);
  radarSpinner.add(radarBar);
  dock.add(radarSpinner);

  const dockRingGeo = new THREE.RingGeometry(DOCK_INTERACT_RADIUS - 0.2, DOCK_INTERACT_RADIUS, 44);
  dockRingGeo.rotateX(-Math.PI / 2);
  const dockRing = new THREE.Mesh(
    dockRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  dockRing.position.y = 0.09;
  dock.add(dockRing);
  scene.add(dock);

  // 2. Distant Tropical Atoll Islands (InstancedMesh -> 2 draw calls)
  const islandCount = 12;
  const sandGeo = new THREE.ConeGeometry(8, 2.6, 8);
  const sandMat = new THREE.MeshLambertMaterial({ color: 0xe7c98e });
  const palmGeo = new THREE.DodecahedronGeometry(2.2, 0);
  const palmMat = new THREE.MeshLambertMaterial({ color: 0x22c55e });
  const islandSand = new THREE.InstancedMesh(sandGeo, sandMat, islandCount);
  const islandPalm = new THREE.InstancedMesh(palmGeo, palmMat, islandCount);
  islandSand.frustumCulled = false;
  islandPalm.frustumCulled = false;
  for (let i = 0; i < islandCount; i++) {
    const ang = (i / islandCount) * Math.PI * 2 + 0.3;
    const dist = 235 + (i % 3) * 28;
    const ix = Math.cos(ang) * dist;
    const iz = Math.sin(ang) * dist;
    const sc = 0.9 + (i % 4) * 0.35;
    dummy.position.set(ix, 0.6, iz);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(sc * 1.4, sc, sc * 1.2);
    dummy.updateMatrix();
    islandSand.setMatrixAt(i, dummy.matrix);

    dummy.position.set(ix + 1.5, 2.3 * sc, iz - 1.0);
    dummy.scale.set(sc, sc * 0.85, sc);
    dummy.updateMatrix();
    islandPalm.setMatrixAt(i, dummy.matrix);
  }
  islandSand.instanceMatrix.needsUpdate = true;
  islandPalm.instanceMatrix.needsUpdate = true;
  scene.add(islandSand, islandPalm);
  created.push(islandSand, islandPalm);

  // 3. Swimming Reef Fish Schools (appear as ocean gets cleaner!)
  const maxFish = 90;
  const fishGeo = new THREE.ConeGeometry(0.14, 0.55, 5);
  fishGeo.rotateX(Math.PI / 2);
  const fishMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const fishMesh = new THREE.InstancedMesh(fishGeo, fishMat, maxFish);
  fishMesh.frustumCulled = false;
  const fishAngles = new Float32Array(maxFish);
  const fishRadii = new Float32Array(maxFish);
  const fishSpeeds = new Float32Array(maxFish);
  const fColor = new THREE.Color();
  const palette = [0xf97316, 0xfacc15, 0x22d3ee, 0xf472b6, 0x38bdf8];
  for (let i = 0; i < maxFish; i++) {
    fishAngles[i] = (i / maxFish) * Math.PI * 2 * 3;
    fishRadii[i] = 8 + (i % 15) * 4.2 + Math.random() * 2;
    fishSpeeds[i] = 0.25 + (i % 5) * 0.08;
    fColor.setHex(palette[i % palette.length]);
    fishMesh.setColorAt(i, fColor);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    fishMesh.setMatrixAt(i, dummy.matrix);
  }
  fishMesh.instanceMatrix.needsUpdate = true;
  if (fishMesh.instanceColor) fishMesh.instanceColor.needsUpdate = true;
  scene.add(fishMesh);
  created.push(fishMesh);

  // 4. Drifting Sunlit Clouds (1 InstancedMesh)
  const clouds = new THREE.Group();
  created.push(clouds);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const puffGeo = new THREE.SphereGeometry(1, 9, 7);
  const puffMesh = new THREE.InstancedMesh(puffGeo, cloudMat, 12 * 3);
  puffMesh.frustumCulled = false;
  let pIdx = 0;
  for (let c = 0; c < 12; c++) {
    const cx = -110 + ((c * 47) % 220);
    const cy = 40 + (c % 4) * 4;
    const cz = -110 + ((c * 61) % 220);
    for (let p = 0; p < 3; p++) {
      const r = 4.5 + (p % 2) * 2.2;
      dummy.position.set(cx + (p - 1) * 4, cy + (p % 2) * 0.8, cz + p);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(r * 1.9, r * 0.55, r * 1.25);
      dummy.updateMatrix();
      puffMesh.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  puffMesh.instanceMatrix.needsUpdate = true;
  clouds.add(puffMesh);
  scene.add(clouds);

  const dispose = () => {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    for (const root of created) {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry) geos.add(obj.geometry);
          if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
          else if (obj.material) mats.add(obj.material);
        }
      });
    }
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    dockRing,
    radarSpinner,
    clouds,
    fishMesh,
    fishAngles,
    fishRadii,
    fishSpeeds,
    dispose,
  };
}
