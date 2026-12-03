import * as THREE from 'three';
import { VESSEL_MAP } from '../data/gameData';
import { VesselId } from '../types/game';
import { DOCK_INTERACT_RADIUS, DOCK_POS } from './oceanField';
import { createDockPlankTexture, DockDisplayBoard } from './proceduralTextures';

export class SalvageBoatRig {
  public readonly root = new THREE.Group();
  private hullGroup = new THREE.Group();
  private cargoPile!: THREE.Mesh;
  private boomRing!: THREE.Mesh;
  private intakeRotor: THREE.Object3D | null = null;
  private sternProp: THREE.Object3D | null = null;
  private tiltTarget = 0;

  constructor() {
    this.buildRing();
    this.setVessel('skiff');
  }

  private buildRing() {
    const geo = new THREE.RingGeometry(0.92, 1.0, 48);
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
    this.sternProp = null;

    const def = VESSEL_MAP[vesselId];
    const hullMat = new THREE.MeshPhongMaterial({ color: def.color, shininess: 45, specular: 0x334155 });
    const deckMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
    const trimMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const glassMat = new THREE.MeshPhongMaterial({ color: 0x0ea5e9, shininess: 110, specular: 0xe0f2fe });
    const accentMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    const portLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const starLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const buoyRingMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });

    const isCatamaran = vesselId === 'catamaran' || vesselId === 'guardian';
    const scale =
      vesselId === 'skiff'
        ? 0.9
        : vesselId === 'catamaran'
          ? 1.08
          : vesselId === 'trawler'
            ? 1.18
            : vesselId === 'sweeper'
              ? 1.28
              : 1.44;

    if (isCatamaran) {
      const pontoonGeo = new THREE.BoxGeometry(0.42 * scale, 0.34, 2.75 * scale);
      for (const px of [-0.64 * scale, 0.64 * scale]) {
        const p = new THREE.Mesh(pontoonGeo, hullMat);
        p.position.set(px, 0.14, 0);
        p.castShadow = true;
        this.hullGroup.add(p);
      }
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(1.62 * scale, 0.14, 2.25 * scale),
        deckMat,
      );
      deck.position.set(0, 0.34, 0);
      deck.castShadow = true;
      this.hullGroup.add(deck);
    } else {
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(1.38 * scale, 0.44, 2.55 * scale),
        hullMat,
      );
      hull.position.set(0, 0.18, 0);
      hull.castShadow = true;
      this.hullGroup.add(hull);

      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.76 * scale, 0.92 * scale, 4), hullMat);
      bow.rotation.x = Math.PI / 2;
      bow.rotation.y = Math.PI / 4;
      bow.scale.set(1.1, 1, 0.45);
      bow.position.set(0, 0.2, -1.58 * scale);
      this.hullGroup.add(bow);
    }

    // Cabin wheelhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.86 * scale, 0.66, 0.88 * scale), deckMat);
    cabin.position.set(0, 0.68, 0.56 * scale);
    cabin.castShadow = true;
    this.hullGroup.add(cabin);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.75 * scale, 0.26, 0.1), glassMat);
    visor.position.set(0, 0.78, 0.56 * scale - 0.43 * scale);
    this.hullGroup.add(visor);

    // Port (red) & Starboard (green) navigation lights + life ring on cabin
    const navGeo = new THREE.SphereGeometry(0.06, 6, 6);
    const portLight = new THREE.Mesh(navGeo, portLightMat);
    portLight.position.set(-0.46 * scale, 0.98, 0.36 * scale);
    const starLight = new THREE.Mesh(navGeo, starLightMat);
    starLight.position.set(0.46 * scale, 0.98, 0.36 * scale);
    const lifeRing = new THREE.Mesh(new THREE.TorusGeometry(0.14 * scale, 0.04, 6, 12), buoyRingMat);
    lifeRing.rotation.y = Math.PI / 2;
    lifeRing.position.set(0.45 * scale, 0.65, 0.56 * scale);
    this.hullGroup.add(portLight, starLight, lifeRing);

    // Tier-specific visual flair
    if (vesselId === 'trawler' || vesselId === 'guardian') {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 8), trimMat);
      mast.position.set(0, 1.35, 0.56 * scale);
      this.hullGroup.add(mast);
    }
    if (vesselId === 'sweeper' || vesselId === 'guardian') {
      // Twin forward magnetic/skimmer outrigger arms
      const armGeo = new THREE.BoxGeometry(0.14, 0.12, 1.2 * scale);
      for (const sx of [-0.95 * scale, 0.95 * scale]) {
        const arm = new THREE.Mesh(armGeo, accentMat);
        arm.position.set(sx, 0.28, -1.1 * scale);
        arm.rotation.y = sx < 0 ? 0.28 : -0.28;
        this.hullGroup.add(arm);
      }
    }

    // Bow skimmer intake rotor
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.35 * scale, 10), trimMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.18, -1.28 * scale);
    this.hullGroup.add(bar);
    this.intakeRotor = bar;

    // Stern outboard propeller
    const prop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.06), accentMat);
    prop.position.set(0, 0.08, 1.45 * scale);
    this.hullGroup.add(prop);
    this.sternProp = prop;

    // Cargo pile
    this.cargoPile = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.46 * scale, 0),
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
    const bob = Math.sin(elapsed * 2.4) * 0.06 + Math.cos(elapsed * 1.7) * 0.03;
    this.hullGroup.position.y = bob;
    this.hullGroup.rotation.x = -opts.speedNorm * 0.06 + Math.cos(elapsed * 2.1) * 0.025;
    this.tiltTarget = THREE.MathUtils.clamp(-opts.turnRate * 0.18, -0.22, 0.22);
    this.hullGroup.rotation.z += (this.tiltTarget - this.hullGroup.rotation.z) * (1 - Math.exp(-8 * dt));
    this.hullGroup.visible = !opts.firstPerson;

    if (this.intakeRotor) this.intakeRotor.rotation.x += dt * (opts.isSkimming ? 14 : 2.5);
    if (this.sternProp) this.sternProp.rotation.z += dt * (opts.speedNorm > 0 ? 28 : 4);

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
  coralMesh: THREE.InstancedMesh;
  coralCoords: { x: number; z: number; scale: number }[];
  dockBoard: DockDisplayBoard;
  dispose: () => void;
}

