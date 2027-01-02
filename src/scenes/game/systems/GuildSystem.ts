import type Phaser from 'phaser';
import type { Enemy } from '../../../combat/Enemy';
import { NPC_COMBAT, PLAYER_SPEED } from '../../../config';
import { COMPANION, followPlan, followSpot } from '../../../entities/companion';
import { Npc, type NpcCombatActs } from '../../../entities/Npc';
import { isPacifist, type NpcCombatAlly } from '../../../entities/npcCombat';
import type { SaveStorage } from '../../../entities/saveData';
import type { GearId } from '../../../items/equipment';
import {
  GUILD_HUNT_ID,
  GUILD_MEMBERS,
  GUILD_SAVE_KEY,
  GUILD_TOWN_ID,
  beginHunt,
  clearActiveHunt,
  collectDispatch,
  completeHunt,
  findHunt,
  guildOpen,
  memberCombatStats,
  parseGuild,
  recruitMember,
  serializeGuild,
  startDispatch,
  togglePartyMember,
  unlockOrEquipDecor,
  upgradeFacility,
  type DecorSlotId,
  type GuildActionResult,
  type GuildFacilityId,
  type GuildHuntDef,
  type GuildMemberId,
  type GuildSave,
  type GuildTab,
} from '../../../story/guild';
import type { QuestState } from '../../../story/quests';
import { BorrowedSave, practiceStorage } from '../../../story/borrowedSave.ts';
import { isMapId, type MapId, type Point } from '../../../world/maps.ts';
import type { NpcDef } from '../../../world/npcs';
import type { WalkArea } from '../../../world/walkArea';

const PACIFIST_STAY = 300;

export interface GuildSystemHost {
  readonly scene: Phaser.Scene;
  readonly storage: SaveStorage | undefined;
  readonly mapId: MapId;
  readonly hero: { readonly x: number; readonly y: number; readonly facing: number; readonly hp: number };
  readonly quests: QuestState;
  readonly walkArea: WalkArea;
  canStand(x: number, y: number): boolean;
  canEnter?(): boolean;
  herb?(): number | undefined;
  resonance?(): number | undefined;
  gold(): number;
  adjustGold(delta: number): void;
  giveGear(ids: readonly GearId[]): void;
  callout(text: string): void;
  reopenMap(map: MapId, at?: Point, hp?: number, herb?: number, resonance?: number): void;
}

export interface GuildHuntFrame {
  readonly enemies: readonly Enemy[];
  readonly cutscene: boolean;
  acts(npc: Npc, damageScale: number): NpcCombatActs;
  allies(): NpcCombatAlly[];
}

interface PartyFighter {
  readonly id: GuildMemberId;
  readonly npc: Npc;
  readonly damageScale: number;
  downAt?: number;
}

/**
 * 혼자 키우는 「별채 길드 터」의 저장·이동·동행 파티 전투 관리.
 * - guild-town 진입 시 본편 복귀 좌표(returnSpot)를 저장하고, 나갈 때 그대로 복귀한다.
 * - guild-hunt에서는 편성된 최대 2명의 길드원을 Npc + NpcFighter로 소환해 함께 싸운다.
 */
export class GuildSystem {
  private readonly host: GuildSystemHost;
  private readonly devOverride: boolean;
  private state: GuildSave;
  private partyFighters: PartyFighter[] = [];
  private listeners = new Set<() => void>();
  private readonly targetsBuf: Array<{ id: number; x: number; y: number; alive: boolean; attacking: boolean }> = [];

  constructor(host: GuildSystemHost, devOverride = false) {
    this.host = host;
    this.devOverride = devOverride;
    this.state = parseGuild(this.readRaw());
  }

  get save(): GuildSave { return this.state; }
  get isInTown(): boolean { return this.host.mapId === GUILD_TOWN_ID; }
  get isInHunt(): boolean { return this.host.mapId === GUILD_HUNT_ID; }
  get activeHunt(): GuildHuntDef | undefined { return findHunt(this.state.activeHunt); }

