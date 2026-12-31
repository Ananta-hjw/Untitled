/**
 * 한국어 조사를 앞말의 받침에 맞춰 고른다 (Phaser 없음, tools/particle.test.mjs).
 * 이름이 바뀌어 들어가는 문구는 `${name}가`처럼 조사를 굳혀 쓰지 말고 withParticle(name, '이/가')로 쓴다.
 */
export type ParticlePair = '이/가' | '을/를' | '은/는' | '과/와' | '으로/로';

const HANGUL_FIRST = 0xac00, HANGUL_LAST = 0xd7a3, FINALS = 28, RIEUL = 8;

/** 마지막 글자의 받침 번호 (0이면 받침 없음). 한글로 끝나지 않으면 받침이 있는 것으로 본다. */
function finalConsonant(word: string): number {
  const code = word.charCodeAt(word.length - 1);
  return code >= HANGUL_FIRST && code <= HANGUL_LAST ? (code - HANGUL_FIRST) % FINALS : 1;
}

/** 앞말에 알맞은 조사를 붙인다. ㄹ 받침 뒤의 방향 조사는 "로"다. */
export function withParticle(word: string, pair: ParticlePair): string {
  const [closed, open] = pair.split('/') as [string, string];
  const final = finalConsonant(word);
  return word + (final === 0 || (pair === '으로/로' && final === RIEUL) ? open : closed);
}
