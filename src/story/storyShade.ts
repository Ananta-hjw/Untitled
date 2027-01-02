// 맵의 이야기 분위기 (10단계 ①, docs/refactor-plan.md): 화면을 덮는 그늘(밤·해 질 녘)과
// 땅에 놓인 이야기 소품을 퀘스트 상태와 맵으로 고른다. 그리는 일은 장면(GameScene)이 한다.
import type { QuestState } from './quests.ts';
import type { MapId } from '../world/maps.ts';
import { chapterPhase, isDusk } from './chapterOne.ts';
import { campNight } from './chapterFour.ts';
import { fernAtPass, gorgeNight } from './chapterNine.ts';
import { barracksNight, patrolNight, visitorNight } from './chapterElevenSteps.ts';
import { gorgeDusk } from './chapterThirteenSteps.ts';
import { curfewDusk } from './chapterTwelveSteps.ts';
import { grabenNight, letterDusk, villageDusk, villageNight } from './chapterFourteenSteps.ts';
import { beforeDeparture, descenderActive, reliefNight, rescueDawn } from './chapterFifteenSteps.ts';
import { gullyNight, jornDusk, patrolSupper } from './chapterSixteenSteps.ts';
import { wardNight } from './chapterTenSteps.ts';
import { HOSPICE_HERB_ROOM, HOSPICE_WARD } from '../world/hospiceRooms.ts';
import { springPromiseStep } from './chapterFive.ts';
import { passNight } from './frostCart.ts';
import { lineaOutingStep } from './lineaOuting.ts';
import { litNight } from './litNight.ts';
import {
  BELL_CLAPPER, FERRY_INN, FISHER_REUNION, WAREHOUSE_BELL, WAREHOUSE_LEDGER, ferryDusk, ferryNight, risingBoatStep,
} from './chapterTwo.ts';

/** 화면 그늘의 종류 */
export type ShadeKind =
  | 'ferry-night' | 'ferry-night-indoor' // 나루의 밤(종소리의 밤, 그날 밤에도): 나루 바깥과 여관 안
  | 'raid' | 'raid-indoor'               // 1장 습격의 밤
  | 'dusk'                               // 해 질 무렵(1장 순찰~축제 전야의 로웬, 2장 퀘스트 8의 나루 바깥)
  | 'camp-night'                         // 4장 피난민 야영지의 밤, 메인 3 눈보라 고개 마루의 밤
  | 'lit-night' | 'guild-night';                         // 6장 메인 4, 횃불을 켜 둔 로웬 북쪽의 밤 (실내는 raid-indoor)

/** 한 장 칠하는 그늘의 색과 짙기. 해 질 녘은 노을 위에 위쪽 하늘빛 띠를 더 칠한다(장면). */
export const SHADE_FILL: Record<ShadeKind, { readonly color: number; readonly alpha: number }> = {
  'ferry-night': { color: 0x0e1a30, alpha: 0.5 },
  'ferry-night-indoor': { color: 0x101830, alpha: 0.34 },
  // 실내는 난로·등불이 켜져 있으므로 은은한 밤 분위기만 남기고, 야외는 깊은 밤 그늘을 덮는다.
  raid: { color: 0x122137, alpha: 0.42 },
  'raid-indoor': { color: 0x14182a, alpha: 0.09 },
  dusk: { color: 0xc95a22, alpha: 0.15 },
  // 눈밭이 밝아 나루의 밤보다 조금 옅게 덮는다.
  'camp-night': { color: 0x101c34, alpha: 0.44 },
  // 횃불 둘레는 무대가 밝힌다(world/stages/litNight.ts).
  'lit-night': { color: 0x101a36, alpha: 0.46 },
  // 마당이 밝고 등불 넷이 저마다 둘레를 밝히므로 더 짙게 덮는다(world/stages/guildNight.ts).
  'guild-night': { color: 0x0b1430, alpha: 0.6 },
};

