// 맵 연기 테스트(구조 개편의 안전망, docs/refactor-plan.md 0단계).
// 맵 × 대표 퀘스트 상태마다 실제 게임을 열어 1초 돌린 뒤, 겉으로 드러나는 상태의 "지문"을 뜬다:
// 서 있는 사람과 머리 위 표시, 살아 있는 적, 말 걸기·살펴보기 자리, 출구마다 막는 까닭,
// 쓰러지면 다시 일어날 자리, 만들어진 연출 객체, 페이지 오류. 지문은 tools/map-smoke.snapshot.json과 같아야 한다.
// 구조만 옮기는 커밋은 지문을 바꾸지 않는다. 일부러 동작을 바꿨다면 UPDATE_SNAPSHOT=1로 다시 떠서 차이를 함께 커밋한다.
//   CHROMIUM_PATH=/opt/pw-browsers/chromium node --test tools/map-smoke-browser.mjs
//   UPDATE_SNAPSHOT=1 CHROMIUM_PATH=... node --test tools/map-smoke-browser.mjs
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { BrowserHarness } from './browser-harness.mjs';
import { QUESTS, continueMainQuest, serializeQuests } from '../src/story/quests.ts';
import { MAPS } from '../src/world/maps.ts';
import { HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM, HOSPICE_WARD } from '../src/world/hospiceRooms.ts';

const SNAPSHOT = new URL('./map-smoke.snapshot.json', import.meta.url);
const UPDATE = process.env.UPDATE_SNAPSHOT === '1';
const ALL_MAPS = Object.keys(MAPS);

// ---------------------------------------------------------------- 퀘스트 상태

const doneEntry = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
/** id까지(포함) 메인 퀘스트를 모두 마치고 다음 메인을 받은 상태 */
function mainsThrough(id) {
  const state = {};
  for (const q of QUESTS) {
    if (q.main) state[q.id] = doneEntry(q);
    if (q.id === id) break;
  }
  return continueMainQuest(state);
}
/** 메인 id 바로 앞까지 마치고 id를 step 단계로 진행 중인 상태 */
function mainAt(id, step) {
  const mains = QUESTS.filter(q => q.main);
  const i = mains.findIndex(q => q.id === id);
  const base = i > 0 ? mainsThrough(mains[i - 1].id) : {};
  return { ...base, [id]: { status: 'active', step, count: 0 } };
}
const withSide = (base, id, step) => ({ ...base, [id]: { status: 'active', step, count: 0 } });

const ch3Done = mainsThrough('undying-garden');
const village = ['village', 'village-north'];

