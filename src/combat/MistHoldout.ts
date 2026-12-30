import Phaser from 'phaser';
import { MIST_THREADS } from '../config';
import type { Npc } from '../entities/Npc';
import type { IslandStage } from '../world/IslandStage';
import {
  BELL_CARRY_PATH, EVAN_AT_JOAN, EVAN_PULL, HOLDOUT_ARENA, MORGAN_GANTRY, ROPE_POST, type CocoonId,
} from '../world/mistIsland';
import { ISLAND_SHEETS } from '../world/mistIslandArt';
import { bladeHitsEllipse, type BladeSweep, type Point } from './blade';
import {
  CLONE_DIRECTIVE, HOLDOUT, cloneDue, clonesReached, guardMarks, gustLanded, holdoutProgress, newHoldout, nextSkill, stageDirective, stageLabel,
  stalled, stepHoldout, type GuardTarget, type HoldoutFailure, type HoldoutState,
} from './holdout';
import { HoldoutGuide } from './HoldoutGuide';
import { MistThreads } from './MistThreads';
import { MistWeaverClones, type CloneSite } from './MistWeaverClones';
import { MistWeaverEffects } from './MistWeaverEffects';
import type { MonsterSprite } from './MonsterSprite';

/** 종을 멘 두 사람의 그림 크기 (원본 칸 960×512) */
const CARRY_SCALE = 0.34;
/** 매듭 단계에서 분신이 가는 자리: 매듭 기둥, 조안의 고치(에반이 지킨다), 그리고 돌아가며 다른 고치 하나 */
const OTHER_COCOONS: readonly CocoonId[] = ['toby', 'millers-brother', 'martas-son-in-law', 'herbalist-husband', 'missing-fisher'];
/** 본체가 옮겨 다닐 자리 (사당 마당 둘레) */
/** 지킬 대상 머리 위 화살표의 높이 (발밑에서 px) */
const MARK_HEIGHT: Record<GuardTarget, number> = { bell: 205, evan: 215, gantry: 235, knot: 150 };
const PERCHES: readonly Point[] = [
  { x: 1500, y: 600 }, { x: 1700, y: 980 }, { x: 2100, y: 960 }, { x: 2420, y: 820 }, { x: 1320, y: 900 }, { x: 1960, y: 800 },
];

export interface HoldoutEvents {
  showCallout(text: string): void;
  push(direction: Point): void;
  bind(): void;
  damage(): void;
  placeCaster(at: Point): void;
  showCaster(visible: boolean): void;
  /** 버티기에 실패했다(시온이 쓰러진 것은 아니다) */
  fail(failure: HoldoutFailure): void;
  /** 종이 걸리고 매듭이 묶였다 */
  succeed(): void;
}

interface Hero extends Point { alive: boolean }

/**
 * 퀘스트 14 "안개를 잣는 자"의 버티기를 장면에서 움직인다. 규칙(진행, 실패)은 순수 모듈 holdout.ts가 정하고,
 * 이 클래스는 종을 멘 두 사람, 줄을 당기는 에반·들보의 모르간, 본체의 기술(한 번에 하나), 분신(따로 움직이는 졸개)을 맡는다.
 * 모든 시간은 장면의 게임 시계다.
 */
