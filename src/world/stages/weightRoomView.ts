// 8장 무게의 방 화면 (규칙은 story/weightRoom.ts): 미는 돌 상자, 발판 둘, 등 뒤로 따라오는 석상, 바라보는 부채꼴.
import type Phaser from 'phaser';
import { MonsterSprite } from '../../combat/MonsterSprite';
import type { StageContext } from '../../scenes/game/GameContext';
import { hero, scene as narrate } from '../../story/chapterSixParts';
import type { DialogueLine } from '../../story/dialogues';
import { WEIGHT_ROOM, WeightRoom, type PushResult } from '../../story/weightRoom';
import type { Interactable } from '../interactables';
import { EYE_NICHE, SANCTUM_ROOMS, insideRoom, nicheGate } from '../northSanctum';
import type { Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { RUINS_ART } from './ruinsArt';
import { DEEP_STONE_TINT, SANCTUM_ART } from './sanctumArt';
import { actSpot, type SanctumRoomView } from './sanctumRoom';

const W = WEIGHT_ROOM;
const STATUE = 'moss-statue';
const GROUND_DEPTH = -44;
/** 상자가 한 칸 미끄러지는 시간 */
const SLIDE_MS = 190;
const LEVER = actSpot('weight-lever', W.resetLever.x - 60, W.resetLever.y + 40, '되돌리기', '돌 손잡이', 90, 110);

const PUSH_NOTES: Partial<Record<PushResult, string>> = { stuck: '상자가 걸려서 더 밀리지 않는다', fixed: '발판에 단단히 물렸다' };
const BOX_SEATED: readonly DialogueLine[] = [
  narrate('무게의 방', '발판이 반쯤 가라앉다가 멈춘다. 구석의 석상이 천천히 고개를 든다.'),
  hero('(상자는 하나뿐인데. …잠깐. 무거운 게 하나 더 있잖아.)'),
];
const STATUE_SEATED: readonly DialogueLine[] = [
  narrate('무게의 방', '석상이 발판 위에 멈추자, 딸깍 소리가 나고 석상이 눈을 감는다. 쇠창살이 올라간다.'),
  hero('(여기가 네 자리였구나.)'),
];
const HINTS = { box: '(기둥을 피해서 밀어야 해. 끼면 저 손잡이로 되돌리면 되겠지.)', statue: '(등을 돌리면 따라오고, 바라보면 멈춰. 발판 너머에 서 있다가, 밟는 순간 돌아보면….)' } as const;

export class WeightRoomView implements SanctumRoomView {
  readonly room = new WeightRoom();
  private readonly parts: Phaser.GameObjects.GameObject[] = [];
  private readonly box: Phaser.GameObjects.Image;
  private readonly plates: readonly Phaser.GameObjects.Image[];
  private readonly gate: Phaser.GameObjects.Image;
  private readonly statue: MonsterSprite;
  private readonly gaze: Phaser.GameObjects.Graphics;
  private blocked: Obstacle[] = [];
  private slide = 0;
  private slideFrom: Point = { ...W.box };
  private spots: Interactable[] = [];
  private statueAnim = '';

  /** solved: 이미 푼 방으로 들어왔다 */
  constructor(private readonly ctx: StageContext, private solved: boolean, private readonly moved: () => void) {
    const { scene } = ctx;
    const put = (key: string, x: number, y: number, depth = y) => {
      const image = scene.add.image(x, y, key).setDepth(depth);
      this.parts.push(image);
      return image;
    };
    this.plates = [W.boxPlate, W.statuePlate].map(at => put(SANCTUM_ART.plateUp, at.x, at.y, GROUND_DEPTH));
    for (const at of W.pillars) put(SANCTUM_ART.pillar, at.x, at.y + 18, at.y).setOrigin(0.5, 1).setScale(0.8);
    put(SANCTUM_ART.lever, W.resetLever.x, W.resetLever.y).setOrigin(0.5, 1);
    this.box = put(SANCTUM_ART.box, W.box.x, W.box.y).setOrigin(0.5, 0.74);
    this.gate = put(RUINS_ART.gate, (EYE_NICHE.left + EYE_NICHE.right) / 2, EYE_NICHE.gateY + 22).setOrigin(0.5, 1).setDisplaySize(262, 190).setTint(DEEP_STONE_TINT);
    this.gaze = scene.add.graphics().setDepth(GROUND_DEPTH + 1);
    this.statue = scene.add.existing(new MonsterSprite(scene, STATUE));
    this.statue.snapFacing(0, 1);
    this.parts.push(this.gaze, this.statue);
    if (solved) {
      Object.assign(this.room.box, W.boxPlate);
      Object.assign(this.room.statue, W.statuePlate);
      this.room.seated = true;
    }
    this.refresh();
  }

  get obstacles(): readonly Obstacle[] { return this.blocked; }
  get liveSpots(): readonly Interactable[] { return this.spots; }

  use(spotId: string): boolean {
    if (spotId === LEVER.id) {
      if (this.room.reset()) {
        this.ctx.callout('돌이 굴러가는 소리. 방이 처음으로 돌아갔다');
        this.slide = 0;
        this.refresh();
      }
      return true;
    }
    if (spotId !== 'sanctum-box') return false;
    this.slideFrom = { ...this.room.box };
    const result = this.room.push(this.ctx.hero);
    const note = PUSH_NOTES[result];
    if (note) this.ctx.callout(note);
    else this.slide = SLIDE_MS;
    if (result === 'seated') this.ctx.speak(BOX_SEATED);
    this.refresh();
    return true;
  }

  update(stepMs: number): void {
    const { room, ctx } = this;
    if (this.slide > 0) {
      this.slide = Math.max(0, this.slide - stepMs);
      this.placeBox();
    }
    if (this.solved) return;
    const inside = insideRoom(SANCTUM_ROOMS.weight, ctx.hero);
    this.gaze.clear();
    const event = room.step(stepMs, inside ? ctx.hero : undefined, ctx.heroLook);
    if (room.awake && inside) this.drawGaze();
    this.statue.anims.timeScale = 1;
    const anim = room.walking ? `${STATUE}-walk` : `${STATUE}-idle`;
    if (this.statueAnim !== anim) {
      this.statueAnim = anim;
      this.statue.play(anim);
    }
    this.statue.advance(room.walking ? stepMs : 0);
    this.placeStatue();
    if (event === 'caught') {
      ctx.placeHero(W.entry);
      ctx.callout('돌손에 떠밀렸다. 다치지는 않았다');
    } else if (event === 'hint') ctx.callout(room.awake ? HINTS.statue : HINTS.box);
    else if (event === 'statue-seated') {
      this.solved = true;
      this.gaze.clear();
      ctx.speak(STATUE_SEATED);
      this.refresh();
    }
  }

  destroy(): void {
    for (const part of this.parts) part.destroy();
  }

  /** 상자·석상·쇠창살이 자리를 바꾼 뒤: 그림, 막는 넓이, 누를 자리를 다시 맞춘다. */
  private refresh(): void {
    const { room, solved } = this;
    this.placeBox();
    this.placeStatue();
    this.plates[0]!.setTexture(room.boxSeated ? SANCTUM_ART.plateDown : SANCTUM_ART.plateUp);
    this.plates[1]!.setTexture(room.seated ? SANCTUM_ART.plateDown : SANCTUM_ART.plateUp);
    this.gate.setTexture(solved ? RUINS_ART.gateUp : RUINS_ART.gate);
    room.awake || solved ? this.statue.clearTint() : this.statue.setTint(0x8c949b);
    if (solved) this.statue.setTint(0xb7c0a8);
    this.blocked = [...room.obstacles, ...(solved ? [] : [nicheGate(EYE_NICHE)])];
    this.spots = solved ? [] : [LEVER, ...(room.boxSeated ? [] : [actSpot('box', room.box.x, room.box.y, '밀기', '돌 상자', 118, 104)])];
    this.moved();
  }

  private placeBox(): void {
    const { box } = this.room, t = this.slide / SLIDE_MS;
    const x = box.x + (this.slideFrom.x - box.x) * t, y = box.y + (this.slideFrom.y - box.y) * t;
    this.box.setPosition(x, y).setDepth(y);
  }

  private placeStatue(): void {
    const { statue, statueLook, walking } = this.room;
    this.statue.setPosition(statue.x, statue.y).setDepth(statue.y);
    if (walking) this.statue.setMovement(statueLook.x, statueLook.y);
  }

  private drawGaze(): void {
    const { hero: at, heroLook } = this.ctx, { reach, halfAngle } = W.gaze, middle = Math.atan2(heroLook.y, heroLook.x);
    this.gaze.fillStyle(0xbfe3ff, 0.12).slice(at.x, at.y, reach, middle - halfAngle, middle + halfAngle).fillPath();
    this.gaze.lineStyle(2, 0xbfe3ff, 0.35).slice(at.x, at.y, reach, middle - halfAngle, middle + halfAngle).strokePath();
  }
}
