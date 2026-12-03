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

  // Seamless caustic & wave-crest highlights
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 26;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    g.addColorStop(0.55, 'rgba(186, 230, 253, 0.14)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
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
    const g = ctx.createRadialGradient(x, y, 1, x, y, rx);
    const bright = Math.random() > 0.45;
    g.addColorStop(0, bright ? 'rgba(235,235,235,0.35)' : 'rgba(35,35,35,0.35)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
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

export class DockDisplayBoard {
  public readonly texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private lastKey = '';

  constructor() {
    [this.canvas, this.ctx] = makeCanvas(512, 256);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.update(0, 1.2, 0, 4);
  }

  public update(holdKg: number, pricePerKg: number, zonePct: number, fishCount: number) {
    const key = `${holdKg.toFixed(1)}_${pricePerKg.toFixed(2)}_${zonePct.toFixed(0)}_${fishCount}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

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
