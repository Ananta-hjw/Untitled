import type Phaser from 'phaser';
import type { Enemy } from '../../../combat/Enemy';
import type { HuntResult } from '../../../combat/guildHunt';
import { NPC_COMBAT, PLAYER_SPEED } from '../../../config';
import { COMPANION, followPlan, followSpot, postPlan } from '../../../entities/companion';
import { interceptSpot } from '../../../entities/companion';
import type { ArtCue } from '../../../combat/guildArts';
import { Npc, type NpcCombatActs } from '../../../entities/Npc';
import { isPacifist, type NpcCombatAlly } from '../../../entities/npcCombat';
import { readSafe, writeSafe, type SaveStorage } from '../../../entities/saveData';
import { PACIFIST_STAY_DISTANCE, fillEnemyTargets, hasAliveWithin, type CombatTargetSlot } from './fighterTargets';
import type { GearId } from '../../../items/equipment';
import {
  GUILD_HUNT_ID,
  GUILD_MEMBERS,
  GUILD_NIGHT_ID,
  GUILD_SAVE_KEY,
  GUILD_TOWN_ID,
  artLearned,
  beginHunt,
  clearActiveHunt,
  collectDispatch,
  completeHunt,
  dispatchNews,
  findHunt,
  guildOpen,
  defeatText,
  huntCrew,
  huntMap,
  raidHelp,
  hearHearthTale,
  hearTalk,
  hearYardTale,
  memberCombatStats,
  parseGuild,
  recordDrill,
  recruitMember,
  serializeGuild,
  startDispatch,
  togglePartyMember,
  tendPatch,
  tradeResources,
  unlockOrEquipDecor,
  upgradeFacility,
  type AllyArtName,
  type DecorSlotId,
  type DrillScore,
  type GuildActionResult,
  type GuildFacilityId,
  type GuildHuntDef,
  type GuildMemberId,
  type GuildReturnSpot,
  type GuildSave,
  type GuildTab,
} from '../../../story/guild';
import type { YardTaleId } from '../../../story/guildTales';
import type { QuestState } from '../../../story/quests';
import { hasBorrowedSave } from '../../../story/borrowedSave.ts';
import { isMapId, type MapId, type Point } from '../../../world/maps.ts';
import type { NpcDef } from '../../../world/npcs';
import type { WalkArea } from '../../../world/walkArea';
import type { AllySystem } from './AllySystem';
import { GuildArtsView } from './GuildArtsView';
import { GuildArts } from './GuildArts';

const PACIFIST_STAY = PACIFIST_STAY_DISTANCE;
/** 동행이 시온의 위, 아래, 바로 뒤에 선다 */
const PARTY_ROWS = [-1, 1, 0] as const;

export interface GuildSystemHost {
  readonly scene: Phaser.Scene;
  readonly storage: SaveStorage | undefined;
  readonly mapId: MapId;
  readonly hero: { readonly x: number; readonly y: number; readonly facing: number; readonly hp: number; readonly maxHp: number };
  readonly quests: QuestState;
  readonly walkArea: WalkArea;
  canStand(x: number, y: number): boolean;
  canEnter?(): boolean;
  herb?(): number | undefined;
  resonance?(): number | undefined;
  /** 물약 병에 남은 횟수. 길드 터에서 마신 물약은 떠날 때 처음대로 돌아온다 */
  flaskLeft?(): number;
  setFlaskLeft?(left: number): void;
  gold(): number;
  adjustGold(delta: number): void;
  giveGear(ids: readonly GearId[]): void;
  callout(text: string): void;
  reopenMap(map: MapId, at?: Point, hp?: number, herb?: number, resonance?: number): void;
}

export interface GuildHuntFrame {
  readonly enemies: readonly Enemy[];
  readonly cutscene: boolean;
  /** 단원들이 나눠 지킬 자리 (없으면 시온을 따라다닌다) */
  readonly posts?: readonly Point[];
  acts(npc: Npc, damageScale: number): NpcCombatActs;
  allies(): NpcCombatAlly[];
  /** 단원의 기술(GuildArts)이 빌리는 막·북소리·시선 끌기 */
  readonly support: Pick<AllySystem, 'wardHero' | 'blessAll' | 'draw'>;
  dust(x: number, y: number, count: number, spread: number): void;
  popup(x: number, y: number, text: string, color: string): void;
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
 * - guild-hunt에서는 편성된 길드원을 Npc + NpcFighter로 소환해 함께 싸운다.
 */
export class GuildSystem {
  private readonly host: GuildSystemHost;
  private readonly devOverride: boolean;
  private state: GuildSave;
  private partyFighters: PartyFighter[] = [];
  /** 마지막 이야기를 들어 기술을 익힌 동행 단원 */
  private artists: GuildMemberId[] = [];
  private arts?: GuildArts;
  private artsView?: GuildArtsView;
  private frame?: GuildHuntFrame;
  private now = 0;
  private listeners = new Set<() => void>();
  private readonly targetsBuf: CombatTargetSlot[] = [];
  private readonly boundCanStand = (x: number, y: number): boolean => this.host.canStand(x, y);

