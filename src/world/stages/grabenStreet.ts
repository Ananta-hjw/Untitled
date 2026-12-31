// 12장 「벽 안쪽의 하루」의 그라벤 종탑 거리: 현상금 게시판, 낮/통금 밤의 다섯 자리 변화, 통금 순찰 「달라진 것 찾기」.
// 현상금 규칙은 story/bounties.ts, 통금 순찰은 story/curfewPatrol.ts.
import type Phaser from 'phaser';
import barracksUrl from '../../assets/maps/graben/objects/barracks.webp?url';
import anvilUrl from '../../assets/maps/ferry-village/interiors/props/anvil.webp?url';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import {
  BOUNTIES, BOUNTY_SAVE_KEY, acceptBounty, claimReadyBounties, claimedBountyCount,
  parseBountySave, postedBounties, serializeBountySave,
} from '../../story/bounties';
import { CHAPTER_ELEVEN_FOLK } from '../../story/chapterEleven';
import { CHAPTER_TWELVE_FOLK, chapterTwelveNpcs } from '../../story/chapterTwelve';
import {
  bountyBoardOpen, chapterTwelveDone, CURFEW_QUEST, curfewDusk, curfewNight, curfewStep, firstBountyActive, tokenStep,
} from '../../story/chapterTwelveSteps';
import { CHAPTER_FOURTEEN_FOLK, LETTER_CLOTH, chapterFourteenNpcs } from '../../story/chapterFourteen';
import { chapterSixteenNpcs } from '../../story/chapterSixteen';
import { chapterFifteenDone, chapterFifteenStarted, daysStep } from '../../story/chapterFifteenSteps';
import { DESKS, DESK_DONE, DESK_ORDER, DESK_WRONG, STAMPS, THREE_DAYS_SPOT_ID, desk, type DeskId, type Stamp } from '../../story/threeDaysRoad';
import { chapterFourteenDone, letterDusk, letterStep, razenAtGraben, towerNight, vouching } from '../../story/chapterFourteenSteps';
import { scene as narrate } from '../../story/chapterSixParts';
import { CURFEW_DIFF_COUNT, CURFEW_SPOTS, CurfewPatrolRun } from '../../story/curfewPatrol';
import { MatchPuzzle } from '../../story/matchPuzzle';
import { LETTERS_DONE, LETTER_HINT, LETTER_WRONG, MEANINGS, OLD_LETTERS, OLD_LETTERS_SPOT_ID, type LetterMeaning, type OldLetter } from '../../story/oldLetters';
import { PuzzleHint } from '../../story/puzzleHint';
import type { QuestState } from '../../story/quests';
import { grabenProp, preloadGrabenArt, setGrabenPropFrame } from '../grabenChapterArt';
import { GRABEN_ART } from '../graben';
import {
  GRABEN_STREET, STREET_BOARD, STREET_FOUNTAIN, STREET_LANTERN, STREET_SIDE_GATE, STREET_SMITHY, STREET_ANVIL, STREET_BELL_TOWER, STREET_OTHER_LAMPS,
} from '../grabenStreet';
import type { Interactable } from '../interactables';
import { loadStageImage } from './frostRidge';
import { preloadCurfewLights } from '../grabenDetailArt';
import { GrabenCurfewLights } from './grabenCurfewLights';
import type { MapStage, StageChoice, StageDefinition, StageTalk } from './MapStage';
import { LETTER_PAPER, LetterCard, drawLetter, preloadLetterPaper } from './oldLetterArt';
import { syncPeople } from './syncPeople';
import { STAMPED_ORDER } from './chapterFifteenArt';

const STREET_FOLK_IDS: ReadonlySet<string> = new Set([
  'graben-clerk', 'graben-merchant', 'graben-smith', 'graben-medic', 'iris', 'razen',
]);
const BOUNTY_BOARD_ID = 'story-bounty-board';
const NO_SPOTS: readonly Interactable[] = [];
const BOARD_SPOTS: readonly Interactable[] = [
  { id: BOUNTY_BOARD_ID, x: STREET_BOARD.x, y: STREET_BOARD.y + 42, radius: 115, markerHeight: 135 },
];
const ANVIL = 'street-anvil';
const FONT = 'system-ui, "Noto Sans KR", sans-serif';

