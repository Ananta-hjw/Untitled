import type Phaser from 'phaser';
import { MIST_THREAD_ART, preloadBossEffect } from './bossEffectArt';
import type { StoryFrame } from '../entities/npcStoryActions';
import type { Point } from './blade';
import type { GustLine } from './HoldoutGuide';
import formUrl from '../assets/chapter2/mist-weaver/mist-form.webp?url';
import form from '../assets/chapter2/mist-weaver/mist-form-frames.json';
import dormantUrl from '../assets/chapter2/mist-weaver/mist-dormant.webp?url';
import dormant from '../assets/chapter2/mist-weaver/mist-dormant-frames.json';
import gustUrl from '../assets/chapter2/mist-weaver/gust.webp?url';
import gust from '../assets/chapter2/mist-weaver/gust-frames.json';
import ringUrl from '../assets/chapter2/mist-weaver/cocoon-ring.webp?url';
import ring from '../assets/chapter2/mist-weaver/cocoon-ring-frames.json';
import wrapUrl from '../assets/chapter2/mist-weaver/cocoon-wrap.webp?url';
import wrap from '../assets/chapter2/mist-weaver/cocoon-wrap-frames.json';

const SHEETS = {
  form: { ...form, url: formUrl, scale: 0.85 },
  dormant: { ...dormant, url: dormantUrl, scale: 0.86 },
  gust: { ...gust, url: gustUrl, scale: 1.13 },
  ring: { ...ring, url: ringUrl, scale: 1.08 },
  wrap: { ...wrap, url: wrapUrl, scale: 0.81 },
};
type Motion = keyof typeof SHEETS;
const keyFor = (motion: Motion) => `mist-weaver-${motion}`;
export function preloadMistWeaverEffects(scene: Phaser.Scene): void {
  preloadBossEffect(scene, MIST_THREAD_ART);
  for (const motion of Object.keys(SHEETS) as Motion[]) {
    const key = keyFor(motion);
    if (!scene.textures.exists(key)) scene.load.image(key, SHEETS[motion].url);
  }
}

const RANGE = 380;
/** 돌풍 시전 예고 시간(ms): 금빛 바람줄기를 보고 안으로 걸어 들어가 몸으로 막거나 본체를 베어 끊을 충분한 여유를 준다 */
const GUST_RELEASE_MS = 1450;
const GUST_TRAVEL_MS = 460;
/** 바람줄기의 반폭: 시온을 노린 돌풍, 사람·들보를 노린 돌풍(막아서기 쉽게 조금 넓다) */
const GUST_HALF_WIDTH = 57;
const GUST_AIMED_HALF_WIDTH = 86;
/** 바람줄기가 시전자 앞에서 시작하는 거리 */
const GUST_START = 36;
const RING_FRAME_MS = 450;
const RING_RADII = [143, 118, 89, 62];
const RING_ASPECT = 0.67;
const COCOON_HOLD_MS = 2600;
const WRAP_BREAK_MS = 230;

type MotionState =
  | { kind: 'arrive' | 'dormant'; start: number }
  | { kind: 'relocate'; start: number; destination: Point }
  | { kind: 'gust'; start: number; direction: Point; released: boolean; aim?: GustAim }
  | { kind: 'ring'; start: number; center: Point }
  | { kind: 'wrap'; start: number; expires: number; nextDamage: number }
  | { kind: 'break'; start: number };

/**
 * 시온이 아닌 곳(종을 나르는 사람들, 들보)을 노린 돌풍: 바람줄기가 그쪽으로 간다.
 * 시온이 그 사이의 바람줄기 안에 서 있으면 시온이 대신 밀려나고(진로 차단), 아니면 landed가 불린다.
 */
export interface GustAim { at: Point; landed(): void; blocked?(): void }

interface EffectsEvents {
  placeCaster(at: Point): void;
  showCaster(visible: boolean): void;
  showCallout(text: string): void;
  push(direction: Point): void;
  bind(): void;
  damage(): void;
}

export class MistWeaverEffects {
  private readonly effect: Phaser.GameObjects.Image;
  private readonly ring: Phaser.GameObjects.Container;
  private readonly ringImage: Phaser.GameObjects.Image;
  private motion?: MotionState;
  private dormant = false;

  constructor(scene: Phaser.Scene, private readonly caster: Point, private readonly player: Point, private readonly events: EffectsEvents, now: number) {
    for (const [motion, sheet] of Object.entries(SHEETS)) {
      const texture = scene.textures.get(keyFor(motion as Motion));
      for (const frame of sheet.frames) {
        if (!texture.has(frame.name)) texture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
      }
    }
    this.effect = scene.add.image(0, 0, keyFor('form')).setName('mist-weaver-effect');
    this.ringImage = scene.add.image(0, 0, keyFor('ring')).setName('mist-weaver-ring-image');
    this.ring = scene.add.container(0, 0, [this.ringImage]).setName('mist-weaver-cocoon-ring')
      .setScale(1, RING_ASPECT).setDepth(-39).setVisible(false);
    this.playBody('arrive', now);
  }

