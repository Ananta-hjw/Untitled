import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { MAPS, isIndoorMap, type GameMap, type MapExit, type MapId, type Point } from '../world/maps';
import { CARDINAL, exitDirection, exitPoint, type Cardinal } from '../world/mapNavigation';
import { REGIONS, ROUTES, regionOf, type Region, type RegionId } from '../world/worldMap';
import { mapPreview, type MapPreview } from './mapPreview';
import { MENU_COLOR, drawMenuFrame, menuButton, placeMenuButton } from './menuSkin';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const DEPTH = DEPTH_UI + 50;
interface Label { text: Phaser.GameObjects.Text; point: Point; direction?: Cardinal; target?: MapId; boat?: boolean; caption?: string; planned?: boolean }
interface Dots { npcs: Point[]; enemies: Point[]; objective?: Point & { caption: string } }
type MapViewMode = 'current' | 'overview';

const TOTAL_PLAYABLE_REGIONS = REGIONS.filter(r => r.mapId).length;
/** 바다·강을 배로 건너는 연결(점선으로 표시) */
const BOAT_LINKS: ReadonlyArray<readonly [RegionId, RegionId]> = [
  ['ferry-village', 'mist-island'],
  ['ferry-village', 'east-bank'],
];

/** Actual current-map art, plus a full journey route overview tab. Opening pauses gameplay; it never travels on click. */
export class WorldMap {
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly image: Phaser.GameObjects.Image;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly subtitle: Phaser.GameObjects.Text;
  private readonly currentTab: Phaser.GameObjects.Text;
  private readonly overviewTab: Phaser.GameObjects.Text;
  private readonly closeButton: Phaser.GameObjects.Text;
  private readonly compass: Phaser.GameObjects.Text;
  private readonly objective: Phaser.GameObjects.Text;
  private readonly here: Phaser.GameObjects.Arc;
  private readonly legend: Phaser.GameObjects.Text[];
  private readonly overviewLegend: Phaser.GameObjects.Text[];
  private readonly overviewLabels: Map<RegionId, Phaser.GameObjects.Text> = new Map();
  private readonly labels: Label[] = [];
  private readonly preview: MapPreview;
  private open = false;
  private viewMode: MapViewMode = 'current';
  private width = 0;
  private player: Point = { x: 0, y: 0 };
  private dots: Dots = { npcs: [], enemies: [] };
  private blocked: boolean | ReadonlySet<MapId> = false;
  private blockNote = '';
  private visited: ReadonlySet<RegionId> = new Set();
  private mapRect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(private readonly scene: Phaser.Scene, private readonly map: GameMap, private readonly onClose: () => void) {
    this.preview = mapPreview(scene, map);
    this.shade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x080604, .82).setOrigin(0).setScrollFactor(0).setDepth(DEPTH);
    this.shade.setInteractive().on('pointerup', () => this.close());
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    this.image = scene.add.image(0, 0, this.preview.key, this.preview.frame).setOrigin(0).setScrollFactor(0).setDepth(DEPTH + 2);
    // Inspecting the map should not accidentally dismiss it.
    this.image.setInteractive();
    this.marks = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 3);
    this.title = this.text(map.name, 30, MENU_COLOR.ink);
    this.subtitle = this.text('현재 지역 전체 · 파란 점이 내 위치입니다', 16, MENU_COLOR.muted);
    this.currentTab = menuButton(scene, DEPTH + 5, '현재 지역', () => this.setView('current'), 17);
    this.overviewTab = menuButton(scene, DEPTH + 5, '전체 여정 지도', () => this.setView('overview'), 17);
    this.closeButton = menuButton(scene, DEPTH + 5, '닫기 ×', () => this.close(), 19);
    this.compass = this.text('북 ↑', 16, MENU_COLOR.gold).setPadding(8, 5).setBackgroundColor('#231c17');
    this.here = scene.add.circle(0, 0, 7, 0x67d6ff).setStrokeStyle(2.5, 0xffffff).setScrollFactor(0).setDepth(DEPTH + 6);
    this.objective = this.text('', 15, '#e2d4ff').setOrigin(.5, 1).setPadding(6, 4).setBackgroundColor('#272034');
    if (map.id === 'ferry-village') {
      for (const [caption, x, y] of [['윗선착장', 3520, 1040], ['아래 선착장', 3520, 2110]] as const) {
        this.labels.push({ point: { x, y }, text: this.text(caption, 15, '#bde9e9').setOrigin(.5, 0).setStroke('#17120e', 4) });
      }
    }
    this.legend = [this.text('● 내 위치', 16, '#67d6ff'), this.text('● 마을 사람', 16, '#f8edce'),
      this.text('● 몬스터', 16, '#ff8a78'), this.text('◆ 연결 통로', 16, '#f3c568')];
    this.overviewLegend = [
      this.text('● 현재 지역', 16, '#67d6ff'),
      this.text('● 방문한 지역', 16, '#f3c568'),
      this.text('○ 이어진 미탐험 길', 16, '#9c9b8a'),
    ];
    for (const r of REGIONS) {
      this.overviewLabels.set(r.id, this.text(r.name, 13, '#f6ebd2').setOrigin(.5, 0).setStroke('#14100c', 4));
    }
    for (const building of map.buildings) {
      if (building.label) this.labels.push({ point: building,
        text: this.text(building.label, 16, '#fff4dd').setOrigin(.5, 0).setStroke('#17120e', 4) });
    }
    for (const prop of map.props) {
      if (prop.label) this.labels.push({ point: prop,
        text: this.text(prop.label, 15, '#fff4dd').setOrigin(.5, 0).setStroke('#17120e', 4) });
    }
    for (const exit of map.exits) this.addExit(exit);
    if (isIndoorMap(map)) {
      for (const spot of map.interactables) if (spot.enter && spot.enter.to in MAPS) {
        this.addPassage(spot, spot.enter.to as MapId, 'south');
      }
    }
    this.setVisible(false);
  }

  get isOpen(): boolean { return this.open; }
  get mode(): MapViewMode { return this.viewMode; }

  setView(mode: MapViewMode): void {
    if (this.viewMode === mode) return;
    this.viewMode = mode;
    if (this.open) this.draw();
  }

  addExit(exit: MapExit): void {
    const point = exitPoint(this.map, exit);
    this.addPassage(point, exit.to, exitDirection(this.map, point), exit.shortcut);
  }

  private addPassage(point: Point, target: MapId, direction: Cardinal, shortcut = false): void {
    this.labels.push({ point, direction, target,
      text: this.text(`${CARDINAL[direction].arrow} ${MAPS[target].name}${shortcut ? ' 지름길' : ''}`, 17, '#ffe2a0')
        .setPadding(8, 5).setBackgroundColor('#231c17').setVisible(this.open && this.viewMode === 'current') });
  }
  setBoats(boats: readonly (Point & { target: MapId })[]): void {
    for (let i = this.labels.length - 1; i >= 0; i--) {
      if (this.labels[i].boat) this.labels.splice(i, 1)[0].text.destroy();
    }
    for (const point of boats) {
      this.labels.push({ point, target: point.target, direction: 'south', boat: true, caption: `${MAPS[point.target].name}행`,
        text: this.text('', 17, '#ffe2a0').setPadding(8, 5).setBackgroundColor('#231c17') });
    }
  }

  /** 아직 갈 수 없지만 지도로 알게 된 길 (3장 렌의 큰 길 지도): 잠긴 길처럼 회색으로 그린다. 한 번만 단다. */
  setPlannedRoad(point: Point, caption: string): void {
    if (this.labels.some(l => l.planned)) return;
    this.labels.push({ point, direction: 'south', planned: true, caption,
      text: this.text(`◆ ${caption} · 아직 갈 수 없음`, 16, '#b6b4a6').setPadding(8, 5).setBackgroundColor('#231c17').setVisible(this.open && this.viewMode === 'current') });
  }

  show(player: Point, dots: Dots, blocked: boolean | ReadonlySet<MapId> = false, blockNote = '', visited?: ReadonlySet<RegionId>): void {
    this.player = { x: player.x, y: player.y };
    this.dots = dots; this.blocked = blocked; this.blockNote = blockNote;
    const hereRegion = regionOf(this.map.id);
    this.visited = visited && visited.size > 0 ? new Set([...visited, hereRegion]) : new Set([hereRegion]);
    this.open = true; this.setVisible(true); this.draw();
  }
  close(): void {
    if (!this.open) return;
    this.open = false; this.setVisible(false); this.onClose();
  }
  layout(width: number): void {
    this.width = width;
    this.shade.setSize(width, VIEW_HEIGHT);
    if (this.shade.input) this.shade.input.hitArea.setSize(width, VIEW_HEIGHT);
    if (this.open) this.draw();
  }
  update(realTime: number): void { if (this.open) this.here.setScale(1 + .18 * Math.abs(Math.sin(realTime / 350))); }

  private project(point: Point): Point {
    const b = this.preview.bounds, r = this.mapRect;
    return { x: r.x + (point.x - b.left) / (b.right - b.left) * r.w,
      y: r.y + (point.y - b.top) / (b.bottom - b.top) * r.h };
  }
  private draw(): void {
    const width = this.width || this.scene.scale.gameSize.width;
    const panelW = Math.min(width - 48, 1180), left = (width - panelW) / 2;
    drawMenuFrame(this.panel, left, 26, panelW, 668);
    this.panel.lineStyle(1, 0x574737).lineBetween(left + 28, 118, left + panelW - 28, 118);
    this.title.setPosition(left + 28, 44);
    this.subtitle.setPosition(left + 29, 86);
    placeMenuButton(this.panel, this.closeButton, left + panelW - 82, 72, 108, 42, 'quiet');
    placeMenuButton(this.panel, this.overviewTab, left + panelW - 216, 72, 140, 42, this.viewMode === 'overview' ? 'selected' : 'quiet');
    placeMenuButton(this.panel, this.currentTab, left + panelW - 352, 72, 112, 42, this.viewMode === 'current' ? 'selected' : 'quiet');

    if (this.viewMode === 'overview') {
      this.drawOverview(width, panelW, left);
      return;
    }
    this.drawCurrent(width, panelW);
  }

  private drawCurrent(width: number, panelW: number): void {
    this.image.setVisible(true);
    this.compass.setVisible(true);
    for (const t of this.legend) t.setVisible(true);
    for (const l of this.labels) l.text.setVisible(true);
    for (const t of this.overviewLegend) t.setVisible(false);
    for (const t of this.overviewLabels.values()) t.setVisible(false);

    this.title.setText(this.map.name);
    const fit = Math.min((panelW - 60) / this.preview.width, 494 / this.preview.height);
    const w = this.preview.width * fit, h = this.preview.height * fit;
    this.mapRect = { x: (width - w) / 2, y: 134 + (494 - h) / 2, w, h };
    const r = this.mapRect;
    this.image.setPosition(r.x, r.y).setDisplaySize(w, h);
    this.compass.setPosition(r.x + 10, r.y + 10);
    const g = this.marks.clear().lineStyle(2, 0x9d774b, .85).strokeRect(r.x - 1, r.y - 1, w + 2, h + 2);
    const dot = (point: Point, color: number, size: number) => {
      const p = this.project(point);
      g.fillStyle(0x10190f, .8).fillCircle(p.x, p.y, size + 2).fillStyle(color).fillCircle(p.x, p.y, size);
    };
    const shortcut = this.map.localShortcut;
    if (shortcut) {
      const from = this.project(shortcut.from), to = this.project(shortcut.to);
      g.lineStyle(3, 0xc6dba2, .95).lineBetween(from.x, from.y, to.x, to.y);
      dot(shortcut.from, 0xc6dba2, 4);
      dot(shortcut.to, 0xc6dba2, 4);
    }
    for (const point of this.dots.enemies) dot(point, 0xff8a78, 3.5);
    for (const point of this.dots.npcs) dot(point, 0xf8edce, 3.5);
    for (const label of this.labels) {
      const p = this.project(label.point), t = label.text;
      if (!label.direction) { t.setPosition(p.x, p.y + 5); continue; }
      const locked = label.planned || (typeof this.blocked === 'boolean' ? this.blocked : !!label.target && this.blocked.has(label.target));
      dot(label.point, locked ? 0x9c9b8a : 0xf3c568, 5);
      t.setColor(locked ? '#b6b4a6' : '#ffe2a0');
      if (label.boat) t.setText(`◆ ${label.caption}${locked ? ' · 잠김' : ''}`);
      const dir = label.direction;
      t.setOrigin(dir === 'east' ? 1 : dir === 'west' ? 0 : .5, dir === 'north' ? 0 : dir === 'south' ? 1 : .5)
        .setPosition(p.x + (dir === 'east' ? -14 : dir === 'west' ? 14 : 0), p.y + (dir === 'north' ? 14 : dir === 'south' ? -14 : 0));
      // Keep destination text readable even for exits at the edge of an irregular room.
      const box = t.getBounds();
      t.x += Math.max(0, r.x + 5 - box.left) - Math.max(0, box.right - r.x - r.w + 5);
      t.y += Math.max(0, r.y + 5 - box.top) - Math.max(0, box.bottom - r.y - r.h + 5);
    }
    const target = this.dots.objective;
    this.objective.setVisible(!!target);
    if (target) {
      const marker = this.project(target);
      dot(target, 0xc5abff, 5.5);
      this.objective.setText(`◆ ${target.caption}`);
      this.objective.setPosition(Phaser.Math.Clamp(marker.x, r.x + this.objective.width / 2, r.x + r.w - this.objective.width / 2),
        Math.max(r.y + this.objective.height + 5, marker.y - 10));
    }
    const p = this.project(this.player); this.here.setPosition(p.x, p.y);
    const positions = [-220, -80, 65, 210];
    this.legend.forEach((text, i) => text.setPosition(width / 2 + positions[i], 652).setOrigin(.5));
    const hasBlocked = typeof this.blocked === 'boolean' ? this.blocked : this.blocked.size > 0;
    this.subtitle.setText(hasBlocked
      ? `현재 지역 전체 · ${this.blockNote || '습격 중에는 마을 밖 사냥터로 나갈 수 없습니다'}`
      : '현재 지역 전체 · 파란 점이 내 위치입니다');
  }

  /** 전체 여정 노선도: 방문한 지역과 인접 미탐험 연결을 한눈에 보여 준다(숨은 구역 표시는 넣지 않는다). */
  private drawOverview(width: number, panelW: number, left: number): void {
    this.image.setVisible(false);
    this.compass.setVisible(false);
    this.objective.setVisible(false);
    for (const t of this.legend) t.setVisible(false);
    for (const l of this.labels) l.text.setVisible(false);
    for (const t of this.overviewLegend) t.setVisible(true);
    for (const t of this.overviewLabels.values()) t.setVisible(false);

    const hereId = regionOf(this.map.id);
    const byId = new Map<RegionId, Region>(REGIONS.map(r => [r.id, r]));
    const visited = this.visited;
    // 방문한 지역 + 방문 지역과 직접 이어진 아직 못 간 길 1칸(mapId 있는 지역만)
    const shown = new Set<RegionId>(visited);
    for (const [a, b] of [...ROUTES, ...BOAT_LINKS]) {
      if (visited.has(a) && byId.get(b)?.mapId) shown.add(b);
      if (visited.has(b) && byId.get(a)?.mapId) shown.add(a);
    }

    const list = [...shown].map(id => byId.get(id)!).filter(Boolean);
    const boxX = left + 30, boxY = 136, boxW = panelW - 60, boxH = 486;
    const g = this.marks.clear();
    g.fillStyle(0x161b18, 0.92).fillRoundedRect(boxX, boxY, boxW, boxH, 8);
    g.lineStyle(2, 0x9d774b, 0.78).strokeRoundedRect(boxX, boxY, boxW, boxH, 8);

    // 좌표 투영 (여백을 두고 모든 표시 노드가 깔끔히 들어오도록)
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const r of list) {
      if (r.gx < minX) minX = r.gx; if (r.gx > maxX) maxX = r.gx;
      if (r.gy < minY) minY = r.gy; if (r.gy > maxY) maxY = r.gy;
    }
    const spanX = Math.max(2, maxX - minX);
    const spanY = Math.max(2, maxY - minY);
    const padX = 76, padY = 64;
    const stepX = Math.min(115, (boxW - padX * 2) / spanX);
    const stepY = Math.min(105, (boxH - padY * 2) / spanY);
    const originX = boxX + boxW / 2 - ((minX + maxX) / 2) * stepX;
    const originY = boxY + boxH / 2 - ((minY + maxY) / 2) * stepY;
    const pos = (r: Region): Point => ({ x: originX + r.gx * stepX, y: originY + r.gy * stepY });

    // 육로 연결선
    for (const [aId, bId] of ROUTES) {
      if (!shown.has(aId) || !shown.has(bId)) continue;
      const a = byId.get(aId)!, b = byId.get(bId)!;
      const bothVisited = visited.has(aId) && visited.has(bId);
      const pa = pos(a), pb = pos(b);
      g.lineStyle(bothVisited ? 3 : 2, bothVisited ? 0xd2b378 : 0x5c635c, bothVisited ? 0.85 : 0.45);
      g.lineBetween(pa.x, pa.y, pb.x, pb.y);
    }
    // 배 연결선(점선 느낌의 푸른 선)
    for (const [aId, bId] of BOAT_LINKS) {
      if (!shown.has(aId) || !shown.has(bId)) continue;
      const a = byId.get(aId)!, b = byId.get(bId)!;
      const pa = pos(a), pb = pos(b);
      const steps = 6;
      g.lineStyle(2.5, 0x6ec3de, visited.has(aId) && visited.has(bId) ? 0.8 : 0.35);
      for (let i = 0; i < steps; i += 2) {
        const t0 = i / steps, t1 = (i + 1) / steps;
        g.lineBetween(pa.x + (pb.x - pa.x) * t0, pa.y + (pb.y - pa.y) * t0, pa.x + (pb.x - pa.x) * t1, pa.y + (pb.y - pa.y) * t1);
      }
    }

    // 지역 노드 및 이름표 (지역이 많아 간격이 좁아지면 위·아래로 엇갈려 겹침을 줄인다)
    const compact = list.length >= 16;
    const dense = stepX < 74;
    for (const r of list) {
      const p = pos(r);
      const isHere = r.id === hereId;
      const isVisited = visited.has(r.id);
      if (isHere) {
        g.fillStyle(0x67d6ff, 0.24).fillCircle(p.x, p.y, 17);
        this.here.setPosition(p.x, p.y);
      } else if (isVisited) {
        g.fillStyle(0x231d15, 0.95).fillCircle(p.x, p.y, 9);
        g.lineStyle(2.5, 0xf3c568, 0.95).strokeCircle(p.x, p.y, 9);
        g.fillStyle(0xf3c568, 0.95).fillCircle(p.x, p.y, 4.5);
      } else {
        g.fillStyle(0x1b201d, 0.95).fillCircle(p.x, p.y, 7);
        g.lineStyle(2, 0x8a8c7f, 0.7).strokeCircle(p.x, p.y, 7);
      }
      const above = dense && Math.abs(r.gx) % 2 === 1;
      const label = this.overviewLabels.get(r.id)!;
      label.setFontSize(dense ? '10px' : compact ? '11px' : '13px')
        .setOrigin(.5, above ? 1 : 0)
        .setText(isVisited ? r.name : '?')
        .setColor(isHere ? '#9de7ff' : isVisited ? '#f6ebd2' : '#96988c');
      const halfW = label.width / 2;
      const lx = Phaser.Math.Clamp(p.x, boxX + 8 + halfW, boxX + boxW - 8 - halfW);
      const ly = above ? p.y - (isHere ? 15 : 11) : p.y + (isHere ? 14 : 11);
      label.setPosition(lx, ly).setVisible(true);
    }

    const hereName = byId.get(hereId)?.name ?? this.map.name;
    this.title.setText('에르다인 여정 지도');
    this.subtitle.setText(`방문한 지역 ${visited.size} / ${TOTAL_PLAYABLE_REGIONS} · 현재 위치: ${hereName}`);
    const legendX = [-190, 0, 195];
    this.overviewLegend.forEach((t, i) => t.setPosition(width / 2 + legendX[i], 652).setOrigin(.5));
  }

  private setVisible(visible: boolean): void {
    for (const object of [this.shade, this.panel, this.image, this.marks, this.title, this.subtitle,
      this.currentTab, this.overviewTab, this.closeButton, this.compass, this.here, this.objective,
      ...this.legend, ...this.overviewLegend, ...this.labels.map(l => l.text), ...this.overviewLabels.values()]) object.setVisible(visible);
  }
  private text(content: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.scene.add.text(0, 0, content, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color, resolution: 2 })
      .setScrollFactor(0).setDepth(DEPTH + 5);
  }
}