/** [이름, 퀘스트 상태, 맵 목록] */
const SCENARIOS = [
  ['처음', {}, ALL_MAPS],
  ['1장 끝', mainsThrough('first-sword'), ALL_MAPS],
  ['2장 끝', mainsThrough('rising-boat'), ALL_MAPS],
  ['3장 끝', ch3Done, ALL_MAPS],
  ['셋이서 만드는 등불 개울', mainAt('three-lanterns', 3), ['east-stream', 'village-north']],
  ['셋이서 만드는 등불 집 앞', mainAt('three-lanterns', 6), ['village-north']],
  ['저녁 순찰', mainAt('evening-patrol', 0), ['south-field', 'village']],
  ['축제 전야 광장', mainAt('festival-eve', 0), village],
  ['습격 남문', mainAt('village-raid', 0), village],
  ['습격 북쪽 길', mainAt('village-raid', 5), village],
  ['습격 뒤', mainAt('missing-sia', 0), [...village, 'in-clinic', 'in-linea']],
  ['숲에서 들린 소리 들판', mainAt('forest-voice', 2), ['south-field', 'village']],
  ['숲에서 들린 소리 숲', mainAt('forest-voice', 6), ['west-forest']],
  ['숲에서 들린 소리 귀환', mainAt('forest-voice', 7), ['village', 'in-clinic']],
  ['사라지는 호박파이 부엌', { ...mainAt('harvest-help', 0), 'pumpkin-pie': { status: 'active', step: 0, count: 0 } }, ['in-inn']],
  ['사라지는 호박파이 추격', { ...mainAt('harvest-help', 0), 'pumpkin-pie': { status: 'active', step: 4, count: 0 } }, ['village']],
  ['떠날 채비', mainAt('farewell', 1), [...village, 'east-stream']],
  ['밤의 종소리', mainAt('night-bell', 1), ['ferry-village', 'in-ferry-inn']],
  ['두 개의 종소리 해질녘', mainAt('two-bells', 1), ['ferry-village']],
  ['그날 밤에도', mainAt('that-night', 2), ['ferry-village', 'in-ferry-inn']],
  ['마르타의 노래', mainAt('marta-song', 1), ['abandoned-foundry', 'ferry-village']],
  ['사라진 청동 숨어들기', mainAt('missing-bronze', 1), ['in-ferry-morgan-warehouse', 'ferry-village']],
  ['종의 혀 조용한 늪', mainAt('bell-tongue', 3), ['reed-swamp']],
  ['종의 혀 추를 메고 달아나기', mainAt('bell-tongue', 4), ['reed-swamp']],
  ['안개섬', mainAt('mist-island', 1), ['mist-island', 'ferry-village']],
  ['안개를 잣는 자', mainAt('mist-weaver', 1), ['mist-island']],
  ['다시 뜨는 배', mainAt('rising-boat', 2), ['ferry-village', 'in-ferry-marta-smithy']],
  ['흰 꽃 표식 순례자', mainAt('white-flower-mark', 2), ['river-road', 'east-bank']],
  ['흰 꽃 표식 사냥개', mainAt('white-flower-mark', 8), ['willow-field', 'willow-village']],
  ['강 끝의 약속 나루터', mainAt('river-end-promise', 1), ['willow-village', 'ferry-village']],
  ['강 끝의 약속 렌', mainAt('river-end-promise', 4), ['willow-village', 'in-willow-station']],
  ['정원 골목', mainAt('undying-garden', 2), ['pond-village', 'pilgrim-road']],
  ['정원 수로', mainAt('undying-garden', 4), ['pond-village']],
  ['정원지기', mainAt('undying-garden', 11), ['pond-village']],
  ['다시 흐르는 아침', mainAt('undying-garden', 14), ['pond-village']],
  ['아린의 화분 미끄럼이', withSide(mainsThrough('river-end-promise'), 'arin-flowerpot', 3), ['willow-field']],
  ['아린의 화분 우물', withSide(mainsThrough('river-end-promise'), 'arin-flowerpot', 11), ['willow-village']],
  ['카야의 덫 밭고랑', withSide(ch3Done, 'kaya-snares', 2), ['pond-village']],
  ['카야의 덫 샘터', withSide(ch3Done, 'kaya-snares', 6), ['pond-backwood', 'pond-village']],
  ['행렬의 뒤 수레 늑대', mainAt('refugee-column', 1), ['frost-ridge-road', 'pond-village']],
  ['행렬의 뒤 결투 앞', mainAt('refugee-column', 4), ['frost-ridge-road']],
  ['행렬의 뒤 결투 뒤',mainAt('refugee-column', 5), ['frost-ridge-road']],
  ['행렬의 뒤 곰', mainAt('refugee-column', 6), ['frost-ridge-road']],
  ['행렬의 뒤 야영지 밤', mainAt('refugee-column', 9), ['refugee-camp']],
  ['행렬의 뒤 바리케이드', mainAt('refugee-column', 12), ['refugee-camp']],
  ['행렬의 뒤 길이 열림', mainAt('refugee-column', 14), ['refugee-camp']],
  ['역참의 정보상 수레', mainAt('station-informant', 2), ['jaeneomi-station', 'refugee-camp']],
  ['역참의 정보상 뒷방', mainAt('station-informant', 7), ['in-jaeneomi-tavern', 'in-jaeneomi-backroom', 'jaeneomi-station']],
  ['역참의 정보상 약방', mainAt('station-informant', 3), ['in-jaeneomi-apothecary']],
  ['역참의 정보상 초소', mainAt('station-informant', 9), ['messenger-post']],
  ['역참의 정보상 상자', mainAt('station-informant', 11), ['messenger-post']],
  ['역참의 정보상 끝', mainsThrough('station-informant'), ['jaeneomi-station', 'in-jaeneomi-backroom', 'refugee-camp']],
  ['서리 수레 눈사태 길', mainAt('frost-cart', 1), ['blizzard-pass', 'jaeneomi-station']],
  ['서리 수레 여울', mainAt('frost-cart', 3), ['blizzard-pass']],
  ['서리 수레 하겔', mainAt('frost-cart', 7), ['blizzard-pass']],
  ['서리 수레 그날 밤', mainAt('frost-cart', 9), ['blizzard-pass']],
  ['서리 수레 갈림길', mainAt('frost-cart', 10), ['white-spring-fork', 'blizzard-pass']],
  ['서리 수레 끝', mainsThrough('frost-cart'), ['white-spring-fork', 'blizzard-pass']],
  ['서리 수레 끝 약방', mainsThrough('frost-cart'), ['in-jaeneomi-apothecary', 'jaeneomi-station']],
  ['백합의 문 이정표', mainAt('lily-gate', 0), ['white-spring-fork', 'lily-pilgrim-road']],
  ['백합의 문 순례 수레', mainAt('lily-gate', 1), ['lily-pilgrim-road', 'white-spring-fork']],
  ['백합의 문 문지기', mainAt('lily-gate', 3), ['white-spring-town', 'white-spring-hospice']],
  ['백합의 문 치유', mainAt('lily-gate', 4), ['white-spring-hospice', 'white-spring-town']],
  ['백합의 문 끝', mainAt('clouded-spring', 0), ['white-spring-town', 'in-white-spring-town-hall', 'white-spring-hospice', 'lily-pilgrim-road']],
  ['흐려진 샘 흐린 물', mainAt('clouded-spring', 1), ['white-spring-hospice', HOSPICE_WARD, HOSPICE_HERB_ROOM, 'spring-source']],
  ['흐려진 샘 근원', mainAt('clouded-spring', 3), ['spring-source', 'white-spring-hospice']],
  ['흐려진 샘 수련 어미', mainAt('clouded-spring', 7), ['spring-source']],
  ['흐려진 샘 끝', mainsThrough('clouded-spring'), ['spring-source', 'white-spring-hospice', 'white-spring-town']],
  ['하얀 샘의 약속 병실', mainAt('white-spring-promise', 1), ['white-spring-hospice', HOSPICE_WARD, HOSPICE_PRAYER_ROOM]],
  ['하얀 샘의 약속 서문', mainAt('white-spring-promise', 7), ['white-spring-town', 'white-spring-hospice']],
  ['하얀 샘의 약속 끝', mainsThrough('white-spring-promise'), ['white-spring-town', 'white-spring-hospice']],
  ['손등의 흰 꽃 답장', withSide(mainsThrough('white-spring-promise'), 'white-flower-letters', 3), ['white-spring-town', 'white-spring-hospice']],
  ['약초밭 권속', withSide(mainsThrough('white-spring-promise'), 'abbess-herb-garden', 0), ['lily-herb-garden', 'white-spring-town']],
  ['약초밭 옛 돌등', withSide(mainsThrough('white-spring-promise'), 'abbess-herb-garden', 2), ['lily-herb-garden']],
  ['돌아온 로웬 언덕', mainAt('return-square', 1), ['east-stream', ...village]],
  ['돌아온 로웬 광장', mainAt('return-square', 4), [...village, 'in-home', 'in-linea', 'in-clinic']],
  ['다시 밟는 광장 끝', mainsThrough('return-square'), [...village, 'in-home']],
  ['등불 상자 재회', mainAt('lantern-box', 1), ['village-north', 'in-home', 'in-linea', 'in-clinic']],
  ['등불 상자 에일라', mainAt('lantern-box', 2), ['in-linea', 'in-clinic']],
  ['등불 상자 첫 우물', mainAt('lantern-box', 3), ['village-north', 'in-linea']],
  ['등불 상자 상자', mainAt('lantern-box', 4), ['village-north', 'in-home']],
  ['등불 상자 촌장', mainAt('lantern-box', 5), [...village, 'in-chief']],
  ['등불 상자 끝', mainsThrough('lantern-box'), [...village, 'in-home', 'in-linea']],
  ['바람 쐬는 날 손수레', mainAt('linea-outing', 3), ['village-north', 'in-linea']],
  ['바람 쐬는 날 우물가', mainAt('linea-outing', 4), ['village-north', 'in-linea']],
  ['바람 쐬는 날 해 질 녘', mainAt('linea-outing', 5), ['in-linea', 'in-home']],
  ['불 켜진 밤 수련장', mainAt('lit-night', 3), village],
  ['불 켜진 밤 저녁', mainAt('lit-night', 6), village],
  ['불 켜진 밤 첫 무리', mainAt('lit-night', 8), ['village-north', 'in-chief', 'in-home']],
  ['불 켜진 밤 꺼진 횃불', mainAt('lit-night', 9), ['village-north']],
  ['불 켜진 밤 이튿날', mainAt('lit-night', 12), village],
  ['불 켜진 밤 끝', mainsThrough('lit-night'), [...village, 'in-home', 'in-linea']],
  ['돌아온 제자의 검 겨루기', withSide(mainsThrough('lit-night'), 'returned-sword', 1), ['village']],
  ['북쪽 유적 문 앞', mainAt('ruins-stele', 1), ['village-north', 'in-linea']],
  ['북쪽 유적 서리 박쥐', mainAt('ruins-stele', 3), ['north-ruins-outer', 'village-north']],
  ['북쪽 유적 깨어난 석상', mainAt('ruins-stele', 5), ['north-ruins-outer']],
  ['북쪽 유적 막힌 길', mainAt('three-tablets', 1), ['north-ruins-outer']],
  ['북쪽 유적 도르래', mainAt('three-tablets', 6), ['north-ruins-outer']],
  ['북쪽 유적 돌문의 석상', withSide(mainAt('inner-sound', 1), 'new-forging', 1), ['north-ruins-outer']],
  ['북쪽 유적 끝', mainsThrough('inner-sound'), ['north-ruins-outer', 'village-north', 'village']],
  ['안쪽 성소 계단', mainAt('sleeping-sanctum', 0), ['north-ruins-sanctum', 'north-ruins-outer']],
  ['안쪽 성소 깨어난 돌들', mainAt('sleeping-sanctum', 4), ['north-ruins-sanctum']],
  ['안쪽 성소 네 홈의 문', mainAt('sleeping-sanctum', 5), ['north-ruins-sanctum']],
  ['안쪽 성소 돌기둥', mainAt('thousand-years', 0), ['north-ruins-sanctum']],
  ['안쪽 성소 무릎 꿇은 파수꾼', mainAt('thousand-years', 2), ['north-ruins-sanctum']],
  ['등불 하나 로웬', mainAt('one-lantern', 1), ['in-chief', 'in-home', 'village-north']],
  ['등불 하나 등불의 방', withSide(mainAt('one-lantern', 3), 'second-forging', 0), ['north-ruins-sanctum', 'in-smithy']],
  ['등불 하나 끝', mainsThrough('one-lantern'), ['north-ruins-sanctum', 'north-ruins-outer', 'village-north', 'village']],
  // 9장 「하얀 수레」
  ['하얀 수레 떠나는 아침', mainAt('over-the-pass', 1), ['in-linea', 'in-home', 'village', 'white-spring-town']],
  ['하얀 수레 고개의 찻물', mainAt('over-the-pass', 8), ['east-pass', 'village', 'in-linea']],
  ['하얀 수레 배삯', withSide(mainAt('over-the-pass', 11), 'changed-bellringer', 0), ['ferry-village', 'reed-swamp', 'east-bank']],
  ['하얀 수레 동쪽 강변', withSide(mainAt('over-the-pass', 14), 'changed-bellringer', 1), ['east-bank', 'ferry-village', 'reed-swamp']],
  ['순례자 아랫길 어귀', mainAt('pilgrim-lower-road', 1), ['pilgrim-gorge', 'east-bank']],
  ['순례자 아랫길 승강대', mainAt('pilgrim-lower-road', 3), ['pilgrim-gorge']],
  ['순례자 아랫길 모닥불', mainAt('pilgrim-lower-road', 4), ['pilgrim-gorge']],
  ['순례자 아랫길 새벽', mainAt('pilgrim-lower-road', 5), ['pilgrim-gorge']],
  ['순례자 아랫길 멈춘 수레', mainAt('pilgrim-lower-road', 6), ['pilgrim-gorge']],
  ['순례자 아랫길 끝', mainsThrough('pilgrim-lower-road'), ['pilgrim-gorge', 'east-bank', 'ferry-village', 'village']],
  // 10장
  ['협곡의 잿불 불길', mainAt('gorge-embers', 1), ['pilgrim-gorge']],
  ['협곡의 잿불 늑대', mainAt('gorge-embers', 3), ['pilgrim-gorge']],
  ['협곡의 잿불 카르가스', mainAt('gorge-embers', 5), ['pilgrim-gorge']],
  ['협곡의 잿불 수레', mainAt('gorge-embers', 7), ['pilgrim-gorge']],
  ['하얀 병실 서문', mainAt('white-ward', 0), ['white-spring-town', 'white-spring-hospice', 'pilgrim-gorge']],
  ['하얀 병실 검사', mainAt('white-ward', 1), ['white-spring-hospice', 'white-spring-town']],
  ['하얀 병실 밤', mainAt('white-ward', 2), [HOSPICE_WARD, HOSPICE_HERB_ROOM]],
  ['하얀 병실 새벽', mainAt('white-ward', 4), [HOSPICE_WARD]],
  ['하얀 병실 창가', mainAt('white-ward', 6), [HOSPICE_WARD, 'white-spring-hospice']],
  ['주인 잃은 짐 주인 찾기', withSide(mainsThrough('white-ward'), 'lost-luggage', 3), ['white-spring-town']],
  ['하얀 병실 끝', mainsThrough('white-ward'), ['white-spring-town', 'white-spring-hospice', HOSPICE_WARD, 'pilgrim-gorge']],
  // 11장
  ['잠든 병실의 손님 물 긷기', mainAt('ward-visitor', 1), [HOSPICE_WARD, HOSPICE_HERB_ROOM]],
  ['잠든 병실의 손님 낯선 이', mainAt('ward-visitor', 2), [HOSPICE_WARD]],
  ['잠든 병실의 손님 기도실', mainAt('ward-visitor', 4), [HOSPICE_PRAYER_ROOM, HOSPICE_WARD, 'white-spring-hospice']],
  ['벽 밑의 순찰병 식은 비탈', mainAt('wall-patrol', 0), ['pilgrim-gorge', HOSPICE_WARD]],
  ['벽 밑의 순찰병 발자국', mainAt('wall-patrol', 1), ['plateau-foot', 'pilgrim-gorge']],
  ['벽 밑의 순찰병 외침', mainAt('wall-patrol', 2), ['plateau-foot']],
  ['벽 밑의 순찰병 거울', mainAt('wall-patrol', 4), ['plateau-foot']],
  ['벽 밑의 순찰병 모닥불의 밤', mainAt('wall-patrol', 5), ['plateau-foot']],
  ['벽 밑의 순찰병 방패선', mainAt('wall-patrol', 7), ['plateau-foot']],
  ['새겨진 문 조항', mainAt('carved-gate', 1), ['graben', 'plateau-foot']],
  ['새겨진 문 닳은 줄', withSide(mainAt('carved-gate', 2), 'grandma-reply', 1), ['graben']],
  ['새겨진 문 숙소', mainAt('carved-gate', 3), ['in-graben-barracks']],
  ['새겨진 문 끝', mainsThrough('carved-gate'), ['graben', 'in-graben-barracks', 'plateau-foot', HOSPICE_WARD, 'pilgrim-gorge']],
  // 12장
  ['제 발로 걷는 날 거리', mainAt('seventh-token', 2), ['graben-street', 'graben', 'in-graben-barracks']],
  ['제 발로 걷는 날 현상금', mainAt('seventh-token', 3), ['plateau-foot', 'graben-street']],
  ['벽 밖의 명부 서류', mainAt('outer-roster', 2), ['graben-camp', 'graben']],
  ['벽 밖의 명부 두 틈', mainAt('outer-roster', 4), ['graben-camp', 'graben-street']],
  ['종이 열 번 해 질 녘', withSide(mainAt('ten-bells', 0), 'ninth-sock', 0), ['graben-street', 'in-graben-barracks']],
  ['종이 열 번 밤 순찰', mainAt('ten-bells', 1), ['graben-street', 'graben']],
  ['종이 열 번 종탑', mainAt('ten-bells', 3), ['graben-street']],
  ['벽 안쪽의 하루 끝', withSide(mainsThrough('ten-bells'), 'pio-spar', 0), ['graben', 'graben-street', 'graben-camp', 'in-graben-barracks']],
  // 13장
  ['돌 속의 두드림 출발', mainAt('knock-in-stone', 0), ['graben', 'graben-camp']],
  ['돌 속의 두드림 돌 더미', mainAt('knock-in-stone', 2), ['stone-gorge', 'graben', 'graben-camp']],
  ['돌 속의 두드림 언덕', mainAt('knock-in-stone', 4), ['stone-gorge']],
  ['받침돌 하나 결 읽기', mainAt('keystone', 1), ['stone-gorge']],
  ['받침돌 하나 야영지', mainAt('keystone', 4), ['graben-camp', 'stone-gorge']],
  ['받침돌 하나 금 간 벽', mainAt('keystone', 5), ['stone-gorge', 'graben-street']],
  ['돌을 껴입는 자 갱도', mainAt('stone-wearer', 1), ['old-mine', 'stone-gorge']],
  ['돌을 껴입는 자 보스', mainAt('stone-wearer', 3), ['stone-gorge', 'old-mine']],
  ['돌을 껴입는 자 해 질 녘', mainAt('stone-wearer', 5), ['stone-gorge']],
  ['받침돌 하나 끝', withSide(mainsThrough('stone-wearer'), 'stone-tower', 0), ['stone-gorge', 'old-mine', 'graben', 'graben-camp', 'forest-cave', 'pass-cave', 'foundry-cave']],
  // 14장
  ['벽에 기댄 손님 성문 밖', mainAt('leaning-guest', 0), ['graben', 'graben-street']],
  ['벽에 기댄 손님 보증', mainAt('leaning-guest', 1), ['graben', 'graben-street']],
  ['벽에 기댄 손님 휴가', mainAt('leaning-guest', 4), ['graben', 'graben-street', 'in-graben-barracks']],
  ['해받이 마을 낮', withSide(mainAt('sun-village', 0), 'sealed-parcel', 0), ['sunlit-village', 'graben-camp', 'graben-street']],
  ['해받이 마을 저녁상', mainAt('sun-village', 2), ['sunlit-village']],
  ['해받이 마을 불빛 말', mainAt('sun-village', 3), ['sunlit-village']],
  ['해받이 마을 덧문', mainAt('sun-village', 4), ['sunlit-village']],
  ['해받이 마을 옛 돌', mainAt('sun-village', 6), ['sunlit-village']],
  ['반만 읽은 편지 글자', withSide(mainAt('half-read-letter', 1), 'ladle-and-half', 0), ['graben-street', 'graben-camp', 'graben']],
  ['반만 읽은 편지 책상', mainAt('half-read-letter', 3), ['in-graben-barracks', 'graben-street']],
  ['반만 읽은 편지 종탑', mainAt('half-read-letter', 4), ['graben-street', 'graben', 'in-graben-barracks']],
  ['반만 읽은 편지 끝', withSide(mainsThrough('half-read-letter'), 'ladle-and-half', 1), ['graben', 'graben-street', 'graben-camp', 'in-graben-barracks', 'sunlit-village']],
  // 15장
  ['꺼진 신호대 새벽', mainAt('dark-beacon', 0), ['in-graben-barracks', 'graben', 'graben-street']],
  ['꺼진 신호대 흔적', mainAt('dark-beacon', 1), ['sunlit-village']],
  ['꺼진 신호대 떼', mainAt('dark-beacon', 2), ['sunlit-village']],
  ['꺼진 신호대 창고 문', mainAt('dark-beacon', 4), ['sunlit-village', 'in-sunlit-cellar']],
  ['창고 안의 사람들', mainAt('cellar-people', 0), ['in-sunlit-cellar', 'sunlit-village']],
  ['창고 안의 사람들 거울', mainAt('cellar-people', 2), ['sunlit-village', 'in-sunlit-cellar']],
  ['창고 안의 사람들 어귀', mainAt('cellar-people', 3), ['sunlit-village']],
  ['사흘과 반나절 보스', mainAt('three-days', 0), ['sunlit-village']],
  ['사흘과 반나절 그날 밤', mainAt('three-days', 1), ['sunlit-village']],
  ['사흘과 반나절 도장', withSide(mainAt('three-days', 3), 'bent-mirror', 0), ['graben-street', 'graben', 'sunlit-village', 'in-sunlit-cellar']],
  ['사흘과 반나절 숙소', withSide(mainAt('three-days', 4), 'little-signaler', 0), ['in-graben-barracks', 'sunlit-village']],
  ['사흘과 반나절 끝', mainsThrough('three-days'), ['graben', 'graben-street', 'in-graben-barracks', 'graben-camp', 'sunlit-village', 'in-sunlit-cellar']],
  // 16장: 편지를 겹쳐 읽는 숙소와 며칠 전의 병실, 저녁의 해받이 마을, 벽 밑의 모닥불, 마른 물골의 밤
  ['참새 세 마리 편지', mainAt('three-sparrows', 0), ['graben-street', 'in-graben-barracks']],
  ['참새 세 마리 겹쳐 보기', mainAt('three-sparrows', 2), ['in-graben-barracks']],
  ['참새 세 마리 병실의 기억', mainAt('three-sparrows', 3), ['in-white-spring-hospice-ward']],
  ['세 줄이 만나는 곳 소식 값', withSide(mainAt('three-lines', 1), 'faster-route', 0), ['graben-street']],
  ['세 줄이 만나는 곳 저녁', mainAt('three-lines', 2), ['sunlit-village']],
  ['세 줄이 만나는 곳 지도', mainAt('three-lines', 3), ['sunlit-village']],
  ['세 줄이 만나는 곳 숙소', mainAt('three-lines', 4), ['in-graben-barracks', 'graben-street']],
  ['막힘 모닥불', mainAt('blocked-gully', 0), ['plateau-foot']],
  ['막힘 돌 더미', mainAt('blocked-gully', 1), ['plateau-foot']],
  ['막힘 따라 걷기', mainAt('blocked-gully', 2), ['dry-gully']],
  ['막힘 신발 자국', mainAt('blocked-gully', 3), ['dry-gully']],
  ['막힘 구르는 비탈', mainAt('blocked-gully', 4), ['dry-gully']],
  ['막힘 끊긴 계단', mainAt('blocked-gully', 5), ['dry-gully']],
  ['막힘 숙소', withSide(mainAt('blocked-gully', 6), 'pail-and-half', 0), ['in-graben-barracks', 'graben-camp', 'plateau-foot', 'dry-gully']],
  ['막힘 끝', mainsThrough('blocked-gully'), ['graben', 'graben-street', 'in-graben-barracks', 'graben-camp', 'sunlit-village', 'plateau-foot', 'dry-gully']],
];

