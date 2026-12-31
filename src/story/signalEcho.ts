import { say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import type { Beat } from './lightWords.ts';

/**
 * 「꼬마 신호지기」 (15장 서브, docs/story-part3.md 제15장). 노라가 손거울로 보내는 불빛 박자를 외워 덧문으로 따라 한다.
 * 판마다 박자가 하나씩 길어진다. 틀리면 노라가 같은 박자를 다시 보여 준다(잃는 것 없음).
 * 시계는 게임 시계(ms). Phaser를 쓰지 않아 tools/chapter-fifteen.test.mjs가 직접 검사한다.
 */
export const ECHO_SHORT_ID = 'signal-echo-short';
export const ECHO_LONG_ID = 'signal-echo-long';
export const SIGNAL_ECHO = { short: 300, long: 900, gap: 420, lead: 900 } as const;
const beats = (text: string): readonly Beat[] => [...text] as Beat[];
export const ECHO_ROUNDS: readonly (readonly Beat[])[] = [beats('sls'), beats('llss'), beats('slsls')];

const beatMs = (beat: Beat): number => beat === 's' ? SIGNAL_ECHO.short : SIGNAL_ECHO.long;
/** 한 판의 박자를 보여 주는 데 걸리는 시간 */
export const showMs = (round: readonly Beat[]): number => SIGNAL_ECHO.lead + round.reduce((sum, b) => sum + beatMs(b) + SIGNAL_ECHO.gap, 0);

export class SignalEcho {
  round = 0;
  misses = 0;
  private from?: number;
  private answer: Beat[] = [];

  get done(): boolean { return this.round >= ECHO_ROUNDS.length; }
  get answered(): readonly Beat[] { return this.answer; }
  get beats(): readonly Beat[] { return ECHO_ROUNDS[this.round] ?? []; }

  /** 노라가 박자를 보여 주기 시작한다 */
  show(now: number): void { this.from = now; this.answer = []; }
  phase(now: number): 'idle' | 'show' | 'answer' | 'done' {
    if (this.done) return 'done';
    if (this.from === undefined) return 'idle';
    return now - this.from < showMs(this.beats) ? 'show' : 'answer';
  }
  /** 노라의 손거울이 지금 반짝이는지 */
  lit(now: number): boolean { return this.shownBeat(now) !== undefined; }

  /** 현재 손거울로 보여 주는 박자. 준비 시간과 박자 사이에는 쉬는 자세를 쓴다. */
  shownBeat(now: number): Beat | undefined {
    if (this.phase(now) !== 'show') return undefined;
    let at = now - this.from! - SIGNAL_ECHO.lead;
    for (const beat of this.beats) {
      if (at < 0) return undefined;
      if (at < beatMs(beat)) return beat;
      at -= beatMs(beat) + SIGNAL_ECHO.gap;
    }
    return undefined;
  }
  /** 덧문을 한 번 연다 */
  press(beat: Beat, now: number): 'early' | 'ok' | 'wrong' | 'round' | 'done' {
    if (this.phase(now) !== 'answer') return 'early';
    if (this.beats[this.answer.length] !== beat) {
      this.misses++;
      this.show(now);
      return 'wrong';
    }
    this.answer.push(beat);
    if (this.answer.length < this.beats.length) return 'ok';
    this.round++;
    if (this.done) return 'done';
    this.show(now);
    return 'round';
  }
}

const nora = (text: string): DialogueLine => say('nora', '노라', text);
export const ECHO_LINES = {
  start: '노라: 내가 먼저 할게. 잘 보고 똑같이 해야 돼!',
  early: '노라: 아직이야! 내 거 다 보고!',
  wrong: '노라: 땡! 다시 보여 줄게. 이번엔 세면서 봐',
  rounds: ['노라: 우와, 맞았어! 이번엔 네 개!', '노라: 제법인데? 마지막은 진짜 어려워. 다섯 개!'],
  done: [
    nora('…다 맞았어. 오빠 진짜 신호지기 같아.'),
    { speaker: '시온', portrait: 'hero-neutral', text: '너야말로. 다섯 개를 어떻게 외웠어?' },
    nora('요른 아저씨가 불 켤 때마다 옆에서 셌거든. 아저씨는 나 있는 거 모르는 줄 알지만.'),
    scene('신호대', '저만치 집 모퉁이에서 요른이 헛기침을 하고 돌아선다. 알고 있었던 모양이다.'),
  ] satisfies DialogueLine[],
} as const;
