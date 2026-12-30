import { parryPitchRatio } from '../combat/parry';
import type { StrikeHitKind } from '../combat/hitFeel';
import downwardSlash from '../assets/audio/sword-swing/01-downward-slash.wav?inline';
import risingSlash from '../assets/audio/sword-swing/02-rising-slash.wav?inline';
import forwardThrust from '../assets/audio/sword-swing/03-forward-thrust.wav?inline';
import hit1Sfx from '../assets/audio/combat/hit-1.mp3?inline';
import hit2Sfx from '../assets/audio/combat/hit-2.mp3?inline';
import hit3Sfx from '../assets/audio/combat/hit-3.mp3?inline';
import parry1Sfx from '../assets/audio/combat/parry-1.mp3?inline';
import parry2Sfx from '../assets/audio/combat/parry-2.mp3?inline';
import parry3Sfx from '../assets/audio/combat/parry-3.mp3?inline';

const SWING_FILES = [downwardSlash, risingSlash, forwardThrust];
/**
 * Web Audio API로 재생하는 전투 효과음(외부 음원 우선 + 미등록 항목 합성음 폴백) + 모바일 진동(햅틱).
 *
 * `src/assets/audio/combat/`의 6개 음원을 `?inline`(data URI)으로 번들에 포함해
 * 개발 서버·일반 빌드·단일 HTML(file://)·안드로이드 WebView 모두에서 CORS/fetch 오류 없이 즉시 디코딩·재생한다:
 *  - hit-1, hit-2, hit-3       : 1·2·3타 적 명중
 *  - parry-1, parry-2, parry-3 : 1.8초 이내 연속 정밀 패링 1·2·3회+
 * - 디코딩 시 앞 무음·지연과 뒤 공백을 밀리초 단위로 잘라 타격·패링 프레임에 즉시 맞춘다.
 * - 오디오가 막힌 환경(헤드리스 테스트, 자동재생 잠금)에서는 조용히 무시한다.
 */
interface SfxTrimSpec {
  offsetMs: number;
  durationMs: number;
  fadeInMs: number;
  fadeOutMs: number;
  gain: number;
}

const COMBAT_SFX_TRIM: Record<string, SfxTrimSpec> = {
  // 1·2·3타 명중: 콤보 간격(345 / 300 / 505ms)에 맞춰 앞 지연·뒤 공백 제거
  'hit-1': { offsetMs: 55, durationMs: 300, fadeInMs: 4, fadeOutMs: 50, gain: 0.9 },
  'hit-2': { offsetMs: 115, durationMs: 320, fadeInMs: 4, fadeOutMs: 55, gain: 0.92 },
  'hit-3': { offsetMs: 0, durationMs: 420, fadeInMs: 3, fadeOutMs: 75, gain: 0.95 },
  // 1.8초 이내 연속 정밀 패링 1·2·3회+: 앞 무음 제거(0ms 반응) + 단계별 여운 확장 + 음량 균일화
  'parry-1': { offsetMs: 38, durationMs: 480, fadeInMs: 3, fadeOutMs: 90, gain: 0.9 },
  'parry-2': { offsetMs: 15, durationMs: 580, fadeInMs: 3, fadeOutMs: 110, gain: 0.92 },
  'parry-3': { offsetMs: 38, durationMs: 760, fadeInMs: 3, fadeOutMs: 160, gain: 1.25 },
};

const COMBAT_SFX_URLS: Record<string, string> = {
  'hit-1': hit1Sfx,
  'hit-2': hit2Sfx,
  'hit-3': hit3Sfx,
  'parry-1': parry1Sfx,
  'parry-2': parry2Sfx,
  'parry-3': parry3Sfx,
};

