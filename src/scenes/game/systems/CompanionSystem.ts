import type Phaser from 'phaser';
import type { Enemy } from '../../../combat/Enemy';
import { NPC_COMBAT, PLAYER_SPEED } from '../../../config';
import {
  COMPANION, COMPANIONS, COMPANION_SAVE_KEY, canEngage, canEngageFromPost, companionNpcDef, followPlan, followSpot, interceptSpot, isCompanionId,
  parseCompanion, postPlan, type ArenaPost, type CompanionId,
} from '../../../entities/companion';
import { Npc, type NpcCombatActs } from '../../../entities/Npc';
import { isPacifist, type NpcCombatAlly } from '../../../entities/npcCombat';
import type { SaveStorage } from '../../../entities/saveData';
import type { WalkArea } from '../../../world/walkArea';

/** 치지 않는 손님(미렐)이 싸움 중에도 주인공에게서 이만큼 안에 머문다(더 멀면 먼저 따라간다) */
const PACIFIST_STAY = 300;
/** 지킬 자리가 있는 치지 않는 손님은 그 자리에서 이만큼 안에 서 있을 때만 기도한다(멀면 먼저 자리로 걸어간다) */
const PACIFIST_AT_POST = 90;

/** 동료가 장면에서 읽는 것 (모두 지금 값: 결계가 서면 걷는 땅도 바뀐다) */
export interface CompanionHost {
  readonly scene: Phaser.Scene;
  readonly hero: { readonly x: number; readonly y: number; readonly facing: number };
  readonly walkArea: WalkArea;
  canStand(x: number, y: number): boolean;
  /** 동료가 보스전의 자리를 잡으며 외치는 한마디 */
  say(line: string): void;
}

/** 한 프레임의 싸움 형편 */
export interface CompanionFrame {
  /** 연출 중이면 물러나 있다 */
  readonly cutscene: boolean;
  /** 보스 결계가 서 있는가 (손님이 아니면 물러나 있다) */
  readonly arenaUp: boolean;
  /** 이 보스전에서 손님이 지킬 자리 (story/arenaPosts.ts). 있으면 주인공을 따라다니지 않는다 */
  readonly post?: ArenaPost;
  readonly enemies: readonly Enemy[];
  /** 수비대와 같은 행동(치기·쏘기·축복). focused는 주인공이 휘청이게 한 그 적을 칠 때 true */
  acts(npc: Npc, damageFor: (enemy: Enemy) => boolean): NpcCombatActs;
  allies(): NpcCombatAlly[];
}

/**
 * 동료(조안)와 함께 싸우는 손님(카야): 저장, 세우기, 따라오기와 싸우기, 쓰러졌다 일어나기, 패링 뒤 집중.
 * 장면의 `init()`에서 새로 만든다. 동료 Npc는 `this.npcs` 밖에 두어 말 걸기·퀘스트 표시·결계 처리를 받지 않는다.
 */
export class CompanionSystem {
  id?: CompanionId;
  npc?: Npc;
  private previewIris = false;

  get previewing(): boolean { return this.previewIris && this.id === 'iris'; }
  /** 쓰러진 게임 시각 (recoverMs 뒤 일어난다) */
  downAt?: number;
  private focusOn?: { enemy: Enemy; until: number };
  /** 한마디를 외친 자리 (같은 싸움에서 다시 외치지 않는다) */
  private posted?: ArenaPost;
  private readonly host: CompanionHost;
  private readonly storage?: SaveStorage;

  constructor(host: CompanionHost, storage: SaveStorage | undefined) {
    this.host = host;
    this.storage = storage;
  }

  /** 지금 동료가 저장하지 않는 손님(카야)인가 */
  get guest(): boolean { return !!this.id && !!COMPANIONS[this.id].guest; }

  private readonly hudStatusOut: {
    name: string;
    hp: number;
    maxHp: number;
    downed: boolean;
    recoverSec: number;
    skill?: { readonly label: string; readonly ready: boolean; readonly cooldownSec: number };
  } = { name: '', hp: 0, maxHp: 100, downed: false, recoverSec: 0 };
  private readonly targetsBuf: Array<{ id: number; x: number; y: number; alive: boolean; attacking: boolean }> = [];
  private readonly enemyProbe = { x: 0, y: 0, alive: false, boss: false };

