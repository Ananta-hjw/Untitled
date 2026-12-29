// 12장 메인 2 「벽 밖의 명부」의 성벽 밖 야영지: 모닥불, 오르사의 심사 서류(빈칸 채우기 퍼즐), 두 군데 틈의 방책, 피오의 대련 자리.
// 퍼즐 규칙은 story/rosterPuzzle.ts, 싸움은 encounters/TwoGaps.ts, encounters/PioSpar.ts.
import type Phaser from 'phaser';
import tentUrl from '../../assets/chapter4/caravan/objects/tent.webp?url';
import wagonUrl from '../../assets/chapter4/caravan/objects/wagon.webp?url';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { preloadQuarryEffects } from '../../combat/quarryEffectsArt';
import { TWO_GAPS } from '../../combat/twoGaps';
import { preloadNpcs } from '../../entities/Npc';
import { CHAPTER_TWELVE_FOLK, chapterTwelveNpcs } from '../../story/chapterTwelve';
import { gorgeOpen, keystoneStep, partyAtGorge } from '../../story/chapterThirteenSteps';
import { campBountiesOpen, pioSparActive, rosterStep, twoGapsActive } from '../../story/chapterTwelveSteps';
import { MatchPuzzle } from '../../story/matchPuzzle';
import type { QuestState } from '../../story/quests';
import {
  ROSTER_DONE, ROSTER_NOTES, ROSTER_PUZZLE_ID, ROSTER_SLOTS, ROSTER_WRONG,
  type RosterPersonId, type RosterSlot,
} from '../../story/rosterPuzzle';
import { GAP_BREACH, GAP_BREACH_FRAMES, GRABEN_ILLUSTRATIONS, preloadGapBreach } from '../grabenDetailArt';
import { grabenProp, preloadGrabenArt } from '../grabenChapterArt';
import { CAMP_BARRICADES, CAMP_SHELTERS, EAST_GAP, GRABEN_CAMP_FIRE, PIO_SPAR_CENTER, ROSTER_TABLE_ART, WEST_GAP } from '../grabenCamp';
import { STONE_GORGE } from '../stoneGorge';
import { loadStageImage } from './frostRidge';
import { placeFire, preloadFire } from './blizzardPass';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';
import { ShatterLessonView } from './shatterLessonView';

const CAMP_FOLK_IDS: ReadonlySet<string> = new Set(['bram', 'orsa', 'pio', 'hanna', 'toma', 'benya', 'ida']);

interface GrabenCampStage extends MapStage {
  breach(lane: 'west' | 'east', now: number): void;
}

