import type { GuildMemberId } from '../story/guild.ts';

/**
 * 길드 단원이 마지막 이야기(레벨 10)에서 익히는 기술 (순수 모듈).
 * 단원이 저 혼자 쓰지 않고, 토벌에서 시온이 한 일(ArtCue)에 맞춰 나간다. 시온이 잘 싸울수록 단원도 빛난다.
 *  - 세드 「버팀목」: 짝을 지키지 못한 뒤로, 휘청이는 사람 옆에 서기로 했다.
 *  - 리안 「겨눈 한 발」: 똑똑히 보이기 전에는 쏘지 않는다. 시온이 받아 낸 적은 똑똑히 보인다.
 *  - 모아 「터지는 연기」: 늘 숨던 사람이 막이 깨지는 순간 앞으로 나선다.
 *  - 가렌 「한데 모으기」: 양을 몰던 장대로, 헛발 디딘 놈 둘레에 나머지를 그러모은다.
 *  - 타비 「따라 베기」: 기다릴 줄 모르던 사람이 시온의 세 박자에 맞춘다.
 *  - 헤인 「몰아쳐라」: 물러나라는 가락만 치던 고수가 처음으로 나아가라는 가락을 친다.
 */
export type ArtCue = 'low' | 'parry' | 'ward' | 'dodge' | 'finisher' | 'kill';

export interface GuildArtDef {
  readonly name: string;
  readonly cue: ArtCue;
  /** 언제 나가고 무엇을 하는지 (길드원 창과 익힌 순간의 알림) */
  readonly desc: string;
  readonly cooldownMs: number;
  /** 신호부터 나가기까지 */
  readonly delayMs: number;
}

export const GUILD_ARTS: Record<GuildMemberId, GuildArtDef> = {
  sed: { name: '버팀목', cue: 'low', desc: '시온의 체력이 낮아지면 적의 눈을 모두 끌고, 시온이 맞을 일격 하나를 막는다', cooldownMs: 30000, delayMs: 0 },
  lian: { name: '겨눈 한 발', cue: 'parry', desc: '시온이 정밀 패링을 하면 그 적에게 센 화살을 꽂는다', cooldownMs: 6000, delayMs: 120 },
  moa: { name: '터지는 연기', cue: 'ward', desc: '시온을 지키던 막이 깨지면 연기가 터져 둘레의 적을 밀어낸다', cooldownMs: 3000, delayMs: 0 },
  garen: { name: '한데 모으기', cue: 'dodge', desc: '시온이 저스트 회피를 하면 그 적 둘레로 나머지를 그러모은다', cooldownMs: 9000, delayMs: 160 },
  tabi: { name: '따라 베기', cue: 'finisher', desc: '시온의 세 번째 베기에 맞춰 적의 등 뒤에서 한 번 더 벤다', cooldownMs: 5000, delayMs: 320 },
  hein: { name: '몰아쳐라', cue: 'kill', desc: '적이 쓰러지면 북을 쳐 시온과 단원 모두의 기세를 올린다', cooldownMs: 16000, delayMs: 200 },
};

export const ART_RULES = {
  /** 세드: 시온의 체력이 이 비율 밑으로 내려가면 */
  prop: { at: 0.35, range: 460, tauntMs: 4500, wardMs: 7000 },
  shot: { scale: 2.2, travelMs: 180 },
  burst: { range: 270, push: 1000, stunMs: 900 },
  /** 가렌: 그러모은 적은 중심에서 gap만큼 떨어져 선다 */
  gather: { range: 360, gap: 70, stunMs: 700 },
  follow: { range: 280, scale: 1.8, behind: 85 },
} as const;

/** 나갈 차례를 기다리는 기술 하나 */
export interface PendingArt<F> { readonly id: GuildMemberId; readonly at: number; readonly foe?: F }

/** 단원마다의 쉬는 시간과, 신호를 받고 기다리는 기술을 센다 */
export class ArtClock<F> {
  private readonly readyAt = new Map<GuildMemberId, number>();
  private pending: PendingArt<F>[] = [];

  /** 신호 하나: 그 신호를 기다리던, 쉬고 있지 않은 단원의 기술을 건다 */
  cue(cue: ArtCue, now: number, members: readonly GuildMemberId[], foe?: F): void {
    for (const id of members) {
      const art = GUILD_ARTS[id];
      if (art.cue !== cue || now < (this.readyAt.get(id) ?? 0)) continue;
      this.readyAt.set(id, now + art.cooldownMs);
      this.pending.push({ id, at: now + art.delayMs, ...(foe === undefined ? {} : { foe }) });
    }
  }

  /** 지금 나갈 기술들 */
  due(now: number): readonly PendingArt<F>[] {
    if (!this.pending.some(p => now >= p.at)) return [];
    const out = this.pending.filter(p => now >= p.at);
    this.pending = this.pending.filter(p => now < p.at);
    return out;
  }

  /** 쓸 수 없었다(쓰러져 있었거나 벨 적이 없었다): 쉬는 시간을 물리지 않는다 */
  giveBack(id: GuildMemberId): void { this.readyAt.delete(id); }
}
