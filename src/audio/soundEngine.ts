class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastSkimSoundAt = 0;
  private skimNoiseBuffer: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;

  private getOrCreateContext(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      } catch {
        this.ctx = null;
      }
    }
    return this.ctx;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.getOrCreateContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
      return null;
    }
    if (!this.ambientSource) {
      this.startAmbientLoop(ctx);
    }
    return ctx;
  }

  private startAmbientLoop(ctx: AudioContext) {
    try {
      const dur = 2.8;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 2.0 * (0.75 + 0.25 * Math.sin((i / data.length) * Math.PI * 2));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;

      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.024;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.ambientSource = src;
      this.ambientGain = gain;
    } catch {
      // Ignore Web Audio ambient restrictions
    }
  }

  public unlock() {
    if (this.muted) return;
    const ctx = this.getOrCreateContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    } else if (ctx && !this.ambientSource) {
      this.startAmbientLoop(ctx);
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(muted ? 0 : 0.024, this.ctx.currentTime, 0.08);
    }
    if (!muted) {
      this.unlock();
      return;
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getSkimBuffer(ctx: AudioContext): AudioBuffer {
    if (this.skimNoiseBuffer && this.skimNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.skimNoiseBuffer;
    }
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.1));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    this.skimNoiseBuffer = buf;
    return buf;
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number | null,
    startTime: number,
    duration: number,
    peakGain: number,
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration * 0.85);
    }
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  public playSkimPop(isMotorized: boolean, combo = 1) {
    const nowMs = performance.now();
    if (nowMs - this.lastSkimSoundAt < (isMotorized ? 110 : 190)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.lastSkimSoundAt = nowMs;

    const now = ctx.currentTime;
    const duration = 0.08;
    const src = ctx.createBufferSource();
    src.buffer = this.getSkimBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isMotorized ? 900 + Math.random() * 400 : 1200 + Math.random() * 350;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now, 0, duration);

    const pitchBoost = Math.min(480, Math.max(0, combo - 1) * 28);
    this.playTone(ctx, 'sine', 520 + pitchBoost + Math.random() * 90, 820 + pitchBoost, now, 0.07, 0.035);
  }

  public playRecycle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [493.88, 659.25, 880].forEach((f, idx) => {
      this.playTone(ctx, 'triangle', f, null, now + idx * 0.05, 0.16, 0.08);
    });
  }

  public playUpgrade() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, 'sine', 440, 760, ctx.currentTime, 0.13, 0.075);
  }

  public playRelic() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(ctx, 'sine', f, null, now + i * 0.06, 0.32, 0.09);
    });
  }

  public playOverdrive() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, 'sawtooth', 190, 620, ctx.currentTime, 0.42, 0.07);
  }

  public playComboChime(feverMult: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const idx = Math.min(notes.length - 1, Math.max(0, Math.round((feverMult - 1) * 2.5)));
    this.playTone(ctx, 'sine', notes[idx], null, ctx.currentTime, 0.22, 0.055);
  }

  public dispose() {
    this.skimNoiseBuffer = null;
    try {
      this.ambientSource?.stop();
    } catch {
      // Ignore already stopped ambient source
    }
    this.ambientSource = null;
    this.ambientGain = null;
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}

export const soundEngine = new SoundEngine();
