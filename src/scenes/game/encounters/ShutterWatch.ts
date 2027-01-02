// 14장 메인 2 「해받이 마을」의 싸움 「덧문이 열리는 동안」 (docs/story-part3.md 제14장). 규칙과 박자는 combat/shutterWatch.ts.
// 이리스가 덧문을 여닫아 신호를 보내는 동안, 불빛을 보고 벽에서 내려온 벽타기에게서 등불을 지킨다.
// 등불이 네 번 흔들리거나 시온이 무릎을 꿇으면 잃는 것 없이 보내던 낱말부터 다시 한다(HERO_FLOOR: 사망 처리와 잔광까지 가지 않는다).
import type { Enemy } from '../../../combat/Enemy';
import { insideArena } from '../../../combat/bossArena.ts';
import { SHUTTER, ShutterWatchRun, nearLamp, type ShutterEvent } from '../../../combat/shutterWatch.ts';
import { SHUTTER_DONE_LINES, VILLAGE_MORNING_AT, VILLAGE_NIGHT_AT } from '../../../story/chapterFourteen.ts';
import { shutterActive, villageNight } from '../../../story/chapterFourteenSteps.ts';
import { beatText, lightWord } from '../../../story/lightWords.ts';
import type { Point } from '../../../world/maps.ts';
import { SHUTTER_ARENA, SIGNAL_STAND, SUNLIT_VILLAGE } from '../../../world/sunlitVillage.ts';
import { CLIMBER_DESCENT_MS } from '../../../world/shutterPainter.ts';
import type { Encounter, EncounterDefinition, EncounterHost, Quarry } from './Encounter';

const CLIMBER = 'wall-climber' as const;
const HERO_FLOOR = 1;
type WatchPose = 'climber-blind' | 'climber-lamp';
interface WatchFoe { readonly id: string; readonly enemy: Enemy; pose?: WatchPose }
interface IncomingClimber { readonly id: string; readonly at: Point; readonly landAt: number }
/** 벽에서 내려서는 자리 (차례로 돌려 쓴다) */
const LANDINGS: readonly Point[] = [
  { x: 2070, y: 1010 }, { x: 3050, y: 1010 }, { x: 2180, y: 920 }, { x: 2940, y: 920 }, { x: 2040, y: 1230 }, { x: 3080, y: 1230 },
];

export class ShutterWatch implements Encounter<Enemy> {
  run?: ShutterWatchRun;
  private readonly host: EncounterHost<Enemy>;
  private readonly foes: WatchFoe[] = [];
  private readonly incoming: IncomingClimber[] = [];
  private seq = 0;
  private phaseMs = 1;
  /** 이미 다 보낸 낱말의 수. 쓰러져도 여기서부터 잇는다 */
  private sentWords = 0;
  private over = false;

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  private get active(): boolean { return !this.over && shutterActive(this.host.quests()); }

  quietMap(): boolean { return this.active; }
  owns(enemy: Enemy): boolean { return this.foes.some(f => f.enemy === enemy); }
  busy(): boolean { return !!this.run; }
  exitBlock(): string | undefined { return this.active ? '신호를 다 보낼 때까지는 등불 곁을 떠날 수 없어' : undefined; }

  /** 시온이 곁에 있으면 시온을, 아니면 등불을 노린다 */
  quarry(enemy: Enemy): Quarry | undefined {
    const hero = this.host.hero();
    if (!this.run || !hero || !this.owns(enemy)) return undefined;
    const c = enemy.character;
    if (Math.hypot(hero.x - c.x, hero.y - c.y) < SHUTTER.heroPull) return undefined;
    return { x: SIGNAL_STAND.x, y: SIGNAL_STAND.y, alive: true };
  }

