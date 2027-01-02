import type { BossParryOutcome } from './parry';

/**
 * 보스·몬스터의 범위 기술 종류. hit: 주인공이 범위 안이었는지.
 * 부식(1장 보스): 웅덩이 틱, 장막. 정원지기(3장): 물방울 비, 가짜 물의 물기둥(pillar), 들킴(found: 맞히지 않는다),
 * 회복 시도(heal: 맞히지 않는다, 연출과 물풀 덩굴이), 비 장막(downpour: 맞히지 않는다, 비와 젖은 땅).
 * 브람(4장 오해의 결투): 눕혀 베기(sweep: 막을 수 없다, 회피로 지나거나 물러선다).
 * 서리갈기 곰(4장): 내려찍기(slam: 막을 수 없다, hit는 주인공 기준), 수레를 먹음(feast: 맞히지 않는다, 회복).
 * 떠돌이 추(3장): 공중 중력 낙하(weight-slam: 바닥 범위 공격이라 회피로 빠지며 중력장이 남는다).
 * 서리 박쥐(7장): 급강하(bat-dive: 바닥 범위 공격).
 * 카르가스(10장): 불고리(fire-ring)와 뒤이은 역파동(fire-echo)은 막을 수 없는 바닥 공격, 불타는 가장자리(edge-fire)와 불벽(fire-wall)은
 * 닿아 있는 동안 조금씩 데는 바닥, 벽이 섬(wall-up)·꺾임(bounce)·뿔의 불이 커짐(horn-lit)은 맞히지 않는다(연출).
 * 벽을 내려온 자(15장): 내리꽂기(wall-plunge)는 막을 수 없는 바닥 공격이다.
 * 돌을 껴입는 자(13장): 떨어지는 돌(rock-rain), 내리꽂기(rock-crash), 솟는 돌(stone-spikes)은 막을 수 없는 바닥 공격, 나머지는 돌을 입고 벗은 일의 알림이다(맞히지 않는다).
 */
export type HazardKind = 'pool' | 'veil' | 'pop' | 'rain' | 'pillar' | 'heal' | 'downpour' | 'sweep' | 'slam' | 'feast' | 'weight-slam' | 'bat-dive'
  | 'found' | 'buds' | 'vine' | 'petals' | 'harvest' | 'raise' | 'quake' | 'shatter' | 'watch-light' | 'dimmed' | 'last-stand' | 'crumble'
  | 'pillar-tether' | 'stone-drop'
  | 'fire-ring' | 'fire-echo' | 'edge-fire' | 'fire-wall' | 'wall-up' | 'bounce' | 'horn-lit' | 'fissure' | 'fire-trail' | 'volley'
  | 'rock-rain' | 'rock-crash' | 'stone-spikes' | 'paw-off' | 'back-off' | 'tail-off' | 'mantle-on' | 'mantle-off' | 'grain-shown' | 'plates-on' | 'bloom'
  | 'fire-leap' | 'feint-brake' | 'ember-cut' | 'ember-fed' | 'wall-plunge' | 'mimic-cross';

/** 패링 처리 결과: 보스 연타가 이어지는지, 연타 마지막을 파훼했는지, 일반 경직인지 */
export interface ParryBreakResult {
  outcome: BossParryOutcome;
  step: number;
  total: number;
  /** 돌진을 멈추지 않고 지나가게 했는지 (정예·보스의 돌진, 흘린 돌진) */
  passing?: boolean;
}

/** 사건이 정한 칼 닿음의 결과 (blocked면 피해·밀림이 없다). popup이 있으면 머리 위에 띄운다 */
export interface ContactResult {
  readonly blocked: boolean;
  readonly popup?: string;
  readonly color?: string;
  /** 크게 흔들렸다 (불꽃·소리를 세게) */
  readonly heavy?: boolean;
}

/** 칼이 닿을 때 사건이 정하는 규칙. 결과가 없으면 보통처럼 맞는다 */
export interface BladeImpact { readonly x: number; readonly y: number; readonly time: number }
export type ContactRule = (hero: { x: number; y: number }, piercing: boolean, impact?: BladeImpact) => ContactResult | undefined;
