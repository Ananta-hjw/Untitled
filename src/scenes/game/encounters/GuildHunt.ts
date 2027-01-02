// 별채 길드 터의 동행 토벌 (자료는 story/guild.ts의 GUILD_HUNTS, 한 판의 규칙은 combat/guildHunt.ts).
// 편성한 길드원은 systems/GuildSystem.ts가 함께 싸우게 한다.
// 시온의 체력은 1에서 멈춘다(HERO_FLOOR): 져도 잃는 것 없이 길드 터로 돌아간다.
import type { ContactResult, Enemy } from '../../../combat/Enemy';
import { ENEMY } from '../../../config.ts';
import { GuildHuntRun, HUNT, goalText, type HuntEvent, type RaidHelp } from '../../../combat/guildHunt.ts';
import { FIERCE, GUILD_SAVE_KEY, findHunt, huntLevel, parseGuild, raidHelp, type GuildHuntDef, type HuntWaveSpawn } from '../../../story/guild.ts';
import type { QuestEvent } from '../../../story/quests.ts';
import { GUILD_CENTER, GUILD_HUNT_CENTER } from '../../../world/guildTown.ts';
import type { Point } from '../../../world/maps.ts';
import type { RaidSide } from '../../../world/guildHuntPainter.ts';
import { MIMIC_ARENA, StepMimicHunt } from './StepMimic.ts';
import type { Encounter, EncounterDefinition, EncounterHost, Quarry, SnareLayout } from './Encounter.ts';

const RETURN_DELAY_MS = 2600;
const HERO_FLOOR = 1;
/** 덫에 걸린 동안에만 칼이 닿는 재빠른 짐승 */
const NIMBLE = 'ember-wolf';
const SLIPPED: ContactResult = { blocked: true, popup: '빠르다' };
/** 셋이 함께 베면 글씨가 쏟아지므로, 한 마리의 「빠르다」는 이만큼 사이를 두고 띄운다 */
const SLIPPED_QUIET: ContactResult = { blocked: true };
const SLIPPED_GAP_MS = 1500;

/** 짐승이 수레에 달라붙는 자리 (수레 몸보다 조금 바깥) */
const CART_SIDE = { x: 118, y: 52 };
/** 멀리서 쫓아올 때 시온 쪽으로 바라보는 거리 */
const LURE_STEP = 300;

/** 등불에서 물러나 선 단원의 자리 (등불까지의 거리에 견준 비율) */
const POST_REACH = 0.82;
/** 불 항아리: 등불 둘레의 적이 입는 피해와 얼이 빠져 있는 시간 */
const POT = { scale: 2.2, reach: 190, stunMs: 1300 } as const;
const SIDES = { east: '동쪽', west: '서쪽', north: '북쪽', south: '남쪽' } as const;
const sideOf = ({ dx, dy }: HuntWaveSpawn): RaidSide => Math.abs(dx) > Math.abs(dy) * 1.1
  ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north';

interface Foe { readonly enemy: Enemy; readonly leader: boolean; snared: boolean; readonly order: number }

