// 16장 서브 「반나절보다 빠른 길」의 화면 (규칙은 story/fasterRoute.ts). 청사에서 떠나 여섯 집을 한 번씩만 지난다.
import type Phaser from 'phaser';
import type { StageGameHost } from '../../scenes/game/GameContext';
import { ROUTE_TABLE_TEXT } from '../../story/chapterSixteen';
import { BLOCKED_LANES, FasterRoute, LANES, STOPS, type Lane, type StopId } from '../../story/fasterRoute';
import type { Point } from '../maps';
import { streetMapImage } from './tableMap';
import { TABLE, TableGame } from './TableGame';

const MAP = { x: -400, y: -258, w: 800, h: 436 } as const;
const REVEAL_MS = 1500;
const at = (id: StopId): Point => {
  const stop = STOPS.find(s => s.id === id)!.at;
  return { x: MAP.x + stop.x * MAP.w, y: MAP.y + stop.y * MAP.h };
};

export class RouteTable extends TableGame {
  readonly route = new FasterRoute();
  private readonly drawing: Phaser.GameObjects.Graphics;
  private readonly walked: Phaser.GameObjects.Graphics;

  constructor(host: StageGameHost, private readonly done: () => void) {
    super(host, 'route-table', '종탑 거리 지도', '청사에서 떠나 여섯 집을 한 번씩만 지나는 차례를 누른다');
    const { scene } = host;
    this.add(streetMapImage(scene, MAP).setTint(0xcfc6b4));
    this.add(scene.add.graphics().lineStyle(3, 0x8a6a3c, 0.9).strokeRect(MAP.x, MAP.y, MAP.w, MAP.h));
    this.drawing = this.add(scene.add.graphics());
    this.walked = this.add(scene.add.graphics());
    this.drawLanes();
    for (const { id, name } of STOPS) {
      const { x, y } = at(id);
      this.button(name, x, y, 118, 48, () => this.go(id));
    }
    this.button('다시 짜기', 0, TABLE.height / 2 - 40, 180, 50, () => {
      this.route.reset();
      this.note('청사에서 떠나 여섯 집을 한 번씩만 지나는 차례를 누른다');
      this.draw();
    });
    this.draw();
  }

  private go(id: StopId): void {
    if (id === this.route.here) return;
    const result = this.route.go(id);
    this.draw();
    if (result === 'moved') this.note(`${this.route.route.length - 1}통째 · 다음은 어디로?`);
    else if (result === 'done') {
      this.note('여섯 통을 한 번에 돌 수 있다!');
      this.solve(REVEAL_MS, this.done);
    } else {
      this.host.cue('bad');
      this.note(ROUTE_TABLE_TEXT[result]);
    }
  }

  private drawLanes(): void {
    const g = this.drawing, line = ([a, b]: Lane) => { const p = at(a), q = at(b); g.lineBetween(p.x, p.y, q.x, q.y); };
    g.lineStyle(9, 0xa98852, 1);
    LANES.forEach(line);
    g.lineStyle(5, 0x9a6a52, 0.7);
    for (const lane of BLOCKED_LANES) {
      line(lane);
      const p = at(lane[0]), q = at(lane[1]), x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
      g.lineStyle(7, 0xb03a28, 1).lineBetween(x - 15, y - 15, x + 15, y + 15).lineBetween(x + 15, y - 15, x - 15, y + 15);
      g.lineStyle(5, 0x9a6a52, 0.7);
    }
  }

  private draw(): void {
    const g = this.walked.clear(), { route } = this.route;
    g.lineStyle(9, 0x2f6b8a, 1);
    for (let i = 1; i < route.length; i++) {
      const p = at(route[i - 1]!), q = at(route[i]!);
      g.lineBetween(p.x, p.y, q.x, q.y);
    }
    route.forEach((id, i) => {
      const { x, y } = at(id), here = i === route.length - 1;
      g.fillStyle(here ? 0xe4a93c : 0x2f6b8a).fillRoundedRect(x - 67, y - 32, 134, 64, 13);
    });
  }
}
