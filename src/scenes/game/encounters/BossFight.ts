// 보스전의 공통 흐름 (docs/refactor-plan.md 8단계 ②): 경고 → 결계 열기·주인공 끌어들이기 → 등장 → 체력 막대 → 쓰러짐.
// 1장 보스(습격 무리), 정원지기, 수련 어미, 결투가 같은 흐름을 쓴다. 각 사건은 warn()으로 부탁만 하고,
// 무엇을 외칠지·결계를 어디에 열지·2페이즈에 무엇을 할지는 BossWarnOptions로 넘긴다.
// 장면과 Phaser 없이 Node 테스트로 확인한다(tools/boss-fight.test.mjs). 적 하나는 기술을 한 번에 하나씩 쓴다는
// 규칙은 적(Enemy) 안의 일이라 여기서 건드리지 않는다.
import type { Arena } from '../../../combat/bossArena';
import { bossTitle, type BossTitle } from '../../../combat/bossTitles.ts';
import type { EnemyKey } from '../../../combat/monsterTypes';
import type { MidBossId } from '../../../combat/midBoss';
import type { Point } from '../../../world/maps';

/** 경고가 끝나면 나올 적 하나. boss가 있으면 체력 막대가 따로 뜨는 보스다. */
export interface BossSpawn {
  readonly key: EnemyKey;
  readonly x: number;
  readonly y: number;
  readonly level: number;
  readonly boss?: boolean;
  readonly midBoss?: MidBossId;
  /** 이야기 속·숨은 보스처럼 처치 뒤 재생성되지 않아야 하는 적 */
  readonly story?: boolean;
}

export interface BossWarnOptions<E> {
  /** 정해 둔 결계 자리 (없으면 경고 때 주인공 둘레에서 고른다) */
  readonly arena?: Arena;
  /** 결계 안에 서 있던 주민도 싸우는 동안 물러난다 (없으면 싸우는 병사만). 알리는 말은 부탁한 사건이 한다. */
  readonly clearPeople?: boolean;
  /** 결계 안 주인공 반대편에 내려앉지 않고 자기 자리에서 솟아오른다 (그 자리가 물러날 집이 된다) */
  readonly rise?: boolean;
  /** 체력 막대에 띄울 이름 (없으면 적의 기본 이름) */
  readonly barName?: string;
  /** 보스 고유의 칭호 (없으면 combat/bossTitles.ts의 기본 칭호를 쓴다) */
  readonly title?: BossTitle;
  /** 아직 이름을 모르는 적: 칭호와 이름 카드를 띄우지 않는다 */
  readonly nameless?: boolean;
  /** 보스가 나타날 때 외치는 말 */
  entrance(boss: E): string;
  /** 2페이즈에 처음 들어섰을 때 한 번 (중간 보스) */
  phaseTwo?(boss: E): void;
  /** 경고가 끝나 부른 적 하나하나 (보스를 부탁한 사건이 자기 적으로 넘겨받는다) */
  spawned?(enemy: E): void;
}

export interface BossFightHost<E> {
  showWarning(name: string, now: number, epithet?: string, title?: BossTitle): void;
  /** 경고가 떠 있는 동안 보스의 글자와 그림, 길 찾기 지도를 미리 만들어 둔다 (나타나는 프레임에 일이 몰리지 않게) */
  readyBoss(lead: BossSpawn, barName?: string, arena?: Arena): void;
  updateWarning(now: number): void;
  hideWarning(): void;
  shake(ms: number, intensity: number): void;
  /** 경고가 시작될 때 결계를 비운다: 다음 프레임에 새로 연다(장면을 만드는 중이면 아직 병사와 HUD가 없다) */
  clearArena(): void;
  /** 결계가 아직 없거나 걷히는 중이라 새로 열어야 하나 */
  arenaNeeded(): boolean;
  openArena(fixed?: Arena, clearPeople?: boolean): void;
  pushIntoArena(dt: number): void;
  closeArena(): void;
  /** 결계 안 주인공 반대편의 내려앉을 자리 (결계가 없으면 undefined) */
  landing(): Point | undefined;
  /** 적을 불러 장면의 목록에 넣는다. home은 솟아오른 보스가 물러날 자리 */
  spawn(at: BossSpawn, now: number, home: Point | undefined): E;
  /** 보스의 체력 막대를 띄우고 등장 효과와 함께 line을 외친다. title이 있으면 이름 카드를 띄운다 */
  enter(boss: E, line: string, now: number, barName?: string, title?: BossTitle): void;
  /** 매 프레임 보스의 체력·게이지 막대 */
  syncBar(boss: E, now: number): void;
  /** 2페이즈에 들어선 채 살아 있나 */
  inPhaseTwo(boss: E): boolean;
}

