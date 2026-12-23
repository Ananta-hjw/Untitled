import Phaser from 'phaser';
import { ARENA, chooseArena, entryPoint, insideArena, pushTowardArena, type Arena } from '../../../combat/bossArena';
import { BOSS } from '../../../combat/bossPattern';
import type { Npc } from '../../../entities/Npc';
import { findExit, type GameMap, type Point } from '../../../world/maps';
import type { WalkArea } from '../../../world/walkArea';

/** 결계가 장면에서 읽고 바꾸는 것: 지금 맵, 주인공, 걷는 땅(닫히면 고리 안으로 좁히고 걷히면 되돌린다) */
export interface BossArenaHost {
  readonly scene: Phaser.Scene;
  readonly map: GameMap;
  readonly hero: { readonly x: number; readonly y: number; readonly alive: boolean; placeAt(x: number, y: number): unknown };
  walkArea: WalkArea;
}

interface Rect { left: number; top: number; right: number; bottom: number }

/**
 * 보스전 결계(combat/bossArena.ts의 규칙): 자리 고르기, 경고 동안 고리 안으로 밀어 넣기, 닫기(걷는 땅을 고리 안으로),
 * 걷기(걷는 땅과 물러난 병사 되돌리기), 바닥의 고리 그리기. 장면의 `init()`에서 새로 만든다.
 * 병사들의 말 걸기 자리·알림·잔광·동료는 장면이 이 시스템이 돌려준 값으로 맞춘다.
 */
export class BossArenaSystem {
  arena?: Arena;
  closed = false;
  /** 걷히기 시작한 게임 시각 (고리가 흐려진다) */
  fadeAt?: number;
  openedAt = 0;
  /** 결계가 서기 전의 걷는 땅 */
  base?: WalkArea;
  /** 결계 동안 물러난 병사들 (흐려졌다가 걷히면 돌아온다) */
  readonly away = new Set<Npc>();
  private ringGroup?: Phaser.GameObjects.Container;
  private ringBase?: Phaser.GameObjects.Image;
  private ringWisps?: Phaser.GameObjects.Image;
  private ringInner?: Phaser.GameObjects.Image;
  private cachedRadiusKey = '';
  private occluderCache?: Rect[];
  private readonly scratch = new Phaser.Math.Vector2();
  private readonly host: BossArenaHost;

  constructor(host: BossArenaHost) {
    this.host = host;
  }

  /** 결계 자리로 쓸 수 있는 바닥인지: 원래 걸을 수 있고, 출구가 아니고, 건물 그림·나무 뒤에 가려지지 않는 곳 */
  readonly openGround = (x: number, y: number): boolean => {
    const area = this.base ?? this.host.walkArea;
    if (!area.contains(x, y) || findExit(this.host.map, x, y)) return false;
    return !this.occluders().some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  };

  /** 결계가 서기 전의 땅에 걸을 수 있는가 */
  readonly baseContains = (x: number, y: number): boolean => (this.base ?? this.host.walkArea).contains(x, y);

  /** 발이 이 안에 있으면 그림에 몸이 가려지는 사각형들 (건물 그림, 나무 갓). 그림의 아래 끝보다 위쪽만. */
  private occluders(): Rect[] {
    if (this.occluderCache) return this.occluderCache;
    const rects: Rect[] = [];
    for (const o of this.host.scene.children.list) {
      if (!(o instanceof Phaser.GameObjects.Image)) continue;
      const key = o.texture.key;
      if (key !== 'village-buildings' && key !== 'village-props') continue;
      const w = o.displayWidth, h = o.displayHeight;
      // 꽃·덤불처럼 낮은 소품은 몸을 가리지 않는다.
      if (h < 140) continue;
      const inset = key === 'village-props' ? 0.28 : 0.08;
      rects.push({ left: o.x - w / 2 + w * inset, right: o.x + w / 2 - w * inset, top: o.y - h * 0.85, bottom: o.y - 8 });
    }
    return (this.occluderCache = rects);
  }

  /** "보스 등장" 경고와 함께: 결계 자리를 고르고 고리를 번지게 한다. `leaving`은 고른 자리를 받아 물러날 사람들을 돌려준다. */
  open(fixed: Arena | undefined, now: number, leaving: (arena: Arena) => readonly Npc[]): Arena {
    this.base = this.host.walkArea;
    const arena = fixed ? { ...fixed } : chooseArena(this.host.hero, this.host.map.bounds, this.openGround);
    this.arena = arena;
    this.closed = false;
    this.fadeAt = undefined;
    this.openedAt = now;
    this.ensureRingVisuals(arena);
    for (const npc of leaving(arena)) this.away.add(npc);
    return arena;
  }

