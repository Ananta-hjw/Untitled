// 8장 북쪽 유적 안쪽 성소의 연출 (이야기는 story/chapterEight.ts). 방마다의 퍼즐 화면을 모아 돌리고,
// 문·등불·노기사·파수꾼의 모습과 뒤따라온 베르넬을 이야기 단계에 맞춘다.
import type Phaser from 'phaser';
import { MonsterSprite, preloadMonsters } from '../../combat/MonsterSprite';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import {
  EYE_STONE_SPOT, LANTERN_STONE_SPOT, LAST_LANTERN_SPOT, ORWEN_SLEEPS_LINE, ORWEN_WAKES_LINE, WELL_STONE_LINES, carryingLastLantern, chapterEightMoves, cupFilled,
  fireRoomActive, fireRoomSolved, lastLanternPlaced, orwenMet, sleepingSanctumStep, socketDoorActive, socketDoorOpen, socketSpotId, thousandYearsStep, wardenKneels,
  weightRoomActive, weightRoomSolved,
} from '../../story/chapterEight';
import { movedNpc } from '../../story/chapterSixParts';
import { DOOR_SOCKETS, FourSockets, RUNE_STONES, socketLines, type RuneStone } from '../../story/fourSockets';
import type { QuestState } from '../../story/quests';
import type { Interactable } from '../interactables';
import {
  DEEP_DOOR, EMPTY_LANTERN_PLACE, EYE_NICHE, LANTERN_FIELDS, LANTERN_NICHE, MURAL, NORTH_SANCTUM, ORWEN_SEAT, SANCTUM_CENTER, SANCTUM_HORIZONTAL, SANCTUM_VERTICAL,
  SOCKETS, SOCKET_DOOR, SOCKET_DOOR_FOOTPRINT, STAIR_MARKS, WARDEN_KNEEL,
} from '../northSanctum';
import type { Point } from '../maps';
import { NPCS } from '../npcs';
import type { Obstacle } from '../obstacles';
import { FireRoomView, preloadFireRoomArt, type FireRoomTask } from './fireRoomView';
import type { SanctumPainter } from '../sanctumPainter';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { drawOnce } from '../chapterOneArt';
import { buildRuinsWalls, preloadRuinsArt } from './ruinsArt';
import { SANCTUM_ART, SanctumFlame, preloadSanctumArt, runeKey, socketKey } from './sanctumArt';
import { WeightRoomView } from './weightRoomView';

const VERNEL = 'vernel';
const HALL_AISLE: Point = { x: SOCKET_DOOR.left + 100, y: 1700 };
/** 네 홈의 문으로 들어오고 나가는 길 */
const VERNEL_IN: readonly Point[] = [{ x: HALL_AISLE.x, y: 1860 }, HALL_AISLE];
const VERNEL_OUT: Point[] = [HALL_AISLE, { x: HALL_AISLE.x, y: 1860 }, { x: HALL_AISLE.x, y: 2500 }];
const VERNEL_PACE = 1.8;
/** 마지막 돌이 부서지고 새김돌을 줍기까지 */
const WELL_STONE_DELAY_MS = 900;
const WARDEN_WALK_SPEED = 190;
export const WARDEN_ASLEEP_FOOTPRINT: Obstacle = { ...SANCTUM_CENTER, rx: 92, ry: 36 };
const WARDEN_KNEEL_FOOTPRINT: Obstacle = { x: WARDEN_KNEEL.x, y: WARDEN_KNEEL.y - 6, rx: 92, ry: 34 };

/** 안쪽 성소의 연출. 파수꾼과의 싸움(scenes/game/encounters/PillarWarden.ts)은 싸움 앞뒤의 모습을 맡기려고 이것을 받는다. */
export interface SanctumStage extends MapStage, SanctumPainter {}

/** 무릎 꿇은 파수꾼이 노기사 쪽을 본다. */
function kneelingWarden(scene: Phaser.Scene): MonsterSprite {
  const sprite = scene.add.existing(new MonsterSprite(scene, 'pillar-warden'));
  sprite.snapFacing(-1, 0.6);
  sprite.showPose('warden-kneel', 0);
  return sprite.setPosition(WARDEN_KNEEL.x, WARDEN_KNEEL.y).setDepth(WARDEN_KNEEL.y);
}

/** 싸움을 마친 파수꾼이 노기사 곁으로 걸어간다 */
class RetiringWarden {
  private readonly sprite: MonsterSprite;

  constructor(scene: Phaser.Scene, private readonly at: Point) {
    this.sprite = scene.add.existing(new MonsterSprite(scene, 'pillar-warden'));
    this.sprite.play('pillar-warden-walk');
    this.place();
  }