  constructor(host: GuildSystemHost, devOverride = false) {
    this.host = host;
    this.devOverride = devOverride;
    this.state = parseGuild(this.readRaw());
    this.settleReturn();
  }

  /** 길드 터에서 게임을 끄고 다른 곳에서 다시 시작했다: 돌아갈 자리는 지우고 물약만 처음대로 돌려준다 */
  private settleReturn(): void {
    const back = this.state.returnSpot;
    if (!back || this.isInTown || this.isInHunt || this.borrowedActive) return;
    this.restoreFlask(back);
    this.state = clearActiveHunt({ ...this.state, returnSpot: undefined });
    this.persist();
  }

  private restoreFlask(back: GuildReturnSpot | undefined): void {
    if (back?.flask !== undefined) this.host.setFlaskLeft?.(back.flask);
  }

  get save(): GuildSave { return this.state; }
  get isInTown(): boolean { return this.host.mapId === GUILD_TOWN_ID; }
  get isInHunt(): boolean { return this.host.mapId === GUILD_HUNT_ID || this.host.mapId === GUILD_NIGHT_ID; }
  /** 이번 토벌에 함께 싸우는 단원 */
  private get crew(): GuildMemberId[] { return huntCrew(this.state, this.activeHunt); }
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
    return hasBorrowedSave(this.host.storage);
  }

  canOpenFromMenu(quests: QuestState = this.host.quests): boolean {
    if (!this.isOpen(quests) || this.isInTown || this.borrowedActive) return false;
    if (this.isInHunt) return true;
    return this.host.canEnter ? this.host.canEnter() : true;
  }

  /** 일시정지 메뉴에서 별채 길드 터로 이동한다. 이동을 시작했으면 true. */
  enterTown(): boolean {
    if (!this.isOpen()) {
      this.host.callout('아직 길드 터로 가는 길을 모른다');
      return false;
    }
    if (this.borrowedActive) {
      this.host.callout('연습이 끝난 뒤에 갈 수 있다');
      return false;
    }
    if (this.isInHunt) {
      this.retreatHunt();
      return true;
    }
    if (this.isInTown) return false;
    if (this.host.canEnter && !this.host.canEnter()) {
      this.host.callout('지금은 이 자리를 떠날 수 없다');
      return false;
    }
    this.reload();
    const herb = this.host.herb?.();
    const resonance = this.host.resonance?.();
    const flask = this.host.flaskLeft?.();
    this.state = {
      ...this.state,
      returnSpot: {
        map: this.host.mapId,
        at: { x: Math.round(this.host.hero.x), y: Math.round(this.host.hero.y) },
        hp: Math.max(1, Math.round(this.host.hero.hp)),
        ...(herb && herb > 0 ? { herb } : {}),
        ...(resonance && resonance > 0 ? { resonance } : {}),
        ...(flask === undefined ? {} : { flask }),
      },
    };
    this.persist();
    this.host.reopenMap(GUILD_TOWN_ID);
    return true;
  }