  get active(): boolean { return this.motion !== undefined; }
  get sleeping(): boolean { return this.dormant; }
  get bound(): boolean { return this.motion?.kind === 'wrap'; }

  private playBody(kind: 'arrive' | 'dormant', now: number): void {
    this.motion = { kind, start: now };
    this.events.showCaster(false);
    this.draw(kind === 'dormant' ? 'dormant' : 'form', 0, this.caster);
  }

  ringBell(now: number): void {
    if (this.dormant) return;
    this.dormant = true;
    this.clear();
    this.playBody('dormant', now);
  }

  castGust(now: number, aim?: GustAim): void {
    const to = aim?.at ?? this.player;
    const dx = to.x - this.caster.x, dy = to.y - this.caster.y;
    const length = Math.hypot(dx, dy);
    this.motion = { kind: 'gust', start: now, direction: length ? { x: dx / length, y: dy / length } : { x: 1, y: 0 }, released: false, aim };
    this.events.showCallout(aim
      ? '돌풍 준비! 금빛 길에 서서 몸으로 막으세요 (또는 본체 베기)'
      : '시온 겨냥 돌풍! 붉은 길 옆으로 피하세요');
  }

  /** 지금 하는 일: 시전 중인 기술(아직 바람이 나가지 않은 돌풍 포함) */
  get motionKind(): MotionState['kind'] | undefined { return this.motion?.kind; }

  /** 지금 시전 중인 기술의 이름·대처법·진행도 (보스 머리 위 시전 바용) */
  castStatus(now: number): { label: string; progress: number; tone: 'block' | 'dodge' | 'mist' } | undefined {
    const m = this.motion;
    if (!m) return undefined;
    const elapsed = Math.max(0, now - m.start);
    if (m.kind === 'gust' && !m.released) {
      return m.aim
        ? { label: '돌풍 준비 · 금빛 길에 서서 막기 (본체 베기로 취소)', progress: Math.min(1, elapsed / GUST_RELEASE_MS), tone: 'block' }
        : { label: '돌풍 준비 · 붉은 길 옆으로 피하기', progress: Math.min(1, elapsed / GUST_RELEASE_MS), tone: 'dodge' };
    }
    if (m.kind === 'ring') {
      return { label: '안개 고리 · 뚫린 틈으로 구르기', progress: Math.min(1, elapsed / (RING_FRAME_MS * 4)), tone: 'dodge' };
    }
    return undefined;
  }

  /** 모으는 중이거나 막 나간 돌풍의 바람줄기 (땅 위 표시용, 판정과 같은 줄기) */
  gustLine(now: number, dodging = false): GustLine | undefined {
    const m = this.motion;
    if (m?.kind !== 'gust') return undefined;
    const length = this.gustReach(m);
    const halfWidth = m.aim ? GUST_AIMED_HALF_WIDTH : GUST_HALF_WIDTH;
    const dx = this.player.x - this.caster.x, dy = this.player.y - this.caster.y;
    const forward = dx * m.direction.x + dy * m.direction.y;
    const playerInLine = forward >= 0 && forward <= length && Math.abs(dx * m.direction.y - dy * m.direction.x) <= halfWidth;
    return {
      from: { x: this.caster.x, y: this.caster.y }, direction: m.direction,
      length, halfWidth,
      aimed: !!m.aim, elapsed: now - m.start, releaseMs: GUST_RELEASE_MS,
      playerInLine, playerDodging: dodging,
    };
  }

  /** 바람줄기가 닿는 거리: 사람·들보를 노리면 그곳까지, 시온을 노리면 RANGE */
  private gustReach(m: { aim?: GustAim }): number {
    return m.aim ? Math.hypot(m.aim.at.x - this.caster.x, m.aim.at.y - this.caster.y) : RANGE;
  }

  /** 아직 바람을 내보내지 않은 돌풍인지 (진짜를 베면 흩어져 끊긴다) */
  get gustWinding(): boolean { return this.motion?.kind === 'gust' && !this.motion.released; }

  castCocoon(now: number): void {
    this.motion = { kind: 'ring', start: now, center: { x: this.player.x, y: this.player.y } };
    this.events.showCallout('안개 고리 · 고리의 틈으로 회피하세요');
  }

  relocate(now: number, destination: Point): void {
    this.motion = { kind: 'relocate', start: now, destination };
    this.events.showCaster(false);
  }

  strikeCocoon(now: number): void {
    if (this.motion?.kind === 'wrap') this.motion.expires = Math.max(now, this.motion.expires - 480);
  }

  clear(): void {
    this.motion = undefined;
    this.ring.setVisible(false);
    this.effect.setVisible(false);
    this.events.showCaster(!this.dormant);
  }

  destroy(): void {
    this.motion = undefined;
    this.effect.destroy();
    this.ring.destroy(true);
  }

