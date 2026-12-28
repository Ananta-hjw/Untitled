import Phaser from 'phaser';
import { DEPTH_UI } from '../config';
import type { GameMap } from '../world/maps';
import type { QuestMarker } from '../story/quests';
import { MARKER_STYLE } from '../entities/Npc';
import { mapPreview, type MapPreview } from './mapPreview';
import { exitPoint } from '../world/mapNavigation';
import { bakeTexture } from '../world/bakedTexture';
import { discStrip } from './discStrip';

/** 화면에 그리는 지름(px)과 그림을 굽는 배율 (선명하게 두 배로 굽는다) */
const SIZE = 150;
const RES = 2;
/** 미니맵 반지름에 담기는 월드 거리 */
const VIEW_RADIUS = 720;
/** 다시 놓는 간격(실제 시간 ms). 그림을 새로 올리지 않고 자리만 옮긴다. */
const REDRAW_MS = 100;
const SCALE = (SIZE / 2) / VIEW_RADIUS;
const RADIUS = SIZE / 2;
/** 땅이 보이는 반지름. 가장자리는 테두리가 덮는다. */
const GROUND_RADIUS = RADIUS - 2;
const GROUND_ROWS = 25;

const GROUND_KEY = 'minimap-ground';
const MARKS_KEY = 'minimap-marks';
/** 표시 한 칸(굽는 크기) */
const CELL = 64;

export interface MinimapDot { x: number; y: number; marker?: QuestMarker }

/**
 * 오른쪽 위의 둥근 미니맵. 플레이어를 가운데 두고 주변 지형, 건물, 나무, 출구, 마을 사람, 몬스터를 보여 준다.
 * 퀘스트 표시(!, ?)가 있는 사람은 미니맵 밖에 있어도 가장자리에 방향을 알려 준다.
 *
 * 땅은 맵에 들어올 때 한 번만 굽고 둥글게 잘라 낸 그림의 보이는 자리만 민다(discStrip). 점과 표시는 구워 둔
 * 그림을 돌려 쓴다. 예전에는 캔버스에 새로 그려 GPU에 올렸는데, 움직이는 동안 0.15초마다 멈칫하는 원인이었다.
 */
export class Minimap {
  private readonly backdrop: Phaser.GameObjects.Image;
  private readonly ground: Phaser.GameObjects.Rope;
  private readonly view: Phaser.GameObjects.Container;
  private readonly image: Phaser.GameObjects.Image;
  private readonly title: Phaser.GameObjects.Text;
  private readonly marks: Phaser.GameObjects.Image[] = [];
  private exits: ReadonlyArray<{ x: number; y: number }> = [];
  private readonly preview: MapPreview;
  private used = 0;
  private elapsed = REDRAW_MS;
  private drawnOnce = false;