// ---------------------------------------------------------------- 지문

/** 연출 객체를 담는 장면 필드(있으면 지문에 이름을 남긴다) */
const STAGE_FIELDS = ['stealth', 'opening', 'passScenery', 'pondStage', 'waterPuddles', 'gardenSkills', 'backwoodStage', 'arinPotStage',
  'ferryScenery', 'festivalStage', 'nightBellStage', 'kiteStage', 'fogApparition', 'islandStage', 'holdout', 'boss', 'arena'];
/**
 * 등록부(world/stages/registry.ts)로 옮긴 연출의 id → 옮기기 전 장면 필드 이름.
 * 구조만 옮긴 커밋에서 지문이 그대로이도록, 옮긴 연출은 옛 필드 이름으로 적는다. 연출을 옮길 때 여기에 한 줄 더한다.
 * 옛 필드가 없던 연출(그리기만 하던 것, 출구 막기만 하는 것)은 null로 적어 지문에서 뺀다.
 */
const MOVED_STAGES = {
  'east-pass-scenery': 'passScenery',
  'pilgrim-path': null,
  'arin-pot': 'arinPotStage',
  'pilgrim-road-gate': null,
  'willow-dock-story': null,
  'backwood': 'backwoodStage',
  'pond': 'pondStage',
  'garden-skills': 'gardenSkills',
  'island': 'islandStage',
  'ferry-art': null,
  'ferry-people-art': null,
  'swamp-escape-art': null,
  'ferry-scenery': 'ferryScenery',
  'ferry-gates': null,
  'ferry-inn-roof': null,
  'raid-gate': null,
  'raid-north': null,
  'south-field-story': null,
  'fern-cart': null,
  'rowen-recovery': null,
  'home-bed': null,
  'clinic-bed': null,
  'east-pass-gate': null,
  'east-bank-hint': null,
  'river-road-pilgrims': null,
  'ferry-boats': null,
  'warehouse-worker-art': null,
  'warehouse-stealth': 'stealth',
  // 종소리의 밤 물가의 안개 길은 예전에 장면의 nightBellStage였다. 이제 FERRY_NIGHT 연출이 안개 길(fog)을 가질 때만 그 이름으로 적는다.
  'ferry-night': null,
  // 대화 훅만 쓰는 연출(그림 없음)
  'sia-knot': null,
  'lantern-makers-leave': null,
  'lantern-twigs': null,
  'lantern-box-people': null,
  'rowen-lantern-box-art': null,
  'linea-first-light': null,
  'first-well': null,
  'linea-outing': null,
  'lit-night': null,
  'lit-night-training': null,
  'north-village-gate': null,
  'arin-scar': null,
  'bell-ringer': null,
  'ferry-witnesses': null,
};