export const GRABEN_STREET_STAGE: StageDefinition = {
  id: 'graben-street',
  preload(scene, quests) {
    loadStageImage(scene, GRABEN_ART.barracks, barracksUrl);
    preloadGrabenArt(scene, 'street');
    preloadCurfewLights(scene);
    preloadLetterPaper(scene);
    loadStageImage(scene, ANVIL, anvilUrl);
    const days = daysStep(quests);
    if (days === 2 || days === 3) loadStageImage(scene, STAMPED_ORDER.key, STAMPED_ORDER.url);
    preloadNpcs(scene, [
      ...CHAPTER_TWELVE_FOLK.filter(n => STREET_FOLK_IDS.has(n.id)),
      ...CHAPTER_ELEVEN_FOLK.filter(n => n.id === 'iris'),
      ...(razenAtGraben(quests) ? CHAPTER_FOURTEEN_FOLK.filter(n => n.id === 'razen') : []),
    ]);
  },
  create: ctx => new GrabenStreetStage(ctx),
};

class GrabenStreetStage implements MapStage {
  private readonly ctx: StageContext;
  private readonly patrol = new CurfewPatrolRun();
  private readonly nudge = new PuzzleHint();
  private readonly landmarks: ReturnType<typeof placeLandmarks>;
  private readonly lights: GrabenCurfewLights;
  private spotsCache: Interactable[] = [];
  /** 14장 메인 3: 라젠이 펴 놓은 서신과 글자 맞추기 (story/oldLetters.ts) */
  private readonly letters = new MatchPuzzle<LetterMeaning, OldLetter>(OLD_LETTERS, MEANINGS.map(m => m.id));
  /** 15장 메인 3: 늦은 명령서의 도장 여섯 (story/threeDaysRoad.ts) */
  private readonly stamps = new MatchPuzzle<DeskId, Stamp>(STAMPS, DESKS.map(d => d.id));
  private readonly stampNudge = new PuzzleHint();
  private readonly cloth: Phaser.GameObjects.Graphics;
  private readonly letter: Phaser.GameObjects.Image;
  private readonly card: LetterCard;

  constructor(ctx: StageContext) {
    this.ctx = ctx;
    if ((curfewStep(ctx.quests) ?? 0) > 1) this.patrol.settle();
    this.landmarks = placeLandmarks(ctx.scene);
    this.lights = new GrabenCurfewLights(ctx.scene);
    this.cloth = ctx.scene.add.graphics().setDepth(-58).setName('street-letter-cloth');
    this.letter = ctx.scene.add.image(LETTER_CLOTH.x, LETTER_CLOTH.y, LETTER_PAPER)
      .setDisplaySize(166, 70).setDepth(-59).setName('street-unfolded-letter');
    this.card = new LetterCard(ctx.scene);
    if ((letterStep(ctx.quests) ?? 0) > 1) this.letters.settle();
    this.refreshVisuals();
  }

  /**
   * 낮에는 게시판, 통금 밤에는 살펴볼 자리들. 게시판은 `spots`에 두면 안 된다: 퀘스트를 갱신할 때 장면이
   * 퀘스트의 살펴보기 자리(`story-…`)를 새로 쓰며 함께 지운다.
   */
  get liveSpots(): readonly Interactable[] {
    const { quests } = this.ctx;
    if (curfewNight(quests)) return curfewStep(quests) === 1 && !this.patrol.done ? this.spotsCache : NO_SPOTS;
    if (towerNight(quests)) return NO_SPOTS;
    return bountyBoardOpen(quests) || firstBountyActive(quests) ? BOARD_SPOTS : NO_SPOTS;
  }

  sync(): void {
    if ((curfewStep(this.ctx.quests) ?? 0) > 1) this.patrol.settle();
    this.refreshVisuals();
    syncPeople(this.ctx, [...chapterTwelveNpcs(this.ctx.quests, this.ctx.mapId), ...chapterFourteenNpcs(this.ctx.quests, this.ctx.mapId), ...chapterSixteenNpcs(this.ctx.quests, this.ctx.mapId)], id => STREET_FOLK_IDS.has(id));
  }

  dialogueCue(talk: StageTalk): ((line?: number) => void) | undefined {
    if (talk.npc !== 'iris' || talk.result?.progressed?.id !== CURFEW_QUEST || !curfewDusk(this.ctx.quests)) return;
    return line => { if (line === 3) this.lights.begin(); };
  }

  dialogueUpdate(deltaMs: number): void { this.lights.advance(deltaMs); }