  /**
   * 보스 결계의 겹겹이 두른 안개 띠·회전 안개 입자·경계선을 CanvasTexture로 1회 구워 두고
   * 매 프레임에는 Container 스케일·회전·알파만 갱신해 CPU 삼각분할(3,300+ 삼각형/프레임)을 제거한다.
   */
  private ensureRingVisuals(arena: Arena): void {
    const scene = this.host.scene;
    const key = `${Math.round(arena.rx)}x${Math.round(arena.ry)}`;
    const baseKey = `boss-arena-base-${key}`;
    const wispKey = `boss-arena-wisp-${key}`;
    const innerKey = `boss-arena-inner-${key}`;

    if (this.cachedRadiusKey !== key) {
      this.cachedRadiusKey = key;
      const scaleTex = 0.5; // 부드러운 안개·빛무리는 0.5x 해상도로 굽고 바이리니어 확대하면 더 매끄럽고 VRAM은 1/4
      const pad = 240;
      const w = Math.ceil((arena.rx * 2 + pad * 2) * scaleTex);
      const h = Math.ceil((arena.ry * 2 + pad * 1.3 * 2) * scaleTex);
      const cx = w / 2, cy = h / 2;
      const rx = arena.rx * scaleTex, ry = arena.ry * scaleTex;

      if (!scene.textures.exists(baseKey)) {
        const tex = scene.textures.createCanvas(baseKey, w, h);
        if (tex) {
          const ctx = tex.getContext();
          for (let band = 0; band < 6; band++) {
            const grow = (28 + band * 34) * scaleTex;
            ctx.strokeStyle = band % 2
              ? `rgba(75, 18, 72, ${(0.46 - band * 0.06).toFixed(3)})`
              : `rgba(42, 11, 58, ${(0.46 - band * 0.06).toFixed(3)})`;
            ctx.lineWidth = 42 * scaleTex;
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx + grow * 0.5, ry + grow * 0.28, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(36, 6, 51, 0.70)';
          ctx.lineWidth = 12 * scaleTex;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx + 3 * scaleTex, ry + 1.5 * scaleTex, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(217, 102, 255, 0.92)';
          ctx.lineWidth = 7 * scaleTex;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          tex.refresh();
        }
      }

      if (!scene.textures.exists(innerKey)) {
        const tex = scene.textures.createCanvas(innerKey, w, h);
        if (tex) {
          const ctx = tex.getContext();
          ctx.strokeStyle = 'rgba(255, 230, 255, 0.78)';
          ctx.lineWidth = 2.5 * scaleTex;
          ctx.beginPath();
          ctx.ellipse(cx, cy, Math.max(4, rx - 7 * scaleTex), Math.max(4, ry - 4 * scaleTex), 0, 0, Math.PI * 2);
          ctx.stroke();
          tex.refresh();
        }
      }

      // 원형 궤도에 안개 구슬 48개를 구워 두고 Container의 scaleY = ry/rx로 타원 회전시킨다.
      const wispSize = Math.ceil((arena.rx * 2 + 120) * scaleTex);
      const wc = wispSize / 2;
      if (!scene.textures.exists(wispKey)) {
        const tex = scene.textures.createCanvas(wispKey, wispSize, wispSize);
        if (tex) {
          const ctx = tex.getContext();
          const count = 48;
          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2;
            const wobble = Math.sin(i * 1.7);
            const dist = (arena.rx + 14 + 8 * wobble) * scaleTex;
            const px = wc + Math.cos(a) * dist;
            const py = wc + Math.sin(a) * dist;
            const rad = (27 + 9 * wobble) * scaleTex;
            const alpha = (0.48 + 0.16 * wobble).toFixed(3);
            ctx.fillStyle = i % 3 === 0 ? `rgba(169, 56, 152, ${alpha})` : `rgba(111, 38, 156, ${alpha})`;
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
          }
          tex.refresh();
        }
      }

      if (!this.ringGroup) {
        this.ringBase = scene.add.image(0, 0, baseKey).setScale(2);
        this.ringWisps = scene.add.image(0, 0, wispKey).setScale(2);
        const wispEllipser = scene.add.container(0, 0, [this.ringWisps]).setScale(1, arena.ry / Math.max(1, arena.rx));
        this.ringInner = scene.add.image(0, 0, innerKey).setScale(2);
        this.ringGroup = scene.add.container(arena.x, arena.y, [this.ringBase, wispEllipser, this.ringInner]).setDepth(-40);
      } else {
        this.ringBase?.setTexture(baseKey);
        this.ringWisps?.setTexture(wispKey);
        this.ringInner?.setTexture(innerKey);
        const wispContainer = this.ringWisps?.parentContainer;
        wispContainer?.setScale(1, arena.ry / Math.max(1, arena.rx));
      }
    }
    this.ringGroup?.setPosition(arena.x, arena.y).setVisible(true);
  }

