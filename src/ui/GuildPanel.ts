import type Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import {
  DECOR_SLOTS,
  DECOR_SLOT_IDS,
  FACILITIES,
  FACILITY_IDS,
  GUILD_DISPATCHES,
  GUILD_HUNTS,
  GUILD_MEMBERS,
  GUILD_MEMBER_IDS,
  MAX_FACILITY_LEVEL,
  MAX_PARTY_SIZE,
  dispatchedMemberSet,
  findDispatch,
  formatCost,
  formatRemaining,
  guildBonuses,
  guildNextRankXp,
  guildRankForXp,
  idleMembers,
  memberLevelForXp,
  recruitedCount,
  type DecorSlotId,
  type GuildActionResult,
  type GuildFacilityId,
  type GuildMemberId,
  type GuildSave,
  type GuildTab,
} from '../story/guild';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';

const DEPTH = DEPTH_UI + 46;
const PANEL_W = 960;
const PANEL_H = 610;

export interface GuildPanelActions {
  state(): GuildSave;
  gold(): number;
  inTown(): boolean;
  upgradeFacility(id: GuildFacilityId): GuildActionResult;
  selectDecor(slot: DecorSlotId, optionId: string): GuildActionResult;
  recruit(id: GuildMemberId): GuildActionResult;
  toggleParty(id: GuildMemberId): GuildActionResult;
  startDispatch(missionId: string): GuildActionResult;
  collectDispatch(dispatchId: string): GuildActionResult;
  startHunt(huntId: string): GuildActionResult;
  leaveTown(): void;
}

const TAB_DEFS: readonly { id: GuildTab; label: string }[] = [
  { id: 'facilities', label: '시설' },
  { id: 'decor', label: '꾸미기' },
  { id: 'members', label: '길드원' },
  { id: 'hunts', label: '토벌·파견' },
];

