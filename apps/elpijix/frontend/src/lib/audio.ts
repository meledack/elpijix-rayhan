import { AUDIO_STORAGE_KEY } from "./api";

type OscillatorKind = OscillatorType;

class SoundEngine {
  private context: AudioContext | null = null;
  muted = typeof localStorage !== "undefined" ? localStorage.getItem(AUDIO_STORAGE_KEY) === "1" : false;

  private audio(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    try {
      const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return null;
      this.context ??= new AudioContextClass();
      if (this.context.state === "suspended") void this.context.resume();
      return this.context;
    } catch { return null; }
  }

  private tone(
    frequency: number,
    duration: number,
    options: { type?: OscillatorKind; volume?: number; sweepTo?: number; delay?: number; detune?: number } = {},
  ): void {
    const ctx = this.audio();
    if (!ctx) return;
    const start = ctx.currentTime + (options.delay ?? 0);
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = options.type ?? "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    if (options.sweepTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, options.sweepTo), start + duration);
    if (options.detune) oscillator.detune.value = options.detune;
    const peak = Math.max(0.001, options.volume ?? 0.05);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.018, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  playElasticSplash(): void {
    [261.63, 329.63, 392.0, 523.25, 659.25].forEach((frequency, index) => {
      this.tone(frequency, 0.32, { volume: 0.035, delay: index * 0.055, type: "sine" });
    });
    this.tone(98, 0.65, { sweepTo: 392, volume: 0.05, type: "triangle" });
  }
  playNavTick(): void { this.tone(920, 0.018, { type: "square", volume: 0.018, sweepTo: 1180 }); }
  playCylinderClink(): void {
    this.tone(1240, 0.12, { type: "triangle", volume: 0.028 });
    this.tone(1860, 0.09, { type: "sine", volume: 0.018, delay: 0.018, detune: -8 });
    this.tone(720, 0.14, { type: "triangle", volume: 0.012, delay: 0.03 });
  }
  playSuccessChime(): void {
    this.tone(523.25, 0.22, { volume: 0.045 });
    this.tone(783.99, 0.32, { volume: 0.035, delay: 0.11 });
  }
  playAnomalyAlert(): void {
    this.tone(110, 0.22, { type: "square", volume: 0.04 });
    this.tone(110, 0.22, { type: "square", volume: 0.04, delay: 0.3 });
  }
  playChatToken(): void { this.tone(880, 0.03, { type: "sine", volume: 0.012 }); }
  playSuccess(): void { this.playSuccessChime(); }

  setMuted(value: boolean): void {
    this.muted = value;
    if (typeof localStorage !== "undefined") localStorage.setItem(AUDIO_STORAGE_KEY, value ? "1" : "0");
  }
  toggleMuted(): boolean { this.setMuted(!this.muted); if (!this.muted) this.playNavTick(); return this.muted; }
}

export const sfx = new SoundEngine();
export const SoundEngineInstance = sfx;
export { SoundEngine };
