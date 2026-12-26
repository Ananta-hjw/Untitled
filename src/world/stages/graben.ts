// 11장 메인 3 「새겨진 문」과 서브 「할머니의 답장」의 그라벤: 법을 새긴 성벽과 성문, 조항 고르기, 석공의 빼낸 돌, 기사단 숙소.
// 조항은 story/gateArticles.ts, 돌 글자는 story/stoneLetters.ts. 성벽과 성문은 임시 그림이고 건물은 재너미 역참의 것을 빌린다.
import type Phaser from 'phaser';
import wallUrl from '../../assets/maps/graben/objects/carved-wall.webp?url';
import gateClosedUrl from '../../assets/maps/graben/objects/gate-closed.webp?url';
import gateOpenUrl from '../../assets/maps/graben/objects/gate-open.webp?url';
import barracksUrl from '../../assets/chapter4/main2/post-village/objects/station.webp?url';
import { preloadNpcs } from '../../entities/Npc';
import { CHAPTER_ELEVEN_FOLK, GATE_ARTICLE_ID, chapterElevenNpcs } from '../../story/chapterEleven';
import { chapterElevenDone, gateStep, grabenGateOpen, replyStep } from '../../story/chapterElevenSteps';
import { GATE_ARTICLES, GATE_HINT } from '../../story/gateArticles';
import { MatchPuzzle } from '../../story/matchPuzzle';
import type { QuestState } from '../../story/quests';
import { LETTER_STONES, STONES_DONE, STONES_ID, STONE_SLOTS, STONE_WRONG, stoneText, type StoneId, type StoneSlot } from '../../story/stoneLetters';
import { BARRACKS_REST_SPOT, GATE, GATE_SHUT, GRABEN_ART, GRABEN_MAP, LOOSE_STONES, WALL } from '../graben';
import { loadStageImage } from './frostRidge';
import type { StageChoice, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';

const FOLK_IDS: ReadonlySet<string> = new Set(CHAPTER_ELEVEN_FOLK.map(n => n.id));
const WALL_TILE = 512;
const FONT = 'system-ui, sans-serif';

export const GRABEN_STAGE: StageDefinition = {
  id: 'graben',
  preload(scene) {
    loadStageImage(scene, GRABEN_ART.wall, wallUrl);
    loadStageImage(scene, GRABEN_ART.closed, gateClosedUrl);
    loadStageImage(scene, GRABEN_ART.open, gateOpenUrl);
    loadStageImage(scene, GRABEN_ART.barracks, barracksUrl);
    preloadNpcs(scene, CHAPTER_ELEVEN_FOLK.filter(n => n.id !== 'lumiera'));
  },
  create(ctx) {
    const { scene } = ctx;
    const wall = Array.from({ length: 5 }, (_, i) =>
      scene.add.image(i * WALL_TILE, WALL.foot, GRABEN_ART.wall).setOrigin(0, 1).setDepth(WALL.foot - 2).setName(`carved-wall-${i + 1}`)
        .setCrop(0, 0, Math.min(WALL_TILE, GRABEN_MAP.artBounds!.right - i * WALL_TILE), 300));
    const gate = scene.add.image(GATE.x, GATE.foot, GRABEN_ART.closed).setOrigin(0.5, 1).setDisplaySize(GATE.width, 380).setDepth(WALL.foot - 1).setName('graben-gate');
    const stretcher = drawStretcher(scene);
    const puzzle = new MatchPuzzle<StoneId, StoneSlot>(STONE_SLOTS, LETTER_STONES.map(s => s.id));
    if ((replyStep(ctx.quests) ?? 0) > 1) puzzle.settle();
    const stones = LETTER_STONES.map(({ id, text }, i) => ({ id, image: drawStone(scene, text, i) }));
    let misses = 0;

    const show = () => {
      const open = grabenGateOpen(ctx.quests), step = gateStep(ctx.quests);
      gate.setTexture(open ? GRABEN_ART.open : GRABEN_ART.closed).setDisplaySize(GATE.width, 380);
      ctx.setObstacles(open ? [] : [GATE_SHUT]);
      stretcher.setVisible(step !== undefined && step < 2);
      for (const { id, image } of stones) image.setVisible(!puzzle.settled.some(slot => slot.answer === id));
    };
    const sync = () => {
      show();
      syncPeople(ctx, chapterElevenNpcs(ctx.quests, ctx.mapId), id => FOLK_IDS.has(id));
    };
    show();

    const articles = (): StageChoice => ({
      title: '나를 들여보낼 조항', hint: '성벽에 새긴 조항 가운데, 지금의 시온에게 맞는 것을 고른다',
      options: GATE_ARTICLES.map(article => ({ label: `제${article.n}조 · ${article.text}`, choose: () => {
        if (article.right) return { lines: article.answer, records: 'gate-article' as const };
        return { lines: ++misses === 2 ? [...article.answer, ...GATE_HINT] : article.answer };
      } })),
    });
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
      choice: spotId => spotId === GATE_ARTICLE_ID ? articles() : spotId === STONES_ID ? letters() : undefined,
      exitBlock: (_exit, quests: QuestState) => {
        const step = gateStep(quests);
        return step !== undefined && step < 2 ? '들것을 두고 갈 수는 없어' : undefined;
      },
      hint: (quests: QuestState) => {
        const step = gateStep(quests);
        return step === 0 || step === 1 ? '그라벤 성문 앞 · 문이 닫혀 있다' : step === 2 ? '그라벤 · 안쪽 벽 맨 아래, 닳은 줄이 있다'
          : step === Infinity ? '그라벤 · 제9조의 손님으로 머문다' : undefined;
      },
      destroy() { for (const part of [...wall, gate, stretcher, ...stones.map(s => s.image)]) part.destroy(); },
    };
  },
};