  /** HUD 동료 미니 표시용 현재 상태 (동료가 없거나 숨어 있으면 undefined) */
  hudStatus(now: number): {
    readonly name: string;
    readonly hp: number;
    readonly maxHp: number;
    readonly downed: boolean;
    readonly recoverSec: number;
    readonly skill?: { readonly label: string; readonly ready: boolean; readonly cooldownSec: number };
  } | undefined {
    const c = this.npc;
    if (!this.id || !c || !c.visible) return undefined;
    const combat = c.combatStatus(now);
    const maxHp = combat?.maxHp ?? 100;
    const out = this.hudStatusOut;
    out.name = COMPANIONS[this.id].name;
    out.maxHp = maxHp;
    out.hp = c.downed ? 0 : (combat?.hp ?? maxHp);
    out.downed = c.downed;
    out.recoverSec = c.downed && this.downAt !== undefined
      ? Math.max(1, Math.ceil((this.downAt + COMPANION.recoverMs - now) / 1000))
      : 0;
    out.skill = combat?.skill;
    return out;
  }

  /**
   * 저장된 동료를 읽는다. 개발 빌드에서는 ?companion=joan으로 정할 수 있다(?companion=none은 해제).
   * left: 이야기에서 떠난 동료(3장 메인 2 뒤의 조안)는 지운다. guest: 이 맵에서 함께 싸우는 손님이 있으면 그 손님이다.
   */
  load(options: { urlCompanion?: string | null; left?: (id: CompanionId) => boolean; guest?: CompanionId }): void {
    let id: CompanionId | undefined;
    try { id = parseCompanion(this.storage?.getItem(COMPANION_SAVE_KEY) ?? null); } catch { id = undefined; }
    const fromUrl = options.urlCompanion;
    if (fromUrl === 'none') id = undefined;
    else if (isCompanionId(fromUrl)) id = fromUrl;
    if (id && options.left?.(id)) {
      id = undefined;
      try { this.storage?.removeItem(COMPANION_SAVE_KEY); } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
    }
    if (options.guest) id = options.guest;
    this.previewIris = fromUrl === 'iris' && id === 'iris';
    this.id = id;
  }

  /** 동료를 정하거나 떠나보낸다. 손님은 저장하지 않고, 손님이 떠날 때도 저장된 동료를 지우지 않는다. */
  set(id: CompanionId | undefined): void {
    const wasGuest = this.guest;
    this.id = id;
    try {
      if (id && !COMPANIONS[id].guest) this.storage?.setItem(COMPANION_SAVE_KEY, id);
      else if (!id && !wasGuest) this.storage?.removeItem(COMPANION_SAVE_KEY);
    } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
    this.npc?.destroy();
    this.npc = undefined;
    this.downAt = undefined;
    this.spawn();
  }

  /** 주인공 뒤(걸을 수 있으면)에 동료를 세운다. */
  spawn(): void {
    if (!this.id || this.npc) return;
    const npc = new Npc(this.host.scene, companionNpcDef(this.id, this.spot()));
    npc.setBattle(true);
    this.npc = npc;
  }

  /** 동료가 설 자리: 주인공 뒤, 막혀 있으면 주인공 옆, 그것도 막히면 주인공 자리 */
  spot(): { x: number; y: number } {
    const { hero: p, walkArea } = this.host;
    const facing = { x: p.facing || 1, y: 0.4 };
    for (const spot of [followSpot(p, facing), followSpot(p, { x: -facing.x, y: 0.4 }), { x: p.x, y: p.y + 40 }]) {
      if (walkArea.contains(spot.x, spot.y) && this.host.canStand(spot.x, spot.y)) return spot;
    }
    return { x: p.x, y: p.y };
  }

  /** 주인공 곁으로 옮긴다 (화면이 바뀐 뒤, 결계 밖에 남은 손님 …) */
  bringToHero(release = false): void {
    if (!this.npc) return;
    const at = this.spot();
    this.npc.placeAt(at.x, at.y);
    if (release) this.npc.release();
  }

  /** 적이 노리거나 칠 수 있는 동료 (쓰러져 있거나 숨어 있으면 없음) */
  fighters(): Npc[] {
    const c = this.npc;
    return c && c.visible && c.canFight ? [c] : [];
  }

  fillFighters(out: Npc[]): void {
    const c = this.npc;
    if (c && c.visible && c.canFight) out.push(c);
  }

  /**
   * 막아서기(브람·테온): 주인공에게 닿으려는 일격(source 쪽에서 오는)을 곁의 동료가 대신 막을 수 있으면, 그 동료를 주인공과 일격 사이로
   * 옮겨 세우고 돌려준다. 막아서기 기술이 없거나 쉴 차례이거나 멀면 undefined.
   */
  intercept(now: number, source: { x: number; y: number }, fromBehind = false): Npc | undefined {
    const c = this.npc;
    if (!c || !c.visible || !c.intercept(now, this.host.hero, source, fromBehind)) return undefined;
    const at = interceptSpot(this.host.hero, source);
    if (this.host.walkArea.contains(at.x, at.y) && this.host.canStand(at.x, at.y)) c.placeAt(at.x, at.y);
    c.showInterceptPose(now);
    return c;
  }

