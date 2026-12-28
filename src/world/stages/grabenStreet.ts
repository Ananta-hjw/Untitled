// 12장 「벽 안쪽의 하루」의 그라벤 종탑 거리: 현상금 게시판, 낮/통금 밤의 다섯 자리 변화, 통금 순찰 「달라진 것 찾기」.
// 현상금 규칙은 story/bounties.ts, 통금 순찰은 story/curfewPatrol.ts.
import type Phaser from 'phaser';
import barracksUrl from '../../assets/maps/graben/objects/barracks.webp?url';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import {
  BOUNTIES, BOUNTY_SAVE_KEY, acceptBounty, claimReadyBounties, claimedBountyCount,
  parseBountySave, postedBounties, serializeBountySave,
} from '../../story/bounties';
import { CHAPTER_ELEVEN_FOLK } from '../../story/chapterEleven';
import { CHAPTER_TWELVE_FOLK, chapterTwelveNpcs } from '../../story/chapterTwelve';
import {
  bountyBoardOpen, chapterTwelveDone, curfewDusk, curfewNight, curfewStep, firstBountyActive, tokenStep,
} from '../../story/chapterTwelveSteps';
import { CURFEW_DIFF_COUNT, CURFEW_SPOTS, CurfewPatrolRun } from '../../story/curfewPatrol';
import { PuzzleHint } from '../../story/puzzleHint';
import type { QuestState } from '../../story/quests';
import { GRABEN_ART } from '../graben';
import {
  GRABEN_STREET, STREET_BOARD, STREET_FOUNTAIN, STREET_LANTERN, STREET_SIDE_GATE, STREET_SMITHY,
} from '../grabenStreet';
import type { Interactable } from '../interactables';
import { loadStageImage } from './frostRidge';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';

const STREET_FOLK_IDS: ReadonlySet<string> = new Set([
  'graben-clerk', 'graben-merchant', 'graben-smith', 'graben-medic', 'iris',
]);
const BOUNTY_BOARD_ID = 'story-bounty-board';
const NO_SPOTS: readonly Interactable[] = [];
const BOARD_SPOTS: readonly Interactable[] = [
  { id: BOUNTY_BOARD_ID, x: STREET_BOARD.x, y: STREET_BOARD.y + 42, radius: 115, markerHeight: 135 },
];
const FONT = 'system-ui, "Noto Sans KR", sans-serif';

export const GRABEN_STREET_STAGE: StageDefinition = {
  id: 'graben-street',
  preload(scene) {
    loadStageImage(scene, GRABEN_ART.barracks, barracksUrl);
    preloadNpcs(scene, [
      ...CHAPTER_TWELVE_FOLK.filter(n => STREET_FOLK_IDS.has(n.id)),
      ...CHAPTER_ELEVEN_FOLK.filter(n => n.id === 'iris'),
    ]);
  },
  create: ctx => new GrabenStreetStage(ctx),
};

class GrabenStreetStage implements MapStage {
  private readonly ctx: StageContext;
  private readonly patrol = new CurfewPatrolRun();
  private readonly nudge = new PuzzleHint();
  private readonly boardGraphic: Phaser.GameObjects.Container;
  private readonly dayCues: Phaser.GameObjects.Graphics;
  private readonly nightCues: Phaser.GameObjects.Graphics;
  private readonly dayFountain: Phaser.GameObjects.Graphics;
  private readonly nightFountain: Phaser.GameObjects.Graphics;
  private spotsCache: Interactable[] = [];

  constructor(ctx: StageContext) {
    this.ctx = ctx;
    if ((curfewStep(ctx.quests) ?? 0) > 1) this.patrol.settle();
    this.boardGraphic = drawBountyBoard(ctx.scene);
    this.dayCues = drawDayLandmarks(ctx.scene);
    this.nightCues = drawNightLandmarks(ctx.scene);
    this.dayFountain = drawFountainCue(ctx.scene, false);
    this.nightFountain = drawFountainCue(ctx.scene, true);
    this.refreshVisuals();
  }