/** 기사단 숙소: 이리스와, 묵은 뒤로 쉬어 갈 수 있는 침상 */
export const GRABEN_BARRACKS_STAGE: StageDefinition = {
  id: 'graben-barracks',
  preload: scene => preloadNpcs(scene, CHAPTER_ELEVEN_FOLK.filter(n => n.id === 'iris')),
  create: ctx => ({
    sync: () => syncPeople(ctx, chapterElevenNpcs(ctx.quests, ctx.mapId), id => FOLK_IDS.has(id)),
    spots: quests => chapterElevenDone(quests) ? [{ ...BARRACKS_REST_SPOT }] : [],
  }),
};

/** 들것 (다친 기사가 그 앞에 서서 기댄다) */
function drawStretcher(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x: 760, y: 1410 }).setDepth(1409).setName('stretcher');
  g.fillStyle(0x1a1410, 0.25).fillEllipse(0, 6, 190, 44);
  g.fillStyle(0xd9cbb0, 1).fillRoundedRect(-70, -22, 140, 34, 8);
  g.fillStyle(0xb8a888, 1).fillRoundedRect(-66, -18, 34, 26, 6);
  g.lineStyle(7, 0x6b4c31, 1).lineBetween(-98, -22, 98, -22).lineBetween(-98, 12, 98, 12);
  return g;
}

/** 한글 마지막 글자의 받침 여부에 따라 주격 조사 '이'·'가'를 고른다 */
function subjectParticle(text: string): '이' | '가' {
  const code = text.charCodeAt(text.length - 1);
  return code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0 ? '이' : '가';
}

/** 글자가 새겨진 돌 하나 */
function drawStone(scene: Phaser.Scene, text: string, index: number): Phaser.GameObjects.Container {
  const x = LOOSE_STONES.x - 60 + (index % 2) * 124, y = LOOSE_STONES.y - 26 + Math.floor(index / 2) * 56;
  const g = scene.add.graphics();
  g.fillStyle(0x1a1410, 0.25).fillEllipse(0, 6, 116, 26);
  g.fillStyle(0x8d8579, 1).fillRoundedRect(-54, -34, 108, 40, 6).fillStyle(0xbfb6a6, 1).fillRoundedRect(-54, -40, 108, 36, 6);
  const label = scene.add.text(0, -22, text, { fontFamily: FONT, fontSize: '19px', fontStyle: 'bold', color: '#4a4136' }).setOrigin(0.5).setResolution(2);
  return scene.add.container(x, y, [g, label]).setDepth(y - 2).setName(`letter-stone-${index + 1}`);
}
