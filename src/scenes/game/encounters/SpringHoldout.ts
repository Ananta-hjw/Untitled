// 서브 「카야의 덫」의 샘터 버티기 (docs/refactor-plan.md 8단계 ④).
// 샘 앞마당(결계 자리)에 들어서면 결계가 닫히고 덩굴이 무리가 세 차례 올라온다(story/chapterThreeSides.ts SPRING_WAVES).
// 한 무리를 다 쓰러뜨리면 잠시 뒤 다음 무리가 오고, 마지막 무리에는 수로지기가 함께 일어선다. 셋을 다 버티면 결계가 걷힌다.
// 쓰러지면 맵을 다시 열 때 처음부터 다시 버틴다(단계는 그대로).
import { insideArena } from '../../../combat/bossArena.ts';
import { SPRING_WAVES, SPRING_WAVE_GAP_MS, nextSpringWave, springHoldoutActive } from '../../../story/chapterThreeSides.ts';
import { SPRING_ARENA } from '../../../world/pondBackwood.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 지금 무리(처음은 -1), 그 무리의 적, 다음 무리가 올라올 시각, 다 버텼는지 */
export interface SpringHoldoutState<E> {
  wave: number;
  foes: E[];
  nextAt?: number;
  done?: boolean;
}

/** 샘터 버티기가 적에게서 보는 것: 아직 살아 있는지 */
interface Foe { readonly character: { readonly alive: boolean } }

export class SpringHoldout<E extends Foe> implements Encounter<E> {
  /** 버티기를 시작한 뒤의 상태 (화면 테스트도 읽는다) */
  state?: SpringHoldoutState<E>;
  private readonly host: EncounterHost<E>;

  constructor(host: EncounterHost<E>) {
    this.host = host;
  }

  update(now: number): void {
    const host = this.host;
    if (!springHoldoutActive(host.quests(), host.mapId)) return;
    const h = this.state;
    if (!h) {
      const hero = host.hero();
      if (!hero || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
      if (!insideArena(SPRING_ARENA, hero.x, hero.y)) return;
      // 숲의 다른 마물은 물러나고, 싸움은 샘에서 올라오는 무리와만 한다.
      host.clearMapFoes();
      host.openArena(SPRING_ARENA);
      host.closeArena();
      this.state = { wave: -1, foes: [], nextAt: now + 700 };
      host.shake(300, 0.004);
      host.callout('샘에서 물풀 덩굴이가 밀려 올라온다! 세 차례를 버텨라');
      return;
    }
    if (h.done || !host.heroAlive()) return;
    if (h.nextAt !== undefined) {
      if (now < h.nextAt) return;
      h.nextAt = undefined;
      h.wave += 1;
      const wave = SPRING_WAVES[h.wave] ?? [];
      h.foes = wave.map(f => {
        const enemy = host.spawnStory(f.key, f.x, f.y, f.level);
        host.dust(f.x, f.y, 8, now, 80);
        return enemy;
      });
      const keeper = wave.some(f => f.key === 'channel-keeper');
      host.callout(keeper ? `마지막 무리 (${h.wave + 1}/${SPRING_WAVES.length}) · 샘물을 머금은 수로지기가 일어선다!`
        : `덩굴이 무리 (${h.wave + 1}/${SPRING_WAVES.length})`);
      return;
    }
    const next = nextSpringWave(h.wave, h.foes.filter(e => e.character.alive).length);
    if (next === undefined) return;
    if (next !== 'done') {
      h.nextAt = now + SPRING_WAVE_GAP_MS;
      return;
    }
    h.done = true;
    host.liftArena();
    host.flash(0xd8f0ff, 0.15, 260);
    host.callout('샘에서 올라오던 무리가 멎었다. 물꼬를 트자');
    host.record({ type: 'kill', map: host.mapId, encounter: 'spring-holdout' });
  }

  owns(enemy: E): boolean {
    return this.state?.foes.includes(enemy) ?? false;
  }

  exitBlock(): string | undefined {
    return this.state && !this.state.done ? '샘터의 덩굴이 무리를 막아 내기 전에는 벗어날 수 없다' : undefined;
  }
}

export const SPRING_HOLDOUT_ENCOUNTER: EncounterDefinition<Enemy, SpringHoldout<Enemy>> = {
  id: 'spring-holdout',
  nextArena: (quests, map) => springHoldoutActive(quests, map) ? SPRING_ARENA : undefined,
  create: host => new SpringHoldout(host),
};
