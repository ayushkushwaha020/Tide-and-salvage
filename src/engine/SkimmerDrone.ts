import * as THREE from 'three';
import { DOCK_POS } from './oceanField';
import { applyRobloxPlasticShader, createRobloxPartGeometry } from './robloxGraphics';
import { buildBowSkimmerReel, createMarineGearMaterials } from './vesselGearModels';

export type DroneState = 'idle' | 'to_boat' | 'to_dock' | 'returning_bonus';

export class SkimmerDrone {
  public readonly root = new THREE.Group();
  public state: DroneState = 'idle';
  public carryKg = 0;
  public tripsInCycle = 0;
  public cyclesCompleted = 0;
  private carriedInCycleKg = 0;
  private bonusDwell = 0;

  private cargoMesh!: THREE.Mesh;
  private beaconMesh!: THREE.Mesh;
  private scannerHead: THREE.Mesh | null = null;
  private miniRotor: THREE.Group | null = null;
  private pos = new THREE.Vector3(DOCK_POS.x + 2.5, 0, DOCK_POS.z + 2.5);
  private readonly dockTarget = new THREE.Vector3(DOCK_POS.x + 2.2, 0, DOCK_POS.z + 2.2);
  private readonly boatTarget = new THREE.Vector3();

  constructor() {
    this.buildMesh();
    this.root.position.copy(this.pos);
    this.root.visible = false;
  }