  constructor(private readonly scene: Phaser.Scene, private readonly map: GameMap) {
    this.preview = mapPreview(scene, map);
    this.readMap();
    bakeMarks(scene);
    this.backdrop = scene.add.image(0, 0, MARKS_KEY, 'backdrop').setDisplaySize(SIZE, SIZE);
    this.ground = scene.add.rope(0, 0, GROUND_KEY, undefined, Array.from({ length: GROUND_ROWS }, (_, y) => ({ x: 0, y })), false);
    this.view = scene.add.container(0, 0, [this.backdrop, this.ground]).setScrollFactor(0).setDepth(DEPTH_UI + 4).setName('minimap-view');
    this.image = scene.add.image(0, 0, MARKS_KEY, 'rim').setDisplaySize(SIZE, SIZE).setScrollFactor(0).setDepth(DEPTH_UI + 4);
    this.title = scene.add.text(0, 0, map.name, {
      fontFamily: 'system-ui, "Noto Sans KR", sans-serif', fontSize: '15px', fontStyle: 'bold',
      color: '#f5ead2', stroke: '#1a1008', strokeThickness: 4,
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(DEPTH_UI + 5).setResolution(2);
  }

  /** 미니맵을 누르면 부른다 (전체 지도를 연다). */
  onTap(callback: () => void): void {
    this.image.setInteractive({ useHandCursor: true }).on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, callback);
  }

  /** 지름길이 열려 맵 그림이나 출구가 바뀌었다 (맵 미리보기를 다시 그린 뒤에 부른다). */
  mapChanged(): void {
    this.readMap();
    this.ground.setTexture(GROUND_KEY);
    this.elapsed = REDRAW_MS;
  }

  private readMap(): void {
    const { scene, map } = this;
    this.exits = map.exits.map(exit => exitPoint(map, exit));
    bakeGround(scene, map, this.preview);
  }

  /** 미니맵 가운데 위치(화면 좌표) */
  layout(cx: number, cy: number): void {
    this.view.setPosition(cx, cy);
    this.image.setPosition(cx, cy);
    this.title.setPosition(cx, cy + SIZE / 2 + 2);
  }

  /** 미니맵 아래 끝(화면 좌표). 퀘스트 목록을 그 아래에 둔다. */
  get bottom(): number {
    return this.title.y + 20;
  }

  /** collect는 다시 놓을 때만 부른다 (매 프레임 배열을 만들지 않게). */
  update(realDelta: number, player: { x: number; y: number }, collect: () => { npcs: MinimapDot[]; enemies: MinimapDot[]; glows?: MinimapDot[] }, paused = false): void {
    if (paused && this.drawnOnce) return;
    this.elapsed += realDelta;
    if (this.elapsed < REDRAW_MS) return;
    this.elapsed = 0;
    this.drawnOnce = true;
    const { npcs, enemies, glows = [] } = collect();
    this.slideGround(player);
    this.used = 0;
    for (const exit of this.exits) this.dot('exit', exit, player, Math.atan2(exit.y - player.y, exit.x - player.x));
    for (const e of enemies) this.dot('enemy', e, player);
    for (const n of npcs) this.dot('npc', n, player);
    for (const n of npcs) if (n.marker) this.pinned(`marker-${n.marker}`, n, player, 11, -9);
    // 쓰러진 자리에 남은 잔광 (story/afterglow.ts)
    for (const g of glows) this.pinned('glow', g, player, 8);
    for (let i = this.used; i < this.marks.length; i++) this.marks[i]!.setVisible(false);
  }

  /** 땅 그림에서 플레이어 둘레만 보이게 민다. 맵 밖은 바탕색으로 남는다. */
  private slideGround(player: { x: number; y: number }): void {
    const { ground, preview: { bounds: b } } = this, { u0, v0, u1, v1 } = ground.frame;
    discStrip(ground.vertices, ground.uv, GROUND_RADIUS, {
      left: (b.left - player.x) * SCALE, top: (b.top - player.y) * SCALE,
      right: (b.right - player.x) * SCALE, bottom: (b.bottom - player.y) * SCALE,
    }, { left: u0, top: v0, right: u1, bottom: v1 });
    // 좌표를 직접 넣었으니 Rope가 자기 점으로 다시 계산하지 않게 한다.
    ground.dirty = false;
  }

  /** 제자리에 놓는다. 미니맵 밖이면 보이지 않는다. */
  private dot(frame: string, at: { x: number; y: number }, player: { x: number; y: number }, rotation = 0): void {
    const x = (at.x - player.x) * SCALE, y = (at.y - player.y) * SCALE;
    if (x * x + y * y < GROUND_RADIUS * GROUND_RADIUS) this.mark(frame, x, y, rotation);
  }

  /** 미니맵 밖이면 가장자리에 붙인다. */
  private pinned(frame: string, at: { x: number; y: number }, player: { x: number; y: number }, margin: number, lift = 0): void {
    const x = (at.x - player.x) * SCALE, y = (at.y - player.y) * SCALE + lift, d = Math.hypot(x, y), edge = RADIUS - margin;
    const pull = d > edge ? edge / d : 1;
    this.mark(frame, x * pull, y * pull, 0);
  }

  private mark(frame: string, x: number, y: number, rotation: number): void {
    let mark = this.marks[this.used];
    if (!mark) {
      mark = this.scene.add.image(0, 0, MARKS_KEY, frame).setScale(1 / RES);
      this.marks.push(mark);
      this.view.add(mark);
    }
    this.used++;
    mark.setFrame(frame).setPosition(x, y).setRotation(rotation).setVisible(true);
  }
}

/** 이 맵의 땅을 미니맵 크기로 줄여 굽는다 (맵에 들어올 때와 맵 그림이 바뀔 때 한 번) */
function bakeGround(scene: Phaser.Scene, map: GameMap, art: MapPreview): void {
  const { bounds: b } = art, k = SCALE * RES;
  const width = Math.max(1, Math.round((b.right - b.left) * k)), height = Math.max(1, Math.round((b.bottom - b.top) * k));
  if (scene.textures.exists(GROUND_KEY)) scene.textures.remove(GROUND_KEY);
  bakeTexture(scene.textures, GROUND_KEY, width, height, ctx => {
    ctx.drawImage(scene.textures.get(art.key).getSourceImage() as CanvasImageSource, 0, 0, art.width, art.height, 0, 0, width, height);
    const { localShortcut: shortcut } = map;
    if (!shortcut) return;
    ctx.strokeStyle = '#c6dba2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo((shortcut.from.x - b.left) * k, (shortcut.from.y - b.top) * k);
    ctx.lineTo((shortcut.to.x - b.left) * k, (shortcut.to.y - b.top) * k);
    ctx.stroke();
  });
}

/** 바탕, 테두리(가운데 플레이어 점 포함), 점과 퀘스트 표시를 한 장에 굽는다 (게임을 켜고 한 번) */
function bakeMarks(scene: Phaser.Scene): void {
  if (scene.textures.exists(MARKS_KEY)) return;
  const size = SIZE * RES, r = size / 2, markers = Object.keys(MARKER_STYLE) as QuestMarker[];
  const cells = ['enemy', 'npc', 'glow', 'exit', ...markers.map(m => `marker-${m}`)], rows = Math.floor(size / CELL);
  const texture = scene.textures.createCanvas(MARKS_KEY, size * 2 + Math.ceil(cells.length / rows) * CELL, size);
  if (!texture) return;
  const ctx = texture.context;

  texture.add('backdrop', 0, 0, 0, size, size);
  ctx.fillStyle = '#2c3a22';
  ctx.beginPath();
  ctx.arc(r, r, r - 4, 0, Math.PI * 2);
  ctx.fill();

  texture.add('rim', 0, size, 0, size, size);
  ctx.beginPath();
  ctx.arc(size + r, r, r - 4, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#e8c37a';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(size + r, r, r - 1, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1a1008';
  ctx.stroke();
  bakeDot(ctx, size + r, r, 10, '#5ec8ff', '#ffffff', 4);

  cells.forEach((name, i) => {
    const left = size * 2 + Math.floor(i / rows) * CELL, top = i % rows * CELL, x = left + CELL / 2, y = top + CELL / 2;
    texture.add(name, 0, left, top, CELL, CELL);
    if (name === 'enemy') bakeDot(ctx, x, y, 7, '#ff5a4a');
    else if (name === 'npc') bakeDot(ctx, x, y, 6, '#f5ead2');
    else if (name === 'glow') {
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 230, 160, 0.35)';
      ctx.fill();
      bakeDot(ctx, x, y, 8, '#fffbea', '#e8c37a', 3);
    } else if (name === 'exit') bakeArrow(ctx, x, y);
    else bakeMarker(ctx, x, y, markers[i - 4]!);
  });
  texture.refresh();
}

function bakeDot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string, stroke = '#1a1008', line = 3): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

/** 출구: 오른쪽을 보는 노란 화살표 (놓을 때 바깥쪽으로 돌린다) */
function bakeArrow(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#ffd23f';
  ctx.strokeStyle = '#1a1008';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 14, y); ctx.lineTo(x - 8, y - 11); ctx.lineTo(x - 8, y + 11); ctx.closePath();
  ctx.stroke(); ctx.fill();
}

function bakeMarker(ctx: CanvasRenderingContext2D, x: number, y: number, marker: QuestMarker): void {
  const { text, color } = MARKER_STYLE[marker];
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#1a1008';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
