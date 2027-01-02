import { rick } from './forestVoice.ts';
import { DESK_ORDER } from './threeDaysRoad.ts';
import { PIE_REVEAL_LINES } from './pumpkinPie.ts';
import type { MonsterKind } from '../combat/monsterTypes.ts';
import { HERO_NAME, type DialogueLine } from './dialogues.ts';
import type { NpcId, NamedNpcId } from '../world/npcs.ts';
import type { MapId } from '../world/maps.ts';
import { HOSPICE_HERB_ROOM, HOSPICE_WARD } from '../world/hospiceRooms.ts';
import type { ItemId } from '../items/inventory.ts';
import type { EnhanceSlotId, GearId } from '../items/equipment.ts';
import type { SkillId } from '../entities/skills.ts';
import type { ResonanceGrowth } from '../combat/resonance.ts';

/** 4장 「행렬의 뒤」 브람과의 첫 결투 뒤 공명: 지속 10 → 12초, 받는 피해 ×0.8 → ×0.75 (사용자가 정한 값) */
export const BRAM_DUEL_RESONANCE: ResonanceGrowth = { durationMs: 12000, takenScale: 0.75 };

/**
 * 퀘스트 (docs/story-chapter1.md).
 *
 * 마을 사람에게 말을 걸면 퀘스트를 받고(!), 목표를 채운 뒤 다시 말을 걸면 완료한다(?).
 * 목표는 게임에서 일어나는 일(QuestEvent)을 센다. 다단계 목표와 조사·습격 이벤트는 chapterOne.ts 및 GameScene이 연결한다.
 * 보상은 경험치, 골드, 아이템, 장신구, 기술, 장비 칸의 무료 강화·승급이다.
 * 앞서 끝낸 다른 퀘스트에 따라 대사가 달라질 수 있다(LineVariant: 서브 퀘스트를 했으면 메인 대사가 그 일을 기억한다).
 * 이 파일은 Phaser를 쓰지 않아 tools/quests.test.mjs가 직접 불러 검사한다.
 */

export type QuestId = 'ruan-training' | 'ruan-dodge' | 'ruan-parry' | 'ruan-field' | 'eila-potion' | 'vernel-resonance'
  | 'ruan-forest' | 'doran-gel' | 'teon-lunch'
  | 'linea-flowers' | 'sia-pebble' | 'vernel-tablet' | 'eila-herbs' | 'serena-water'
  | 'pumpkin-pie'
  | 'watch-report' | 'festival-supplies' | 'sia-knot' | 'three-lanterns' | 'harvest-help' | 'evening-patrol' | 'moth-trail'
  | 'festival-eve' | 'village-raid' | 'missing-sia' | 'forest-voice' | 'sealed-letter' | 'first-sword'
  // 2장 (docs/story-chapter2.md, story/chapterTwo.ts)
  | 'fern-cart' | 'farewell' | 'mountain-pass' | 'pass-shelter' | 'still-ferry' | 'night-bell'
  // 2장 서브 퀘스트 1~3 (docs/story-chapter2.md "서브 퀘스트 초안")
  | 'linea-ink' | 'fern-cover' | 'dor-herbs'
  // 2장 메인 7, 서브 4·5
  | 'missing-five' | 'leaky-roof' | 'tangled-nets'
  // 2장 메인 8, 9, 10
  | 'two-bells' | 'that-night' | 'marta-song'
  // 2장 메인 11, 12, 서브 7
  | 'missing-bronze' | 'bell-tongue' | 'medicine-debt'
  // 2장 메인 13, 14, 15 (안개섬, 버티기 보스전, 2장의 끝)
  | 'mist-island' | 'mist-weaver' | 'rising-boat'
  // 2장 서브 8, 9, 10
  | 'river-angler' | 'kite-again' | 'shrine-lantern'
  // 2장 서브 6
  | 'marta-bellows'
  // 3장 메인 1·2·3 (docs/story-chapter3.md, story/chapterThree.ts)
  | 'white-flower-mark' | 'river-end-promise' | 'undying-garden'
  // 3장 서브 1·2 (docs/story-chapter3.md "서브 퀘스트 (2개)", story/chapterThreeSides.ts)
  | 'arin-flowerpot' | 'kaya-snares'
  // 4장 메인 1·2·3 (docs/story-chapter4.md, story/chapterFour.ts, story/frostCart.ts)
  | 'refugee-column' | 'station-informant' | 'frost-cart'
  // 4장 서브 1·2 (docs/story-chapter4.md "서브 퀘스트 (2개)", story/chapterFourSides.ts)
  | 'wooden-sword' | 'scattered-names'
  // 5장 메인 1·2 (docs/story-chapter5.md, story/chapterFive.ts)
  | 'lily-gate' | 'clouded-spring' | 'white-spring-promise'
  // 5장 서브 (story/chapterFiveSides.ts)
  | 'white-flower-letters' | 'abbess-herb-garden'
  // 6장 메인 1·2·3·4 (docs/story-part2.md 제6장, story/chapterSix.ts, story/lineaOuting.ts, story/litNight.ts)
  | 'return-square' | 'lantern-box' | 'linea-outing' | 'lit-night'
  // 6장 서브 (story/returnedSword.ts)
  | 'returned-sword'
  // 7장 메인 1·2·3과 서브 (docs/story-part2.md 제7장, story/chapterSeven.ts)
  | 'ruins-stele' | 'three-tablets' | 'inner-sound' | 'new-forging'
  // 8장 메인 1·2·3과 서브 (docs/story-part2.md 제8장, story/chapterEight.ts)
  | 'sleeping-sanctum' | 'thousand-years' | 'one-lantern' | 'second-forging'
  // 9장 (docs/story-part2.md 제9장)
  | 'over-the-pass' | 'pilgrim-lower-road' | 'changed-bellringer'
  // 10장 메인 1·2와 서브 (docs/story-part2.md 제10장, story/chapterTen.ts, story/lostLuggage.ts)
  | 'gorge-embers' | 'white-ward' | 'lost-luggage'
  // 11장 메인 1·2·3과 서브 (docs/story-part3.md 제11장, story/chapterEleven.ts, story/stoneLetters.ts)
  | 'ward-visitor' | 'wall-patrol' | 'carved-gate' | 'grandma-reply'
  // 12장 메인 1·2·3과 서브 둘 (docs/story-part3.md 제12장, story/chapterTwelve.ts)
  | 'seventh-token' | 'outer-roster' | 'ten-bells' | 'ninth-sock' | 'pio-spar'
  // 13장 (docs/story-part3.md, story/chapterThirteen.ts)
  | 'knock-in-stone' | 'keystone' | 'stone-wearer' | 'stone-tower'
  // 14장 메인 1·2·3과 서브 둘 (docs/story-part3.md 제14장, story/chapterFourteen.ts)
  | 'leaning-guest' | 'sun-village' | 'half-read-letter' | 'sealed-parcel' | 'ladle-and-half'
  // 15장 메인 1·2·3과 서브 둘 (docs/story-part3.md 제15장, story/chapterFifteen.ts)
  | 'dark-beacon' | 'cellar-people' | 'three-days' | 'bent-mirror' | 'little-signaler'
  // 16장 메인 1·2·3과 서브 둘 (docs/story-part4.md 제16장, story/chapterSixteen.ts)
  | 'three-sparrows' | 'three-lines' | 'blocked-gully' | 'faster-route' | 'pail-and-half';

/** 게임에서 일어나서 퀘스트 목표를 채우는 일 */
export type QuestEvent =
  | { type: 'kill'; map: MapId; monster?: MonsterKind; encounter?: QuestEncounter }
  // map: 어느 맵에서 했는지 (장면이 채운다). 목표에 맵이 있으면 그 맵의 것만 센다.
  | { type: 'finisher'; map?: MapId }
  // 초반 전투 수련(story/tutorial.ts): 회피, 패링 성공, 회복 아이템 사용, 공명 사용
  | { type: 'dodge' }
  // charge: 차지 패링
  | { type: 'parry'; charge?: true }
  | { type: 'item' }
  | { type: 'resonance' }
  | { type: 'talk'; npc: NpcId }
  | { type: 'inspect'; spot: InspectSpot; map: MapId };

/** 특정 싸움에서 쓰러뜨린 적만 세는 목표: 1장 습격, 3장 메인 3의 "시들지 않는 정원지기", 3장 서브 "카야의 덫"의 샘터 버티기 */
export type QuestEncounter = 'village-raid' | 'mist-holdout' | 'undying-gardener' | 'spring-holdout'
  // 4장 메인 1: 브람과의 오해의 결투
  | 'bram-duel'
  // 4장 메인 3: 하겔의 시험 (서리 수레 버티기, 쓰러뜨리지 않는다)
  | 'hagel-trial'
  // 5장 메인 2: 샘의 근원의 거듭 피어나는 수련 어미
  | 'lotus-mother'
  // 7장 메인 2: 탁본을 뜨는 베르넬 지키기
  | 'tablet-rubbing'
  // 8장 메인 2: 잠든 성역의 석주 파수꾼 (쓰러뜨리지 않는다. 무릎을 꿇으면 센다)
  | 'pillar-warden'
  // 9장 하얀 수레 호위
  | 'wagon-escort'
  // 10장 메인 1: 순례 협곡의 잿불 뿔짐승 카르가스
  | 'kargas'
  // 13장: 언덕이 몸을 일으킴, 천장이 버티는 동안의 갱도, 보스 돌을 껴입는 자
  | 'hill-stirs' | 'ceiling-hold' | 'stone-clad'
  // 14장: 해받이 마을에서 신호를 보내는 동안 등불 지키기
  | 'shutter-watch'
  // 15장: 지붕 위의 떼, 보스 벽을 내려온 자
  | 'roof-swarm' | 'wall-descender'
  // 길드의 토벌 상대 (퀘스트에는 세지 않는다)
  | 'step-mimic'
  // 16장: 마른 물골의 구르는 비탈
  | 'rolling-slope'
  // 11장: 병실의 손님(때리지 않는다. 침상에 닿으면 센다), 카이렌의 방패선
  | 'ward-visitor' | 'shield-line'
  // 12장: 현상금 게시판 첫 의뢰, 성벽 밖 야영지 두 군데의 틈, 피오와의 겨루기
  | 'bounty-hunt' | 'two-gaps' | 'pio-spar'
  // 6장 서브: 루안과의 친선 대련 (이기면 센다. 쓰러뜨리지 않는다)
  | 'ruan-duel';

/** 살펴보기 지점 (story/chapterOne.ts의 SPOTS) */
export type InspectSpot =
  // 16장 (story/chapterSixteen.ts): sparrow-overlay·three-lines·faster-route·water-yoke는 놀이를 마치면, razen-price는 값을 고르면,
  // ward-memory는 병실의 기억을 다 보면, herd-follow는 골 끝까지 따라가면 센다
  | 'sparrow-letter' | 'sparrow-overlay' | 'ward-memory' | 'razen-price' | 'three-lines' | 'gully-rocks' | 'herd-follow' | 'small-footprint'
  | 'broken-stairs' | 'faster-route' | 'water-yoke'
  // 15장 (story/chapterFifteen.ts): cellar-knock·supper-again 말고는 퍼즐이나 놀이를 풀면 센다
  | 'dark-signal' | 'cellar-knock' | 'eye-turn' | 'supper-again' | 'three-days-road' | 'mirror-mend' | 'signal-echo'
  // 14장 (story/chapterFourteen.ts): gate-vouch·light-words·old-letters·parcel-stranger·camp-soup은 고르기 창에서 풀면 센다
  | 'gate-vouch' | 'supper-table' | 'light-words' | 'old-stone' | 'old-letters' | 'letter-desk' | 'bell-tower-night' | 'parcel-stranger' | 'camp-soup'
  // 13장 (story/chapterThirteen.ts): knock-field·grain-stones·stone-tower는 퍼즐을 풀면 센다
  | 'gorge-cracked-wall' | 'knock-field' | 'narrow-gap' | 'grain-stones' | 'mine-wall' | 'claw-marks' | 'stone-tower'
  // 11장 (story/chapterEleven.ts, story/stoneLetters.ts): mirror-signal·gate-article·stone-letters는 퍼즐을 풀면 센다
  | 'night-water' | 'cold-slope' | 'wall-tracks' | 'mirror-signal' | 'gate-article' | 'worn-line' | 'stone-letters'
  // 12장 (story/chapterTwelve.ts, story/rosterPuzzle.ts, story/curfewPatrol.ts)
  | 'roster-blanks' | 'curfew-diff' | 'wall-overlook' | 'bell-tower' | 'barracks-ninth-rule'
  // 10장 (story/chapterTen.ts, story/lostLuggage.ts)
  | 'burning-brush' | 'fire-break' | 'smoke-bell' | 'horn-shard' | 'spring-bowl' | 'window-seat'
  | 'luggage-1' | 'luggage-2' | 'luggage-3' | 'luggage-return'
  | 'south-watch' | 'home-search' | 'moth-nest' | 'north-alley' | 'pass-summit' | 'ferry-forge' | 'reed-kite'
  // 1장 서브 「사라지는 호박파이」 (story/pumpkinPie.ts)
  | 'pie-plate' | 'pie-barrel'
  | 'wildflower' | 'stream-pebble' | 'ancient-tablet' | 'silver-herb-1' | 'silver-herb-2' | 'silver-herb-3' | 'clear-water'
  // 1장 메인 「셋이서 만드는 등불」 (story/threeLanterns.ts)
  | 'lantern-twigs' | 'lantern-bundle' | 'lantern-dropped'
  // 1장 「숲에서 들린 소리」 (story/forestVoice.ts)
  | 'broken-spear' | 'drag-marks' | 'forest-voice'
  // 1장 「축제 전야」 (story/festivalGames.ts): 살펴보는 자리가 아니라 시아와 반딧불이 잡기를 마치면 센다
  | 'festival-fireflies'
  | 'pass-herb-1' | 'pass-herb-2' | 'pass-herb-3' | 'pass-herb-4' | 'pass-herb-5'
  | 'reed-bundle-1' | 'reed-bundle-2' | 'reed-bundle-3' | 'tangled-net-1' | 'tangled-net-2' | 'tangled-net-3'
  | 'bronze-shard' | 'toby-trail-1' | 'toby-trail-2'
  | 'ford-tracks' | 'sia-thread' | 'song-wall'
  | 'warehouse-ledger' | 'warehouse-bell' | 'bell-clapper' | 'swamp-escape'
  | 'island-fork' | 'sia-illusion' | 'island-cocoons'
  // 서브 9 "다시 나는 연": 살펴보는 자리가 아니라 핀과 연을 끝까지 띄우면 센다
  | 'finn-kite'
  // 서브 10 "사당의 등불": 안개섬 사당 안의 등잔
  | 'shrine-lantern'
  // 서브 6 "마르타의 풀무": 고갯길 도르의 숯가마
  | 'pass-charcoal'
  // 3장 메인 1 "흰 꽃 표식": 강가 길 바위 여울의 발자국, 여울가의 흰 꽃 표식 (story/chapterThree.ts)
  | 'ford-footprints' | 'white-flower-mark'
  // 3장 메인 2 "강 끝의 약속": 버들목 강길 끝 나루터, 역참에서 읽는 편지 셋
  | 'willow-dock' | 'linea-letter' | 'eila-note' | 'fern-note'
  // 3장 메인 3 "시들지 않는 정원": 연못골의 골목·시든 꽃·수문 셋·사당 앞마당·떨어진 꽃잎·느슨해진 덩굴·역참 상자
  | 'flooded-lane' | 'wilted-flower' | 'sluice-west' | 'sluice-north' | 'sluice-east' | 'shrine-yard' | 'fallen-petal' | 'loosened-vines' | 'relay-reply'
  // 3장 서브 "아린의 화분"·"카야의 덫" (story/chapterThreeSides.ts)
  | 'arin-hurt-spot' | 'ashen-flowers' | 'mark-stone-flowers' | 'dig-white-flower' | 'willow-well'
  | 'snare-line' | 'creeper-trail' | 'choked-spring' | 'outlet-west' | 'outlet-east'
  // 4장 메인 1 "행렬의 뒤" (story/chapterFour.ts)
  | 'cart-tracks' | 'camp-back-tracks' | 'practice-barricade' | 'camp-rockfall'
  // 4장 메인 2 "역참의 정보상" (story/chapterFour.ts)
  | 'post-gate' | 'message-box' | 'razen-maps'
  // 4장 메인 3 "서리 수레" (story/frostCart.ts): 눈사태 길은 살펴보는 자리가 아니라 수레를 세 번 바위 그늘에 숨기면 센다
  | 'avalanche-road' | 'frozen-ford'
  // 4장 서브 「목검 하나」·「흩어진 이름」 (story/chapterFourSides.ts)
  | 'dry-ash' | 'ravine-elder' | 'hollow-pine' | 'goat-girl'
  // 5장 메인 1·2·3·서브 (story/chapterFive.ts, chapterFiveSides.ts)
  | 'fork-signpost' | 'hospice-healing' | 'clouded-basin' | 'spring-root-1' | 'spring-root-2' | 'spring-root-3' | 'corner-bed'
  | 'withered-rows' | 'old-lily-lamp'
  // 6장 메인 1·2 (story/chapterSix.ts)
  | 'west-gate-road' | 'rowen-hill' | 'first-well' | 'lantern-box'
  // 6장 메인 3 (story/lineaOuting.ts): linea-ride는 살펴보는 자리가 아니라 손수레를 우물까지 밀면 센다
  | 'linea-ride' | 'outing-well'
  // 6장 메인 4 (story/litNight.ts)
  | 'north-torch-1' | 'north-torch-2' | 'north-torch-3' | 'north-torch-out'
  // 7장 (story/chapterSeven.ts)
  | 'ruins-stele' | 'statue-row' | 'ruins-tablet-1' | 'ruins-tablet-2' | 'ruins-tablet-3' | 'ruins-pulley'
  | 'stone-door' | 'door-statues' | 'open-door' | 'beyond-door' | 'ancient-ore-1' | 'ancient-ore-2' | 'ancient-ore-3'
  // 8장 (story/chapterEight.ts): four-sockets는 살펴보는 자리가 아니라 네 홈의 문을 열면, forge-bellows는 풀무질을 마치면 센다
  | 'stair-marks' | 'sanctum-mural' | 'eye-stone' | 'lantern-stone' | 'four-sockets' | 'lantern-hall'
  | 'sanctum-pillar' | 'kneeling-warden' | 'old-knight' | 'deep-door'
  | 'well-water' | 'last-lantern' | 'knight-cup' | 'warden-hands' | 'forge-bellows'
  // 9장
  | 'dor-tea' | 'river-crossing' | 'scorched-rock' | 'cart-hoist' | 'linea-fit' | 'gorge-fire' | 'log-jam';

export interface QuestObjective {
  /** 추적 표시에 나오는 글 (예: "남쪽 들판의 슬라임") */
  label: string;
  need: number;
  event: QuestEvent['type'];
  /** kill: 이 맵에서만 센다. 없으면 어디서든 */
  map?: MapId;
  /** talk: 이 사람에게 말을 걸어야 한다 */
  npc?: NpcId;
  spot?: string;
  encounter?: QuestEncounter;
  monster?: MonsterKind;
  lines?: DialogueLine[];
  /** 이 단계를 마치면 배우는 기술 */
  rewardSkill?: SkillId;
  /** 이 단계를 마치면 늘어나는 물약 병의 최대 사용 횟수 */
  rewardFlaskCharges?: number;
  /** 이 단계를 마치면 공명이 자란다(적힌 값으로 바뀐다, earnedResonanceGrowths) */
  rewardResonance?: ResonanceGrowth;
  /**
   * 중간 보상: 이 단계를 마치면 그 자리에서 받는다(stepRewardsBetween). 큰 퀘스트(3장부터)는 중간에 한 번,
   * 끝에 한 번(퀘스트의 rewardXp 등) 보상을 준다. 마지막 단계에는 두지 않는다(끝 보상과 겹친다).
   */
  reward?: StepReward;
  /** 이 단계를 마친 대화 뒤 그 자리에서 하룻밤을 보낸다 (고개의 쉼터: 화면이 어두워졌다 밝아지고, 고개 쉼터가 다시 시작할 자리가 된다) */
  night?: boolean;
  /** 이 단계를 마친 대화 뒤 날이 밝아 나루 여관에서 아침을 맞는다 (퀘스트 9: 토비가 사라진 밤이 끝난다) */
  morning?: boolean;
  /** morning의 화면 글 (없으면 퀘스트 9의 "날이 밝았다") */
  wake?: { title: string; sub: string };
  /** 이 단계를 마친 대화 뒤에 그 자리에서 보는 연출 (퀘스트 6: 여관의 밤, 물가에서 깨어남) */
  cutscene?: 'night-bell' | 'river-wake' | 'dull-bell' | 'island-crossing' | 'return-crossing';
  /** 이 단계를 마친 대화 뒤 화면이 어두워졌다가 그곳으로 옮겨 간다 (퀘스트 11: 모르간을 데리고 강가의 에반에게) */
  moveTo?: 'riverbank' | 'island-cocoons';
  /** talk: 이 대화로 단계를 마치려면 이만큼의 골드를 낸다 (서브 7: 약초 가게에서 약을 산다). 모자라면 단계가 넘어가지 않는다. */
  cost?: number;
  /** cost를 낼 때 묻는 창의 글 (없으면 서브 7의 약값). what은 "약값"처럼 모자랄 때 알림에 쓰는 이름이다. */
  purchase?: { title: string; text: string; what: string };
  /** 조건이 맞으면(LineVariant) lines 대신 쓰는 대사 */
  linesIf?: LineVariant[];
  /**
   * talk: 다른 퀘스트가 이 단계 범위에 있는 동안은 단계를 마치지 않고 이 대사만 한다
   * (서브 10: 조안이 버들목 나루터에서 작별을 기다리는 동안 에반은 사당 등불 보고를 미룬다).
   * 여럿이면 앞의 것부터 본다(4장 서리 수레: 역참의 서브를 마칠 때까지 브람이 떠나기를 미룬다).
   * 그동안 같은 사람에게 서브의 완료나 목표 대화가 있으면 그쪽을 먼저 한다(talkTo).
   */
  waitWhile?: WaitRule | readonly WaitRule[];
  /** talk: 상대가 마을을 비운 동안 대신 맡아 주는 사람 (6장: 페른의 수레를 테온이 지킨다) */
  standIn?: StandIn;
}

/** 다른 퀘스트가 이 단계에 이른 뒤로(until 퀘스트를 마칠 때까지) 원래 상대 대신 이 사람이 단계를 받는다. done은 끝 대사를 대신한다. */
export interface StandIn {
  readonly since: QuestMoment;
  readonly until?: QuestId;
  readonly npc: NpcId;
  readonly label: string;
  readonly lines: DialogueLine[];
  readonly done: DialogueLine[];
}

/** waitWhile 하나: quest가 steps 범위(진행 중)에 있는 동안 기다린다 */
export interface WaitRule { quest: QuestId; steps: readonly [number, number]; lines: DialogueLine[] }

/** 이 목표가 지금 기다리는 중이면 그 대사 (waitWhile) */
export function waitingLines(objective: QuestObjective, state: QuestState): DialogueLine[] | undefined {
  const rules = objective.waitWhile === undefined ? [] : 'quest' in objective.waitWhile ? [objective.waitWhile] : objective.waitWhile;
  return rules.find(r => {
    const other = state[r.quest];
    return other?.status === 'active' && (other.step ?? 0) >= r.steps[0] && (other.step ?? 0) <= r.steps[1];
  })?.lines;
}

/** 단계를 마칠 때 주는 중간 보상 */
export interface StepReward {
  xp?: number;
  gold?: number;
  items?: Array<{ id: ItemId; count: number }>;
  gear?: GearId[];
}

/**
 * 큰 퀘스트 안의 작은 단락. steps는 이 단락에 든 단계 수로, 앞에서부터 차례로 나눈다
 * (모든 단락의 steps를 더하면 퀘스트의 단계 수와 같다). 퀘스트 일지가 이것으로 작은 단락을 보여 준다.
 */
export interface QuestSection { title: string; steps: number }

/** 단계 범위별 진행 안내 (steps: [처음, 끝] 단계 번호) */
export interface StepReminder { steps: readonly [number, number]; lines: DialogueLine[] }

/** 이야기의 한 지점: quest가 step 단계(0부터)에 이른 때부터 */
export interface QuestMoment { readonly quest: QuestId; readonly step: number }

/** 이 지점에 이르렀거나 이미 지났는지 */
export function reachedMoment({ quest, step }: QuestMoment, state: QuestState): boolean {
  const progress = state[quest];
  return !!progress && (progress.status === 'done' || (progress.step ?? 0) >= step);
}

/** 앞서 ifDone 퀘스트를 끝냈거나 ifReached 지점에 이르렀으면 기본 대사 대신 쓰는 대사 (앞의 것이 먼저) */
export type LineVariant = { lines: DialogueLine[] } & ({ ifDone: QuestId } | { ifReached: QuestMoment });

/** variants 중 조건이 맞는 첫 대사, 없으면 기본 대사 */
export function pickLines(base: DialogueLine[], variants: LineVariant[] | undefined, state: QuestState): DialogueLine[] {
  return variants?.find(v => 'ifDone' in v ? state[v.ifDone]?.status === 'done' : reachedMoment(v.ifReached, state))?.lines ?? base;
}

export interface QuestDef {
  id: QuestId;
  title: string;
  /** 퀘스트를 주는 사람. 완료 대상은 turnIn이 없으면 이 사람이다. */
  giver: NpcId;
  /** 이 퀘스트를 끝내야 받을 수 있다 */
  requires?: QuestId;
  /** 진행 중인 특정 퀘스트의 최소 단계(minStep 이상이거나 완료 시 해금) */
  requiresStep?: { quest: QuestId; minStep: number };
  /**
   * 이 퀘스트가 이 단계에 이르거나 끝나면 더는 받을 수 없다(받은 것은 그대로 이어 간다).
   * 4장 서브: 행렬이 재너미 역참을 떠나면(서리 수레 단계 1) 브람과 오르사가 맡기던 일도 사라진다.
   */
  closesAt?: QuestMoment;
  /**
   * 서브 의뢰: 이 퀘스트가 끝날 때까지 받지 않았으면 그때 저절로 받는다(그 뒤로는 의뢰인에게 말을 걸 수 없을 때.
   * 서브 10: 조안은 다시 뜨는 배가 끝나면 동료가 된다). 완료 대사 뒤에 의뢰 대사가 이어진다.
   */
  lateAccept?: QuestId;
  /** 메인 스토리 퀘스트인지 */
  main?: boolean;
  /** 1장 첫날(수확제 시작 전)에만 받고 진행할 수 있는 일상 서브 의뢰인지 */
  dayOnly?: boolean;
  objective: QuestObjective;
  /** 여러 목표를 차례로 수행한다. objective는 첫 목표와 같다. */
  steps?: QuestObjective[];
  /** 큰 퀘스트의 작은 단락 (3장부터). 없으면 퀘스트 하나가 작은 단락 하나다. */
  sections?: QuestSection[];
  /** 보고할 사람. 생략하면 의뢰인. */
  turnIn?: NpcId;
  /** 마지막 대화 대상에게 목표 달성과 보고를 한 번에 처리한다. */
  completeOnTarget?: boolean;
  /**
   * 초반 전투 수련(story/tutorial.ts). 예전 저장이 이미 이보다 뒤의 메인 퀘스트를 하고 있으면
   * 끝낸 것으로 친다(parseQuests). 다시 돌아가 배우게 하지 않는다.
   */
  tutorial?: boolean;
  /**
   * 게임이 나온 뒤에 이야기 중간에 끼워 넣은 메인 퀘스트. 예전 저장이 이미 이보다 뒤의 메인을 하고 있으면
   * 수련(tutorial)처럼 끝낸 것으로 친다. 지나온 장의 일을 다시 시키지 않는다.
   */
  insertedLater?: boolean;
  /**
   * 메인 퀘스트의 이 단계 동안 이 사람들은 서브 의뢰 이야기를 하지 않는다(제안·목표·완료·머리 위 표시 모두).
   * 「셋이서 만드는 등불」: 리네아가 곁에 있는데 시아가 리네아 몰래 준비하는 선물 이야기를 꺼내지 않게 한다.
   */
  holdsSubs?: { npcs: readonly NpcId[]; steps: readonly [number, number] };
  confirm?: boolean;
  rewardXp: number;
  rewardGold?: number;
  rewardItems?: Array<{ id: ItemId; count: number }>;
  /** 마치면서 건네는 물건: 가방에서 빠진다 (8장 「두 번째 벼림」의 석주의 심) */
  handsOver?: readonly ItemId[];
  /** 보상 장신구 (가방에 들어간다) */
  rewardGear?: GearId[];
  /** 보상 칸 승급 (1장 완료 '도란의 검' 등 스토리 이벤트 전용: 지정 칸을 최소 targetRank까지 무료 승급) */
  rewardPromote?: Array<{ slot: EnhanceSlotId; targetRank: number }>;
  /** 보상 칸 강화 (무료로 levels만큼 +강화. 1장 서브 '담금질 재료') */
  rewardEnhance?: Array<{ slot: EnhanceSlotId; levels: number }>;
  /**
   * 회복 물약 병 보상: refill은 가득 채우기, charges는 최대 횟수, heal은 퀘스트 완료로 더해지는 한 모금의 회복량.
   * 이야기가 진행되며 병을 키울 때 쓴다.
   */
  rewardFlask?: { refill?: boolean; charges?: number; heal?: number; subject?: string; illustration?: string };
  /** 보상 기술 (entities/skills.ts). 비어 있는 첫 기술 칸에 들어간다. */
  rewardSkill?: SkillId;
  offer: DialogueLine[];
  /** ifDone·ifReached 조건에 맞으면 offer 대신 쓰는 제안 대사 */
  offerIf?: LineVariant[];
  /** 진행 중에 퀘스트를 준 사람에게 말을 걸면 */
  reminder: DialogueLine[];
  /** 의뢰인과 보고 대상이 다를 때, 대화 상대 자신의 진행 안내. */
  remindersByNpc?: Partial<Record<NpcId, DialogueLine[]>>;
  /**
   * 단계에 따라 달라지는 진행 안내. 이 사람이 여기 있으면 remindersByNpc 대신 이것만 본다:
   * 지금 단계가 steps 범위(처음·끝 포함) 안일 때만 그 대사를 하고, 범위 밖이면 안내하지 않는다
   * (아직 부탁받지 않은 일을 재촉하거나, 끝난 일을 다시 시키지 않게).
   */
  remindersByStep?: Partial<Record<NpcId, StepReminder[]>>;
  /** talk 목표: 그 사람에게 말을 걸었을 때 */
  target?: DialogueLine[];
  /** ifDone 퀘스트를 끝냈으면 target 대신 쓰는 대사 */
  targetIf?: LineVariant[];
  done: DialogueLine[];
}

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const line = (npc: NamedNpcId, speaker: string, text: string): DialogueLine => ({ speaker, portrait: npc, text });
const ruan = (text: string) => line('ruan', '루안', text);
const fern = (text: string) => line('fern', '페른', text);
const dor = (text: string): DialogueLine => ({ speaker: '도르', portrait: 'dor', text });
const evan = (text: string): DialogueLine => ({ speaker: '에반', portrait: 'evan', text });
const marta = (text: string): DialogueLine => ({ speaker: '마르타', portrait: 'marta', text });
const finn = (text: string): DialogueLine => ({ speaker: '핀', portrait: 'finn', text });
const daughter = (text: string): DialogueLine => ({ speaker: '어부의 딸', portrait: 'fisher-daughter', text });
const herbalist = (text: string): DialogueLine => ({ speaker: '약초 가게 할머니', portrait: 'herbalist-elder', text });
const miller = (text: string): DialogueLine => ({ speaker: '방앗간 젊은이', portrait: 'mill-apprentice', text });
const innWife = (text: string): DialogueLine => ({ speaker: '핀의 어머니', portrait: 'innkeeper-wife', text });
const fisher = (text: string): DialogueLine => ({ speaker: '나루 어부', portrait: 'ferry-fisher', text });
const angler = (text: string): DialogueLine => ({ speaker: '낚시 노인', portrait: 'fishing-elder', text });
const innkeeper = (text: string): DialogueLine => ({ speaker: '여관 주인', portrait: 'fog-innkeeper', text });
const morgan = (text: string): DialogueLine => ({ speaker: '모르간', portrait: 'morgan', text });
const ringer = (text: string): DialogueLine => ({ speaker: '종을 울리던 사내', portrait: 'bell-ringer', text });
const narrate = (speaker: string, text: string, illustration?: DialogueLine['illustration']): DialogueLine =>
  ({ speaker, text, ...(illustration ? { illustration } : {}) });
const line2 = (portrait: DialogueLine['portrait'], speaker: string, text: string): DialogueLine => ({ speaker, portrait, text });
const enokLine = (text: string): DialogueLine => ({ speaker: '에녹', portrait: 'enok', text });
const basqueLine = (text: string): DialogueLine => ({ speaker: '바스크', portrait: 'basque', text });
const arinLine = (text: string): DialogueLine => ({ speaker: '아린', portrait: 'arin', text });
const donaLine = (text: string): DialogueLine => ({ speaker: '도나', portrait: 'dona', text });
/** 리네아가 이미 매일 일지를 쓰고 있다는 것을 시온이 안 때: 버들목에서 리네아의 편지를 읽은 뒤 */
const LINEA_KEEPS_DIARY: QuestMoment = { quest: 'river-end-promise', step: 4 };
const innLine = (text: string): DialogueLine => ({ speaker: '여관 주인', portrait: 'willow-innkeeper', text });
const renLine = (text: string): DialogueLine => ({ speaker: '렌', portrait: 'ren', text });
// 연못골: 카야와 오델은 전용 초상화가 있다.
const kayaLine = (text: string): DialogueLine => ({ speaker: '카야', portrait: 'kaya', text });
const odelLine = (text: string): DialogueLine => ({ speaker: '오델', portrait: 'odel', text });
// 4장 (story/chapterFour.ts).
const bramLine = (text: string): DialogueLine => ({ speaker: '브람', portrait: 'bram', text });
const pioLine = (text: string): DialogueLine => ({ speaker: '피오', portrait: 'pio', text });
const desertLine = (text: string): DialogueLine => ({ speaker: '굶주린 탈영병', portrait: 'deserter-a', text });
// 4장 메인 2의 사람들
const gordLine = (text: string): DialogueLine => ({ speaker: '고드', portrait: 'gord', text });
const tomaLine = (text: string): DialogueLine => ({ speaker: '토마', portrait: 'toma', text });
const hannaLine = (text: string): DialogueLine => ({ speaker: '한나', portrait: 'hanna', text });
const orsaLine = (text: string): DialogueLine => ({ speaker: '오르사', portrait: 'orsa', text });
/** 13장: 늙은 석공은 말할 때 초상화를 보여 준다. */
const quarryLine = (speaker: string, text: string): DialogueLine =>
  ({ speaker, text, ...(speaker === '늙은 석공' ? { portrait: 'old-mason' } : {}) });
/** 13장 메인 1의 첫 대화. 석공이 시온을 알아보는 한 줄(할머니의 답장을 전했으면)만 달라진다. */
function departureLines(...greeting: DialogueLine[]): DialogueLine[] {
  const kairen = (text: string) => line2('kairen', '카이렌', text), mason = (text: string) => line2('graben-mason', '석공', text);
  return [
    { ...kairen('명령서를 쓴 날과 받은 날이 사흘 어긋납니다.'), illustration: 'graben-sealed-order' },
    hero('사흘이요? 이거, 통금 밤에 게시판 밑에 떨어져 있었어요. 이것도 사흘 늦은 거던데.'),
    kairen('제 부관이 찾던 것입니다. 늦게 온 명령서마다 날짜가 적힌 귀퉁이를 떼어 모으고 있습니다. 제가 부탁했습니다.'),
    hero('베껴 두면 안 돼요?'),
    kairen('베낀 것은 증거가 되지 않습니다.'),
    line2('iris', '이리스', '명령서를 찢어도 돼요?!'),
    kairen('금하는 조항을 찾아보았습니다. 없었습니다. 어디서 사흘이 걸렸는지, 청사에 기록도 청해 두었습니다.'),
    mason('단장님! 제가 낸 신고, 답 왔어요?'),
    ...greeting,
    kairen('어떤 신고입니까.'),
    mason('사흘 전에 냈는데요! 바위 협곡 채석장에 간 다섯이 안 돌아왔다고요.'),
    narrate('성문 광장', '명령서를 뒤집자, 얇은 종이 한 장이 뒤에 붙어 있다.'),
    kairen('…여기 있습니다. 지금 읽었습니다.'),
    kairen('바로 출발합니다. 이리스 경, 물과 빵을 챙기십시오.'),
    mason('저도 갈게요. 거기 돌은 제가 알아요.'),
  ];
}
const keeperLine = (text: string): DialogueLine => ({ speaker: '주막 주인', portrait: 'tavern-keeper', text });
/** 14장 서브 「국자 하나 반」: 이리스가 들려주는 숟가락 이야기 */
const LADLE_TALK: readonly DialogueLine[] = [
  hero('이리스, 솥뚜껑에 "소금은 한 숟갈"이라고 쓰여 있던데.'),
  line2('iris', '이리스', '응, 어머니가 써 놓으신 거. 우리 집 국은 원래 안 짰어.'),
  hero('…그럼 왜?'),
  line2('iris', '이리스', '그 숟가락이 부러졌거든. 십 년도 더 됐나. 그다음부터 아버지는 국자로 떠. 듬뿍, 하나 반.'),
  hero('하나 반은 어디서 나온 거야?'),
  line2('iris', '이리스', '한 번 뜨고, "모자란가" 하고 반 더. 매번.'),
];
/** 14장: 해받이 마을의 요른과 노라. */
const sunLine = (speaker: '요른' | '노라', text: string): DialogueLine =>
  ({ speaker, portrait: speaker === '요른' ? 'jorn' : 'nora', text });
const razenLine = (text: string): DialogueLine => ({ speaker: '라젠', portrait: 'razen', text });
const mirelLine = (text: string): DialogueLine => ({ speaker: '미렐', portrait: 'mirel', text });
const priestLine = (text: string): DialogueLine => ({ speaker: '순례 사제', portrait: 'lily-priest', text });
const gatekeeperLine = (text: string): DialogueLine => ({ speaker: '치유원 문지기', portrait: 'hospice-gatekeeper', text });
const abbessLine = (text: string): DialogueLine => ({ speaker: '수녀 원장', portrait: 'lily-abbess', text });
const examinerLine = (text: string): DialogueLine => ({ speaker: '검사 담당 수사', portrait: 'hospice-examiner', text });
const tessaLine = (text: string): DialogueLine => ({ speaker: '테사', portrait: 'tessa', text });
const forkPilgrimLine = (text: string): DialogueLine => ({ speaker: '순례자', portrait: 'fork-pilgrim', text });
const gorgePilgrimLine = (text: string): DialogueLine => ({ speaker: '순례자', portrait: 'gorge-pilgrim', text });
const gorgeGrandmaLine = (text: string): DialogueLine => ({ speaker: '순례자 할머니', portrait: 'gorge-grandma', text });

/**
 * 6장 메인 2의 재회 대사. 일지를 보이는 한 줄만 공책이 어디서 났는지(「리네아의 첫 잉크」를 했는지)에 따라 다르다.
 * 줄 수와 순서는 world/stages/lineaFirstLight.ts(리네아의 몸짓과 손끝의 빛)와 맞물린다.
 */
function lineaReunionLines(journalLine: string): DialogueLine[] {
  return [
    line('linea', '리네아', '…시온? 진짜 시온이네. 꿈인 줄 알았어.'),
    hero('다녀왔어, 리네아. 늦어서 미안해.'),
    { ...line('linea', '리네아', journalLine), illustration: 'linea-symptom-journal' },
    narrate('리네아의 집', '글씨는 뒤로 갈수록 크고 삐뚤다. 어떤 날은 세레나의 글씨가 대신 적혀 있다.', 'linea-symptom-journal'),
    line('linea', '리네아', '여기는 다 나으면 할 일. 첫 번째가 「셋이서 등불 띄우기」야.'),
    narrate('리네아의 집', '다음 장을 넘기려던 리네아가 손을 멈추고, 그 장을 슬며시 덮는다.'),
    line('linea', '리네아', '거긴 아직 비밀. 나도 잘 모르겠는 게 있어서.'),
    hero('리네아, 널 도와줄 치유사를 찾았어. 하얀 샘에 네 자리도 비워 뒀대. 같이 가자.'),
    line('linea', '리네아', '…나, 이제 문 앞까지밖에 못 걷는데.'),
    hero('걷지 않아도 돼. 수레도, 배도 있어. 내가 끝까지 같이 갈게.'),
    line('linea', '리네아', '그럼… 갈래. 가고 싶—'),
    narrate('리네아의 집', '일지가 무릎 위로 미끄러진다. 리네아의 어깨가 심하게 떨리고, 잿빛 반점이 손목 위로 번진다.'),
    hero('리네아!'),
    narrate('리네아의 집', '시온이 떨리는 손을 붙잡는다. 맞닿은 손끝에서 옅은 빛이 스쳤다. 숨 한 번 쉴 만큼 짧게.'),
    narrate('리네아의 집', '떨림이 천천히 가라앉는다.'),
    line('linea', '리네아', '…시온, 방금 손이 되게 따뜻했어. 아픈 게 잠깐 멈춘 것 같아.'),
    hero('나도 모르겠어. …미렐 님처럼 그런 힘은 없을 텐데.'),
  ];
}

const DOCK_REMINDER = [line2('joan', '조안', '강길 끝 나루터는 마을 동쪽 끝이야. 잔교를 따라가면 돼.')];
const SERENA_AT_HEARTH = [
  narrate('시온의 집', '화덕 앞에서 누군가 등을 보인 채 냄비를 젓고 있다. 낯익은 콧노래.'),
  hero('(…엄마. 마을 분들께 먼저 인사드리고 오자. 그래야 오래 앉아 있을 수 있어.)'),
];

export const QUESTS: QuestDef[] = [
  {
    id: 'ruan-training', title: '마지막 수련', giver: 'ruan', main: true,
    objective: { label: '3단 콤보 마무리', need: 3, event: 'finisher' },
    rewardXp: 30,
    offer: [
      ruan('왔구나. 축제 전 마지막 수련이다.'),
      ruan('공격을 이어서 세 번째 일격까지 끝까지 휘둘러 봐라. 세 번이다.'),
      hero('네, 스승님.'),
    ],
    reminder: [ruan('세 번째 일격까지 멈추지 말고 이어라. 손목이 아니라 허리로 베는 거다.')],
    done: [ruan('좋다. 이제야 칼끝이 제대로 따라오는구나.')],
    tutorial: true,
  },
  {
    id: 'ruan-dodge', title: '몸을 빼는 법', giver: 'ruan', main: true, requires: 'ruan-training', tutorial: true,
    objective: { label: '회피 3번', need: 3, event: 'dodge' },
    rewardXp: 15,
    offer: [
      ruan('베는 것만큼 중요한 게 맞지 않는 거다. 칼을 쥔 채로 몸을 빼는 법을 익혀라.'),
      hero('그냥 뒤로 물러서면 안 돼요?'),
      ruan('발이 꼬인다. 상대가 몸을 움츠렸다가 덤벼드는 그 순간에 옆으로 빠지면, 넌 틈을 얻는다.'),
      ruan('여기서 세 번, 몸이 기억할 때까지 빠져 봐라.'),
    ],
    reminder: [ruan('발이 먼저다. 세 번 빠져 봐라.')],
    done: [ruan('좋아, 발이 가볍구나. 하지만 매번 피할 수는 없다.'), hero('숨 좀 차네요… 다음은 뭐예요?')],
  },
  {
    id: 'ruan-parry', title: '칼로 받아내기', giver: 'ruan', main: true, requires: 'ruan-dodge', tutorial: true,
    objective: { label: '적의 공격을 막기로 받아내기 (남쪽 들판의 슬라임)', need: 2, event: 'parry' },
    rewardXp: 30,
    offer: [
      ruan('피할 수 없을 땐 칼로 받아낸다. 덤벼드는 그 순간에 칼을 세우면, 힘은 흘러가고 상대는 무너진다.'),
      hero('칼이 부러지지는 않아요?'),
      ruan('너무 일찍 세우면 팔만 저리고 칼날도 상하지. 이건 혼자서는 못 익힌다. 남쪽 들판의 슬라임을 상대로 두 번 받아내 봐라.'),
      hero('알겠어요. 타이밍 맞춰서 두 번이죠? 다녀올게요!'),
    ],
    reminder: [ruan('들판의 슬라임이 덤벼드는 순간, 칼을 세워라. 두 번이다.')],
    done: [hero('스승님, 방금 칼끝에서 쨍하고 울리는 느낌이 났어요!'), ruan('받아냈구나. 칼끝이 울리는 그 느낌, 절대 잊지 마라.')],
  },
  {
    id: 'ruan-field', title: '들판의 슬라임', giver: 'ruan', main: true, requires: 'ruan-parry',
    objective: { label: '남쪽 들판의 슬라임', need: 5, event: 'kill', map: 'south-field', monster: 'slime' },
    rewardXp: 45, rewardGold: 50,
    offer: [
      ruan('이제 실전 감각을 익혀라. 남쪽 입구로 나가면 들판에 슬라임이 몰려 있다.'),
      ruan('다섯 마리를 잡고 돌아와. 덤벼들기 전에 몸을 움츠리면 피하거나 받아낼 때다.'),
      hero('네! 아까 익힌 대로 해 볼게요.'),
    ],
    reminder: [ruan('들판은 남쪽 입구 너머다. 다섯 마리, 잊지 마라.')],
    done: [hero('다섯 마리 정리하고 왔어요. 생각보다 몸이 잘 움직이던데요!'), ruan('멀쩡히 돌아왔구나. 잘했다. 으스대기엔 아직 이르다만.')],
  },
  {
    id: 'eila-potion', title: '약은 아끼지 말고', giver: 'ruan', main: true, requires: 'ruan-field', tutorial: true,
    turnIn: 'eila',
    objective: { label: '마을 북쪽 치유소의 에일라 찾아가기', need: 1, event: 'talk', npc: 'eila' },
    steps: [
      { label: '마을 북쪽 치유소의 에일라 찾아가기', need: 1, event: 'talk', npc: 'eila', lines: [
        line('eila', '에일라', '루안이 보냈구나. 어디 보자… 들판에서 긁힌 데가 그대로네. 좀 앉아 보렴.'),
        hero('아, 별로 안 따가워요. 금방 아물 텐데…'),
        line('eila', '에일라', '말대꾸하지 말고. 싸우다 다치면 참지 말고 물약을 마시렴. 이 병엔 두 번 마실 만큼 들어 있어.'),
        line('eila', '에일라', '다 비우면 치유소로 오렴. 치료해 주면서 병도 가득 채워 줄게.'),
        hero('와, 이 병 제가 들고 다녀도 돼요? 고맙습니다, 선생님!'),
        line('eila', '에일라', '고맙긴. 지금 한 모금 마셔 보렴. 맛도 좀 알고 있어야지. 마시고 나면 다시 말 걸고.'),
      ] },
      { label: '물약 마셔 보기', need: 1, event: 'item' },
    ],
    rewardXp: 23, rewardFlask: { refill: true },
    offer: [ruan('그래도 들판을 돌고 왔으니 에일라에게 가서 상처를 보여라. 약 쓰는 법도 배워 두고. 치유소는 마을 북쪽이다.')],
    reminder: [ruan('치유소의 에일라에게 가 봐라. 마을 북쪽이다.')],
    remindersByNpc: { eila: [line('eila', '에일라', '아프기 전에 한 모금 마셔 보렴. (물약 버튼으로 사용)')] },
    done: [hero('으… 생각보다 꽤 쓰네요. 그래도 긁힌 데가 금방 가라앉는 것 같아요.'), line('eila', '에일라', '잘했어. 마신 만큼은 다시 채워 뒀단다. 물약은 아끼다 쓰러지면 소용없어.')],
  },
  {
    id: 'vernel-resonance', title: '칼끝의 울림', giver: 'eila', main: true, requires: 'eila-potion', tutorial: true,
    turnIn: 'ruan',
    objective: { label: '광장의 베르넬에게 이야기 듣기', need: 1, event: 'talk', npc: 'vernel' },
    steps: [
      { label: '광장의 베르넬에게 이야기 듣기', need: 1, event: 'talk', npc: 'vernel', lines: [
        line('vernel', '베르넬', '루안에게 들었어. 칼로 공격을 받아낼 때 칼끝이 울린다고.'),
        line('vernel', '베르넬', '옛 기록에 그런 울림을 구슬 다섯 개만큼 모아 몸에 두르는 검사들 얘기가 있어. 가득 차면 잠깐 동안 더 세게 베고 덜 다친대.'),
        hero('그게 정말 돼요?'),
        line('vernel', '베르넬', '해 보면 알겠지. 마침 네 칼끝에 울림이 가득해 보이는데? 한번 끌어내 보고 루안에게 들려줘.'),
        hero('네, 지금 한번 시험해 볼게요.'),
      ] },
      { label: '공명 써 보기', need: 1, event: 'resonance' },
    ],
    rewardXp: 30,
    offer: [line('eila', '에일라', '그러고 보니 베르넬이 너를 찾더구나. 칼끝의 울림이 어쩌고 하던데. 광장에 있을 거야.')],
    reminder: [line('eila', '에일라', '베르넬은 광장에 있을 거야.')],
    remindersByNpc: { vernel: [line('vernel', '베르넬', '울림을 끌어내 봐. 써 보고 나면 루안에게도 들려줘.')] },
    done: [
      ruan('베르넬이 또 옛 기록 얘기를 했구나. …그래도 그 울림은 나도 안다. 함부로 믿지는 말고, 버릴 필요도 없다.'),
      hero('손끝에서 열기 같은 게 돌았어요. …조금 신기하네요.'),
    ],
  },
  {
    id: 'ruan-forest', title: '늘어난 마물', giver: 'ruan', main: true, requires: 'vernel-resonance',
    objective: { label: '서쪽 숲길의 마물', need: 5, event: 'kill', map: 'west-forest' },
    rewardXp: 60, rewardGold: 80,
    offer: [
      ruan('테온이 그러던데, 요즘 서쪽 숲길에 마물이 늘었다더라.'),
      ruan('축제 전에 한번 정리해 두자. 다섯 마리면 된다.'),
      hero('알겠습니다, 스승님. 제가 다녀올게요.'),
    ],
    reminder: [ruan('숲길은 마을 서쪽이다. 나무 사이에서 뒤를 조심해라.')],
    done: [
      hero('스승님, 숲길에 마물이 정말 평소보다 많았어요.'),
      ruan('…정말 많았나 보구나. 이맘때 이렇게 늘어난 적은 없었는데.'),
      ruan('수고했다. 축제라고 그냥 넘기기엔 찜찜하구나. 숲에서 본 걸 테온한테도 알려 줘라.'),
    ],
  },
  {
    id: 'watch-report', title: '초소에 전할 소식', giver: 'ruan', main: true, requires: 'ruan-forest',
    turnIn: 'teon', completeOnTarget: true,
    objective: { label: '남쪽 입구의 테온에게 숲의 상황 전하기', need: 1, event: 'talk', npc: 'teon' },
    rewardXp: 23,
    offer: [ruan('테온은 남쪽 입구에 있을 거다. 나는 마을 안쪽을 둘러보마.')],
    reminder: [ruan('테온한테 네가 본 대로만 말해 줘라. 괜히 겁주지는 말고.')],
    target: [
      hero('테온, 숲에 마물이 평소보다 많았어. 스승님도 신경이 쓰이신대.'),
      line('teon', '테온', '역시 그랬구나… 내가 들은 것보다 많네. 입구 경계를 더 살필게. 넌 잠깐 축제 준비를 도와줄래?'),
      hero('응, 알겠어. 남쪽 입구 잘 부탁해.'),
    ],
    done: [line('teon', '테온', '로제타 아주머니가 리네아에게 보낼 등불 재료를 챙겨 두셨어.')],
  },
  {
    id: 'festival-supplies', title: '축제를 밝힐 준비', giver: 'teon', main: true, requires: 'watch-report',
    turnIn: 'linea', completeOnTarget: true,
    objective: { label: '여관의 로제타에게 등불 재료 받기', need: 1, event: 'talk', npc: 'rosetta' },
    steps: [
      { label: '여관의 로제타에게 등불 재료 받기', need: 1, event: 'talk', npc: 'rosetta', lines: [
        line('rosetta', '로제타', '어머, 시온! 마침 잘 왔네. 등불 종이랑 끈, 여기 묶어 뒀어.'),
        hero('냄새가 엄청 좋은데요? 벌써 잔치 국 끓이세요?'),
        line('rosetta', '로제타', '눈치 빠르네. 저녁 전엔 국물도 못 얻어먹으니 침부터 닦고!'),
        line('rosetta', '로제타', '참, 종이 모서리 안 구겨지게 가슴에 안고 가렴. 리네아가 꼼꼼하잖니.'),
        hero('알겠어요, 안 구겨지게 조심해서 갈게요.'),
      ] },
      { label: '마을 북쪽의 리네아에게 등불 재료 전달하기', need: 1, event: 'talk', npc: 'linea', lines: [
        line('linea', '리네아', '어, 시온! 테온이 보냈구나. 로제타 아주머니가 챙겨 주신 거지?'),
        hero('응, 종이 구겨지지 말라고 신신당부하시더라. 봐, 멀쩡하지?'),
        line('linea', '리네아', '오, 진짜네? 웬일이야, 시온이 심부름을 멀쩡하게 해 오고.'),
        hero('작년에 한 번 엎은 걸 아직까지 얘기할 거야?'),
        line('linea', '리네아', '평생 얘기할 건데? 후후, 고마워. 이것만 달면 장식은 거의 끝이야.'),
      ] },
    ],
    rewardXp: 30,
    offer: [line('teon', '테온', '여관에서 재료를 받아 리네아에게 전해 줘. 난 초소를 지키고 있을게.')],
    reminder: [line('teon', '테온', '여관의 로제타 아주머니에게 먼저 들러 봐.')],
    done: [line('linea', '리네아', '아, 시아도 아까 와서 돕는 중이야. 창문 끈이 헐겁다고 또 자기가 묶겠다네.'), hero('그 녀석, 묶는 거라면 못 참고 달려들지.')],
  },
  {
    id: 'sia-knot', title: '풀리지 않는 매듭', giver: 'linea', main: true, requires: 'festival-supplies',
    completeOnTarget: true,
    objective: { label: '마을 북쪽의 시아에게 창문 끈 이야기 듣기', need: 1, event: 'talk', npc: 'sia' },
    steps: [
      { label: '마을 북쪽의 시아에게 창문 끈 이야기 듣기', need: 1, event: 'talk', npc: 'sia', lines: [line('sia', '시아', '언니 집 창문 끈이 헐거워졌네. 잠깐만, 내가 묶을게.'), { speaker: '로웬 마을', text: '시아는 끈을 두 번 감고, 끝을 안쪽에 숨겨 단단히 묶었다.' }, hero('또 네 방식으로 묶었네.'), line('sia', '시아', '이렇게 해야 바람이 불어도 안 풀리지. 오빠는 맨날 대충 묶잖아.'), line('sia', '시아', '언니, 등불은 나중에 같이 띄우자.')] },
      { label: '리네아와 매듭 이야기 나누기', need: 1, event: 'talk', npc: 'linea', lines: [line('linea', '리네아', '어릴 때부터 시아가 묶어 주면 안 풀리더라. 이젠 누가 묶었는지 보기만 해도 알겠어.'), hero('맞아. 끝을 꼭 안쪽에 숨겨 놓지.')] },
    ],
    rewardXp: 23,
    offer: [line('linea', '리네아', '시아에게 말 좀 걸어 줘. 오빠한테도 자랑하고 싶어 하던데.')],
    reminder: [line('linea', '리네아', '시아가 창문 끈을 어떻게 묶었는지 물어봐.')],
    // 끝 대사는 이어지는 「셋이서 만드는 등불」의 의뢰가 맡는다.
    done: [],
  },
  {
    // 사람 자리·마물·살펴보는 자리는 story/threeLanterns.ts
    id: 'three-lanterns', title: '셋이서 만드는 등불', giver: 'linea', main: true, requires: 'sia-knot', insertedLater: true,
    completeOnTarget: true,
    holdsSubs: { npcs: ['sia', 'linea'], steps: [0, 6] },
    objective: { label: '동문 밖 개울 입구에서 시아 만나기', need: 1, event: 'talk', npc: 'sia' },
    steps: [
      { label: '동문 밖 개울 입구에서 시아 만나기', need: 1, event: 'talk', npc: 'sia', lines: [
        line('sia', '시아', '여기 어릴 때 오빠가 빠진 데다!'),
        hero('네가 밀었잖아.'),
        line('linea', '리네아', '내가 봤어. 시아가 밀었어.'),
        line('sia', '시아', '언니는 누구 편이야!'),
        line('linea', '리네아', '시온, 가늘고 잘 휘는 버들가지면 돼. 우린 여기서 기다릴게. 병사 아저씨도 보이니까 걱정 마.')] },
      { label: '개울 물가에서 버들가지 꺾기', need: 1, event: 'inspect', spot: 'lantern-twigs', map: 'east-stream' },
      { label: '큰 나무 그늘에서 가지 묶기', need: 1, event: 'inspect', spot: 'lantern-bundle', map: 'east-stream' },
      { label: '가지를 채 간 깜빡이 요정 쫓기', need: 3, event: 'kill', map: 'east-stream', monster: 'blink-fairy' },
      { label: '돌 파수꾼이 도는 길목에서 떨어진 가지 줍기', need: 1, event: 'inspect', spot: 'lantern-dropped', map: 'east-stream' },
      { label: '개울 입구의 시아에게 돌아가기', need: 1, event: 'talk', npc: 'sia', lines: [
        hero('다 찾았어. 둘은 멀쩡한데, 하나는 푹 젖었어.'),
        line('sia', '시아', '그거 내가 할래.'),
        hero('젖어서 불이 잘 안 붙을 텐데.'),
        line('sia', '시아', '말리면 되지! 오빠가 찾아온 거잖아.'),
        line('sia', '시아', '…방금 누가 나 불렀어?'),
        line('linea', '리네아', '아니? 물소리 아니야?'),
        line('sia', '시아', '그런가. 가자, 나 배고파!')] },
      { label: '리네아와 등불 뼈대 묶기', need: 1, event: 'talk', npc: 'linea', lines: [
        line('linea', '리네아', '시온, 그렇게 묶으면 올라가다 다 풀려.'),
        line('sia', '시아', '줘 봐. 두 번 감고, 끝은 안쪽으로. 오빠 종이는 내가 붙여 놓을게. 완성은 이따 봐!'),
        hero('이상하게 붙이지 마.'),
        line('sia', '시아', '걱정 마. 제일 멋지게 할 거야.')] },
    ],
    rewardXp: 60, rewardGold: 40,
    offer: [
      line('linea', '리네아', '…아, 큰일 났다! 이따 우리가 띄울 하늘 등불 말이야. 뼈대로 쓸 가지가 셋 모자라. 하필 우리 셋 거야.'),
      line('sia', '시아', '내가 세 번이나 셌는데!'),
      line('linea', '리네아', '네가 다른 집 거부터 나눠 줬잖아.'),
      line('sia', '시아', '…그건 착한 거잖아.'),
      hero('개울가 버들가지면 되지? 내가 꺾어 올게. 둘은 동문 병사가 보이는 데서 기다려.'),
      line('sia', '시아', '좋아! 우리 먼저 가 있을게!'),
    ],
    reminder: [line('linea', '리네아', '가늘고 잘 휘는 버들가지면 돼. 개울 물가에 많아.')],
    remindersByStep: {
      linea: [
        { steps: [0, 0], lines: [line('linea', '리네아', '왔구나! 시아가 저기서 뭘 떠올렸는지 자꾸 웃어.')] },
        { steps: [1, 2], lines: [line('linea', '리네아', '가늘고 잘 휘는 버들가지면 돼. 물가에서 꺾어서 큰 나무 그늘에서 묶어 와.')] },
        { steps: [3, 3], lines: [line('linea', '리네아', '요정들이 아직 큰 나무 근처에 있어. 조심해, 시온!')] },
        { steps: [4, 4], lines: [line('linea', '리네아', '요정 하나가 돌 파수꾼이 도는 쪽으로 날아가더라. 거기 떨어뜨렸을지도 몰라. 지나간 틈에 조심해서 주워 와.')] },
        { steps: [5, 5], lines: [line('linea', '리네아', '다 찾았어? 시아한테 보여 줘. 아까부터 발을 동동 굴렀어.')] },
      ],
      sia: [
        { steps: [1, 2], lines: [line('sia', '시아', '제일 예쁜 가지로 부탁해! 내 거니까!')] },
        { steps: [3, 4], lines: [line('sia', '시아', '내 등불! 요정 거 아니란 말이야!')] },
        { steps: [6, 6], lines: [line('sia', '시아', '얼른 묶자! 언니가 묶는 법 알려 준대. 나는 벌써 알지만!')] },
      ],
    },
    done: [line('linea', '리네아', '아, 헤르만 촌장님이 등불대를 세울 일손을 찾으시더라. 우린 마저 할 테니 가 볼래?')],
  },
  {
    id: 'harvest-help', title: '수확제 일손', giver: 'herman', main: true, requires: 'three-lanterns',
    turnIn: 'herman', completeOnTarget: true,
    objective: { label: '촌장의 집 앞 헤르만에게 일손 돕겠다고 말하기', need: 1, event: 'talk', npc: 'herman' },
    steps: [
      { label: '촌장의 집 앞 헤르만에게 일손 돕겠다고 말하기', need: 1, event: 'talk', npc: 'herman', lines: [
        line('herman', '헤르만', '오, 시온이 왔구먼. 광장에 등불대를 세우는데 걸쇠가 모자라고 초도 다 떨어졌네.'),
        line('herman', '헤르만', '대장간의 도란에게 걸쇠를, 잡화점의 메리나에게 초를 받아다 주겠나? 값은 내가 미리 치러 두었네.'),
        hero('맡겨 주세요, 촌장님.')] },
      { label: '대장간의 도란에게 등불 걸쇠 받기', need: 1, event: 'talk', npc: 'doran', lines: [
        line('doran', '도란', '걸쇠? 벌써 다 두들겨 놨지! 올해는 바람에 떨어지는 등불이 하나도 없을 거다.'),
        line('doran', '도란', '작년엔 내가 사다리에서 떨어졌다는 얘기는 하지 마라. 에일라가 아직도 놀린다고.'),
        hero('하하, 알겠어요. 걸쇠 잘 전해 드릴게요, 아저씨.')] },
      { label: '잡화점의 메리나에게 초 받기', need: 1, event: 'talk', npc: 'merina', lines: [
        line('merina', '메리나', '촌장님 초 말이지? 여기, 오래 타는 걸로 골라 뒀어.'),
        line('merina', '메리나', '등불 띄울 때 리네아랑 시아 옆자리는 비워 둬. 그 둘, 매년 너 기다리잖아.'),
        hero('…알았어요.')] },
      { label: '촌장의 집 앞 헤르만에게 걸쇠와 초 전하기', need: 1, event: 'talk', npc: 'herman', lines: [
        line('herman', '헤르만', '이걸로 등불대는 다 세웠군. 수고했네.'),
        line('herman', '헤르만', '내가 너만 할 때는 이 축제가 일 년 중 제일 기다려졌지. 오늘 밤은 모두 웃을 수 있으면 좋겠구먼.')] },
    ],
    rewardXp: 38, rewardGold: 40,
    offer: [hero('촌장님 댁에 들러 볼까. 손이 모자라시다던데.')],
    reminder: [line('herman', '헤르만', '도란에게 걸쇠를, 메리나에게 초를 받아 오게.')],
    done: [
      line('herman', '헤르만', '그런데 테온이 입구 쪽이 어수선하다더군. 해 지기 전에 한 번만 살펴봐 주겠나? 그다음엔 여관의 로제타에게 가 보게. 잔치 상을 차리고 있을 걸세.'),
      hero('네, 촌장님. 입구부터 보고 여관에 들를게요.'),
    ],
  },
  {
    id: 'evening-patrol', title: '해 질 무렵의 순찰', giver: 'herman', main: true, requires: 'harvest-help', turnIn: 'teon',
    objective: { label: '마을 남쪽 입구의 흔적 살펴보기', need: 1, event: 'inspect', spot: 'south-watch', map: 'village' },
    rewardXp: 30,
    offer: [hero('남쪽 입구부터 보고 테온한테 가자. 해 지기 전에.')],
    reminder: [line('herman', '헤르만', '입구를 살핀 뒤 테온에게 알려 주게. 너무 늦진 말고.')],
    remindersByNpc: { teon: [line('teon', '테온', '남쪽 입구 쪽이 좀 어수선해. 먼저 흔적을 살펴보고 와 줘. 여기서 기다릴게.')] },
    done: [hero('입구에 잿빛 나방이 모여 있었어. 이런 나방이 있었나?'), line('teon', '테온', '나도 처음 보네. 들판 쪽에서 계속 날아오는 것 같아.')],
  },
  {
    id: 'moth-trail', title: '잿빛 날갯가루', giver: 'teon', main: true, requires: 'evening-patrol', turnIn: 'teon',
    objective: { label: '남쪽 들판의 잿빛 나방 쫓아내기', need: 4, event: 'kill', map: 'south-field', monster: 'ashen-moth' },
    steps: [
      { label: '남쪽 들판의 잿빛 나방 쫓아내기', need: 4, event: 'kill', map: 'south-field', monster: 'ashen-moth' },
      { label: '들판의 나방이 모여 앉았던 풀숲 살펴보기', need: 1, event: 'inspect', spot: 'moth-nest', map: 'south-field' },
    ],
    rewardXp: 45,
    offer: [
      line('teon', '테온', '미안하지만 들판에 모인 놈들 좀 쫓아 줄래? 난 입구를 비울 수가 없어.'),
      line('teon', '테온', '가루를 뒤집어쓰면 몸이 무거워진대. 조심해.'),
      hero('알았어. 가루 조심해서 금방 쫓아내고 올게.'),
    ],
    reminder: [line('teon', '테온', '들판의 나방은 아직이야? 어디서 날아오는지도 봐 줘.')],
    done: [
      hero('나방이 앉았던 풀이 잿빛으로 바스러져 있었어. 불에 탄 것도 아닌데.'),
      line('teon', '테온', '바스러졌다고…? 축제가 끝나면 촌장님께 말씀드리자.'),
      line('teon', '테온', '오늘 밤은 내가 입구를 지킬게. 로제타 아주머니가 기다리셔.'),
      hero('응, 수고해. 이따 잔치 음식 좀 챙겨다 줄게.'),
    ],
  },
  {
    id: 'festival-eve', title: '축제 전야', giver: 'teon', main: true, requires: 'moth-trail',
    turnIn: 'rosetta', completeOnTarget: true, confirm: true,
    objective: { label: '광장에서 기다리는 시아에게 가기', need: 1, event: 'talk', npc: 'sia' },
    // 광장의 축제 놀이 (story/festivalGames.ts). 시아와 반딧불이 잡기만 하면 되고, 도란과 메리나의 놀이는 하고 싶은 만큼 한다.
    steps: [
      { label: '광장에서 기다리는 시아에게 가기', need: 1, event: 'talk', npc: 'sia', lines: [
        line('sia', '시아', '오빠! 반딧불이 많이 잡기, 지는 사람이 내일 설거지!'),
        hero('작년에도 졌으면서.'),
        line('sia', '시아', '작년엔 오빠가 발 걸었잖아! 자, 시작!')] },
      { label: '시아와 반딧불이 잡기', need: 1, event: 'inspect', spot: 'festival-fireflies', map: 'village', npc: 'sia',
        reward: { items: [{ id: 'sia-festival-ribbon', count: 1 }] } },
      { label: '준비를 마치고 여관의 로제타에게 말하기', need: 1, event: 'talk', npc: 'rosetta' },
    ],
    rewardXp: 23,
    offer: [
      line('teon', '테온', '광장에 벌써 놀이판이 벌어졌더라. 시아가 아까부터 너만 찾던데, 가서 좀 놀아 줘.'),
      line('teon', '테온', '다 놀았으면 로제타 아주머니께 준비됐다고 해. 그러면 잔치를 시작할 거야.')],
    reminder: [line('teon', '테온', '나는 여기 있어야 하니까, 오늘은 내 몫까지 즐겨 줘. 여관은 남동쪽이야.')],
    remindersByStep: { rosetta: [
      { steps: [0, 1], lines: [line('rosetta', '로제타', '시아가 광장에서 널 기다리던데? 잔치는 어디 안 가. 먼저 놀아 주고 오렴.')] }] },
    // 잔치 자체는 광장의 수확제 연출(story/festival.ts)에서 보여 준다.
    target: [line('rosetta', '로제타', '왔구나! 다들 광장에 모였어. 상은 다 차려 놨으니 어서 나가자.'), hero('네, 지금 갈게요.')],
    done: [],
  },
  {
    id: 'village-raid', title: '꺼져 가는 등불', giver: 'rosetta', main: true, requires: 'festival-eve', turnIn: 'ruan',
    objective: { label: '남쪽 입구로 들어온 권속 막기', need: 7, event: 'kill', map: 'village', encounter: 'village-raid' },
    steps: [
      { label: '남쪽 입구로 들어온 권속 막기', need: 7, event: 'kill', map: 'village', encounter: 'village-raid' },
      { label: '남쪽 입구의 테온 살피기', need: 1, event: 'talk', npc: 'teon', lines: [
        line('teon', '테온', '윽… 괜찮아, 긁힌 거야. 그보다 몇 놈이 여관 쪽 골목으로 빠졌어!'),
        line('teon', '테온', '그 골목에 아직 못 빠져나온 사람들이 있어. 시온, 부탁해!'),
        hero('알았어. 넌 여기서 버텨!')] },
      { label: '여관 앞 골목의 권속 막기', need: 3, event: 'kill', map: 'village', encounter: 'village-raid' },
      { label: '여관 안의 세레나 찾아가기', need: 1, event: 'talk', npc: 'serena', lines: [
        line('serena', '세레나', '시온! 무사했구나, 다친 데는 없니?'),
        hero('저 괜찮아요, 어머니! 시아는요?'),
        line('serena', '세레나', '엄마도 괜찮아. 그런데 시아가… 리네아랑 북쪽 집으로 먼저 갔어. 아직 못 내려왔는데.'),
        hero('제가 당장 데려올게요. 골목은 뚫어 놨으니까, 어머니는 사람들이랑 치유소로 가 계세요!'),
      ] },
      // 추적자 셋·잿빛 나방 셋을 막으면 1장 보스 부식의 집행자가 나타난다 (story/chapterOne.ts RAID_WAVES)
      { label: '마을 북쪽 길을 막은 권속과 부식의 집행자 물리치기', need: 7, event: 'kill', map: 'village-north', encounter: 'village-raid' },
      { label: '리네아의 집 옆 골목 살펴보기', need: 1, event: 'inspect', spot: 'north-alley', map: 'village-north' },
      { label: '마을 북쪽 치유소의 에일라에게 가기', need: 1, event: 'talk', npc: 'eila', lines: [
        line('eila', '에일라', '시온! …사람들이 북쪽 골목에서 리네아를 업어 왔어. 겉은 멀쩡한데 눈을 안 떠.'),
        line('eila', '에일라', '…시아는, 같이 없었대.'),
        hero('…시아가 없다고요? 리네아는… 깨어나는 거죠?'),
        line('eila', '에일라', '숨은 고르니까 너무 겁먹지 마. 내가 곁에 있을게. 지금 광장에 루안이 쓰러져 있대. 많이 다쳤다니까 먼저 가 보렴.'),
        hero('네… 리네아 잘 부탁드려요, 선생님.'),
      ] },
    ],
    rewardXp: 75,
    // 습격은 수확제 연출 끝에서 시작한다(연출의 대사가 이 퀘스트를 연다).
    offer: [],
    reminder: [line('rosetta', '로제타', '들어올 사람은 다 들어왔어! 다친 사람들은 북쪽 치유소로 갔고. 여긴 나한테 맡겨!')],
    remindersByStep: {
      rosetta: [
        { steps: [0, 3], lines: [line('rosetta', '로제타', '들어올 사람은 다 들어왔어! 다친 사람들은 북쪽 치유소로 갔고. 여긴 나한테 맡겨!')] },
        { steps: [4, 6], lines: [line('rosetta', '로제타', '여관은 남쪽 입구와 너무 가까워서 다들 여기로 옮겼어. 담요는 넉넉해!')] },
      ],
    },
    done: [
      ruan('더는 안 오는구나…. 사람들은?'),
      hero('스승님, 괜찮으세요?! …사람들은 거의 다 피했어요. 그런데 시아가 안 보여요. 리네아는 눈을 안 뜨고요.'),
      ruan('…나는 좀 앉아 있으마. 가라. 가족부터 찾아. 혼자 너무 멀리 나가지는 말고.'),
      hero('네… 스승님도 무리하지 마세요.'),
    ],
  },
  {
    id: 'missing-sia', title: '돌아오지 않은 동생', giver: 'ruan', main: true, requires: 'village-raid',
    turnIn: 'linea', completeOnTarget: true,
    objective: { label: '치유소의 세레나에게 시아 소식 묻기', need: 1, event: 'talk', npc: 'serena' },
    steps: [
      { label: '치유소의 세레나에게 시아 소식 묻기', need: 1, event: 'talk', npc: 'serena', lines: [
        hero('어머니… 시아, 혹시 이쪽으로 왔어요?'),
        line('serena', '세레나', '아니, 아직 안 왔어. 집에도 가 봤는데 아무도 없고….'),
        line('serena', '세레나', '혹시 숨어 있다가 나왔을지도 모르니까, 네가 집 앞을 한 번만 더 봐 줄래?'),
        hero('네, 금방 가 볼게요. 어머니, 너무 떨지 마세요… 제가 꼭 찾을게요.'),
      ] },
      { label: '마을 북쪽 시온의 집 앞에서 시아 찾아보기', need: 1, event: 'inspect', spot: 'home-search', map: 'village-north' },
      { label: '에일라에게 리네아가 어떤지 묻기', need: 1, event: 'talk', npc: 'eila', lines: [
        line('eila', '에일라', '눈은 떴어. 그런데 몸속에 뭔가가 남아서 갉아먹고 있구나. 상처를 낫게 해도 그것만 안 없어져.'),
        line('eila', '에일라', '독은 아니야. …권능에 당한 게 아니고서야, 이런 건 처음 봐.'),
        hero('그럼 제가 방법을 찾아 올게요. 시아도요. 꼭 데려올 거예요.'),
        line('eila', '에일라', '깨자마자 너부터 찾더구나. 오래는 말고, 잠깐만 들어가 보렴.'),
      ] },
      { label: '깨어난 리네아와 이야기 나누기', need: 1, event: 'talk', npc: 'linea', lines: [
        line('linea', '리네아', '시온… 왔어?'),
        hero('응, 나 왔어. 말 안 해도 돼. 누워 있어.'),
        line('linea', '리네아', '북쪽 골목에 그놈들이 몰려와서… 시아를 꼭 안고 있었는데, 숨이 안 쉬어졌어. 그다음은 기억이 안 나.'),
        line('linea', '리네아', '눈 떠 보니까 치유소였어. 시아는 없고…. 내가 안 놓쳤어야 했는데. 미안해, 시온.'),
        hero('네 잘못 아니야. …시아도 찾고, 너도 낫게 할 거야. 꼭.'),
      ] },
    ],
    rewardXp: 38,
    offer: [ruan('세레나한테 먼저 가 봐라. 집에도 들러 보고. 리네아는 에일라가 보고 있을 거다.')],
    reminder: [ruan('혼자 끙끙대지 마라. 마을 사람들한테 물어봐라.')],
    done: [hero('푹 쉬어. 금방 다시 올게.')],
  },
  {
    // 습격 다음 날: 돌아오지 않은 또 한 사람, 남문의 막내 병사 릭을 찾는다 (사람·자리·권속은 story/forestVoice.ts).
    id: 'forest-voice', title: '숲에서 들린 소리', giver: 'eila', main: true, requires: 'missing-sia', insertedLater: true,
    turnIn: 'serena', completeOnTarget: true,
    objective: { label: '남문 안 광장의 테온에게 돌아오지 않은 병사 묻기', need: 1, event: 'talk', npc: 'teon' },
    steps: [
      { label: '남문 안 광장의 테온에게 돌아오지 않은 병사 묻기', need: 1, event: 'talk', npc: 'teon', lines: [
        line('teon', '테온', '…두 명이야. 아직 안 돌아온 사람.'),
        hero('시아랑… 또 누구?'),
        line('teon', '테온', '릭. 우리 막내. 어젯밤에 추적자 몇 놈을 끌고 들판으로 뛰었어. 문 앞에 사람들이 있었거든.'),
        line('teon', '테온', '내가 가야 하는데, 다리가 말을 안 들어.'),
        hero('내가 갈게.'),
        line('teon', '테온', '시아는 북쪽이라며. 넌 그쪽부터 가야지.'),
        hero('북쪽 골목은 다 봤어. 릭은 어디로 갔는지 알잖아. 데려올 수 있는 사람부터 데려올게.')] },
      { label: '남쪽 들판에서 릭의 흔적 찾기', need: 1, event: 'inspect', spot: 'broken-spear', map: 'south-field' },
      { label: '들판을 뒤지는 부식의 추적자 물리치기', need: 3, event: 'kill', map: 'south-field', monster: 'corrosion-tracker' },
      { label: '서쪽 숲길에서 이어진 흔적 살펴보기', need: 1, event: 'inspect', spot: 'drag-marks', map: 'west-forest' },
      { label: '숲 안쪽에서 들리는 소리 따라가기', need: 1, event: 'inspect', spot: 'forest-voice', map: 'west-forest' },
      { label: '나무로 몰려오는 권속 막기', need: 6, event: 'kill', map: 'west-forest', reward: { xp: 40, gold: 30 } },
      { label: '나무 속에서 나온 릭과 이야기하기', need: 1, event: 'talk', npc: 'rick', lines: [
        rick('이 나무 속에 숨었는데, 놈들이 절 꺼내려고 발톱으로 계속 긁어 댔어요.'),
        rick('그러다 한밤중에 대부분 갑자기 돌아갔어요. 다친 놈들만 남아서… 무서워서 아침까지 못 나왔어요.'),
        hero('도망친 거야?'),
        rick('모르겠어요. 어두워서 어디로 갔는지도 못 봤어요.'),
        hero('…일단 돌아가자. 테온이 기다려. 걸을 수 있겠어?'),
        rick('네. …부축만 조금 해 주시면요.')] },
      { label: '테온에게 릭을 데려다주기', need: 1, event: 'talk', npc: 'teon', lines: [
        line('teon', '테온', '릭! 이 멍청아, 누가 혼자 뛰래!'),
        rick('대장님이 늘 사람들부터 지키라고….'),
        line('teon', '테온', '…그래. 잘했다. 잘했으니까, 다음엔 돌아오는 것까지 해.'),
        line('teon', '테온', '시온. 시아는…?'),
        hero('…못 찾았어.'),
        line('teon', '테온', '한 사람 데려왔잖아. 남은 한 사람도 꼭 데려올 거야, 너는.')] },
      { label: '치유소의 세레나에게 돌아가기', need: 1, event: 'talk', npc: 'serena', lines: [
        line('serena', '세레나', '신발이 흙투성이구나. 숲까지 갔니?'),
        hero('시아 목소리인 줄 알았어요. 그런데 아니었어요.'),
        line('serena', '세레나', '그 아이 어머니가 아까 여기서 울다 웃다 갔단다. 네 덕분이야.'),
        hero('우리 집은요?'),
        line('serena', '세레나', '엄마가 창가에 촛불을 켜 놨어. 시아가 오면 바로 보이게.')] },
    ],
    rewardXp: 90, rewardGold: 60, rewardItems: [{ id: 'antidote-herb', count: 2 }],
    offer: [
      line('eila', '에일라', '시온, 나가는 길에 테온에게 들러 주겠니? 어젯밤 들판으로 나간 병사 하나가 아직 안 돌아왔대.'),
      hero('…한 명 더 있었군요. 가 볼게요.')],
    reminder: [line('eila', '에일라', '테온은 남문 안쪽 광장에 있어. 다리를 다쳤는데도 자리를 안 뜨는구나.')],
    remindersByStep: {
      teon: [{ steps: [1, 6], lines: [line('teon', '테온', '릭은 남쪽 들판으로 뛰었어. …부탁한다, 시온.')] }],
      rick: [{ steps: [8, 8], lines: [rick('세레나 아주머니께도 걱정 끼쳐서 죄송하다고 전해 주세요.')] }],
    },
    done: [line('eila', '에일라', '…그나저나 시온. 헤르만 촌장님이 오래된 서신을 꺼내셨어. 이번 일과 관계가 있을지 모르겠다며 널 찾으시더구나.')],
  },
  {
    id: 'sealed-letter', title: '봉인된 서신', giver: 'eila', main: true, requires: 'forest-voice',
    turnIn: 'vernel', completeOnTarget: true,
    objective: { label: '헤르만에게 오래된 서신 이야기 듣기', need: 1, event: 'talk', npc: 'herman' },
    steps: [
      { label: '헤르만에게 오래된 서신 이야기 듣기', need: 1, event: 'talk', npc: 'herman', lines: [
        line('herman', '헤르만', '우리 집안이 대대로 지켜 온 서신일세. 때가 오면 열라고 했지. …이제 열어야겠네.'),
        hero('뭐라고 쓰여 있나요?'),
        line('herman', '헤르만', '허, 너무 오래된 글자라 나는 한 자도 못 읽겠네. 베르넬에게 보여 주겠나?'),
        hero('네, 바로 베르넬 씨께 보여 드릴게요.'),
      ] },
      { label: '베르넬에게 서신의 표식 보여 주기', need: 1, event: 'talk', npc: 'vernel',
        lines: [
          line('vernel', '베르넬', '글자는 하나도 모르겠어. 근데 이 표식은… 북쪽 유적에서 본 거랑 똑같아.'),
          line('vernel', '베르넬', '며칠 전에 들판에서도 이런 무늬 석판 조각이 나왔다던데. 우연치고는 좀….'),
          hero('유적에 가 보면 뭔가 알 수 있을까요?'),
        ],
        // 첫날 '이상한 돌조각'을 했으면 그때 받은 연구 메모로 같은 표식임을 알아본다.
        linesIf: [{ ifDone: 'vernel-tablet', lines: [
          line('vernel', '베르넬', '글자는 하나도 모르겠어. 근데 이 표식은…'),
          hero('(연구 메모를 꺼낸다) 이거… 그날 들판 석판에서 옮겨 적어 주신 거요.'),
          line('vernel', '베르넬', '…똑같아. 석판은 들판에서, 서신은 촌장님 집안에서 나왔는데 같은 표식이라니.'),
          line('vernel', '베르넬', '둘 다 마을을 처음 세운 사람이 남긴 걸까. 북쪽 유적 입구에도 같은 무늬가 있었거든.'),
          hero('유적에 가 보면 뭔가 알 수 있을까요?'),
        ] }] },
    ],
    rewardXp: 38,
    offer: [line('eila', '에일라', '촌장님께 가 보렴. 옛 글자면 베르넬이 알아볼지도 모르고.')],
    reminder: [line('eila', '에일라', '서신은 헤르만 촌장님이 갖고 계셔. 읽는 건 베르넬한테 물어보고.')],
    done: [
      line('vernel', '베르넬', '있을 거야. 근데 길이 무너져서 거기부터 뚫어야 해. 그건 내가 할게.'),
      hero('부탁할게요. 저는 그동안 리네아 곁에 있을게요.'),
      line('vernel', '베르넬', '아, 도란이 너 찾던데. 대장간 불이 밤새 안 꺼지더라.'),
      hero('도란 아저씨가요? 먼저 대장간에 들러 볼게요.'),
    ],
  },
  {
    id: 'first-sword', title: '도란의 검', giver: 'vernel', main: true, requires: 'sealed-letter',
    turnIn: 'doran', completeOnTarget: true,
    objective: { label: '대장간의 도란 찾아가기', need: 1, event: 'talk', npc: 'doran' },
    rewardXp: 30, rewardPromote: [{ slot: 'weapon', targetRank: 1 }],
    offer: [line('vernel', '베르넬', '대장간에 들러 봐. 도란은 말보다 망치가 먼저인 사람이니까.')],
    reminder: [line('vernel', '베르넬', '도란이 대장간에서 기다리고 있을 거야.')],
    target: [
      line('doran', '도란', '왔냐. …앉아라, 아니 서 있어도 되고.'),
      line('doran', '도란', '앞으로도 그런 밤을 견디려면, 네 손에 맞는 검이 있어야지. 밤새 두들겼다. 받아라.'),
      hero('이걸… 저한테요? 손잡이까지 딱 맞아요, 아저씨.'),
      line('doran', '도란', '언젠가 네 검 한 자루 두들겨 주겠다고 했잖냐. 생각보다 일찍 오긴 했다만.'),
      hero('…고맙습니다, 도란 아저씨. 평생 아껴 쓸게요.'),
      line('doran', '도란', '아, 에일라가 전해 달라더라. 리네아가 좀 안정돼서 이제 자기 집에서 쉬게 할 거래. 세레나랑 함께 옮긴다더군.'),
      hero('다행이다… 조금이라도 편히 쉴 수 있겠네요.'),
      line('doran', '도란', '시아 데려와라. 리네아도 고칠 방법 찾고. 날이 무뎌지면 언제든 돌아와서 맡겨.'),
    ],
    // 첫날 '담금질 재료'를 했으면 그때 모은 점액이 이 검이 된다.
    targetIf: [{ ifDone: 'doran-gel', lines: [
      line('doran', '도란', '왔냐. …앉아라, 아니 서 있어도 되고.'),
      line('doran', '도란', '앞으로도 그런 밤을 견디려면, 네 손에 맞는 검이 있어야지. 밤새 두들겼다. 받아라.'),
      hero('이걸… 저한테요? 손잡이까지 딱 맞아요, 아저씨.'),
      line('doran', '도란', '언젠가 네 검 한 자루 두들겨 주겠다고 했잖냐. 생각보다 일찍 오긴 했다만.'),
      line('doran', '도란', '그리고 네가 모아 온 그 슬라임 점액 말이다. 남은 걸로 이 검을 담금질했다. …정말 효과가 있더라고!'),
      hero('그게 진짜였어요? …고맙습니다, 도란 아저씨. 평생 아껴 쓸게요.'),
      line('doran', '도란', '나도 몰랐다. 하하!'),
      line('doran', '도란', '아, 에일라가 전해 달라더라. 리네아가 좀 안정돼서 이제 자기 집에서 쉬게 할 거래. 세레나랑 함께 옮긴다더군.'),
      hero('다행이다… 조금이라도 편히 쉴 수 있겠네요.'),
      line('doran', '도란', '시아 데려와라. 리네아도 고칠 방법 찾고. 날이 무뎌지면 언제든 돌아와서 맡겨.'),
    ] }],
    done: [
      line('doran', '도란', '한번 쥐어 봐라. …그래. 잡는 폼은 나쁘지 않군.'),
      hero('묵직하고 좋아요. 이 검으로 꼭 시아 데려올게요.'),
    ],
  },
  // ---------------------------------------------------------------- 2장: 물안개 나루의 종소리
  {
    id: 'fern-cart', title: '남문의 수레', giver: 'fern', main: true, requires: 'first-sword', completeOnTarget: true,
    objective: { label: '남문 안쪽 수레의 행상인 만나기', need: 1, event: 'talk', npc: 'fern' },
    steps: [
      { label: '남문 안쪽 수레의 행상인 만나기', need: 1, event: 'talk', npc: 'fern', lines: [
        fern('어이, 로웬 사람인가? 수레 좀 봐 주게. 어젯밤 남쪽 언덕길을 넘어오다 잿빛 나방 떼한테 덮개를 다 뜯겼네.'),
        fern('나는 페른. 이 길 저 길 다니며 물건 파는 행상인이지. …마을 꼴을 보니 여기도 험한 밤이었구먼.'),
        hero('어제 습격이 있었어요. 나방은 다 흩어진 줄 알았는데… 아직 남쪽 들판에 남아 있나요?'),
        fern('넷쯤 들판 쪽으로 날아가더군. 저것들이 남아 있으면 또 수레로 몰려와. 쫓아 주면 장사부터 열어 주지.'),
        hero('알겠어요, 남쪽 들판이죠? 금방 쫓아내고 올게요.')] },
      { label: '남쪽 들판에 남은 잿빛 나방 쫓기', need: 4, event: 'kill', map: 'south-field', monster: 'ashen-moth' },
      { label: '페른에게 돌아가기', need: 1, event: 'talk', npc: 'fern', lines: [
        fern('벌써? 하, 칼솜씨가 제법이구먼. 오늘 밤은 두 다리 뻗고 자겠어.'),
        fern('고마우니 소식 하나 주지. 언덕 위에서 검은 짐승 떼를 봤어. 이 마을 쪽에서 나와서 동쪽 고개로 가는데, 꼭 누굴 모시고 가는 것처럼 줄을 맞췄더라고.'),
        hero('동쪽으로요…?'),
        fern('그 얼굴 보니 갈 셈이구먼. 그럼 이것도 알아 두게. 고개 너머 나루가 멈췄대. 밤마다 강에서 종이 울리는데, 그걸 들은 사람은 제 발로 강에 들어간다더군.'),
        fern('요즘은 별 소문이 다 돌아. 신의 물건을 물려받은 사람도 있다지. 계승자라던가. …아무튼 빈손으로는 가지 말게. 내 수레에 웬만한 건 다 있으니까.'),
        hero('…귀한 소식 고맙습니다. 떠나기 전에 채비부터 단단히 할게요.')] },
    ],
    turnIn: 'fern',
    rewardXp: 60, rewardGold: 40, rewardItems: [{ id: 'antidote-herb', count: 2 }],
    offer: [line('doran', '도란', '그러고 보니 방금 남문 쪽이 시끄럽더라. 행상인 수레가 막 들어왔다던데, 덮개가 다 찢겼다더군. 한번 가 봐라.')],
    reminder: [fern('잿빛 나방은 남쪽 들판에 있어. 넷이야. 그것들만 없어지면 장사를 열지.')],
    target: [],
    done: [fern('자, 이제 장사 시작이네. 해독 약초에 여행 장비까지. 필요한 걸 골라 보게.')],
  },
  {
    id: 'farewell', title: '떠날 채비', giver: 'ruan', main: true, requires: 'fern-cart', turnIn: 'herman', completeOnTarget: true,
    objective: { label: '광장의 루안에게 떠난다고 말하기', need: 1, event: 'talk', npc: 'ruan' },
    steps: [
      { label: '광장의 루안에게 떠난다고 말하기', need: 1, event: 'talk', npc: 'ruan', lines: [
        hero('스승님, 동쪽으로 가 보려고요. 시아를 데려간 그 무리가 그쪽으로 갔대요.'),
        ruan('…그럴 줄 알았다. 이 다리로는 따라가 주지도 못하겠구나. 미안하다.'),
        ruan('혼자 다 짊어지지 마라. 길에서 만난 사람한테 기대는 것도 실력이다.'),
        hero('명심할게요, 스승님. 다리 얼른 나으세요. 꼭 돌아올게요.')] },
      { label: '리네아의 집에 있는 세레나에게 인사하기', need: 1, event: 'talk', npc: 'serena', lines: [
        hero('어머니… 저, 동쪽 고개를 넘어 보려고요. 페른 씨가 그쪽으로 간 무리를 봤대요.'),
        line('serena', '세레나', '…가는구나. 짐 챙기는 소리 들릴 때부터 알았어. 말려도 소용없는 것도.'),
        hero('금방 다녀올게요. 어머니, 리네아 돌보시느라 끼니 거르시면 안 돼요.'),
        line('serena', '세레나', '누가 누구 걱정을 하니. …여벌 양말은 넣었어? 밤엔 고개가 춥다더라.'),
        hero('네, 챙겼어요. 걱정 마세요.'),
        line('serena', '세레나', '시아를 데려와, 시온. 그리고 무슨 일이 있어도 너부터 무사히 돌아오고.'),
      ] },
      { label: '리네아의 집에서 리네아에게 인사하기', need: 1, event: 'talk', npc: 'linea', lines: [
        line('linea', '리네아', '…얼굴 보니까 벌써 떠날 채비 다 했네.'),
        hero('응. 동쪽으로 가 보려고. …너 두고 가는 거, 계속 마음에 걸리는데.'),
        line('linea', '리네아', '무슨 소리야. 에일라 선생님도 계시고 아주머니도 계신데. 나 오늘부터 일지도 쓸 거야.'),
        line('linea', '리네아', '에일라 선생님이 그러면 보기 편하시대. 돌아오면 처음부터 끝까지 다 읽어야 해.'),
        hero('알았어. 한 줄도 안 빼먹고 읽을게. 그러니까 무리하지 말고 푹 쉬고 있어.'),
        line('linea', '리네아', '…응, 다녀와. 시아한테, 언니가 기다린다고 꼭 전해 줘.'),
      ] },
      { label: '리네아의 집에 있는 에일라에게 인사하기', need: 1, event: 'talk', npc: 'eila', lines: [
        line('eila', '에일라', '멀리 나가거든 교단의 치유사를 찾아보렴. 창조의 권능을 쓰는 사람이라면… 리네아한테 시간을 벌어 줄 수 있을지도 몰라.'),
        line('eila', '에일라', '…대신 하나만 약속해. 교단에서 검사를 받아 보라고 하면, 절대 응하지 마. 몸에서 힘을 꺼내 본다는 건데… 그걸로 망가진 사람을 내가 봤어.'),
        hero('…그렇게 위험한 거예요? 알겠어요, 절대 안 받을게요.'),
        hero('약속할게요. 선생님, 리네아를 부탁드려요.')] },
      { label: '촌장 헤르만에게 인사하기', need: 1, event: 'talk', npc: 'herman', lines: [
        line('herman', '헤르만', '동쪽으로 간다고? 동문으로 나가서 개울만 따라가면 고갯길일세. 그 고개를 넘으면 큰 강이고, 나루가 하나 있지.'),
        line('herman', '헤르만', '빈손으로 보낼 수야 없지. 마을 사람들이 조금씩 모은 여비일세. 받아 두게.'),
        hero('마을 분들도 힘드실 텐데… 감사합니다, 촌장님. 소중히 쓰겠습니다.')] },
    ],
    rewardXp: 80, rewardGold: 100,
    offer: [hero('…그냥 가면 다들 서운해하겠지. 스승님부터 뵙자.')],
    reminder: [ruan('인사는 다 했느냐? 북쪽 사람들도 네 얼굴을 보고 싶어 할 거다.')],
    done: [line('herman', '헤르만', '시아를 꼭 찾게. 마을은 우리가 지키고 있겠네.'), hero('다녀오겠습니다.')],
  },
  {
    id: 'mountain-pass', title: '동쪽 고갯길', giver: 'herman', main: true, requires: 'farewell', turnIn: 'dor', completeOnTarget: true,
    objective: { label: '고갯길을 막은 서리 딱정벌레 쫓기', need: 3, event: 'kill', map: 'east-pass', monster: 'frost-beetle' },
    steps: [
      { label: '고갯길을 막은 서리 딱정벌레 쫓기', need: 3, event: 'kill', map: 'east-pass', monster: 'frost-beetle' },
      { label: '고개 중턱의 돌 쉼터 찾아가기', need: 1, event: 'talk', npc: 'dor', lines: [
        dor('허, 딱정벌레들을 쫓은 게 자네였나? 이 길로 사람이 올라오는 건 오랜만이구먼.'),
        dor('로웬 아이로구먼. 어젯밤 그쪽에서 경보 소리가 산까지 울려 오더니… 고생했겠어.'),
        hero('네. 동쪽 나루로 가는 길이에요. 시아… 동생을 찾고 있어요.'),
        dor('동생이라… 그러고 보니 그 밤, 경보가 그친 뒤에 고개 아랫길로 뭔가 떼 지어 올라왔어. 짐승 발소리치곤 너무 가지런하더군.'),
        dor('불만 낮춰 두고 숨죽여 지켜봤지. 날이 밝아 내려가 보니 큰 발자국이 동쪽 바위 골짜기 틈으로 꺾어 들어갔더군. 아직 이 고개 어딘가에 숨어 있거나, 어두워지면 마저 넘을 거네.'),
        hero('(그 무리야. 이 고개 너머로 향하고 있어.)'),
        dor('나는 도르. 이 고개에서 약초를 캐며 사네. 앉게, 불 좀 쬐고 가.')] },
    ],
    // 딱정벌레를 쫓기 전에 쉼터에 먼저 닿아도 도르는 이름을 대지 않고 길만 일러 준다(인사는 쫓은 뒤에).
    remindersByStep: { dor: [{ steps: [0, 0], lines: [dor('(불을 돌보던 노인이 고개 위쪽을 가리킨다) 길목에 서리 딱정벌레가 버티고 있구먼. 그놈들부터 조심하게.')] }] },
    rewardXp: 90, rewardGold: 30,
    offer: [hero('동문으로 나가 개울을 따라가면 고갯길이랬지. …가자.')],
    reminder: [line('herman', '헤르만', '동문으로 나가서 개울가 오른쪽 끝까지 가면 고갯길일세. 길을 막은 놈들이 있다니 조심하게.')],
    done: [dor('요즘 강 위 안개가 밤마다 짙어져. 사공들이 배를 묶었다더군. …오늘은 여기서 쉬어 가게. 날이 저물면 고개는 위험해.')],
  },
  {
    id: 'pass-shelter', title: '고개의 쉼터', giver: 'dor', main: true, requires: 'mountain-pass', completeOnTarget: true,
    objective: { label: '쉼터를 노리는 안개 까마귀 쫓기', need: 4, event: 'kill', map: 'east-pass', monster: 'fog-crow' },
    steps: [
      { label: '쉼터를 노리는 안개 까마귀 쫓기', need: 4, event: 'kill', map: 'east-pass', monster: 'fog-crow' },
      { label: '도르의 쉼터에서 하룻밤 묵기', need: 1, event: 'talk', npc: 'dor', night: true, lines: [
        dor('까마귀들이 잠잠해졌구먼. 고맙네. 저놈들은 안개를 타고 내려와. 강 위 안개가 짙어질수록 수가 늘지.'),
        dor('자, 불가에 눕게. 산에서는 해가 지면 움직이는 게 아니야.'),
        dor('…그나저나 오늘 밤은 산이 유난히 조용하구먼. 짐승 소리 하나 안 나.'),
        { speaker: '고개의 쉼터', text: '불가에 누워도 잠이 오지 않았다. 시온은 로웬 쪽 하늘을 오래 바라보았다.' },
        hero('시아… 조금만 기다려. 금방 갈게.')] },
      { label: '고개 꼭대기에서 강 내려다보기', need: 1, event: 'inspect', map: 'east-pass', spot: 'pass-summit' },
      { label: '쉼터의 도르에게 인사하기', need: 1, event: 'talk', npc: 'dor', lines: [
        hero('꼭대기에서 강이 보였어요. 해가 다 떴는데도 안개가 그대로던데요.'),
        dor('그게 요즘 나루 사람들 근심이야. 밤마다 짙어지고, 해가 떠도 다 걷히질 않아.')] },
    ],
    rewardXp: 100,
    offer: [
      dor('…그런데 하나 부탁하세. 해가 기울면 안개 까마귀들이 쉼터 둘레를 맴돌아. 불씨를 노리는 건지, 사람을 노리는 건지. 좀 쫓아 주겠나?'),
      hero('네, 제가 쉼터 둘레를 정리하고 올게요.'),
    ],
    reminder: [dor('까마귀들은 동쪽 바위 쪽에 모여 있어. 날개 치는 소리가 들리면 몸을 낮추게.')],
    done: [
      dor('쉼터는 늘 비워 두마. 오가는 길에 쉬어 가게.'),
      hero('하룻밤 정말 잘 쉬었습니다, 어르신. 몸 조심하세요.'),
    ],
  },
  {
    // 퀘스트 5 (docs/story-chapter2.md "멈춘 나루"): 배를 얻지 못한 채 나루의 일상과 공포를 겪고, 첫 단서(종 그림, 놋쇠 종)를 줍는다.
    id: 'still-ferry', title: '멈춘 나루', giver: 'evan', main: true, requires: 'pass-shelter', completeOnTarget: true,
    objective: { label: '물안개 나루의 사공 에반에게 배 부탁하기', need: 1, event: 'talk', npc: 'evan' },
    steps: [
      { label: '물안개 나루의 사공 에반에게 배 부탁하기', need: 1, event: 'talk', npc: 'evan', lines: [
        hero('강을 건너야 해요. 배를 띄워 주실 수 있나요?'),
        evan('배는 안 띄워. …밤이 오면 너도 귀를 막고 자라.'),
        hero('누구를 기다리세요?'),
        evan('…딸.'),
        hero('저는 시온이에요. 동생을 찾고 있어요. 혹시 검은 짐승 떼 못 보셨어요? 줄을 맞춰서 가는요.'),
        evan('어젯밤 저 위, 개울이 큰 강에 합쳐지는 데서 봤어. 그 무리가 큰 강 여울을 배도 없이 건너더군. 한가운데 놈은 등에 뭘 지고 유난히 천천히 갔고.'),
        hero('그 여울로 가면—'),
        evan('겉보기엔 얕아도 큰 강 한복판은 물살이 세. 사람 발로는 못 건너. 그놈들이니까 건넌 거다.'),
        evan('…여관에 가 봐. 묵을 데는 거기뿐이야.'),
        { speaker: HERO_NAME, portrait: 'hero-neutral', text: '(배 없이는 못 건너는구나. …여관부터 가 보자.)' }] },
      { label: '나루 여관에서 소문 듣기', need: 1, event: 'talk', npc: 'fog-innkeeper', lines: [
        innkeeper('손님이라니, 오랜만이네. 방은 남아돌아. 요즘 누가 이 나루에 오겠어.'),
        { speaker: '구석의 손님', text: '사당 종에 저주가 내렸대. 옛날엔 안개를 쫓던 종이 이젠 사람을 부른다잖아…' },
        innkeeper('쉿, 그 얘긴 크게 하지 말게. …밤에 종이 울리면 들은 사람이 강으로 걸어 들어가. 벌써 다섯이야.'),
        hero('다섯 분이나요…? 그래서 배를 안 띄우시는 거군요.'),
        innkeeper('그렇지. 모르간 나리가 쌀이며 등불을 나눠 주시니 다들 겨우 버티는 거지. 곧 괜찮아질 거라시더군.'),
        innkeeper('배를 기다릴 거면 마을 일이나 좀 거들어 주게. 대장간 마르타 할멈은 풀무질할 손이 모자라고, 우리 핀 녀석은 연을 잃어버렸다고 난리야.'),
        hero('알겠어요. 대장간부터 한번 들러 볼게요.')] },
      { label: '대장간의 마르타 돕기', need: 1, event: 'talk', npc: 'marta', lines: [
        marta('여관에서 보냈느냐? 마침 잘 왔다. 이 늙은 팔로는 풀무를 오래 못 밟아.'),
        hero('네, 일손이 모자라시다고 해서 왔어요.'),
        marta('풀무는 원래 견습 녀석 토비 몫인데… 사위가 그리 된 뒤로 밤마다 강가를 지키더니 앓아누웠지.'),
        marta('화덕 옆 풀무를 좀 밟아 다오. 불이 죽지 않을 만큼만.'),
        hero('알겠어요, 할머니. 맡겨 주세요.')] },
      { label: '대장간 화덕의 풀무 밟기', need: 1, event: 'inspect', map: 'in-ferry-marta-smithy', spot: 'ferry-forge' },
      { label: '마르타에게 벽의 종 그림 묻기', need: 1, event: 'talk', npc: 'marta', lines: [
        hero('벽에 걸린 그림, 커다란 종이던데요.'),
        marta('…우리 집안이 예전에 종을 부었지.'),
        marta('옛날 얘기다. 불 봐 줘서 고맙구나. 쇠 다루는 손이 제법이야.')] },
      { label: '여관의 핀 만나기', need: 1, event: 'talk', npc: 'finn', lines: [
        finn('형이 아빠가 말한 그 손님이지? 내 연 좀 찾아 줘! 바람에 날아가서 갈대밭 늪에 걸렸어.'),
        finn('나 혼자는 못 가. 갈대 사이에 뭔가 숨어 있다가 덤벼. 물도 막 쏘고.'),
        hero('늪은 어느 쪽이야?'),
        finn('마을 남서쪽 길로 쭉 내려가면 돼. 갈대가 사람 키만 해.')] },
      { label: '갈대밭 늪의 마물 쫓기', need: 3, event: 'kill', map: 'reed-swamp' },
      { label: '갈대에 걸린 핀의 연 찾기', need: 1, event: 'inspect', map: 'reed-swamp', spot: 'reed-kite' },
      { label: '핀에게 연 돌려주기', need: 1, event: 'talk', npc: 'finn', lines: [
        finn('내 연! 찢어지지도 않았네. 형 최고야!'),
        hero('연 옆 진흙 속에 이런 게 있었어. 작은 놋쇠 종.'),
        finn('…종? 몰라, 처음 봐. 늪에 왜 그런 게 있지?'),
        finn('…형, 오늘 밤엔 여관에서 자. 귀 꼭 막고. 밤엔 절대 밖에 나가면 안 돼.'),
        { speaker: HERO_NAME, portrait: 'hero-neutral', text: '(사당 종은 강 건너 섬에 있다며. 그럼 늪에 있던 이건 뭐야?)' }] },
    ],
    rewardXp: 160, rewardGold: 40,
    offer: [dor('내리막으로 반나절이면 나루야. 사공 에반을 찾게. 말수는 없어도 강은 그 사람이 제일 잘 알아.')],
    reminder: [evan('…배는 안 띄운다고 했다. 여관에나 가 봐.')],
    // 단계: 0 에반, 1 여관 주인, 2 마르타, 3 풀무, 4 마르타, 5 핀, 6 늪의 마물, 7 연 찾기, 8 핀
    remindersByStep: {
      'fog-innkeeper': [
        { steps: [2, 4], lines: [innkeeper('마르타 할멈과 우리 핀 녀석 일 좀 봐 주게. 밤이 오기 전에.')] },
        { steps: [5, 7], lines: [innkeeper('마르타 할멈 일은 끝냈다며? 이제 우리 핀 녀석 연만 찾아 주게. 밤이 오기 전에.')] },
      ],
      marta: [
        { steps: [3, 3], lines: [marta('풀무는 저 안쪽 화덕 옆이다. 불이 죽지 않게만 밟아 다오.')] },
        { steps: [5, 8], lines: [marta('불 봐 줘서 고맙다. 여관 핀 녀석이 연을 잃었다며 울상이던데, 가 보려무나.')] },
      ],
      finn: [{ steps: [6, 7], lines: [finn('연은 갈대밭 늪에 걸렸어. 마을 남서쪽 길로 내려가!')] }],
    },
    done: [
      finn('이 연, 조안 누나가 만들어 준 거야. …누나도 곧 돌아올 거야. 그치?'),
      hero('…응. 꼭 돌아올 거야, 핀. 그러니까 연 잘 챙겨 둬.'),
    ],
  },
  {
    // 퀘스트 6 (docs/story-chapter2.md "밤의 종소리"): 여관에서 밤을 보내다 종소리를 직접 겪는다. 잠든 여관 주인을 물가에서 깨운다.
    id: 'night-bell', title: '밤의 종소리', giver: 'fog-innkeeper', main: true, requires: 'still-ferry', turnIn: 'finn', completeOnTarget: true,
    objective: { label: '여관 주인에게 방 얻기', need: 1, event: 'talk', npc: 'fog-innkeeper' },
    steps: [
      { label: '여관 주인에게 방 얻기', need: 1, event: 'talk', npc: 'fog-innkeeper', cutscene: 'night-bell', lines: [
        hero('오늘 밤 묵어 갈게요. 핀이 밤엔 절대 밖에 나가지 말라던데요.'),
        innkeeper('그 녀석이 또 겁을 줬구먼. …허나 틀린 말은 아니야. 자, 솜이네. 귀를 단단히 막고 자게.'),
        innkeeper('창은 내가 닫아 두지. 강 쪽에서 무슨 소리가 들려도 내다보지 말고.'),
        { speaker: '나루 여관', text: '여관 주인이 창을 하나씩 닫는다. 강에서 밀려온 안개가 창틈에 하얗게 서려 있다.' }] },
      { label: '여관 주인을 가로막는 안개 환영 물리치기', need: 3, event: 'kill', map: 'ferry-village', monster: 'mist-phantom' },
      { label: '물가의 여관 주인 깨우기', need: 1, event: 'talk', npc: 'fog-innkeeper', cutscene: 'river-wake', lines: [
        { speaker: '물가', text: '강 위의 안개가 여관 주인의 발 앞으로 낮게 깔려, 물 위로 하얀 길을 내고 있다.' },
        { speaker: '물가', text: '여관 주인이 한 발을 들어 안개 위에 올린다. …빠지지 않는다.' },
        hero('아저씨! 일어나세요! 거기는 강이에요!')] },
      { label: '아버지를 끌어안은 핀 달래기', need: 1, event: 'talk', npc: 'finn', lines: [
        finn('밤새 안 자고 지켰는데… 아빠가 나가는 걸 보고도 붙잡지 못했어. 형이 없었으면 아빠는…'),
        hero('아저씨는 괜찮아. 네가 깨워 줘서 나도 따라올 수 있었어.'),
        finn('…형. 내가 아는 거, 전부 말해 줄게. 조안 누나 일도.')] },
    ],
    rewardXp: 180, rewardGold: 30,
    offer: [hero('(핀이 그렇게까지 말하는데, 오늘은 여기서 자자.)')],
    reminder: [innkeeper('방은 언제든 내주지. 밤이 오기 전에 들어오게.')],
    done: [
      innkeeper('…어머니가 강 건너 안개 속에서 부르셨어. 십 년 전에 돌아가셨는데.'),
    ],
  },
  {
    // 퀘스트 7 (docs/story-chapter2.md "사라진 다섯"): 사라진 사람들의 가족을 찾아가 모두 그리운 사람의 목소리를 들었다는 것을 안다.
    id: 'missing-five', title: '사라진 다섯', giver: 'fog-innkeeper', main: true, requires: 'night-bell', turnIn: 'marta', completeOnTarget: true,
    objective: { label: '여관 주인에게 어젯밤 이야기 듣기', need: 1, event: 'talk', npc: 'fog-innkeeper' },
    steps: [
      { label: '여관 주인에게 어젯밤 이야기 듣기', need: 1, event: 'talk', npc: 'fog-innkeeper', lines: [
        innkeeper('밤새 고마웠네. …날이 밝으니 이제야 어제 들은 게 또렷해.'),
        innkeeper('어머니 목소리가 꼭 어릴 적 저녁 먹으라고 부르던 그대로였어… 따라가야 할 것 같았지. 강이 마당처럼 보였어.'),
        hero('다른 분들도 그런 목소리를 들은 걸까요?'),
        innkeeper('글쎄… 가족들에게 물어보게. 어부네 딸, 약초 가게 할멈, 방앗간 젊은이, 마르타 할멈. 그리고 에반.')] },
      { label: '어부의 집의 딸 찾아가기', need: 1, event: 'talk', npc: 'fisher-daughter', lines: [
        daughter('…아빠 이야기 들으러 왔어요? 이거, 아빠 찌예요. 아빠가 늘 갖고 다니던 거.'),
        daughter('그날 밤에 아빠가 강에서 잃은 형 이름을 불렀어요. 형이 부른다고. 문을 열고 나갔어요.'),
        daughter('솜을 꼈는데도 들렸대요. 아빠는 형 목소리를 잊은 적이 없으니까.'),
        hero('…힘든 이야기 꺼내게 해서 죄송해요. 찌는 소중히 간직하고 계세요. 제가 저 안개 쪽 꼭 알아볼게요.'),
      ] },
      { label: '약초 가게 할머니 찾아가기', need: 1, event: 'talk', npc: 'herbalist-elder', lines: [
        herbalist('차 한 잔 들고 가게. 요즘은 손님이 와도 차 끓일 기운이 없어.'),
        hero('고맙습니다, 할머니. …혹시 할아버지께서 그날 밤에 떠나실 때 이야기를 여쭤봐도 될까요?'),
        herbalist('영감이 먼저 간 딸아이를 찾는다고 문을 열었지. "아가, 거기 있니" 하면서.'),
        herbalist('딸아이는 스무 해 전에 열병으로 갔다네. …그 목소리를 아직 기억하고 있었던 게야.'),
        hero('…차 잘 마셨습니다. 너무 무리하지 마시고 몸 챙기세요, 할머니.'),
      ] },
      { label: '방앗간 젊은이 찾아가기', need: 1, event: 'talk', npc: 'mill-apprentice', lines: [
        miller('형이… 군대에서 돌아오지 못한 친구 이름을 불렀어요.'),
        miller('같이 떠났는데 형만 돌아왔거든요. 그 뒤로 밤마다 잠을 못 잤어요. 그날 밤엔… 대답하듯 웃더라고요.'),
        hero('웃었다고요?'),
        miller('네. 오랜만에 보는 얼굴이었어요. 그래서 붙잡지 못했어요.')] },
      { label: '사공 에반에게 조안 이야기 듣기', need: 1, event: 'talk', npc: 'evan', lines: [
        evan('…그날 밤 나도 그 사람 목소리를 들었어. 조안이 제 엄마 목소리라고 했지.'),
        evan('그런데 그 애가 대신 갔다. 내가 아니라.'),
        evan('섬으로 세 번 저어 나갔어. 세 번 다 이 나루로 돌아오더군. 안개가 배를 돌려보내.'),
        hero('다들 보고 싶은 사람 목소리를 들었대요. 저도… 시아 목소리를 들었고요.'),
        evan('나도 들었는데… 왜 조안만 데려간 거지?'),
        hero('…모르겠어요. 그래도 따라가시면 안 돼요. 절대로요.')] },
      { label: '마르타에게 사위 이야기 듣기', need: 1, event: 'talk', npc: 'marta', lines: [
        marta('우리 집 사위가 갔어. 몇 해 전 잃은 아내, 내 딸 목소리를 들었다더구나.'),
        hero('…저도 시아 목소리를 들었어요. 거기 있을 리가 없는데.')] },
    ],
    rewardXp: 200, rewardGold: 40,
    offer: [hero('(돌아가신 어머니 목소리라니…. 날 밝으면 다시 여쭤보자.)')],
    reminder: [innkeeper('사라진 사람들 가족에게 가 보게. 어부네, 약초 가게, 방앗간, 마르타 할멈, 그리고 에반.')],
    // 단계: 0 여관 주인, 1 어부의 딸, 2 약초 가게, 3 방앗간, 4 에반, 5 마르타. 여관 주인에게 듣기 전에는 마르타가 재촉하지 않는다.
    remindersByStep: { marta: [{ steps: [1, 4], lines: [marta('다른 집 이야기부터 들어 보거라. 나는 여기 있으마.')] }] },
    done: [
      marta('그건 흉내야. 보고 싶은 사람 목소리를 흉내 내서 불러내는 게지.'),
      marta('…또 들리거든 귀를 막아라. 그거, 네 동생 아니다.'),
      { speaker: HERO_NAME, portrait: 'hero-neutral', text: '(그날 밤 핀이 안 깨웠으면… 나도 걸어갔을 거야.)' },
    ],
  },
  {
    // 퀘스트 8 (docs/story-chapter2.md "두 개의 종소리"): 핀의 제보로 해 질 무렵 창고 뒤 갈대밭에서 가짜 종을 울리던 사내를 붙잡는다.
    // 첫 번째 진상이다. 사내는 입을 다물고, 모르간이 앞장서 그를 데려간다. 그 자리에서 초록 녹이 슨 청동 부스러기를 줍는다(뜻은 9번에서).
    id: 'two-bells', title: '두 개의 종소리', giver: 'finn', main: true, requires: 'missing-five', turnIn: 'evan', completeOnTarget: true,
    objective: { label: '여관의 핀에게 이야기 듣기', need: 1, event: 'talk', npc: 'finn' },
    steps: [
      { label: '여관의 핀에게 이야기 듣기', need: 1, event: 'talk', npc: 'finn', lines: [
        finn('형… 어젯밤에 종소리가 두 번 났어. 한 번은 강 쪽, 한 번은 창고 쪽.'),
        hero('두 번?'),
        finn('강 쪽 소리는 맑았어. 창고 쪽은 둔하고 짧았어. 그건 해가 지면 제일 먼저 울려.'),
        finn('…그리고 조안 누나가 사라진 밤에 봤어. 누나는 물에 안 빠졌어. 안개 위로 걸어갔어.'),
        finn('다들 헛소리라 했는데, 에반 할아버지만 믿었어. 그래서 섬으로 세 번이나 배를 저어 나갔던 거야.'),
        hero('어젯밤에도 안개가 길처럼 굳어 있었어. …그럼 다들 살아 있는 거야. 강 건너 어딘가에!'),
        finn('창고 쪽 종은 사람이 치는 거야. 해가 지면 창고 뒤 갈대밭에 가 봐.'),
        narrate('나루 여관', '창밖으로 해가 강 너머로 기울기 시작했다.')] },
      { label: '해 질 무렵 창고 뒤 갈대밭의 종소리 쫓기', need: 1, event: 'talk', npc: 'bell-ringer', lines: [
        narrate('창고 뒤 갈대밭', '갈대 사이에서 둔한 종소리가 짧게 울린다. 갈대를 헤치자, 한 사내가 손종을 흔들고 있다.'),
        hero('거기서 뭐 하는 거예요!'),
        ringer('…!'),
        hero('(늪 진흙에서 주운 놋쇠 종을 꺼낸다) 이거, 당신 종이랑 똑같네요.'),
        ringer('…시키는 대로 했을 뿐이야. 더는 묻지 마.'),
        hero('누가 시켰는데요? 사람들이 그 소리 때문에 밤마다 문을 걸어 잠그는데!'),
        ringer('……'),
        narrate('창고 뒤 갈대밭', '말소리에 사람들이 하나둘 창고 뒤로 모여든다.'),
        narrate('나루 사람들', '가짜였어…? 그럼 이제 종소리가 멈추겠구먼.'),
        daughter('그럼 우리 아빠는요? 아빠는 어디 있어요?'),
        miller('형은요? 대답해요!'),
        narrate('창고 뒤 갈대밭', '사내는 고개를 떨군 채 입을 다문다.'),
        morgan('이놈! 마을 사람들을 이렇게 겁주다니. 이 일은 제가 단단히 따지겠습니다.'),
        morgan('일단 제 창고에 가둬 두지요. 다들 집으로 돌아가세요. 곧 괜찮아질 겁니다.'),
        narrate('창고 뒤 갈대밭', '모르간이 사내의 팔을 붙들고 창고 쪽으로 데려간다. 사람들이 흩어진 뒤에도 실종자 가족들은 한참 그 자리를 뜨지 못했다.')] },
      { label: '사내가 서 있던 자리 살펴보기', need: 1, event: 'inspect', map: 'ferry-village', spot: 'bronze-shard' },
      { label: '여관의 핀에게 알리기', need: 1, event: 'talk', npc: 'finn', lines: [
        finn('형이 그 아저씨 잡았다며! …근데 이상한 게 있어.'),
        finn('그 아저씨들, 밤에 강가에 나올 때 귀에 노란 게 꽂혀 있었어.'),
        hero('아저씨들? 혼자가 아니었어?'),
        finn('응. 둘, 셋쯤. 솜은 하얗잖아. 근데 그건 노랬어.'),
        hero('(노란 거…? 솜 말고 다른 걸로 막았다는 거잖아. 그럼 안 끌려가는 건가.)')] },
      { label: '강가의 에반에게 알리기', need: 1, event: 'talk', npc: 'evan', lines: [
        evan('…들었다. 가짜 종을 울리던 놈을 잡았다며.'),
        evan('그놈을 잡았다고 조안이 돌아오진 않아.'),
        hero('사람들은 빠져 죽은 게 아니에요. 핀이 봤대요. 따님이 안개 위로 걸어갔다고.'),
        evan('…그래. 나도 그렇게 믿고 세 번 저어 나갔지.')] },
    ],
    rewardXp: 220, rewardGold: 50,
    offer: [hero('(핀이 할 말이 있다고 했지. 여관에 가 보자.)')],
    reminder: [finn('해가 지면 창고 뒤 갈대밭이야. 형, 조심해.')],
    // 단계: 0 핀, 1 갈대밭의 사내, 2 청동 부스러기, 3 핀, 4 에반
    remindersByStep: {
      finn: [
        { steps: [1, 1], lines: [finn('창고 뒤 갈대밭이야. 해가 졌으니 지금쯤 울릴 거야. 형, 조심해.')] },
        { steps: [2, 2], lines: [finn('그 아저씨 서 있던 자리 봤어? 뭐라도 떨어져 있을지 몰라.')] },
        { steps: [4, 4], lines: [finn('에반 할아버지한테 가서 꼭 말해 줘, 형! 사람들이 안개 위로 걸어갔다고.')] },
      ],
    },
    done: [
      evan('기다리는 쪽은… 오늘 밤도 여기 앉아 있을 거다.'),
      { speaker: HERO_NAME, portrait: 'hero-neutral', text: '(가짜는 잡았어. …그럼 강 쪽에서 나던 종소리는?)' },
    ],
  },
  {
    // 퀘스트 9 (docs/story-chapter2.md "그날 밤에도"): 가짜 종을 울리던 사내를 잡은 그날 밤, 진짜 종소리에 마르타의 견습생 토비가 사라진다.
    // 강가까지 이어진 발자국을 따라가 에반을 만나고, 날이 밝으면 마르타에게 청동 부스러기를 보여 준다: 종은 사당에 없다.
    id: 'that-night', title: '그날 밤에도', giver: 'marta', main: true, requires: 'two-bells', completeOnTarget: true,
    objective: { label: '대장간 앞의 마르타에게 가기', need: 1, event: 'talk', npc: 'marta' },
    steps: [
      { label: '대장간 앞의 마르타에게 가기', need: 1, event: 'talk', npc: 'marta', lines: [
        marta('시온! 토비가… 토비가 없어. 앓아누워 있던 아이가, 이불만 남기고.'),
        marta('문이 열려 있었어. 종소리가 울리고 나서야 알았지. …범인을 잡았다더니, 이게 무슨 일이냐.'),
        hero('강 쪽 종소리요. …그게 진짜였던 거예요.'),
        marta('그 아이를 찾아 줘. 내가 아는 건 다 말하마. 다 말할 테니까…'),
        hero('발자국이 있을 거예요. 따라가 볼게요.')] },
      { label: '토비의 발자국 따라가기', need: 1, event: 'inspect', map: 'ferry-village', spot: 'toby-trail-1' },
      { label: '발자국을 가리는 안개 환영 물리치기', need: 3, event: 'kill', map: 'ferry-village', monster: 'mist-phantom' },
      { label: '강가로 이어진 발자국 살펴보기', need: 1, event: 'inspect', map: 'ferry-village', spot: 'toby-trail-2' },
      { label: '강가의 에반에게 묻기', need: 1, event: 'talk', npc: 'evan', morning: true, lines: [
        hero('에반 할아버지! 토비가… 발자국이 여기서 물로 들어가요.'),
        evan('…봤다. 위쪽 물가에서 그 애가 물 위로 걸어 나가더군. 소리치며 쫓아갔지만, 내가 닿기 전에 안개 속으로 멀어졌어.'),
        evan('조안이 갔던 밤이랑 똑같았다.'),
        evan('가짜는 소리가 둔했어. 진짜는… 사당의 종소리랑 똑같아. 오늘 밤 건 진짜였다.'),
        hero('그럼 그놈을 잡아도 끝난 게 아니었네요.'),
        evan('날이 밝으면 마르타에게 가 봐라. 그 집안은 종을 부었던 집이야. …오늘 밤은 내가 여기 앉아 있으마.'),
        narrate('강가', '시온은 강 위로 흩어지는 안개를 오래 바라보았다. 그렇게 밤이 지나갔다.')] },
      { label: '대장간의 마르타에게 청동 부스러기 보여 주기', need: 1, event: 'talk', npc: 'marta', lines: [
        marta('…아침이 오는 게 이렇게 싫은 건 처음이구나.'),
        hero('할머니, 이걸 봐 주세요. 가짜 종을 울리던 사내가 서 있던 자리에서 주웠어요.'),
        marta('…이건.'),
        marta('사당 종의 청동이야. 이 녹 빛은 우리 집안만 쓰던 거다. 할머니의 할머니 때부터.'),
        marta('이게 왜 나루 창고 뒤에 있어? …저주가 아니야. 종은 사당에 없어. 누가 종을 떼어 갔어.'),
        hero('그럼 밤마다 들리는 사당 종소리는…'),
        marta('종이 아니야. 종소리를 흉내 내는 무언가지.')] },
    ],
    rewardXp: 240, rewardGold: 50,
    offer: [narrate('물안개 나루', '그날 밤, 강 위에서 다시 맑은 종소리가 울렸다. 대장간 쪽에서 마르타의 외침이 들려온다.')],
    reminder: [marta('토비를… 그 아이를 찾아 줘.')],
    // 단계: 0 마르타, 1 발자국, 2 안개 환영, 3 강가의 발자국, 4 에반, 5 마르타(아침)
    remindersByStep: { marta: [{ steps: [1, 4], lines: [marta('발자국은 대장간에서 강 쪽으로 나 있어. 어서… 그 아이를 찾아 줘.')] }] },
    done: [
      marta('할머니가 늘 흥얼거리던 노래가 있었지. "청동이 잠들면 안개가 깬다." …뒷부분은 기억이 안 나.'),
      marta('잔소리인 줄만 알았는데. 종이 잠들자, 안개가 깬 거야.'),
      { speaker: HERO_NAME, portrait: 'hero-neutral', text: '(종이 없어졌다고? 그 큰 걸, 누가?)' },
    ],
  },
  {
    // 퀘스트 10 (docs/story-chapter2.md "마르타의 노래"): 노래의 뒷부분을 찾아 나루 북쪽 강 상류의 버려진 주물터로 간다.
    // 가는 길의 여울에서 큰 짐승 발자국과 시아의 머리끈과 같은 색의 실을 보고, 주물터의 마물을 물리친 뒤 벽에 새겨진 노래를 읽는다.
    // 돌아오면 마르타가 거푸집 밀랍이 사라졌다고 덧붙인다: 청동 부스러기와 귀의 노란 밀랍이 모두 모르간의 창고를 가리킨다(퀘스트 11).
    id: 'marta-song', title: '마르타의 노래', giver: 'marta', main: true, requires: 'that-night', completeOnTarget: true,
    objective: { label: '대장간의 마르타에게 노래 이야기 듣기', need: 1, event: 'talk', npc: 'marta' },
    steps: [
      { label: '대장간의 마르타에게 노래 이야기 듣기', need: 1, event: 'talk', npc: 'marta', lines: [
        hero('할머니, 그 노래 뒷부분… 정말 하나도 기억 안 나세요?'),
        marta('"청동이 잠들면 안개가 깬다." 거기까지야. 할머니는 늘 거기서 웃으며 흥얼거림을 멈추셨지.'),
        marta('뒷부분은 옛 주물터 벽에 새겨 뒀다고 했어. 종을 부은 곳이야. 강 상류, 이젠 아무도 안 가는 곳이지.'),
        marta('나루 북쪽 끝 흙길을 따라가면 큰 강으로 드는 개울이 나와. 얕은 데로 개울만 건너면 주물터다.'),
        hero('에반 할아버지가 검은 짐승 떼를 봤다는 데도 그 근처예요. 가는 길에 발자국도 볼게요.'),
        marta('그러니 조심해라. 주물터엔 물을 좋아하는 것들이 둥지를 틀었다더구나.')] },
      { label: '주물터 가는 길, 여울가의 발자국 살펴보기', need: 1, event: 'inspect', map: 'abandoned-foundry', spot: 'ford-tracks' },
      { label: '물가 바위에 걸린 실 살펴보기', need: 1, event: 'inspect', map: 'abandoned-foundry', spot: 'sia-thread' },
      { label: '주물터의 보랏빛 물방울 버섯 물리치기', need: 4, event: 'kill', map: 'abandoned-foundry', monster: 'foundry-waterdrop-mushroom' },
      { label: '주물터 벽에 새겨진 노래 찾기', need: 1, event: 'inspect', map: 'abandoned-foundry', spot: 'song-wall' },
      { label: '대장간의 마르타에게 노래 전하기', need: 1, event: 'talk', npc: 'marta', lines: [
        hero('할머니, 찾았어요. 벽에 이렇게 새겨져 있었어요.'),
        hero('"청동이 잠들면 안개가 깬다 / 꿈을 잣는 손이 사람을 부른다 / 혀를 단 청동이 다시 울면 / 안개는 다시 긴 잠에 든다."'),
        marta('…그래. 그거야. 할머니 목소리로 다시 듣는 것 같구나.'),
        marta('"혀를 단 청동." 종의 추 말이다. 종은 추가 달려 있어야 제 소리를 내. 추 없는 종은 그냥 쇳덩이야.'),
        hero('그럼 종만 찾아서는 소용없겠네요. 추까지 있어야….')] },
    ],
    rewardXp: 260, rewardGold: 60,
    offer: [hero('(그 노래, 뒷부분이 뭐였을까. 마르타 할머니께 다시 여쭤보자.)')],
    reminder: [marta('나루 북쪽 흙길을 따라가거라. 얕은 개울 너머가 주물터다.')],
    // 단계: 0 마르타, 1 여울 발자국, 2 바위의 실, 3 버섯, 4 노래 벽, 5 마르타
    remindersByStep: { marta: [{ steps: [1, 4], lines: [marta('나루 북쪽 흙길을 따라가거라. 얕은 개울 너머가 주물터다. …몸조심하고.')] }] },
    done: [
      marta('그리고… 하나 더 있다. 열흘쯤 전에 거푸집에 쓰던 밀랍이 몽땅 없어졌어.'),
      marta('도둑이 들었나 했지. 쇠도 연장도 그대로인데, 밀랍만 감쪽같이.'),
      hero('밀랍… 노란 밀랍이요? 핀이 그 사내들 귀에 노란 게 꽂혀 있었다고 했어요.'),
      hero('(청동 부스러기도, 노란 밀랍도… 둘 다 모르간의 창고 쪽이야.)'),
    ],
  },
  {
    // 퀘스트 11 (docs/story-chapter2.md "사라진 청동"): 낮에 일꾼들이 지키는 모르간의 창고에 숨어 들어가(world/stealth.ts),
    // 운반 장부와 안쪽 구석의 천을 덮은 청동 종·밀랍 자루를 찾는다. 모르간이 들어와 무릎을 꿇고 털어놓는다(뒷문은 늪으로 이어진다).
    // 화면이 바뀌어 강가의 에반 앞에서 말뚝 물길을 털어놓고, 남은 밀랍을 마르타에게 가져간다.
    id: 'missing-bronze', title: '사라진 청동', giver: 'marta', main: true, requires: 'marta-song', completeOnTarget: true,
    objective: { label: '대장간의 마르타와 이야기하기', need: 1, event: 'talk', npc: 'marta' },
    steps: [
      { label: '대장간의 마르타와 이야기하기', need: 1, event: 'talk', npc: 'marta', lines: [
        marta('모르간의 창고라… 그 사람이 쌀과 등불을 나눠 주는 동안 아무도 창고 안을 들여다본 적이 없지.'),
        marta('낮에는 일꾼들이 창고를 지킨다. 대놓고 열어 달라면 문부터 잠글 게다.'),
        hero('몰래 들어가 볼게요. 상자 뒤로 숨어 다니면 될 거예요.'),
        marta('일꾼들 눈길 닿는 데로는 가지 마라. 칼 소리, 발 구르는 소리도 다 들린다. 들키면 끝이야.')] },
      { label: '창고에 몰래 들어가 운반 장부 찾기', need: 1, event: 'inspect', map: 'in-ferry-morgan-warehouse', spot: 'warehouse-ledger' },
      { label: '창고 안쪽 구석을 살펴보기', need: 1, event: 'inspect', map: 'in-ferry-morgan-warehouse', spot: 'warehouse-bell' },
      { label: '창고에 들어온 모르간과 이야기하기', need: 1, event: 'talk', npc: 'morgan', moveTo: 'riverbank', lines: [
        morgan('…거기서 뭘 하는 거요.'),
        hero('사당의 종이에요. 그리고 마르타 할머니의 밀랍.'),
        morgan('…………'),
        narrate('모르간의 창고', '모르간의 손에서 등불이 떨어졌다. 그는 천천히 무릎을 꿇었다.'),
        morgan('…처음엔 그냥 팔 생각이었소. 오래된 청동이니까. 사람이 사라질 줄은 몰랐소. 정말이오.'),
        morgan('첫날 밤에 알았소. 강에서 종이 우는데, 그 종은 내 창고에 있었거든.'),
        morgan('되돌려 놓으려고도 했소. 그런데 추는 없고, 섬에 배를 대려고 하면 안개 속에서 뭔가가 나를 봤소. …무서웠소. 그러다 셈을 했지.'),
        morgan('다들 강을 무서워하니까, 그게 장사에 좋더군. 가짜 종은 내가 시켰소. 밀랍도 내가 훔쳤고. 솜으로는 안 막히길래.'),
        morgan('종은 창고 뒷문으로 날랐소. 거기로 나가면 갈대밭 늪이라 보는 눈이 없거든. 평소엔 안쪽에서 빗장을 질러 두오.'),
        hero('…마을에 넘기기 전에, 할 일이 있어요. 에반 할아버지에게 같이 가요.'),
        morgan('…섬까지 가는 길은 내가 제일 잘 아오. 노는 내가 젓겠소.')] },
      { label: '강가의 에반 앞에서 모르간의 이야기 듣기', need: 1, event: 'talk', npc: 'evan', lines: [
        evan('……모르간.'),
        morgan('눈으로 보고 가면 안개가 배를 돌리오. 우린 물속에 말뚝을 박아 뒀소. 노 끝으로 더듬어 가는 거요.'),
        narrate('강가', '에반이 처음으로 모르간을 똑바로 보았다. 세 번 실패한 길을, 이 사람은 알고 있었다.'),
        narrate('강가', '에반의 주먹이 쥐어졌다가, 천천히 펴졌다.'),
        evan('…노는 네가 저어라. 나는 내 딸을 데리러 간다.'),
        hero('(셋이서 가는 거야. …귀를 막아야 할 텐데. 맞다, 밀랍!)')] },
      { label: '대장간의 마르타에게 밀랍 자루 가져가기', need: 1, event: 'talk', npc: 'marta', lines: [
        hero('할머니, 창고 안쪽에 종이 있었어요. 그리고 이 밀랍 자루도.'),
        marta('…우리 집 밀랍이로구나. 쓰고 남은 게 이것뿐이야. 세 사람 몫이 겨우 되겠다.'),
        marta('훔쳐 간 걸로 사람을 구하게 생겼구나.'),
        marta('누가 종을 떼어 갔는지는 사람들이 돌아올 때까지 우리만 안다. 지금 알려지면 그 사람은 노를 잡기도 전에 맞아 죽어.'),
        hero('…알겠어요, 할머니. 사람들부터 무사히 데려오는 게 먼저니까요.')] },
    ],
    rewardXp: 280, rewardGold: 60,
    offer: [hero('(무턱대고 들어갈 수는 없지. 마르타 할머니부터 뵙자.)')],
    reminder: [marta('창고는 낮에 일꾼들이 지킨다. 상자 뒤로, 조용히.')],
    // 단계: 0 마르타, 1 장부, 2 종, 3 모르간(창고), 4 에반(강가), 5 마르타
    remindersByStep: {
      marta: [{ steps: [1, 2], lines: [marta('창고는 낮에 일꾼들이 지킨다. 상자 뒤로, 조용히. 칼은 넣어 두고.')] }],
      evan: [{ steps: [0, 3], lines: [evan('모르간 창고에 사람들이 드나드는 게 수상하다고? …나는 강만 본다.')] }],
    },
    done: [
      marta('종은 대장간 뒤에 옮겨 두자. 녹부터 닦아야겠다.'),
      hero('(모르간의 창고 뒷문, 빗장만 풀면 늪까지 금방이겠네.)'),
    ],
  },
  {
    // 퀘스트 12 (docs/story-chapter2.md "종의 혀"): 되찾은 종에 추가 없다. 모르간이 늪 입구까지 앞장서고,
    // 진흙 속의 추를 찾아 등에 메고, 쇠 냄새를 쫓는 큰 마물 "진흙 아가리"를 피해 늪을 빠져나온다(싸우지 않는다). 마르타가 추를 단 그날 밤,
    // 방앗간 젊은이가 대장간에서 종을 쳐 버린다(소리가 둔하게 먹히고 안개가 짙어진다). 이튿날 마르타가 종 거는 법을 일러 준다.
    id: 'bell-tongue', title: '종의 혀', giver: 'marta', main: true, requires: 'missing-bronze', completeOnTarget: true,
    objective: { label: '대장간의 마르타에게 종 이야기 듣기', need: 1, event: 'talk', npc: 'marta' },
    steps: [
      { label: '대장간의 마르타에게 종 이야기 듣기', need: 1, event: 'talk', npc: 'marta', lines: [
        marta('녹을 닦다 보니 알겠더구나. 이 종엔 혀가 없어.'),
        marta('"혀를 단 청동이 다시 울면." 추가 없으면 종은 그냥 쇳덩이다. 모르간에게 물어봐라. 그 사람이 날랐으니까.'),
        hero('추가 빠졌다고요? 바로 모르간 씨한테 물어보고 올게요.')] },
      { label: '강가의 모르간에게 종의 추 묻기', need: 1, event: 'talk', npc: 'morgan', lines: [
        hero('모르간 씨, 종의 추는 어디 있어요?'),
        morgan('…옮기다 갈대밭 늪에 빠뜨렸소. 무거워서 버리고 왔지.'),
        morgan('늪 동쪽, 창고 뒷문으로 나가는 길목이오. 내가 앞장서겠소. …이번엔 내가 앞에 서야지.')] },
      { label: '갈대밭 늪 입구의 모르간에게 가기', need: 1, event: 'talk', npc: 'morgan', lines: [
        morgan('여기요. 저 아래 진흙에 추를 버렸소. 그런데…'),
        narrate('갈대밭 늪', '늪 한가운데의 진흙이 숨을 쉬듯 부풀었다가 가라앉았다. 쇠 냄새를 맡은 무언가가 그 아래에 있다.'),
        morgan('진흙 아가리요. 싸울 생각은 마시오. 창으로 찔러도 진흙만 튀던 놈이니.'),
        morgan('추는 저 동쪽 끝 진흙에 있소. 메거든 뒤돌아보지 말고 이리로 뛰시오. 마른 땅까지는 못 올라오니까.'),
        hero('진흙이 일렁이면 피할게요. 다녀올게요.')] },
      { label: '늪 동쪽 진흙에서 종의 추 찾기', need: 1, event: 'inspect', map: 'reed-swamp', spot: 'bell-clapper' },
      // 살펴보는 자리가 아니라 추를 메고 서쪽 마른 땅에 닿으면 센다 (story/swampEscape.ts)
      { label: '추를 메고 모르간이 있는 서쪽 입구로 달아나기', need: 1, event: 'inspect', map: 'reed-swamp', spot: 'swamp-escape' },
      { label: '대장간의 마르타에게 추 가져가기', need: 1, event: 'talk', npc: 'marta', cutscene: 'dull-bell', lines: [
        hero('할머니, 찾았어요. 늪 진흙 속에 박혀 있었어요. …큰 게 쫓아왔고요.'),
        marta('…이거다. 할머니가 부은 혀야. 오늘 밤 안에 다시 달아 두마.'),
        narrate('물안개 나루', '그날 밤, 대장간에서는 밤새 쇠 두드리는 소리가 났다. 이튿날 "사당 종을 찾았다"는 말이 마을에 퍼졌다.')] },
      { label: '대장간의 마르타에게 종 거는 법 듣기', need: 1, event: 'talk', npc: 'marta', lines: [
        marta('…어젯밤 그 아이는 탓하지 마라. 나도 사위를 생각하면 가만있기 힘들었으니.'),
        marta('종을 거는 법을 일러 주마. 옛 고리는 녹이 슬었을 게다. 쐐기로 고리를 고정하고, 도르래에 줄을 걸어 둘이 올려라.'),
        marta('종이 들보에 안전하게 걸린 뒤에야 줄 당기는 손을 놓아도 된다. 마지막엔 줄을 세 번 꿰어 묶고, 입이 강 쪽을 보게 맞춰라.'),
        marta('서두르면 종이 떨어진다. 어젯밤 소리에 저것도 눈치를 챘을 테니, 섬에 닿으면 한눈팔지 마라.'),
        hero('명심할게요, 할머니. 절대로 서두르지 않겠습니다.')] },
    ],
    rewardXp: 360, rewardGold: 250, rewardItems: [{ id: 'slime-gel', count: 4 }],
    offer: [hero('(종은 찾았는데…. 노래에서는 "혀를 단 청동"이랬지.)')],
    reminder: [marta('추 없는 종은 쇳덩이다. 모르간에게 물어봐라.')],
    // 단계: 0 마르타, 1 강가의 모르간, 2 늪 입구의 모르간, 3 추, 4 늪에서 달아나기, 5 마르타(밤), 6 마르타(아침)
    remindersByStep: {
      marta: [{ steps: [1, 4], lines: [marta('추를 찾거든 곧장 가져오너라. 그 무게면 혼자 들기도 벅찰 게다.')] }],
      morgan: [{ steps: [3, 4], lines: [morgan('추는 동쪽 끝 진흙에 있소. 메거든 싸우지 말고 이리로 뛰시오.')] }],
    },
    done: [
      hero('(종은 제자리에서만 운다.)'),
    ],
  },
  {
    // 퀘스트 13 (docs/story-chapter2.md "안개섬"): 마르타가 되찾은 밀랍으로 귀마개를 만들고 그림자 경고를 전한다 →
    // 강가의 모르간과 출발(밀수선 도강 연출) → 갈림길의 표지석을 등불로 비춰 환영을 가린다 → 시아의 환영을 지나친다 →
    // 사당 둘레의 안개 고치를 찾는다(종을 배에 둔 에반·모르간이 올라온다) → 조안의 고치 앞의 에반.
    id: 'mist-island', title: '안개섬', giver: 'marta', main: true, requires: 'bell-tongue', completeOnTarget: true, turnIn: 'evan',
    objective: { label: '대장간의 마르타에게 귀마개 받기', need: 1, event: 'talk', npc: 'marta' },
    steps: [
      { label: '대장간의 마르타에게 귀마개 받기', need: 1, event: 'talk', npc: 'marta', lines: [
        narrate('마르타의 대장간', '마르타가 창고에서 되찾은 노란 밀랍을 화덕 곁에서 녹여, 손가락 마디만 한 귀마개를 여섯 알 빚었다.'),
        marta('세 사람 몫이다. 밀랍이 귀는 막아 줄 게다. 종소리도, 그리운 목소리도.'),
        marta('하지만 섬에서는 꿈이 눈으로 스며든다고 했어. 할머니가 그러셨지. 섬에서 아는 얼굴을 만나거든, 등불 아래 그림자부터 보라고.'),
        marta('그림자가 없으면 따라가지 말랬어. …잔소리인 줄만 알았는데.'),
        marta('종을 걸기 전까지 저것이 가만있지는 않을 게다.'),
        hero('그건 제가 막을게요. 종은 에반 할아버지랑 모르간 씨가 옮겨 주실 거예요.'),
        marta('모르간이 도르래와 굵은 밧줄, 쐐기와 망치를 챙겼다더라. 배의 등불도 가져가거라. 섬에선 그게 눈이 될 게다.'),
      ] },
      { label: '강가의 모르간과 안개섬으로 건너가기', need: 1, event: 'talk', npc: 'morgan', cutscene: 'island-crossing', lines: [
        morgan('도르래, 밧줄, 쐐기, 망치. 종은 배 가운데 묶어 두었소. 등불은… 여기.'),
        evan('조안이 저기 있어. 길 잃지 말고 똑바로 저어라.'),
        morgan('말뚝은 내 손이 기억하오. 그 섬에 종을 떼러 간 것도 나요. …이번엔 끝까지 젓겠소.'),
        hero('귀마개 다 끼셨죠? …가요.'),
      ] },
      { label: '갈림길의 표지석을 등불로 비춰 보기', need: 1, event: 'inspect', map: 'mist-island', spot: 'island-fork' },
      { label: '왼쪽 길로 사당에 오르기', need: 1, event: 'inspect', map: 'mist-island', spot: 'sia-illusion' },
      { label: '사당 둘레 살피기', need: 1, event: 'inspect', map: 'mist-island', spot: 'island-cocoons', moveTo: 'island-cocoons' },
      { label: '조안의 고치 앞의 에반에게 가기', need: 1, event: 'talk', npc: 'evan', lines: [
        narrate('사당 마당', '에반은 조안의 고치 앞에 무릎을 꿇고 있었다. 고치 안에서 조안이 숨을 쉴 때마다 안개 껍질이 조금씩 부풀었다.'),
        evan('…조안. 아빠 왔다.'),
        hero('칼로는 안 갈라져요. …종을 울려야 풀릴 거예요.'),
        morgan('그럼 걸어야지. 종은 아래 갈림길까지 옮겨 두었소. 이제 들보까지 올리면 되오.'),
        evan('…그래. 서두르자.'),
      ] },
    ],
    rewardXp: 320, rewardGold: 80, rewardItems: [{ id: 'marta-wax-earplug', count: 1 }],
    offer: [hero('(종에 혀도 달았어. 이제 섬으로 가져가서 걸기만 하면 돼.)')],
    reminder: [marta('귀마개를 꼭 끼거라. 그리고 그림자부터 봐라.')],
    // 단계: 0 마르타, 1 강가의 모르간(도강), 2 갈림길, 3 시아의 환영, 4 고치, 5 에반
    remindersByStep: {
      morgan: [
        { steps: [1, 1], lines: [morgan('짐은 다 실었소. 귀마개를 끼고 오시오.')] },
        { steps: [2, 4], lines: [morgan('종은 내가 지키고 있겠소. 길을 먼저 봐 주시오. …등불을 놓치지 마시오.')] },
      ],
      evan: [{ steps: [2, 4], lines: [evan('조안이 저 안 어딘가에 있어. …눈에 보이는 걸 다 믿지는 마라.')] }],
    },
    done: [evan('조안을 데리고 돌아간다. 꼭.')],
  },
  {
    // 퀘스트 14 (docs/story-chapter2.md "안개를 잣는 자"): 쓰러뜨릴 수 없는 권속에게서 종을 지키는 버티기 싸움.
    // 종을 나르는 동안(1막) → 들어 올리는 동안(에반이 줄을 당긴다) → 안전 고정 뒤 마지막 매듭(분신이 매듭과 고치로 간다).
    // 실패하면 처음부터 다시 한다. 진행은 combat/holdout.ts, 장면은 combat/MistHoldout.ts.
    id: 'mist-weaver', title: '안개를 잣는 자', giver: 'evan', main: true, requires: 'mist-island', completeOnTarget: true,
    objective: { label: '사당 앞의 모르간과 이야기하기', need: 1, event: 'talk', npc: 'morgan' },
    steps: [
      { label: '사당 앞의 모르간과 이야기하기', need: 1, event: 'talk', npc: 'morgan', lines: [
        morgan('준비됐소. 에반과 내가 종을 메고 올라오겠소. 들보까지만 오면 고리는 내가 맞추지.'),
        narrate('사당 마당', '그때 섬 전체의 안개가 한 몸처럼 일어섰다. 사당 지붕보다 높은 그림자가 마당 한가운데에 고였다.'),
        narrate('안개를 잣는 자', '종이 멈췄으니, 이제 내 차례지. 너희의 꿈은 달콤하더구나.'),
        narrate('안개를 잣는 자', '…칼 든 아이. 네 꿈에서는 작은 계집아이 냄새가 나는구나.'),
        hero('(귀를 막았는데 들려. …머릿속에서 말하고 있어.)'),
        hero('등불은 기둥에 걸게요. 두 분은 종을! 제가 막을게요!'),
      ] },
      { label: '종이 매달릴 때까지 버티기', need: 1, event: 'kill', map: 'mist-island', encounter: 'mist-holdout' },
      { label: '조안 곁의 에반에게 가기', need: 1, event: 'talk', npc: 'evan', lines: [
        hero('…한 번도 제대로 벤 느낌이 없었어.'),
        evan('이긴 게 아니다. 재운 거지. 옛날 사람들도 그랬어.'),
        line2('joan', '조안', '…아빠? 아빠 노 젓는 소리가 들렸는데… 아무리 걸어도 가까워지지 않았어.'),
        evan('그래. 아빠다. 이제 다 왔다.'),
        line2('joan', '조안', '…며칠이나 지났어? 하룻밤인 줄 알았는데.'),
        narrate('사당 마당', '깨어난 사람들은 기력이 없어 스스로 걷지 못했다.'),
      ] },
    ],
    rewardXp: 600, rewardGold: 200,
    offer: [evan('종을 걸자. 조안이… 사람들이 저 안에서 꿈을 먹히고 있어.')],
    reminder: [evan('종을 걸 때까지 버텨 다오. 사람이 다치면 안 돼.')],
    // 단계: 0 모르간, 1 버티기, 2 에반
    remindersByStep: {
      morgan: [{ steps: [1, 1], lines: [morgan('떨어뜨리지 않아… 이번엔 안 떨어뜨려.')] }],
    },
    done: [
      evan('…고맙다. 이 말밖에 못 하겠구나.'),
      hero('무사히 깨어나서 정말 다행이에요. 이제 마을로 모시고 가요.'),
    ],
  },
  {
    // 퀘스트 15 (docs/story-chapter2.md "다시 뜨는 배"): 깨어난 사람들을 배에 태워 나루로 → 조안과 에반의 재회 →
    // 며칠 뒤 저녁 모르간의 고백과 속죄의 조건 → 이튿날 아침 에반의 배로 동쪽 강변에 도착한다. 2장의 끝.
    id: 'rising-boat', title: '다시 뜨는 배', giver: 'morgan', main: true, requires: 'mist-weaver', completeOnTarget: true, turnIn: 'joan',
    objective: { label: '모래톱의 모르간과 나루로 돌아가기', need: 1, event: 'talk', npc: 'morgan' },
    steps: [
      { label: '모래톱의 모르간과 나루로 돌아가기', need: 1, event: 'talk', npc: 'morgan', cutscene: 'return-crossing', lines: [
        morgan('다 태웠소. 여섯 사람. 하나도 빠짐없이.'),
        morgan('…종소리가 들리오? 바람에 저절로 울고 있소.'),
        hero('네… 아까랑은 다르게 맑은 소리예요. 이제 정말 끝났나 봐요.'),
      ] },
      { label: '강가의 에반과 조안에게 가기', need: 1, event: 'talk', npc: 'joan', rewardFlaskCharges: 1, morning: true, wake: { title: '며칠 뒤', sub: '물안개 나루' }, lines: [
        narrate('강가', '나루의 강가에 사람들이 몰려나왔다. 어부의 딸이 아버지의 품에 뛰어들었고, 약초 가게 할머니는 남편의 손을 오래 쥐었다.'),
        narrate('강가', '방앗간 젊은이는 형을 업고 울었다. 마르타는 사위를 보고 아무 말 없이 고개를 끄덕였다. 토비의 어머니가 아이를 끌어안았다.'),
        line2('joan', '조안', '아빠… 나 혼자 서 볼게. 괜찮아.'),
        evan('천천히 해라. 넌 늘 서두르는 게 탈이야.'),
        line2('joan', '조안', '…시온이라고 했지? 아빠한테 들었어. 고마워. 정말로.'),
        hero('저는 옆에서 막기만 했어요. 종은 에반 할아버지랑 모르간 씨가 거셨고요.'),
        herbalist('시온아, 너도 이리 와. 팔 좀 보자. …이런, 네 상처는 돌볼 틈도 없었겠구나.'),
        herbalist('물약 병 이리 주렴. 네가 쓰던 약은 이 큰 병에 옮겨 두고, 한 모금 더 채워 주마. 강 건너에서도 필요할 때 아끼지 말고 마셔.'),
        hero('…고맙습니다, 할머니.'),
      ] },
      { label: '저녁, 강가의 모르간에게 가기', need: 1, event: 'talk', npc: 'morgan', morning: true, wake: { title: '이튿날 아침', sub: '물안개 나루' }, lines: [
        narrate('강가의 저녁', '조안이 처음으로 혼자 일어선 날 저녁. 모르간이 에반과 마을 사람들 앞에 무릎을 꿇었다.'),
        morgan('종을 뗀 건 나요. 밀수로 번 돈에 더 보태 보겠다고 그랬소. 첫 실종이 났을 때도 입을 다물었고, 가짜 종으로 사람들 겁을 준 것도 내 짓이오.'),
        narrate('강가의 저녁', '방앗간 젊은이가 모르간의 멱살을 잡았다. 조안은 에반의 팔을 짚고 그들 사이로 한 걸음 나섰다.'),
        line2('joan', '조안', '고치 안에서 노 젓는 소리를 들었어요. 우리를 데리러 온 배였어요.'),
        evan('…네 배로 여섯을 데려왔다. 그건 안다.'),
        marta('밀수로 번 돈은 사당과 나루를 고치는 데 내놔라. 종은 내가 돌볼 테니 들보와 줄은 네가 살펴. 밤마다 망루에 올라 종소리가 끊기지 않는지 지켜보고.'),
        evan('그리고 나루의 배는 다시 띄운다. 네 창고의 곡식은 굶은 집부터 나눠라.'),
        marta('사라졌던 여섯 집안도 네가 돌봐라. 이름만 올려 두고 끝낼 일이 아니다.'),
        morgan('…그러겠소. 죽을 때까지.'),
        narrate('강가의 저녁', '그날 밤 모르간은 망루에 올라섰다. 강바람을 타고 사당의 종소리가 들려왔다.'),
        hero('(용서한 건 아닐 거야. …그래도 내일은 배가 뜨겠지.)'),
      ] },
      { label: '강가의 조안과 이야기하기', need: 1, event: 'talk', npc: 'joan', lines: [
        line2('joan', '조안', '시온, 동쪽으로 간다며? 여울 너머까지는 내가 데려다줄게.'),
        line2('joan', '조안', '섬에는 엄마 목소리에 홀려서 갔잖아. 이번엔 내 발로 가고 싶어. 내가 가고 싶은 데로.'),
        line2('joan', '조안', '강은 내가 제일 잘 알아. 길잡이 필요하지? …아빠가 허락했어. 겨우. 아, 말 편하게 해. 동갑인 것 같은데.'),
        evan('그 애 고집은 나도 못 꺾는다. 데려가 다오. 대신 꼭 돌려보내라.'),
        hero('…알았어. 부탁할게, 조안.'),
        evan('잠깐. 모르간네 배에서 본 사람이 있대. 그 검은 무리가 여울을 건넌 뒤 동쪽 숲으로 들어갔다더군. 네가 찾는 게 그쪽이냐?'),
        hero('…네. 이번에는 놓치지 않을 거예요.'),
        narrate('나루터', '에반이 선착장에서 밧줄을 풀었다. 조안이 노를 잡자 시온을 태운 배가 물살을 타고 나아갔다.'),
      ] },
    ],
    rewardXp: 440, rewardGold: 150,
    offer: [morgan('사람들을 배에 태웁시다. 섬에 오래 두면 안 되오.')],
    reminder: [morgan('배는 모래톱에 대 두었소.')],
    // 단계: 0 모래톱의 모르간, 1 강가의 조안, 2 저녁의 모르간, 3 아침의 조안
    remindersByStep: {
      evan: [
        { steps: [2, 2], lines: [evan('조안이 혼자 일어섰다. 오늘 저녁 모르간의 이야기를 들어야지.')] },
        { steps: [3, 3], lines: [evan('배는 띄울 준비가 끝났다. 조안과 이야기해 보거라.')] },
      ],
    },
    done: [line2('joan', '조안', '저기 모래톱이 보여? 다 왔어. 자, 발밑 조심해.')],
  },
  // ---------------------------------------------------------------- 3장 메인 1 (docs/story-chapter3.md, story/chapterThree.ts)
  {
    // 다시 뜨는 배를 마치면 저절로 받는다(조안이 동료로 함께한다). 작은 단락 넷: 끊긴 발자국 · 흰 꽃 표식 · 버들목 · 꽃 자국.
    id: 'white-flower-mark', title: '흰 꽃 표식', giver: 'joan', main: true, requires: 'rising-boat', completeOnTarget: true, turnIn: 'willow-innkeeper',
    objective: { label: '강가 길 바위 여울의 발자국 살펴보기', need: 1, event: 'inspect', spot: 'ford-footprints', map: 'river-road' },
    sections: [
      { title: '끊긴 발자국', steps: 2 },
      { title: '흰 꽃 표식', steps: 3 },
      { title: '버들목', steps: 1 },
      { title: '꽃 자국', steps: 5 },
    ],
    steps: [
      { label: '강가 길 바위 여울의 발자국 살펴보기', need: 1, event: 'inspect', spot: 'ford-footprints', map: 'river-road' },
      { label: '여울가의 흰 꽃 표식 살펴보기', need: 1, event: 'inspect', spot: 'white-flower-mark', map: 'river-road' },
      { label: '순례자를 둘러싼 여울 미끄럼이', need: 3, event: 'kill', map: 'river-road', monster: 'shoal-glider' },
      { label: '물빛 까치에게서 흰 꽃 지팡이 되찾기', need: 3, event: 'kill', map: 'river-road', monster: 'water-magpie' },
      { label: '젊은 순례자 에녹과 이야기하기', need: 1, event: 'talk', npc: 'enok', reward: { xp: 600, gold: 150 }, lines: [
        narrate('강가 풀밭', '되찾은 지팡이 셋을 건네자, 흰 꽃 장식이 달린 지팡이를 받아 든 순례자들이 고개를 숙였다.'),
        enokLine('저는 에녹이라고 해요. 어머니 아우레아께서 보내 주신 분인가 봐요. 정말 고맙습니다.'),
        enokLine('한두 달 전에 이 길로 흰 꽃의 치유사님이 지나가셨어요. 손을 얹으시면 상처가 꽃처럼 아물었대요.'),
        enokLine('저희도 그분이 계신 곳으로 가는 길이에요.'),
        hero('혹시… 마물한테 당해서 몸속부터 갉아먹히는 병도 고치셨어요?'),
        enokLine('마물한테요? …그러고 보니 버들목에 그런 아이가 있었대요. 팔에 잿빛 반점이 번졌는데 그분이 고쳐 주셨다고. 이 지류만 따라가면 돼요.'),
        line2('joan', '조안', '버들목이면 내가 아는 길이야. 역참도 있으니까 검은 무리 소문도 물어볼 수 있을 거야.'),
      ] },
      { label: '버들목 역참의 바스크에게 소문 부탁하기', need: 1, event: 'talk', npc: 'basque', lines: [
        basqueLine('역참이오. 편지 부칠 거요, 소식 찾을 거요?'),
        hero('검은 짐승 떼를 찾고 있어요. 한 놈은 등에 뭘 지고 있고요. 혹시 본 사람이 있을까요?'),
        basqueLine('검은 짐승 떼라… 뱃사공들 돌아오면 물어보리다. 아는 사람이 있으면 여기 역참에 소식 남겨 두라고 하겠소.'),
        hero('그리고… 흰 꽃의 치유사님이 고쳐 준 아이가 여기 산다던데요.'),
        basqueLine('도나네 아이 얘기로군. 마을 남쪽 아래 도나네 집을 찾아가 보시오. 동네에서 모르는 사람이 없지.'),
      ] },
      { label: '도나의 집 앞 아린과 이야기하기', need: 1, event: 'talk', npc: 'arin', lines: [
        arinLine('형, 처음 보는 사람이다! 이거 봐!'),
        narrate('도나의 집 앞', '아이가 손등을 내민다. 흰 꽃 모양으로 아문 흉터.'),
        arinLine('다 낫고 나면 꽃 자국이 남는대! 멋지지?'),
        hero('…응. 정말 멋지다. 어머니는 계시니?'),
      ] },
      { label: '아린의 어머니 도나에게 이야기 듣기', need: 1, event: 'talk', npc: 'dona', lines: [
        donaLine('강가 버들밭에서 검은 마물에게 스친 뒤로 팔에 잿빛 반점이 번졌어요. 아이 손이 얼음처럼 차가워지고…'),
        donaLine('한 달 반쯤 전 그분이 사흘을 곁에 계셨어요.'),
        narrate('도나의 집 앞', '도나는 잠시 머뭇거린다.'),
        donaLine('아이를 고쳐 주신 뒤에도 그분 얼굴이 종이처럼 하얬어요. "너무 늦기 전에 닿아야 온전히 낫는다"며 숨을 고르시던 게 아직도 눈에 선해요.'),
        hero('(리네아… 아직 늦지 않았겠지.)'),
        donaLine('그 마물들, 아직도 버들밭에 있어요. 마을 아이들이 밤마다 무서워해요.'),
        hero('제가 가 볼게요.'),
      ] },
      { label: '버들밭의 잿빛 반점의 사냥개', need: 1, event: 'kill', map: 'willow-field', monster: 'ashen-hound' },
      { label: '도나에게 알리기', need: 1, event: 'talk', npc: 'dona', lines: [
        hero('버들밭에 있던 놈들, 이제 안 와요.'),
        hero('(로웬에 왔던 놈들이랑 똑같았어. 아린도, 리네아도… 같은 놈들한테 당한 거야.)'),
        donaLine('정말요? …고마워요. 오늘은 여관에서 푹 쉬고 가세요. 주인한테 제 이름을 대면 따뜻한 방을 줄 거예요.'),
        line2('joan', '조안', '시온, 얼굴이 하얘. 오늘은 쉬자. 내일 일은 내일 생각해.'),
      ] },
      { label: '버들목 여관에서 하룻밤 묵기', need: 1, event: 'talk', npc: 'willow-innkeeper', night: true, lines: [
        innLine('도나가 보냈다고? 그럼 제일 따뜻한 방을 줘야지.'),
        narrate('버들목 여관', '창밖으로 지류의 물소리가 낮게 들려온다. 방으로 올라가기 전부터 잠이 쉽게 오지 않을 것 같았다.'),
        hero('(그 사람이면 리네아를 고칠 수 있어. …늦지만 않으면.)'),
      ] },
    ],
    rewardXp: 900, rewardGold: 200,
    offer: [
      line2('joan', '조안', '여기 물살은 얕아도 바닥이 미끄러워. 내 삿대 끝만 따라와.'),
      line2('joan', '조안', '아빠가 말한 동쪽 숲길이 저쪽이야. 발자국이 지류를 따라 올라가. 강가 길로 가 보자.'),
    ],
    reminder: [line2('joan', '조안', '발자국을 따라가자. 지류를 거슬러 오르면 돼.')],
    // 단계: 0 발자국 · 1 표식 · 2 미끄럼이 · 3 까치 · 4 에녹 · 5 바스크 · 6 아린 · 7 도나 · 8 사냥개 · 9 도나 · 10 여관
    remindersByStep: {
      enok: [{ steps: [3, 3], lines: [{ speaker: '에녹', portrait: 'enok-empty', text: '지팡이 셋을 저 까치들이 물고 갔어요. 강가 자갈 둑 쪽이에요!' }] }],
      basque: [{ steps: [6, 10], lines: [basqueLine('도나네 집은 마을 남쪽 아래요. 아이가 뛰어다니는 집이니 금방 찾을 거요.')] }],
      dona: [{ steps: [8, 8], lines: [donaLine('버들밭은 마을 북쪽 길로 나가면 돼요. 조심하세요.')] }],
      arin: [{ steps: [7, 10], lines: [arinLine('엄마한테 얘기 들었어? 나 진짜 아팠었대!')] }],
      'willow-innkeeper': [{ steps: [5, 9], lines: [innLine('버들목 여관이오. 방은 있으니 쉬어 갈 거면 말하시오.')] }],
    },
    // 대화가 끝난 뒤 하룻밤 연출(spendNight)이 이어지므로, 완료 대사와 다음 메인의 의뢰(조안)는 잠들기 전의 말이다.
    done: [innLine('방은 이층 끝, 강이 보이는 쪽이오. 푹 쉬시오.')],
  },
  // ---------------------------------------------------------------- 3장 메인 2 (docs/story-chapter3.md, story/chapterThree.ts)
  {
    // 흰 꽃 표식을 마치면 저절로 받는다. 작은 단락 셋: 강 끝의 약속(조안이 나루로 돌아간다) · 역참의 편지 · 지도장수.
    // 조안은 단계 0의 나루터에서 동료에서 빠져 그 자리에 서고(chapterThree.ts joanLeftParty), 단계 1의 대화 뒤 배를 저어 떠난다.
    // 단계 7(지도 사기)을 마치면 장면이 "깎아 준 반값도 치를지"를 묻는다(라젠 유대 "렌의 외상값"의 시작, REN_DEBT_KEY).
    id: 'river-end-promise', title: '강 끝의 약속', giver: 'joan', main: true, requires: 'white-flower-mark', completeOnTarget: true, turnIn: 'basque',
    objective: { label: '조안과 강길 끝 나루터까지 걷기', need: 1, event: 'inspect', spot: 'willow-dock', map: 'willow-village' },
    sections: [
      { title: '강 끝의 약속', steps: 2 },
      { title: '역참의 편지', steps: 4 },
      { title: '지도장수', steps: 3 },
    ],
    steps: [
      { label: '조안과 강길 끝 나루터까지 걷기', need: 1, event: 'inspect', spot: 'willow-dock', map: 'willow-village' },
      { label: '나루터의 조안과 이야기하기', need: 1, event: 'talk', npc: 'joan', reward: { xp: 500, gold: 150 }, lines: [
        line2('joan', '조안', '나 이제 아빠한테 돌아갈게. 혼자 배 띄우게 둘 수는 없잖아.'),
        line2('joan', '조안', '그래도 언젠가 강 끝까지 가 볼 거야. 바다라는 데까지.'),
        hero('…같이 와 줘서 고마웠어, 조안. 혼자였으면 여울에서 길을 잃었을 거야.'),
        line2('joan', '조안', '시온. 누가 부른다고 따라가면 안 돼. …나는 엄마인 줄 알고 따라갔다가 고치 속에 갇혔잖아.'),
        line2('joan', '조안', '그러니까 이번엔 네가 불러. 시아를.'),
        hero('…응. 내가 부를게.'),
        line2('joan', '조안', '나루에 오면 들러. 강을 건널 땐 내가 노를 저어 줄게.'),
      ] },
      { label: '버들목 역참의 바스크에게 가기', need: 1, event: 'talk', npc: 'basque', lines: [
        basqueLine('아, 마침 잘 왔소. 로웬에서 온 편지 묶음이 있소.'),
        basqueLine('물안개 나루 여관 앞으로 갔던 걸, 그 집 주인이 강 건너 역참들을 도는 배달꾼한테 맡겼다더군. 오늘 아침 렌이 날라 왔소.'),
        hero('로웬에서요…?'),
        narrate('버들목 역참', '바스크가 끈으로 묶은 편지 묶음을 내밀었다. 겉봉에 로웬과 시온의 이름이 적혀 있다.'),
      ] },
      { label: '리네아의 편지 읽기', need: 1, event: 'inspect', spot: 'linea-letter', map: 'in-willow-station' },
      { label: '에일라의 쪽지 읽기', need: 1, event: 'inspect', spot: 'eila-note', map: 'in-willow-station' },
      { label: '페른의 쪽지 읽기', need: 1, event: 'inspect', spot: 'fern-note', map: 'in-willow-station' },
      { label: '역참 마당의 지도장수 렌에게 지도 묻기', need: 1, event: 'talk', npc: 'ren', lines: [
        { ...renLine('지도 한 장? 길 잃는 값보다는 싸.'), illustration: 'ren-road-map-rolled' },
        renLine('편지에 로웬이라고 써 있던데, 시온. 고개 너머 그 마을? 페른이 가끔 도는 데지. 그 수레꾼하고는 오래 거래했거든.'),
        hero('그 편지를 날라 주신 분이세요? 고맙습니다. …큰 길 지도는 얼마예요?'),
        { ...renLine('남동쪽 큰 길까지 다 담은 거면 300골드. 대신 로웬의 수확제 이야기 하나 해 주면 반값.'), illustration: 'ren-road-map-rolled' },
        hero('수확제 이야기요?'),
        renLine('역참을 돌다 보면 이야기가 제일 귀하거든. 다른 마을 축제 얘기는 지도 귀퉁이에 그려 넣기 좋아.'),
        narrate('역참 마당', '시온은 수확제 밤 하늘로 오르던 등불 이야기를 했다. 그 밤이 어떻게 끝났는지는 말하지 않았다.'),
        { ...renLine('좋네, 그런 건 돈 주고도 못 사지. 150골드만 받을게.'), illustration: 'ren-road-map-rolled' },
      ] },
      { label: '렌에게 큰 길 지도 사기 (150골드)', need: 1, event: 'talk', npc: 'ren', cost: 150,
        purchase: { title: '지도 사기', text: '렌의 큰 길 지도를 산다. 수확제 이야기로 값을 반으로 깎았다.', what: '지도값' }, lines: [
          { ...narrate('역참 마당', '렌이 가방에서 둘둘 만 지도를 꺼내 펼쳤다. 바람에 날린 귀퉁이 한 장이 마침 시온의 발치에 떨어졌다.'), illustration: 'ren-road-map-open' },
          { ...renLine('운이 좋네. 자, 여기가 버들목. 순례자 길은 마을 남동쪽 길목에서 시작해.'), illustration: 'ren-road-map-open' },
          hero('혹시… 라젠이라는 정보상을 아세요? 사람을 찾으려면 그 사람이 제일 빠르다고 들었어요.'),
          renLine('아, 그 사람? 찾으면 늘 딴 이름을 쓴다더라. 운이 좋으면 길에서 스칠지도.'),
          hero('그럼 흰 꽃의 치유사는요? 친구가 아파요. 잿빛 반점이 번져서.'),
          { ...renLine('흰 꽃의 치유사라면 남동쪽 교단의 하얀 샘 치유원에 있다더라. 여기서 순례자 길로 가면 먼저 연못골을 지나는데…'), illustration: 'ren-road-map-open' },
          renLine('요 며칠 거기서 내려온 사람이 없어. 꽃이 너무 폈다나. 이상하지?'),
          hero('(연못골… 에녹 씨 일행도 그쪽으로 갔는데.)'),
        ] },
      { label: '역참의 바스크에게 연못골 소식 묻기', need: 1, event: 'talk', npc: 'basque', lines: [
        basqueLine('렌한테 지도를 샀소? 잘했소. 먼젓번 렌 영감 지도는 반이 엉터리였는데, 젊은 렌은 틀린 데가 없더군.'),
        hero('렌 씨가 그러는데, 연못골에서 내려온 사람이 없대요.'),
        basqueLine('맞소. 연못골 역참 상자가 열흘째 비어 있소. 늘 오던 편지가 한 통도 안 와. 올라간 사람은 있는데 내려온 사람이 없지.'),
        basqueLine('어제 흰 꽃 지팡이를 든 순례자들도 그쪽으로 올라갔는데… 소식이 없소.'),
        basqueLine('그리고 남쪽에서 피난민 행렬이 올라온다더군. 늙은 용병이 앞장선다나. 길이 어수선하니 조심하시오.'),
        hero('어차피 거길 지나야 하얀 샘이에요. 가 볼게요.'),
        basqueLine('…말려도 갈 얼굴이로군. 검은 무리 소식이 오면 연못골 역참 상자로도 보내 두리다.'),
      ] },
    ],
    rewardXp: 800, rewardGold: 200, rewardItems: [{ id: 'ren-road-map', count: 1 }, { id: 'linea-letter-willow', count: 1 }],
    // 흰 꽃 표식의 끝(여관의 하룻밤 전)에 이어서 듣는다.
    offer: [
      line2('joan', '조안', '시온, 내일 아침엔 강길 끝 나루터까지 같이 걷자. 마을 동쪽 끝, 잔교가 있는 데야.'),
      line2('joan', '조안', '거기까지가 내가 약속한 길이야.'),
    ],
    reminder: DOCK_REMINDER,
    // 단계: 0 나루터 · 1 조안 · 2 바스크 · 3~5 편지 · 6 렌 · 7 지도 사기 · 8 바스크
    // 조안의 길 안내는 나루터에 닿기 전까지만: 작별한 뒤 물안개 나루의 조안은 제 평소 말을 한다(chapterThree.ts).
    remindersByStep: {
      joan: [{ steps: [0, 0], lines: DOCK_REMINDER }],
      basque: [
        { steps: [3, 5], lines: [basqueLine('편지는 거기 탁자에서 천천히 읽으시오. 아무도 안 건드리니.')] },
        { steps: [6, 7], lines: [basqueLine('길을 찾는다면 마당의 렌한테 지도부터 사시오. 그 편지 날라 온 친구요.')] },
      ],
    },
    done: [basqueLine('앞으로 올 편지는 내가 잘 맡아 두리다. 답장 쓸 일이 생기면 어느 역참 상자에든 넣으시오. 강을 따라 다 이어져 있으니.')],
  },
  // ---------------------------------------------------------------- 3장 메인 3 (docs/story-chapter3.md, story/chapterThree.ts)
  {
    // 강 끝의 약속을 마치면 저절로 받는다. 작은 단락 다섯: 멈춘 꽃밭 · 물길을 따라 · 시들지 않는 정원지기 · 다시 흐르는 아침 · 흰 꽃의 길.
    // 카야는 단계 1의 대화 뒤부터 덩굴을 끊는 단계(13)까지 연못골에서 함께 싸운다(저장되지 않는 동료, chapterThree.ts kayaFightsAlong).
    // 단계 13을 살펴보면 아침으로 넘어간다. 마지막 대화 뒤 "3장 끝" 자막이 뜬다.
    id: 'undying-garden', title: '시들지 않는 정원', giver: 'basque', main: true, requires: 'river-end-promise', completeOnTarget: true, turnIn: 'fork-pilgrim',
    objective: { label: '순례자 길을 지나 연못골의 물이 고인 골목 살펴보기', need: 1, event: 'inspect', spot: 'flooded-lane', map: 'pond-village' },
    sections: [
      { title: '멈춘 꽃밭', steps: 3 },
      { title: '물길을 따라', steps: 7 },
      { title: '시들지 않는 정원지기', steps: 3 },
      { title: '다시 흐르는 아침', steps: 4 },
      { title: '흰 꽃의 길', steps: 2 },
    ],
    steps: [
      { label: '순례자 길을 지나 연못골의 물이 고인 골목 살펴보기', need: 1, event: 'inspect', spot: 'flooded-lane', map: 'pond-village' },
      { label: '활을 겨눈 사냥꾼과 이야기하기', need: 1, event: 'talk', npc: 'kaya', lines: [
        narrate('물이 고인 골목', '활을 겨누던 젊은 사냥꾼이 시온의 얼굴을 보고 시위를 늦춘다.'),
        kayaLine('…덩굴에 안 감긴 사람이네.'),
        kayaLine('우물물 마시지 마. 그 물 마신 사람부터 다 저렇게 굳었어. 살아 있는데… 아무도 움직이질 않아.'),
        hero('그럼 그쪽은… 괜찮은 거예요?'),
        kayaLine('카야. 마을 사냥꾼이야. 며칠 바깥 숲에서 사냥하느라 내 물통 물만 마셨어. 돌아와 보니 마을이 이 꼴이었어. 그게 열흘 전이야.'),
        kayaLine('다들 굶지도 않고, 여위지도 않아. …그게 더 무서워.'),
        hero('저는 시온이에요. 어제 순례자들이 이리로 올라왔을 텐데, 혹시 못 봤어요? 흰 꽃 지팡이를 든.'),
        kayaLine('…역참 길 어귀 우물가로 가 봐.'),
      ] },
      { label: '역참 길 어귀 우물가의 에녹 찾기', need: 1, event: 'talk', npc: 'enok', lines: [
        narrate('역참 길 어귀 우물가', '흰 꽃 지팡이 셋이 우물에 나란히 기대어 있다. 그 곁에 에녹과 순례자 둘이 덩굴에 감긴 채 웃고 있다.'),
        hero('에녹 씨…!'),
        { speaker: '에녹', portrait: 'enok-empty', text: '아프지 않아요… 어머니 품 같아요…' },
        narrate('역참 길 어귀 우물가', '에녹은 시온을 알아보지 못한다.'),
        kayaLine('마지막으로 올라온 사람들이야. 목마르다고 우물물부터 마셨어. 말릴 새도 없었어.'),
        hero('덩굴을 끊으면…'),
        kayaLine('해 봤어. 물을 잔뜩 먹고 팽팽하게 불어서 칼이 안 들어. 끊어도 그 자리에서 또 자라.'),
        kayaLine('연못 사당 쪽이 제일 심해. 꽃도, 물도. …같이 가 줄래?'),
        hero('같이 가요.'),
      ] },
      { label: '연못 사당 우물가 살펴보기', need: 1, event: 'inspect', spot: 'wilted-flower', map: 'pond-village' },
      { label: '서쪽 물길의 수로지기', need: 1, event: 'kill', map: 'pond-village', monster: 'channel-keeper' },
      { label: '서쪽 수문 내리기', need: 1, event: 'inspect', spot: 'sluice-west', map: 'pond-village' },
      { label: '북쪽 물길의 수로지기', need: 1, event: 'kill', map: 'pond-village', monster: 'channel-keeper' },
      { label: '북쪽 수문 내리기', need: 1, event: 'inspect', spot: 'sluice-north', map: 'pond-village' },
      { label: '동쪽 물길의 수로지기', need: 1, event: 'kill', map: 'pond-village', monster: 'channel-keeper' },
      { label: '동쪽 수문 내리기', need: 1, event: 'inspect', spot: 'sluice-east', map: 'pond-village' },
      { label: '연못 사당 앞마당으로 가기', need: 1, event: 'inspect', spot: 'shrine-yard', map: 'pond-village' },
      { label: '시들지 않는 정원지기', need: 1, event: 'kill', map: 'pond-village', encounter: 'undying-gardener',
        reward: { xp: 1200, gold: 250, items: [{ id: 'bronze-ingot', count: 1 }] } },
      { label: '우물가에 떨어진 꽃잎 살펴보기', need: 1, event: 'inspect', spot: 'fallen-petal', map: 'pond-village' },
      { label: '느슨해진 덩굴 끊기', need: 1, event: 'inspect', spot: 'loosened-vines', map: 'pond-village' },
      { label: '깨어난 에녹과 이야기하기', need: 1, event: 'talk', npc: 'enok', lines: [
        narrate('역참 길 어귀 우물가', '에녹이 손목에 남은 덩굴 자국을 한참 내려다본다.'),
        { speaker: '에녹', portrait: 'enok', text: '시온 씨… 또 구해 주셨네요.' },
        { speaker: '에녹', portrait: 'enok', text: '어머니의 물이… 사람을 이렇게 묶을 수도 있나요?' },
        narrate('역참 길 어귀 우물가', '시온은 대답하지 못했다.'),
        { speaker: '에녹', portrait: 'enok', text: '…그래도 하얀 샘까지는 가 볼게요. 그분께 여쭤봐야겠어요.' },
        narrate('역참 길 어귀 우물가', '에녹은 지팡이의 흰 꽃을 매만지다, 기운을 차린 순례자들과 먼저 길을 나섰다.'),
      ] },
      { label: '촌장 오델에게 치유사 이야기 듣기', need: 1, event: 'talk', npc: 'odel', lines: [
        narrate('오델의 집 앞 모닥불', '노인이 모닥불 곁에서 우물가에서 주운 시든 꽃잎을 들여다보고 있다.'),
        odelLine('자네가 우리를 꺼내 주었다지. 고맙네. 연못골 촌장 오델일세.'),
        odelLine('이 꽃잎, 우물가에 떨어져 있더군. 그분이 떠나던 날, 저 꽃을 심고 한참을 들여다보셨지. 꼭 시들지 말라고 비는 사람처럼.'),
        hero('흰 꽃의 치유사요?'),
        odelLine('그래. 한 달쯤 전, 그분이 우리 마을에 묵으며 병자들을 돌보셨네.'),
        odelLine('그때 나그네 하나가 많이 안 좋았지. 오래된 상처에서 반점이 번져 뼈까지 갔더군. 그분이 그 사람 손을 잡고 우셨네.'),
        odelLine('"늦춰 드릴 수는 있어요. 그런데 다 낫게는… 못 해 드려요." 그러시더군.'),
        hero('…그분도 못 고치는 게 있군요.'),
        odelLine('그래도 그 나그네는 고맙다고 했어. 시간이 생겼다고.'),
        hero('(늦추기만 해도… 리네아한테 시간이 생겨.)'),
        hero('(이제야 답장에 쓸 말을 알 것 같아.)'),
        odelLine('역참 상자도 다시 열어 두었네. 열흘 치 편지가 강을 따라 내려가야지.'),
      ] },
      { label: '모닥불 곁의 카야와 이야기하기', need: 1, event: 'talk', npc: 'kaya', lines: [
        kayaLine('난 여기 있을래. 다들 아직 제대로 걷지도 못하잖아. 숲은 내가 봐야지.'),
        kayaLine('물풀 덩굴이가 또 기어 나오면 덫부터 놓을 거야.'),
        hero('같이 싸워 줘서 고마웠어요, 카야.'),
        kayaLine('고맙단 말은 됐고, 이제 말 놔. 존댓말 들으면 등이 간지러워.'),
        hero('…응. 고마웠어, 카야.'),
        kayaLine('하얀 샘 가는 길에 또 지나가면 들러. 물은 내 물통 걸로 줄게.'),
      ] },
      { label: '연못골 역참 상자에 리네아에게 보낼 답장 맡기기', need: 1, event: 'inspect', spot: 'relay-reply', map: 'pond-village' },
      { label: '남동쪽 첫 갈림길까지 걷기', need: 1, event: 'talk', npc: 'fork-pilgrim', lines: [
        narrate('남동쪽 갈림길', '교단의 땅으로 꺾어 드는 첫 갈림길. 멀리 안개 낀 산맥 너머로 남동쪽 큰 길이 길게 이어진다.'),
        narrate('남동쪽 갈림길', '흰 꽃 장식을 단 순례자 하나가 이정표 곁에서 숨을 고르고 있다.'),
        { speaker: '순례자', portrait: 'fork-pilgrim', text: '저 고개를 몇 개 더 넘고 한참을 가야 하얀 샘이에요. 흰 꽃의 치유사님, 미렐 님이 계신 곳.' },
        hero('미렐…'),
        { speaker: '순례자', portrait: 'fork-pilgrim', text: '연못골 일은 들었어요. 길 조심하세요. 어머니 아우레아의 은총이 함께하시길.' },
      ] },
    ],
    rewardXp: 1800, rewardGold: 350, rewardItems: [{ id: 'bronze-ingot', count: 1 }],
    // 강 끝의 약속의 끝(바스크)에 이어서 듣는다.
    offer: [
      basqueLine('순례자 길은 마을 남동쪽 흙길로 나가면 되오. 옛 역참 터는 돌 파수꾼들이 지키니 길을 따라 돌아가시오.'),
      hero('(연못골. 에녹 씨 일행이 먼저 올라간 곳이야.)'),
    ],
    reminder: [basqueLine('연못골은 순례자 길 끝이오. 마을 남동쪽 흙길로 나가시오.')],
    // 단계: 0 골목 · 1 카야 · 2 에녹 · 3 시든 꽃 · 4~9 물길 셋 · 10 앞마당 · 11 정원지기 · 12 꽃잎 · 13 덩굴 · 14 에녹 · 15 오델 · 16 카야 · 17 답장 · 18 갈림길
    remindersByStep: {
      kaya: [
        { steps: [14, 14], lines: [kayaLine('우물가의 순례자가 너를 찾았어. 에녹이라고 했나.')] },
        { steps: [15, 15], lines: [kayaLine('촌장님이 모닥불 곁에서 기다리셔. 치유사가 묵었을 때 일은 촌장님이 제일 잘 아셔.')] },
        { steps: [17, 17], lines: [kayaLine('답장 쓴다며. 역참 상자는 마을 어귀 우물 옆이야.')] },
        { steps: [18, 18], lines: [kayaLine('남동쪽 갈림길은 밭 너머야. 거기서부터는 교단의 땅이래. 조심해.')] },
      ],
      odel: [
        { steps: [14, 14], lines: [odelLine('몸이 아직 무겁군… 순례자들부터 살펴 주게. 할 이야기는 그다음에 하지.')] },
        { steps: [16, 16], lines: [odelLine('카야에게도 인사하고 가게. 저 아이가 열흘을 혼자 버텼으니.')] },
        { steps: [17, 18], lines: [odelLine('역참 상자는 다시 열어 두었네. 편지는 강을 따라 내려갈 게야.')] },
      ],
    },
    // 대화가 끝나면 갈림길에서 "3장 끝" 자막이 뜬다(GameScene).
    done: [narrate('남동쪽 갈림길', '시온은 갈림길에 서서 산맥 너머를 오래 바라보았다.')],
  },
  // ---------------------------------------------------------------- 4장 메인 1 (docs/story-chapter4.md, story/chapterFour.ts)
  {
    // 시들지 않는 정원을 마치면 저절로 받는다. 작은 단락 다섯: 뒤집힌 수레 · 늙은 용병 · 행렬을 막은 짐승 · 뒤를 무는 자들 · 길을 내는 법.
    // 단계 4는 브람과의 오해의 결투, 단계 6은 브람과 나란히 싸우는 서리갈기 곰(중간 보상)이다.
    // 단계 7의 대화 뒤 야영지의 밤으로, 단계 10의 대화 뒤 이튿날 아침으로 넘어간다(story/talkScenes.ts).
    id: 'refugee-column', title: '행렬의 뒤', giver: 'fork-pilgrim', main: true, requires: 'undying-garden', completeOnTarget: true, turnIn: 'bram',
    objective: { label: '서릿재 고갯길의 겹친 바퀴 자국 살펴보기', need: 1, event: 'inspect', spot: 'cart-tracks', map: 'frost-ridge-road' },
    sections: [
      { title: '뒤집힌 수레', steps: 3 },
      { title: '늙은 용병', steps: 3 },
      { title: '행렬을 막은 짐승', steps: 2 },
      { title: '뒤를 무는 자들', steps: 3 },
      { title: '길을 내는 법', steps: 4 },
    ],
    steps: [
      { label: '서릿재 고갯길의 겹친 바퀴 자국 살펴보기', need: 1, event: 'inspect', spot: 'cart-tracks', map: 'frost-ridge-road' },
      { label: '뒤집힌 수레를 둘러싼 서리 늑대', need: 3, event: 'kill', map: 'frost-ridge-road', monster: 'frost-wolf' },
      { label: '수레 밑에 웅크린 아이에게 말 걸기', need: 1, event: 'talk', npc: 'pio', lines: [
        narrate('뒤집힌 수레', '늑대가 흩어지자, 수레 밑에서 작은 아이가 얼굴을 내민다. 무릎을 끌어안은 채 떨고 있다.'),
        pioLine('오지 마… 오지 마!'),
        hero('괜찮아. 늑대는 갔어. 다친 데는 없어?'),
        narrate('뒤집힌 수레', '시온이 손을 내밀자, 아이는 그 손을 피해 고개 위쪽으로 뛰어간다.'),
        hero('(저쪽이 행렬이구나. …그런데 이 수레는 왜 혼자 뒤집혀 있었지?)'),
      ] },
      { label: '달려온 늙은 용병과 이야기하기', need: 1, event: 'talk', npc: 'bram', lines: [
        narrate('뒤집힌 수레', '눈을 차며 달려온 늙은 사내가 넓은 칼을 뽑아 든다. 머리는 반쯤 세었고, 어깨가 바위처럼 넓다.'),
        bramLine('또 너희냐. 이번엔 애까지 건드려?'),
        hero('잠깐, 저는—'),
        bramLine('말은 칼 내려놓고 해.'),
        narrate('뒤집힌 수레', '사내가 대답을 기다리지 않고 거리를 좁혀 온다.'),
      ] },
      // 브람과 처음 겨뤄 본 뒤(이기든 지든) 공명이 자란다: 버티는 싸움을 처음 몸으로 배운다.
      { label: '늙은 용병과의 싸움', need: 1, event: 'kill', map: 'frost-ridge-road', encounter: 'bram-duel', rewardResonance: BRAM_DUEL_RESONANCE },
      { label: '브람과 이야기하기', need: 1, event: 'talk', npc: 'bram', lines: [
        bramLine('브람이다. 저 행렬을 이끌고 있지.'),
        bramLine('곡식 자루가 자꾸 사라진다. 밤마다 행렬 뒤를 무는 놈들이 있어. 그래서 칼부터 뽑았다.'),
        hero('시온이에요. 하얀 샘으로 가는 길이었어요.'),
        bramLine('하얀 샘이면 한동안 우리랑 길이 같군.'),
        bramLine('그보다 지금 행렬 앞이 막혔다. 고개 위에 짐승이 하나 버티고 있어. 식량 수레 냄새를 맡았지.'),
        bramLine('칼 쓸 줄 아는 건 방금 봤다. 앞을 같이 막아 다오.'),
        hero('같이 가요.'),
      ] },
      { label: '행렬의 앞을 막은 서리갈기 곰', need: 1, event: 'kill', map: 'frost-ridge-road', monster: 'frost-mane',
        reward: { xp: 1400, gold: 300 } },
      { label: '피난민 야영지의 브람과 이야기하기', need: 1, event: 'talk', npc: 'bram', lines: [
        narrate('피난민 야영지', '수레 서른이 모닥불을 둘러 멈춰 섰다. 사람들이 언 손을 불에 녹인다.'),
        bramLine('오늘은 여기서 묵는다. 곰 덕에 하루가 다 갔어.'),
        bramLine('행렬은 북동쪽 큰 도시로 간다. 받아 달라고 청하러. …받아 줄지는 모르지.'),
        hero('한동안은 같은 길이라고 하셨죠.'),
        bramLine('그래. 그때까지 행렬의 뒤를 맡아 다오. 앞은 내가 본다. 뒤를 무는 놈들이 또 올 거다.'),
        hero('알겠어요. 뒤쪽은 제가 잘 살필게요.'),
        narrate('피난민 야영지', '해가 지고, 모닥불이 낮게 잦아들었다.'),
      ] },
      { label: '야영지 뒤의 수레 자국 살펴보기', need: 1, event: 'inspect', spot: 'camp-back-tracks', map: 'refugee-camp' },
      { label: '바위 틈을 둘러싼 서리 늑대', need: 4, event: 'kill', map: 'refugee-camp', monster: 'frost-wolf' },
      { label: '바위 틈에 숨은 사내와 이야기하기', need: 1, event: 'talk', npc: 'deserter-a', lines: [
        narrate('바위 틈', '늑대가 흩어진 바위 틈에 사내 셋이 웅크리고 있다. 해진 군복, 녹슨 칼. 손수레에는 행렬에서 사라진 곡식 자루가 실려 있다.'),
        desertLine('죽일 거면 빨리 해. …며칠을 굶다가 또 손을 댔어. 한 줌 끓이기도 전에 늑대가 오더라.'),
        narrate('바위 틈', '뒤따라온 브람이 빵 자루를 사내들 발치에 던진다.'),
        bramLine('먹어라. 다 먹으면 가. 또 행렬 근처에서 보이면 그땐 안 봐준다.'),
        hero('그냥 보내도 돼요?'),
        bramLine('저놈들도 남쪽에서 올라왔다. 우리랑 다른 건 수레가 없다는 것뿐이야.'),
        narrate('바위 틈', '사내들은 빵 자루를 끌어안고 어둠 속으로 사라졌다. 곡식 자루는 행렬로 돌아왔다.'),
      ] },
      { label: '아침, 무너진 길 앞의 브람과 이야기하기', need: 1, event: 'talk', npc: 'bram', lines: [
        narrate('야영지 동쪽 길', '밤새 바위와 쓰러진 나무가 무너져 행렬이 갈 동쪽 길을 막았다.'),
        bramLine('돌아갈 길은 사흘이다. 그동안 늑대가 몇 번 올지 모르지.'),
        bramLine('길을 내기 전에 하나 가르쳐 주마. 어제 곰 앞에서 보니, 넌 받아 내기만 하더군.'),
        bramLine('막는 칼을 쥔 채 버텨라. 힘이 칼에 다 모였다 싶을 때 놓아. 그 순간 들어오는 놈은 제 힘을 통째로 돌려받는다.'),
        narrate('야영지 동쪽 길', '브람이 천천히 내리친 칼을 시온이 막은 채 버티다 놓자, 브람의 칼이 튕겨 나갔다. (막기 버튼을 길게 눌렀다 떼면 차지 패링)'),
        hero('방금… 힘으로 밀어낸 게 아니라 그대로 되돌아갔어요.'),
        bramLine('그거다. 다만 땅에서 솟는 거, 발밑에 깔리는 건 칼로 못 받는다. 그건 피해라.'),
        bramLine('자, 이제 길을 내자. 사흘을 돌아가느니 치우는 게 빠르다. 큰 바위는 지렛대로 굴린다.'),
        bramLine('어젯밤 세운 바리케이드를 풀어 지렛대로 쓸 통나무를 내라. 팔로 치지 말고 발에서 올려.'),
        hero('알겠어요. 바리케이드부터 풀어 올게요.'),
      ] },
      { label: '나무 바리케이드를 풀어 지렛대 내기', need: 1, event: 'inspect', spot: 'practice-barricade', map: 'refugee-camp' },
      { label: '무너진 바위 더미 치우기', need: 1, event: 'inspect', spot: 'camp-rockfall', map: 'refugee-camp' },
      { label: '브람에게 길이 열렸다고 알리기', need: 1, event: 'talk', npc: 'bram', lines: [
        bramLine('…됐다. 수레가 지나간다.'),
        bramLine('몸으로 익힌 건 어디 안 간다. 권능 같은 것보다 백배 낫지.'),
        hero('권능이요?'),
        bramLine('아무것도 아니다. 오늘 밤은 모닥불 곁에서 쉬어라. 내일 아침 역참 마을로 간다.'),
        hero('…네. 브람 씨도 푹 쉬세요.'),
      ] },
    ],
    rewardXp: 2000, rewardGold: 400,
    // 시들지 않는 정원의 끝(갈림길의 순례자)에 이어서 듣는다.
    offer: [
      narrate('남동쪽 갈림길', '이정표 너머 남동쪽 고개 위로, 눈 덮인 길이 구불구불 이어진다.'),
      forkPilgrimLine('저 고개가 서릿재예요. 요즘 남쪽에서 피난민 행렬이 올라온다더라고요. 늙은 용병이 앞장선대요.'),
      forkPilgrimLine('하얀 샘으로 가려면 그 고개를 넘어야 해요. 늑대가 많으니 조심하세요.'),
      hero('(행렬… 버들목 역참에서 들은 소문이야. 고개를 넘어 보자.)'),
    ],
    reminder: [forkPilgrimLine('서릿재 고갯길은 이 갈림길 동쪽이에요.')],
    // 단계: 0 바퀴 자국 · 1 늑대 셋 · 2 피오 · 3 브람 · 4 결투 · 5 브람 · 6 곰 · 7 브람(야영지) · 8 수레 자국 · 9 늑대 넷 · 10 탈영병 · 11 브람 · 12 바리케이드 · 13 바위 더미 · 14 브람
    remindersByStep: {
      bram: [
        { steps: [8, 9], lines: [bramLine('뒤쪽에서 소리가 났다. 수레 자국을 봐 다오. 나는 앞을 지킨다.')] },
        { steps: [12, 12], lines: [bramLine('바리케이드를 풀어 지렛대부터 내라. 발에서 올려라.')] },
        { steps: [13, 13], lines: [bramLine('바위는 사내들이 굴린다. 넌 받침돌만 깨라. 같은 칼이야.')] },
      ],
    },
    done: [narrate('피난민 야영지', '모닥불 곁에서 피오가 막대기를 칼처럼 쥐고 시온의 자세를 흉내 냈다.')],
  },
  // ---------------------------------------------------------------- 4장 메인 2 (docs/story-chapter4.md, story/chapterFour.ts)
  {
    // 행렬의 뒤를 마치면 저절로 받는다. 작은 단락 넷: 역참 마을 · 페른의 쪽지 · 정보의 값(중간 보상) · 팔린 조각.
    // 단계 0의 대화 뒤 행렬과 함께 고개를 넘어 재너미 역참의 아침으로 넘어간다(story/talkScenes.ts).
    // 문서의 "막힌 입구를 파쇄 일격으로 깬다"는 시온이 아직 파쇄 일격을 배우지 않으므로(사용자 결정),
    // 두더지 굴에 무너진 동쪽 담의 틈으로 돌아 들어가는 것으로 바꿨다(단계 8).
    // 단계 7의 대화를 마치면 장면이 렌의 외상값을 묻는다(story/talkOffers.ts 'ren-debt', REN_DEBT_KEY).
    id: 'station-informant', title: '역참의 정보상', giver: 'bram', main: true, requires: 'refugee-column', completeOnTarget: true, turnIn: 'bram',
    objective: { label: '모닥불 곁의 브람과 이야기하기', need: 1, event: 'talk', npc: 'bram' },
    sections: [
      { title: '역참 마을', steps: 6 },
      { title: '페른의 쪽지', steps: 2 },
      { title: '정보의 값', steps: 5 },
      { title: '팔린 조각', steps: 2 },
    ],
    steps: [
      { label: '모닥불 곁의 브람과 이야기하기', need: 1, event: 'talk', npc: 'bram', lines: [
        bramLine('수레가 다 모였다. 해 뜨면 고개를 넘는다. 재너미 역참까지는 반나절이야.'),
        bramLine('역참에서 며칠 숨을 고른다. 눈보라 고개를 넘으려면 사람도 노새도 쉬어야 해.'),
        hero('저도 역참에 볼일이 있어요. 페른 아저씨가 사람을 찾으려면 라젠이라는 정보상이 제일 빠르다고 했어요.'),
        bramLine('정보상이라. 그런 놈들은 값을 비싸게 부르지. …가자.'),
      ] },
      { label: '재너미 역참의 역참지기 고드와 이야기하기', need: 1, event: 'talk', npc: 'gord', lines: [
        narrate('재너미 역참', '고개 너머 눈 덮인 비탈에 역참 마을이 앉아 있다. 수레 서른이 서쪽 마당에 엉켜 멈춰 섰다.'),
        gordLine('역참지기 고드요. …브람 영감 행렬이구먼. 서른 대를 다 들일 자리는 없는데.'),
        hero('사흘만 머물게 해 주세요. 아픈 사람도 있어요.'),
        gordLine('허. 그럼 앞의 세 대부터 자리를 정해 주지. 한 대는 우물가, 한 대는 마구간 곁, 한 대는 헛간 처마 밑.'),
        gordLine('나머지는 그 뒤로 줄지어 대면 돼. 브람 영감은 앞에서 정신이 없을 테니, 수레는 자네가 이끌게.'),
        hero('고맙습니다, 역참지기님. 바로 수레들 안내해 올게요.'),
      ] },
      { label: '한나네 수레를 우물가로 안내하기', need: 1, event: 'talk', npc: 'hanna', lines: [
        hannaLine('우리 수레요? 우물가라면… 피오 씻기기 좋겠네요.'),
        hero('저기 우물 옆이에요. 바퀴는 제가 밀게요.'),
        narrate('재너미 역참', '한나가 고삐를 쥐고 수레를 우물가로 끌어간다. 피오가 수레 뒤를 따라 뛴다.'),
      ] },
      { label: '토마네 수레를 마구간 곁으로 안내하기', need: 1, event: 'talk', npc: 'toma', lines: [
        tomaLine('수레꾼 토마요. 마구간 곁? 말 냄새가 좀 나겠지만, 밤엔 따뜻하겠군.'),
        tomaLine('…애들 셋이 이 수레에서 자오. 고맙소, 젊은이.'),
        hero('천만에요. 아이들 춥지 않게 마구간 곁으로 모실게요.'),
        narrate('재너미 역참', '토마가 삐걱거리는 수레를 마구간 쪽으로 몬다.'),
      ] },
      { label: '오르사의 수레를 헛간 처마 밑으로 안내하기', need: 1, event: 'talk', npc: 'orsa', lines: [
        orsaLine('헛간 처마 밑이면 아픈 사람들이 눈은 안 맞겠군. 고맙소.'),
        orsaLine('명부에 적어 두겠소. 재너미 역참, 헛간 처마 밑. …그래도 여기까지는 왔구먼.'),
        hero('네, 여기서 며칠 숨 좀 돌리실 수 있을 거예요.'),
        narrate('재너미 역참', '오르사의 수레가 헛간 처마 밑으로 들어간다. 뒤따르던 수레들이 그 뒤로 줄지어 선다.'),
      ] },
      { label: '고드에게 수레를 다 댔다고 알리기', need: 1, event: 'talk', npc: 'gord', lines: [
        gordLine('…허, 세 대를 세워 놨더니 나머지는 알아서 줄을 서네. 덕분에 목청 아꼈구먼.'),
        hero('고드 씨, 이 근처에 라젠이라는 정보상이 있다던데요.'),
        gordLine('정보상? 나는 편지나 나르지 그런 건 몰라. …주막에나 가 보게. 그 집 국이 고개 아래서 제일 뜨거워.'),
      ] },
      { label: '주막 주인에게 정보상 묻기', need: 1, event: 'talk', npc: 'tavern-keeper', lines: [
        hero('라젠이라는 정보상을 찾고 있어요.'),
        keeperLine('정보상? 그런 사람 없는데.'),
        hero('페른 아저씨가 보냈어요.'),
        narrate('재너미 주막', '주막 주인이 국자를 내려놓고, 시온을 한 번 위아래로 훑는다.'),
        keeperLine('…뒷방. 노크는 세 번.'),
      ] },
      { label: '주막 뒷방의 정보상과 이야기하기', need: 1, event: 'talk', npc: 'razen', lines: [
        narrate('주막 뒷방', '똑, 똑, 똑. 문이 저 혼자 스르르 열린다. 탁자 위에 지도가 잔뜩 펼쳐져 있다.'),
        narrate('주막 뒷방', '고개를 든 사람은 둥근 지도통을 멘 그 얼굴이다. 버들목 역참 마당에서 지도를 팔던.'),
        razenLine('렌이 더 부르기 쉬웠지?'),
        hero('…처음부터 알고 있었어요?'),
        razenLine('아는 걸 다 말하면 장사가 안 되거든. 버들목에서 네가 다 말해 줬잖아. 로웬에서 온 시온, 흰 꽃의 치유사를 찾는 사람. 페른 이름 꺼낸 순간 확실해졌지.'),
        narrate('주막 뒷방', '시온이 들어서자 등 뒤에서 문이 딸깍 저절로 잠긴다.'),
        hero('지금… 문이요.'),
        razenLine('그냥 마법. 신경 쓰지 마.'),
        razenLine('자, 이제부터는 값이 붙는다. 내 값은 돈이 아니라 일이야.'),
        razenLine('역참 뒤 언덕에 무너진 전령 초소가 있어. 거기 전언 상자가 하나 남아 있지. 그걸 가져와. 열지 말고.'),
        hero('…열지 말고 가져오면 시아 소식 알려 주시는 거죠? 다녀올게요.'),
      ] },
      { label: '전령 초소 언덕의 무너진 정문 살펴보기', need: 1, event: 'inspect', spot: 'post-gate', map: 'messenger-post' },
      { label: '무너진 담 둘레의 눈더미 두더지', need: 3, event: 'kill', map: 'messenger-post', monster: 'snow-mole' },
      { label: '초소 마당의 바위 등딱지', need: 2, event: 'kill', map: 'messenger-post', monster: 'rock-shell' },
      { label: '초소 마당의 전언 상자 찾기', need: 1, event: 'inspect', spot: 'message-box', map: 'messenger-post' },
      { label: '라젠에게 전언 상자 건네기', need: 1, event: 'talk', npc: 'razen', lines: [
        razenLine('열어 보지 않았네. 좋아, 그게 값의 반이야.'),
        narrate('주막 뒷방', '라젠이 상자를 받아 자물쇠를 손끝으로 톡 건드린다. 쇠테가 저절로 풀린다. 안의 종이 뭉치를 넘기다 한 장을 뽑아 든다.'),
        razenLine('일한 값은 쳐 줄게. 이건 덤이 아니라 품삯이야.'),
        razenLine('네가 찾는 미렐은 지금도 하얀 샘 치유원에 있어. 길은 이 역참에서 눈보라 고개 너머, 지도에 붉은 선으로 그어 뒀지.'),
        razenLine('그리고 네가 정말 알고 싶은 쪽. 검은 무리는 바위 고원 너머로 갔다. 지금 길로는 못 닿아.'),
        hero('…시아가 그쪽에 있어요.'),
        razenLine('알아. 그러니까 지금은 갈 수 있는 쪽부터 가. 지도는 탁자 위에 펼쳐 뒀어. 보는 건 공짜.'),
      ], reward: { xp: 1600, gold: 320 } },
      { label: '탁자 위의 라젠의 지도 살펴보기', need: 1, event: 'inspect', spot: 'razen-maps', map: 'in-jaeneomi-backroom' },
      { label: '역참의 브람에게 돌아가기', need: 1, event: 'talk', npc: 'bram', lines: [
        hero('미렐 님은 눈보라 고개 너머, 하얀 샘 치유원에 계신대요. 산길도 지도로 보고 왔어요.'),
        bramLine('눈보라 고개라. 행렬도 그 고개를 넘는다. 북동쪽 큰 도시로 가는 길이 거기서 갈리지.'),
        bramLine('갈림길까지는 같이 간다. 뒤는 계속 너한테 맡기마.'),
        hero('같이 넘어요.'),
        bramLine('…정보상이란 놈, 공짜로는 안 주던가.'),
        hero('일을 시키던데요. 그래도 그만한 값은 했어요.'),
      ] },
    ],
    rewardXp: 2400, rewardGold: 450, rewardItems: [{ id: 'razen-note', count: 1 }],
    // 행렬의 뒤의 끝(브람)에 이어서 듣는다.
    offer: [
      bramLine('푹 쉬어라. 떠날 채비가 되면 모닥불 곁으로 와. 해 뜨면 바로 고개를 넘는다.'),
    ],
    reminder: [bramLine('떠날 채비가 되면 말해라. 수레는 다 모였다.')],
    // 단계: 0 브람 · 1 고드 · 2 한나 · 3 토마 · 4 오르사 · 5 고드 · 6 주막 주인 · 7 라젠 · 8 정문 · 9 두더지 · 10 등딱지 · 11 상자 · 12 라젠 · 13 지도 · 14 브람
    remindersByStep: {
      bram: [
        { steps: [1, 5], lines: [bramLine('수레는 네가 이끌어라. 나는 앞을 본다.')] },
        { steps: [6, 13], lines: [bramLine('정보상 일은 네 볼일이다. 행렬은 며칠 여기 있어.')] },
      ],
      gord: [{ steps: [2, 4], lines: [gordLine('우물가, 마구간 곁, 헛간 처마 밑. 앞의 세 대부터.')] }],
      'tavern-keeper': [{ steps: [7, 13], lines: [keeperLine('뒷방은 저기요. 노크는 세 번.')] }],
      razen: [
        { steps: [8, 11], lines: [razenLine('초소는 역참 북쪽 비탈 위야. 상자는 열지 말고.')] },
        { steps: [13, 13], lines: [razenLine('지도는 탁자 위에 있어. 보는 건 공짜라니까.')] },
      ],
    },
    done: [narrate('재너미 역참', '브람이 고개 쪽 하늘을 올려다보았다. 눈구름이 낮게 깔려 있었다.')],
  },
  // ---------------------------------------------------------------- 4장 메인 3 (docs/story-chapter4.md, story/frostCart.ts)
  {
    // 역참의 정보상을 마치면 저절로 받는다. 작은 단락 셋: 알리지 않은 길 · 행렬의 뒤(중간 보상) · 방패 문양.
    // 단계 0의 대화 뒤 행렬과 함께 눈보라 고개의 아침으로, 단계 6의 대화 뒤 눈보라가 짙어지고(서리 수레),
    // 단계 8의 대화 뒤 고개 마루의 밤으로, 단계 9의 대화 뒤 하얀 샘 갈림길의 아침으로 넘어간다(story/talkScenes.ts).
    // 단계 1은 눈사태 길에서 수레를 세 번 바위 그늘로 이끌면(encounters/AvalancheRoad.ts), 단계 7은 하겔의 시험을 버티면 센다
    // (encounters/HagelTrial.ts, 하겔은 쓰러지지 않는다).
    id: 'frost-cart', title: '서리 수레', giver: 'bram', main: true, requires: 'station-informant', completeOnTarget: true, turnIn: 'bram',
    objective: { label: '역참의 브람과 이야기하기', need: 1, event: 'talk', npc: 'bram' },
    sections: [
      { title: '알리지 않은 길', steps: 6 },
      { title: '행렬의 뒤', steps: 3 },
      { title: '방패 문양', steps: 5 },
    ],
    steps: [
      { label: '역참의 브람과 이야기하기', need: 1, event: 'talk', npc: 'bram',
        // 역참에서 받은 서브를 마치기 전에는 떠나지 않는다(행렬이 떠나면 피오와 오르사의 일도 끝난다).
        waitWhile: [
          { quest: 'wooden-sword', steps: [0, 5], lines: [bramLine('피오 목검 일부터 마치고 와라. 행렬은 기다린다.')] },
          { quest: 'scattered-names', steps: [0, 7], lines: [bramLine('오르사가 명부를 못 덮고 있다. 그 이름 넷, 찾고 와라. 행렬은 기다린다.')] },
        ],
        lines: [
        bramLine('채비는 끝났다. 해 뜨면 눈보라 고개로 간다.'),
        bramLine('고개 초입에 눈사태 길이 있다. 비탈의 눈더미가 우르르 무너지는 데야. 무너지기 전에 땅이 먼저 운다.'),
        bramLine('소리가 나면 수레를 길가 바위 그늘로 끌어 넣어. 사람은 굴러서라도 빠지면 되지만, 수레는 못 구른다.'),
        hero('토마 씨 수레가 제일 무겁죠. 그건 제가 끌게요.'),
        bramLine('…앞은 내가 본다. 뒤는 너다. 가자.'),
      ] },
      { label: '눈사태 길에서 수레를 바위 그늘로 이끌기 (세 번)', need: 1, event: 'inspect', spot: 'avalanche-road', map: 'blizzard-pass' },
      { label: '여울 앞의 토마와 이야기하기', need: 1, event: 'talk', npc: 'toma', lines: [
        tomaLine('…살았다. 세 번째 무너질 땐 바퀴가 눈에 반쯤 묻혔었는데.'),
        tomaLine('애들이 수레 안에서 숨도 못 쉬고 있었소. 이제 울고 웃고 난리요. 고맙소, 젊은이.'),
        hero('아이들 다 무사하다니 다행이에요. 저도 가슴 쓸어내렸어요.'),
        narrate('눈보라 고개', '행렬의 앞이 얼어붙은 개울 앞에서 멈춰 섰다. 개울 한가운데 여울만 얼음이 얇게 덮여 있다.'),
        tomaLine('저 여울을 건너야 고개 마루요. 브람 영감이 밧줄을 건다고 했는데…'),
        hero('제가 먼저 여울 쪽 살펴보고 올게요.'),
      ] },
      { label: '얼어붙은 여울 살펴보기', need: 1, event: 'inspect', spot: 'frozen-ford', map: 'blizzard-pass' },
      { label: '여울 얼음 위의 눈더미 두더지', need: 3, event: 'kill', map: 'blizzard-pass', monster: 'snow-mole' },
      { label: '여울 건너편의 브람과 이야기하기', need: 1, event: 'talk', npc: 'bram', lines: [
        bramLine('얼음 밑을 파먹던 놈들이다. 그냥 건넜으면 수레째 빠졌겠지.'),
        hero('이 고개, 원래 이렇게 험해요? 눈사태에, 두더지에.'),
        bramLine('…고개에 지키는 놈이 하나 있다. 원래는 위험한 데마다 그놈이 미리 표시를 해 둬.'),
        bramLine('그런데 올해는 하나도 없더군. …일부러 안 한 거다.'),
        hero('지키는 사람이요?'),
        bramLine('사람이라고 하기엔… 됐다. 행렬이 다 건너면 고개 마루까지 간다. 뒤를 부탁한다.'),
      ] },
      { label: '처진 오르사의 수레를 밀어 주기', need: 1, event: 'talk', npc: 'orsa', lines: [
        orsaLine('바퀴가 눈 구덩이에 빠졌소. 다들 앞서 갔는데… 명부를 쥔 수레가 맨 뒤라니, 우습지.'),
        hero('제가 밀게요. 오르사 씨는 고삐만 잡아 주세요.'),
        narrate('눈보라 고개', '시온이 어깨로 수레 뒤를 밀었다. 바퀴가 한 번 헛돌고, 두 번째에 눈 구덩이를 넘었다.'),
        narrate('눈보라 고개', '그 사이 바람이 바뀌었다. 하얀 눈보라가 고개를 덮어, 한 걸음 앞도 보이지 않는다.'),
        orsaLine('시온? 어디 있소? …시온!'),
        narrate('눈보라 고개', '목소리를 쫓아 몇 걸음 헤치자, 눈보라 너머로 수레 한 대가 보였다. 오르사의 수레인가— 그 곁에 무언가 거대한 것이 서 있다.'),
      ] },
      { label: '눈보라 속의 수레 지키기', need: 1, event: 'kill', map: 'blizzard-pass', encounter: 'hagel-trial',
        reward: { xp: 2000, gold: 380 } },
      { label: '달려온 브람과 이야기하기', need: 1, event: 'talk', npc: 'bram', lines: [
        hero('브람 씨, 저 사람… 브람 씨를 알아요. 계승자라고 했어요.'),
        bramLine('…하겔이다. 이 고개를 지키는 놈. 시험하기 좋아하는 놈이지.'),
        hero('그 수레, 안이 텅 비어 있었어요. 오르사 씨는요? 행렬은—'),
        bramLine('그 수레는 처음부터 없었다. 얼음과 흙으로 빚은 거다. 오르사는 무사해. 행렬은 고개 마루에서 기다린다.'),
        hero('…다행이다. 정말 다행이에요.'),
        bramLine('오늘 밤은 마루에서 묵는다. 불 피워 놓을 테니 와라.'),
      ] },
      { label: '고개 마루 모닥불의 브람과 이야기하기', need: 1, event: 'talk', npc: 'bram', lines: [
        narrate('고개 마루', '행렬이 잠든 밤. 모닥불 곁에 브람과 시온만 남았다.'),
        hero('브람 씨, 아까 그 사람이 계승자라고 했어요. 바르덴의 계승자라고.'),
        narrate('고개 마루', '브람이 말없이 왼팔의 가죽 토시를 조금 걷는다. 살갗 아래 방패 모양의 문양이 희미하게 빛났다가 꺼진다.'),
        bramLine('골라 달라고 한 적 없다. 안 쓴다.'),
        hero('왜요? 그 힘이면 눈보라도, 마물도 훨씬 쉽게 막고 행렬을—'),
        bramLine('사람은 칼로 지킨다. 칼이 안 되면 몸으로. 그다음은 없어.'),
        bramLine('…오늘 너도 그랬지. 칼이 안 되니까 몸으로 섰다.'),
        hero('저는… 수레가 무너지면 안 되니까 그냥 몸이 먼저 나갔어요.'),
        bramLine('그걸로 됐다. 그 이상을 쓰기 시작하면, 칼을 놓는 날이 온다.'),
        bramLine('…자라. 내일은 갈림길이다. 늦잠 자면 두고 간다.'),
        hero('네… 잘 주무세요, 브람 씨.'),
      ] },
      { label: '갈림길의 피오와 인사하기', need: 1, event: 'talk', npc: 'pio', lines: [
        pioLine('형은 저쪽으로 가? 하얀 샘?'),
        hero('응. 거기서 친구를 도와줄 분을 꼭 만나야 하거든.'),
        pioLine('…나 막대기로 연습 계속할 거야. 다음에 만나면 형이랑 겨뤄 볼 거야!'),
        hero('그래. 그땐 봐주지 않을게. 한나 씨 말씀 잘 듣고 있어, 피오.'),
      ], linesIf: [{ ifDone: 'wooden-sword', lines: [
        pioLine('형은 저쪽으로 가? 하얀 샘?'),
        hero('응. 거기서 친구를 도와줄 분을 꼭 만나야 하거든.'),
        pioLine('…나 브람 아저씨가 깎아 준 목검으로 연습 계속할 거야. 다음에 만나면 형이랑 겨뤄 볼 거야!'),
        hero('그래. 그땐 봐주지 않을게. 목검 잘 챙기고, 한나 씨 말씀 잘 듣고 있어!'),
      ] }] },
      { label: '갈림길의 한나와 인사하기', need: 1, event: 'talk', npc: 'hanna', lines: [
        hannaLine('어젯밤 브람 씨한테 들었어요. 시온 씨가 눈보라 속에서 그 큰 사람 앞에 섰다고요.'),
        hannaLine('피오가 그 얘기만 밤새 얼마나 떠들었는지 몰라요. 형이 제일 멋지다고요.'),
        hero('피오 앞에서는 괜히 쑥스럽네요. …고개 넘느라 정말 고생 많으셨어요, 한나 씨.'),
        hannaLine('이거 받아요. 아침에 구운 빵이랑 말린 고기예요. 야영지에서 끓여 드린 죽만큼은 못하지만.'),
        hero('든든하겠어요. 고맙습니다, 잘 먹을게요.'),
        hannaLine('…몸 조심해요, 시온 씨. 우리, 북쪽에서든 어디서든 다시 만날 거죠?'),
        hero('네, 꼭요. 그땐 피오가 얼마나 컸는지 보러 갈게요.'),
      ] },
      { label: '갈림길의 오르사와 인사하기', need: 1, event: 'talk', npc: 'orsa', lines: [
        orsaLine('눈보라 속에서 목이 쉬도록 불렀는데 대답이 없더군. 간이 떨어지는 줄 알았소.'),
        hero('죄송해요. 바람 소리가 너무 커서… 그래도 수레가 무사해서 다행이에요.'),
        orsaLine('무사한 게 누구 덕인데. 그래서 말인데, 내 명부 끝에 한 줄 보탰소. 시온, 로웬.'),
        hero('제 이름을요? 저는 행렬 사람도 아닌데요.'),
        orsaLine('행렬 사람이 아니면 어떻소. 내 명부인데. …살아서 다시 만날 사람만 적는 책이오.'),
        hero('…그 이름, 지워지지 않게 조심해서 다닐게요.'),
      ] },
      { label: '갈림길의 브람과 인사하기', need: 1, event: 'talk', npc: 'bram', lines: [
        bramLine('행렬은 북동쪽 길로 간다. 넌 남동쪽, 하얀 샘이지.'),
        hero('같이 와 줘서 고마웠어요. 브람 씨가 아니었으면 여기까지 못 왔어요.'),
        bramLine('…그 칼 버릇, 누구한테 배웠는지는 다음에 묻지.'),
        bramLine('이건 오르사가 너 주라더라. 수레 덮개 덧대고 남은 가죽이다. 장갑이든 신발이든 손봐 둬.'),
        bramLine('뒤는 내가 맡는다. 넌 앞을 봐라.'),
        hero('…고맙습니다, 브람 씨. 행렬 분들 다 무사히 닿길 바랄게요. 꼭 다시 만나요!'),
      ] },
    ],
    // 무두질한 가죽 한 장: 사용자가 정한 승급 재료 보상(손·발 승급, tools/equipment.test.mjs의 허용 목록).
    rewardXp: 3000, rewardGold: 500, rewardItems: [{ id: 'tanned-leather', count: 1 }],
    // 역참의 정보상의 끝(브람)에 이어서 듣는다.
    offer: [bramLine('짐 꾸려 둬라. 떠날 때가 되면 내게 말하고.')],
    reminder: [bramLine('떠날 채비가 되면 말해라. 눈보라 고개는 해가 높을 때 넘어야 한다.')],
    // 단계: 0 브람 · 1 눈사태 길 · 2 토마 · 3 여울 · 4 두더지 · 5 브람 · 6 오르사 · 7 하겔 · 8 브람 · 9 브람(모닥불) · 10 피오 · 11 한나 · 12 오르사 · 13 브람
    remindersByStep: {
      toma: [{ steps: [1, 1], lines: [tomaLine('이 수레, 눈에 묻히면 끝이오. 땅이 울면 바위 그늘로.')] }],
      bram: [
        { steps: [6, 6], lines: [bramLine('오르사 수레가 뒤처졌다. 넌 뒤를 봐라.')] },
        { steps: [10, 12], lines: [bramLine('인사부터 하고 와라. 행렬은 기다린다.')] },
      ],
      orsa: [{ steps: [10, 11], lines: [orsaLine('피오와 한나가 먼저 기다리오. 나는 명부를 마저 적고.')] }],
    },
    done: [narrate('하얀 샘 갈림길', '수레들이 북동쪽 길로 멀어졌다. 맨 뒤의 브람은 한 번도 돌아보지 않았다. 시온은 남동쪽 길로 돌아섰다.')],
  },
  // ---------------------------------------------------------------- 5장 메인 1 (docs/story-chapter5.md, story/chapterFive.ts)
  {
    // 서리 수레를 마치면 저절로 받는다. 브람과의 작별은 4장 끝에서 이미 했으므로, 갈림길에 혼자 남은 시온이
    // 하얀 샘 이정표를 보는 데서 시작한다. 작은 단락 셋: 혼자 걷는 길 · 쫓기는 순례 수레 · 닫힌 문.
    // 단계 0을 살펴보면 갈림길 남동쪽 출구가 열리고(world/stages/whiteSpring.ts), 단계 1은 수레를 쫓는 이야기 적만 센다.
    // 단계 3(문지기) 뒤 치유원 마당으로 오를 수 있고, 단계 4를 살펴보면 미렐이 휘청인 뒤 일어선다.
    id: 'lily-gate', title: '백합의 문', giver: 'bram', main: true, requires: 'frost-cart', completeOnTarget: true, turnIn: 'mirel',
    objective: { label: '갈림길의 하얀 샘 이정표 살펴보기', need: 1, event: 'inspect', spot: 'fork-signpost', map: 'white-spring-fork' },
    sections: [
      { title: '혼자 걷는 길', steps: 1 },
      { title: '쫓기는 순례 수레', steps: 2 },
      { title: '닫힌 문', steps: 3 },
    ],
    steps: [
      { label: '갈림길의 하얀 샘 이정표 살펴보기', need: 1, event: 'inspect', spot: 'fork-signpost', map: 'white-spring-fork' },
      { label: '순례 수레를 쫓는 여울 미끄럼이 쓰러뜨리기', need: 3, event: 'kill', monster: 'shoal-glider', map: 'lily-pilgrim-road' },
      { label: '순례 수레의 사제와 이야기하기', need: 1, event: 'talk', npc: 'lily-priest', lines: [
        priestLine('허, 허… 살았구려. 저것들이 사흘째 수레 뒤를 따라붙었다오. 앓는 이 냄새를 맡는 모양이오.'),
        hero('다친 데는 없으세요? 수레 안에 사람이 있는 것 같던데요.'),
        priestLine('앓는 순례자 셋이오. 하얀 샘 치유원에 데려가는 길이지. …그런데 젊은이는 순례자 차림이 아니구려.'),
        hero('치유원의 미렐 님을 만나러 왔어요. 고향에 아픈 친구가 있어요. 손에 부식이 번지고 있어서요.'),
        priestLine('치유원 문은 요즘 외부인에게 닫혀 있다오. 아픈 이가 너무 몰려서.'),
        narrate('백합 순례길', '사제가 품에서 작은 나무패를 꺼내 숯으로 무언가 적고, 백합 문양 인장을 꾹 눌렀다.'),
        priestLine('이걸 문지기에게 보이시오. 수레를 지켜 준 이를 문 앞에서 돌려보낼 수는 없지.'),
        hero('고맙습니다, 사제님! 이 증표, 소중히 챙길게요.'),
      ] },
      { label: '하얀 샘 성읍의 치유원 문지기에게 증표 보이기', need: 1, event: 'talk', npc: 'hospice-gatekeeper', map: 'white-spring-town', lines: [
        gatekeeperLine('외부인은 들어갈 수 없습니다. 줄을 서신 분들도 수도회가 하루에 받을 만큼만—'),
        narrate('하얀 샘 성읍', '시온이 나무패를 내밀자, 문지기가 인장을 들여다보고 눈을 크게 떴다.'),
        gatekeeperLine('순례 수레의 사제님 인장이군요. 수레를 지켜 주셨다고요.'),
        gatekeeperLine('…들어가시지요. 다만 미렐 님을 뵈려면 줄 끝에서 기다려 주십시오. 오늘도 쉬지 않고 계십니다.'),
        hero('감사합니다. 조용히 줄 서서 기다릴게요.'),
      ] },
      { label: '치유원 마당 줄의 맨 앞 살펴보기', need: 1, event: 'inspect', spot: 'hospice-healing', map: 'white-spring-hospice' },
      { label: '미렐과 이야기하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice' },
    ],
    // 미렐을 만난 뒤 물약 회복량 +25 (사용자가 정한 보상, 횟수는 그대로)
    rewardXp: 3400, rewardGold: 520, rewardFlask: { heal: 25, subject: '치유원의 흰 꽃 약초', illustration: 'white-spring-healing-herb' },
    // 서리 수레의 끝(작별의 해설)에 이어서 듣는다. 이제 곁에는 아무도 없다.
    offer: [narrate('하얀 샘 갈림길', '혼자 남은 갈림길에 바람이 분다. 남동쪽 이정표에 「하얀 샘」이라는 글씨가 보인다.')],
    reminder: [narrate('하얀 샘 갈림길', '남동쪽 이정표가 하얀 샘 쪽을 가리킨다.')],
    // 단계: 0 이정표 · 1 물미끄럼이 · 2 사제 · 3 문지기 · 4 줄의 맨 앞 · 5 미렐
    remindersByStep: {
      'lily-priest': [
        { steps: [1, 1], lines: [priestLine('뒤에 아직 붙어 있소! 수레 쪽으로 못 오게 해 주시오!')] },
        { steps: [3, 4], lines: [priestLine('증표는 문지기에게. 나는 여기서 숨 좀 돌리고 올라가리다.')] },
      ],
      'hospice-gatekeeper': [{ steps: [0, 2], lines: [gatekeeperLine('외부인은 들어갈 수 없습니다. 수도회의 증표가 있으면 모를까.')] }],
      'lily-abbess': [{ steps: [5, 5], lines: [abbessLine('미렐에게 할 말이 있으면 짧게 해 주세요. 오늘은 이미 넘치게 썼답니다.')] }],
    },
    done: [
      mirelLine('…죄송해요. 보기 흉한 꼴을 보였네요. 물 한 잔 마시니 괜찮아요.'),
      mirelLine('저를 찾아 그 먼 길을 오셨다고요? 고개를 셋이나 넘어서.'),
      hero('로웬에 제 친구가 있어요. 리네아예요. 부식이 번지고 있어요. 손등에서 손끝까지.'),
      hero('에일라 선생님이… 우리 마을 치유사가, 창조의 권능을 가진 치유사를 찾으라고 했어요.'),
      mirelLine('리네아 씨.'),
      mirelLine('리네아 씨 편지나 에일라 선생님 쪽지가 있으면 보여 주세요. 오늘은 원장님이 손을 못 쓰게 하시니까, 내일 아침에 천천히 읽을게요.'),
      hero('네, 여기 있어요. 오늘 무리하신 것 같던데, 푹 쉬세요.'),
      // 회복 물약 강화(rewardFlask)의 까닭: 권능이 아니라 흰 꽃 약초를 우려 넣는다.
      mirelLine('아, 잠깐만요. 허리에 찬 그 물약 병… 잠깐 줘 보시겠어요?'),
      hero('이 물약 병이요? 여기 있습니다.'),
      abbessLine('미렐. 오늘은 손 쓰지 말라고 했을 텐데.'),
      mirelLine('권능은 안 써요, 원장님. 약초만 우려 넣는 거예요. 치유원 뒤뜰에서 키운 흰 꽃이요.'),
      narrate('하얀 샘 치유원', '미렐이 작은 꽃잎 몇 장을 병 입구에 비벼 넣고, 마개를 꼭 닫는다.'),
      mirelLine('이 꽃은 상처가 벌어지는 걸 먼저 붙잡아요. 한 모금이 조금 더 깊이 닿을 거예요.'),
      mirelLine('고개를 셋이나 넘어오셨으니, 돌아가는 길은 조금이라도 덜 아프셔야죠.'),
      hero('…고맙습니다, 미렐 님. 소중히 쓸게요.'),
      abbessLine('오늘 밤은 성읍 여관에서 쉬세요. 미렐은 제가 재울게요.'),
      mirelLine('…원장님도 참. 내일 꼭 와 주세요. 리네아 씨 이야기, 처음부터 다 듣고 싶어요.'),
      hero('네, 내일 아침에 다시 오겠습니다.'),
    ],
  },
  {
    // 백합의 문을 마치면 저절로 받는다(이튿날 아침 치유원 마당에서 시작). 작은 단락 넷:
    // 편지와 일지 · 샘의 근원(미렐이 손님 동료로 따라온다) · 거듭 피어나는 것(중간 보스, 중간 보상) · 맑아진 샘.
    // 단계 2(미렐) 뒤 치유원 북쪽 길이 열리고, 단계 3은 근원의 이야기 적만 센다. 단계 7은 수련 어미(encounter).
    id: 'clouded-spring', title: '흐려진 샘', giver: 'mirel', main: true, requires: 'lily-gate', completeOnTarget: true, turnIn: 'mirel',
    objective: { label: '치유원 마당의 미렐과 이야기하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice' },
    sections: [
      { title: '편지와 쪽지', steps: 3 },
      { title: '샘의 근원', steps: 4 },
      { title: '거듭 피어나는 것', steps: 1 },
      { title: '맑아진 샘', steps: 1 },
    ],
    steps: [
      { label: '치유원 마당의 미렐과 이야기하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice', lines: [
        narrate('하얀 샘 치유원', '이튿날 아침. 미렐이 마당 그늘에 앉아 리네아의 편지와 에일라가 적어 보낸 쪽지를 찬찬히 읽는다.'),
        mirelLine('…손등에 잿빛 점이 생겨서 손끝까지 번졌다니. 에일라 님이 짧은 쪽지에도 필요한 말은 다 적어 두셨네요.'),
        mirelLine('그리고 리네아 씨는… 손끝이 둔해 글씨가 삐뚤어졌는데도 "걱정하지 마"라고 눌러 쓰셨고요.'),
        hero('고칠 수 있을까요?'),
        mirelLine('고치는 건, 솔직히 약속 못 해요. 하지만 늦출 수는 있어요. 번지는 걸 붙잡아 두는 건 제가 잘하는 일이에요.'),
        hero('…붙잡아 둘 수만 있어도 정말 다행이에요.'),
        mirelLine('다만 요즘은… 제 손도 예전 같지 않아요. 치료가 자꾸 약해져요.'),
        mirelLine('샘물 탓인 것 같아요. 하얀 샘 물이 흐려졌거든요. 병실을 지나 왼쪽 약초실로 가 보세요. 대야에 샘물을 떠 놨어요.'),
        hero('알겠어요. 약초실부터 가 볼게요.'),
      ] },
      { label: '치유원 병실 왼쪽 약초실에서 흐려진 샘물 살펴보기', need: 1, event: 'inspect', spot: 'clouded-basin', map: HOSPICE_HERB_ROOM },
      { label: '미렐과 이야기하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice', lines: [
        hero('물 밑에 검은 실 같은 게 엉켜 있었어요. 꽃가루 같은 것도 떠 있고요.'),
        mirelLine('…역시. 샘의 근원에 뭔가 자리를 잡았어요. 치유원 뒤편으로 오르면 물이 솟는 연못이 있거든요.'),
        mirelLine('저도 갈게요.'),
        abbessLine('미렐.'),
        mirelLine('원장님, 물이 흐리면 다른 환자들도 못 고쳐요. 오늘 줄 선 사람들도, 내일 올 사람들도.'),
        abbessLine('…싸움은 저 젊은이에게 맡기고, 너는 뒤에 서 있거라. 손은 아껴 쓰고.'),
        mirelLine('네. 저는 칼은 못 쥐어요. 대신 곁에서 꼭 붙잡아 드릴게요.'),
        hero('앞쪽은 제가 맡을게요. 무리하지 말고 제 뒤에 계세요.'),
        narrate('하얀 샘 치유원', '미렐이 함께 간다. 치유원 북쪽 뒤편, 샘의 근원으로 오르는 길이 열렸다.'),
      ] },
      { label: '샘의 근원에서 흐린 물의 권속 쓰러뜨리기', need: 3, event: 'kill', map: 'spring-source' },
      { label: '서쪽 물길에 박힌 뿌리 살펴보기', need: 1, event: 'inspect', spot: 'spring-root-1', map: 'spring-source' },
      { label: '동쪽 물길에 박힌 뿌리 살펴보기', need: 1, event: 'inspect', spot: 'spring-root-2', map: 'spring-source' },
      { label: '남동쪽 물길에 박힌 뿌리 살펴보기', need: 1, event: 'inspect', spot: 'spring-root-3', map: 'spring-source' },
      { label: '거듭 피어나는 수련 어미 쓰러뜨리기', need: 1, event: 'kill', map: 'spring-source', encounter: 'lotus-mother',
        reward: { xp: 2000, gold: 380 } },
      { label: '샘가에 주저앉은 미렐과 이야기하기', need: 1, event: 'talk', npc: 'mirel', map: 'spring-source' },
    ],
    rewardXp: 3800, rewardGold: 560, rewardItems: [{ id: 'mirel-petal', count: 1 }],
    offer: [narrate('하얀 샘 성읍', '순례자 여관에서 하룻밤을 보냈다. 이튿날 아침, 치유원 마당에서 미렐이 기다린다.')],
    reminder: [mirelLine('리네아 씨 이야기, 마저 들려주세요.')],
    // 단계: 0 미렐(편지와 일지) · 1 흐려진 샘물 · 2 미렐(함께 간다) · 3 권속 셋 · 4~6 뿌리 셋 · 7 수련 어미 · 8 샘가의 미렐
    remindersByStep: {
      mirel: [
        { steps: [1, 1], lines: [mirelLine('병실 왼쪽 약초실에 샘물을 떠 놨어요. 대야를 들여다보세요.')] },
      ],
      'lily-abbess': [
        { steps: [0, 0], lines: [abbessLine('미렐은 아침부터 편지만 들여다보고 있답니다. 가서 말을 걸어 주세요.')] },
        { steps: [1, 2], lines: [abbessLine('약초실은 병실 왼쪽에 있어요. 샘물이 흐려져서 미렐이 걱정이 많답니다.')] },
        { steps: [3, 8], lines: [abbessLine('미렐을 부탁해요. 괜찮다고 해도 믿지 마세요. 늘 괜찮다고만 하니까요.')] },
      ],
    },
    done: [
      narrate('샘의 근원', '수련 어미가 가라앉은 자리에서 맑은 물이 다시 솟는다. 미렐은 샘가에 주저앉아 한참 숨을 고른다.'),
      mirelLine('…괜찮아요. 조금 많이 썼을 뿐이에요. 금방 일어날게요.'),
      hero('미렐 님, 아까 그 꽃… 연못골에서도 비슷한 걸 봤어요. 물에 가둬 둔 흰 꽃잎이요.'),
      mirelLine('연못골이요?'),
      hero('정원지기라는 게 사람들을 물에 묶어 두고 있었어요. 그 얼굴에 흰 꽃잎이 하나 붙어 있었고요. 다치지 않게, 아프지 않게 한다면서.'),
      narrate('샘의 근원', '미렐이 말을 멈춘다. 젖은 손끝을 오래 내려다본다.'),
      mirelLine('…그 꽃, 제가 연못골에서 끝내 다 못 고친 분을 보내고 우물가에 심어 두고 온 거예요. 시들지 말라고, 한참 빌면서.'),
      mirelLine('그 꽃의 잎이… 그렇게 쓰였군요.'),
      hero('미렐 님 탓이 아니에요.'),
      mirelLine('알아요. 알아요. …그래도, 조금만 이러고 있을게요.'),
      narrate('샘의 근원', '한참 뒤, 미렐이 품에서 흰 꽃잎 하나를 꺼내 시온의 손에 쥐여 준다.'),
      mirelLine('이번 건 제대로 쓰일 데에 드릴게요. 리네아 씨를 지켜 달라고.'),
      hero('…고맙습니다, 미렐 님. 리네아한테 꼭 전해 줄게요.'),
    ],
  },
  {
    // 5장의 마지막 메인. 흐려진 샘을 마치면 저절로 받는다(맑아진 물이 흐르는 치유원 마당에서 시작). 작은 단락 넷:
    // 검사(고르기 없이 정해진 거절, 구석 병상의 복선) · 곁에서 잇는 치료 · 순례 수레(중간 보상: 미렐이 써 준 통행 증표) · 성읍 문(5장 끝 카드).
    // 단계 6~7 동안 미렐은 먼저 성읍 서문에 내려가 기다린다(story/chapterFive.ts mirelAtTownGate).
    id: 'white-spring-promise', title: '하얀 샘의 약속', giver: 'mirel', main: true, requires: 'clouded-spring', completeOnTarget: true, turnIn: 'mirel',
    objective: { label: '치유원 마당의 검사 담당 수사와 이야기하기', need: 1, event: 'talk', npc: 'hospice-examiner', map: 'white-spring-hospice' },
    sections: [
      { title: '검사', steps: 2 },
      { title: '곁에서 잇는 치료', steps: 2 },
      { title: '순례 수레', steps: 2 },
      { title: '성읍 문', steps: 2 },
    ],
    steps: [
      { label: '치유원 마당의 검사 담당 수사와 이야기하기', need: 1, event: 'talk', npc: 'hospice-examiner', map: 'white-spring-hospice', lines: [
        examinerLine('리네아 씨 곁에 계신 분이지요? 미렐 님께 말씀 들었습니다. 먼 길 오셨습니다.'),
        examinerLine('아프신 분 곁에 계신 분들도 다들 받으십니다. 몸 안의 흐름을 보는 것뿐입니다. 잠깐이면 됩니다.'),
        narrate('하얀 샘 치유원', '수사가 공손히 손바닥을 내민다. 시온의 귓가에 에일라의 쪽지 끝줄이 떠오른다. 검사는 절대 받지 말 것.'),
        hero('치료는 고맙게 받을게요. 검사는 됐어요.'),
        examinerLine('…그러시군요. 억지로 권하지는 않습니다. 마음이 바뀌시면 언제든 말씀하십시오.'),
        mirelLine('괜찮아요. 원하지 않으면 안 받아도 돼요.'),
        narrate('하얀 샘 치유원', '미렐이 웃으며 대야를 들고 지나간다. 수사는 고개를 숙이고 다음 순례자에게로 간다.'),
      ] },
      { label: '치유원 병실 안쪽의 구석 병상 살펴보기', need: 1, event: 'inspect', spot: 'corner-bed', map: HOSPICE_WARD },
      { label: '미렐과 이야기하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice', lines: [
        mirelLine('리네아 씨 편지랑 에일라 님 쪽지, 어젯밤에 끝까지 다시 읽었어요. 이제 어떻게 할지 말씀드릴게요.'),
        mirelLine('제 치료는 한 번 손을 얹고 끝나는 게 아니에요. 번지는 걸 한 번 붙잡으면, 그 흐름을 곁에서 날마다 이어 줘야 해요.'),
        mirelLine('하루라도 손을 놓으면 붙잡아 둔 데서부터 다시 번져요. 그래서… 제가 로웬까지 갈 수는 없어요.'),
        narrate('하얀 샘 치유원', '미렐이 병실 문과 마당을 번갈아 본다. 안에서 쉬는 환자도, 밖에서 기다리는 환자도 오늘 손을 놓을 수 없다.'),
        mirelLine('이분들을 두고 떠날 수가 없어요. 미안해요.'),
        hero('…그럼 리네아를 여기로 데려올게요.'),
        mirelLine('고개를 셋이나 넘어야 하는데요?'),
        hero('제가 넘어왔으니까요. 리네아도 넘을 수 있어요.'),
        mirelLine('…네. 그럼 기다릴게요. 오는 길이 문제네요. 아픈 사람을 걸어오게 할 수는 없으니까.'),
      ] },
      { label: '수녀 원장에게 아픈 사람을 데려올 방법 묻기', need: 1, event: 'talk', npc: 'lily-abbess', map: 'white-spring-hospice', lines: [
        hero('원장님, 고향에 있는 친구를 여기로 데려오고 싶은데… 먼 길이라 걸어오기가 어려워요.'),
        abbessLine('아픈 아이를 데려오겠다고요? 그럼 걷게 해서는 안 돼요. 순례 수레를 태워야 해요.'),
        hero('순례 수레를 빌릴 수 있나요?'),
        abbessLine('백합 수도회의 수레는 원래 그러라고 있는 거예요. 앓는 이를 눕혀서 하얀 샘까지 실어 오는 일이지요.'),
        abbessLine('이 성읍이 생기기 전부터 우리는 손과 약초로 사람을 돌보았어요. 시온 님이 순례길에서 지켜 준 수레의 사제가 지금 광장 우물가에서 쉬고 있답니다.'),
        hero('그 사제님께 여쭤보면 되는군요. 고맙습니다, 원장님!'),
      ] },
      { label: '성읍 광장의 사제에게 순례 수레 부탁하기', need: 1, event: 'talk', npc: 'lily-priest', map: 'white-spring-town', lines: [
        priestLine('오, 수레를 지켜 준 젊은이로구려. 미렐 님과 이야기가 잘 되었소?'),
        hero('고향의 리네아를 하얀 샘으로 데려오려고 해요. 순례 수레를 빌릴 수 있을까요?'),
        priestLine('물론 내어 드리리다! 어디로 보내면 되겠소?'),
        hero('물안개 나루요. 그 강을 건너면 고개 너머가 로웬이에요.'),
        priestLine('나루라… 거기까지는 수레가 들어가 본 적이 있소. 강 건너부터 하얀 샘까지는 내가 맡으리다.'),
        priestLine('다만 치유원이 받아 주겠다는 통행 증표가 있어야 하오. 수레에 탄 사람을 문 앞에서 돌려보내는 일은 없어야 하니.'),
        priestLine('미렐 님께 하나 써 달라고 하시오. 그분 손글씨면 어느 문이든 열린다오.'),
        hero('정말 고맙습니다, 사제님! 바로 미렐 님께 증표를 받아 올게요.'),
      ] },
      { label: '미렐에게 통행 증표 받기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice', reward: { xp: 2200, gold: 400, items: [{ id: 'pilgrim-cart-pass', count: 1 }] }, lines: [
        mirelLine('사제님이 수레를 맡아 주신대요? 다행이다.'),
        { ...narrate('하얀 샘 치유원', '미렐이 약초실에서 얇은 나무패를 가져와 숯으로 또박또박 이름을 적는다. 리네아. 로웬. 그리고 맨 아래, 작은 백합 하나.'), illustration: 'pilgrim-cart-pass' },
        mirelLine('이걸 수레 사제님께 보이면 돼요. 치유원 문지기도, 줄도 지나칠 수 있어요.'),
        mirelLine('리네아 씨 몫의 자리, 지금부터 비워 둘게요. 창가 쪽으로요. 아침 볕이 제일 먼저 드는 데예요.'),
        hero('고맙습니다.'),
        mirelLine('고맙다는 말은 아껴 두세요. 리네아 씨가 도착하면, 그때 둘한테 같이 들을래요.'),
      ] },
      { label: '수녀 원장에게 작별 인사하기', need: 1, event: 'talk', npc: 'lily-abbess', map: 'white-spring-hospice', lines: [
        abbessLine('떠나시는군요. 미렐은 먼저 서문으로 내려갔어요. 배웅은 자기가 하겠다고요.'),
        abbessLine('하나만 부탁할게요. 미렐은 누가 말리지 않으면 쓰러질 때까지 한답니다. 보셨지요?'),
        abbessLine('리네아라는 아이를 데려오거든, 미렐이 너무 많이 쓰지 않게 시온 님이 곁에서 말려 주세요.'),
        hero('…그럴게요. 저도 봤으니까요, 미렐 님이 괜찮다고 해도 꼭 쉬게 할게요.'),
        abbessLine('가세요. 백합이 길을 비추기를.'),
        hero('원장님도 건강하세요. 곧 리네아와 함께 돌아오겠습니다.'),
      ] },
      { label: '하얀 샘 성읍 서문의 미렐에게 인사하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-town' },
    ],
    rewardXp: 4200, rewardGold: 600,
    offer: [narrate('하얀 샘 치유원', '맑아진 샘물이 마당의 물길로 다시 흐른다. 아침 줄 곁에서, 처음 보는 수사가 사람들에게 무언가를 권하고 있다.')],
    reminder: [mirelLine('리네아 씨 이야기, 아직 정할 게 남았어요.')],
    // 단계: 0 수사 · 1 구석 병상 · 2 미렐 · 3 원장 · 4 광장의 사제 · 5 미렐(증표) · 6 원장(작별) · 7 서문의 미렐
    remindersByStep: {
      mirel: [
        { steps: [0, 1], lines: [mirelLine('저쪽 수사님이 사람들한테 검사를 권하고 계세요. 인사만 해 두셔도 돼요.')] },
        { steps: [3, 3], lines: [mirelLine('오는 길은 원장님이 잘 아세요. 수도회 일이라서요.')] },
        { steps: [4, 4], lines: [mirelLine('사제님은 광장 우물가에 계실 거예요.')] },
      ],
      'lily-abbess': [
        { steps: [0, 2], lines: [abbessLine('미렐이 그 아이 편지와 쪽지를 밤새 들여다봤답니다. 할 말이 있을 거예요.')] },
        { steps: [4, 4], lines: [abbessLine('수레 사제는 광장 우물가에 있어요. 가서 부탁해 보세요.')] },
        { steps: [5, 5], lines: [abbessLine('사제와 이야기가 됐군요. 통행 증표는 미렐에게 부탁하세요.')] },
      ],
      'lily-priest': [{ steps: [5, 5], lines: [priestLine('증표는 미렐 님 손글씨면 된다오.')] }],
    },
    done: [
      narrate('하얀 샘 성읍', '해 질 녘. 서문 아래 미렐이 서 있다. 흰 옷자락이 노을에 물든다.'),
      mirelLine('원장님이 또 뭐라고 하셨죠? 제가 너무 많이 쓴다고?'),
      hero('…곁에서 말려 달래요.'),
      mirelLine('그럼 꼭 와야겠네요. 리네아 씨랑 같이.'),
      narrate('하얀 샘 성읍', '시온은 북서쪽 하늘을 본다. 강과 고개, 그 너머의 로웬.'),
      mirelLine('기다릴게요. 리네아 씨 몫의 자리를 비워 둘게요.'),
      hero('금방 올게요.'),
    ],
  },
  {
    // 6장 메인 1. 하얀 샘의 약속을 마치면 저절로 받는다(성읍 서문의 해 질 녘에서). 작은 단락 셋:
    // 귀향(서문 밖 길을 살펴보면 몇 주 뒤 동쪽 개울가 언덕으로) · 광장의 얼굴들(중간 보상: 테온) · 집으로(에일라에게 소식, 세레나와 재회).
    id: 'return-square', title: '다시 밟는 광장', giver: 'serena', main: true, requires: 'white-spring-promise', completeOnTarget: true, turnIn: 'serena',
    objective: { label: '하얀 샘 성읍 서문 밖 길 살펴보기', need: 1, event: 'inspect', spot: 'west-gate-road', map: 'white-spring-town' },
    sections: [
      { title: '귀향', steps: 2 },
      { title: '광장의 얼굴들', steps: 4 },
      { title: '집으로', steps: 2 },
    ],
    steps: [
      { label: '하얀 샘 성읍 서문 밖 길 살펴보기', need: 1, event: 'inspect', spot: 'west-gate-road', map: 'white-spring-town' },
      { label: '동쪽 개울가 언덕에서 로웬 내려다보기', need: 1, event: 'inspect', spot: 'rowen-hill', map: 'east-stream' },
      { label: '광장 여관의 로제타에게 인사하기', need: 1, event: 'talk', npc: 'rosetta', lines: [
        line('rosetta', '로제타', '어머, 시온! 진짜 네가 돌아왔구나! 살이 쏙 빠졌잖니. 밥은 굶지 않았고?'),
        hero('다녀왔어요, 아주머니. 걱정 마세요, 길에서 잘 챙겨 먹었어요.'),
        line('rosetta', '로제타', '그 말 믿어도 되나? 여관 지붕도 새로 얹었단다. 남문 쪽 사람들이 다 같이 도와줬어.'),
        hero('마을이… 많이 돌아왔네요.'),
        line('rosetta', '로제타', '돌아왔지. 너도 돌아왔고. 루안 영감한테 어서 가 봐. 매일 남문 쪽만 보고 있더라.'),
        hero('네, 바로 다녀올게요. 이따 국 얻어먹으러 또 들를게요!'),
      ] },
      { label: '수련장의 루안에게 인사하기', need: 1, event: 'talk', npc: 'ruan', lines: [
        ruan('…발소리부터 달라졌구나. 어디 서 봐라.'),
        hero('다녀왔습니다, 스승님. 다리는… 이제 좀 괜찮으세요?'),
        ruan('아직 시원찮지만, 아이들 칼 쥐는 법 정도는 가르칠 수 있다. 너도 어깨에 힘이 한결 빠졌구나.'),
        hero('스승님, 나중에 한 번만 대련해 주세요.'),
        ruan('허. 내가 할 말을 네가 하는구나. 마을부터 둘러보고 오너라.'),
      ] },
      { label: '대장간의 도란에게 인사하기', need: 1, event: 'talk', npc: 'doran', lines: [
        line('doran', '도란', '어이쿠, 누구냐 했더니 로웬 나그네가 살아서 돌아왔군. 어서 와라.'),
        hero('다녀왔어요, 아저씨. 대장간 쇠 두드리는 소리 들으니까 진짜 집에 온 것 같아요.'),
        line('doran', '도란', '말은 잘한다. 그 칼, 이리 줘 봐라. …험한 길을 다녔구먼. 날은 갈면 되는데, 속이 지쳤어.'),
        line('doran', '도란', '마침 베르넬이 북쪽 유적 길을 뚫고 있다더라. 거기 돌이 쓸 만하면 더 단단히 벼려 주마.'),
        hero('정말요? 그때 꼭 부탁드릴게요, 아저씨!'),
      ] },
      { label: '남문의 테온에게 인사하기', need: 1, event: 'talk', npc: 'teon', reward: { xp: 1600, gold: 250 }, lines: [
        line('teon', '테온', '시온! 진짜 돌아왔네! 봐, 나 이제 다시 순찰 돌아. 네가 그날 막아 준 덕분이야.'),
        hero('팔은 이제 안 쑤셔? 예전보다 훨씬 튼튼해 보이는데.'),
        line('teon', '테온', '당연하지. 이번엔 남문으로 개미 한 마리 못 들어와. 내가 하루 종일 눈 부릅뜨고 있거든.'),
        hero('든든하다, 테온. 그동안 마을 지켜 줘서 고마워.'),
        line('teon', '테온', '고맙긴. 어서 치유소에 들러 봐. 에일라 선생님이 네 소식을 제일 기다렸어.'),
      ] },
      { label: '치유소의 에일라에게 하얀 샘 소식 전하기', need: 1, event: 'talk', npc: 'eila', lines: [
        line('eila', '에일라', '시온! 무사히 돌아왔구나… 얼굴이 많이 탔네. 어디 다친 데는 없고?'),
        hero('전 괜찮아요! 선생님, 찾았어요! 하얀 샘의 치유사가 번지는 걸 붙잡아 줄 수 있대요.'),
        hero('순례 수레로 데려오면 치유원 창가 자리도 비워 두겠다고 약속해 주셨어요.'),
        line('eila', '에일라', '…정말이니? 아이고, 다행이다…. 고맙다, 시온. 정말 고마워.'),
        line('eila', '에일라', '다만 서둘러야 해. 리네아가 요즘 부쩍 힘들어하거든. 오늘은 집에 가서 어머니부터 뵈렴. 리네아에게는 내일 같이 가자.'),
        hero('네, 선생님. 내일 아침에 바로 올게요.'),
      ] },
      { label: '시온의 집의 세레나에게 돌아가기', need: 1, event: 'talk', npc: 'serena' },
    ],
    rewardXp: 3000, rewardGold: 400,
    offer: [narrate('하얀 샘 성읍', '노을이 서문 너머로 길게 눕는다. 이제 집으로 돌아갈 차례다.')],
    // 재회는 마지막 단계에서 한 번만: 그 전에 집에 들르면 세레나는 화덕 앞에서 등을 보인 채라 아직 마주치지 않는다.
    // 언덕에 닿기 전(단계 0)의 세레나는 아직 리네아 곁에 있으므로 remindersByStep으로 1~7단계에만 한정한다.
    reminder: SERENA_AT_HEARTH,
    remindersByStep: { serena: [{ steps: [1, 7], lines: SERENA_AT_HEARTH }] },
    done: [
      narrate('시온의 집', '국자를 든 세레나가 돌아본다. 잠시 아무 말도 못 하다가, 앞치마에 손을 급히 닦는다.'),
      line('serena', '세레나', '…시온? 진짜 시온이구나. 소리가 안 나길래 바람인 줄 알았지.'),
      hero('다녀왔어요, 엄마. …옷에 흙이 너무 많이 묻어서, 문 앞에서 좀 털고 들어오느라요.'),
      line('serena', '세레나', '흙이 대수니. 얼굴이 왜 이렇게 탔어. 밥은 제대로 챙겨 먹고 다닌 거야?'),
      hero('로제타 아주머니도 똑같이 물어보셨어요. …잘 먹었어요. 진짜로요.'),
      narrate('시온의 집', '세레나가 시온의 어깨를 가만히 쓸어내린다. 화덕 위 냄비에서 익숙한 감자국 냄새가 올라온다.'),
      hero('엄마. …리네아 도와줄 분은 찾았는데, 시아는 아직 못 찾았어요. 죄송해요.'),
      line('serena', '세레나', '바보 같은 소리. 네가 이렇게 살아 돌아온 것만으로도 엄마는 숨이 트이는데. 사과는 나중에 시아 손잡고 와서 해.'),
      line('serena', '세레나', '자, 칼부터 내려놓고 앉아. 국 식기 전에 한 그릇 비우고, 오늘은 푹 자자. 리네아는 내일 아침에 같이 보러 가면 돼.'),
    ],
  },
  {
    // 6장 메인 2. 돌아온 이튿날 아침(다시 밟는 광장의 완료 장면이 데려온다). 싸움 없이 로웬 안에서만 이어진다. 작은 단락 셋:
    // 떨리는 손(리네아와 재회, 이상한 빛) · 등불 상자(첫 우물, 시아의 쪽지 = 중간 보상) · 오래된 글자(헤르만, 베르넬의 서신 사본). 끝나면 이튿날 아침으로 이어진다.
    id: 'lantern-box', title: '등불 상자와 첫 빛', giver: 'serena', main: true, requires: 'return-square', completeOnTarget: true, turnIn: 'vernel',
    objective: { label: '시온의 집의 세레나와 이야기하기', need: 1, event: 'talk', npc: 'serena' },
    sections: [
      { title: '떨리는 손', steps: 3 },
      { title: '등불 상자', steps: 2 },
      { title: '오래된 글자', steps: 2 },
    ],
    steps: [
      { label: '시온의 집의 세레나와 이야기하기', need: 1, event: 'talk', npc: 'serena', lines: [
        narrate('시온의 집', '아침 햇살이 식탁에 길게 든다. 세레나가 죽 그릇을 보자기로 싸고 있다.'),
        line('serena', '세레나', '일어났니? 리네아 줄 죽이야. 요즘은 이것도 반밖에 못 먹어.'),
        hero('…많이 힘들어하나 봐요. 그 보자기, 제가 들게요.'),
        line('serena', '세레나', '고맙다. …시온. 리네아 보고 놀라더라도, 얼굴에는 내지 말아 줘.'),
        hero('네, 알아요. 같이 가요, 엄마.'),
      ] },
      { label: '리네아의 집에서 리네아 만나기', need: 1, event: 'talk', npc: 'linea',
        lines: lineaReunionLines('안 늦었어. 봐, 메리나 아주머니가 갖다주신 공책이야. 하루도 안 빼먹었다? 첫 장이 「맑음」이야.'),
        linesIf: [{ ifDone: 'linea-ink', lines: lineaReunionLines('안 늦었어. 봐, 일지 하루도 안 빼먹었다? 첫 장이 「맑음」이야.') }] },
      { label: '리네아를 살피러 온 에일라와 이야기하기', need: 1, event: 'talk', npc: 'eila', lines: [
        line('eila', '에일라', '맥이 고르구나. 손끝 빛깔도 조금 돌아왔고. …무슨 일이 있었니?'),
        hero('손을 잡았는데, 이상한 빛이 잠깐 스쳤어요. 제가 뭘 한 건지는 모르겠어요.'),
        line('eila', '에일라', '…기분 탓만은 아닌 것 같구나. 하지만 이걸로 나은 건 아니야. 서둘러 하얀 샘으로 가야 해.'),
        hero('오늘이라도 떠날 수 있어요.'),
        line('eila', '에일라', '지금 고개를 넘으면 리네아가 못 버텨. 며칠은 기운을 차려야 해. 페른도 닷새쯤 뒤에나 돌아오고.'),
        hero('그렇군요… 제가 너무 성급했네요.'),
        line('eila', '에일라', '하얀 샘이랑 나루에는 내가 먼저 편지를 보내 둘게. 그래야 수레가 때맞춰 내려와 있지.'),
        line('eila', '에일라', '그동안 짐을 챙기자. 너도 조금은 쉬고.'),
        narrate('리네아의 집', '창가 병에 꽂힌 들꽃이 고개를 숙인 채 말라 있다. 물은 아직 반이나 남았다.'),
        line('eila', '에일라', '저 꽃도 갈아 줘야겠네. 엊그제 꽂았는데 벌써 저렇구나.'),
        hero('고맙습니다, 선생님. 그럼 리네아 챙기면서 기다릴게요.'),
      ] },
      { label: '시온의 집 뒤 오래된 첫 우물 살펴보기', need: 1, event: 'inspect', spot: 'first-well', map: 'village-north' },
      { label: '시온의 집 구석의 등불 상자 살펴보기', need: 1, event: 'inspect', spot: 'lantern-box', map: 'in-home', reward: { xp: 1800, gold: 280 } },
      { label: '촌장의 집의 헤르만과 이야기하기', need: 1, event: 'talk', npc: 'herman', lines: [
        line('herman', '헤르만', '어서 오게, 시온. 정말 고생 많았네. 하얀 샘 이야기는 에일라에게 들었네.'),
        hero('촌장님도 그동안 별고 없으셨죠? 마을이 많이 정리된 걸 보고 마음이 놓였어요.'),
        line('herman', '헤르만', '다들 서로 기대며 버텼지. 여비 걱정은 말게. 리네아는 온 마을이 함께 보내는 걸세.'),
        hero('정말 고맙습니다, 촌장님. 다들 이렇게 챙겨 주셔서….'),
        line('herman', '헤르만', '그리고 그 서신 말일세. 원본은 내가 지키겠네만, 베르넬이 한 자도 빠짐없이 베껴 두었어. 가서 받아 보게.'),
        hero('네, 바로 광장의 베르넬 씨께 들러 볼게요.'),
      ] },
      { label: '광장의 베르넬에게 서신 사본 받기', need: 1, event: 'talk', npc: 'vernel' },
    ],
    rewardXp: 3400, rewardGold: 450, rewardItems: [{ id: 'ancient-letter-copy', count: 1 }],
    offer: [narrate('시온의 집', '오랜만에 제 침대에 눕는다. 부엌에서 그릇 씻는 소리가 들린다.')],
    reminder: [line('serena', '세레나', '엄마는 여기 있을게. 다녀와.')],
    // 단계: 0 세레나 · 1 리네아 · 2 에일라 · 3 첫 우물 · 4 등불 상자 · 5 헤르만 · 6 베르넬
    remindersByStep: {
      serena: [
        { steps: [1, 1], lines: [line('serena', '세레나', '리네아, 누가 왔는지 봐.')] },
        { steps: [2, 2], lines: [line('serena', '세레나', '…이제 좀 편해 보이네. 에일라 선생님 말씀부터 들어 보자.')] },
        { steps: [3, 3], lines: [line('serena', '세레나', '리네아는 엄마가 보고 있을게. 바람 좀 쐬고 와.')] },
        { steps: [4, 4], lines: [line('serena', '세레나', '저 구석에 등불 상자 보이지? 같이 열어 보자.')] },
        { steps: [5, 5], lines: [line('serena', '세레나', '리네아 짐은 엄마가 마저 쌀게. 촌장님께도 인사드리고 와.')] },
        { steps: [6, 6], lines: [line('serena', '세레나', '리네아 짐에 새 등불 하나 넣어 뒀어. 셋이 띄울 건 상자에 그대로 있고.')] },
      ],
    },
    done: [
      line('vernel', '베르넬', '왔구나! 북쪽 유적 길, 거의 다 뚫었어. 입구를 막은 돌무더기 하나만 남았어.'),
      { ...line('vernel', '베르넬', '이건 서신 사본이야. 한 글자도 못 읽었지만, 모양은 똑같이 옮겼어.'), illustration: 'ancient-letter-copy' },
      { ...hero('이 표식, 유적 입구에도 있다고 하셨죠.'), illustration: 'ancient-letter-copy' },
      line('vernel', '베르넬', '응. 입구 석비랑 맞춰 보고 싶어. 이틀만 더 줘. 근데 그 돌무더기 안쪽에서 가끔 돌 긁는 소리가 나거든. 나 혼자는 좀….'),
      hero('페른 아저씨가 오려면 아직 며칠 남았어요. 다 치우면 같이 가요.'),
      line('vernel', '베르넬', '좋아. 뚫리면 제일 먼저 알려 줄게. 그동안 리네아 곁에 있어 줘.'),
    ],
  },
  {
    // 6장 메인 3 (story/lineaOuting.ts). 등불 상자를 연 이튿날. 싸움 없이 로웬 안에서만 이어진다. 작은 단락 셋:
    // 창밖의 맑음(리네아의 부탁, 에일라의 허락, 도란의 손수레) · 마을 한 바퀴(손수레 밀기 = 중간 보상, 첫 우물) · 바람 조금(해 질 녘의 리네아).
    id: 'linea-outing', title: '바람 쐬는 날', giver: 'linea', main: true, requires: 'lantern-box', completeOnTarget: true, turnIn: 'linea',
    objective: { label: '리네아의 집의 리네아와 이야기하기', need: 1, event: 'talk', npc: 'linea' },
    sections: [
      { title: '창밖의 맑음', steps: 3 },
      { title: '마을 한 바퀴', steps: 2 },
      { title: '바람 조금', steps: 1 },
    ],
    steps: [
      { label: '리네아의 집의 리네아와 이야기하기', need: 1, event: 'talk', npc: 'linea', lines: [
        narrate('리네아의 집', '리네아가 창틀에 턱을 괴고 바깥을 보고 있다. 일지의 날씨 칸에는 「맑음」이 세 번이나 적혀 있다.'),
        line('linea', '리네아', '맑음, 맑음, 맑음. …창문으로만 보니까 다 똑같은 맑음이야.'),
        line('linea', '리네아', '시온. 나 밖에 나가고 싶어. 멀리 말고, 우물까지만.'),
        hero('에일라 선생님께 여쭤볼게.'),
        line('linea', '리네아', '안 된다고 하시면 「잠깐만요」라고 해. 거기에 약하셔.'),
      ] },
      { label: '치유소의 에일라에게 허락받기', need: 1, event: 'talk', npc: 'eila', lines: [
        line('eila', '에일라', '바깥에? 안 돼. 아직 문 앞까지밖에 못 걷는 아이야.'),
        hero('…잠깐만요.'),
        line('eila', '에일라', '그 「잠깐만요」, 리네아가 시켰지?'),
        hero('…네.'),
        line('eila', '에일라', '후후. …그래, 볕도 약이지. 대신 걷게 하지는 마. 수레에 태워서 아주 천천히.'),
        line('eila', '에일라', '마을 한 바퀴만 돌고, 우물에서 쉬고, 해 지기 전에 돌아오는 거야. 하얀 샘까지 가려면 흔들리는 데 익숙해질 필요도 있으니까.'),
      ] },
      { label: '대장간의 도란에게 손수레 빌리기', need: 1, event: 'talk', npc: 'doran', lines: [
        hero('도란 아저씨, 손수레 하나 빌릴 수 있을까요? 리네아를 태우려고요.'),
        line('doran', '도란', '석탄 나르던 거밖에 없는데. …한 시간만 줘라.'),
        narrate('대장간', '도란은 수레를 물로 씻어 내고, 바닥에 담요를 깐다. 그러고는 나무 바퀴와 쇠테 사이에 가죽을 두 겹 끼워 감는다.'),
        // 8장 「두 번째 벼림」의 석주의 심(붙들고 안 놓는 것)으로 이어지는 말. 무엇을 찾으라고는 하지 않는다.
        hero('가죽은 왜 사이에 넣어요?'),
        line('doran', '도란', '나무랑 쇠는 사이가 나빠. 그냥 끼우면 하루도 못 가서 따로 논다.'),
        line('doran', '도란', '칼도 그래. 좋은 쇠를 얻어 와도, 사이에서 붙들어 주는 놈이 없으면 겉돌거든.'),
        hero('그런 게 있어요?'),
        line('doran', '도란', '있으면 내가 진작 썼지. 자, 다 됐다.'),
        line('doran', '도란', '수레는 미는 놈 성질대로 간다. 자갈길에서는 살살 밀어라. 엉덩이로 다 전해지니까.'),
        hero('고맙습니다, 아저씨.'),
      ] },
      // 수레에 앉은 리네아에게 말을 걸어 손수레 밀기(놀이)를 마치면 센다.
      { label: '리네아를 태우고 첫 우물까지 손수레 밀기', need: 1, event: 'inspect', spot: 'linea-ride', map: 'village-north', npc: 'linea', reward: { xp: 1200, gold: 200 } },
      { label: '첫 우물가에서 리네아와 쉬기', need: 1, event: 'inspect', spot: 'outing-well', map: 'village-north' },
      { label: '리네아의 집의 리네아와 이야기하기', need: 1, event: 'talk', npc: 'linea' },
    ],
    rewardXp: 2600, rewardGold: 380,
    offer: [narrate('시온의 집', '창밖이 눈부시게 맑다. 리네아의 집 창문도 활짝 열려 있다.')],
    reminder: [line('linea', '리네아', '선생님이 안 된다고 하시면 「잠깐만요」라고 해. 거기에 약하시거든.')],
    // 단계: 0 리네아 · 1 에일라 · 2 도란 · 3 손수레 밀기 · 4 첫 우물 · 5 리네아
    remindersByStep: {
      linea: [
        { steps: [1, 1], lines: [line('linea', '리네아', '선생님은 치유소에 계셔. 「잠깐만요」, 잊지 마.')] },
        { steps: [2, 2], lines: [line('linea', '리네아', '허락받았어? 진짜? 나 담요 두 장 꺼내 놨어. 일지도 가져갈 거야.')] },
        { steps: [3, 3], lines: [line('linea', '리네아', '담요도 덮었고, 일지도 챙겼고. 시온, 살살 밀어야 돼?')] },
        { steps: [4, 4], lines: [line('linea', '리네아', '우물물에 손 한 번만 담가 보고 싶어.')] },
      ],
    },
    done: [
      narrate('리네아의 집', '리네아가 침대에 기대앉아 일지를 편다. 오늘의 날씨 칸에 「맑음, 바람 조금」이라고 적는다.'),
      line('linea', '리네아', '오늘 우물까지 갔다 왔어. 이렇게 적으니까 되게 대단한 일 같다.'),
      line('serena', '세레나', '대단한 일이지. 국도 한 그릇 다 비웠잖니.'),
      line('linea', '리네아', '시온. 하얀 샘은 우물보다 훨씬 멀지?'),
      hero('응. 훨씬 멀어.'),
      line('linea', '리네아', '그럼 오늘은 연습한 거네. …잘했지, 나?'),
      hero('응. 제일 잘했어.'),
    ],
  },
  {
    // 6장 메인 4 (story/litNight.ts). 바람 쐰 이튿날. 베르넬이 돌무더기를 치우자 거기 살던 짐승들이 담을 넘어온다. 보스는 없다. 작은 단락 다섯:
    // 담장의 발톱 자국 · 세 번째 베기(루안의 병사들) · 횃불 셋 · 불 켜진 밤(중간 보상, 짐승 두 무리) · 열린 입구. 끝나면 6장 끝 카드.
    id: 'lit-night', title: '불 켜진 밤', giver: 'teon', main: true, requires: 'linea-outing', completeOnTarget: true, turnIn: 'vernel',
    objective: { label: '마을 북쪽의 테온과 이야기하기', need: 1, event: 'talk', npc: 'teon', map: 'village-north' },
    sections: [
      { title: '담장의 발톱 자국', steps: 2 },
      { title: '세 번째 베기', steps: 2 },
      { title: '횃불 셋', steps: 4 },
      { title: '불 켜진 밤', steps: 4 },
      { title: '열린 입구', steps: 1 },
    ],
    steps: [
      { label: '마을 북쪽의 테온과 이야기하기', need: 1, event: 'talk', npc: 'teon', map: 'village-north', lines: [
        line('teon', '테온', '시온, 이거 봐. 담장에 발톱 자국이야. 어젯밤에 짐승이 넘어왔어.'),
        hero('권속이야?'),
        line('teon', '테온', '아니, 진짜 짐승이야. 쇠비늘 도마뱀이랑, 등에 바위를 진 커다란 녀석. 화분만 엎고 갔는데, 다들 그날 밤인 줄 알고 잠을 못 잤어.'),
        hero('숲에 살던 것들이 왜 마을까지….'),
        line('teon', '테온', '북쪽 산에서 내려온 것 같아. 거기서 요즘 돌 치우는 사람이 하나 있잖아. 광장에 가서 물어봐 줄래?'),
        hero('알았어. 광장에서 베르넬 씨한테 바로 물어보고 올게.'),
      ] },
      { label: '광장의 베르넬에게 물어보기', need: 1, event: 'talk', npc: 'vernel', lines: [
        line('vernel', '베르넬', '…내 탓이야. 마지막 돌무더기, 거기가 그 녀석들 둥지였어. 돌 긁는 소리가 그거였던 거야.'),
        hero('다시 막을 수는 없어요?'),
        line('vernel', '베르넬', '막으면 마을 쪽에 갇혀. 산 너머에 굴이 더 있으니까, 길만 열어 두면 제 발로 돌아갈 거야. 하룻밤만 못 내려오게 하면 돼.'),
        line('vernel', '베르넬', '그 녀석들, 불을 싫어해. 북쪽 길에 횃불을 밤새 켜 두자. …루안 영감님한테는 네가 말해 줘. 나는 혼날 것 같아.'),
        hero('하하, 알겠어요. 스승님께는 제가 잘 말씀드릴게요.'),
      ] },
      { label: '수련장의 루안과 이야기하기', need: 1, event: 'talk', npc: 'ruan', lines: [
        line('ruan', '루안', '들었다. 불을 켜고 지키자는 거지. 좋은 생각이다.'),
        line('ruan', '루안', '그날 밤에는 다들 도망칠 곳부터 찾았다. 이번에는 설 자리부터 정하자.'),
        line('ruan', '루안', '마침 병사들에게 세 번째 베기를 가르치던 참이다. 네가 한 번 보여 줘라. 늙은이 말보다 네 칼이 빠르다.'),
        hero('제가요?'),
        line('ruan', '루안', '첫 수련 때 네가 몇 번 만에 했는지 말해 줄까?'),
        hero('…보여 줄게요.'),
      ] },
      { label: '광장의 병사들 앞에서 세 번째 베기 보여 주기', need: 3, event: 'finisher', map: 'village' },
      { label: '마을 북쪽 우물가의 횃불 켜기', need: 1, event: 'inspect', spot: 'north-torch-1', map: 'village-north' },
      { label: '참나무 곁의 횃불 켜기', need: 1, event: 'inspect', spot: 'north-torch-2', map: 'village-north' },
      { label: '치유소 옆의 횃불 켜기', need: 1, event: 'inspect', spot: 'north-torch-3', map: 'village-north' },
      { label: '마을 북쪽의 테온과 밤을 맞기', need: 1, event: 'talk', npc: 'teon', map: 'village-north', reward: { xp: 1800, gold: 300 }, lines: [
        line('teon', '테온', '횃불 셋, 잘 보인다. 다른 애들은 남문이랑 광장 길목을 지켜. 북쪽은 우리 둘이야.'),
        line('ruan', '루안', '나는 광장 길목에 서 있으마. 다리가 이래도 한 놈은 막는다.'),
        hero('여기서 다 막을게요.'),
        line('teon', '테온', '…그날은 네가 혼자 막았잖아. 오늘은 옆에 내가 있어.'),
      ] },
      { label: '담을 넘어온 짐승 쫓아내기', need: 5, event: 'kill', map: 'village-north' },
      { label: '참나무 곁의 꺼진 횃불 다시 켜기', need: 1, event: 'inspect', spot: 'north-torch-out', map: 'village-north' },
      { label: '더 내려온 짐승 쫓아내기', need: 5, event: 'kill', map: 'village-north' },
      { label: '테온과 이야기하기', need: 1, event: 'talk', npc: 'teon', map: 'village-north', lines: [
        narrate('마을 북쪽', '담장 너머의 발소리가 산 쪽으로 멀어진다. 횃불 셋이 그대로 타고 있다.'),
        line('teon', '테온', '…갔다. 시온, 갔어! 한 집도 안 다쳤어!'),
        hero('다 같이 막았네.'),
        line('teon', '테온', '이제 우리끼리도 막을 수 있어. 진짜로. 그러니까 마을 걱정은 말고, 리네아 데리고 다녀와.'),
        hero('…응. 고마워, 테온.'),
        line('teon', '테온', '횃불은 앞으로 매일 밤 켜 두자. 불이 켜져 있으면, 밤길에 돌아오는 사람도 길을 안 잃을 테니까.'),
        narrate('마을 북쪽', '날이 밝을 때까지 불은 꺼지지 않았다.'),
      ] },
      { label: '마을 북쪽의 베르넬과 이야기하기', need: 1, event: 'talk', npc: 'vernel', map: 'village-north' },
    ],
    rewardXp: 3600, rewardGold: 500,
    offer: [narrate('시온의 집', '아침부터 바깥이 소란하다. 마을 북쪽에서 테온이 병사들을 부르는 소리가 들린다.')],
    reminder: [line('teon', '테온', '짐승들이 또 내려오기 전에 준비하자.')],
    // 단계: 0 테온 · 1 베르넬 · 2 루안 · 3 세 번째 베기 · 4~6 횃불 · 7 테온 · 8 첫 무리 · 9 꺼진 횃불 · 10 둘째 무리 · 11 테온 · 12 베르넬
    remindersByStep: {
      teon: [
        { steps: [1, 1], lines: [line('teon', '테온', '베르넬은 광장에 있을 거야. 어제도 흙투성이로 돌아오더라.')] },
        { steps: [2, 3], lines: [line('teon', '테온', '나는 담장 낮은 데를 살펴보고 있을게. 루안 선생님께는 네가 말해 줘.')] },
        { steps: [4, 6], lines: [line('teon', '테온', '횃불대는 세워 뒀어. 우물가, 참나무 곁, 치유소 옆. 불만 붙이면 돼.')] },
      ],
      ruan: [
        { steps: [3, 3], lines: [line('ruan', '루안', '세 번 이어 베어라. 셋째에 몸을 다 싣는 거다. 이 녀석들이 보고 있다.')] },
        { steps: [4, 6], lines: [line('ruan', '루안', '잘 봤다. 저 녀석들 눈빛이 달라졌더구나. 해가 지기 전에 횃불부터 켜 두어라.')] },
        { steps: [7, 7], lines: [line('ruan', '루안', '횃불이 다 켜졌구나. 이제 테온 곁에 서라.')] },
      ],
      vernel: [
        { steps: [2, 7], lines: [line('vernel', '베르넬', '나는 산길 쪽 돌을 마저 치울게. 녀석들이 돌아갈 길은 넓을수록 좋으니까.')] },
      ],
    },
    done: [
      line('vernel', '베르넬', '봤어? 녀석들, 새벽에 전부 산 너머 굴로 돌아갔어. 둥지를 헐어서 미안하다고 했는데, 알아들었을까.'),
      hero('다친 사람 없이 잘 지나가서 정말 다행이에요. 이제 마을 사람들도 한숨 놓겠네요.'),
      line('vernel', '베르넬', '응, 정말로. …그리고 시온. 돌무더기가 있던 자리 뒤에… 입구가 있어. 석비도, 표식도 그대로야.'),
      hero('드디어 열렸네요.'),
      line('vernel', '베르넬', '오늘은 자. 눈이 반쯤 감겼어. 내일 아침, 마을 북쪽 끝에서 보자. 등불이랑 먹을 거 챙겨 갈게.'),
      hero('…이틀 뒤면 페른 아저씨가 와요. 그 전에 다녀와요.'),
    ],
  },
  {
    // 6장 서브 (story/returnedSword.ts): 도란의 수련검 · 루안과 1:1 친선 대련(이기면 넘어간다, 지면 몇 번이고 다시) · 스승의 손목끈
    id: 'returned-sword', title: '돌아온 제자의 검', giver: 'ruan', requires: 'return-square', completeOnTarget: true, turnIn: 'ruan',
    objective: { label: '대장간의 도란에게 수련검 받기', need: 1, event: 'talk', npc: 'doran' },
    steps: [
      { label: '대장간의 도란에게 수련검 받기', need: 1, event: 'talk', npc: 'doran', lines: [
        hero('도란 아저씨, 스승님이 날 없는 칼 두 자루를 맡겨 두셨대요.'),
        line('doran', '도란', '드디어 찾으러 왔냐. 영감이 한 달 전부터 닦아 두라고 성화였다.'),
        line('doran', '도란', '매일 새벽 텅 빈 수련장에서 혼자 칼을 휘두르더라. 그 다리로. 누굴 기다리는 건지 뻔하지.'),
        hero('…저를요?'),
        line('doran', '도란', '자, 가져가라. 날은 없어도 쇠다. 봐주면 화낼 거다, 그 영감은.'),
      ] },
      { label: '수련장의 루안과 겨루기', need: 1, event: 'kill', map: 'village', encounter: 'ruan-duel' },
      { label: '루안과 이야기하기', need: 1, event: 'talk', npc: 'ruan', map: 'village', lines: [
        ruan('숨은 골랐냐.'),
        hero('네. 스승님, 다리는 괜찮으세요?'),
        ruan('괜찮다. 오늘은 한 번도 안 아팠다. 이상한 일이지.'),
        ruan('그런데 그 발놀림은 내가 가르친 게 아니구나. 누구한테 배웠냐.'),
        hero('서릿재에서 만난 용병한테요. 피난민 행렬을 지키던 분이에요.'),
        ruan('…용병이라.'),
        narrate('로웬 수련장', '루안은 잠시 먼 산을 보다가, 손목에 감고 있던 낡은 가죽끈을 푼다.'),
        ruan('좋은 사람한테 배웠구나. 손 이리 내라.'),
        ruan('내가 네 나이 때부터 매던 거다. 칼을 놓치고 싶을 만큼 지친 날에, 이게 손에 칼을 붙여 주더라.'),
        hero('이걸 제가 받아도 돼요?'),
        ruan('제자가 스승을 넘으면 주는 물건이다. 오늘 줄 수 있어서 다행이구나.'),
      ] },
    ],
    offer: [
      ruan('시온. 네가 돌아오면 하고 싶은 게 하나 있었다.'),
      hero('뭔데요?'),
      ruan('대련이다. 목검 말고, 날 없는 쇠칼로. 이 다리로 얼마나 버틸지 나도 궁금하구나.'),
      ruan('도란한테 수련검 두 자루를 맡겨 뒀다. 생각 있으면 가져오너라. 급할 건 없다.'),
    ],
    reminder: [ruan('수련검은 도란한테 있다. 급할 건 없다.')],
    remindersByStep: { ruan: [{ steps: [1, 1], lines: [ruan('날 없는 칼이라고 얕보지 마라. 맞으면 아프다.')] }] },
    done: [narrate('로웬 수련장', '손목에 감은 가죽끈은 오래 써서 부드럽고, 매듭은 놀랄 만큼 단단하다.')],
    rewardXp: 1200, rewardGold: 300, rewardGear: ['mentor-wrist-cord'],
  },
  {
    // 7장 메인 1 (docs/story-part2.md 제7장, story/chapterSeven.ts). 불 켜진 밤의 이튿날. 작은 단락 셋: 두 사람 몫(마물 수첩) · 석비 · 걷는 돌. 보스는 없다.
    id: 'ruins-stele', title: '석비의 문', giver: 'vernel', main: true, requires: 'lit-night', completeOnTarget: true, turnIn: 'vernel',
    objective: { label: '집에 있는 리네아에게 인사하기', need: 1, event: 'talk', npc: 'linea' },
    sections: [
      { title: '두 사람 몫', steps: 2 },
      { title: '이끼 아래의 표식', steps: 2 },
      { title: '걷는 돌', steps: 3 },
    ],
    steps: [
      { label: '집에 있는 리네아에게 인사하기', need: 1, event: 'talk', npc: 'linea', lines: [
        line('linea', '리네아', '오늘 가는 거지? 유적.'),
        hero('응. 해 지기 전에는 올게.'),
        line('linea', '리네아', '거기 뭐가 있는지 다 보고 와. 나는 못 가 보니까, 네 눈으로 두 사람 몫.'),
        hero('그림은 못 그리는데.'),
        line('linea', '리네아', '못 그려도 돼. 내가 보고 웃을 거니까.'),
      ] },
      { label: '마을 북쪽 문 앞의 베르넬과 이야기하기', need: 1, event: 'talk', npc: 'vernel', map: 'village-north', lines: [
        line('vernel', '베르넬', '왔구나! 등불, 밧줄, 빵. 그리고 이건 네 거야.'),
        hero('빈 수첩이네요.'),
        line('vernel', '베르넬', '하얀 샘까지 다녀오면서 별별 걸 다 만났다며. 적어 둬. 본 사람이 안 적으면, 없던 일이 되거든.'),
        hero('…리네아한테 보여 주면 좋아하겠네요.'),
        line('vernel', '베르넬', '북쪽 문 빗장은 테온이 풀어 뒀어. 먼저 가 있을게, 석비 앞에서 봐!'),
      ] },
      { label: '유적 입구의 석비 살펴보기', need: 1, event: 'inspect', spot: 'ruins-stele', map: 'north-ruins-outer' },
      { label: '앞뜰의 서리 박쥐 쫓아내기', need: 4, event: 'kill', map: 'north-ruins-outer', monster: 'frost-bat' },
      { label: '서쪽 회랑에 늘어선 석상 살펴보기', need: 1, event: 'inspect', spot: 'statue-row', map: 'north-ruins-outer' },
      { label: '깨어난 석상 병사 물리치기', need: 2, event: 'kill', map: 'north-ruins-outer', monster: 'moss-statue' },
      { label: '서쪽 회랑의 베르넬과 이야기하기', need: 1, event: 'talk', npc: 'vernel', map: 'north-ruins-outer' },
    ],
    rewardXp: 2400, rewardGold: 360,
    offer: [narrate('시온의 집', '날이 밝았다. 베르넬이 마을 북쪽 끝에서 기다리기로 한 날이다. 떠나기 전에 리네아에게 들르자.')],
    reminder: [line('vernel', '베르넬', '리네아한테 인사는 했어? 하고 와. 나는 여기서 짐 챙기고 있을게.')],
    remindersByStep: {
      vernel: [
        { steps: [2, 2], lines: [line('vernel', '베르넬', '이 석비 좀 봐. 이끼를 조금 걷어 냈거든.')] },
        { steps: [3, 3], lines: [line('vernel', '베르넬', '위에서 떨어져! 내려앉은 다음이 틈이야. …나는 석비 뒤에 있을게.')] },
        { steps: [4, 4], lines: [line('vernel', '베르넬', '석상들이 줄을 맞춰 섰네. 누가 세워 뒀을까.')] },
        { steps: [5, 5], lines: [line('vernel', '베르넬', '창이 길어! 옆으로 돌아, 옆으로!')] },
      ],
    },
    done: [
      line('vernel', '베르넬', '방금 그거… 돌이 걸었지? 나만 본 거 아니지?'),
      hero('가까이 가니까 깨어났어요. 뭔가를 지키는 것 같아요.'),
      narrate('서쪽 회랑', '회랑 깊은 곳에서 돌이 돌을 긁는 소리가 길게 울린다.'),
      line('vernel', '베르넬', '…잠깐. 짐승들은 다 산 너머로 갔잖아. 그럼 내가 여태 들은 소리는, 뭐였던 거야?'),
    ],
  },
  {
    // 7장 메인 2. 작은 단락 셋: 앞의 두 석판 · 셋째 석판(탁본 지키기, 중간 보상) · 앞뜰의 모닥불(쇠창살 문 지름길, 쉼터).
    id: 'three-tablets', title: '세 개의 석판', giver: 'vernel', main: true, requires: 'ruins-stele', completeOnTarget: true, turnIn: 'vernel',
    objective: { label: '서쪽 회랑의 첫째 석판 살펴보기', need: 1, event: 'inspect', spot: 'ruins-tablet-1', map: 'north-ruins-outer' },
    sections: [
      { title: '우물과 문', steps: 3 },
      { title: '얼굴 없는 석판', steps: 3 },
      { title: '앞뜰의 모닥불', steps: 2 },
    ],
    steps: [
      { label: '서쪽 회랑의 첫째 석판 살펴보기', need: 1, event: 'inspect', spot: 'ruins-tablet-1', map: 'north-ruins-outer' },
      { label: '안쪽 길을 막은 결계 딱정벌레 물리치기', need: 1, event: 'kill', map: 'north-ruins-outer', monster: 'ward-beetle' },
      { label: '가운데 회랑의 둘째 석판 살펴보기', need: 1, event: 'inspect', spot: 'ruins-tablet-2', map: 'north-ruins-outer' },
      { label: '동쪽 회랑의 베르넬과 이야기하기', need: 1, event: 'talk', npc: 'vernel', map: 'north-ruins-outer', lines: [
        line('vernel', '베르넬', '셋째는 새김이 얕아서 눈으로는 잘 안 보여. 종이 대고 문지르기만 하면 돼. 금방이야. …석상들이 왜 이쪽을 보지?'),
        hero('계속 문질러요. 제가 막을게요.'),
      ] },
      { label: '탁본을 뜨는 베르넬 지키기', need: 1, event: 'kill', map: 'north-ruins-outer', encounter: 'tablet-rubbing', reward: { xp: 1600, gold: 280 } },
      { label: '셋째 석판 살펴보기', need: 1, event: 'inspect', spot: 'ruins-tablet-3', map: 'north-ruins-outer' },
      { label: '도르래를 돌려 쇠창살 문 열기', need: 1, event: 'inspect', spot: 'ruins-pulley', map: 'north-ruins-outer' },
      { label: '앞뜰 모닥불의 베르넬과 이야기하기', need: 1, event: 'talk', npc: 'vernel', map: 'north-ruins-outer' },
    ],
    rewardXp: 3000, rewardGold: 420,
    offer: [
      hero('…안쪽으로 가 봐야 알겠네요.'),
      line('vernel', '베르넬', '석판부터 보자. 석비 뒤에 적혀 있었어, 석판이 셋이라고. 아니, 셋 그려져 있었다고. 글자는 못 읽으니까.'),
    ],
    reminder: [line('vernel', '베르넬', '석판은 다 그림이야. 글자를 모르는 사람한테도 보여 주고 싶었던 거지.')],
    remindersByStep: {
      vernel: [
        { steps: [0, 0], lines: [line('vernel', '베르넬', '첫째 석판은 바로 저기야. 다 그림이더라. 글자를 모르는 사람한테도 보여 주고 싶었던 거지.')] },
        { steps: [1, 1], lines: [line('vernel', '베르넬', '저 딱정벌레, 앞은 벽이야. 등 뒤로 돌아가. 아니면 한 대 받아 내고 되돌려 주든가.')] },
        { steps: [2, 2], lines: [line('vernel', '베르넬', '둘째 석판이야. 첫째에 있던 사람이 또 나와.')] },
        { steps: [4, 4], lines: [line('vernel', '베르넬', '반쯤 떴어! 조금만, 조금만 더!')] },
        { steps: [5, 5], lines: [line('vernel', '베르넬', '다 떴어. 직접 봐. …이 석판, 좀 이상해.')] },
        { steps: [6, 6], lines: [line('vernel', '베르넬', '도르래는 저쪽 벽 앞이야. 나는 종이부터 말아 둘게.')] },
      ],
    },
    done: [
      narrate('유적 앞뜰 모닥불', '탁본 종이를 돌로 눌러 놓고, 로제타가 싸 준 빵을 불 곁에서 데운다.'),
      line('vernel', '베르넬', '후우… 아까 탁본 뜰 때 진짜 심장 떨어지는 줄 알았네. 자, 따뜻할 때 하나 먹어.'),
      hero('고맙습니다. 아저씨도 손에 먹물이 잔뜩 묻었는데, 빵에 다 묻겠어요.'),
      line('vernel', '베르넬', '어, 진짜네? 그래도 이 세 장 좀 봐. 우물, 문, 그리고 이 아이. 셋째만 얼굴을 안 새겼어.'),
      hero('시간이 오래돼서 깨진 거 아니에요?'),
      line('vernel', '베르넬', '아니, 정 자국이 매끈해. 처음부터 비워 뒀어. 누군지 몰랐던 거야. 아니면… 아직 안 온 사람이거나.'),
      hero('…….'),
      line('vernel', '베르넬', '어, 시온. 왜 갑자기 말이 없어? 많이 추워?'),
      hero('아니에요. 잠깐 딴생각했어요. 빵 식기 전에 마저 먹어요, 아저씨.'),
    ],
  },
  {
    // 7장 메인 3. 작은 단락 둘: 돌문 앞의 석상 셋(퍼즐, story/statuePuzzle.ts) · 안쪽의 소리. 끝나면 7장 끝 카드.
    id: 'inner-sound', title: '안쪽의 소리', giver: 'vernel', main: true, requires: 'three-tablets', completeOnTarget: true, turnIn: 'vernel',
    objective: { label: '북쪽 단의 닫힌 돌문 살펴보기', need: 1, event: 'inspect', spot: 'stone-door', map: 'north-ruins-outer' },
    sections: [
      { title: '석상 셋', steps: 3 },
      { title: '안쪽의 소리', steps: 3 },
    ],
    steps: [
      { label: '북쪽 단의 닫힌 돌문 살펴보기', need: 1, event: 'inspect', spot: 'stone-door', map: 'north-ruins-outer' },
      { label: '돌문 앞의 석상 셋을 석판 그림대로 돌리기', need: 1, event: 'inspect', spot: 'door-statues', map: 'north-ruins-outer' },
      { label: '깨어난 석상과 결계 딱정벌레 물리치기', need: 3, event: 'kill', map: 'north-ruins-outer' },
      { label: '열린 돌문 살펴보기', need: 1, event: 'inspect', spot: 'open-door', map: 'north-ruins-outer' },
      { label: '문 너머의 소리에 귀 기울이기', need: 1, event: 'inspect', spot: 'beyond-door', map: 'north-ruins-outer' },
      { label: '돌문 앞의 베르넬과 이야기하기', need: 1, event: 'talk', npc: 'vernel', map: 'north-ruins-outer' },
    ],
    rewardXp: 3800, rewardGold: 520,
    offer: [line('vernel', '베르넬', '석판이 말하는 문은 북쪽 단에 있어. 손잡이가 없더라. 같이 가 보자.')],
    reminder: [line('vernel', '베르넬', '이 문, 아주 오래 닫혀 있었을 거야. 급할 건 없지만… 궁금하잖아.')],
    remindersByStep: {
      vernel: [
        { steps: [0, 0], lines: [line('vernel', '베르넬', '돌문은 북쪽 단 위야. 가까이서 봐 봐. 이렇게 큰데 손잡이가 없어.')] },
        { steps: [1, 1], lines: [line('vernel', '베르넬', '석판 셋, 석상 셋. 누가 어디를 보고 있었는지 떠올려 봐.')] },
        { steps: [2, 2], lines: [line('vernel', '베르넬', '문이 떨려! 저 녀석들만 멈추면 열릴 것 같아!')] },
        { steps: [3, 4], lines: [line('vernel', '베르넬', '열렸어…. 네가 먼저 봐. 나는 다리에 힘이 풀렸어.')] },
      ],
    },
    done: [
      line('vernel', '베르넬', '문이 열렸어. 진짜로 열렸어…. 근데 안쪽 글자가 너무 많아. 나는 여기서 이걸 다 베낄게.'),
      hero('무서운 건 아니고요?'),
      line('vernel', '베르넬', '그것도 있고.'),
      narrate('열린 돌문', '어둠 속에서 다시 돌 긁는 소리가 난다. 이번에는 가깝다.'),
      hero('…다녀올게요.'),
      line('vernel', '베르넬', '시온. 이상하면 바로 돌아와. 기록은 다시 뜨면 되지만, 너는 하나잖아.'),
    ],
  },
  {
    // 7장 서브: 도란에게 유적의 고대 광석 셋을 가져다준다. 쇠를 칼과 묶을 것이 없어 칼은 8장 석주 파수꾼 뒤에 완성한다(사용자 결정).
    id: 'new-forging', title: '도란의 새 벼림', giver: 'doran', requires: 'three-tablets', completeOnTarget: true, turnIn: 'doran',
    objective: { label: '유적의 고대 광석 캐기 (1/3)', need: 1, event: 'inspect', spot: 'ancient-ore-1', map: 'north-ruins-outer' },
    steps: [
      ...([1, 2, 3] as const).map(i => ({
        label: `유적의 고대 광석 캐기 (${i}/3)`, need: 1, event: 'inspect' as const, spot: `ancient-ore-${i}` as const, map: 'north-ruins-outer' as const,
      })),
      { label: '대장간의 도란에게 광석 가져다주기', need: 1, event: 'talk', npc: 'doran' },
    ],
    rewardXp: 1400, rewardGold: 260, rewardGear: ['ruins-iron-ring'],
    offer: [
      line('doran', '도란', '유적 돌을 만졌구나. 소매에 묻은 가루가 검푸르다. 그거, 돌이 아니라 쇠다.'),
      hero('벽에 박혀 있던데요. 천 년은 됐을 거래요.'),
      line('doran', '도란', '천 년? …세 덩이만 떼어 와라. 무너진 벽 틈에 굴러다니는 걸로. 멀쩡한 벽은 건드리지 말고.'),
    ],
    reminder: [line('doran', '도란', '두드려서 맑은 소리가 나는 놈으로 셋이다. 벽은 건드리지 마라, 베르넬이 운다.')],
    done: [
      line('doran', '도란', '천 년을 버틴 돌이 녹이 안 슬었어. 이런 걸로는… 못이나 만들까.'),
      hero('아저씨.'),
      line('doran', '도란', '농담이다. 네 칼에 먹여야지. …그런데 이놈, 너무 단단하군. 불에 넣어도 칼하고 섞이질 않아.'),
      narrate('도란의 대장간', '도란은 두 덩이를 선반에 올려 두고, 남은 하나를 한참 두드려 가느다란 반지를 말아 주었다.'),
      line('doran', '도란', '쇠는 됐는데, 묶어 줄 게 있어야 한다. 그게 생기거든 그때 칼 내놔라. 우선 이 반지나 끼고.'),
    ],
  },
  {
    // 8장 메인 1 (docs/story-part2.md 제8장, story/chapterEight.ts). 돌문이 열린 그날. 작은 단락 셋: 세는 걸 그만둔 벽 · 새김돌 셋(퍼즐) · 네 홈의 문.
    id: 'sleeping-sanctum', title: '잠든 성역', giver: 'vernel', main: true, requires: 'inner-sound', completeOnTarget: true, turnIn: 'vernel',
    objective: { label: '돌문 안쪽 계단의 벽 살펴보기', need: 1, event: 'inspect', spot: 'stair-marks', map: 'north-ruins-sanctum' },
    sections: [
      { title: '세는 걸 그만둔 벽', steps: 2 },
      { title: '새김돌 셋', steps: 3 },
      { title: '네 홈의 문', steps: 3 },
    ],
    steps: [
      { label: '돌문 안쪽 계단의 벽 살펴보기', need: 1, event: 'inspect', spot: 'stair-marks', map: 'north-ruins-sanctum' },
      { label: '가운데 방의 벽화 살펴보기', need: 1, event: 'inspect', spot: 'sanctum-mural', map: 'north-ruins-sanctum' },
      { label: '서쪽 방의 발판 둘을 눌러 새김돌 꺼내기', need: 1, event: 'inspect', spot: 'eye-stone', map: 'north-ruins-sanctum' },
      { label: '동쪽 방의 석등 셋을 켜고 새김돌 꺼내기', need: 1, event: 'inspect', spot: 'lantern-stone', map: 'north-ruins-sanctum' },
      { label: '가운데 방에서 깨어난 돌들 물리치기', need: 3, event: 'kill', map: 'north-ruins-sanctum', reward: { xp: 1300, gold: 220 } },
      { label: '북쪽 문의 네 홈에 새김돌 맞추기', need: 1, event: 'inspect', spot: 'four-sockets', map: 'north-ruins-sanctum' },
      { label: '문 너머의 등불 살펴보기', need: 1, event: 'inspect', spot: 'lantern-hall', map: 'north-ruins-sanctum' },
      { label: '뒤따라온 베르넬과 이야기하기', need: 1, event: 'talk', npc: 'vernel', map: 'north-ruins-sanctum' },
    ],
    rewardXp: 2600, rewardGold: 380,
    offer: [hero('(계단이 아래로 이어져. …숨소리 같은 게 들려.)')],
    reminder: [line('vernel', '베르넬', '나는 여기서 벽 글자를 베끼고 있을게. 이상하면 바로 나와. 알았지?')],
    done: [
      line('vernel', '베르넬', '시온! 나야, 돌 아니야! 치지 마!'),
      hero('밖에 있는다면서요.'),
      line('vernel', '베르넬', '혼자 있으니까 더 무섭더라. 뒤로 걸어왔어. 석상을 계속 보면서.'),
      hero('여기 등불, 다 우리 마을 거예요.'),
      line('vernel', '베르넬', '…그러다 어느 해부터 아무도 안 왔구나. 잊어버린 거야. 여기 누가 있는지.'),
      narrate('안쪽', '안쪽에서 돌이 돌을 긁는 소리가 난다.'),
      line('vernel', '베르넬', '나는 여기까지. 등불 수를 세고 있을게. 백까지 세도 안 오면… 이백까지 셀 거야.'),
    ],
  },
  {
    // 8장 메인 2. 작은 단락 둘: 비키지 않는 돌(보스 석주 파수꾼, 중간 보상) · 노기사.
    id: 'thousand-years', title: '천 년을 지킨 자', giver: 'vernel', main: true, requires: 'sleeping-sanctum', completeOnTarget: true, turnIn: 'vernel',
    objective: { label: '성소 가운데의 돌기둥 살펴보기', need: 1, event: 'inspect', spot: 'sanctum-pillar', map: 'north-ruins-sanctum' },
    sections: [
      { title: '비키지 않는 돌', steps: 3 },
      { title: '노기사', steps: 3 },
    ],
    steps: [
      { label: '성소 가운데의 돌기둥 살펴보기', need: 1, event: 'inspect', spot: 'sanctum-pillar', map: 'north-ruins-sanctum' },
      { label: '잠든 성역의 석주 파수꾼과 겨루기', need: 1, event: 'kill', map: 'north-ruins-sanctum', encounter: 'pillar-warden', reward: { xp: 2400, gold: 400 } },
      { label: '무릎 꿇은 파수꾼 살펴보기', need: 1, event: 'inspect', spot: 'kneeling-warden', map: 'north-ruins-sanctum', reward: { items: [{ id: 'pillar-core', count: 1 }] } },
      { label: '벽에 기대앉은 노기사와 이야기하기', need: 1, event: 'inspect', spot: 'old-knight', map: 'north-ruins-sanctum' },
      { label: '성소 안쪽의 닫힌 문 살펴보기', need: 1, event: 'inspect', spot: 'deep-door', map: 'north-ruins-sanctum' },
      { label: '등불의 방에 있는 베르넬과 이야기하기', need: 1, event: 'talk', npc: 'vernel', map: 'north-ruins-sanctum' },
    ],
    rewardXp: 4200, rewardGold: 560,
    offer: [hero('이백까지 세기 전에 올게요.')],
    reminder: [line('vernel', '베르넬', '마흔하나, 마흔둘…. 말 걸지 마, 까먹어. …아니야, 걸어도 돼.')],
    remindersByStep: {
      vernel: [
        { steps: [0, 0], lines: [line('vernel', '베르넬', '마흔하나, 마흔둘…. 말 걸지 마, 까먹어. …아니야, 걸어도 돼.')] },
        { steps: [1, 1], lines: [line('vernel', '베르넬', '바닥이 울려! 등불이 다 떨려! 기둥이든 뭐든, 뒤에 숨어!')] },
        { steps: [2, 4], lines: [line('vernel', '베르넬', '백구십팔, 백구십구…. 조용해졌네. 다 끝난 거야? 나 아직 못 가. 다리가 안 움직여.')] },
      ],
    },
    done: [
      line('vernel', '베르넬', '이백열둘! 이백열둘까지 셌어! 시온, 괜찮아? 어디 다친 데는 없고?'),
      hero('괜찮아요. 아저씨, 안에 사람이 있었어요. 오르웬이래요. 서신을 쓴 사람 같아요.'),
      line('vernel', '베르넬', '…뭐? 살아 있어? 천 년 전 사람이? 진짜로?! 왜 날 안 불렀어!'),
      hero('저도 너무 놀라서…. 한참 앉아 계시더니, 우물물이 아직 맑은지 그것만 묻고 금방 잠드셨어요.'),
      narrate('잠든 성역', '베르넬이 품에서 수첩을 폈다가, 손끝이 떨리는 걸 보고 천천히 도로 덮는다.'),
      line('vernel', '베르넬', '…이건 지금 급하게 쓸 얘기가 아니네. 조금 가라앉고 나서 적을래.'),
      line('vernel', '베르넬', '먼저 촌장님께 말씀드리자. 이 집안이 천 년 동안 뭘 지켜 온 건지, 그분이 제일 먼저 아셔야지.'),
      hero('네… 같이 내려가요, 아저씨.'),
    ],
  },
  {
    // 8장 메인 3. 싸움 없음. 작은 단락 셋: 빠뜨린 말 · 마지막 줄의 빈자리 · 새 이웃. 끝나면 8장 끝 카드.
    id: 'one-lantern', title: '등불 하나', giver: 'vernel', main: true, requires: 'thousand-years', completeOnTarget: true, turnIn: 'vernel',
    objective: { label: '촌장의 집에서 헤르만에게 알리기', need: 1, event: 'talk', npc: 'herman' },
    sections: [
      { title: '빠뜨린 말', steps: 2 },
      { title: '마지막 줄의 빈자리', steps: 3 },
      { title: '새 이웃', steps: 2 },
    ],
    steps: [
      { label: '촌장의 집에서 헤르만에게 알리기', need: 1, event: 'talk', npc: 'herman', lines: [
        line('herman', '헤르만', '살아… 계셨단 말인가. 그 오래된 서신을 남긴 분이.'),
        hero('네. 혼자 아주 오래 앉아 계셨던 것 같아요. 저희 마을 우물물이 아직 맑냐고 물으셨어요.'),
        narrate('촌장의 집', '헤르만이 창밖을 바라보며 한참 말을 잇지 못한다.'),
        line('herman', '헤르만', '…우리 집안은 "때가 오면 열라"는 말만 대대로 전했네. 그분이 거기 계신다는 말은, 어느 대에서 빠뜨렸을까.'),
        hero('촌장님 잘못이 아니에요. 옛날 일인걸요. 그리고 우물은 엄마가 지금도 깨끗하게 돌보고 있어요.'),
        line('herman', '헤르만', '알고 있네. 그래도… 천 년을 기다리신 분 앞에 면목이 없구먼. 알려 주어 고맙네, 시온.'),
      ] },
      { label: '집에 있는 리네아에게 들르기', need: 1, event: 'talk', npc: 'linea', lines: [
        line('linea', '리네아', '두 사람 몫 봤어? 보여 줘.'),
        narrate('리네아의 방', '시온이 그림을 내민다. 리네아가 한참 들여다본다.'),
        line('linea', '리네아', '…이거 감자야?'),
        hero('할아버지야.'),
        line('linea', '리네아', '(웃다가 기침한다.) …혼자 있었대? 그 할아버지.'),
        hero('응. 아주 오래.'),
        line('linea', '리네아', '그럼 등불 하나 갖다줘. 내 거. 나는 이제 밤에 안 무서워. 다들 있으니까.'),
        hero('…응. 내일 아침에 갈게.'),
      ] },
      { label: '집 뒤의 첫 우물에서 물 긷기', need: 1, event: 'inspect', spot: 'well-water', map: 'village-north' },
      { label: '불의 방에서 등불을 켜 등불의 방 빈자리에 놓기', need: 1, event: 'inspect', spot: 'last-lantern', map: 'north-ruins-sanctum' },
      { label: '잠든 오르웬 곁에 우물물 놓기', need: 1, event: 'inspect', spot: 'knight-cup', map: 'north-ruins-sanctum' },
      { label: '무릎 꿇은 파수꾼 살펴보기', need: 1, event: 'inspect', spot: 'warden-hands', map: 'north-ruins-sanctum' },
      { label: '유적 모닥불의 베르넬과 이야기하기', need: 1, event: 'talk', npc: 'vernel', map: 'north-ruins-outer' },
    ],
    rewardXp: 3200, rewardGold: 450,
    offer: [line('vernel', '베르넬', '너 먼저 내려가. 나는 불 피워 놓고, 센 걸 적어 둘게. 이백열둘이나 되잖아.')],
    reminder: [line('vernel', '베르넬', '촌장님께는 네가 말씀드려. 직접 들은 사람은 너니까.')],
    remindersByStep: {
      vernel: [
        { steps: [2, 3], lines: [line('vernel', '베르넬', '등불? 리네아 거야? …안쪽 화로에 아직 불씨가 있을 거야. 바람 조심해.')] },
        { steps: [4, 5], lines: [line('vernel', '베르넬', '등불은 잘 놓았어? 오르웬 님 곁에도 들러 보고 와.')] },
      ],
    },
    done: [
      line('vernel', '베르넬', '나 여기 남을래. 가끔 들러서 등불 기름도 채우고. 아주 오랜만에 이웃이 생긴 거잖아.'),
      hero('무섭다면서요.'),
      line('vernel', '베르넬', '무섭지. 근데 살아 있는 옛 기록이잖아! …깨시면 뭐부터 여쭤보지?'),
      line('vernel', '베르넬', '아, 서신 사본에 석판 그림을 옮겨 뒀어. 바깥에 옛 글자 아는 사람이 있으면 보여 줘.'),
      hero('한 명 알 것 같아요. 공짜로는 안 읽어 줄 사람인데.'),
      narrate('북쪽 유적', '멀리 마을 쪽에서 딸랑딸랑 손종 소리가 올라온다. 떠돌이 행상이 돌아왔다고 알리는 소리다.'),
      hero('페른 아저씨다. …리네아한테 가 볼게요.'),
    ],
  },
  {
    // 8장 서브: 석주의 심으로 고대 광석과 칼을 묶는다. 보상은 무기 2단계 승급(이미 2단계면 한 단계 더). 풀무질은 story/forgeBellows.ts.
    id: 'second-forging', title: '두 번째 벼림', giver: 'doran', requires: 'new-forging', requiresStep: { quest: 'thousand-years', minStep: 4 }, completeOnTarget: true, turnIn: 'doran',
    objective: { label: '대장간에서 도란의 풀무 밟기', need: 1, event: 'inspect', spot: 'forge-bellows', map: 'in-smithy' },
    steps: [
      { label: '대장간에서 도란의 풀무 밟기', need: 1, event: 'inspect', spot: 'forge-bellows', map: 'in-smithy' },
      { label: '도란에게 칼 받기', need: 1, event: 'talk', npc: 'doran' },
    ],
    rewardXp: 1500, rewardPromote: [{ slot: 'weapon', targetRank: 2 }], handsOver: ['pillar-core'],
    offer: [
      line('doran', '도란', '돌이 아직 따뜻하다고? 이리 내 봐. …허. 이건 돌이 아니다. 심이야.'),
      hero('지키라고 만든 거래요.'),
      line('doran', '도란', '그래서 쇠가 붙는군. 붙들고 안 놓는 게 이놈 일이야. 풀무 밟아라, 불 꺼뜨리면 처음부터다.'),
    ],
    reminder: [line('doran', '도란', '불 보고 있다. 풀무 밟을 준비 됐냐?')],
    done: [
      line('doran', '도란', '…됐다. 들어 봐. 쇠를 더 먹였는데도 손은 덜 흔들릴 거다.'),
      hero('정말이다. 손에 붙어 있는 것 같아요.'),
      line('doran', '도란', '천 년 버틴 놈이 들어갔으니 부러질 일은 없다. …그러니까 너만 멀쩡히 돌아오면 돼.'),
    ],
  },
  {
    // 9장 메인 1 (docs/story-part2.md 제9장, story/chapterNine.ts). 페른이 돌아온 날 저녁부터. 싸움 없음.
    // 작은 단락 넷: 떠나는 아침 · 고개의 찻물(고르기, 중간 보상) · 배삯(강 건너기 놀이, 중간 보상) · 하얀 수레.
    id: 'over-the-pass', title: '강과 고개를 넘어', giver: 'linea', main: true, requires: 'one-lantern', completeOnTarget: true, turnIn: 'linea',
    objective: { label: '집에 있는 리네아에게 페른이 왔다고 알리기', need: 1, event: 'talk', npc: 'linea', map: 'in-linea' },
    sections: [
      { title: '떠나는 아침', steps: 6 },
      { title: '고개의 찻물', steps: 3 },
      { title: '배삯', steps: 4 },
      { title: '하얀 수레', steps: 2 },
    ],
    steps: [
      { label: '집에 있는 리네아에게 페른이 왔다고 알리기', need: 1, event: 'talk', npc: 'linea', map: 'in-linea', lines: [
        line('linea', '리네아', '종소리 들었어. 페른 아저씨지?'),
        hero('응. 내일 아침에 떠나자.'),
        line('linea', '리네아', '나 벌써 다 쌌어. 봐. 옷 둘, 일기장, 숯연필. …그리고 이거.'),
        narrate('접은 종이', '「가는 길에 꼭 볼 것」. 아래에 셋이 적혀 있다. 하나, 고개 꼭대기 바람. 둘, 강 위의 종소리. 셋, 하얀 수레.'),
        hero('병 고치러 가는 건데.'),
        line('linea', '리네아', '그러니까 적은 거야. 아파서 끌려가는 게 아니라, 보러 가는 거라고.'),
        hero('…하나씩 다 보자.'),
        line('linea', '리네아', '약속. 다 보면 네가 줄 그어 줘.'),
      ] },
      { label: '아침, 리네아의 집에 온 세레나와 이야기하기', need: 1, event: 'talk', npc: 'serena', map: 'in-linea', lines: [
        line('serena', '세레나', '빵은 이틀 치, 담요는 셋. 리네아 머리맡에 둘 물병도 따로 챙겨 넣었어.'),
        line('linea', '리네아', '아주머니, 너무 많이 싸 주셨어요. 수레가 무거워서 못 가면 어떡해요.'),
        line('serena', '세레나', '모자란 것보다 남는 게 백 배 낫단다. 고개 위는 낮에도 바람이 차가우니 꼭 덮고 있어.'),
        hero('엄마도 같이 가시면 안 돼요…? 혼자 두고 가려니까 자꾸 걸려요.'),
        line('serena', '세레나', '나는 여기 있어야지. 시아가 돌아왔는데 집에 불이 꺼져 있으면 안 되잖니.'),
        line('serena', '세레나', '그러니까 둘이 손 꼭 잡고 다녀와. 가서 리네아 꼭 기운 차리고, 시온도 꼭 돌아오고.'),
        hero('네, 엄마. 잘 다녀올게요.'),
      ] },
      { label: '에일라에게 리네아를 돌보는 법 배우기', need: 1, event: 'talk', npc: 'eila', map: 'in-linea', lines: [
        line('eila', '에일라', '이리 와 보렴. 내가 없을 때 발작이 오면 네가 해야 해. 차례가 있어.'),
        line('eila', '에일라', '먼저 고개를 높여 줘. 숨길이 트여야 하니까. 그다음 손끝을 덥혀. 마지막에 숨을 같이 세어 주는 거야.'),
        hero('고개, 손끝, 숨.'),
        line('eila', '에일라', '그래. 거꾸로 하면 더 힘들어해. 급할수록 손부터 잡고 싶어지거든.'),
        line('eila', '에일라', '그리고 하얀 샘에 닿거든 치유는 받되, 검사는 절대 응하지 마. 누가 아무리 친절하게 권해도.'),
        hero('저번에도 그렇게 말씀하셨어요. …알겠어요. 꼭요.'),
        line('eila', '에일라', '리네아야. 가서 밥 잘 챙겨 먹고, 무리하지 마. 꼭 건강해진 얼굴로 돌아와야 해.'),
        line('linea', '리네아', '네, 선생님. 그동안 정말 감사했어요. …자, 둘이 심각한 얘기 다 했어? 나 업어 줄 사람 필요한데.'),
        narrate('리네아의 집', '시온이 리네아를 업고 광장까지 내려갔다. 페른의 수레 안쪽에 이불로 자리가 만들어져 있었다.'),
      ] },
      { label: '수련장 앞의 루안에게 인사하기', need: 1, event: 'talk', npc: 'ruan', lines: [
        line('ruan', '루안', '가는구나. 이번에는 누굴 쫓아가는 게 아니라 데려가는 길이지.'),
        hero('네. 그래서 더 어려워요.'),
        line('ruan', '루안', '한 가지만 기억해라. 지킬 사람이 등 뒤에 있으면, 멀리 나가 이기지 마라. 가까이 불러들여서 막아.'),
        hero('떨어지지 말라는 거죠.'),
        line('ruan', '루안', '그래. 그거면 됐다.'),
      ] },
      { label: '남문의 테온에게 인사하기', need: 1, event: 'talk', npc: 'teon', lines: [
        line('teon', '테온', '횃불 셋, 기름 두 통, 릭 하나. 다 멀쩡하다. 걱정 말고 가.'),
        hero('릭도 물건이야?'),
        line('teon', '테온', '제일 자주 꺼지는 놈이지. …시온. 밤마다 켜 둘게. 돌아올 때 멀리서도 보이게.'),
        hero('보이면 뛰어올게.'),
      ] },
      { label: '광장의 페른에게 출발하자고 하기', need: 1, event: 'talk', npc: 'fern', map: 'village', lines: [
        line('fern', '페른', '다 됐어? 아가씨는 안쪽에 탔고, 짐은 위에 올렸고. 나머지는 자네 다리로.'),
        hero('삯은 얼마예요?'),
        line('fern', '페른', '나방 잡아 준 사람, 로웬 밤 지켜 준 사람한테 삯을 받으면 내가 뭐가 되나. 가자고.'),
        narrate('로웬의 남문', '손종이 딸랑거리고 수레가 움직인다. 광장에 나온 사람들이 손을 흔든다. 리네아가 포장을 들치고, 보이지 않게 될 때까지 손을 흔들었다.'),
      ], linesIf: [{ ifDone: 'fern-cover', lines: [
        line('fern', '페른', '다 됐어? 아가씨는 안쪽에 탔고, 짐은 위에 올렸고. 나머지는 자네 다리로.'),
        hero('삯은 얼마예요?'),
        line('fern', '페른', '덮개 갈아 준 사람, 나방 잡아 준 사람한테 삯을 받으면 내가 뭐가 되나. 가자고.'),
        narrate('로웬의 남문', '손종이 딸랑거리고 수레가 움직인다. 광장에 나온 사람들이 손을 흔든다. 리네아가 포장을 들치고, 보이지 않게 될 때까지 손을 흔들었다.'),
      ] }] },
      { label: '고개 쉼터의 도르와 이야기하기', need: 1, event: 'talk', npc: 'dor', map: 'east-pass', lines: [
        line2('dor', '도르', '오, 자네로군! 이쪽이 그 아가씨인가. 자네가 불 앞에서 내내 말하던.'),
        line('linea', '리네아', '내내요?'),
        hero('…조금요.'),
        line2('dor', '도르', '산바람 맞았으니 뜨거운 걸 마셔야지. 단지가 셋 있네. 붉은 뿌리는 손끝까지 덥히고, 흰 잎은 기침을 재우고, 보라 꽃은 잠이 오게 하지.'),
        line2('dor', '도르', '내가 고르면 틀려. 아가씨 몸은 아가씨가 아니까, 물어보고 자네가 달이게.'),
        hero('고맙습니다, 어르신. 리네아한테 물어보고 꼭 맞는 걸로 달일게요.'),
      ] },
      { label: '모닥불 곁의 리네아에게 몸이 어떤지 묻기', need: 1, event: 'talk', npc: 'linea', map: 'east-pass', lines: [
        hero('어디가 제일 힘들어?'),
        line('linea', '리네아', '음. 기침은 아까 고개 오르면서 멎었어. 그런데 손끝이 시려. 장갑을 껴도.'),
        hero('졸리지는 않고?'),
        line('linea', '리네아', '졸리면 안 돼. 아직 바람을 다 못 봤단 말이야.'),
      ] },
      { label: '도르의 단지에서 리네아에게 맞는 약초 고르기', need: 1, event: 'inspect', spot: 'dor-tea', map: 'east-pass', reward: { xp: 1200, gold: 200 } },
      { label: '강가에 앉은 에반과 이야기하기', need: 1, event: 'talk', npc: 'evan', map: 'ferry-village', lines: [
        line2('evan', '에반', '왔구나. 로웬의 치유사가 보낸 편지는 조안이 읽어 줬다. 이 아이가 리네아냐.'),
        hero('에반 할아버지, 오랜만이에요! 편지 받고 기다려 주셨군요.'),
        line('linea', '리네아', '안녕하세요. 시온이 할아버지 배 얘기를 많이 했어요. 천천히 간다고요.'),
        line2('evan', '에반', '허허. 천천히 가야 다 태우지. 오늘은 조안이 젓는다. 나보다 물을 잘 읽어.'),
        line2('evan', '에반', '모르간이 밧줄을 갖고 있으니 한마디 해 둬라. 이제는 그 사람이 배터를 다 돌본다.'),
        hero('네, 모르간 씨한테도 인사드리고 올게요.'),
      ] },
      { label: '배를 손보는 모르간과 이야기하기', need: 1, event: 'talk', npc: 'morgan', map: 'ferry-village', lines: [
        line2('morgan', '모르간', '건널 사람 둘에 짐 두 자루. 어디 보자, 사람이 스물, 짐이 다섯씩이면….'),
        line2('joan', '조안', '모르간 아저씨.'),
        line2('morgan', '모르간', '…버릇이오. 셈만 해 본 거요. 받는다고는 안 했소.'),
        hero('밧줄, 새로 꼬셨네요.'),
        line2('morgan', '모르간', '남은 삼으로. 사당 종 줄도 바꿨소. 낮 뱃길에 한 번씩 울리지. 오늘은 바람이 좋으니 강 가운데서 제일 잘 들릴 거요.'),
        line('linea', '리네아', '(귓속말로) 둘째 거다. 강 위의 종소리.'),
      ] },
      { label: '배터의 조안과 이야기하기', need: 1, event: 'talk', npc: 'joan', map: 'ferry-village', lines: [
        line2('joan', '조안', '오랜만이야, 시온! 어, 잠깐… 키가 컸나? 아니면 어깨가 좀 펴진 건가.'),
        hero('그 새 몇 주밖에 안 지났거든. 너야말로 얼굴빛이 훨씬 좋아졌네.'),
        line2('joan', '조안', '요즘은 밤에 꿈도 안 꾸고 잘 자니까. …그리고 이쪽이 리네아지? 반가워. 시온이 내 배에서 네 얘기만 얼마나 했는지 알아?'),
        line('linea', '리네아', '정말요? 언니가 조안 언니구나. 시온이 노를 엄청 잘 젓는다고 했어요.'),
        hero('야, 둘이 벌써 편 먹지 마….'),
        line2('joan', '조안', '후후, 고마워. 자, 리네아는 가운데 제일 덜 흔들리는 자리에 앉아. 담요도 꽉 여미고.'),
        narrate('물안개 나루 배터', '조안이 배에 올라 밧줄을 풀며 상류 쪽 물살을 한 번 훑어본다.'),
        line2('joan', '조안', '어젯밤에 윗물에 비가 좀 왔나 봐. 나뭇가지 같은 게 떠내려올 거야. 노는 내가 저을 테니 시온은 뱃머리에서 장대 잡아.'),
        line2('joan', '조안', '배를 위아래로 돌려서 피하고, 가까이 붙은 건 장대로 툭 밀어내. 부딪혀도 안 가라앉아. 리네아만 좀 놀라겠지.'),
        line('linea', '리네아', '나 안 놀라. 손수레도 타 봤단 말이야.'),
      ] },
      { label: '조안의 배로 강 건너기', need: 1, event: 'inspect', spot: 'river-crossing', map: 'ferry-village', reward: { xp: 1300, gold: 220 } },
      { label: '동쪽 강변에 내려온 순례 사제에게 통행 증표 보이기', need: 1, event: 'talk', npc: 'lily-priest', map: 'east-bank', lines: [
        narrate('순례 수레 통행 증표', '얇은 나무패를 내민다. 숯으로 쓴 두 이름. 리네아. 로웬.'),
        line2('lily-priest', '순례 사제', '…미렐 님 글씨구려. 획마다 힘을 준 버릇이 그대로요. 젊은이가 떠난 날부터 날마다 물으셨다오. 수레가 언제 가느냐고.'),
        hero('저희를 기다리셨어요?'),
        line2('lily-priest', '순례 사제', '그럼. 화분에 물을 주면서 말이오. 자, 아가씨 자리는 안쪽이라오. 순례자들이 새 이불을 넣어 두었소.'),
        line('linea', '리네아', '안녕하세요, 사제님. 먼 곳까지 마중 나와 주셔서 감사해요.'),
        hero('정말 고맙습니다, 사제님. 하얀 샘까지 잘 부탁드릴게요.'),
      ] },
      { label: '하얀 수레 앞의 리네아와 이야기하기', need: 1, event: 'talk', npc: 'linea', map: 'east-bank' },
    ],
    rewardXp: 3000, rewardGold: 420,
    offer: [hero('(페른 아저씨가 왔어. 리네아한테 먼저 알려 주자.)')],
    reminder: [line('linea', '리네아', '서두르지 마. 나 아직 셋째 거 못 봤어.')],
    remindersByStep: {
      linea: [
        { steps: [1, 1], lines: [line('linea', '리네아', '다 챙겼어. 옷이랑 일기장, 숯연필. 나머지는 네가 들어.')] },
        { steps: [2, 2], lines: [line('linea', '리네아', '유적에 둔 내 등불, 잘 있대? …헤헤. 이번엔 나도 가네.')] },
        { steps: [6, 6], lines: [line('linea', '리네아', '첫째 거 봤어. 고개 꼭대기 바람. …머리가 엉망이 됐어. 좋아.')] },
        { steps: [8, 8], lines: [line('linea', '리네아', '손끝이 시리고, 기침은 멎었고, 졸리기는 싫어. 아무거나 줘도 마실게. 웬만하면 맞는 걸로.')] },
        { steps: [9, 12], lines: [line('linea', '리네아', '물 냄새가 나. 책에는 강이 파랗다고만 써 있었는데.')] },
        { steps: [13, 13], lines: [line('linea', '리네아', '인사부터 드려. 저 할아버지 사제님, 우리 이름표를 보고 싶어 하시는 것 같아.')] },
      ],
    },
    done: [
      line('linea', '리네아', '하얀 수레다. 정말 하얘.'),
      hero('셋 다 봤네. 바람, 종소리, 하얀 수레.'),
      narrate('접은 종이', '시온이 숯연필로 마지막 줄을 긋는다. 리네아가 종이를 받아 들고, 맨 아래에 뭔가를 더 적더니 손으로 가린다.'),
      hero('뭐 적었어?'),
      line('linea', '리네아', '비밀. 도착하면 보여 줄게.'),
    ],
  },
  {
    // 9장 메인 2. 새 맵 순례 협곡. 작은 단락 셋: 그을린 길(수레 호위, 중간 보상) · 승강대와 모닥불(퍼즐) · 멈춰 선 수레(중간 보상).
    id: 'pilgrim-lower-road', title: '순례자 아랫길', giver: 'linea', main: true, requires: 'over-the-pass', completeOnTarget: true, turnIn: 'lily-priest',
    objective: { label: '순례 사제에게 출발하자고 하기', need: 1, event: 'talk', npc: 'lily-priest', map: 'east-bank' },
    sections: [
      { title: '그을린 길', steps: 3 },
      { title: '승강대와 모닥불', steps: 2 },
      { title: '멈춰 선 수레', steps: 4 },
    ],
    steps: [
      { label: '순례 사제에게 출발하자고 하기', need: 1, event: 'talk', npc: 'lily-priest', map: 'east-bank', lines: [
        line2('lily-priest', '순례 사제', '눈 고개는 수레로 못 넘는다오. 남쪽 낮은 땅으로 돌아가는 순례자 아랫길이 있소. 협곡 하나만 지나면 성읍 서문이오.'),
        hero('위험한 길이에요?'),
        line2('lily-priest', '순례 사제', '해마다 다니던 길이라오. …올해는 먼저 간 수레가 하나 되돌아왔소. 짐승이 많아졌다더구려.'),
        hero('제가 옆에서 걸을게요. 무슨 일이 생겨도 수레엔 가까이 못 오게 할게요.'),
        line2('lily-priest', '순례 사제', '허허, 젊은이가 곁에 있으니 든든하구려. 자, 아가씨도 자리 잡았으니 출발합시다.'),
      ] },
      { label: '협곡 어귀의 그을린 바위 살펴보기', need: 1, event: 'inspect', spot: 'scorched-rock', map: 'pilgrim-gorge' },
      { label: '하얀 수레를 지키며 승강대까지 가기', need: 1, event: 'kill', map: 'pilgrim-gorge', encounter: 'wagon-escort', reward: { xp: 1700, gold: 280 } },
      { label: '균형돌로 순례 승강대 움직이기', need: 1, event: 'inspect', spot: 'cart-hoist', map: 'pilgrim-gorge' },
      { label: '모닥불 곁의 리네아와 이야기하기', need: 1, event: 'talk', npc: 'linea', map: 'pilgrim-gorge', lines: [
        line('linea', '리네아', '이틀 사이에 산도 보고 강도 보고 절벽도 올라왔어. 나, 두 해 치는 본 것 같아.'),
        hero('종이에 마지막으로 적은 거, 뭐야?'),
        line('linea', '리네아', '도착하면 보여 준다니까. …음. 그럼 반만.'),
        narrate('접은 종이', '맨 아래에 작은 글씨로 적혀 있다. 넷, 다음에는 셋이서.'),
        hero('…시아도 좋아할 거야. 특히 배.'),
        line('linea', '리네아', '노를 뺏으려고 할걸. 그래서 더 못 가고.'),
        narrate('모닥불', '둘 다 웃는다. 불 속에서 나뭇가지가 툭 부러진다.'),
        line('linea', '리네아', '시온. 무서우면 무섭다고 해도 돼. 나도 그럴 테니까.'),
        hero('응. …조금 무서워.'),
        line('linea', '리네아', '나도 조금.'),
      ] },
      { label: '새벽에 내려온 불티 늑대 물리치기', need: 3, event: 'kill', map: 'pilgrim-gorge', monster: 'ember-wolf', reward: { xp: 1500, gold: 260 } },
      { label: '멈춰 선 수레의 리네아 돌보기', need: 1, event: 'inspect', spot: 'linea-fit', map: 'pilgrim-gorge' },
      { label: '붉어진 북쪽 하늘 살펴보기', need: 1, event: 'inspect', spot: 'gorge-fire', map: 'pilgrim-gorge' },
      { label: '순례 사제와 이야기하기', need: 1, event: 'talk', npc: 'lily-priest', map: 'pilgrim-gorge' },
    ],
    rewardXp: 3400, rewardGold: 480,
    offer: [line('linea', '리네아', '이제 진짜 가는 거지? 나 앞자리 앉고 싶은데… 알았어. 안쪽.')],
    reminder: [line('linea', '리네아', '사제님이 기다리셔. …이거 봐. 여기 백합 그림도 있어.')],
    remindersByStep: {
      'lily-priest': [
        { steps: [1, 1], lines: [line2('lily-priest', '순례 사제', '저 바위… 작년에는 저렇지 않았소. 한번 봐 주시겠소.')] },
        { steps: [2, 2], lines: [line2('lily-priest', '순례 사제', '가까이 있어 주시오. 가다 보면 비탈이 둘 있다오. 거기서는 뒤에서 밀어 줘야 올라가오.')] },
        { steps: [3, 3], lines: [line2('lily-priest', '순례 사제', '균형돌의 점이 무게라오. 표지에 적힌 대로 셈하면 맞을 거요.')] },
        { steps: [4, 4], lines: [line2('lily-priest', '순례 사제', '나는 수레 곁에서 자리다. 젊은 사람들은 이야기 나누시오.')] },
        { steps: [5, 5], lines: [line2('lily-priest', '순례 사제', '수레 안은 내가 지키리다! 늑대들이 가까이 못 오게 막아 주시오!')] },
        { steps: [6, 6], lines: [line2('lily-priest', '순례 사제', '숨이… 아가씨 숨이 이상하오! 어서 수레 안으로!')] },
        { steps: [7, 7], lines: [line2('lily-priest', '순례 사제', '방금 그 소리는… 북쪽이오. 하늘이 붉소.')] },
      ],
    },
    done: [
      line2('lily-priest', '순례 사제', '이 길을 마흔 해 다녔소만, 저런 소리는 처음 듣는구려.'),
      hero('돌아갈 수는 없어요?'),
      line2('lily-priest', '순례 사제', '돌아가면 닷새라오. 아가씨가 그 닷새를 견딜지, 나는 자신이 없소.'),
      line('linea', '리네아', '…시온. 나 다 들려. 돌아가지 마. 아직 넷째 거 남았잖아.'),
      hero('사제님, 수레는 여기 두세요. 제가 부를 때까지 움직이지 마시고요.'),
      line2('lily-priest', '순례 사제', '혼자 가려는 거요?'),
      hero('가까이 불러들여서 막으라고 배웠어요. …여기까지는 못 오게 할게요.'),
    ],
  },
  {
    // 9장 서브: 스스로 물길을 살피는 모르간. 늪 어귀의 마물과 통나무 더미(퍼즐). 물막이 뒷길은 7부의 밑밥이다.
    id: 'changed-bellringer', title: '달라진 종지기', giver: 'morgan', requires: 'one-lantern', requiresStep: { quest: 'over-the-pass', minStep: 9 }, completeOnTarget: true, turnIn: 'morgan',
    objective: { label: '갈대밭 늪 어귀의 마물 물리치기', need: 3, event: 'kill', map: 'reed-swamp' },
    steps: [
      { label: '갈대밭 늪 어귀의 마물 물리치기', need: 3, event: 'kill', map: 'reed-swamp' },
      { label: '물길을 막은 통나무 더미 풀기', need: 1, event: 'inspect', spot: 'log-jam', map: 'reed-swamp' },
      { label: '모르간에게 물길이 트였다고 알리기', need: 1, event: 'talk', npc: 'morgan', map: 'ferry-village' },
    ],
    rewardXp: 1300, rewardGold: 320, rewardItems: [{ id: 'antidote-herb', count: 3 }],
    offer: [
      line2('morgan', '모르간', '시온. …부탁이 하나 있소. 삯은, 음, 주겠소. 이번엔 내가.'),
      line2('morgan', '모르간', '망루에서 보니 늪 쪽 물길이 막혔소. 물이 안 빠지면 나루까지 차오르오. 아래쪽 집부터 잠기지.'),
      hero('누가 시킨 거예요?'),
      line2('morgan', '모르간', '아무도. 내가 봤으니까 내가 말하는 거요. 창으로 쫓아 봤는데 셋은 무리더군. 창은 낚시에나 쓸 걸 그랬소.'),
    ],
    reminder: [line2('morgan', '모르간', '늪 물길 말이오. 급하면 나중에 해도 되오. …아니, 너무 나중은 말고.')],
    done: [
      hero('물길 트였어요. 통나무 밑에 돌로 쌓은 물막이가 있던데요.'),
      line2('morgan', '모르간', '…봤소?'),
      hero('배 한 척 지날 만한 폭이던데요.'),
      line2('morgan', '모르간', '옛날에 내가 쓰던 길이오. 밤에만. 세관도 나루도 모르는 길이지. 어디까지 이어지는지는 묻지 마시오. …언젠가 필요하면, 그때 물으시오.'),
      narrate('나루 강가', '모르간이 낡은 자루를 툭 던진다. 기름 먹인 천에 싼 약초와, 묵은 동전 냄새가 나는 주머니.'),
      line2('morgan', '모르간', '그때 쟁여 둔 거요. 좋은 데 쓰는 게 낫지. 가져가시오.'),
    ],
  },
  {
    // 10장 메인 1 (docs/story-part2.md 제10장, story/chapterTen.ts). 9장 끝, 사제와 리네아를 수레에 남겨 두고 혼자 앞을 보러 간다.
    // 작은 단락 셋: 번지는 불(불길 끊기 퍼즐, 중간 보상) · 연기 속의 방울 · 물러서지 않는 쪽(보스 카르가스, 중간 보상).
    id: 'gorge-embers', title: '협곡의 잿불', giver: 'lily-priest', main: true, requires: 'pilgrim-lower-road', completeOnTarget: true, turnIn: 'lily-priest',
    objective: { label: '길을 막은 불붙은 덤불 살펴보기', need: 1, event: 'inspect', spot: 'burning-brush', map: 'pilgrim-gorge' },
    sections: [
      { title: '번지는 불', steps: 2 },
      { title: '연기 속의 방울', steps: 3 },
      { title: '물러서지 않는 쪽', steps: 3 },
    ],
    steps: [
      { label: '길을 막은 불붙은 덤불 살펴보기', need: 1, event: 'inspect', spot: 'burning-brush', map: 'pilgrim-gorge' },
      { label: '마른 풀을 베어 불길 끊기', need: 1, event: 'inspect', spot: 'fire-break', map: 'pilgrim-gorge', reward: { xp: 1300, gold: 220 } },
      { label: '연기 속 방울 소리 따라가기', need: 1, event: 'inspect', spot: 'smoke-bell', map: 'pilgrim-gorge' },
      { label: '순례자를 에워싼 불티 늑대 쫓기', need: 3, event: 'kill', map: 'pilgrim-gorge', monster: 'ember-wolf' },
      { label: '발 묶인 순례자와 이야기하기', need: 1, event: 'talk', npc: 'gorge-pilgrim', map: 'pilgrim-gorge', lines: [
        hero('두 분 다 괜찮으세요? 다친 데는 없으세요?'),
        gorgePilgrimLine('하아… 살았어요. 정말 고맙습니다. 수레는 다 탔고, 몰이꾼 아저씨는 사람을 부르러 성읍으로 갔어요.'),
        gorgePilgrimLine('그 뒤로 뿔 달린 게 길을 막고 있어요. 도망치면 쫓아와요. 뛰는 것부터 쫓아와요.'),
        hero('…안 뛰면요?'),
        gorgePilgrimLine('그걸 누가 해 봐요!'),
        gorgeGrandmaLine('총각. 안 뛸 거면 밥은 먹고 가. …아, 밥이 없지.'),
        hero('(뛰는 것부터 쫓는다. …가까이 불러들여서 막아.)'),
      ] },
      { label: '길을 막은 뿔 달린 짐승 쓰러뜨리기', need: 1, event: 'kill', map: 'pilgrim-gorge', encounter: 'kargas', reward: { xp: 2700, gold: 420 } },
      { label: '카르가스가 쓰러진 자리 살펴보기', need: 1, event: 'inspect', spot: 'horn-shard', map: 'pilgrim-gorge', reward: { items: [{ id: 'kargas-horn', count: 1 }] } },
      { label: '수레로 돌아가 출발하자고 하기', need: 1, event: 'talk', npc: 'lily-priest', map: 'pilgrim-gorge' },
    ],
    rewardXp: 3600, rewardGold: 500,
    offer: [hero('(수레가 지나갈 수 있어야 해. 먼저 길을 보고 오자.)')],
    reminder: [line2('lily-priest', '순례 사제', '수레는 염려 마시오. 아가씨는 안에서 뭔가 세고 있다오.')],
    remindersByStep: {
      'lily-priest': [
        { steps: [0, 1], lines: [line2('lily-priest', '순례 사제', '바람이 이쪽으로 부는구려. 수레는 내가 돌려 놓으리다.')] },
        { steps: [2, 6], lines: [line2('lily-priest', '순례 사제', '수레는 염려 마시오. 아가씨는 안에서 뭔가 세고 있다오.')] },
      ],
    },
    done: [
      line2('lily-priest', '순례 사제', '돌아왔구려. …불이 꺼지길래, 어느 쪽이 꺼진 건가 했소.'),
      line('linea', '리네아', '시온, 눈썹 탔어.'),
      hero('진짜?'),
      line('linea', '리네아', '반쪽만. …무서웠어?'),
      hero('응. 엄청.'),
      line('linea', '리네아', '나도. 그래서 백까지 셌어. 두 번.'),
      line2('lily-priest', '순례 사제', '두 분도 어서 타시오. 자리는 좁아도 국은 있소. …자, 갑시다. 해 지기 전에 닿겠구려.'),
    ],
  },
  {
    // 10장 메인 2. 싸움 없음. 작은 단락 셋: 하얀 샘의 서문 · 치료하는 밤(중간 보상) · 창가의 자리(고르기 퍼즐). 마치면 2부 끝 카드가 뜬다.
    id: 'white-ward', title: '하얀 병실', giver: 'mirel', main: true, requires: 'gorge-embers', completeOnTarget: true, turnIn: 'mirel',
    objective: { label: '서문에 나온 미렐과 이야기하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-town' },
    sections: [
      { title: '하얀 샘의 서문', steps: 2 },
      { title: '치료하는 밤', steps: 3 },
      { title: '창가의 자리', steps: 5 },
    ],
    steps: [
      { label: '서문에 나온 미렐과 이야기하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-town', lines: [
        line2('mirel', '미렐', '리네아 씨! 시온 씨! …아, 뛰지 말라고 하셨는데. 원장님께는 비밀이에요.'),
        hero('미렐 님, 오래 기다리셨죠. 약속대로 리네아 데려왔어요.'),
        line2('mirel', '미렐', '협곡에 연기가 보인다고 해서 얼마나 걱정했는지 몰라요. 무사히 와 주셔서 정말 고마워요.'),
        line('linea', '리네아', '안녕하세요. 글씨 삐뚤어서 읽기 힘드셨죠.'),
        line2('mirel', '미렐', '세 번 읽었어요. 하나도 안 힘들었어요.'),
        line('linea', '리네아', '(귓속말로) 시온. 네가 말한 것보다 훨씬 예쁘시다.'),
        hero('…그런 말은 안 했거든. 자, 들어가자, 리네아.'),
        line2('mirel', '미렐', '후후, 두 분 다 먼 길 오시느라 고생 많으셨어요. 창가 자리 볕이 제일 좋을 때예요. 어서 올라가요.'),
      ] },
      { label: '치유원 마당의 검사 담당 수사와 이야기하기', need: 1, event: 'talk', npc: 'hospice-examiner', map: 'white-spring-hospice', lines: [
        line2('hospice-examiner', '검사 담당 수사', '먼 길 오셨습니다. 치료 전에 몸 안의 흐름을 잠깐 보시면 좋습니다만.'),
        hero('검사는—'),
        line('linea', '리네아', '잠깐만요. …시온, 내가 말할게.'),
        line('linea', '리네아', '저는 치료받으러 왔어요. 검사는 안 받을래요.'),
        line2('hospice-examiner', '검사 담당 수사', '…알겠습니다. 마음이 바뀌시면 말씀하십시오.'),
        line('linea', '리네아', '봤어? 「잠깐만요」, 여기서도 통해.'),
      ] },
      { label: '미렐의 약초실에서 맑은 샘물 떠 오기', need: 1, event: 'inspect', spot: 'spring-bowl', map: 'in-white-spring-hospice-herb' },
      { label: '기도실 앞에서 샘물을 미렐에게 전하기', need: 1, event: 'talk', npc: 'lily-abbess', map: 'in-white-spring-hospice-ward', reward: { xp: 1600, gold: 260 }, lines: [
        line2('lily-abbess', '수녀 원장', '물은 거기 두세요. 제가 들여보낼게요. …앉으세요. 서 있는다고 빨리 끝나지 않아요.'),
        hero('미렐 님은 괜찮으세요?'),
        line2('lily-abbess', '수녀 원장', '쓰러지면 제가 받을 거예요. 그러려고 여기 앉아 있는걸요.'),
        narrate('하얀 샘 치유원', '문틈으로 흰 빛이 새어 나온다. 꺼질 듯 작아졌다가, 다시 번진다. 날이 샐 때까지.'),
      ] },
      { label: '새벽, 미렐에게 결과 듣기', need: 1, event: 'talk', npc: 'mirel', map: 'in-white-spring-hospice-ward', lines: [
        narrate('하얀 병실 · 새벽', '기도실 문이 열리고 미렐이 나온다. 소매 끝이 젖어 있고, 얼굴이 종이처럼 하얗다.'),
        hero('미렐 님! 괜찮으세요? 리네아는… 리네아는 어때요?'),
        narrate('하얀 병실 · 새벽', '미렐이 문틀에 잠깐 기대어 숨을 고르더니, 천천히 고개를 끄덕인다.'),
        line2('mirel', '미렐', '…멈췄어요. 손목에서 더는 안 올라가요.'),
        hero('…정말요? 진짜 멈춘 거예요?'),
        line2('mirel', '미렐', '아직 다 나은 건 아니에요. 앞으로도 제가 날마다 붙잡고 있어야 해요. 그래도… 오늘은 확실히 멈췄어요. 지금 푹 자고 있어요.'),
        narrate('하얀 병실 · 새벽', '시온의 어깨에서 힘이 툭 빠진다. 밤새 쥐고 있던 주먹이 그제야 풀린다.'),
        hero('다행이다…. 정말 고맙습니다, 미렐 님. …저기, 미렐 님도 얼른 앉으세요. 얼굴이 너무 창백해요.'),
        line2('mirel', '미렐', '후후, 원장님이랑 똑같은 말씀을 하시네요. 조금만 쉬면 괜찮아요.'),
        line2('mirel', '미렐', '걱정 마세요, 시온 씨. 리네아 씨는 꼭 낫게 할 거예요. 어떤 방법을 쓰더라도.'),
      ] },
      { label: '깨어난 리네아와 이야기하기', need: 1, event: 'talk', npc: 'linea', map: 'in-white-spring-hospice-ward', lines: [
        line('linea', '리네아', '시온. 손, 봐. 안 떨려.'),
        hero('응. 안 떨리네.'),
        line('linea', '리네아', '…그 얘기는 안 했어. 네 손에서 났던 빛. 네가 말하고 싶을 때 해.'),
        hero('나도 뭔지 몰라서.'),
        line('linea', '리네아', '그러니까. 모르는 걸 어떻게 말해.'),
        line('linea', '리네아', '그보다 나 여기 한참 있어야 한대. 내 자리 좀 꾸며 줘. 어디에 둘지는 내가 다 정해 놨어.'),
      ] },
      { label: '리네아의 창가 자리 꾸미기', need: 1, event: 'inspect', spot: 'window-seat', map: 'in-white-spring-hospice-ward' },
      { label: '성읍 광장의 사제에게 북동쪽 소식 듣기', need: 1, event: 'talk', npc: 'lily-priest', map: 'white-spring-town', lines: [
        line2('lily-priest', '순례 사제', '오, 시온 젊은이. 아가씨가 밤을 잘 넘겼다니 참으로 다행이구려.'),
        hero('사제님도 고생 많으셨어요. 혹시 협곡 너머에서 무슨 일이 있었는지 들으신 게 있나요?'),
        line2('lily-priest', '순례 사제', '짐승들이 왜 도망쳐 왔나 했더니, 저 위 바위 고원에서 불짐승이 자꾸 내려온다는구려.'),
        gorgePilgrimLine('그라벤 가는 길이 그래서 텅 비었대요. 큰 도시라 성벽 안은 괜찮다지만.'),
        hero('혹시 검은 짐승 떼 이야기는 없었어요? 줄을 맞춰서 가는.'),
        gorgePilgrimLine('…고원 가장자리에서 봤다는 사람이 있긴 했어요. 다들 술 취한 소리라고 했지만요.'),
        hero('…알려 주셔서 정말 고맙습니다, 두 분 다.'),
        hero('(시아와 같이 간 그 무리야. …북동쪽.)'),
      ] },
      { label: '병실의 리네아에게 돌아가기', need: 1, event: 'talk', npc: 'linea', map: 'in-white-spring-hospice-ward', lines: [
        line('linea', '리네아', '표정 보니까 들었네. 시아 얘기.'),
        hero('…아직 확실한 건 아니야.'),
        line('linea', '리네아', '가.'),
        hero('너 어제 겨우—'),
        line('linea', '리네아', '여긴 미렐 님이 있잖아. 밥도 맛있어. 구석 자리 아저씨는 아침부터 코 골고.'),
        line('linea', '리네아', '나 이거 써 놨잖아. 넷, 다음에는 셋이서. 너 여기 앉아 있으면 계속 둘이야.'),
        hero('…편지 쓸게. 가는 곳마다.'),
        line('linea', '리네아', '한 장씩이야. 짧으면 안 돼. 약속.'),
      ] },
      { label: '치유원 마당의 미렐에게 리네아를 부탁하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice' },
    ],
    rewardXp: 3800, rewardGold: 540,
    offer: [hero('(서문에 누가 나와 있어. …미렐 님이야.)')],
    reminder: [line2('mirel', '미렐', '리네아 씨 곁에 있어 주세요. 그게 제일 큰 약이에요.')],
    remindersByStep: {
      linea: [{ steps: [0, 0], lines: [line('linea', '리네아', '문이 정말 하얗다. …시온, 나 머리 이상하지 않아?'), hero('아니, 하나도 안 이상해. 먼 길 오느라 고생했어, 리네아.')] }],
      mirel: [
        { steps: [1, 1], lines: [line2('mirel', '미렐', '리네아 씨 곁에 있어 주세요. 그게 제일 큰 약이에요.')] },
        { steps: [5, 5], lines: [line2('mirel', '미렐', '리네아 씨가 깼어요. 어서 가 보세요. 밤새 애썼어요, 리네아 씨도.')] },
        { steps: [6, 8], lines: [line2('mirel', '미렐', '리네아 씨, 아침을 다 드셨어요. 두 그릇이요.')] },
      ],
    },
    done: [
      narrate('하얀 샘 치유원', '아침 햇살이 마당에 퍼진다. 미렐이 약초 바구니를 안은 채 시온을 배웅하러 나와 있다.'),
      hero('미렐 님, 리네아를 잘 부탁드려요. 겉으론 씩씩한 척해도 밤엔 가끔 혼자 속으로 참는 애예요.'),
      line2('mirel', '미렐', '네, 알고 있어요. 매일 아침 제일 먼저 창가 자리부터 들를게요. 오늘 아침도 두 그릇이나 비웠는걸요.'),
      hero('다행이네요. …참, 미렐 님도 밥 거르시면 안 돼요. 무리해서 쓰러지시면 리네아가 더 걱정해요.'),
      line2('mirel', '미렐', '어머… 원장님이 시키셨죠?'),
      hero('반은요. 나머지 반은 진짜 제 마음이에요.'),
      line2('mirel', '미렐', '후후, 알겠어요. 끼니 꼭 챙길게요. 시온 씨도 북쪽 길 조심해서 다녀오세요. 동생분 소식, 여기서 같이 기다릴게요.'),
      hero('고맙습니다, 미렐 님. 꼭 좋은 소식 들고 돌아올게요.'),
    ],
  },
  {
    // 10장 서브: 탄 수레에서 던져진 짐 셋을 찾아 주인을 맞힌다(story/lostLuggage.ts). 닫히지 않는다.
    id: 'lost-luggage', title: '주인 잃은 짐', giver: 'gorge-pilgrim', requires: 'gorge-embers', completeOnTarget: true, turnIn: 'gorge-pilgrim',
    objective: { label: '협곡의 탄 수레 곁에서 짐 찾기', need: 1, event: 'inspect', spot: 'luggage-1', map: 'pilgrim-gorge' },
    steps: [
      { label: '협곡의 탄 수레 곁에서 짐 찾기', need: 1, event: 'inspect', spot: 'luggage-1', map: 'pilgrim-gorge' },
      { label: '협곡 북서쪽 바위 틈에서 짐 찾기', need: 1, event: 'inspect', spot: 'luggage-2', map: 'pilgrim-gorge' },
      { label: '협곡 끊어진 다리 앞에서 짐 찾기', need: 1, event: 'inspect', spot: 'luggage-3', map: 'pilgrim-gorge' },
      { label: '성읍 여관 앞에서 짐의 주인 찾아 주기', need: 1, event: 'inspect', spot: 'luggage-return', map: 'white-spring-town' },
      { label: '순례자와 이야기하기', need: 1, event: 'talk', npc: 'gorge-pilgrim', map: 'white-spring-town' },
    ],
    rewardXp: 1600, rewardGold: 340, rewardGear: ['singed-bell'],
    offer: [
      gorgePilgrimLine('살았다 싶으니까 이제야 짐 생각이 나요. 수레에 불붙었을 때 다 던지고 뛰었거든요.'),
      gorgeGrandmaLine('짐이야 또 싸면 되지. 안에 든 게 문제야.'),
      hero('뭐가 들었는데요?'),
      gorgePilgrimLine('…급해서 서로 묻지도 못했어요. 누구 게 어느 건지도 몰라요. 셋인 것만 알아요.'),
      hero('찾아볼게요. 협곡 윗길이죠.'),
    ],
    reminder: [gorgePilgrimLine('하나는 탄 수레 곁에 있을 거예요. 나머지는 짐승이 물고 다녔을지도 몰라요.')],
    remindersByStep: {
      'gorge-pilgrim': [
        { steps: [0, 2], lines: [gorgePilgrimLine('국이 이렇게 맛있는 거였나. 세 그릇째예요. …아, 짐이요. 하나는 탄 수레 곁에 있을 거예요. 나머지는 짐승이 물고 다녔을지도 몰라요.')] },
        // 짐의 주인을 짐작할 실마리 (할머니와 몰이꾼의 실마리는 story/lostLuggage.ts)
        { steps: [3, 3], lines: [
          gorgePilgrimLine('정말 셋 다 찾았네요! 어디 봐요. 누구 건지는 열어 보면 알겠죠?'),
          narrate('하얀 샘 성읍', '순례자가 짐 위로 두 손을 모아 쥔다. 손톱 밑에 파란 물이 들어 있다. 씻어도 잘 안 지워지는 모양이다.'),
        ] },
      ],
    },
    done: [
      gorgePilgrimLine('다들 자기 짐 안고 저러고 있네요. 어제까지는 서로 이름도 몰랐는데.'),
      gorgePilgrimLine('이거 받으세요. 연기 속에서 할머니가 흔들던 방울이에요. 저희는 이제 안 흔들어도 되니까요.'),
      hero('소리가 맑네요. 그을렸는데도.'),
      gorgePilgrimLine('그걸 듣고 왔잖아요. 다음 사람도 듣겠죠.'),
    ],
  },
  // ---------------------------------------------------------------- 11장 (docs/story-part3.md 제11장, story/chapterEleven.ts)
  {
    // 메인 1. 잠든 병실의 손님: 떠나기 전날 밤 → 모두 잠든 밤(낯선 이와의 싸움, 중간 보상) → 새벽 → 배웅.
    id: 'ward-visitor', title: '잠든 병실의 손님', giver: 'linea', main: true, requires: 'white-ward', completeOnTarget: true, turnIn: 'linea',
    objective: { label: '병실의 리네아와 이야기하기', need: 1, event: 'talk', npc: 'linea', map: 'in-white-spring-hospice-ward' },
    sections: [
      { title: '떠나기 전날 밤', steps: 2 },
      { title: '침상 곁의 낯선 이', steps: 1 },
      { title: '천사에게 한 사과', steps: 3 },
    ],
    steps: [
      { label: '병실의 리네아와 이야기하기', need: 1, event: 'talk', npc: 'linea', map: 'in-white-spring-hospice-ward', lines: [
        line('linea', '리네아', '왔네. 짐은 다 쌌어?'),
        hero('응. 내일 가려고.'),
        line('linea', '리네아', '그럼 나 잘 때까지만 있어.'),
        hero('물병 비었다. 채워 올게.'),
        line('linea', '리네아', '이따가. …지금 아저씨 코 고는 거 세는 중이야. 서른둘.'),
      ] },
      { label: '약초실에서 물병 채우기', need: 1, event: 'inspect', spot: 'night-water', map: 'in-white-spring-hospice-herb' },
      { label: '병실의 낯선 이에게서 리네아 지키기', need: 1, event: 'kill', encounter: 'ward-visitor', map: 'in-white-spring-hospice-ward', reward: { xp: 3500, gold: 280 } },
      { label: '새벽, 미렐과 이야기하기', need: 1, event: 'talk', npc: 'mirel', map: 'in-white-spring-hospice-ward', lines: [
        line2('mirel', '미렐', '어젯밤 그분이요. 천사님이 리네아 씨를 살피러 오셨대요.'),
        hero('…천사요?'),
        line2('mirel', '미렐', '가끔 들르세요. 아픈 사람이 많은 곳은 다 다니신대요. …아직 기도실에 계세요.'),
        hero('저, 칼을 뽑았는데요.'),
        line2('mirel', '미렐', '들었어요. 웃으시던데요.'),
      ] },
      { label: '기도실의 천사에게 사과하기', need: 1, event: 'talk', npc: 'lumiera', map: 'in-white-spring-hospice-prayer', lines: [
        line2('lumiera', '천사', '놀라게 했군요. 저는 루미에라예요. 낮에 오면 줄 선 분들이 다 일어나셔서, 밤에만 다녀요.'),
        hero('…죄송합니다. 칼까지 뽑고.'),
        line2('lumiera', '루미에라', '아니에요. 저 아이 곁에 그런 사람이 있어서 마음이 놓였어요.'),
        hero('리네아는… 어때요?'),
        line2('lumiera', '루미에라', '미렐 님이 잘 붙잡고 계세요. 제가 더 할 일은 없었어요. 잠든 얼굴만 보고 왔답니다.'),
      ] },
      { label: '깨어난 리네아에게 인사하기', need: 1, event: 'talk', npc: 'linea', map: 'in-white-spring-hospice-ward' },
    ],
    rewardXp: 4800, rewardGold: 420,
    offer: [hero('(떠나기 전에 한 번 더 보고 가자. 리네아, 아직 안 자겠지.)')],
    reminder: [line('linea', '리네아', '안 자. 아직 서른둘까지밖에 못 셌어.')],
    remindersByStep: {
      // 리네아가 잠든 1~4단계는 chapterCanTalk가 false라 chapterElevenDialogue가 수면 지문을 돌려준다.
      mirel: [{ steps: [4, 4], lines: [line2('mirel', '미렐', '천사님은 기도실에 계실 거예요. 석상 곁을 좋아하신대요.')] }],
    },
    done: [
      hero('나 어젯밤에 천사한테 칼을 뽑았어.'),
      line('linea', '리네아', '…뭐? 나 살피러 온 천사를?'),
      hero('응. 한 대도 못 맞혔어.'),
      line('linea', '리네아', '그게 더 웃겨. 아, 배 아파. …편지에 그 얘기 제일 먼저 써.'),
      hero('다 아는 얘기를?'),
      line('linea', '리네아', '네가 쓴 걸로 읽고 싶어. 다녀와.'),
    ],
  },
  {
    // 메인 2. 벽 밑의 순찰병: 협곡 비탈 → 새 맵 「벽 밑 길」 → 거울 신호 퍼즐(중간 보상) → 모닥불의 밤 → 카이렌의 방패선(보상) → 그라벤으로.
    id: 'wall-patrol', title: '벽 밑의 순찰병', giver: 'linea', main: true, requires: 'ward-visitor', completeOnTarget: true, turnIn: 'kairen',
    objective: { label: '순례 협곡 북동쪽 비탈 살펴보기', need: 1, event: 'inspect', spot: 'cold-slope', map: 'pilgrim-gorge' },
    sections: [
      { title: '끊긴 발자국', steps: 3 },
      { title: '거울 셋', steps: 3 },
      { title: '방패선', steps: 3 },
    ],
    steps: [
      { label: '순례 협곡 북동쪽 비탈 살펴보기', need: 1, event: 'inspect', spot: 'cold-slope', map: 'pilgrim-gorge' },
      { label: '벽 앞에서 끊긴 발자국 살펴보기', need: 1, event: 'inspect', spot: 'wall-tracks', map: 'plateau-foot' },
      { label: '다친 기사들 앞에서 마물 막기', need: 5, event: 'kill', map: 'plateau-foot' },
      { label: '모닥불 곁의 정찰병과 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'plateau-foot', lines: [
        line2('iris', '낯선 정찰병', '너 잘하네. 어디 소속이야?'),
        hero('그런 거 없는데요.'),
        line2('iris', '이리스', '말 놔. 같이 깔릴 뻔했잖아. 난 이리스, 그라벤 정찰병.'),
        hero('시온. 로웬에서 왔어.'),
        line2('iris', '이리스', '시아는 누구야? 아까 부르던데.'),
        hero('동생. 검은 짐승들이랑 저 위로 간 것 같아.'),
        line2('iris', '이리스', '…저 위는 나도 몰라. 우린 벽 밑만 돌거든. 그 발자국은 나도 딱 한 번 봤어, 지난달에. 여기서 끊겨서 보고서에도 그렇게만 썼어.'),
        hero('(지난달. …그때도 지나갔구나.)'),
        line2('iris', '이리스', '벽 밑을 도는 건 우리뿐이야. 같이 돌면 또 볼지도 모르지. …그 전에 저 둘부터 옮겨야 하고.'),
        line2('iris', '이리스', '어제 한 명을 도시로 보냈는데 아직 아무도 안 와. 저쪽 신호대 거울 셋을 맞추면 망루까지 빛이 가. 도와줄래?'),
        hero('응, 알겠어. 거울만 맞추면 되는 거지? 같이 해 보자.'),
      ] },
      { label: '신호대의 거울 셋으로 빛을 망루까지 보내기', need: 1, event: 'inspect', spot: 'mirror-signal', map: 'plateau-foot', reward: { xp: 2900, gold: 260 } },
      { label: '모닥불 곁의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'plateau-foot', lines: [
        line2('iris', '이리스', '먹어. 맛은 묻지 말고.'),
        hero('…짜다.'),
        line2('iris', '이리스', '묻지 말랬지. …원래 교대가 사흘 전이야. 순찰 명령이 또 늦게 왔어. 이번 달만 세 번째야.'),
        hero('명령 없이는 못 나와?'),
        line2('iris', '이리스', '우리 도시가 좀 그래. 다 적혀 있거든, 벽에. 진짜로.'),
        line2('iris', '이리스', '…동생 찾으면 제일 먼저 뭐 할 거야?'),
        hero('밥 먹일 거야.'),
        line2('iris', '이리스', '혼부터 낼 줄 알았는데.'),
        hero('그건 밥 먹이고.'),
      ] },
      { label: '달려온 기사단장과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'plateau-foot', lines: [
        line2('kairen', '카이렌', '이리스 경, 보고하십시오.'),
        line2('iris', '이리스', '부상 둘! 하나는 걷고, 하나는 못 걷습니다! 그리고 도와준 사람 하나요!'),
        line2('kairen', '카이렌', '기사단장 카이렌입니다. 제 사람들을 지켜 주셨군요. 감사합니다.'),
        hero('시온이라고 합니다. 다친 분들이 계셔서 그냥 지나칠 수 없었어요.'),
        line2('iris', '이리스', '출동 명령은 언제 떨어졌어요?'),
        line2('kairen', '카이렌', '떨어지지 않았습니다. 조난 신호에는 명령이 필요 없습니다. 제4조입니다.'),
        line2('iris', '이리스', '제가 보낸 애는요?'),
        line2('kairen', '카이렌', '그저께 닿았습니다. 보고서는 아직 서기관 책상에 있습니다. 빛은 책상을 거치지 않습니다.'),
        narrate('벽 밑', '땅이 울린다. 서쪽에서 흙먼지가 낮게 깔려 온다.'),
        line2('kairen', '카이렌', '방패선을 세웁니다. 구령에 맞춰 서십시오. 그 자리는 저희가 막습니다.'),
        line2('iris', '이리스', '(작게) 저분이 반말하시는 건 구령할 때뿐이야.'),
        hero('알겠습니다. 말씀하신 자리에 설게요!'),
      ] },
      { label: '방패선에서 구령에 맞춰 버티기', need: 1, event: 'kill', encounter: 'shield-line', map: 'plateau-foot', reward: { xp: 4500, gold: 420 } },
      { label: '카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'plateau-foot' },
    ],
    rewardXp: 5800, rewardGold: 520,
    offer: [hero('(짐은 다 챙겼고. …협곡 북동쪽, 그 비탈부터 가 보자. 이제 식었을 거야.)')],
    reminder: [line('linea', '리네아', '아직 안 갔어? 편지지 다 말라.')],
    remindersByStep: {
      linea: [{ steps: [1, 8], lines: [line('linea', '리네아', '뭐 놓고 갔어? …어서 가. 나는 잘 있어.')] }],
      iris: [
        { steps: [4, 4], lines: [line2('iris', '이리스', '거울을 하나씩 돌려 봐. 첫 번째 거울이 해를 받아. 나머지는 받은 걸 넘겨주기만 하면 돼.')] },
        { steps: [6, 6], lines: [line2('iris', '이리스', '단장님 왔다. 나 지금 똑바로 서 있지?')] },
        { steps: [8, 8], lines: [line2('iris', '이리스', '끝까지 안 비켰네. 처음 서 본 거 맞아?')] },
      ],
      kairen: [{ steps: [7, 7], lines: [line2('kairen', '카이렌', '구령이 들리면 땅을 보십시오. 서실 자리가 있습니다.')] }],
    },
    done: [
      line2('kairen', '카이렌', '끝까지 서 계셨습니다. 그게 제일 어렵습니다.'),
      hero('뒤에 사람이 있어서요.'),
      line2('kairen', '카이렌', '들것을 들 손이 모자랍니다. 도와주시겠습니까.'),
      hero('네. 어느 쪽을 들까요.'),
    ],
  },
  {
    // 메인 3. 새겨진 문: 그라벤의 성문 → 조항 고르기 퍼즐(중간 보상) → 닳은 끝 줄 → 숙소의 밤과 첫 편지. 싸움은 없다.
    id: 'carved-gate', title: '새겨진 문', giver: 'kairen', main: true, requires: 'wall-patrol', completeOnTarget: true, turnIn: 'iris',
    objective: { label: '그라벤 성문의 문지기와 이야기하기', need: 1, event: 'talk', npc: 'graben-gatekeeper', map: 'graben' },
    sections: [
      { title: '열리지 않는 문', steps: 2 },
      { title: '벽에 적힌 도시', steps: 2 },
    ],
    steps: [
      { label: '그라벤 성문의 문지기와 이야기하기', need: 1, event: 'talk', npc: 'graben-gatekeeper', map: 'graben', lines: [
        line2('graben-gatekeeper', '문지기', '멈추십시오. 성 안 사람이 아니면 못 들어갑니다.'),
        line2('iris', '이리스', '우리 구해 준 사람이에요!'),
        line2('kairen', '카이렌', '제가 열라고 해도 이 문은 열리지 않습니다. 그래서 쓸모가 있습니다.'),
        hero('제가 들어갈 수 있는 조항이 있어요?'),
        line2('kairen', '카이렌', '있습니다.'),
        hero('어느 건지 아세요?'),
        line2('kairen', '카이렌', '압니다. 알려 드릴 수는 없습니다.'),
        narrate('그라벤의 성문', '이리스가 하늘을 본다. 들것을 본다. 다시 하늘을 본다.'),
      ] },
      { label: '성벽에서 나를 들여보낼 조항 찾기', need: 1, event: 'inspect', spot: 'gate-article', map: 'graben', reward: { xp: 2900, gold: 280 } },
      { label: '성벽 안쪽의 닳은 끝 줄 살펴보기', need: 1, event: 'inspect', spot: 'worn-line', map: 'graben' },
      { label: '기사단 숙소의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'in-graben-barracks' },
    ],
    rewardXp: 6400, rewardGold: 560,
    offer: [line2('kairen', '카이렌', '벽을 따라 동쪽으로 반나절이면 그라벤입니다. 쉬었다 가겠습니다. 다친 사람이 앞장섭니다.')],
    reminder: [line2('kairen', '카이렌', '문지기에게 말씀하십시오. 저 사람은 저보다 이 문을 잘 압니다.')],
    remindersByStep: {
      kairen: [
        { steps: [0, 0], lines: [line2('kairen', '카이렌', '문지기에게 말씀하십시오. 저 사람은 저보다 이 문을 잘 압니다.')] },
        { steps: [1, 1], lines: [line2('kairen', '카이렌', '알려 드릴 수는 없습니다. 읽는 것은 막지 않습니다.')] },
        { steps: [2, 2], lines: [line2('kairen', '카이렌', '글자가 닳은 까닭은 기록에 없습니다. 그 점이 늘 걸립니다.')] },
      ],
      iris: [
        { steps: [0, 0], lines: [line2('iris', '이리스', '저 아저씨 원래 저래. 나도 신발에 흙 묻었다고 못 들어간 적 있어.')] },
        { steps: [1, 1], lines: [line2('iris', '이리스', '나는 말 못 해. 기사는 알려 주면 안 되거든. …근데 하늘은 봐도 되지.')] },
        { steps: [2, 2], lines: [line2('iris', '이리스', '안쪽 벽도 봐. 맨 끝 줄만 이상하게 닳았어.')] },
      ],
    },
    done: [
      hero('성벽 밖 저 불빛은 뭐야?'),
      line2('iris', '이리스', '피난민들. 온 지 한참 됐어. 여기 눌러살려면 심사를 받아야 하는데, 그게 한참 밀렸대.'),
      hero('…거기 늘 맨 뒤에 서는 사람 없어?'),
      line2('iris', '이리스', '있어! 아는 사람이야? 그럼 나중에 같이 가 보자. …나가려면 신청서부터 써야 하지만.'),
      narrate('기사단 숙소', '이리스가 돌아간 뒤, 책상에 종이를 한 장 폈다. 첫 줄은 이미 정해져 있다.'),
      narrate('시온의 편지', '리네아에게. / 천사한테 칼을 뽑았어. 한 대도 못 맞혔어. 네가 제일 먼저 쓰라고 해서 쓴다.'),
      narrate('시온의 편지', '여기는 그라벤이야. 다친 사람을 데려와서 들어왔는데, 그 사람이 다 나으면 나가야 한대.'),
      narrate('시온의 편지', '검은 짐승 발자국을 찾았어. 벽 앞에서 끊겼지만 방향은 맞아. 기사단이 그 벽 밑을 돈대. 나도 같이 돌아 보려고.'),
      narrate('시온의 편지', '밥은 먹고 있어. 짜. / 한 장 다 채웠다. 시온.'),
    ],
  },
  {
    // 서브. 할머니의 답장: 「주인 잃은 짐」을 마친 뒤 하얀 샘의 할머니 → 그라벤의 아들(석공) → 돌 글자 맞추기. 닫히지 않는다(story/stoneLetters.ts).
    id: 'grandma-reply', title: '할머니의 답장', giver: 'gorge-grandma', requires: 'lost-luggage', requiresStep: { quest: 'white-ward', minStep: 9 },
    completeOnTarget: true, turnIn: 'graben-mason',
    objective: { label: '그라벤의 석공에게 답장 전하기', need: 1, event: 'talk', npc: 'graben-mason', map: 'graben' },
    steps: [
      { label: '그라벤의 석공에게 답장 전하기', need: 1, event: 'talk', npc: 'graben-mason', map: 'graben', lines: [
        hero('저, 하얀 샘에서 왔어요. 성벽 고치는 석공 아저씨 맞으시죠? 어머니 답장이에요.'),
        line2('graben-mason', '석공', '어머니가 답장을요? …어, 진짜네. 어머니한테 답장을 받는 건 처음이에요. 제가 보낸 편지가 닿기는 하는지 몰랐는데.'),
        hero('이제 곁에서 대신 읽어 주고 받아 적어 주시는 분들이 있대요. 아주 건강해 보이셨어요.'),
        narrate('그라벤 성문 광장', '석공이 돌가루 묻은 손을 바지에 몇 번이나 닦고 나서 조심스레 종이를 펼친다.'),
        line2('graben-mason', '석공', '「겨울에는 오지 마라. 길이 아직 험하다. 봄에 오면 국 끓여 주마.」 …어머니 말투 그대로네.'),
        hero('돌가루 뒤집어쓴 채 이마 닮은 애를 찾으라고 하셨어요.'),
        line2('graben-mason', '석공', '하하, 여전하시네…. 정말 고맙습니다. 앞으로는 편지 더 자주 써야겠어요.'),
        line2('graben-mason', '석공', '참, 고마운 분한테 이런 부탁 드리기 염치없는데… 저기 빼낸 돌 좀 같이 봐 주실래요? 반가운 마음에 정신이 팔려 순서를 잊어버렸거든요.'),
        hero('물론이죠, 같이 맞춰 봐요.'),
      ] },
      { label: '빼낸 돌 넷을 글이 되게 맞추기', need: 1, event: 'inspect', spot: 'stone-letters', map: 'graben' },
      { label: '석공과 이야기하기', need: 1, event: 'talk', npc: 'graben-mason', map: 'graben' },
    ],
    rewardXp: 3000, rewardGold: 380, rewardItems: [{ id: 'stone-rubbing', count: 1 }],
    offer: [
      line2('gorge-grandma', '순례자 할머니', '총각, 그라벤 쪽으로 간다며. 우리 아들이 겨울에 온다는데, 오지 말라고 전해 줘.'),
      hero('오지 말라고요?'),
      line2('gorge-grandma', '순례자 할머니', '길이 아직 험하대. 봄에 오면 국 끓여 준다고. 저 그림 그리는 청년이 받아 적어 줬어. 글씨가 아주 예뻐.'),
      hero('전할게요. 그라벤에서 뭐 하는 분이에요?'),
      line2('gorge-grandma', '순례자 할머니', '성벽 고쳐. 돌가루 뒤집어쓴 애를 찾아. 이마가 나를 닮았어.'),
    ],
    reminder: [line2('gorge-grandma', '순례자 할머니', '그라벤 가면 돌가루 뒤집어쓴 애를 찾아. 이마가 나를 닮았어.')],
    done: [
      line2('graben-mason', '석공', '덕분에 오늘 안에 끼우겠어요. 이거 가져가세요. 방금 맞춘 줄을 종이에 떠 놨어요.'),
      hero('「짐을 든 이에게는 길을 먼저 내준다.」'),
      line2('graben-mason', '석공', '어머니한테도 한 장 보낼 거예요. 이번에는 답장이 올 테니까요.'),
    ],
  },
  // ---------------------------------------------------------------- 12장 (docs/story-part3.md 제12장, story/chapterTwelve.ts)
  {
    // 메인 1. 제 발로 걷는 날: 다친 기사의 꾀병 → 서기관(제7조 증표) → 이리스와 낮의 종탑 거리 → 첫 현상금(이리스 동행) → 보고.
    id: 'seventh-token', title: '제 발로 걷는 날', giver: 'iris', main: true, requires: 'carved-gate', completeOnTarget: true, turnIn: 'iris',
    objective: { label: '성문 광장의 다친 기사와 이야기하기', need: 1, event: 'talk', npc: 'graben-knight-a', map: 'graben' },
    sections: [
      { title: '제 발로 선 날', steps: 2 },
      { title: '낮의 종탑 거리', steps: 1 },
      { title: '첫 현상금', steps: 2 },
    ],
    steps: [
      { label: '성문 광장의 다친 기사와 이야기하기', need: 1, event: 'talk', npc: 'graben-knight-a', map: 'graben', lines: [
        line2('graben-knight-recovered', '다친 기사', '아이고, 발목이 아직도… 어, 시온 씨! 저 아직 한참은 더 절어야 할 것 같아요. 진짜로요.'),
        hero('아까 우물까지 뛰어갔다 오시는 걸 봤는데요.'),
        line2('graben-knight-recovered', '다친 기사', '…! 그건, 잠깐 쥐가 풀려서….'),
        line2('kairen', '카이렌', '이제 똑바로 걸으십시오. 발목이 나은 것은 그저께부터 알고 있었습니다.'),
        line2('graben-knight-recovered', '다친 기사', '단장님! 왜 말씀을 안 하셨어요?'),
        line2('kairen', '카이렌', '아무도 묻지 않았습니다. 시온 님, 제7조 손님 증표 서류를 며칠 전 서기관 청사에 올려 두었습니다.'),
        line2('kairen', '카이렌', '오늘 내려왔을 것입니다. 북쪽 종탑 거리의 서기관에게 받아 두십시오.'),
        hero('신경 써 주셔서 감사합니다, 단장님. 바로 종탑 거리로 가 보겠습니다.'),
      ] },
      { label: '종탑 거리의 서기관에게 제7조 손님 증표 받기', need: 1, event: 'talk', npc: 'graben-clerk', map: 'graben-street',
        reward: { items: [{ id: 'graben-guest-token', count: 1 }] }, lines: [
          line2('graben-clerk', '서기관', '시온 님이시군요. 카이렌 단장님께서 올려 두신 제7조 손님 증표, 여기 준비해 두었습니다.'),
          line2('graben-clerk', '서기관', '이 증표가 있으면 성문과 종탑 거리를 자유롭게 드나드실 수 있습니다. 기사단 소속이 아니니 출동 명령에도 묶이지 않습니다.'),
          hero('감사합니다. 동생 시아를 찾으려면 벽 밑을 자주 돌아야 하거든요. 잘 지니고 다니겠습니다.'),
          line2('graben-clerk', '서기관', '…동생분을 찾고 계셨군요. 벽 밑은 해가 지면 길이 험해지니 부디 조심하십시오.'),
          line2('graben-clerk', '서기관', '아, 이리스 경이 게시판 앞에서 기다리고 있더군요. 거리 안내를 맡겠다고 큰소리치며 나갔습니다.'),
          hero('이리스가 벌써 나와 있나 보네요. 고맙습니다, 서기관님.'),
        ] },
      { label: '종탑 거리 게시판 앞의 이리스와 낮 거리 둘러보기', need: 1, event: 'talk', npc: 'iris', map: 'graben-street', lines: [
        line2('iris', '이리스', '증표 받았네! 어서 와, 내가 종탑 거리 구경시켜 줄게. 낮에 봐 두면 길 잃을 일 없어.'),
        hero('생각보다 거리가 활기차네. 가운데 분수 소리도 시원하고.'),
        line2('iris', '이리스', '저 분수는 밤에도 물이 안 끊겨서 동네 사람들이 좋아해. 동쪽 대장간 모루 옆엔 늘 재를 덮어 두고, 종탑 앞 가로등은 해 지자마자 켜져.'),
        line2('iris', '이리스', '저기 북동쪽 종탑 아래 작은 쪽문은 늘 빗장이 채워져 있어서 갈 일 없고. 그리고 여기, 내 옆이 현상금 게시판이야.'),
        hero('어, 기사단이 아니라 시민들이 직접 돈을 걸어 놨네?'),
        line2('iris', '이리스', '순찰 명령이 자꾸 늦어지니까 다들 답답한 거지. 마침 내가 냈던 외출 신청서가 오늘 통과됐거든!'),
        line2('iris', '이리스', '기사는 상금을 못 받지만 같이 싸우는 건 안 막아. 벽 밑 길에 큰 잿돌 구르미가 떴대. 첫 의뢰, 같이 뛰어 볼래?'),
        hero('좋아, 혼자는 심심했는데 같이 가자!'),
      ] },
      { label: '벽 밑 길의 첫 현상금: 단단한 잿돌 구르미 쓰러뜨리기', need: 1, event: 'kill', encounter: 'bounty-hunt', map: 'plateau-foot',
        reward: { xp: 3500, gold: 340 } },
      { label: '종탑 거리 게시판 앞의 이리스에게 돌아가기', need: 1, event: 'talk', npc: 'iris', map: 'graben-street' },
    ],
    rewardXp: 6100, rewardGold: 540,
    offer: [hero('(편지도 다 썼다. 내일 아침엔 다친 기사님 발목도 슬슬 나았을 테니, 성문 광장에 나가 보자.)')],
    reminder: [line2('iris', '이리스', '광장에서 다친 녀석부터 보고 와. 아까부터 괜히 다리를 끌더라.')],
    remindersByStep: {
      iris: [
        { steps: [0, 0], lines: [line2('iris', '이리스', '광장에서 다친 녀석부터 보고 와. 아까부터 괜히 다리를 끌더라.')] },
        { steps: [1, 1], lines: [line2('iris', '이리스', '서기관 청사는 종탑 거리 북서쪽이야. 증표부터 받아 와.')] },
        { steps: [3, 3], lines: [line2('iris', '이리스', '벽 밑 길에 큰 잿돌 구르미가 떴대. 준비되면 같이 내려가자!')] },
      ],
      kairen: [{ steps: [1, 2], lines: [line2('kairen', '카이렌', '서기관 청사는 성문 광장 북쪽, 종탑 거리에 있습니다.')] }],
    },
    done: [
      line2('iris', '이리스', '깔끔하네! 역시 같이 뛰니까 훨씬 빠르다. 상금은 네 몫이야. 나는 게시판에 나머지 의뢰도 열어 둘게.'),
      hero('고마워, 이리스. 덕분에 몸도 풀렸네. …참, 아까 성벽 밖에서 피난민 야영지가 보이던데.'),
      line2('iris', '이리스', '아, 며칠 전 네가 말한 그 늘 맨 뒤에 서는 사람! 성문 밖 동쪽 길 야영지에 그 행렬이 머물고 있어. 지금쯤 또 심사 서류 때문에 골치 아플걸.'),
      hero('정말? 브람 씨랑 다들 무사히 도착했나 보네! 바로 가 봐야겠다.'),
    ],
  },
  {
    // 메인 2. 벽 밖의 명부: 브람·피오·한나·토마 재회 → 오르사 → 빈칸 채우기 퍼즐 → 서기관 접수 → 두 군데의 틈(브람 동행) → 오르사.
    id: 'outer-roster', title: '벽 밖의 명부', giver: 'iris', main: true, requires: 'seventh-token', completeOnTarget: true, turnIn: 'orsa',
    objective: { label: '성벽 밖 야영지의 브람과 재회하기', need: 1, event: 'talk', npc: 'bram', map: 'graben-camp' },
    sections: [
      { title: '다시 만난 행렬', steps: 2 },
      { title: '빈칸 채우기', steps: 2 },
      { title: '두 군데의 틈', steps: 2 },
    ],
    steps: [
      { label: '성벽 밖 야영지의 브람과 재회하기', need: 1, event: 'talk', npc: 'bram', map: 'graben-camp', lines: [
        bramLine('…누군가 했더니 로웬 녀석이군. 눈보라 고개 넘고도 멀쩡히 걸어 다녔냐.'),
        hero('브람 씨! 정말 여기 계셨군요. 성벽 위에서 불빛 보고 혹시나 했어요.'),
        pioLine('형! 진짜 형이다! 나 오는 길에 깎은 막대기로 연습 하루도 안 빼먹었어! 키도 좀 컸지?'),
        hero('진짜네. 어깨가 제법 펴졌는데, 피오?'),
        hannaLine('어머, 시온 씨…. 얼굴이 좀 야위었네요. 하얀 샘에 가셨다던 친구분은 잘 닿으셨어요?'),
        hero('네, 치유원에 잘 모셔 뒀어요. 다행히 기운 차리고 있어요. 다들 고개 넘느라 고생 많으셨죠.'),
        tomaLine('고생이야 말도 마시오. 바퀴가 두 번이나 나갔는데 어찌어찌 여기까지 굴러왔구려. 정작 그라벤 성문 턱이 고개보다 높더군.'),
        hannaLine('이따 모닥불 옆에 죽 데워 둘 테니 꼭 한 그릇 드시고 가세요.'),
        bramLine('…인사는 그쯤 해 두지. 갈림길에서 미룬 네 칼 버릇 얘긴 나중에 하자. 저기 오르사가 아침부터 골치를 앓고 있어. 가서 말 좀 들어 줘라.'),
        hero('알겠어요. 오르사 씨한테 먼저 가 볼게요. 이따 죽 먹으러 다시 올게요, 한나 씨!'),
      ], linesIf: [{ ifDone: 'wooden-sword', lines: [
        bramLine('…누군가 했더니 로웬 녀석이군. 눈보라 고개 넘고도 멀쩡히 걸어 다녔냐.'),
        hero('브람 씨! 정말 여기 계셨군요. 성벽 위에서 불빛 보고 혹시나 했어요.'),
        pioLine('형! 진짜 형이다! 나 목검 연습 하루도 안 빼먹었어! 키도 좀 컸지?'),
        hero('진짜네. 목검도 손에 딱 붙어 보이는데, 피오?'),
        hannaLine('어머, 시온 씨…. 얼굴이 좀 야위었네요. 하얀 샘에 가셨다던 친구분은 잘 닿으셨어요?'),
        hero('네, 치유원에 잘 모셔 뒀어요. 다행히 기운 차리고 있어요. 다들 고개 넘느라 고생 많으셨죠.'),
        tomaLine('고생이야 말도 마시오. 바퀴가 두 번이나 나갔는데 어찌어찌 여기까지 굴러왔구려. 정작 그라벤 성문 턱이 고개보다 높더군.'),
        hannaLine('이따 모닥불 옆에 죽 데워 둘 테니 꼭 한 그릇 드시고 가세요.'),
        bramLine('…인사는 그쯤 해 두지. 갈림길에서 미룬 네 칼 버릇 얘긴 나중에 하자. 저기 오르사가 아침부터 골치를 앓고 있어. 가서 말 좀 들어 줘라.'),
        hero('알겠어요. 오르사 씨한테 먼저 가 볼게요. 이따 죽 먹으러 다시 올게요, 한나 씨!'),
      ] }] },
      { label: '오르사에게 심사 서류 사정 듣기', need: 1, event: 'talk', npc: 'orsa', map: 'graben-camp', lines: [
        { ...orsaLine('오, 시온 젊은이! 정말 오랜만이구려. 눈보라 고개 이후로 무사히 지냈나 보군.'), illustration: 'graben-roster' },
        hero('네, 어르신도 건강해 보이셔서 다행이에요. 그런데 서류 일로 골치가 아프시다고 들었어요.'),
        orsaLine('맞소. 그라벤 입성 심사 서류가 벌써 두 번이나 반려됐소. 내 명부에는 이름이랑 고향 정도만 적혀 있는데, 서기관은 할 줄 아는 일까지 다 채워야 받는다는구려.'),
        { ...orsaLine('사람들이 수레랑 방책 손보러 흩어진 사이에, 미리 받아 적은 메모 네 장이 바람에 뒤섞여 버렸소. 같이 짝을 맞춰 주겠소?'), illustration: 'graben-notes' },
        hero('물론이죠. 탁자 위의 메모부터 확인하고 사람들한테 물어볼게요.'),
      ] },
      { label: '오르사의 뒤섞인 심사 메모 채우기', need: 1, event: 'inspect', spot: 'roster-blanks', map: 'graben-camp',
        reward: { xp: 2900, gold: 280 } },
      { label: '종탑 거리의 서기관에게 심사 서류 접수하기', need: 1, event: 'talk', npc: 'graben-clerk', map: 'graben-street', lines: [
        { ...hero('성벽 밖 피난민 행렬의 심사 서류예요. 빈칸 없이 다 채워 왔어요.'), illustration: 'graben-roster' },
        line2('graben-clerk', '서기관', '…확실히 빈칸이 없군요. 접수하겠습니다.'),
        hero('그럼 언제쯤 안으로 들어올 수 있나요?'),
        line2('graben-clerk', '서기관', '접수와 허가는 별개입니다. 성 안 사정이 여의치 않아 당분간은 성벽 밖에서 기다리셔야 합니다.'),
        hero('(…그래도 반려되지는 않았어. 오르사 씨께 알리러 가자.)'),
      ] },
      { label: '성벽 밖 야영지의 두 군데 틈 지키기', need: 1, event: 'kill', encounter: 'two-gaps', map: 'graben-camp',
        reward: { xp: 4500, gold: 440 } },
      { label: '오르사에게 서류 접수 소식 전하기', need: 1, event: 'talk', npc: 'orsa', map: 'graben-camp' },
    ],
    rewardXp: 6400, rewardGold: 580,
    offer: [hero('(성문 밖 동쪽 길로 나가면 피난민 야영지가 있댔지. 브람 씨랑 다들 잘 계신지 가 보자.)')],
    reminder: [line2('iris', '이리스', '성문 밖 동쪽 길로 나가면 야영지야. 브람 씨랑 사람들부터 만나 보고 와.')],
    remindersByStep: {
      orsa: [
        { steps: [2, 2], lines: [orsaLine('탁자 위 메모 네 장이오. 야영지 사람들과 얘기해 보면 금방 알 수 있을 게요.')] },
        { steps: [3, 3], lines: [orsaLine('종탑 거리의 서기관에게 서류를 전해 주시오. 이번엔 돌려받지 않을 게요.')] },
        { steps: [4, 4], lines: [orsaLine('방책 틈으로 마물이 몰려오오! 브람과 함께 막아 주시오!')] },
      ],
      bram: [
        { steps: [1, 3], lines: [bramLine('오르사 일부터 거들어 줘라. 서류가 통과돼야 애들이 지붕 밑에서 자지.')] },
        { steps: [5, 5], lines: [bramLine('잘 막았다. 기사단이 오기 전에 정리됐군. 오르사한테 서류 얘기나 전해 줘라.')] },
      ],
    },
    done: [
      orsaLine('접수됐다니… 그것만으로도 한시름 놓았소. 허가가 날 때까지 여기서 버틸 수 있소. 정말 고맙구려, 젊은이.'),
      hero('별말씀을요. 다친 분은 안 계시죠?'),
      bramLine('네가 동쪽 틈을 잘 막아 준 덕에 아무도 안 다쳤다. …해가 기우는군. 성 안에는 통금 종이 있다더라. 늦기 전에 들어가 쉬어라.'),
      hero('알겠어요. 두 분도 밤바람 차니까 불 곁에 계세요. 내일 또 들를게요.'),
    ],
  },
  {
    // 메인 3. 종이 열 번 울리면: 해 질 녘 이리스 → 통금 밤 달라진 다섯 곳 → 성벽 위 쪽문 목격 → 종탑 위 이리스 → 아침 카이렌(토벌 명령서).
    id: 'ten-bells', title: '종이 열 번 울리면', giver: 'orsa', main: true, requires: 'outer-roster', completeOnTarget: true, turnIn: 'kairen',
    objective: { label: '해 질 녘 종탑 거리의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'graben-street' },
    sections: [
      { title: '열 번의 통금 종', steps: 2 },
      { title: '쪽문 아래의 그림자', steps: 2 },
      { title: '늦게 온 명령서', steps: 1 },
    ],
    steps: [
      { label: '해 질 녘 종탑 거리의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'graben-street', lines: [
        line2('iris', '이리스', '마침 딱 맞춰 왔네. 곧 종이 열 번 울릴 거야. 열 번이 끝나면 가게도 집도 다 문을 닫아.'),
        hero('그 뒤엔 아무도 못 돌아다녀?'),
        line2('iris', '이리스', '순찰 조만. 제7조 손님도 순찰 조랑 같이면 괜찮아. 오늘 밤은 나랑 같이 한 바퀴 돌자.'),
        narrate('그라벤 종탑', '댕, 댕, 댕…. 묵직한 종소리가 열 번 울리고, 거리의 창문 불빛이 하나둘 꺼진다.'),
        line2('iris', '이리스', '자, 이제 순찰 시작이야. 낮에 내가 짚어 준 곳들 기억나지? 평소랑 다르게 이상한 데가 다섯 군데쯤 있는지 같이 살펴보자.'),
        hero('응, 낮에 본 거 떠올리면서 천천히 둘러볼게.'),
      ] },
      { label: '통금 밤 종탑 거리에서 낮과 달라진 다섯 곳 찾기', need: 1, event: 'inspect', spot: 'curfew-diff', map: 'graben-street' },
      { label: '성벽 위 전망에서 쪽문 안쪽 살펴보기', need: 1, event: 'inspect', spot: 'wall-overlook', map: 'graben-street',
        reward: { xp: 3200, gold: 320 } },
      { label: '그라벤 종탑 위에서 이리스와 이야기하기', need: 1, event: 'inspect', spot: 'bell-tower', map: 'graben-street' },
      { label: '아침, 성문 광장의 카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'graben' },
    ],
    rewardXp: 6700, rewardGold: 600,
    offer: [hero('(곧 통금 종이 울릴 시간이야. 종탑 거리의 이리스한테 가 보자.)')],
    reminder: [orsaLine('해가 기울었소. 통금 종 울리기 전에 성 안 종탑 거리로 들어가 보시오.')],
    remindersByStep: {
      iris: [
        { steps: [1, 1], lines: [line2('iris', '이리스', '첫날 낮에 내가 짚어 준 데 기억나? 이상한 데가 다섯 군데는 있어. 멀쩡한 데도 많으니까 잘 비교해 봐.')] },
        { steps: [2, 2], lines: [line2('iris', '이리스', '북동쪽 성벽 위 전망으로 올라가 보자. 쪽문 안쪽이 내려다보여.')] },
        { steps: [3, 3], lines: [line2('iris', '이리스', '종탑으로 올라오면 성 안팎이 다 보여. 잠깐 바람 좀 쐬자.')] },
      ],
    },
    done: [
      hero('단장님, 어젯밤 통금 중에 브람 씨가 기사단 부관님과 만나는 걸 봤어요. 무슨 일인가요?'),
      line2('kairen', '카이렌', '…그분이 직접 꺼내지 않으신 이야기를 제가 옮길 수는 없습니다. 다만 성벽의 법을 어긴 일은 아닙니다.'),
      hero('…그렇군요. 브람 씨가 말할 때가 되면 직접 들을게요.'),
      { ...line2('kairen', '카이렌', '그보다, 늦었던 토벌 명령서가 오늘 아침에야 내려왔습니다. 행선지는 북동쪽 바위 협곡입니다.'), illustration: 'graben-sealed-order' },
      line2('iris', '이리스', '바위 협곡이면… 고원이랑 맞붙은 데잖아!'),
      hero('고원이랑 맞붙은 곳이면, 시아 흔적도 있을지 모르겠네요.'),
      line2('kairen', '카이렌', '제7조 손님이시니 동행은 자유입니다. 준비가 끝나면 바위 협곡으로 출발합니다.'),
      hero('저도 같이 갈게요. 채비만 마치고 바로 오겠습니다.'),
      narrate('기사단 숙소', '짐을 싸다 말고 책상에 종이를 한 장 편다. 가는 곳마다 한 장씩. 약속이다.'),
      narrate('시온의 편지', '리네아에게. / 증표가 나와서 이제 내 발로 성문을 드나들어. 첫날 들것에 실려 온 기사님은 다 나았어. 안 나은 척하다가 들켰지만.'),
      narrate('시온의 편지', '고개에서 만난 행렬이 성벽 밖에 와 있었어. 피오는 키가 컸대. 본인 말로는.'),
      narrate('시온의 편지', '이제 바위 협곡에 가. 고원이랑 맞붙은 데래. 뭐라도 찾으면 제일 먼저 쓸게.'),
      narrate('시온의 편지', '여기는 종이 열 번 울리면 다들 문을 닫아. 너도 그때쯤 자. 시온.'),
    ],
  },
  {
    // 서브 1. 아홉 번째 양말 (닫히지 않음): 숙소 규칙판 제3조(자기 이름 적기) → 아홉 번째 줄의 카이렌 → 누명 해소.
    id: 'ninth-sock', title: '아홉 번째 양말', giver: 'graben-knight-b', requires: 'seventh-token', completeOnTarget: true, turnIn: 'graben-knight-b',
    objective: { label: '기사단 숙소의 규칙판 살펴보기', need: 1, event: 'inspect', spot: 'barracks-ninth-rule', map: 'in-graben-barracks' },
    steps: [
      { label: '기사단 숙소의 규칙판 살펴보기', need: 1, event: 'inspect', spot: 'barracks-ninth-rule', map: 'in-graben-barracks' },
      { label: '성문 광장의 카이렌에게 여쭤보기', need: 1, event: 'talk', npc: 'kairen', map: 'graben', lines: [
        hero('단장님, 숙소 규칙판 아홉 번째 줄에 단장님 성함이 적혀 있던데요.'),
        line2('kairen', '카이렌', '…제가 적었습니다. 그저께 밤 순찰이 늦어 숙소 빈 침상에서 잠깐 눈을 붙였습니다.'),
        line2('kairen', '카이렌', '새벽에 불을 켜지 않고 신다 보니 남의 양말을 잘못 신었습니다. 제3조에 따라 제 이름을 적었습니다.'),
        hero('다른 기사님들이 여덟 번 적힌 분 탓으로 알고 계시던데요.'),
        line2('kairen', '카이렌', '규칙판 끝까지 안 읽어 본 탓이군요. 양말은 빨아 두었으니 임자더러 찾아가라고 전해 주십시오.'),
      ] },
      { label: '지친 기사에게 누명이 풀렸다고 전하기', need: 1, event: 'talk', npc: 'graben-knight-b', map: 'graben' },
    ],
    rewardXp: 2900, rewardGold: 340, rewardItems: [{ id: 'knights-spare-socks', count: 1 }],
    offer: [
      line2('graben-knight-weary', '지친 기사', '시온 씨, 잠깐만요! 숙소에서 또 양말이 사라졌는데, 다들 저만 쳐다봐요.'),
      line2('graben-knight-weary', '지친 기사', '숙소 규칙판에 제 이름이 여덟 번 적힌 건 맞아요. 근데 아홉 번째는 정말 제가 아니라니까요!'),
      hero('규칙판에 뭐라고 적혀 있는지 제가 가서 확인해 볼게요.'),
    ],
    reminder: [line2('graben-knight-weary', '지친 기사', '기사단 숙소 벽에 걸린 규칙판이에요. 끝까지 한 번 봐 주세요!')],
    remindersByStep: {
      'graben-knight-b': [
        { steps: [0, 0], lines: [line2('graben-knight-weary', '지친 기사', '기사단 숙소 벽에 걸린 규칙판이에요. 끝까지 한 번 봐 주세요!')] },
        { steps: [1, 1], lines: [line2('graben-knight-weary', '지친 기사', '어, 아홉 번째 줄에 단장님 이름이요?! 진짜예요? 직접 여쭤봐 주세요!')] },
      ],
    },
    done: [
      line2('graben-knight-weary', '지친 기사', '단장님이 직접 적으신 거였다니! …제3조는 정말 무서운 법이네요.'),
      line2('graben-knight-weary', '지친 기사', '누명 벗겨 주셔서 고마워요. 이건 제 여분 양말이에요. 고원 바람이 차니까 꼭 신으세요.'),
      hero('고맙습니다, 잘 신을게요. 앞으론 신발장 잘 챙기시고요!'),
    ],
  },
  {
    // 서브 2. 피오와의 겨루기 (닫히지 않음): 4장 「목검 하나」 완료 여부에 따라 분기. 막기·패링 전용 기믹전.
    id: 'pio-spar', title: '피오와의 겨루기', giver: 'pio', requires: 'outer-roster', completeOnTarget: true, turnIn: 'pio',
    objective: { label: '피오의 목검 세 차례 받아내기', need: 1, event: 'kill', encounter: 'pio-spar', map: 'graben-camp' },
    steps: [
      { label: '피오의 목검 세 차례 받아내기', need: 1, event: 'kill', encounter: 'pio-spar', map: 'graben-camp' },
      { label: '숨을 고르는 피오와 이야기하기', need: 1, event: 'talk', npc: 'pio', map: 'graben-camp' },
    ],
    rewardXp: 3200, rewardGold: 360, rewardGear: ['pio-wood-charm'],
    offer: [
      pioLine('형! 갈림길에서 한 약속 기억나지? 다음에 만나면 나랑 겨뤄 본다고 했잖아!'),
      pioLine('오는 길에 주워 깎은 나무 막대기로 매일 연습했어! 딱 세 번만 받아 줘!'),
      hero('좋아. 대신 나는 막기만 할게. 다치지 말고 힘껏 쳐 봐.'),
    ],
    offerIf: [{ ifDone: 'wooden-sword', lines: [
      pioLine('형! 갈림길에서 한 약속 기억나지? 다음에 만나면 나랑 겨뤄 본다고 했잖아!'),
      pioLine('브람 아저씨가 깎아 준 목검으로 매일 연습했어! 딱 세 번만 받아 줘!'),
      hero('좋아. 대신 나는 막기만 할게. 다치지 말고 힘껏 쳐 봐.'),
    ] }],
    reminder: [pioLine('여기 공터에서 막기만 해 주면 돼! 나 준비 다 됐어!')],
    done: [
      pioLine('후아… 형 하나도 안 밀리네! 팔이 얼얼해!'),
      bramLine('자세는 제법 잡혔다. 팔이 아니라 발에서 밀어야 안 튕겨 나간다.'),
      pioLine('이거 받아, 형! 내가 깎은 작은 목검 부적이야. 다음엔 진짜로 한 번 밀어낼 거야!'),
      hero('고마워, 피오. 소중히 차고 다닐게. 다음엔 진짜 긴장해야겠는데?'),
    ],
  },
  // ---------------------------------------------------------------- 13장 (docs/story-part3.md 제13장, story/chapterThirteen.ts)
  {
    // 메인 1. 돌 속의 두드림: 광장의 카이렌(사흘 어긋난 명령서, 신고) → 금 간 벽 → 세 군데에서 두드리기 → 틈 너머의 다섯 → 언덕이 움직인다 → 카이렌.
    id: 'knock-in-stone', title: '돌 속의 두드림', giver: 'kairen', main: true, requires: 'ten-bells', completeOnTarget: true, turnIn: 'kairen',
    objective: { label: '성문 광장의 카이렌에게 준비됐다고 말하기', need: 1, event: 'talk', npc: 'kairen', map: 'graben' },
    sections: [
      { title: '사흘 늦은 종이', steps: 2 },
      { title: '여기 있다', steps: 2 },
      { title: '숨 쉬는 언덕', steps: 2 },
    ],
    steps: [
      { label: '성문 광장의 카이렌에게 준비됐다고 말하기', need: 1, event: 'talk', npc: 'kairen', map: 'graben',
        lines: departureLines(), linesIf: [{ ifDone: 'grandma-reply', lines: departureLines(line2('graben-mason', '석공', '아, 어머니 답장 가져다주신 분!')) }] },
      { label: '석공이 가리킨 금 간 벽 살펴보기', need: 1, event: 'inspect', spot: 'gorge-cracked-wall', map: 'stone-gorge' },
      { label: '돌 더미를 세 군데에서 두드려 갇힌 사람들 찾기', need: 1, event: 'inspect', spot: 'knock-field', map: 'stone-gorge',
        reward: { xp: 3500, gold: 340 } },
      { label: '물 고인 틈에 대고 안부 묻기', need: 1, event: 'inspect', spot: 'narrow-gap', map: 'stone-gorge' },
      { label: '빈터에서 일어나는 돌 언덕을 막아서기', need: 1, event: 'kill', encounter: 'hill-stirs', map: 'stone-gorge' },
      { label: '금 간 벽 앞의 카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'stone-gorge' },
    ],
    rewardXp: 6700, rewardGold: 600,
    offer: [hero('(바위 협곡이라. 짐을 챙겨서 단장님께 가 보자.)')],
    reminder: [line2('kairen', '카이렌', '준비가 되시면 말씀하십시오. 바로 출발합니다.')],
    remindersByStep: {
      kairen: [
        { steps: [1, 1], lines: [line2('kairen', '카이렌', '석공 분이 가리킨 벽부터 살펴봐 주십시오.')] },
        { steps: [2, 2], lines: [line2('kairen', '카이렌', '갇힌 분들이 어디 계신지부터 찾아야 합니다. 저는 조용히 있겠습니다.')] },
        { steps: [3, 3], lines: [line2('kairen', '카이렌', '틈에 대고 말을 걸어 보십시오. 몇 분이신지 알아야 합니다.')] },
        { steps: [4, 4], lines: [line2('kairen', '카이렌', '빈터의 언덕이 움직입니다. 쓰러뜨리지 않아도 됩니다. 이쪽으로 오지 못하게만 막아 주십시오.')] },
      ],
    },
    done: [
      line2('iris', '이리스', '후우… 다행이다. 쫓아오진 않고 다시 웅크렸어. 다친 데 없어, 시온?'),
      hero('응, 괜찮아. 근데 저놈이랑 여기서 싸우면 갱도 안이 위험하겠어. 사람들부터 꺼내야지.'),
      line2('kairen', '카이렌', '같은 생각입니다. 우선 갇힌 분들을 밖으로 모시는 데 집중하겠습니다.'),
    ],
  },
  {
    // 메인 2. 받침돌 하나: 석공(받침돌) → 결 읽기, 통돌에 튕김 → 카이렌 → 야영지의 토마(버팀목)와 브람(파쇄 일격) → 금 간 벽 → 석공.
    id: 'keystone', title: '받침돌 하나', giver: 'graben-mason', main: true, requires: 'knock-in-stone', completeOnTarget: true, turnIn: 'graben-mason',
    objective: { label: '석공에게 돌 더미 치우는 법 묻기', need: 1, event: 'talk', npc: 'graben-mason', map: 'stone-gorge' },
    sections: [
      { title: '한 번에요', steps: 3 },
      { title: '길 내기', steps: 2 },
      { title: '금 간 벽', steps: 2 },
    ],
    steps: [
      { label: '석공에게 돌 더미 치우는 법 묻기', need: 1, event: 'talk', npc: 'graben-mason', map: 'stone-gorge', lines: [
        hero('지렛대로 들어내면 안 돼요?'),
        line2('graben-mason', '석공', '더미를 들면 천장이 먼저 내려앉아요. 정으로 쪼면 울려서 또 내려앉고.'),
        line2('graben-mason', '석공', '더미를 다 물고 있는 돌이 하나씩 있어요. 받침돌이요. 그것만 한 번에 깨면 더미가 앞으로 쏟아져요.'),
        line2('iris', '이리스', '한 번에 안 깨지면?'),
        line2('graben-mason', '석공', '…그러니까 한 번에요. 떠 놓은 돌로 연습부터 해 봐요.'),
      ] },
      { label: '물을 부어 결을 읽고, 떠 놓은 돌 셋과 통돌 치기', need: 1, event: 'inspect', spot: 'grain-stones', map: 'stone-gorge' },
      { label: '카이렌에게 통돌 이야기를 전하기', need: 1, event: 'talk', npc: 'kairen', map: 'stone-gorge', lines: [
        hero('단장님, 결이 어디 있는지는 알겠는데… 속까지 통째로 단단한 돌에는 제 칼이 튕겨 나와요.'),
        line2('kairen', '카이렌', '석공 분이 말씀하신 대로 힘이 돌 속까지 닿아야 하는 모양이군요. 마침 사람들이 나올 길에 세울 버팀목도 필요합니다.'),
        line2('kairen', '카이렌', '가장 가까운 곳은 성벽 밖 야영지입니다. 목재를 구할 수 있을지 알아보셔야겠습니다.'),
        hero('아… 마침 돌 깨는 법도 물어볼 분이 야영지에 계세요. 다녀올게요!'),
        line2('kairen', '카이렌', '이쪽은 저희가 지키고 있겠습니다. 서두르되 길 조심하십시오.'),
      ] },
      { label: '성벽 밖 야영지의 토마에게 버팀목 부탁하기', need: 1, event: 'talk', npc: 'toma', map: 'graben-camp', lines: [
        hero('토마 씨, 죄송하지만 급히 부탁이 있어요. 바위 협곡 갱도에 석공 다섯 분이 갇히셨는데, 버팀목으로 쓸 통나무가 있을까요?'),
        line2('toma', '토마', '이런, 사흘이나 갇혀 계셨다고? 마침 수레 축 고치려던 굵은 통나무가 몇 개 있소. 모조리 가져가시오!'),
        hero('수레 고치실 나무인데 괜찮으세요?'),
        line2('toma', '토마', '사람 목숨이 급하지, 수레는 하루 이틀 더 서 있어도 안 죽소. 내가 지금 당장 싣겠소!'),
        hero('정말 고맙습니다, 토마 씨!'),
      ] },
      { label: '브람에게 돌 깨는 법 묻기', need: 1, event: 'talk', npc: 'bram', map: 'graben-camp', rewardSkill: 'shatter', lines: [
        bramLine('돌 깨러 왔다며.'),
        hero('고개에서 받침돌 깼을 때처럼 했는데, 이번엔 튕겨요.'),
        bramLine('그때 그 돌은 더미에 눌려 반은 갈라져 있었다. 이번 건 속이 통째야.'),
        bramLine('쳐 봐라.'),
        narrate('성벽 밖 야영지', '방책 곁의 차돌을 쳤다. 칼이 튕긴다.'),
        bramLine('봤다. 닿기 전에 힘을 빼는군. 튕길까 봐.'),
        hero('…….'),
        bramLine('멈춰 서라. 발 붙이고, 숨 참고, 모아. 칼이 무거워질 때까지.'),
        bramLine('그리고 한 번이다. 두 번 칠 생각이면 치지 마라.'),
        narrate('성벽 밖 야영지', '차돌이 소리 없이 둘로 갈라진다.'),
        pioLine('우와아! 형, 그거 이름 뭐야?'),
        bramLine('없다. 용병들은 그냥 길 내기라고 했다.'),
        pioLine('그럼 내가 지을래. 파쇄 일격!'),
        hero('파쇄는 어디서 배웠어?'),
        pioLine('토마 아저씨가 돌 깰 때 그랬어. "에잇, 파쇄다!"'),
        line2('toma', '토마', '…큼. 버팀목이나 싣겠소.'),
        bramLine('모으는 동안은 못 피한다. 아무 때나 쓰지 마라.'),
        hero('같이 가 주시면 안 돼요?'),
        bramLine('나까지 가면 여기 틈이 둘 다 빈다. 가라.'),
      ] },
      { label: '파쇄 일격으로 옛 갱도의 금 간 벽 깨기', need: 1, event: 'inspect', spot: 'mine-wall', map: 'stone-gorge' },
      { label: '석공과 이야기하기', need: 1, event: 'talk', npc: 'graben-mason', map: 'stone-gorge' },
    ],
    rewardXp: 6700, rewardGold: 600,
    offer: [hero('(석공한테 저 더미를 어떻게 치우면 되는지 물어보자.)')],
    reminder: [line2('graben-mason', '석공', '받침돌만 한 번에 깨면 돼요. 한 번에요.')],
    remindersByStep: {
      'graben-mason': [
        { steps: [1, 1], lines: [line2('graben-mason', '석공', '물을 붓고, 제일 먼저 마르는 줄을 봐요. 그 줄 끝에 서서 치면 돼요.')] },
        { steps: [2, 4], lines: [line2('graben-mason', '석공', '버팀목 자리는 제가 재 놓을게요. 얼른 다녀오세요.')] },
        { steps: [5, 5], lines: [line2('graben-mason', '석공', '벽 두께는 제가 재 봤어요. 어른 팔 하나예요. 멈춰 서서 힘을 모아 치세요.')] },
      ],
      toma: [{ steps: [4, 4], lines: [line2('toma', '토마', '통나무는 싣는 중이오. 브람 영감이 아까부터 이쪽을 보던데.')] }],
      bram: [{ steps: [3, 3], lines: [bramLine('토마한테 먼저 가 봐라. 통나무부터 실어야 하니.')] }],
    },
    done: [
      line2('iris', '이리스', '이 길이면 저 언덕 안 깨우고 들어갈 수 있겠는데?'),
      line2('kairen', '카이렌', '그렇습니다. 잘하셨습니다.'),
      hero('다행이네요. 안쪽 분들부터 빨리 꺼내 드려요.'),
      line2('graben-mason', '석공', '안에서 무너진 갱도랑 이어져요. 버팀목 들고 따라갈게요.'),
    ],
  },
  {
    // 메인 3. 돌을 껴입는 자: 옛 갱도의 카이렌 → 천장이 버티는 동안 → 늙은 석공 → 보스 → 발톱 자국 → 해 질 녘 카이렌 → 이튿날 문지기(14장 예고).
    id: 'stone-wearer', title: '돌을 껴입는 자', giver: 'kairen', main: true, requires: 'keystone', completeOnTarget: true, turnIn: 'graben-gatekeeper',
    objective: { label: '옛 갱도의 카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'old-mine' },
    sections: [
      { title: '백을 세겠습니다', steps: 3 },
      { title: '산을 뜯어 입은 것', steps: 2 },
      { title: '백하나', steps: 2 },
    ],
    steps: [
      { label: '옛 갱도의 카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'old-mine', lines: [
        line2('graben-mason', '석공', '받침돌이 셋이에요. 하나 깰 때마다 천장이 비어요. 버팀목 세울 동안 받칠 게 없는데….'),
        line2('kairen', '카이렌', '그동안은 제가 받치겠습니다.'),
        line2('graben-mason', '석공', '천장을요? 뭘로요?'),
        line2('kairen', '카이렌', '백을 세겠습니다. 백 안에 모두 나오셔야 합니다.'),
        narrate('옛 갱도', '카이렌이 한 손을 든다. 떨어지던 돌가루가 허공에 멈춘다.'),
        hero('…….'),
        line2('iris', '이리스', '놀라는 건 나중에! 하나, 둘, 셋!'),
      ] },
      { label: '카이렌이 백을 세는 동안 받침돌 셋 깨기', need: 1, event: 'kill', encounter: 'ceiling-hold', map: 'old-mine',
        reward: { xp: 4800, gold: 460 } },
      { label: '밖으로 나온 늙은 석공과 이야기하기', need: 1, event: 'talk', npc: 'old-mason', map: 'stone-gorge', lines: [
        quarryLine('늙은 석공', '허어… 해가 이렇게 밝았나. 사흘 만이구먼. 다들 다친 데는 더 없지?'),
        line2('graben-mason', '석공', '형님! 다행이에요! 저 사흘 전에 바로 신고했는데, 명령서 종이 뒤에 붙어 버려서….'),
        quarryLine('늙은 석공', '됐다, 인마. 어차피 네가 두드리는 소린 줄 알았다. 박자가 늘 급하더라니.'),
        hero('다섯 분 다 무사히 나오셔서 정말 다행이에요. …그런데 어르신, 갱도는 왜 갑자기 무너진 거예요?'),
        quarryLine('늙은 석공', '저 빈터의 놈이 갱도 기둥돌을 뽑아 갔소. 등에 대니까 얼음이 확 돋더니 옷 입듯이 딱 붙더군.'),
        hero('옷처럼 붙였다면… 두들겨서 벗길 수도 있겠네요.'),
        narrate('바위 협곡', '그 순간 빈터의 돌 언덕이 몸을 일으킨다. 돌이 돌을 긁는 소리가 협곡을 울린다.'),
        line2('kairen', '카이렌', '저는 오늘 몫을 다 썼습니다. 떨어지는 돌은 저희가 막겠습니다. 시온 님, 뒤는 맡기시고 앞만 보십시오.'),
      ] },
      { label: '돌을 껴입는 자', need: 1, event: 'kill', encounter: 'stone-clad', map: 'stone-gorge' },
      { label: '쓰러진 짐승 살펴보기', need: 1, event: 'inspect', spot: 'claw-marks', map: 'stone-gorge' },
      { label: '협곡 어귀의 카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'stone-gorge', lines: [
        hero('단장님, 팔은 괜찮으세요? 아까 갱도에서… 손도 안 대고 천장을 받치셨잖아요.'),
        line2('kairen', '카이렌', '괜찮습니다. …결국 보셨군요.'),
        hero('눈앞에서 돌가루가 허공에 멈췄는데 못 볼 수가 없죠. 저, 아까 그 힘은….'),
        line2('kairen', '카이렌', '숨길 생각은 없었습니다. 저는 계승자입니다. 질서의 신, 세르딘의 힘을 물려받았습니다.'),
        hero('(계승자…. 브람 씨 얘기는, 내가 먼저 꺼낼 일이 아니지.)'),
        hero('그라벤 사람들은 다 알아요? 이리스도요?'),
        line2('kairen', '카이렌', '모릅니다. 알면 기댈 것이고, 기대기 시작하면 성벽의 법이 헐거워집니다. 그래서 밝히지 않았습니다.'),
        hero('…그럼 처음부터 그 힘으로 돌을 다 치우지 않으신 것도, 그래서예요?'),
        line2('kairen', '카이렌', '백을 셀 만큼만 씁니다. 제가 스스로 정한 선입니다. 그 선을 넘으면 제가 저를 믿지 못하게 됩니다.'),
        hero('…아까 아흔 넘겼을 때, 못 나왔으면 어쩌려고 하셨어요?'),
        narrate('바위 협곡', '카이렌이 잠시 시선을 떨구고 말을 고른다.'),
        line2('kairen', '카이렌', '백하나를 세어 본 적은 없습니다. 솔직히 말씀드리면, 오늘은 셀 뻔했습니다. 시온 님이 받침돌을 깨 주셔서 다행이었습니다.'),
        hero('단장님이 버텨 주신 덕분이에요. 저 혼자였으면 절대 못 했어요.'),
        line2('iris', '이리스', '단장님! 시온! 석공 아저씨들이 큰 솥에 국 끓였대요. 안 오면 식는다고 난리예요!'),
        line2('kairen', '카이렌', '…그렇군요. 다섯 분 다 무사하시니 거절할 까닭이 없겠습니다.'),
        line2('iris', '이리스', '와, 단장님이 밥 먹으러 가신대! 가자, 시온. 오늘 국은 안 짤 거야!'),
        line2('kairen', '카이렌', '먼저 가 계십시오. 저도 곧 따라가겠습니다.'),
        narrate('석공들의 솥 곁', '빈 국그릇을 내려놓고 무릎 위에 종이를 한 장 편다.'),
        narrate('시온의 편지', '리네아에게. / 돌에 갇힌 석공 아저씨 다섯이 다 나왔어. 나도 돌을 깼어. 그 칼 이름은 피오가 지었는데, 웃을까 봐 안 적을래.'),
        narrate('시온의 편지', '검은 짐승들이 지나간 자국을 또 봤어. 한 달쯤 된 거래. 아직은 내가 늦어.'),
        narrate('시온의 편지', '그래도 점점 가까워지는 것 같아. 오늘 국은 안 짰어. 시온.'),
      ] },
      { label: '그라벤 성문의 문지기와 이야기하기', need: 1, event: 'talk', npc: 'graben-gatekeeper', map: 'graben' },
    ],
    rewardXp: 7700, rewardGold: 680, rewardItems: [{ id: 'knocking-stone', count: 1 }],
    offer: [hero('(안쪽 더미는 받침돌 셋. 단장님이랑 순서를 맞춰야겠다.)')],
    reminder: [line2('kairen', '카이렌', '준비가 되시면 말씀하십시오. 세기 시작하면 멈추지 않습니다.')],
    remindersByStep: {
      kairen: [
        { steps: [2, 2], lines: [line2('kairen', '카이렌', '어르신께서 저 짐승이 돌을 집어 가는 것을 보셨습니다. 먼저 들어 보십시오.')] },
        { steps: [3, 3], lines: [line2('kairen', '카이렌', '떨어지는 돌은 저희가 막겠습니다. 뒤는 보지 마십시오.')] },
        { steps: [4, 4], lines: [line2('kairen', '카이렌', '이제 움직이지 않습니다. 돌이 벗겨진 자리를 살펴봐 주십시오.')] },
      ],
      'graben-gatekeeper': [{ steps: [0, 5], lines: [line2('graben-gatekeeper', '문지기', '단장님은 바위 협곡에 나가 계십니다. 명령서는 제가 맡아 두었습니다. 날짜도 적어 두었습니다.')] }],
    },
    done: [
      line2('graben-gatekeeper', '문지기', '손님을 찾는 분이 성문에 와 계십니다. 맞는 조항을 찾다가 벽에 기대 주무십니다.'),
      hero('어떻게 생긴 분인데요?'),
    ],
  },
  {
    // 서브. 돌탑 내기 (닫히지 않음): 석공들의 채석장에서 돌 일곱 개를 쌓는다. 규칙은 story/stoneTower.ts.
    id: 'stone-tower', title: '돌탑 내기', giver: 'old-mason', requires: 'stone-wearer', completeOnTarget: true, turnIn: 'old-mason',
    objective: { label: '바위 협곡에서 돌 일곱 개 쌓기', need: 1, event: 'inspect', spot: 'stone-tower', map: 'stone-gorge' },
    steps: [
      { label: '바위 협곡에서 돌 일곱 개 쌓기', need: 1, event: 'inspect', spot: 'stone-tower', map: 'stone-gorge' },
      { label: '늙은 석공과 이야기하기', need: 1, event: 'talk', npc: 'old-mason', map: 'stone-gorge' },
    ],
    rewardXp: 3200, rewardGold: 380, rewardGear: ['mason-plumb'],
    offer: [
      quarryLine('늙은 석공', '구해 준 값은 돌로 갚는 게 우리 법이오. 일곱 개 쌓으면 이거 주겠소.'),
      hero('못 쌓으면요?'),
      quarryLine('늙은 석공', '쌓을 때까지 밥을 먹이지.'),
    ],
    reminder: [quarryLine('늙은 석공', '돌은 저기 일곱 개요. 넓적한 면부터 보시오.')],
    done: [
      quarryLine('늙은 석공', '섰네. …자, 이건 내 다림추요. 똑바로 서 있는지 모르겠을 때 보시오.'),
      hero('돌이요?'),
      quarryLine('늙은 석공', '돌도.'),
    ],
  },
  // ---------------------------------------------------------------- 14장 (docs/story-part3.md 제14장, story/chapterFourteen.ts)
  {
    // 메인 1. 벽에 기댄 손님: 성문 밖의 라젠 → 같은 이름을 아는 두 사람(story/twoVouchers.ts) → 서신의 첫 줄과 배달 값 → 이리스의 편지 → 신청한 적 없는 휴가.
    id: 'leaning-guest', title: '벽에 기댄 손님', giver: 'graben-gatekeeper', main: true, requires: 'stone-wearer', completeOnTarget: true, turnIn: 'kairen',
    objective: { label: '성문 밖 벽에 기댄 손님과 이야기하기', need: 1, event: 'talk', npc: 'razen', map: 'graben' },
    sections: [
      { title: '이름이 셋인 손님', steps: 2 },
      { title: '배달 값', steps: 3 },
    ],
    steps: [
      { label: '성문 밖 벽에 기댄 손님과 이야기하기', need: 1, event: 'talk', npc: 'razen', map: 'graben', lines: [
        hero('…여기서 주무신 거예요?'),
        razenLine('들어가려고. 어제부터 벽이랑 얘기 중인데, 벽이 말이 많더라.'),
        razenLine('나한테 맞는 건 딱 하나, 제3조야. "그라벤 사람 둘이 보증하는 이는 들인다."'),
        line2('graben-gatekeeper', '문지기', '두 분이 같은 이름을 대셔야 합니다. 어제 세 분을 모셔 왔는데 이름이 셋이었습니다.'),
        hero('…이름이 몇 개예요?'),
        razenLine('그날그날.'),
        hero('그라벤에는 왜 온 건데요?'),
        razenLine('배달. 그리고 수레 끄는 페른이 그러더라. 네가 아주 오래된 편지를 들고 다닌다고.'),
        razenLine('네 품에 있는 그 종이, 읽고 싶지 않아?'),
        hero('…읽을 줄 알아요?'),
        razenLine('반쯤. 그것도 안에 들어가야 해 줄 수 있고. 보다시피 난 밖이네?'),
        hero('(같은 이름으로 이 사람을 아는 사람, 둘. 종탑 거리랑 광장에서 물어보자.)'),
      ] },
      { label: '라젠을 같은 이름으로 아는 그라벤 사람 둘을 성문에 모시기', need: 1, event: 'inspect', spot: 'gate-vouch', map: 'graben' },
      { label: '성문 광장에 들어온 라젠에게 서신 보여 주기', need: 1, event: 'talk', npc: 'razen', map: 'graben',
        reward: { xp: 3500, gold: 340 }, lines: [
          razenLine('안이라고 별거 없네. 벽이 안쪽에도 있어.'),
          narrate('서신 사본', '베르넬이 베껴 준 서신을 펼치자, 라젠이 웃음기를 거두고 들여다본다.', 'ancient-letter-copy'),
          razenLine('…이거 진짜네. 어디서 났는지는 안 물을게. 물으면 너도 나한테 물을 거잖아.'),
          razenLine('첫 줄. "물이 맑은 동안은, 그대로 두라."'),
          hero('(물은… 아직 맑은가. 오르웬 씨가 그렇게 물었어.)'),
          razenLine('방금 그 표정, 비싼 표정인데. 됐어, 넣어 둬.'),
          hero('그다음은요?'),
          razenLine('여기 붉은 데 넷. 책에 없는 글자야. 식구끼리나 쓰던 거. 이런 게 새겨진 돌이 딱 하나 있어. 해받이 마을에.'),
          hero('값은요?'),
          razenLine('돈 말고 일. 마침 그 마을에서 부탁받은 편지가 한 통 있거든. 종탑 거리의 이리스 경한테. 성으로 부치면 검사하느라 며칠이라나.'),
          razenLine('그거 전해 주고, 간 김에 돌에 새긴 글자 넷 베껴 와. 그럼 읽어 줄게.'),
          hero('알겠어요. 이리스한테 편지부터 전하고 해받이 마을 다녀올게요.'),
        ] },
      { label: '종탑 거리의 이리스에게 편지 전하기', need: 1, event: 'talk', npc: 'iris', map: 'graben-street', lines: [
        hero('이리스, 편지. 해받이 마을에서 온 거래.'),
        line2('iris', '이리스', '…아버지다! 잠깐만, 이 글씨 봐. 여전히 도끼로 쓴 것 같아.'),
        narrate('이리스의 편지', '"밭은 잘된다. 거울 하나가 또 휘었다. 바쁘면 안 와도 된다."', 'chapter14-jorn-letter'),
        hero('안 와도 된다는데?'),
        line2('iris', '이리스', '오라는 말이야. 우리 아버지는 그렇게밖에 못 써.'),
        hero('나도 그 마을에 볼일이 있어. 옛날 글자가 새겨진 돌이 있대.'),
        line2('iris', '이리스', '아, 그 돌? 어릴 때 거기서 낮잠 잤는데. 같이 가면 되겠다! …근데 외출 신청이 닷새는 걸려.'),
        hero('단장님께 여쭤보자.'),
      ] },
      { label: '성문 광장의 카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'graben' },
    ],
    rewardXp: 6700, rewardGold: 600,
    offer: [
      line2('graben-gatekeeper', '문지기', '지금도 성문 밖 벽에 기대 계십니다. 등이 젖을 텐데 괜찮다고만 하십니다.'),
      hero('(…누군지 알 것 같다. 가 보자.)'),
    ],
    reminder: [line2('graben-gatekeeper', '문지기', '손님은 성문 밖 벽에 계십니다. 나가시면 바로 보이실 겁니다.')],
    remindersByStep: {
      'graben-gatekeeper': [
        { steps: [1, 1], lines: [line2('graben-gatekeeper', '문지기', '두 분이 같은 이름을 대시면 됩니다. 기사단의 보증은 세지 않습니다.')] },
        { steps: [2, 4], lines: [line2('graben-gatekeeper', '문지기', '말린 씨께서는 들어가셨습니다. 장부에는 그렇게 적었습니다.')] },
      ],
      razen: [
        { steps: [1, 1], lines: [razenLine('나한테 물어봐야 소용없어. 난 내가 누군지 다 알거든. 문제는 저 사람들이지.')] },
        { steps: [3, 3], lines: [razenLine('편지는 게시판 앞의 정찰병한테. 뜯어보진 말고. …물론 안 뜯을 줄 알지만.')] },
        { steps: [4, 4], lines: [razenLine('정찰병이랑 단장한테 가는 길이지? 휴가 나오면 해받이 마을에서 글자 넷, 잊지 마.')] },
      ],
    },
    done: [
      hero('단장님, 이리스랑 해받이 마을에 다녀오고 싶은데요. 신청은 아직….'),
      line2('kairen', '카이렌', '이리스 경에게는 이틀의 휴가가 있습니다.'),
      line2('iris', '이리스', '저 신청 안 했는데요?'),
      line2('kairen', '카이렌', '사람을 구한 기사는 이틀을 쉰다. 기사단 규칙입니다. 갱도에서 다섯을 구하셨습니다.'),
      line2('iris', '이리스', '왜 말씀 안 하셨어요?!'),
      line2('kairen', '카이렌', '신청하지 않으셨습니다.'),
      line2('iris', '이리스', '있는 줄을 알아야 신청을 하죠!'),
      line2('kairen', '카이렌', '…그렇군요. 숙소에 써 붙이겠습니다.'),
      line2('kairen', '카이렌', '시온 님은 이틀 동안 이리스 경과 같은 조입니다. 통금 뒤에도 함께 다니실 수 있습니다.'),
      hero('손님도 조에 들어갈 수 있어요?'),
      line2('kairen', '카이렌', '넣지 말라는 조항은 없습니다. 어젯밤에 다 읽었습니다.'),
    ],
  },
  {
    // 메인 2. 해받이 마을: 요른 → 거울 밭의 이리스 → 저녁상 → 밤: 불빛 말(story/lightWords.ts), 덧문이 열리는 동안(combat/shutterWatch.ts) → 아침: 글자 노래 → 옛 돌 → 배웅.
    id: 'sun-village', title: '해받이 마을', giver: 'iris', main: true, requires: 'leaning-guest', completeOnTarget: true, turnIn: 'iris',
    objective: { label: '신호대지기 요른과 이야기하기', need: 1, event: 'talk', npc: 'jorn', map: 'sunlit-village' },
    sections: [
      { title: '바쁘면 안 와도 된다', steps: 3 },
      { title: '빛은 반나절 안 걸린다', steps: 2 },
      { title: '지붕 아래 점 하나', steps: 3 },
    ],
    steps: [
      { label: '신호대지기 요른과 이야기하기', need: 1, event: 'talk', npc: 'jorn', map: 'sunlit-village', lines: [
        sunLine('요른', '…왔냐.'),
        line2('iris', '이리스', '응, 왔어! 편지 보고 바로 휴가 받아 왔지. 아, 아버지. 이쪽은 시온이야. 같이 벽 밑 돌던 친구고, 편지도 얘가 전해 줬어.'),
        hero('안녕하세요, 아버님. 갑자기 찾아뵈어서 실례가 많습니다.'),
        sunLine('요른', '…편지 고맙다. 밥은 먹었냐.'),
        line2('iris', '이리스', '오는 길에 빵 먹었어.'),
        sunLine('요른', '빵은 밥이 아니다. …들어가서 또 먹어라. 둘 다.'),
        line2('iris', '이리스', '하하, 들었지? 우리 아버지는 반갑다는 말을 저렇게 해. 그나저나 거울은 어느 게 휘었어?'),
        sunLine('요른', '셋째다.'),
        line2('iris', '이리스', '어, 내가 어릴 때 밟았던 그거네! 잠깐 보고 올게, 시온. 금방 와!'),
        hero('저, 아버님… 말씀 꺼내기 조심스러운데, 이 마을에 옛날 글자가 새겨진 돌이 있다고 들었어요. 혹시 볼 수 있을까요?'),
        sunLine('요른', '…그 돌 말인가. 지금 가 봐야 민숭민숭해서 안 보인다. 아침 해가 첫째 거울에 들 때만 파인 데가 드러난다.'),
        hero('아침 해가 들 때요…. 그럼 내일 아침에 봐야겠네요.'),
        sunLine('요른', '마침 잘됐다. 오늘 자고 가라. 저녁은 국 끓여 뒀다. …이리스 좀 불러와라. 또 거울 뒤에 숨어 있을 거다.'),
        hero('네, 고맙습니다. 금방 데려올게요!'),
      ] },
      { label: '거울 밭의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'sunlit-village', lines: [
        line2('iris', '이리스', '봐, 이 밭. 하루에 해가 한 시간도 안 들어. 거울이 나머지를 받아다 주는 거야. 그래서 해받이 마을.'),
        hero('아버지, 다리가 불편하시던데.'),
        line2('iris', '이리스', '…종탑에서 했던 얘기 기억나? 다친 사람을 업고 뛴 동네 사람.'),
        line2('iris', '이리스', '그 동네 사람, 우리 아버지야.'),
        hero('…다리도 그때?'),
        line2('iris', '이리스', '업고 뛰다가. 기사는 반나절 뒤에 왔어. 줄 맞춰서.'),
        line2('iris', '이리스', '그다음 해에 아버지가 저 신호대를 세웠어. 불빛은 반나절 안 걸리니까. 난 기사단에 갔고.'),
        hero('둘이 같은 걸 한 거네.'),
        line2('iris', '이리스', '…어? 아. 그러네. 그 말 아버지한테 하면 안 돼. 부끄러워서 밭에 숨어.'),
        line2('iris', '이리스', '배고프다. 가자! 미리 말해 두는데, 국이 짜도 놀라지 마.'),
      ] },
      { label: '요른의 집 마당에서 저녁 먹기', need: 1, event: 'inspect', spot: 'supper-table', map: 'sunlit-village' },
      { label: '신호대에서 종탑의 불빛 말을 읽고 답하기', need: 1, event: 'inspect', spot: 'light-words', map: 'sunlit-village' },
      { label: '이리스가 신호를 보내는 동안 등불 지키기', need: 1, event: 'kill', encounter: 'shutter-watch', map: 'sunlit-village',
        reward: { xp: 4800, gold: 460 } },
      { label: '밭에서 노래하는 노라와 이야기하기', need: 1, event: 'talk', npc: 'nora', map: 'sunlit-village', lines: [
        sunLine('노라', '지붕 아래 점 하나, 콩알만 한 우리 아이.'),
        sunLine('노라', '감은 눈에 빗금 하나, 그만 자고 일어나.'),
        sunLine('노라', '발자국이 둘 나란히, 손을 잡고 데려와.'),
        sunLine('노라', '문 가운데 선 하나, 여기가 우리 집.'),
        hero('그 노래, 무슨 노래야?'),
        sunLine('노라', '글자 노래! 돌에 있는 글자야. 할머니의 할머니도 불렀대.'),
        hero('글자… 지붕 아래 점이 「아이」라는 거야?'),
        sunLine('노라', '응! 감은 눈은 「일어나」, 발자국은 「데려와」, 문은 「여기」. 오빠 글자 몰라?'),
        hero('…응. 덕분에 지금 배웠어.'),
        line2('iris', '이리스', '해 뜬다! 첫째 거울에 들기 전에 돌 앞으로 가야 해.'),
      ] },
      { label: '아침 해가 비추는 옛 돌에서 글자 넷 베끼기', need: 1, event: 'inspect', spot: 'old-stone', map: 'sunlit-village' },
      { label: '마을 어귀의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'sunlit-village' },
    ],
    rewardXp: 7400, rewardGold: 640, rewardItems: [{ id: 'iris-signal-mirror', count: 1 }],
    offer: [line2('iris', '이리스', '야영지 남동쪽 길이야! 뛰면 해 지기 전에 닿아. 안 뛰어도 닿고.')],
    reminder: [line2('iris', '이리스', '먼저 인사해. 놀라지 마, 화난 거 아니야. 원래 저 얼굴이야.')],
    remindersByStep: {
      iris: [
        { steps: [2, 2], lines: [line2('iris', '이리스', '물부터 떠 놔. 진짜로.')] },
        { steps: [3, 3], lines: [line2('iris', '이리스', '기둥에 글자표 새겨져 있어. 짧게, 길게. 천천히 봐.')] },
        { steps: [4, 4], lines: [line2('iris', '이리스', '덧문은 내가 잡을게. 넌 등불만 봐!')] },
        { steps: [5, 5], lines: [line2('iris', '이리스', '노라한테 노래 불러 달라고 해 봐. 나도 어릴 때 불렀는데, 뜻은 생각도 안 해 봤어.')] },
        { steps: [6, 6], lines: [line2('iris', '이리스', '해가 첫째 거울에 들 때만 보여. 지금이야, 얼른!')] },
      ],
    },
    done: [
      sunLine('요른', '…바쁘면 안 와도 된다.'),
      line2('iris', '이리스', '또 올게.'),
      sunLine('요른', '…그래.'),
      narrate('해받이 마을', '요른이 돌아서서 휜 거울을 만지작거린다. 아까 이미 다 편 거울이다.'),
      line2('iris', '이리스', '시온, 이거 너 가져. 내가 어릴 때 쓰던 신호 거울. 서랍에 그대로 있더라.'),
      hero('소중한 거 아니야?'),
      line2('iris', '이리스', '그러니까 주지. 해를 받아서 세 번 비추면 "나 여기 있어". 나랑 아버지만 쓰던 말이야. 이제 셋이네.'),
      hero('…고마워. 세 번.'),
    ],
  },
  {
    // 메인 3. 반만 읽은 편지: 라젠 → 옛 글자 맞추기(story/oldLetters.ts) → 읽힌 반 → 베르넬에게 편지 → 밤의 종탑 → 열 번째 종(15장으로).
    id: 'half-read-letter', title: '반만 읽은 편지', giver: 'razen', main: true, requires: 'sun-village', completeOnTarget: true, turnIn: 'iris',
    objective: { label: '종탑 거리의 라젠에게 글자 보여 주기', need: 1, event: 'talk', npc: 'razen', map: 'graben-street' },
    sections: [
      { title: '붉은 글자 넷', steps: 3 },
      { title: '열 번째 종', steps: 3 },
    ],
    steps: [
      { label: '종탑 거리의 라젠에게 글자 보여 주기', need: 1, event: 'talk', npc: 'razen', map: 'graben-street', lines: [
        razenLine('답장은?'),
        hero('없고, 국이 짰어요.'),
        razenLine('그럼 잘 전한 거야.'),
        hero('글자 넷도 가져왔어요. 뜻은 아이들 노래에 있었고요.'),
        razenLine('노래? …하. 책을 서른 권 뒤졌는데 노래였어? 불러 봐.'),
        hero('여기서요?'),
        razenLine('농담. 반은. 저기 서신 펴 놨으니까 붉은 데를 하나씩 맞춰 보자.'),
      ] },
      { label: '펼친 서신에서 붉은 글자 넷의 뜻 맞추기', need: 1, event: 'inspect', spot: 'old-letters', map: 'graben-street' },
      { label: '라젠과 이야기하기', need: 1, event: 'talk', npc: 'razen', map: 'graben-street',
        reward: { xp: 4200, gold: 400 }, lines: [
          narrate('서신 사본', '"물이 맑은 동안은, 그대로 두라. ……이 깨어나거든, 그 아이를 이곳으로 데려오라."', 'ancient-letter-copy'),
          hero('누가 깨어나는데요? 그 앞에 뭐라고 쓰여 있어요?'),
          razenLine('그게 없어. 빈칸이야.'),
          razenLine('옛날 사람들은 이름을 눌러서 썼거든. 깊게. 모양만 베끼면 이름은 빠져.'),
          hero('(만져 보면 더 깊이 파인 데가 있다…. 요른 아저씨가 그랬어.)'),
          hero('원본이 있으면요?'),
          razenLine('탁본을 뜨면 보이겠지. 종이를 대고 숯으로 살살. 원본 가진 사람한테 편지해.'),
          razenLine('그리고 여기, 「이곳」 옆의 표식. 난 모르는 곳이야. …넌 아는 얼굴이네.'),
          hero('…….'),
          razenLine('말 안 해도 돼. 안 파는 물건에는 값을 안 묻는 게 규칙이야.'),
          hero('고마워요.'),
          razenLine('고맙긴. 노래 값이랑 퉁쳤어. 편지지는 기사단 숙소 책상에 널렸더라.'),
        ] },
      { label: '기사단 숙소의 책상에서 베르넬에게 편지 쓰기', need: 1, event: 'inspect', spot: 'letter-desk', map: 'in-graben-barracks' },
      { label: '이리스와 약속한 종탑에 오르기', need: 1, event: 'inspect', spot: 'bell-tower-night', map: 'graben-street' },
      { label: '종탑 곁의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'graben-street' },
    ],
    rewardXp: 7700, rewardGold: 680,
    offer: [hero('(글자 넷, 모양이랑 뜻 다 있다. 라젠 씨는 종탑 거리에 있겠지.)')],
    reminder: [razenLine('글자 넷, 가져왔어? 난 여기 있을게. 벽이랑은 할 말 다 했거든.')],
    remindersByStep: {
      razen: [
        { steps: [1, 1], lines: [razenLine('종이는 거기 펴 놨어. 노래 값은 안 받을 테니 마음껏 흥얼거려.')] },
        { steps: [3, 3], lines: [razenLine('빠진 이름은 원본에 있어. 편지를 쓸 거면 오늘 쓰는 게 싸게 먹혀.')] },
      ],
      iris: [{ steps: [4, 4], lines: [line2('iris', '이리스', '위에 바람 시원해. 얼른 올라가자, 열 번 다 울리기 전에.')] }],
    },
    done: [
      narrate('그라벤 종탑', '여덟. 아홉. …열.'),
      line2('iris', '이리스', '이제 켜진다. 봐, 저쪽.'),
      narrate('그라벤 종탑', '벽 그늘은 어둡다. 한참을 기다려도, 어둡다.'),
      hero('…늦는 거 아니야? 덧문이 걸렸다든가.'),
      line2('iris', '이리스', '아버지는 하루도 안 빼먹어. 비 오는 날에도, 다리 다친 날에도.'),
      line2('iris', '이리스', '……시온.'),
      hero('가자.'),
      line2('iris', '이리스', '응. 단장님부터 깨울게. 이번엔 명령 안 기다려.'),
    ].map(line => ({ ...line, backdrop: 'graben-tower-view' as const })),
  },
  {
    // 서브. 봉한 꾸러미 (닫히지 않음): 라젠의 꾸러미를 열지 않고 야영지의 베냐에게 전한다. 고르기는 stages/chapterFourteenSides.ts.
    id: 'sealed-parcel', title: '봉한 꾸러미', giver: 'razen', requires: 'leaning-guest', completeOnTarget: true, turnIn: 'razen',
    objective: { label: '성벽 밖 야영지로 꾸러미 가져가기', need: 1, event: 'inspect', spot: 'parcel-stranger', map: 'graben-camp' },
    steps: [
      { label: '성벽 밖 야영지로 꾸러미 가져가기', need: 1, event: 'inspect', spot: 'parcel-stranger', map: 'graben-camp' },
      { label: '야영지의 베냐에게 꾸러미 전하기', need: 1, event: 'talk', npc: 'benya', map: 'graben-camp', lines: [
        hero('베냐 씨, 라젠 씨가 전해 달래요.'),
        narrate('성벽 밖 야영지', '베냐가 떨리는 손으로 매듭을 푼다. 종이를 앞뒤로 뒤집어 보더니, 주저앉아 웃는다.'),
        line2('benya', '베냐', '백지요. 백지야! 허허.'),
        hero('…백지인데 괜찮아요?'),
        line2('benya', '베냐', '포구에서 몸값 적힌 장부가 돌았소. 도망친 사람 이름을 적어 두고 찾으러 다니는 장부. 내 이름이 있는지 알아봐 달라고 했지.'),
        line2('benya', '베냐', '없다는 뜻이라오. 이제 이름 대고 살아도 된다는 뜻.'),
        hero('…정말 다행이에요, 베냐 씨. 이제 마음 편히 지내세요.'),
      ] },
      { label: '종탑 거리의 라젠과 이야기하기', need: 1, event: 'talk', npc: 'razen', map: 'graben-street' },
    ],
    rewardXp: 3200, rewardGold: 380, rewardGear: ['untied-knot'],
    offer: [
      razenLine('손님, 다리 튼튼하지? 이거 야영지의 베냐한테. 봉해 둔 거니까 봉한 채로.'),
      hero('안에 뭐가 들었는데요?'),
      razenLine('궁금해?'),
      hero('…안 궁금하면 이상한 거 아니에요?'),
      razenLine('그 대답 마음에 드네. 가는 길에 누가 말을 걸 거야. 뭐라고 할지는 네 마음대로 해.'),
    ],
    reminder: [razenLine('야영지는 성문 나가서 바로야. 베냐는 천막 깁고 있을 거고.')],
    done: [
      hero('전했어요. 웃으시던데요.'),
      razenLine('그렇지? 백지가 제일 비싼 날도 있다니까.'),
      hero('중간에 만난 사람은요? 누군지 알아요?'),
      razenLine('장부 들고 다니는 쪽. 네가 뭐라고 했는지는 안 들어도 알아.'),
      razenLine('자, 심부름 값. 내가 묶은 매듭인데 아직 아무도 못 풀었어. 풀지 말고 그냥 차고 다녀.'),
      hero('고마워요, 라젠 씨. 안 풀고 잘 챙겨 둘게요.'),
    ],
  },
  {
    // 서브. 국자 하나 반 (닫히지 않음): 이리스가 두고 간 짠 국의 간을 맞춘다(story/soupTaste.ts).
    id: 'ladle-and-half', title: '국자 하나 반', giver: 'hanna', requires: 'sun-village', completeOnTarget: true, turnIn: 'hanna',
    objective: { label: '야영지 국 솥의 간 맞추기', need: 1, event: 'inspect', spot: 'camp-soup', map: 'graben-camp' },
    steps: [
      { label: '야영지 국 솥의 간 맞추기', need: 1, event: 'inspect', spot: 'camp-soup', map: 'graben-camp' },
      { label: '이리스에게 소금 숟가락 이야기 묻기', need: 1, event: 'talk', npc: 'iris', map: 'graben-street', lines: [
        ...LADLE_TALK,
        line2('iris', '이리스', '그 국자 부러지면 어떡하지. 냄비로 뜨려나?'),
      ], linesIf: [{ ifDone: 'half-read-letter', lines: [
        ...LADLE_TALK,
        line2('iris', '이리스', '……가서 말해 줘야지. 숟가락 하나 사다 놨다고.'),
      ] }] },
      { label: '한나와 이야기하기', need: 1, event: 'talk', npc: 'hanna', map: 'graben-camp' },
    ],
    rewardXp: 3200, rewardGold: 380, rewardItems: [{ id: 'antidote-herb', count: 3 }],
    offer: [
      line2('hanna', '한나', '시온 씨, 이리스 씨가 고향 국이라고 한 솥 나눠 주고 갔어요. 정말 고마운데… 아무도 못 먹어요.'),
      hero('…짜서요?'),
      line2('hanna', '한나', '드셔 보셨군요! 피오가 한 숟갈 먹고 물을 세 바가지 마셨어요. 버리긴 아까운데, 같이 간을 맞춰 주실래요?'),
      hero('하하, 알겠어요. 제가 모닥불 옆 솥부터 봐 볼게요.'),
    ],
    reminder: [line2('hanna', '한나', '솥은 모닥불 옆에 있어요. 세 가지만 더 넣어 봐요.')],
    done: [
      hero('숟가락이 부러져서 국자로 푸셨대요. 국자로 듬뿍, 하나 반.'),
      line2('hanna', '한나', '국자로 하나 반이요?! 어머, 어머….'),
      line2('hanna', '한나', '…혼자 끓이셨구나. 간 봐 줄 사람이 없으면 다들 그래요. 저도 피오 아빠 없을 때 그랬어요.'),
      line2('hanna', '한나', '이 솥은 다 같이 먹을게요. 약초도 좀 가져가세요. 짠 거 드신 날엔 이게 좋아요.'),
    ],
  },
  // ---------------------------------------------------------------- 15장 (docs/story-part3.md 제15장, story/chapterFifteen.ts)
  {
    // 메인 1. 꺼진 신호대: 숙소의 카이렌 → 해 뜰 때의 마을: 흔적 넷 읽기(story/darkSignal.ts) → 지붕 위의 떼(combat/roofSwarm.ts) → 창고 문 → 이리스.
    id: 'dark-beacon', title: '꺼진 신호대', giver: 'kairen', main: true, requires: 'half-read-letter', completeOnTarget: true, turnIn: 'iris',
    objective: { label: '기사단 숙소의 카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'in-graben-barracks' },
    sections: [
      { title: '명령을 기다리지 않는다', steps: 2 },
      { title: '나 여기 있어', steps: 3 },
    ],
    steps: [
      { label: '기사단 숙소의 카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'in-graben-barracks', lines: [
        line2('iris', '이리스', '단장님, 토벌 명령은요? 청사에 보고 올렸잖아요.'),
        line2('kairen', '카이렌', '아직입니다. 지금 첫 번째 책상에 있을 겁니다.'),
        line2('iris', '이리스', '그럼 또….'),
        line2('kairen', '카이렌', '토벌이면 명령이 필요합니다. 그런데 아직 아무도 마물을 보지 못했습니다.'),
        line2('kairen', '카이렌', '신호가 끊긴 마을은 조난으로 봅니다. 제31조입니다. 조난에는 명령이 필요 없습니다. 제4조입니다.'),
        hero('밤새 그 조항을 찾으셨어요?'),
        line2('kairen', '카이렌', '예. 새벽 네 시에 찾았습니다. 세 시에는 못 찾으면 어쩔지 생각했습니다.'),
        hero('…어쩌실 생각이었는데요?'),
        line2('kairen', '카이렌', '그래도 갔을 겁니다. 돌아와서 벌을 받으면 됩니다.'),
        line2('iris', '이리스', '…….'),
        line2('kairen', '카이렌', '이리스 경, 성문은 열어 두라고 했습니다. 지금 나서면 해 뜰 때 닿습니다.'),
        line2('iris', '이리스', '…네! 다녀오겠습니다. 아니, 같이 가요!'),
      ] },
      { label: '마을에 남은 흔적 넷을 살피고 간밤의 일 맞추기', need: 1, event: 'inspect', spot: 'dark-signal', map: 'sunlit-village',
        reward: { xp: 4200, gold: 400 } },
      { label: '지붕 위의 벽타기 떼 몰아내기', need: 1, event: 'kill', encounter: 'roof-swarm', map: 'sunlit-village' },
      { label: '지하 창고 문에 이리스의 신호 거울 비추기', need: 1, event: 'inspect', spot: 'cellar-knock', map: 'sunlit-village' },
      { label: '창고 문 앞의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'sunlit-village' },
    ],
    rewardXp: 7700, rewardGold: 680,
    offer: [line2('iris', '이리스', '시온, 단장님 벌써 깨어 계셔. …안 주무신 것 같아.')],
    reminder: [line2('kairen', '카이렌', '채비가 되셨으면 말씀하십시오. 바로 나섭니다.')],
    remindersByStep: {
      kairen: [
        { steps: [1, 1], lines: [line2('kairen', '카이렌', '뛰지 마십시오. 보고 가면 바로 갑니다. 신호대, 벽 밑의 돌, 창고 문, 밭의 거울. 넷을 살펴 주십시오.')] },
        { steps: [2, 2], lines: [line2('kairen', '카이렌', '저는 셋을 셉니다. 시온 님은 짚은 자리로 놈들을 데려와 주십시오.')] },
        { steps: [3, 3], lines: [line2('kairen', '카이렌', '두드려도 열지 않을 겁니다. 안에서는 마물인지 사람인지 모릅니다.')] },
        { steps: [4, 4], lines: [line2('kairen', '카이렌', '이리스 경이 먼저 들어가야 합니다.')] },
      ],
      iris: [
        { steps: [1, 1], lines: [line2('iris', '이리스', '집에는 없어. 솥도 식었어. …신발이 없으니까 신고 나간 거야. 신고 나갈 틈이 있었던 거야.')] },
        { steps: [2, 2], lines: [line2('iris', '이리스', '창고 문은 내가 지킬게! 지붕 조심해!')] },
        { steps: [3, 3], lines: [line2('iris', '이리스', '아버지! 나야! …안 들리나. 두꺼운 문이긴 한데. 시온, 거울 갖고 있지? 문틈으로 해가 들어.')] },
      ],
    },
    done: [
      line2('iris', '이리스', '…세 번 두드렸어. 너도 들었지? 세 번.'),
      hero('응. 들었어.'),
      narrate('지하 창고 문', '자물쇠 푸는 소리가 난다. 하나, 둘, 셋.'),
      line2('iris', '이리스', '잠깐만. 나 얼굴 좀 닦고. …됐어? 나 안 운 것 같아?'),
      hero('조금 운 것 같아.'),
      line2('iris', '이리스', '조금이면 됐어.'),
    ],
  },
  {
    // 메인 2. 창고 안의 사람들: 요른 → 노라 → 눈 돌리기(story/eyeTurn.ts) → 신호대로 가는 요른.
    id: 'cellar-people', title: '창고 안의 사람들', giver: 'iris', main: true, requires: 'dark-beacon', completeOnTarget: true, turnIn: 'jorn',
    objective: { label: '지하 창고의 요른과 이야기하기', need: 1, event: 'talk', npc: 'jorn', map: 'in-sunlit-cellar' },
    sections: [
      { title: '왔냐, 왔어', steps: 2 },
      { title: '반짝이는 것', steps: 2 },
    ],
    steps: [
      { label: '지하 창고의 요른과 이야기하기', need: 1, event: 'talk', npc: 'jorn', map: 'in-sunlit-cellar', lines: [
        sunLine('요른', '…왔냐.'),
        line2('iris', '이리스', '왔어.'),
        narrate('지하 창고', '그뿐이다. 이리스가 다가가 아버지의 외투 깃을 바로잡아 준다. 손을 좀처럼 놓지 않는다.'),
        sunLine('요른', '스물셋. 다 있다. 노라가 셌다.'),
        hero('다친 분은요?'),
        sunLine('요른', '없다. 돌 구르는 소리가 나길래 불부터 껐다. 큰 놈은 불빛을 따라 내려온다.'),
        hero('저희도 그렇게 읽었어요. 등불에 천을 덮어 두셔서.'),
        sunLine('요른', '…읽었냐.'),
        line2('iris', '이리스', '아버지, 나는 불이 안 켜져서…. 무슨 일이 난 줄 알고….'),
        sunLine('요른', '불이 안 켜지면 네가 올 줄 알았다.'),
        line2('iris', '이리스', '…그것도 신호였어?'),
        sunLine('요른', '제일 긴 말이다.'),
      ] },
      { label: '지하 창고의 노라와 이야기하기', need: 1, event: 'talk', npc: 'nora', map: 'in-sunlit-cellar', lines: [
        sunLine('노라', '오빠, 위 봐. 저 금, 어젯밤엔 내 손가락만 했는데 지금은 내 팔만 해.'),
        narrate('지하 창고', '천장에 길게 금이 가 있다. 흙이 조금씩 떨어진다.'),
        hero('여기 오래 있으면 안 되겠다. 다 같이 나가야 해.'),
        sunLine('노라', '큰 게 벽에 붙어서 보고 있어. 나 문틈으로 다 봤어. 엄청 커.'),
        sunLine('노라', '근데 그거 바보야. 반짝이는 거 있으면 고개가 휙 돌아가. 거울 쳤을 때도 그랬어.'),
        hero('반짝이는 거…. 밭에 거울이 셋 있지.'),
        sunLine('노라', '응. 근데 계속 비추면 금방 싫증 내. 또 다른 거 비춰야 돼.'),
        line2('iris', '이리스', '노라, 너 정찰병 해라.'),
        sunLine('노라', '싫어. 신호지기 할 거야.'),
        hero('내가 거울로 눈을 돌릴게. 그 사이에 이리스는 사람들을 데리고 나가.'),
        line2('iris', '이리스', '아이들부터, 그다음 어른들, 마지막에 아버지. 어귀까지 가면 단장님이 계셔.'),
        sunLine('요른', '나는 느리다. 두고 가도 된다.'),
        line2('iris', '이리스', '아버지. 그 말 한 번만 더 하면 업고 뛸 거야.'),
      ] },
      { label: '밭의 거울로 놈의 눈을 돌려 사람들을 어귀로 보내기', need: 1, event: 'inspect', spot: 'eye-turn', map: 'sunlit-village',
        reward: { xp: 5100, gold: 500 } },
      { label: '마을 어귀의 요른과 이야기하기', need: 1, event: 'talk', npc: 'jorn', map: 'sunlit-village' },
    ],
    rewardXp: 8300, rewardGold: 720,
    offer: [line2('iris', '이리스', '들어가자. 아버지 저기 있어.')],
    reminder: [line2('iris', '이리스', '다들 괜찮아. …정말 다들 괜찮아.')],
    remindersByStep: {
      iris: [
        { steps: [0, 1], lines: [line2('iris', '이리스', '다들 괜찮아. …정말 다들 괜찮아.')] },
        { steps: [2, 2], lines: [line2('iris', '이리스', '사람들은 내가 데리고 갈게. 거울만 부탁해!')] },
        { steps: [3, 3], lines: [line2('iris', '이리스', '아버지가 또 저 얼굴이야. 뭘 하려는 얼굴.')] },
      ],
      jorn: [{ steps: [1, 1], lines: [sunLine('요른', '노라 말을 들어 봐라. 저 녀석이 밤새 문틈을 봤다.')] }],
    },
    done: [
      hero('다 나오셨어요. 이제 멀리 가 계세요. 저희가 놈을 끌어내릴게요.'),
      sunLine('요른', '무슨 수로 끌어내리냐. 놈은 벽에서 안 내려온다.'),
      sunLine('요른', '불은 내가 켠다. 그래야 놈이 내려오지.'),
      line2('iris', '이리스', '아버지!'),
      sunLine('요른', '저 신호대는 내가 세웠다. 덧문 끈을 길게 매면 멀리서도 여닫는다. 놈 앞에 안 간다.'),
      narrate('해받이 마을', '이리스가 한참 말이 없다. 그러다 아버지 손에서 끈 뭉치를 반쯤 덜어 든다.'),
      line2('iris', '이리스', '그럼 나도. 한 사람은 끈 잡고, 한 사람은 망봐야 해. 신호대 규칙이야. 아버지가 가르쳐 줬잖아.'),
      sunLine('요른', '…그랬지.'),
      line2('kairen', '카이렌', '해가 기울면 놈의 눈이 불빛에 더 약해집니다. 그때까지 쉬십시오.'),
      line2('kairen', '카이렌', '저도 돕겠습니다. 벽에서 떨어진 놈이라면 땅에 붙들어 둘 수 있습니다.'),
      line2('kairen', '카이렌', '다만 아침의 작은 놈들과는 무게가 다릅니다. 저 크기라면 여섯 번입니다. 일곱 번은 없습니다.'),
    ],
  },
  {
    // 메인 3. 사흘과 반나절: 보스 벽을 내려온 자(combat/wallDescender.ts) → 그날 밤의 국 → 이튿날 서기관 → 사흘이 걸린 길(story/threeDaysRoad.ts) → 숙소 규칙판. 3부의 끝.
    id: 'three-days', title: '사흘과 반나절', giver: 'jorn', main: true, requires: 'cellar-people', completeOnTarget: true, turnIn: 'kairen',
    objective: { label: '신호대 아래에서 벽을 내려온 자와 싸우기', need: 1, event: 'kill', encounter: 'wall-descender', map: 'sunlit-village' },
    sections: [
      { title: '벽을 내려온 자', steps: 2 },
      { title: '여섯 책상', steps: 3 },
    ],
    steps: [
      { label: '신호대 아래에서 벽을 내려온 자와 싸우기', need: 1, event: 'kill', encounter: 'wall-descender', map: 'sunlit-village',
        reward: { xp: 5800, gold: 560 } },
      { label: '요른의 집 마당에서 다 함께 국 먹기', need: 1, event: 'inspect', spot: 'supper-again', map: 'sunlit-village' },
      { label: '종탑 거리의 서기관과 이야기하기', need: 1, event: 'talk', npc: 'graben-clerk', map: 'graben-street', lines: [
        line2('graben-clerk', '서기관', '해받이 마을 토벌 명령서는 지금 세 번째 책상에 있습니다. 모레 아침이면 나옵니다.'),
        hero('…이미 잡고 왔는데요.'),
        line2('graben-clerk', '서기관', '예. 들었습니다. 그래서 그 명령서는, 제가 치웠습니다. 이십 년 만에 처음 해 보는 일입니다.'),
        hero('바위 협곡 명령서는 왜 사흘이 걸렸는지 카이렌 님이 여쭤보셨죠?'),
        line2('graben-clerk', '서기관', '찾아 두었습니다. 어느 책상에도 멈춘 적이 없습니다. 전부 법대로 처리해서 사흘입니다.'),
        hero('아무도 안 늦었는데 사흘이요?'),
        line2('graben-clerk', '서기관', '도장을 보시면 압니다. 명령서는 여섯 책상을 지납니다. 도장에 시각은 있는데 책상 이름이 닳았습니다. 순서대로 맞춰 보시겠습니까.'),
        ...DESK_ORDER,
      ] },
      { label: '늦은 명령서의 도장 여섯을 책상에 맞추기', need: 1, event: 'inspect', spot: 'three-days-road', map: 'graben-street' },
      { label: '기사단 숙소의 카이렌에게 기록 전하기', need: 1, event: 'talk', npc: 'kairen', map: 'in-graben-barracks' },
    ],
    rewardXp: 9000, rewardGold: 780, rewardItems: [{ id: 'jorn-signal-cord', count: 1 }],
    offer: [sunLine('요른', '해 지면 켠다. 준비되면 신호대로 와라.')],
    reminder: [sunLine('요른', '끈은 매어 뒀다. 놈이 달아나면 내가 켠다.')],
    remindersByStep: {
      kairen: [
        { steps: [0, 0], lines: [line2('kairen', '카이렌', '벽에서 떼어 놓아 주십시오. 떨어지는 순간은 제가 맡겠습니다. 여섯 번까지입니다.')] },
        { steps: [1, 1], lines: [line2('kairen', '카이렌', '이리스 경께서 앉으라고 하셨습니다. 그릇까지 들려 주셨습니다.')] },
        { steps: [2, 2], lines: [line2('kairen', '카이렌', '서기관께서 기록을 찾으셨다고 합니다. 종탑 거리로 가 주시겠습니까.')] },
        { steps: [3, 3], lines: [line2('kairen', '카이렌', '도장은 보았습니까. 저는 어느 책상이 늦었는지 알고 싶습니다.')] },
      ],
      jorn: [{ steps: [1, 1], lines: [sunLine('요른', '식는다. 앉아라.')] }],
      iris: [
        { steps: [0, 0], lines: [line2('iris', '이리스', '끈 꽉 잡았어. 놈이 절벽 위로 달아나면 바로 켤게!')] },
        { steps: [1, 1], lines: [line2('iris', '이리스', '단장님이 국을 드신대. 나 이거 꼭 봐야 해. 빨리 앉아!')] },
      ],
    },
    done: [
      hero('늦은 책상은 없었어요. 여섯 곳이 다 꼭 반나절씩 썼어요. 기한을 다 채우라는 지침이 지난달에 내려왔대요.'),
      line2('kairen', '카이렌', '…그렇다면 아무도 법을 어기지 않았습니다. 그런데 석공 다섯이 죽을 뻔했습니다.'),
      hero('지침에는 이름이 없었어요.'),
      line2('kairen', '카이렌', '이름 없는 말이 사흘을 만들었군요. 기억해 두겠습니다.'),
      line2('iris', '이리스', '단장님. 그날은 반나절 뒤에 왔어요. 기사가요. 이번엔 해 뜰 때 왔고요.'),
      line2('kairen', '카이렌', '…….'),
      narrate('기사단 숙소', '카이렌이 규칙판 앞에 선다. 자를 대고 줄을 하나 긋고, 그 위에 천천히 적는다.'),
      narrate('숙소 규칙판', '「넷, 불이 꺼진 마을에는 먼저 간다. 명령은 나중에 받는다.」'),
      narrate('기사단 숙소', '그 옆에 이름을 적는다. 카이렌. 작지도 크지도 않게, 또박또박.'),
      line2('iris', '이리스', '이름은 규칙을 어긴 사람이 적는 거잖아요.'),
      line2('kairen', '카이렌', '이번 규칙은 지킬 사람이 적기로 하겠습니다. 이름 없는 말은 이제 그만 봐도 됩니다.'),
      narrate('기사단 숙소', '이리스가 펜을 받아 그 밑에 제 이름을 적는다. 그리고 펜을 시온에게 내민다.'),
      hero('나도? 난 기사도 아닌데.'),
      { ...line2('iris', '이리스', '같은 조잖아.'), illustration: 'chapter15-signed-rules' },
      narrate('기사단 숙소', '모두 돌아간 뒤, 책상에 종이를 한 장 편다.'),
      narrate('시온의 편지', '리네아에게. / 불이 꺼진 마을에 다녀왔어. 스물셋 다 무사해. 노라라는 애가 세 번이나 셌대.'),
      narrate('시온의 편지', '숙소 벽에 내 이름도 적었어. 남의 양말을 신어서는 아니야.'),
      narrate('시온의 편지', '그 마을 국은 지금까지 먹은 것 중에 제일 짜. 다 나으면 같이 먹으러 가자. 물은 내가 챙길게. 시온.'),
      narrate('그라벤 종탑', '멀리 종탑의 등불이 깜빡인다. 벽 그늘 너머에서 작은 불이 답한다. 짧게, 길게, 짧게. 「별일 없다」.'),
    ],
  },
  {
    // 서브. 휜 거울 펴기 (닫히지 않음): 셋째 거울의 뒤판을 두드려 빛 점을 한곳에 모은다(story/mirrorMend.ts).
    id: 'bent-mirror', title: '휜 거울 펴기', giver: 'jorn', requires: 'cellar-people', requiresStep: { quest: 'three-days', minStep: 2 }, completeOnTarget: true, turnIn: 'jorn',
    objective: { label: '밭의 셋째 거울을 두드려 펴기', need: 1, event: 'inspect', spot: 'mirror-mend', map: 'sunlit-village' },
    steps: [
      { label: '밭의 셋째 거울을 두드려 펴기', need: 1, event: 'inspect', spot: 'mirror-mend', map: 'sunlit-village' },
      { label: '요른과 이야기하기', need: 1, event: 'talk', npc: 'jorn', map: 'sunlit-village' },
    ],
    rewardXp: 3500, rewardGold: 400, rewardGear: ['sunlit-shard'],
    offer: [
      sunLine('요른', '셋째 거울이 또 휘었다. 이번엔 크게.'),
      hero('제가 도울게요. 어떻게 펴요?'),
      sunLine('요른', '뒤판을 나무망치로 두드린다. 한 군데 치면 옆도 같이 움직인다. 빛 점이 하나로 모이면 다 펴진 거다.'),
      sunLine('요른', '이리스는 여덟 살 때 하루 종일 걸렸다. 휘게 한 것도 그 녀석이고.'),
    ],
    reminder: [sunLine('요른', '살살 두드려라. 급하면 더 휜다.')],
    done: [
      sunLine('요른', '볕이 다시 드는구나. 밭이 하루 놀았다.'),
      hero('요른 아저씨, 이번엔 이리스한테 안 휘었다고 편지하셔야겠네요.'),
      sunLine('요른', '…아니. 휘었다고 쓸 거다. 그래야 온다.'),
      hero('하하. 그럴 줄 알았어요.'),
      sunLine('요른', '이거 가져가라. 떨어져 나온 유리 조각이다. 갈아서 테를 둘렀다. 볕이 없는 데서도 조금은 빛난다.'),
    ],
  },
  {
    // 서브. 꼬마 신호지기 (닫히지 않음): 노라가 손거울로 보내는 박자를 덧문으로 따라 한다(story/signalEcho.ts).
    id: 'little-signaler', title: '꼬마 신호지기', giver: 'nora', requires: 'cellar-people', requiresStep: { quest: 'three-days', minStep: 2 }, completeOnTarget: true, turnIn: 'nora',
    objective: { label: '신호대에서 노라의 불빛 박자 따라 하기', need: 1, event: 'inspect', spot: 'signal-echo', map: 'sunlit-village' },
    steps: [
      { label: '신호대에서 노라의 불빛 박자 따라 하기', need: 1, event: 'inspect', spot: 'signal-echo', map: 'sunlit-village' },
      { label: '노라와 이야기하기', need: 1, event: 'talk', npc: 'nora', map: 'sunlit-village' },
    ],
    rewardXp: 3500, rewardGold: 400, rewardItems: [{ id: 'antidote-herb', count: 3 }],
    offer: [
      sunLine('노라', '오빠! 나 신호지기 될 거야. 요른 아저씨가 아직 작다고 안 시켜 줘.'),
      hero('덧문 끈에 손이 안 닿아서?'),
      sunLine('노라', '닿아! 까치발 하면! …그러니까 연습 상대 해 줘. 내가 거울로 보내면 오빠가 덧문으로 똑같이 하는 거야.'),
      hero('좋아. 봐주기 없기다.'),
    ],
    reminder: [sunLine('노라', '신호대 앞으로 와! 짧게, 길게. 두 개밖에 없으니까 쉬워. 처음에는.')],
    done: [
      sunLine('노라', '요른 아저씨가 까치발 안 해도 되는 발판 만들어 준대!'),
      hero('정말? 잘됐다. 그럼 진짜 신호지기네.'),
      sunLine('노라', '밤에 종탑에서 보면 내가 켠 거 알 수 있어. 나는 끝에 하나 더 반짝하거든. 안녕, 하고.'),
      hero('꼭 볼게. 나도 답할게.'),
      sunLine('노라', '이거 요른 아저씨네 처마에서 말린 약초. 할머니가 신호지기는 품삯도 줘야 한대.'),
    ],
  },
  // ---------------------------------------------------------------- 16장 (docs/story-part4.md 제16장, story/chapterSixteen.ts)
  {
    // 메인 1. 참새 세 마리: 종탑 거리의 서기관 → 숙소 책상의 편지 → 겹쳐 보기(story/sparrowOverlay.ts) → 며칠 전 병실의 기억 → 이리스.
    id: 'three-sparrows', title: '참새 세 마리', giver: 'graben-clerk', main: true, requires: 'three-days', completeOnTarget: true, turnIn: 'iris',
    objective: { label: '종탑 거리의 서기관과 이야기하기', need: 1, event: 'talk', npc: 'graben-clerk', map: 'graben-street' },
    sections: [
      { title: '이상 없는 편지', steps: 3 },
      { title: '두 번 감고, 끝은 안쪽으로', steps: 2 },
    ],
    steps: [
      { label: '종탑 거리의 서기관과 이야기하기', need: 1, event: 'talk', npc: 'graben-clerk', map: 'graben-street', lines: [
        line2('graben-clerk', '서기관', '시온 님! 하얀 샘에서 편지가 왔습니다. 검사 책상에 나흘 있었습니다. …제가 먼저 가지러 갔습니다.'),
        hero('뛰어오신 거예요?'),
        line2('graben-clerk', '서기관', '걸으면 정오 종이 울리기 전에 못 옵니다. 내용은 날씨와 참새였습니다. 이상 없다고 적혀 있습니다.'),
        hero('…참새요?'),
      ] },
      { label: '기사단 숙소 책상에서 리네아의 편지 읽기', need: 1, event: 'inspect', spot: 'sparrow-letter', map: 'in-graben-barracks' },
      { label: '숙소 창가에서 얇은 종이 석 장 겹쳐 보기', need: 1, event: 'inspect', spot: 'sparrow-overlay', map: 'in-graben-barracks',
        reward: { xp: 4800, gold: 460 } },
      { label: '며칠 전, 하얀 샘 병실에서 있었던 일', need: 1, event: 'inspect', spot: 'ward-memory', map: 'in-white-spring-hospice-ward' },
      { label: '숙소의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'in-graben-barracks' },
    ],
    rewardXp: 8200, rewardGold: 720, rewardItems: [{ id: 'overlaid-letter', count: 1 }],
    offer: [line2('kairen', '카이렌', '서기관께서 시온 님을 찾고 계십니다. …뛰어다니시는 것은 처음 봅니다.')],
    reminder: [line2('graben-clerk', '서기관', '편지는 숙소 책상에 올려 두었습니다. 책상 위의 편지는 한 통뿐입니다.')],
    remindersByStep: {
      iris: [
        { steps: [0, 0], lines: [line2('iris', '이리스', '서기관님이 너 찾던데? 뛰어서!')] },
        { steps: [1, 1], lines: [line2('iris', '이리스', '리네아 편지 왔다며! 책상에 있어. 나도 볼래.')] },
        { steps: [2, 2], lines: [line2('iris', '이리스', '창가에서 읽으라며. 창에 대 보자.')] },
      ],
    },
    done: [
      hero('살아 있어. 리네아를 보러 왔었어. 세 번이나.'),
      line2('iris', '이리스', '근데 왜 안 들어오고….'),
      hero('마지막이, 내가 집에 돌아가기 바로 전이야. 내가 오고 나서 사람도 늘고 집 불도 환해졌어. 며칠 뒤엔 짐승들 때문에 마을에 횃불까지 켰고.'),
      hero('…그래서 못 들어온 거야.'),
      line2('iris', '이리스', '…….'),
      hero('방법 찾아서 오겠다고 했어. 아직 찾는 중인 거야. 가야 돼. 지금.'),
      line2('iris', '이리스', '앉아. 밥부터.'),
      hero('이리스.'),
      line2('iris', '이리스', '동생 찾으면 밥 먹일 거라며. 먹이러 가는 사람이 굶고 가면 어떡해. …먹고, 어디로 갈지 정하고. 그다음에 뛰자.'),
      hero('…이 얘기, 우리만 알고 있자. 이 도시는 편지를 먼저 읽으니까.'),
      line2('iris', '이리스', '무슨 얘기? 난 참새밖에 못 봤는데.'),
    ],
  },
  {
    // 메인 2. 세 줄이 만나는 곳: 라젠 → 소식 값 고르기 → 그날 저녁의 요른 → 지도 위의 세 줄(story/threeLines.ts) → 이튿날 숙소의 카이렌.
    id: 'three-lines', title: '세 줄이 만나는 곳', giver: 'iris', main: true, requires: 'three-sparrows', completeOnTarget: true, turnIn: 'kairen',
    objective: { label: '종탑 거리의 라젠과 이야기하기', need: 1, event: 'talk', npc: 'razen', map: 'graben-street' },
    sections: [
      { title: '삼백, 아니면 얘기 하나', steps: 2 },
      { title: '밤마다 벽을 보는 사람', steps: 3 },
    ],
    steps: [
      { label: '종탑 거리의 라젠과 이야기하기', need: 1, event: 'talk', npc: 'razen', map: 'graben-street', lines: [
        line2('razen', '라젠', '얼굴 보니 살 게 있는 모양이네.'),
        hero('검은 무리요. 고원 너머로 갔다고 했잖아요.'),
        line2('razen', '라젠', '그땐 그랬지. 새 소식은 어제 들어왔어.'),
        hero('값은요? 또 일이에요?'),
        line2('razen', '라젠', '오늘은 시킬 일이 없네. 그럼 돈이지. 삼백. 아니면 얘기 하나.'),
      ] },
      { label: '라젠에게 소식 값 치르기', need: 1, event: 'inspect', spot: 'razen-price', map: 'graben-street' },
      { label: '해받이 마을의 요른과 이야기하기', need: 1, event: 'talk', npc: 'jorn', map: 'sunlit-village', lines: [
        sunLine('요른', '왔냐.'),
        line2('iris', '이리스', '왔어.'),
        sunLine('요른', '밥은.'),
        line2('iris', '이리스', '먹이는 중이야, 얘.'),
        hero('아저씨, 밤에 벽 위에서 이상한 거 보신 적 있어요?'),
        sunLine('요른', '있다. 적어 뒀다. 신호가 아닌 건 뒷장에 적는다.'),
        narrate('요른의 신호 공책', '손때 묻은 공책을 뒤에서부터 편다. 짧은 글과 줄 그림이 빼곡하다.'),
        sunLine('요른', '달 밝은 밤에, 검은 게 줄지어 벽 꼭대기를 지난다. 돌이 구르는 소리는 안 난다. 여러 번 봤다.'),
        line2('iris', '이리스', '아버지, 그걸 왜 말 안 했어!'),
        sunLine('요른', '안 물었다.'),
      ] },
      { label: '거울 밭 옆 탁자에서 지도 위의 줄 맞추기', need: 1, event: 'inspect', spot: 'three-lines', map: 'sunlit-village',
        reward: { xp: 5000, gold: 480 } },
      { label: '숙소의 카이렌과 이야기하기', need: 1, event: 'talk', npc: 'kairen', map: 'in-graben-barracks' },
    ],
    rewardXp: 8600, rewardGold: 750,
    offer: [
      hero('검은 무리가 어디 있는지부터 알아야 해. 전에 바위 고원 너머로 갔다고 한 사람이 있어.'),
      line2('iris', '이리스', '라젠 아저씨? 광장 아래쪽에서 봤어. 가자, 밥 다 먹었지?'),
    ],
    reminder: [line2('iris', '이리스', '라젠 아저씨 저기 있네. 나는 옆에서 안 들을게. …들리는 건 어쩔 수 없고.')],
    remindersByStep: {
      iris: [
        { steps: [0, 1], lines: [line2('iris', '이리스', '라젠 아저씨 저기 있네. 나는 옆에서 안 들을게. …들리는 건 어쩔 수 없고.')] },
        { steps: [2, 2], lines: [line2('iris', '이리스', '아버지 저기 있다. 왔냐, 하면 왔어요, 하면 돼.')] },
        { steps: [3, 3], lines: [line2('iris', '이리스', '지도 펴 놨어! 벽 밑 길, 채석장, 아버지 공책. 하나씩 놓아 보자.')] },
        { steps: [4, 4], lines: [line2('iris', '이리스', '단장님께 네가 말해. 난 옆에 있을게.')] },
      ],
      jorn: [{ steps: [3, 3], lines: [sunLine('요른', '공책은 탁자에 뒀다. 뒷장이다.')] }],
    },
    done: [
      hero('오늘 밤은 벽 밑에 있어야 해요. 동생 일이에요. …다 말씀드리긴 어려워요.'),
      line2('kairen', '카이렌', '거짓은 아닙니까.'),
      hero('아니에요.'),
      line2('kairen', '카이렌', '그럼 묻지 않겠습니다.'),
      line2('kairen', '카이렌', '이리스 경의 휴가는 해가 지면 끝납니다. 마침 밤 순찰조가 한 조 비어 있습니다. 이리스 경, 시온 님. 지금부터 내일 낮까지입니다.'),
      line2('iris', '이리스', '비어 있었어요?'),
      line2('kairen', '카이렌', '방금 비웠습니다.'),
    ],
  },
  {
    // 메인 3. 막힘: 모닥불의 밥 → 돌 더미 깨기 → 따라 걷기(story/gullyFollow.ts) → 작은 신발 자국 → 구르는 비탈(combat/rollingSlope.ts) → 끊긴 계단 → 카이렌. 16장의 끝.
    id: 'blocked-gully', title: '막힘', giver: 'iris', main: true, requires: 'three-lines', completeOnTarget: true, turnIn: 'kairen',
    objective: { label: '벽 밑 길 모닥불의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'plateau-foot' },
    sections: [
      { title: '등을 기대던 돌', steps: 2 },
      { title: '소리 없는 줄', steps: 2 },
      { title: '끊긴 계단', steps: 3 },
    ],
    steps: [
      { label: '벽 밑 길 모닥불의 이리스와 이야기하기', need: 1, event: 'talk', npc: 'iris', map: 'plateau-foot', lines: [
        narrate('순찰조의 모닥불', '이리스가 작은 냄비를 내려놓는다. 국에서 김이 오른다.'),
        hero('짜.'),
        line2('iris', '이리스', '안 짜.'),
        hero('…아저씨랑 똑같이 말하네.'),
        line2('iris', '이리스', '야!'),
        line2('iris', '이리스', '여기 처음 온 날 기억나? 너 벽에다 대고 소리 질렀잖아.'),
        hero('대답해 줄 줄 알았어.'),
        line2('iris', '이리스', '내가 했잖아, 대답.'),
        line2('iris', '이리스', '나 순찰 때마다 저 돌 더미에 등 기대고 밥 먹었어. 바로 뒤였네.'),
      ] },
      { label: '모닥불 북동쪽 돌 더미를 파쇄 일격으로 열기', need: 1, event: 'inspect', spot: 'gully-rocks', map: 'plateau-foot' },
      { label: '바위 그늘에 숨어 검은 떼를 골 끝까지 따라가기', need: 1, event: 'inspect', spot: 'herd-follow', map: 'dry-gully',
        reward: { xp: 5200, gold: 500 } },
      { label: '떼가 사라진 벽 밑의 발자국 살펴보기', need: 1, event: 'inspect', spot: 'small-footprint', map: 'dry-gully' },
      { label: '이리스와 함께 구르는 비탈 오르기', need: 1, event: 'kill', encounter: 'rolling-slope', map: 'dry-gully' },
      { label: '비탈 위 벽에 있는 계단 살펴보기', need: 1, event: 'inspect', spot: 'broken-stairs', map: 'dry-gully' },
      { label: '숙소의 카이렌에게 계단 물어보기', need: 1, event: 'talk', npc: 'kairen', map: 'in-graben-barracks' },
    ],
    rewardXp: 9400, rewardGold: 800,
    offer: [line2('iris', '이리스', '밤 순찰이다! 가자. 밥은 이번엔 내가 할게.')],
    reminder: [line2('iris', '이리스', '식는다. 앉아.')],
    remindersByStep: {
      iris: [
        { steps: [1, 1], lines: [line2('iris', '이리스', '저 돌 더미야. 결 보이지? 네 거 한 방이면 될걸.')] },
        { steps: [6, 6], lines: [line2('iris', '이리스', '…네가 물어봐. 나는 지도에 적힌 대로만 다녔거든.')] },
      ],
    },
    done: [
      hero('벽에 계단이 있어요. 그라벤 도장이 찍혀 있고요. 어디로 가는 길이에요?'),
      narrate('기사단 숙소', '카이렌이 한참 답하지 않는다.'),
      line2('kairen', '카이렌', '노역장입니다. 옛길입니다.'),
      line2('iris', '이리스', '순찰 지도에는 「막힘」이라고만….'),
      line2('kairen', '카이렌', '적지 못하게 되어 있습니다.'),
      hero('왜요?'),
      line2('kairen', '카이렌', '…왜인지는, 저도 묻지 않았습니다.'),
      hero('동생을 찾으면서 몇 번이나 그 벽 밑에 갔어요. 올라가는 길이 있는지 물어볼걸 그랬네요.'),
      line2('kairen', '카이렌', '물으셨다면 답했을 겁니다. …동생 일로 벽 밑에 가신다고 하셨을 때, 묻지 않으신 길이 있다는 것을 알면서도 말씀드리지 않았습니다. 그건 제 잘못입니다.'),
      narrate('기사단 숙소', '카이렌이 순찰 지도의 「막힘」 두 글자를 내려다본다.'),
      line2('kairen', '카이렌', '이번에는 묻겠습니다.'),
    ],
  },
  {
    // 서브. 반나절보다 빠른 길 (닫히지 않음): 편지 여섯 통을 돌릴 순서 짜기(story/fasterRoute.ts).
    id: 'faster-route', title: '반나절보다 빠른 길', giver: 'graben-clerk', requires: 'three-sparrows', completeOnTarget: true, turnIn: 'graben-clerk',
    objective: { label: '정오 종이 울리기 전에 편지 여섯 통을 돌릴 길 짜기', need: 1, event: 'inspect', spot: 'faster-route', map: 'graben-street' },
    steps: [
      { label: '정오 종이 울리기 전에 편지 여섯 통을 돌릴 길 짜기', need: 1, event: 'inspect', spot: 'faster-route', map: 'graben-street' },
      { label: '서기관과 이야기하기', need: 1, event: 'talk', npc: 'graben-clerk', map: 'graben-street' },
    ],
    rewardXp: 3700, rewardGold: 420, rewardItems: [{ id: 'antidote-herb', count: 3 }],
    offer: [
      line2('graben-clerk', '서기관', '여섯 통입니다. 지금까지는 반나절을 썼습니다. 그게 기한이라서요.'),
      hero('뛰면요?'),
      line2('graben-clerk', '서기관', '…뛰어 본 사람이 저뿐이라 기록이 없습니다.'),
      hero('그럼 이번에 기록을 만들죠. 길부터 짜고요.'),
    ],
    reminder: [line2('graben-clerk', '서기관', '거리 지도는 이 옆에 펴 두었습니다. 길목은 한 번씩만 지나야 빠릅니다.')],
    done: [
      line2('graben-clerk', '서기관', '종이 아직 안 울렸습니다. 이 시간에 제가 뭘 해야 하는지, 적힌 데가 없군요.'),
      hero('쉬시면 되죠.'),
      line2('graben-clerk', '서기관', '…그건 몇 번 책상입니까.'),
    ],
  },
  {
    // 서브. 물 한 통 반 (닫히지 않음): 물통 둘을 지고 야영지 비탈 오르기(story/waterYoke.ts).
    id: 'pail-and-half', title: '물 한 통 반', giver: 'hanna', requires: 'three-lines', completeOnTarget: true, turnIn: 'hanna',
    objective: { label: '물통 둘을 지고 야영지 비탈 오르기', need: 1, event: 'inspect', spot: 'water-yoke', map: 'graben-camp' },
    steps: [
      { label: '물통 둘을 지고 야영지 비탈 오르기', need: 1, event: 'inspect', spot: 'water-yoke', map: 'graben-camp' },
      { label: '한나와 이야기하기', need: 1, event: 'talk', npc: 'hanna', map: 'graben-camp' },
    ],
    rewardXp: 3700, rewardGold: 420, rewardGear: ['yoke-ring'],
    offer: [
      line2('hanna', '한나', '물 뜨러 가는 길이에요. 두 통을 떠도 올라오면 늘 한 통 반이에요.'),
      hero('반 통은요?'),
      line2('hanna', '한나', '길이 마시죠. 그래서 저 비탈만 풀이 파래요.'),
      hero('제가 져 볼게요. 물지게는 어깨에 이렇게요?'),
      line2('hanna', '한나', '발을 맞춰야 해요. 걸음이 고르면 물도 얌전하답니다.'),
    ],
    reminder: [line2('hanna', '한나', '물지게는 저 아래에 세워 뒀어요. 서두르지 말고 박자를 맞추세요.')],
    done: [
      line2('pio', '피오', '형, 두 통 다 갖고 왔어?'),
      line2('hanna', '한나', '어머, 그럼 풀은 오늘 굶네요.'),
      hero('조금은 마셨을 거예요. 오면서 몇 번 휘청했거든요.'),
      line2('hanna', '한나', '이거, 물지게 고리에서 나온 거예요. 하나가 남아서 다듬어 뒀어요. 무거운 걸 지는 사람한테 좋대요.'),
    ],
  },
  // ---------------------------------------------------------------- 3장 서브 1·2 (docs/story-chapter3.md "서브 퀘스트 (2개)", story/chapterThreeSides.ts)
  {
    // 서브 1. 아린의 화분: 강 끝의 약속을 마친 뒤(시온이 리네아의 반점을 편지로 안 뒤). 작은 단락 넷:
    // 꽃 자국의 약속 · 버들밭의 흰 꽃 · 여울가의 꽃(중간 보상) · 리네아 누나에게(우물물을 준 밤이 지나 아침으로).
    id: 'arin-flowerpot', title: '아린의 화분', giver: 'arin', requires: 'river-end-promise', completeOnTarget: true, turnIn: 'basque',
    objective: { label: '도나의 집 앞 도나에게 이야기하기', need: 1, event: 'talk', npc: 'dona' },
    sections: [
      { title: '꽃 자국의 약속', steps: 2 },
      { title: '버들밭의 흰 꽃', steps: 3 },
      { title: '여울가의 꽃', steps: 4 },
      { title: '리네아 누나에게', steps: 6 },
    ],
    steps: [
      { label: '도나의 집 앞 도나에게 이야기하기', need: 1, event: 'talk', npc: 'dona', lines: [
        donaLine('아린이 또 그 얘기를 했나 봐요. 어제 꽃삽을 들고 몰래 버들밭에 가려다 마을 어귀에서 붙잡혔어요.'),
        donaLine('사냥개는 사라졌다지만 거긴 아직 미끄럼이들이 다녀요. 아이 혼자는 안 돼요.'),
        donaLine('…저 애가 다 나은 뒤로 처음 조르는 거예요. 받은 걸 돌려주고 싶대요. 그분처럼 꽃을 심어서.'),
        donaLine('시온 씨, 번거롭겠지만 대신 다녀와 주실 수 있을까요?'),
        hero('제가 다녀올게요.'),
      ] },
      { label: '아린에게 꽃삽 빌리기', need: 1, event: 'talk', npc: 'arin', lines: [
        arinLine('진짜? 형이 가 줘? 그럼 이거 빌려줄게. 내 꽃삽!'),
        narrate('도나의 집 앞', '손잡이에 서툰 꽃 그림이 그려진 작은 꽃삽이다. 날이 반짝반짝 닦여 있다.'),
        arinLine('다친 자리 옆에 큰 그루터기가 있어. 하얀 꽃은 그 둘레에 폈었어. 뿌리째 캐야 해!'),
        hero('알았어, 네 소중한 꽃삽 안 부러지게 조심해서 캐 올게.'),
      ] },
      { label: '버들밭의 아린이 다친 자리 살펴보기', need: 1, event: 'inspect', spot: 'arin-hurt-spot', map: 'willow-field' },
      { label: '흰 꽃 둘레의 여울 미끄럼이', need: 3, event: 'kill', map: 'willow-field', monster: 'shoal-glider' },
      { label: '잿빛이 번진 흰 꽃 무더기 살펴보기', need: 1, event: 'inspect', spot: 'ashen-flowers', map: 'willow-field' },
      { label: '역참의 바스크에게 흰 꽃 피는 곳 묻기', need: 1, event: 'talk', npc: 'basque', lines: [
        hero('바스크 씨, 이 근처에 흰 꽃이 피는 데를 아세요? 버들밭 꽃은 잿빛이 번져서 캘 수가 없었어요.'),
        basqueLine('흰 꽃이라… 뱃사공들 말로는 강가 길 여울가의 순례자 표식 돌 둘레에 흰 꽃이 핀다더군. 순례자들이 지나가며 씨를 흘린다나.'),
        basqueLine('그런데 그 꽃삽, 아린 거 아니오? 그 애가 손잡이에 꽃 그림 그리는 건 온 마을이 아오.'),
        hero('네. 화분에 심을 꽃을 캐러 가요.'),
        basqueLine('허, 그 애 고집이면 말려도 소용없지. 여울가엔 까치가 많으니 반짝이는 건 꼭 쥐고 다니시오.'),
      ] },
      { label: '강가 길 표식 돌 둘레의 흰 꽃 찾기', need: 1, event: 'inspect', spot: 'mark-stone-flowers', map: 'river-road' },
      { label: '꽃삽을 물고 간 물빛 까치', need: 2, event: 'kill', map: 'river-road', monster: 'water-magpie' },
      { label: '되찾은 꽃삽으로 흰 꽃 한 포기 캐기', need: 1, event: 'inspect', spot: 'dig-white-flower', map: 'river-road',
        reward: { xp: 250, gold: 120, items: [{ id: 'antidote-herb', count: 2 }] } },
      { label: '아린과 화분에 흰 꽃 심기', need: 1, event: 'talk', npc: 'arin', lines: [
        arinLine('형! 그거 하얀 꽃이지? 진짜 가져왔다!'),
        narrate('도나의 집 앞', '아린이 집 앞에 놓아둔 이 빠진 화분에 꽃을 옮겨 심었다. 흙을 꼭꼭 누르는 손이 진지하다.'),
        arinLine('…형, 꽃이 고개를 숙였어. 아파서 그래?'),
        hero('자리를 옮겨서 놀랐나 봐. 물을 주면 괜찮을 거야.'),
        arinLine('엄마! 엄마! 꽃한테 무슨 물 줘야 해?'),
      ] },
      { label: '도나에게 꽃에 줄 물 묻기', need: 1, event: 'talk', npc: 'dona', lines: [
        donaLine('옮겨 심은 꽃은 맑은 물을 좋아해요. 마을 한가운데 우물물이 제일 맑아요. 아이들도 그 물 먹고 커요.'),
        donaLine('…고마워요, 시온 씨. 저 애가 저렇게 웃는 거, 그분이 떠나신 뒤로 오랜만에 봐요.'),
        hero('저도 기분이 좋네요. 금방 우물물 길어 올게요.'),
      ] },
      { label: '마을 우물에서 물 긷기', need: 1, event: 'inspect', spot: 'willow-well', map: 'willow-village' },
      { label: '아린과 화분에 물 주기', need: 1, event: 'talk', npc: 'arin', lines: [
        narrate('도나의 집 앞', '아린이 물뿌리개를 두 손으로 들고 화분에 조금씩 물을 붓는다.'),
        arinLine('다 마셔. 천천히.'),
        arinLine('형, 형은 왜 흰 꽃을 찾아? 치유사님 찾는다고 했잖아.'),
        hero('로웬에 리네아라는 친구가 있어. 너처럼 손등에 잿빛 점이 생겼대.'),
        arinLine('…반점 누나구나. 나도 그거 아팠어. 차갑고.'),
        arinLine('내일 아침에 꽃 일어나면, 내가 그 누나한테 그림 그려 줄게!'),
      ] },
      { label: '아침, 아린에게 가 보기', need: 1, event: 'talk', npc: 'arin', lines: [
        narrate('도나의 집 앞', '밤새 고개를 숙였던 흰 꽃이 해를 향해 꼿꼿이 고개를 들었다.'),
        arinLine('형! 봐 봐, 일어났어! 밤새 물 마셨나 봐!'),
        narrate('도나의 집 앞', '아린이 종이 두 장을 내민다. 화분의 흰 꽃과, 꽃 자국이 난 손을 흔드는 아이. 귀퉁이에는 작은 물고기가 그려져 있다.'),
        arinLine('이건 형 거. 이건 반점 누나 거. 지도 아저씨가 귀퉁이에 물고기 그려 준 거 따라 했어.'),
        arinLine('누나한테, 나도 아팠는데 다 나았다고 써 줘. 그러니까 누나도 무서워하지 말라고.'),
        hero('…응. 꼭 전할게.'),
      ] },
      { label: '역참의 바스크에게 그림 부탁하기', need: 1, event: 'talk', npc: 'basque', lines: [
        hero('바스크 씨, 이 그림을 로웬의 리네아에게 보내 주실 수 있을까요? 아린이 그렸어요.'),
        basqueLine('아린 그림이로군. 귀퉁이 물고기를 보니 렌 녀석 버릇까지 배웠네.'),
        basqueLine('로웬 쪽 상자에 넣어 두리다. 강을 따라 물안개 나루까지 내려가면, 거기서 고개 너머로 실어 가겠지.'),
        basqueLine('편지는 밀려도, 애들 그림은 먼저 보내 주더군. 다들 그렇소.'),
      ] },
    ],
    rewardXp: 400, rewardGold: 180, rewardItems: [{ id: 'arin-drawing', count: 1 }],
    offer: [
      arinLine('형! 나 비밀 하나 알려 줄까? 나 흰 꽃 심을 거야. 치유사님처럼!'),
      arinLine('다친 날 버들밭에 하얀 꽃이 잔뜩 피어 있었어. 내 손등 꽃 자국이랑 똑같이 생긴 꽃!'),
      arinLine('그거 한 포기 캐다가 화분에 키울 거야. 근데… 엄마가 안 된대.'),
      hero('그럼 엄마한테 같이 여쭤보자.'),
    ],
    reminder: [arinLine('엄마한테 얘기했어? 엄마는 집 앞에 있어!')],
    // 단계: 0 도나 · 1 아린 · 2 다친 자리 · 3 미끄럼이 · 4 꽃 무더기 · 5 바스크 · 6 표식 돌 · 7 까치 · 8 꽃 캐기
    //       9 아린(심기) · 10 도나 · 11 우물 · 12 아린(물 주기, 아침으로) · 13 아린(그림) · 14 바스크
    remindersByStep: {
      arin: [
        { steps: [2, 8], lines: [arinLine('꽃 캐 왔어? 뿌리째야, 뿌리째!')] },
        { steps: [10, 10], lines: [arinLine('엄마가 무슨 물 줘야 하는지 알 거야!')] },
        { steps: [11, 11], lines: [arinLine('우물물 떠 왔어? 꽃이 목마르대.')] },
        { steps: [14, 14], lines: [arinLine('그림 보냈어? 역참 아저씨한테 맡기면 돼!')] },
      ],
      dona: [
        { steps: [1, 1], lines: [donaLine('아린한테 가 보세요. 꽃삽을 꼭 쥐고 기다리고 있어요.')] },
        { steps: [2, 4], lines: [donaLine('버들밭은 마을 북쪽 길로 나가면 돼요. 조심하세요.')] },
        { steps: [5, 8], lines: [donaLine('버들밭 꽃이 시들었다면, 역참 바스크 씨가 다른 곳을 알지도 몰라요.')] },
        { steps: [11, 11], lines: [donaLine('우물은 마을 한가운데예요. 두레박이 있어요.')] },
      ],
      basque: [{ steps: [6, 8], lines: [basqueLine('표식 돌은 강가 길 여울가요. 까치를 조심하시오.')] }],
    },
    done: [basqueLine('그림은 내일 아침 배로 내려가오. 젖지 않게 기름종이로 싸 두었소.')],
  },
  {
    // 서브 2. 카야의 덫: 시들지 않는 정원을 마친 뒤 모닥불 곁의 카야가 준다. 작은 단락 넷:
    // 남은 덩굴 · 덫 자리로(덫에 묶인 덩굴이만 센다) · 숲 아래 샘터(뒷숲, 카야가 함께 싸운다, 샘터 버티기, 중간 보상) · 물을 돌려보내다(아침).
    id: 'kaya-snares', title: '카야의 덫', giver: 'kaya', requires: 'undying-garden', completeOnTarget: true,
    objective: { label: '모닥불 곁의 촌장 오델에게 물길 묻기', need: 1, event: 'talk', npc: 'odel' },
    sections: [
      { title: '남은 덩굴', steps: 2 },
      { title: '덫 자리로', steps: 2 },
      { title: '숲 아래 샘터', steps: 3 },
      { title: '물을 돌려보내다', steps: 3 },
    ],
    steps: [
      { label: '모닥불 곁의 촌장 오델에게 물길 묻기', need: 1, event: 'talk', npc: 'odel', lines: [
        odelLine('덩굴이가 어디서 오느냐고? …정원지기가 쓰러지던 날, 연못 물이 한꺼번에 넘쳤지.'),
        odelLine('넘친 물은 수문을 막아 둔 물길로는 못 가고, 마을 뒤 숲 아래로 빠졌네. 거기 옛 샘터가 있어. 내 할아버지 적에 쓰던 샘이지.'),
        odelLine('그 샘물은 연못으로 흘러들지 않는 아랫물이야. 연못이 넘치면 거기 고이기만 하지.'),
        hero('그럼 정원지기도 그 물은 끌어다 쓰지 못했겠네요.'),
        odelLine('그래. 하지만 숲 아래 고인 물에서는… 놈들이 다시 뭉치는 모양이군.'),
        odelLine('카야의 덫줄부터 보게. 놈들이 어느 쪽으로 오는지 거기 남아 있을 게야.'),
      ] },
      { label: '마을 북쪽 숲 가장자리의 덫줄 살펴보기', need: 1, event: 'inspect', spot: 'snare-line', map: 'pond-village' },
      { label: '덫에 묶인 물풀 덩굴이 쓰러뜨리기', need: 4, event: 'kill', map: 'pond-village', monster: 'pondweed-creeper' },
      { label: '숲 가장자리의 카야에게 알리기', need: 1, event: 'talk', npc: 'kaya', lines: [
        kayaLine('넷. 잘 몰았어. 사냥꾼 해도 되겠다.'),
        kayaLine('근데 이건 끝이 없어. 잡아도 밤이면 또 내려와. 뿌리를 봐야 해.'),
        kayaLine('촌장님 말대로 숲 아래 옛 샘터야. 같이 가. 이번엔 나도 활을 들게. 먼저 가서 숲길을 볼게.'),
        hero('알았어. 준비하는 대로 바로 따라갈게.'),
      ] },
      { label: '연못골 뒷숲의 덩굴이 자국 따라가기', need: 1, event: 'inspect', spot: 'creeper-trail', map: 'pond-backwood' },
      { label: '물풀에 막힌 옛 샘 살펴보기', need: 1, event: 'inspect', spot: 'choked-spring', map: 'pond-backwood' },
      { label: '샘에서 밀려 올라오는 덩굴이 무리 버티기', need: 1, event: 'kill', map: 'pond-backwood', encounter: 'spring-holdout',
        reward: { xp: 450, gold: 200, items: [{ id: 'slime-gel', count: 3 }] } },
      { label: '샘터의 서쪽 물꼬 트기', need: 1, event: 'inspect', spot: 'outlet-west', map: 'pond-backwood' },
      { label: '샘터의 동쪽 물꼬 트기', need: 1, event: 'inspect', spot: 'outlet-east', map: 'pond-backwood' },
      { label: '아침, 모닥불 곁의 카야와 이야기하기', need: 1, event: 'talk', npc: 'kaya', lines: [
        narrate('오델의 집 앞 모닥불', '아침. 카야가 모닥불 곁에서 젖은 덫을 말리며 낡은 물통을 만지작거린다.'),
        kayaLine('밤새 밭고랑이 조용했어. 열하루 만에 처음 푹 잤어.'),
        kayaLine('…혼자 깨어 있던 열흘 동안, 밤마다 생각했어. 나도 그 우물물 한 모금만 마시면 저 사람들처럼 안 아플 텐데.'),
        kayaLine('물통을 몇 번이나 우물에 담그려다 말았어. 아버지가 쓰던 물통이야. 사냥 나가면 마을 물 말고 이것만 마시라고 하셨거든.'),
        hero('…그래서 너만 깨어 있었구나.'),
        kayaLine('응. 그 말 하나 지키느라.'),
        kayaLine('너도 누굴 찾으러 가는 거지? 하얀 샘 말고. 눈빛이 그래.'),
        hero('…동생. 시아야. 검은 짐승 떼가 데려갔어.'),
        kayaLine('그럼 멈추지 마. 멈춰 있으면 안 아픈 대신 아무 데도 못 가. 여기 사람들이 그랬잖아.'),
        narrate('오델의 집 앞 모닥불', '카야가 활 끝에 매어 두었던 깃털 장식을 풀어 시온에게 내밀었다.'),
        kayaLine('사냥꾼 표식이야. 이걸 단 사람은 숲에서 길을 잃지 않는대. …난 여기 남아서 숲을 지킬게. 너는 가.'),
      ] },
    ],
    rewardXp: 600, rewardGold: 250, rewardGear: ['kaya-feather'],
    offer: [
      kayaLine('시온. 아직 이 근처에 있으면, 하나 부탁해도 돼?'),
      kayaLine('밤마다 밭고랑에 물풀 덩굴이가 기어들어. 정원지기는 쓰러졌는데, 덩굴이는 아직 어디선가 내려와.'),
      kayaLine('마을 북쪽 숲 가장자리에 덫줄을 쳐 놨는데 아침마다 끊겨 있어. 어디서 오는지 같이 찾아 줘.'),
      hero('그래, 같이 찾자.'),
      kayaLine('이 둘레 물길은 촌장님이 제일 잘 아셔. 먼저 여쭤보자.'),
    ],
    reminder: [kayaLine('촌장님한테 먼저 물어보자. 모닥불 곁에 계셔.')],
    // 단계: 0 오델 · 1 덫줄 · 2 덫 사냥 · 3 카야 · 4 덩굴이 자국 · 5 막힌 샘 · 6 샘터 버티기 · 7 서쪽 물꼬 · 8 동쪽 물꼬(아침으로) · 9 카야
    remindersByStep: {
      kaya: [
        { steps: [1, 1], lines: [kayaLine('덫줄은 여기 숲 가장자리야. 끊긴 자리를 봐 줘.')] },
        { steps: [2, 2], lines: [kayaLine('덫 쪽으로 몰아. 묶여서 굳었을 때 쳐. 그냥 치면 흩어졌다 다시 뭉쳐.')] },
      ],
      odel: [
        { steps: [1, 3], lines: [odelLine('덫줄은 마을 북쪽 숲 가장자리일세. 카야가 거기 있을 게야.')] },
        { steps: [4, 8], lines: [odelLine('옛 샘터는 뒷숲 깊은 곳이야. 마을 북쪽 숲길로 올라가게. 카야를 믿게.')] },
      ],
    },
    done: [kayaLine('조심해서 가. …다음에 오면 덫 놓는 법 가르쳐 줄게.')],
  },
  // ---------------------------------------------------------------- 5장 서브 퀘스트 1~2 (story/chapterFiveSides.ts)
  // 「흐려진 샘」을 마친 뒤에 받는다(미렐이 정원지기의 흰 꽃잎이 제 것이었다는 걸 안 뒤). 닫히지 않는다.
  {
    // 서브 1. 손등의 흰 꽃: 순회 치유 때 미렐에게 나은 사람들의 감사 편지 묶음을 전하고 답장을 받아 온다.
    id: 'white-flower-letters', title: '손등의 흰 꽃', giver: 'tessa', requires: 'clouded-spring', completeOnTarget: true, turnIn: 'tessa',
    objective: { label: '치유원 마당의 미렐에게 편지 묶음 전하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice' },
    sections: [
      { title: '편지 묶음', steps: 2 },
      { title: '답장', steps: 2 },
    ],
    // 단계: 0 미렐(편지 묶음) · 1 원장(종이) · 2 미렐(답장) · 3 테사
    steps: [
      { label: '치유원 마당의 미렐에게 편지 묶음 전하기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice', lines: [
        hero('미렐 님, 성읍 여관 앞의 테사 씨가 전해 달래요. 버들목이랑 연못골 사람들이 쓴 편지래요.'),
        mirelLine('편지요? 저한테요?'),
        { ...narrate('하얀 샘 치유원', '미렐이 노끈을 풀고 한 장씩 펼친다. 삐뚤빼뚤한 아이 글씨, 꾹꾹 눌러 쓴 노인의 글씨. 손등에 꽃 자국이 생긴 뒤로 다시 빨래를 한다는 이야기, 다시 걷게 됐다는 이야기.'), illustration: 'flower-thank-you-letters' },
        mirelLine('…아린이에요. 버들목의 아린. 화분에 흰 꽃을 심을 거래요. 저처럼.'),
        narrate('하얀 샘 치유원', '미렐이 웃으며 다음 장을 넘긴다. 그러다 한 장에서 손이 멈춘다. 연못골이라고 적힌 편지 몇 장.'),
        mirelLine('…연못골 분들이네요. 순회 때 두고 간 흰 꽃잎을 아이들이 아직도 이야기한다고. 물길이 다시 맑아졌대요.'),
        narrate('하얀 샘 치유원', '미렐은 그 편지들을 한참 내려다보다, 맨 위에 가지런히 올려놓는다.'),
        mirelLine('답장을 쓸게요. 한 분도 빠짐없이. …시온 씨, 원장님께 종이를 좀 얻어다 주실래요? 제 건 벌써 다 썼거든요.'),
        hero('네, 원장님께 바로 다녀올게요.'),
      ], linesIf: [{ ifDone: 'arin-flowerpot', lines: [
        hero('미렐 님, 성읍 여관 앞의 테사 씨가 전해 달래요. 버들목이랑 연못골 사람들이 쓴 편지래요.'),
        mirelLine('편지요? 저한테요?'),
        { ...narrate('하얀 샘 치유원', '미렐이 노끈을 풀고 한 장씩 펼친다. 삐뚤빼뚤한 아이 글씨, 꾹꾹 눌러 쓴 노인의 글씨. 손등에 꽃 자국이 생긴 뒤로 다시 빨래를 한다는 이야기, 다시 걷게 됐다는 이야기.'), illustration: 'flower-thank-you-letters' },
        mirelLine('…아린이에요. 버들목의 아린. 화분에 흰 꽃을 심었대요. 저처럼.'),
        narrate('하얀 샘 치유원', '미렐이 웃으며 다음 장을 넘긴다. 그러다 한 장에서 손이 멈춘다. 연못골이라고 적힌 편지 몇 장.'),
        mirelLine('…연못골 분들이네요. 순회 때 두고 간 흰 꽃잎을 아이들이 아직도 이야기한다고. 물길이 다시 맑아졌대요.'),
        narrate('하얀 샘 치유원', '미렐은 그 편지들을 한참 내려다보다, 맨 위에 가지런히 올려놓는다.'),
        mirelLine('답장을 쓸게요. 한 분도 빠짐없이. …시온 씨, 원장님께 종이를 좀 얻어다 주실래요? 제 건 벌써 다 썼거든요.'),
        hero('네, 원장님께 바로 다녀올게요.'),
      ] }] },
      { label: '수녀 원장에게 답장 쓸 종이 얻기', need: 1, event: 'talk', npc: 'lily-abbess', map: 'white-spring-hospice', lines: [
        abbessLine('종이요? 미렐이 또 답장을 쓴다고 하던가요.'),
        { ...narrate('하얀 샘 치유원', '원장이 품에서 묶인 종이 한 다발을 꺼낸다. 이미 미렐 몫으로 챙겨 둔 듯하다.'), illustration: 'flower-writing-paper' },
        abbessLine('저 아이는 받은 편지를 하나도 버리지 않아요. 약초실 구석 상자에 다 넣어 둔답니다. 순회를 다녀온 해마다 상자가 하나씩 늘었지요.'),
        abbessLine('힘든 날 밤이면 그 상자를 열어 본답니다. 자기가 붙잡아 준 사람들이 아직 살아서 빨래를 하고 밭을 매는 걸 읽으면서요.'),
        hero('…그 편지들이 미렐 님한테 큰 힘이 되나 봐요.'),
        abbessLine('그렇지요. …가져다주세요. 오늘은 일찍 재우기 틀렸네요.'),
      ] },
      { label: '미렐에게 답장 묶음 받기', need: 1, event: 'talk', npc: 'mirel', map: 'white-spring-hospice', lines: [
        { ...narrate('하얀 샘 치유원', '한나절 뒤. 미렐의 눈가가 조금 붉다. 흰 실로 묶은 답장 묶음을 내민다.'), illustration: 'flower-replies' },
        mirelLine('다 썼어요. 버들목 분들 것은 짧게, 아린이 것은 그림도 하나 그려서.'),
        mirelLine('연못골 분들께는… 조금 길게 썼어요. 제 꽃잎 이야기를요. 미안하다고, 그래도 다시 우물가에서 웃어 주셔서 고맙다고.'),
        hero('잘 전할게요.'),
        mirelLine('테사 씨께는 따로 한 장 더 넣었어요. 빨래터 물이 차가우면 손등 꽃 자국이 시릴 거라고, 그럴 땐 따뜻한 물에 먼저 담그시라고.'),
      ] },
      { label: '성읍 여관 앞의 테사에게 답장 전하기', need: 1, event: 'talk', npc: 'tessa', map: 'white-spring-town' },
    ],
    rewardXp: 900, rewardGold: 300, rewardItems: [{ id: 'flower-mark-letter', count: 1 }],
    offer: [
      tessaLine('저기요, 혹시… 치유원에 들어가 보셨어요? 미렐 님을 뵐 수 있는 분이에요?'),
      { ...narrate('하얀 샘 성읍', '여관 앞 화톳불 곁의 아낙이 노끈으로 묶은 편지 묶음을 끌어안고 있다. 손등에 흰 꽃 모양 자국이 희미하게 남아 있다.'), illustration: 'flower-thank-you-letters' },
      tessaLine('버들목에서 온 테사예요. 순회 치유 때 미렐 님 손에 나은 사람이죠. 이 자국이 그때 생겼어요.'),
      tessaLine('마을 사람들이 고맙다는 편지를 모았어요. 연못골 사람들 것도 같이요. 그런데 줄이 너무 길어서 사흘째 문 앞까지도 못 가요.'),
      tessaLine('대신 전해 주실 수 있을까요? 미렐 님은 줄에서 손을 못 떼시니까, 편지라도요.'),
      hero('물론이죠. 치유원에 올라가는 길에 꼭 전해 드릴게요.'),
    ],
    reminder: [tessaLine('편지, 미렐 님께 꼭 전해 주세요.')],
    remindersByStep: {
      mirel: [{ steps: [1, 1], lines: [mirelLine('원장님이 종이를 아껴 두셨을 거예요. 늘 제 몫을 따로 챙기시거든요.')] }],
      tessa: [{ steps: [1, 2], lines: [tessaLine('미렐 님이 읽으셨대요? …다행이다. 답장은 기대 안 했는데.')] }],
    },
    done: [
      hero('테사 씨, 미렐 님 답장이에요. 한 분도 빠짐없이 쓰셨대요.'),
      { ...narrate('하얀 샘 성읍', '테사가 흰 실을 풀고 자기 이름이 적힌 한 장을 찾아 읽는다. 읽다가 손등을 쓰다듬는다.'), illustration: 'flower-replies' },
      tessaLine('…따뜻한 물에 먼저 담그라고. 이런 것까지 기억하셨네.'),
      tessaLine('버들목에 돌아가면 빨래터에서 소리 내서 읽어 줄 거예요. 연못골 사람들 것은 제가 직접 가져다줄게요.'),
      { ...narrate('하얀 샘 성읍', '테사가 품에서 종이 한 장을 꺼내 손등의 꽃 자국 위에 먹을 묻혀 꾹 누른 다음 시온에게 건넨다.'), illustration: 'flower-mark-letter' },
      tessaLine('편지를 날라 준 사람에게 쓰는 편지예요. 별건 아니지만… 저희 마을 식으로 고맙다는 뜻이에요.'),
      hero('…소중한 선물이네요. 고맙습니다, 테사 씨. 돌아가시는 길 조심하세요.'),
    ],
  },
  {
    // 서브 2. 백합 수도회의 약초밭: 성읍 동문 밖 약초밭의 권속을 쫓고, 시든 이랑과 옛 돌등을 살핀다. 받으면 동문이 열린다.
    // 원장의 말로 수도회가 성읍(교단)보다 먼저 있던, 손과 약초로 사람을 돌보던 모임임을 보여 주고, 미렐의 유대 퀘스트 「꺼진 백합등」의 씨앗을 둔다.
    id: 'abbess-herb-garden', title: '백합 수도회의 약초밭', giver: 'lily-abbess', requires: 'clouded-spring', completeOnTarget: true, turnIn: 'lily-abbess',
    objective: { label: '약초밭을 갉는 권속 쫓기', need: 3, event: 'kill', map: 'lily-herb-garden' },
    sections: [
      { title: '갉힌 밭', steps: 2 },
      { title: '옛 돌등', steps: 2 },
    ],
    // 단계: 0 권속 셋 · 1 시든 이랑 · 2 옛 돌등 · 3 원장
    steps: [
      { label: '약초밭을 갉는 권속 쫓기', need: 3, event: 'kill', map: 'lily-herb-garden' },
      { label: '약초밭의 시든 이랑 살펴보기', need: 1, event: 'inspect', spot: 'withered-rows', map: 'lily-herb-garden' },
      { label: '동쪽 밭둑의 옛 돌등 살펴보기', need: 1, event: 'inspect', spot: 'old-lily-lamp', map: 'lily-herb-garden' },
      { label: '치유원 마당의 수녀 원장에게 알리기', need: 1, event: 'talk', npc: 'lily-abbess', map: 'white-spring-hospice' },
    ],
    rewardXp: 1000, rewardGold: 320, rewardItems: [{ id: 'antidote-herb', count: 3 }],
    offer: [
      abbessLine('시온 님, 부탁 하나 해도 될까요? 성읍 동문 밖에 수도회 약초밭이 있답니다.'),
      abbessLine('요 며칠 밭을 갉는 것들이 나온다네요. 샘물이 흐릴 때 물길을 타고 내려온 모양이에요. 수녀들이 무서워서 나가질 못해요.'),
      abbessLine('미렐이 쓰는 약초도 거기서 나온답니다. 손만으로는 다 못 하니, 약초로 덜어 주는 거지요.'),
      abbessLine('그것들을 쫓고, 밭이 어떤지 한번 봐 주세요. 광장 동쪽 끝으로 나가면 바로예요.'),
      hero('알겠어요, 원장님. 제가 다녀와서 밭 상태까지 살펴볼게요.'),
    ],
    reminder: [abbessLine('약초밭은 성읍 동문 밖이에요.')],
    remindersByStep: {
      'lily-abbess': [{ steps: [0, 2], lines: [abbessLine('약초밭은 성읍 동문 밖이에요. 밭둑 끝까지 한번 둘러봐 주세요.')] }],
    },
    done: [
      hero('갉아 먹던 것들은 쫓았어요. 아래쪽 이랑 둘은 시들었는데, 흙 속에 샘의 근원에서 본 검은 뿌리털이 엉켜 있었어요. 다 걷어 냈고요.'),
      abbessLine('흐린 물을 받아 쓰던 동안 번졌군요. 뿌리털을 걷었으면 다음 비에 다시 싹이 날 거예요. 고마워요.'),
      hero('그리고 동쪽 밭둑에 오래된 돌등이 있던데요. 백합이 새겨진.'),
      abbessLine('…아, 그 등. 그걸 보셨군요.'),
      abbessLine('이 성읍이 서기 전부터 우리 수도회는 있었답니다. 손과 약초로 앓는 이를 돌보던 수녀들의 모임이었지요. 지금처럼 큰 문도, 줄도 없던 때예요.'),
      abbessLine('그때는 저런 등에 불을 켜 두고, 밤길에 찾아오는 앓는 이를 맞았다고 해요. 그 불은 오래전에 꺼졌고요.'),
      hero('그때부터 계속 사람을 돌보셨군요…'),
      abbessLine('하얀 샘 뒤 산속에는 그 무렵의 옛 수도원 터가 있답니다. 지금은 봉해져 아무도 가지 않아요. 미렐은 어려서부터 거기 한번 가 보고 싶다고 조르곤 했지요.'),
      abbessLine('…이건 약초밭에서 딴 해독초예요. 길이 머니 챙겨 가세요.'),
      hero('고맙습니다, 원장님. 잘 챙겨 둘게요.'),
    ],
  },
  // ---------------------------------------------------------------- 4장 서브 퀘스트 1~2 (story/chapterFourSides.ts)
  // 행렬이 재너미 역참에 자리를 잡은 뒤(역참의 정보상 단계 5)부터 받고, 행렬이 역참을 떠나면(서리 수레 단계 1) 더는 받지 않는다.
  {
    id: 'wooden-sword', title: '목검 하나', giver: 'bram', turnIn: 'pio', completeOnTarget: true,
    requiresStep: { quest: 'station-informant', minStep: 5 }, closesAt: { quest: 'frost-cart', step: 1 },
    objective: { label: '우물가의 피오와 이야기하기', need: 1, event: 'talk', npc: 'pio' },
    sections: [
      { title: '막대기 칼', steps: 1 },
      { title: '물푸레 가지', steps: 3 },
      { title: '마당의 칼', steps: 2 },
    ],
    // 단계: 0 피오 · 1 토마 · 2 두더지 둘 · 3 마른 물푸레 · 4 브람 · 5 피오
    steps: [
      { label: '우물가의 피오와 이야기하기', need: 1, event: 'talk', npc: 'pio', lines: [
        pioLine('형! 봐 봐, 이렇게 휘두르면— 이얍!'),
        narrate('재너미 역참', '막대기가 휘청 꺾여 눈 위로 날아간다.'),
        pioLine('…또 부러졌다. 이걸로 벌써 세 번째야.'),
        hero('브람 씨가 목검을 하나 깎아 주신대. 나무는 내가 구해 올게.'),
        pioLine('진짜? 브람 아저씨가? …나 혼나는 줄 알았는데.'),
      ] },
      { label: '마구간 곁의 토마에게 나무 묻기', need: 1, event: 'talk', npc: 'toma', lines: [
        hero('토마 씨, 목검을 깎으려는데 어떤 나무가 좋을까요?'),
        tomaLine('목검? 하하, 피오 녀석이구먼. 수레 바퀴살 깎는 나무가 곧 목검 나무지.'),
        tomaLine('마른 물푸레가 제일 단단하지. 서릿재 고갯길 남쪽 비탈에 잎 다 떨군 놈이 하나 서 있소. 행렬이 올라올 때 보았소.'),
        tomaLine('다만 그 둘레 눈밭에 두더지 놈들이 굴을 팠더군. 발밑 조심하시오.'),
      ] },
      { label: '마른 물푸레 둘레의 눈더미 두더지', need: 2, event: 'kill', map: 'frost-ridge-road', monster: 'snow-mole' },
      { label: '서릿재 고갯길의 마른 물푸레 가지 꺾기', need: 1, event: 'inspect', spot: 'dry-ash', map: 'frost-ridge-road',
        reward: { xp: 400, gold: 90 } },
      { label: '역참의 브람에게 가지 건네기', need: 1, event: 'talk', npc: 'bram', lines: [
        hero('브람 씨, 마른 물푸레요. 토마 씨가 이게 제일 단단하대요.'),
        narrate('재너미 역참', '브람이 가지를 받아 결을 손가락으로 쓸어 본다. 아무 말 없이 허리춤의 단검을 꺼낸다.'),
        narrate('재너미 역참', '마당 한쪽에 앉아 깎기 시작한다. 껍질이 벗겨지고, 칼날 모양이 드러나고, 손잡이에 낡은 천이 감긴다. 브람은 끝까지 한마디도 하지 않는다.', 'bram-woodcarving'),
        bramLine('…네가 줘라.'),
      ] },
      { label: '우물가의 피오에게 목검 건네기', need: 1, event: 'talk', npc: 'pio', lines: [
        hero('피오, 받아. 브람 씨가 깎으셨어.'),
        pioLine('…이거, 진짜 칼 같아! 형, 형 칼처럼 휘둘러 볼게!'),
        narrate('재너미 역참', '피오가 목검을 머리 위로 치켜든다. 시온이 무릎을 굽혀 피오의 발을 벌려 주고, 손목을 잡아 칼끝을 세워 준다.', 'pio-wooden-sword-guard'),
        narrate('재너미 역참', '수레 곁에서 브람이 그 모습을 지켜본다. 잠시 머뭇거리다 낮게 한마디를 던진다.'),
        bramLine('칼은 사람을 지키라고 있는 거다.'),
        narrate('재너미 역참', '브람은 그 말만 하고 수레 쪽으로 돌아선다. 피오가 그 등을 한참 바라보다, 다시 자세를 잡는다.', 'pio-wooden-sword-guard'),
        pioLine('형, 이거 받아. 아까 주운 나무토막에 내가 새긴 거야. …형 얼굴인데, 좀 이상하게 됐어.'),
      ] },
    ],
    rewardXp: 700, rewardGold: 160, rewardItems: [{ id: 'pio-carving', count: 1 }],
    offer: [
      narrate('재너미 역참', '우물가에서 피오가 막대기를 휘두른다. 위로, 옆으로, 앞으로. 결투 때 본 칼을 흉내 내는 모양이다.', 'pio-branch-practice'),
      bramLine('…봤냐. 저 녀석, 아침부터 저러고 있다.'),
      bramLine('막대기로 저러다간 손바닥이 다 까진다. 제대로 된 걸 하나 깎아 주자. 나무는 네가 구해 와.'),
      hero('목검이요? 좋아요. 피오한테 먼저 말해 볼게요.'),
    ],
    reminder: [bramLine('나무는 네가 구해 와. 깎는 건 내가 한다.')],
    remindersByStep: {
      bram: [
        { steps: [0, 0], lines: [bramLine('피오한테 먼저 가 봐라. 우물가에 있다.')] },
        { steps: [1, 3], lines: [bramLine('나무는 네가 구해 와. 깎는 건 내가 한다.')] },
        { steps: [5, 5], lines: [bramLine('…네가 줘라. 나는 됐다.')] },
      ],
      pio: [{ steps: [1, 4], lines: [pioLine('형, 나무 구했어? 나 막대기로 연습하면서 기다릴게!')] }],
      toma: [{ steps: [2, 3], lines: [tomaLine('남쪽 비탈의 잎 다 떨군 물푸레요. 두드려 보면 쇠처럼 울지.')] }],
    },
    done: [pioLine('내일도 연습할 거야. 형이 봐 줘!')],
  },
  {
    id: 'scattered-names', title: '흩어진 이름', giver: 'orsa', completeOnTarget: true,
    requiresStep: { quest: 'station-informant', minStep: 5 }, closesAt: { quest: 'frost-cart', step: 1 },
    objective: { label: '역참지기 고드에게 도착 장부 묻기', need: 1, event: 'talk', npc: 'gord' },
    sections: [
      { title: '빈 칸', steps: 1 },
      { title: '고갯길의 둘', steps: 4 },
      { title: '역참의 둘', steps: 2 },
      { title: '다시 쓴 이름', steps: 1 },
    ],
    // 단계: 0 고드 · 1 바위 틈의 늑대 둘 · 2 갇힌 노인 · 3 소나무의 늑대 셋 · 4 숨은 소년 · 5 주막 주인 (신발값) · 6 염소 찾던 소녀 · 7 오르사
    steps: [
      { label: '역참지기 고드에게 도착 장부 묻기', need: 1, event: 'talk', npc: 'gord', lines: [
        hero('고드 씨, 오르사 씨 명부에 소식 없는 이름이 넷 있어요. 역참 장부에 혹시 적혀 있나요?'),
        gordLine('도착 장부라. …행렬 서른 대 말고 따로 적힌 이름은 없구먼. 그래도 말없이 들어와 있을 수는 있지.'),
        gordLine('고갯길에서 처진 거라면 길가 바위 틈이나 큰 나무 밑을 보게. 늑대가 돌면 사람은 좁은 데로 숨거든.'),
        gordLine('그리고 어젯밤 주막에서 빵값 대신 신발을 내놓은 사내가 있었다더군. 여자애 하나는 염소를 부르며 북쪽 비탈로 올라가는 걸 본 사람이 있고.'),
        hero('고갯길 둘부터 찾을게요.'),
      ] },
      { label: '고갯길 바위 틈 둘레의 서리 늑대', need: 2, event: 'kill', map: 'frost-ridge-road', monster: 'frost-wolf' },
      { label: '바위 틈에 갇힌 노인 꺼내기', need: 1, event: 'inspect', spot: 'ravine-elder', map: 'frost-ridge-road' },
      { label: '속 빈 소나무 둘레의 서리 늑대', need: 3, event: 'kill', map: 'frost-ridge-road', monster: 'frost-wolf' },
      { label: '속 빈 소나무에 숨은 소년 찾기', need: 1, event: 'inspect', spot: 'hollow-pine', map: 'frost-ridge-road',
        reward: { xp: 500, gold: 120 } },
      { label: '주막에서 수레꾼의 신발 되찾기 (40골드)', need: 1, event: 'talk', npc: 'tavern-keeper', cost: 40,
        purchase: { title: '신발 되찾기', text: '수레꾼이 빵값으로 내놓은 신발을 주막 주인에게서 되산다.', what: '신발값' }, lines: [
        narrate('재너미 주막', '주막 구석, 맨발에 헝겊을 감은 사내가 빈 국그릇만 붙들고 앉아 있다.', 'shoeless-teamster'),
        hero('행렬의 수레꾼이시죠? 오르사 씨가 찾으세요.'),
        narrate('수레꾼', '…명부에서 날 지우라고 하시오. 빵값으로 신발을 팔았소. 맨발로 행렬에 돌아갈 낯이 없소.', 'shoeless-teamster'),
        keeperLine('그 신발, 아직 내가 갖고 있소. 값만 치르면 돌려주지. 나도 장사는 해야 해서.'),
        narrate('재너미 주막', '시온이 값을 치르자 주막 주인이 계산대 밑에서 낡은 가죽 신을 꺼내 사내 앞에 놓는다.'),
        narrate('수레꾼', '…고맙소. 오르사에게 가서, 내 이름 지우지 말라고 하겠소.'),
      ] },
      { label: '역참 북쪽 비탈 어귀에서 염소 찾던 소녀 찾기', need: 1, event: 'inspect', spot: 'goat-girl', map: 'jaeneomi-station' },
      { label: '헛간 처마 밑의 오르사에게 돌아가기', need: 1, event: 'talk', npc: 'orsa', lines: [
        hero('오르사 씨, 넷 다 찾았어요. 할아버지는 바위 틈에, 아이는 속 빈 소나무에, 수레꾼 아저씨는 주막에, 염소 키우는 아이는 북쪽 비탈에요.'),
        narrate('재너미 역참', '오르사가 명부를 펼쳐 네 이름 옆에 붓끝으로 작은 점을 하나씩 찍는다.'),
        orsaLine('이 점은 "다시 만났다"는 표시라오. 늑대가 다녀간 뒤로는 붓을 대지 못했지. 혹시 지워야 할까 봐.'),
        orsaLine('명부는 살아 있는 사람만 적는 거라오. 그러니 이 넷은 오늘 다시 적은 게지.'),
        orsaLine('이건 젊은이 몫이오. 그 넷의 이름을 한 장에 옮겨 적었소. 길에서 독 오른 데 쓰라고 해독초도 몇 줄기 싸 두었다오.'),
      ] },
    ],
    rewardXp: 900, rewardGold: 200, rewardItems: [{ id: 'antidote-herb', count: 2 }, { id: 'orsa-ledger-page', count: 1 }],
    offer: [
      orsaLine('젊은이. 잠깐 이 명부 좀 보겠소.'),
      narrate('재너미 역참', '오르사가 낡은 명부를 펼친다. 빼곡한 이름들 사이, 네 줄 옆이 비어 있다.'),
      orsaLine('늑대 습격 뒤로 소식이 없는 이름 넷이오. 고갯길에서 처진 노인 하나, 사내아이 하나, 수레꾼 하나, 염소 키우는 계집아이 하나.'),
      orsaLine('살았는지 죽었는지도 모르고 그냥 갈 수는 없잖소. 나는 이 빈칸 때문에 잠을 못 잔다오.'),
      hero('찾아볼게요. 어디서부터 볼까요?'),
      orsaLine('역참지기 고드에게 먼저 물어보시오. 역참에 들어온 사람은 다 그 장부에 적히니까.'),
    ],
    reminder: [orsaLine('고갯길 둘, 역참 둘. 이름 넷이오. 서두르지 말고, 빠뜨리지만 마시오.')],
    remindersByStep: {
      gord: [{ steps: [1, 6], lines: [gordLine('고갯길은 길가 바위 틈과 큰 나무 밑. 주막엔 맨발인 사내, 북쪽 비탈 어귀엔 염소 찾는 애.')] }],
    },
    done: [orsaLine('그 넷부터 뜨거운 국을 먹여야겠구먼. …고맙소, 젊은이.')],
  },
  // ---------------------------------------------------------------- 2장 서브 퀘스트 1~3
  {
    // 1. 리네아의 첫 잉크: 떠날 채비에서 리네아를 만난 뒤(step 3 이상). 일지를 쓸 잉크와 공책을 메리나에게 받아다 준다.
    id: 'linea-ink', title: '리네아의 첫 잉크', giver: 'linea', requires: 'fern-cart', requiresStep: { quest: 'farewell', minStep: 3 }, completeOnTarget: true,
    // 버들목에서 읽는 리네아의 편지에는 이미 매일 일지를 쓴다고 적혀 있다: 그때까지 받지 않았으면 닫히고,
    // 받아 둔 채 늦게 전하면 새로 시작하는 공책이 아니라 다 써 가는 공책의 다음 권이 된다.
    closesAt: LINEA_KEEPS_DIARY,
    objective: { label: '잡화점의 메리나에게 잉크와 공책 받기', need: 1, event: 'talk', npc: 'merina' },
    steps: [
      { label: '잡화점의 메리나에게 잉크와 공책 받기', need: 1, event: 'talk', npc: 'merina', lines: [
        hero('메리나 아주머니, 리네아가 일지를 쓸 잉크와 공책을 부탁했어요.'),
        line('merina', '메리나', '리네아가? 몸도 성치 않은데 기특하기도 하지. 제일 좋은 걸로 줄게.'),
        line('merina', '메리나', '값은 됐어. 다 나으면 가게에 얼굴이나 비추라고 전해 줘.')],
      linesIf: [{ ifReached: LINEA_KEEPS_DIARY, lines: [
        hero('메리나 아주머니, 리네아가 일지를 쓸 잉크와 공책을 부탁했어요.'),
        line('merina', '메리나', '지난번에 갖다준 공책을 벌써 다 써 간대? 기특하기도 하지. 이번엔 더 두꺼운 걸로 줄게.'),
        line('merina', '메리나', '값은 됐어. 다 나으면 가게에 얼굴이나 비추라고 전해 줘.')] }] },
      { label: '리네아에게 잉크와 공책 건네기', need: 1, event: 'talk', npc: 'linea', lines: [
        line('linea', '리네아', '와, 새 공책이다. 잉크 냄새도 좋다.'),
        line('linea', '리네아', '아픈 동안 매일 어떤지 적어 둘게. 에일라 선생님이 그러면 낫는 걸 빨리 알 수 있대.'),
        line('linea', '리네아', '…그리고 이건 시온 거. 공책 뒤에서 몇 장 떼었어. 가는 곳마다 한 장씩 편지 써 줘.'),
        hero('편지라니. …알았어. 꼭 쓸게.')],
      linesIf: [{ ifReached: LINEA_KEEPS_DIARY, lines: [
        line('linea', '리네아', '와, 새 공책이다. 마침 쓰던 게 몇 장 안 남았었는데.'),
        line('linea', '리네아', '하루도 안 빼먹고 적고 있거든. 에일라 선생님이 그걸 보면 어제랑 뭐가 다른지 금방 안대.'),
        line('linea', '리네아', '…그리고 이건 시온 거. 새 공책 뒤에서 몇 장 떼었어. 또 멀리 가게 되면, 가는 곳마다 한 장씩 편지 써 줘.'),
        hero('편지라니. …알았어. 꼭 쓸게.')] }] },
    ],
    rewardXp: 30, rewardGold: 20, rewardItems: [{ id: 'linea-letter-paper', count: 1 }],
    offer: [
      line('linea', '리네아', '시온, 부탁 하나만 해도 돼? 누워만 있으니까 하루가 어떻게 가는지 모르겠어.'),
      line('linea', '리네아', '일지를 써 보려고. 메리나 아주머니 가게에서 잉크랑 공책 좀 받아다 줄래?'),
      hero('그 정도야 금방이지. 다녀올게.'),
    ],
    reminder: [line('linea', '리네아', '메리나 아주머니 잡화점이야. 잉크는 너무 진하지 않은 걸로!')],
    done: [line('linea', '리네아', '첫 장에는 오늘 날씨부터 적을래. …맑음, 시온이 잉크를 구해 옴.')],
  },
  {
    // 2. 행상인의 짐: 남문의 수레 뒤. 나방에 삭은 수레 덮개를 갈 천을 메리나에게 받아 온다. 끝나면 수레가 고쳐진다.
    id: 'fern-cover', title: '행상인의 짐', giver: 'fern', requires: 'fern-cart', completeOnTarget: true,
    objective: { label: '잡화점의 메리나에게 수레 덮개 천 받기', need: 1, event: 'talk', npc: 'merina' },
    steps: [
      { label: '잡화점의 메리나에게 수레 덮개 천 받기', need: 1, event: 'talk', npc: 'merina', lines: [
        hero('페른 아저씨가 수레 덮개를 갈 천을 찾는데요. 값은 미리 받아 왔어요.'),
        line('merina', '메리나', '수레 덮개라… 비 안 새는 기름 먹인 천이 한 필 있지. 무거우니 조심해서 들고 가.')] },
      { label: '페른에게 덮개 천 가져다주기', need: 1, event: 'talk', npc: 'fern', lines: [
        fern('오, 기름 먹인 천이로군! 튼튼해 보이네.'),
        { speaker: '페른의 수레', text: '페른과 함께 삭은 덮개를 걷어 내고 새 천을 팽팽하게 씌웠다. 수레가 몰라보게 말끔해졌다.' },
        fern('짐이 다 젖을까 봐 밤마다 마음을 졸였거든. 이제 비가 와도 끄떡없겠어.')],
      // 6~8장에는 페른이 강 건너로 물건을 떼러 가 있어, 수레를 맡은 테온이 천을 받는다.
      standIn: { since: { quest: 'return-square', step: 5 }, until: 'one-lantern', npc: 'teon', label: '페른의 수레를 맡은 테온에게 덮개 천 가져다주기',
        lines: [
          line('teon', '테온', '그거 페른 아저씨가 부탁한 천이지? 아저씨는 강 건너로 물건 떼러 갔어. 수레는 내가 맡아 두고 있고.'),
          { speaker: '페른의 수레', text: '테온과 함께 삭은 덮개를 걷어 내고 새 천을 팽팽하게 씌웠다. 수레가 몰라보게 말끔해졌다.' },
          line('teon', '테온', '아저씨가 돌아와서 보면 깜짝 놀라겠다.')],
        done: [line('teon', '테온', '아, 이거 받아. 네가 천을 가져오면 전해 달라고 아저씨가 수고비를 맡기고 갔어.')] } },
    ],
    rewardXp: 35, rewardGold: 40,
    offer: [
      fern('나방 놈들이 덮개를 다 갉아 놨어. 이대로 비라도 오면 물건이 다 젖는다니까.'),
      fern('마을 잡화점에 튼튼한 천이 있을까? 값은 내가 줄 테니 한 필만 받아다 주겠나?'),
      hero('메리나 아주머니 가게에 가 볼게요.'),
    ],
    reminder: [fern('잡화점 메리나 씨에게 기름 먹인 천을 물어보게. 비 안 새는 걸로.')],
    done: [fern('고맙네! 덕분에 장사를 제대로 하겠어. 이건 천값 말고 수고비야. 길 떠나기 전에 또 들르게.')],
  },
  {
    // 3. 쉼터의 약초: 고개의 쉼터 뒤. 고갯길 곳곳의 약초 다섯 포기를 캐 오면 도르가 물약의 회복량을 높여 준다.
    id: 'dor-herbs', title: '쉼터의 약초', giver: 'dor', requires: 'pass-shelter',
    objective: { label: '고갯길의 약초 캐기 (1/5)', need: 1, event: 'inspect', spot: 'pass-herb-1', map: 'east-pass' },
    steps: ([1, 2, 3, 4, 5] as const).map(i => ({
      label: `고갯길의 약초 캐기 (${i}/5)`, need: 1, event: 'inspect' as const, spot: `pass-herb-${i}`, map: 'east-pass' as const,
    })),
    rewardXp: 40, rewardFlask: { heal: 25 },
    offer: [
      dor('쉼터에 약초가 다 떨어졌어. 이 늙은 다리로는 고개 구석구석까지 못 다녀.'),
      dor('바위 그늘마다 잎이 톱니 같은 약초가 숨어 있지. 다섯 포기만 캐다 주겠나? 뿌리째 말고, 윗잎만.'),
      hero('윗잎만요. 알겠어요.'),
    ],
    reminder: [dor('바위 그늘, 절벽 밑을 보게. 잎이 톱니 같은 게 그거야. 다섯 포기.')],
    done: [
      dor('허, 잎을 상하지 않게 잘도 땄구먼. 산사람 다 됐어.'),
      dor('물약 병을 이리 주게. 방금 딴 잎을 달여 진액을 조금 섞어 주지. 이제 같은 한 모금에도 상처가 더 잘 아물 거야.'),
      hero('고맙습니다, 어르신! 길 떠나기 전에 든든해졌어요.'),
    ],
  },
  {
    // 서브 4. 새는 지붕: 멈춘 나루 뒤. 갈대밭 늪에서 지붕 이을 갈대 세 묶음을 모아 핀의 어머니에게 가져간다. 끝나면 여관 지붕이 고쳐진다.
    id: 'leaky-roof', title: '새는 지붕', giver: 'innkeeper-wife', requires: 'still-ferry', completeOnTarget: true,
    objective: { label: '갈대밭 늪의 갈대 묶음 줍기 (1/3)', need: 1, event: 'inspect', spot: 'reed-bundle-1', map: 'reed-swamp' },
    steps: [
      ...([1, 2, 3] as const).map(i => ({
        label: `갈대밭 늪의 갈대 묶음 줍기 (${i}/3)`, need: 1, event: 'inspect' as const, spot: `reed-bundle-${i}`, map: 'reed-swamp' as const,
      })),
      { label: '핀의 어머니에게 갈대 가져다주기', need: 1, event: 'talk', npc: 'innkeeper-wife', lines: [
        innWife('어머나, 이렇게나 많이! 잘 마른 것만 골라 오셨네요.'),
        { speaker: '나루 여관', text: '여관 주인과 함께 지붕에 올라 새는 자리에 갈대를 촘촘히 얹었다. 처마 끝이 한결 단정해졌다.' },
        innWife('이제 비가 와도 손님 방에 물받이를 안 놔도 되겠어요.')] },
    ],
    rewardXp: 40, rewardGold: 50,
    offer: [
      innWife('손님, 잠깐만요. 비만 오면 여관 지붕이 새요. 위층 방은 아예 못 쓰고 있어요.'),
      innWife('갈대밭 늪에 누가 베어 묶어 둔 갈대가 있을 거예요. 세 묶음만 가져다주시면 남편이랑 지붕을 이을게요.'),
      hero('갈대밭 늪이라면 길을 알아요. 다녀올게요.'),
    ],
    reminder: [innWife('갈대밭 늪이에요. 잘 마른 갈대 묶음 세 개. 마물 조심하시고요.')],
    done: [innWife('고마워요. 얼마 안 되지만 받아 두세요. 핀이 손님 얘기를 얼마나 하는지 몰라요.')],
  },
  {
    // 서브 5. 엉킨 그물: 멈춘 나루 뒤. 갈대밭 물가의 마물에 엉킨 그물 셋을 풀어 나루 어부에게 가져간다.
    id: 'tangled-nets', title: '엉킨 그물', giver: 'ferry-fisher', requires: 'still-ferry', completeOnTarget: true,
    objective: { label: '갈대밭 물가의 엉킨 그물 풀기 (1/3)', need: 1, event: 'inspect', spot: 'tangled-net-1', map: 'reed-swamp' },
    steps: [
      ...([1, 2, 3] as const).map(i => ({
        label: `갈대밭 물가의 엉킨 그물 풀기 (${i}/3)`, need: 1, event: 'inspect' as const, spot: `tangled-net-${i}`, map: 'reed-swamp' as const,
      })),
      { label: '나루 어부에게 그물 돌려주기', need: 1, event: 'talk', npc: 'ferry-fisher', lines: [
        fisher('오, 셋 다 건져 왔구먼! 찢어진 데도 별로 없어.'),
        fisher('그물이 말끔해야 다시 배 띄울 때 든든하지. 고맙네.')] },
    ],
    rewardXp: 45, rewardGold: 70,
    offer: [
      fisher('이 집 그물은 같이 배 타던 친구 거야. 그 친구가 한동안 못 나와서 내가 대신 손보고 있지.'),
      fisher('그런데 갈대밭 물가에 그물 세 개가 엉켰어. 마물이 어슬렁거려 손도 못 대고 있지.'),
      fisher('자네 칼 좀 쓰는 것 같던데. 풀어서 가져다주면 섭섭지 않게 해 주지.'),
      hero('엉킨 거 푸는 건 많이 해 봤어요. 다녀올게요.'),
    ],
    reminder: [fisher('갈대밭 늪 물가야. 물속에 숨어 있다가 튀어나오는 놈이 있으니 조심하게.')],
    done: [fisher('수고비 받아 두게. 첫 그물 올린 이야기는 자네한테 제일 먼저 해 주지.')],
  },
  {
    // 서브 7. 약값 (docs/story-chapter2.md 서브 퀘스트 7): 사라진 청동 뒤. 가짜 종을 울리던 사내의 어머니에게,
    // 사내 대신 약초 가게 할머니에게서 약을 사다(골드를 낸다) 전해 준다. 끝나면 사내가 집에 돌아와 고개를 숙인다.
    id: 'medicine-debt', title: '약값', giver: 'bell-ringer-mother', requires: 'missing-bronze', completeOnTarget: true,
    objective: { label: '약초 가게 할머니에게 약 사기 (60골드)', need: 1, event: 'talk', npc: 'herbalist-elder', cost: 60 },
    steps: [
      { label: '약초 가게 할머니에게 약 사기 (60골드)', need: 1, event: 'talk', npc: 'herbalist-elder', cost: 60, lines: [
        hero('할머니, 기침이 오래가는 분께 드릴 약을 사고 싶어요. 모르간 창고 일꾼의 어머니예요.'),
        herbalist('그 집 할멈 말이구먼. 아들이 약값 대느라 빚을 졌다지.'),
        herbalist('달여 먹는 약초 한 봉, 가슴에 붙이는 고약 하나. 하루 두 번 따뜻하게 달여 드리라고 일러 주게.'),
        hero('(에일라 선생님도 그랬지. 약보다 먼저 몸을 따뜻하게 하라고.)')] },
      { label: '사내의 어머니에게 약 전해 주기', need: 1, event: 'talk', npc: 'bell-ringer-mother', lines: [
        hero('약초 가게 할머니께 받아 온 약이에요. 하루 두 번, 따뜻하게 달여 드세요.'),
        narrate('나루의 작은 집', '시온은 에일라에게 배운 대로 약을 달이고, 이불을 어깨까지 덮어 드렸다.'),
        line2('bell-ringer-mother', '사내의 어머니', '…이렇게 따뜻한 건 오랜만이네. 우리 아들한테는 말하지 말아 줘요. 그 애가 또 무리할 테니.')] },
    ],
    rewardXp: 60,
    offer: [
      line2('bell-ringer-mother', '사내의 어머니', '…누구시우? 우리 아들은 요즘 통 늦게 와요. 내 약값 때문에 무리하는 건 아닌지.'),
      line2('bell-ringer-mother', '사내의 어머니', '약이 떨어진 지 며칠 됐어요. 약초 가게 할머니께 약을 좀 사다 줄 수 있겠수? 돈은… 그 애가 오면 갚을게요.'),
      hero('약값은 신경 쓰지 마세요. 다녀올게요.'),
    ],
    reminder: [line2('bell-ringer-mother', '사내의 어머니', '약초 가게는 나루 광장 쪽이에요. 할머니가 다 알아요.')],
    done: [
      narrate('나루의 작은 집', '문이 열리고, 가짜 종을 울리던 사내가 들어섰다. 어머니 머리맡의 약봉지를 보고 그는 그 자리에 멈춰 섰다.'),
      ringer('…당신이.'),
      narrate('나루의 작은 집', '사내는 아무 말 없이 시온에게 깊이 고개를 숙였다.'),
    ],
  },
  {
    // 서브 8. 강가의 낚시꾼 (docs/story-chapter2.md 서브 퀘스트 8): 안개를 잣는 자 뒤(다시 뜨는 배 중, 놓쳐도 나중에 받을 수 있다).
    // 안개가 걷힌 강에 큰 물고기가 돌아오자 아래 선착장 둘레 물에 물 마물이 셋 들러붙었다. 잡고 돌아가면 노인의 옛이야기와 골드.
    id: 'river-angler', title: '강가의 낚시꾼', giver: 'fishing-elder', requires: 'mist-weaver', completeOnTarget: true,
    objective: { label: '아래 선착장 둘레의 물 마물 잡기', need: 3, event: 'kill', map: 'ferry-village', monster: 'river-fish-hunter' },
    steps: [
      { label: '아래 선착장 둘레의 물 마물 잡기', need: 3, event: 'kill', map: 'ferry-village', monster: 'river-fish-hunter' },
      { label: '낚시 노인에게 돌아가기', need: 1, event: 'talk', npc: 'fishing-elder', lines: [
        angler('허, 물이 조용해졌구먼. …옳지, 왔다!'),
        narrate('나루 강가', '노인의 낚싯대가 활처럼 휘었다. 한참을 버틴 끝에, 팔뚝만 한 은빛 물고기가 물 위로 끌려 올라왔다.'),
        angler('이런 큰 놈은 오랜만이구먼. 옛날 생각이 나네.'),
        angler('내가 자네만 할 때는 새벽마다 섬 사당의 종이 울렸지. 어부들은 물고기가 그 소리를 따라 강을 거슬러 온다고들 했어.'),
        angler('보름쯤 전 종이 멎고 안개가 짙어진 뒤로 물고기도 사람도 강에서 멀어졌지. 다들 그냥 운이 나빠서라고 했지만.'),
        angler('얼마 전 밤, 섬 쪽에서 종소리가 났다더군. 그 뒤로 아침마다 물빛이 달라. …늙은이 말이라 흘려들어도 되네.'),
        hero('아니요. 저도 그 소리를 들었어요.')] },
    ],
    rewardXp: 70, rewardGold: 80,
    offer: [
      angler('안개가 걷히니 큰 놈들이 돌아왔어. 찌가 쑥쑥 들어가.'),
      angler('그런데 고기를 따라 물 마물까지 올라왔지 뭔가. 걸린 놈을 채 가고, 줄까지 끊어 먹어.'),
      angler('아래 선착장 둘레에 셋이 들러붙어 있네. 물 밖으로 솟아오를 때를 노려 베면 되지. 자네라면 할 수 있겠어.'),
      hero('튀어나올 때 치라는 거죠? 해 볼게요.'),
    ],
    reminder: [angler('아래 선착장 둘레 물속이야. 가만히 있다가 솟아오를 때 치게. 물에 들어갈 생각은 말고.')],
    done: [angler('미끼 값은 넉넉히 넣었네. 섭섭해 말고 받아 두게. 고기 굽는 냄새 나면 언제든 들르고.')],
  },
  {
    // 서브 9. 다시 나는 연 (docs/story-chapter2.md 서브 퀘스트 9): 안개를 잣는 자 뒤. 여관의 핀이 안개가 걷힌 강에서 연을 날리자고 한다.
    // 핀은 윗선착장 끝에서 기다리고, 말을 걸면 연 날리기(story/kiteFlight.ts)를 한다. 높이 띄우면 핀의 행운 부적.
    id: 'kite-again', title: '다시 나는 연', giver: 'finn', requires: 'mist-weaver', completeOnTarget: true,
    objective: { label: '윗선착장에서 핀과 연 높이 띄우기', need: 1, event: 'inspect', spot: 'finn-kite', map: 'ferry-village' },
    steps: [
      { label: '윗선착장에서 핀과 연 높이 띄우기', need: 1, event: 'inspect', spot: 'finn-kite', map: 'ferry-village' },
      { label: '핀과 이야기하기', need: 1, event: 'talk', npc: 'finn', lines: [
        finn('봤어, 형? 저기 봐, 섬 사당 지붕보다 높아!'),
        narrate('윗선착장', '빨간 연이 강 한가운데 하늘에 점처럼 떠 있다. 핀이 얼레를 꼭 쥔 채 한참을 올려다본다.'),
        finn('늪에서 형이 찾아 준 그 연이야. 안개 때문에 한 번도 높이 못 띄웠는데… 이제 사당까지 보이겠지.'),
        finn('이거, 형 줄게. 엄마가 내 연 꼬리 천으로 만들어 준 행운 부적이야. 나는 연이 있으니까 괜찮아.'),
        hero('어, 이렇게 소중한 걸 줘도 돼? 고마워, 핀.')] },
    ],
    rewardXp: 60, rewardGear: ['finn-kite-charm'],
    offer: [
      finn('형, 형! 안개가 다 걷혔어. 강 위로 바람이 막 불어!'),
      finn('늪에서 찾아 준 내 연 있잖아. 오늘은 진짜 높이 띄울 수 있을 것 같아. 같이 날리자!'),
      finn('윗선착장 끝에서 기다릴게. 바람이 셀 때 당기고, 줄이 팽팽하면 풀어 주는 거야. 내가 가르쳐 줄게!'),
      hero('좋아. 윗선착장이지? 금방 갈게.'),
    ],
    reminder: [finn('형, 바람 온다! 얼레 같이 잡자. 바람 불 때 당기고, 줄이 팽팽하면 풀어!')],
    done: [
      finn('부적 잃어버리지 마! 그거 차고 있으면 형도 연처럼 높이 날 수 있을 거야.'),
      hero('응, 소중히 차고 다닐게. 다음엔 아빠랑도 꼭 같이 날려!'),
    ],
  },
  {
    // 서브 6. 마르타의 풀무 (docs/story-chapter2.md 서브 퀘스트 6): 섬에서 돌아온 토비가 풀무로 돌아온 뒤(다시 뜨는 배 단계 2부터).
    // 대장간의 마르타 → 고개 쉼터의 도르 → 숯가마 길목의 서리 딱정벌레 셋 → 숯가마의 숯 자루 → 마르타(청동 반지를 만들어 준다).
    id: 'marta-bellows', title: '마르타의 풀무', giver: 'marta', requiresStep: { quest: 'rising-boat', minStep: 2 }, completeOnTarget: true,
    objective: { label: '고개 쉼터의 도르에게 숯 부탁하기', need: 1, event: 'talk', npc: 'dor' },
    steps: [
      { label: '고개 쉼터의 도르에게 숯 부탁하기', need: 1, event: 'talk', npc: 'dor', lines: [
        dor('마르타의 숯? 허, 그 할멈 풀무가 다시 돈단 말이지. 그거 반가운 소리로군.'),
        dor('숯은 쉼터 동쪽 가마에 구워 둔 게 있네. 다만 요 며칠 가마 온기를 찾아 서리 딱정벌레가 고갯길로 내려와 있어.'),
        dor('놈들을 셋쯤 쫓아내 주면 마음 놓고 가져가게. 등껍질 앞으로는 칼이 안 먹히니 뒤로 돌아가고.'),
        hero('알겠어요, 어르신. 등 뒤를 노려서 정리하고 숯 챙겨 갈게요.')] },
      { label: '동쪽 고갯길의 서리 딱정벌레 쫓아내기', need: 3, event: 'kill', map: 'east-pass', monster: 'frost-beetle' },
      { label: '쉼터 동쪽 숯가마에서 숯 자루 챙기기', need: 1, event: 'inspect', spot: 'pass-charcoal', map: 'east-pass' },
      { label: '대장간의 마르타에게 숯 가져가기', need: 1, event: 'talk', npc: 'marta', lines: [
        marta('도르 영감 숯이로구나. 단단하게도 구웠다. 토비야, 불 올려라.'),
        line2('toby', '토비', '네! …형, 봐요. 이제 다리에 힘이 들어가요. 풀무가 제 발을 기억하고 있었나 봐요.'),
        narrate('마르타의 대장간', '토비가 풀무를 밟자 화로의 숯이 하얗게 달아올랐다. 마르타가 집안에 전해 내려온 사당 종의 남은 청동 한 줌을 도가니에 넣는다.'),
        marta('집안에서 사당 종을 붓고 남겨 둔 청동이다. 네가 종을 찾아 줬으니, 이건 네 몫이야.'),
        narrate('마르타의 대장간', '망치 소리가 몇 번 울리고, 물에 담근 반지에서 김이 올랐다. 안쪽에 작은 물결무늬가 새겨져 있다.'),
        marta('끼고 다녀라. …크면 말하고. 눈대중으로 만들었으니까.'),
        line2('toby', '토비', '선생님이 반지 만들어 주는 거, 저 처음 봐요. …형, 잘 어울려요.'),
        hero('…딱 맞아요, 할머니. 정말 귀한 걸 받았는데, 소중히 낄게요.'),
        narrate('마르타의 대장간', '마르타가 풀무의 낡은 바람 주머니를 뜯어내고, 새로 무두질한 가죽을 대어 꿰맸다. 한 장이 남았다.'),
        marta('풀무 가죽을 새로 댔다. 남은 한 장은 네 몫이다. 장갑이나 신발을 손볼 때 가져오너라.'),
        hero('가죽까지 챙겨 주시고… 고맙습니다! 토비도 이제 무리하지 마.')] },
    ],
    rewardXp: 90, rewardGear: ['bronze-ring'], rewardItems: [{ id: 'tanned-leather', count: 1 }],
    offer: [
      marta('시온, 마침 잘 왔다. 토비가 일어나자마자 풀무부터 찾더구나. 저 녀석 다리로 불을 지피는 게 제일 좋은 약이라며.'),
      line2('toby', '토비', '형! 저 이제 괜찮아요. 근데 숯이 다 떨어졌어요. 안개 때문에 아무도 숯을 안 가져왔대요.'),
      marta('고갯길 쉼터의 도르 영감이 숯을 굽는다. 그 영감 숯이라야 청동이 제대로 녹지. 몇 자루만 받아다 주겠니?'),
      hero('도르 할아버지 숯이요? 다녀올게요.'),
    ],
    reminder: [marta('숯은 고갯길 쉼터의 도르 영감에게 받아 오너라. 토비가 풀무 앞에서 기다린다.')],
    // 단계: 0 도르, 1 서리 딱정벌레, 2 숯가마, 3 마르타
    remindersByStep: {
      dor: [{ steps: [1, 2], lines: [dor('딱정벌레는 등 뒤를 노리게. 숯가마는 쉼터 동쪽 흙 둔덕이야. 자루째 들고 가.')] }],
      toby: [
        { steps: [0, 2], lines: [line2('toby', '토비', '숯만 오면 제가 불은 금방 올려요. 형, 조심히 다녀와요!')] },
        { steps: [3, 3], lines: [line2('toby', '토비', '우와, 숯 가져오셨어요? 어서 마르타 선생님께 보여 드려요!')] },
      ],
    },
    done: [marta('불이 다시 산다. 고맙다, 시온. 토비 녀석도 이제 제 자리를 찾았구나.')],
  },
  {
    // 서브 10. 사당의 등불 (docs/story-chapter2.md 서브 퀘스트 10): 조안이 혼자 일어선 날 저녁(다시 뜨는 배 단계 2) 강가에서 부탁한다.
    // 여관 주인의 등불 기름 → 약초 가게 할머니의 쑥 심지 → 안개섬 사당의 등잔에 불 → 에반에게 알리기(조안은 그 뒤 동료라 곁에서 말한다).
    // 그날 받지 않고 다시 뜨는 배를 끝내면 그때 저절로 받는다(lateAccept).
    id: 'shrine-lantern', title: '사당의 등불', giver: 'joan', turnIn: 'evan', requiresStep: { quest: 'rising-boat', minStep: 2 }, lateAccept: 'rising-boat',
    completeOnTarget: true,
    objective: { label: '여관 주인에게 등불 기름 얻기', need: 1, event: 'talk', npc: 'fog-innkeeper' },
    steps: [
      { label: '여관 주인에게 등불 기름 얻기', need: 1, event: 'talk', npc: 'fog-innkeeper', lines: [
        innkeeper('사당 등불 기름이라… 조안이 그 말을 하던가? 그 애 어머니가 해마다 하던 일이지.'),
        innkeeper('요 보름 안개가 끼고부턴 아무도 못 건너갔네. 기름은 여관 등잔에 쓰던 게 아직 넉넉해. 자, 이 단지째 가져가게.'),
        narrate('여관', '여관 주인이 밀랍으로 입을 봉한 작은 기름 단지를 건넸다. 흔들자 묵직하게 출렁인다.'),
        innkeeper('심지는 약초 가게 할멈에게 물어보게. 사당 등잔에는 늘 그 집 쑥 심지를 썼거든.'),
        hero('고맙습니다, 아저씨. 바로 약초 가게에 들러 볼게요.')] },
      { label: '약초 가게 할머니에게 심지 얻기', need: 1, event: 'talk', npc: 'herbalist-elder', lines: [
        herbalist('사당 등잔 심지? 아이고, 그걸 아직 기억하는 사람이 있었구나.'),
        herbalist('마른 쑥을 꼬아 만든 거란다. 연기가 맑아서 안개를 밀어낸다고들 했지. …영감도 돌아왔으니 나도 하나쯤 보태야지.'),
        narrate('약초 가게', '할머니가 서랍 깊은 곳에서 손가락 길이의 쑥 심지 세 가닥을 꺼내 천에 싸 주었다.'),
        herbalist('섬에 가거든 사당 안 등잔에 꽂아 불을 붙이렴. 한 번 붙으면 오래 간단다.'),
        hero('고맙습니다, 할머니. 조안 몫까지 정성껏 밝히고 올게요.')] },
      { label: '안개섬 사당의 등잔에 불 밝히기', need: 1, event: 'inspect', spot: 'shrine-lantern', map: 'mist-island' },
      { label: '강가의 에반에게 알리기', need: 1, event: 'talk', npc: 'evan',
        // 3장 메인 2 단계 1: 조안은 아직 버들목 강길 끝 나루터에서 작별을 기다린다. 조안이 나루에 돌아온 뒤에 함께 듣는다.
        waitWhile: { quest: 'river-end-promise', steps: [1, 1], lines: [
          evan('섬 쪽에 작은 불빛이 보이더구나. …사당 등불이냐?'),
          hero('네. 조안이 부탁한 등불이에요. 조안은… 버들목 강길 끝에서 기다리고 있어요.'),
          evan('그럼 그 애가 돌아오거든 같이 듣자꾸나. 제가 밝혀 달라던 불이니, 그 애 앞에서 들어야지.'),
        ] }, lines: [
        evan('섬 쪽에 작은 불빛이 보이더구나. …사당 등불이냐?'),
        line2('joan', '조안', '응, 아빠. 시온이 밝혀 줬어. 엄마가 늘 하던 것처럼.'),
        evan('그래. 그 사람이 보면 좋아하겠구나. 안개가 다시 끼어도 저 불을 보고 배를 대면 된다.'),
        line2('joan', '조안', '시온, 이거 받아. 내가 처음 깎은 노야. 작아서 배는 못 젓지만… 늘 갖고 다녔어.'),
        line2('joan', '조안', '물길에서 헤맬 때 이걸 쥐면 강이 어느 쪽으로 흐르는지 생각나. 너한테도 그랬으면 좋겠어.'),
        hero('고마워, 조안. 잘 간직할게.')] },
    ],
    rewardXp: 90, rewardItems: [{ id: 'joan-oar', count: 1 }],
    offer: [
      line2('joan', '조안', '시온, 멀리 가기 전에 부탁이 하나 있어. 섬의 사당 말이야. 종은 다시 걸었지만, 사당 안 등잔은 아직 꺼져 있어.'),
      line2('joan', '조안', '예전에 엄마가 살아 계실 땐 철마다 기름을 들고 건너가 그 등불을 밝혔어. 그 불이 켜져 있으면 밤에도 배를 댈 수 있었대.'),
      line2('joan', '조안', '기름은 여관 아저씨한테 있을 거야. 심지는 약초 가게 할머니가 만들어 주셨고. 나 대신… 아니, 나랑 같이 밝혀 줘.'),
      hero('그래, 같이 가자. 기름이랑 심지는 내가 얻어 올게.'),
    ],
    reminder: [line2('joan', '조안', '기름은 여관 아저씨, 심지는 약초 가게 할머니야. 섬에는 강가의 배로 건너가면 돼.')],
    // 단계: 0 여관 주인, 1 약초 가게 할머니, 2 사당의 등잔, 3 에반
    remindersByStep: {
      evan: [{ steps: [0, 2], lines: [evan('사당 등불 말이냐? 그 애 어미가 하던 일이다. …조안이 다시 하겠다니, 다녀와 다오.')] }],
      'fog-innkeeper': [{ steps: [1, 2], lines: [innkeeper('기름 단지는 똑바로 세워 들고 가게. 쏟으면 배가 미끄러워지네.')] }],
      'herbalist-elder': [{ steps: [2, 2], lines: [herbalist('쑥 심지는 젖지 않게 품에 넣어 가렴.')] }],
    },
    done: [evan('사당에 불이 켜졌으니 나루도 다시 제 모습이구나. 고맙다, 시온.')],
  },
  {
    id: 'doran-gel', title: '담금질 재료', giver: 'doran',
    objective: { label: '슬라임 처치 (점액 모으기)', need: 5, event: 'kill', monster: 'slime' },
    rewardXp: 20, rewardEnhance: [{ slot: 'weapon', levels: 1 }],
    offer: [
      line('doran', '도란', '마침 잘 왔다! 슬라임 점액이 담금질에 그만이거든.'),
      line('doran', '도란', '아무 데서나 다섯 마리만 잡아서 점액 좀 모아 와라.'),
      hero('그거… 정말이에요?'),
      line('doran', '도란', '정말인지는 해 보면 알지! 하하!'),
    ],
    reminder: [line('doran', '도란', '점액은 아직이냐? 다섯 마리 분이다.')],
    done: [
      line('doran', '도란', '오, 이 끈적한 것 좀 봐라. 좋아, 이걸 먹여서 네 검을 한번 단단하게 다져 주마. 이번엔 공짜다!'),
      hero('와, 진짜로 칼날이 전보다 단단해졌는데요?'),
      line('doran', '도란', '앞으로는 골드만 가져오면 언제든 손봐 주지. 강화라고 하는 거다. 많이 손볼수록 단단해져.'),
    ],
  },
  {
    id: 'teon-lunch', title: '초소 도시락', giver: 'teon', dayOnly: true,
    objective: { label: '로제타에게 도시락 받기', need: 1, event: 'talk', npc: 'rosetta' },
    rewardXp: 15, rewardGold: 35,
    offer: [
      line('teon', '테온', '시온, 부탁 하나만! 오늘 초소를 비울 수가 없어서 밥을 못 먹었어.'),
      line('teon', '테온', '여관의 로제타 아주머니께 도시락 좀 받아다 줄래?'),
      hero('알았어, 식기 전에 금방 가져다줄게.'),
    ],
    reminder: [line('teon', '테온', '로제타 아주머니는 남동쪽 여관에 계셔. 배고파…')],
    target: [
      line('rosetta', '로제타', '테온 도시락? 그 녀석, 또 끼니를 거르는구나.'),
      line('rosetta', '로제타', '자, 따뜻할 때 갖다줘. 네 몫도 같이 싸 뒀으니 둘이 나눠 먹어!'),
      hero('제 몫까지요? 고맙습니다, 아주머니!'),
    ],
    done: [
      line('teon', '테온', '살았다! 로제타 아주머니 국은 언제 먹어도 최고야. 고마워, 시온!'),
      line('teon', '테온', '아주머니가 네 몫도 싸 주셨네. 여기 앉아서 같이 먹자. 이건 심부름값!'),
      hero('좋아, 같이 먹자. 근데 심부름값까지 안 줘도 되는데.'),
    ],
  },
  {
    // 1장 서브 「사라지는 호박파이」 (story/pumpkinPie.ts)
    id: 'pumpkin-pie', title: '사라지는 호박파이', giver: 'rosetta', requires: 'watch-report', dayOnly: true,
    closesAt: { quest: 'festival-eve', step: 0 }, completeOnTarget: true,
    objective: { label: '여관 부엌의 빈 접시 살펴보기', need: 1, event: 'inspect', spot: 'pie-plate', map: 'in-inn' },
    steps: [
      { label: '여관 부엌의 빈 접시 살펴보기', need: 1, event: 'inspect', spot: 'pie-plate', map: 'in-inn' },
      { label: '남쪽 입구의 테온에게 묻기', need: 1, event: 'talk', npc: 'teon',
        lines: [hero('테온, 여관 파이가 자꾸 없어진대. 혹시….'), line('teon', '테온', '나? 배는 고프지만 초소를 못 비우는데 언제 훔쳐. …근데 그 파이, 남았어?')],
        linesIf: [{ ifDone: 'teon-lunch', lines: [hero('테온, 여관 파이가 자꾸 없어진대. 혹시….'),
          line('teon', '테온', '나? 도시락 먹어서 배불러. 초소를 못 비우는데 언제 훔쳐. …근데 그 파이, 남았어?')] }] },
      { label: '대장간의 도란에게 묻기', need: 1, event: 'talk', npc: 'doran',
        lines: [hero('도란 아저씨, 여관 파이 못 보셨어요?'), line('doran', '도란', '내가 먹었으면 냄비째 없어졌지.')] },
      { label: '여관 부엌의 통 뒤에 숨어 지켜보기', need: 1, event: 'inspect', spot: 'pie-barrel', map: 'in-inn' },
      { label: '두건 쓴 사람을 들키지 않고 뒤쫓기', need: 1, event: 'talk', npc: 'hooded-figure', lines: PIE_REVEAL_LINES },
      { label: '여관의 로제타에게 알리기', need: 1, event: 'talk', npc: 'rosetta' },
    ],
    rewardXp: 30, rewardGold: 40,
    offer: [
      line('rosetta', '로제타', '시온, 큰일이야. 구울 때마다 파이가 한 판씩 없어져. 벌써 세 판째야!'),
      hero('파이가요? 접시부터 볼게요.'),
    ],
    reminder: [line('rosetta', '로제타', '범인은 아직이니? 지금 굽는 게 네 판째인데….')],
    target: [
      line('rosetta', '로제타', '범인은 찾았니?'),
      hero('음… 배고픈 고양이였어요. 아주 크고, 돈도 내는.'),
      line('rosetta', '로제타', '그래? 그럼 그 고양이 몫으로 매년 한 판 더 구워야겠네.'),
    ],
    done: [],
  },
  {
    id: 'linea-flowers', title: '축제 장식용 들꽃', giver: 'linea', requires: 'ruan-training', dayOnly: true,
    objective: { label: '남쪽 들판에서 하늘색 들꽃 따기', need: 1, event: 'inspect', spot: 'wildflower', map: 'south-field' },
    rewardXp: 20, rewardGear: ['wildflower-bracelet'],
    offer: [
      line('linea', '리네아', '시온! 마침 잘 왔어. 축제 등불 옆에 꽂을 들꽃이 조금 모자라거든.'),
      line('linea', '리네아', '남쪽 들판에 하늘색 들꽃이 피어 있을 거야. 한 다발만 따다 줄 수 있어?'),
      hero('하늘색 들꽃? 알았어, 금방 다녀올게.'),
    ],
    reminder: [line('linea', '리네아', '남쪽 들판 서쪽 풀밭에 하늘색 꽃이 예쁘게 피어 있었어. 슬라임 조심하고!')],
    done: [
      line('linea', '리네아', '우와, 시들지도 않고 딱 예쁜 것만 골라 왔네! 고마워, 시온.'),
      line('linea', '리네아', '자, 남는 줄기로 팔찌도 하나 엮었어. 축제 동안 손목에 차고 다녀!'),
      hero('…고마워, 리네아. 소중히 찰게.'),
    ],
  },
  {
    id: 'sia-pebble', title: '리네아 언니 생일 선물', giver: 'sia', requires: 'ruan-forest', dayOnly: true,
    objective: { label: '동쪽 개울가에서 예쁜 조약돌 줍기', need: 1, event: 'inspect', spot: 'stream-pebble', map: 'east-stream' },
    rewardXp: 20, rewardGold: 15, rewardItems: [{ id: 'sia-pebble', count: 1 }],
    offer: [
      line('sia', '시아', '오빠! 잠깐 이리 와 봐. 비밀인데, 곧 리네아 언니 생일이거든.'),
      line('sia', '시아', '동쪽 개울가에 물결에 깎여서 반짝거리는 예쁜 돌이 있대. 근데 거긴 마물이 있어서 혼자 못 가겠어… 오빠가 하나만 주워 와 줘!'),
      hero('비밀이란 말이지? 알았어. 제일 예쁜 걸로 주워 올게.'),
    ],
    reminder: [line('sia', '시아', '동쪽 개울가 물가 쪽에 반짝이는 돌이 있을 거야! 언니한테는 비밀이야!')],
    done: [
      line('sia', '시아', '와아, 진짜 매끈하고 예쁘다! 언니가 분명 좋아할 거야!'),
      line('sia', '시아', '참, 이건 아까 내가 먼저 주워 둔 건데 오빠 몫으로 줄게. 비상금도 조금! 고마워, 오빠!'),
      hero('비상금까지 주면 어떡해… 조약돌은 잘 간직할게, 시아.'),
    ],
  },
  {
    id: 'vernel-tablet', title: '이상한 돌조각', giver: 'vernel', requires: 'ruan-training', dayOnly: true,
    objective: { label: '남쪽 들판에서 낡은 석판 조각 찾기', need: 1, event: 'inspect', spot: 'ancient-tablet', map: 'south-field' },
    rewardXp: 25, rewardGold: 30, rewardItems: [{ id: 'vernel-memo', count: 1 }],
    offer: [
      line('vernel', '베르넬', '시온, 혹시 남쪽 들판에 나갈 일 있으면 바위 근처를 한 번만 살펴봐 줄래?'),
      line('vernel', '베르넬', '며칠 전부터 들판에서 오래된 석판 조각이 나온대. 북쪽 유적에서 굴러온 걸지도 모르잖아!'),
      hero('돌조각이요? 눈에 띄면 주워 올게요.'),
    ],
    reminder: [line('vernel', '베르넬', '남쪽 들판 동쪽 바위 근처야. 희미하게 선이 그어진 돌!')],
    done: [
      line('vernel', '베르넬', '이거…! 북쪽 유적 벽에 있던 거랑 똑같아!'),
      line('vernel', '베르넬', '이건 수고비. 그리고 무늬를 베껴 둔 메모도 하나 가져가. 어디서 또 보면 바로 알아보게.'),
      hero('고마워요, 베르넬 씨. 잘 챙겨 둘게요.'),
    ],
  },
  {
    id: 'eila-herbs', title: '약초 채집', giver: 'eila', requires: 'eila-potion', dayOnly: true,
    objective: { label: '남쪽 들판의 은빛 풀 채집 (1/3)', need: 1, event: 'inspect', spot: 'silver-herb-1', map: 'south-field' },
    steps: [
      { label: '남쪽 들판의 은빛 풀 채집 (1/3)', need: 1, event: 'inspect', spot: 'silver-herb-1', map: 'south-field' },
      { label: '남쪽 들판의 은빛 풀 채집 (2/3)', need: 1, event: 'inspect', spot: 'silver-herb-2', map: 'south-field' },
      { label: '남쪽 들판의 은빛 풀 채집 (3/3)', need: 1, event: 'inspect', spot: 'silver-herb-3', map: 'south-field' },
    ],
    rewardXp: 25, rewardFlask: { refill: true },
    offer: [
      line('eila', '에일라', '시온, 축제가 다가오니까 다치는 사람이 많아져서 약초가 금방 동이 나네.'),
      line('eila', '에일라', '남쪽 들판에 잎 끝이 은빛으로 반짝이는 풀이 자랄 거야. 세 뿌리만 캐다 줄 수 있겠니?'),
      hero('은빛 풀이요? 다녀올게요, 에일라 선생님.'),
    ],
    reminder: [line('eila', '에일라', '남쪽 들판 풀밭에 은빛 풀이 자랄 거야. 세 뿌리만 조심해서 캐 오렴.')],
    done: [
      line('eila', '에일라', '어머, 뿌리까지 상하지 않게 잘 캐 왔네. 이리 줘 보렴.'),
      { speaker: '치유소', text: '약초를 건네받으며 시온의 손을 잡은 에일라가 잠깐 멈칫했다.' },
      hero('…선생님? 어디 불편하세요?'),
      line('eila', '에일라', '아니야, 네 손이 유난히 따뜻해서… 괜찮아. 고맙구나. 네 물약 병도 이리 주렴, 새로 달인 약으로 가득 채워 줄게. 상처가 나면 아끼지 말고 바로 마셔야 한다?'),
    ],
  },
  {
    id: 'serena-water', title: '텃밭에 줄 물', giver: 'serena', requires: 'ruan-forest', dayOnly: true,
    objective: { label: '동쪽 개울가에서 맑은 물 길어 오기', need: 1, event: 'inspect', spot: 'clear-water', map: 'east-stream' },
    rewardXp: 20, rewardItems: [{ id: 'serena-lunch', count: 1 }],
    offer: [
      line('serena', '세레나', '시온, 마침 잘 만났구나. 집 앞 텃밭 흙이 바짝 말랐는데 우물물이 조금 탁해서 말이야.'),
      hero('어? 아침에 우물 볼 땐 맑았는데… 이상하네요.'),
      line('serena', '세레나', '그러게 말이다. 동쪽 개울가에 가서 맑은 물 한 통만 길어다 줄 수 있겠니? 갔다 오면 엄마가 맛있는 도시락 싸 줄게.'),
      hero('좋아요, 금방 길어 올게요!'),
    ],
    reminder: [line('serena', '세레나', '동쪽 개울가 물가에서 맑은 물 한 통만 길어 오렴. 미끄러지지 않게 조심하고.')],
    done: [
      line('serena', '세레나', '아이고, 시원하고 맑네! 고맙구나, 우리 아들.'),
      line('serena', '세레나', '약속한 도시락이야. 따뜻할 때 여기서 먹고 가렴. 보자기는 챙겨 두고.'),
      hero('잘 먹을게요, 어머니!'),
    ],
  },
];

const BY_ID = new Map(QUESTS.map((q) => [q.id, q]));

export function questDef(id: QuestId): QuestDef {
  return BY_ID.get(id)!;
}

export type QuestStatus = 'active' | 'ready' | 'done';
export interface QuestProgress { status: QuestStatus; count: number; step?: number }
/** 받은 퀘스트만 들어 있다. 없는 퀘스트는 아직 받지 않은 것이다. */
export type QuestState = Partial<Record<QuestId, QuestProgress>>;

/** 물약 회복량 보상은 완료 기록에서 읽는다. 옛 저장에서 받은 도르의 주머니 효과도 이어진다. */
export function questFlaskHealBonus(state: QuestState): number {
  return QUESTS.reduce((heal, quest) => heal + (state[quest.id]?.status === 'done' ? quest.rewardFlask?.heal ?? 0 : 0), 0);
}

/** 마친 단계 수. 목표를 다 채웠으면(보고 전·후 모두) 단계 수와 같고, 받지 않았으면 0이다. */
export function completedSteps(def: QuestDef, progress: QuestProgress | undefined): number {
  if (!progress) return 0;
  const total = def.steps?.length ?? 1;
  return progress.status === 'done' || progress.status === 'ready' ? total : Math.min(total - 1, progress.step ?? 0);
}

/** 완료한 단계에서 받은 물약 병의 추가 사용 횟수. */
export function earnedStepFlaskCharges(state: QuestState): number {
  return QUESTS.reduce((charges, quest) => {
    if (!quest.steps) return charges;
    const completed = completedSteps(quest, state[quest.id]);
    return charges + quest.steps.slice(0, completed).reduce((total, step) => total + (step.rewardFlaskCharges ?? 0), 0);
  }, 0);
}

/** 마친 단계에서 받은 공명의 자람들 (퀘스트 순서·단계 순서). grownResonance로 기본 공명에 덮어쓴다. */
export function earnedResonanceGrowths(state: QuestState): ResonanceGrowth[] {
  return QUESTS.flatMap(quest => quest.steps
    ? quest.steps.slice(0, completedSteps(quest, state[quest.id])).flatMap(step => step.rewardResonance ? [step.rewardResonance] : [])
    : []);
}

export interface EarnedStepReward { quest: QuestDef; step: number; reward: StepReward }

/**
 * before에서 after로 바뀌며 새로 마친 단계의 중간 보상. 대화로 마쳤든 처치·살펴보기로 마쳤든
 * 두 상태만 견주므로 같은 단계의 보상을 두 번 주지 않는다.
 */
export function stepRewardsBetween(before: QuestState, after: QuestState, quests: readonly QuestDef[] = QUESTS): EarnedStepReward[] {
  const earned: EarnedStepReward[] = [];
  for (const quest of quests) {
    if (!quest.steps) continue;
    const from = completedSteps(quest, before[quest.id]);
    const to = completedSteps(quest, after[quest.id]);
    for (let step = from; step < to; step++) {
      const reward = quest.steps[step]!.reward;
      if (reward) earned.push({ quest, step, reward });
    }
  }
  return earned;
}

/** 작은 단락 목록. sections가 없으면 퀘스트 전체가 단락 하나다. */
export function questSections(def: QuestDef): QuestSection[] {
  return def.sections ?? [{ title: def.title, steps: def.steps?.length ?? 1 }];
}

/** index번째 작은 단락이 차지하는 단계 [처음, 끝) */
export function sectionRange(def: QuestDef, index: number): readonly [number, number] {
  const sections = questSections(def);
  const from = sections.slice(0, index).reduce((total, s) => total + s.steps, 0);
  return [from, from + sections[index]!.steps];
}

/** 이 단계가 든 작은 단락의 번호 */
export function sectionOfStep(def: QuestDef, step: number): number {
  const sections = questSections(def);
  let end = 0;
  for (let i = 0; i < sections.length; i++) {
    end += sections[i]!.steps;
    if (step < end) return i;
  }
  return sections.length - 1;
}

/** 머리 위와 미니맵에 띄우는 표시 */
/**
 * 머리 위 표시. 메인 퀘스트(main)는 노란색, 서브 퀘스트는 초록색(sub-)으로 나눈다.
 * 진행 중(progress)과 말 걸 대상(target)은 메인·서브 구분 없이 하나다.
 */
export type QuestMarker = 'new' | 'ready' | 'sub-new' | 'sub-ready' | 'progress' | 'target';

/** 여러 표시가 겹칠 때 먼저 보여 줄 순서 */
export const MARKER_PRIORITY: QuestMarker[] = ['ready', 'sub-ready', 'new', 'sub-new', 'target', 'progress'];

/** 새 퀘스트나 완료할 퀘스트 표시를 메인/서브에 맞춘다. */
export function questMarker(def: QuestDef, kind: 'new' | 'ready'): QuestMarker {
  return def.main ? kind : `sub-${kind}`;
}

/** 현재 단계의 목표. 기존 단일 목표 저장은 step 없이 그대로 읽는다. */
/** 지금 단계의 목표. 퀘스트 상태를 함께 주면 자리를 비운 상대 대신 맡은 사람(standIn)까지 반영한다. */
export function currentObjective(def: QuestDef, progress?: QuestProgress, state?: QuestState): QuestObjective {
  const objective = def.steps?.[progress?.step ?? 0] ?? def.objective;
  const standIn = state && activeStandIn(objective, state);
  return standIn ? { ...objective, npc: standIn.npc, label: standIn.label, lines: standIn.lines } : objective;
}

function activeStandIn({ standIn }: QuestObjective, state: QuestState): StandIn | undefined {
  if (!standIn || (standIn.until && state[standIn.until]?.status === 'done')) return undefined;
  return reachedMoment(standIn.since, state) ? standIn : undefined;
}

export function reportTo(def: QuestDef): NpcId { return def.turnIn ?? def.giver; }

/** 습격의 밤 동안에는 일상 서브 의뢰를 잠시 숨기고, 첫날 한정 의뢰(dayOnly)는 습격 이후에도 열지 않는다. */
export function isSubPaused(def: QuestDef, state: QuestState): boolean {
  if (def.main) return false;
  if (state['festival-eve']?.status !== 'done') return false;
  return !!def.dayOnly || state['village-raid']?.status !== 'done';
}

/** 아직 받지 않았고 지금 받을 수 있는 퀘스트인가 (떠나기 전 확인, story/departure.ts) */
export function canStartQuest(id: QuestId, state: QuestState): boolean {
  const def = QUESTS.find(q => q.id === id);
  return !!def && canStart(def, state);
}

function canStart(def: QuestDef, state: QuestState): boolean {
  if (isSubPaused(def, state) || state[def.id]) return false;
  if (def.requires && state[def.requires]?.status !== 'done') return false;
  if (def.requiresStep) {
    const req = state[def.requiresStep.quest];
    if (!req) return false;
    if (req.status !== 'done' && (req.step ?? 0) < def.requiresStep.minStep) return false;
  }
  return !(def.closesAt && reachedMoment(def.closesAt, state));
}

/** 완료한 메인 다음 의뢰를 자동 수락한다. 첫 수련은 루안에게 직접 받는다. */
export function continueMainQuest(state: QuestState): QuestState {
  let result = state;
  for (const q of QUESTS) {
    if (q.lateAccept && state[q.lateAccept]?.status === 'done' && canStart(q, state)) result = { ...result, [q.id]: { status: 'active', count: 0 } };
  }
  if (QUESTS.some(q => q.main && result[q.id] && result[q.id]!.status !== 'done')) return result;
  const next = QUESTS.find(q => q.main && q.requires && canStart(q, result));
  return next ? { ...result, [next.id]: { status: 'active', count: 0 } } : result;
}

/** 메인 때문에 이 사람이 지금 서브 의뢰 이야기를 하지 않는지 (holdsSubs) */
function holdsSubTalk(npc: NpcId, state: QuestState): boolean {
  return QUESTS.some(q => {
    const progress = state[q.id];
    if (!q.holdsSubs?.npcs.includes(npc) || !progress || progress.status === 'done') return false;
    const step = progress.step ?? 0;
    return step >= q.holdsSubs.steps[0] && step <= q.holdsSubs.steps[1];
  });
}

/** 이 사람과 지금 이야기할 수 있는 퀘스트 (메인 먼저) */
function questsFor(npc: NpcId, state: QuestState): QuestDef[] {
  const mainOnly = holdsSubTalk(npc, state);
  return QUESTS.filter(q => !isSubPaused(q, state) && (q.main || !mainOnly)).sort((a, b) => Number(!!b.main) - Number(!!a.main));
}

export function markerFor(npc: NpcId, state: QuestState): QuestMarker | undefined {
  const ordered = questsFor(npc, state);
  const mainReady = ordered.find(q => q.main && reportTo(q) === npc && state[q.id]?.status === 'ready');
  if (mainReady) return 'ready';
  // 메인 진행 대상은 완료 대기 중인 서브 의뢰보다 먼저 안내한다.
  const mainTarget = ordered.find(q => q.main && state[q.id]?.status === 'active' && currentObjective(q, state[q.id], state).npc === npc);
  if (mainTarget) return 'target';
  const subReady = ordered.find(q => !q.main && reportTo(q) === npc && state[q.id]?.status === 'ready');
  if (subReady) return 'sub-ready';
  const fresh = ordered.find(q => q.giver === npc && canStart(q, state));
  if (fresh) return questMarker(fresh, 'new');
  const subTarget = ordered.find(q => !q.main && state[q.id]?.status === 'active' && currentObjective(q, state[q.id], state).npc === npc);
  if (subTarget) return 'target';
  if (ordered.some(q => (q.giver === npc || reportTo(q) === npc) && state[q.id]?.status === 'active')) return 'progress';
  return undefined;
}

export interface TalkResult {
  lines: DialogueLine[];
  state: QuestState;
  accepted?: QuestDef;
  completed?: QuestDef;
  progressed?: QuestDef;
  next?: QuestDef;
  /** 이 대화로 마친 단계 (단계 보상 rewardSkill을 준다) */
  stepDone?: QuestObjective;
}

function finish(state: QuestState, def: QuestDef, lines: DialogueLine[]): TalkResult {
  const objective = currentObjective(def, state[def.id]);
  const done: QuestState = { ...state, [def.id]: { ...state[def.id]!, status: 'done', count: objective.need } };
  const nextState = continueMainQuest(done);
  // 저절로 받은 퀘스트들: 늦게 받는 서브 의뢰(lateAccept)의 대사가 먼저, 이어서 다음 메인의 대사. 알림에는 메인을 보인다.
  const started = QUESTS.filter(q => !done[q.id] && nextState[q.id]).sort((a, b) => Number(!!a.main) - Number(!!b.main));
  const next = started.find(q => q.main) ?? started[0];
  const farewell = activeStandIn(objective, state)?.done ?? def.done;
  return { lines: [...lines, ...farewell, ...started.flatMap(q => pickLines(q.offer, q.offerIf, nextState))], state: nextState, completed: def, next };
}

/** 메인 완료 > 메인 목표 > 서브 완료 > 서브 목표 > 새 의뢰 > 진행 안내 순서. */
export function talkTo(npc: NpcId, state: QuestState, map?: MapId): TalkResult | undefined {
  const ordered = questsFor(npc, state);
  const onMap = (obj: QuestObjective) => !map || !obj.map || obj.map === map;
  const talkStep = (def: QuestDef): TalkResult => {
    const objective = currentObjective(def, state[def.id], state);
    const waiting = waitingLines(objective, state);
    if (waiting) return { lines: waiting, state };
    const next = advance(state, def, 1);
    const lines = objective.lines ? pickLines(objective.lines, objective.linesIf, state) : pickLines(def.target ?? [], def.targetIf, state);
    if (def.completeOnTarget && next[def.id]?.status === 'ready') return { ...finish(next, def, lines), stepDone: objective };
    return { lines, state: next, progressed: def, stepDone: objective };
  };
  const mainReady = ordered.find(q => q.main && reportTo(q) === npc && state[q.id]?.status === 'ready');
  if (mainReady) return finish(state, mainReady, []);
  const mainTarget = ordered.find(q => q.main && state[q.id]?.status === 'active' && currentObjective(q, state[q.id]).event === 'talk' && currentObjective(q, state[q.id], state).npc === npc && onMap(currentObjective(q, state[q.id], state)));
  const subReady = ordered.find(q => !q.main && reportTo(q) === npc && state[q.id]?.status === 'ready');
  const subTarget = ordered.find(q => !q.main && state[q.id]?.status === 'active' && currentObjective(q, state[q.id]).event === 'talk' && currentObjective(q, state[q.id], state).npc === npc && onMap(currentObjective(q, state[q.id], state)));
  // 메인이 서브를 기다리는 중이면(waitWhile) 같은 사람의 서브 대화를 먼저 한다: 그래야 기다리는 까닭이 풀린다.
  const mainWaits = mainTarget && waitingLines(currentObjective(mainTarget, state[mainTarget.id]), state) && (subReady || subTarget);
  if (mainTarget && !mainWaits) return talkStep(mainTarget);
  if (subReady) return finish(state, subReady, []);
  if (subTarget) return talkStep(subTarget);
  const offer = ordered.find(q => q.giver === npc && canStart(q, state));
  if (offer) return { lines: pickLines(offer.offer, offer.offerIf, state), state: { ...state, [offer.id]: { status: 'active', count: 0 } }, accepted: offer };
  for (const q of ordered) {
    if (state[q.id]?.status !== 'active') continue;
    const lines = reminderFor(q, npc, state[q.id]!);
    if (lines?.length) return { lines, state };
  }
  return undefined;
}

/** 진행 중인 퀘스트에서 이 사람이 할 안내 (단계별 안내 > 사람별 안내 > 의뢰인의 안내) */
function reminderFor(def: QuestDef, npc: NpcId, progress: QuestProgress): DialogueLine[] | undefined {
  const stepped = def.remindersByStep?.[npc];
  if (stepped) {
    const step = progress.step ?? 0;
    return stepped.find(r => step >= r.steps[0] && step <= r.steps[1])?.lines;
  }
  return def.remindersByNpc?.[npc] ?? (def.giver === npc ? def.reminder : undefined);
}

function advance(state: QuestState, def: QuestDef, by: number): QuestState {
  const current = state[def.id]!;
  const objective = currentObjective(def, current);
  const count = Math.min(objective.need, current.count + by);
  if (count === objective.need && def.steps && (current.step ?? 0) + 1 < def.steps.length) {
    return { ...state, [def.id]: { status: 'active', count: 0, step: (current.step ?? 0) + 1 } };
  }
  return { ...state, [def.id]: { ...current, status: count >= objective.need ? 'ready' : 'active', count } };
}

export interface QuestUpdate { quest: QuestDef; count: number; need: number; ready: boolean }

export function recordEvent(state: QuestState, event: QuestEvent): { state: QuestState; updates: QuestUpdate[] } {
  let next = state;
  const updates: QuestUpdate[] = [];
  for (const q of QUESTS) {
    if (isSubPaused(q, state)) continue;
    const o = currentObjective(q, state[q.id]);
    if (state[q.id]?.status !== 'active' || o.event !== event.type || event.type === 'talk') continue;
    if ('map' in event && o.map && o.map !== event.map) continue;
    if (event.type === 'kill' && (o.encounter !== event.encounter || (o.monster && o.monster !== event.monster))) continue;
    if (event.type === 'inspect' && o.spot !== event.spot) continue;
    next = advance(next, q, 1);
    updates.push({ quest: q, count: Math.min(o.need, state[q.id]!.count + 1), need: o.need, ready: next[q.id]!.status === 'ready' });
  }
  return { state: next, updates };
}

export function trackedQuests(state: QuestState): Array<{ quest: QuestDef; progress: QuestProgress }> {
  return QUESTS.filter(q => state[q.id] && state[q.id]!.status !== 'done' && !isSubPaused(q, state))
    .sort((a, b) => Number(!!b.main) - Number(!!a.main))
    .map(q => ({ quest: q, progress: state[q.id]! }));
}

// ---------------------------------------------------------------- 저장

export const QUEST_SAVE_KEY = 'untitled-rpg.quests';
export const QUEST_SAVE_VERSION = 1;

/** 저장된 문자열을 읽는다. 깨졌거나 모르는 값은 버린다 (퀘스트마다 따로). */
export function parseQuests(raw: string | null): QuestState {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof data !== 'object' || data === null) return {};
  const { version, quests } = data as { version?: unknown; quests?: unknown };
  if (version !== QUEST_SAVE_VERSION || typeof quests !== 'object' || quests === null) return {};
  const state: QuestState = {};
  for (const [id, value] of Object.entries(quests)) {
    const def = BY_ID.get(id as QuestId);
    if (!def || typeof value !== 'object' || value === null) continue;
    const { status, count, step } = value as Partial<QuestProgress>;
    if (step !== undefined && (!Number.isInteger(step) || step < 0 || step >= (def.steps?.length ?? 1))) continue;
    const objective = currentObjective(def, { status: 'active', count: 0, step });
    if (status !== 'active' && status !== 'ready' && status !== 'done') continue;
    if (!Number.isInteger(count) || count! < 0) continue;
    const clamped = Math.min(count!, objective.need);
    // 목표 수를 바꿨을 때도 말이 되게 상태를 다시 맞춘다(다단계 중간 완료는 다음 단계로 넘긴다).
    if (status !== 'done' && clamped >= objective.need && def.steps && (step ?? 0) + 1 < def.steps.length) {
      state[def.id] = { status: 'active', count: 0, step: (step ?? 0) + 1 };
    } else {
      state[def.id] = { status: status === 'done' ? 'done' : clamped >= objective.need ? 'ready' : 'active', count: clamped, ...(step !== undefined ? { step } : {}) };
    }
  }
  return continueMainQuest(skipPassedTutorials(state));
}

/**
 * 전투 수련이나 나중에 끼워 넣은 메인(insertedLater)이 없던 때의 저장: 이미 그보다 뒤의 메인 퀘스트를 받았으면 끝낸 것으로 친다.
 * (그러지 않으면 한창 진행 중인 사람에게 처음 수련이나 지나온 장의 일이 다시 끼어든다.)
 */
export function skipPassedTutorials(state: QuestState): QuestState {
  const mains = QUESTS.filter((q) => q.main);
  let next = state;
  mains.forEach((q, i) => {
    if (!(q.tutorial || q.insertedLater) || next[q.id]?.status === 'done') return;
    if (!mains.slice(i + 1).some((later) => !later.tutorial && next[later.id])) return;
    const last = q.steps?.at(-1) ?? q.objective;
    next = { ...next, [q.id]: { status: 'done', count: last.need, ...(q.steps ? { step: q.steps.length - 1 } : {}) } };
  });
  return next;
}

export function serializeQuests(state: QuestState): string {
  return JSON.stringify({ version: QUEST_SAVE_VERSION, quests: state });
}
