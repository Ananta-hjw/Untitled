import type Phaser from 'phaser';
import type { Enemy } from '../../../combat/Enemy';
import type { Npc, NpcCombatActs } from '../../../entities/Npc';
import {
  BLESS_DURATION_MS, blessDamageScale, fighterSkills, insideTrap, isFighterSkin, type NpcCombatAlly,
} from '../../../entities/npcCombat';
import { npcSkin } from '../../../world/npcs';
import { MIREL_SUPPORT_ART, registerBossEffect } from '../../../combat/bossEffectArt';
import { BossEffectBursts } from '../../../combat/BossEffectBursts';

import arrowUrl from '../../../assets/characters/kaya/arrow.webp?url';
import snareUrl from '../../../assets/characters/kaya/snare.webp?url';

const ARROW_TEXTURE = 'ally-kaya-arrow';
const SNARE_TEXTURE = 'ally-kaya-snare';
const CLEANSE_FRAMES = ['cleanse-gather', 'cleanse-rise', 'cleanse-fade'] as const;
const WARD_BREAK_FRAMES = ['ward-break'] as const;

export function preloadKayaEffects(scene: Phaser.Scene): void {
  if (!scene.textures.exists(ARROW_TEXTURE)) scene.load.image(ARROW_TEXTURE, arrowUrl);
  if (!scene.textures.exists(SNARE_TEXTURE)) scene.load.image(SNARE_TEXTURE, snareUrl);
}

/** 아군이 쏜 화살 하나 (startAt 전에는 아직 시위를 떠나지 않았다) */
export interface AllyShot {
  npc: Npc; enemy: Enemy; fromX: number; fromY: number; startAt: number; arriveAt: number; damage: number; art?: Phaser.GameObjects.Image;
}

/** 바닥에 놓인 덫. fixed는 서브 「카야의 덫」의 밭고랑 덫 자리(세지도 거두지도 않고, 걸리면 다시 놓인다) */
export interface AllyTrap {
  x: number; y: number; armAt: number; until: number; bindMs: number; radiusX: number; radiusY: number; fixed?: boolean; art?: Phaser.GameObjects.Image;
  /** 걸린 뒤 다시 놓이기까지 (없으면 밭고랑 덫의 시간) */
  rearmMs?: number;
}

/** 아군 싸움이 장면에서 읽고 부르는 것 (모두 지금 값) */
export interface AllyHost {
  readonly scene: Phaser.Scene;
  readonly hero: { readonly x: number; readonly y: number; readonly alive: boolean };
  readonly enemies: readonly Enemy[];
  /** 축복할 아군(주인공 다음, id 1부터): 싸울 수 있는 수비대, 그다음 동료 */
  allyNpcs(): Npc[];
  /** 아군의 일격·화살이 적에게 닿았다(피해, 처치, 경험치는 장면이 주인공의 일격과 같은 길로 처리한다). push는 밀어내는 힘 */
  strike(npc: Npc, enemy: Enemy, damage: number, time: number, push?: number): void;
  popup(x: number, y: number, text: string, color: string): void;
  dust(x: number, y: number, count: number, time: number, spread: number): void;
  /** 주인공에게 둔화나 잿빛 반점이 걸려 있는가 (미렐의 흰 꽃 정화가 지운다) */
  heroAfflicted(now: number): boolean;
  /** 주인공의 둔화와 잿빛 반점을 지운다 */
  cleanseHero(): void;
  /** 같은 기술을 다른 이름으로 부르는 사람(길드의 모아)의 이름 */
  artName?(npc: Npc, art: 'cleanse' | 'ward' | 'spent'): string | undefined;
}

/** 카야가 싸우며 놓는 덫은 셋까지(밭고랑의 덫 자리는 세지 않는다) */
const MAX_PLACED_TRAPS = 3;

/**
 * 아군(수비대·동료·손님)의 화살, 덫, 축복. 장면의 `init()`에서 새로 만들고 `create()`에서 `build()`로 그림판을 만든다.
 * 근접 일격과 화살이 닿는 일은 장면(`host.strike`)이 한다. 수비병이 다쳤다 회복하는 일은 이야기 단계에 묶여 있어 장면에 둔다.
 */
