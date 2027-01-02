import { FIGHT_STYLES, NPC_COMBAT } from '../config.ts';

export type FighterSkin = keyof typeof NPC_COMBAT.profiles;
/** 싸움 유형: 직업이 아니라 AI가 움직이는 틀 (config.ts FIGHT_STYLES) */
export type FightStyle = keyof typeof FIGHT_STYLES;
export type NpcCombatPose = 'guard' | 'attack' | 'hit' | 'injured';
interface Point { x: number; y: number }
export interface NpcCombatTarget extends Point { id: number; alive: boolean; attacking: boolean }
/**
 * 보조 유형이 축복할 아군. 주인공도 여기에 든다(장면이 id를 정하고, 주인공은 0). blessed는 이미 축복을 받고 있는지,
 * afflicted는 둔화나 잿빛 반점이 걸려 있는지(미렐의 정화), warded는 생명의 장막이 이미 걸려 있는지.
 */
export interface NpcCombatAlly extends Point { id: number; alive: boolean; blessed: boolean; afflicted?: boolean; warded?: boolean }
/**
 * 한 틱의 결정. strike는 근접 일격이 닿은 적, shot은 쏜 화살(날아가는 시간 travelMs 뒤 맞는다),
 * bless는 기도를 마쳐 축복을 받을 아군. backstep이면 move 방향으로 물러서되 적 쪽을 계속 본다(moveScale만큼 느리게).
 */
export interface CombatPlan {
  pose: NpcCombatPose; moveX: number; moveY: number; moveScale?: number; backstep?: boolean;
  /** volley가 있으면 화살 shots발을 gapMs 간격으로 이어 쏜다(카야의 짧은 연사). */
  strike?: number; shot?: { id: number; travelMs: number; volley?: { shots: number; gapMs: number } }; bless?: number;
  /** 덫을 놓은 자리(카야). 장면이 덫을 그리고, 밟은 적을 묶는다. */
  trap?: Point;
  /** 어깨로 밀쳐 낸 적(브람). 장면이 피해를 주고 멀리 밀어낸다. */
  shove?: number;
  /** 호통으로 시선을 끈 적(브람). 장면이 그동안 그 적이 이 사람을 노리게 한다. */
  taunt?: number;
  /** 앞질러 베기로 달려가 벤 적과 선 자리, 갈고리로 당긴 적(이리스) */
  dash?: { id: number; to: Point };
  hook?: number;
  /** 흰 꽃 정화로 둔화·잿빛 반점을 지운 아군(미렐) */
  cleanse?: number;
  /** 생명의 장막을 건 아군(미렐). 장면이 다음 일격 하나를 막는다. */
  ward?: number;
}

/** 그 사람만의 기술: 짧은 연사 (config.ts NPC_COMBAT.profiles.kaya) */
export interface VolleyRules { shots: number; gapMs: number; cooldownMs: number }
/** 그 사람만의 기술: 덫 놓기 */
export interface TrapRules { range: number; windupMs: number; cooldownMs: number; armMs: number; lifeMs: number; bindMs: number; radiusX: number; radiusY: number }
/** 그 사람만의 기술(브람): 어깨 밀치기, 호통, 막아서기 */
export interface ShoveRules { range: number; windupMs: number; cooldownMs: number; damageScale: number; push: number }
export interface TauntRules { range: number; windupMs: number; cooldownMs: number; durationMs: number }
/** behindOnly: 주인공의 등 뒤에서 오는 일격만 막는다 (이리스의 등 맞대기) */
export interface InterceptRules { range: number; cooldownMs: number; behindOnly?: boolean }
/** 떨어진 적에게 쓰는 기술(이리스): 앞질러 베기, 밧줄 갈고리 */
interface ReachOut { minRange: number; range: number; windupMs: number; cooldownMs: number; damageScale: number }
export type DashRules = ReachOut;
export interface HookRules extends ReachOut { pull: number }
/** 그 사람만의 기술(미렐): 흰 꽃 정화, 생명의 장막(건 뒤 exhaustMs 동안 고갈) */
export interface CleanseRules { range: number; windupMs: number; cooldownMs: number }
export interface WardRules { range: number; windupMs: number; cooldownMs: number; lastMs: number; exhaustMs: number }

