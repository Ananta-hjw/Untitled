import type Phaser from 'phaser';
import { STAR_ORDER, goalText } from '../combat/guildHunt';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import {
  DECOR_SLOTS,
  DECOR_SLOT_IDS,
  FACILITIES,
  FACILITY_IDS,
  GUILD_HUNTS,
  GUILD_MEMBERS,
  GUILD_MEMBER_IDS,
  MAX_FACILITY_LEVEL,
  FIERCE,
  GUILD_TRADES,
  RANK_GIFTS,
  artLearned,
  canAffordGuild,
  canGoFierce,
  dispatchHaul,
  dispatchedMemberSet,
  huntCrew,
  formatCost,
  formatRemaining,
  gainText,
  giftOpen,
  guildBonuses,
  guildNextRankXp,
  guildRankForXp,
  haulOf,
  huntLevel,
  huntReward,
  memberLevelForXp,
  partyCap,
  raidHelpText,
  rankPerkText,
  recruitedCount,
  starText,
  waitingTalk,
  STAR_PRIZE,
  type ActiveDispatch,
  type DecorSlotId,
  type GuildActionResult,
  type GuildFacilityId,
  type GuildHuntDef,
  type GuildMemberId,
  type GuildSave,
  type GuildTab,
} from '../story/guild';
import { GUILD_ARTS } from '../combat/guildArts';
import { BOND_LEVELS } from '../story/guildBonds';
import {
  GREAT, GUILD_DISPATCHES, MEMBER_TRAITS, TRAIT_LABEL, canAnswer, findDispatch, isGreat, missingTraits, roadEvent, traitText, type GuildDispatchDef,
} from '../story/guildDispatch';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';

const DEPTH = DEPTH_UI + 46;
const PANEL_W = 960;
const PANEL_H = 610;

export interface GuildPanelActions {
  state(): GuildSave;
  gold(): number;
  heroLevel(): number;
  inTown(): boolean;
  upgradeFacility(id: GuildFacilityId): GuildActionResult;
  selectDecor(slot: DecorSlotId, optionId: string): GuildActionResult;
  recruit(id: GuildMemberId): GuildActionResult;
  toggleParty(id: GuildMemberId): GuildActionResult;
  startDispatch(missionId: string, members: readonly GuildMemberId[]): GuildActionResult;
  collectDispatch(dispatchId: string, answer: number): GuildActionResult;
  startHunt(huntId: string, fierce: boolean): GuildActionResult;
  trade(tradeId: string): GuildActionResult;
  leaveTown(): void;
}

const TAB_DEFS: readonly { id: GuildTab; label: string }[] = [
  { id: 'facilities', label: '시설' },
  { id: 'decor', label: '꾸미기' },
  { id: 'members', label: '길드원' },
  { id: 'hunts', label: '토벌·파견' },
  { id: 'rank', label: '등급' },
];

