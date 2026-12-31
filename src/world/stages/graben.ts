// 11장 메인 3 「새겨진 문」과 서브 「할머니의 답장」의 그라벤: 법을 새긴 성벽과 성문, 조항 고르기, 석공의 빼낸 돌, 기사단 숙소.
// 조항은 story/gateArticles.ts, 돌 글자는 story/stoneLetters.ts. 성벽과 성문, 법 조각과 숙소는 그라벤 전용 원화로 그린다.
import type Phaser from 'phaser';
import wallUrl from '../../assets/maps/graben/objects/carved-wall.webp?url';
import gateClosedUrl from '../../assets/maps/graben/objects/gate-closed.webp?url';
import gateOpenUrl from '../../assets/maps/graben/objects/gate-open.webp?url';
import barracksUrl from '../../assets/maps/graben/objects/barracks.webp?url';
import lawPlaqueUrl from '../../assets/maps/graben/objects/law-plaque.webp?url';
import wornPlaqueUrl from '../../assets/maps/graben/objects/worn-plaque.webp?url';
import stretcherUrl from '../../assets/maps/graben/objects/stretcher.webp?url';
import roadFirstUrl from '../../assets/maps/graben/objects/letter-stone-road-first.webp?url';
import yieldUrl from '../../assets/maps/graben/objects/letter-stone-yield.webp?url';
import loadUrl from '../../assets/maps/graben/objects/letter-stone-load.webp?url';
import toOneUrl from '../../assets/maps/graben/objects/letter-stone-to-one.webp?url';
import { preloadNpcs } from '../../entities/Npc';
import { CHAPTER_ELEVEN_FOLK, GATE_ARTICLE_ID, chapterElevenNpcs } from '../../story/chapterEleven';
import { chapterElevenDone, gateStep, grabenGateOpen, replyStep } from '../../story/chapterElevenSteps';
import { CHAPTER_TWELVE_KNIGHTS, chapterTwelveNpcs } from '../../story/chapterTwelve';
import { CHAPTER_FOURTEEN_FOLK, VOUCH_AT, chapterFourteenNpcs } from '../../story/chapterFourteen';
import { CHAPTER_FIFTEEN_FOLK, chapterFifteenNpcs } from '../../story/chapterFifteen';
import { chapterSixteenNpcs } from '../../story/chapterSixteen';
import { chapterFifteenDone, chapterFifteenStarted, daysStep, kairenAway } from '../../story/chapterFifteenSteps';
import { chapterFourteenDone, chapterFourteenStarted, guestStep, letterStep, razenAtGraben, towerNight, villageStay, vouching } from '../../story/chapterFourteenSteps';
import { chapterThirteenDone, partyAtGorge, wearerStep } from '../../story/chapterThirteenSteps';
import { chapterTwelveDone, chapterTwelveStarted, curfewNight, grabenCampOpen, grabenStreetOpen, sockStep, tokenStep } from '../../story/chapterTwelveSteps';
import { GATE_ARTICLES, GATE_HINT } from '../../story/gateArticles';
import { MatchPuzzle } from '../../story/matchPuzzle';
import type { QuestState } from '../../story/quests';
import { VOUCH_HINT, VOUCH_SPOT_ID, VouchPuzzle, vouchLines } from '../../story/twoVouchers';
import { LETTER_STONES, STONES_DONE, STONES_ID, STONE_SLOTS, STONE_WRONG, stoneText, type StoneId, type StoneSlot } from '../../story/stoneLetters';
import { grabenProp, preloadGrabenArt } from '../grabenChapterArt';
import { BARRACKS_REST_SPOT, BARRACKS_RULES_FOURTH_SPOT, BARRACKS_RULES_NINTH_SPOT, BARRACKS_RULES_SPOT, CARVED_LAWS, WORN_LINE, GATE, GATE_SHUT, GRABEN_ART, GRABEN_CITY_ROAD_SPOT, GRABEN_MAP, GRABEN_STRETCHER, LOOSE_STONES, WALL } from '../graben';
import { GRABEN_ILLUSTRATIONS } from '../grabenDetailArt';
import { loadStageImage } from './frostRidge';
import type { StageChoice, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';
import { registerSignedRules, SIGNED_RULES } from './chapterFifteenArt';

const FOLK_IDS: ReadonlySet<string> = new Set([...CHAPTER_ELEVEN_FOLK.map(n => n.id), 'razen']);
const RAZEN = CHAPTER_FOURTEEN_FOLK.filter(n => n.id === 'razen');
const WALL_TILE = 1024;
const WALL_HEIGHT = 300;
const GATE_STONE_OVERLAP = 36;
const LAW_PLAQUE = 'graben-law-plaque';
const WORN_PLAQUE = 'graben-worn-plaque';
const STRETCHER = 'graben-stretcher';
const STONE_URLS: Record<StoneId, string> = { 'road-first': roadFirstUrl, yield: yieldUrl, load: loadUrl, 'to-one': toOneUrl };
const stoneTexture = (id: StoneId): string => `graben-letter-stone-${id}`;
const FONT = 'system-ui, sans-serif';

export const GRABEN_STAGE: StageDefinition = {
  id: 'graben',
  preload(scene, quests) {
    loadStageImage(scene, GRABEN_ART.wall, wallUrl);
    loadStageImage(scene, GRABEN_ART.closed, gateClosedUrl);
    loadStageImage(scene, GRABEN_ART.open, gateOpenUrl);
    loadStageImage(scene, GRABEN_ART.barracks, barracksUrl);
    loadStageImage(scene, LAW_PLAQUE, lawPlaqueUrl);
    loadStageImage(scene, WORN_PLAQUE, wornPlaqueUrl);
    loadStageImage(scene, STRETCHER, stretcherUrl);
    if (razenAtGraben(quests) && (guestStep(quests) ?? 0) < 2) preloadGrabenArt(scene, 'camp');
    for (const { id } of LETTER_STONES) loadStageImage(scene, stoneTexture(id), STONE_URLS[id]);
    const folk = CHAPTER_ELEVEN_FOLK.filter(n => n.id !== 'lumiera');
    preloadNpcs(scene, [...folk, ...CHAPTER_TWELVE_KNIGHTS, ...chapterElevenNpcs(quests, 'graben'), ...(razenAtGraben(quests) ? RAZEN : [])]);
  },
  create(ctx) {
    const { scene } = ctx;
    const wall = drawWalls(scene);
    const inscriptions = [
      mountInscription(scene, LAW_PLAQUE, CARVED_LAWS.x, WALL.foot - 36, 206),
      mountInscription(scene, WORN_PLAQUE, WORN_LINE.x, WALL.top + 92, 142),
    ];
    const gate = scene.add.image(GATE.x, GATE.foot, GRABEN_ART.closed).setOrigin(0.5, 1).setDisplaySize(GATE.width, 380).setDepth(WALL.foot - 1).setName('graben-gate');
    const { x, y, width, height } = GRABEN_STRETCHER;
    const stretcher = scene.add.image(x, y, STRETCHER).setDisplaySize(width, height)
      .setDepth(y - 1).setName('stretcher');
    const puzzle = new MatchPuzzle<StoneId, StoneSlot>(STONE_SLOTS, LETTER_STONES.map(s => s.id));
    if ((replyStep(ctx.quests) ?? 0) > 1) puzzle.settle();
    const stones = LETTER_STONES.map(({ id, text }, i) => ({ id, image: drawStone(scene, id, text, i) }));
    const vouch = new VouchPuzzle();
    // 문지기의 장부를 펴 놓은 탁자 (14장: 보증을 받는 자리)
    const ledger = razenAtGraben(ctx.quests) && (guestStep(ctx.quests) ?? 0) < 2
      ? grabenProp(scene, 'camp', 'roster-table', VOUCH_AT.x, VOUCH_AT.y - 40, 130, 'vouch-table') : undefined;
    let misses = 0;

    const show = () => {
      const open = grabenGateOpen(ctx.quests), step = gateStep(ctx.quests);
      const showLedger = !!ledger && chapterFourteenStarted(ctx.quests) && (guestStep(ctx.quests) ?? 0) < 2;
      ledger?.setVisible(showLedger);
      gate.setTexture(open ? GRABEN_ART.open : GRABEN_ART.closed).setDisplaySize(GATE.width, 380);
      ctx.setObstacles([...(open ? [] : [GATE_SHUT]), ...(showLedger ? [{ x: VOUCH_AT.x, y: VOUCH_AT.y - 54, rx: 48, ry: 16 }] : [])]);
      stretcher.setVisible(step !== undefined && step < 2);
      for (const { id, image } of stones) image.setVisible(replyStep(ctx.quests) === 1 && !puzzle.settled.some(slot => slot.answer === id));
    };
    const sync = () => {
      show();
      syncPeople(ctx, [...chapterElevenNpcs(ctx.quests, ctx.mapId), ...chapterTwelveNpcs(ctx.quests, ctx.mapId), ...chapterFourteenNpcs(ctx.quests, ctx.mapId), ...chapterSixteenNpcs(ctx.quests, ctx.mapId)], id => FOLK_IDS.has(id));
    };
    show();

    const articles = (): StageChoice => ({
      title: '나를 들여보낼 조항', hint: '성벽에 새긴 조항 가운데, 지금의 시온에게 맞는 것을 고른다',
      options: GATE_ARTICLES.map(article => ({ label: `제${article.n}조 · ${article.text}`, choose: () => {
        if (article.right) return { lines: article.answer, records: 'gate-article' as const };
        return { lines: ++misses === 2 ? [...article.answer, ...GATE_HINT] : article.answer };
      } })),
    });
    // 14장: 라젠을 같은 이름으로 아는 두 사람을 차례로 모신다.
    const vouchers = (): StageChoice | undefined => !vouching(ctx.quests) || vouch.done ? undefined : {
      title: vouch.first ? `보증인 두 번째 · 앞사람은 「${vouch.first.alias}」` : '보증인을 모신다 (제3조)',
      hint: '그라벤 사람 둘이 같은 이름을 대야 한다. 누가 뭐라고 부르는지는 직접 물어본다',
      options: vouch.open.map(witness => ({ label: `${witness.name}에게 부탁한다`, choose: () => {
        const before = vouch.first, result = vouch.call(witness.id);
        const lines = vouchLines(result, witness, before);
        if (result === 'done') return { lines, records: 'gate-vouch' as const };
        return { lines: result !== 'first' && vouch.misses % 2 === 0 ? [...lines, ...VOUCH_HINT] : lines };
      } })),
    };
    const letters = (): StageChoice | undefined => {
      const slot = puzzle.current;
      if (!slot) return undefined;
      const read = puzzle.settled.map(s => stoneText(s.answer)).join(' ');
      return {
        title: `${slot.name}에 끼울 돌`, hint: read ? `지금까지: 「${read} …」` : '돌 넷을 차례로 끼워 한 줄의 글로 만든다',
        options: LETTER_STONES.filter(s => puzzle.open.includes(s.id)).map(({ id, text }) => ({ label: `「${text}」`, choose: () => {
          if (!puzzle.place(id)) return { lines: STONE_WRONG[id] };
          sync();
          return puzzle.done ? { lines: STONES_DONE, records: 'stone-letters' as const }
            : { lines: [{ speaker: '성벽의 빈자리', text: `「${text}」${subjectParticle(text)} 새겨진 돌이 덜컥 들어맞는다.` }] };
        } })),
      };
    };
    return {
      sync,
      spots: quests => !grabenStreetOpen(quests) ? [{ ...GRABEN_CITY_ROAD_SPOT }] : [],
      choice: spotId => spotId === GATE_ARTICLE_ID ? articles() : spotId === STONES_ID ? letters() : spotId === VOUCH_SPOT_ID ? vouchers() : undefined,
      exitBlock: (exit, quests: QuestState) => {
        const step = gateStep(quests);
        if (step !== undefined && step < 2) return '들것을 두고 갈 수는 없어';
        if (exit.to === 'graben-street' && !grabenStreetOpen(quests)) return '허가받은 볼일이 있는 이만 들어갈 수 있어';
        if (exit.to === 'graben-camp' && !grabenCampOpen(quests)) return '지금은 성벽 밖으로 나갈 볼일이 없다';
        if (curfewNight(quests) && (exit.to === 'plateau-foot' || exit.to === 'graben-camp')) return '통금 시간이다. 종탑 거리 순찰부터 마치자';
        if (towerNight(quests) && exit.to !== 'graben-street') return '이리스가 종탑에서 기다린다';
        return undefined;
      },
      hint: (quests: QuestState) => {
        if (chapterFifteenDone(quests)) return '그라벤 · 숙소 규칙판에 새 줄이 생겼다';
        if (daysStep(quests) !== undefined) return daysStep(quests) === 4 ? '그라벤 · 숙소에서 카이렌이 기록을 기다린다' : '그라벤 · 서기관이 종탑 거리에서 기록을 찾아 두었다';
        if (chapterFifteenStarted(quests)) return '그라벤의 새벽 · 숙소에서 카이렌과 이리스가 떠날 채비를 한다';
        if (chapterFourteenDone(quests)) return '그라벤 · 해받이 마을의 불이 켜지지 않았다. 기사들이 모이고 있다';
        if (towerNight(quests)) return '그라벤 · 통금이 가깝다. 종탑으로 가자';
        const letter = letterStep(quests);
        if (letter === 3) return '그라벤 · 숙소 책상에서 베르넬에게 편지를 쓰자';
        if (letter !== undefined && letter <= 2) return '그라벤 · 종탑 거리에서 라젠이 서신을 펴고 기다린다';
        if (vouching(quests)) return '그라벤 · 광장과 종탑 거리에서 라젠을 아는 사람을 찾자';
        if (villageStay(quests)) return '그라벤 · 휴가가 나왔다. 야영지 남동쪽 길로 나가자';
        if (guestStep(quests) === 2) return '그라벤 · 라젠이 우물 곁에 들어와 있다';
        if (guestStep(quests) === 3) return '그라벤 · 이리스는 종탑 거리의 게시판 앞에 있다';
        if (guestStep(quests) === 4) return '그라벤 · 이리스와 함께 카이렌에게 휴가를 여쭙자';
        if (chapterThirteenDone(quests)) return '그라벤 · 성문 밖 벽에 누가 기대 자고 있다';
        if (wearerStep(quests) === 6) return '그라벤 · 성문 문지기가 손님을 찾고 있다';
        if (partyAtGorge(quests)) return '그라벤 · 카이렌은 바위 협곡에 나가 있다';
        if (chapterTwelveDone(quests)) return '그라벤 · 바위 협곡 토벌 명령서가 내려왔다';
        if (curfewNight(quests)) return '그라벤 · 통금 종이 울렸다';
        if (chapterTwelveStarted(quests)) {
          return (tokenStep(quests) ?? 0) >= 2
            ? '그라벤 · 제7조의 손님으로 자유로이 드나든다'
            : '그라벤 · 다친 기사가 광장에 나와 있다';
        }
        const step = gateStep(quests);
        return step === 0 || step === 1 ? '그라벤 성문 앞 · 문이 닫혀 있다' : step === 2 ? '그라벤 · 안쪽 벽 맨 아래, 닳은 줄이 있다'
          : step === Infinity ? '그라벤 · 제9조의 손님으로 머문다' : undefined;
      },
      destroy() { ledger?.destroy(); for (const part of [...wall, ...inscriptions, gate, stretcher, ...stones.map(s => s.image)]) part.destroy(); },
    };
  },
};

/** 양옆 성벽을 문설주 뒤까지만 깐다. 열린 아치는 실제 바닥을 비춘다. */
function drawWalls(scene: Phaser.Scene): Phaser.GameObjects.Image[] {
  const gateEdge = GATE.width / 2 - GATE_STONE_OVERLAP;
  const span = [[0, GATE.x - gateEdge], [GATE.x + gateEdge, GRABEN_MAP.artBounds!.right]] as const;
  return span.flatMap(([left, right], side) =>
    Array.from({ length: Math.ceil((right - left) / WALL_TILE) }, (_, index) => {
      const x = left + index * WALL_TILE;
      return scene.add.image(x, WALL.foot, GRABEN_ART.wall).setOrigin(0, 1)
        .setDepth(WALL.foot - 2).setName(`carved-wall-${side + 1}-${index + 1}`)
        .setCrop(0, 0, Math.min(WALL_TILE, right - x), WALL_HEIGHT);
    }));
}

function mountInscription(scene: Phaser.Scene, key: string, x: number, y: number, width: number): Phaser.GameObjects.Image {
  const slab = scene.add.image(x, y, key).setOrigin(.5, 1).setDepth(WALL.foot - 1).setName(key);
  return slab.setScale(width / slab.width);
}

/** 기사단 숙소: 이리스와, 묵은 뒤로 쉬어 갈 수 있는 침상, 그리고 진행에 맞춰 바뀌는 숙소 규칙판 */
export const GRABEN_BARRACKS_STAGE: StageDefinition = {
  id: 'graben-barracks',
  preload: (scene, quests) => preloadNpcs(scene, [
    ...CHAPTER_ELEVEN_FOLK.filter(n => n.id === 'iris'), ...(kairenAway(quests) ? CHAPTER_FIFTEEN_FOLK.filter(n => n.id === 'kairen') : []),
  ]),
  create: ctx => {
    if ((daysStep(ctx.quests) ?? 0) >= 4) registerSignedRules(ctx.scene);
    const rules = ctx.scene.add.image(594, 271, GRABEN_ILLUSTRATIONS['graben-rules'].key)
      .setName('graben-barracks-rules-art').setDepth(-80).setVisible(sockStep(ctx.quests) !== undefined);
    rules.setScale(Math.min(138 / rules.width, 84 / rules.height));
    const sync = () => {
      const signed = chapterFifteenDone(ctx.quests);
      if (signed) {
        registerSignedRules(ctx.scene);
        if (ctx.scene.textures.exists(SIGNED_RULES.key)) rules.setTexture(SIGNED_RULES.key);
      }
      rules.setVisible(signed || sockStep(ctx.quests) !== undefined);
      syncPeople(ctx, [...chapterElevenNpcs(ctx.quests, ctx.mapId), ...chapterTwelveNpcs(ctx.quests, ctx.mapId), ...chapterFifteenNpcs(ctx.quests, ctx.mapId), ...chapterSixteenNpcs(ctx.quests, ctx.mapId)], id => FOLK_IDS.has(id));
    };
    return {
      sync,
      use: id => {
        const { id: board, inspect } = BARRACKS_RULES_FOURTH_SPOT;
        if (id !== board || !inspect || !chapterFifteenDone(ctx.quests)) return;
        ctx.speak([{ speaker: inspect.label, text: inspect.text, illustration: 'chapter15-signed-rules' }]);
      },
      spots: quests => {
        const sock = sockStep(quests);
        const list = chapterElevenDone(quests) ? [{ ...BARRACKS_REST_SPOT }] : [];
        if (chapterFifteenDone(quests) && sock !== 0) list.push({ ...BARRACKS_RULES_FOURTH_SPOT });
        else if (sock !== 0) {
          list.push({ ...(sock !== undefined && sock >= 1 ? BARRACKS_RULES_NINTH_SPOT : BARRACKS_RULES_SPOT) });
        }
        return list;
      },
      destroy: () => rules.destroy(),
    };
  },
};

/** 한글 마지막 글자의 받침 여부에 따라 주격 조사 '이'·'가'를 고른다 */
function subjectParticle(text: string): '이' | '가' {
  const code = text.charCodeAt(text.length - 1);
  return code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0 ? '이' : '가';
}

/** 글자가 새겨진 돌 하나 */
function drawStone(scene: Phaser.Scene, id: StoneId, text: string, index: number): Phaser.GameObjects.Container {
  const x = LOOSE_STONES.x - 60 + (index % 2) * 124, y = LOOSE_STONES.y - 26 + Math.floor(index / 2) * 56;
  const stone = scene.add.image(0, -18, stoneTexture(id)).setDisplaySize(112, 52);
  const label = scene.add.text(0, -22, text, {
    fontFamily: FONT, fontSize: '19px', fontStyle: 'bold', color: '#f3e5ca', stroke: '#352e25', strokeThickness: 3,
  }).setOrigin(0.5).setResolution(2);
  return scene.add.container(x, y, [stone, label]).setDepth(y - 2).setName(`letter-stone-${index + 1}`);
}
