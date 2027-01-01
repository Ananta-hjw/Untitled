import yokeFrames from '../../assets/chapter16/props/hero-yoke-frames.json';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { MUD_EFFECT_ART, preloadBossEffect, registerBossEffect } from '../../combat/bossEffectArt';
import { armorTexture } from '../../entities/armorAppearance';
import { heroArmorPalette } from '../../entities/armorMaterials';
import type { StageContext } from '../../scenes/game/GameContext';
import { hero, say } from '../../story/chapterSixParts';
import { chapterSixteenArtActive, chapterSixteenArtPreview, sparrowStep } from '../../story/chapterSixteenSteps';
import { STREET_CLERK_AT } from '../../story/chapterTwelve';
import { GRABEN_CAMP_FIRE } from '../grabenCamp';
import { STREET_BELL_TOWER, STREET_LANDMARK_AT } from '../grabenStreet';
import type { Interactable } from '../interactables';
import type { Point } from '../maps';
import { loadSparrowArt, SPARROW_ART } from './chapterSixteenArt';
import type { StageChoice, StageDefinition } from './MapStage';

const POST: Interactable = { id: 'story-fast-letter-route', x: STREET_CLERK_AT.x + 116, y: STREET_CLERK_AT.y + 72, radius: 86, markerHeight: 68 };
const DELIVERY_STOPS = [
  { name: '등불', ...STREET_LANDMARK_AT.lantern },
  { name: '종탑', ...STREET_BELL_TOWER },
  { name: '쪽문', ...STREET_LANDMARK_AT['side-gate'] },
  { name: '대장간', ...STREET_LANDMARK_AT.smithy },
  { name: '분수', ...STREET_LANDMARK_AT.fountain },
  { name: '게시판', ...STREET_LANDMARK_AT.board },
] as const;
const LINKS: ReadonlyArray<readonly number[]> = [
  [1, 4], [0, 2], [1, 3], [2, 4], [3, 0, 5], [4],
];
const YOKE_START: Interactable = { id: 'story-water-yoke-start', x: GRABEN_CAMP_FIRE.x + 145, y: GRABEN_CAMP_FIRE.y + 295, radius: 98, markerHeight: 65 };
const WATER_STOPS = [
  { x: YOKE_START.x - 12, y: YOKE_START.y - 85 },
  { x: YOKE_START.x - 38, y: YOKE_START.y - 166 },
  { x: YOKE_START.x - 52, y: YOKE_START.y - 244 },
];
const YOKE_HEIGHT = 144;
const YOKE_STRIDE = 38;
const YOKE_WALK = ['yokeWalkA', 'yokeWalkB'] as const;
const BUCKET_SPLASH = ['jet-splash', 'jet-spread'] as const;
type YokeFrame = keyof typeof yokeFrames;