function decodeDataUrl(url: string): ArrayBuffer | undefined {
  const comma = url.indexOf(',');
  if (!url.startsWith('data:') || comma < 0 || !url.slice(0, comma).includes(';base64')) return undefined;
  const bin = atob(url.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

import { getSharedAudioContext } from './sharedContext';

export class CombatAudio {
  private static readonly MAX_VOICES = 28;
  private ctx?: AudioContext;
  private master?: GainNode;
  private echoBright?: GainNode;
  private echoDark?: GainNode;
  private volume = 1;
  private activeVoices = 0;
  private noise?: AudioBuffer;
  private swingBuffers?: AudioBuffer[];
  private swingLoadStarted = false;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Set<string>();

  /** 효과음 전체 음량 (0~1). 0이면 조용히 끄기. */
  setVolume(scale: number): void {
    this.volume = Math.max(0, Math.min(1, scale));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  private output(ctx: AudioContext): AudioNode {
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      // 여러 레이어와 에코가 겹쳐도 1.0 초과 하드 클리핑(소리 깨짐)이 나지 않도록 소프트 리미터를 거친다.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 12;
      limiter.ratio.value = 10;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.14;
      this.master.connect(limiter).connect(ctx.destination);
    }
    return this.master;
  }

  /**
   * 일섬·발도 전용 에코/여운 버스 (마스터 볼륨·리미터 연동, 일반 타격에는 섞이지 않는다).
   * - bright: 일섬 전용 — 고역이 살아 있는 청명하고 날렵한 백금빛 잔향
   * - dark  : 7단 발도 전용 — 낮고 깊은 어두운 공간 잔향
   */
  private echoBus(ctx: AudioContext, style: 'bright' | 'dark' = 'dark'): AudioNode {
    if (style === 'bright') {
      if (!this.echoBright) {
        const input = ctx.createGain();
        input.gain.value = 0.62;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 620;
        input.connect(hp);
        for (const [delaySec, fbGain, lpHz, outGain] of [
          [0.085, 0.24, 4400, 0.28],
          [0.155, 0.18, 3200, 0.18],
        ] as const) {
          const delay = ctx.createDelay(0.5);
          delay.delayTime.value = delaySec;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = lpHz;
          const fb = ctx.createGain();
          fb.gain.value = fbGain;
          const wet = ctx.createGain();
          wet.gain.value = outGain;
          hp.connect(delay).connect(lp);
          lp.connect(fb).connect(delay);
          lp.connect(wet).connect(this.output(ctx));
        }
        this.echoBright = input;
      }
      return this.echoBright;
    }
    if (!this.echoDark) {
      const input = ctx.createGain();
      input.gain.value = 0.65;
      for (const [delaySec, fbGain, lpHz, outGain] of [
        [0.155, 0.36, 1750, 0.34],
        [0.275, 0.30, 1150, 0.24],
      ] as const) {
        const delay = ctx.createDelay(0.5);
        delay.delayTime.value = delaySec;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = lpHz;
        const fb = ctx.createGain();
        fb.gain.value = fbGain;
        const wet = ctx.createGain();
        wet.gain.value = outGain;
        input.connect(delay).connect(lp);
        lp.connect(fb).connect(delay);
        lp.connect(wet).connect(this.output(ctx));
      }
      this.echoDark = input;
    }
    return this.echoDark;
  }

  private connectOut(ctx: AudioContext, node: AudioNode, echoWet = 0, echoStyle: 'bright' | 'dark' = 'dark'): GainNode | undefined {
    node.connect(this.output(ctx));
    if (echoWet > 0) {
      const send = ctx.createGain();
      send.gain.value = echoWet;
      node.connect(send).connect(this.echoBus(ctx, echoStyle));
      return send;
    }
    return undefined;
  }

  private cleanupOnEnd(source: AudioScheduledSourceNode, nodes: readonly (AudioNode | undefined)[]): void {
    this.activeVoices++;
    source.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      for (const n of nodes) {
        if (!n) continue;
        try { n.disconnect(); } catch { /* ignore */ }
      }
    };
  }

  /** A quiet plucked tune that ends as soon as the south gate alarm sounds. */
  startFestivalMusic(): (() => void) | undefined {
    const ctx = this.readyContext();
    if (!ctx) return;
    const beat = .32;
    const melody = [62, 66, 69, 66, 64, 62, 57, 62, 66, 71, 69, 66, 64, 69, 66, 62];
    const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * beat * melody.length), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    melody.forEach((note, i) => {
      const pitch = 440 * 2 ** ((note - 69) / 12);
      const offset = Math.round(i * beat * ctx.sampleRate);
      const end = Math.min(samples.length - offset, Math.round(.44 * ctx.sampleRate));
      for (let j = 0; j < end; j++) {
        const t = j / ctx.sampleRate;
        const envelope = Math.min(1, t / .008) * Math.exp(-t * 11) * Math.min(1, (end - j) / 700);
        const phase = 2 * Math.PI * pitch * t;
        samples[offset + j] += envelope * (.075 * Math.sin(phase) + .024 * Math.sin(phase * 2));
      }
    });
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain).connect(this.output(ctx));
    source.onended = () => {
      try { source.disconnect(); gain.disconnect(); } catch { /* ignore */ }
    };
    source.start();
    return () => {
      const now = ctx.currentTime;
      gain.gain.setTargetAtTime(0, now, .018);
      source.stop(now + .08);
    };
  }

  playRaidAlarm(): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    for (const offset of [0, .27, .58]) {
      const start = ctx.currentTime + offset;
      this.playNoise(ctx, start, .05, 1250, 'bandpass', 1.1, .11);
      this.playTone(ctx, start, 'sine', 319, 315, .55, .24);
      this.playTone(ctx, start, 'sine', 831, 829, .42, .12);
      this.playTone(ctx, start, 'sine', 1297, 1293, .21, .06);
    }
  }

  /** 사용자 입력 시 잠긴 AudioContext를 미리 깨우고 등록된 전투 음원을 미리 디코딩한다. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    this.ensureNoise(ctx);
    this.loadSwingBuffers(ctx);
    this.preloadSamples(ctx);
  }

  /** 막기/패링 자세를 세우는 순간의 짧은 강철 전개음('챡!'). 패링 적중음보다 훨씬 가볍게 울려 전환만 또렷이 알린다. */
  playGuardRaise(fromAttack = false): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const boost = fromAttack ? 1.18 : 1.0;
    // 짧은 검날 마찰음 + 맑은 고역 틱(패링 '채앵'과 겹치거나 혼동되지 않는 45ms 단음)
    this.playNoise(ctx, now, 0.036, fromAttack ? 3400 : 2800, 'bandpass', 2.4, 0.075 * boost);
    this.playTone(ctx, now, 'triangle', fromAttack ? 1680 : 1480, fromAttack ? 2360 : 2040, 0.044, 0.055 * boost);
    this.playTone(ctx, now, 'sine', 260, 140, 0.038, 0.045 * boost);
  }

  /** 정밀 패링(parry-2 단일 강철 음원 통일 + 미세 피치 리듬, 없으면 합성음) 또는 불완전 막기("텅!") + 모바일 진동 */
  playParry(grade: 'perfect' | 'imperfect', chain = 1, heavy = false): void {
    this.vibrate(grade === 'perfect' ? (heavy ? [16, 22, 36] : chain >= 2 ? [14, 22, 26] : 18) : 10);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (grade === 'imperfect') {
      // 둔탁한 불완전 막기: 낮은 노이즈 + 짧은 철/나무 타격음
      this.playNoise(ctx, now, 0.055, 520, 'bandpass', 1.4, 0.22);
      this.playTone(ctx, now, 'triangle', 320, 190, 0.12, 0.18);
      this.playTone(ctx, now, 'sine', 110, 48, 0.13, 0.24);
      return;
    }

    const pitch = parryPitchRatio(chain);
    // 연속 패링 체인에 맞춰 parryPitchRatio(1.0→1.5)를 실제 샘플 피치에 반영해 '챙→쨍→쩡!' 리듬 상승감을 살린다.
    const sampleRate = Math.min(1.42, 0.96 + (pitch - 1) * 0.72 + (heavy ? 0.05 : 0));
    if (this.playSample(ctx, 'parry-2', heavy ? 1.12 : 1.0, sampleRate)) {
      // 전자 배음을 빼고 실제 강철 질감을 살린다: 짧은 고역 어택 클릭 + 미세 저역 탄성(연타 파훼 때만 묵직하게 보강)
      this.playNoise(ctx, now, 0.014, 4600, 'highpass', 1.0, heavy ? 0.16 : 0.11);
      this.playTone(ctx, now, 'sine', heavy ? 132 : 152, heavy ? 38 : 62, heavy ? 0.16 : 0.065, heavy ? 0.26 : 0.11);
      return;
    }
    // 1) 어택: 날카로운 금속 스파크 클릭("딱!")
    this.playNoise(ctx, now, 0.028, 2800 * Math.min(1.3, pitch), 'highpass', 0.9, 0.22);
    // 2) 바디: 묵직한 서브 베이스 펀치("쿵!")
    this.playTone(ctx, now, 'sine', heavy ? 140 : 155, 42, heavy ? 0.17 : 0.125, heavy ? 0.36 : 0.3);
    // 3) 공명: 어긋난 금속 배음이 길게 울리는 검날 잔향("채애앵—!")
    const partials: readonly [number, number, number][] = [
      [1680 * pitch, 0.36, 0.16],
      [2540 * pitch, 0.44, 0.14],
      [3520 * pitch, 0.34, 0.09],
    ];
    for (const [freq, dur, gain] of partials) {
      this.playTone(ctx, now, 'triangle', freq, freq * 0.992, dur, gain);
    }
    if (chain >= 2 || heavy) {
      // 연속 패링 시 밝은 5도/옥타브 화음 잔향 추가
      const chime = 2520 * pitch * (heavy ? 1.33 : 1.25);
      this.playTone(ctx, now + 0.012, 'sine', chime, chime * 0.99, 0.48, heavy ? 0.12 : 0.1);
    }
  }

  /** Quiet ambience for the short recovery and overnight shots. */
  playRestCue(cue: 'room' | 'fire' | 'morning' | 'bell'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      const started = performance.now();
      void ctx.resume().then(() => {
        if (ctx.state === 'running' && performance.now() - started < 450) this.playRestCue(cue);
      }).catch(() => {});
      return;
    }
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (cue === 'bell') {
      for (const [pitch, duration, gain] of [[273, 2.0, 0.10], [518, 1.45, 0.07], [769, 0.95, 0.03]]) {
        this.playTone(ctx, now, 'sine', pitch, pitch * 0.998, duration, gain);
      }
    } else if (cue === 'morning') {
      for (const [offset, start, end] of [[0, 1760, 2490], [0.11, 2490, 1950], [0.35, 2180, 2890], [0.46, 2830, 2120]]) {
        this.playTone(ctx, now + offset, 'sine', start, end, 0.115, 0.027);
      }
    } else {
      this.playNoise(ctx, now, 0.8, cue === 'fire' ? 510 : 360, 'lowpass', 0.62, 0.10);
      if (cue === 'fire') {
        for (const [offset, pitch] of [[0.07, 1550], [0.19, 1900], [0.38, 1120], [0.68, 1850], [0.87, 1250]]) {
          this.playNoise(ctx, now + offset, 0.09, pitch, 'bandpass', 1.1, 0.07);
        }
      }
    }
  }

  /** 적 공격 직전 예고 안광 소리(parry=건조한 강철 섬광, charge=묵직한 위협 긴장음, dodge=어두운 공명 회피 경보) */
  playGlint(kind: 'parry' | 'charge' | 'dodge' | boolean = 'parry'): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const resolved = typeof kind === 'boolean' ? (kind ? 'charge' : 'parry') : kind;
    if (resolved === 'dodge') {
      // 보라 회피 전용: 만화 피치 다운 대신 어두운 진공 흡입 + 깊은 저음 맥동 + 불협화 잔향
      this.playSweptNoise(ctx, now, 0.18, 620, 210, 'bandpass', 1.8, 0.14);
      this.playTone(ctx, now, 'sine', 112, 54, 0.19, 0.16);
      this.playFilteredTone(ctx, now + 0.03, 'triangle', 680, 665, 0.13, 0.045, 1100, 720);
      this.playFilteredTone(ctx, now + 0.03, 'triangle', 962, 945, 0.11, 0.035, 1400, 900);
      return;
    }
    if (resolved === 'charge') {
      // 진홍 차지 패링 예고: 일반 '팅!'과 귀로 즉시 갈리는 묵직한 저역 철 울림('우웅—') + 거친 강철 불티
      this.playNoise(ctx, now, 0.032, 3200, 'highpass', 0.9, 0.15);
      this.playSweptNoise(ctx, now, 0.24, 820, 260, 'bandpass', 1.35, 0.17);
      this.playFilteredTone(ctx, now, 'sawtooth', 182, 158, 0.25, 0.11, 480, 220);
      this.playTone(ctx, now, 'sine', 124, 64, 0.26, 0.2);
      return;
    }
    // 백금·청백 일반 패링 예고: 맑고 짧게 끊어지는 고역 강철 '팅!' (붉은 저음 예고와 확실히 대비)
    this.playNoise(ctx, now, 0.022, 4800, 'highpass', 0.95, 0.12);
    this.playFilteredTone(ctx, now, 'triangle', 3136, 3110, 0.09, 0.068, 5200, 3400);
    this.playFilteredTone(ctx, now + 0.005, 'sine', 4698, 4670, 0.075, 0.044, 6200, 4000);
  }

  /** 적이 치는 순간: 녹음된 실제 휘두르기 음원을 낮고 무겁게 재생(폴백은 필터링된 건조 바람음, 만화 피치 다운 제거) */
  playEnemySwing(heavy = false): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.loadSwingBuffers(ctx);
    const buffer = this.swingBuffers?.[heavy ? 2 : 0];
    if (buffer) {
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      src.buffer = buffer;
      // 적의 공격은 주인공보다 한 옥타브 가까이 낮고 묵직하게 깔아 위협감을 구분한다.
      src.playbackRate.value = heavy ? 0.62 : 0.80;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(heavy ? 1750 : 2800, now);
      gain.gain.value = heavy ? 0.44 : 0.30;
      src.connect(filter).connect(gain).connect(this.output(ctx));
      this.cleanupOnEnd(src, [src, filter, gain]);
      src.start(now);
      if (heavy) {
        this.playNoise(ctx, now, 0.08, 2200, 'bandpass', 1.2, 0.12);
        this.playTone(ctx, now, 'sine', 115, 46, 0.11, 0.16);
      }
      return;
    }
    // 샘플 로딩 전 폴백: 피치 떨어지는 삼각파('휘유웅') 없이 건조한 공기 가름 + 저음 펀치만 사용
    this.playSweptNoise(ctx, now, heavy ? 0.13 : 0.085, heavy ? 1400 : 2800, heavy ? 360 : 880, 'bandpass', heavy ? 1.1 : 1.6, heavy ? 0.22 : 0.14);
    this.playNoise(ctx, now, heavy ? 0.05 : 0.03, 3600, 'highpass', 0.9, heavy ? 0.11 : 0.08);
    if (heavy) this.playTone(ctx, now, 'sine', 125, 48, 0.11, 0.16);
  }

  /** 공명 조각이 구슬에 빨려 들어갔을 때 맑은 수정·풍경 공명음(가득 차면 맑은 화음) */
  playOrbAbsorb(full: boolean): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // '삐용!' 피치 슬라이드 대신 맑고 절제된 수정/종 공명(필터링 감쇠)
    this.playNoise(ctx, now, 0.012, 5400, 'highpass', 1.1, 0.06);
    this.playFilteredTone(ctx, now, 'sine', 1174.66, 1170, 0.22, 0.085, 3600, 1600);
    this.playFilteredTone(ctx, now + 0.008, 'triangle', 1760, 1752, 0.18, 0.04, 4200, 1900);
    if (full) {
      for (const [freq, delay, dur, gain] of [
        [1479.98, 0.035, 0.34, 0.085],
        [1760, 0.075, 0.38, 0.08],
        [2349.32, 0.115, 0.44, 0.065],
      ] as const) {
        this.playFilteredTone(ctx, now + delay, 'sine', freq, freq * 0.996, dur, gain, 4600, 1800);
      }
    }
  }

  /** 콤보 단계·반격·공명·스타일 피치에 따라 달라지는 칼 휘두르기 바람음(Whoosh) */
  playSwing(stage: number, counter = false, resonating = false, pitchRatio = 1): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitch = Math.max(0.92, Math.min(1.22, pitchRatio));
    this.loadSwingBuffers(ctx);
    if (counter) {
      // 일섬(0~6단) 돌파: 발도와 질감이 다른 가볍고 빠른 백금빛 고속 풍압('슈악!') + 청명한 잔향
      const played = this.playSwingSample(ctx, 1, 0.48, Math.min(1.46, 1.36 * pitch), 0.32, 'bright');
      this.playNoise(ctx, now, 0.042, 4800 * pitch, 'highpass', 0.95, 0.18, 0.30, 'bright');
      this.playSweptNoise(ctx, now + 0.004, 0.095, 4600 * pitch, 1600 * pitch, 'bandpass', 1.5, played ? 0.14 : 0.20, 0.32, 'bright');
      this.playTone(ctx, now, 'sine', 220, 88, 0.068, 0.11, 0.14, 'bright');
      return;
    }
    if (this.playSwingSample(ctx, stage, 0.42, Math.min(1.18, 0.96 + (pitch - 1) * 0.75 + (resonating ? 0.04 : 0)))) {
      // 실제 녹음 휘두르기 음원 재생
    } else if (stage >= 2) {
      // 3타 마무리: 강철 마찰음 + 깊은 관통 바람음
      this.playNoise(ctx, now, 0.045, 3600 * pitch, 'highpass', 0.9, 0.14);
      this.playNoise(ctx, now, 0.09, 1300 * pitch, 'bandpass', 1.2, 0.18);
      this.playTone(ctx, now, 'sine', 220, 76, 0.09, 0.14);
    } else if (stage === 1) {
      // 2타 역횡베기: 건조하고 예리한 칼날 스침음
      this.playNoise(ctx, now, 0.036, 3800 * pitch, 'highpass', 0.9, 0.12);
      this.playNoise(ctx, now, 0.06, 1850 * pitch, 'bandpass', 1.6, 0.14);
    } else {
      // 1타 내려 베기: 짧고 날 선 하강 절단음
      this.playNoise(ctx, now, 0.032, 3400 * pitch, 'highpass', 0.9, 0.11);
      this.playNoise(ctx, now, 0.055, 1550 * pitch, 'bandpass', 1.7, 0.13);
    }
    if (resonating) {
      this.playFilteredTone(ctx, now, 'sine', 1480 * pitch, 1465 * pitch, 0.09, 0.04, 3400, 1800);
    }
  }

  /** 대시 공격(Dash Strike): 미끄러지며 칼을 뽑아 가르는 고속 바람음("슈팟!") */
  playDashStrike(): void {
    this.vibrate(10);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.loadSwingBuffers(ctx);
    this.playSwingSample(ctx, 1, 0.44, 1.22);
    this.playSweptNoise(ctx, now, 0.085, 3200, 1100, 'bandpass', 1.5, 0.16);
    this.playTone(ctx, now, 'sine', 260, 105, 0.075, 0.11);
  }

  /** 회피: 옷자락과 발이 땅을 짧게 스치며 미끄러지는 바람음("스윽-") */
  playDodge(): void {
    this.vibrate(6);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playSweptNoise(ctx, now, 0.11, 1650, 520, 'bandpass', 1.5, 0.15);
    this.playNoise(ctx, now, 0.028, 3400, 'highpass', 0.95, 0.07);
    this.playTone(ctx, now, 'sine', 160, 72, 0.065, 0.08);
  }

  /** 저스트 회피 성공: 찰나의 시간 감속 진공감('후웅—') + 예리한 반격 창 개방 울림 */
  playJustDodge(): void {
    this.vibrate([12, 18, 24]);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playSweptNoise(ctx, now, 0.22, 920, 240, 'bandpass', 1.8, 0.18);
    this.playTone(ctx, now, 'sine', 175, 62, 0.24, 0.24);
    this.playFilteredTone(ctx, now + 0.012, 'sine', 1480, 1468, 0.28, 0.075, 3400, 1300);
    this.playFilteredTone(ctx, now + 0.022, 'triangle', 2217, 2200, 0.24, 0.055, 4200, 1600);
  }

  /** 물약·약초 회복: 맑은 유리병 소리 + 가벼운 액체 울림 + 따뜻한 치유 잔광 */
  playPotion(): void {
    this.vibrate(8);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 짧은 유리병 딸깍 + 약초 방울 2회
    this.playFilteredTone(ctx, now, 'triangle', 2650, 2480, 0.032, 0.065, 4200, 2000);
    this.playTone(ctx, now + 0.035, 'sine', 390, 560, 0.048, 0.07);
    this.playTone(ctx, now + 0.095, 'sine', 470, 660, 0.052, 0.065);
    // 따뜻한 회복 반짝임
    for (const [freq, delay, dur, gain] of [
      [880, 0.12, 0.28, 0.07],
      [1318.5, 0.155, 0.32, 0.065],
      [1760, 0.19, 0.34, 0.048],
    ] as const) {
      this.playFilteredTone(ctx, now + delay, 'sine', freq, freq * 1.004, dur, gain, 3600, 1500);
    }
  }

  /** 메뉴·지도·일지·정보창 열기/닫기/선택: 부드러운 나무·양피지 톤의 짧은 UI 피드백 */
  playUi(kind: 'open' | 'close' | 'click' = 'click'): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'open') {
      this.playNoise(ctx, now, 0.03, 1450, 'bandpass', 1.4, 0.065);
      this.playFilteredTone(ctx, now, 'triangle', 520, 660, 0.075, 0.058, 1800, 900);
      return;
    }
    if (kind === 'close') {
      this.playNoise(ctx, now, 0.025, 1150, 'bandpass', 1.4, 0.05);
      this.playFilteredTone(ctx, now, 'triangle', 540, 390, 0.07, 0.048, 1500, 750);
      return;
    }
    this.playFilteredTone(ctx, now, 'triangle', 740, 620, 0.032, 0.045, 2200, 1000);
  }

  /** 퀘스트 수락(양피지 펼침 + 2음) 및 퀘스트 완료(따뜻한 3화음 해결) */
  playQuest(kind: 'accept' | 'complete'): void {
    this.vibrate(kind === 'complete' ? [12, 18, 22] : 8);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'accept') {
      this.playNoise(ctx, now, 0.045, 1600, 'bandpass', 1.2, 0.07);
      this.playFilteredTone(ctx, now + 0.015, 'triangle', 587.33, 585, 0.24, 0.075, 2200, 1000);
      this.playFilteredTone(ctx, now + 0.09, 'sine', 880, 876, 0.32, 0.07, 2600, 1200);
      return;
    }
    for (const [freq, delay, dur, gain] of [
      [587.33, 0, 0.36, 0.08],
      [880, 0.065, 0.42, 0.085],
      [1174.66, 0.135, 0.52, 0.085],
      [1760, 0.19, 0.54, 0.055],
    ] as const) {
      this.playFilteredTone(ctx, now + delay, 'triangle', freq, freq * 1.002, dur, gain, 3200, 1200);
    }
  }

  /** 공명 각성 시전: 기류 방출 + 은은한 실제 검 공명 + 부드러운 필터링 황금 화음 */
  playResonanceActivate(): void {
    this.vibrate([16, 20, 32]);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playSample(ctx, 'parry-3', 0.36, 1.14, 0, 4200);
    this.playSweptNoise(ctx, now, 0.22, 620, 2600, 'bandpass', 1.2, 0.15);
    this.playTone(ctx, now, 'sine', 118, 48, 0.3, 0.28);
    for (const [freq, delay, dur, gain] of [
      [587.33, 0, 0.44, 0.10],
      [880, 0.032, 0.48, 0.10],
      [1174.66, 0.068, 0.54, 0.09],
      [1760, 0.105, 0.52, 0.06],
    ] as const) {
      this.playFilteredTone(ctx, now + delay, 'triangle', freq, freq * 1.003, dur, gain, 2800, 1100);
    }
  }

  /** 검 명중 타격음(1·2·3타·반격 일섬 모두 실제 녹음 음원 우선 + 피치 에스컬레이션 + 모바일 진동) */
  playHit(kind: StrikeHitKind, killed = false, lastKill = false, stage?: number, pitchRatio = 1): void {
    const vib = lastKill ? [20, 24, 34]
      : killed ? [14, 18, 22]
      : kind === 'counter' ? 22
      : kind === 'finisher' ? 18
      : kind === 'crit' ? 14 : 7;
    this.vibrate(vib);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitch = Math.max(0.94, Math.min(1.24, pitchRatio));

    let playedSample = false;
    if (kind === 'counter') {
      // 일섬(0~6단) 적중: 피·둔탁함 없이 깨끗하고 차가운 백금빛 면도날 스침 + 청명한 잔향
      playedSample = this.playSample(ctx, 'hit-3', 0.68, Math.min(1.4, 1.28 * pitch), 0, 0, 0.26, 'bright');
      this.playSample(ctx, 'parry-1', 0.34, Math.min(1.9, 1.82 * pitch), 0.003, 0, 0.36, 'bright');
      this.playNoise(ctx, now, 0.036, 5800 * pitch, 'highpass', 0.95, 0.16, 0.28, 'bright');
      this.playSweptNoise(ctx, now + 0.003, 0.075, 7600 * pitch, 2800 * pitch, 'bandpass', 1.9, 0.14, 0.28, 'bright');
      this.playTone(ctx, now, 'sine', 175, 58, 0.095, 0.15, 0.12, 'bright');
    } else {
      const slot = stage !== undefined
        ? Math.max(1, Math.min(3, Math.floor(stage) + 1))
        : (kind === 'finisher' ? 3 : 1);
      playedSample = this.playSample(ctx, `hit-${slot}`, kind === 'crit' ? 0.95 : 0.85, pitch);
    }

    if (!playedSample) {
      if (kind === 'counter') {
        this.playNoise(ctx, now, 0.05, 1950 * pitch, 'bandpass', 1.3, 0.22);
      } else if (kind === 'finisher') {
        this.playNoise(ctx, now, 0.032, 3600 * pitch, 'highpass', 0.9, 0.22);
        this.playNoise(ctx, now, 0.055, 1350 * pitch, 'bandpass', 1.1, 0.22);
        this.playTone(ctx, now, 'sine', 155, 38, 0.15, 0.31);
      } else if (kind === 'crit') {
        this.playNoise(ctx, now, 0.032, 3900 * pitch, 'highpass', 0.9, 0.24);
        this.playTone(ctx, now, 'sine', 165, 50, 0.115, 0.25);
        this.playFilteredTone(ctx, now, 'triangle', 2180 * pitch, 1980 * pitch, 0.12, 0.075, 4200, 1800);
      } else {
        this.playNoise(ctx, now, 0.024, 3400 * pitch, 'highpass', 0.95, 0.15);
        this.playNoise(ctx, now, 0.032, 1600 * pitch, 'bandpass', 1.5, 0.16);
        this.playTone(ctx, now, 'sine', 142, 54, 0.08, 0.22);
      }
    } else if (kind !== 'counter') {
      // 샘플 타격음 위에도 찰나의 고주파 칼날 마찰을 얇게 얹어 날카로움을 세운다.
      this.playNoise(ctx, now, 0.022, 4100 * pitch, 'highpass', 0.9, kind === 'crit' || kind === 'finisher' ? 0.12 : 0.07);
    }

    if (killed) {
      // 처치 피니시: 건조한 절단 잔향과 묵직한 저음 드롭
      this.playNoise(ctx, now + 0.01, 0.045, 3200 * pitch, 'highpass', 0.9, lastKill ? 0.22 : 0.14);
      this.playTone(ctx, now + 0.012, 'sine', 118, 30, lastKill ? 0.28 : 0.17, lastKill ? 0.34 : 0.24);
      if (lastKill) {
        this.playFilteredTone(ctx, now + 0.02, 'triangle', 1780 * pitch, 1680 * pitch, 0.28, 0.075, 3600, 1400);
      }
    }
  }

  /** 서리 딱정벌레 껍질 등 단단한 갑주에 튕겨 나갈 때의 차가운 "깡!" 소리 (실제 강철 튕김 + 딱딱한 갑각음) */
  playShellBlock(): void {
    this.vibrate(10);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const played = this.playSample(ctx, 'parry-1', 0.62, 1.24, 0, 3800);
    this.playNoise(ctx, now, 0.025, 1100, 'bandpass', 2.2, 0.2);
    this.playTone(ctx, now, 'sine', 175, 78, 0.07, 0.16);
    if (!played) {
      this.playFilteredTone(ctx, now, 'triangle', 2150, 1980, 0.14, 0.1, 3600, 1400);
    }
  }

  /** 보스 연속 패링 파훼·태세 붕괴: 실제 parry-3 강철 파열 + hit-3 파쇄음 + 깊은 저음 붕괴 충격 */
  playChainBreak(): void {
    this.vibrate([16, 22, 36]);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const played = this.playSample(ctx, 'parry-3', 1.05, 0.88, 0, 4800);
    this.playSample(ctx, 'hit-3', 0.72, 1.06, 0.014);
    this.playNoise(ctx, now, 0.05, 2600, 'highpass', 0.9, 0.22);
    this.playTone(ctx, now, 'sine', 148, 30, 0.28, 0.38);
    this.playFilteredTone(ctx, now + 0.01, 'triangle', 740, 728, 0.48, 0.11, 2100, 760);
    this.playFilteredTone(ctx, now + 0.018, 'sine', 1108, 1094, 0.44, 0.08, 2600, 920);
    if (!played) {
      this.playFilteredTone(ctx, now, 'triangle', 1480, 1460, 0.46, 0.13, 3200, 1100);
    }
  }

  /** 차지 패링 모으기 시작(110ms): 검에 기가 모여드는 짧은 저역→중역 상승음 */
  playChargeBuild(): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playSweptNoise(ctx, now, 0.19, 680, 2100, 'bandpass', 2.4, 0.065);
    this.playFilteredTone(ctx, now, 'sine', 260, 520, 0.19, 0.06, 1200, 220);
  }

  /** 차지 패링 충전 완료 알림: 저스트 회피와 구분되는 묵직한 강철 잠금 공명음 */
  playChargeReady(): void {
    this.vibrate(14);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(ctx, now, 0.018, 4600, 'highpass', 1.2, 0.15);
    this.playTone(ctx, now, 'sine', 180, 90, 0.08, 0.14);
    this.playFilteredTone(ctx, now, 'triangle', 988, 982, 0.26, 0.14, 2600, 900);
    this.playFilteredTone(ctx, now + 0.014, 'sine', 1480, 1474, 0.3, 0.11, 3600, 1300);
  }

  /** 패링 직후 발도 반격(Riposte) 전용 날카로운 강철 역베기음 */
  playRiposte(): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(ctx, now, 0.048, 3600, 'bandpass', 1.8, 0.16);
    this.playFilteredTone(ctx, now, 'triangle', 1240, 2180, 0.09, 0.11, 4200, 1000);
    this.playTone(ctx, now, 'sine', 240, 88, 0.08, 0.14);
  }

  /** 차지 패링 버튼을 떼어 전개할 때의 짧은 기류 방출음 */
  playUnboundRelease(): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(ctx, now, 0.06, 1500, 'bandpass', 1.1, 0.14);
    this.playTone(ctx, now, 'sine', 420, 880, 0.09, 0.1);
  }

  /** 차지 패링 파훼 성공(안 A): parry-3 저피치 강철 몸통 + parry-1 어택 더블링 + 깊은 충격파 + 동종 공명 */
  playUnboundCounter(): void {
    this.vibrate([20, 26, 46]);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const playedMain = this.playSample(ctx, 'parry-3', 1.15, 0.78, 0, 5200);
    this.playSample(ctx, 'parry-1', 0.65, 0.92, 0.012);
    this.playNoise(ctx, now, 0.055, 2400, 'highpass', 0.9, 0.22);
    this.playTone(ctx, now, 'sine', 124, 30, 0.34, 0.42);
    this.playFilteredTone(ctx, now + 0.01, 'triangle', 494, 486, 0.58, 0.14, 1400, 520);
    this.playFilteredTone(ctx, now + 0.018, 'sine', 740, 732, 0.52, 0.09, 1800, 680);
    if (!playedMain) {
      // 샘플 로딩 전 폴백: 깊은 금속 화음
      for (const [freq, delay, dur, gain] of [
        [988, 0, 0.55, 0.14],
        [1480, 0.014, 0.6, 0.11],
      ] as const) {
        this.playFilteredTone(ctx, now + delay, 'triangle', freq, freq * 0.988, dur, gain, 2800, 900);
      }
    }
  }

  /** 7단 검붉은 발도 웅크림: 무거운 쇠 걸쇠 클릭('카찰') + 어둡게 숨을 들이마시는 진공 기운 수렴음 */
  playIaidoCharge(): void {
    this.vibrate(12);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 칼집 코이구치 무거운 금속 걸쇠 클릭
    this.playSample(ctx, 'parry-1', 0.22, 1.32, 0, 3600, 0.24, 'dark');
    this.playNoise(ctx, now, 0.018, 4800, 'highpass', 1.1, 0.16, 0.18, 'dark');
    this.playFilteredTone(ctx, now, 'triangle', 2800, 2550, 0.045, 0.08, 4600, 2600, 0.22, 'dark');
    // 낮고 팽팽하게 공기를 빨아들이는 어두운 수렴음
    this.playSweptNoise(ctx, now + 0.014, 0.135, 900, 2200, 'bandpass', 2.0, 0.12);
    this.playTone(ctx, now + 0.01, 'sine', 74, 112, 0.145, 0.18);
  }

  /** 7단 검붉은 발도 돌파: 칼집을 긁으며 뽑히는 마찰음('스르릉—샤악!') + 묵직한 발도 바람 + 적 시간정지 저음 압력 */
  playIaidoThunder(): void {
    this.vibrate(18);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.loadSwingBuffers(ctx);
    // 1) 칼날이 칼집 안쪽을 긁으며 뽑히는 상승 강철 마찰음('스르릉—샤악!')
    this.playSweptNoise(ctx, now, 0.085, 1900, 6800, 'bandpass', 3.2, 0.18, 0.36, 'dark');
    this.playSample(ctx, 'parry-2', 0.26, 1.42, 0.008, 5200, 0.42, 'dark');
    // 2) 일섬보다 훨씬 낮고 무거운 발도 참격 바람
    this.playSwingSample(ctx, 2, 0.62, 0.86, 0.42, 'dark');
    this.playSweptNoise(ctx, now + 0.012, 0.20, 2600, 480, 'bandpass', 1.2, 0.20, 0.42, 'dark');
    // 3) 적이 멈춰 있는 0.28초 동안 귀를 짓누르는 시간 정지 저음 진공 압력
    this.playTone(ctx, now, 'sine', 125, 42, 0.26, 0.28, 0.28, 'dark');
    this.playTone(ctx, now + 0.05, 'sine', 56, 44, 0.24, 0.15);
  }

  /** 일섬(0~6단) 0.165초 지연 절단음: 피 소리 없이 깨끗하게 갈라지는 단칼 + 차가운 은빛 검명('키잉…') */
  playFlashSever(): void {
    this.vibrate(16);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playSample(ctx, 'hit-2', 0.62, 1.42, 0, 0, 0.34, 'bright');
    this.playSample(ctx, 'parry-1', 0.32, 1.92, 0.002, 0, 0.42, 'bright');
    this.playNoise(ctx, now, 0.035, 6200, 'highpass', 0.95, 0.16, 0.34, 'bright');
    this.playSweptNoise(ctx, now + 0.003, 0.10, 7200, 2600, 'bandpass', 1.7, 0.14, 0.36, 'bright');
    this.playTone(ctx, now, 'sine', 165, 56, 0.095, 0.13, 0.14, 'bright');
    // 일섬 전용 시그니처: 피 튀김 대신 맑고 차가운 백금빛 검명('키잉—…')
    this.playFilteredTone(ctx, now + 0.008, 'sine', 2637, 2624, 0.44, 0.058, 5200, 2400, 0.48, 'bright');
    this.playFilteredTone(ctx, now + 0.012, 'triangle', 3951, 3934, 0.34, 0.036, 6400, 2800, 0.44, 'bright');
    this.playFilteredTone(ctx, now + 0.010, 'sine', 1318.5, 1312, 0.36, 0.038, 3200, 1500, 0.38, 'bright');
  }

  /** 7단 검붉은 발도 납도('차각—딱!') → 0.06초 짧은 정적 → 묵직한 살 베임 + 고압 피 분사 + 깊은 어두운 여운 */
  playIaidoSheath(burst: boolean): void {
    this.vibrate(burst ? [14, 24, 42] : 10);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 1) 2단 쇠 걸쇠 납도음('차각—딱!'): 칼집 진입 마찰 + 최종 잠금 클릭
    this.playNoise(ctx, now, 0.012, 5600, 'highpass', 1.2, 0.16, 0.24, 'dark');
    this.playFilteredTone(ctx, now, 'triangle', 3200, 2950, 0.024, 0.06, 5200, 3000, 0.26, 'dark');
    const lock = now + 0.024;
    this.playSample(ctx, 'parry-1', 0.34, 1.88, 0.024, 5800, 0.50, 'dark');
    this.playNoise(ctx, lock, 0.016, 6400, 'highpass', 1.2, 0.22, 0.36, 'dark');
    this.playFilteredTone(ctx, lock, 'triangle', 4100, 3920, 0.055, 0.10, 6200, 3500, 0.46, 'dark');
    if (!burst) return;
    // 2) 잠금 직후 0.062초 짧은 숨 고르기(정적) 뒤에 터지는 깊고 묵직한 살 베임('스악—척! 쿵!')
    const t = lock + 0.062;
    this.playSample(ctx, 'hit-2', 0.78, 0.90, 0.086, 0, 0.40, 'dark');
    this.playSample(ctx, 'hit-1', 0.56, 1.08, 0.106, 0, 0.36, 'dark');
    this.playNoise(ctx, t, 0.045, 5200, 'highpass', 0.9, 0.18, 0.34, 'dark');
    this.playSweptNoise(ctx, t + 0.003, 0.12, 6400, 1750, 'bandpass', 1.6, 0.19, 0.38, 'dark');
    this.playSweptNoise(ctx, t + 0.016, 0.13, 1900, 520, 'bandpass', 1.1, 0.16, 0.34, 'dark');
    this.playTone(ctx, t, 'sine', 108, 34, 0.22, 0.26, 0.26, 'dark');
    // 3) 7단 발도 전용 시그니처: 베인 직후 또렷하게 분리되어 터지는 고압 피 분사('촤아아악—') + 핏방울('후두둑!')
    this.playBloodSplatter(ctx, t + 0.058, 0.90, 0.38);
  }

  /** 절단 직후 고압 분사('촤아아악—') + 바닥에 흩뿌려지는 선명한 젖은 방울('후두둑!') */
  private playBloodSplatter(ctx: AudioContext, start: number, intensity = 1, echoWet = 0): void {
    // 1) 강하게 뿜어져 나오는 액체 분사('촤아아악—') — 클리핑 없는 깔끔한 레벨
    this.playSweptNoise(ctx, start, 0.28, 3000, 760, 'bandpass', 0.8, 0.28 * intensity, echoWet);
    this.playSweptNoise(ctx, start + 0.008, 0.20, 5600, 2200, 'highpass', 0.85, 0.16 * intensity, echoWet * 0.7);
    this.playSweptNoise(ctx, start + 0.016, 0.15, 1450, 480, 'bandpass', 1.3, 0.18 * intensity, echoWet * 0.8);
    // 2) 바닥·공기에 연이어 튀는 젖은 핏방울 스플래터('후두둑-툭툭!') — 동시 보이스 수 상한을 고려해 4쌍으로 정제
    const drops: readonly [number, number, number, number, number][] = [
      [0.048, 0.034, 1950, 340, 0.21],
      [0.105, 0.032, 1380, 290, 0.18],
      [0.175, 0.034, 2320, 370, 0.14],
      [0.255, 0.028, 1520, 275, 0.10],
    ];
    for (const [delay, dur, freq, popHz, gain] of drops) {
      const at = start + delay;
      this.playNoise(ctx, at, dur, freq, 'bandpass', 3.0, gain * intensity, echoWet * 0.6);
      // 젖은 방울이 바닥에 튀는 짧은 수분 팝(상승 피치 22ms)
      this.playTone(ctx, at, 'sine', popHz, popHz * 1.85, 0.022, 0.085 * intensity, echoWet * 0.4);
    }
  }

  /** 눈사태·내려찍기·솟는 땅·파쇄 일격 등 묵직한 지면 충격음 */
  playHeavyImpact(heavy = true): void {
    this.vibrate(heavy ? [18, 20, 28] : 14);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 'sine', heavy ? 120 : 145, 34, heavy ? 0.32 : 0.22, heavy ? 0.34 : 0.26);
    this.playNoise(ctx, now, heavy ? 0.28 : 0.18, heavy ? 320 : 480, 'lowpass', 0.8, heavy ? 0.26 : 0.18);
    this.playNoise(ctx, now + 0.02, heavy ? 0.14 : 0.09, 1100, 'bandpass', 1.2, heavy ? 0.12 : 0.09);
  }

  /** 서리 창·얼음 균열·서리 수레 붕괴의 차가운 파열음(전자음 슬라이드 대신 날카로운 결정 파쇄음) */
  playFrostCrack(): void {
    this.vibrate(14);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(ctx, now, 0.032, 4600, 'highpass', 0.9, 0.24);
    this.playNoise(ctx, now + 0.022, 0.055, 2900, 'bandpass', 1.6, 0.18);
    this.playFilteredTone(ctx, now, 'triangle', 3680, 3520, 0.065, 0.08, 5200, 3200);
    this.playFilteredTone(ctx, now + 0.018, 'sine', 5120, 4980, 0.055, 0.055, 6200, 4000);
    this.playTone(ctx, now, 'sine', 155, 52, 0.13, 0.18);
  }

  /** 물채찍이 몸에 닿으면 짧은 파열음 뒤 낮게 흩어지는 물보라. */
  playWaterWhipImpact(): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(ctx, now, 0.042, 2900, 'highpass', 0.82, 0.15);
    this.playSweptNoise(ctx, now + 0.012, 0.155, 1450, 460, 'bandpass', 1.35, 0.20);
  }

  /** 서리갈기 곰 포효 등 대형 짐승의 울부짖음(로우패스 필터링된 저음 울림 + 거친 숨결 노이즈) */
  playRoar(): void {
    this.vibrate([22, 24, 34]);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playFilteredTone(ctx, now, 'sawtooth', 128, 58, 0.56, 0.22, 420, 150);
    this.playFilteredTone(ctx, now + 0.015, 'sawtooth', 192, 84, 0.48, 0.14, 540, 190);
    this.playTone(ctx, now, 'sine', 86, 36, 0.52, 0.26);
    this.playSweptNoise(ctx, now, 0.54, 720, 240, 'bandpass', 1.3, 0.26);
    this.playNoise(ctx, now + 0.04, 0.36, 260, 'lowpass', 0.8, 0.22);
  }

  /**
   * 시온이 막지 못하고 정통으로 맞았을 때의 2단 피격음.
   * heavy=true(큰 피해·보스 강타)일 때는 묵직한 저음 타격과 갑주·옷이 찢어지는 고역 파열음·2단 진동을 더한다.
   */
  playHeroHurt(heavy = false): void {
    this.vibrate(heavy ? [26, 20, 42] : 18);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (heavy) {
      this.playNoise(ctx, now, 0.16, 360, 'lowpass', 0.85, 0.32);
      this.playNoise(ctx, now, 0.065, 3100, 'highpass', 0.95, 0.24);
      this.playTone(ctx, now, 'sine', 112, 30, 0.25, 0.4);
      this.playFilteredTone(ctx, now + 0.008, 'sawtooth', 148, 46, 0.18, 0.16, 460, 140);
      return;
    }
    this.playNoise(ctx, now, 0.085, 400, 'lowpass', 0.9, 0.26);
    this.playNoise(ctx, now, 0.045, 2200, 'bandpass', 1.2, 0.19);
    this.playTone(ctx, now, 'sine', 138, 42, 0.15, 0.3);
  }

  /**
   * 장비 강화·승급·외형 진화 단조 효과음 + 진동.
   * - 일반 강화/승급(evolved=false): 대장간 모루 금속 타격음 + 짧은 상승 화음
   * - 외형 해금(evolved=true): 묵직한 모루 단조음 뒤 단계(1·3·5)에 따라 화려해지는 맑은 아르페지오 팡파르
   */
  playForgeUpgrade(evolved = false, stage = 1): void {
    this.vibrate(evolved ? (stage >= 3 ? [20, 26, 36] : [16, 24, 28]) : 14);
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 대장간 모루 타격(금속 울림 + 불꽃 노이즈)
    this.playNoise(ctx, now, evolved ? 0.09 : 0.055, 3200, 'highpass', 1.1, evolved ? 0.18 : 0.12);
    this.playTone(ctx, now, 'triangle', evolved ? 1320 : 1180, evolved ? 940 : 880, evolved ? 0.24 : 0.15, evolved ? 0.16 : 0.12);
    this.playTone(ctx, now, 'sine', evolved ? 2640 : 2360, evolved ? 1960 : 1820, evolved ? 0.26 : 0.14, evolved ? 0.09 : 0.07);
    this.playTone(ctx, now, 'sine', evolved ? 158 : 185, 58, evolved ? 0.18 : 0.11, evolved ? 0.24 : 0.14);
    if (!evolved) {
      this.playTone(ctx, now + 0.06, 'triangle', 523.25, 659.25, 0.16, 0.11);
      return;
    }
    // 외형 진화 해금: 단계(1·3·5)가 높을수록 배음과 아르페지오가 풍성해진다.
    const notes = stage >= 5
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
      : stage >= 3
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + 0.08 + idx * 0.068;
      const last = idx === notes.length - 1;
      this.playTone(ctx, t, 'triangle', freq, freq * 1.004, last ? 0.42 : 0.22, last ? 0.15 : 0.11);
      this.playTone(ctx, t, 'sine', freq * 2, freq * 2.003, last ? 0.36 : 0.16, last ? 0.08 : 0.05);
    });
  }

  private preloadSamples(ctx: AudioContext): void {
    for (const key of Object.keys(COMBAT_SFX_URLS)) {
      this.loadSample(ctx, key);
    }
  }

  private loadSample(ctx: AudioContext, key: string): void {
    const url = COMBAT_SFX_URLS[key];
    if (!url || this.buffers.has(key) || this.loading.has(key)) return;
    this.loading.add(key);
    const inline = decodeDataUrl(url);
    const bytesPromise = inline
      ? Promise.resolve(inline)
      : fetch(url).then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))));
    void bytesPromise
      .then((raw) => ctx.decodeAudioData(raw))
      .then((buf) => {
        const spec = COMBAT_SFX_TRIM[key];
        this.buffers.set(key, spec ? this.trimBuffer(ctx, buf, spec) : buf);
      })
      .catch(() => {})
      .finally(() => {
        this.loading.delete(key);
      });
  }

  private trimBuffer(ctx: AudioContext, raw: AudioBuffer, spec: SfxTrimSpec): AudioBuffer {
    const sr = raw.sampleRate;
    const start = Math.min(Math.max(0, raw.length - 1), Math.max(0, Math.round((spec.offsetMs / 1000) * sr)));
    const length = Math.max(1, Math.min(raw.length - start, Math.round((spec.durationMs / 1000) * sr)));
    const out = ctx.createBuffer(raw.numberOfChannels, length, sr);
    const fadeIn = Math.min(length, Math.round((spec.fadeInMs / 1000) * sr));
    const fadeOut = Math.min(length, Math.round((spec.fadeOutMs / 1000) * sr));
    for (let ch = 0; ch < raw.numberOfChannels; ch++) {
      const src = raw.getChannelData(ch);
      const dst = out.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        let sample = src[start + i];
        if (fadeIn > 0 && i < fadeIn) sample *= i / fadeIn;
        if (fadeOut > 0 && i >= length - fadeOut) {
          const t = (length - i) / fadeOut;
          sample *= t * Math.sqrt(t);
        }
        dst[i] = sample;
      }
    }
    return out;
  }

  private playSwingSample(
    ctx: AudioContext,
    stage: number,
    gainValue = 0.42,
    playbackRate = 1,
    echoWet = 0,
    echoStyle: 'bright' | 'dark' = 'dark',
  ): boolean {
    const buffer = this.swingBuffers?.[stage];
    if (!buffer) return false;
    const swing = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    swing.buffer = buffer;
    swing.playbackRate.value = playbackRate;
    swing.connect(gain);
    const send = this.connectOut(ctx, gain, echoWet, echoStyle);
    this.cleanupOnEnd(swing, [swing, gain, send]);
    swing.start(ctx.currentTime);
    return true;
  }

  private playSample(
    ctx: AudioContext,
    key: string,
    gainValue = 0.85,
    playbackRate = 1,
    delaySec = 0,
    lowpassHz = 0,
    echoWet = 0,
    echoStyle: 'bright' | 'dark' = 'dark',
  ): boolean {
    const buf = this.buffers.get(key);
    if (!buf) {
      if (key in COMBAT_SFX_URLS) this.loadSample(ctx, key);
      return false;
    }
    const spec = COMBAT_SFX_TRIM[key];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;
    const gain = ctx.createGain();
    gain.gain.value = gainValue * (spec?.gain ?? 1);
    let filter: BiquadFilterNode | undefined;
    if (lowpassHz > 0) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpassHz;
      src.connect(filter).connect(gain);
    } else {
      src.connect(gain);
    }
    const send = this.connectOut(ctx, gain, echoWet, echoStyle);
    this.cleanupOnEnd(src, [src, filter, gain, send]);
    src.start(ctx.currentTime + delaySec);
    return true;
  }

  private vibrate(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // 진동을 지원하지 않는 기기는 무시한다.
    }
  }

  /** 잠긴(suspended) 상태나 음소거(volume=0) 상태에서는 노드를 만들지 않도록 실행 중인 컨텍스트만 반환한다. */
  private readyContext(): AudioContext | undefined {
    if (this.volume <= 0) return undefined;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return undefined;
    return ctx;
  }

  private ensureContext(): AudioContext | undefined {
    if (typeof window === 'undefined') return undefined;
    if (!this.ctx) {
      const ctx = getSharedAudioContext();
      if (!ctx) return undefined;
      this.ctx = ctx;
      this.preloadSamples(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private loadSwingBuffers(ctx: AudioContext): void {
    if (this.swingLoadStarted || this.swingBuffers) return;
    this.swingLoadStarted = true;
    void Promise.all(SWING_FILES.map(async (url) => {
      const inline = decodeDataUrl(url);
      let raw: ArrayBuffer;
      if (inline) {
        raw = inline;
      } else {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        raw = await res.arrayBuffer();
      }
      return ctx.decodeAudioData(raw);
    })).then((buffers) => {
      this.swingBuffers = buffers;
    }).catch(() => {
      // 음원을 디코딩할 수 없는 환경에서는 합성 바람음을 사용하고, 이후 다시 시도할 수 있게 풀어 둔다.
      this.swingLoadStarted = false;
    });
  }

  private ensureNoise(ctx: AudioContext): AudioBuffer {
    if (this.noise && this.noise.sampleRate === ctx.sampleRate) return this.noise;
    // 긴 포효·충격음에서도 기계적 루프 떨림이 생기지 않도록 1.5초짜리 백색소음 버퍼를 만든다.
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
    return buffer;
  }

  private playFilteredTone(
    ctx: AudioContext,
    start: number,
    type: OscillatorType,
    freq0: number,
    freq1: number,
    duration: number,
    peakGain: number,
    cutoff0: number,
    cutoff1: number,
    echoWet = 0,
    echoStyle: 'bright' | 'dark' = 'dark',
  ): void {
    if (this.activeVoices >= CombatAudio.MAX_VOICES) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq0), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), start + duration);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.max(40, cutoff0), start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, cutoff1), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(filter).connect(gain);
    const send = this.connectOut(ctx, gain, echoWet, echoStyle);
    this.cleanupOnEnd(osc, [osc, filter, gain, send]);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private playSweptNoise(
    ctx: AudioContext,
    start: number,
    duration: number,
    freq0: number,
    freq1: number,
    filterType: BiquadFilterType,
    q: number,
    peakGain: number,
    echoWet = 0,
    echoStyle: 'bright' | 'dark' = 'dark',
  ): void {
    if (this.activeVoices >= CombatAudio.MAX_VOICES) return;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoise(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freq0), start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), start + duration);
    filter.Q.setValueAtTime(q, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter).connect(gain);
    const send = this.connectOut(ctx, gain, echoWet, echoStyle);
    this.cleanupOnEnd(src, [src, filter, gain, send]);
    src.start(start);
    src.stop(start + duration + 0.02);
  }

  private playTone(
    ctx: AudioContext,
    start: number,
    type: OscillatorType,
    freq0: number,
    freq1: number,
    duration: number,
    peakGain: number,
    echoWet = 0,
    echoStyle: 'bright' | 'dark' = 'dark',
  ): void {
    if (this.activeVoices >= CombatAudio.MAX_VOICES) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq0), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    const send = this.connectOut(ctx, gain, echoWet, echoStyle);
    this.cleanupOnEnd(osc, [osc, gain, send]);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private playNoise(
    ctx: AudioContext,
    start: number,
    duration: number,
    frequency: number,
    filterType: BiquadFilterType,
    q: number,
    peakGain: number,
    echoWet = 0,
    echoStyle: 'bright' | 'dark' = 'dark',
  ): void {
    if (this.activeVoices >= CombatAudio.MAX_VOICES) return;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoise(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, start);
    filter.Q.setValueAtTime(q, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter).connect(gain);
    const send = this.connectOut(ctx, gain, echoWet, echoStyle);
    this.cleanupOnEnd(src, [src, filter, gain, send]);
    src.start(start);
    src.stop(start + duration + 0.02);
  }
}
