import type { EntityId } from '../types/schema';

export class SynthAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private voices = new Set<AudioScheduledSourceNode>();
  private lastTick = 0;
  private lastHover = 0;
  constructor(private muted = false) {}

  async unlock(): Promise<void> {
    try {
      if (!this.context) {
        const Audio = window.AudioContext;
        if (!Audio) return;
        this.context = new Audio(); this.master = this.context.createGain();
        this.master.gain.value = this.muted ? 0 : 0.6;
        const limiter = this.context.createDynamicsCompressor(); limiter.threshold.value = -12; limiter.ratio.value = 10;
        this.master.connect(limiter); limiter.connect(this.context.destination);
        this.noiseBuffer = this.context.createBuffer(1, Math.floor(this.context.sampleRate * 0.5), this.context.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        let seed = 1234567;
        for (let i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = seed / 2147483647 * 2 - 1; }
      }
      if (this.context.state === 'suspended') await this.context.resume();
    } catch { /* Audio is optional when the browser or device denies it. */ }
  }
  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.context) this.master.gain.setTargetAtTime(muted ? 0 : 0.6, this.context.currentTime, 0.01);
  }
  private envelope(node: AudioScheduledSourceNode, duration: number, volume: number, delay = 0, cutoff?: number, filterType: BiquadFilterType = 'lowpass', q = 0.7): void {
    if (!this.context || !this.master) return;
    const at = this.context.currentTime + delay, gain = this.context.createGain();
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(volume, at + Math.min(0.008, duration / 4)); gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    let filter: BiquadFilterNode | undefined;
    if (cutoff) { filter = this.context.createBiquadFilter(); filter.type = filterType; filter.frequency.value = cutoff; filter.Q.value = q; node.connect(filter); filter.connect(gain); }
    else node.connect(gain);
    gain.connect(this.master); node.start(at); node.stop(at + duration + 0.02); this.voices.add(node);
    node.onended = () => { node.disconnect(); filter?.disconnect(); gain.disconnect(); this.voices.delete(node); };
  }
  private tone(type: OscillatorType, from: number, to: number, duration: number, volume: number, delay = 0, cutoff?: number): void {
    if (this.muted || !this.context || this.context.state !== 'running') return;
    const node = this.context.createOscillator(), at = this.context.currentTime + delay;
    node.type = type; node.frequency.setValueAtTime(from, at); node.frequency.exponentialRampToValueAtTime(to, at + duration);
    this.envelope(node, duration, volume, delay, cutoff);
  }
  private noise(duration: number, volume: number, cutoff: number, delay = 0, bandpass = false): void {
    if (this.muted || !this.context || !this.noiseBuffer || this.context.state !== 'running') return;
    const node = this.context.createBufferSource(); node.buffer = this.noiseBuffer;
    this.envelope(node, duration, volume, delay, cutoff, bandpass ? 'bandpass' : 'lowpass', bandpass ? 4 : 0.7);
  }
  playHover(): void {
    if (performance.now() - this.lastHover < 75) return; this.lastHover = performance.now();
    this.tone('triangle', 680, 820, 0.026, 0.03);
  }
  playQuadrupedTrot(delay = 0, volume = 1): void {
    for (let i = 0; i < 4; i++) {
      this.noise(0.045, 0.07 * volume, 700, delay + i * 0.11);
      this.tone('sine', 130, 90, 0.05, 0.055 * volume, delay + i * 0.11);
    }
  }
  playArmGrasp(delay = 0, volume = 1): void {
    this.tone('sawtooth', 210, 310, 0.18, 0.035 * volume, delay, 650);
    this.tone('triangle', 920, 920, 0.025, 0.05 * volume, delay + 0.25);
  }
  playProjectsDuoActivate(): void { this.playQuadrupedTrot(); this.playArmGrasp(0.12, 0.8); }
  playArmRelease(): void { this.tone('triangle', 740, 420, 0.08, 0.04); this.playQuadrupedTrot(0.02, 0.45); }
  playSensorScan(): void {
    this.noise(0.018, 0.045, 2600, 0, true);
    this.tone('sine', 520, 1280, 0.26, 0.055, 0.03);
  }
  playGpuSpinUp(): void {
    this.noise(0.12, 0.05, 1800); this.tone('triangle', 1300, 900, 0.022, 0.045, 0.21);
    this.tone('sawtooth', 95, 240, 0.34, 0.04, 0.05, 400);
  }
  playVrBoot(): void {
    this.tone('triangle', 440, 440, 0.18, 0.045); this.tone('triangle', 660, 660, 0.24, 0.04, 0.09);
    this.tone('sine', 85, 65, 0.045, 0.04, 0.06);
  }
  playWaypointReach(): void {
    this.tone('triangle', 260, 520, 0.12, 0.03);
    this.tone('square', 784, 784, 0.075, 0.025, 0.12, 1600); this.tone('triangle', 1046, 1046, 0.16, 0.045, 0.23);
  }
  playStandbyReturn(): void { this.tone('triangle', 340, 200, 0.1, 0.045); }
  playTypeTick(): void {
    const now = performance.now(); if (now - this.lastTick < 45) return; this.lastTick = now;
    this.noise(0.012, 0.022, 2200, 0, true);
  }
  playHatchOpen(): void { this.tone('square', 75, 50, 0.24, 0.035, 0, 180); this.noise(0.09, 0.04, 550, 0.24); }
  playAbyssEnter(): void { this.tone('sawtooth', 110, 55, 0.65, 0.05, 0, 250); this.tone('sine', 220, 55, 0.8, 0.04); }
  playActivate(entity: EntityId): void {
    if (entity === 'projects') this.playProjectsDuoActivate();
    else if (entity === 'about') this.playSensorScan();
    else if (entity === 'publications') this.playGpuSpinUp();
    else if (entity === 'notes') this.playVrBoot();
    else this.playWaypointReach();
  }
  playReturn(entity: EntityId): void {
    if (entity === 'projects') this.playArmRelease();
    else {
      this.playStandbyReturn();
      if (entity === 'publications') this.noise(0.025, 0.04, 1800, 0.24);
      if (entity === 'about') this.tone('sine', 900, 400, 0.13, 0.025);
      if (entity === 'notes') this.tone('triangle', 660, 330, 0.15, 0.025);
    }
  }
  dispose(): void {
    for (const voice of this.voices) { try { voice.stop(); } catch { /* Already ended. */ } }
    this.voices.clear();
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.context = null; this.master = null; this.noiseBuffer = null;
  }
}