export interface FighterSkills {
  volley?: VolleyRules; trap?: TrapRules; shove?: ShoveRules; taunt?: TauntRules; intercept?: InterceptRules;
  cleanse?: CleanseRules; ward?: WardRules; dash?: DashRules; hook?: HookRules;
}

/** 프로필에 적힌 고유 기술 (없으면 undefined) */
export function fighterSkills(skin: FighterSkin): FighterSkills {
  const p: { hp: number } & FighterSkills = NPC_COMBAT.profiles[skin];
  return { volley: p.volley, trap: p.trap, shove: p.shove, taunt: p.taunt, intercept: p.intercept, cleanse: p.cleanse, ward: p.ward,
    dash: p.dash, hook: p.hook };
}

/** 직접 치지도 쏘지도 않는 사람인지 (미렐: 곁에서 돕기만 한다) */
export function isPacifist(skin: FighterSkin): boolean {
  const p: { hp: number; pacifist?: boolean } = NPC_COMBAT.profiles[skin];
  return p.pacifist === true;
}

/** 덫이 이 자리를 덮는지 (바닥 타원) */
export function insideTrap(trap: Point, rules: Pick<TrapRules, 'radiusX' | 'radiusY'>, x: number, y: number): boolean {
  const dx = (x - trap.x) / rules.radiusX, dy = (y - trap.y) / rules.radiusY;
  return dx * dx + dy * dy <= 1;
}

export function isFighterSkin(skin: string): skin is FighterSkin {
  return Object.hasOwn(NPC_COMBAT.profiles, skin);
}

/** 그 사람의 싸움 유형. 프로필에 없으면 근접. */
export function fighterStyle(skin: FighterSkin): FightStyle {
  const p: { hp: number; style?: FightStyle } = NPC_COMBAT.profiles[skin];
  return p.style ?? 'melee';
}

/** 한 사람의 공격 거리와 박자: 프로필 값 → 싸움 유형의 기본값 → 공통 값 순서로 고른다. */
export interface FighterReach {
  attackRange: number; hitRange: number; attackWindupMs: number; attackMs: number; attackCooldownMs: number; engageRadius: number;
}

type ReachKeys = keyof FighterReach;

export function fighterReach(skin: FighterSkin, style: FightStyle = fighterStyle(skin)): FighterReach {
  const p: Partial<FighterReach> & { hp: number } = NPC_COMBAT.profiles[skin];
  const s: Partial<FighterReach> & { keepAway: number } = FIGHT_STYLES[style];
  const pick = (key: ReachKeys): number => p[key] ?? s[key] ?? NPC_COMBAT[key];
  return {
    attackRange: pick('attackRange'), hitRange: pick('hitRange'), attackWindupMs: pick('attackWindupMs'),
    attackMs: pick('attackMs'), attackCooldownMs: pick('attackCooldownMs'), engageRadius: pick('engageRadius'),
  };
}

/** 싸움 유형이 정하는 움직임: 막기 여부, 물러설 거리, 쏘는지, 회복 규칙 */
interface StyleRules {
  guard: boolean; keepAway: number; backstepScale: number; backstepMs: number; shotSpeed?: number;
  bless?: BlessRules;
}

/** 보조 유형의 축복: 잠깐 주는 피해를 올리고 받는 피해를 줄인다(체력은 채우지 않는다). */
export interface BlessRules { range: number; windupMs: number; cooldownMs: number; durationMs: number; damageScale: number; takenScale: number }

/** 밧줄 갈고리가 손을 떠나 닿기까지의 시간 (그림만 바뀐다) */
const HOOK_CAST_MS = 140;
const BLESS: BlessRules = FIGHT_STYLES.support.bless;

/** 축복 중이면 주는 피해에 곱할 값 */
export function blessDamageScale(active: boolean): number {
  return active ? BLESS.damageScale : 1;
}

/** 축복 중이면 받는 피해를 줄인다(최소 1). */
export function blessedTaken(damage: number, active: boolean): number {
  return active && damage > 0 ? Math.max(1, Math.round(damage * BLESS.takenScale)) : damage;
}

/** 축복이 이어지는 시간(ms) */
export const BLESS_DURATION_MS = BLESS.durationMs;

export function styleRules(style: FightStyle): StyleRules {
  const s: Partial<StyleRules> & { guard: boolean; keepAway: number } = FIGHT_STYLES[style];
  return { guard: s.guard, keepAway: s.keepAway, backstepScale: s.backstepScale ?? 1, backstepMs: s.backstepMs ?? Infinity, shotSpeed: s.shotSpeed, bless: s.bless };
}

