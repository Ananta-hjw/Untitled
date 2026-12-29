/**
 * 「덧문이 열리는 동안」 (14장 메인 2 「해받이 마을」의 싸움, docs/story-part3.md 제14장).
 * 이리스가 등불의 덧문을 여닫아 벽 밑의 순찰조에게 「마물 · 벽 밑 · 문 닫아라」를 보낸다. 시온은 불빛을 보고 내려오는 벽타기에게서 등불을 지킨다.
 *
 *  - 열린 동안: 벽타기가 눈을 뜨고 등불로 달려든다. 곁에 선 시온이 있으면 시온을 친다.
 *  - 닫힌 동안: 불빛에 멀었던 눈이 어두워져 제자리에서 더듬는다. 칠 때다.
 *  - 벽타기가 등불 곁에서 `clawMs` 동안 긁으면 등불이 흔들려 보내던 낱말을 처음부터 다시 보낸다. `maxTouches`번 흔들리거나 시온이 무릎을 꿇으면 잃는 것 없이 보내던 낱말부터 다시 한다.
 *
 * 시계는 게임 시계(ms). Phaser를 쓰지 않아 tools/shutter-watch.test.mjs가 직접 검사한다. 잇는 것은 encounters/ShutterWatch.ts, 그림은 stages/sunlitVillage.ts.
 */
import { lightWord, type Beat, type LightWordId } from '../story/lightWords.ts';

export const SHUTTER = {
  level: 31,
  words: ['monster', 'wall-foot', 'shut-gate'] as const satisfies readonly LightWordId[],
  startMs: 1800,
  /** 덧문을 여는 시간 */
  openMs: { s: 1700, l: 3600 } satisfies Record<Beat, number>,
  /** 낱말 안에서 닫아 두는 시간, 낱말 사이에 닫아 두는 시간, 등불이 흔들린 뒤 다시 잡는 시간 */
  gapMs: 2300,
  wordGapMs: 3000,
  shakenMs: 3400,
  maxTouches: 4,
  /** 등불 곁에 붙어 이만큼 긁어야 등불이 흔들린다. 그 전에 쓰러뜨리거나 밀어내면 처음부터 다시 긁는다 */
  clawMs: 1500,
  /** 낱말마다 벽에 붙어 있는 수 (덧문이 열릴 때 모자란 만큼 내려온다) */
  climbers: [2, 2, 3],
  /** 등불을 긁는 거리 (바닥 타원) */
  lamp: { rx: 112, ry: 52 },
  /** 시온이 이만큼 가까우면 등불 대신 시온을 친다 */
  heroPull: 150,
} as const;

export const nearLamp = (dx: number, dy: number): boolean => (dx / SHUTTER.lamp.rx) ** 2 + (dy / SHUTTER.lamp.ry) ** 2 <= 1;

export interface ClimberSight { readonly id: string; readonly atLamp: boolean }
export type ShutterEvent =
  | { readonly kind: 'open'; readonly word: number; readonly beat: Beat; readonly ms: number }
  | { readonly kind: 'close'; readonly ms: number }
  | { readonly kind: 'climb'; readonly count: number }
  | { readonly kind: 'touched'; readonly id: string; readonly touches: number }
  | { readonly kind: 'word'; readonly word: number }
  | { readonly kind: 'failed' } | { readonly kind: 'done' };

const BEATS = SHUTTER.words.map(id => lightWord(id).beats);
const TOTAL = BEATS.reduce((sum, beats) => sum + beats.length, 0);

export class ShutterWatchRun {
  /** 보내는 중인 낱말과 그 낱말에서 보낸 불빛의 수 */
  word: number;
  sent = 0;
  touches = 0;
  open = false;
  over = false;
  /** 등불을 긁기 시작한 때 */
  private readonly clawing = new Map<string, number>();
  private turnAt: number;

  /** `word`: 다시 할 때 보내던 낱말부터 잇는다 */
  constructor(now: number, word = 0) { this.word = word; this.turnAt = now + SHUTTER.startMs; }

  /** 다 보낸 만큼 (0~1) */
  get progress(): number {
    return (BEATS.slice(0, this.word).reduce((sum, beats) => sum + beats.length, 0) + this.sent) / TOTAL;
  }
  /** 막대에 표시할 낱말의 끝 */
  static readonly marks: readonly number[] = [BEATS[0]!.length / TOTAL, (BEATS[0]!.length + BEATS[1]!.length) / TOTAL];
  /** 등불이 흔들리기까지 얼마나 긁혔는지 (0~1) */
  danger(now: number): number {
    return Math.min(1, Math.max(0, ...[...this.clawing.values()].map(since => (now - since) / SHUTTER.clawMs)));
  }
  /** 덧문이 다음에 움직일 때까지 남은 시간 */
  left(now: number): number { return Math.max(0, this.turnAt - now); }

  step(now: number, climbers: readonly ClimberSight[]): ShutterEvent[] {
    if (this.over) return [];
    const events: ShutterEvent[] = [];
    if (this.open) {
      for (const id of this.clawing.keys()) if (!climbers.some(c => c.id === id && c.atLamp)) this.clawing.delete(id);
      for (const c of climbers) if (c.atLamp && !this.clawing.has(c.id)) this.clawing.set(c.id, now);
      const at = climbers.find(c => now - (this.clawing.get(c.id) ?? now) >= SHUTTER.clawMs);
      if (at) {
        this.touches++;
        this.sent = 0;
        this.shut(now, SHUTTER.shakenMs);
        events.push({ kind: 'touched', id: at.id, touches: this.touches });
        if (this.touches >= SHUTTER.maxTouches) { this.over = true; events.push({ kind: 'failed' }); }
        else events.push({ kind: 'close', ms: SHUTTER.shakenMs });
        return events;
      }
    }
    if (now < this.turnAt) return events;
    if (!this.open) {
      const beat = BEATS[this.word]![this.sent]!, ms = SHUTTER.openMs[beat];
      this.open = true;
      this.turnAt = now + ms;
      const missing = SHUTTER.climbers[this.word]! - climbers.length;
      if (missing > 0) events.push({ kind: 'climb', count: missing });
      events.push({ kind: 'open', word: this.word, beat, ms });
      return events;
    }
    this.sent++;
    if (this.sent < BEATS[this.word]!.length) {
      this.shut(now, SHUTTER.gapMs);
      events.push({ kind: 'close', ms: SHUTTER.gapMs });
      return events;
    }
    events.push({ kind: 'word', word: this.word });
    this.word++;
    this.sent = 0;
    this.shut(now, SHUTTER.wordGapMs);
    if (this.word >= BEATS.length) { this.over = true; events.push({ kind: 'done' }); }
    else events.push({ kind: 'close', ms: SHUTTER.wordGapMs });
    return events;
  }

  private shut(now: number, ms: number): void { this.open = false; this.turnAt = now + ms; this.clawing.clear(); }
}