export class GuildPanel {
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly summary: Phaser.GameObjects.Text;
  private readonly feedback: Phaser.GameObjects.Text;
  private readonly closeBtn: Phaser.GameObjects.Text;
  private readonly leaveBtn: Phaser.GameObjects.Text;
  private readonly tabButtons: { id: GuildTab; button: Phaser.GameObjects.Text }[] = [];
  private readonly dynamicObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly dynamicButtons: Phaser.GameObjects.Text[] = [];
  private timerTexts: { endsAt: number; text: Phaser.GameObjects.Text }[] = [];
  private openState = false;
  private tab: GuildTab = 'facilities';
  private decorSlot: DecorSlotId = 'center';
  private width = 1000;
  private feedbackMsg = '';
  private feedbackTone: 'ok' | 'err' = 'ok';
  private lastTickSec = -1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly actions: GuildPanelActions,
    private readonly onClose: () => void,
  ) {
    this.shade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x080604, 0.72)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH).setInteractive();
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    this.title = menuText(scene, DEPTH + 2, '별채 길드 터', 28, MENU_COLOR.gold, true).setOrigin(0, 0.5);
    this.summary = menuText(scene, DEPTH + 2, '', 15, MENU_COLOR.muted).setOrigin(0, 0.5);
    this.feedback = menuText(scene, DEPTH + 2, '', 15, MENU_COLOR.gold).setOrigin(0, 0.5);
    this.leaveBtn = menuButton(scene, DEPTH + 2, '본편 복귀', () => {
      // restartWithFade() 전에 onResume()이 불리지 않도록 조용히 숨긴다.
      this.openState = false;
      this.clearDynamic();
      this.setVisible(false);
      this.actions.leaveTown();
    }, 15);
    this.closeBtn = menuButton(scene, DEPTH + 2, '닫기', () => this.close(), 16);
    for (const def of TAB_DEFS) {
      this.tabButtons.push({
        id: def.id,
        button: menuButton(scene, DEPTH + 2, def.label, () => {
          this.tab = def.id;
          this.feedbackMsg = '';
          this.render();
        }, 16),
      });
    }
    this.setVisible(false);
  }

  get isOpen(): boolean { return this.openState; }

  open(tab?: GuildTab): void {
    if (tab) this.tab = tab;
    this.feedbackMsg = '';
    this.lastTickSec = -1;
    this.openState = true;
    this.setVisible(true);
    this.render();
  }

  close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.clearDynamic();
    this.setVisible(false);
    this.onClose();
  }

  layout(width: number): void {
    this.width = width;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);
    if (this.openState) this.render();
  }

  /** 파견 남은 시간을 실시간으로 갱신한다. */
  update(): void {
    if (!this.openState || this.tab !== 'hunts' || !this.timerTexts.length) return;
    const now = Date.now();
    const sec = Math.floor(now / 1000);
    if (sec === this.lastTickSec) return;
    this.lastTickSec = sec;
    let needsRefresh = false;
    for (const item of this.timerTexts) {
      const rem = item.endsAt - now;
      item.text.setText(rem <= 0 ? '완료!' : `남은 시간 ${formatRemaining(rem)}`);
      if (rem <= 0) needsRefresh = true;
    }
    if (needsRefresh) this.render();
  }

  private setVisible(v: boolean): void {
    this.shade.setVisible(v);
    this.panel.setVisible(v);
    this.title.setVisible(v);
    this.summary.setVisible(v);
    this.feedback.setVisible(v);
    this.closeBtn.setVisible(v);
    this.leaveBtn.setVisible(v && this.actions.inTown());
    for (const t of this.tabButtons) t.button.setVisible(v);
  }

  private clearDynamic(): void {
    for (const obj of this.dynamicObjects) obj.destroy();
    for (const btn of this.dynamicButtons) btn.destroy();
    this.dynamicObjects.length = 0;
    this.dynamicButtons.length = 0;
    this.timerTexts = [];
  }

  private trackText(content: string, x: number, y: number, size: number, color = MENU_COLOR.ink, bold = false, wrapWidth?: number): Phaser.GameObjects.Text {
    const t = menuText(this.scene, DEPTH + 2, content, size, color, bold).setPosition(x, y);
    if (wrapWidth !== undefined) t.setStyle({ wordWrap: { width: wrapWidth } });
    this.dynamicObjects.push(t);
    return t;
  }

  private trackButton(label: string, onTap: () => void, size = 14): Phaser.GameObjects.Text {
    const b = menuButton(this.scene, DEPTH + 2, label, onTap, size);
    this.dynamicButtons.push(b);
    return b;
  }

  private run(res: GuildActionResult, closeAfter = false): void {
    if (res.ok) {
      this.feedbackMsg = res.message;
      this.feedbackTone = 'ok';
      if (closeAfter) {
        // startHunt가 이미 장면 재시작(traveling)을 건 경우 onResume()을 중복 호출하지 않도록 조용히 닫는다.
        this.openState = false;
        this.clearDynamic();
        this.setVisible(false);
        return;
      }
    } else {
      this.feedbackMsg = res.reason;
      this.feedbackTone = 'err';
    }
    this.render();
  }

  private render(): void {
    this.clearDynamic();
    const state = this.actions.state();
    const gold = this.actions.gold();
    const w = Math.min(this.width - 36, PANEL_W);
    const h = PANEL_H;
    const x = (this.width - w) / 2;
    const y = (VIEW_HEIGHT - h) / 2;
    const right = x + w;
    const g = this.panel;

    drawMenuFrame(g, x, y, w, h);
    const rank = guildRankForXp(state.guildXp);
    const nextXp = guildNextRankXp(state.guildXp);
    const xpText = nextXp === null ? '최고 등급' : `${state.guildXp}/${nextXp} XP`;
    this.title.setPosition(x + 26, y + 36).setText(`별채 길드 터 · ${rank}등급`);
    this.summary.setPosition(x + 26, y + 66).setText(
      `${xpText}  |  목재 ${state.resources.wood}  ·  석재 ${state.resources.stone}  ·  인장 ${state.resources.seal}  ·  ${gold}G`,
    );

    placeMenuButton(g, this.closeBtn, right - 60, y + 40, 82, 38);
    if (this.actions.inTown()) {
      this.leaveBtn.setVisible(true);
      placeMenuButton(g, this.leaveBtn, right - 166, y + 40, 108, 38, 'danger');
    } else {
      this.leaveBtn.setVisible(false);
    }

    const tabY = y + 106;
    const tabW = 132;
    this.tabButtons.forEach((t, idx) => {
      placeMenuButton(g, t.button, x + 26 + tabW / 2 + idx * (tabW + 10), tabY, tabW, 38, this.tab === t.id ? 'selected' : 'quiet');
    });
    g.lineStyle(1, 0x4f4033).lineBetween(x + 22, y + 134, right - 22, y + 134);

    const bodyX = x + 24;
    const bodyY = y + 148;
    const bodyW = w - 48;

    if (this.tab === 'facilities') this.renderFacilities(g, state, bodyX, bodyY, bodyW);
    else if (this.tab === 'decor') this.renderDecor(g, state, bodyX, bodyY, bodyW);
    else if (this.tab === 'members') this.renderMembers(g, state, bodyX, bodyY, bodyW);
    else this.renderHunts(g, state, bodyX, bodyY, bodyW);

    g.lineStyle(1, 0x493b2f).lineBetween(x + 22, y + h - 46, right - 22, y + h - 46);
    this.feedback
      .setPosition(x + 26, y + h - 24)
      .setColor(this.feedbackTone === 'ok' ? MENU_COLOR.gold : MENU_COLOR.danger)
      .setText(this.feedbackMsg || '본편 성장(경험치·물약·최대 HP)과 분리된 별채 전용 시스템입니다.');
  }

  private renderFacilities(g: Phaser.GameObjects.Graphics, state: GuildSave, x: number, y: number, w: number): void {
    const gap = 14;
    const cardW = (w - gap) / 2;
    const cardH = 186;
    FACILITY_IDS.forEach((id, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = x + col * (cardW + gap);
      const cy = y + row * (cardH + gap);
      const def = FACILITIES[id];
      const lv = state.facilities[id];
      drawMenuCard(g, cx, cy, cardW, cardH, lv >= MAX_FACILITY_LEVEL);
      this.trackText(`${def.name} · Lv.${lv}/${MAX_FACILITY_LEVEL}`, cx + 18, cy + 16, 20, MENU_COLOR.gold, true);
      this.trackText(def.role, cx + 18, cy + 46, 14, MENU_COLOR.muted, false, cardW - 36);
      this.trackText(`현재: ${def.levelSummary(lv)}`, cx + 18, cy + 84, 15, MENU_COLOR.ink);
      if (lv < MAX_FACILITY_LEVEL) {
        const cost = def.upgradeCosts[lv - 1];
        this.trackText(`다음: ${def.levelSummary(lv + 1)}`, cx + 18, cy + 110, 14, '#b8d7a3');
        this.trackText(`비용: ${formatCost(cost)}`, cx + 18, cy + 144, 13, MENU_COLOR.muted);
        const btn = this.trackButton(`Lv.${lv + 1} 증축`, () => this.run(this.actions.upgradeFacility(id)), 14);
        placeMenuButton(g, btn, cx + cardW - 76, cy + 148, 120, 36, 'primary');
      } else {
        this.trackText('최고 단계에 도달했습니다.', cx + 18, cy + 132, 14, MENU_COLOR.gold);
      }
    });
  }

  private renderDecor(g: Phaser.GameObjects.Graphics, state: GuildSave, x: number, y: number, w: number): void {
    const navW = 166;
    DECOR_SLOT_IDS.forEach((slotId, idx) => {
      const def = DECOR_SLOTS[slotId];
      const btn = this.trackButton(def.name, () => {
        this.decorSlot = slotId;
        this.render();
      }, 15);
      placeMenuButton(g, btn, x + navW / 2, y + 26 + idx * 54, navW, 44, this.decorSlot === slotId ? 'selected' : 'quiet');
    });

    const listX = x + navW + 20;
    const listW = w - navW - 20;
    const slotDef = DECOR_SLOTS[this.decorSlot];
    const rowH = 88;
    const gap = 10;
    slotDef.options.forEach((opt, idx) => {
      const ry = y + idx * (rowH + gap);
      const owned = state.unlockedDecor.includes(opt.id);
      const equipped = state.decor[this.decorSlot] === opt.id;
      drawMenuCard(g, listX, ry, listW, rowH, equipped);
      this.trackText(opt.name, listX + 18, ry + 14, 19, equipped ? MENU_COLOR.gold : MENU_COLOR.ink, true);
      this.trackText(opt.desc, listX + 18, ry + 42, 14, MENU_COLOR.muted);
      if (!owned) {
        this.trackText(`해금 비용: ${formatCost(opt.cost)}`, listX + 18, ry + 64, 13, MENU_COLOR.faint);
      } else {
        this.trackText(equipped ? '현재 마당에 배치되어 있습니다.' : '해금됨', listX + 18, ry + 64, 13, equipped ? MENU_COLOR.gold : '#a8d5a2');
      }
      const btn = this.trackButton(
        equipped ? '배치중' : owned ? '배치' : '해금·배치',
        () => this.run(this.actions.selectDecor(this.decorSlot, opt.id)),
        14,
      );
      placeMenuButton(g, btn, listX + listW - 76, ry + rowH / 2, 118, 38, equipped ? 'disabled' : owned ? 'selected' : 'primary');
    });
  }

  private renderMembers(g: Phaser.GameObjects.Graphics, state: GuildSave, x: number, y: number, w: number): void {
    const busy = dispatchedMemberSet(state);
    const b = guildBonuses(state);
    this.trackText(
      `영입 ${recruitedCount(state)}/${b.memberCap}명  ·  동행 편성 ${state.party.length}/${MAX_PARTY_SIZE}명  ·  대장간 공격 +${Math.round((b.memberDamageMult - 1) * 100)}% · 숙소 체력 +${Math.round((b.memberHpMult - 1) * 100)}%`,
      x + 4, y - 4, 13, MENU_COLOR.muted,
    );
    const cols = 3;
    const gap = 12;
    const cardW = (w - gap * (cols - 1)) / cols;
    const cardH = 174;
    const startY = y + 22;
    GUILD_MEMBER_IDS.forEach((id, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = x + col * (cardW + gap);
      const cy = startY + row * (cardH + gap);
      const def = GUILD_MEMBERS[id];
      const member = state.members[id];
      const inParty = state.party.includes(id);
      const onDispatch = busy.has(id);
      drawMenuCard(g, cx, cy, cardW, cardH, inParty);

      const status = !member ? '미합류' : inParty ? '동행중' : onDispatch ? '파견중' : '대기';
      const statusColor = inParty ? MENU_COLOR.gold : onDispatch ? '#9fd0f0' : member ? '#a8d5a2' : MENU_COLOR.faint;
      this.trackText(def.name, cx + 16, cy + 14, 19, MENU_COLOR.ink, true);
      this.trackText(`${status}${member ? ` · Lv.${memberLevelForXp(member.xp)}` : ''}`, cx + cardW - 16, cy + 17, 13, statusColor, true).setOrigin(1, 0);
      this.trackText(def.role, cx + 16, cy + 42, 13, MENU_COLOR.gold);
      this.trackText(def.bio, cx + 16, cy + 64, 13, MENU_COLOR.muted, false, cardW - 32);

      if (!member) {
        const req = (def.hallLevel ?? 1) > state.facilities.hall ? `회관 Lv.${def.hallLevel} 필요` : formatCost(def.cost);
        this.trackText(req, cx + 16, cy + 114, 12, MENU_COLOR.faint);
        const btn = this.trackButton('영입', () => this.run(this.actions.recruit(id)), 14);
        placeMenuButton(g, btn, cx + cardW / 2, cy + 148, cardW - 32, 34, 'primary');
      } else {
        const label = inParty ? '동행 해제' : onDispatch ? '파견 중' : '동행 편성';
        const tone = inParty ? 'selected' : onDispatch ? 'disabled' : 'quiet';
        const btn = this.trackButton(label, () => this.run(this.actions.toggleParty(id)), 14);
        placeMenuButton(g, btn, cx + cardW / 2, cy + 148, cardW - 32, 34, tone);
      }
    });
  }

  private renderHunts(g: Phaser.GameObjects.Graphics, state: GuildSave, x: number, y: number, w: number): void {
    const gap = 16;
    const colW = (w - gap) / 2;
    const b = guildBonuses(state);

    // 왼쪽: 동행 토벌 (실시간 전투)
    this.trackText(`동행 토벌 (파티 ${state.party.length}/${MAX_PARTY_SIZE}명 · 게시판 Lv.${state.facilities.board})`, x + 4, y - 2, 14, MENU_COLOR.gold, true);
    GUILD_HUNTS.forEach((hunt, idx) => {
      const ry = y + 24 + idx * 74;
      const locked = hunt.boardLevel > state.facilities.board;
      const cleared = state.clearedHunts.includes(hunt.id);
      drawMenuCard(g, x, ry, colW, 66, cleared);
      this.trackText(`${hunt.tier}등급 · ${hunt.name}${cleared ? ' ✓' : ''}`, x + 12, ry + 10, 15, locked ? MENU_COLOR.faint : MENU_COLOR.ink, true);
      const gearNote = hunt.reward.firstGear && !state.claimedGear.includes(hunt.reward.firstGear) ? ' · 첫 장신구' : '';
      this.trackText(`권장 Lv.${hunt.recommendedLevel} · 목${hunt.reward.wood} 석${hunt.reward.stone} 인${hunt.reward.seal + (locked ? 0 : b.huntSealBonus)} ${hunt.reward.gold}G${gearNote}`, x + 12, ry + 36, 12, MENU_COLOR.muted);
      const btn = this.trackButton(locked ? `Lv.${hunt.boardLevel}` : '출발', () => this.run(this.actions.startHunt(hunt.id), true), 13);
      placeMenuButton(g, btn, x + colW - 44, ry + 33, 72, 34, locked ? 'disabled' : 'primary');
    });

    // 오른쪽: 파견 토벌 (타이머) + 진행 중 파견 (최대 3팀 모두 표시)
    const rx = x + colW + gap;
    const idle = idleMembers(state);
    this.trackText(`파견 의뢰 (진행 ${state.dispatches.length}/${b.dispatchCap}팀 · 대기 ${idle.length}명)`, rx + 4, y - 2, 14, MENU_COLOR.gold, true);
    GUILD_DISPATCHES.forEach((m, idx) => {
      const ry = y + 22 + idx * 50;
      const locked = m.boardLevel > state.facilities.board;
      drawMenuCard(g, rx, ry, colW, 44);
      const sec = Math.round(m.durationSec * b.dispatchTimeMult);
      this.trackText(`${m.name} (${m.memberCount}명 · ${formatRemaining(sec * 1000)})`, rx + 12, ry + 5, 13, locked ? MENU_COLOR.faint : MENU_COLOR.ink, true);
      this.trackText(`목${m.reward.wood} 석${m.reward.stone} 인${m.reward.seal + b.dispatchSealBonus} ${m.reward.gold}G`, rx + 12, ry + 23, 11, MENU_COLOR.muted);
      const btn = this.trackButton(locked ? `Lv.${m.boardLevel}` : '파견', () => this.run(this.actions.startDispatch(m.id)), 12);
      placeMenuButton(g, btn, rx + colW - 44, ry + 22, 72, 28, locked || state.dispatches.length >= b.dispatchCap || idle.length < m.memberCount ? 'disabled' : 'quiet');
    });

    const actY = y + 230;
    this.trackText(`진행 중인 파견 (${state.dispatches.length}/${b.dispatchCap})`, rx + 4, actY, 13, MENU_COLOR.ink, true);
    if (!state.dispatches.length) {
      drawMenuCard(g, rx, actY + 22, colW, 66);
      this.trackText('파견 중인 팀이 없습니다.\n길드원 탭에서 동행을 해제하면 파견할 수 있습니다.', rx + 14, actY + 36, 12, MENU_COLOR.faint);
      return;
    }
    const now = Date.now();
    this.lastTickSec = Math.floor(now / 1000);
    state.dispatches.forEach((d, idx) => {
      const dy = actY + 22 + idx * 46;
      const mission = findDispatch(d.missionId);
      const done = now >= d.endsAt;
      drawMenuCard(g, rx, dy, colW, 42, done);
      this.trackText(mission?.name ?? '파견', rx + 12, dy + 5, 13, done ? MENU_COLOR.gold : MENU_COLOR.ink, true);
      const timer = this.trackText(
        done ? '완료!' : `남은 시간 ${formatRemaining(d.endsAt - now)}`,
        rx + 12, dy + 23, 11, done ? '#a8d5a2' : MENU_COLOR.muted,
      );
      if (!done) this.timerTexts.push({ endsAt: d.endsAt, text: timer });
      const btn = this.trackButton(done ? '수령' : '진행중', () => this.run(this.actions.collectDispatch(d.id)), 12);
      placeMenuButton(g, btn, rx + colW - 44, dy + 21, 72, 28, done ? 'primary' : 'disabled');
    });
  }
}
