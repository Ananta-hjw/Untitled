import lanternUrl from '../assets/chapter6/lantern-box/unlit-lantern.webp?url';
import noteUrl from '../assets/chapter6/lantern-box/wax-note.webp?url';

/** 마을의 등불을 발견할 때 사용한 원화를 대화창에서도 가까이 보여 준다. */
export const LANTERN_BOX_ILLUSTRATIONS = {
  'sia-recovered-lantern': { key: 'chapter6-sia-unlit-lantern', url: lanternUrl },
  'sia-wax-note': { key: 'chapter6-sia-wax-note', url: noteUrl },
} as const;
