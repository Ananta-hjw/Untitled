import type Phaser from 'phaser';
import type { StoryFrame } from '../entities/npcStoryActions';
import { bladeHitsEllipse, type BladeSweep, type Point } from './blade';
import untieUrl from '../assets/chapter2/mist-weaver/clone-untie.webp?url';
import untie from '../assets/chapter2/mist-weaver/clone-untie-frames.json';
import reachUrl from '../assets/chapter2/mist-weaver/clone-reach.webp?url';
import reach from '../assets/chapter2/mist-weaver/clone-reach-frames.json';
import form from '../assets/chapter2/mist-weaver/mist-form-frames.json';
import wrap from '../assets/chapter2/mist-weaver/cocoon-wrap-frames.json';

const MOTIONS = {
  untie: { key: 'mist-clone-untie', data: untie, url: untieUrl },
  reach: { key: 'mist-clone-reach', data: reach, url: reachUrl },
};
export type CloneRole = keyof typeof MOTIONS;
/**
 * 분신이 가는 자리: 매듭을 푸는 분신(untie)과 고치에 손을 뻗는 분신(reach).
 * target이 있으면 그 그림(섬의 고치)을 옅게 만들고, 없으면 prop 자리에 매듭·고치를 직접 그린다(갈대밭 미리보기).
 * workMs는 그 자리에서 일을 마칠 때까지의 시간(에반이 지키는 고치는 더 오래 걸린다).
 */
export interface CloneSite {
  role: CloneRole;
  actor: Point;
  prop?: Point;
  target?: Phaser.GameObjects.Image;
  workMs?: number;
  warning?: Point;
}
/** 갈대밭 미리보기의 자리 */
export const PREVIEW_CLONE_SITES: readonly CloneSite[] = [
  { role: 'untie', actor: { x: 814, y: 925 }, prop: { x: 865, y: 880 } },
  { role: 'reach', actor: { x: 450, y: 1065 }, prop: { x: 506, y: 1038 } },
  { role: 'reach', actor: { x: 658, y: 1085 }, prop: { x: 718, y: 1058 } },
];
const TRAVEL_MS = 850;
const WORK_MS = 4000;
const FADE_MS = 460;

interface Clone {
  actor: Phaser.GameObjects.Image;
  site: CloneSite;
  role: CloneRole;
  target: Point;
  /** 직접 그린 매듭·고치 (target이 있으면 없다) */
  prop?: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image;
  marker?: Phaser.GameObjects.Text;
  baseAlpha: number;
  workMs: number;
  cutAt?: number;
  done?: boolean;
}
interface Cast {
  start: number;
  from: Point;
  clones: Clone[];
}
/** 한 번의 분신 시전 결과: 모두 베었는지, 일을 마친 분신의 자리 */
export interface CloneResult { repelled: boolean; reached: CloneSite[] }

export function preloadMistWeaverClones(scene: Phaser.Scene): void {
  for (const { key, url } of Object.values(MOTIONS)) if (!scene.textures.exists(key)) scene.load.image(key, url);
}

export class MistWeaverClones {
  private cast?: Cast;
  private readonly markerPool: Phaser.GameObjects.Text[] = [];

  constructor(private readonly scene: Phaser.Scene, private sites: readonly CloneSite[] = PREVIEW_CLONE_SITES) {
    for (const { key, data } of Object.values(MOTIONS)) {
      const texture = scene.textures.get(key);
      for (const f of data.frames) {
        if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
      }
    }
  }

  get active(): boolean { return this.cast !== undefined; }

  /** 분신의 몸 (진짜와 달리 등불에 그림자가 지지 않는다) */
  get bodies(): Point[] {
    return this.cast?.clones.filter(c => c.cutAt === undefined && !c.done).map(c => ({ x: c.actor.x, y: c.actor.y })) ?? [];
  }

  start(now: number, from: Point, sites?: readonly CloneSite[]): void {
    if (this.cast) return;
    if (sites) this.sites = sites;
    this.cast = { start: now, from: { x: from.x, y: from.y }, clones: this.sites.map((site, i) => {
      const actor = this.scene.add.image(from.x, from.y, 'mist-weaver-form', form.frames[0].name)
        .setName(`mist-clone-${site.role}`).setAlpha(0.74);
      const prop = site.target || !site.prop ? undefined : site.role === 'untie' ? this.drawKnot(site.prop)
        : this.scene.add.image(site.prop.x, site.prop.y, 'mist-weaver-wrap', wrap.frames[2].name)
          .setOrigin(wrap.frames[2].originX, wrap.frames[2].originY).setScale(0.47).setDepth(site.prop.y)
          .setName('mist-clone-target-cocoon');
      let marker: Phaser.GameObjects.Text | undefined;
      if (site.warning) {
        const label = site.role === 'untie' ? '! 매듭' : '! 고치';
        marker = this.markerPool[i];
        if (!marker || !marker.scene) {
          marker = this.markerPool[i] = this.scene.add.text(site.warning.x, site.warning.y, label, {
            fontFamily: 'system-ui, sans-serif', fontSize: '18px', fontStyle: 'bold', color: '#ffd79e', backgroundColor: '#41221e',
          }).setPadding(7, 4).setOrigin(.5).setResolution(2).setDepth(5010).setName('holdout-threat-marker');
        } else {
          if (marker.text !== label) marker.setText(label);
          marker.setPosition(site.warning.x, site.warning.y).setVisible(true);
        }
      }
      return { actor, site, role: site.role, target: site.actor, prop, marker,
        baseAlpha: site.target?.alpha ?? 1, workMs: site.workMs ?? WORK_MS };
    }) };
  }

