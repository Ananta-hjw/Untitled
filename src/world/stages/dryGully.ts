// 16장 메인 3 「막힘」의 마른 물골 (docs/story-part4.md 제16장): 검은 떼 따라 걷기, 작은 신발 자국, 비탈의 바위 턱, 끊긴 계단.
// 따라 걷기의 길과 그늘은 story/gullyFollow.ts, 숨어들기는 world/stealth.ts, 싸움은 scenes/game/encounters/RollingSlope.ts.
import type Phaser from 'phaser';
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadNpcs, type Npc } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { FOLLOW_TEXT, irisInShade } from '../../story/chapterSixteen';
import { followActive, gullyStep, slopeActive } from '../../story/chapterSixteenSteps';
import { FOLLOW, aheadOnPath, followPathFrom, retryPoint, shelterAt } from '../../story/gullyFollow';
import type { QuestState } from '../../story/quests';
import { preloadStealthArt } from '../bronzeArt';
import { CLIMB_FROM, CLIMB_TO, FOOTPRINT_AT, GULLY_ENTRY, LEDGES, SHELTERS, STAIRS_AT, ledgeObstacle } from '../dryGully';
import type { Interactable } from '../interactables';
import { mapObstacles, type Point } from '../maps';
import { SNEAKER, Sneaker } from '../stealth';
import { StealthMonster } from '../stealthMonster';
import { StealthStage } from '../StealthStage';
import { WallClimbers, preloadWallClimb } from '../wallClimbers';
import { RockLedge, loadSparrowArt, placeSparrowArt } from './chapterSixteenArt';
import type { MapStage, StageDefinition, StealthWatch } from './MapStage';
import { preloadGorgeCliffs } from './pilgrimGorge';

const TRACKER = 'corrosion-tracker' as const;
const NO_SPOTS: readonly Interactable[] = [];
/** 이리스가 그늘에서 시온과 겹치지 않게 비껴 서는 만큼 */
const IRIS_ASIDE: Point = { x: 44, y: -14 };
const IRIS_RUN = 2.1;

export interface DryGullyStage extends MapStage {
  readonly follow?: HerdFollow;
}

export const DRY_GULLY_STAGE: StageDefinition<DryGullyStage> = {
  id: 'dry-gully',
  preload(scene, quests) {
    preloadGorgeCliffs(scene);
    loadSparrowArt(scene, 'brokenStairs', 'coverShadow', 'footprints', 'footprintDetail', 'ledge');
    if (!followActive(quests)) return;
    preloadStealthArt(scene);
    preloadWallClimb(scene);
    preloadMonsters(scene, [{ key: TRACKER }]);
    preloadNpcs(scene, [irisInShade(GULLY_ENTRY)]);
  },
  create: ctx => new DryGully(ctx),
};

class DryGully implements DryGullyStage {
  readonly follow?: HerdFollow;
  private readonly footprint: Phaser.GameObjects.Image;
  private readonly scenery: readonly Phaser.GameObjects.Image[];
  private readonly ledges: readonly { readonly art: RockLedge; readonly spot: Interactable }[];
  private spotsCache: readonly Interactable[] = NO_SPOTS;

  constructor(private readonly ctx: StageContext) {
    const { scene, quests } = ctx;
    this.footprint = placeSparrowArt(scene, 'footprints', { x: FOOTPRINT_AT.x, y: FOOTPRINT_AT.y + 72 }, 190, -94, 'small-footprint');
    this.scenery = [
      placeSparrowArt(scene, 'brokenStairs', { x: STAIRS_AT.x + 60, y: STAIRS_AT.y + 12 }, 440, STAIRS_AT.y - 20, 'broken-stairs'),
      ...SHELTERS.map(({ shade }, i) => placeSparrowArt(scene, 'coverShadow', { x: shade.x, y: shade.y + 74 }, 230, -93, `shelter-shade-${i + 1}`)),
    ];
    this.ledges = LEDGES.map((at, i) => {
      const id = `gully-ledge-${i + 1}`;
      return { art: new RockLedge(scene, at, id), spot: { id, x: at.x, y: at.y + 6, radius: 95, markerHeight: 90, needs: 'shatter', act: { button: '살펴보기', marker: '▼ 금 간 바위 뿌리' } } };
    });
    if (followActive(quests)) this.follow = new HerdFollow(ctx);
    this.show(quests);
  }