const fingerprint = `(() => {
  const game = window.__game, s = game.scene.getScene('game');
  let time = performance.now();
  for (let i = 0; i < 40; i++) {
    game.headlessStep(time += 25, 25);
    if (s.player) s.player.hp = s.player.maxHp;
  }
  const marker = m => m ? (typeof m === 'string' ? m : (m.kind ?? JSON.stringify(m))) : '';
  const restart = s.restartPoint();
  return {
    map: s.mapId,
    npcs: s.npcs.map(n => n.def.id + (n.questMarker ? '[' + marker(n.questMarker) + ']' : '')).sort(),
    enemies: s.enemies.filter(e => e.character.alive).map(e => e.kind + (e.boss ? '!' : '') + (e.midBoss ? '!' + e.midBoss : '')).sort(),
    spots: s.interactables.map(i => i.id).filter(id => !id.startsWith('npc-')).sort(),
    doors: s.doorMarkers.filter(d => d.marker).map(d => d.spot.id + '[' + marker(d.marker) + ']').sort(),
    exits: Object.fromEntries((s.map.exits ?? []).map(e => [e.to + '@' + Math.round(e.zone.left) + ',' + Math.round(e.zone.top), s.exitBlockReason(e) ?? null])),
    restart: { map: restart.map, x: Math.round(restart.at.x), y: Math.round(restart.at.y) },
    stages: (() => {
      const aliases = ${JSON.stringify(MOVED_STAGES)};
      const moved = (s.stages?.activeIds ?? []).map(id => id in aliases ? aliases[id] : id).filter(k => k !== null);
      const fields = ${JSON.stringify(STAGE_FIELDS)};
      // 연출로 옮겼지만 조건에 따라 있을 수도 없을 수도 있는 것: 장면의 getter로 본다.
      const getters = { nightBellStage: 'ferryFog' };
      return [...fields.filter(k => !!s[k] || !!(getters[k] && s[getters[k]]) || moved.includes(k)), ...moved.filter(k => !fields.includes(k))];
    })(),
    companion: s.companionId ?? null,
    shade: !!s.chapterShade?.visible,
  };
})()`;