/** 화살이 distance(px)를 날아가는 시간(ms) */
export function shotTravelMs(distance: number, speed: number): number {
  return Math.max(0, distance) / speed * 1000;
}


/** 피해와 동작 전환을 게임 시계로 처리한다. 공격 한 번은 한 대상에게 한 번만 닿는다. */
export class NpcFighter {
  readonly skin: FighterSkin;
  readonly style: FightStyle;
  readonly reach: FighterReach;
  readonly rules: StyleRules;
  hp: number;
  private hpScale = 1;
  pose: NpcCombatPose = 'guard';
  facingX = 1;
  facingY = 0;
  private readyAt = 0;
  private until = 0;
  private strikeAt?: number;
  private targetId?: number;
  private blessAt?: number;
  private blessTargetId?: number;
  private blessReadyAt = 0;
  /** 이 사람이 받은 축복이 끝나는 때 */
  private blessedUntil = 0;
  private guardUntil = 0;
  private guardReadyAt = 0;
  private invulnerableUntil = 0;
  /** 긴 무기: 공격할 수 있는데 붙어 있기 시작한 때 */
  private crowdedSince?: number;
  private readonly skills: FighterSkills;
  private volleyReadyAt = 0;
  /** 어깨 밀치기: 이번 공격이 밀치기인지, 다음에 쓸 수 있는 때 */
  private shoving = false;
  private bramAttack?: { skill: 'slash' | 'shove' | 'shout'; start: number; hit: number };
  private shoveReadyAt = 0;
  /** 호통: 외치는 때, 노린 적, 다음에 쓸 수 있는 때 */
  private tauntAt?: number;
  private tauntTargetId?: number;
  private tauntReadyAt = 0;
  /** 막아서기를 다시 쓸 수 있는 때 */
  private interceptReadyAt = 0;
  private trapReadyAt = 0;
  private trapAt?: number;
  private trapSpot?: Point;
  /** 흰 꽃 정화·생명의 장막(미렐): 기도가 끝나는 때, 받을 아군, 다음에 쓸 수 있는 때 */
  private cleanseAt?: number;
  private cleanseTargetId?: number;
  private cleanseReadyAt = 0;
  private wardAt?: number;
  private wardTargetId?: number;
  private wardReadyAt = 0;
  /** 고갈: 생명의 장막을 건 뒤 무릎을 꿇고 숨을 고르는 동안의 끝 */
  private exhaustedUntil = 0;
  private readonly pacifist: boolean;
  /** 멀리 떨어진 적에게 쓰는 기술(이리스): 지금 준비하는 것과, 다음에 쓸 수 있는 때 */
  private reachOut?: { skill: 'dash' | 'hook'; at: number; targetId: number };
  private readonly reachReadyAt = { dash: 0, hook: 0 };
  /** 이번 공격이 멀리 쓰는 기술이었으면 그 기술 (맞힌 뒤의 자세까지 남는다) */
  private lastReach?: 'dash' | 'hook';

  /** style을 주면 프로필의 유형 대신 그 유형으로 싸운다(새 인물을 프로필에 넣기 전 시험할 때). */
  constructor(skin: FighterSkin, style: FightStyle = fighterStyle(skin)) {
    this.skin = skin;
    this.style = style;
    this.reach = fighterReach(skin, style);
    this.rules = styleRules(this.style);
    this.skills = fighterSkills(skin);
    this.pacifist = isPacifist(skin);
    this.hp = NPC_COMBAT.profiles[skin].hp;
  }

  /** 고갈 중인지 (생명의 장막을 건 뒤 무릎을 꿇고 숨을 고른다): 그동안 움직이지도 기술을 쓰지도 않는다 */
  exhausted(now: number): boolean { return now < this.exhaustedUntil; }

  exhaustionAge(now: number): number | undefined {
    return this.exhausted(now) && this.skills.ward ? now - (this.exhaustedUntil - this.skills.ward.exhaustMs) : undefined;
  }