  isOpen(quests: QuestState = this.host.quests): boolean {
    return guildOpen(quests, this.devOverride);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  reload(): void {
    this.state = parseGuild(this.readRaw());
    this.emit();
  }

  private get borrowedActive(): boolean {
    return !!new BorrowedSave(practiceStorage(this.host.storage)).file;
  }

  canOpenFromMenu(quests: QuestState = this.host.quests): boolean {
    if (!this.isOpen(quests) || this.isInTown || this.borrowedActive) return false;
    if (this.isInHunt) return true;
    return this.host.canEnter ? this.host.canEnter() : true;
  }

  /** 일시정지 메뉴에서 별채 길드 터로 이동한다. 이동을 시작했으면 true. */
  enterTown(): boolean {
    if (!this.isOpen()) {
      this.host.callout('15장 완료 후 별채 길드 터가 열립니다.');
      return false;
    }
    if (this.borrowedActive) {
      this.host.callout('연습·대련 중에는 길드 터에 들어갈 수 없습니다.');
      return false;
    }
    if (this.isInHunt) {
      this.retreatHunt();
      return true;
    }
    if (this.isInTown) return false;
    if (this.host.canEnter && !this.host.canEnter()) {
      this.host.callout('전투나 연출 중에는 길드 터로 이동할 수 없습니다.');
      return false;
    }
    this.reload();
    const herb = this.host.herb?.();
    const resonance = this.host.resonance?.();
    this.state = {
      ...this.state,
      returnSpot: {
        map: this.host.mapId,
        at: { x: Math.round(this.host.hero.x), y: Math.round(this.host.hero.y) },
        hp: Math.max(1, Math.round(this.host.hero.hp)),
        ...(herb && herb > 0 ? { herb } : {}),
        ...(resonance && resonance > 0 ? { resonance } : {}),
      },
    };
    this.persist();
    this.host.reopenMap(GUILD_TOWN_ID);
    return true;
  }

  /** 별채 길드 터에서 본편 원래 자리로 돌아간다. */
  leaveTown(): void {
    const back = this.state.returnSpot;
    this.state = clearActiveHunt({ ...this.state, returnSpot: undefined });
    this.persist();
    if (back && isMapId(back.map) && back.map !== GUILD_TOWN_ID && back.map !== GUILD_HUNT_ID) {
      this.host.reopenMap(back.map, back.at, back.hp, back.herb, back.resonance);
    } else {
      this.host.reopenMap('village', { x: 1000, y: 1120 });
    }
  }

  /** 동행 토벌터에서 포기하고 길드 터로 복귀한다. */
  retreatHunt(): void {
    this.state = clearActiveHunt(this.state);
    this.persist();
    this.host.reopenMap(GUILD_TOWN_ID);
  }

  /** 토벌 승부 처리 (승리 시 보상 지급 후 길드 터로, 패배 시 무손실로 길드 터로). */
  finishHunt(won: boolean): string {
    const huntId = this.state.activeHunt;
    if (won && huntId) {
      const res = this.applyResult(completeHunt(this.state, huntId));
      return res.ok ? res.message : '토벌 완료';
    }
    this.state = clearActiveHunt(this.state);
    this.persist();
    return '토벌 실패 · 피해 없이 길드 터로 돌아갑니다';
  }

  // ---- 패널 액션 (모두 순수 검증 결과를 반영하고 저장)

  upgradeFacility(id: GuildFacilityId): GuildActionResult {
    return this.applyResult(upgradeFacility(this.state, id, this.host.gold()));
  }

  selectDecor(slot: DecorSlotId, optionId: string): GuildActionResult {
    return this.applyResult(unlockOrEquipDecor(this.state, slot, optionId, this.host.gold()));
  }

  recruit(id: GuildMemberId): GuildActionResult {
    return this.applyResult(recruitMember(this.state, id, this.host.gold()));
  }

  toggleParty(id: GuildMemberId): GuildActionResult {
    return this.applyResult(togglePartyMember(this.state, id));
  }

  startDispatch(missionId: string): GuildActionResult {
    return this.applyResult(startDispatch(this.state, missionId, Date.now()));
  }

  collectDispatch(dispatchId: string): GuildActionResult {
    return this.applyResult(collectDispatch(this.state, dispatchId, Date.now()));
  }

  startHunt(huntId: string): GuildActionResult {
    const res = this.applyResult(beginHunt(this.state, huntId));
    if (res.ok) {
      this.host.reopenMap(GUILD_HUNT_ID);
    }
    return res;
  }

  defaultTab(): GuildTab {
    return this.isInTown ? 'facilities' : 'hunts';
  }

  // ---- 토벌터 동행 단원 전투

  /** preload()에서 부르므로 hero가 아직 없어도 안전하게 고정 좌표로 반환한다. */
  partyNpcDefs(): NpcDef[] {
    if (!this.isInHunt) return [];
    const defs: NpcDef[] = [];
    this.state.party.forEach((id) => {
      const m = GUILD_MEMBERS[id];
      if (!m) return;
      defs.push({
        id: `guild-${id}`,
        skin: m.skin,
        visualSkin: m.skin,
        name: m.name,
        role: m.role,
        x: 0,
        y: 0,
        height: m.height,
        dialogue: 'village-sign',
      });
    });
    return defs;
  }

  spawnHuntParty(): void {
    this.clearHuntParty();
    if (!this.isInHunt) return;
    const { hero, walkArea } = this.host;
    this.state.party.forEach((id, index) => {
      const m = GUILD_MEMBERS[id];
      if (!m) return;
      const stats = memberCombatStats(this.state, id);
      const spot = {
        x: hero.x - 90 - index * 32,
        y: hero.y + (index === 0 ? -55 : 55),
      };
      const safe = walkArea.contains(spot.x, spot.y) && this.host.canStand(spot.x, spot.y) ? spot : { x: hero.x, y: hero.y };
      const npc = new Npc(this.host.scene, {
        id: `guild-${id}`,
        skin: m.skin,
        visualSkin: m.skin,
        name: m.name,
        role: m.role,
        x: safe.x,
        y: safe.y,
        height: m.height,
        dialogue: 'village-sign',
      });
      npc.setBattle(true);
      npc.scaleCombatHp(stats.hpScale);
      this.partyFighters.push({ id, npc, damageScale: stats.damageScale });
    });
  }

  clearHuntParty(): void {
    for (const pf of this.partyFighters) pf.npc.destroy();
    this.partyFighters = [];
  }

  fighters(): Npc[] {
    if (!this.isInHunt) return [];
    const out: Npc[] = [];
    this.fillFighters(out);
    return out;
  }

  fillFighters(out: Npc[]): void {
    if (!this.isInHunt) return;
    for (let i = 0; i < this.partyFighters.length; i++) {
      const n = this.partyFighters[i].npc;
      if (n.visible && n.canFight) out.push(n);
    }
  }

  update(time: number, dt: number, frame: GuildHuntFrame): void {
    if (!this.isInHunt || !this.partyFighters.length) return;
    const { hero, walkArea } = this.host;
    const targets = this.targetsBuf;
    const enemies = frame.enemies;
    targets.length = enemies.length;
    for (let id = 0; id < enemies.length; id++) {
      const e = enemies[id];
      const ec = e.character;
      const alive = ec.alive && e.state !== 'dead' && !e.untouchable;
      const attacking = e.state === 'windup';
      let entry = targets[id];
      if (!entry) {
        entry = { id, x: ec.x, y: ec.y, alive, attacking };
        targets[id] = entry;
      } else {
        entry.id = id;
        entry.x = ec.x;
        entry.y = ec.y;
        entry.alive = alive;
        entry.attacking = attacking;
      }
    }

    this.partyFighters.forEach((pf, idx) => {
      const c = pf.npc;
      c.setVisible(!frame.cutscene);
      if (frame.cutscene) return;
      if (c.downed) {
        pf.downAt ??= time;
        if (time < pf.downAt + COMPANION.recoverMs) return;
        c.revive();
        c.scaleCombatHp(memberCombatStats(this.state, pf.id).hpScale);
        pf.downAt = undefined;
      }
      const m = GUILD_MEMBERS[pf.id];
      const pacifist = isPacifist(m.skin);
      const anyAlive = targets.some(t => t.alive && Math.hypot(t.x - hero.x, t.y - hero.y) <= COMPANION.leash * 1.4);
      const near = pacifist
        ? anyAlive && Math.hypot(hero.x - c.x, hero.y - c.y) <= PACIFIST_STAY
        : targets.some(t => t.alive && Math.hypot(t.x - c.x, t.y - c.y) <= NPC_COMBAT.engageRadius);
      if (near || c.fighting || c.exhausted(time)) {
        c.updateCombat(
          time,
          dt,
          targets,
          walkArea,
          (x, y) => this.host.canStand(x, y),
          frame.acts(c, pf.damageScale),
          frame.allies(),
        );
        return;
      }
      const offsetY = idx === 0 ? -42 : 42;
      const goal = followSpot({ x: hero.x, y: hero.y + offsetY }, { x: hero.facing || 1, y: 0.25 });
      c.followHero(hero, dt, PLAYER_SPEED, walkArea, followPlan(c, goal), goal);
    });
  }

  destroy(): void {
    this.clearHuntParty();
    this.listeners.clear();
  }

  private applyResult(res: GuildActionResult): GuildActionResult {
    if (!res.ok) return res;
    this.state = res.state;
    if (res.goldDelta !== 0) this.host.adjustGold(res.goldDelta);
    if (res.grantedGear?.length) this.host.giveGear(res.grantedGear);
    this.persist();
    this.emit();
    return res;
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private readRaw(): string | null {
    try { return this.host.storage?.getItem(GUILD_SAVE_KEY) ?? null; } catch { return null; }
  }

  private persist(): void {
    try { this.host.storage?.setItem(GUILD_SAVE_KEY, serializeGuild(this.state)); } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
  }
}
