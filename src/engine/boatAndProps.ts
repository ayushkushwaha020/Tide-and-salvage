import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAPTAIN_MAP, VESSEL_MAP } from '../data/gameData';
import { CaptainId, VesselId } from '../types/game';
import { DOCK_INTERACT_RADIUS, DOCK_POS } from './oceanField';
import {
  createDockPlankTexture,
  createMinecraftPlankTexture,
  DockDisplayBoard,
} from './proceduralTextures';
import {
  buildBowSkimmerReel,
  buildCaptainSalvageGaff,
  buildShipsHelmWheel,
  buildSternPropeller,
  createMarineGearMaterials,
  getVesselAccentColor,
} from './vesselGearModels';

function createUniformTexture(baseHex: number, accentHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const dark = col.clone().multiplyScalar(0.72);
  const acc = new THREE.Color(accentHex);

  ctx.fillStyle = `#${col.getHexString()}`;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = `#${dark.getHexString()}`;
  for (let y = 0; y < 16; y += 4) ctx.fillRect(0, y, 16, 1);
  // Crisp captain life-vest / foul-weather reflective stripe
  ctx.fillStyle = `#${acc.getHexString()}`;
  ctx.fillRect(0, 6, 16, 2);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 12, 16, 1);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkinPixelTexture(skinHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const base = new THREE.Color(skinHex);
  const hi = base.clone().offsetHSL(0, -0.02, 0.055);
  const lo = base.clone().multiplyScalar(0.92);
  const blush = base.clone().lerp(new THREE.Color(0xe87a70), 0.18);

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const h = (x * 73 + y * 151) % 13;
      let col = base;
      if (x === 0 || x === 15 || y === 15) col = lo;
      else if (h < 3) col = hi;
      else if (h === 12) col = lo;
      if ((y === 9 || y === 10) && (x === 3 || x === 4 || x === 11 || x === 12)) {
        col = blush;
      }
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SalvageBoatRig {
  public readonly root = new THREE.Group();
  private hullGroup = new THREE.Group();
  private captainGroup = new THREE.Group();
  private captainArmL = new THREE.Group();
  private captainArmR = new THREE.Group();
  private captainHead = new THREE.Group();
  private captainCoatSegs: THREE.Group[] = [];
  private wakeMesh: THREE.Mesh | null = null;
  private cargoPile!: THREE.Mesh;
  private boomRing!: THREE.Mesh;
  private intakeRotor: THREE.Object3D | null = null;
  private sternProp: THREE.Object3D | null = null;
  private portOar: THREE.Object3D | null = null;
  private starOar: THREE.Object3D | null = null;
  private mcPlankTex: THREE.CanvasTexture | null = null;
  private captainTex: THREE.CanvasTexture | null = null;
  private captainSkinTex: THREE.CanvasTexture | null = null;
  private shadowDisc!: THREE.Mesh;
  private currentVessel: VesselId = 'skiff';
  private currentCaptain: CaptainId = 'coastal_skipper';
  private tiltTarget = 0;

  constructor(initialCaptain: CaptainId = 'coastal_skipper') {
    this.currentCaptain = initialCaptain;
    this.buildRing();
    this.setVessel('skiff');
  }

  public setCaptain(captainId: CaptainId) {
    this.currentCaptain = captainId;
    this.rebuildCaptain();
  }

  private rebuildCaptain() {
    this.disposeGroup(this.captainGroup);
    while (this.captainGroup.children.length > 0) {
      this.captainGroup.remove(this.captainGroup.children[0]);
    }
    this.captainTex?.dispose();
    this.captainSkinTex?.dispose();

    const def = CAPTAIN_MAP[this.currentCaptain] || CAPTAIN_MAP.coastal_skipper;
    this.captainTex = createUniformTexture(def.coatColor, def.accentColor);
    this.captainSkinTex = createSkinPixelTexture(def.skinColor);

    const applyRim = (mat: THREE.MeshStandardMaterial, rimHex: number, strength = 0.65) => {
      const col = new THREE.Color(rimHex);
      mat.customProgramCacheKey = () => `tas-rim-${rimHex}-${strength.toFixed(2)}`;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uRimColor = { value: col };
        shader.uniforms.uRimStrength = { value: strength };
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;`,
          )
          .replace(
            '#include <dithering_fragment>',
            `float f = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6);\ngl_FragColor.rgb += uRimColor * f * uRimStrength;\n#include <dithering_fragment>`,
          );
      };
    };

    const coatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.captainTex, roughness: 0.58, metalness: 0.1 });
    applyRim(coatMat, 0x38bdf8, 0.72);
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.captainSkinTex, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: def.pantsColor, roughness: 0.74 });
    const hatMat = new THREE.MeshStandardMaterial({ color: def.hatColor, roughness: 0.45, metalness: 0.2 });
    const accentMat = new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.4, metalness: 0.35 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.6, metalness: 0.2 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

    const isSkiff = this.currentVessel === 'skiff';
    const scale = VESSEL_MAP[this.currentVessel].isMotorized
      ? Math.min(1.2, 1.0 + ['catamaran', 'trawler', 'sweeper', 'guardian'].indexOf(this.currentVessel) * 0.06)
      : 0.96;
    this.captainGroup.position.set(0, isSkiff ? 0.28 : 0.62 * scale, isSkiff ? 0.36 : 0.85 * scale);

    for (const lx of [-0.13, 0.13]) {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.16, 4, 8), pantsMat);
      thigh.position.set(lx, 0.26, 0);
      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.1, 4, 8), bootMat);
      boot.rotation.x = Math.PI / 2;
      boot.position.set(lx, 0.07, -0.02);
      this.captainGroup.add(thigh, boot);
    }

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.22, 6, 10), coatMat);
    torso.scale.set(1.08, 1, 0.68);
    torso.position.set(0, 0.68, 0);
    torso.castShadow = true;
    this.captainGroup.add(torso);

    // Flowing Sea-Wind Oilskin Coat-Tail Ribbon (2 articulated segments)
    let cParent: THREE.Object3D = this.captainGroup;
    this.captainCoatSegs = [];
    for (let s = 0; s < 2; s++) {
      const seg = new THREE.Group();
      seg.position.set(0, s === 0 ? 0.62 : -0.22, s === 0 ? 0.16 : 0);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.36 - s * 0.05, 0.24, 0.03), accentMat);
      flap.position.y = -0.11;
      seg.add(flap);
      cParent.add(seg);
      this.captainCoatSegs.push(seg);
      cParent = seg;
    }

    this.captainHead = new THREE.Group();
    this.captainHead.position.set(0, 0.94, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), skinMat);
    head.scale.set(0.95, 1.06, 0.98);
    head.position.y = 0.18;
    head.castShadow = true;
    this.captainHead.add(head);

    if (def.headStyle === 'helmet') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), hatMat);
      dome.position.y = 0.19;
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      );
      glass.rotation.x = Math.PI / 2;
      glass.position.set(0, 0.19, -0.2);
      this.captainHead.add(dome, glass);
    } else {
      for (const ex of [-0.075, 0.075]) {
        const ew = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.05, 0.03), whiteMat);
        ew.position.set(ex, 0.2, -0.16);
        const ep = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 0.035), eyeMat);
        ep.position.set(ex, 0.2, -0.165);
        this.captainHead.add(ew, ep);
      }
      if (def.headStyle === 'souwester') {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 12), hatMat);
        brim.position.set(0, 0.34, 0.02);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), hatMat);
        crown.scale.set(1, 0.72, 1);
        crown.position.y = 0.39;
        this.captainHead.add(brim, crown);
      } else if (def.headStyle === 'cap') {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
        cap.position.y = 0.26;
        const bill = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.16), accentMat);
        bill.position.set(0, 0.31, -0.2);
        const shades = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.05), eyeMat);
        shades.position.set(0, 0.2, -0.17);
        this.captainHead.add(cap, bill, shades);
      } else {
        const beard = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 6), bootMat);
        beard.rotation.x = Math.PI;
        beard.position.set(0, 0.02, -0.12);
        const tricornBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 3), hatMat);
        tricornBase.position.y = 0.37;
        const tricornTrim = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), accentMat);
        tricornTrim.position.y = 0.4;
        this.captainHead.add(beard, tricornBase, tricornTrim);
      }
    }
    this.captainGroup.add(this.captainHead);

    const makeCaptainArm = (xOffset: number, attachGaff: boolean) => {
      const arm = new THREE.Group();
      arm.position.set(xOffset, 0.86, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.14, 4, 8), coatMat);
      upper.position.y = -0.12;
      const elbow = new THREE.Group();
      elbow.position.y = -0.22;
      elbow.rotation.x = -0.45;
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.14, 4, 8), accentMat);
      forearm.position.y = -0.11;
      elbow.add(forearm);
      if (attachGaff) {
        const gaff = buildCaptainSalvageGaff(createMarineGearMaterials(0xf59e0b));
        gaff.position.set(0, -0.22, -0.04);
        gaff.scale.setScalar(0.88);
        elbow.add(gaff);
      }
      arm.add(upper, elbow);
      return arm;
    };

    this.captainArmL = makeCaptainArm(-0.29, false);
    this.captainArmR = makeCaptainArm(0.29, isSkiff);

    this.captainGroup.add(this.captainArmL, this.captainArmR);
    this.hullGroup.add(this.captainGroup);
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

    const aoGeo = new THREE.CircleGeometry(1.45, 28);
    aoGeo.rotateX(-Math.PI / 2);
    this.shadowDisc = new THREE.Mesh(
      aoGeo,
      new THREE.MeshBasicMaterial({
        color: 0x041e2b,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );
    this.shadowDisc.position.y = 0.02;
    this.root.add(this.shadowDisc);
    this.root.add(this.hullGroup);
  }

  public setVessel(vesselId: VesselId) {
    this.currentVessel = vesselId;
    this.disposeGroup(this.hullGroup);
    while (this.hullGroup.children.length > 0) {
      this.hullGroup.remove(this.hullGroup.children[0]);
    }
    this.intakeRotor = null;
    this.sternProp = null;
    this.portOar = null;
    this.starOar = null;

    if (vesselId === 'skiff') {
      // Authentic Minecraft-inspired Oak Rowboat with planked hull, gunwales, benches & animated oars
      if (!this.mcPlankTex) {
        this.mcPlankTex = createMinecraftPlankTexture();
      }
      const oakMat = new THREE.MeshLambertMaterial({ map: this.mcPlankTex });
      const darkOakMat = new THREE.MeshLambertMaterial({ color: 0x4a2c11 });

      // Floor planks
      const floor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 2.25), darkOakMat);
      floor.position.set(0, 0.08, 0);
      floor.castShadow = true;
      floor.receiveShadow = true;
      this.hullGroup.add(floor);

      // Port & Starboard stepped plank walls + gunwale rails
      for (const sx of [-0.62, 0.62]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 2.25), oakMat);
        wall.position.set(sx, 0.28, 0);
        wall.castShadow = true;
        this.hullGroup.add(wall);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 2.32), darkOakMat);
        rail.position.set(sx, 0.51, 0);
        this.hullGroup.add(rail);
      }

      // Stern & stepped Minecraft bow
      const stern = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.44, 0.18), oakMat);
      stern.position.set(0, 0.28, 1.08);
      stern.castShadow = true;
      this.hullGroup.add(stern);

      const bowBase = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.4, 0.36), oakMat);
      bowBase.position.set(0, 0.27, -1.22);
      bowBase.castShadow = true;
      this.hullGroup.add(bowBase);

      const bowTip = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.32), darkOakMat);
      bowTip.position.set(0, 0.31, -1.48);
      bowTip.castShadow = true;
      this.hullGroup.add(bowTip);

      // Two wooden row benches
      for (const bz of [-0.35, 0.45]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.09, 0.34), oakMat);
        bench.position.set(0, 0.34, bz);
        bench.castShadow = true;
        this.hullGroup.add(bench);
      }

      const gearMats = createMarineGearMaterials(0xf59e0b);
      // Multi-vane PBR bow skimmer paddlewheel drum + side guide fins
      const netFrame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.14), gearMats.steel);
      netFrame.position.set(0, 0.28, -1.66);
      const skiffSkimmer = buildBowSkimmerReel(1.24, 0.13, gearMats, true);
      skiffSkimmer.mount.position.set(0, 0.14, -1.72);
      this.hullGroup.add(netFrame, skiffSkimmer.mount);
      this.intakeRotor = skiffSkimmer.rotor;

      // Twin animated Minecraft wooden oars (pivoting from gunwale oarlocks)
      const buildOar = (side: -1 | 1) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.72, 0.5, -0.08);
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.07), darkOakMat);
        shaft.position.set(side * 0.42, -0.1, 0);
        shaft.rotation.z = side * -0.25;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.18), oakMat);
        blade.position.set(side * 0.88, -0.22, 0);
        blade.rotation.z = side * -0.25;
        pivot.add(shaft, blade);
        return pivot;
      };
      this.portOar = buildOar(-1);
      this.starOar = buildOar(1);
      this.hullGroup.add(this.portOar, this.starOar);

      // Cargo pile inside rowboat
      this.cargoPile = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.36, 0.65),
        new THREE.MeshLambertMaterial({ color: 0xfacc15 }),
      );
      this.cargoPile.position.set(0, 0.34, 0.05);
      this.cargoPile.visible = false;
      this.hullGroup.add(this.cargoPile);
      this.rebuildCaptain();
      return;
    }

    const def = VESSEL_MAP[vesselId];
    const gearMats = createMarineGearMaterials(getVesselAccentColor(vesselId));
    const hullMat = new THREE.MeshStandardMaterial({
      color: def.color,
      metalness: 0.55,
      roughness: 0.28,
      envMapIntensity: 1.25,
    });
    const deckMat = gearMats.nonSkid;
    const trimMat = gearMats.gunmetal;
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      metalness: 0.35,
      roughness: 0.08,
      envMapIntensity: 1.65,
    });
    const accentMat = gearMats.hazard;
    const portLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const starLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const buoyRingMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });

    const isCatamaran = vesselId === 'catamaran' || vesselId === 'guardian';
    const scale =
      vesselId === 'catamaran'
        ? 1.08
        : vesselId === 'trawler'
          ? 1.2
          : vesselId === 'sweeper'
            ? 1.32
            : 1.48;

    if (isCatamaran) {
      const steelMat = new THREE.MeshPhongMaterial({
        color: 0x64748b,
        shininess: 65,
        specular: 0x94a3b8,
      });
      // Twin chamfered pontoons + cross-beams + rub-rails + forward-pointing (-Z) bows
      const pontoonGeo = new THREE.BoxGeometry(0.44 * scale, 0.36, 2.85 * scale);
      const noseGeo = new THREE.ConeGeometry(0.24 * scale, 0.56 * scale, 4);
      noseGeo.rotateY(Math.PI / 4);
      noseGeo.rotateX(-Math.PI / 2);
      for (const px of [-0.66 * scale, 0.66 * scale]) {
        const p = new THREE.Mesh(pontoonGeo, hullMat);
        p.position.set(px, 0.15, 0);
        p.castShadow = true;
        this.hullGroup.add(p);

        const nose = new THREE.Mesh(noseGeo, hullMat);
        nose.position.set(px, 0.18, -1.68 * scale);
        this.hullGroup.add(nose);

        const rub = new THREE.Mesh(new THREE.BoxGeometry(0.48 * scale, 0.07, 2.75 * scale), trimMat);
        rub.position.set(px, 0.3, 0);
        this.hullGroup.add(rub);
      }

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(1.66 * scale, 0.14, 2.3 * scale),
        deckMat,
      );
      deck.position.set(0, 0.36, 0.05);
      deck.castShadow = true;
      deck.receiveShadow = true;
      this.hullGroup.add(deck);

      // Deck guardrails
      for (const rx of [-0.78 * scale, 0.78 * scale]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 2.1 * scale), steelMat);
        rail.position.set(rx, 0.52, 0.05);
        this.hullGroup.add(rail);
      }
    } else {
      // Deep-V Steel Hull with raised forecastle, black rub-rail & forward-pointing (-Z) bow
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(1.42 * scale, 0.48, 2.6 * scale),
        hullMat,
      );
      hull.position.set(0, 0.2, 0);
      hull.castShadow = true;
      this.hullGroup.add(hull);

      const rubRail = new THREE.Mesh(
        new THREE.BoxGeometry(1.48 * scale, 0.08, 2.62 * scale),
        trimMat,
      );
      rubRail.position.set(0, 0.42, 0);
      this.hullGroup.add(rubRail);

      const bowGeo = new THREE.ConeGeometry(0.8 * scale, 1.05 * scale, 4);
      bowGeo.rotateY(Math.PI / 4);
      bowGeo.rotateX(-Math.PI / 2);
      const bow = new THREE.Mesh(bowGeo, hullMat);
      bow.scale.set(1.2, 0.44, 1.0);
      bow.position.set(0, 0.23, -1.78 * scale);
      bow.castShadow = true;
      this.hullGroup.add(bow);

      const deckPlate = new THREE.Mesh(
        new THREE.BoxGeometry(1.26 * scale, 0.08, 2.35 * scale),
        deckMat,
      );
      deckPlate.position.set(0, 0.46, 0.05);
      deckPlate.receiveShadow = true;
      this.hullGroup.add(deckPlate);
    }

    // Detailed Wheelhouse Cabin + Wrap-around Bridge Windows + Roof
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.92 * scale, 0.68, 0.94 * scale), deckMat);
    cabin.position.set(0, 0.74, 0.52 * scale);
    cabin.castShadow = true;
    this.hullGroup.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.04 * scale, 0.09, 1.06 * scale), trimMat);
    roof.position.set(0, 1.11, 0.52 * scale);
    this.hullGroup.add(roof);

    const visorFront = new THREE.Mesh(new THREE.BoxGeometry(0.82 * scale, 0.26, 0.08), glassMat);
    visorFront.position.set(0, 0.84, 0.52 * scale - 0.46 * scale);
    const visorSides = new THREE.Mesh(new THREE.BoxGeometry(0.96 * scale, 0.24, 0.58 * scale), glassMat);
    visorSides.position.set(0, 0.84, 0.56 * scale);
    this.hullGroup.add(visorFront, visorSides);

    // Port (red) & Starboard (green) navigation lights + life rings
    const navGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const portLight = new THREE.Mesh(navGeo, portLightMat);
    portLight.position.set(-0.5 * scale, 1.14, 0.28 * scale);
    const starLight = new THREE.Mesh(navGeo, starLightMat);
    starLight.position.set(0.5 * scale, 1.14, 0.28 * scale);
    const lifeRing = new THREE.Mesh(new THREE.TorusGeometry(0.15 * scale, 0.045, 6, 12), buoyRingMat);
    lifeRing.rotation.y = Math.PI / 2;
    lifeRing.position.set(0.49 * scale, 0.72, 0.52 * scale);
    this.hullGroup.add(portLight, starLight, lifeRing);

    // Tier-specific maritime hardware
    if (vesselId === 'catamaran') {
      const solarMat = new THREE.MeshPhongMaterial({
        color: 0x1e3a8a,
        shininess: 100,
        specular: 0x93c5fd,
      });
      const solarWing = new THREE.Mesh(new THREE.BoxGeometry(1.18 * scale, 0.06, 0.86 * scale), solarMat);
      solarWing.position.set(0, 1.18, 0.52 * scale);
      solarWing.rotation.x = 0.15;
      this.hullGroup.add(solarWing);
    }

    if (vesselId === 'trawler' || vesselId === 'guardian') {
      const mastMat = new THREE.MeshPhongMaterial({
        color: 0x64748b,
        shininess: 65,
        specular: 0x94a3b8,
      });
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.15, 8), mastMat);
      mast.position.set(0, 1.5, 0.52 * scale);
      const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.55 * scale, 0.07, 0.1), accentMat);
      radarBar.position.set(0, 1.92, 0.52 * scale);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.55, 8), trimMat);
      stack.position.set(-0.28 * scale, 1.25, 0.88 * scale);
      this.hullGroup.add(mast, radarBar, stack);
    }

    if (vesselId === 'sweeper' || vesselId === 'guardian') {
      // Twin forward magnetic/skimmer outrigger arms + glowing coil tips
      const armGeo = new THREE.BoxGeometry(0.14, 0.12, 1.25 * scale);
      for (const sx of [-0.98 * scale, 0.98 * scale]) {
        const arm = new THREE.Mesh(armGeo, accentMat);
        arm.position.set(sx, 0.34, -1.12 * scale);
        arm.rotation.y = sx < 0 ? 0.28 : -0.28;
        const coil = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), glassMat);
        coil.position.set(sx * 1.14, 0.3, -1.68 * scale);
        this.hullGroup.add(arm, coil);
      }
    }

    if (vesselId === 'guardian') {
      // Stern drone helipad + dual solar wing arrays
      const solarMat = new THREE.MeshPhongMaterial({
        color: 0x1e3a8a,
        shininess: 100,
        specular: 0x93c5fd,
      });
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 12), trimMat);
      pad.position.set(0, 0.48, 1.05 * scale);
      const padRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 16), starLightMat);
      padRing.rotation.x = -Math.PI / 2;
      padRing.position.set(0, 0.52, 1.05 * scale);
      const solarWing = new THREE.Mesh(new THREE.BoxGeometry(1.5 * scale, 0.06, 0.9 * scale), solarMat);
      solarWing.position.set(0, 1.18, 0.52 * scale);
      this.hullGroup.add(pad, padRing, solarWing);
    }

    // Ship's brass helm wheel ahead of captain on wheelhouse bridge
    const helm = buildShipsHelmWheel(gearMats);
    helm.position.set(0, 0.45 * scale, 0.36 * scale);
    this.hullGroup.add(helm);

    // Multi-vane PBR bow skimmer intake reel + side funnel deflectors
    const skimmer = buildBowSkimmerReel(1.42 * scale, 0.16 * scale, gearMats, false);
    skimmer.mount.position.set(0, 0.2, -1.48 * scale);
    this.hullGroup.add(skimmer.mount);
    this.intakeRotor = skimmer.rotor;

    // 3-Blade pitched bronze stern propeller + cone hub
    const prop = buildSternPropeller(scale, gearMats);
    prop.position.set(0, 0.1, 1.56 * scale);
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

    // Animated GLSL Sea-Foam Wake Plume behind stern
    const wakeGeo = new THREE.PlaneGeometry(1.4 * scale, 2.8 * scale, 1, 1);
    wakeGeo.rotateX(-Math.PI / 2);
    this.wakeMesh = new THREE.Mesh(
      wakeGeo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uSpeed: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uSpeed;
          varying vec2 vUv;
          void main() {
            float vCone = smoothstep(0.0, 0.35, 1.0 - abs(vUv.x - 0.5) * 2.0 / (0.35 + vUv.y * 0.65));
            float ripple = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 14.0);
            float lenFade = (1.0 - vUv.y) * smoothstep(0.0, 0.14, vUv.y);
            float a = vCone * lenFade * (0.25 + ripple * 0.45) * clamp(uSpeed, 0.0, 1.0) * 0.72;
            gl_FragColor = vec4(0.78, 0.96, 1.0, a);
          }
        `,
      }),
    );
    this.wakeMesh.position.set(0, 0.05, 2.75 * scale);
    this.hullGroup.add(this.wakeMesh);

    this.rebuildCaptain();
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
    if (this.portOar && this.starOar) {
      const speedPhase = opts.speedNorm > 0 ? elapsed * 8.5 : elapsed * 1.4;
      const amp = opts.speedNorm > 0 ? 0.45 : 0.06;
      const sweep = Math.sin(speedPhase) * amp;
      const dip = opts.speedNorm > 0 ? Math.cos(speedPhase) * 0.22 : 0;
      this.portOar.rotation.y = sweep;
      this.portOar.rotation.z = dip;
      this.starOar.rotation.y = -sweep;
      this.starOar.rotation.z = -dip;
      this.captainArmL.rotation.x = -0.55 + sweep * 0.65;
      this.captainArmR.rotation.x = -0.55 + sweep * 0.65;
    } else {
      const steer = THREE.MathUtils.clamp(opts.turnRate * 0.4, -0.5, 0.5);
      this.captainArmL.rotation.x = -0.55 + steer * 0.35;
      this.captainArmR.rotation.x = -0.55 - steer * 0.35;
    }
    this.captainHead.rotation.y = THREE.MathUtils.clamp(-opts.turnRate * 0.35, -0.4, 0.4);
    for (let i = 0; i < this.captainCoatSegs.length; i++) {
      const freq = opts.speedNorm > 0 ? 8.5 : 3.0;
      const lift = opts.speedNorm > 0 ? 0.38 : 0.12;
      this.captainCoatSegs[i].rotation.x = lift + i * 0.08 + Math.sin(elapsed * freq - i * 0.8) * 0.16;
    }
    if (this.wakeMesh) {
      const wMat = this.wakeMesh.material as THREE.ShaderMaterial;
      if (wMat.uniforms?.uTime) {
        wMat.uniforms.uTime.value = elapsed;
        wMat.uniforms.uSpeed.value = opts.speedNorm > 0.05 ? 1.0 : 0.12;
      }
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

  public restoreTextures() {
    if (this.mcPlankTex) this.mcPlankTex.needsUpdate = true;
    if (this.captainTex) this.captainTex.needsUpdate = true;
    if (this.captainSkinTex) this.captainSkinTex.needsUpdate = true;
  }

  public dispose() {
    this.disposeGroup(this.root);
    this.mcPlankTex?.dispose();
    this.mcPlankTex = null;
    this.captainTex?.dispose();
    this.captainTex = null;
    this.captainSkinTex?.dispose();
    this.captainSkinTex = null;
  }
}

export interface OceanEnvironmentProps {
  dockRing: THREE.Mesh;
  radarSpinner: THREE.Group;
  lighthouseBeacon: THREE.Group;
  clouds: THREE.Group;
  fishMesh: THREE.InstancedMesh;
  fishAngles: Float32Array;
  fishRadii: Float32Array;
  fishSpeeds: Float32Array;
  coralMesh: THREE.InstancedMesh;
  coralCoords: { x: number; z: number; scale: number }[];
  dockBoard: DockDisplayBoard;
  updateDockTier: (lighthouseLv: number, solarLv: number, craneLv: number) => void;
  restoreTextures: () => void;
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

  // Stacked Dockside Crates & Striped Harbor Lighthouse Tower (unlocked via Dock Upgrades)
  const crateDeckMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  for (let c = 0; c < 3; c++) {
    const cr = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.85), crateDeckMat);
    cr.position.set(-2.3 + (c % 2) * 0.9, 0.8 + Math.floor(c / 2) * 0.72, 2.0);
    cr.castShadow = true;
    dock.add(cr);
  }

  const lighthouseGroup = new THREE.Group();
  lighthouseGroup.position.set(-2.2, 0.45, -2.2);
  lighthouseGroup.visible = false;
  const lhWhite = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const lhRed = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  for (let seg = 0; seg < 4; seg++) {
    const segM = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85 - seg * 0.1, 0.95 - seg * 0.1, 1.35, 10),
      seg % 2 === 0 ? lhWhite : lhRed,
    );
    segM.position.y = 0.68 + seg * 1.35;
    segM.castShadow = true;
    lighthouseGroup.add(segM);
  }
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 0.6, 0.85, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  lanternRoom.position.y = 5.8;
  const lighthouseBeacon = new THREE.Group();
  lighthouseBeacon.position.y = 5.8;
  const beamGeo = new THREE.ConeGeometry(1.1, 5.2, 8);
  beamGeo.rotateZ(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  const beam1 = new THREE.Mesh(beamGeo, beamMat);
  beam1.position.x = 2.8;
  lighthouseBeacon.add(beam1);
  lighthouseGroup.add(lanternRoom, lighthouseBeacon);
  dock.add(lighthouseGroup);

  // Offshore Solar Pontoon Wings (unlocked via solarArray)
  const solarArrayGroup = new THREE.Group();
  solarArrayGroup.visible = false;
  const spMat = new THREE.MeshPhongMaterial({ color: 0x1e3a8a, shininess: 90, specular: 0x93c5fd });
  for (const sx of [-4.6, 4.6]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 3.6), yellowMat);
    fl.position.set(sx, 0.12, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 3.2), spMat);
    panel.position.set(sx, 0.34, 0);
    solarArrayGroup.add(fl, panel);
  }
  dock.add(solarArrayGroup);

  // Heavy Hydraulic Compactor (unlocked via compactorCrane)
  const compactorGroup = new THREE.Group();
  compactorGroup.position.set(2.2, 0.45, -2.1);
  compactorGroup.visible = false;
  const compBase = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 1.6), steelMat);
  compBase.position.y = 0.75;
  const compPress = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 1.2), yellowMat);
  compPress.position.y = 1.7;
  compactorGroup.add(compBase, compPress);
  dock.add(compactorGroup);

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
  const coralCount = 240;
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
    const r = 8.2 + (i / coralCount) * 76;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const sc = 0.85 + (i % 5) * 0.28;
    coralCoords.push({ x, z, scale: sc });
    cCol.setHex(coralColors[i % coralColors.length]);
    coralMesh.setColorAt(i, cCol);
    dummy.position.set(x, 0.14 + (i % 3) * 0.06, z);
    dummy.rotation.set(0, i * 0.5, 0);
    dummy.scale.set(sc, sc * 0.95, sc);
    dummy.updateMatrix();
    coralMesh.setMatrixAt(i, dummy.matrix);
  }
  coralMesh.count = 0;
  coralMesh.instanceMatrix.needsUpdate = true;
  if (coralMesh.instanceColor) coralMesh.instanceColor.needsUpdate = true;
  scene.add(coralMesh);
  created.push(coralMesh);

  // 4. Swimming Reef Fish Schools (streamlined body + tail/dorsal/pectoral fins + GPU tail-wag shader)
  const maxFish = 96;
  const bodyGeo = new THREE.SphereGeometry(0.15, 8, 6);
  bodyGeo.scale(0.8, 1.15, 2.2);
  const tailGeo = new THREE.ConeGeometry(0.16, 0.26, 3);
  tailGeo.rotateX(-Math.PI / 2);
  tailGeo.scale(0.35, 1.1, 1.0);
  tailGeo.translate(0, 0, 0.38);
  const dorsalGeo = new THREE.BoxGeometry(0.035, 0.13, 0.24);
  dorsalGeo.translate(0, 0.17, 0.02);
  const pecGeo = new THREE.BoxGeometry(0.36, 0.03, 0.12);
  pecGeo.translate(0, -0.02, -0.04);
  const fishGeo = mergeGeometries([bodyGeo, tailGeo, dorsalGeo, pecGeo])!;
  bodyGeo.dispose();
  tailGeo.dispose();
  dorsalGeo.dispose();
  pecGeo.dispose();

  const fishMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  fishMat.customProgramCacheKey = () => 'fish-swim-wag-v1';
  fishMat.onBeforeCompile = (shader) => {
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
          vec3 fPos = instanceMatrix[3].xyz;
          float tailFactor = smoothstep(-0.05, 0.35, transformed.z);
          transformed.x += sin(uTime * 11.0 + fPos.x * 0.7 + fPos.z * 0.7) * 0.08 * tailFactor;
          transformed.y += sin(uTime * 2.6 + fPos.x * 0.5) * 0.03;
        #endif`,
      );
  };
  const fishMesh = new THREE.InstancedMesh(fishGeo, fishMat, maxFish);
  fishMesh.frustumCulled = false;
  fishMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const fishAngles = new Float32Array(maxFish);
  const fishRadii = new Float32Array(maxFish);
  const fishSpeeds = new Float32Array(maxFish);
  const fColor = new THREE.Color();
  const palette = [0xf97316, 0xfacc15, 0x22d3ee, 0xf472b6, 0x38bdf8, 0x34d399];
  for (let i = 0; i < maxFish; i++) {
    fishAngles[i] = (i / maxFish) * Math.PI * 2 * 4;
    // First 18 fish swim right around the central hub lagoon (4.4m..8.5m), outer fish roam the reefs
    fishRadii[i] = i < 18 ? 4.4 + (i % 6) * 0.72 : 10 + (i % 15) * 4.5 + Math.random() * 2;
    fishSpeeds[i] = (i < 18 ? 0.38 : 0.25) + (i % 5) * 0.07;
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

  // 5. Drifting Minecraft-Style Volumetric Cloud Blocks
  const clouds = new THREE.Group();
  created.push(clouds);
  const cloudMat = new THREE.MeshLambertMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  const puffGeo = new THREE.BoxGeometry(1, 1, 1);
  const puffMesh = new THREE.InstancedMesh(puffGeo, cloudMat, 14 * 3);
  puffMesh.frustumCulled = false;
  let pIdx = 0;
  for (let c = 0; c < 14; c++) {
    const cx = -125 + ((c * 47) % 250);
    const cy = 42 + (c % 4) * 3.5;
    const cz = -125 + ((c * 61) % 250);
    for (let p = 0; p < 3; p++) {
      const w = 8 + (p % 2) * 5;
      const d = 6 + ((p + c) % 2) * 4;
      dummy.position.set(cx + (p - 1) * 5.2, cy + (p === 1 ? 1.4 : 0), cz + (p - 1) * 2.1);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(w, 2.2, d);
      dummy.updateMatrix();
      puffMesh.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  puffMesh.instanceMatrix.needsUpdate = true;
  clouds.add(puffMesh);
  scene.add(clouds);

  const restoreTextures = () => {
    plankTex.needsUpdate = true;
    dockBoard.texture.needsUpdate = true;
  };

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

  const updateDockTier = (lighthouseLv: number, solarLv: number, craneLv: number) => {
    lighthouseGroup.visible = lighthouseLv >= 1;
    solarArrayGroup.visible = solarLv >= 1;
    compactorGroup.visible = craneLv >= 1;
  };

  return {
    dockRing,
    radarSpinner,
    lighthouseBeacon,
    clouds,
    fishMesh,
    fishAngles,
    fishRadii,
    fishSpeeds,
    coralMesh,
    coralCoords,
    dockBoard,
    updateDockTier,
    restoreTextures,
    dispose,
  };
}
