// 퀘스트 14 「안개를 잣는 자」의 종 버티기 흐름 (docs/refactor-plan.md 8단계 ④).
// 사당 마당 결계 자리에 들어서면 경고 → 결계 → 안개를 잣는 자가 일어서고, 장면이 만든 MistHoldout(combat/MistHoldout.ts)이
// 종 나르기·들어 올리기·매듭을 맡는다. 이 사건은 시작과 경고, 매 프레임 진행 막대, 실패와 성공, 종소리 뒤 다시 열기만 맡는다.
// 시온이 쓰러지는 것만 보통 죽음(잔광)이고, 나머지 실패는 대사 뒤 버티기를 처음부터 다시 한다(장면의 failMistHoldout).
// 규칙은 순수 combat/holdout.ts, 본체를 베어 흩는 일과 고치 베기는 장면의 칼 판정이 맡는다.
import { insideArena } from '../../../combat/bossArena.ts';
import { BOSS } from '../../../combat/bossPattern.ts';
import { HOLDOUT_TITLES } from '../../../combat/bossTitles.ts';
import { holdoutActive } from '../../../story/chapterTwo.ts';
import { HOLDOUT_ARENA } from '../../../world/mistIsland.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { HoldoutFailure } from '../../../combat/holdout';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 장면이 만든 버티기 (combat/MistHoldout.ts)에서 이 사건이 쓰는 것 */
export interface HoldoutRun {
  readonly busy: boolean;
  readonly progress: number;
  readonly label: string;
  readonly detail: string;
  /** 시온이 안개 실에 붙잡혀 있는지 */
  readonly heroCaught: boolean;
  update(now: number, dodging: boolean): void;
  ringBell(now: number): void;
  clear(): void;
}

/** 종소리가 가라앉은 뒤 사당 마당을 다시 열 때까지 (ms) */
export const HOLDOUT_RELOAD_MS = 2600;
const HOLDOUT_MARKERS: readonly number[] = [0.25, 0.5];

export class MistHoldoutFight<E> implements Encounter<E> {
  /** 도는 버티기 */
  run?: HoldoutRun;
  /** 안개를 잣는 자 본체 (칼로 베면 흩어지는 적) */
  caster?: E;
  /** 경고가 끝나는 시각 (게임 시계) */
  warningEnd?: number;
  /** 종소리 뒤 맵을 다시 여는 시각 (게임 시계) */
  reloadAt?: number;
  /** 이 프레임의 시각: 성공과 실패는 run.update 안에서 알려 온다 */
  private now = 0;
  private readonly host: EncounterHost<E>;

  constructor(host: EncounterHost<E>) {
    this.host = host;
  }

  /** 주인공이 움직인 뒤 한 프레임 (보스 포효·이동·메뉴 중에는 장면이 부르지 않는다) */
  afterHero(now: number): void {
    this.now = now;
    const host = this.host;
    if (this.reloadAt !== undefined) {
      this.run?.update(now, false);
      if (now >= this.reloadAt) {
        this.reloadAt = undefined;
        host.reopenMap();
      }
      return;
    }
    const hero = host.hero();
    if (!hero || !holdoutActive(host.quests(), host.mapId) || !host.heroAlive()) return;
    if (!this.run && this.warningEnd === undefined && insideArena(HOLDOUT_ARENA, hero.x, hero.y)) {
      // 처음 맞붙을 때는 안내 창을 먼저 띄우고, 닫힌 다음 프레임에 경고·흔들림·알림을 시작한다.
      if (host.fightGuide('mist-holdout')) return;
      this.warningEnd = now + BOSS.warningMs;
      host.showWarning('안개를 잣는 자', now, '종이 걸릴 때까지 버티세요', HOLDOUT_TITLES['mist-holdout']);
      host.openArena(HOLDOUT_ARENA);
      host.shake(BOSS.warningMs * 0.3, 0.003);
      host.clearFoesExcept('mist-weaver');
      host.callout('사당 마당의 안개가 한데 뭉친다!');
    }
    if (this.warningEnd !== undefined) {
      host.updateWarning(now);
      if (now < this.warningEnd) return;
      this.warningEnd = undefined;
      host.hideWarning();
      host.closeArena();
      this.start(now);
    }
    const run = this.run;
    if (!run) return;
    run.update(now, host.heroDodging());
    if (run.heroCaught) host.stopHero();
    if (run.busy) host.holdoutBar(run.progress, run.label, run.detail, HOLDOUT_MARKERS);
  }

  owns(enemy: E): boolean {
    return enemy === this.caster;
  }

  /** 시온이 쓰러졌다: 버티기를 거두고 본체를 숨긴다 (다시 일어나면 처음부터) */
  heroDown(): void {
    this.run?.clear();
    this.run = undefined;
    if (this.caster !== undefined) {
      this.host.vanish(this.caster);
      this.caster = undefined;
    }
    this.warningEnd = undefined;
  }

  private start(now: number): void {
    const started = this.host.startMistHoldout(now, {
      fail: failure => this.fail(failure),
      succeed: () => this.finish(),
    });
    if (!started) return;
    this.run = started.run;
    this.caster = started.caster;
    this.host.titleCard('안개를 잣는 자', HOLDOUT_TITLES['mist-holdout'], now);
  }

  private fail(failure: HoldoutFailure): void {
    this.host.failMistHoldout(failure);
  }

  /** 종이 걸리고 매듭이 묶였다: 종이 울려 권속이 가라앉고, 고치가 이슬처럼 풀린다. */
  private finish(): void {
    const host = this.host;
    const now = this.now;
    this.run?.ringBell(now);
    host.releaseCocoons();
    host.hideBossBar();
    host.liftArena();
    host.flash(0xfff1c8, 0.45, 420);
    host.shake(260, 0.004);
    host.callout('청동 종이 울렸다 · 안개를 잣는 자가 가라앉는다');
    host.fightOver(true);
    host.record({ type: 'kill', map: host.mapId, monster: 'mist-weaver', encounter: 'mist-holdout' });
    // 종소리가 가라앉으면 깨어난 사람들과 조안이 있는 사당 마당으로 다시 연다.
    this.reloadAt = now + HOLDOUT_RELOAD_MS;
  }

}

export const MIST_HOLDOUT_ENCOUNTER: EncounterDefinition<Enemy, MistHoldoutFight<Enemy>> = {
  id: 'mist-holdout',
  nextArena: (quests, map) => holdoutActive(quests, map) ? HOLDOUT_ARENA : undefined,
  create: host => new MistHoldoutFight(host),
};