  update(_now: number, dt: number): void {
    this.card.hide();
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
    if (spotId === OLD_LETTERS_SPOT_ID) return this.letterChoice();
    if (spotId === THREE_DAYS_SPOT_ID) return this.stampChoice();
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
    if (towerNight(quests)) return letterStep(quests) === 4 ? '이리스와 종탑에 오르기로 했다' : '이리스가 벽 그늘을 보고 있다. 곁으로 가자';
    return curfewNight(quests) ? '통금 순찰 중이다. 달라진 곳과 종탑을 마저 살피자' : undefined;
  }

  private stampChoice(): StageChoice | undefined {
    const { stamps } = this, stamp = stamps.current;
    if (!stamp || daysStep(this.ctx.quests) !== 3) return undefined;
    const settled = stamps.settled.map(s => desk(s.answer).name);
    return {
      title: `도장 ${stamps.settled.length + 1}/${STAMPS.length} · ${stamp.from} → ${stamp.to}`,
      art: STAMPED_ORDER.key,
      hint: settled.length ? `지금까지: ${settled.join(' → ')}` : '어느 책상에서 찍은 도장일까? 앞서 끝나야 하는 일을 생각한다',
      options: DESKS.filter(d => stamps.open.includes(d.id)).map(({ id, name }) => ({ label: name, choose: () => {
        if (!stamps.place(id)) {
          this.stampNudge.miss();
          return { lines: this.stampNudge.due(0) ? [...DESK_WRONG, ...DESK_ORDER] : DESK_WRONG };
        }
        if (stamps.done) return { lines: DESK_DONE, records: 'three-days-road' as const };
        return { lines: [{ speaker: '늦은 명령서', text: `${name}. ${stamp.from}에 받아 ${stamp.to}에 넘겼다. 꼭 반나절이다.` }] };
      } })),
    };
  }

  hint(quests: QuestState): string | undefined {
    switch (letterStep(quests)) {
      case 0: case 2: return '해 질 녘 종탑 거리 · 분수 아래쪽에서 라젠이 기다린다';
      case 1: return '해 질 녘 종탑 거리 · 펼친 서신의 글자를 노래로 맞춰 보자';
      case 3: return '해 질 녘 종탑 거리 · 숙소로 가서 베르넬에게 편지를 쓰자';
      case 4: return '종탑 거리의 밤 · 북쪽 종탑에 오르자';
      case 5: return '종탑 거리의 밤 · 이리스가 벽 그늘을 보고 있다';
    }
    if (chapterFifteenDone(quests)) return '종탑 거리 · 서기관 청사의 불이 요즘은 일찍 꺼진다';
    if (daysStep(quests) === 2) return '종탑 거리 · 서기관이 늦은 명령서를 찾아 두었다';
    if (daysStep(quests) === 3) return '종탑 거리 · 서기관 곁에 펴 놓은 명령서의 도장을 맞춰 보자';
    if (daysStep(quests) === 4) return '종탑 거리 · 기록을 숙소의 카이렌에게 전하자';
    if (chapterFifteenStarted(quests)) return '종탑 거리의 새벽 · 카이렌과 이리스는 숙소에 있다';
    if (chapterFourteenDone(quests)) return '종탑 거리 · 다들 남서쪽 벽 그늘을 한 번씩 돌아본다';
    if (vouching(quests)) return '종탑 거리 · 라젠을 아는 사람이 있는지 물어보자';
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
    this.lights.destroy();
    this.cloth.destroy();
    this.letter.destroy();
    this.card.destroy();
    for (const image of this.landmarks.objects) image.destroy();
  }

  private refreshVisuals(): void {
    const night = curfewNight(this.ctx.quests);
    this.lights.sync(curfewDusk(this.ctx.quests) || letterDusk(this.ctx.quests), night || towerNight(this.ctx.quests));
    this.drawCloth();
    const { fountain, gate, lantern, clues } = this.landmarks;
    setGrabenPropFrame(fountain, night ? 'fountain-dry' : 'fountain-flowing', FOUNTAIN_WIDTH);
    setGrabenPropFrame(gate, night ? 'gate-ajar' : 'gate-closed', GATE_WIDTH);
    setGrabenPropFrame(lantern, night ? 'lantern-out' : 'lantern-lit', LANTERN_WIDTH);
    for (const clue of clues) clue.setVisible(night);
    this.refreshLiveSpots();
  }