  /** 지금 하는 공격이 어떤 기술의 어느 때인지 (그림을 고른다). 갈고리는 던지는 동안(cast)이 따로 있다. */
  attackMoment(now: number): { skill: 'strike' | 'dash' | 'hook'; phase: 'ready' | 'cast' | 'done' } {
    const { reachOut } = this;
    if (!reachOut) return { skill: this.lastReach ?? 'strike', phase: this.strikeAt !== undefined ? 'ready' : 'done' };
    const casting = reachOut.skill === 'hook' && reachOut.at - now <= HOOK_CAST_MS;
    return { skill: reachOut.skill, phase: casting ? 'cast' : 'ready' };
  }

  get trapPlacementAt(): number | undefined { return this.trapAt; }

  get maxHp(): number { return Math.round(NPC_COMBAT.profiles[this.skin].hp * this.hpScale); }

  scaleMaxHp(scale: number): void {
    const safe = Number.isFinite(scale) && scale > 0 ? scale : 1;
    this.hpScale = safe;
    this.hp = Math.round(NPC_COMBAT.profiles[this.skin].hp * safe);
  }

  private readonly skillStatusOut = { label: '', ready: false, cooldownSec: 0 };

  /** 동료 미니 HUD에 표시할 대표 기술 상태(준비됨 / 쿨타임 초). */
  signatureStatus(now: number): { readonly label: string; readonly ready: boolean; readonly cooldownSec: number } | undefined {
    const out = this.skillStatusOut;
    if (this.skills.intercept) {
      out.label = this.skills.intercept.behindOnly ? '등 맞대기' : '막아서기';
      out.cooldownSec = Math.max(0, Math.ceil((this.interceptReadyAt - now) / 1000));
      out.ready = out.cooldownSec === 0;
      return out;
    }
    if (this.skills.ward) {
      if (this.exhausted(now)) {
        out.label = '숨 고르기';
        out.cooldownSec = Math.max(0, Math.ceil((this.exhaustedUntil - now) / 1000));
        out.ready = false;
        return out;
      }
      out.label = '생명의 장막';
      out.cooldownSec = Math.max(0, Math.ceil((this.wardReadyAt - now) / 1000));
      out.ready = out.cooldownSec === 0;
      return out;
    }
    if (this.skills.trap) {
      out.label = '사냥 덫';
      out.cooldownSec = Math.max(0, Math.ceil((this.trapReadyAt - now) / 1000));
      out.ready = out.cooldownSec === 0;
      return out;
    }
    if (this.rules.bless) {
      out.label = '축복';
      out.cooldownSec = Math.max(0, Math.ceil((this.blessReadyAt - now) / 1000));
      out.ready = out.cooldownSec === 0;
      return out;
    }
    return undefined;
  }

  injure(): void {
    this.hp = 0; this.pose = 'injured'; this.strikeAt = undefined; this.blessAt = undefined; this.trapAt = undefined; this.tauntAt = undefined;
    this.cleanseAt = undefined; this.wardAt = undefined; this.reachOut = undefined;
  }

  /** 보조 유형의 축복을 받는다(기도한 쪽이 아니라 받는 쪽). 겹치지 않고 끝나는 때만 새로 정한다. */
  receiveBlessing(now: number): void { if (this.hp > 0) this.blessedUntil = now + BLESS_DURATION_MS; }

  blessed(now: number): boolean { return now < this.blessedUntil; }

