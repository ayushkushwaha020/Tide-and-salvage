import * as THREE from 'three';
import { DOCK_CLEAR_RADIUS } from './oceanField';

export interface OilSlickPod {
  x: number;
  z: number;
  hp: number;
  group: THREE.Group;
  ring: THREE.Mesh;
}

export class SeaHazardManager {
  public readonly root = new THREE.Group();
  public oilSlicks: OilSlickPod[] = [];
  public whirlpoolActive = false;
  public whirlX = 16;
  public whirlZ = -14;
  public whirlpoolDistance: number | null = null;
  public boostRimActive = false;

  private whirlGroup = new THREE.Group();
  private whirlHitCooldown = 0;
  private slickSpawnTimer = 24;

  constructor() {
    this.buildWhirlpool();
    this.root.add(this.whirlGroup);
  }

  private buildWhirlpool() {
    this.whirlGroup.visible = false;
    const outer = new THREE.RingGeometry(4.8, 5.4, 32);
    outer.rotateX(-Math.PI / 2);
    const outerMesh = new THREE.Mesh(
      outer,
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const inner = new THREE.RingGeometry(2.0, 2.9, 28);
    inner.rotateX(-Math.PI / 2);
    const innerMesh = new THREE.Mesh(
      inner,
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const eye = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 0.4, 0.25, 16),
      new THREE.MeshBasicMaterial({ color: 0x082f49, transparent: true, opacity: 0.8 }),
    );
    this.whirlGroup.position.y = 0.08;
    this.whirlGroup.add(outerMesh, innerMesh, eye);
  }

  public reset(zoneRadius: number) {
    for (const s of this.oilSlicks) {
      this.disposeObj(s.group);
      this.root.remove(s.group);
    }
    this.oilSlicks.length = 0;
    this.slickSpawnTimer = 24;
    this.whirlHitCooldown = 0;
    this.whirlX = Math.max(DOCK_CLEAR_RADIUS + 4, zoneRadius * 0.58);
    this.whirlZ = -zoneRadius * 0.42;
    this.whirlGroup.position.set(this.whirlX, 0.08, this.whirlZ);
    this.whirlpoolDistance = null;
    this.boostRimActive = false;
  }

  public update(
    dt: number,
    elapsed: number,
    opts: {
      active: boolean;
      hazardsEnabled: boolean;
      zoneRadius: number;
      boatX: number;
      boatZ: number;
      skimRadius: number;
      onSlickSpawned: () => void;
      onSlickCleared: (x: number, z: number) => void;
      onWhirlpoolCaught: () => void;
    },
  ) {
    if (!opts.active || !opts.hazardsEnabled) {
      this.whirlGroup.visible = false;
      this.whirlpoolDistance = null;
      this.boostRimActive = false;
      return;
    }

    if (this.whirlHitCooldown > 0) this.whirlHitCooldown = Math.max(0, this.whirlHitCooldown - dt);

    // Slowly orbit swirling Whirlpool around outer channel
    this.whirlGroup.visible = true;
    const orbitR = Math.max(DOCK_CLEAR_RADIUS + 5, opts.zoneRadius * 0.62);
    const ang = elapsed * 0.14;
    this.whirlX = Math.cos(ang) * orbitR;
    this.whirlZ = Math.sin(ang) * orbitR;
    this.whirlGroup.position.set(this.whirlX, 0.08, this.whirlZ);
    this.whirlGroup.rotation.y = elapsed * 2.8;

    const wDist = Math.hypot(opts.boatX - this.whirlX, opts.boatZ - this.whirlZ);
    this.whirlpoolDistance = wDist <= 18 ? wDist : null;
    this.boostRimActive = wDist > 3.1 && wDist <= 6.2;

    if (wDist <= 2.9 && this.whirlHitCooldown <= 0) {
      this.whirlHitCooldown = 2.6;
      opts.onWhirlpoolCaught();
    }

    // Periodically spawn Toxic Oil Slicks to disperse
    this.slickSpawnTimer -= dt;
    if (this.slickSpawnTimer <= 0 && this.oilSlicks.length < 2) {
      this.slickSpawnTimer = 30;
      const a = elapsed * 1.9 + this.oilSlicks.length * 2.4;
      const r = Math.max(DOCK_CLEAR_RADIUS + 3.5, Math.min(opts.zoneRadius - 3, opts.zoneRadius * 0.55));
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      if (Math.hypot(sx - opts.boatX, sz - opts.boatZ) > 7) {
        this.spawnSlick(sx, sz);
        opts.onSlickSpawned();
      }
    }

    for (let i = this.oilSlicks.length - 1; i >= 0; i--) {
      const s = this.oilSlicks[i];
      s.group.rotation.y = elapsed * 0.9;
      const rMat = s.ring.material as THREE.MeshBasicMaterial;
      rMat.opacity = 0.45 + Math.sin(elapsed * 5.5) * 0.22;

      const d = Math.hypot(opts.boatX - s.x, opts.boatZ - s.z);
      if (d <= opts.skimRadius + 1.4) {
        s.hp -= dt * 2.4;
        if (s.hp <= 0) {
          this.disposeObj(s.group);
          this.root.remove(s.group);
          this.oilSlicks.splice(i, 1);
          opts.onSlickCleared(s.x, s.z);
        }
      }
    }
  }

  private spawnSlick(x: number, z: number) {
    const group = new THREE.Group();
    group.position.set(x, 0.06, z);

    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.2, 0.06, 16),
      new THREE.MeshBasicMaterial({ color: 0x1e1b4b, transparent: true, opacity: 0.78 }),
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.9, 10),
      new THREE.MeshLambertMaterial({ color: 0xef4444 }),
    );
    barrel.position.y = 0.3;
    barrel.rotation.z = 0.42;

    const ringGeo = new THREE.RingGeometry(2.2, 2.5, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.position.y = 0.05;
    group.add(pool, barrel, ring);

    this.root.add(group);
    this.oilSlicks.push({ x, z, hp: 0.8, group, ring });
  }

  private disposeObj(root: THREE.Object3D) {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (o.geometry) geos.add(o.geometry);
        if (Array.isArray(o.material)) o.material.forEach((m) => mats.add(m));
        else if (o.material) mats.add(o.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  public dispose() {
    for (const s of this.oilSlicks) {
      this.disposeObj(s.group);
      this.root.remove(s.group);
    }
    this.oilSlicks.length = 0;
    this.disposeObj(this.whirlGroup);
  }
}
