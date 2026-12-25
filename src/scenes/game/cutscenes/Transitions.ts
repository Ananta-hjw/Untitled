// 넘어가기 연출 (10단계 ②, docs/refactor-plan.md): 아침 자막(습격 다음 날, 이튿날, 배로 건너기),
// 쉬기(침대·모닥불·여관 잠), 쓰러진 뒤 깨어나기. 장면의 일(입력 멈추기, 체력, 저장, 다시 시작)은 좁은 TransitionHost로 빌린다.
// 자막과 쉬기·깨어나기는 화면 연출이라 그리기 시계(장면의 time·tweens, 프레임 step)를 쓴다. 게임 시계는 그동안 멈춰 있다.
import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../../../config';
import type { DialogueLine } from '../../../story/dialogues';
import { HOME_BED_SPOT, REST_POINTS, type RestPointId } from '../../../story/restPoints';
import type { MapId, Point } from '../../../world/maps';
import { EAST_BANK_ARRIVAL } from '../../../world/eastBank';
import { ISLAND_SHEETS, placeRescuePassengers, registerMistIslandArt } from '../../../world/mistIslandArt';
import { JOAN_SOLO_ROW } from '../../../world/stages/willowVillage';
import { RestStage, type RestCue } from '../../RestStage';
import type { CampfireLine, CampfireTalkId } from '../../../story/campfireTalks';
import { CampfireStage, type CampfireView } from './CampfireStage';
import { AwakenStage } from '../../AwakenStage';
import { ChapterCardStage } from '../../ChapterCardStage';
import {
  CHAPTER_CARD_SAVE_KEY, chapterCardView, dueChapterCards, loadChapterSeen, replayCards, replayableChapters, serializeChapterSeen,
  type ChapterCardId, type ChapterNumber, type ChapterRecapContext,
} from '../../../story/chapterCards';
import type { QuestState } from '../../../story/quests';

/** 아침 자막의 글과, 건너는 배를 그릴지 */
export interface MorningCaption {
  title: string;
  sub: string;
  boat?: 'island' | 'rescue' | 'east-bank' | 'joan-solo';
  /** 도착한 맵에 머무는 동안은 밤이다. 나갔다 오면 이야기의 시간으로 돌아온다. */
  night?: boolean;
}

export const RAID_MORNING: MorningCaption = { title: '습격 다음 날 아침', sub: '로웬 마을 광장' };

export interface TransitionHost {
  readonly scene: Phaser.Scene;
  /** 맵을 옮기는 중이면 쉬기를 시작하지 않는다 */
  readonly traveling: boolean;
  setTraveling(traveling: boolean): void;
  /** 자막 앞: 공격 입력을 비우고 주인공을 세우고 주 행동 버튼과 머리 위 표시를 숨긴다 */
  stopForCaption(): void;
  /** 쉬기·깨어나기 앞: 누름을 비우고 주인공을 세우고 화면 버튼을 모두 숨긴다 */
  hideControls(): void;
  /** 쉬기 앞: 넉백을 멈추고, 누르고 있던 공격은 놓을 때까지 막는다 */
  holdHero(): void;
  /** 버튼·키의 누름을 비운다 */
  clearInputs(): void;
  drawHud(): void;
  /** 그 맵 그 자리에서 다시 시작한다(체력·약초 기운·공명은 이어서) */
  restartAt(map: MapId, at: Point, fadeInMs: number, night?: boolean): void;

  /** 체력을 채우고, save면 쉰 자리를 저장한다 */
  applyRest(id: RestPointId, save: boolean): void;
  readonly hero: { readonly hp: number; readonly maxHp: number; setVisible(visible: boolean): void };
  /** 내상(쉬면 풀린다) */
  readonly internalDamage: number;
  /** 쉬는 동안 체력 막대를 차오르게 그린다 */
  showRecovery(hp: number, internalDamage: number): void;
  restSound(cue: RestCue): void;
  /** 쉬기·깨어나기가 끝나 화면을 되돌린다 */
  resume(): void;
  /** 깨어날 때 할 말(꿈 혼잣말, 그 자리 사람의 물음) */
  wakeLines(): DialogueLine[];
  say(lines: DialogueLine[], done: () => void): void;

