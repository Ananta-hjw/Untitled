/**
 * 9장의 두 고르기: 도르의 찻물(동쪽 고개 쉼터)과 리네아의 발작 달래기(순례 협곡).
 * 고를 것과 맞는 답, 틀렸을 때의 한마디만 담는다. 창은 맵 연출의 고르기 훅이 연다(world/stages/whiteCartTrip.ts, pilgrimGorge.ts).
 * Phaser를 쓰지 않아 tools/chapter-nine.test.mjs가 직접 불러 검사한다.
 */
export interface CareOption { readonly id: string; readonly label: string; /** 지금 고르면 안 되는 까닭 */ readonly wrong: string }

/** 도르가 말한 세 단지. 리네아가 손끝이 시리다고 했고, 기침은 멎었고, 졸리기는 싫다고 했다. */
export const TEA_JARS: readonly CareOption[] = [
  { id: 'white-leaf', label: '흰 잎 단지', wrong: '(기침에 좋다고 하셨지. …리네아 기침은 벌써 멎었어.)' },
  { id: 'purple-flower', label: '보라 꽃 단지', wrong: '(잠이 오는 꽃이야. 졸린 건 싫다고 했는데.)' },
  { id: 'red-root', label: '붉은 뿌리 단지', wrong: '' },
];
export const RIGHT_JAR = 'red-root';

/** 에일라가 가르쳐 준 차례 */
export const FIT_STEPS: readonly CareOption[] = [
  { id: 'head', label: '고개를 높여 준다', wrong: '' },
  { id: 'hands', label: '손끝을 덥힌다', wrong: '(손부터 잡았더니 숨이 더 걸리는 것 같아. 고개를 먼저 높이라고 하셨어.)' },
  { id: 'breath', label: '숨을 세어 준다', wrong: '(손이 이렇게 찬데 숨이 맞을 리가 없어. 하나 빠뜨렸어.)' },
];

/** 이미 해 준 것을 다시 골랐을 때 */
const ALREADY_DONE = '(그건 벌써 했어. 그다음이….)';

/** 차례대로 하나씩 고르는 달래기 */
export class FitCare {
  private at = 0;
  get round(): number { return this.at; }
  get done(): boolean { return this.at >= FIT_STEPS.length; }

  /** 맞으면 다음으로 넘어가고 true */
  choose(id: string): boolean {
    if (this.done || FIT_STEPS[this.at]!.id !== id) return false;
    this.at += 1;
    return true;
  }

  /** 지금 고르면 안 되는 까닭: 이미 했거나, 아직 차례가 아니거나 */
  whyNot(id: string): string {
    const index = FIT_STEPS.findIndex(step => step.id === id);
    return index < this.at ? ALREADY_DONE : FIT_STEPS[index]!.wrong;
  }
}
