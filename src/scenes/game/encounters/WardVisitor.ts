// 11장 메인 1 「잠든 병실의 손님」: 리네아를 깨우지 않고 낯선 이에게 다가가는 싸움. 규칙은 combat/wardVisitor.ts, 대사는 story/chapterEleven.ts,
// 꽃잎 벽과 코 고는 소리는 병실의 연출(world/stages/wardVisitor.ts)이 그린다. 시온은 다치지 않고, 실패하면 처음부터 다시 할 뿐이다.
import { ROUNDS, WARD, WardVisitorRun, type WardEvent } from '../../../combat/wardVisitor.ts';
import { LOCOMOTION } from '../../../entities/locomotion.ts';
import { VISITOR_LEAVES, VISITOR_MEETING, VISITOR_WAKES, WARD_DAWN } from '../../../story/chapterEleven.ts';
import { visitorHere } from '../../../story/chapterElevenSteps.ts';
import type { Enemy } from '../../../combat/Enemy';
import { CORNER_BED, HOSPICE_WARD } from '../../../world/hospiceRooms.ts';
import type { Point } from '../../../world/maps';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 사람이 누워 있는 침상들 (침상 곁에서는 칼을 휘두르지 않는다) */
const BEDS: readonly Point[] = [{ x: 563, y: 530 }, { x: 974, y: 530 }, CORNER_BED];
/** 밀려나는 데 걸리는 시간 */
const GLIDE_MS = 260;
/** 낯선 이가 미렐에게 자리를 내주는 줄 (VISITOR_LEAVES의 앞 세 줄까지가 낯선 이의 차례) */
const LEAVING_LINES = 3;
const SNORE_TEXT = { loud: '코 고는 소리에 묻힌다', falter: '코 고는 소리가 끊기려 한다', hush: '조용하다 · 칼도 구르기도 멈추세요' } as const;

export class WardVisitor implements Encounter<Enemy> {
  /** 지금 도는 싸움 (화면 테스트도 읽는다) */
  run?: WardVisitorRun;
  private readonly host: EncounterHost<Enemy>;
  private opened = false;
  private over = false;
  private swinging = false;
  private rolling = false;
  private glide?: { from: Point; to: Point; at: number };

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  private get active(): boolean { return !this.over && visitorHere(this.host.quests()); }

  // 병실은 실내 감속(indoorSpeedScale)이 이미 걸리므로 이중 감속되지 않게 상쇄해 WARD.walkScale을 그대로 맞춘다.
  walkScale(): number { return this.active ? WARD.walkScale / LOCOMOTION.indoorSpeedScale : 1; }
  busy(): boolean { return !!this.run; }

  afterHero(now: number, dt: number): void {
    const { host } = this, hero = host.hero();
    if (!this.active || !hero || host.talking() || host.cutscene() || host.traveling()) return;
    if (!this.opened) { this.open(); return; }
    // 안내 창을 읽고 난 다음 프레임에 시작한다.
    this.run ??= new WardVisitorRun(now, BEDS);
    const { run } = this;
    this.slide(now);
    const swinging = host.heroSwinging(), rolling = host.heroDodging();
    const swung = swinging && !this.swinging, rolled = rolling && !this.rolling;
    this.swinging = swinging;
    this.rolling = rolling;
    for (const event of run.step(now, dt, { x: hero.x, y: hero.y, swung, rolled })) this.play(event, now, hero);
    if (this.over) return;
    const { gathering } = run, snore = run.snore(now);
    host.stage('ward')?.petals({
      walls: run.walls, snore,
      gathering: gathering && { gap: gathering.gap, bloom: 1 - Math.max(0, gathering.until - now) / WARD.gatherMs },
    }, now);
    host.holdoutBar(run.progress(hero), '리네아 곁으로', `뒤척임 ${run.stirs}/${WARD.stirsToWake} · ${SNORE_TEXT[snore]}`);
  }

  destroy(): void { this.host.stage('ward')?.petals(undefined, 0); }

  private open(): void {
    const { host } = this;
    this.opened = true;
    host.placeHero({ ...WARD.start });
    host.speak(VISITOR_MEETING, () => { host.fightGuide('ward-visitor'); });
  }

  private play(event: WardEvent, now: number, hero: Point): void {
    const { host } = this;
    switch (event.kind) {
      case 'cut': host.dust(event.at.x, event.at.y, 7, now, 70); break;
      case 'pushed': this.pushTo(event.to, hero, now); break;
      case 'stir': host.callout(event.why === 'hush' ? '(멈춰. 깬다.)' : '(침상 곁이야. 칼은 안 돼.)'); break;
      case 'gust':
        this.pushTo(event.to, hero, now);
        host.flash(0xf4ecff, 0.3, 320);
        host.callout(event.round === ROUNDS.length - 1 ? '낯선 이: 조금만 물러서 주시겠어요?' : '낯선 이: 그 칼, 여기서는 조심해 주세요.');
        break;
      case 'woke':
        this.glide = undefined;
        host.stopHero();
        host.stage('ward')?.petals(undefined, now);
        host.speak(VISITOR_WAKES, () => {
          this.run?.restartNow(host.now());
          host.placeHero({ ...WARD.start });
        });
        break;
      case 'restart': host.placeHero({ ...WARD.start }); this.glide = undefined; break;
      case 'done': this.finish(); break;
    }
  }

  private pushTo(to: Point, from: Point, now: number): void {
    this.glide = { from: { x: from.x, y: from.y }, to: { ...to }, at: now };
    this.host.dust(from.x, from.y, 5, now, 60);
  }

  /** 밀려나는 동안: 처음엔 빠르고 끝에서 느려진다. 프레임 수와 상관없이 같은 자리에 닿는다. */
  private slide(now: number): void {
    if (!this.glide) return;
    const { from, to, at } = this.glide, t = Math.min(1, (now - at) / GLIDE_MS), k = 1 - (1 - t) ** 2;
    const next = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    if (this.host.walkable(next.x, next.y)) this.host.placeHero(next);
    if (t >= 1) this.glide = undefined;
  }

  private finish(): void {
    const { host } = this;
    this.over = true;
    this.run = undefined;
    host.stopHero();
    host.hideBossBar();
    host.stage('ward')?.petals(undefined, host.now());
    host.speak(VISITOR_LEAVES.slice(0, LEAVING_LINES), () => {
      host.stage('ward')?.visitorLeaves();
      host.speak(VISITOR_LEAVES.slice(LEAVING_LINES), () => {
        host.record({ type: 'kill', map: host.mapId, encounter: 'ward-visitor' });
        host.turnTo({ ...WARD_DAWN }, HOSPICE_WARD, { title: '새벽', sub: '치유원 병실 · 리네아 곁에서 밤을 새웠다' });
      });
    });
  }
}

export const WARD_VISITOR_ENCOUNTER: EncounterDefinition<Enemy, WardVisitor> = {
  id: 'ward-visitor',
  create: host => new WardVisitor(host),
};