/** 토벌·파견 탭 왼쪽에 펼쳐 놓은 종이 한 장 (없으면 토벌 목록) */
type Sheet =
  | { readonly kind: 'hunt'; readonly hunt: GuildHuntDef }
  | { readonly kind: 'send'; readonly mission: GuildDispatchDef; readonly picked: readonly GuildMemberId[] }
  | { readonly kind: 'home'; readonly dispatch: ActiveDispatch }
  | { readonly kind: 'told'; readonly title: string; readonly text: string; readonly gains: string };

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
  private sheet?: Sheet;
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
    this.leaveBtn = menuButton(scene, DEPTH + 2, '돌아가기', () => {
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
          this.sheet = undefined;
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
    this.sheet = undefined;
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
    else if (this.tab === 'rank') this.renderRank(g, state, bodyX, bodyY, bodyW);
    else this.renderHunts(g, state, bodyX, bodyY, bodyW);

    g.lineStyle(1, 0x493b2f).lineBetween(x + 22, y + h - 46, right - 22, y + h - 46);
    this.feedback
      .setPosition(x + 26, y + h - 24)
      .setColor(this.feedbackTone === 'ok' ? MENU_COLOR.gold : MENU_COLOR.danger)
      .setText(this.feedbackMsg || (this.tab === 'hunts' ? '토벌에서 쓰러져도 잃는 것은 없다. 마신 물약도 길드 터를 떠날 때 처음대로 돌아온다.' : rankPerkText(state.guildXp)));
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
    const gap = 8, rowH = Math.min(88, (404 - gap * (slotDef.options.length - 1)) / slotDef.options.length), tight = rowH < 80;
    const [nameY, descY, noteY] = tight ? [8, 32, 52] : [14, 42, 64];
    slotDef.options.forEach((opt, idx) => {
      const ry = y + idx * (rowH + gap);
      const owned = state.unlockedDecor.includes(opt.id);
      const equipped = state.decor[this.decorSlot] === opt.id;
      drawMenuCard(g, listX, ry, listW, rowH, equipped);
      this.trackText(opt.name, listX + 18, ry + nameY!, 19, equipped ? MENU_COLOR.gold : MENU_COLOR.ink, true);
      this.trackText(opt.desc, listX + 18, ry + descY!, 14, MENU_COLOR.muted);
      const prize = opt.prize && GUILD_HUNTS.find(hunt => hunt.id === opt.prize)?.name;
      if (!owned) {
        this.trackText(prize ? `토벌 「${prize}」에서 이기면 얻는다` : `해금 비용: ${formatCost(opt.cost)}`, listX + 18, ry + noteY!, 13, MENU_COLOR.faint);
      } else {
        this.trackText(equipped ? '현재 마당에 배치되어 있습니다.' : '해금됨', listX + 18, ry + noteY!, 13, equipped ? MENU_COLOR.gold : '#a8d5a2');
      }
      const btn = this.trackButton(
        equipped ? '배치중' : owned ? '배치' : prize ? '토벌 보상' : '해금·배치',
        () => this.run(this.actions.selectDecor(this.decorSlot, opt.id)),
        14,
      );
      placeMenuButton(g, btn, listX + listW - 76, ry + rowH / 2, 118, 38, equipped || !owned && prize ? 'disabled' : owned ? 'selected' : 'primary');
    });
  }

  private renderMembers(g: Phaser.GameObjects.Graphics, state: GuildSave, x: number, y: number, w: number): void {
    const busy = dispatchedMemberSet(state);
    const b = guildBonuses(state);
    this.trackText(
      `영입 ${recruitedCount(state)}/${b.memberCap}명  ·  동행 편성 ${state.party.length}/${partyCap(state)}명  ·  대장간 공격 +${Math.round((b.memberDamageMult - 1) * 100)}% · 숙소 체력 +${Math.round((b.memberHpMult - 1) * 100)}%`,
      x + 4, y - 4, 13, MENU_COLOR.muted,
    );
    const cols = 3;
    const gap = 12;
    const cardW = (w - gap * (cols - 1)) / cols;
    const cardH = 188;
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
      this.trackText(`${def.role}  |  특기 ${traitText(MEMBER_TRAITS[id])}`, cx + 16, cy + 42, 13, MENU_COLOR.gold);
      this.trackText(def.bio, cx + 16, cy + 64, 13, MENU_COLOR.muted, false, cardW - 32);

      if (!member) {
        const req = (def.hallLevel ?? 1) > state.facilities.hall ? `회관 Lv.${def.hallLevel} 필요` : formatCost(def.cost);
        this.trackText(req, cx + 16, cy + 114, 12, MENU_COLOR.faint);
        const btn = this.trackButton('영입', () => this.run(this.actions.recruit(id)), 14);
        placeMenuButton(g, btn, cx + cardW / 2, cy + 163, cardW - 32, 34, 'primary');
      } else {
        const bond = this.bondLine(state, id);
        this.trackText(bond.text, cx + 16, cy + 106, 12, bond.fresh ? '#a8e59a' : MENU_COLOR.faint, bond.fresh, cardW - 32);
        const label = inParty ? '동행 해제' : onDispatch ? '파견 중' : '동행 편성';
        const tone = inParty ? 'selected' : onDispatch ? 'disabled' : 'quiet';
        const btn = this.trackButton(label, () => this.run(this.actions.toggleParty(id)), 14);
        placeMenuButton(g, btn, cx + cardW / 2, cy + 163, cardW - 32, 34, tone);
      }
    });
  }

  /** 단원과의 이야기가 어디까지 왔는지. 마지막 이야기를 들었으면 익힌 기술 */
  private bondLine(state: GuildSave, id: GuildMemberId): { text: string; fresh: boolean } {
    const heard = state.members[id]?.talks ?? 0;
    if (artLearned(state, id)) return { text: `「${GUILD_ARTS[id].name}」 ${GUILD_ARTS[id].desc}`, fresh: false };
    if (waitingTalk(state, id) !== undefined) return { text: '할 이야기가 있는 듯하다 (마당에서 대화)', fresh: true };
    return { text: `이야기 ${'●'.repeat(heard)}${'○'.repeat(BOND_LEVELS.length - heard)} · 다음은 Lv.${BOND_LEVELS[heard]}`, fresh: false };
  }

  /** 동행 토벌 목록: 묻는 것과 지금까지 얻은 별 */
  private renderHuntList(g: Phaser.GameObjects.Graphics, state: GuildSave, x: number, y: number, colW: number): void {
    this.trackText(`동행 토벌 (동행 ${state.party.length}/${partyCap(state)}명 · 게시판 Lv.${state.facilities.board})`, x + 4, y - 2, 14, MENU_COLOR.gold, true);
    [...GUILD_HUNTS].sort((a, b) => a.tier - b.tier).forEach((hunt, idx) => {
      const ry = y + 24 + idx * 56;
      const rank = RANK_GIFTS.find(gift => gift.id === hunt.gift && !giftOpen(state, gift.id))?.rank;
      const lock = rank ? `${rank}등급` : hunt.boardLevel > state.facilities.board ? `Lv.${hunt.boardLevel}` : undefined, locked = !!lock;
      const record = state.records[hunt.id];
      drawMenuCard(g, x, ry, colW, 50, !!record);
      this.trackText(`${hunt.tier}등급 · ${hunt.name}`, x + 12, ry + 5, 15, locked ? MENU_COLOR.faint : MENU_COLOR.ink, true);
      this.trackText(`${goalText(hunt.goal).name} · 적 Lv.${huntLevel(hunt, this.actions.heroLevel())}`, x + 12, ry + 27, 13, MENU_COLOR.muted);
      this.trackText(`${record?.fierce ? '◆ ' : ''}${starText(record?.stars ?? 0)}`, x + colW - 92, ry + 15, 17, record ? MENU_COLOR.gold : MENU_COLOR.faint).setOrigin(1, 0);
      const btn = this.trackButton(lock ?? '의뢰서', () => { if (!locked) this.show({ kind: 'hunt', hunt }); }, 13);
      placeMenuButton(g, btn, x + colW - 44, ry + 25, 72, 34, locked ? 'disabled' : 'primary');
    });
  }

  /** 의뢰서 한 장: 무엇을 묻는지, 별 셋의 조건, 보상 */
  private renderBriefing(g: Phaser.GameObjects.Graphics, state: GuildSave, hunt: GuildHuntDef, x: number, y: number, colW: number): void {
    const text = goalText(hunt.goal), record = state.records[hunt.id], bonuses = guildBonuses(state);
    const wrap = colW - 36, left = x + 18, height = 388;
    const crew = hunt.solo ? ' · 단원 없이 혼자' : hunt.yard ? ` · 마당에 있는 단원 모두 (${huntCrew(state, hunt).length}명)` : '';
    this.trackText(`의뢰서${crew}`, x + 4, y - 2, 14, MENU_COLOR.gold, true);
    drawMenuCard(g, x, y + 24, colW, height, true);
    this.trackText(hunt.name, left, y + 40, 21, MENU_COLOR.ink, true);
    this.trackText(hunt.summary, left, y + 72, 14, MENU_COLOR.muted, false, wrap);
    this.trackText(`${text.name} · 적 Lv.${huntLevel(hunt, this.actions.heroLevel())}`, left, y + 122, 16, MENU_COLOR.gold, true);
    const howText = this.trackText(text.how, left, y + 146, 14, MENU_COLOR.ink, false, wrap);
    let cursorY = Math.max(y + 168, Math.ceil(howText.y + howText.height) + 4);
    if (hunt.yard) {
      const helpText = this.trackText(raidHelpText(state), left, cursorY, 13, '#b8d7a3', false, wrap);
      cursorY = Math.ceil(helpText.y + helpText.height) + 6;
    } else {
      cursorY = Math.max(cursorY + 4, y + 190);
    }
    const starStep = hunt.yard ? 22 : 25;
    ['이기기', '한 번도 다치지 않기', text.feat].forEach((label, i) => {
      const got = !!((record?.stars ?? 0) & STAR_ORDER[i]!);
      this.trackText(`${got ? '★' : '☆'}  ${label}`, left, cursorY + i * starStep, 14, got ? MENU_COLOR.gold : MENU_COLOR.ink, false, wrap);
    });
    const bestY = Math.max(y + 272, cursorY + starStep * 3 + 4);
    const best = record?.bestMs ? `최고 ${(record.bestMs / 1000).toFixed(1)}초` : '기록 없음';
    const bestText = this.trackText(`${best} · 2·3번째 별 최초 인장 +${STAR_PRIZE.seal}, ${STAR_PRIZE.gold}G`, left, bestY, 12, MENU_COLOR.muted, false, wrap);
    const rewardY = Math.max(y + 298, Math.ceil(bestText.y + bestText.height) + 6);
    const haul = haulOf(hunt.reward, bonuses);
    const gear = hunt.reward.firstGear && !state.claimedGear.includes(hunt.reward.firstGear) ? ' · 장신구(최초)' : '';
    const rewardText = this.trackText(`보상  목재 ${haul.wood} · 석재 ${haul.stone} · 인장 ${hunt.reward.seal + bonuses.huntSealBonus} · ${hunt.reward.gold}G${gear}`, left, rewardY, 13, MENU_COLOR.ink, false, wrap);
    if (giftOpen(state, 'fierce')) {
      const fierceY = Math.max(y + 326, Math.ceil(rewardText.y + rewardText.height) + 4);
      const fierce = huntReward(hunt, true), prize = record?.fierce ? '' : ` · 최초 인장 +${FIERCE.prize.seal}, ${FIERCE.prize.gold}G`;
      this.trackText(record ? `거친 의뢰  적 Lv.${huntLevel(hunt, this.actions.heroLevel(), true)} · ${fierce.gold}G${prize}` : '거친 의뢰는 한 번 이긴 뒤에 나설 수 있다', left, fierceY, 12, '#ffb48c', false, wrap);
    }
    const send = (fierce: boolean) => this.run(this.actions.startHunt(hunt.id, fierce), true);
    this.sheetButtons(g, x, y, colW, [
      { label: '출발', tone: 'primary', tap: () => send(false) },
      ...(canGoFierce(state, hunt.id) ? [{ label: '거친 의뢰', tone: 'danger' as const, tap: () => send(true) }] : []),
    ]);
  }

  private show(sheet: Sheet | undefined): void {
    this.sheet = sheet;
    this.feedbackMsg = '';
    this.render();
  }

  /** 펼친 종이 아래의 단추: 왼쪽 끝은 늘 목록으로 돌아가기 */
  private sheetButtons(g: Phaser.GameObjects.Graphics, x: number, y: number, colW: number,
    buttons: readonly { label: string; tone: 'primary' | 'danger' | 'disabled'; tap: () => void }[]): void {
    const back = this.trackButton('목록으로', () => this.show(undefined), 15);
    placeMenuButton(g, back, x + 70, y + 382, 112, 40, 'quiet');
    buttons.forEach(({ label, tone, tap }, i) => {
      const w = 118;
      placeMenuButton(g, this.trackButton(label, tap, 16), x + colW - 18 - w / 2 - i * (w + 10), y + 382, w, 40, tone);
    });
  }

  private sheetFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, colW: number, tag: string, title: string): void {
    this.trackText(tag, x + 4, y - 2, 14, MENU_COLOR.gold, true);
    drawMenuCard(g, x, y + 24, colW, 388, true);
    this.trackText(title, x + 18, y + 40, 21, MENU_COLOR.ink, true);
  }

  /** 파견 보내기: 찾는 특기를 보고 보낼 단원을 고른다 */
  private renderSend(g: Phaser.GameObjects.Graphics, state: GuildSave, { mission, picked }: Extract<Sheet, { kind: 'send' }>, x: number, y: number, colW: number): void {
    const left = x + 18, away = dispatchedMemberSet(state);
    this.sheetFrame(g, x, y, colW, '파견 보내기', mission.name);
    this.trackText(mission.summary, left, y + 72, 14, MENU_COLOR.muted, false, colW - 36);
    const great = isGreat(mission, picked), missing = missingTraits(mission, picked);
    this.trackText(`찾는 특기  ${mission.wants.map(t => `${missing.includes(t) ? '' : '✓'}${TRAIT_LABEL[t]}`).join(' · ')}`, left, y + 112, 15, MENU_COLOR.gold, true);
    this.trackText(great ? `딱 맞는 사람들이다. 대성공이 틀림없다 (보상 ×${GREAT.haul}, 인장 +${GREAT.seal})` : '특기를 모두 갖춰 보내면 대성공', left, y + 136, 13, great ? '#a8e59a' : MENU_COLOR.muted);
    const ids = GUILD_MEMBER_IDS.filter(id => !!state.members[id]), cellW = (colW - 46) / 2;
    ids.forEach((id, i) => {
      const cx = left + (i % 2) * (cellW + 10) + cellW / 2, cy = y + 186 + Math.floor(i / 2) * 56, chosen = picked.includes(id);
      const button = this.trackButton(`${GUILD_MEMBERS[id].name}${away.has(id) ? ' (파견 중)' : state.party.includes(id) ? ' (동행)' : ''}\n${traitText(MEMBER_TRAITS[id])}`, () => {
        if (away.has(id)) return;
        // 자리가 다 찼으면 가장 먼저 고른 사람을 물린다.
        const next = chosen ? picked.filter(m => m !== id) : [...picked, id].slice(-mission.memberCount);
        this.show({ kind: 'send', mission, picked: next });
      }, 13);
      placeMenuButton(g, button, cx, cy, cellW, 48, away.has(id) ? 'disabled' : chosen ? 'selected' : 'quiet');
      button.setPadding(0, 7, 0, 0); // 두 줄 글을 가운데로
    });
    const ready = picked.length === mission.memberCount && state.dispatches.length < guildBonuses(state).dispatchCap;
    this.sheetButtons(g, x, y, colW, [{ label: `보내기 ${picked.length}/${mission.memberCount}`, tone: ready ? 'primary' : 'disabled', tap: () => {
      if (!ready) return;
      this.sheet = undefined;
      this.run(this.actions.startDispatch(mission.id, picked));
    } }]);
  }

  /** 돌아온 단원: 길에서 생긴 일을 어떻게 할지 골라 준다 */
  private renderHome(g: Phaser.GameObjects.Graphics, state: GuildSave, { dispatch }: Extract<Sheet, { kind: 'home' }>, x: number, y: number, colW: number): void {
    const left = x + 18, event = roadEvent(dispatch), haul = dispatchHaul(state, dispatch), title = findDispatch(dispatch.missionId)?.name ?? '파견';
    this.sheetFrame(g, x, y, colW, '돌아오는 길에 생긴 일', title);
    this.trackText(`${dispatch.memberIds.map(id => GUILD_MEMBERS[id].name).join(' · ')}${haul?.great ? ' · 대성공!' : ''}`, left, y + 70, 14, haul?.great ? '#a8e59a' : MENU_COLOR.muted);
    this.trackText(event?.text ?? '', left, y + 100, 16, MENU_COLOR.ink, false, colW - 36);
    event?.answers.forEach((answer, i) => {
      const open = canAnswer(answer, dispatch.memberIds), need = answer.needs ? `[${TRAIT_LABEL[answer.needs]}] ` : '';
      const button = this.trackButton(`${need}${answer.label}`, () => {
        if (!open) return;
        const gains = haul ? gainText(haul) : '', res = this.actions.collectDispatch(dispatch.id, i);
        if (res.ok) this.sheet = { kind: 'told', title, text: answer.result, gains: `가져온 것  ${gains}\n길에서 얻은 것  ${gainText(answer.gain)}` };
        this.run(res);
      }, 15);
      placeMenuButton(g, button, x + colW / 2, y + 222 + i * 50, colW - 36, 42, open ? 'selected' : 'disabled');
    });
    this.sheetButtons(g, x, y, colW, []);
  }

  private renderTold(g: Phaser.GameObjects.Graphics, sheet: Extract<Sheet, { kind: 'told' }>, x: number, y: number, colW: number): void {
    this.sheetFrame(g, x, y, colW, '돌아오는 길에 생긴 일', sheet.title);
    this.trackText(sheet.text, x + 18, y + 90, 17, MENU_COLOR.ink, false, colW - 36);
    this.trackText(sheet.gains, x + 18, y + 210, 14, MENU_COLOR.gold, false, colW - 36).setLineSpacing(8);
    this.sheetButtons(g, x, y, colW, []);
  }

  /** 등급마다 열리는 것과 물물교환 */
  private renderRank(g: Phaser.GameObjects.Graphics, state: GuildSave, x: number, y: number, w: number): void {
    const gap = 16, colW = (w - gap) / 2, rx = x + colW + gap, rank = guildRankForXp(state.guildXp);
    this.trackText(`지금 길드 ${rank}등급`, x + 4, y - 2, 14, MENU_COLOR.gold, true);
    RANK_GIFTS.forEach((gift, i) => {
      const ry = y + 24 + i * 65, open = giftOpen(state, gift.id);
      drawMenuCard(g, x, ry, colW, 60, open);
      this.trackText(`${gift.rank}등급 · ${gift.name}`, x + 18, ry + 7, 16, open ? MENU_COLOR.gold : MENU_COLOR.faint, true);
      this.trackText(gift.desc, x + 18, ry + 33, 13, open ? MENU_COLOR.ink : MENU_COLOR.faint, false, colW - 36);
      this.trackText(open ? '열림' : '잠김', x + colW - 18, ry + 9, 13, open ? '#a8d5a2' : MENU_COLOR.faint, true).setOrigin(1, 0);
    });
    const trading = giftOpen(state, 'trade');
    this.trackText(trading ? '물물교환' : '물물교환 (2등급부터)', rx + 4, y - 2, 14, MENU_COLOR.gold, true);
    GUILD_TRADES.forEach((trade, i) => {
      const ry = y + 24 + i * 96, able = trading && canAffordGuild(state.resources, 0, trade.give);
      drawMenuCard(g, rx, ry, colW, 86);
      this.trackText(formatCost(trade.give), rx + 18, ry + 16, 16, trading ? MENU_COLOR.ink : MENU_COLOR.faint, true);
      this.trackText(`→ ${formatCost(trade.get)}`, rx + 18, ry + 46, 16, trading ? MENU_COLOR.gold : MENU_COLOR.faint, true);
      placeMenuButton(g, this.trackButton('바꾸기', () => this.run(this.actions.trade(trade.id)), 15), rx + colW - 72, ry + 43, 112, 40, able ? 'primary' : 'disabled');
    });
  }

  private renderHunts(g: Phaser.GameObjects.Graphics, state: GuildSave, x: number, y: number, w: number): void {
    const gap = 16;
    const colW = (w - gap) / 2;
    const b = guildBonuses(state);

    const sheet = this.sheet;
    if (sheet?.kind === 'hunt') this.renderBriefing(g, state, sheet.hunt, x, y, colW);
    else if (sheet?.kind === 'send') this.renderSend(g, state, sheet, x, y, colW);
    else if (sheet?.kind === 'home') this.renderHome(g, state, sheet, x, y, colW);
    else if (sheet?.kind === 'told') this.renderTold(g, sheet, x, y, colW);
    else this.renderHuntList(g, state, x, y, colW);

    // 오른쪽: 파견 토벌 (타이머) + 진행 중 파견 (최대 3팀 모두 표시)
    const rx = x + colW + gap;
    const free = recruitedCount(state) - dispatchedMemberSet(state).size, rank = guildRankForXp(state.guildXp);
    this.trackText(`파견 의뢰 (진행 ${state.dispatches.length}/${b.dispatchCap}팀 · 보낼 수 있는 단원 ${free}명)`, rx + 4, y - 2, 14, MENU_COLOR.gold, true);
    GUILD_DISPATCHES.forEach((m, idx) => {
      const ry = y + 22 + idx * 44;
      const lock = (m.rank ?? 0) > rank ? `${m.rank}등급` : m.boardLevel > state.facilities.board ? `Lv.${m.boardLevel}` : undefined, locked = !!lock;
      drawMenuCard(g, rx, ry, colW, 40);
      const sec = Math.round(m.durationSec * b.dispatchTimeMult);
      this.trackText(`${m.name} (${m.memberCount}명 · ${formatRemaining(sec * 1000)})`, rx + 12, ry + 4, 13, locked ? MENU_COLOR.faint : MENU_COLOR.ink, true);
      this.trackText(`목재 ${haulOf(m.reward, b).wood} · 석재 ${haulOf(m.reward, b).stone} · 인장 ${m.reward.seal + b.dispatchSealBonus} · ${m.reward.gold}G · ${m.wants.map(t => TRAIT_LABEL[t]).join('·')}`, rx + 12, ry + 21, 11, MENU_COLOR.muted);
      const btn = this.trackButton(lock ?? '파견', () => { if (!locked) this.show({ kind: 'send', mission: m, picked: [] }); }, 12);
      placeMenuButton(g, btn, rx + colW - 44, ry + 20, 72, 28, locked ? 'disabled' : 'quiet');
    });

    const actY = y + 250;
    this.trackText(`진행 중인 파견 (${state.dispatches.length}/${b.dispatchCap})`, rx + 4, actY, 13, MENU_COLOR.ink, true);
    if (!state.dispatches.length) {
      drawMenuCard(g, rx, actY + 22, colW, 66);
      this.trackText('나가 있는 단원이 없다.\n파견을 누르면 보낼 단원을 고를 수 있다.', rx + 14, actY + 36, 12, MENU_COLOR.faint);
      return;
    }
    const now = Date.now();
    this.lastTickSec = Math.floor(now / 1000);
    state.dispatches.forEach((d, idx) => {
      const dy = actY + 22 + idx * 44;
      const mission = findDispatch(d.missionId);
      const done = now >= d.endsAt;
      drawMenuCard(g, rx, dy, colW, 40, done);
      this.trackText(mission?.name ?? '파견', rx + 12, dy + 4, 13, done ? MENU_COLOR.gold : MENU_COLOR.ink, true);
      const timer = this.trackText(
        done ? '완료!' : `남은 시간 ${formatRemaining(d.endsAt - now)}`,
        rx + 12, dy + 21, 11, done ? '#a8d5a2' : MENU_COLOR.muted,
      );
      if (!done) this.timerTexts.push({ endsAt: d.endsAt, text: timer });
      const btn = this.trackButton(done ? '맞이하기' : '진행중', () => { if (Date.now() >= d.endsAt) this.show({ kind: 'home', dispatch: d }); }, 12);
      placeMenuButton(g, btn, rx + colW - 48, dy + 20, 80, 28, done ? 'primary' : 'disabled');
    });
  }
}
