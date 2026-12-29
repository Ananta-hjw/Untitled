import type { MonsterKind } from './monsterTypes.ts';

/**
 * 연타를 쓰는 적의 연타 묶음 (게임 시계 ms). 등급과 상관없이 COMBO_PATTERNS에 있는 종류만 쓴다.
 * 한 묶음은 타마다의 예비 동작 길이이고, 첫 타가 끝나면 gapMs 쉬고 곧장 다음 타를 준비한다.
 * 예비 동작 중에는 옆자리로 다가선다(방향은 enemyTracking.ts의 지연 추적이 고치고, 안광 무렵 굳힌다).
 * 묶음 가운데 유독 긴 예비 동작은 늦게 들어오는 한 타(지연 타)다.
 * 묶음 전체가 한 기술이다: 연타 중에는 다른 기술을 쓰지 않는다(CLAUDE.md).
 * Phaser를 쓰지 않아 tools/enemy-combo.test.mjs가 직접 검사한다.
 */
export const ENEMY_COMBO = {
  /** 한 타가 끝난 뒤 다음 타의 예비 동작까지 */
  gapMs: 120,
  /** 연타 중 패링당했을 때 다음 타까지 (튕겨 나갔다가 바로 다시 친다) */
  parryGapMs: 260,
  /** 연타의 마지막 타까지 모두 정밀 패링하면 이만큼 크게 경직한다 */
  breakStunMs: 1800,
  /** 둘째 타부터의 공격력 배율 */
  followDamageScale: 0.75,
  /** 예비 동작 중 다가서는 빠르기 (이동 속도 배율) */
  trackSpeedScale: 1.1,
} as const;

export type ComboPattern = readonly number[];

/** 몬스터별 연타 묶음. 없는 몬스터는 예전처럼 한 번 치고 숨을 고른다. */
export const COMBO_PATTERNS: Partial<Record<MonsterKind, readonly ComboPattern[]>> = {
  // 낮게 달려들어 두세 번 할퀸다. 셋째 타는 늦게 들어온다.
  'corrosion-tracker': [[440, 340], [440, 330, 500]],
  // 갈대 사이에서 두 번 벤다. 둘째 타를 늦게 끊어 치기도 한다.
  'reed-stalker': [[450, 350], [450, 580]],
  // 3장: 미끄럼이는 미끄러지듯 두 번 덮치고, 사냥개는 두 번 할퀸다(셋째 타를 늦게 넣기도 한다).
  'shoal-glider': [[430, 330]],
  'ashen-hound': [[420, 320], [420, 300, 520]],
  // 4장: 서리 늑대는 두 번, 또는 세 번 빠르게 이어 문다.
  'frost-wolf': [[400, 300], [400, 300, 300]],
  // 9장: 불티 늑대는 더 성급하게 물고, 마지막 한 번을 늦춰 문다.
  'ember-wolf': [[380, 280], [380, 280, 460]],
  // 4장 정예 서리갈기 곰의 연타는 연계(combat/bossMoves.ts)가 맡는다.
  // 2장: 안개 환영은 흐르듯 세 번 이어 치거나, 한 번 치고 길게 숨을 들였다 친다.
  'mist-phantom': [[440, 340, 340], [440, 540]],
  // 무거운 한 방, 또는 한 방 뒤 더 무거운 지연 타.
  'frost-beetle': [[520], [520, 640]],
  // 4장 바위 등딱지: 딱정벌레처럼 무거운 한 방, 또는 더 늦게 오는 둘째 방.
  'rock-shell': [[600], [600, 700]],
  // 7장 낡은 결계 딱정벌레: 들이받고, 한 박자 늦게 한 번 더 들이받는다.
  'ward-beetle': [[560], [560, 700]],
  // 11장 잿돌 구르미: 코앞에서는 묵직하게 들이받는다. 벼랑 매는 두 번 쪼아 댄다.
  'ash-roller': [[620]],
  'cliff-hawk': [[480, 320]],
  // 14장 벽타기: 두 번 할퀸다. 가끔 둘째를 늦춘다.
  'wall-climber': [[440, 300], [440, 470]],
  // 돌진 한 번, 또는 돌아서 한 번 더 돌진.
  'iron-scale-lizard': [[560], [560, 460]],
  // 습격의 집행자(보스가 아닐 때): 무거운 돌진 한 번, 또는 가속 2연속 돌진.
  'corrosion-executioner': [[760], [760, 640]],
};

/** 이 몬스터가 연타 묶음을 쓰는지 */
export function hasCombos(kind: MonsterKind | undefined): boolean {
  return kind !== undefined && COMBO_PATTERNS[kind] !== undefined;
}

/** roll(0 이상 1 미만)로 이번 묶음을 고른다. 묶음이 없으면 undefined */
export function pickCombo(kind: MonsterKind | undefined, roll: number): ComboPattern | undefined {
  const list = kind ? COMBO_PATTERNS[kind] : undefined;
  if (!list?.length) return undefined;
  const i = Math.min(list.length - 1, Math.max(0, Math.floor(roll * list.length)));
  return list[i];
}