  update(now: number): CloneResult | undefined {
    const cast = this.cast;
    if (!cast) return;
    const elapsed = now - cast.start;
    const reached: CloneSite[] = [];
    for (const clone of cast.clones) {
      const over = elapsed >= TRAVEL_MS + clone.workMs;
      clone.marker?.setVisible(clone.cutAt === undefined && !over).setAlpha(0.84 + 0.16 * Math.sin(elapsed / 130));
      if (clone.cutAt !== undefined || over) {
        if (over && clone.cutAt === undefined && !clone.done) {
          clone.done = true;
          reached.push(clone.site);
          this.setTargetAlpha(clone, clone.baseAlpha * 0.55);
        }
        const vanish = now - (clone.cutAt ?? cast.start + TRAVEL_MS + clone.workMs);
        const index = Math.min(3, Math.floor(vanish / (FADE_MS / 4)));
        this.paint(clone, 'mist-weaver-form', form.frames[form.dissipateOrder[index]], 0.74);
        clone.actor.setAlpha(0.74 * Math.max(0, 1 - vanish / FADE_MS));
        continue;
      }
      if (elapsed < TRAVEL_MS) {
        const p = elapsed / TRAVEL_MS;
        clone.actor.setPosition(cast.from.x + (clone.target.x - cast.from.x) * p, cast.from.y + (clone.target.y - cast.from.y) * p);
        this.paint(clone, 'mist-weaver-form', form.frames[Math.floor(p * 4)], 0.74);
      } else {
        const sheet = MOTIONS[clone.role];
        const f = sheet.data.frames[Math.floor((elapsed - TRAVEL_MS) * sheet.data.fps / 1000) % sheet.data.frames.length];
        clone.actor.setPosition(clone.target.x, clone.target.y);
        this.paint(clone, sheet.key, f, 175 / sheet.data.bodyHeight);
        if (clone.role === 'reach') this.setTargetAlpha(clone, clone.baseAlpha * (1 - 0.58 * Math.min(1, (elapsed - TRAVEL_MS) / clone.workMs)));
      }
    }
    const ended = (c: Clone) => now >= (c.cutAt ?? cast.start + TRAVEL_MS + c.workMs) + FADE_MS;
    const allCut = cast.clones.every(clone => clone.cutAt !== undefined);
    if (cast.clones.every(ended)) {
      this.clear();
      return { repelled: allCut, reached };
    }
    return reached.length ? { repelled: false, reached } : undefined;
  }

  /** 지금 일하고 있는(아직 베지 않은) 분신의 자리와 남은 비율 */
  progress(now: number): Array<{ site: CloneSite; left: number }> {
    const cast = this.cast;
    if (!cast) return [];
    return cast.clones.filter(c => c.cutAt === undefined && !c.done && now >= cast.start + TRAVEL_MS)
      .map(c => ({ site: c.site, left: 1 - (now - cast.start - TRAVEL_MS) / c.workMs }));
  }

  cut(sweep: BladeSweep, now: number): boolean {
    const cast = this.cast;
    if (!cast || now < cast.start + TRAVEL_MS * 0.25) return false;
    let hit = false;
    for (const clone of cast.clones) {
      if (clone.cutAt !== undefined || clone.done) continue;
      if (bladeHitsEllipse(sweep.previous, sweep.current, { x: clone.actor.x, y: clone.actor.y - 85 }, 70, 78)) {
        clone.cutAt = now;
        hit = true;
        this.setTargetAlpha(clone, clone.baseAlpha);
      }
    }
    return hit;
  }

  clear(): void {
    for (const clone of this.cast?.clones ?? []) {
      clone.actor.destroy();
      clone.prop?.destroy();
      clone.marker?.setVisible(false);
      if (!clone.done) this.setTargetAlpha(clone, clone.baseAlpha);
    }
    this.cast = undefined;
  }

  destroy(): void {
    this.clear();
    for (const marker of this.markerPool) marker.destroy();
    this.markerPool.length = 0;
  }

  private setTargetAlpha(clone: Clone, alpha: number): void {
    if (clone.site.target) clone.site.target.setAlpha(alpha);
    else clone.prop?.setAlpha(alpha === clone.baseAlpha ? 1 : alpha < clone.baseAlpha * 0.6 ? 0.35 : alpha);
  }

  private paint(clone: Clone, key: string, frame: StoryFrame, scale: number): void {
    const actor = clone.actor;
    if (actor.texture.key !== key || actor.frame.name !== frame.name) {
      actor.setTexture(key, frame.name).setOrigin(frame.originX, frame.originY);
    }
    if (actor.scaleX !== scale || actor.scaleY !== scale) actor.setScale(scale);
    if (actor.depth !== actor.y) actor.setDepth(actor.y);
  }

  private drawKnot(at: Point): Phaser.GameObjects.Graphics {
    const art = this.scene.add.graphics().setDepth(at.y).setName('mist-clone-target-knot');
    art.fillStyle(0x62432a).fillRoundedRect(at.x - 8, at.y - 100, 16, 100, 4);
    art.lineStyle(5, 0xb99867).lineBetween(at.x - 19, at.y - 62, at.x + 18, at.y - 51);
    art.strokeEllipse(at.x, at.y - 56, 29, 18);
    return art;
  }
}