  /**
   * 낮에는 게시판, 통금 밤에는 살펴볼 자리들. 게시판은 `spots`에 두면 안 된다: 퀘스트를 갱신할 때 장면이
   * 퀘스트의 살펴보기 자리(`story-…`)를 새로 쓰며 함께 지운다.
   */
  get liveSpots(): readonly Interactable[] {
    const { quests } = this.ctx;
    if (curfewNight(quests)) return curfewStep(quests) === 1 && !this.patrol.done ? this.spotsCache : NO_SPOTS;
    return bountyBoardOpen(quests) || firstBountyActive(quests) ? BOARD_SPOTS : NO_SPOTS;
  }

  sync(): void {
    if ((curfewStep(this.ctx.quests) ?? 0) > 1) this.patrol.settle();
    this.refreshVisuals();
    syncPeople(this.ctx, chapterTwelveNpcs(this.ctx.quests, this.ctx.mapId), id => STREET_FOLK_IDS.has(id));
  }

  update(_now: number, dt: number): void {
    if (curfewStep(this.ctx.quests) !== 1 || this.patrol.done) return;
    const hint = this.patrol.nextHint();
    if (hint && this.nudge.due(dt * 1000)) {
      this.ctx.callout(`이리스: ${hint}`);
    }
  }

  use(spotId: string): void {
    if (curfewStep(this.ctx.quests) !== 1) return;
    const spot = CURFEW_SPOTS.find(d => d.spotId === spotId);
    if (!spot) return;
    const result = this.patrol.inspect(spot.id);
    if (result === 'same') this.nudge.miss(); else this.nudge.progress();
    this.refreshLiveSpots();
    this.ctx.speak(spot.nightLines, () => {
      if (result !== 'new') return;
      if (this.patrol.done) {
        this.ctx.callout('달라진 다섯 곳을 모두 찾았다 · 성벽 위 전망으로 올라가자');
        this.ctx.record({ type: 'inspect', spot: 'curfew-diff', map: GRABEN_STREET });
      } else {
        this.ctx.callout(`달라진 곳 발견 (${this.patrol.count}/${CURFEW_DIFF_COUNT})`);
      }
    });
  }

  choice(spotId: string): StageChoice | undefined {
    if (spotId !== BOUNTY_BOARD_ID) return undefined;
    const { ctx } = this;
    const save = parseBountySave(ctx.readSave(BOUNTY_SAVE_KEY));
    const ready = BOUNTIES.filter(b => save.status[b.id] === 'ready');
    const claimedCount = claimedBountyCount(save);
    const options: StageChoice['options'][number][] = [];

    if (ready.length > 0) {
      options.push({
        label: `완료된 의뢰 한꺼번에 보고 (${ready.length}건)`,
        choose: () => {
          const res = claimReadyBounties(save);
          ctx.writeSave(BOUNTY_SAVE_KEY, serializeBountySave(res.save));
          ctx.grantBounty(res.xp, res.gold, res.badge ? [res.badge] : undefined);
          const names = res.claimed.map(b => b.title).join(', ');
          const badgeLine = res.badge
            ? [{ speaker: '현상금 게시판', text: '여섯 의뢰를 모두 마쳤다! 게시판지기에게서 장신구 「그라벤 현상금 휘장」을 받았다.' }]
            : [];
          return {
            lines: [
              { speaker: '현상금 게시판', text: `${names} — 보고 완료! 경험치 ${res.xp}, ${res.gold}G를 받았다.` },
              ...badgeLine,
            ],
          };
        },
      });
    }

    for (const bounty of postedBounties(save, ctx.quests)) {
      const taken = save.status[bounty.id] === 'accepted' || (bounty.id === 'wall-roller' && firstBountyActive(ctx.quests));
      options.push({
        label: `${taken ? '[수주 중]' : '[수주하기]'} ${bounty.title} (${bounty.rewardGold}G)`,
        choose: () => {
          if (taken) {
            return { lines: [{ speaker: '현상금 게시판', text: `${bounty.targetName} (Lv.${bounty.level}) · ${bounty.conditionText}` }] };
          }
          const next = acceptBounty(save, bounty.id);
          ctx.writeSave(BOUNTY_SAVE_KEY, serializeBountySave(next));
          ctx.callout(`현상금 수주: ${bounty.title}`);
          return {
            lines: [
              { speaker: '현상금 게시판', text: `「${bounty.title}」 의뢰를 받아 두었다. (${bounty.sponsor})` },
              { speaker: '현상금 게시판', text: `${bounty.targetName} · ${bounty.conditionText}` },
            ],
          };
        },
      });
    }

    if (options.length === 0) {
      options.push({
        label: '게시판에서 물러난다',
        choose: () => ({ lines: [{ speaker: '현상금 게시판', text: claimedCount > 0 ? '걸려 있던 의뢰를 모두 마쳤다.' : '아직 맡을 수 있는 현상금이 걸려 있지 않다.' }] }),
      });
    }

    return {
      title: `그라벤 현상금 게시판 (${claimedCount}/${BOUNTIES.length})`,
      hint: '여러 건을 한꺼번에 수주하고, 마친 의뢰는 한 번에 보고할 수 있다',
      options,
    };
  }

