import { FOREST_SPOT_LABELS } from './forestVoice.ts';
import { PIE_SPOT_LABELS } from './pumpkinPie.ts';
import { CHAPTER_THREE_SPOT_LABELS } from './chapterThree.ts';
import { LANTERN_SPOT_LABELS } from './threeLanterns.ts';

/** 서브 퀘스트의 살펴보기 자리 (머리 위 이름을 서브 퀘스트의 초록으로 쓴다). 나머지는 메인의 노랑이다. */
export const SUB_STORY_SPOTS: ReadonlySet<string> = new Set([
  'story-pie-plate', 'story-pie-barrel',
  'story-wildflower', 'story-ancient-tablet', 'story-silver-herb-1', 'story-silver-herb-2', 'story-silver-herb-3', 'story-stream-pebble', 'story-clear-water',
  'story-pass-herb-1', 'story-pass-herb-2', 'story-pass-herb-3', 'story-pass-herb-4', 'story-pass-herb-5',
  'story-reed-bundle-1', 'story-reed-bundle-2', 'story-reed-bundle-3',
  'story-tangled-net-1', 'story-tangled-net-2', 'story-tangled-net-3',
  'story-pass-charcoal', 'story-shrine-lantern',
  // 3장 서브 퀘스트 (story/chapterThreeSides.ts)
  'story-arin-hurt-spot', 'story-ashen-flowers', 'story-mark-stone-flowers', 'story-dig-white-flower', 'story-willow-well',
  'story-snare-line', 'story-creeper-trail', 'story-choked-spring', 'story-outlet-west', 'story-outlet-east',
  // 4장 서브 퀘스트 (story/chapterFourSides.ts)
  'story-dry-ash', 'story-ravine-elder', 'story-hollow-pine', 'story-goat-girl',
  // 5장 서브 퀘스트 (story/chapterFiveSides.ts)
  'story-withered-rows', 'story-old-lily-lamp',
  // 7장 서브 퀘스트 (story/chapterSeven.ts)
  'story-ancient-ore-1', 'story-ancient-ore-2', 'story-ancient-ore-3',
  // 9장 서브 퀘스트 (story/changedBellringer.ts)
  'story-log-jam',
  // 10장 서브 퀘스트 (story/lostLuggage.ts)
  'story-luggage-1', 'story-luggage-2', 'story-luggage-3', 'story-luggage-return',
  // 11장 서브 퀘스트 (story/stoneLetters.ts)
  'story-stone-letters',
  // 12장 서브 퀘스트 (story/chapterTwelve.ts)
  'story-barracks-ninth-rule', 'story-bounty-board',
  // 13장 서브 퀘스트 (story/chapterThirteen.ts)
  'story-stone-tower',
  // 14장 서브 퀘스트 (story/chapterFourteen.ts)
  'story-parcel-stranger', 'story-camp-soup', 'story-mirror-mend',
  // 16장 서브 퀘스트 (story/chapterSixteen.ts)
  'story-faster-route', 'story-water-yoke',
]);

/** 살펴보기 자리 위에 띄우는 이름. 없으면 '◆ 살펴보기'. 3장의 이름은 chapterThree.ts에 있다. */
export const STORY_SPOT_LABELS: Readonly<Record<string, string>> = {
  'story-wildflower': '◆ 하늘색 들꽃',
  'story-white-flower-mark': '◆ 흰 꽃 표식',
  'story-ancient-tablet': '◆ 석판 조각',
  'story-silver-herb-1': '◆ 은빛 풀',
  'story-silver-herb-2': '◆ 은빛 풀',
  'story-silver-herb-3': '◆ 은빛 풀',
  'story-stream-pebble': '◆ 반짝이는 조약돌',
  'story-clear-water': '◆ 맑은 개울물',
  'story-pass-herb-1': '◆ 고개 약초',
  'story-toby-trail-1': '◆ 맨발 자국',
  'story-toby-trail-2': '◆ 물가의 맨발 자국',
  'story-bronze-shard': '◆ 청동 부스러기',
  'story-pass-herb-2': '◆ 고개 약초',
  'story-pass-herb-3': '◆ 고개 약초',
  'story-pass-herb-4': '◆ 고개 약초',
  'story-pass-herb-5': '◆ 고개 약초',
  'story-reed-bundle-1': '◆ 마른 갈대 묶음',
  'story-reed-bundle-2': '◆ 마른 갈대 묶음',
  'story-reed-bundle-3': '◆ 마른 갈대 묶음',
  'story-tangled-net-1': '◆ 엉킨 그물',
  'story-tangled-net-2': '◆ 엉킨 그물',
  'story-tangled-net-3': '◆ 엉킨 그물',
  'story-pass-charcoal': '◆ 숯 자루',
  'story-shrine-lantern': '◆ 사당 등잔',
  'story-north-alley': '◆ 골목의 단서',
  'story-reed-kite': '◆ 갈대에 걸린 연',
  ...LANTERN_SPOT_LABELS,
  ...FOREST_SPOT_LABELS,
  ...PIE_SPOT_LABELS,
  ...CHAPTER_THREE_SPOT_LABELS,
};

/** 살펴보기 자리 위의 이름과 글자색 (서브는 초록, 메인은 노랑) */
export function storySpotLabel(id: string): { text: string; color: string } {
  return {
    text: STORY_SPOT_LABELS[id] ?? '◆ 살펴보기',
    color: SUB_STORY_SPOTS.has(id) ? '#8cf29e' : '#ffd23f',
  };
}
