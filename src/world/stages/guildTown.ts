import {
  GUILD_MEMBERS,
  GUILD_MEMBER_IDS,
  parseGuild,
  GUILD_SAVE_KEY,
  type GuildMemberId,
  type GuildSave,
  type GuildTab,
} from '../../story/guild';
import {
  GUILD_CENTER,
  GUILD_DECOR_POS,
  GUILD_EXIT_SPOT,
  GUILD_MEMBER_SPOTS,
  GUILD_STATION_POS,
  GUILD_TOWN_BOUNDS,
} from '../guildTown';
import type { Interactable } from '../interactables';
import { preloadNpcs, type Npc } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import type { MapStage, StageDefinition } from './MapStage';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

/** 별채 길드 터의 4개 시설, 4개 꾸미기 슬롯, 영입 단원 산책을 그리는 무대. */
class GuildTownStage implements MapStage {
  private readonly ctx: StageContext;
  private readonly groundG: Phaser.GameObjects.Graphics;
  private readonly propG: Phaser.GameObjects.Graphics;
  private readonly animG: Phaser.GameObjects.Graphics;
  private readonly labels = new Map<string, Phaser.GameObjects.Text>();
  private readonly memberNpcs = new Map<GuildMemberId, Npc>();
  private readonly spotsList: Interactable[];
  private unsubscribe?: () => void;
  private animTime = 0;
  private lastAnimTick = -1;
  private centerDecor = 'center-well';

  constructor(ctx: StageContext) {
    this.ctx = ctx;
    this.groundG = ctx.scene.add.graphics().setDepth(-85);
    this.propG = ctx.scene.add.graphics().setDepth(-20);
    this.animG = ctx.scene.add.graphics().setDepth(-19);
    this.spotsList = [
      { id: 'guild-hall', ...GUILD_STATION_POS.hall, radius: 110, markerHeight: 110, act: { button: '시설 관리', marker: '회관' } },
      { id: 'guild-smithy', ...GUILD_STATION_POS.smithy, radius: 105, markerHeight: 96, act: { button: '대장간', marker: '대장간' } },
      { id: 'guild-quarters', ...GUILD_STATION_POS.quarters, radius: 105, markerHeight: 96, act: { button: '길드원', marker: '숙소' } },
      { id: 'guild-board', ...GUILD_STATION_POS.board, radius: 110, markerHeight: 88, act: { button: '토벌·파견', marker: '게시판' } },
      { id: 'guild-exit', ...GUILD_EXIT_SPOT, radius: 95, markerHeight: 82, act: { button: '본편 복귀', marker: '출구' } },
    ];
    this.paintCourtyard();
    const state = this.currentState();
    this.paintDynamic(state);
    this.paintCenterAnim();
    // 단원 NPC 스폰은 buildCharacters() 이후 호출되는 sync()에서 수행한다(배열 덮어쓰기 방지).
    this.unsubscribe = ctx.subscribeGuild?.(() => this.refreshState());
  }

  /** buildCharacters() 이후 호출되므로 여기서 합류 단원 NPC를 안전하게 세운다. */
  sync(): void {
    this.syncMembers(this.currentState());
  }

  get liveSpots(): readonly Interactable[] {
    return this.spotsList;
  }

  use(spotId: string): void {
    if (spotId === 'guild-exit') {
      this.ctx.leaveGuild?.();
      return;
    }
    const tabMap: Record<string, GuildTab> = {
      'guild-hall': 'facilities',
      'guild-smithy': 'decor',
      'guild-quarters': 'members',
      'guild-board': 'hunts',
    };
    this.ctx.openGuild?.(tabMap[spotId] ?? 'facilities');
  }

  update(_now: number, dt: number): void {
    this.animTime += dt;
    if (this.centerDecor !== 'center-campfire' && this.centerDecor !== 'center-fountain') return;
    const tick = Math.floor(this.animTime * 8);
    if (tick === this.lastAnimTick) return;
    this.lastAnimTick = tick;
    this.paintCenterAnim();
  }

  destroy(): void {
    this.unsubscribe?.();
    this.groundG.destroy();
    this.propG.destroy();
    this.animG.destroy();
    for (const label of this.labels.values()) label.destroy();
    this.labels.clear();
    for (const npc of this.memberNpcs.values()) this.ctx.removeNpc(npc);
    this.memberNpcs.clear();
  }

  private currentState(): GuildSave {
    return this.ctx.guildState?.() ?? parseGuild(this.ctx.readSave(GUILD_SAVE_KEY));
  }

  private refreshState(): void {
    const state = this.currentState();
    this.paintDynamic(state);
    this.paintCenterAnim();
    this.syncMembers(state);
  }