export const SPARROW_STREET_ART: StageDefinition = {
  id: 'sparrow-street-art',
  active: chapterSixteenArtActive,
  preload: scene => loadSparrowArt(scene, 'runA', 'runB', 'deliveryMap'),
  create(ctx) {
    const runner = ctx.scene.add.image(0, 0, SPARROW_ART.runA.key).setOrigin(.5, 1).setVisible(false).setName('chapter16-running-clerk');
    let runStart: number | undefined;
    let route: number[] = [];
    let lost = false;
    const board = ctx.scene.textures.createCanvas('chapter16-delivery-board', 470, 460);
    const drawRoute = () => {
      if (!board) return;
      const texture = ctx.scene.textures.get(SPARROW_ART.deliveryMap.key).getSourceImage();
      const pen = board.context;
      pen.clearRect(0, 0, 470, 460);
      if (texture instanceof HTMLImageElement) pen.drawImage(texture, 0, 0, 470, 460);
      const points = DELIVERY_STOPS.map(at => ({ x: at.x / 2288 * 470, y: at.y / 2288 * 460 }));
      pen.strokeStyle = '#fce1a3';
      pen.lineWidth = 4;
      pen.beginPath();
      for (const i of route) pen.lineTo(points[i]!.x, points[i]!.y);
      pen.stroke();
      points.forEach(({ x, y }, i) => {
        pen.fillStyle = route.includes(i) ? '#7c3b23' : '#302b25';
        pen.beginPath(); pen.arc(x, y, 18, 0, Math.PI * 2); pen.fill();
        pen.font = 'bold 12px sans-serif';
        pen.fillStyle = '#fff2c9';
        pen.textAlign = 'center';
        pen.fillText(DELIVERY_STOPS[i]!.name, x, y + 4);
      });
      board.refresh();
    };
    const panel = (): StageChoice => {
      drawRoute();
      return {
        title: '반나절보다 빠른 길',
        hint: lost ? '이미 지난 길목이거나 막힌 길이다. 등불부터 다시 짜 보자.'
          : '등불에서 출발한다. 쪽문–분수와 대장간–게시판은 막혔다. 같은 곳을 두 번 지나지 말자.\n'
            + (route.length ? route.map(i => DELIVERY_STOPS[i]!.name).join(' → ') : '0 / 6'),
        art: board?.key ?? SPARROW_ART.deliveryMap.key,
        options: DELIVERY_STOPS.map((stop, i) => ({
          label: stop.name,
          choose: () => {
            const last = route.at(-1);
            lost = route.includes(i) || (last === undefined ? i !== 0 : !LINKS[last]!.includes(i));
            if (lost) route = [];
            else route.push(i);
            if (route.length === DELIVERY_STOPS.length) return {
              records: 'fast-letter-route', lines: [hero('여섯 통 다 돌렸어요. 아직 종은 안 울렸고요.')],
            };
            return { next: panel() };
          },
        })),
      };
    };
    return {
      get liveSpots() { return ctx.quests['fast-letter-route']?.status === 'active' ? [POST] : []; },
      choice(id) {
        if (id !== POST.id) return undefined;
        route = [];
        lost = false;
        return panel();
      },
      dialogueCue(talk) {
        if (talk.npc !== 'graben-clerk' || (sparrowStep(ctx.quests) !== 0 && !chapterSixteenArtPreview())) return undefined;
        const person = talk.person;
        if (!person) return undefined;
        return line => {
          runStart = line === 0 ? 0 : undefined;
          if (runStart === 0) person.setVisible(false);
          else { person.setVisible(true); runner.setVisible(false); }
        };
      },
      dialogueUpdate(deltaMs) {
        if (runStart === undefined) return;
        runStart += deltaMs;
        const time = runStart;
        const p = Math.min(1, time / 680);
        runner.setTexture(time < 680 && Math.floor(time / 110) % 2 ? SPARROW_ART.runB.key : SPARROW_ART.runA.key)
          .setScale(126 / runner.height).setPosition(STREET_CLERK_AT.x - 128 * (1 - p), STREET_CLERK_AT.y).setDepth(STREET_CLERK_AT.y + 1).setVisible(true);
        if (p === 1) {
          runner.setVisible(false);
          ctx.npcById('graben-clerk')?.setVisible(true);
          runStart = undefined;
        }
      },
      destroy: () => { runner.destroy(); if (board) ctx.scene.textures.remove(board.key); },
    };
  },
};

export const SPARROW_WATER_ART: StageDefinition = {
  id: 'sparrow-water-art',
  active: chapterSixteenArtActive,
  preload(scene) {
    loadSparrowArt(scene, 'yoke', ...YOKE_WALK);
    preloadBossEffect(scene, MUD_EFFECT_ART);
  },
  create(ctx) { return new WaterWalk(ctx); },
};

class WaterWalk {
  private readonly sprite;
  private readonly marker;
  private readonly splash?: BossEffectBursts;
  private frame: YokeFrame = 'yoke';
  private looks: Partial<Record<YokeFrame, string>> = {};
  private lastX = 0;
  private lastY = 0;
  private distance = 0;
  private started?: number;
  private passed = 0;
  private spills = 0;
  private origin: Point = YOKE_START;

  constructor(private readonly ctx: StageContext) {
    this.sprite = ctx.scene.add.image(0, 0, SPARROW_ART.yoke.key).setOrigin(.5, 1).setName('chapter16-water-yoke').setVisible(false);
    if (registerBossEffect(ctx.scene, MUD_EFFECT_ART)) this.splash = new BossEffectBursts(ctx.scene, MUD_EFFECT_ART);
    this.marker = ctx.scene.add.graphics().setDepth(-35).setName('chapter16-water-pace');
  }

  get liveSpots(): readonly Interactable[] {
    return this.started === undefined && (this.ctx.quests['water-yoke']?.status === 'active' || chapterSixteenArtPreview()) ? [YOKE_START] : [];
  }

  choice(id: string): StageChoice | undefined {
    if (id !== YOKE_START.id) return undefined;
    return {
      title: '물 한 통 반', hint: '비탈의 표식이 밝아질 때 한 걸음씩. 리듬을 맞출수록 물이 많이 남는다.',
      art: SPARROW_ART.yoke.key,
      options: [{ label: '물지게 메기', choose: () => ({
        lines: [say('hanna', '한나', '흔들릴 때는 잠깐 서고, 표식이 밝아지면 걸어요.')],
        cue: line => { if (line === undefined) this.start(); },
      }) }],
    };
  }

