// 별채 길드 터의 마당 그림: 바닥, 시설 네 채, 꾸미기 슬롯, 중앙 장식의 움직임.
// 낮의 마당(guildTown.ts)과 습격의 밤(guildNight.ts)이 함께 쓴다.
import { GUILD_BUILDING_POS, GUILD_CENTER, GUILD_DECOR_POS, GUILD_EXIT_SPOT, GUILD_STATION_POS, GUILD_TOWN_BOUNDS } from '../guildTown';
import { guildRankForXp, type GuildSave } from '../../story/guild';

import { GuildDecorArt } from './guildDecorArt';

/** 마당 바닥의 색. 밝은 모래색은 밤 그늘을 덮어도 잿빛으로 떠 보여 밤에는 푸른 돌빛으로 깐다. */
const FLOOR = {
  day: { yard: 0xc8b38c, middle: 0xd6c5a3, path: 0xb9b09f, well: 0xa89f8f },
  night: { yard: 0x75778a, middle: 0x828394, path: 0x676a7c, well: 0x5c5f70 },
} as const;

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

export class GuildYardArt {
  private readonly scene: Phaser.Scene;
  private readonly night: boolean;
  private readonly groundG: Phaser.GameObjects.Graphics;
  private readonly propG: Phaser.GameObjects.Graphics;
  private readonly decor: GuildDecorArt;
  private readonly labels = new Map<string, Phaser.GameObjects.Text>();


  constructor(scene: Phaser.Scene, state: GuildSave, night = false) {
    this.scene = scene;
    this.night = night;
    this.groundG = scene.add.graphics().setDepth(-85);
    this.propG = scene.add.graphics().setDepth(-20);
    this.decor = new GuildDecorArt(scene);
    this.paintCourtyard();
    this.paint(state);
  }

  /** 저장이 바뀌었을 때만 다시 그린다 */
  paint(state: GuildSave): void {
    this.paintDynamic(state);
    this.decor.paint(state);
  }

  update(now: number): void { this.decor.update(now); }

  destroy(): void {
    for (const g of [this.groundG, this.propG]) g.destroy();
    this.decor.destroy();
    for (const label of this.labels.values()) label.destroy();
    this.labels.clear();
  }

  private paintCourtyard(): void {
    const g = this.groundG;
    g.clear();
    const { left, top, right, bottom } = GUILD_TOWN_BOUNDS;
    const w = right - left;
    const h = bottom - top;

    // 바깥 잔디 어두운 테두리 + 목책 울타리
    const floor = this.night ? FLOOR.night : FLOOR.day;
    g.fillStyle(0x4b6339, 0.42).fillRoundedRect(left - 56, top - 46, w + 112, h + 92, 42);
    g.fillStyle(0x7c8f58, 0.65).fillRoundedRect(left - 18, top - 18, w + 36, h + 36, 28);

    // 흙·석재 마당 바닥
    g.fillStyle(floor.yard, 0.92).fillRoundedRect(left + 12, top + 12, w - 24, h - 24, 24);
    g.fillStyle(floor.middle, 0.65).fillEllipse(GUILD_CENTER.x, GUILD_CENTER.y, 640, 400);

    // 십자 석재 보도
    g.fillStyle(floor.path, 0.72);
    g.fillRoundedRect(GUILD_CENTER.x - 56, top + 40, 112, h - 80, 12);
    g.fillRoundedRect(left + 40, GUILD_CENTER.y - 44, w - 80, 88, 12);

    // 중앙 원형 석판 광장
    g.fillStyle(floor.well, 0.85).fillEllipse(GUILD_CENTER.x, GUILD_CENTER.y, 260, 168);
    g.lineStyle(4, 0x7c7262, 0.85).strokeEllipse(GUILD_CENTER.x, GUILD_CENTER.y, 260, 168);

    // 울타리 기둥
    g.fillStyle(0x5c3f28, 1).lineStyle(2, 0x3a2515, 1);
    for (let x = left - 16; x <= right + 16; x += 64) {
      g.fillRect(x - 6, top - 30, 12, 34).strokeRect(x - 6, top - 30, 12, 34);
      g.fillRect(x - 6, bottom - 4, 12, 34).strokeRect(x - 6, bottom - 4, 12, 34);
    }
    g.lineStyle(6, 0x6f4d32, 0.95);
    g.lineBetween(left - 16, top - 16, right + 16, top - 16);
    g.lineBetween(left - 16, bottom + 12, right + 16, bottom + 12);
    g.lineBetween(left - 16, top - 16, left - 16, bottom + 12);
    g.lineBetween(right + 16, top - 16, right + 16, bottom + 12);
  }

