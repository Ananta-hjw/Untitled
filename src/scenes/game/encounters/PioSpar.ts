// 12장 서브 「피오와의 겨루기」 (docs/story-part3.md 제12장).
// 규칙은 combat/pioSpar.ts. 7살 피오에게 실검을 휘두르지 않고, 피오의 목검 세 차례를 막기·패링으로 받아 낸다.
// 칼을 휘두르면 브람이 한마디 하며 라운드를 다시 시작한다(체력 손실·잔광 없음).
import { PIO_ROUNDS, PIO_SPAR, PioSparRun, type PioSparEvent } from '../../../combat/pioSpar.ts';
import type { Enemy } from '../../../combat/Enemy';
import { pioSparActive } from '../../../story/chapterTwelveSteps.ts';
import { PIO_SPAR_CENTER } from '../../../world/grabenCamp.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

const START_RADIUS = 165;
const LEAVE_RADIUS = 360;

export class PioSpar implements Encounter<Enemy> {
  run?: PioSparRun;
  private wasSwinging = false;
  private lastRecovery?: number;
  private pose?: string;
  private readonly host: EncounterHost<Enemy>;

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  private get active(): boolean { return pioSparActive(this.host.quests()); }

  busy(): boolean { return !!this.run; }
  exitBlock(): string | undefined { return this.run ? '피오와의 겨루기 중이다' : undefined; }

  update(now: number): void {
    const { host } = this;
    const hero = host.hero();
    if (!this.active || !hero || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    const dist = Math.hypot(hero.x - PIO_SPAR_CENTER.x, hero.y - PIO_SPAR_CENTER.y);
    if (!this.run) {
      if (dist > START_RADIUS || host.fightGuide('pio-spar')) return;
      host.callout('피오: 간다, 형! 목검 세 번만 막아 봐!');
      this.run = new PioSparRun(now);
    } else if (dist > LEAVE_RADIUS) {
      this.cancel();
      host.callout('피오: 어, 형 어디 가? 준비되면 다시 이쪽으로 와!');
      return;
    }
    const guard = host.heroGuard?.() ?? { blocking: false, perfect: false };
    const swinging = host.heroSwinging();
    const events = this.run.step(now, {
      blocking: guard.blocking,
      perfectParry: guard.perfect,
      swung: swinging && !this.wasSwinging,
    });
    this.wasSwinging = swinging;
    for (const ev of events) this.play(ev);
    if (!this.run) return;
    this.drawPose(now);
    host.holdoutBar(
      this.run.progress,
      '피오와의 겨루기',
      `${this.run.currentRound.name} · 받아 내기 ${this.run.guarded}/${PIO_ROUNDS.length}`,
    );
  }

  destroy(): void {
    this.cancel();
  }

  private play(event: PioSparEvent): void {
    const { host } = this;
    switch (event.kind) {
      case 'windup':
        host.callout(event.cue);
        host.glint?.(PIO_SPAR_CENTER.x + 30, PIO_SPAR_CENTER.y - 72, 'parry', this.run?.currentRound.windupMs ?? 900);
        break;
      case 'strike':
        host.sound?.('warn');
        break;
      case 'guarded':
        this.lastRecovery = event.round;
        host.flash(0xffe8a0, 0.16, 150);
        host.shake(110, 0.003);
        host.callout(event.perfect ? '완벽하게 목검을 받아 냈다!' : '목검을 단단히 막아 냈다!');
        break;
      case 'missed':
        this.lastRecovery = this.run?.round;
        host.shake(90, 0.002);
        host.callout(`목검이 어깨에 툭 닿았다 (놓침 ${event.misses}/${PIO_SPAR.maxMisses})`);
        break;
      case 'swung':
        this.lastRecovery = undefined;
        host.callout('브람: 아이한테 진짜 칼을 휘두르지 마라! 막기만 해라!');
        break;
      case 'failed':
        this.cancel();
        host.callout('피오: 형, 방금 딴생각했지? 다시 자리 잡고 해 보자!');
        break;
      case 'done':
        this.cancel();
        host.record({ type: 'kill', map: host.mapId, encounter: 'pio-spar' });
        host.callout('피오의 목검 세 차례를 모두 받아 냈다!');
        break;
    }
  }

  private drawPose(now: number): void {
    const { run } = this;
    if (!run) return;
    const weapon = this.host.quests()['wooden-sword']?.status === 'done' ? 'sword' : 'branch';
    const phase = run.phase === 'windup' ? 'ready' : run.phase === 'strike' ? 'strike'
      : run.phase === 'pause' && this.lastRecovery !== undefined && now - run.phaseAt < 300 ? 'recover' : undefined;
    const round = phase === 'recover' ? this.lastRecovery : run.round;
    const pose = phase ? `spar-${weapon}-${round}-${phase}` : undefined;
    if (pose === this.pose) return;
    this.pose = pose;
    this.host.poseNpc?.('pio', pose);
  }

  private cancel(): void {
    if (!this.run) return;
    this.run = undefined;
    this.wasSwinging = false;
    this.lastRecovery = undefined;
    this.pose = undefined;
    this.host.poseNpc?.('pio');
    this.host.hideBossBar();
  }
}

export const PIO_SPAR_ENCOUNTER: EncounterDefinition<Enemy, PioSpar> = {
  id: 'pio-spar',
  create: host => new PioSpar(host),
};