  /** 경고 동안: 고리 밖에 있으면 안개가 주인공을 고리 안쪽으로 밀어 넣는다(조작은 막지 않는다). */
  pushIn(dt: number): void {
    const arena = this.arena, hero = this.host.hero;
    if (!arena || this.closed || !hero.alive || insideArena(arena, hero.x, hero.y, ARENA.pushInner)) return;
    const to = pushTowardArena(arena, hero.x, hero.y, ARENA.pushSpeed * dt);
    const next = this.host.walkArea.move(hero.x, hero.y, to.x - hero.x, to.y - hero.y, this.scratch);
    hero.placeAt(next.x, next.y);
  }

  /**
   * 보스가 나타나는 순간: 타원 결계가 닫혀 걷는 땅이 고리 안으로 좁아진다. 출구 영역에 투명 벽을 세우지 않는다
   * (이탈은 장면의 exitBlockReason이 막는다). 주인공이 고리 밖에 있었으면 안으로 들이고 그 자리를 돌려준다.
   */
  close(): Point | undefined {
    const arena = this.arena, base = this.base, hero = this.host.hero;
    if (!arena || !base) return undefined;
    let moved: Point | undefined;
    if (!insideArena(arena, hero.x, hero.y) || !base.contains(hero.x, hero.y)) {
      moved = entryPoint(arena, hero.x, hero.y, (x, y) => base.contains(x, y));
      hero.placeAt(moved.x, moved.y);
    }
    this.host.walkArea = base.fenced((x, y) => insideArena(arena, x, y));
    this.closed = true;
    return moved;
  }

  /** 보스를 쓰러뜨리면 결계가 걷힌다: 걷는 땅을 되돌리고, 돌아올 병사들을 돌려준다(장면이 말 걸기 자리를 되살린다). */
  lift(now: number): Npc[] {
    if (!this.arena) return [];
    if (this.base) this.host.walkArea = this.base;
    this.base = undefined;
    this.closed = false;
    this.fadeAt = now;
    const back = [...this.away];
    this.away.clear();
    for (const npc of back) npc.setVisible(true).setAlpha(0);
    return back;
  }

  /**
   * 바닥의 부식 결계 고리. 풀밭·흙길과 확실히 구분되도록 짙은 보라·자홍빛 장막과 선명한 경계선으로 그린다.
   * 경고 동안 번지고, 닫히면 짙어지며, 걷힐 때 흐려진다. 물러나고 돌아오는 병사도 흐려졌다 나타난다.
   */
  draw(time: number, npcs: readonly Npc[]): void {
    const arena = this.arena, group = this.ringGroup;
    if (!arena || !group) return;
    const spread = Math.min(1, (time - this.openedAt) / (BOSS.warningMs * 0.7));
    const fade = this.fadeAt === undefined ? 1 : 1 - (time - this.fadeAt) / ARENA.fadeOutMs;
    for (const npc of npcs) {
      if (this.away.has(npc)) {
        const alpha = Math.max(0, 1 - (time - this.openedAt) / 700);
        npc.setAlpha(alpha).setVisible(alpha > 0);
      } else if (npc.alpha < 1) npc.setAlpha(Math.min(1, npc.alpha + 0.04));
    }
    if (fade <= 0) {
      for (const npc of npcs) if (!this.away.has(npc) && npc.alpha < 1) npc.setAlpha(1);
      group.setVisible(false);
      this.arena = undefined;
      return;
    }
    const strength = (this.closed ? 1 : 0.6 + 0.25 * spread) * fade;
    const scale = 0.35 + 0.65 * (1 - (1 - spread) ** 3);
    const pulse = 0.72 + 0.28 * Math.sin(time / 180);
    group.setPosition(arena.x, arena.y).setScale(scale).setAlpha(strength).setVisible(true);
    this.ringWisps?.setRotation(time / 8000);
    this.ringInner?.setAlpha(pulse);
  }
}
