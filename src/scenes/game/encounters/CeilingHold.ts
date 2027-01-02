// 13장 메인 3의 「천장이 버티는 동안」: 카이렌이 백을 세는 동안 더미 셋의 받침돌을 파쇄 일격으로 깬다.
// 셈과 되돌아갈 자리의 규칙은 combat/ceilingHold.ts, 더미와 돌가루의 그림은 world/stages/oldMine.ts.
// 백을 넘기거나 시온이 쓰러지면 마지막으로 더미를 연 때로 되돌아간다. 잃는 것은 없다(잔광도 남지 않는다).
import { CEILING_HOLD, CeilingHoldRun, MINE_HEAPS, countWord, type CeilingEvent } from '../../../combat/ceilingHold.ts';
import type { Enemy } from '../../../combat/Enemy';
import { ceilingOutLines, MINE_YARD } from '../../../story/chapterThirteen.ts';
import { ceilingHeld } from '../../../story/chapterThirteenSteps.ts';
import type { CeilingView } from '../../../world/minePainter';
import { HEAP_SPOTS, HOLD_RETRY_AT } from '../../../world/oldMine.ts';
import { STONE_GORGE } from '../../../world/stoneGorge.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 싸우는 동안 시온의 체력이 멈추는 바닥. 여기 닿으면 쓰러진 것으로 친다. */
const HERO_FLOOR = 1;
const CALLS: Readonly<Record<number, string>> = { 30: '카이렌: 서른.', 50: '카이렌: 쉰입니다.', 70: '카이렌: 일흔. 서두르십시오.' };
const HEAP_NAMES = ['첫째 더미', '둘째 더미', '셋째 더미'] as const;

const CEILING_MARKERS: readonly number[] = CEILING_HOLD.calls.map(call => call / CEILING_HOLD.limit);

export class CeilingHold implements Encounter<Enemy> {
  /** 지금 도는 셈 (화면 테스트도 읽는다) */
  run?: CeilingHoldRun;
  private readonly host: EncounterHost<Enemy>;
  private readonly foes: Enemy[] = [];
  private view?: CeilingView;
  private over = false;
  private rescueCount?: number;

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  owns(enemy: Enemy): boolean { return this.foes.includes(enemy); }
  busy(): boolean { return !!this.run || this.rescueCount !== undefined; }