  private buildMesh() {
    const mats = createMarineGearMaterials(0x22d3ee);
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      metalness: 0.25,
      roughness: 0.3,
      envMapIntensity: 1.25,
    });
    applyRobloxPlasticShader(hullMat, { rimHex: 0x7dd3fc, rimStrength: 0.32, studsStrength: 0.45, studScale: 2.5 });

    // Roblox Simulator Hydro-Drone (chamfered brick body + studded deck + twin pontoons)
    const hull = new THREE.Mesh(createRobloxPartGeometry(0.66, 0.26, 0.96, 0.04), hullMat);
    hull.position.y = 0.16;
    hull.castShadow = true;
    this.root.add(hull);

    for (const sx of [-0.46, 0.46]) {
      const sponson = new THREE.Mesh(createRobloxPartGeometry(0.16, 0.16, 1.08, 0.03), mats.gunmetal);
      sponson.position.set(sx, 0.12, 0);
      this.root.add(sponson);
    }

    const pod = new THREE.Mesh(createRobloxPartGeometry(0.42, 0.24, 0.42, 0.035), mats.nonSkid);
    pod.position.set(0, 0.34, -0.15);
    this.root.add(pod);
    this.scannerHead = pod;

    const miniReel = buildBowSkimmerReel(0.74, 0.09, mats, false);
    miniReel.mount.position.set(0, 0.12, -0.72);
    this.miniRotor = miniReel.rotor;
    this.root.add(miniReel.mount);

    this.beaconMesh = new THREE.Mesh(
      createRobloxPartGeometry(0.16, 0.16, 0.16, 0.025),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    );
    this.beaconMesh.position.set(0, 0.52, 0.32);
    this.root.add(this.beaconMesh);

    this.cargoMesh = new THREE.Mesh(
      createRobloxPartGeometry(0.38, 0.24, 0.38, 0.03),
      mats.hazard,
    );
    this.cargoMesh.position.set(0, 0.44, -0.15);
    this.cargoMesh.visible = false;
    this.root.add(this.cargoMesh);
  }

  public reset() {
    this.state = 'idle';
    this.carryKg = 0;
    this.tripsInCycle = 0;
    this.cyclesCompleted = 0;
    this.carriedInCycleKg = 0;
    this.bonusDwell = 0;
    this.pos.copy(this.dockTarget);
    this.root.position.copy(this.pos);
    this.root.visible = false;
  }

  public restoreState(
    state: DroneState,
    carryKg: number,
    tripsInCycle: number,
    cyclesCompleted: number,
    carriedInCycleKg = carryKg,
  ) {
    this.state = state;
    this.carryKg = Math.max(0, carryKg);
    this.tripsInCycle = Math.max(0, Math.min(2, Math.floor(tripsInCycle)));
    this.cyclesCompleted = Math.max(0, Math.floor(cyclesCompleted));
    this.carriedInCycleKg = Math.max(0, carriedInCycleKg);
    if (this.state === 'idle' || this.state === 'returning_bonus' || this.state === 'to_dock') {
      this.pos.copy(this.dockTarget);
    }
    this.root.position.copy(this.pos);
  }

  public getCarriedInCycleKg(): number {
    return this.carriedInCycleKg;
  }

  public getStateLabel(): string {
    switch (this.state) {
      case 'to_boat':
        return `En Route to Boat (${this.tripsInCycle + 1}/2)`;
      case 'to_dock':
        return `Hauling ${this.carryKg.toFixed(1)} kg to Dock`;
      case 'returning_bonus':
        return 'Sorting Eco-Bounty';
      default:
        return 'Standby at Dock';
    }
  }

  public update(
    dt: number,
    elapsed: number,
    opts: {
      enabled: boolean;
      speed: number;
      perTripCapacity: number;
      boatX: number;
      boatZ: number;
      holdKg: number;
      onPickupFromHold: (reqKg: number) => number;
      onDeliverToDock: (kg: number) => void;
      onCycleBonus: () => void;
    },
  ) {
    this.root.visible = opts.enabled;
    if (!opts.enabled) return;

    this.boatTarget.set(opts.boatX, 0, opts.boatZ);
    if (this.miniRotor) this.miniRotor.rotation.x += dt * 12;
    if (this.scannerHead) this.scannerHead.rotation.y = Math.sin(elapsed * 2.4) * 0.35;
    (this.beaconMesh.material as THREE.MeshBasicMaterial).color.setHex(
      Math.sin(elapsed * 6) > 0 ? 0x34d399 : 0x0e7490,
    );

    if (this.carryKg > 0.02) {
      this.cargoMesh.visible = true;
      const ratio = THREE.MathUtils.clamp(
        this.carryKg / Math.max(0.5, opts.perTripCapacity),
        0.25,
        1.15,
      );
      this.cargoMesh.scale.set(1, ratio, 1);
    } else {
      this.cargoMesh.visible = false;
    }

    if (this.state === 'idle') {
      if (opts.holdKg >= 0.4) {
        this.state = 'to_boat';
      } else if (this.pos.distanceTo(this.dockTarget) > 0.8) {
        this.moveToward(this.dockTarget, opts.speed, dt, elapsed);
      }
      return;
    }

    const dest = this.state === 'to_boat' ? this.boatTarget : this.dockTarget;
    const arrive = this.state === 'to_boat' ? 2.2 : 1.2;
    const dist = Math.hypot(dest.x - this.pos.x, dest.z - this.pos.z);

    if (dist > arrive) {
      this.moveToward(dest, opts.speed, dt, elapsed);
      return;
    }

    if (this.state === 'to_boat') {
      const picked = opts.onPickupFromHold(opts.perTripCapacity);
      if (picked > 0.05) {
        this.carryKg = picked;
        this.carriedInCycleKg += picked;
        this.state = 'to_dock';
      } else {
        this.tripsInCycle = 0;
        this.carriedInCycleKg = 0;
        this.state = 'idle';
      }
    } else if (this.state === 'to_dock') {
      const delivered = this.carryKg;
      this.carryKg = 0;
      this.tripsInCycle += 1;
      opts.onDeliverToDock(delivered);

      if (this.tripsInCycle >= 2) {
        this.bonusDwell = 0.45;
        this.state = 'returning_bonus';
      } else if (opts.holdKg >= 0.3) {
        this.state = 'to_boat';
      } else {
        this.tripsInCycle = 0;
        this.carriedInCycleKg = 0;
        this.state = 'idle';
      }
    } else if (this.state === 'returning_bonus') {
      if (this.bonusDwell > 0) {
        this.bonusDwell = Math.max(0, this.bonusDwell - dt);
        return;
      }
      const hadCargo = this.carriedInCycleKg >= 0.2;
      this.tripsInCycle = 0;
      this.carriedInCycleKg = 0;
      if (hadCargo) {
        this.cyclesCompleted += 1;
        opts.onCycleBonus();
      }
      this.state = opts.holdKg >= 0.4 ? 'to_boat' : 'idle';
    }
  }

  private moveToward(target: THREE.Vector3, speed: number, dt: number, elapsed: number) {
    const dx = target.x - this.pos.x;
    const dz = target.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.001) return;
    const step = Math.min(dist, speed * dt);
    const nx = dx / dist;
    const nz = dz / dist;
    this.pos.x += nx * step;
    this.pos.z += nz * step;
    this.root.position.set(this.pos.x, Math.sin(elapsed * 5) * 0.04, this.pos.z);
    this.root.rotation.y = Math.atan2(-nx, -nz);
  }

  public dispose() {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry) geos.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
        else if (obj.material) mats.add(obj.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }
}