export const GRABEN_CAMP_STAGE: StageDefinition<GrabenCampStage> = {
  id: 'graben-camp',
  preload(scene) {
    preloadFire(scene);
    preloadGapBreach(scene);
    preloadQuarryEffects(scene);
    preloadGrabenArt(scene, 'camp');
    loadStageImage(scene, 'column-tent', tentUrl);
    loadStageImage(scene, 'column-wagon', wagonUrl);
    preloadNpcs(scene, CHAPTER_TWELVE_FOLK.filter(n => CAMP_FOLK_IDS.has(n.id))
      .map(npc => npc.id === 'pio' ? { ...npc, storyAction: 'spar-sword-0-ready' } : npc));
  },
  create(ctx) {
    const { scene } = ctx;
    const fire = placeFire(scene, GRABEN_CAMP_FIRE, 'graben-camp-fire');
    const table = grabenProp(scene, 'camp', 'roster-table', ROSTER_TABLE_ART.x, ROSTER_TABLE_ART.y, 138, 'roster-table');
    const notes = scene.add.image(ROSTER_TABLE_ART.x - 11, ROSTER_TABLE_ART.y - 49, GRABEN_ILLUSTRATIONS['graben-notes'].key)
      .setDepth(ROSTER_TABLE_ART.y + 1).setName('graben-roster-notes');
    notes.setScale(63 / notes.width);
    const bursts = new BossEffectBursts(scene, GAP_BREACH);
    const lesson = new ShatterLessonView(ctx);
    const barricades = CAMP_BARRICADES.map(({ x, y, width }, i) =>
      grabenProp(scene, 'camp', 'palisade', x, y + 11, width, `camp-barricade-${i + 1}`).setFlipX(i % 2 === 1));
    const shelters = CAMP_SHELTERS.map(({ at, frame, width }, i) => {
      const art = scene.add.image(at.x, at.y, `column-${frame}`).setOrigin(0.5, 1)
        .setDepth(at.y).setName(`camp-${frame}-${i + 1}`);
      return art.setScale(width / art.frame.realWidth);
    });
    const gapLine = drawBreachLine(scene);
    const sparRing = drawSparRing(scene);

    const puzzle = new MatchPuzzle<RosterPersonId, RosterSlot>(ROSTER_SLOTS, ROSTER_NOTES.map(n => n.id));
    if ((rosterStep(ctx.quests) ?? 0) > 2) puzzle.settle();

    const show = () => {
      gapLine.setVisible(twoGapsActive(ctx.quests));
      notes.setVisible(rosterStep(ctx.quests) === 1 || rosterStep(ctx.quests) === 2);
      sparRing.setVisible(pioSparActive(ctx.quests));
    };
    const sync = () => {
      if ((rosterStep(ctx.quests) ?? 0) > 2) puzzle.settle();
      show();
      syncPeople(ctx, chapterTwelveNpcs(ctx.quests, ctx.mapId), id => CAMP_FOLK_IDS.has(id));
    };
    show();

    const rosterChoice = (): StageChoice | undefined => {
      const slot = puzzle.current;
      if (!slot) return undefined;
      return {
        title: `${slot.name}의 빈칸 채우기 (${puzzle.settled.length + 1}/${ROSTER_SLOTS.length})`,
        hint: slot.clue,
        options: ROSTER_NOTES.filter(n => puzzle.open.includes(n.id)).map(note => ({
          label: note.label,
          choose: () => {
            if (!puzzle.place(note.id)) return { lines: ROSTER_WRONG[note.id] };
            sync();
            return puzzle.done
              ? { lines: [...slot.matched, ...ROSTER_DONE.map(line => ({ ...line, illustration: 'graben-roster' as const }))], records: 'roster-blanks' as const }
              : { lines: slot.matched };
          },
        })),
      };
    };

    return {
      sync,
      update: now => bursts.update(now),
      dialogueCue: talk => lesson.cue(talk),
      dialogueUpdate: ms => lesson.advance(ms),
      breach(lane, now) {
        if (!scene.textures.exists(GAP_BREACH)) return;
        const gap = lane === 'west' ? WEST_GAP : EAST_GAP;
        bursts.play(GAP_BREACH_FRAMES, gap.x, TWO_GAPS.breachY, TWO_GAPS.breachY + 24, now, 440, 182, .5, .71);
      },
      choice: spotId => spotId === ROSTER_PUZZLE_ID ? rosterChoice() : undefined,
      exitBlock: (exit, quests) => exit.to === STONE_GORGE && !gorgeOpen(quests) ? '바위가 많은 비탈길이다. 아직은 이쪽으로 갈 일이 없다' : undefined,
      hint: (quests: QuestState) => {
        const errand = keystoneStep(quests);
        if (errand === 3 || errand === 4) return '성벽 밖 야영지 · 토마에게 버팀목을, 브람에게 칼을 묻는다';
        if (partyAtGorge(quests)) return '성벽 밖 야영지 · 바위 협곡은 동쪽 길로 나간다';
        if (twoGapsActive(quests)) return '성벽 밖 야영지 · 서쪽 틈은 브람, 동쪽 틈은 시온이 막는다';
        if (pioSparActive(quests)) return '성벽 밖 야영지 · 피오의 목검 세 차례를 막기로 받아 내자';
        const step = rosterStep(quests);
        if (step === 0) return '성벽 밖 야영지 · 익숙한 얼굴들이 모닥불 곁에 모여 있다';
        if (step === 1 || step === 2) return '성벽 밖 야영지 · 오르사의 심사 서류 빈칸을 채워 주자';
        if (step === 3) return '성벽 밖 야영지 · 채운 명부를 종탑 거리의 서기관에게 가져가자';
        if (campBountiesOpen(quests)) return '성벽 밖 야영지 · 한나 곁에서 쉬고, 브람과 겨뤄 볼 수 있다';
        return undefined;
      },
      destroy() {
        fire?.destroy();
        table.destroy();
        notes.destroy();
        bursts.destroy();
        lesson.destroy();
        for (const prop of [...barricades, ...shelters]) prop.destroy();
        gapLine.destroy();
        sparRing.destroy();
      },
    };
  },
};

function drawBreachLine(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(320).setName('two-gaps-breach-line');
  g.lineStyle(3, 0xffaa66, 0.45);
  for (const gap of [WEST_GAP, EAST_GAP]) {
    for (let dx = -86; dx < 85; dx += 32) {
      g.lineBetween(gap.x + dx, TWO_GAPS.breachY, gap.x + dx + 20, TWO_GAPS.breachY);
    }
  }
  return g;
}

function drawSparRing(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x: PIO_SPAR_CENTER.x, y: PIO_SPAR_CENTER.y }).setDepth(320).setName('pio-spar-ring');
  g.lineStyle(3, 0xe8d9a8, 0.45).strokeEllipse(0, 0, 240, 128);
  return g;
}
