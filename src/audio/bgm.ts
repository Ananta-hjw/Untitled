import { BgmRender, RECIPES } from './bgmSynth.ts';
import type { BgmTheme } from './bgmTheme.ts';
import { getSharedAudioContext } from './sharedContext.ts';

/** 곡을 만드는 일을 아주 짧게(1.5ms) 끊어 전투 프레임(16.6ms)을 밀어내지 않게 한다. */
const SLICE_MS = 1.5;
const SLICE_GAP_MS = 24;
/** 시간을 다시 재기 전에 만드는 표본 수 */
const SLICE_SAMPLES = 512;

function scheduleIdle(work: () => void): void {
  const ric = (globalThis as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(work, { timeout: 60 });
  else setTimeout(work, SLICE_GAP_MS);
}

/**
 * Web Audio API 기반 지역별 배경음(BGM) 합성 재생기.
 *
 * - 외부 음원 없이 가볍고 부드러운 하프·패드·현악 루프 버퍼를 만들어 크로스페이드한다.
 * - 곡은 화면이 멈칫하지 않게 조금씩 끊어 만든다(bgmSynth.ts). 아직 덜 된 곡을 켜면 앞 곡이 이어지다가 다 되는 대로 바뀐다.
 * - 자동재생 잠금이나 AudioContext가 없는 환경(헤드리스 전투 리플레이 테스트 등)에서는 조용히 무시한다.
 * - 탭이 백그라운드로 내려가면 자동으로 음량을 줄이고, 돌아오면 복원한다.
 */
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
  /** 만들고 있는 곡들. 앞에 있는 것부터 만든다. */
  private readonly renders = new Map<BgmTheme, BgmRender>();
  /** 다 만들어지면 켤 곡 */
  private waiting?: BgmTheme;
  private renderScheduled = false;
  private visibilityBound = false;
  /** 잠시 뒤에 이어서 하기 (테스트가 바꿔 넣는다) */
  private readonly later: (work: () => void) => void;

  constructor(later: (work: () => void) => void = scheduleIdle) {
    this.later = later;
  }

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
    if (this.waiting === theme && this.renders.has(theme)) return;
    this.waiting = undefined;
    const buffer = this.buffers.get(theme);
    if (buffer) this.start(ctx, theme, buffer);
    else {
      this.waiting = theme;
      this.render(ctx, theme);
    }
  }

  /** 곧 쓸 곡을 미리 만들어 둔다 (예: 보스전 곡). 소리를 껐으면 만들지 않는다. */
  prepare(theme: BgmTheme): void {
    if (this.volume <= 0 || this.buffers.has(theme)) return;
    const ctx = this.ensureContext();
    if (ctx) this.render(ctx, theme);
  }

  private start(ctx: AudioContext, theme: BgmTheme, buffer: AudioBuffer): void {
    const now = ctx.currentTime;
    if (this.currentSource && this.currentGain) {
      const oldSource = this.currentSource;
      const oldGain = this.currentGain;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0, now + 0.65);
      oldSource.onended = () => {
        try { oldSource.disconnect(); oldGain.disconnect(); } catch { /* ignore */ }
      };
      try { oldSource.stop(now + 0.7); } catch { /* already stopped */ }
    }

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
    this.waiting = undefined;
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
    oldSource.onended = () => {
      try { oldSource.disconnect(); oldGain.disconnect(); } catch { /* ignore */ }
    };
    try { oldSource.stop(now + fadeSec + 0.05); } catch { /* ignore */ }
  }

  private ensureContext(): AudioContext | undefined {
    if (this.ctx) return this.ctx;
    const ctx = getSharedAudioContext();
    if (!ctx) return undefined;
    try {
      this.ctx = ctx;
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

  private render(ctx: AudioContext, theme: BgmTheme): void {
    if (!this.renders.has(theme)) this.renders.set(theme, new BgmRender(theme, ctx.sampleRate));
    if (this.renderScheduled) return;
    this.renderScheduled = true;
    this.later(() => this.renderSlice(ctx));
  }

  /** 한 조각을 만든다. 지금 기다리는 곡이 있으면 그것부터, 없으면 먼저 부탁한 것부터. */
  private renderSlice(ctx: AudioContext): void {
    this.renderScheduled = false;
    const theme = this.waiting ?? this.renders.keys().next().value;
    const render = theme && this.renders.get(theme);
    if (!theme || !render) return;
    const until = performance.now() + SLICE_MS;
    while (!render.step(SLICE_SAMPLES) && performance.now() < until);
    if (render.done) {
      const buffer = ctx.createBuffer(1, render.data.length, ctx.sampleRate);
      buffer.copyToChannel(render.data, 0);
      this.buffers.set(theme, buffer);
      this.renders.delete(theme);
      if (this.waiting === theme) this.play(theme);
    }
    const next = this.renders.keys().next().value;
    if (next) this.render(ctx, next);
  }
}

export const bgmPlayer = new BgmPlayer();
