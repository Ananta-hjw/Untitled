/**
 * 9장 서브 「달라진 종지기」의 통나무 더미 풀기. 물길을 막은 더미에서 위에 아무것도 얹히지 않은 나무부터 뺀다.
 * 맨 밑의 받침(KEY_LOG)을 빼면 나머지는 물살이 쓸어 간다. 얹힌 나무를 당기면 무엇이 누르는지 알려 줄 뿐 실패는 없다.
 * Phaser를 쓰지 않아 tools/white-cart.test.mjs가 직접 불러 검사한다. 그림은 world/stages/logJam.ts가 이 차례대로 겹쳐 그린다.
 */
export interface JamLog {
  readonly id: string;
  readonly name: string;
  /** 이 나무를 위에서 누르는 나무들 */
  readonly under: readonly string[];
}

/** 아래에 깔린 것부터 */
export const JAM_LOGS: readonly JamLog[] = [
  { id: 'black', name: '물에 젖은 검은 나무', under: ['forked', 'mossy'] },
  { id: 'mossy', name: '이끼 낀 나무', under: ['birch'] },
  { id: 'forked', name: '갈라진 나무', under: ['rope', 'birch'] },
  { id: 'birch', name: '껍질 흰 나무', under: ['rope'] },
  { id: 'rope', name: '밧줄 감긴 나무', under: [] },
];
export const KEY_LOG = 'black';

export type JamPull = { readonly kind: 'pulled' | 'cleared' } | { readonly kind: 'pinned'; readonly by: JamLog };

export class LogJam {
  private readonly left = new Set(JAM_LOGS.map(log => log.id));

  get logs(): readonly JamLog[] { return JAM_LOGS.filter(log => this.left.has(log.id)); }
  get cleared(): boolean { return !this.left.has(KEY_LOG); }
  has(id: string): boolean { return this.left.has(id); }

  pull(id: string): JamPull {
    const log = JAM_LOGS.find(item => item.id === id);
    const over = log?.under.find(other => this.left.has(other));
    if (over) return { kind: 'pinned', by: JAM_LOGS.find(item => item.id === over)! };
    this.left.delete(id);
    if (!this.cleared) return { kind: 'pulled' };
    this.left.clear();
    return { kind: 'cleared' };
  }
}
