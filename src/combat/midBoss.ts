/**
 * 이야기의 큰 싸움(결계, 체력 막대, 칭호)을 치르는 적: 시들지 않는 정원지기(3장), 오해의 결투의 브람(4장),
 * 거듭 피어나는 수련 어미(5장), 친선 대련의 루안(6장), 잠든 성역의 석주 파수꾼(8장), 잿불 뿔짐승 카르가스(10장), 돌을 껴입는 자(13장). 규칙은 저마다의 모듈(combat/undyingGardener.ts …)에 있다.
 */
export type MidBossId = 'undying-gardener' | 'bram-duel' | 'lotus-mother' | 'ruan-duel' | 'pillar-warden' | 'kargas' | 'stone-clad' | 'wall-descender' | 'step-mimic';

/** 2페이즈인지: 체력이 절반 이하 */
export function bossPhase(hp: number, maxHp: number): 1 | 2 {
  return hp <= maxHp / 2 ? 2 : 1;
}