  exitBlock(_exit: unknown, quests: QuestState): string | undefined {
    return curfewNight(quests) ? '통금 순찰 중이다. 달라진 곳과 종탑을 마저 살피자' : undefined;
  }

  hint(quests: QuestState): string | undefined {
    if (chapterTwelveDone(quests)) return '종탑 거리 · 낮의 일상이 이어지고, 현상금 게시판도 열려 있다';
    const curfew = curfewStep(quests);
    if (curfew === 1) return `통금 밤의 종탑 거리 · 낮과 달라진 곳을 찾아보자 (${this.patrol.count}/${CURFEW_DIFF_COUNT})`;
    if (curfew === 2) return '통금 밤의 종탑 거리 · 북동쪽 성벽 위 전망으로 올라가 보자';
    if (curfew === 3) return '통금 밤의 종탑 거리 · 북쪽 종탑에 올라 성 안팎을 내려다보자';
    if (curfewDusk(quests)) return '해 질 녘 종탑 거리 · 게시판 앞의 이리스에게 가 보자';
    const token = tokenStep(quests);
    if (token === 1) return '종탑 거리 · 북서쪽 서기관 청사에서 제7조 증표를 받자';
    if (token === 2 || token === 4) return '종탑 거리 · 현상금 게시판 앞의 이리스에게 말을 걸자';
    return undefined;
  }

  destroy(): void {
    this.boardGraphic.destroy();
    this.dayCues.destroy();
    this.nightCues.destroy();
    this.dayFountain.destroy();
    this.nightFountain.destroy();
  }

  private refreshVisuals(): void {
    const night = curfewNight(this.ctx.quests);
    this.dayCues.setVisible(!night);
    this.nightCues.setVisible(night);
    this.dayFountain.setVisible(!night);
    this.nightFountain.setVisible(night);
    this.refreshLiveSpots();
  }

  private refreshLiveSpots(): void {
    if (curfewStep(this.ctx.quests) !== 1 || this.patrol.done) {
      this.spotsCache = [];
      return;
    }
    // 이름표가 답을 알려 주지 않도록 달라진 곳도 그대로인 곳도 똑같이 「살펴보기」로 보인다.
    this.spotsCache = CURFEW_SPOTS.filter(d => !this.patrol.checked.has(d.id)).map(d => ({
      id: d.spotId,
      x: d.at.x,
      y: d.at.y,
      radius: 105,
      markerHeight: 115,
      act: { button: '살펴보기', marker: '◆ 살펴보기' },
    }));
  }
}

/** 현상금 게시판 나무 푯말 */
function drawBountyBoard(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(0x1a1410, 0.28).fillEllipse(0, 8, 126, 30);
  g.fillStyle(0x5c3e26, 1).fillRect(-46, -86, 10, 92).fillRect(36, -86, 10, 92);
  g.fillStyle(0x7c5737, 1).fillRoundedRect(-58, -118, 116, 74, 6);
  g.lineStyle(3, 0x452d1a, 1).strokeRoundedRect(-58, -118, 116, 74, 6);
  // 종이 몇 장
  g.fillStyle(0xe8dec6, 1).fillRect(-46, -108, 28, 34).fillRect(-10, -104, 26, 30).fillRect(22, -108, 24, 34);
  const label = scene.add.text(0, -134, '현상금 게시판', {
    fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#f5e7c4', stroke: '#23180f', strokeThickness: 4,
  }).setOrigin(0.5).setResolution(2);
  return scene.add.container(STREET_BOARD.x, STREET_BOARD.y, [g, label]).setDepth(STREET_BOARD.y).setName('graben-bounty-board');
}