  /** 주인공이 패링·저스트 회피로 휘청이게 한 적을 동료가 먼저 노린다. */
  focus(enemy: Enemy, now: number): void {
    if (!this.npc) return;
    // 보스를 노리지 않는 동료(카야)가 보스 패링 때문에 주변 잡몹까지 놓치지 않게 한다.
    if ((enemy.boss || enemy.midBoss) && (!this.id || !COMPANIONS[this.id].fightsBosses)) return;
    this.focusOn = { enemy, until: now + COMPANION.focusMs };
  }

  /**
   * 연출과 보스전(결계) 동안에는 물러나 있고(손님은 결계 안에서 함께 싸운다), 쓰러졌으면 recoverMs 뒤 다시 일어난다.
   * 주인공 가까이(leash)에 적이 있으면 수비대와 같은 전투(NpcFighter)로 싸우고, 없으면 주인공을 따라온다.
   * 보스전에 지킬 자리(post)가 있으면 주인공을 따라다니지 않고 그 자리로 가서, 자리 가까이(radius)에 든 적만 치고 돌아온다.
   */
  update(time: number, dt: number, frame: CompanionFrame): void {
    const c = this.npc;
    if (!c) return;
    const post = frame.arenaUp && this.guest ? frame.post : undefined;
    if (post !== this.posted) {
      if (post) this.host.say(post.line);
      this.posted = post;
    }
    const away = frame.cutscene || (frame.arenaUp && !this.guest);
    c.setVisible(!away);
    if (away) return;
    if (c.downed) {
      this.downAt ??= time;
      if (time < this.downAt + COMPANION.recoverMs) return;
      c.revive();
      this.downAt = undefined;
    }
    if (c.showInterceptPose(time)) return;
    const hero = this.host.hero;
    const fightsBosses = !!this.id && !!COMPANIONS[this.id].fightsBosses;
    const rawFocus = this.focusOn && time < this.focusOn.until && this.focusOn.enemy.character.alive && !this.focusOn.enemy.untouchable
      ? this.focusOn.enemy : undefined;
    const focus = rawFocus && (fightsBosses || (!rawFocus.boss && !rawFocus.midBoss)) ? rawFocus : undefined;
    if (!focus) this.focusOn = undefined;
    // 치지 않는 손님(미렐)은 보스까지 모든 적을 '싸움이 났다'는 표시로만 보고(치지 않는다), 주인공 곁의 싸움을 알아채면
    // 그 자리에서 정화와 장막을 건다. 지킬 자리가 없을 때 주인공이 멀어지면 먼저 따라간다.
    const pacifist = !!this.id && isPacifist(COMPANIONS[this.id].skin);
    const targets = this.targetsBuf;
    const probe = this.enemyProbe;
    const enemies = frame.enemies;
    targets.length = enemies.length;
    let hasAlive = false;
    let near = false;
    for (let id = 0; id < enemies.length; id++) {
      const e = enemies[id];
      const ec = e.character;
      probe.x = ec.x;
      probe.y = ec.y;
      probe.alive = ec.alive && e.state !== 'dead' && !e.untouchable;
      probe.boss = e.boss || !!e.midBoss;
      const ok = pacifist ? probe.alive && Math.hypot(probe.x - hero.x, probe.y - hero.y) <= COMPANION.leash
        : post ? canEngageFromPost(probe, post, fightsBosses) : canEngage(probe, hero, fightsBosses);
      const alive = ok && (!focus || e === focus);
      let entry = targets[id];
      if (!entry) {
        entry = { id, x: ec.x, y: ec.y, alive, attacking: e.state === 'windup' };
        targets[id] = entry;
      } else {
        entry.id = id;
        entry.x = ec.x;
        entry.y = ec.y;
        entry.alive = alive;
        entry.attacking = e.state === 'windup';
      }
      if (alive) {
        hasAlive = true;
        if (!pacifist && !near && Math.hypot(entry.x - c.x, entry.y - c.y) <= NPC_COMBAT.engageRadius) near = true;
      }
    }
    if (pacifist) {
      near = hasAlive && (post ? Math.hypot(post.x - c.x, post.y - c.y) <= PACIFIST_AT_POST
        : Math.hypot(hero.x - c.x, hero.y - c.y) <= PACIFIST_STAY);
    }
    const area = this.host.walkArea;
    if (near || c.fighting || c.exhausted(time)) {
      c.updateCombat(time, dt, targets, area, (x, y) => this.host.canStand(x, y), frame.acts(c, (enemy) => enemy === focus), frame.allies());
      return;
    }
    if (post) c.followHero(hero, dt, PLAYER_SPEED, area, postPlan(c, post), post);
    else c.followHero(hero, dt, PLAYER_SPEED, area, followPlan(c, hero), this.spot());
  }
}
