// 처음 화면에서 이어 할 때 어느 맵·어느 자리에서 시작할지 (docs/refactor-plan.md 12단계 ④).
// 마지막으로 쉰 곳 대신 이야기가 붙잡는 자리로 돌려보내는 규칙만 모았다. Phaser 없이 Node 테스트로 확인한다
// (tools/start-map.test.mjs). 장면은 처음 화면에서, 맵을 넘겨받지 않았고, 인물 미리보기가 아닐 때만 묻는다.
import { ferryNight, FERRY_NIGHT_START, islandRestart, RIVERBANK_HERO } from '../../story/chapterTwo.ts';
import { litNight, litNightRestart } from '../../story/litNight.ts';
import { WARD_AT_NIGHT } from '../../story/chapterTen.ts';
import { visitorNight } from '../../story/chapterElevenSteps.ts';
import { wardNight } from '../../story/chapterTenSteps.ts';
import { curfewNight } from '../../story/chapterTwelveSteps.ts';
import { chapterFourteenRestart } from '../../story/chapterFourteen.ts';
import { chapterFifteenRestart } from '../../story/chapterFifteen.ts';
import { chapterSixteenRestart } from '../../story/chapterSixteen.ts';
import { shouldPlayFestival } from '../../story/festival.ts';
import type { QuestState } from '../../story/quests.ts';
import { GRABEN_STREET, STREET_FROM_GRABEN } from '../../world/grabenStreet.ts';
import { HOSPICE_WARD } from '../../world/hospiceRooms.ts';
import type { MapId, Point } from '../../world/maps.ts';

export interface TitleResume {
  /** 시작할 맵 */
  readonly map: MapId;
  /** 도착 자리. 없으면 맵의 시작 자리 */
  readonly at?: Point;
  /** 가 본 곳으로 새로 적을 맵(지역은 장면이 regionOf로 바꾼다). 뒤의 규칙이 맵을 바꿔도 앞의 기록은 남는다. */
  readonly visits: readonly MapId[];
  /** 동쪽 강변에 내리기 전에 앱을 닫았다: 나루 물가에서 마지막 도강을 다시 보여 준다 */
  readonly eastBankCrossing: boolean;
}

/**
 * 이야기가 붙잡는 자리. 뒤의 규칙이 앞의 것을 덮는다(옛 init()의 순서 그대로).
 * - 수확제 연출 대기 중(`pending`)이면 광장(연출을 이어 본다)
 * - 나루의 밤(밤의 종소리·그날 밤에도) 도중이면 여관 앞의 밤 나루
 * - 안개섬 진행 도중이면 섬 모래톱
 * - 다시 뜨는 배를 끝냈는데 동쪽 강변에 아직 가 보지 않았으면 나루 물가(도강을 다시 본다)
 * - 하얀 샘에서 리네아를 치료하는 밤 도중이면 치유원 병실
 * 해당하는 것이 없으면 undefined: 마지막으로 쉰 곳에서 시작한다.
 */
export function titleResume(quests: QuestState, festivalSaved: string | null, eastBankVisited: boolean): TitleResume | undefined {
  let resume: TitleResume | undefined;
  const visits: MapId[] = [];
  if (festivalSaved === 'pending' && shouldPlayFestival({ map: 'village', quests, saved: festivalSaved })) {
    visits.push('village');
    resume = { map: 'village', visits, eastBankCrossing: false };
  }
  if (ferryNight(quests)) {
    visits.push('ferry-village');
    resume = { map: 'ferry-village', at: { ...FERRY_NIGHT_START }, visits, eastBankCrossing: false };
  }
  const island = islandRestart(quests);
  if (island) {
    visits.push('mist-island');
    resume = { map: 'mist-island', at: { ...island }, visits, eastBankCrossing: false };
  }
  if (quests['rising-boat']?.status === 'done' && !eastBankVisited) {
    resume = { map: 'ferry-village', at: { ...RIVERBANK_HERO }, visits, eastBankCrossing: true };
  }
  if (litNight(quests)) {
    const at = litNightRestart(quests);
    if (at) {
      visits.push('village-north');
      resume = { map: 'village-north', at: { ...at }, visits, eastBankCrossing: false };
    }
  }
  if (wardNight(quests) || visitorNight(quests)) {
    visits.push(HOSPICE_WARD);
    resume = { map: HOSPICE_WARD, at: { ...WARD_AT_NIGHT }, visits, eastBankCrossing: false };
  }
  if (curfewNight(quests)) {
    visits.push(GRABEN_STREET);
    resume = { map: GRABEN_STREET, at: { ...STREET_FROM_GRABEN }, visits, eastBankCrossing: false };
  }
  // 14장: 신호대의 밤, 종탑의 밤. 15장: 해받이 마을에서 보내는 하루. 16장: 병실의 기억, 마을의 하룻밤, 벽 밑의 밤
  const night = chapterFourteenRestart(quests) ?? chapterFifteenRestart(quests) ?? chapterSixteenRestart(quests);
  if (night) {
    visits.push(night.map);
    resume = { map: night.map, at: { ...night.at }, visits, eastBankCrossing: false };
  }
  return resume;
}
