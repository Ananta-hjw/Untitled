import type Phaser from 'phaser';
import footprintArt from '../../assets/chapter16/gully/footprints.webp?url';
import shadowArt from '../../assets/chapter16/gully/cover-shadow.webp?url';
import dustArt from '../../assets/chapter16/gully/wall-dust.webp?url';
import climbA from '../../assets/chapter16/gully/climb-1.webp?url';
import climbB from '../../assets/chapter16/gully/climb-2.webp?url';
import climbC from '../../assets/chapter16/gully/climb-3.webp?url';
import { MonsterSprite, preloadMonsters } from '../../combat/MonsterSprite';
import { GULLY_COVER, GULLY_STAIR } from '../dryGully';
import { chapterSixteenArtPreview, gullyStep } from '../../story/chapterSixteenSteps';
import { hero, say } from '../../story/chapterSixParts';
import type { StageContext } from '../../scenes/game/GameContext';
import type { Point } from '../maps';
import type { Interactable } from '../interactables';
import { loadStageImage } from './frostRidge';
import { loadSparrowArt } from './chapterSixteenArt';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';

const FOOT = 'chapter16-gully-footprints', SHADE = 'chapter16-gully-shadow', DUST = 'chapter16-gully-dust';
const CLIMB = ['chapter16-climb-a', 'chapter16-climb-b', 'chapter16-climb-c'] as const;
const FOOT_SPOT: Interactable = { id: 'story-gully-print', x: 552, y: 559, radius: 98, markerHeight: 42 };
const STAIR_SPOT: Interactable = { id: 'story-gully-stair', ...GULLY_STAIR, y: GULLY_STAIR.y + 50, radius: 96, markerHeight: 115 };
const TRAIL_SPOT: Interactable = { id: 'story-gully-tail', x: 497, y: 1320, radius: 125, markerHeight: 72 };
const HIDES: readonly Point[] = [
  { x: 405, y: 1204 }, { x: 562, y: 1125 }, { x: 366, y: 956 }, { x: 508, y: 870 }, { x: 440, y: 746 },
];
const ROAD: readonly Point[] = [
  { x: 492, y: 1120 }, { x: 455, y: 1017 }, { x: 462, y: 888 },
  { x: 490, y: 792 }, { x: 507, y: 665 }, { x: 527, y: 451 },
];
const WALL = { x: 518, y: 413 };
const WALK_MS = 1400;
const LOOK_MS = 4800;
const CLIMB_MS = 1000;
const near = (a: Point, b: Point, radius: number) => Math.hypot(a.x - b.x, a.y - b.y) <= radius;

export const SPARROW_GULLY_TRAIL: StageDefinition = {
  id: 'sparrow-gully-trail',
  preload(scene) {
    loadStageImage(scene, FOOT, footprintArt);
    loadStageImage(scene, SHADE, shadowArt);
    loadStageImage(scene, DUST, dustArt);
    [climbA, climbB, climbC].forEach((url, i) => loadStageImage(scene, CLIMB[i]!, url));
    loadSparrowArt(scene, 'footprint');
    preloadMonsters(scene, [{ key: 'corrosion-tracker' }]);
  },
  create: ctx => new GullyTrail(ctx),
};

class GullyTrail implements MapStage {
  private readonly print;
  private readonly shades: Phaser.GameObjects.Image[];
  private readonly dust;
  private readonly climber;
  private readonly beasts: MonsterSprite[];
  private started?: number;
  private leg = 0;
  private wallAt?: number;
  private previewDone = false;

  constructor(private readonly ctx: StageContext) {
    const { scene } = ctx;
    this.print = scene.add.image(FOOT_SPOT.x, FOOT_SPOT.y + 5, FOOT).setDisplaySize(146, 130)
      .setDepth(-68).setName('chapter16-old-tracks');
    this.shades = GULLY_COVER.map((rock, i) => scene.add.image(HIDES[i]!.x, rock.y + 12, SHADE)
      .setDisplaySize(162, 109).setAlpha(.86).setDepth(-66).setName('chapter16-cover-' + i));
    this.dust = scene.add.image(WALL.x, WALL.y, DUST).setDisplaySize(116, 105).setVisible(false).setDepth(WALL.y + 1);
    this.climber = scene.add.image(WALL.x, WALL.y, CLIMB[0]).setOrigin(.5, 1).setVisible(false).setName('chapter16-wall-climb');
    this.beasts = Array.from({ length: 3 }, () => {
      const sprite = new MonsterSprite(scene, 'corrosion-tracker');
      scene.add.existing(sprite);
      return sprite.setVisible(false).setName('chapter16-black-pack');
    });
    this.sync();
  }

  sync(): void {
    const step = gullyStep(this.ctx.quests);
    this.print.setVisible(this.previewDone || (step ?? 0) >= 2);
  }

  get liveSpots(): readonly Interactable[] {
    const step = gullyStep(this.ctx.quests);
    const preview = chapterSixteenArtPreview();
    if (this.started !== undefined) return [];
    const spots: Interactable[] = [];
    if (step === 1 || (preview && !this.previewDone)) spots.push(TRAIL_SPOT);
    if (step === 2 || this.previewDone || (step ?? 0) > 2) spots.push(FOOT_SPOT);
    if (step === 4 || preview || (step ?? 0) > 4) spots.push(STAIR_SPOT);
    return spots;
  }