export class AllySystem {
  shots: AllyShot[] = [];
  traps: AllyTrap[] = [];
  /** 덫에 묶인 적과 풀리는 게임 시각 (서브 「카야의 덫」은 묶인 덩굴이만 센다) */
  readonly boundUntil = new Map<Enemy, number>();
  /** 주인공이 축복받은 동안의 끝 시각 */
  blessUntil = 0;
  /** 주인공에게 걸린 생명의 장막(미렐)이 사라지는 시각. 일격 하나를 막으면 바로 사라진다(consumeWard). */
  wardUntil = 0;
  /** 호통(브람)에 시선이 끌린 적: 누구를 노리는지와 풀리는 게임 시각 */
  readonly taunts = new Map<Enemy, { npc: Npc; until: number }>();
  private shotGraphics?: Phaser.GameObjects.Graphics;
  private trapGraphics?: Phaser.GameObjects.Graphics;
  private blessGround?: Phaser.GameObjects.Graphics;
  private wardStarted = 0;
  private wardArt?: Phaser.GameObjects.Image;
  private supportBursts?: BossEffectBursts;

  constructor(private readonly host: AllyHost) {}

  /** 화살·덫·축복 고리를 그릴 그림판 (장면의 create에서 한 번) */
  build(): void {
    const add = this.host.scene.add;
    this.shotGraphics = add.graphics().setDepth(9000);
    this.trapGraphics = add.graphics().setDepth(-46);
    this.blessGround = add.graphics().setDepth(-47);
    if (registerBossEffect(this.host.scene, MIREL_SUPPORT_ART)) {
      this.wardArt = add.image(0, 0, MIREL_SUPPORT_ART, 'ward-cast').setName('mirel-ward')
        .setOrigin(0.5, 0.90).setVisible(false);
      this.supportBursts = new BossEffectBursts(this.host.scene, MIREL_SUPPORT_ART);
    }
  }

  /** 주인공이 지금 축복받고 있는가 (주는 피해 +10%, 받는 피해 -10%) */
  heroBlessed(now: number): boolean { return now < this.blessUntil; }

  /** 주인공에게 생명의 장막이 걸려 있는가 */
  heroWarded(now: number): boolean { return now < this.wardUntil; }

  /** 장막이 걸려 있으면 일격 하나를 막고 사라진다: 막았으면 true (장면의 onEnemyStrike가 맞기 직전에 묻는다) */
  consumeWard(now: number): boolean {
    if (!this.heroWarded(now)) return false;
    this.wardUntil = 0;
    this.wardArt?.setVisible(false);
    const { x, y } = this.host.hero;
    this.supportBursts?.play(WARD_BREAK_FRAMES, x, y - 84, y + 4, now, 460, 200);
    return true;
  }

  /** 이 적이 지금 덫에 묶여 있는가 */
  trapBound(enemy: Enemy, now: number): boolean { return (this.boundUntil.get(enemy) ?? 0) > now; }

