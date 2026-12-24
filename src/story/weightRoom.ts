import { insideObstacle, type Obstacle } from '../world/obstacles.ts';
import type { Point } from '../world/maps.ts';
import { SANCTUM_ROOMS, SIDE_DOORWAY } from '../world/northSanctum.ts';
import { PuzzleHint } from './puzzleHint.ts';

/**
 * 8장 「잠든 성역」의 무게의 방 (docs/story-part2.md 제8장). 발판 둘이 함께 눌려야 새김돌을 막은 쇠창살이 올라간다.
 *  - 첫 발판: 돌 상자를 한 칸씩 밀어 올린다. 돌기둥이 곧은 길을 막아 돌아가게 한다.
 *  - 둘째 발판: 상자가 하나뿐이라, 깨어난 석상 병사를 꾀어 올린다. 석상은 시온이 등을 돌리면 다가오고, 바라보면 멈춘다
 *    ("누가 지켜보고 있으면 쉬고, 아무도 없으면 네가 지켜라"). 발판 위에서 바라보고 있으면 제자리로 알고 다시 잠든다.
 * 붙잡혀도 다치지 않고 방 입구로 밀려난다. 상자가 끼면 입구의 손잡이로 방을 되돌린다.
 * 시간은 받은 걸음(ms)으로만 간다. Phaser를 쓰지 않는다(tools/north-sanctum.test.mjs). 그림은 world/stages/weightRoomView.ts.
 */
const ROOM = SANCTUM_ROOMS.weight;

export const WEIGHT_ROOM = {
  /** 상자를 한 번 밀 때 가는 거리 (바닥 원근이라 세로가 짧다) */
  cell: { x: 90, y: 60 },
  box: { x: 790, y: 2190 },
  boxSize: { rx: 40, ry: 24 },
  /** 상자가 갈 수 있는 넓이 */
  floor: { left: 240, right: 1010, top: 2100, bottom: 2440 },
  boxPlate: { x: 430, y: 2310 },
  statuePlate: { x: 900, y: 2420 },
  plateSize: { rx: 62, ry: 34 },
  pillars: [{ x: 610, y: 2190 }, { x: 520, y: 2250 }, { x: 790, y: 2310 }],
  pillarSize: { rx: 34, ry: 18 },
  statueHome: { x: 320, y: 2070 },
  statueSpeed: 165,
  /** 바라보는 부채꼴: 이 거리와 반각 안에 들면 석상이 멈춘다 */
  gaze: { reach: 560, halfAngle: Math.PI / 3 },
  /** 발판 위에서 이만큼 바라보고 있으면 잠든다 */
  seatMs: 700,
  catchDistance: 62,
  /** 붙잡힌 뒤 석상이 제자리에서 머뭇거리는 시간 */
  restMs: 1200,
  resetLever: { x: 1010, y: 1880 },
  entry: { x: 1040, y: (SIDE_DOORWAY.top + SIDE_DOORWAY.bottom) / 2 },
} as const;
const W = WEIGHT_ROOM;

/** 막힌 길을 돌아갈 때 고개를 돌려 보는 각과 그 끝 */
const DETOUR_STEP = Math.PI / 12;
const DETOUR_LIMIT = Math.PI * 0.75;

export type WeightEvent = 'caught' | 'statue-seated' | 'hint';
/** 한 칸 갔다, 발판에 올라앉았다, 막혔다, 이미 발판에 끼어 움직이지 않는다 */
export type PushResult = 'moved' | 'seated' | 'stuck' | 'fixed';

const onPlate = (plate: Point, p: Point): boolean => insideObstacle({ ...plate, ...W.plateSize }, p.x, p.y);
const pillarObstacle = (at: Point): Obstacle => ({ ...at, ...W.pillarSize });

/** `eye`에서 `look`(단위 방향)으로 바라볼 때 `at`이 보이는지 */
export function inGaze(eye: Point, look: Point, at: Point): boolean {
  const dx = at.x - eye.x, dy = at.y - eye.y, distance = Math.hypot(dx, dy);
  return distance <= W.gaze.reach && dx * look.x + dy * look.y >= distance * Math.cos(W.gaze.halfAngle);
}

export class WeightRoom {
  readonly box: Point = { ...W.box };
  readonly statue: Point = { ...W.statueHome };
  /** 석상이 향한 쪽 */
  readonly statueLook: Point = { x: 0, y: 1 };
  /** 이번 걸음에 석상이 걸었는지 */
  walking = false;
  seated = false;
  private watchedMs = 0;
  private restMs = 0;
  /** 막혔을 때 돌아가는 쪽 (1 또는 -1). 한번 정하면 그쪽으로 계속 돌아야 기둥 앞에서 갈팡질팡하지 않는다. */
  private detour = 1;
  private readonly hint = new PuzzleHint();

