/**
 * Procedural Web Audio soundscape for Rue d'Automne.
 * Zero external audio assets; synthesizes rain, distant cold wind,
 * wet cobblestone footsteps, antique swing iron creaks, and sparse felt piano.
 */
export class AutumnSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private enabled = false;
  private lastStepHalfCycle = 0;
  private lastCreakTime = -10;
  private nextNoteTime = 0;
  private noteCursor = 0;

  // Melancholic minor-9th felt piano motif (D3, A3, F4, E4, C4, Bb3, G4, A3)
  private readonly motifFreqs = [146.83, 220.0, 349.23, 329.63, 261.63, 233.08, 392.0, 220.0];

  public isEnabled(): boolean {
    return this.enabled;
  }

  public async toggle(): Promise<boolean> {
    if (!this.ctx) {
      this.initContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.enabled = !this.enabled;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.65 : 0.0, now, 0.35);
      this.nextNoteTime = now + 1.2;
    }
    return this.enabled;
  }

  public async enable(): Promise<void> {
    if (!this.enabled) {
      await this.toggle();
    }
  }

  private initContext(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Procedural hall/alley reverb impulse (2.6s soft tail)
    const irLen = Math.floor(ctx.sampleRate * 2.6);
    const irBuffer = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = irBuffer.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const decay = Math.pow(1 - i / irLen, 2.8);
        data[i] = (Math.random() * 2 - 1) * decay * 0.45;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = irBuffer;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.38;
    convolver.connect(wetGain);
    wetGain.connect(master);
    this.reverbNode = convolver;

    // Pink-noise buffer for rain & wind
    const noiseLen = ctx.sampleRate * 3;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const out = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }

    // Rain bed
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 320;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 2100;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.25;
    rainSrc.connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start();
    this.rainGain = rainGain;

    // Cold autumn wind bed
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    const windBp = ctx.createBiquadFilter();
    windBp.type = 'bandpass';
    windBp.frequency.value = 290;
    windBp.Q.value = 2.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.09;
    windSrc.connect(windBp);
    windBp.connect(windGain);
    windGain.connect(master);
    windSrc.start();
    this.windGain = windGain;
  }

  public update(
    elapsed: number,
    rainIntensity: number,
    windStrength: number,
    walkPhase: number,
    speedFactor: number,
    progressT: number,
    swingVel: number,
  ): void {
    if (!this.ctx || !this.enabled || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(0.08 + rainIntensity * 0.34, now, 0.2);
    }
    if (this.windGain) {
      const gust = 0.05 + windStrength * 0.14 + Math.sin(elapsed * 0.4) * 0.025;
      this.windGain.gain.setTargetAtTime(Math.max(0.02, gust), now, 0.3);
    }

    // Wet cobblestone footstep sync
    const halfCycle = Math.floor(walkPhase / Math.PI);
    if (halfCycle !== this.lastStepHalfCycle) {
      this.lastStepHalfCycle = halfCycle;
      if (speedFactor > 0.18) {
        this.triggerFootstep(speedFactor, progressT < 0.58);
      }
    }

    // Gentle antique iron swing creak near the park clearing
    if (progressT > 0.72 && Math.abs(swingVel) > 0.09 && elapsed - this.lastCreakTime > 3.2) {
      this.lastCreakTime = elapsed;
      this.triggerSwingCreak();
    }

    // Sparse felt piano phrases
    if (now >= this.nextNoteTime) {
      const freq = this.motifFreqs[this.noteCursor % this.motifFreqs.length];
      this.noteCursor++;
      this.triggerFeltPianoNote(freq);
      const gap = this.noteCursor % 4 === 0 ? 4.2 : 2.35;
      this.nextNoteTime = now + gap;
    }
  }

  private triggerFootstep(speedFactor: number, onCobblestone: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = onCobblestone ? 135 + Math.random() * 25 : 95 + Math.random() * 20;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.075);

    const g = this.ctx.createGain();
    const vol = (onCobblestone ? 0.06 : 0.045) * speedFactor;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.09);

    osc.connect(g);
    g.connect(this.masterGain);
    if (this.reverbNode) g.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  private triggerSwingCreak(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(412, now);
    osc.frequency.linearRampToValueAtTime(386, now + 0.45);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.016, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    osc.connect(g);
    if (this.reverbNode) g.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  private triggerFeltPianoNote(freq: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 2.4);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 3.1);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    if (this.reverbNode) g.connect(this.reverbNode);

    osc.start(now);
    osc.stop(now + 3.2);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