/** `arrivedAtNight`: 밤으로 넘어온 화면 전환으로 이 맵에 들어와 아직 나가지 않았다 */
export function shadeFor(quests: QuestState, map: MapId, interior: boolean, arrivedAtNight = false): ShadeKind | undefined {
  if (arrivedAtNight) return interior ? 'ferry-night-indoor' : 'camp-night';
  // 길드 습격의 밤 (등불은 무대가 밝힌다: world/stages/guildNight.ts)
  if (map === 'guild-night') return 'guild-night';
  // 나루의 밤에는 나루와 여관 안이 어둡다.
  if (ferryNight(quests) && (map === 'ferry-village' || map === FERRY_INN)) return map === FERRY_INN ? 'ferry-night-indoor' : 'ferry-night';
  if (chapterPhase(quests) === 'raid') return interior ? 'raid-indoor' : 'raid';
  if (litNight(quests)) return interior ? 'raid-indoor' : 'lit-night';
  if (map === 'in-linea' && lineaOutingStep(quests) === 5) return 'dusk';
  if (map === 'refugee-camp' && campNight(quests)) return 'camp-night';
  if (map === 'pilgrim-gorge' && gorgeNight(quests)) return 'camp-night';
  if (map === 'east-pass' && fernAtPass(quests)) return 'dusk';
  if (map === 'blizzard-pass' && passNight(quests)) return 'camp-night';
  // 10장 메인 2: 치료하는 밤 (떠나기 전날 밤의 병실은 화면 전환이 밤으로 넘긴다: talkScenes.ts의 night)
  if ((map === HOSPICE_WARD || map === HOSPICE_HERB_ROOM) && wardNight(quests)) return 'ferry-night-indoor';
  // 11장: 모두 잠든 병실의 밤, 순찰조의 모닥불, 숙소의 첫 밤
  if ((map === HOSPICE_WARD || map === HOSPICE_HERB_ROOM) && visitorNight(quests)) return 'ferry-night-indoor';
  if (map === 'plateau-foot' && patrolNight(quests)) return 'camp-night';
  if (map === 'in-graben-barracks' && barracksNight(quests)) return 'ferry-night-indoor';
  // 12장 메인 3: 통금 종이 울릴 무렵(해 질 녘)과 통금 밤의 그라벤
  if ((map === 'graben-street' || map === 'graben') && (curfewDusk(quests) || letterDusk(quests))) return 'dusk';
  if ((map === 'graben-street' || map === 'graben' || map === 'in-graben-barracks') && grabenNight(quests)) {
    return interior ? 'ferry-night-indoor' : 'ferry-night';
  }
  if (map === 'stone-gorge' && gorgeDusk(quests)) return 'dusk';
  // 14장 메인 2: 저녁상 앞의 해 질 녘과 신호대의 밤
  if (map === 'sunlit-village' && villageDusk(quests)) return 'dusk';
  if (map === 'sunlit-village' && villageNight(quests)) return 'camp-night';
  // 15장: 떠나기 전의 새벽, 해 뜰 때와 해 질 녘의 해받이 마을, 불이 다시 켜진 밤
  if ((map === 'graben-street' || map === 'graben' || map === 'in-graben-barracks') && beforeDeparture(quests)) return interior ? 'ferry-night-indoor' : 'ferry-night';
  if (map === 'sunlit-village' && (rescueDawn(quests) || descenderActive(quests))) return 'dusk';
  if (map === 'sunlit-village' && reliefNight(quests)) return 'camp-night';
  // 16장: 요른을 찾아간 저녁, 벽 밑의 저녁과 마른 물골의 밤
  if ((map === 'sunlit-village' && jornDusk(quests)) || (map === 'plateau-foot' && patrolSupper(quests))) return 'dusk';
  if (map === 'dry-gully' && gullyNight(quests)) return 'camp-night';
  if (map === 'white-spring-town' && !interior
    && (springPromiseStep(quests) === 7 || (quests['return-square']?.status === 'active' && (quests['return-square'].step ?? 0) === 0))) return 'dusk';
  if ((isDusk(quests) || (ferryDusk(quests) && map === 'ferry-village')) && !interior) return 'dusk';
  return undefined;
}

/** 이야기 소품의 그림 */
export type StoryPropArt = 'fisher-reunion' | 'bell-covered' | 'bell-bare' | 'wax' | 'ledger' | 'clapper-mud';

/** 땅에 놓는 소품 하나: 발(아래 가운데) 자리, 그려지는 높이, 그리기 깊이(없으면 y) */
export interface StoryProp {
  readonly art: StoryPropArt;
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly depth?: number;
}

/** 창고 장부 그림을 조사 자리에서 얼마나 옮겨 그릴지 */
const LEDGER_ART = { dx: 0, dy: -8, height: 44 };

/**
 * 이야기 소품: 다시 뜨는 배 단계 1의 어부 가족 재회(나루),
 * 퀘스트 11 창고 구석의 종(천을 덮었다가 모르간이 나타나면 걷힌다)과 밀랍 자루, 상자 위의 장부,
 * 퀘스트 12 진흙 속 종의 추(찾아 메기 전까지).
 */
export function storyProps(quests: QuestState, map: MapId): StoryProp[] {
  const props: StoryProp[] = [];
  if (map === 'ferry-village' && risingBoatStep(quests) === 1) {
    props.push({ art: 'fisher-reunion', x: FISHER_REUNION.x, y: FISHER_REUNION.y, height: 150 });
  }
  const bronze = quests['missing-bronze'];
  const bronzeStep = bronze?.step ?? 0;
  if (map === 'in-ferry-morgan-warehouse' && bronze && bronze.status !== 'done' && bronzeStep <= 5) {
    const { x, y } = WAREHOUSE_BELL;
    const revealed = bronzeStep >= 3 || bronze.status === 'ready';
    // 종(사람 키만 한 청동): 천을 걷었으면 추가 빈 입이 보인다.
    props.push({ art: revealed ? 'bell-bare' : 'bell-covered', x: x - 10, y: y - 24, height: 150 });
    // 노란 밀랍 자루 (강가로 옮겨 가기 전인 단계 3까지만 창고에 남아 있다)
    if (bronzeStep < 4) props.push({ art: 'wax', x: x + 66, y: y - 14, height: 64 });
    const ledger = WAREHOUSE_LEDGER;
    props.push({ art: 'ledger', x: ledger.x + LEDGER_ART.dx, y: ledger.y + LEDGER_ART.dy, height: LEDGER_ART.height, depth: ledger.y + 40 });
  }
  const tongue = quests['bell-tongue'];
  if (map === 'reed-swamp' && tongue?.status === 'active' && tongue.step === 3) {
    props.push({ art: 'clapper-mud', x: BELL_CLAPPER.x, y: BELL_CLAPPER.y, height: 90, depth: BELL_CLAPPER.y - 40 });
  }
  return props;
}
