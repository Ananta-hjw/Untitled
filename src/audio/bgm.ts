import type { BgmTheme } from './bgmTheme';

/**
 * Web Audio API 기반 지역별 배경음(BGM) 합성 재생기.
 *
 * - 외부 음원 없이 가볍고 부드러운 하프·패드·현악 루프 버퍼를 미리 렌더링해 크로스페이드한다.
 * - 자동재생 잠금이나 AudioContext가 없는 환경(헤드리스 전투 리플레이 테스트 등)에서는 조용히 무시한다.
 * - 탭이 백그라운드로 내려가면 자동으로 음량을 줄이고, 돌아오면 복원한다.
 */
interface ThemeRecipe {
  readonly beatSec: number;
  readonly melody: readonly number[]; // MIDI note (0 = rest)
  readonly bass: readonly number[];   // MIDI note per 2 beats (0 = rest)
  readonly padChord: readonly number[];
  readonly brightness: number;        // 2nd harmonic weight
  readonly decay: number;             // pluck decay rate
  readonly gain: number;
  readonly pulse?: boolean;           // subtle percussive pulse for boss
}

const RECIPES: Record<BgmTheme, ThemeRecipe> = {
  // 따뜻한 여명 아르페지오 (D major)
  title: {
    beatSec: 0.48,
    melody: [62, 66, 69, 74, 73, 69, 66, 0, 59, 62, 66, 71, 69, 66, 64, 0],
    bass: [50, 50, 47, 47, 45, 45, 50, 45],
    padChord: [50, 57, 62],
    brightness: 0.22, decay: 3.4, gain: 0.16,
  },
  // 평화로운 로웬 마을 (G major 목가 선율)
  rowen: {
    beatSec: 0.44,
    melody: [67, 71, 74, 71, 69, 67, 64, 67, 69, 71, 74, 76, 74, 71, 69, 0],
    bass: [55, 55, 52, 52, 48, 50, 55, 50],
    padChord: [55, 59, 62],
    brightness: 0.18, decay: 4.2, gain: 0.14,
  },
  // 맑은 여행 길 (A Dorian / C major)
  field: {
    beatSec: 0.38,
    melody: [64, 67, 72, 71, 69, 67, 64, 0, 62, 67, 69, 71, 67, 64, 62, 0],
    bass: [48, 48, 52, 52, 50, 50, 48, 45],
    padChord: [48, 55, 60],
    brightness: 0.24, decay: 5.0, gain: 0.13,
  },
  // 어두운 긴장 (D minor — 습격·안개·늪)
  danger: {
    beatSec: 0.50,
    melody: [62, 0, 65, 64, 62, 0, 61, 0, 57, 0, 62, 65, 64, 62, 61, 0],
    bass: [38, 38, 41, 41, 45, 45, 38, 40],
    padChord: [38, 45, 50],
    brightness: 0.15, decay: 2.8, gain: 0.14,
  },
  // 4장 설원 오르골/바람 패드 (E minor)
  snow: {
    beatSec: 0.52,
    melody: [76, 0, 71, 74, 76, 79, 78, 0, 71, 0, 74, 72, 71, 67, 66, 0],
    bass: [40, 40, 48, 48, 47, 47, 40, 47],
    padChord: [52, 59, 64],
    brightness: 0.30, decay: 2.6, gain: 0.12,
  },
  // 5장 하얀 샘 성읍·치유원 (F major 성스럽고 고요한 하프)
  'white-spring': {
    beatSec: 0.50,
    melody: [65, 69, 72, 77, 76, 72, 69, 0, 67, 70, 74, 77, 74, 72, 69, 0],
    bass: [41, 41, 46, 46, 48, 48, 41, 48],
    padChord: [53, 60, 65],
    brightness: 0.20, decay: 3.0, gain: 0.14,
  },
  // 보스전 긴장 오스티나토 (C minor)
  boss: {
    beatSec: 0.22,
    melody: [60, 63, 67, 63, 68, 67, 63, 62, 60, 63, 67, 70, 68, 67, 65, 62],
    bass: [36, 36, 44, 44, 43, 43, 36, 43],
    padChord: [36, 43, 48],
    brightness: 0.42, decay: 7.5, gain: 0.15,
    pulse: true,
  },
};

const midiHz = (note: number): number => 440 * 2 ** ((note - 69) / 12);

export class BgmPlayer {
  private ctx?: AudioContext;
  private master?: GainNode;
  private currentSource?: AudioBufferSourceNode;
  private currentGain?: GainNode;
  private currentTheme?: BgmTheme;
  private desiredTheme?: BgmTheme;
  private volume = 0.65;
  private suspended = false;
  private readonly buffers = new Map<BgmTheme, AudioBuffer>();
  private visibilityBound = false;

