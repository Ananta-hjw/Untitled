import { HeroAttack } from '../src/scenes/game/hero/HeroAttack.ts';
import { HeroDodge } from '../src/scenes/game/hero/HeroDodge.ts';
import { HeroGuard } from '../src/scenes/game/hero/HeroGuard.ts';
import { HeroHurt } from '../src/scenes/game/hero/HeroHurt.ts';
import { HeroInput } from '../src/scenes/game/hero/HeroInput.ts';
import { TimeFeel } from '../src/scenes/game/hero/TimeFeel.ts';
import { CombatFeedback } from '../src/scenes/game/CombatFeedback.ts';

/** 어떤 메서드든 받아 "이름(값, …)"으로 적는 가짜 부품 */
export const recorder = (name, log) => new Proxy({}, {
  get: (_, method) => (...args) => { log.push([`${name}.${String(method)}`, ...args]); },
});

export const names = log => log.map(([name]) => name);

/** 가짜 인물: 체력과 밀려남만 있다 */
export function fakeCharacter(o = {}) {
  const c = {
    x: 0, y: 0, hp: 100, maxHp: 100, hpFloor: 0, alive: true, facing: 1, isAttacking: false, invulnerableUntil: 0,
    knockback: { x: 0, y: 0, set(x, y) { this.x = x; this.y = y; } },
    hurt(amount) { c.hp = Math.max(c.hpFloor, c.hp - amount); if (c.hp <= 0) c.alive = false; return !c.alive; },
    setMaxHp(max) { c.maxHp = max; c.hp = Math.min(c.hp, max); },
    flash() {}, endAttack() { c.isAttacking = false; },
    ...o,
  };
  return c;
}

export function fakeEnemy(o = {}) {
  return {
    kind: 'slime', level: 3, boss: false, elite: false, midBoss: undefined, strikeDamageScale: 1, untouchable: false,
    lastStrikeAt: 0, heavyRush: false, stagger: undefined, stats: { name: '슬라임', damage: 20, height: 90, defense: 1 },
    character: fakeCharacter({ x: 60 }),
    chargingNow: () => false, interrupted: 0, interrupt() { this.interrupted++; },
    onParried: () => ({ outcome: 'none', step: 1, total: 1 }), onUnboundParried() {}, shotParried() {},
    ...o,
  };
}

/** 주인공 전투의 객체들이 장면에서 받는 것. 규칙을 가진 순수 부품은 진짜를, 그림과 소리는 받아 적는 가짜를 쓴다. */
export function fakeCombat(o = {}) {
  const log = [];
  const feel = new TimeFeel();
  const host = {
    log,
    now: 1000,
    player: fakeCharacter(),
    rig: undefined,
    enemies: [],
    talking: false,
    ground: { move: (x, y, dx, dy) => ({ x: x + dx, y: y + dy }), hasClearPath: () => true },
    input: new HeroInput(), dodge: new HeroDodge(), attack: new HeroAttack(), guard: new HeroGuard(), hurt: new HeroHurt(),
    absorb: {
      state: { tier: 0 }, active: undefined, held: false,
      gain(...args) { log.push(['absorb.gain', ...args]); },
      lose() { const had = this.held; this.held = false; return had; },
      reflect(...args) { log.push(['absorb.reflect', ...args]); },
      banner: () => undefined,
    },
    style: recorder('style', log),
    gains: { ...recorder('gains', log), power: (...a) => log.push(['gains.power', ...a]), resonance: (...a) => log.push(['gains.resonance', ...a]),
      resonanceOnParry: (...a) => log.push(['gains.resonanceOnParry', ...a]), rally: () => 0, rallyAll: () => 0 },
    aim: { forget: () => log.push(['aim.forget']) },
    stats: { maxHp: 100, damageMin: 10, damageMax: 10 },
    feedback: new CombatFeedback({
      impacts: recorder('impacts', log), effects: recorder('effects', log), audio: recorder('audio', log), hud: recorder('hud', log),
      popups: recorder('popups', log), numbers: recorder('numbers', log), camera: recorder('camera', log), feel,
    }),
    blockHeld: false,
    finaleShowing: false,
    damageScale: () => 1,
    mitigated: raw => raw,
    taken: raw => raw,
    isBoss: () => false,
  };
  for (const name of ['stopMoving', 'dismissHint', 'refreshHud', 'interruptSkills', 'record', 'died', 'questEvent', 'focusCompanion', 'resolveHit', 'bossRoar', 'clearPresses']) {
    host[name] = (...args) => { log.push([name, ...args]); };
  }
  return Object.assign(host, o);
}
