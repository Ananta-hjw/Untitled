import { say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';

/**
 * 「불빛 말」 (14장 메인 2 「해받이 마을」, docs/story-part3.md 제14장). 그라벤 종탑과 해받이 마을이 밤마다 등불로 주고받는 말.
 * 낱말마다 짧게(s)·길게(l) 켜는 차례가 정해져 있다. 두 번 짧은 「간다」는 11장의 거울 신호와 같다.
 *  - LightWordsRun: 종탑의 불을 보고 무슨 말인지 읽고(잃는 것 없음), 마지막에 덧문을 짧게·길게 열어 대답한다
 *  - 같은 낱말을 combat/shutterWatch.ts의 싸움이 덧문의 박자로 쓴다
 * 시계는 게임 시계(ms). Phaser를 쓰지 않아 tools/light-words.test.mjs가 직접 검사한다.
 */
export type Beat = 's' | 'l';
export type LightWordId = 'read' | 'go' | 'monster' | 'wall-foot' | 'all-well' | 'shut-gate';
export interface LightWord { readonly id: LightWordId; readonly text: string; readonly beats: readonly Beat[] }

const word = (id: LightWordId, text: string, beats: string): LightWord => ({ id, text, beats: [...beats] as Beat[] });
export const LIGHT_WORDS: readonly LightWord[] = [
  word('read', '읽었다', 's'), word('go', '간다', 'ss'), word('monster', '마물', 'll'),
  word('wall-foot', '벽 밑', 'ls'), word('all-well', '별일 없다', 'sls'), word('shut-gate', '문 닫아라', 'sssl'),
];
export const lightWord = (id: LightWordId): LightWord => LIGHT_WORDS.find(w => w.id === id)!;
/** 「짧게 · 길게」로 읽어 준다 */
export const beatText = (beats: readonly Beat[]): string => beats.map(b => b === 's' ? '짧게' : '길게').join(' · ');

export const LAMP = { short: 280, long: 950, gap: 380, rest: 1700 } as const;
const beatMs = (beat: Beat): number => beat === 's' ? LAMP.short : LAMP.long;

/** 한 낱말을 되풀이해 켜는 불이 지금 켜져 있는지 (elapsed: 그 낱말을 켜기 시작한 뒤의 ms) */
export function lampLit(beats: readonly Beat[], elapsed: number): boolean {
  const cycle = beats.reduce<number>((sum, b) => sum + beatMs(b) + LAMP.gap, LAMP.rest);
  let at = elapsed % cycle - LAMP.rest / 2;
  if (at < 0) return false;
  for (const beat of beats) {
    if (at < beatMs(beat)) return true;
    at -= beatMs(beat) + LAMP.gap;
    if (at < 0) return false;
  }
  return false;
}

/** 오늘 밤 종탑이 보내는 말 */
export const TOWER_MESSAGE: readonly LightWordId[] = ['wall-foot', 'go', 'all-well'];
export const LIGHT_REPLY: LightWordId = 'all-well';

export class LightWordsRun {
  misses = 0;
  private readCount = 0;
  private replied: Beat[] = [];
  private wordAt = 0;

  get phase(): 'read' | 'reply' | 'done' {
    return this.readCount < TOWER_MESSAGE.length ? 'read' : this.replied.length < lightWord(LIGHT_REPLY).beats.length ? 'reply' : 'done';
  }
  /** 지금 종탑이 켜는 낱말 (다 읽었으면 없다) */
  get current(): LightWord | undefined { return this.phase === 'read' ? lightWord(TOWER_MESSAGE[this.readCount]!) : undefined; }
  get readWords(): readonly LightWord[] { return TOWER_MESSAGE.slice(0, this.readCount).map(lightWord); }
  get reply(): readonly Beat[] { return this.replied; }

  /** 지금 종탑의 불이 켜져 있는지 */
  lit(now: number): boolean { return !!this.current && lampLit(this.current.beats, Math.max(0, now - this.wordAt)); }

  /** 읽은 뜻을 고른다. 맞으면 true, 종탑은 다음 낱말로 넘어간다 */
  read(id: LightWordId, now: number): boolean {
    if (this.current?.id !== id) { this.misses++; return false; }
    this.readCount++;
    this.wordAt = now;
    return true;
  }

  /** 덧문을 한 번 연다. 틀리면 대답을 처음부터 다시 보낸다 */
  open(beat: Beat): 'ok' | 'wrong' | 'done' {
    const reply = lightWord(LIGHT_REPLY).beats;
    if (this.phase !== 'reply') return 'wrong';
    if (reply[this.replied.length] !== beat) { this.replied = []; this.misses++; return 'wrong'; }
    this.replied.push(beat);
    return this.replied.length === reply.length ? 'done' : 'ok';
  }

  settle(): void { this.readCount = TOWER_MESSAGE.length; this.replied = [...lightWord(LIGHT_REPLY).beats]; }
}

export const LIGHT_WORDS_SPOT_ID = 'story-light-words';
const iris = (text: string): DialogueLine => say('iris', '이리스', text);
const jorn = (text: string): DialogueLine => ({ speaker: '요른', portrait: 'jorn', text });

export const LIGHT_LINES = {
  opening: [
    iris('저기, 멀리 불 하나 보이지? 우리 종탑이야. 밤마다 한 번씩 말을 걸어.'),
    jorn('여기는 "별일 없다"고 답한다. 안 하면 저쪽에서 뛰어온다.'),
    iris('짧게, 길게. 그게 다야. 글자는 신호대 기둥에 새겨져 있으니까 보면서 읽어 봐. 네가 해 볼래?'),
  ],
  wrong: [jorn('아니다. 급하게 보지 마라. 불은 또 온다.')],
  hint: [iris('쉬는 데부터 세어 봐. 한참 꺼졌다가 다시 켜질 때가 첫 글자야.')],
  read: {
    'wall-foot': [iris('「벽 밑」! 맞아. 그다음은?')],
    go: [iris('「간다」. 거울로 보냈던 거랑 똑같지? 오늘 밤 순찰조가 벽 밑으로 나갔다는 얘기야.')],
    'all-well': [iris('「별일 없다」. 끝! 이제 우리 차례야. 똑같이 돌려주면 돼.')],
  } satisfies Partial<Record<LightWordId, readonly DialogueLine[]>>,
  replyWrong: [scene('신호대', '종탑의 불이 멀뚱멀뚱 켜져 있다. 알아듣지 못한 모양이다.'), jorn('처음부터.')],
  replyDone: [
    scene('신호대', '덧문이 마지막으로 닫힌다. 멀리 종탑의 불이 짧게 한 번 깜빡인다. 「읽었다」.'),
    iris('됐다! 처음인데 아버지보다 빠른데?'),
    jorn('나는 정확하다.'),
    scene('해받이 마을', '벽 위에서 잔돌이 굴러떨어진다. 하나. 둘. 그리고 여럿.'),
    iris('…아버지. 벽에 뭐 붙어 있어.'),
  ],
} as const;
