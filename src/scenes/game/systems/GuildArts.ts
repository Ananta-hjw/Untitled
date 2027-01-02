// 길드 단원이 시온의 움직임에 맞춰 쓰는 기술 (규칙과 까닭은 combat/guildArts.ts).
// 신호(cue)는 GuildSystem이 전하고, 피해·막·북소리는 좁은 창구(GuildArtsHost)로 아군 싸움에 맡긴다. Phaser를 쓰지 않는다.
import type { Enemy } from '../../../combat/Enemy';
import { ART_RULES, ArtClock, GUILD_ARTS, type ArtCue } from '../../../combat/guildArts.ts';
import { KNOCKBACK_DAMPING } from '../../../config.ts';
import type { GuildEffectCue } from './GuildArtsView';
import type { Npc } from '../../../entities/Npc';
import type { GuildMemberId } from '../../../story/guild.ts';
import type { Point } from '../../../world/maps.ts';

export interface GuildArtsHost {
  readonly hero: { readonly x: number; readonly y: number; readonly hp: number; readonly maxHp: number };
  readonly enemies: readonly Enemy[];
  /** 기술을 익혔고 지금 서 있는 단원 */
  artist(id: GuildMemberId): Npc | undefined;
  /** 그 단원의 일격 (scale은 보통 일격의 몇 배인지) */
  strike(id: GuildMemberId, enemy: Enemy, scale: number): void;
  shoot(id: GuildMemberId, enemy: Enemy, scale: number, travelMs: number): void;
  /** 적의 눈을 그 단원에게 끈다 */
  draw(npc: Npc, enemy: Enemy, ms: number): void;
  /** 시온에게 일격 하나를 막는 막을 씌운다 */
  ward(ms: number): void;
  /** 시온과 단원 모두의 기세를 올린다 (축복) */
  rally(): void;
  canStand(x: number, y: number): boolean;
  popup(x: number, y: number, text: string, color: string): void;
  effect?(cue: GuildEffectCue, now: number, from: Point, to?: Point): void;
  musician?(npc: Npc, now: number): void;
  dust(x: number, y: number, count: number, spread: number): void;
}

const ART_COLOR = '#ffe3a1';
const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export class GuildArts {
  private readonly clock = new ArtClock<Enemy>();
  private readonly host: GuildArtsHost;

  constructor(host: GuildArtsHost) { this.host = host; }

  cue(cue: ArtCue, now: number, members: readonly GuildMemberId[], foe?: Enemy): void {
    this.clock.cue(cue, now, members.filter(id => this.host.artist(id)), foe);
  }

  update(now: number, members: readonly GuildMemberId[]): void {
    const { hero } = this.host;
    // 낮은 동안 내내 알린다: 쉬던 세드도 쉬는 시간이 끝나면 곧바로 붙는다(쉬는 시간은 ArtClock이 센다).
    if (hero.hp <= hero.maxHp * ART_RULES.prop.at) this.cue('low', now, members);
    for (const { id, foe } of this.clock.due(now)) {
      const npc = this.host.artist(id);
      if (npc && this.play(id, npc, now, foe)) this.host.popup(npc.x, npc.y - 200, GUILD_ARTS[id].name, ART_COLOR);
      else this.clock.giveBack(id);
    }
  }

  /** 기술 하나를 한다. 벨 적이 없어 할 수 없었으면 false */
  private play(id: GuildMemberId, npc: Npc, now: number, foe?: Enemy): boolean {
    const { host } = this;
    switch (id) {
      case 'sed': {
        for (const enemy of this.around(host.hero, ART_RULES.prop.range)) host.draw(npc, enemy, ART_RULES.prop.tauntMs);
        host.ward(ART_RULES.prop.wardMs);
        return true;
      }
      case 'lian':
        if (!foe || !this.alive(foe)) return false;
        host.shoot(id, foe, ART_RULES.shot.scale, ART_RULES.shot.travelMs);
        return true;
      case 'moa': return this.burst(now);
      case 'garen': return !!foe && this.gather(foe, now);
      case 'tabi': return this.follow(npc, now);
      case 'hein':
        host.rally();
        host.musician?.(npc, now);
        host.effect?.('rally', now, npc);
        return true;
    }
  }

  /** 터지는 연기: 둘레의 적을 시온에게서 밀어낸다 */
  private burst(now: number): boolean {
    const { hero } = this.host, { range, push, stunMs } = ART_RULES.burst;
    for (const enemy of this.around(hero, range)) {
      const c = enemy.character, d = far(c, hero) || 1;
      enemy.interrupt(now, stunMs);
      this.move(enemy, (c.x - hero.x) / d * push, (c.y - hero.y) / d * push);
    }
    this.host.effect?.('smoke', now, hero);
    this.host.dust(hero.x, hero.y, 16, 150);
    return true;
  }

  /** 한데 모으기: 헛발을 디딘 적 둘레로 나머지를 그러모은다 */
  private gather(foe: Enemy, now: number): boolean {
    const { range, gap, stunMs } = ART_RULES.gather, to = foe.character;
    const others = this.around(to, range).filter(enemy => enemy !== foe);
    if (!this.alive(foe) || !others.length) return false;
    for (const enemy of others) {
      const c = enemy.character, d = far(c, to), pull = Math.max(0, d - gap) * KNOCKBACK_DAMPING;
      if (!pull) continue;
      enemy.interrupt(now, stunMs);
      this.move(enemy, (to.x - c.x) / d * pull, (to.y - c.y) / d * pull);
      if (!enemy.elite) this.host.effect?.('gather', now, c, to);
      this.host.dust(c.x, c.y, 4, 50);
    }
    return true;
  }

  /** 따라 베기: 시온 앞의 적 등 뒤로 달려가 벤다 */
  private follow(npc: Npc, now: number): boolean {
    const { host } = this, { range, scale, behind } = ART_RULES.follow, { hero } = host;
    const target = this.around(hero, range).sort((a, b) => far(a.character, hero) - far(b.character, hero))[0];
    if (!target) return false;
    const c = target.character, d = far(c, hero) || 1;
    const at = { x: c.x + (c.x - hero.x) / d * behind, y: c.y + (c.y - hero.y) / d * behind * 0.6 };
    host.dust(npc.x, npc.y, 6, 60);
    if (host.canStand(at.x, at.y)) npc.placeAt(at.x, at.y);
    host.effect?.('follow', now, npc, c);
    host.strike('tabi', target, scale);
    return true;
  }

  /** 밀거나 당긴다. 정예는 밀리지 않는다 */
  private move(enemy: Enemy, x: number, y: number): void {
    if (!enemy.elite) enemy.character.knockback.set(x, y);
  }

  private alive(enemy: Enemy): boolean { return enemy.character.alive && !enemy.untouchable && this.host.enemies.includes(enemy); }
  private around(at: Point, range: number): Enemy[] {
    return this.host.enemies.filter(enemy => this.alive(enemy) && far(enemy.character, at) <= range);
  }
}
