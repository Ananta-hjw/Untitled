import { hero, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import type { MatchItem } from './matchPuzzle.ts';

/**
 * 「꺼진 불 읽기」 (15장 메인 1 「꺼진 신호대」, docs/story-part3.md 제15장).
 * 마을에 남은 흔적 넷을 살핀 뒤, 간밤에 일어난 차례대로 맞춘다. 흔적끼리 서로 앞뒤를 알려 준다.
 *   돌가루가 등불 유리에 앉아 있다 → 돌이 먼저, 등불을 덮은 것은 그 뒤
 *   창고로 간 발자국이 신호대에서 온다 → 등불을 덮은 뒤에 문을 잠갔다
 *   사람 발자국 위에 거울이 쓰러져 있다 → 거울이 맨 나중
 * 고르기는 story/matchPuzzle.ts의 MatchPuzzle이 맡는다. Phaser를 쓰지 않는다 (tools/chapter-fifteen.test.mjs).
 */
export type TraceId = 'fallen-stones' | 'covered-lamp' | 'barred-door' | 'bent-mirror';
export const DARK_SIGNAL_SPOT_ID = 'story-dark-signal';

export interface Trace {
  readonly id: TraceId;
  readonly spotId: string;
  /** 자리 위의 이름 */
  readonly mark: string;
  /** 차례를 맞출 때 고르는 말 */
  readonly event: string;
  readonly lines: readonly DialogueLine[];
}

export const TRACES: readonly Trace[] = [
  { id: 'covered-lamp', spotId: 'story-trace-lamp', mark: '덮인 등불', event: '누군가 등불에 천을 덮었다', lines: [
    scene('신호대', '덧문이 닫혀 있고, 그 위로 두꺼운 천을 덮어 끈으로 세 번 묶었다. 부서진 데는 없다.'),
    scene('신호대', '천을 들추니 유리에 돌가루가 뽀얗게 앉아 있다. 돌가루가 앉은 다음에 천을 덮었다.'),
    hero('(꺼진 게 아니야. …누가 덮은 거야. 이렇게 꼼꼼하게.)'),
  ] },
  { id: 'fallen-stones', spotId: 'story-trace-stones', mark: '떨어진 돌', event: '벽에서 돌이 굴러떨어졌다', lines: [
    scene('떨어진 돌', '벽 밑에 사람 몸통만 한 돌들이 널려 있다. 돌마다 긁힌 자국이 세 줄씩 나 있다.'),
    scene('떨어진 돌', '돌가루가 신호대 발치까지 뿌옇게 날아가 앉았다.'),
    hero('(벽타기 발톱치고는 너무 커.)'),
  ] },
  { id: 'barred-door', spotId: 'story-trace-door', mark: '잠긴 창고 문', event: '사람들이 창고로 들어가 문을 잠갔다', lines: [
    scene('지하 창고 문', '자물쇠 셋이 모두 안에서 채워져 있다. 문 앞에 발자국이 스무 켤레도 넘게 모여 있다.'),
    scene('지하 창고 문', '맨 나중에 온 발자국은 신호대 쪽에서 왔다. 한쪽 발을 끈 자국이다.'),
    hero('(다리가 불편한 사람. …신호대에 들렀다가 맨 끝에 들어갔어.)'),
  ] },
  { id: 'bent-mirror', spotId: 'story-trace-mirror', mark: '휜 거울', event: '큰 것이 밭의 거울을 후려쳤다', lines: [
    scene('셋째 거울', '거울이 반으로 휘어 쓰러졌다. 유리 테에 굵은 발톱 자국이 있다.'),
    scene('셋째 거울', '쓰러진 거울 밑에 사람 발자국이 깔려 있다. 다들 지나간 다음에 넘어진 것이다.'),
    hero('(등불은 멀쩡한데 거울만 쳤어. 빛나는 게 이것밖에 없었던 거야.)'),
  ] },
];
export const trace = (id: TraceId): Trace => TRACES.find(t => t.id === id)!;

export interface NightTurn extends MatchItem<TraceId> { readonly id: string; readonly title: string }
/** 간밤의 차례 */
export const NIGHT_TURNS: readonly NightTurn[] = [
  { id: 'first', title: '맨 먼저 일어난 일은?', answer: 'fallen-stones' },
  { id: 'second', title: '그다음은?', answer: 'covered-lamp' },
  { id: 'third', title: '그리고 나서?', answer: 'barred-door' },
  { id: 'last', title: '마지막으로?', answer: 'bent-mirror' },
];

export const DARK_SIGNAL_WRONG: readonly DialogueLine[] = [
  hero('(아니야, 앞뒤가 안 맞아. 무엇이 무엇 위에 있었는지 다시 떠올려 보자.)'),
];
export const DARK_SIGNAL_HINT = '이리스: 유리에 앉은 돌가루랑, 거울 밑에 깔린 발자국. 뭐가 먼저였을까?';
export const DARK_SIGNAL_DONE: readonly DialogueLine[] = [
  hero('돌이 떨어졌고, 등불을 덮었고, 다 같이 창고에 들어가 문을 잠갔어요. 거울은 그 뒤예요.'),
  { speaker: '카이렌', portrait: 'kairen', text: '그렇다면 신호대의 불은 꺼진 것이 아닙니다.' },
  hero('요른 아저씨가 껐어요. 놈이 불빛을 보고 내려오니까. 마을에 있는 빛을 전부 감춘 거예요.'),
  { speaker: '이리스', portrait: 'iris', text: '…아버지. 비 오는 날에도, 다리 다친 날에도 안 끄던 불을.' },
  { speaker: '이리스', portrait: 'iris', text: '살아 있어. 다들 창고에 있어!' },
  scene('해받이 마을', '이리스가 소리친 순간, 지붕 위에서 돌 긁는 소리가 난다. 하나가 아니다.'),
  { speaker: '카이렌', portrait: 'kairen', text: '문을 두드리기 전에, 지붕부터 치웁시다.' },
];

/** 흔적을 하나씩 본다 */
export class TraceWalk {
  private readonly seen = new Set<TraceId>();
  get count(): number { return this.seen.size; }
  get done(): boolean { return this.seen.size >= TRACES.length; }
  has(id: TraceId): boolean { return this.seen.has(id); }
  /** 처음 본 흔적이면 true */
  look(id: TraceId): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }
  settle(): void { for (const { id } of TRACES) this.seen.add(id); }
}
