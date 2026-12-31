/**
 * 대화 기록 (지난 대사 다시 보기) 순수 모듈.
 * Phaser 없이 동작해 `tools/dialogue-log.test.mjs`로 직접 검증한다.
 */
export const MAX_DIALOGUE_LOG = 80;

export interface DialogueLogEntry {
  readonly speaker: string;
  readonly text: string;
}

export class DialogueLog {
  private readonly maxEntries: number;
  private items: DialogueLogEntry[] = [];

  constructor(maxEntries = MAX_DIALOGUE_LOG) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  get entries(): readonly DialogueLogEntry[] {
    return this.items;
  }

  get length(): number {
    return this.items.length;
  }

  /** 대사 한 줄을 기록한다. 빈 줄이나 직전과 완전히 같은 줄은 중복 저장하지 않는다. */
  push(speaker: string, text: string): void {
    const cleanText = text.trim();
    if (!cleanText) return;
    const cleanSpeaker = speaker.trim() || '내레이션';
    const last = this.items[this.items.length - 1];
    if (last && last.speaker === cleanSpeaker && last.text === cleanText) return;
    this.items.push({ speaker: cleanSpeaker, text: cleanText });
    if (this.items.length > this.maxEntries) {
      this.items.splice(0, this.items.length - this.maxEntries);
    }
  }

  clear(): void {
    this.items = [];
  }

  pageCount(pageSize: number): number {
    const size = Math.max(1, pageSize);
    return Math.max(1, Math.ceil(this.items.length / size));
  }

  /** 0번 쪽이 가장 오래된 대사, 마지막 쪽이 가장 최근 대사다. */
  pageSlice(page: number, pageSize: number): readonly DialogueLogEntry[] {
    const size = Math.max(1, pageSize);
    const clamped = Math.max(0, Math.min(this.pageCount(size) - 1, Math.floor(page)));
    const start = clamped * size;
    return this.items.slice(start, start + size);
  }
}

/** 맵 이동 사이에도 세션 동안 이어지는 공용 대화 기록 */
export const sessionDialogueLog = new DialogueLog();