  /**
   * 아군 한 사람의 싸움 처리: 근접 일격, 화살, 축복, 덫. damageFor가 있으면 일격·화살 피해를 그것으로 바꾼다(동료).
   * 동료 피해는 주인공 피해에서 오므로, 축복 배율은 여기서 한 번만 곱한다(Npc는 프로필 피해에만 곱한다).
   */
  acts(npc: Npc, time: number, damageFor?: (enemy: Enemy) => number): NpcCombatActs {
    const damageOf = (enemy: Enemy, base: number): number => {
      const given = damageFor?.(enemy);
      return given === undefined ? base : given * blessDamageScale(npc.blessed(time));
    };
    return {
      strike: (id, damage) => {
        const enemy = this.host.enemies[id];
        if (enemy) this.host.strike(npc, enemy, damageOf(enemy, damage), time);
      },
      // 연사(카야)는 화살마다 delayMs씩 늦게 시위를 떠난다. 떠나기 전에는 그리지 않는다(update).
      shoot: (id, damage, travelMs, delayMs = 0) => {
        const enemy = this.host.enemies[id];
        if (!enemy) return;
        const startAt = time + delayMs;
        this.shots.push({ npc, enemy, fromX: npc.x, fromY: npc.y, startAt, arriveAt: startAt + travelMs, damage: damageOf(enemy, damage) });
      },
      bless: (allyId) => this.bless(allyId, time),
      trap: (x, y) => this.placeTrap(npc, x, y, time),
      // 어깨 밀치기(브람): 세게 치고 멀리 밀어낸다(보스는 장면이 조금만 민다).
      shove: (id, damage, push) => {
        const enemy = this.host.enemies[id];
        if (!enemy) return;
        this.host.strike(npc, enemy, damageOf(enemy, damage), time, push);
        this.host.popup(npc.x, npc.y - 190, '밀치기', '#ffd9a0');
        this.host.dust(enemy.character.x, enemy.character.y, 6, time, 60);
      },
      // 앞질러 베기(이리스): 달려온 자리에 먼지가 인다. 베는 피해는 strike가 준다.
      dash: (id, from) => {
        this.host.dust(from.x, from.y, 6, time, 70);
        this.host.popup(npc.x, npc.y - 190, '앞질러 베기', '#bfe9ff');
      },
      // 밧줄 갈고리(이리스): 떨어진 적을 제 앞으로 당긴다(밀어내는 힘을 거꾸로).
      hook: (id, damage, pull) => {
        const enemy = this.host.enemies[id];
        if (!enemy) return;
        // 공중에서 잡아당긴 벼랑 매는 돌을 놓치고 땅에 닿는다.
        enemy.skillsOf('cliff-hawk')?.cancel(time);
        this.host.strike(npc, enemy, damageOf(enemy, damage), time, -pull);
        this.host.popup(npc.x, npc.y - 190, '밧줄 갈고리', '#ffd9a0');
        this.host.dust(enemy.character.x, enemy.character.y, 5, time, 50);
      },
      // 호통(브람): 그 적이 durationMs 동안 이 사람을 노린다.
      taunt: (id, durationMs) => {
        const enemy = this.host.enemies[id];
        if (!enemy || !enemy.character.alive) return;
        this.draw(npc, enemy, time, durationMs);
        this.host.popup(npc.x, npc.y - 200, '호통!', '#ffb47a');
      },
      // 흰 꽃 정화(미렐): 둔화와 잿빛 반점을 지운다. 아군 사람에게는 둔화가 걸리지 않아 주인공만 받는다.
      cleanse: (allyId) => {
        const p = this.host.hero;
        if (allyId !== 0 || !p.alive || !this.host.heroAfflicted(time)) return;
        this.host.cleanseHero();
        this.host.popup(p.x, p.y - 200, this.host.artName?.(npc, 'cleanse') ?? '흰 꽃 정화', '#f4f0ff');
        if (this.supportBursts) this.supportBursts.play(CLEANSE_FRAMES, p.x, p.y - 76, p.y + 4, time, 650, 160);
        else this.host.dust(p.x, p.y, 5, time, 50);
      },
      // 생명의 장막(미렐): 주인공에게 lastMs 동안 일격 하나를 막는 막을 건다.
      ward: (allyId, lastMs) => {
        const p = this.host.hero;
        if (allyId !== 0 || !p.alive) return;
        this.wardHero(time, lastMs);
        this.host.popup(p.x, p.y - 200, this.host.artName?.(npc, 'ward') ?? '생명의 장막', '#fff6e0');
        this.host.popup(npc.x, npc.y - 190, this.host.artName?.(npc, 'spent') ?? '…하아', '#d9d2e9');
      },
    };
  }

  /** 주인공에게 lastMs 동안 일격 하나를 막는 막을 씌운다 */
  wardHero(time: number, lastMs: number): void {
    this.wardUntil = time + lastMs;
    this.wardStarted = time;
  }

  /** 그 적이 durationMs 동안 이 사람을 노리게 한다 */
  draw(npc: Npc, enemy: Enemy, time: number, durationMs: number): void {
    this.taunts.set(enemy, { npc, until: time + durationMs });
  }

  /** 주인공과 싸우는 아군 모두에게 축복을 건다 */
  blessAll(now: number): void {
    for (const ally of this.allies(now)) if (ally.alive) this.bless(ally.id, now);
  }