  // 장 카드 (story/chapterCards.ts)
  readonly quests: QuestState;
  /** 이 기능 전의 저장인지 가를 때: 레벨·퀘스트 같은 진행이 있는지 */
  readonly hasProgress: boolean;
  readonly openingSeen: () => boolean;
  /** 카드를 띄워도 되는지: 메뉴·대화·연출·싸움이 없고 주인공이 서 있다 */
  chapterCardsReady(): boolean;
  /** 장 끝 정리가 읽는 저장값 */
  chapterRecap(): ChapterRecapContext;
  readSave(key: string): string | null;
  writeSave(key: string, value: string): void;
}

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

export class Transitions {
  private readonly host: TransitionHost;
  /** 쉬기 연출 (그동안 게임이 멈춘다) */
  restStage?: RestStage;
  /** 쓰러진 뒤 깨어나기 연출 (그동안 게임이 멈춘다) */
  awakenStage?: AwakenStage;
  /** 장 시작·끝 카드 (그동안 게임이 멈춘다) */
  chapterStage?: ChapterCardStage;
  /** 본 장 카드. 처음 쓸 때 읽는다(퀘스트를 다 읽은 뒤). */
  private chapterSeen?: Set<ChapterCardId>;
  private campfireStage?: CampfireStage;

  constructor(host: TransitionHost) {
    this.host = host;
  }

  /** 쉬기나 깨어나기가 그리기 시계를 쥐고 있다 */
  get active(): boolean {
    return !!this.restStage || !!this.awakenStage || !!this.chapterStage;
  }

  /** 쉬기·깨어나기 연출을 한 프레임 돌린다. 연출이 있으면 true(그 프레임의 게임은 멈춘다). */
  update(step: number): boolean {
    this.campfireStage?.update(step);
    if (this.restStage) {
      this.restStage.update(step);
      return true;
    }
    if (this.awakenStage) {
      this.awakenStage.update(step);
      return true;
    }
    if (this.chapterStage) {
      this.chapterStage.update(step);
      return true;
    }
    // 새 장에 들어섰거나 장을 마쳤으면, 게임이 한숨 돌린 때 카드를 띄운다.
    if (!this.campfireStage && this.host.chapterCardsReady()) {
      const due = dueChapterCards(this.host.quests, this.seenChapters(), this.host.openingSeen);
      if (due.length > 0) {
        this.playChapterCards(due);
        return true;
      }
    }
    return false;
  }

  layout(): void {
    this.restStage?.layout();
    this.awakenStage?.layout();
    this.chapterStage?.layout();
    this.campfireStage?.layout();
  }

  openCampfire(point: RestPointId, id: CampfireTalkId, view: CampfireView): void {
    this.closeCampfire();
    this.host.hideControls();
    this.host.holdHero();
    this.campfireStage = new CampfireStage(this.host.scene, point, id, view);
  }

  campfireLine(line: CampfireLine): void { this.campfireStage?.line(line); }
  campfireChoice(): void { this.campfireStage?.waitForAnswer(); }

  closeCampfire(restore = true): void {
    this.campfireStage?.destroy(restore);
    this.campfireStage = undefined;
  }

  // ---------------------------------------------------------------- 장 카드

  private seenChapters(): Set<ChapterCardId> {
    if (!this.chapterSeen) {
      const host = this.host;
      const loaded = loadChapterSeen(host.readSave(CHAPTER_CARD_SAVE_KEY), host.quests, host.hasProgress, host.openingSeen);
      this.chapterSeen = loaded.seen;
      if (loaded.write) host.writeSave(CHAPTER_CARD_SAVE_KEY, serializeChapterSeen(loaded.seen));
    }
    return this.chapterSeen;
  }

  /** 저장소를 다시 읽는다(브라우저 테스트가 본 카드를 바꾼 뒤) */
  reloadChapterCards(): void {
    this.chapterSeen = undefined;
  }

  /** 일시정지 메뉴의 「지난 장」 목록 */
  replayableChapters(): Array<{ n: ChapterNumber; label: string }> {
    return replayableChapters(this.seenChapters());
  }

  /** 지난 장의 카드를 다시 튼다 */
  replayChapter(n: ChapterNumber): void {
    this.playChapterCards(replayCards(n, this.seenChapters()), false);
  }