  step(now: number, position: Point, targets: readonly NpcCombatTarget[],
    clear: (target: Point) => boolean, allies: readonly NpcCombatAlly[] = []): CombatPlan {
    const plan: CombatPlan = { pose: this.pose, moveX: 0, moveY: 0 };
    if (this.hp <= 0) return { ...plan, pose: 'injured' };
    if (this.pose === 'hit' && now < this.until) return plan;
    if (now < this.exhaustedUntil) return { ...plan, pose: 'guard' };
    if (this.pose === 'attack') {
      if (this.strikeAt !== undefined && now >= this.strikeAt) {
        const target = targets.find(t => t.id === this.targetId && t.alive);
        const distance = target ? Math.hypot(target.x-position.x, target.y-position.y) : Infinity;
        if (target && distance <= this.reach.hitRange && clear(target)) {
          if (this.shoving) plan.shove = target.id;
          else if (this.rules.shotSpeed) {
            plan.shot = { id: target.id, travelMs: shotTravelMs(distance, this.rules.shotSpeed) };
            // 짧은 연사: 쉴 차례가 끝났으면 이번 화살을 여러 발로 이어 쏜다.
            const volley = this.skills.volley;
            if (volley && now >= this.volleyReadyAt) {
              plan.shot.volley = { shots: volley.shots, gapMs: volley.gapMs };
              this.volleyReadyAt = now + volley.cooldownMs;
            }
          } else plan.strike = target.id;
        }
        this.strikeAt = undefined;
        this.shoving = false;
      }
      if (this.tauntAt !== undefined && now >= this.tauntAt) {
        const target = targets.find(t => t.id === this.tauntTargetId && t.alive);
        if (target) plan.taunt = target.id;
        this.tauntAt = undefined;
        this.tauntTargetId = undefined;
      }
      if (this.reachOut && now >= this.reachOut.at) this.landReach(position, targets, clear, plan);
      if (this.trapAt !== undefined && now >= this.trapAt) {
        if (this.trapSpot) plan.trap = { ...this.trapSpot };
        this.trapAt = undefined;
        this.trapSpot = undefined;
      }
      if (this.cleanseAt !== undefined && now >= this.cleanseAt) {
        const ally = allies.find(a => a.id === this.cleanseTargetId && a.alive);
        if (ally?.afflicted && this.skills.cleanse && Math.hypot(ally.x-position.x, ally.y-position.y) <= this.skills.cleanse.range) plan.cleanse = ally.id;
        this.cleanseAt = undefined;
      }
      if (this.wardAt !== undefined && now >= this.wardAt) {
        const ally = allies.find(a => a.id === this.wardTargetId && a.alive);
        const ward = this.skills.ward;
        if (ally && ward && Math.hypot(ally.x-position.x, ally.y-position.y) <= ward.range) plan.ward = ally.id;
        this.wardAt = undefined;
        // 고갈: 큰 기술을 쓴 뒤 몸이 먼저 버티지 못한다. 기도가 끊기지 않고 끝났으면 무릎을 꿇는다.
        if (ward) {
          this.exhaustedUntil = now + ward.exhaustMs;
          this.pose = plan.pose = 'guard';
          return plan;
        }
      }
      if (this.blessAt !== undefined && now >= this.blessAt) {
        const ally = allies.find(a => a.id === this.blessTargetId && a.alive);
        if (ally && this.rules.bless && Math.hypot(ally.x-position.x, ally.y-position.y) <= this.rules.bless.range) plan.bless = ally.id;
        this.blessAt = undefined;
      }
      if (now < this.until) return plan;
    }
    this.pose = 'guard';
    plan.pose = 'guard';
    // 흰 꽃 정화는 노릴 적이 아직 멀어도 건다(둔화를 달고 싸우는 주인공을 곁에서 붙잡는다).
    if (this.startCleanse(now, position, allies, clear)) { plan.pose = 'attack'; return plan; }
    const target = targets.filter(t => t.alive && Math.hypot(t.x-position.x, t.y-position.y) <= this.reach.engageRadius && clear(t))
      .sort((a, b) => Math.hypot(a.x-position.x, a.y-position.y) - Math.hypot(b.x-position.x, b.y-position.y))[0];
    if (!target) return plan;
    if (this.startWard(now, position, allies, clear)) { plan.pose = 'attack'; return plan; }
    // 축복은 싸움 중에만(노릴 적이 있을 때) 건다.
    if (this.startBlessing(now, position, allies, clear)) { plan.pose = 'attack'; return plan; }
    if (this.startTrap(now, position, target)) { plan.pose = 'attack'; return plan; }
    if (this.startReach(now, position, target)) { plan.pose = 'attack'; return plan; }
    if (this.startTaunt(now, position, target)) { plan.pose = 'attack'; return plan; }
    const dx = target.x-position.x, dy = target.y-position.y, distance = Math.hypot(dx, dy) || 1;
    this.facingX = dx / distance; this.facingY = dy / distance;
    if (now < this.guardUntil) return plan;
    const tooClose = distance < this.rules.keepAway;
    if (!tooClose || now < this.readyAt) this.crowdedSince = undefined;
    // 긴 무기는 공격할 수 있어도 너무 붙어 있으면 backstepMs 동안은 먼저 물러서서 사거리 끝을 맞춘다.
    const makeRoom = tooClose && this.style === 'polearm' && now >= this.readyAt
      && now - (this.crowdedSince ??= now) < this.rules.backstepMs;
    if (this.rules.guard && target.attacking && distance <= NPC_COMBAT.guardRange && now >= this.guardReadyAt) {
      this.guardUntil = now + NPC_COMBAT.guardMs;
      this.guardReadyAt = now + NPC_COMBAT.guardCooldownMs;
    } else if (this.pacifist) {
      // 치지 않는 사람(미렐): 다가가지 않고, keepAway 안으로 들어오면 적을 본 채로 물러서기만 한다.
      if (tooClose) {
        plan.moveX = -dx / distance; plan.moveY = -dy / distance;
        plan.moveScale = this.rules.backstepScale;
        plan.backstep = true;
      }
    } else if (distance > this.reach.attackRange) {
      plan.moveX = dx / distance; plan.moveY = dy / distance;
    } else if (now >= this.readyAt && !makeRoom) {
      // 원거리·보조는 붙어도 쏠 수 있으면 쏜다.
      this.crowdedSince = undefined;
      this.pose = plan.pose = 'attack';
      this.targetId = target.id;
      this.lastReach = undefined;
      // 어깨 밀치기(브람): 쉴 차례가 끝났고 바짝 붙어 있으면 이번 공격은 짧게 준비해 밀쳐 낸다.
      const shove = this.skills.shove;
      this.shoving = !!shove && now >= this.shoveReadyAt && distance <= shove.range;
      if (this.shoving) this.shoveReadyAt = now + shove!.cooldownMs;
      this.strikeAt = now + (this.shoving ? shove!.windupMs : this.reach.attackWindupMs);
      this.until = now + this.reach.attackMs;
      if (this.skin === 'bram') this.bramAttack = { skill: this.shoving ? 'shove' : 'slash', start: now, hit: this.strikeAt };
      this.readyAt = now + this.reach.attackCooldownMs;
    } else if (tooClose) {
      plan.moveX = -dx / distance; plan.moveY = -dy / distance;
      plan.moveScale = this.rules.backstepScale;
      plan.backstep = true;
    }
    return plan;
  }