  private paintCourtyard(): void {
    const g = this.groundG;
    g.clear();
    const { left, top, right, bottom } = GUILD_TOWN_BOUNDS;
    const w = right - left;
    const h = bottom - top;

    // 바깥 잔디 어두운 테두리 + 목책 울타리
    g.fillStyle(0x4b6339, 0.42).fillRoundedRect(left - 56, top - 46, w + 112, h + 92, 42);
    g.fillStyle(0x7c8f58, 0.65).fillRoundedRect(left - 18, top - 18, w + 36, h + 36, 28);

    // 흙·석재 마당 바닥
    g.fillStyle(0xc8b38c, 0.92).fillRoundedRect(left + 12, top + 12, w - 24, h - 24, 24);
    g.fillStyle(0xd6c5a3, 0.65).fillEllipse(GUILD_CENTER.x, GUILD_CENTER.y, 640, 400);

    // 십자 석재 보도
    g.fillStyle(0xb9b09f, 0.72);
    g.fillRoundedRect(GUILD_CENTER.x - 56, top + 40, 112, h - 80, 12);
    g.fillRoundedRect(left + 40, GUILD_CENTER.y - 44, w - 80, 88, 12);

    // 중앙 원형 석판 광장
    g.fillStyle(0xa89f8f, 0.85).fillEllipse(GUILD_CENTER.x, GUILD_CENTER.y, 260, 168);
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
    this.drawSmithy(g, state.facilities.smithy);
    this.drawQuarters(g, state.facilities.quarters);
    this.drawBoard(g, state.facilities.board);
    this.drawExitGate(g);

    // 2) 꾸미기 슬롯 4종
    this.drawCenterDecor(g, state.decor.center);
    this.drawLamps(g, state.decor.lamps);
    this.drawBanners(g, state.decor.banners);
    this.drawCornerDecor(g, state.decor.corner);
  }

  private addLabel(key: string, text: string, x: number, y: number, color = '#f6e7c4'): void {
    const existing = this.labels.get(key);
    if (existing) {
      existing.setText(text).setPosition(x, y).setColor(color);
      return;
    }
    const t = this.ctx.scene.add.text(x, y, text, {
      fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color,
      stroke: '#1d140e', strokeThickness: 3, resolution: 2,
    }).setOrigin(0.5).setDepth(-10);
    this.labels.set(key, t);
  }

  private drawHall(g: Phaser.GameObjects.Graphics, level: number): void {
    const x = GUILD_STATION_POS.hall.x;
    const y = 890;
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

  private drawSmithy(g: Phaser.GameObjects.Graphics, level: number): void {
    const x = 1070;
    const y = 1080;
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
    const x = 1970;
    const y = 1080;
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
    this.addLabel('exit', '본편 복귀', x, y - 92, '#f5afa0');
  }

  private drawCenterDecor(g: Phaser.GameObjects.Graphics, id: string): void {
    this.centerDecor = id;
    const { x, y } = GUILD_DECOR_POS.center[0];
    if (id === 'center-flowers') {
      g.fillStyle(0x4b7e43).fillEllipse(x, y, 118, 72);
      const colors = [0xffde6a, 0x8fd6ff, 0xffa6c9, 0xfff3d0];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.fillStyle(colors[i % colors.length]).fillCircle(x + Math.cos(a) * 38, y + Math.sin(a) * 22, 6);
      }
      g.fillStyle(0xffef9f).fillCircle(x, y, 8);
      return;
    }
    if (id === 'center-campfire') {
      g.fillStyle(0x6b645c).fillEllipse(x, y + 6, 98, 58);
      g.fillStyle(0x4d3421).fillRect(x - 28, y - 2, 56, 10);
      return;
    }
    if (id === 'center-fountain') {
      g.fillStyle(0xd9d7d2).fillEllipse(x, y + 6, 124, 74);
      g.fillStyle(0x65b5d8, 0.9).fillEllipse(x, y + 4, 100, 56);
      g.fillStyle(0xe8e5df).fillRect(x - 10, y - 34, 20, 40);
      return;
    }
    // 기본: 돌 우물
    g.fillStyle(0x8c877c).fillEllipse(x, y + 8, 92, 54);
    g.fillStyle(0x2e4a59).fillEllipse(x, y - 2, 68, 36);
    g.fillStyle(0x6b4b32).fillRect(x - 36, y - 54, 8, 52).fillRect(x + 28, y - 54, 8, 52);
    g.fillStyle(0x7c4f31).fillRoundedRect(x - 46, y - 62, 92, 16, 6);
  }