  /** 다 걸어가 무릎을 꿇을 차례면 true */
  update(ms: number): boolean {
    const dx = WARDEN_KNEEL.x - this.at.x, dy = WARDEN_KNEEL.y - this.at.y, left = Math.hypot(dx, dy), step = WARDEN_WALK_SPEED * ms / 1000;
    if (left <= step) return true;
    this.at.x += dx / left * step;
    this.at.y += dy / left * step;
    this.sprite.setMovement(dx, dy);
    this.sprite.advance(ms);
    this.place();
    return false;
  }

  destroy(): void { this.sprite.destroy(); }

  private place(): void { this.sprite.setPosition(this.at.x, this.at.y).setDepth(this.at.y); }
}

/** 두고 간 등불들: 112개의 정적 등불을 구역당 한 장으로 구워(드로우 콜 112→2) 파수꾼 전투 부하를 줄인다. */
function placeOldLanterns(scene: Phaser.Scene): Phaser.GameObjects.Image[] {
  const source = scene.textures.exists(SANCTUM_ART.lantern)
    ? scene.textures.get(SANCTUM_ART.lantern).getSourceImage() as CanvasImageSource | undefined
    : undefined;
  const images: Phaser.GameObjects.Image[] = [];
  LANTERN_FIELDS.forEach(({ left, right, top, bottom }, field) => {
    const columns = 8, rows = 7, dx = (right - left - 40) / (columns - 1), dy = (bottom - top - 46) / (rows - 1);
    const pad = 42, w = Math.ceil(right - left + pad * 2), h = Math.ceil(bottom - top + pad * 2);
    const key = `sanctum-old-lanterns-${field}`;
    if (source) {
      drawOnce(scene, key, w, h, pen => {
        for (let row = 0; row < rows; row++) {
          const from = row === 0 && field === 1 ? 4 : 0, to = row === 0 && field === 0 ? columns - 3 : columns;
          pen.globalAlpha = row < 2 ? 0.9 : row < 5 ? 0.78 : 0.66;
          for (let column = from; column < to; column++) {
            const wobble = ((row * 7 + column * 13 + field * 5) % 9) - 4, hurried = (row * 5 + column * 3 + field) % 11 === 0;
            const x = pad + 20 + column * dx + wobble * 1.6, y = pad + 42 + row * dy + (wobble % 3) * 3;
            pen.save();
            pen.translate(x, y);
            pen.rotate((hurried ? 78 : wobble) * Math.PI / 180);
            pen.drawImage(source, -16.5, -49, 33, 49);
            pen.restore();
          }
        }
      });
      images.push(scene.add.image(left - pad, top - pad, key).setOrigin(0, 0).setDepth(bottom).setName(key));
      return;
    }
    for (let row = 0; row < rows; row++) {
      const from = row === 0 && field === 1 ? 4 : 0, to = row === 0 && field === 0 ? columns - 3 : columns;
      for (let column = from; column < to; column++) {
        const wobble = ((row * 7 + column * 13 + field * 5) % 9) - 4, hurried = (row * 5 + column * 3 + field) % 11 === 0;
        const x = left + 20 + column * dx + wobble * 1.6, y = top + 42 + row * dy + (wobble % 3) * 3;
        images.push(scene.add.image(x, y, SANCTUM_ART.lantern).setOrigin(0.5, 1).setDisplaySize(33, 49).setDepth(y)
          .setTint(row < 2 ? 0xb39a80 : row < 5 ? 0x8f7763 : 0x6f6058).setAngle(hurried ? 78 : wobble));
      }
    }
  });
  return images;
}