  /** 덫 놓기: 쉴 차례가 끝났고 노리는 적이 range 안이면 그 적의 발치에 덫을 놓기 시작한다(windupMs 뒤 놓인다). */
  private startTrap(now: number, position: Point, target: Point): boolean {
    const trap = this.skills.trap;
    if (!trap || now < this.trapReadyAt || now < this.readyAt || this.trapAt !== undefined) return false;
    const dx = target.x-position.x, dy = target.y-position.y, distance = Math.hypot(dx, dy);
    if (distance > trap.range) return false;
    this.pose = 'attack';
    this.trapAt = now + trap.windupMs;
    this.trapSpot = { x: target.x, y: target.y };
    this.until = now + Math.max(trap.windupMs, this.reach.attackMs);
    this.trapReadyAt = now + trap.cooldownMs;
    if (distance > 0) { this.facingX = dx / distance; this.facingY = dy / distance; }
    return true;
  }

  /** 앞질러 베기·밧줄 갈고리(이리스): 쉴 차례가 끝났고 노리는 적이 알맞게 떨어져 있으면 준비한다. 갈고리를 먼저 본다. */
  private startReach(now: number, position: Point, target: NpcCombatTarget): boolean {
    if (this.reachOut || now < this.readyAt) return false;
    const dx = target.x-position.x, dy = target.y-position.y, distance = Math.hypot(dx, dy);
    const skill = (['hook', 'dash'] as const).find(id => {
      const rules = this.skills[id];
      return rules && now >= this.reachReadyAt[id] && distance >= rules.minRange && distance <= rules.range;
    });
    if (!skill) return false;
    const rules = this.skills[skill]!;
    this.pose = 'attack';
    this.reachOut = { skill, at: now + rules.windupMs, targetId: target.id };
    this.lastReach = skill;
    this.until = now + rules.windupMs + this.reach.attackMs * 0.5;
    this.readyAt = this.until;
    this.reachReadyAt[skill] = now + rules.cooldownMs;
    this.facingX = dx / distance; this.facingY = dy / distance;
    return true;
  }

