import type { MonsterKind } from '../combat/monsterTypes.ts';
import type { DialogueLine } from './dialogues.ts';
import type { NpcId } from '../world/npcs.ts';
import type { MapId } from '../world/maps.ts';
import type { ItemId } from '../items/inventory.ts';
import type { EnhanceSlotId, GearId } from '../items/equipment.ts';
import type { SkillId } from '../entities/skills.ts';
import type { ResonanceGrowth } from '../combat/resonance.ts';

import { BRAM_DUEL_RESONANCE, QUESTS } from './questDefs.ts';

export { BRAM_DUEL_RESONANCE, QUESTS };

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