  /** 라벨이나 건물 재생성 없이 중앙 장식의 살아 있는 부분(불꽃·물결)만 가볍게 다시 그린다. */
  private paintCenterAnim(): void {
    const g = this.animG;
    g.clear();
    const { x, y } = GUILD_DECOR_POS.center[0];
    if (this.centerDecor === 'center-campfire') {
      const pulse = Math.sin(this.animTime * 8) * 3;
      g.fillStyle(0xf27d32, 0.9).fillCircle(x, y - 10, 22 + pulse);
      g.fillStyle(0xffe07c, 0.95).fillCircle(x, y - 14, 12 + pulse * 0.5);
    } else if (this.centerDecor === 'center-fountain') {
      const pulse = Math.sin(this.animTime * 7) * 3;
      g.fillStyle(0xccefff, 0.9).fillCircle(x, y - 40 - pulse * 0.5, 10);
      g.lineStyle(2, 0xe8fbff, 0.85).strokeEllipse(x, y + 4, 62 + pulse, 34 + pulse * 0.6);
    }
  }

  private drawLamps(g: Phaser.GameObjects.Graphics, id: string): void {
    const color = id === 'lamps-lily' ? 0x9de6ff : id === 'lamps-paper' ? 0xffb35c : id === 'lamps-bronze' ? 0xffe49e : 0xffd27a;
    const pole = id === 'lamps-bronze' ? 0x6b5c3e : id === 'lamps-lily' ? 0xbec9c6 : 0x5c3e26;
    for (const p of GUILD_DECOR_POS.lamps) {
      g.fillStyle(pole).fillRect(p.x - 4, p.y - 48, 8, 50);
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

  private drawCornerDecor(g: Phaser.GameObjects.Graphics, id: string): void {
    const p = GUILD_DECOR_POS.corner[0];
    if (id === 'corner-grass') return;
    if (id === 'corner-bench') {
      g.fillStyle(0x6e4b2e).fillRoundedRect(p.x - 42, p.y - 16, 84, 18, 5);
      g.fillStyle(0x4a311e).fillRect(p.x - 34, p.y + 2, 8, 18).fillRect(p.x + 26, p.y + 2, 8, 18);
      return;
    }
    if (id === 'corner-pumpkin') {
      g.fillStyle(0x5b422a).fillEllipse(p.x, p.y, 110, 56);
      g.fillStyle(0xe57c29).fillCircle(p.x - 24, p.y - 4, 16).fillCircle(p.x + 14, p.y + 4, 18).fillCircle(p.x + 32, p.y - 10, 12);
      g.fillStyle(0x3f7036).fillRect(p.x - 26, p.y - 24, 4, 8).fillRect(p.x + 12, p.y - 18, 4, 8);
      return;
    }
    // 수련 허수아비
    g.fillStyle(0x5c3e26).fillRect(p.x - 4, p.y - 54, 8, 56).fillRect(p.x - 26, p.y - 36, 52, 7);
    g.fillStyle(0xd8bd7c).fillRoundedRect(p.x - 14, p.y - 46, 28, 32, 6).fillCircle(p.x, p.y - 58, 12);
  }

  private syncMembers(state: GuildSave): void {
    GUILD_MEMBER_IDS.forEach((id, idx) => {
      const joined = !!state.members[id];
      const existing = this.memberNpcs.get(id);
      if (!joined && existing) {
        this.ctx.removeNpc(existing);
        this.memberNpcs.delete(id);
        return;
      }
      if (joined && !existing) {
        const def = GUILD_MEMBERS[id];
        const spot = GUILD_MEMBER_SPOTS[idx % GUILD_MEMBER_SPOTS.length];
        const npc = this.ctx.addNpc({
          id: `guild-${id}`,
          skin: def.skin,
          visualSkin: def.skin,
          name: def.name,
          role: def.role,
          x: spot.x,
          y: spot.y,
          height: def.height,
          dialogue: 'village-sign',
          wander: 60,
        });
        this.ctx.setTalkable(npc, false);
        this.memberNpcs.set(id, npc);
      }
    });
  }
}

export const GUILD_TOWN_STAGE: StageDefinition = {
  id: 'guild-town',
  preload(scene) {
    preloadNpcs(scene, GUILD_MEMBER_IDS.map((id, idx) => {
      const def = GUILD_MEMBERS[id];
      const spot = GUILD_MEMBER_SPOTS[idx % GUILD_MEMBER_SPOTS.length];
      return {
        id: `guild-${id}`,
        skin: def.skin,
        visualSkin: def.skin,
        name: def.name,
        role: def.role,
        x: spot.x,
        y: spot.y,
        height: def.height,
        dialogue: 'village-sign',
      };
    }));
  },
  create(ctx) {
    return new GuildTownStage(ctx);
  },
};