  private landReach(position: Point, targets: readonly NpcCombatTarget[], clear: (target: Point) => boolean, plan: CombatPlan): void {
    const { skill, targetId } = this.reachOut!;
    this.reachOut = undefined;
    const target = targets.find(t => t.id === targetId && t.alive);
    if (!target || !clear(target)) return;
    const dx = target.x-position.x, dy = target.y-position.y, distance = Math.hypot(dx, dy) || 1;
    if (distance > this.skills[skill]!.range * 1.25) return;
    if (skill === 'hook') { plan.hook = target.id; return; }
    const step = Math.max(0, distance - NPC_COMBAT.attackRange * 0.8) / distance;
    plan.dash = { id: target.id, to: { x: position.x + dx * step, y: position.y + dy * step } };
  }

  /** 호통(브람): 쉴 차례가 끝났고 노리는 적이 range 안이면 외치기 시작한다(windupMs 뒤 그 적의 시선을 끈다). */
  private startTaunt(now: number, position: Point, target: NpcCombatTarget): boolean {
    const taunt = this.skills.taunt;
    if (!taunt || now < this.tauntReadyAt || now < this.readyAt || this.tauntAt !== undefined) return false;
    const dx = target.x-position.x, dy = target.y-position.y, distance = Math.hypot(dx, dy);
    if (distance > taunt.range) return false;
    this.pose = 'attack';
    this.tauntAt = now + taunt.windupMs;
    if (this.skin === 'bram') this.bramAttack = { skill: 'shout', start: now, hit: this.tauntAt };
    this.tauntTargetId = target.id;
    this.until = now + Math.max(taunt.windupMs, this.reach.attackMs * 0.6);
    this.tauntReadyAt = now + taunt.cooldownMs;
    if (distance > 0) { this.facingX = dx / distance; this.facingY = dy / distance; }
    return true;
  }

  bramMotion(now: number): { skill: 'slash' | 'shove' | 'shout'; frame: number } {
    const a = this.bramAttack;
    if (!a) return { skill: 'slash', frame: 0 };
    const frame = now < (a.start + a.hit) / 2 ? 0 : now < a.hit ? 1
      : a.skill !== 'slash' || now < (a.hit + this.until) / 2 ? 2 : 3;
    return { skill: a.skill, frame };
  }

  /**
   * 막아서기(브람): 주인공(hero)에게 닿으려는 일격을 대신 막을 수 있으면 막고 true. 쓰러져 있거나, 맞는 중이거나,
   * 주인공이 range 밖이거나, 쉴 차례면 false. behindOnly면 앞에서 오는 일격(fromBehind가 아님)도 막지 않는다. 막으면 잠깐 막는 자세로 서고 다음 공격까지 조금 쉰다.
   */
  intercept(now: number, position: Point, hero: Point, fromBehind = false): boolean {
    const rules = this.skills.intercept;
    if (!rules || (rules.behindOnly && !fromBehind) || this.hp <= 0 || now < this.interceptReadyAt || (this.pose === 'hit' && now < this.until)) return false;
    if (Math.hypot(hero.x-position.x, hero.y-position.y) > rules.range) return false;
    this.interceptReadyAt = now + rules.cooldownMs;
    this.strikeAt = undefined;
    this.shoving = false;
    this.tauntAt = undefined;
    this.reachOut = undefined;
    this.pose = 'guard';
    this.guardUntil = now + NPC_COMBAT.guardMs;
    this.readyAt = Math.max(this.readyAt, now + NPC_COMBAT.guardMs);
    this.invulnerableUntil = now + NPC_COMBAT.invulnerableMs;
    return true;
  }

  /** 기도로 도울 아군 하나: 조건에 맞는 사람 가운데 주인공(id 0)을 먼저, 그다음 가까운 사람 */
  private pickAlly(position: Point, allies: readonly NpcCombatAlly[], range: number, clear: (target: Point) => boolean,
    want: (ally: NpcCombatAlly) => boolean): NpcCombatAlly | undefined {
    const away = (a: Point): number => Math.hypot(a.x-position.x, a.y-position.y);
    return allies.filter(a => a.alive && want(a) && away(a) <= range && clear(a))
      .sort((a, b) => (a.id === 0 ? -1 : 0) - (b.id === 0 ? -1 : 0) || away(a) - away(b))[0];
  }

