type SfxName =
  | "boot"
  | "click"
  | "hover"
  | "navigate"
  | "success"
  | "error"
  | "alert"
  | "coin"
  | "deposit"
  | "withdraw"
  | "whoosh"
  | "typing"
  | "morph"
  | "glitch"
  | "complete"
  | "toggle";

let audioEnabled = true;
let ambientNodes: { stop: () => void } | null = null;

class SfxEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled && audioEnabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.5 : 0, this.ctx.currentTime, 0.05);
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private ensure(): { ctx: AudioContext; master: GainNode } | null {
    if (!this.enabled) return null;
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 24;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.25;
      this.master.connect(compressor);
      compressor.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return { ctx: this.ctx, master: this.master! };
  }

  private tone(
    frequency: number,
    duration: number,
    options: {
      type?: OscillatorType;
      gain?: number;
      delay?: number;
      slideTo?: number;
      lowpass?: number;
      attack?: number;
    } = {},
  ): void {
    const audio = this.ensure();
    if (!audio) return;
    const { ctx, master } = audio;
    const start = ctx.currentTime + (options.delay ?? 0);
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = options.lowpass ?? 12000;
    osc.type = options.type ?? "sine";
    osc.frequency.setValueAtTime(Math.max(20, frequency), start);
    if (options.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.slideTo), start + duration);
    }
    const peak = options.gain ?? 0.12;
    const attack = options.attack ?? 0.008;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(filter);
    filter.connect(env);
    env.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  private noise(duration: number, options: { gain?: number; delay?: number; lowpass?: number; highpass?: number; q?: number } = {}): void {
    const audio = this.ensure();
    if (!audio) return;
    const { ctx, master } = audio;
    const start = ctx.currentTime + (options.delay ?? 0);
    const length = Math.max(1, Math.ceil(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      channel[index] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = options.lowpass ?? 1800;
    filter.Q.value = options.q ?? 0.8;
    if (options.highpass) {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = options.highpass;
      source.connect(hp);
      hp.connect(filter);
    } else {
      source.connect(filter);
    }
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(options.gain ?? 0.08, start + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    filter.connect(env);
    env.connect(master);
    source.start(start);
    source.stop(start + duration);
  }

  play(name: SfxName): void {
    switch (name) {
      case "boot":
        this.tone(110, 0.7, { type: "sine", gain: 0.1, slideTo: 440, lowpass: 1200 });
        this.tone(220, 0.5, { type: "triangle", gain: 0.06, delay: 0.16, slideTo: 880 });
        this.noise(0.4, { gain: 0.03, lowpass: 2400, delay: 0.1 });
        break;
      case "click":
        this.tone(680, 0.055, { type: "triangle", gain: 0.07, slideTo: 520, lowpass: 6000 });
        break;
      case "hover":
        this.tone(1320, 0.035, { type: "sine", gain: 0.028, lowpass: 8000 });
        break;
      case "navigate":
        this.tone(440, 0.1, { type: "sine", gain: 0.07, slideTo: 660 });
        this.tone(880, 0.08, { type: "sine", gain: 0.03, delay: 0.06, slideTo: 990 });
        break;
      case "success":
        this.tone(523.25, 0.13, { type: "triangle", gain: 0.08 });
        this.tone(659.25, 0.13, { type: "triangle", gain: 0.08, delay: 0.09 });
        this.tone(783.99, 0.28, { type: "triangle", gain: 0.09, delay: 0.18 });
        break;
      case "error":
        this.tone(196, 0.22, { type: "sawtooth", gain: 0.07, slideTo: 110, lowpass: 900 });
        this.tone(146.83, 0.32, { type: "square", gain: 0.04, delay: 0.05, slideTo: 90 });
        break;
      case "alert":
        this.tone(880, 0.09, { type: "square", gain: 0.05 });
        this.tone(880, 0.09, { type: "square", gain: 0.05, delay: 0.14 });
        this.tone(1174.66, 0.2, { type: "square", gain: 0.04, delay: 0.28 });
        break;
      case "coin":
        this.tone(987.77, 0.07, { type: "square", gain: 0.05 });
        this.tone(1318.51, 0.22, { type: "square", gain: 0.05, delay: 0.07 });
        break;
      case "deposit":
        this.tone(392, 0.16, { type: "sine", gain: 0.09, slideTo: 523.25 });
        this.tone(659.25, 0.3, { type: "sine", gain: 0.07, delay: 0.12 });
        break;
      case "withdraw":
        this.tone(523.25, 0.14, { type: "sine", gain: 0.08, slideTo: 392 });
        this.tone(349.23, 0.26, { type: "triangle", gain: 0.06, delay: 0.1 });
        break;
      case "whoosh":
        this.noise(0.5, { gain: 0.06, lowpass: 900, highpass: 220, q: 1.4 });
        this.tone(140, 0.4, { type: "sine", gain: 0.05, slideTo: 60 });
        break;
      case "typing":
        this.tone(1500 + Math.random() * 600, 0.02, { type: "square", gain: 0.014 });
        break;
      case "morph":
        this.tone(300, 0.5, { type: "sine", gain: 0.05, slideTo: 900 });
        this.noise(0.35, { gain: 0.02, lowpass: 3200 });
        break;
      case "glitch":
        for (let index = 0; index < 4; index += 1) {
          this.tone(120 + Math.random() * 800, 0.035, {
            type: "square",
            gain: 0.025,
            delay: index * 0.04,
          });
        }
        break;
      case "complete":
        this.tone(523.25, 0.12, { type: "triangle", gain: 0.07 });
        this.tone(783.99, 0.12, { type: "triangle", gain: 0.07, delay: 0.1 });
        this.tone(1046.5, 0.4, { type: "triangle", gain: 0.08, delay: 0.2 });
        this.tone(1567.98, 0.5, { type: "sine", gain: 0.03, delay: 0.24 });
        break;
      case "toggle":
        this.tone(720, 0.05, { type: "triangle", gain: 0.05, slideTo: 960 });
        break;
      default:
        break;
    }
  }

  playSuccessChime(): void {
    this.tone(523.25, 0.16, { type: "triangle", gain: 0.09 });
    this.tone(659.25, 0.16, { type: "triangle", gain: 0.08, delay: 0.08 });
    this.tone(783.99, 0.18, { type: "triangle", gain: 0.08, delay: 0.16 });
    this.tone(1046.5, 0.55, { type: "sine", gain: 0.07, delay: 0.24 });
    this.noise(0.28, { gain: 0.015, lowpass: 5200, delay: 0.1 });
  }

  startAmbient(): void {
    const audio = this.ensure();
    if (!audio || ambientNodes) return;
    const { ctx, master } = audio;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.0001;
    padGain.gain.exponentialRampToValueAtTime(0.022, ctx.currentTime + 2.4);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    filter.Q.value = 1.2;
    const frequencies = [55, 82.41, 110, 164.81];
    const oscillators = frequencies.map((frequency, index) => {
      const osc = ctx.createOscillator();
      osc.type = index % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = frequency;
      osc.detune.value = (index - 1.5) * 5;
      const gain = ctx.createGain();
      gain.gain.value = 0.5 / (index + 1);
      osc.connect(gain);
      gain.connect(filter);
      osc.start();
      return osc;
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    filter.connect(padGain);
    padGain.connect(master);
    ambientNodes = {
      stop: () => {
        padGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
        window.setTimeout(() => {
          oscillators.forEach((osc) => {
            try {
              osc.stop();
            } catch {
              /* already stopped */
            }
          });
          try {
            lfo.stop();
          } catch {
            /* already stopped */
          }
          padGain.disconnect();
        }, 1600);
        ambientNodes = null;
      },
    };
  }

  stopAmbient(): void {
    ambientNodes?.stop();
    ambientNodes = null;
  }
}

export const sfx = new SfxEngine();

export function configureAudio(enabled: boolean): void {
  audioEnabled = enabled;
  sfx.setEnabled(enabled);
  if (!enabled) sfx.stopAmbient();
}

export type { SfxName };
