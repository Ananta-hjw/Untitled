import { hero, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';

/**
 * 8장 「잠든 성역」의 네 홈의 문 (docs/story-part2.md 제8장). 홈 위의 그림을 보고 새김돌을 끼운다.
 * 그림은 7장 석판의 이야기다: 우물에서 물을 긷던 사람들, 등불을 두고 간 사람들, 문을 등지고 앉은 기사.
 * 얼굴이 없는 작은 사람의 홈에는 맞는 돌이 없다. 셋을 다 맞춘 뒤 시온이 손바닥을 대면 열린다.
 * 틀린 돌은 도로 굴러 나온다. Phaser를 쓰지 않는다(tools/north-sanctum.test.mjs). 고르기 창은 world/stages/northSanctum.ts가 연다.
 */
export type RuneStone = 'eye' | 'lantern' | 'well';
export const RUNE_STONES: readonly { readonly id: RuneStone; readonly label: string }[] = [
  { id: 'eye', label: '눈이 새겨진 돌' }, { id: 'lantern', label: '등불이 새겨진 돌' }, { id: 'well', label: '우물이 새겨진 돌' },
];

export interface Socket {
  readonly name: string;
  readonly look: string;
  /** 맞는 돌. 없으면 시온의 손 */
  readonly answer?: RuneStone;
}
export const DOOR_SOCKETS: readonly Socket[] = [
  { name: '두레박 그림의 홈', look: '두레박을 든 사람이 줄을 당기고 있다.', answer: 'well' },
  { name: '빈손 그림의 홈', look: '무언가를 막 내려놓은 사람이 빈손으로 돌아선다.', answer: 'lantern' },
  { name: '기사 그림의 홈', look: '기사가 문을 등지고 앉아 앞을 바라보고 있다.', answer: 'eye' },
  { name: '얼굴 없는 그림의 홈', look: '작은 사람이 서 있다. 얼굴이 있어야 할 자리가 비어 있다.' },
];
/** 틀린 돌을 이만큼 끼우면 귀띔한다 */
export const SOCKET_HINT_AFTER = 2;

export type SocketResult = 'fits' | 'rolls' | 'cold' | 'opens';

export class FourSockets {
  /** 홈마다 끼운 돌 */
  readonly placed: (RuneStone | undefined)[] = DOOR_SOCKETS.map(() => undefined);
  misses = 0;

  /** 아직 손에 있는 돌 */
  get hand(): RuneStone[] { return RUNE_STONES.map(s => s.id).filter(id => !this.placed.includes(id)); }

  place(index: number, stone: RuneStone): SocketResult {
    if (DOOR_SOCKETS[index]?.answer !== stone) { this.misses++; return 'rolls'; }
    this.placed[index] = stone;
    return 'fits';
  }

  /** 손바닥을 댄다. 세 돌이 다 끼워져 있고 돌이 필요 없는 홈일 때만 열린다. */
  touch(index: number): SocketResult {
    return this.hand.length === 0 && !DOOR_SOCKETS[index]?.answer ? 'opens' : 'cold';
  }
}

/** 고른 뒤 보이는 말 */
export function socketLines(index: number, result: SocketResult, door: FourSockets): DialogueLine[] {
  const { name } = DOOR_SOCKETS[index]!;
  switch (result) {
    case 'fits':
      return [scene(name, '돌이 소리 없이 홈에 들어맞는다. 그림의 선을 따라 먼지가 떨어진다.'),
        ...(door.hand.length ? [] : [hero('하나가 모자라. …아니야. 이 홈은 돌 모양이 아니야. 손바닥이야.')])];
    case 'rolls':
      return [scene(name, '돌이 덜컥 걸리더니 도로 굴러 나온다.'),
        ...(door.misses >= SOCKET_HINT_AFTER ? [hero('(베르넬이 떠낸 석판 그림이랑 같은 사람들이야. 우물을 쓰던 사람, 등불을 두고 간 사람, 문을 지킨 사람….)')] : [])];
    case 'cold':
      return [scene(name, '손바닥에 차가운 돌이 닿는다. 아직 아무 일도 일어나지 않는다.')];
    case 'opens':
      return [scene(name, '손을 대자 손끝이 잠깐 따뜻해진다. 문이 소리 없이 열린다.'), hero('…손만 댔는데.')];
  }
}