  /** 기도를 시작한다: 그 아군 쪽을 보고 windupMs 동안 공격 자세로 선다. 끝나는 때를 돌려준다. */
  private beginPrayer(now: number, position: Point, ally: Point, windupMs: number): number {
    this.pose = 'attack';
    this.until = now + Math.max(windupMs, this.reach.attackMs);
    const dx = ally.x-position.x, dy = ally.y-position.y, distance = Math.hypot(dx, dy);
    if (distance > 0) { this.facingX = dx / distance; this.facingY = dy / distance; }
    return now + windupMs;
  }

  /** 흰 꽃 정화(미렐): 둔화·잿빛 반점이 걸린 아군이 범위 안에 있으면 기도를 시작한다. */
  private startCleanse(now: number, position: Point, allies: readonly NpcCombatAlly[], clear: (target: Point) => boolean): boolean {
    const cleanse = this.skills.cleanse;
    if (!cleanse || now < this.cleanseReadyAt || this.cleanseAt !== undefined || this.wardAt !== undefined) return false;
    const ally = this.pickAlly(position, allies, cleanse.range, clear, a => !!a.afflicted);
    if (!ally) return false;
    this.cleanseTargetId = ally.id;
    this.cleanseAt = this.beginPrayer(now, position, ally, cleanse.windupMs);
    this.cleanseReadyAt = now + cleanse.cooldownMs;
    return true;
  }

  /** 생명의 장막(미렐): 싸우는 중 장막이 없는 주인공이 범위 안에 있으면 기도를 시작한다(주인공에게만 건다). */
  private startWard(now: number, position: Point, allies: readonly NpcCombatAlly[], clear: (target: Point) => boolean): boolean {
    const ward = this.skills.ward;
    if (!ward || now < this.wardReadyAt || this.wardAt !== undefined || this.cleanseAt !== undefined) return false;
    const ally = this.pickAlly(position, allies, ward.range, clear, a => a.id === 0 && !a.warded);
    if (!ally) return false;
    this.wardTargetId = ally.id;
    this.wardAt = this.beginPrayer(now, position, ally, ward.windupMs);
    this.wardReadyAt = now + ward.cooldownMs;
    return true;
  }

  /** 보조: 축복을 받지 않은 아군이 범위 안에 있으면 기도를 시작한다. 주인공(id 0)을 먼저, 그다음 가까운 사람. */
  private startBlessing(now: number, position: Point, allies: readonly NpcCombatAlly[], clear: (target: Point) => boolean): boolean {
    const bless = this.rules.bless;
    // 미렐은 축복 대신 자기 기술(정화·장막)을 쓴다.
    if (!bless || now < this.blessReadyAt || this.skills.ward) return false;
    const away = (a: Point): number => Math.hypot(a.x-position.x, a.y-position.y);
    const ally = allies.filter(a => a.alive && !a.blessed && away(a) <= bless.range && clear(a))
      .sort((a, b) => (a.id === 0 ? -1 : 0) - (b.id === 0 ? -1 : 0) || away(a) - away(b))[0];
    if (!ally) return false;
    this.pose = 'attack';
    this.blessTargetId = ally.id;
    this.blessAt = now + bless.windupMs;
    this.until = now + Math.max(bless.windupMs, this.reach.attackMs);
    this.blessReadyAt = now + bless.cooldownMs;
    const dx = ally.x-position.x, dy = ally.y-position.y, distance = Math.hypot(dx, dy);
    if (distance > 0) { this.facingX = dx / distance; this.facingY = dy / distance; }
    return true;
  }

  hit(now: number, position: Point, source: Point, damage: number): 'miss' | 'blocked' | 'hit' | 'injured' {
    if (this.hp <= 0 || now < this.invulnerableUntil) return 'miss';
    this.invulnerableUntil = now + NPC_COMBAT.invulnerableMs;
    if (this.pose === 'guard' && now < this.guardUntil
      && (source.x-position.x)*this.facingX + (source.y-position.y)*this.facingY >= 0) return 'blocked';
    this.hp = Math.max(0, this.hp - blessedTaken(Math.max(1, Math.round(damage)), this.blessed(now)));
    this.strikeAt = undefined;
    this.shoving = false;
    this.blessAt = undefined;
    this.trapAt = undefined;
    this.tauntAt = undefined;
    this.cleanseAt = undefined;
    this.wardAt = undefined;
    this.reachOut = undefined;
    this.pose = this.hp > 0 ? 'hit' : 'injured';
    this.until = now + NPC_COMBAT.hitMs;
    return this.pose;
  }
}