  private start(): void {
    this.started = this.ctx.now;
    this.origin = { x: this.ctx.hero.x, y: this.ctx.hero.y };
    this.passed = this.spills = this.distance = 0;
    this.lastX = this.origin.x;
    this.lastY = this.origin.y;
    const palette = heroArmorPalette(this.ctx.heroArmorStage);
    this.looks = {};
    if (palette) {
      const { scene } = this.ctx;
      for (const frame of ['yoke', ...YOKE_WALK] as const) {
        const key = SPARROW_ART[frame].key;
        const { width: w, height: h } = scene.textures.getFrame(key);
        this.looks[frame] = armorTexture(scene, { key, frames: [{ name: 'carry', x: 0, y: 0, w, h }], palette });
      }
    }
    this.showFrame('yoke');
    this.ctx.setHeroVisible(false);
    this.sprite.setPosition(this.origin.x, this.origin.y).setVisible(true);
  }

  update(now: number): void {
    this.splash?.update(now);
    if (this.started === undefined) return;
    const { hero: at } = this.ctx;
    const goal = WATER_STOPS[this.passed]!;
    const phase = (now - this.started) % 1200;
    const steady = phase >= 470 && phase <= 900;
    this.marker.clear().lineStyle(4, steady ? 0xf3d393 : 0x807d6d, .86).strokeEllipse(goal.x, goal.y, 93, 57);
    const step = Math.hypot(at.x - this.lastX, at.y - this.lastY);
    this.lastX = at.x;
    this.lastY = at.y;
    this.distance = (this.distance + step) % (YOKE_STRIDE * 2);
    const lookX = this.ctx.heroLook.x;
    if (Math.abs(lookX) > .15) this.sprite.setFlipX(lookX < 0);
    this.showFrame(step > .2 ? YOKE_WALK[Math.floor(this.distance / YOKE_STRIDE)]! : 'yoke');
    this.sprite.setPosition(at.x, at.y).setDepth(at.y + 1);
    if (Math.hypot(at.x - this.origin.x, at.y - this.origin.y) > 520) { this.stop(); return; }
    if (Math.hypot(at.x - goal.x, at.y - goal.y) > 36) return;
    if (!steady) {
      this.spills++;
      this.spill(now);
    }
    this.passed++;
    if (this.passed < WATER_STOPS.length) {
      this.ctx.callout(steady ? '물통이 흔들리지 않았다' : '물 몇 방울이 비탈로 튀었다');
      return;
    }
    this.stop();
    if (this.ctx.quests['water-yoke']?.status === 'active') {
      if (this.spills < 2) this.ctx.grantBounty(0, this.spills === 0 ? 40 : 20);
      this.ctx.record({ type: 'inspect', map: this.ctx.mapId, spot: 'water-yoke-route' });
    }
    this.ctx.callout(this.spills === 0 ? '두 물통을 가득 나르기 성공' : '물지게를 내려놓았다');
  }

  private showFrame(frame: YokeFrame): void {
    const pose = yokeFrames[frame];
    const key = this.looks[frame] ?? SPARROW_ART[frame].key;
    if (this.sprite.texture.key !== key) this.sprite.setTexture(key);
    this.frame = frame;
    // 같은 발 접점과 서 있는 키로 맞춰서 컷을 바꿔도 몸이나 물통이 솟지 않는다.
    const foot = this.sprite.flipX ? this.sprite.width - pose.footX : pose.footX;
    this.sprite.setOrigin(foot / this.sprite.width, pose.footY / this.sprite.height)
      .setScale(YOKE_HEIGHT / pose.bodyHeight);
  }

  private spill(now: number): void {
    const pose = yokeFrames[this.frame], scale = this.sprite.scaleX;
    const x = this.sprite.x + (pose.waterX - pose.footX) * scale * (this.sprite.flipX ? -1 : 1);
    const y = this.sprite.y + (pose.waterY - pose.footY) * scale;
    this.splash?.play(BUCKET_SPLASH, x, y, this.sprite.depth + 1, now, 380, 31, .5, .79);
  }

  private stop(): void {
    this.started = undefined;
    this.marker.clear();
    this.sprite.setVisible(false);
    this.ctx.setHeroVisible(true);
  }

  destroy(): void { if (this.started !== undefined) this.stop(); this.sprite.destroy(); this.marker.destroy(); this.splash?.destroy(); }
}
