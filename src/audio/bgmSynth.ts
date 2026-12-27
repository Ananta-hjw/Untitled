import type { BgmTheme } from './bgmTheme.ts';

// 배경음 합성 (Phaser·Web Audio 없음, tools/bgm-synth.test.mjs).
// 한 곡을 한 번에 만들면 0.1초쯤 화면이 멈춘다. BgmRender는 소리 하나씩을 이어서 채우므로 아무 데서나 끊었다가 다음에 이어 만들 수 있고,
// 얼마씩 끊어 만들든 결과는 같다.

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

export const RECIPES: Record<BgmTheme, ThemeRecipe> = {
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

/** 곡에 더해지는 소리 하나. write는 그 소리의 [from, to) 표본을 더한다. */
interface Voice {
  readonly length: number;
  write(data: Float32Array, from: number, to: number): void;
}

/** 곡 전체에 깔리는 숨 쉬는 화음 (한 바퀴에 딱 맞는 주기라 이음매가 없다) */
function padVoice(r: ThemeRecipe, sr: number, length: number, totalSec: number): Voice {
  const freqs = r.padChord.map(n => Math.max(1, Math.round(midiHz(n) * totalSec)) / totalSec);
  return {
    length,
    write(data, from, to) {
      for (let i = from; i < to; i++) {
        const t = i / sr;
        const swell = 0.72 + 0.28 * Math.sin(2 * Math.PI * (t / totalSec));
        let s = 0;
        for (const f of freqs) s += Math.sin(2 * Math.PI * f * t);
        data[i] += (s / freqs.length) * 0.18 * swell;
      }
    },
  };
}

/** 두 박마다의 낮은 음 */
function bassVoice(r: ThemeRecipe, sr: number, note: number, idx: number): Voice {
  const freq = midiHz(note);
  const start = Math.round(idx * 2 * r.beatSec * sr);
  const length = Math.round(r.beatSec * 1.9 * sr);
  return {
    length,
    write(data, from, to) {
      for (let j = from; j < to; j++) {
        const t = j / sr;
        const env = Math.min(1, t / 0.025) * Math.exp(-t * 2.2) * Math.min(1, (length - j) / 600);
        data[(start + j) % data.length] += env * 0.24 * (Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t));
      }
    },
  };
}

/** 뜯는 가락 (하프·첼레스타) */
function melodyVoice(r: ThemeRecipe, sr: number, note: number, idx: number): Voice {
  const freq = midiHz(note);
  const start = Math.round(idx * r.beatSec * sr);
  const length = Math.round(Math.min(1.1, r.beatSec * 2.4) * sr);
  return {
    length,
    write(data, from, to) {
      for (let j = from; j < to; j++) {
        const t = j / sr;
        const env = Math.min(1, t / 0.01) * Math.exp(-t * r.decay) * Math.min(1, (length - j) / 500);
        const p = 2 * Math.PI * freq * t;
        data[(start + j) % data.length] += env * 0.34 * (Math.sin(p) + r.brightness * Math.sin(p * 2) + 0.06 * Math.sin(p * 3));
      }
    },
  };
}

/** 보스 음악의 짧은 북소리 */
function pulseVoice(r: ThemeRecipe, sr: number, idx: number): Voice {
  const start = Math.round(idx * r.beatSec * sr);
  return {
    length: Math.round(0.08 * sr),
    write(data, from, to) {
      for (let j = from; j < to; j++) {
        const t = j / sr;
        data[(start + j) % data.length] += Math.exp(-t * 36) * 0.20 * Math.sin(2 * Math.PI * (95 - t * 400) * t);
      }
    },
  };
}

/** 다 더한 뒤 찢어지는 소리가 나지 않게 부드럽게 누른다. */
function clipVoice(length: number): Voice {
  return {
    length,
    write(data, from, to) {
      for (let i = from; i < to; i++) data[i] = Math.tanh(data[i] * 0.9);
    },
  };
}

/** 한 곡(되풀이 한 바퀴)을 조금씩 만드는 일 */
export class BgmRender {
  readonly data: Float32Array<ArrayBuffer>;
  private readonly voices: readonly Voice[];
  private voice = 0;
  private at = 0;

  constructor(theme: BgmTheme, sampleRate: number) {
    const r = RECIPES[theme];
    const totalSec = r.beatSec * r.melody.length;
    this.data = new Float32Array(Math.max(1, Math.round(sampleRate * totalSec)));
    const voices = [padVoice(r, sampleRate, this.data.length, totalSec)];
    r.bass.forEach((note, idx) => { if (note) voices.push(bassVoice(r, sampleRate, note, idx)); });
    r.melody.forEach((note, idx) => {
      if (!note) return;
      voices.push(melodyVoice(r, sampleRate, note, idx));
      if (r.pulse && idx % 2 === 0) voices.push(pulseVoice(r, sampleRate, idx));
    });
    voices.push(clipVoice(this.data.length));
    this.voices = voices;
  }

  get done(): boolean { return this.voice >= this.voices.length; }

  /** 표본을 samples개까지 더 만든다. 다 만들었으면 true. */
  step(samples: number): boolean {
    let left = samples;
    while (left > 0 && !this.done) {
      const voice = this.voices[this.voice];
      const to = Math.min(voice.length, this.at + left);
      voice.write(this.data, this.at, to);
      left -= to - this.at;
      this.at = to;
      if (to >= voice.length) { this.voice++; this.at = 0; }
    }
    return this.done;
  }
}