  /** 첫 발판이 눌렸다. 그때부터 석상이 깨어 있다. */
  get boxSeated(): boolean { return this.box.x === W.boxPlate.x && this.box.y === W.boxPlate.y; }
  get awake(): boolean { return this.boxSeated && !this.seated; }
  get solved(): boolean { return this.boxSeated && this.seated; }

  /** 사람을 막는 것들 */
  get obstacles(): Obstacle[] {
    return [...W.pillars.map(pillarObstacle), { ...this.box, ...W.boxSize }, ...(this.awake ? [] : [{ ...this.statue, rx: 34, ry: 16 }])];
  }

  /** 시온이 선 쪽의 반대로 상자를 한 칸 민다 */
  push(hero: Point): PushResult {
    if (this.boxSeated) return 'fixed';
    const dx = (this.box.x - hero.x) / W.cell.x, dy = (this.box.y - hero.y) / W.cell.y;
    const to = Math.abs(dx) >= Math.abs(dy)
      ? { x: this.box.x + Math.sign(dx || 1) * W.cell.x, y: this.box.y }
      : { x: this.box.x, y: this.box.y + Math.sign(dy) * W.cell.y };
    if (!boxFits(to)) return 'stuck';
    Object.assign(this.box, to);
    this.hint.progress();
    return this.boxSeated ? 'seated' : 'moved';
  }

  /** 입구의 손잡이: 상자와 석상을 처음 자리로 되돌린다. 이미 풀었으면 false */
  reset(): boolean {
    if (this.solved) return false;
    Object.assign(this.box, W.box);
    this.sendStatueHome();
    return true;
  }

  /** hero가 방 밖이면 undefined. look은 시온이 바라보는 쪽(단위 방향) */
  step(ms: number, hero: Point | undefined, look: Point): WeightEvent | undefined {
    this.walking = false;
    if (!hero || this.solved) return undefined;
    if (this.awake) {
      const event = this.lure(ms, hero, look);
      if (event) return event;
    }
    return this.hint.due(ms) ? 'hint' : undefined;
  }

  /** 깨어난 석상을 한 걸음 움직인다 */
  private lure(ms: number, hero: Point, look: Point): WeightEvent | undefined {
    const { statue } = this;
    if (inGaze(hero, look, statue)) {
      this.watchedMs = onPlate(W.statuePlate, statue) ? this.watchedMs + ms : 0;
      if (this.watchedMs < W.seatMs) return undefined;
      Object.assign(statue, W.statuePlate);
      this.seated = true;
      return 'statue-seated';
    }
    this.watchedMs = 0;
    if (this.restMs > 0) { this.restMs -= ms; return undefined; }
    this.approach(hero, W.statueSpeed * ms / 1000);
    if (Math.hypot(hero.x - statue.x, hero.y - statue.y) > W.catchDistance) return undefined;
    this.hint.miss();
    this.sendStatueHome();
    return 'caught';
  }

  /** 시온 쪽으로 걷는다. 기둥이나 상자에 막히면 한쪽으로 돌아가고, 그쪽도 막히면 반대로 돈다. */
  private approach(hero: Point, step: number): void {
    const { statue } = this, distance = Math.hypot(hero.x - statue.x, hero.y - statue.y), move = Math.min(step, distance);
    const toward = Math.atan2(hero.y - statue.y, hero.x - statue.x);
    for (const side of [this.detour, -this.detour]) {
      for (let turn = 0; turn <= DETOUR_LIMIT; turn += DETOUR_STEP) {
        const angle = toward + side * turn, look = { x: Math.cos(angle), y: Math.sin(angle) };
        const to = { x: statue.x + look.x * move, y: statue.y + look.y * move };
        if (!this.statueFits(to)) continue;
        if (turn > 0) this.detour = side;
        Object.assign(statue, to);
        Object.assign(this.statueLook, look);
        this.walking = true;
        return;
      }
    }
  }

  private statueFits({ x, y }: Point): boolean {
    if (x < ROOM.left + 80 || x > ROOM.right - 80 || y < 2010 || y > ROOM.bottom - 40) return false;
    return ![...W.pillars.map(pillarObstacle), { ...this.box, ...W.boxSize }].some(o => insideObstacle({ ...o, rx: o.rx + 24, ry: o.ry + 12 }, x, y));
  }

  private sendStatueHome(): void {
    Object.assign(this.statue, W.statueHome);
    this.restMs = W.restMs;
    this.watchedMs = 0;
  }
}

function boxFits({ x, y }: Point): boolean {
  const { left, right, top, bottom } = W.floor;
  return x >= left && x <= right && y >= top && y <= bottom && !W.pillars.some(p => Math.abs(p.x - x) < W.cell.x && Math.abs(p.y - y) < W.cell.y);
}