  /** 호통에 시선이 끌려 이 적이 지금 노리는 아군 (없거나 풀렸거나 그 아군이 싸울 수 없으면 undefined) */
  tauntedBy(enemy: Enemy, now: number): Npc | undefined {
    const taunt = this.taunts.get(enemy);
    if (!taunt) return undefined;
    if (now >= taunt.until || !enemy.character.alive || !taunt.npc.canFight || !taunt.npc.visible) {
      this.taunts.delete(enemy);
      return undefined;
    }
    return taunt.npc;
  }

  /** 보조 유형이 축복할 아군 목록. id 0은 주인공, 1부터는 싸우는 아군(수비대·동료) 순서. bless가 같은 순서로 찾는다. */
  allies(now: number): NpcCombatAlly[] {
    const p = this.host.hero;
    return [
      { id: 0, x: p.x, y: p.y, alive: p.alive, blessed: this.heroBlessed(now), afflicted: this.host.heroAfflicted(now), warded: this.heroWarded(now) },
      ...this.host.allyNpcs().map((n, i) => ({ id: i + 1, x: n.x, y: n.y, alive: n.canFight, blessed: n.blessed(now) })),
    ];
  }

  /** 보조 유형의 기도가 끝났다: 그 아군에게 잠깐 축복을 건다(체력은 채우지 않는다). */
  bless(allyId: number, now: number): void {
    if (allyId === 0) {
      const p = this.host.hero;
      if (!p.alive) return;
      this.blessUntil = now + BLESS_DURATION_MS;
      this.host.popup(p.x, p.y - 200, '축복', '#cfe9a0');
      return;
    }
    const npc = this.host.allyNpcs()[allyId - 1];
    if (!npc) return;
    npc.receiveBlessing(now);
    this.host.popup(npc.x, npc.y - 180, '축복', '#cfe9a0');
  }

  /** 카야의 덫: 적의 발밑에 놓는다. armMs 뒤부터 lifeMs 동안, 처음 밟은 보통 적 하나를 bindMs 묶는다(보스는 묶지 않는다). */
  placeTrap(npc: Npc, x: number, y: number, time: number): void {
    const skin = npc.def.skin ?? npcSkin(npc.def);
    const rules = isFighterSkin(skin) ? fighterSkills(skin).trap : undefined;
    if (!rules) return;
    const placed = this.traps.filter(t => !t.fixed);
    if (placed.length >= MAX_PLACED_TRAPS) {
      placed[0].art?.destroy();
      this.traps = this.traps.filter(t => t !== placed[0]);
    }
    this.traps.push({ x, y, armAt: time + rules.armMs, until: time + rules.armMs + rules.lifeMs,
      bindMs: rules.bindMs, radiusX: rules.radiusX, radiusY: rules.radiusY });
  }

  /**
   * 밭고랑의 덫 자리(서브 「카야의 덫」): spots가 있으면 아직 없을 때만 놓고, 없으면 거둔다.
   * 놓인 덫은 사라지지 않고 걸린 뒤 rearmMs 지나 다시 놓인다(update).
   */
  syncFixedTraps(spots: readonly { x: number; y: number }[], now: number, rule: { bindMs: number; radiusX: number; radiusY: number; rearmMs?: number }): void {
    if (!spots.length) {
      for (const trap of this.traps) if (trap.fixed) trap.art?.destroy();
      this.traps = this.traps.filter(t => !t.fixed);
      return;
    }
    if (this.traps.some(t => t.fixed)) return;
    for (const p of spots) {
      this.traps.push({ x: p.x, y: p.y, armAt: now, until: Infinity, bindMs: rule.bindMs,
        radiusX: rule.radiusX, radiusY: rule.radiusY, fixed: true, rearmMs: rule.rearmMs });
    }
  }

  /** 한 프레임: 화살을 날리고, 덫을 확인하고, 축복 고리를 그린다. rearmMs는 밭고랑 덫이 다시 놓이기까지의 시간 */
  update(time: number, rearmMs: number): void {
    this.supportBursts?.update(time);
    this.updateShots(time);
    this.updateTraps(time, rearmMs);
    this.drawBlessings(time);
  }

  private shotsDirty = false;
  private trapsDirty = false;
  private blessDirty = false;
  private readonly arrowPool: Phaser.GameObjects.Image[] = [];