export class GuildHuntEncounter implements Encounter<Enemy> {
  /** 지금 도는 한 판 (화면 테스트도 읽는다) */
  readonly run?: GuildHuntRun;
  private readonly host: EncounterHost<Enemy>;
  private readonly hunt?: GuildHuntDef;
  /** 거친 의뢰: 적이 더 높고 질기다 */
  private readonly fierce: boolean;
  /** 이 싸움이 벌어지는 자리의 한가운데 */
  private readonly center: Point;
  private readonly foes: Foe[] = [];
  private readonly help: RaidHelp;
  private begun = false;
  private returnAt?: number;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
    const state = parseGuild(host.readSave(GUILD_SAVE_KEY)), { activeHunt, activeFierce } = state;
    this.hunt = findHunt(activeHunt);
    this.help = raidHelp(state);
    this.fierce = !!activeFierce;
    this.center = this.hunt?.yard ? GUILD_CENTER : GUILD_HUNT_CENTER;
    if (this.hunt) this.run = new GuildHuntRun(this.hunt.goal, this.hunt.waves.length, this.help);
  }

  built(): void { this.host.setHeroFloor(HERO_FLOOR); }

  /** 첫 프레임에 알린다 (built 때는 화면 글이 아직 만들어지지 않았다) */
  private begin(now: number): void {
    this.begun = true;
    const { host, hunt } = this;
    if (hunt) host.callout(`${this.fierce ? '거친 의뢰 · ' : ''}${hunt.name} · ${goalText(hunt.goal).name}`);
    else {
      host.callout('고른 토벌이 없다');
      this.returnAt = now + 900;
    }
  }

  quietMap(): boolean { return true; }
  owns(enemy: Enemy): boolean { return this.foes.some(foe => foe.enemy === enemy); }
  busy(): boolean { return !!this.run && !this.run.result; }

  snares(): SnareLayout | undefined {
    const goal = this.hunt?.goal;
    if (goal?.kind !== 'lure') return undefined;
    return { spots: goal.snares.map(({ x, y }) => ({ x: this.center.x + x, y: this.center.y + y })), ...HUNT.snare };
  }

  /** 습격의 밤에는 단원들이 등불을 나눠 지킨다 */
  crewPosts(): readonly Point[] | undefined {
    const goal = this.hunt?.goal;
    return goal?.kind === 'lamps' ? goal.lamps.map(at => this.place({ x: at.x * POST_REACH, y: at.y * POST_REACH + 20 })) : undefined;
  }

  private place({ x, y }: Point): Point { return { x: this.center.x + x, y: this.center.y + y }; }
  private fromCenter({ x, y }: Point): Point { return { x: x - this.center.x, y: y - this.center.y }; }

  /** 지키기에서는 시온이 멀면 짐수레로 몰려간다. 그 밖의 토벌에서는 멀리 떨어져도 시온을 놓치지 않고 쫓아온다 */
  quarry(enemy: Enemy): Quarry | undefined {
    const hero = this.host.hero();
    if (!this.run || this.run.result || !hero || !this.owns(enemy)) return undefined;
    const { x, y } = enemy.character, dx = hero.x - x, dy = hero.y - y, far = Math.hypot(dx, dy);
    if (this.run.cart !== undefined) {
      if (far < HUNT.cart.heroPull) return undefined;
      // 수레 몸에 막히지 않게 제 쪽 모서리로 다가간다.
      const cx = x - this.center.x, cy = y - this.center.y, size = Math.hypot(cx / CART_SIDE.x, cy / CART_SIDE.y) || 1;
      return { x: this.center.x + cx / size, y: this.center.y + cy / size, alive: true };
    }
    const lamp = this.prey(enemy);
    if (lamp) return far < HUNT.lamp.heroPull ? undefined : { ...lamp, alive: true };
    return Math.abs(dx) < ENEMY.aggroX ? undefined : { x: x + dx / far * LURE_STEP, y: y + dy / far * LURE_STEP, alive: true };
  }

  /** 습격의 밤: 이 적이 노리는 켜진 등불. 가까운 둘 가운데 하나를 번갈아 노려 한곳에만 몰리지 않는다 */
  private prey(enemy: Enemy): Point | undefined {
    const goal = this.hunt?.goal, glow = this.run?.lamps;
    if (goal?.kind !== 'lamps' || !glow) return undefined;
    const at = this.fromCenter(enemy.character), order = this.foes.find(foe => foe.enemy === enemy)?.order ?? 0;
    const near = goal.lamps.filter((_, i) => glow[i]! > 0).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
    const lamp = near[order % Math.min(2, near.length)];
    // 기둥에 막히지 않게 제 쪽으로 조금 물러난 자리로 다가간다.
    if (!lamp) return undefined;
    const far = Math.hypot(at.x - lamp.x, at.y - lamp.y) || 1;
    return this.place({ x: lamp.x + (at.x - lamp.x) / far * 44, y: lamp.y + (at.y - lamp.y) / far * 30 });
  }

  /** 토벌에서 쓰러뜨린 적은 본편 퀘스트에 세지 않는다. */
  event(event: QuestEvent): boolean {
    if (event.type === 'parry') this.run?.parried();
    return event.type === 'kill';
  }

  update(now: number, dt: number): void {
    const { host, run, hunt } = this, hero = host.hero();
    if (!this.begun) this.begin(now);
    if (this.returnAt !== undefined) {
      if (now < this.returnAt) return;
      this.returnAt = undefined;
      host.returnToGuildTown?.();
      return;
    }
    if (!run || run.result || !hunt || !hero || host.traveling() || host.talking()) return;
    this.collect(now);
    const leader = this.foes.find(foe => foe.leader)?.enemy.character;
    const events = run.step(dt * 1000, {
      hero: this.fromCenter(hero), hp: host.heroHealth().hp,
      foes: this.foes.map(foe => this.fromCenter(foe.enemy.character)),
      leader: leader && leader.hp / leader.maxHp,
    });
    let bitten = false;
    for (const event of events) bitten = this.play(event, now) || bitten;
    if (run.cart !== undefined) host.stage('hunt')?.cart?.(run.cart / HUNT.cart.health, bitten, now);
    if (run.onSeal !== undefined) host.stage('hunt')?.seal?.(run.progress, run.onSeal);
    if (run.lamps) host.stage('hunt')?.lamps?.(run.lamps, now);
    if (!run.result) host.holdoutBar(run.progress, hunt.name, run.detail);
  }

  destroy(): void {
    this.host.setHeroFloor(0);
    this.foes.length = 0;
  }

  /** 규칙이 알린 일을 한다. 수레가 물어뜯겼으면 true */
  private play(event: HuntEvent, now: number): boolean {
    const { host } = this, hunt = this.hunt!;
    switch (event.kind) {
      case 'wave':
        host.stage('hunt')?.clearOmen?.(now);
        (hunt.waves[event.wave] ?? []).forEach((spawn, order) => this.raise(spawn, now, order));
        return false;
      case 'omen': {
        const wave = hunt.waves[event.wave] ?? [];
        host.stage('hunt')?.omen?.(wave.map(spawn => ({
          ...this.place({ x: spawn.dx, y: spawn.dy }), side: sideOf(spawn), climber: spawn.key === 'wall-climber',
        })), now, this.help.omenMs);
        host.callout(`${[...new Set(wave.map(spawn => SIDES[sideOf(spawn)]))].join('과 ')}에서 온다!`);
        host.sound?.('warn');
        return false;
      }
      case 'snuffed': {
        const at = this.place(this.lampAt(event.lamp));
        host.dust(at.x, at.y, 8, now, 70);
        host.shake(140, 0.003);
        host.callout('등불이 꺼졌다!');
        return false;
      }
      case 'relit': {
        const at = this.place(this.lampAt(event.lamp));
        host.dust(at.x, at.y - 40, 5, now, 40);
        host.callout('등불을 다시 켰다');
        return false;
      }
      case 'pot': this.throwPot(event.lamp, now); return false;
      case 'bitten':
        host.shake(160, 0.004);
        host.sound?.('heavy');
        host.dust(this.center.x, this.center.y, 10, now, 90);
        return true;
      case 'over':
        host.stage('hunt')?.clearOmen?.(now);
        for (const { enemy } of this.foes) {
          host.dust(enemy.character.x, enemy.character.y, 6, now, 60);
          host.vanish(enemy);
        }
        this.foes.length = 0;
        host.hideBossBar();
        host.callout(host.finishGuildHunt?.(this.run!.result!) ?? `${hunt.name} 끝`);
        this.returnAt = now + RETURN_DELAY_MS;
        return false;
    }
  }

  private lampAt(i: number): Point {
    const goal = this.hunt!.goal;
    return goal.kind === 'lamps' ? goal.lamps[i]! : { x: 0, y: 0 };
  }

  /** 대장간에서 불 항아리를 던져, 등불에 달라붙은 적을 떼어 낸다 */
  private throwPot(lamp: number, now: number): void {
    const { host } = this, at = this.place(this.lampAt(lamp));
    host.flash(0xffb060, 0.16, 180);
    host.sound?.('heavy');
    host.dust(at.x, at.y, 14, now, 120);
    for (const { enemy } of [...this.foes]) {
      const { x, y } = enemy.character;
      if (Math.hypot(x - at.x, (y - at.y) * 1.5) > POT.reach) continue;
      host.blowFrom?.({ x: at.x, y: at.y + 1 }, enemy, POT.scale);
      if (host.fighting(enemy)) enemy.interrupt(now, POT.stunMs);
      else if (enemy.kind === 'wall-climber') host.stage('hunt')?.climberRecoil?.({ x, y }, now);
    }
  }

  /** 쓰러진 적을 빼고, 시온을 놓치고 서성이는 적을 다시 부르고, 덫에서 풀려난 늑대를 센다 */
  private collect(now: number): void {
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const foe = this.foes[i]!;
      if (!this.host.fighting(foe.enemy)) { this.foes.splice(i, 1); continue; }
      if (foe.enemy.state === 'wander') foe.enemy.wake(now);
      if (foe.enemy.kind !== NIMBLE) continue;
      const snared = this.snared(foe.enemy);
      if (foe.snared && !snared) this.run!.escaped();
      foe.snared = snared;
    }
  }

  private snared(enemy: Enemy): boolean { return !!this.host.snared?.(enemy); }

  private raise({ key, dx, dy, rise = 0, hpScale = 1, leader }: HuntWaveSpawn, now: number, order = 0): void {
    const { host } = this, { x, y } = this.place({ x: dx, y: dy });
    const level = huntLevel(this.hunt!, host.heroLevel?.() ?? 1, this.fierce) + rise;
    const enemy = host.spawnStory(key, x, y, level, hpScale * (this.fierce ? FIERCE.hpScale : 1));
    // 본편 경험치·드랍·마물 수첩 기록과 완전히 분리한다.
    enemy.rewardless = true;
    if (this.hunt!.goal.kind === 'lure' && key === NIMBLE) {
      let quietUntil = 0;
      enemy.setContactRule((_from, piercing, impact) => {
        if (piercing || this.snared(enemy)) return undefined;
        const time = impact?.time ?? 0;
        if (time < quietUntil) return SLIPPED_QUIET;
        quietUntil = time + SLIPPED_GAP_MS;
        return SLIPPED;
      });
    }
    enemy.wake(now);
    if (!this.hunt!.yard || key !== 'wall-climber') host.dust(x, y, 8, now, 80);
    this.foes.push({ enemy, leader: !!leader, snared: false, order });
  }
}

export const GUILD_HUNT_ENCOUNTER: EncounterDefinition<Enemy, GuildHuntEncounter | StepMimicHunt> = {
  id: 'guild-hunt',
  preloadSpawns(_quests, _map, readSave) {
    const hunt = findHunt(parseGuild(readSave(GUILD_SAVE_KEY)).activeHunt);
    if (hunt?.goal.kind === 'duel') return [{ key: 'step-mimic' }];
    return [...new Set(hunt?.waves.flat().map(spawn => spawn.key))].map(key => ({ key }));
  },
  nextArena(_quests, _map, readSave) {
    return findHunt(parseGuild(readSave(GUILD_SAVE_KEY)).activeHunt)?.goal.kind === 'duel' ? MIMIC_ARENA : undefined;
  },
  create(host) {
    const { activeHunt, activeFierce } = parseGuild(host.readSave(GUILD_SAVE_KEY)), hunt = findHunt(activeHunt);
    return hunt?.goal.kind === 'duel' ? new StepMimicHunt(host, hunt, !!activeFierce) : new GuildHuntEncounter(host);
  },
};