  private paintDynamic(state: GuildSave): void {
    const g = this.propG;
    g.clear();

    // 1) 시설 4채 (레벨에 따라 지붕 색·장식 크기 확장)
    this.drawHall(g, state.facilities.hall);
    this.drawRankStars(g, guildRankForXp(state.guildXp));
    this.drawSmithy(g, state.facilities.smithy);
    this.drawQuarters(g, state.facilities.quarters);
    this.drawBoard(g, state.facilities.board);
    if (!this.night) this.drawExitGate(g);

    // 2) 꾸미기 슬롯 4종
    if (!this.night) this.drawLamps(g, state.decor.lamps);
    this.drawBanners(g, state.decor.banners);
  }

  private addLabel(key: string, text: string, x: number, y: number, color = '#f6e7c4'): void {
    const existing = this.labels.get(key);
    if (existing) {
      existing.setText(text).setPosition(x, y).setColor(color);
      return;
    }
    const t = this.scene.add.text(x, y, text, {
      fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color,
      stroke: '#1d140e', strokeThickness: 3, resolution: 2,
    }).setOrigin(0.5).setDepth(-10);
    this.labels.set(key, t);
  }

  private drawHall(g: Phaser.GameObjects.Graphics, level: number): void {
    const { x, y } = GUILD_BUILDING_POS.hall;
    const roofColor = level >= 3 ? 0x2c4b75 : level === 2 ? 0x3f5e4d : 0x7c462e;
    const trim = level >= 3 ? 0xf0cb85 : level === 2 ? 0xd9c28c : 0xa5845e;
    const halfW = 112 + (level - 1) * 20;
    // 그림자
    g.fillStyle(0x1f1710, 0.3).fillEllipse(x, y + 48, halfW * 2.1, 44);
    // 벽면
    g.fillStyle(0xe8d9bf, 1).fillRoundedRect(x - halfW + 10, y - 34, (halfW - 10) * 2, 82, 8);
    g.lineStyle(3, 0x5c432e).strokeRoundedRect(x - halfW + 10, y - 34, (halfW - 10) * 2, 82, 8);
    // 출입문
    g.fillStyle(0x52341f).fillRoundedRect(x - 24, y - 4, 48, 52, 6);
    g.lineStyle(2, trim).strokeRoundedRect(x - 24, y - 4, 48, 52, 6);
    // 지붕
    g.fillStyle(roofColor).fillTriangle(x - halfW - 18, y - 28, x + halfW + 18, y - 28, x, y - 106 - (level - 1) * 14);
    g.lineStyle(3, trim).strokeTriangle(x - halfW - 18, y - 28, x + halfW + 18, y - 28, x, y - 106 - (level - 1) * 14);
    this.addLabel('hall', `길드 회관 Lv.${level}`, x, y - 122 - (level - 1) * 12, '#f8e3a8');
  }

  /** 회관 문 위에 길드 등급만큼 별을 단다 */
  private drawRankStars(g: Phaser.GameObjects.Graphics, rank: number): void {
    const { x } = GUILD_STATION_POS.hall;
    for (let i = 0; i < rank; i++) {
      const cx = x + (i - (rank - 1) / 2) * 20;
      g.fillStyle(0xf0cb85).fillCircle(cx, 872, 7).fillStyle(0xfff3cf).fillCircle(cx, 872, 3);
    }
  }

  private drawSmithy(g: Phaser.GameObjects.Graphics, level: number): void {
    const { x, y } = GUILD_BUILDING_POS.smithy;
    const roof = level >= 3 ? 0x553b32 : level === 2 ? 0x6b4534 : 0x7b563c;
    g.fillStyle(0x1f1710, 0.28).fillEllipse(x, y + 36, 176, 40);
    g.fillStyle(0x8e8378).fillRoundedRect(x - 74, y - 24, 148, 60, 6);
    g.lineStyle(3, 0x453e38).strokeRoundedRect(x - 74, y - 24, 148, 60, 6);
    // 화덕 불빛
    g.fillStyle(0xf27d32, 0.92).fillCircle(x + 28, y + 10, 14 + level * 2);
    g.fillStyle(0xffe084, 0.95).fillCircle(x + 28, y + 10, 7 + level);
    // 모루
    g.fillStyle(0x3a3f47).fillRect(x - 36, y + 6, 30, 14);
    g.fillStyle(0x4b515b).fillRect(x - 42, y, 42, 8);
    // 지붕
    g.fillStyle(roof).fillRoundedRect(x - 86, y - 56, 172, 38, 10);
    g.lineStyle(2, 0x3b261b).strokeRoundedRect(x - 86, y - 56, 172, 38, 10);
    this.addLabel('smithy', `별채 대장간 Lv.${level}`, x, y - 74);
  }