  private releaseArrow(art?: Phaser.GameObjects.Image): void {
    if (!art) return;
    art.setVisible(false);
    this.arrowPool.push(art);
  }

  /** 아군 화살: 날아가는 동안 적의 지금 자리를 따라가고, 닿을 때 적이 살아 있으면 맞는다. */
  private updateShots(time: number): void {
    const g = this.shotGraphics;
    if (this.shotsDirty) { g?.clear(); this.shotsDirty = false; }
    if (!this.shots.length) return;
    let keep = 0;
    for (let i = 0; i < this.shots.length; i++) {
      const shot = this.shots[i]!;
      const c = shot.enemy.character;
      if (!c.alive || shot.enemy.untouchable) {
        this.releaseArrow(shot.art);
        shot.art = undefined;
        continue;
      }
      if (time < shot.startAt) { this.shots[keep++] = shot; continue; }
      const t = shot.arriveAt <= shot.startAt ? 1 : Math.min(1, (time - shot.startAt) / (shot.arriveAt - shot.startAt));
      if (t >= 1) {
        this.releaseArrow(shot.art);
        shot.art = undefined;
        this.host.strike(shot.npc, shot.enemy, shot.damage, time);
        continue;
      }
      if (g) {
        const fromY = shot.fromY - 80, toY = c.y - 65;
        const x = shot.fromX + (c.x - shot.fromX) * t, y = fromY + (toY - fromY) * t - Math.sin(Math.PI * t) * 26;
        const dx = c.x - shot.fromX, dy = toY - fromY;
        const scene = this.host.scene;
        if (npcSkin(shot.npc.def) === 'kaya' && scene.textures.exists(ARROW_TEXTURE)) {
          shot.art ??= this.arrowPool.pop() ?? scene.add.image(x, y, ARROW_TEXTURE).setOrigin(.02, .5).setDepth(9000).setName(ARROW_TEXTURE);
          shot.art.setPosition(x, y).setRotation(Math.atan2(dy - Math.cos(Math.PI * t) * Math.PI * 26, dx) + Math.PI)
            .setScale(36 / shot.art.width).setVisible(true);
          this.shots[keep++] = shot;
          continue;
        }
        this.shotsDirty = true;
        const len = Math.hypot(dx, dy) || 1;
        const tailX = x - dx / len * 30, tailY = y - dy / len * 30;
        g.lineStyle(3, 0xf3e2b8, 0.95).lineBetween(tailX, tailY, x, y);
        g.fillStyle(0xfff6dc, 1).fillCircle(x, y, 3);
      }
      this.shots[keep++] = shot;
    }
    this.shots.length = keep;
  }