export function buildOceanEnvironment(scene: THREE.Scene): OceanEnvironmentProps {
  const created: THREE.Object3D[] = [];
  const dummy = new THREE.Object3D();
  const plankTex = createDockPlankTexture();

  // 1. Floating Recycling Dock + LED Harbor Board
  const dock = new THREE.Group();
  dock.position.set(DOCK_POS.x, 0, DOCK_POS.z);
  created.push(dock);

  const woodMat = new THREE.MeshLambertMaterial({ map: plankTex });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const accentMat = new THREE.MeshLambertMaterial({ color: 0x06b6d4 });
  const yellowMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });

  const platform = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.5, 6.6), woodMat);
  platform.position.y = 0.2;
  platform.receiveShadow = true;
  platform.castShadow = true;
  dock.add(platform);

  // Corner wooden harbor pilings & mooring bollards
  const pilingGeo = new THREE.CylinderGeometry(0.22, 0.25, 2.2, 8);
  const pilingMat = new THREE.MeshLambertMaterial({ color: 0x451a03 });
  for (const [px, pz] of [
    [-3.1, -3.1],
    [3.1, -3.1],
    [-3.1, 3.1],
    [3.1, 3.1],
  ]) {
    const piling = new THREE.Mesh(pilingGeo, pilingMat);
    piling.position.set(px, 0.65, pz);
    piling.castShadow = true;
    dock.add(piling);
  }

  // Solar panel array on dock silo roof
  const solarPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.08, 1.1),
    new THREE.MeshPhongMaterial({ color: 0x1e3a8a, shininess: 90, specular: 0x93c5fd }),
  );
  solarPanel.position.set(0.5, 2.45, -1.2);
  solarPanel.rotation.x = 0.35;
  dock.add(solarPanel);

  const floatGeo = new THREE.CylinderGeometry(0.45, 0.45, 6.8, 10);
  floatGeo.rotateZ(Math.PI / 2);
  for (const fz of [-2.9, 2.9]) {
    const f = new THREE.Mesh(floatGeo, yellowMat);
    f.position.set(0, 0.05, fz);
    dock.add(f);
  }

  const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 3.2, 12), accentMat);
  silo.position.set(-1.4, 1.85, -1.4);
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
  radarSpinner.position.set(-1.4, 3.65, -1.4);
  radarSpinner.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.16), yellowMat));
  dock.add(radarSpinner);

  // Harbor LED Billboard
  const dockBoard = new DockDisplayBoard();
  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.35, 0.14),
    steelMat,
  );
  boardFrame.position.set(1.6, 1.65, 1.8);
  boardFrame.rotation.y = -Math.PI * 0.2;
  dock.add(boardFrame);

  const boardScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.15),
    new THREE.MeshBasicMaterial({ map: dockBoard.texture }),
  );
  boardScreen.position.set(
    1.6 - Math.sin(Math.PI * 0.2) * 0.09,
    1.65,
    1.8 + Math.cos(Math.PI * 0.2) * 0.09,
  );
  boardScreen.rotation.y = -Math.PI * 0.2;
  dock.add(boardScreen);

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

  // 2. Distant Layered Tropical Atoll Islands (Sand beach + Palm trunk + Frond canopy)
  const islandCount = 12;
  const sandGeo = new THREE.CylinderGeometry(6.2, 9.5, 1.6, 10);
  const sandMat = new THREE.MeshLambertMaterial({ color: 0xfde68a });
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.45, 5.2, 7);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const palmGeo = new THREE.ConeGeometry(3.2, 1.8, 7);
  const palmMat = new THREE.MeshLambertMaterial({ color: 0x16a34a });
  const islandSand = new THREE.InstancedMesh(sandGeo, sandMat, islandCount);
  const islandTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, islandCount);
  const islandPalm = new THREE.InstancedMesh(palmGeo, palmMat, islandCount);
  islandSand.frustumCulled = false;
  islandTrunk.frustumCulled = false;
  islandPalm.frustumCulled = false;
  for (let i = 0; i < islandCount; i++) {
    const ang = (i / islandCount) * Math.PI * 2 + 0.3;
    const dist = 235 + (i % 3) * 28;
    const ix = Math.cos(ang) * dist;
    const iz = Math.sin(ang) * dist;
    const sc = 0.9 + (i % 4) * 0.35;
    dummy.position.set(ix, 0.35, iz);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(sc * 1.35, sc, sc * 1.15);
    dummy.updateMatrix();
    islandSand.setMatrixAt(i, dummy.matrix);

    dummy.position.set(ix + 1.2, 2.4 * sc, iz - 0.8);
    dummy.rotation.set(0.08, i, 0.1);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    islandTrunk.setMatrixAt(i, dummy.matrix);

    dummy.position.set(ix + 1.4, 5.0 * sc, iz - 0.6);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    islandPalm.setMatrixAt(i, dummy.matrix);
  }
  islandSand.instanceMatrix.needsUpdate = true;
  islandTrunk.instanceMatrix.needsUpdate = true;
  islandPalm.instanceMatrix.needsUpdate = true;
  scene.add(islandSand, islandTrunk, islandPalm);
  created.push(islandSand, islandTrunk, islandPalm);

  // 3. Blooming Coral Reef Clusters (appear underwater/surface as zones clear!)
  const coralCount = 84;
  const coralGeo = new THREE.DodecahedronGeometry(0.45, 0);
  const coralMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  coralMat.customProgramCacheKey = () => 'coral-bob-v1';
  coralMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = (scene.userData.coralTimeUniform ??= { value: 0 });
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
          vec3 cPos = instanceMatrix[3].xyz;
          transformed.y += sin(uTime * 1.5 + cPos.x * 0.4 + cPos.z * 0.4) * 0.03;
        #endif`,
      );
  };
  const coralMesh = new THREE.InstancedMesh(coralGeo, coralMat, coralCount);
  coralMesh.frustumCulled = false;
  const coralCoords: { x: number; z: number; scale: number }[] = [];
  const cCol = new THREE.Color();
  const coralColors = [0xf472b6, 0xfb7185, 0xc084fc, 0x2dd4bf, 0xfbbf24];
  for (let i = 0; i < coralCount; i++) {
    const a = i * 2.39996 + 0.4;
    const r = 9 + (i / coralCount) * 145;
    coralCoords.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      scale: 0.7 + (i % 5) * 0.25,
    });
    cCol.setHex(coralColors[i % coralColors.length]);
    coralMesh.setColorAt(i, cCol);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    coralMesh.setMatrixAt(i, dummy.matrix);
  }
  coralMesh.instanceMatrix.needsUpdate = true;
  if (coralMesh.instanceColor) coralMesh.instanceColor.needsUpdate = true;
  scene.add(coralMesh);
  created.push(coralMesh);

  // 4. Swimming Reef Fish Schools
  const maxFish = 96;
  const fishGeo = new THREE.ConeGeometry(0.14, 0.55, 5);
  fishGeo.rotateX(Math.PI / 2);
  const fishMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const fishMesh = new THREE.InstancedMesh(fishGeo, fishMat, maxFish);
  fishMesh.frustumCulled = false;
  fishMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const fishAngles = new Float32Array(maxFish);
  const fishRadii = new Float32Array(maxFish);
  const fishSpeeds = new Float32Array(maxFish);
  const fColor = new THREE.Color();
  const palette = [0xf97316, 0xfacc15, 0x22d3ee, 0xf472b6, 0x38bdf8];
  for (let i = 0; i < maxFish; i++) {
    fishAngles[i] = (i / maxFish) * Math.PI * 2 * 3;
    fishRadii[i] = 8 + (i % 15) * 4.5 + Math.random() * 2;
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

  // 5. Drifting Sunlit Clouds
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
        if (obj instanceof THREE.InstancedMesh) {
          obj.dispose();
        }
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry) geos.add(obj.geometry);
          if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
          else if (obj.material) mats.add(obj.material);
        }
      });
    }
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    plankTex.dispose();
    dockBoard.texture.dispose();
  };

  return {
    dockRing,
    radarSpinner,
    clouds,
    fishMesh,
    fishAngles,
    fishRadii,
    fishSpeeds,
    coralMesh,
    coralCoords,
    dockBoard,
    dispose,
  };
}