  private letterChoice(): StageChoice | undefined {
    const letter = this.letters.current;
    if (letterStep(this.ctx.quests) !== 1 || !letter) return undefined;
    this.card.show(letter);
    return {
      title: `이 글자의 뜻은? (${this.letters.settled.length + 1}/${OLD_LETTERS.length})`,
      hint: '해받이 마을의 글자 노래를 떠올린다. 왼쪽 종이의 모양이 무엇을 닮았을까',
      options: MEANINGS.map(({ id, text }) => ({ label: `「${text}」`, choose: () => {
        this.card.hide();
        if (!this.letters.place(id)) {
          return { lines: this.letters.misses % 2 === 0 ? [...LETTER_WRONG, ...LETTER_HINT[letter.id]] : LETTER_WRONG };
        }
        this.drawCloth();
        return this.letters.done ? { lines: [...letter.matched, ...LETTERS_DONE], records: 'old-letters' as const }
          : { lines: [narrate('펼친 서신', `글자 곁에 「${text}」${objectParticle(text)} 적어 넣는다.`), ...letter.matched] };
      } })),
    };
  }

  /** 라젠 곁의 천 위에 편 서신. 읽은 글자는 검게, 아직 모르는 글자는 붉게 남는다. */
  private drawCloth(): void {
    const step = letterStep(this.ctx.quests), g = this.cloth.clear();
    this.letter.setVisible(step !== undefined && step <= 2);
    if (!this.letter.visible) return;
    const { x, y } = LETTER_CLOTH;
    OLD_LETTERS.forEach((letter, i) =>
      drawLetter(g, letter, x - 51 + i * 34, y + 3, 11, this.letters.settled.includes(letter) ? 0x2d2419 : 0xb3261b, 1, .8));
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

/** 한글 마지막 글자의 받침에 따라 '을'·'를' */
function objectParticle(text: string): '을' | '를' {
  return (text.charCodeAt(text.length - 1) - 0xac00) % 28 ? '을' : '를';
}

const FOUNTAIN_WIDTH = 172;
const GATE_WIDTH = 132;
const LANTERN_WIDTH = 46;

function placeLandmarks(scene: Phaser.Scene) {
  const prop = (name: string, frame: string, x: number, y: number, width: number) =>
    grabenProp(scene, 'street', frame, x, y, width, name);
  const fountain = prop('street-fountain', 'fountain-flowing', STREET_FOUNTAIN.x, STREET_FOUNTAIN.y, FOUNTAIN_WIDTH);
  const gate = prop('street-side-gate', 'gate-closed', STREET_SIDE_GATE.x, STREET_SIDE_GATE.y, GATE_WIDTH);
  const lantern = prop('street-lantern', 'lantern-lit', STREET_LANTERN.x, STREET_LANTERN.y, LANTERN_WIDTH);
  const board = prop('graben-bounty-board', 'board', STREET_BOARD.x, STREET_BOARD.y, 148);
  const label = scene.add.text(STREET_BOARD.x, STREET_BOARD.y - board.displayHeight - 9, '현상금 게시판', {
    fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#f5e7c4', stroke: '#23180f', strokeThickness: 4,
  }).setOrigin(0.5, 1).setResolution(2).setDepth(STREET_BOARD.y);
  const clues = [
    prop('street-drain-lid', 'drain-lid', STREET_FOUNTAIN.x + 55, STREET_FOUNTAIN.y + 20, 36),
    prop('street-torn-order', 'torn-order', STREET_BOARD.x - 24, STREET_BOARD.y + 32, 48),
    prop('street-wet-prints', 'wet-prints', STREET_SMITHY.x - 34, STREET_SMITHY.y + 22, 68),
    prop('street-oil-pot', 'oil-pot', STREET_LANTERN.x + 25, STREET_LANTERN.y + 17, 39),
  ];
  for (const clue of clues) clue.setDepth(-89);
  const anvil = scene.add.image(STREET_ANVIL.x, STREET_ANVIL.y, ANVIL).setOrigin(.5, 1)
    .setName(ANVIL).setDepth(STREET_ANVIL.y);
  anvil.setScale(73 / anvil.width);
  const objects = [
    anvil,
    fountain, gate, lantern, board, label, ...clues,
    prop('street-bell-tower', 'tower', STREET_BELL_TOWER.x, STREET_BELL_TOWER.y - 40, 224),
    prop('street-smith-tub', 'smith-tub', STREET_SMITHY.x - 56, STREET_SMITHY.y + 12, 58),
    ...STREET_OTHER_LAMPS.map(({ x, y }, i) => prop(`street-lantern-${i + 2}`, 'lantern-lit', x, y, LANTERN_WIDTH)),
  ];
  return { fountain, gate, lantern, clues, objects };
}