  choice(id: string): StageChoice | undefined {
    switch (id) {
      case TRAIL_SPOT.id:
        return {
          title: '따라 걷기', hint: '그림자에 들면 떼가 지나친다. 앞선 놈이 돌아보기 전에 다음 그늘로 옮기자.',
          options: [{ label: '이리스와 따라가기', choose: () => ({
            lines: [say('iris', '이리스', '지금 베면 어디로 가는지는 영영 몰라. 바위 그늘을 밟아.')],
            cue: line => { if (line === undefined) this.begin(); },
          }) }],
        };
      case FOOT_SPOT.id:
        return {
          title: '굳은 진흙 위 발자국', hint: '큰 발톱 자국 사이에 작은 신발 자국 하나가 있다. 그 위에 먼지가 오래 앉아 있다.',
          art: 'chapter16-footprint',
          options: [{ label: '손을 대어 크기 재 보기', choose: () => ({
            records: 'gully-print',
            lines: [hero('…컸네. 조금.'), say('iris', '이리스', '언제 거야?'), hero('오래됐어. 그래도 자기 발로 서 있었어.')],
          }) }],
        };
      case STAIR_SPOT.id:
        return {
          title: '끊긴 돌계단', hint: '이끼 밑 첫 단에 그라벤의 도장이 보인다. 무너진 틈 너머로 오래된 계단이 이어진다.',
          art: 'dry-gully-broken-stairs',
          options: [{ label: '첫 단의 도장 확인', choose: () => ({
            records: 'gully-stair', lines: [say('iris', '이리스', '벽 밑을 그렇게 돌았는데, 이런 계단은 처음 봐.')],
          }) }],
        };
    }
    return undefined;
  }

  private begin(): void {
    this.leg = 0;
    this.started = this.ctx.now;
    this.ctx.callout('따라 걷기 · 첫 번째 바위 그늘로');
    for (const sprite of this.beasts) sprite.play('tracker-walk').setVisible(true);
  }

  update(now: number, dt: number): void {
    if (this.started === undefined) return;
    if (this.wallAt !== undefined) { this.climb(now); return; }
    const elapsed = now - this.started;
    const at = ROAD[this.leg]!, next = ROAD[this.leg + 1]!;
    const fraction = Math.min(1, elapsed / WALK_MS);
    const covered = near(this.ctx.hero, HIDES[this.leg]!, 78);
    this.beasts.forEach((sprite, i) => {
      const x = at.x + (next.x - at.x) * fraction + (i - 1) * 54;
      const y = at.y + (next.y - at.y) * fraction + i * 46;
      sprite.setPosition(x, y).setDepth(y);
      if (elapsed >= WALK_MS && !covered) sprite.snapFacing(this.ctx.hero.x - x, this.ctx.hero.y - y);
      else sprite.setMovement(next.x - at.x, next.y - at.y);
      sprite.advance(elapsed < WALK_MS ? dt * 1000 : 0);
    });
    this.shades.forEach((shade, i) => shade.setAlpha(i === this.leg ? 1 : .65));
    if (elapsed < WALK_MS) return;
    if (covered) {
      this.leg++;
      this.started = now;
      if (this.leg === HIDES.length) this.wallAt = now;
      else this.ctx.callout('따라 걷기 · 다음 그늘 ' + (this.leg + 1) + ' / ' + HIDES.length);
    } else if (elapsed >= LOOK_MS) {
      const checkpoint = HIDES[this.leg - 1] ?? TRAIL_SPOT;
      this.ctx.placeHero(checkpoint);
      this.started = now;
      this.ctx.callout('검은 떼가 돌아봤다 · 마지막 그늘에서 다시');
    }
  }

  private climb(now: number): void {
    const elapsed = now - this.wallAt!;
    const fraction = Math.min(1, elapsed / CLIMB_MS);
    this.beasts.forEach(sprite => sprite.setVisible(false));
    const frame = CLIMB[Math.min(CLIMB.length - 1, Math.floor(fraction * CLIMB.length))]!;
    this.climber.setTexture(frame).setPosition(WALL.x + 18 * fraction, WALL.y - 82 * fraction)
      .setScale(112 / this.climber.height).setDepth(WALL.y + 2).setVisible(true).setAlpha(Math.min(1, (1 - fraction) * 4));
    this.dust.setPosition(WALL.x, WALL.y + 30 * fraction).setAlpha(Math.sin(fraction * Math.PI) * .72).setVisible(true);
    if (fraction < 1) return;
    this.climber.setVisible(false); this.dust.setVisible(false);
    this.started = undefined; this.wallAt = undefined;
    this.previewDone = chapterSixteenArtPreview();
    this.ctx.record({ type: 'inspect', spot: 'gully-follow', map: this.ctx.mapId });
    this.sync();
    this.ctx.speak([hero('가운데 큰 놈이 없어. 그때 등에 뭘 지던 놈.'), say('iris', '이리스', '저기, 굳은 진흙 위를 봐.')]);
  }

  destroy(): void {
    this.print.destroy(); this.dust.destroy(); this.climber.destroy();
    for (const sprite of [...this.shades, ...this.beasts]) sprite.destroy();
  }
}