export class BossFight<E> {
  /** 싸우는 보스 */
  boss?: E;
  /** 경고가 끝나는 시각 (게임 시계, 경고 중이 아니면 undefined) */
  warningEnd?: number;
  private pending: readonly BossSpawn[] = [];
  private options?: BossWarnOptions<E>;
  /** 이 보스의 2페이즈를 알렸는지 */
  private phaseShown = false;
  private readonly host: BossFightHost<E>;
  private readonly warningMs: number;

  // Node의 타입 지우기는 생성자 매개변수 속성을 받지 않아 필드로 적는다.
  constructor(host: BossFightHost<E>, warningMs: number) {
    this.host = host;
    this.warningMs = warningMs;
  }

  /** 경고가 돌거나 보스가 나와 있다 */
  get busy(): boolean {
    return this.warningEnd !== undefined || this.boss !== undefined;
  }

  /** 경고 뒤에 나올 무리 (경고 중이 아니면 비어 있다) */
  get pendingSpawns(): readonly BossSpawn[] {
    return this.pending;
  }

  /** 지금 보스의 체력 막대·연출 이름 */
  get barName(): string | undefined {
    return this.options?.barName;
  }

  /** 지금 보스의 고유 칭호 (옵션에 따로 넘겼을 때) */
  get title(): BossTitle | undefined {
    return this.options?.nameless ? undefined : this.options?.title;
  }

  /** "보스 등장" 경고를 띄운다. 경고가 끝나면 spawns를 부른다. */
  warn(now: number, spawns: readonly BossSpawn[], name: string, options: BossWarnOptions<E>): void {
    this.pending = [...spawns];
    this.options = options;
    this.warningEnd = now + this.warningMs;
    const lead = spawns.find(spawn => spawn.boss);
    const title = lead && !options.nameless ? (options.title ?? bossTitle(lead.key, lead.midBoss)) : undefined;
    this.host.showWarning(name, now, title?.epithet, title);
    if (lead) this.host.readyBoss(lead, options.barName, options.arena);
    this.host.clearArena();
    this.host.shake(this.warningMs * 0.3, 0.003);
  }

  update(now: number, dt: number): void {
    const host = this.host;
    if (this.warningEnd !== undefined) {
      host.updateWarning(now);
      if (host.arenaNeeded()) host.openArena(this.options?.arena, this.options?.clearPeople);
      host.pushIntoArena(dt);
      if (now >= this.warningEnd) this.spawn(now);
    }
    const boss = this.boss;
    if (boss === undefined) return;
    if (!this.phaseShown && this.options?.phaseTwo && host.inPhaseTwo(boss)) {
      this.phaseShown = true;
      this.options.phaseTwo(boss);
    }
    host.syncBar(boss, now);
  }

  /** 보스가 쓰러졌다 */
  defeated(): void {
    this.boss = undefined;
  }

  /** 주인공이 쓰러져 진행 중인 등장 경고를 거둔다 */
  cancel(): void {
    if (this.warningEnd === undefined) return;
    this.warningEnd = undefined;
    this.pending = [];
    this.options = undefined;
    this.host.hideWarning();
    this.host.clearArena();
  }

  private spawn(now: number): void {
    const host = this.host;
    const spawns = this.pending;
    const options = this.options;
    this.warningEnd = undefined;
    this.pending = [];
    host.hideWarning();
    host.closeArena();
    for (const spawn of spawns) {
      // 보스는 결계 안에서 주인공의 반대편에 내려앉는다. 솟아오르는 보스는 정해 둔 자리에서 나온다.
      const rise = !!options?.rise;
      const landing = spawn.boss && !rise ? host.landing() : undefined;
      const at = landing ? { ...spawn, ...landing } : spawn;
      const enemy = host.spawn(at, now, rise ? { x: spawn.x, y: spawn.y } : undefined);
      options?.spawned?.(enemy);
      if (spawn.midBoss) this.phaseShown = false;
      if (!spawn.boss) continue;
      this.boss = enemy;
      host.enter(enemy, options?.entrance(enemy) ?? '', now, options?.barName, options?.nameless ? undefined : (options?.title ?? bossTitle(spawn.key, spawn.midBoss)));
    }
  }
}