  /** 덫: 걸린 적을 묶고 사라진다. 놓인 동안 바닥에 나무 테와 덩굴 올가미를 그린다. */
  private updateTraps(time: number, rearmMs: number): void {
    const g = this.trapGraphics;
    if (this.trapsDirty) { g?.clear(); this.trapsDirty = false; }
    if (!this.traps.length && !this.boundUntil.size) return;
    if (this.traps.length) {
      let write = 0;
      for (let idx = 0; idx < this.traps.length; idx++) {
        const trap = this.traps[idx];
        if (time >= trap.until) {
          trap.art?.destroy();
          continue;
        }
        const armed = time >= trap.armAt;
        if (armed) {
          const caught = this.host.enemies.find(e => e.character.alive && !e.boss && !e.midBoss && !e.untouchable
            && insideTrap(trap, trap, e.character.x, e.character.y));
          if (caught) {
            const c = caught.character;
            caught.interrupt(time, trap.bindMs);
            this.boundUntil.set(caught, time + trap.bindMs);
            c.knockback.set(0, 0);
            c.flash(0xd8f0b0);
            this.host.popup(c.x, c.y - 150, '덫에 걸렸다', '#d8f0b0');
            this.host.dust(c.x, c.y, 6, time, 60);
            // 밭고랑의 덫 자리(서브 「카야의 덫」)는 사라지지 않고 잠시 뒤 다시 놓인다.
            if (!trap.fixed) {
              trap.art?.destroy();
              continue;
            }
            trap.art?.setAlpha(.45);
            trap.armAt = time + (trap.rearmMs ?? rearmMs);
            this.traps[write++] = trap;
            continue;
          }
        }
        if (g) {
          const a = armed ? 0.9 : 0.45;
          const scene = this.host.scene;
          if (scene.textures.exists(SNARE_TEXTURE)) {
            trap.art ??= scene.add.image(trap.x, trap.y, SNARE_TEXTURE).setOrigin(.5, .76).setDepth(-46).setName(SNARE_TEXTURE);
            trap.art.setScale(trap.radiusX * 2 / trap.art.width).setAlpha(a);
            this.traps[write++] = trap;
            continue;
          }
          this.trapsDirty = true;
          g.lineStyle(4, 0x7a5a36, a).strokeEllipse(trap.x, trap.y, trap.radiusX * 2, trap.radiusY * 2);
          g.lineStyle(2, 0x5f8a3a, a).strokeEllipse(trap.x, trap.y, trap.radiusX * 1.3, trap.radiusY * 1.3);
          for (let i = 0; i < 6; i++) {
            const angle = i / 6 * Math.PI * 2;
            g.lineBetween(trap.x + Math.cos(angle) * trap.radiusX * 0.65, trap.y + Math.sin(angle) * trap.radiusY * 0.65,
              trap.x + Math.cos(angle) * trap.radiusX, trap.y + Math.sin(angle) * trap.radiusY);
          }
        }
        this.traps[write++] = trap;
      }
      this.traps.length = write;
    }
    // 덫에 묶인 적의 발밑에 덩굴 올가미를 그린다(묶여 있는 동안).
    if (g && this.boundUntil.size) {
      for (const [enemy, until] of this.boundUntil) {
        if (until <= time || !enemy.character.alive) { this.boundUntil.delete(enemy); continue; }
        this.trapsDirty = true;
        const c = enemy.character;
        g.lineStyle(4, 0x5f8a3a, 0.85).strokeEllipse(c.x, c.y, 70, 26);
        g.lineStyle(2, 0xd8f0b0, 0.7).strokeEllipse(c.x, c.y, 50, 18);
      }
    }
  }

  /** 축복을 받은 사람 발밑에 옅은 연둣빛 고리를 그린다(게임 시계로 깜박인다). */
  private drawBlessings(now: number): void {
    const g = this.blessGround;
    if (!g) return;
    if (this.blessDirty) { g.clear(); this.blessDirty = false; }
    const ring = (x: number, y: number, size: number): void => {
      this.blessDirty = true;
      const pulse = 0.7 + 0.2 * Math.sin(now / 220);
      g.fillStyle(0xe4f5a8, 0.16 * pulse).fillEllipse(x, y + 2, size, size * 0.32);
      g.lineStyle(4, 0xe4f5a8, pulse).strokeEllipse(x, y + 2, size, size * 0.32);
    };
    const p = this.host.hero;
    if (this.heroBlessed(now) && p.alive) ring(p.x, p.y, 96);
    // 생명의 장막: 주인공 둘레에 흰 꽃잎빛 막이 숨 쉬듯 감돈다.
    if (this.wardArt?.visible) this.wardArt.setVisible(false);
    if (this.heroWarded(now) && p.alive) {
      const pulse = 0.65 + 0.25 * Math.sin(now / 260);
      if (this.wardArt) {
        const remaining = this.wardUntil - now;
        this.wardArt.setFrame(now - this.wardStarted < 240 ? 'ward-cast' : 'ward-hold')
          .setPosition(p.x, p.y).setDepth(p.y + 3)
          .setDisplaySize(174 + pulse * 10, 188 + pulse * 12)
          .setAlpha(pulse * Math.min(1, remaining / 420)).setVisible(true);
      } else {
        this.blessDirty = true;
        g.fillStyle(0xfffbf0, 0.1 * pulse).fillEllipse(p.x, p.y - 70, 150, 190);
        g.lineStyle(3, 0xfff6e0, 0.75 * pulse).strokeEllipse(p.x, p.y - 70, 150, 190);
      }
    }
    for (const npc of this.host.allyNpcs()) if (npc.blessed(now)) ring(npc.x, npc.y, 86);
  }
}