  private drawQuarters(g: Phaser.GameObjects.Graphics, level: number): void {
    const { x, y } = GUILD_BUILDING_POS.quarters;
    const roof = level >= 3 ? 0x35645b : level === 2 ? 0x467355 : 0x6f7f50;
    g.fillStyle(0x1f1710, 0.28).fillEllipse(x, y + 36, 176, 40);
    g.fillStyle(0xe5d7be).fillRoundedRect(x - 72, y - 28, 144, 64, 8);
    g.lineStyle(3, 0x5c4732).strokeRoundedRect(x - 72, y - 28, 144, 64, 8);
    // 따뜻한 창문
    g.fillStyle(0xffdc8f).fillRect(x - 48, y - 6, 26, 22).fillRect(x + 22, y - 6, 26, 22);
    g.lineStyle(2, 0x6b4b2e).strokeRect(x - 48, y - 6, 26, 22).strokeRect(x + 22, y - 6, 26, 22);
    // 지붕
    g.fillStyle(roof).fillRoundedRect(x - 84, y - 60, 168, 38, 12);
    g.lineStyle(2, 0x2f4338).strokeRoundedRect(x - 84, y - 60, 168, 38, 12);
    this.addLabel('quarters', `숙소·식당 Lv.${level}`, x, y - 78);
  }

  private drawBoard(g: Phaser.GameObjects.Graphics, level: number): void {
    const { x, y } = GUILD_STATION_POS.board;
    g.fillStyle(0x5c3e26).fillRect(x - 52, y - 56, 10, 62).fillRect(x + 42, y - 56, 10, 62);
    g.fillStyle(0x8c633b).fillRoundedRect(x - 62, y - 62, 124, 48, 6);
    g.lineStyle(3, level >= 3 ? 0xf0cb85 : 0x452d1a).strokeRoundedRect(x - 62, y - 62, 124, 48, 6);
    // 의뢰서 종이들
    g.fillStyle(0xf7edd5).fillRect(x - 46, y - 52, 22, 28).fillRect(x - 14, y - 54, 24, 30).fillRect(x + 20, y - 50, 22, 26);
    this.addLabel('board', `토벌 게시판 Lv.${level}`, x, y - 82, '#ffe19e');
  }

  private drawExitGate(g: Phaser.GameObjects.Graphics): void {
    const { x, y } = GUILD_EXIT_SPOT;
    g.fillStyle(0x593d26).fillRect(x - 42, y - 66, 12, 70).fillRect(x + 30, y - 66, 12, 70);
    g.fillStyle(0x735032).fillRoundedRect(x - 50, y - 72, 100, 16, 6);
    this.addLabel('exit', '돌아가는 길', x, y - 92, '#f5afa0');
  }

  private drawLamps(g: Phaser.GameObjects.Graphics, id: string): void {
    const color = id === 'lamps-watch' ? 0xffb07a : id === 'lamps-lily' ? 0x9de6ff : id === 'lamps-paper' ? 0xffb35c : id === 'lamps-bronze' ? 0xffe49e : 0xffd27a;
    const pole = id === 'lamps-watch' ? 0x4a4038 : id === 'lamps-bronze' ? 0x6b5c3e : id === 'lamps-lily' ? 0xbec9c6 : 0x5c3e26;
    for (const p of GUILD_DECOR_POS.lamps) {
      g.fillStyle(pole).fillRect(p.x - 4, p.y - 48, 8, 50);
      if (id === 'lamps-watch') g.lineStyle(2, 0xc9b08a, 0.9).lineBetween(p.x - 4, p.y - 30, p.x + 4, p.y - 24).lineBetween(p.x - 4, p.y - 22, p.x + 4, p.y - 16);
      g.fillStyle(color, 0.22).fillCircle(p.x, p.y - 52, 22);
      g.fillStyle(color, 0.95).fillCircle(p.x, p.y - 52, id === 'lamps-paper' ? 11 : 8);
    }
  }

  private drawBanners(g: Phaser.GameObjects.Graphics, id: string): void {
    if (id === 'banners-none') return;
    const cloth = id === 'banners-forest' ? 0x3b7a4c : id === 'banners-shield' ? 0xd9a845 : 0x3b4d8a;
    const emblem = id === 'banners-star' ? 0xfff0a8 : 0xf7e7c1;
    for (const p of GUILD_DECOR_POS.banners) {
      g.fillStyle(0x4b3421).fillRect(p.x - 3, p.y - 78, 6, 80);
      g.fillStyle(cloth).fillRect(p.x - 20, p.y - 72, 40, 48);
      g.fillStyle(cloth).fillTriangle(p.x - 20, p.y - 24, p.x + 20, p.y - 24, p.x, p.y - 8);
      g.fillStyle(emblem).fillCircle(p.x, p.y - 48, 7);
    }
  }
}