export class MistHoldout {
  readonly state: HoldoutState = newHoldout();
  readonly effects: MistWeaverEffects;
  readonly threads: MistThreads;
  /** 단계별 지시, 지킬 대상 화살표, 돌풍의 바람줄기 (보이게만 하고 규칙은 바꾸지 않는다) */
  readonly guide: HoldoutGuide;
  private clones?: MistWeaverClones;
  private readonly carry: Phaser.GameObjects.Image;
  private readonly carryLength: number;
  private turn = 0;
  private cloneTurn = 0;
  private nextSkillAt: number;
  private scatterReadyAt = 0;
  private shownStage = this.state.stage;
  private ended = false;
  private lastStep: number;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly caster: Phaser.GameObjects.Container & Point,
    sprite: MonsterSprite,
    private readonly hero: Hero,
    private readonly evan: Npc,
    private readonly morgan: Npc,
    private readonly stage: IslandStage,
    private readonly events: HoldoutEvents,
    now: number,
  ) {
    this.effects = new MistWeaverEffects(scene, caster, hero, events, now);
    this.threads = new MistThreads(scene, sprite, now);
    this.guide = new HoldoutGuide(scene);
    this.guide.announce(stageDirective(this.state.stage)!, now);
    this.carryLength = BELL_CARRY_PATH.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - BELL_CARRY_PATH[i].x, p.y - BELL_CARRY_PATH[i].y), 0);
    const first = ISLAND_SHEETS.carry.frames[0];
    this.carry = scene.add.image(BELL_CARRY_PATH[0].x, BELL_CARRY_PATH[0].y, ISLAND_SHEETS.carry.key, first.name)
      .setOrigin(first.originX, first.originY).setScale(CARRY_SCALE).setName('holdout-bell-carry');
    // 나르는 동안 두 사람은 종을 멘 한 그림으로 그린다.
    evan.setVisible(false);
    morgan.setVisible(false);
    stage.hideBell();
    this.nextSkillAt = now + 1800;
    this.lastStep = now;
  }

  get progress(): number { return holdoutProgress(this.state, this.carryLength); }
  get label(): string {
    const step = this.state.stage === 'carry' ? 1 : this.state.stage === 'lift' ? 2 : 3;
    const paused = stalled(this.state, this.lastStep) || (this.state.stage === 'lift' && this.threads.holds(this.evan));
    const stop = paused ? ' · 멈춤' : '';
    return `종 설치 ${step}/3 · ${stageLabel(this.state)}${stop}`;
  }
  get detail(): string {
    return this.state.stage === 'tie' || this.state.stage === 'lift'
      ? `고치 ${this.state.cocoons}/${HOLDOUT.cocoonStrength} · 들보 ${this.state.grip}/${HOLDOUT.morganGrip}`
      : '종을 지키세요';
  }
  get bound(): boolean { return this.effects.bound; }
  /** 시온이 안개 실에 붙잡혀 있는지 */
  get heroCaught(): boolean { return this.threads.holds(this.hero); }
  get busy(): boolean { return !this.ended; }
  /** 등불에 그림자가 지는 몸: 짙게 뭉친 본체 (분신에는 그림자가 없다) */
  get shadowBodies(): Point[] { return this.caster.visible ? [{ x: this.caster.x, y: this.caster.y }] : []; }

  /** 지금 종이 있는 곳 (나르는 중이면 두 사람 사이, 그 뒤로는 들보 아래) */
  get bellPoint(): Point {
    return this.state.stage === 'carry' ? { x: this.carry.x, y: this.carry.y } : this.stage.bellPoint ?? { x: EVAN_PULL.x, y: EVAN_PULL.y };
  }

  update(now: number, dodging: boolean): void {
    if (this.ended) {
      if (this.effects.sleeping) this.effects.update(now, false);
      return;
    }
    const dt = Math.max(0, now - this.lastStep);
    this.lastStep = now;
    this.effects.update(now, dodging);
    stepHoldout(this.state, now, dt, this.carryLength, this.threads.holds(this.evan));
    this.updateStage(now);
    if (this.checkEnd()) return;

    // 분신: 매듭 단계에서 간격마다 (본체의 기술과는 따로 움직이는 졸개)
    if (cloneDue(this.state, now)) this.sendClones(now);
    const result = this.clones?.update(now);
    if (result?.reached.length) {
      clonesReached(this.state, result.reached.map(site => site.role));
      if (!this.state.failed) this.events.showCallout(`분신이 고치에 닿았다 · 고치 ${this.state.cocoons}/${HOLDOUT.cocoonStrength}`);
    } else if (result?.repelled) this.events.showCallout('분신을 모두 막았다');
    if (this.checkEnd()) return;

    // 종이 가까우면 본체는 몸이 풀려 물러선다.
    const bell = this.bellPoint;
    if (this.caster.visible && !this.effects.active && Math.hypot(this.caster.x - bell.x, this.caster.y - bell.y) < HOLDOUT.bellRepel) {
      this.threads.cancelWeave(now);
      this.effects.relocate(now, this.perchAwayFrom(bell));
      this.events.showCallout('종 가까이에서 안개가 풀려 물러난다');
      this.nextSkillAt = Math.max(this.nextSkillAt, now + 1200);
    }

    // 한 번에 기술 하나: 돌풍·고리·옮겨 가기·실 잣기가 끝나야 다음 기술. 이미 붙든 실은 기술이 아니라 남은 흔적이다.
    if (!this.effects.active && !this.threads.weaving && now >= this.nextSkillAt) this.castSkill(now);
    const caught = this.threads.update(now);
    if (caught === this.hero) {
      this.events.bind();
      this.events.showCallout('발이 묶였다 · 공격으로 실을 베세요');
    } else if (caught === this.evan) this.events.showCallout('에반이 묶였다 · 가까이서 실을 베세요');
    if (this.checkEnd()) return;
    this.updateGuide(now, dodging);
  }

  private updateGuide(now: number, dodging: boolean): void {
    const evanBound = this.state.stage === 'lift' && this.threads.holds(this.evan);
    const fxCast = this.effects.castStatus(now);
    const weave = !fxCast ? this.threads.weaveStatus(now) : undefined;
    const bossCast = this.caster.visible && fxCast
      ? { at: { x: this.caster.x, y: this.caster.y }, ...fxCast }
      : this.caster.visible && weave
        ? {
          at: { x: this.caster.x, y: this.caster.y },
          label: weave.target === this.evan
            ? '안개 실 잣기 · 에반 노림 (본체 베기로 취소)'
            : '안개 실 잣기 · 발밑 보라 원에서 벗어나기',
          progress: weave.progress,
          tone: 'mist' as const,
        }
        : undefined;
    this.guide.update(now, guardMarks(this.state, evanBound), target => this.markSpot(target),
      this.effects.gustLine(now, dodging), bossCast);
  }

  /** 지킬 대상이 서 있는 곳과 화살표 높이 */
  private markSpot(target: GuardTarget): { at: Point; height: number } | undefined {
    const at = target === 'bell' ? this.bellPoint : target === 'evan' ? { x: this.evan.x, y: this.evan.y }
      : target === 'gantry' ? MORGAN_GANTRY : ROPE_POST;
    return { at, height: MARK_HEIGHT[target] };
  }

  /** 칼질 한 번: 분신, 안개 고리, 붙든 실을 베고, 본체에 닿으면 흩어 놓는다. */
  cut(sweep: BladeSweep, now: number, cocoonStruck: boolean): { cutCocoon: boolean; scattered: boolean; interrupted: boolean; brushed: boolean } {
    if (this.ended) return { cutCocoon: false, scattered: false, interrupted: false, brushed: false };
    this.clones?.cut(sweep, now);
    let cutCocoon = false;
    if (this.effects.bound && !cocoonStruck) {
      cutCocoon = true;
      this.effects.strikeCocoon(now);
    }
    if (this.threads.cutWithBlade(this.hero, sweep, now)) this.events.showCallout('안개 실을 끊었다');
    const hit = this.hitCaster(sweep, now);
    return { cutCocoon, ...hit };
  }

  /** 진짜 몸을 베면: 시전 중인 기술이 끊기고(돌풍이 나가기 전, 실이 내려앉기 전) 본체가 흩어져 자리를 옮긴다. 쓰러지지는 않는다. */
  private hitCaster(sweep: BladeSweep, now: number): { scattered: boolean; interrupted: boolean; brushed: boolean } {
    if (!this.caster.visible) return { scattered: false, interrupted: false, brushed: false };
    const motion = this.effects.motionKind;
    if (motion === 'relocate' || motion === 'arrive' || motion === 'wrap' || motion === 'break') {
      return { scattered: false, interrupted: false, brushed: false };
    }
    if (!bladeHitsEllipse(sweep.previous, sweep.current, { x: this.caster.x, y: this.caster.y - 95 }, 62, 96)) {
      return { scattered: false, interrupted: false, brushed: false };
    }
    if (now < this.scatterReadyAt) return { scattered: false, interrupted: false, brushed: true };
    const interrupted = this.effects.gustWinding || motion === 'ring';
    this.effects.clear();
    const cancelled = this.threads.cancelWeave(now);
    this.effects.relocate(now, this.perchAwayFrom(this.hero));
    this.scatterReadyAt = now + HOLDOUT.scatterCooldownMs;
    this.nextSkillAt = Math.max(this.nextSkillAt, now + HOLDOUT.scatterDelayMs);
    const broke = interrupted || cancelled;
    this.events.showCallout(broke ? '본체를 베어 기술을 끊었다!' : '본체를 베었다 · 안개가 흩어져 물러난다');
    return { scattered: true, interrupted: broke, brushed: false };
  }

  private castSkill(now: number): void {
    const skill = nextSkill(this.state.stage, this.turn++);
    const far = Math.hypot(this.hero.x - this.caster.x, this.hero.y - this.caster.y) > MIST_THREADS.castRange;
    switch (skill) {
      case 'threads-player':
        if (far || !this.threads.cast(now, this.caster, this.hero)) return this.retry(now, far);
        this.events.showCallout(MIST_THREADS.name);
        break;
      case 'threads-evan':
        if (!this.threads.cast(now, this.caster, this.evan)) return this.retry(now, false);
        this.events.showCallout('안개 실 · 에반을 노린다');
        break;
      case 'gust-player':
        if (far) return this.retry(now, far);
        this.effects.castGust(now);
        break;
      case 'gust-carriers':
        this.effects.castGust(now, {
          at: this.bellPoint,
          landed: () => {
            if (this.state.stage !== 'carry') return;
            gustLanded(this.state, this.lastStep, false);
            this.events.showCallout('돌풍에 두 사람이 멈춰 섰다');
          },
          blocked: () => this.events.showCallout('몸으로 돌풍을 막아냈다!'),
        });
        break;
      case 'gust-gantry':
        this.effects.castGust(now, {
          at: MORGAN_GANTRY,
          landed: () => {
            gustLanded(this.state, this.lastStep, true);
            this.stage.swingBell(0.12, this.lastStep);
            if (!this.state.failed) this.events.showCallout(`돌풍이 들보를 흔든다 · 들보 ${this.state.grip}/${HOLDOUT.morganGrip}`);
          },
          blocked: () => this.events.showCallout('몸으로 돌풍을 막아냈다!'),
        });
        break;
      case 'ring':
        if (far) return this.retry(now, far);
        this.effects.castCocoon(now);
        break;
      case 'relocate':
        this.effects.relocate(now, this.perchNear(this.state.stage === 'carry' ? this.bellPoint : MORGAN_GANTRY));
        break;
    }
    this.nextSkillAt = now + HOLDOUT.skillGapMs;
  }

  /** 시온이 멀어 기술이 닿지 않으면 시온 곁으로 옮겨 간다. */
  private retry(now: number, far: boolean): void {
    if (far) this.effects.relocate(now, this.perchNear(this.hero));
    this.nextSkillAt = now + (far ? HOLDOUT.skillGapMs : 600);
  }

  private sendClones(now: number): void {
    const other = OTHER_COCOONS[this.cloneTurn++ % OTHER_COCOONS.length];
    const cocoon = (id: CocoonId) => this.stage.cocoons.get(id);
    const sites: CloneSite[] = [{ role: 'untie', actor: { x: ROPE_POST.x - 60, y: ROPE_POST.y + 18 }, workMs: HOLDOUT.untieMs, warning: { x: ROPE_POST.x, y: ROPE_POST.y - 65 } }];
    for (const id of ['joan', other] as const) {
      const image = cocoon(id);
      if (!image) continue;
      // 분신은 결계 안쪽(사당 마당 가운데 쪽)에서 고치에 손을 뻗는다.
      sites.push({ role: 'reach', actor: { x: image.x + (image.x < HOLDOUT_ARENA.x ? 70 : -70), y: image.y + 14 }, target: image, warning: { x: image.x, y: image.y - 170 },
        workMs: id === 'joan' ? HOLDOUT.guardedReachMs : HOLDOUT.reachMs });
    }
    if (!this.clones) this.clones = new MistWeaverClones(this.scene, sites);
    else this.clones.clear();
    this.clones.start(now, this.caster, sites);
    this.events.showCallout('분신 · 매듭과 고치를 지키세요');
    this.guide.announce(CLONE_DIRECTIVE, now);
  }

  /** 단계가 바뀌면 사람들을 제자리로: 나르기 → 들어 올리기 → 매듭 */
  private updateStage(now: number): void {
    const s = this.state;
    if (s.stage === 'carry') {
      const at = pointAlong(BELL_CARRY_PATH, s.carried);
      const step = stalled(s, now) ? 0 : Math.floor(now / 380) % 2;
      const frame = ISLAND_SHEETS.carry.frames[step];
      this.carry.setPosition(at.x, at.y).setFrame(frame.name).setDepth(at.y).setFlipX(false);
    }
    if (s.stage === 'lift' || s.stage === 'tie') this.stage.hangBell(s.stage === 'lift' ? s.lifted / HOLDOUT.liftMs : 1);
    if (s.stage === this.shownStage) return;
    this.shownStage = s.stage;
    const directive = stageDirective(s.stage);
    if (directive) this.guide.announce(directive, now);
    if (s.stage === 'lift') {
      this.carry.setVisible(false);
      this.evan.setVisible(true).placeAt(EVAN_PULL.x, EVAN_PULL.y);
      this.evan.setStoryAction('rope-pull-loop');
      this.morgan.setVisible(true).placeAt(MORGAN_GANTRY.x, MORGAN_GANTRY.y);
      this.morgan.setStoryAction('work-loop');
      this.events.showCallout('들보에 닿았다 · 에반이 줄을 당긴다');
    } else if (s.stage === 'tie') {
      this.threads.cancelWeave(now);
      if (this.threads.holds(this.evan)) this.threads.clear();
      this.evan.setStoryAction();
      this.evan.walkTo([EVAN_AT_JOAN], 1.1);
      this.events.showCallout('종이 걸렸다 · 마지막 매듭까지 버티세요');
    }
  }

  private checkEnd(): boolean {
    const s = this.state;
    if (s.failed) {
      this.ended = true;
      this.stopAll();
      this.events.fail(s.failed);
      return true;
    }
    if (s.stage === 'done') {
      this.ended = true;
      this.stopAll();
      this.events.succeed();
      return true;
    }
    // 고치 곁에 다다른 에반은 무릎을 꿇고 지킨다.
    if (s.stage === 'tie' && !this.evan.walking && this.evan.currentStoryAction !== 'cocoon-protect') this.evan.setStoryAction('cocoon-protect');
    return false;
  }

  private stopAll(): void {
    this.guide.hide();
    this.threads.clear();
    this.clones?.clear();
    this.effects.clear();
  }

  /** 종이 울린다: 본체가 잠들고 실과 분신이 걷힌다. */
  ringBell(now: number): void {
    this.stopAll();
    this.effects.ringBell(now);
  }

  clear(): void {
    this.guide.destroy();
    this.clones?.destroy();
    this.clones = undefined;
    this.threads.destroy();
    this.effects.destroy();
    this.carry.destroy();
  }

  private perchNear(to: Point): Point {
    const bell = this.bellPoint;
    const safe = PERCHES.filter(p => Math.hypot(p.x - bell.x, p.y - bell.y) >= HOLDOUT.bellRepel + 40);
    const pool = safe.length ? safe : PERCHES;
    return pool.reduce((best, p) => {
      const d = (q: Point) => Math.abs(Math.hypot(q.x - to.x, q.y - to.y) - 300) + (Math.hypot(q.x - this.caster.x, q.y - this.caster.y) < 60 ? 1e4 : 0);
      return d(p) < d(best) ? p : best;
    }, pool[0]);
  }

  private perchAwayFrom(from: Point): Point {
    const bell = this.bellPoint;
    const options = PERCHES.filter(p => Math.hypot(p.x - bell.x, p.y - bell.y) >= HOLDOUT.bellRepel + 40
      && Math.hypot(p.x - from.x, p.y - from.y) > 180 && Math.hypot(p.x - this.caster.x, p.y - this.caster.y) > 60);
    const list = options.length ? options : PERCHES;
    return list[Math.floor(Math.random() * list.length)];
  }
}

/** 꺾인 길을 따라 distance만큼 간 자리 */
export function pointAlong(path: readonly Point[], distance: number): Point {
  let left = distance;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= length) return { x: a.x + (b.x - a.x) * left / length, y: a.y + (b.y - a.y) * left / length };
    left -= length;
  }
  return { ...path[path.length - 1] };
}