  update(now: number, dodging: boolean): void {
    const motion = this.motion;
    if (!motion) return;
    const elapsed = now - motion.start;
    const frameAt = (key: Motion) => Math.min(3, Math.floor(elapsed * SHEETS[key].fps / 1000));
    switch (motion.kind) {
      case 'arrive':
      case 'dormant': {
        const key = motion.kind === 'arrive' ? 'form' : 'dormant';
        if (elapsed * SHEETS[key].fps >= 4000) this.clear();
        else this.draw(key, frameAt(key), this.caster);
        break;
      }
      case 'relocate': {
        const frames = form.dissipateOrder;
        const frame = Math.floor(elapsed * form.fps / 1000);
        if (frame < frames.length) this.draw('form', frames[frame], this.caster);
        else {
          this.events.placeCaster(motion.destination);
          this.playBody('arrive', now);
        }
        break;
      }
      case 'gust': {
        const d = motion.direction;
        const reach = motion.aim ? Math.max(RANGE, Math.hypot(motion.aim.at.x - this.caster.x, motion.aim.at.y - this.caster.y)) : RANGE;
        const afterRelease = Math.max(0, elapsed - GUST_RELEASE_MS);
        const traveled = Math.min(afterRelease / GUST_TRAVEL_MS, 1) * (reach - 80);
        const frame = elapsed < GUST_RELEASE_MS * 0.5 ? 0 : elapsed < GUST_RELEASE_MS ? 1 : afterRelease < GUST_TRAVEL_MS * 0.55 ? 2 : 3;
        this.draw('gust', frame, {
          x: this.caster.x + d.x * (GUST_START + traveled), y: this.caster.y + d.y * (GUST_START + traveled) - 52,
        }, Math.atan2(d.y, d.x));
        if (!motion.released && elapsed >= GUST_RELEASE_MS) {
          motion.released = true;
          const dx = this.player.x - this.caster.x, dy = this.player.y - this.caster.y;
          const forward = dx * d.x + dy * d.y;
          const maxForward = this.gustReach(motion);
          const inLine = forward >= 0 && forward <= maxForward && Math.abs(dx * d.y - dy * d.x) <= (motion.aim ? GUST_AIMED_HALF_WIDTH : GUST_HALF_WIDTH);
          if (!dodging && inLine) this.events.push(d);
          if (motion.aim) {
            if (inLine && !dodging) motion.aim.blocked?.();
            else motion.aim.landed();
          }
        }
        if (elapsed >= GUST_RELEASE_MS + GUST_TRAVEL_MS + 120) this.clear();
        break;
      }
      case 'ring': {
        const frame = Math.min(3, Math.floor(elapsed / RING_FRAME_MS));
        const angle = elapsed * 0.0018;
        this.ring.setPosition(motion.center.x, motion.center.y).setVisible(true);
        this.paint(this.ringImage, 'ring', frame).setRotation(angle)
          .setScale(SHEETS.ring.scale, SHEETS.ring.scale / RING_ASPECT);
        const dx = this.player.x - motion.center.x, dy = (this.player.y - motion.center.y) / RING_ASPECT;
        const distance = Math.hypot(dx, dy);
        if (distance < RING_RADII[frame] && elapsed < RING_FRAME_MS * 4) break;
        const gap = angle + ring.gapDirectionDegrees * Math.PI / 180;
        const inGap = Math.cos(Math.atan2(dy, dx) - gap) >= Math.cos(Math.PI / 9);
        if (distance >= RING_RADII[frame] && dodging && inGap) {
          this.clear();
          this.events.showCallout('안개 고리에서 빠져나왔다');
          break;
        }
        this.ring.setVisible(false);
        this.motion = { kind: 'wrap', start: now, expires: now + COCOON_HOLD_MS, nextDamage: now + 820 };
        this.events.bind();
        this.events.showCallout('안개 고리에 갇혔다 · 공격으로 벗어나세요');
        this.draw('wrap', 0, this.player);
        break;
      }
      case 'wrap':
        if (now >= motion.expires) {
          this.motion = { kind: 'break', start: now };
          this.draw('wrap', 3, this.player);
        } else {
          this.draw('wrap', Math.min(2, frameAt('wrap')), this.player);
          if (now >= motion.nextDamage) {
            motion.nextDamage = now + 740;
            this.events.damage();
          }
        }
        break;
      case 'break':
        if (elapsed >= WRAP_BREAK_MS) this.clear();
        else this.draw('wrap', 3, this.player);
        break;
    }
  }

  private paint(image: Phaser.GameObjects.Image, motion: Motion, index: number): Phaser.GameObjects.Image {
    const art = SHEETS[motion];
    const frame: StoryFrame = art.frames[index];
    const key = keyFor(motion);
    if (image.texture.key !== key || image.frame.name !== frame.name) {
      image.setTexture(key, frame.name).setOrigin(frame.originX, frame.originY).setScale(art.scale);
    }
    return image;
  }

  private draw(motion: Motion, frame: number, at: Point, rotation = 0): void {
    const img = this.paint(this.effect, motion, frame);
    img.setPosition(at.x, at.y).setRotation(rotation);
    const depth = at.y + 4;
    if (img.depth !== depth) img.setDepth(depth);
    if (!img.visible) img.setVisible(true);
  }
}
