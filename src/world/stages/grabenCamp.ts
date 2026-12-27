// 12장 메인 2 「벽 밖의 명부」의 성벽 밖 야영지: 모닥불, 오르사의 심사 서류(빈칸 채우기 퍼즐), 두 군데 틈의 방책, 피오의 대련 자리.
// 퍼즐 규칙은 story/rosterPuzzle.ts, 싸움은 encounters/TwoGaps.ts, encounters/PioSpar.ts.
import type Phaser from 'phaser';
import { TWO_GAPS } from '../../combat/twoGaps';
import { preloadNpcs } from '../../entities/Npc';
import { CHAPTER_TWELVE_FOLK, chapterTwelveNpcs } from '../../story/chapterTwelve';
import { campBountiesOpen, pioSparActive, rosterStep, twoGapsActive } from '../../story/chapterTwelveSteps';
import { MatchPuzzle } from '../../story/matchPuzzle';
import type { QuestState } from '../../story/quests';
import {
  ROSTER_DONE, ROSTER_NOTES, ROSTER_PUZZLE_ID, ROSTER_SLOTS, ROSTER_WRONG,
  type RosterPersonId, type RosterSlot,
} from '../../story/rosterPuzzle';
import { EAST_GAP, GRABEN_CAMP_FIRE, PIO_SPAR_CENTER, ROSTER_TABLE, WEST_GAP } from '../grabenCamp';
import { placeFire, preloadFire } from './blizzardPass';
import type { StageChoice, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';

const CAMP_FOLK_IDS: ReadonlySet<string> = new Set(['bram', 'orsa', 'pio', 'hanna', 'toma', 'benya', 'ida']);

export const GRABEN_CAMP_STAGE: StageDefinition = {
  id: 'graben-camp',
  preload(scene) {
    preloadFire(scene);
    preloadNpcs(scene, CHAPTER_TWELVE_FOLK.filter(n => CAMP_FOLK_IDS.has(n.id)));
  },
  create(ctx) {
    const { scene } = ctx;
    const fire = placeFire(scene, GRABEN_CAMP_FIRE, 'graben-camp-fire');
    const table = drawRosterTable(scene);
    const barricades = drawBarricades(scene);
    const gapLine = drawBreachLine(scene);
    const sparRing = drawSparRing(scene);

    const puzzle = new MatchPuzzle<RosterPersonId, RosterSlot>(ROSTER_SLOTS, ROSTER_NOTES.map(n => n.id));
    if ((rosterStep(ctx.quests) ?? 0) > 2) puzzle.settle();

    const show = () => {
      gapLine.setVisible(twoGapsActive(ctx.quests));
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
              ? { lines: [...slot.matched, ...ROSTER_DONE], records: 'roster-blanks' as const }
              : { lines: slot.matched };
          },
        })),
      };
    };

    return {
      sync,
      choice: spotId => spotId === ROSTER_PUZZLE_ID ? rosterChoice() : undefined,
      hint: (quests: QuestState) => {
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
        barricades.destroy();
        gapLine.destroy();
        sparRing.destroy();
      },
    };
  },
};

function drawRosterTable(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x: ROSTER_TABLE.x, y: ROSTER_TABLE.y }).setDepth(ROSTER_TABLE.y - 2).setName('roster-table');
  g.fillStyle(0x1a1410, 0.26).fillEllipse(0, 12, 128, 36);
  g.fillStyle(0x6e4d30, 1).fillRoundedRect(-54, -30, 108, 42, 6);
  g.lineStyle(3, 0x452d1a, 1).strokeRoundedRect(-54, -30, 108, 42, 6);
  g.fillStyle(0xefe6cc, 1).fillRect(-34, -22, 26, 20).fillRect(6, -18, 28, 22);
  return g;
}

function drawBarricades(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(TWO_GAPS.breachY - 4).setName('camp-barricades');
  const stake = (x: number, y: number) => {
    g.fillStyle(0x5c3e26, 1).fillRect(x - 10, y - 48, 20, 50);
    g.fillStyle(0x7c5737, 1).fillRect(x - 14, y - 30, 28, 10);
  };
  // 서쪽 틈과 동쪽 틈 양옆에 말뚝 표시
  stake(WEST_GAP.x - 120, TWO_GAPS.breachY);
  stake(WEST_GAP.x + 120, TWO_GAPS.breachY);
  stake(EAST_GAP.x - 120, TWO_GAPS.breachY);
  stake(EAST_GAP.x + 120, TWO_GAPS.breachY);
  return g;
}

function drawBreachLine(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(320).setName('two-gaps-breach-line');
  g.lineStyle(3, 0xffaa66, 0.45);
  for (let x = WEST_GAP.x - 110; x < EAST_GAP.x + 110; x += 48) {
    g.lineBetween(x, TWO_GAPS.breachY, x + 28, TWO_GAPS.breachY);
  }
  return g;
}

function drawSparRing(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x: PIO_SPAR_CENTER.x, y: PIO_SPAR_CENTER.y }).setDepth(320).setName('pio-spar-ring');
  g.lineStyle(3, 0xe8d9a8, 0.45).strokeEllipse(0, 0, 240, 128);
  return g;
}