  /** 카드를 차례로 튼다. 처음 보는 카드면 틀기 시작할 때 본 것으로 저장한다. */
  private playChapterCards(ids: readonly ChapterCardId[], fresh = true): void {
    const host = this.host;
    if (this.active || ids.length === 0) return;
    if (fresh) {
      const seen = this.seenChapters();
      for (const id of ids) seen.add(id);
      host.writeSave(CHAPTER_CARD_SAVE_KEY, serializeChapterSeen(seen));
    }
    const recap = host.chapterRecap();
    host.hideControls();
    this.chapterStage = new ChapterCardStage(host.scene, ids.map(id => chapterCardView(id, recap)), () => {
      this.chapterStage = undefined;
      host.clearInputs();
      host.resume();
    });
  }

  /**
   * 다음 날 아침으로 넘어가는 전환: 완료 보상 팝업이 잠시 보인 뒤 화면이 스르르 어두워지고,
   * 자막(배로 건너면 노 젓는 배도)을 띄운 뒤 그 맵 그 자리에서 다시 연다. 누르면 일찍 넘어간다.
   */
  morning(at: Point, map: MapId = 'village', text: MorningCaption = RAID_MORNING): void {
    const host = this.host, scene = host.scene;
    host.setTraveling(true);
    host.stopForCaption();
    scene.time.delayedCall(650, () => {
      if (!scene.scene.isActive()) return;
      const w = scene.scale.gameSize.width, h = VIEW_HEIGHT;
      const veil = scene.add.rectangle(0, 0, w, h, 0x05080f, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI + 90).setAlpha(0);
      const title = scene.add.text(w / 2, h * 0.44, text.title, {
        fontFamily: FONT, fontSize: '42px', fontStyle: 'bold', color: '#f6e7c4', stroke: '#0c1218', strokeThickness: 5,
      }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 91).setAlpha(0).setResolution(2);
      const sub = scene.add.text(w / 2, h * 0.54, text.sub, {
        fontFamily: FONT, fontSize: '23px', color: '#c8d6cc',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 91).setAlpha(0).setResolution(2);
      const hint = scene.add.text(w / 2, h * 0.78, '계속하려면 화면을 누르거나 잠시 기다리세요', {
        fontFamily: FONT, fontSize: '17px', color: '#8fa399',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 91).setAlpha(0).setResolution(2);
      const eastBank = text.boat === 'east-bank';
      const solo = text.boat === 'joan-solo';
      const drifting = eastBank || solo;
      const rowSheet = solo ? JOAN_SOLO_ROW : eastBank ? ISLAND_SHEETS.eastBankRow : ISLAND_SHEETS.row;
      const cast: Phaser.GameObjects.Image[] = [];
      let rowTimer: Phaser.Time.TimerEvent | undefined;
      if (text.boat && scene.textures.exists(rowSheet.key)) {
        registerMistIslandArt(scene);
        const first = rowSheet.frames[0];
        const boat = scene.add.image(w / 2 - (drifting ? 64 : 0), h * 0.36, rowSheet.key, first.name)
          .setOrigin(first.originX, first.originY).setScrollFactor(0).setDepth(DEPTH_UI + 91)
          .setAlpha(0).setScale(320 / first.w).setName(solo ? 'willow-joan-departure-boat' : eastBank ? 'east-bank-crossing-boat' : 'mist-island-crossing-boat');
        cast.push(boat);
        if (text.boat === 'rescue') cast.push(...placeRescuePassengers(scene, boat, true));
        if (drifting) {
          scene.tweens.add({ targets: boat, x: w / 2 + 64, duration: 4400, ease: 'Sine.InOut' });
          scene.tweens.add({ targets: boat, y: h * 0.36 + 6, duration: 720, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        }
        let pose = 0;
        rowTimer = scene.time.addEvent({ delay: 1000 / rowSheet.fps, loop: true, callback: () => {
          pose = (pose + 1) % rowSheet.frames.length;
          const frame = rowSheet.frames[pose];
          boat.setFrame(frame.name).setOrigin(frame.originX, frame.originY);
        } });
        title.setY(h * 0.58);
        sub.setY(h * 0.66);
      }
      let finishing = false;
      let holdTimer: Phaser.Time.TimerEvent | undefined;
      const cleanup = () => {
        rowTimer?.remove(false);
        scene.input.off('pointerdown', skip);
        scene.input.keyboard?.off('keydown-SPACE', skip);
        scene.input.keyboard?.off('keydown-ENTER', skip);
        holdTimer?.remove(false);
      };
      const finish = () => {
        if (finishing || !scene.scene.isActive()) return;
        finishing = true;
        cleanup();
        scene.tweens.add({
          targets: [title, sub, hint, ...cast], alpha: 0, duration: 280, ease: 'Sine.In',
          onComplete: () => { if (scene.scene.isActive()) host.restartAt(map, at, 700, text.night); },
        });
      };
      const skip = () => finish();
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      scene.tweens.add({
        targets: veil, alpha: 1, duration: 650, ease: 'Sine.InOut',
        onComplete: () => {
          if (!scene.scene.isActive()) return;
          scene.tweens.add({ targets: [title, sub, ...cast], alpha: 1, duration: 380, ease: 'Sine.Out' });
          scene.tweens.add({ targets: hint, alpha: 0.85, delay: 450, duration: 320, ease: 'Sine.Out' });
          scene.time.delayedCall(380, () => {
            if (finishing || !scene.scene.isActive()) return;
            scene.input.once('pointerdown', skip);
            scene.input.keyboard?.once('keydown-SPACE', skip);
            scene.input.keyboard?.once('keydown-ENTER', skip);
          });
          holdTimer = scene.time.delayedCall(cast.length ? 3600 : 2100, finish);
        },
      });
    });
  }

  /** 2장 끝: 조안과 함께 동쪽 강변으로 건너간다. */
  eastBankCrossing(): void {
    // 2장 끝 정리 화면(story/chapterCards.ts)은 강변에 내린 뒤 따로 뜬다.
    this.morning(EAST_BANK_ARRIVAL, 'east-bank', { title: '동쪽 강변', sub: '조안이 동료로 합류했다', boat: 'east-bank' });
  }

  /**
   * 쉬기 연출: 집 침대에 앉기, 쉼터 모닥불, 여관 잠(종소리에 깨면 interrupted).
   * 체력은 연출 동안 차오르고, 이야기의 밤(interrupted)에는 쉰 자리를 저장하지 않는다.
   */
  rest(id: RestPointId, options: { overnight?: boolean; interrupted?: boolean; armorStage?: number }, finish: () => void): void {
    const host = this.host;
    if (host.traveling) return;
    const hero = host.hero;
    const hp = hero.hp, internal = host.internalDamage;
    host.applyRest(id, !options.interrupted);
    host.hideControls();
    host.holdHero();
    host.setTraveling(true);
    const point = REST_POINTS[id];
    const seated = !!this.campfireStage;
    if (point.kind === 'sleep') this.closeCampfire();
    const flip = this.campfireStage?.handoff();
    const pose = point.kind === 'seat' ? { kind: 'seat' as const, at: { x: HOME_BED_SPOT.x, y: HOME_BED_SPOT.y - 12 }, seated, flip }
      : point.kind === 'camp' ? { kind: 'camp' as const, at: point.at, overnight: options.overnight, seated, flip }
      : { kind: 'sleep' as const, map: point.map, interrupted: options.interrupted };
    if (pose.kind !== 'sleep') hero.setVisible(false);
    this.restStage = new RestStage(host.scene, pose, {
      armorStage: options.armorStage,
      sound: cue => host.restSound(cue),
      recover: progress => host.showRecovery(Math.round(hp + (hero.hp - hp) * progress), Math.round(internal * (1 - progress))),
      finish: () => {
        this.restStage = undefined;
        this.closeCampfire();
        hero.setVisible(true);
        host.setTraveling(false);
        host.resume();
        host.drawHud();
        finish();
      },
    });
  }

  /** 쓰러진 뒤 쉼터에서 깨어난다: 어둠 속 빛 한 점 연출 뒤, 꿈 혼잣말과 그 자리 사람의 물음. */
  awaken(): void {
    const host = this.host;
    host.setTraveling(true);
    host.hideControls();
    this.awakenStage = new AwakenStage(host.scene, () => {
      this.awakenStage = undefined;
      host.setTraveling(false);
      host.clearInputs();
      const lines = host.wakeLines();
      if (lines.length > 0) host.say(lines, () => host.resume());
      else host.resume();
    });
  }
}