export const NORTH_SANCTUM_STAGE: StageDefinition<SanctumStage> = {
  id: 'north-sanctum',
  preload(scene) {
    preloadRuinsArt(scene);
    preloadSanctumArt(scene);
    preloadFireRoomArt(scene);
    preloadNpcs(scene, NPCS.filter(n => n.id === VERNEL));
    preloadMonsters(scene, [{ key: 'moss-statue' }, { key: 'ward-beetle' }, { key: 'pillar-warden' }]);
  },
  create(ctx) {
    const { scene } = ctx;
    const parts: Phaser.GameObjects.GameObject[] = [...buildRuinsWalls(scene, SANCTUM_HORIZONTAL, SANCTUM_VERTICAL, SANCTUM_ART), ...placeOldLanterns(scene)];
    const stand = (key: string, at: Point, depth = at.y): Phaser.GameObjects.Image => {
      const image = scene.add.image(at.x, at.y, key).setOrigin(0.5, 1).setDepth(depth);
      parts.push(image);
      return image;
    };
    stand(SANCTUM_ART.marks, { x: STAIR_MARKS.x, y: STAIR_MARKS.y - 26 }, STAIR_MARKS.y + 1);
    stand(SANCTUM_ART.mural, { x: MURAL.x, y: MURAL.y - 2 }, MURAL.y + 1);
    const socketDoor = stand(SANCTUM_ART.doorClosed, { x: (SOCKET_DOOR.left + SOCKET_DOOR.right) / 2, y: SOCKET_DOOR.y + 22 }, SOCKET_DOOR.y + 24);
    SOCKETS.forEach((at, i) => stand(socketKey(i), { x: at.x, y: at.y - 14 }, at.y + 3));
    const fitted = DOOR_SOCKETS.map((socket, i) => {
      if (!socket.answer) return undefined;
      const at = SOCKETS[i]!;
      return stand(runeKey(socket.answer), { x: at.x, y: at.y - 21 }, at.y + 4).setDisplaySize(26, 22).setVisible(false);
    });
    const nicheStones = ([['eye', EYE_NICHE], ['lantern', LANTERN_NICHE]] as const).map(([stone, { stone: at }]) => stand(runeKey(stone), at));
    stand(SANCTUM_ART.blankDoor, DEEP_DOOR, DEEP_DOOR.y + 1);
    const orwen = stand(SANCTUM_ART.orwenAsleep, ORWEN_SEAT).setDisplaySize(115, 150);
    const cup = stand(SANCTUM_ART.cup, { x: ORWEN_SEAT.x + 74, y: ORWEN_SEAT.y + 10 });
    const core = stand(SANCTUM_ART.core, { x: WARDEN_KNEEL.x - 45, y: WARDEN_KNEEL.y + 30 }).setVisible(false);
    const asleep = scene.add.existing(new MonsterSprite(scene, 'pillar-warden'));
    asleep.setPosition(SANCTUM_CENTER.x, SANCTUM_CENTER.y).setDepth(SANCTUM_CENTER.y);
    asleep.showPose('warden-dormant', 0);
    parts.push(asleep);
    const kneeling = kneelingWarden(scene);
    parts.push(kneeling);
    const ownLantern = stand(SANCTUM_ART.lantern, EMPTY_LANTERN_PLACE).setDisplaySize(36, 54);
    const ownFlame = new SanctumFlame(scene, 0.17, 0, 1.7).place(EMPTY_LANTERN_PLACE.x, EMPTY_LANTERN_PLACE.y - 14, EMPTY_LANTERN_PLACE.y + 1);

    const first = ctx.quests;
    const fireTask: FireRoomTask = !fireRoomSolved(first) ? 'solve' : carryingLastLantern(first) ? 'lantern' : 'rest';
    let ready = false;
    const placeObstacles = () => {
      if (!ready) return;
      const { quests } = ctx;
      ctx.setObstacles([
        ...weight.obstacles, ...fire.obstacles,
        ...(socketDoorOpen(quests) ? [] : [SOCKET_DOOR_FOOTPRINT]),
        ...(asleep.visible ? [WARDEN_ASLEEP_FOOTPRINT] : []),
        ...(kneeling.visible ? [WARDEN_KNEEL_FOOTPRINT] : []),
      ]);
    };
    const weight: WeightRoomView = new WeightRoomView(ctx, weightRoomSolved(first), placeObstacles);
    const fire: FireRoomView = new FireRoomView(ctx, fireTask, placeObstacles);
    const sockets = new FourSockets();
    ready = true;

    let step = sleepingSanctumStep(first), placed = false, wellStoneIn: number | undefined, last = ctx.now, retiring: RetiringWarden | undefined, wardenFighting = false;
    return {
      wardenAsleep(visible) {
        wardenFighting = !visible;
        asleep.setVisible(visible);
        ownFlame.setActive(visible);
        placeObstacles();
      },
      wardenRetires(from) {
        retiring?.destroy();
        retiring = new RetiringWarden(scene, { ...from });
        kneeling.setAlpha(0);
      },
      sync(quests) {
        const before = step;
        step = sleepingSanctumStep(quests);
        if (before === 4 && step === 5) wellStoneIn = WELL_STONE_DELAY_MS;
        const opened = socketDoorOpen(quests);
        socketDoor.setTexture(opened ? SANCTUM_ART.doorOpen : SANCTUM_ART.doorClosed);
        fitted.forEach((stone, i) => stone?.setVisible(opened || sockets.placed[i] !== undefined));
        nicheStones[0]!.setVisible((step ?? 0) <= 2);
        nicheStones[1]!.setVisible((step ?? 0) <= 3);
        asleep.setVisible(!wardenFighting && (thousandYearsStep(quests) ?? 0) <= 1);
        kneeling.setVisible(wardenKneels(quests));
        cup.setVisible(orwenMet(quests)).setTexture(cupFilled(quests) ? SANCTUM_ART.cupFilled : SANCTUM_ART.cup);
        if (thousandYearsStep(quests) !== 2) core.setVisible(false);
        if (orwenMet(quests)) orwen.setTexture(SANCTUM_ART.orwenSettled);
        ownLantern.setVisible(lastLanternPlaced(quests));
        ownFlame.lit = lastLanternPlaced(quests);
        if (lastLanternPlaced(quests) && fire.carrying) fire.finish();
        placeObstacles();
        // 처음 부를 때는 맵이 베르넬을 이미 제자리에 세워 둔 뒤다.
        if (placed && !ctx.previewing) moveVernel(ctx, quests);
        placed = true;
      },
      update(now) {
        const ms = Math.max(0, now - last);
        last = now;
        if (!wardenFighting) {
          weight.update(ms);
          fire.update(ms);
          ownFlame.update(ms);
        }
        if (retiring?.update(ms)) {
          retiring.destroy();
          retiring = undefined;
          kneeling.setAlpha(1);
        }
        if (wellStoneIn === undefined) return;
        wellStoneIn -= ms;
        if (wellStoneIn > 0) return;
        wellStoneIn = undefined;
        ctx.speak(WELL_STONE_LINES);
      },
      get liveSpots() {
        const { quests } = ctx, spots: Interactable[] = [...weight.liveSpots, ...fire.liveSpots];
        if (weightRoomActive(quests) && weight.room.solved) spots.push(EYE_STONE_SPOT);
        if (fireRoomActive(quests) && fire.room.solved) spots.push(LANTERN_STONE_SPOT);
        if (carryingLastLantern(quests) && fire.carrying) spots.push(LAST_LANTERN_SPOT);
        return spots;
      },
      use(spotId) {
        if (!weight.use(spotId)) fire.use(spotId);
      },
      choice(spotId): StageChoice | undefined {
        const index = DOOR_SOCKETS.findIndex((_, i) => socketSpotId(i) === spotId);
        if (index < 0 || !socketDoorActive(ctx.quests) || sockets.placed[index]) return undefined;
        const socket = DOOR_SOCKETS[index]!;
        const put = (stone: RuneStone) => () => {
          const result = sockets.place(index, stone);
          fitted[index]?.setVisible(result === 'fits');
          return { lines: socketLines(index, result, sockets) };
        };
        return {
          title: socket.name, hint: `${socket.look} 그림 아래에 홈이 파여 있습니다.`,
          options: [
            ...sockets.hand.map(id => ({ label: RUNE_STONES.find(s => s.id === id)!.label, choose: put(id) })),
            { label: '손바닥을 댄다', choose: () => {
              const result = sockets.touch(index);
              return { lines: socketLines(index, result, sockets), records: result === 'opens' ? 'four-sockets' as const : undefined };
            } },
          ],
        };
      },
      inspectionLine(spot, line) {
        if (spot === 'kneeling-warden') core.setVisible(line === 2);
        if (spot !== 'old-knight') return;
        const pose = line >= ORWEN_SLEEPS_LINE ? SANCTUM_ART.orwenSettled
          : line >= ORWEN_WAKES_LINE ? SANCTUM_ART.orwenAwake : SANCTUM_ART.orwenAsleep;
        orwen.setTexture(pose).setDisplaySize(115, 150);
      },
      spots: quests => orwenMet(quests) ? [{
        id: 'orwen-asleep', x: ORWEN_SEAT.x - 20, y: ORWEN_SEAT.y + 55, radius: 120, markerHeight: 190,
        inspect: { label: '오르웬', text: '깊이 잠들어 있다. 숨소리가 돌 긁는 소리처럼 낮다' },
      }] : [],
      hint: quests => carryingLastLantern(quests) ? '안쪽 성소 · 불의 방 화로에서 리네아의 등불에 불을 옮기자' : undefined,
      destroy() {
        for (const part of parts) part.destroy();
        weight.destroy();
        fire.destroy();
        ownFlame.destroy();
        retiring?.destroy();
      },
    };
  },
};

/** 등불의 방으로 들어오거나, 이야기를 마치고 먼저 나가는 베르넬 */
function moveVernel(ctx: StageContext, quests: QuestState): void {
  const npc = ctx.npcById(VERNEL), move = chapterEightMoves(quests).find(m => m.map === NORTH_SANCTUM);
  if (!npc && move) {
    const arrived = ctx.addNpc(movedNpc(move));
    arrived.placeAt(VERNEL_IN[0]!.x, VERNEL_IN[0]!.y);
    arrived.walkTo([...VERNEL_IN.slice(1), move.at], VERNEL_PACE);
  } else if (npc && !move && !ctx.isLeaving(npc)) ctx.sendNpcAway(npc, VERNEL_OUT, VERNEL_PACE);
}