  update(now: number): void {
    const { host } = this;
    if (this.over || !ceilingHeld(host.quests()) || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    if (this.rescueCount !== undefined) {
      if (!host.stage('mine')?.evacuating) this.finish(this.rescueCount);
      return;
    }
    if (!this.run) {
      if (host.fightGuide('ceiling-hold')) return;
      this.start(new CeilingHoldRun(now));
      host.callout('카이렌: 하나.');
    }
    const run = this.run!;
    if (host.heroHealth().hp <= HERO_FLOOR) return this.fallBack('무릎이 꺾였다');
    for (const event of run.step(now)) this.play(event, now);
    if (this.run !== run) return;
    const count = run.count(now);
    this.show(run, count);
    host.holdoutBar(count / CEILING_HOLD.limit, '카이렌의 셈', `${countWord(Math.max(1, count))} · ${HEAP_NAMES[run.opened]}의 받침돌을 파쇄 일격으로`, CEILING_MARKERS);
  }

  heroDown(): void { this.cleanup(); }

  /** 장면이 닫힌다: 적과 막대는 장면과 함께 사라지므로(몸이 이미 없을 수 있다) 체력 바닥만 돌려놓는다 */
  destroy(): void {
    if (this.run) this.host.setHeroFloor(0);
    this.run = undefined;
    this.foes.length = 0;
  }

  private start(run: CeilingHoldRun): void {
    this.run = run;
    this.host.setHeroFloor(HERO_FLOOR);
  }

  private show(run: CeilingHoldRun, count: number): void {
    this.view = { opened: run.opened, strain: count / CEILING_HOLD.limit, strike: stone => this.strike(stone) };
    this.host.stage('mine')?.ceiling(this.view);
  }

  private play(event: CeilingEvent, now: number): void {
    const { host } = this;
    if (event.kind === 'failed') return this.fallBack('백을 넘기고 말았다');
    if (event.kind === 'call') {
      host.callout(CALLS[event.count]!);
      host.shake(200, 0.003);
      host.sound?.('frost-crack');
      return;
    }
    const heap = HEAP_SPOTS[event.heap]!;
    for (const { key, dx, dy } of MINE_HEAPS[event.heap]!.foes) {
      const foe = host.spawnStory(key, heap.x + dx, heap.y + dy, CEILING_HOLD.level);
      foe.wake(now);
      this.foes.push(foe);
      host.dust(heap.x + dx, heap.y + dy, 8, now, 70);
    }
    host.sound?.('warn');
  }

  private strike(stone: number): void {
    const { host, run } = this;
    if (!run) return;
    const now = host.now(), count = run.count(now), index = run.opened;
    const at = HEAP_SPOTS[index]!, result = run.strike(stone);
    if (!result) return;
    host.sound?.('heavy');
    host.dust(at.x - 90, at.y, 14, now, 120);
    if (result === 'wrong') {
      host.shake(420, 0.007);
      host.callout(`결이 끊긴 돌이었다! 천장이 흔들린다 (셈 +${CEILING_HOLD.wrongBeats})`);
      return;
    }
    host.stage('mine')?.collapse(index, now);
    host.shake(360, 0.009);
    host.flash(0xfff0c8, 0.25, 220);
    if (result === 'out') {
      this.rescueCount = count;
      host.stage('mine')?.evacuate(now);
      this.cleanup();
      host.callout('이리스: 뚫렸다! 다친 분부터!');
      return;
    }
    host.callout(`더미가 앞으로 쏟아졌다! 석공이 버팀목을 세운다 (${run.opened}/${MINE_HEAPS.length})`);
  }

  /** 마지막으로 더미를 연 때로: 마물을 치우고, 체력을 채우고, 그 칸의 어귀에 다시 선다 */
  private fallBack(reason: string): void {
    const { host } = this, run = this.run!, now = host.now();
    const opened = run.opened, count = run.retryCount(now);
    this.clearFoes();
    host.healHero?.();
    host.placeHero(HOLD_RETRY_AT[opened]!);
    host.flash(0x000000, 0.7, 420);
    this.start(new CeilingHoldRun(now, opened, count));
    host.callout(`${reason} · 잃은 것은 없다. ${HEAP_NAMES[opened]}부터 다시`);
  }

  private finish(count: number): void {
    const { host } = this;
    this.over = true;
    this.rescueCount = undefined;
    host.speak(ceilingOutLines(countWord(Math.min(CEILING_HOLD.limit - 1, Math.max(CEILING_HOLD.outAt, count)))), () => {
      host.record({ type: 'kill', map: host.mapId, encounter: 'ceiling-hold' });
      host.turnTo({ x: MINE_YARD.x + 20, y: MINE_YARD.y + 60 }, STONE_GORGE, { title: '갱도 밖', sub: '바위 협곡 · 다섯 사람이 모두 나왔다' });
    });
  }

  private clearFoes(): void {
    for (const foe of this.foes) if (this.host.fighting(foe)) this.host.vanish(foe);
    this.foes.length = 0;
  }

  private cleanup(): void {
    if (!this.run) return;
    this.run = undefined;
    this.view = undefined;
    this.clearFoes();
    this.host.setHeroFloor(0);
    this.host.hideBossBar();
    this.host.stage('mine')?.ceiling(undefined);
  }
}

export const CEILING_HOLD_ENCOUNTER: EncounterDefinition<Enemy, CeilingHold> = {
  id: 'ceiling-hold',
  preloadSpawns: quests => quests['stone-wearer']?.status === 'active' ? MINE_HEAPS.flatMap(heap => heap.foes) : [],
  create: host => new CeilingHold(host),
};