  get stealth(): StealthWatch | undefined { return this.follow?.watch; }
  get liveSpots(): readonly Interactable[] { return this.spotsCache; }

  sync(quests: QuestState): void { this.show(quests); }

  exitBlock(_exit: unknown, quests: QuestState): string | undefined {
    return slopeActive(quests) ? '비탈 위에서 짐승들이 몰려온다. 끝까지 버티자.' : undefined;
  }

  update(now: number, dt: number): void { this.follow?.update(now, dt * 1000); }

  /** 파쇄 일격이 바위 뿌리를 깎아 턱을 세운다: 구르미가 부딪힌다 */
  use(spotId: string): void {
    const ledge = this.ledges.find(l => l.spot.id === spotId);
    if (!ledge || ledge.art.built) return;
    ledge.art.raise();
    this.ctx.setObstacles(this.ledges.flatMap((l, i) => l.art.built ? [ledgeObstacle(LEDGES[i]!)] : []));
    this.ctx.callout('바위 턱이 솟았다 · 굴러오는 놈이 부딪히게 하자');
    this.show(this.ctx.quests);
  }

  destroy(): void {
    this.follow?.destroy();
    for (const part of [this.footprint, ...this.scenery, ...this.ledges.map(l => l.art)]) part.destroy();
  }

  private show(quests: QuestState): void {
    this.footprint.setVisible((gullyStep(quests) ?? 0) >= 3);
    this.spotsCache = slopeActive(quests) ? this.ledges.filter(l => !l.art.built).map(l => l.spot) : NO_SPOTS;
  }
}

/** 검은 떼 따라 걷기: 맨 뒤에 선 놈이 멈칫한 뒤 돌아본다. 들켜도 덤비지 않고, 마지막 그늘에서 다시 한다 */
class HerdFollow {
  tail = new Sneaker(followPathFrom(0), FOLLOW.sight);
  /** 마지막으로 든 그늘 (1부터) */
  shelter = 0;
  private path = [...followPathFrom(0), CLIMB_TO];
  private view: StealthStage | undefined;
  private body: StealthMonster;
  private readonly herd: readonly StealthMonster[];
  /** 벽을 오르는 놈들의 그림: 떼의 차례대로, 맨 끝이 꼬리 */
  private readonly climbers: WallClimbers;
  private readonly iris: Npc;
  private phase: 'meet' | 'follow' | 'climb' | 'over' = 'meet';
  /** 떼의 꼬리가 벽을 오른 거리 */
  private climbed = 0;

  constructor(private readonly ctx: StageContext) {
    const { scene } = ctx;
    this.herd = FOLLOW.herd.map(({ ahead, aside }) => new StealthMonster(scene, TRACKER, this.placeOf(ahead, aside).at));
    this.body = new StealthMonster(scene, TRACKER, this.tail);
    this.climbers = new WallClimbers(scene, this.herd.length + 1, CLIMB_FROM);
    const { x, y } = GULLY_ENTRY;
    this.iris = ctx.addNpc(irisInShade({ x: x + 90, y: y - 40 }));
    ctx.setTalkable(this.iris, false);
  }

  get watch(): StealthWatch | undefined {
    const { view } = this;
    return view && { view, lookAt: this.tail, caught: () => ({ lines: FOLLOW_TEXT.caught, retry: () => this.retry() }) };
  }

  update(now: number, ms: number): void {
    switch (this.phase) {
      case 'meet': return this.meet();
      case 'follow':
        if (!this.view || this.view.caught) return;
        this.march();
        this.noteShelter();
        if (this.tail.arrived) {
          this.phase = 'climb';
          this.stopWatching();
        }
        return;
      case 'climb': return this.climb(now, ms);
    }
  }

  destroy(): void {
    if (this.view) this.view.destroy();
    else this.body.destroy();
    for (const beast of this.herd) beast.destroy();
    this.climbers.destroy();
  }

  /** 떼가 보이도록 화면을 위로 올려 두고 귓속말을 나눈 뒤 시작한다 */
  private meet(): void {
    const { ctx } = this, { followOffset } = ctx.scene.cameras.main, back = { x: followOffset.x, y: followOffset.y };
    this.phase = 'follow';
    this.march();
    followOffset.set(-(this.tail.x - ctx.hero.x) * 0.6, back.y + (ctx.hero.y - this.tail.y) * 0.7);
    ctx.speak(FOLLOW_TEXT.opening, () => {
      followOffset.set(back.x, back.y);
      this.startWatching();
      this.sendIris();
    });
  }