// ---------------------------------------------------------------- 실행

const harness = new BrowserHarness();
const results = {};
let expected = {};

before(async () => {
  await harness.start();
  // 다시 뜰 때도 읽어 둔다: 이름으로 골라 돌리면 그 시나리오만 바꾼다
  expected = JSON.parse(await readFile(SNAPSHOT, 'utf8').catch(() => '{}'));
}, { timeout: 70000 });

after(async () => {
  if (UPDATE) await writeFile(SNAPSHOT, JSON.stringify(Object.fromEntries(SCENARIOS.map(([name]) => [name, results[name] ?? expected[name]])), null, 1) + '\n');
  await harness.stop();
});

const guide = JSON.stringify(['attack-range', 'dodge', 'parry', 'parry-range', 'potion', 'resonance']);

for (const [name, quests, maps] of SCENARIOS) {
  test(`맵 연기 테스트: ${name}`, { timeout: 600000 }, async () => {
    const storage = { 'untitled-rpg.guide': guide, 'untitled-rpg.quests': serializeQuests(quests) };
    const got = {};
    for (const map of maps) {
      await harness.open(map, storage);
      const print = await harness.evaluate(fingerprint);
      const errors = harness.takePageErrors();
      got[map] = { ...print, errors };
      assert.equal(print.map, map, `${name}: ${map}을 열었다`);
    }
    results[name] = got;
    if (UPDATE) return;
    const want = expected[name];
    assert.ok(want, `${name}: 기준 지문이 없다. UPDATE_SNAPSHOT=1로 떠 두어야 한다`);
    for (const map of maps) assert.deepEqual(got[map], want[map], `${name} · ${map}의 지문이 바뀌었다`);
  });
}
