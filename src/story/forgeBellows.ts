import type { QuestState } from './quests.ts';

/**
 * 8장 서브 「두 번째 벼림」의 풀무 밟기 규칙 (화면은 world/ForgeBellowsStage.ts).
 * 누르고 있으면 풀무를 밟아 불이 세지고, 떼면 사그라든다. 불빛이 도란이 부르는 빛깔 안에 있는 동안만 칼이 벼려진다.
 * 도란은 일이 나아갈수록 다른 빛깔을 부른다(FORGE_CALLS). 너무 세면 벼린 것이 조금씩 물러지고, 불이 꺼지면 처음부터다.
 * 시간은 놀이가 받은 걸음(ms)으로 간다. Phaser를 쓰지 않는다(tools/forge-bellows.test.mjs).
 */
export const BELLOWS = {
  /** 처음 불의 세기 (0 꺼짐 ~ 1 하얗게 탐) */
  startHeat: 0.3,
  /** 밟을 때와 뗐을 때 1초에 바라보는 빠르기. 풀무는 묵직해서 곧바로 바뀌지 않는다 */
  rise: 0.52,
  fall: 0.4,
  ease: 3.2,
  /** 빛깔을 맞추고 있어야 하는 시간 (한 번 부를 때마다) */
  callMs: 4200,
  /** 너무 셀 때 1초에 물러지는 ms */
  softenPerSec: 700,
} as const;

/** 도란이 부르는 빛깔: 불이 있어야 할 세기의 넓이와 그때 하는 말 */
export const FORGE_CALLS = [
  { from: 0.42, to: 0.66, says: '붉게! 천천히 올려라.' },
  { from: 0.64, to: 0.86, says: '더! 귤빛이 돌 때까지. 심이 녹는다.' },
  { from: 0.34, to: 0.55, says: '이제 낮춰. 꺼뜨리진 말고.' },
] as const;

const TICK_MS = 10;

export type ForgeEvent = { readonly kind: 'call'; readonly index: number } | { readonly kind: 'out' } | { readonly kind: 'done' };

export class BellowsRun {
  heat: number = BELLOWS.startHeat;
  /** 지금 부른 빛깔의 차례 */
  call = 0;
  /** 이번 빛깔을 맞춘 시간 */
  held = 0;
  /** 불을 꺼뜨린 횟수 */
  outs = 0;
  private speed = 0;
  private rest = 0;

  get done(): boolean { return this.call >= FORGE_CALLS.length; }
  /** 도란이 부른 빛깔. 다 벼렸으면 마지막 것 */
  get wanted(): typeof FORGE_CALLS[number] { return FORGE_CALLS[Math.min(this.call, FORGE_CALLS.length - 1)]!; }
  get inBand(): boolean { return this.heat >= this.wanted.from && this.heat <= this.wanted.to; }
  /** 0~1 */
  get progress(): number { return Math.min(1, (this.call + this.held / BELLOWS.callMs) / FORGE_CALLS.length); }

  step(ms: number, press: boolean): ForgeEvent[] {
    const events: ForgeEvent[] = [];
    this.rest += ms;
    while (this.rest >= TICK_MS && !this.done) {
      this.rest -= TICK_MS;
      const event = this.tick(TICK_MS / 1000, press);
      if (event) events.push(event);
    }
    return events;
  }

  private tick(dt: number, press: boolean): ForgeEvent | undefined {
    const target = press ? BELLOWS.rise : -BELLOWS.fall;
    this.speed += (target - this.speed) * Math.min(1, BELLOWS.ease * dt);
    this.heat = Math.min(1, this.heat + this.speed * dt);
    if (this.heat <= 0) {
      this.heat = BELLOWS.startHeat;
      this.speed = 0;
      this.call = 0;
      this.held = 0;
      this.outs++;
      return { kind: 'out' };
    }
    if (this.inBand) this.held += dt * 1000;
    else if (this.heat > this.wanted.to) this.held = Math.max(0, this.held - BELLOWS.softenPerSec * dt);
    if (this.held < BELLOWS.callMs) return undefined;
    this.held = 0;
    this.call++;
    return this.done ? { kind: 'done' } : { kind: 'call', index: this.call };
  }
}

/** 풀무를 밟을 차례인지 (도란의 평소 대화 뒤에 묻는다) */
export const bellowsReady = (state: QuestState): boolean => {
  const quest = state['second-forging'];
  return quest?.status === 'active' && (quest.step ?? 0) === 0;
};
