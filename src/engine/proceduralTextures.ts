import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createOceanWaterTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#d8f3f8';
  ctx.fillRect(0, 0, size, size);

  // Seamless wrapped caustic & wave-crest highlights
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 26;
    for (let ox = -size; ox <= size; ox += size) {
      if (x + ox + r < 0 || x + ox - r > size) continue;
      for (let oy = -size; oy <= size; oy += size) {
        if (y + oy + r < 0 || y + oy - r > size) continue;
        const g = ctx.createRadialGradient(x + ox, y + oy, 1, x + ox, y + oy, r);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
        g.addColorStop(0.55, 'rgba(186, 230, 253, 0.14)');
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(40, 40);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createOceanWaveBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rx = 14 + Math.random() * 28;
    const ry = 6 + Math.random() * 14;
    const rot = Math.random() * Math.PI;
    const bright = Math.random() > 0.45;
    const c0 = bright ? 'rgba(235,235,235,0.35)' : 'rgba(35,35,35,0.35)';
    for (let ox = -size; ox <= size; ox += size) {
      if (x + ox + rx < 0 || x + ox - rx > size) continue;
      for (let oy = -size; oy <= size; oy += size) {
        if (y + oy + rx < 0 || y + oy - rx > size) continue;
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
        g.addColorStop(0, c0);
        g.addColorStop(1, 'rgba(128,128,128,0)');
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(rot);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(46, 46);
  return tex;
}

export function createDockPlankTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 8;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    const shade = (i % 3) * 10 - 10;
    ctx.fillStyle = `rgb(${132 + shade}, ${68 + Math.floor(shade * 0.6)}, ${26 + Math.floor(shade * 0.4)})`;
    ctx.fillRect(0, y + 1, 256, ph - 2);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(0, y, 256, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMinecraftPlankTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = '#9c6b3b';
  ctx.fillRect(0, 0, 64, 64);

  const colors = ['#a87442', '#8f5f32', '#b37e4a', '#7c5028'];
  for (let row = 0; row < 4; row++) {
    const y = row * 16;
    ctx.fillStyle = colors[row % colors.length];
    ctx.fillRect(0, y, 64, 15);
    // Pixel grain speckles
    for (let px = 0; px < 64; px += 4) {
      if ((px + row * 7) % 12 === 0) {
        ctx.fillStyle = '#6b4220';
        ctx.fillRect(px, y + 4 + ((px * 3) % 8), 4, 2);
      } else if ((px + row * 5) % 16 === 0) {
        ctx.fillStyle = '#c48f5a';
        ctx.fillRect(px, y + 2 + ((px * 5) % 8), 4, 2);
      }
    }
    // Plank seam
    ctx.fillStyle = '#4a2c11';
    ctx.fillRect(0, y + 15, 64, 1);
  }
  // Vertical plank joints
  ctx.fillStyle = '#4a2c11';
  ctx.fillRect(31, 0, 1, 16);
  ctx.fillRect(15, 16, 1, 16);
  ctx.fillRect(47, 32, 1, 16);
  ctx.fillRect(23, 48, 1, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class DockDisplayBoard {
  public readonly texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private lastHoldTenths = -1;
  private lastPriceCents = -1;
  private lastZonePct = -1;
  private lastFishCount = -1;

  constructor() {
    [this.canvas, this.ctx] = makeCanvas(512, 256);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.update(0, 1.2, 0, 18);
  }

  public update(holdKg: number, pricePerKg: number, zonePct: number, fishCount: number) {
    const holdTenths = Math.round(holdKg * 10);
    const priceCents = Math.round(pricePerKg * 100);
    const pctInt = Math.round(zonePct);
    if (
      holdTenths === this.lastHoldTenths &&
      priceCents === this.lastPriceCents &&
      pctInt === this.lastZonePct &&
      fishCount === this.lastFishCount
    ) {
      return;
    }
    this.lastHoldTenths = holdTenths;
    this.lastPriceCents = priceCents;
    this.lastZonePct = pctInt;
    this.lastFishCount = fishCount;

    const { ctx, canvas } = this;
    ctx.fillStyle = '#06141e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('HARBOR RECYCLING DOCK', 26, 46);

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 54px monospace';
    ctx.fillText(`${holdKg.toFixed(1)} kg`, 26, 118);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(`BOUNTY: $${pricePerKg.toFixed(2)}/kg`, 26, 172);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(`REEF: ${zonePct.toFixed(0)}%  •  FISH: ${fishCount}`, 26, 218);

    this.texture.needsUpdate = true;
  }
}