/** 분수 수면은 well 소품(depth = STREET_FOUNTAIN.y) 위에 그려야 가려지지 않는다 */
function drawFountainCue(scene: Phaser.Scene, dry: boolean): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(STREET_FOUNTAIN.y + 1).setName(dry ? 'street-night-fountain' : 'street-day-fountain');
  g.fillStyle(dry ? 0x3a3733 : 0x66b8e0, dry ? 0.7 : 0.55).fillEllipse(STREET_FOUNTAIN.x, STREET_FOUNTAIN.y - 26, 94, 36);
  return g;
}

/** 낮의 다섯 자리 모습 (닫힌 쪽문 · 대장간 물통) */
function drawDayLandmarks(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(350).setName('street-day-cues');
  // 쪽문 (닫힌 나무문)
  g.fillStyle(0x5a4330, 1).fillRoundedRect(STREET_SIDE_GATE.x - 42, STREET_SIDE_GATE.y - 80, 84, 82, 4);
  g.lineStyle(4, 0x3b2a1c, 1).lineBetween(STREET_SIDE_GATE.x - 32, STREET_SIDE_GATE.y - 40, STREET_SIDE_GATE.x + 32, STREET_SIDE_GATE.y - 40);
  // 대장간 옆 물통
  g.fillStyle(0x4b382a, 1).fillEllipse(STREET_SMITHY.x - 56, STREET_SMITHY.y + 12, 34, 22);
  return g;
}

/** 통금 밤에 달라진 다섯 자리 모습 (비뚤어진 수로 뚜껑 · 떨어진 종이 · 젖은 발자국 · 꺼진 가로등 · 열린 쪽문) */
function drawNightLandmarks(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(350).setName('street-night-cues');
  // 1. 비뚤어진 수로 뚜껑 (마른 수면은 drawFountainCue가 우물 위에 그린다)
  g.fillStyle(0x7c7468, 1).fillRoundedRect(STREET_FOUNTAIN.x + 28, STREET_FOUNTAIN.y + 18, 32, 16, 3);
  // 2. 게시판 밑 떨어진 찢긴 명령서
  g.fillStyle(0xefe6cc, 0.95).fillRect(STREET_BOARD.x - 24, STREET_BOARD.y + 24, 24, 16);
  // 3. 대장간 물통 주변 물 자국과 북쪽으로 이어진 진흙 발자국
  g.fillStyle(0x2a455a, 0.55).fillEllipse(STREET_SMITHY.x - 48, STREET_SMITHY.y + 20, 56, 26);
  g.fillStyle(0x4a3826, 0.85);
  for (let i = 0; i < 4; i++) g.fillEllipse(STREET_SMITHY.x - 20 + (i % 2) * 18, STREET_SMITHY.y - 10 - i * 32, 14, 9);
  // 4. 켜진 다른 가로등과 대비되게 STREET_LANTERN 자리만 어둡고 바닥에 열린 기름통 표시
  g.fillStyle(0xffd27d, 0.22).fillCircle(1460, 1130, 86).fillCircle(860, 1790, 86).fillCircle(1440, 1790, 86);
  g.fillStyle(0x24201c, 0.85).fillCircle(STREET_LANTERN.x + 14, STREET_LANTERN.y + 14, 10);
  // 5. 반쯤 풀린 쪽문과 안쪽의 어두운 틈
  g.fillStyle(0x5a4330, 1).fillRoundedRect(STREET_SIDE_GATE.x - 42, STREET_SIDE_GATE.y - 80, 52, 82, 4);
  g.fillStyle(0x0c0e16, 0.92).fillRect(STREET_SIDE_GATE.x + 10, STREET_SIDE_GATE.y - 78, 32, 80);
  return g;
}