  update(now: number): void {
    const { host } = this, hero = host.hero();
    if (!this.active || !hero || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    if (!this.run) {
      if (!insideArena(SHUTTER_ARENA, hero.x, hero.y) || host.fightGuide('shutter-watch')) return;
      this.start(now);
    }
    if (host.heroHealth().hp <= HERO_FLOOR) { this.restart('무릎이 꺾였다'); return; }
    this.landClimbers(now);
    const sights = this.foes.filter(f => host.fighting(f.enemy)).map(({ id, enemy: { character: c } }) =>
      ({ id, atLamp: nearLamp(c.x - SIGNAL_STAND.x, c.y - SIGNAL_STAND.y) }));
    for (const { id } of this.incoming) sights.push({ id, atLamp: false });
    for (const event of this.run!.step(now, sights)) this.play(event, now);
    const { run } = this;
    if (!run) return;
    this.showClimbers(run.open, hero, now);
    const word = lightWord(SHUTTER.words[run.word]!);
    host.stage('shutter')?.shutter({ open: run.open, left: run.left(now) / this.phaseMs, beats: word.beats.map(b => b === 'l'), sent: run.sent, danger: run.danger(now) });
    host.holdoutBar(run.progress, '덧문이 열리는 동안',
      `「${word.text}」 ${beatText(word.beats)} · 등불 흔들림 ${run.touches}/${SHUTTER.maxTouches}`, ShutterWatchRun.marks);
  }

  private showClimbers(open: boolean, hero: Point, now: number): void {
    for (const foe of this.foes) {
      if (!this.host.fighting(foe.enemy)) continue;
      const { x, y, sprite } = foe.enemy.character;
      if (!('showPose' in sprite)) continue;
      const clawing = nearLamp(x - SIGNAL_STAND.x, y - SIGNAL_STAND.y)
        && Math.hypot(hero.x - x, hero.y - y) >= SHUTTER.heroPull;
      const pose = open ? (clawing ? 'climber-lamp' : undefined) : 'climber-blind';
      if (pose === 'climber-lamp' && foe.pose !== pose) sprite.snapFacing(SIGNAL_STAND.x - x, SIGNAL_STAND.y - y);
      if (pose) sprite.showPose(pose, Math.floor(now / (open ? 120 : 210)) % 2);
      else if (foe.pose) sprite.endPose();
      foe.pose = pose;
    }
  }

  heroDown(): void { this.cleanup(); }
  destroy(): void { this.cleanup(); }

  private start(now: number): void {
    const { host } = this;
    host.clearMapFoes();
    host.openArena(SHUTTER_ARENA);
    host.closeArena();
    host.setHeroFloor(HERO_FLOOR);
    host.sound?.('warn');
    host.callout('이리스: 벽 밑에 순찰조가 있어! 신호 보낼게, 등불 지켜 줘!');
    this.phaseMs = SHUTTER.startMs;
    this.run = new ShutterWatchRun(now, this.sentWords);
  }

  private play(event: ShutterEvent, now: number): void {
    const { host } = this;
    switch (event.kind) {
      case 'climb':
        for (let i = 0; i < event.count; i++) {
          const at = LANDINGS[this.seq++ % LANDINGS.length]!;
          this.incoming.push({ id: `climber-${this.seq}`, at, landAt: now + CLIMBER_DESCENT_MS });
          host.stage('shutter')?.climberMotion?.('descent', at, now);
        }
        break;
      case 'open':
        this.phaseMs = event.ms;
        for (const { enemy } of this.foes) if (host.fighting(enemy)) enemy.wake(now);
        if (event.word === 0 && this.run!.sent === 0 && this.run!.touches === 0) host.callout('덧문이 열렸다 · 불빛을 보고 달려든다!');
        break;
      case 'close':
        this.phaseMs = event.ms;
        for (const { enemy } of this.foes) if (host.fighting(enemy)) enemy.interrupt(now, event.ms);
        break;
      case 'touched': {
        // 불에 덴 놈은 벽으로 튕겨 나간다. 다음에 덧문이 열릴 때 다시 채운다.
        const foe = this.foes.find(f => f.id === event.id);
        if (foe) {
          host.stage('shutter')?.climberMotion?.('recoil', foe.enemy.character, now);
          host.vanish(foe.enemy);
        }
        host.dust(SIGNAL_STAND.x, SIGNAL_STAND.y, 14, now, 90);
        host.shake(180, 0.005);
        host.sound?.('heavy');
        if (event.touches < SHUTTER.maxTouches) host.callout('이리스: 등불이 흔들렸어! 이 낱말 처음부터 다시!');
        break;
      }
      case 'word': {
        this.sentWords = event.word + 1;
        const next = SHUTTER.words[event.word + 1];
        host.callout(`「${lightWord(SHUTTER.words[event.word]!).text}」를 보냈다!${next ? ` 다음은 「${lightWord(next).text}」` : ''}`);
        break;
      }
      case 'failed': this.restart('등불이 꺼졌다'); break;
      case 'done': this.finish(); break;
    }
  }

  private landClimbers(now: number): void {
    for (let i = this.incoming.length - 1; i >= 0; i--) {
      const { id, at, landAt } = this.incoming[i]!;
      if (now < landAt) continue;
      this.incoming.splice(i, 1);
      const enemy = this.host.spawnStory(CLIMBER, at.x, at.y, SHUTTER.level);
      if (this.run?.open) enemy.wake(now);
      else enemy.interrupt(now, this.run?.left(now) ?? 1);
      this.foes.push({ id, enemy });
    }
  }

  private restart(reason: string): void {
    const { host } = this;
    this.cleanup();
    host.healHero?.();
    host.placeHero(VILLAGE_NIGHT_AT);
    host.callout(`${reason} · 보낸 낱말은 그대로다. 다시 자리를 잡고 지켜 보자`);
  }

  private finish(): void {
    const { host } = this;
    this.cleanup();
    this.over = true;
    host.speak(SHUTTER_DONE_LINES, () => {
      host.record({ type: 'kill', map: host.mapId, encounter: 'shutter-watch' });
      host.turnTo(VILLAGE_MORNING_AT, host.mapId, { title: '이튿날 아침', sub: '해받이 마을 · 어디선가 노랫소리가 들린다' });
    });
  }

  private cleanup(): void {
    const { host } = this;
    if (this.run) host.setHeroFloor(0);
    this.run = undefined;
    for (const { enemy } of this.foes) if (host.fighting(enemy)) host.vanish(enemy);
    this.foes.length = 0;
    this.incoming.length = 0;
    host.stage('shutter')?.clearClimberDescents?.();
    host.stage('shutter')?.shutter(undefined);
    host.hideBossBar();
    host.liftArena();
  }
}

export const SHUTTER_WATCH_ENCOUNTER: EncounterDefinition<Enemy, ShutterWatch> = {
  id: 'shutter-watch',
  // 낮에 마을에 들어와 같은 장면에서 밤의 방어전까지 이어질 수 있다.
  preloadSpawns: (quests, mapId) => (mapId === SUNLIT_VILLAGE || villageNight(quests)) ? [{ key: CLIMBER }] : [],
  nextArena: quests => shutterActive(quests) ? SHUTTER_ARENA : undefined,
  create: host => new ShutterWatch(host),
};