  private startWatching(): void {
    this.view = new StealthStage(this.ctx.scene, [{ post: this.tail, body: this.body }], mapObstacles(this.ctx.map));
  }

  private stopWatching(): void {
    // 화면이 걷히면 몸도 함께 사라지므로, 벽을 오를 몸을 다시 세운다.
    this.view?.destroy();
    this.view = undefined;
    this.body = new StealthMonster(this.ctx.scene, TRACKER, this.tail);
  }

  private retry(): void {
    this.stopWatching();
    this.tail = new Sneaker(followPathFrom(this.shelter), FOLLOW.sight);
    this.path = [...followPathFrom(this.shelter), CLIMB_TO];
    this.body.strideTo(this.tail.x, this.tail.y);
    this.march(true);
    this.ctx.placeHero(retryPoint(this.shelter));
    this.ctx.scene.cameras.main.fadeIn(350);
    this.startWatching();
  }

  /** 앞서 가는 놈들은 꼬리보다 정해진 만큼 앞에 선다 */
  private march(force = false): void {
    this.herd.forEach((beast, i) => {
      const { ahead, aside } = FOLLOW.herd[i]!, { at, share } = this.placeOf(ahead, aside);
      if (force || this.tail.walking || this.phase !== 'follow') beast.strideTo(at.x, at.y);
      beast.setAlpha(this.climbers.show(i, at, share) ? 0 : 1);
    });
  }

  /** 꼬리보다 ahead만큼 앞선 자리. share는 벽을 오르며 어둠에 묻힌 정도 (0~1) */
  private placeOf(ahead: number, aside: number): { readonly at: Point; readonly share: number } {
    const { at, dir } = aheadOnPath(this.path, this.tail, this.tail.toward, ahead);
    const up = Math.max(0, Math.min(1, (CLIMB_FROM.y - at.y) / (CLIMB_FROM.y - CLIMB_TO.y)));
    const spread = 1 - up * 0.7;
    return { at: { x: at.x - dir.y * aside * spread, y: at.y + dir.x * aside * spread }, share: up * up };
  }

  private noteShelter(): void {
    const reached = shelterAt(this.ctx.hero);
    if (reached <= this.shelter) return;
    this.shelter = reached;
    const line = reached === 1 ? 0 : reached === 2 ? 1 : reached === SHELTERS.length ? 2 : undefined;
    if (line !== undefined) this.ctx.callout(FOLLOW_TEXT.shade[line]!);
    this.sendIris();
  }

  /** 이리스는 늘 다음 그늘에 먼저 가서 자리를 알려 준다 */
  private sendIris(): void {
    const next = SHELTERS[Math.min(this.shelter, SHELTERS.length - 1)]!.shade;
    this.iris.walkTo([{ x: next.x + IRIS_ASIDE.x, y: next.y + IRIS_ASIDE.y }], IRIS_RUN);
  }

  private climb(now: number, ms: number): void {
    const wall = { x: CLIMB_TO.x - CLIMB_FROM.x, y: CLIMB_TO.y - CLIMB_FROM.y }, length = Math.hypot(wall.x, wall.y);
    this.climbed = Math.min(length, this.climbed + SNEAKER.speed * ms / 1000);
    const rise = (i: number, beast: StealthMonster, gone: number, aside: number) => {
      const t = Math.min(1, gone / length);
      const at = { x: CLIMB_FROM.x + wall.x * t - wall.y / length * aside * (1 - t * 0.7), y: CLIMB_FROM.y + wall.y * t + wall.x / length * aside * (1 - t * 0.7) };
      beast.strideTo(at.x, at.y);
      beast.setAlpha(this.climbers.show(i, at, t * t) ? 0 : 1);
    };
    this.herd.forEach((beast, i) => rise(i, beast, this.climbed + FOLLOW.herd[i]!.ahead, FOLLOW.herd[i]!.aside));
    rise(this.herd.length, this.body, this.climbed, 0);
    this.climbers.dust(now, this.climbed < length);
    if (this.climbed < length) return;
    this.phase = 'over';
    this.ctx.speak(FOLLOW_TEXT.done, () => this.ctx.inspected('herd-follow'));
  }
}