  setVolume(scale: number): void {
    this.volume = Math.max(0, Math.min(1, scale));
    if (this.master && this.ctx) {
      const target = this.suspended ? 0 : this.volume;
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
    }
    if (this.volume > 0 && this.desiredTheme && this.currentTheme !== this.desiredTheme) {
      this.play(this.desiredTheme);
    }
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        if (this.desiredTheme && this.currentTheme !== this.desiredTheme) this.play(this.desiredTheme);
      }).catch(() => undefined);
    } else if (this.desiredTheme && this.currentTheme !== this.desiredTheme) {
      this.play(this.desiredTheme);
    }
  }

  play(theme: BgmTheme): void {
    this.desiredTheme = theme;
    if (this.volume <= 0) {
      this.stop(0.25);
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
    if (this.currentTheme === theme && this.currentSource) return;

    const now = ctx.currentTime;
    if (this.currentSource && this.currentGain) {
      const oldSource = this.currentSource;
      const oldGain = this.currentGain;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0, now + 0.65);
      try { oldSource.stop(now + 0.7); } catch { /* already stopped */ }
    }

    const buffer = this.renderBuffer(ctx, theme);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(RECIPES[theme].gain, now + 0.75);
    source.connect(gain).connect(this.master!);
    source.start(now);

    this.currentSource = source;
    this.currentGain = gain;
    this.currentTheme = theme;
  }

  stop(fadeSec = 0.4): void {
    if (!this.ctx || !this.currentSource || !this.currentGain) {
      this.currentTheme = undefined;
      return;
    }
    const now = this.ctx.currentTime;
    const oldSource = this.currentSource;
    const oldGain = this.currentGain;
    this.currentSource = undefined;
    this.currentGain = undefined;
    this.currentTheme = undefined;
    oldGain.gain.cancelScheduledValues(now);
    oldGain.gain.setValueAtTime(oldGain.gain.value, now);
    oldGain.gain.linearRampToValueAtTime(0, now + fadeSec);
    try { oldSource.stop(now + fadeSec + 0.05); } catch { /* ignore */ }
  }

  private ensureContext(): AudioContext | undefined {
    if (this.ctx) return this.ctx;
    const Ctor = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return undefined;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.suspended ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      this.bindVisibility();
      return this.ctx;
    } catch {
      return undefined;
    }
  }

  private bindVisibility(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      this.suspended = document.hidden;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.suspended ? 0 : this.volume, this.ctx.currentTime, 0.08);
      }
    });
  }

  private renderBuffer(ctx: AudioContext, theme: BgmTheme): AudioBuffer {
    const cached = this.buffers.get(theme);
    if (cached) return cached;
    const r = RECIPES[theme];
    const sr = ctx.sampleRate;
    const totalSec = r.beatSec * r.melody.length;
    const len = Math.max(1, Math.round(sr * totalSec));
    const buffer = ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);

    // 1. Soft breathing harmonic pad across full loop (seamless integer cycles)
    const padFreqs = r.padChord.map(n => Math.max(1, Math.round(midiHz(n) * totalSec)) / totalSec);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const swell = 0.72 + 0.28 * Math.sin(2 * Math.PI * (t / totalSec));
      let s = 0;
      for (const f of padFreqs) s += Math.sin(2 * Math.PI * f * t);
      data[i] += (s / padFreqs.length) * 0.18 * swell;
    }

    // 2. Bass notes (every 2 beats)
    r.bass.forEach((note, idx) => {
      if (!note) return;
      const freq = midiHz(note);
      const start = Math.round(idx * 2 * r.beatSec * sr);
      const dur = Math.round(r.beatSec * 1.9 * sr);
      for (let j = 0; j < dur; j++) {
        const t = j / sr;
        const env = Math.min(1, t / 0.025) * Math.exp(-t * 2.2) * Math.min(1, (dur - j) / 600);
        const pos = (start + j) % len;
        data[pos] += env * 0.24 * (Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t));
      }
    });

    // 3. Melody plucked voice (warm harp / celesta / ostinato)
    r.melody.forEach((note, idx) => {
      if (!note) return;
      const freq = midiHz(note);
      const start = Math.round(idx * r.beatSec * sr);
      const dur = Math.round(Math.min(1.1, r.beatSec * 2.4) * sr);
      for (let j = 0; j < dur; j++) {
        const t = j / sr;
        const env = Math.min(1, t / 0.01) * Math.exp(-t * r.decay) * Math.min(1, (dur - j) / 500);
        const pos = (start + j) % len;
        const p = 2 * Math.PI * freq * t;
        data[pos] += env * 0.34 * (Math.sin(p) + r.brightness * Math.sin(p * 2) + 0.06 * Math.sin(p * 3));
      }
      if (r.pulse && idx % 2 === 0) {
        const pDur = Math.round(0.08 * sr);
        for (let j = 0; j < pDur; j++) {
          const t = j / sr;
          const env = Math.exp(-t * 36);
          const pos = (start + j) % len;
          data[pos] += env * 0.20 * Math.sin(2 * Math.PI * (95 - t * 400) * t);
        }
      }
    });

    // Soft-clip safety
    for (let i = 0; i < len; i++) data[i] = Math.tanh(data[i] * 0.9);
    this.buffers.set(theme, buffer);
    return buffer;
  }
}

export const bgmPlayer = new BgmPlayer();
