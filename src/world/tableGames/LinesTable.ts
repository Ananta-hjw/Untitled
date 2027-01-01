// 16장 메인 2 「세 줄이 만나는 곳」의 화면 (규칙은 story/threeLines.ts). 다른 짐승의 흔적을 치우고, 남은 줄 셋을 돌려 한 점에 모은다.
import type Phaser from 'phaser';
import type { StageGameHost } from '../../scenes/game/GameContext';
import { LINES_TABLE_TEXT } from '../../story/chapterSixteen';
import { HEADINGS, MAP_ASPECT, MEETING_POINT, ThreeLines, headingVector, type Trace, type TraceId } from '../../story/threeLines';
import { MENU_COLOR } from '../../ui/menuSkin';
import type { Point } from '../maps';
import { traceMapImage } from './tableMap';
import { TABLE, TableGame } from './TableGame';

const MAP = { x: -430, y: -250, w: 760, h: 760 / MAP_ASPECT } as const;
/** 두루마리 원화의 왼쪽 위 돌 더미가 세 줄이 만나는 자리(MEETING_POINT)에 오도록 놓는다 */
const SCROLL = { x: -374, y: -242, w: 800, h: 410 } as const;
const REVEAL_MS = 1800;
const COLORS: Readonly<Record<TraceId, number>> = { tracks: 0x7a2f22, claws: 0x2f5470, notebook: 0x4f6b2c, frame: 0x6a4a78 };
const place = ({ x, y }: Point): Point => ({ x: MAP.x + x * MAP.w, y: MAP.y + y * MAP.h });

export class LinesTable extends TableGame {
  readonly lines = new ThreeLines();
  private readonly drawing: Phaser.GameObjects.Graphics;
  private readonly chips: ReadonlyMap<TraceId, Phaser.GameObjects.Text>;
  private readonly name: Phaser.GameObjects.Text;
  private readonly about: Phaser.GameObjects.Text;
  private readonly act: { readonly dismiss: Phaser.GameObjects.Text; readonly turn: Phaser.GameObjects.Text };
  private picked: Trace;

  constructor(host: StageGameHost, private readonly done: () => void) {
    super(host, 'lines-table', '펼친 지도', '흔적을 하나씩 눌러 모양을 살피고, 다른 놈의 것 하나를 치운다');
    const { scene } = host;
    this.add(traceMapImage(scene, SCROLL));
    this.drawing = this.add(scene.add.graphics());
    this.chips = new Map(this.lines.traces.map((trace, i) => {
      const at = place(trace.at);
      return [trace.id, this.button(`${i + 1}`, at.x, at.y, 44, 44, () => this.pick(trace))] as const;
    }));
    this.name = this.text(-420, 158, '', 20, MENU_COLOR.gold, true).setOrigin(0, 0.5);
    this.about = this.text(-420, 190, '', 18).setOrigin(0, 0.5);
    this.act = {
      dismiss: this.button('다른 놈의 것', 0, TABLE.height / 2 - 40, 220, 50, () => this.dismiss(), true),
      turn: this.button('줄 돌리기', 0, TABLE.height / 2 - 40, 220, 50, () => this.turn(), true),
    };
    this.showButton(this.act.turn, false);
    this.picked = this.lines.traces[0]!;
    this.pick(this.picked);
  }

  private pick(trace: Trace): void {
    this.picked = trace;
    this.draw();
  }

  private dismiss(): void {
    if (!this.lines.dismiss(this.picked.id)) {
      this.host.cue('bad');
      this.note(LINES_TABLE_TEXT.wrong);
      return;
    }
    this.host.cue('good');
    this.note(LINES_TABLE_TEXT.sorted);
    this.showButton(this.chips.get(this.picked.id)!, false);
    this.showButton(this.act.dismiss, false);
    this.showButton(this.act.turn, true);
    this.pick(this.lines.traces[0]!);
  }

  private turn(): void {
    this.lines.turn(this.picked.id);
    this.draw();
    if (!this.lines.done) return;
    this.note('세 줄이 한 점에서 만난다');
    this.solve(REVEAL_MS, this.done);
  }

  private draw(): void {
    const { lines, picked } = this, g = this.drawing.clear();
    for (const { id, at } of lines.traces) {
      const from = place(at), chosen = id === picked.id;
      if (lines.sorted) {
        const way = headingVector(lines.heading(id)), reach = edge(from, way);
        g.lineStyle(chosen ? 6 : 4, COLORS[id], lines.done || lines.fits(id) || chosen ? 1 : 0.7).lineBetween(from.x, from.y, from.x + way.x * reach, from.y + way.y * reach);
        const tip = { x: from.x + way.x * 58, y: from.y + way.y * 58 };
        g.fillStyle(COLORS[id]).fillTriangle(tip.x + way.x * 16, tip.y + way.y * 16, tip.x - way.y * 10, tip.y + way.x * 10, tip.x + way.y * 10, tip.y - way.x * 10);
      } else drawTrace(g, id, from);
      if (chosen) g.lineStyle(4, 0xb0721e).strokeCircle(from.x, from.y, 34);
    }
    if (lines.done) {
      const at = place(MEETING_POINT);
      g.fillStyle(0xffe08a, 0.5).fillCircle(at.x, at.y, 30).lineStyle(4, 0xc62f1c).strokeCircle(at.x, at.y, 22);
    }
    const number = [...this.chips.keys()].indexOf(picked.id) + 1;
    this.name.setText(`${number} · ${picked.name}`);
    this.about.setText(lines.sorted ? `${picked.way} (지금 줄은 ${HEADINGS[lines.heading(picked.id)]!}쪽)` : `${picked.shape}. ${picked.way}`);
  }
}

/** 지도 가장자리까지의 거리 */
function edge(from: Point, way: Point): number {
  const x = way.x > 0.01 ? (MAP.x + MAP.w - from.x) / way.x : way.x < -0.01 ? (MAP.x - from.x) / way.x : Infinity;
  const y = way.y > 0.01 ? (MAP.y + MAP.h - from.y) / way.y : way.y < -0.01 ? (MAP.y - from.y) / way.y : Infinity;
  return Math.max(0, Math.min(x, y));
}

/** 흔적의 모양: 떼의 것은 가는 줄이 나란하고, 다른 놈의 것은 굵은 자국 하나다 */
function drawTrace(g: Phaser.GameObjects.Graphics, id: TraceId, { x, y }: Point): void {
  if (id === 'frame') {
    g.lineStyle(13, COLORS[id], 0.9).beginPath().moveTo(x + 40, y - 38).lineTo(x + 58, y + 2).lineTo(x + 52, y + 44).strokePath();
    return;
  }
  g.lineStyle(4, COLORS[id], 0.9);
  for (let i = 0; i < 4; i++) g.lineBetween(x + 34 + i * 11, y - 30, x + 28 + i * 11, y + 30);
}