  /** 별채 길드 터에서 본편 원래 자리로 돌아간다. */
  leaveTown(): void {
    const back = this.state.returnSpot;
    this.restoreFlask(back);
    this.state = clearActiveHunt({ ...this.state, returnSpot: undefined });
    this.persist();
    if (back && isMapId(back.map) && back.map !== GUILD_TOWN_ID && back.map !== GUILD_HUNT_ID && back.map !== GUILD_NIGHT_ID) {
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
  finishHunt({ won, stars, ms, why }: HuntResult): string {
    const huntId = this.state.activeHunt;
    if (won && huntId) {
      const res = this.applyResult(completeHunt(this.state, huntId, { stars, ms }));
      return res.ok ? res.message : '토벌 완료';
    }
    const text = defeatText(this.state, this.activeHunt, why);
    this.state = clearActiveHunt(this.state);
    this.persist();
    return text;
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

  startDispatch(missionId: string, members?: readonly GuildMemberId[]): GuildActionResult {
    return this.applyResult(startDispatch(this.state, missionId, Date.now(), members));
  }

  collectDispatch(dispatchId: string, answer?: number): GuildActionResult {
    return this.applyResult(collectDispatch(this.state, dispatchId, Date.now(), answer));
  }

  trade(tradeId: string): GuildActionResult {
    return this.applyResult(tradeResources(this.state, tradeId));
  }

  /** 단원의 이야기를 들었다 (answer는 둘째 이야기에서 고른 답) */
  hearTalk(id: GuildMemberId, answer?: number): void {
    this.state = hearTalk(this.state, id, answer);
    this.persist();
    this.emit();
  }

  // ---- 마당에서 하는 일

  heardTale(id: YardTaleId): void { this.settle(hearYardTale(this.state, id)); }
  heardHearth(id: string): void { this.settle(hearHearthTale(this.state, id)); }

  /** 텃밭에 심거나 거둔다. 화면에 띄울 글 */
  tendPatch(): string {
    const res = this.applyResult(tendPatch(this.state, Date.now()));
    return res.ok ? res.message : res.reason;
  }

  /** 허수아비를 벤 기록을 적는다 */
  finishDrill(score: DrillScore): string {
    const old = this.state.drill, { state, best, fresh } = recordDrill(this.state, score);
    if (fresh) this.settle(state);
    const now = `피해 ${score.damage} · ${score.hits}타`;
    return fresh ? `${now} · 새 기록!${old ? ` (전에는 ${old.damage})` : ''}` : `${now} · 가장 좋은 기록은 ${best.damage}`;
  }

  private settle(state: GuildSave): void {
    this.state = state;
    this.persist();
    this.emit();
  }

  /** 돌아온 파견이 있을지도 모른다 (연습으로 저장을 빌린 동안에는 알리지 않는다) */
  get awaitingNews(): boolean {
    return this.state.dispatches.some(d => !d.told && Date.now() >= d.endsAt) && !this.isInHunt && !this.borrowedActive;
  }

  /** 본편을 걷는 중에도 돌아온 단원의 소식을 한 번 전한다 */
  tellNews(): void {
    const news = dispatchNews(this.state, Date.now());
    if (!news) return;
    this.state = news.state;
    this.persist();
    this.host.callout(news.text);
  }

  startHunt(huntId: string, fierce = false): GuildActionResult {
    const res = this.applyResult(beginHunt(this.state, huntId, fierce));
    if (res.ok) {
      // 토벌은 언제나 물약 병을 가득 채우고 나선다.
      this.host.setFlaskLeft?.(Infinity);
      this.host.reopenMap(huntMap(this.activeHunt));
    }
    return res;
  }

  /** 세드와 리안의 이야기를 들었다 */
  markGreeted(): void {
    this.state = { ...this.state, greeted: true };
    this.persist();
  }

  defaultTab(): GuildTab {
    return this.isInTown ? 'facilities' : 'hunts';
  }

  // ---- 토벌터 동행 단원 전투

  /** preload()에서 부르므로 hero가 아직 없어도 안전하게 고정 좌표로 반환한다. */
  partyNpcDefs(): NpcDef[] {
    if (!this.isInHunt) return [];
    const defs: NpcDef[] = [];
    this.crew.forEach((id) => {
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

  /** posts가 있으면 그 자리를 하나씩 맡아 선다 (습격의 밤) */
  spawnHuntParty(posts?: readonly Point[]): void {
    this.clearHuntParty();
    if (!this.isInHunt) return;
    const { hero, walkArea } = this.host, { crew } = this;
    crew.forEach((id, index) => {
      const m = GUILD_MEMBERS[id];
      if (!m) return;
      const stats = memberCombatStats(this.state, id);
      const spot = posts?.length && !isPacifist(m.skin) ? posts[index % posts.length]! : {
        x: hero.x - 90 - index * 32,
        y: hero.y + PARTY_ROWS[index % PARTY_ROWS.length] * 55,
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
    this.artists = crew.filter(id => artLearned(this.state, id));
    if (this.artists.length) {
      this.artsView = new GuildArtsView(this.host.scene);
      this.arts = this.makeArts();
    }
  }

  clearHuntParty(): void {
    for (const pf of this.partyFighters) pf.npc.destroy();
    this.partyFighters = [];
    this.artists = [];
    this.arts = undefined;
    this.artsView?.destroy();
    this.artsView = undefined;
    this.frame = undefined;
  }

  /** 시온이 한 일을 단원들에게 알린다: 그 신호를 기다리던 단원이 기술을 쓴다 */
  cue(cue: ArtCue, enemy?: Enemy): void { this.arts?.cue(cue, this.now, this.artists, enemy); }

  /** 막아서기를 가진 단원이 시온이 맞을 일격을 대신 받는다 (없으면 undefined) */
  intercept(now: number, source: Point, fromBehind: boolean): Npc | undefined {
    if (!this.isInHunt) return undefined;
    const { hero, walkArea } = this.host;
    const npc = this.partyFighters.find(pf => pf.npc.visible && pf.npc.intercept(now, hero, source, fromBehind))?.npc;
    if (!npc) return undefined;
    const at = interceptSpot(hero, source);
    if (walkArea.contains(at.x, at.y) && this.host.canStand(at.x, at.y)) npc.placeAt(at.x, at.y);
    npc.showInterceptPose(now);
    return npc;
  }

  /** 빌려 쓰는 기술을 그 단원의 이름으로 (길드 단원이 아니면 undefined) */
  artName(npc: Npc, art: AllyArtName): string | undefined {
    const member = this.partyFighters.find(pf => pf.npc === npc);
    return member && GUILD_MEMBERS[member.id].artNames?.[art];
  }

  private makeArts(): GuildArts {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const system = this;
    const { host } = this, fighter = (id: GuildMemberId) => this.partyFighters.find(pf => pf.id === id)!;
    const hit = (id: GuildMemberId, scale: number) => this.frame!.acts(fighter(id).npc, fighter(id).damageScale * scale);
    return new GuildArts({
      get hero() { return host.hero; },
      get enemies() { return system.frame?.enemies ?? []; },
      artist: id => { const npc = fighter(id)?.npc; return npc?.visible && npc.canFight ? npc : undefined; },
      strike: (id, enemy, scale) => {
        const idx = this.frame!.enemies.indexOf(enemy);
        if (idx >= 0) hit(id, scale).strike(idx, 0);
      },
      shoot: (id, enemy, scale, travelMs) => {
        const idx = this.frame!.enemies.indexOf(enemy);
        if (idx < 0) return;
        this.artsView?.archer(fighter(id).npc, this.now);
        hit(id, scale).shoot?.(idx, 0, travelMs);
      },
      musician: (npc, now) => this.artsView?.drumbeat(npc, now),
      effect: (cue, now, from, to) => this.artsView?.play(cue, now, from, to),
      draw: (npc, enemy, ms) => this.frame!.support.draw(npc, enemy, this.now, ms),
      ward: ms => this.frame!.support.wardHero(this.now, ms),
      rally: () => this.frame!.support.blessAll(this.now),
      canStand: (x, y) => host.walkArea.contains(x, y) && host.canStand(x, y),
      popup: (x, y, text, color) => this.frame!.popup(x, y, text, color),
      dust: (x, y, count, spread) => this.frame!.dust(x, y, count, spread),
    });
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
    this.now = time;
    this.frame = frame;
    if (!frame.cutscene) this.arts?.update(time, this.artists);
    const { hero, walkArea } = this.host;
    const targets = this.targetsBuf;
    fillEnemyTargets(targets, frame.enemies);
    const anyAlive = hasAliveWithin(targets, hero.x, hero.y, COMPANION.leash * 1.4);

    this.partyFighters.forEach((pf, idx) => {
      const c = pf.npc;
      c.setVisible(!frame.cutscene);
      if (frame.cutscene) return;
      if (c.downed) {
        pf.downAt ??= time;
        if (time < pf.downAt + COMPANION.recoverMs * (frame.posts ? raidHelp(this.state).recoverScale : 1)) return;
        c.revive();
        c.scaleCombatHp(memberCombatStats(this.state, pf.id).hpScale);
        pf.downAt = undefined;
      }
      const m = GUILD_MEMBERS[pf.id];
      const pacifist = isPacifist(m.skin);
      const near = pacifist
        ? anyAlive && Math.hypot(hero.x - c.x, hero.y - c.y) <= PACIFIST_STAY
        : hasAliveWithin(targets, c.x, c.y, NPC_COMBAT.engageRadius);
      if (near || c.fighting || c.exhausted(time)) {
        c.updateCombat(
          time,
          dt,
          targets,
          walkArea,
          this.boundCanStand,
          frame.acts(c, pf.damageScale),
          frame.allies(),
        );
        return;
      }
      // 습격의 밤: 적이 없는 동안 맡은 등불로 돌아가 선다 (싸우지 않는 모아는 시온 곁에 있는다).
      const post = pacifist ? undefined : frame.posts?.[idx % frame.posts.length];
      if (post) { c.followHero(hero, dt, PLAYER_SPEED, walkArea, postPlan(c, post), post); return; }
      const offsetY = PARTY_ROWS[idx % PARTY_ROWS.length] * 42;
      const goal = followSpot({ x: hero.x, y: hero.y + offsetY }, { x: hero.facing || 1, y: 0.25 });
      c.followHero(hero, dt, PLAYER_SPEED, walkArea, followPlan(c, goal), goal);
    });
    this.artsView?.update(time, frame.cutscene);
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
    return readSafe(this.host.storage, GUILD_SAVE_KEY);
  }

  private persist(): void {
    writeSafe(this.host.storage, GUILD_SAVE_KEY, serializeGuild(this.state));
  }
}
