// Procedural Web Audio API sound synthesizer (zero external audio dependencies)
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private volume = 0.65;
  private lastStepAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  private noiseBurst(duration: number, freq: number, q: number, gainAmt: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const sampleCount = Math.max(128, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
  }

  private tone(freqStart: number, freqEnd: number, duration: number, type: OscillatorType, gainAmt: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), ctx.currentTime + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  playBlockBreak(material: string) {
    const pitchMap: Record<string, number> = {
      stone: 420,
      metal: 920,
      glass: 2200,
      wood: 340,
      grass: 620,
      sand: 840,
      snow: 1200,
      leaves: 980,
      water: 480,
    };
    const base = pitchMap[material] ?? 480;
    this.noiseBurst(0.14, base + Math.random() * 140, material === 'glass' ? 3.5 : 1.1, 0.28);
    if (material === 'glass') {
      this.tone(1800 + Math.random() * 600, 900, 0.16, 'triangle', 0.14);
    } else if (material === 'stone' || material === 'metal') {
      this.tone(base * 0.45, base * 0.2, 0.08, 'triangle', 0.16);
    }
  }

  playBlockPlace(material: string) {
    const pitchMap: Record<string, number> = {
      stone: 260,
      metal: 640,
      glass: 1400,
      wood: 210,
      grass: 320,
      sand: 520,
      snow: 700,
      leaves: 460,
      water: 380,
    };
    const base = pitchMap[material] ?? 280;
    this.tone(base, base * 0.55, 0.09, 'sine', 0.22);
    this.noiseBurst(0.06, base * 2, 1.4, 0.14);
  }

  playStep(material: string) {
    const now = performance.now();
    if (now - this.lastStepAt < 260) return;
    this.lastStepAt = now;
    const freq = material === 'stone' ? 520 : material === 'water' ? 380 : material === 'wood' ? 300 : 720;
    this.noiseBurst(0.06, freq + Math.random() * 90, 1.6, 0.065);
  }

  playHurt() {
    this.tone(240, 88, 0.18, 'sawtooth', 0.2);
    this.noiseBurst(0.1, 340, 0.8, 0.18);
  }

  playEat() {
    this.noiseBurst(0.09, 640, 2.2, 0.12);
    this.tone(360, 520, 0.08, 'triangle', 0.08);
  }

  playPickup() {
    this.tone(540 + Math.random() * 140, 1180, 0.09, 'sine', 0.12);
  }

  playClick() {
    this.tone(720, 420, 0.045, 'square', 0.08);
  }

  playPiston() {
    this.tone(180, 75, 0.18, 'sawtooth', 0.2);
    this.noiseBurst(0.16, 420, 0.9, 0.2);
  }

  playThunder() {
    this.noiseBurst(1.6, 110, 0.5, 0.36);
    this.tone(78, 34, 1.2, 'sine', 0.22);
  }

  playExplosion() {
    this.noiseBurst(0.85, 160, 0.45, 0.48);
    this.tone(110, 28, 0.65, 'sawtooth', 0.32);
  }

  playNoteBlock(semitone = 0) {
    const freq = 261.63 * Math.pow(2, (semitone % 13) / 12);
    this.tone(freq, freq * 0.99, 0.32, 'triangle', 0.2);
    this.tone(freq * 2, freq * 1.98, 0.16, 'sine', 0.08);
  }

  playSplash() {
    this.noiseBurst(0.28, 920, 0.9, 0.2);
    this.tone(440, 220, 0.12, 'sine', 0.08);
  }

  playEnchant() {
    this.tone(523, 784, 0.24, 'sine', 0.14);
    setTimeout(() => this.tone(659, 1046, 0.28, 'triangle', 0.12), 80);
  }

  playAnvil() {
    this.tone(1180, 420, 0.22, 'square', 0.12);
    this.tone(880, 620, 0.28, 'triangle', 0.15);
  }

  playTrade() {
    this.tone(587, 880, 0.14, 'sine', 0.14);
    setTimeout(() => this.tone(880, 1174, 0.18, 'sine', 0.12), 90);
  }

  playAchievement() {
    this.tone(523, 523, 0.12, 'triangle', 0.14);
    setTimeout(() => this.tone(659, 659, 0.12, 'triangle', 0.14), 100);
    setTimeout(() => this.tone(784, 1046, 0.32, 'triangle', 0.16), 200);
  }

  playPortal() {
    this.tone(180, 420, 0.65, 'sine', 0.14);
    this.noiseBurst(0.55, 620, 1.8, 0.1);
  }

  playSleep() {
    this.tone(330, 261, 0.45, 'sine', 0.1);
    setTimeout(() => this.tone(261, 196, 0.55, 'sine', 0.1), 260);
  }

  playShieldBlock() {
    this.noiseBurst(0.08, 320, 1.2, 0.22);
    this.tone(320, 180, 0.12, 'square', 0.12);
  }

  playDoor(opening: boolean) {
    if (opening) {
      this.tone(185, 290, 0.14, 'triangle', 0.18);
      this.noiseBurst(0.09, 520, 1.6, 0.14);
      setTimeout(() => this.tone(240, 195, 0.08, 'sine', 0.12), 70);
    } else {
      this.tone(260, 120, 0.12, 'triangle', 0.22);
      this.noiseBurst(0.08, 360, 1.2, 0.22);
    }
  }

  playTrapdoor(opening: boolean) {
    if (opening) {
      this.tone(240, 390, 0.09, 'triangle', 0.16);
      this.noiseBurst(0.06, 700, 1.8, 0.12);
    } else {
      this.tone(310, 150, 0.09, 'triangle', 0.2);
      this.noiseBurst(0.06, 460, 1.3, 0.18);
    }
  }

  playLever(on: boolean) {
    this.tone(on ? 520 : 380, on ? 720 : 260, 0.06, 'square', 0.1);
  }
}

export const soundEngine = new SoundEngine();

