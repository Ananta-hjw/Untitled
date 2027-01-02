import { GUILD_ARTS } from '../../combat/guildArts';
import { GUILD_BONDS } from '../../story/guildBonds';
import {
  GUILD_INTRO,
  GUILD_MEMBERS,
  GUILD_MEMBER_IDS,
  PATCH,
  membersAtHome,
  nextHearthTale,
  parseGuild,
  patchStage,
  waitingTalk,
  waitingYardTale,
  GUILD_SAVE_KEY,
  type GuildMemberId,
  type GuildSave,
  type GuildTab,
} from '../../story/guild';
import {
  GUILD_DECOR_POS,
  GUILD_EXIT_SPOT,
  GUILD_MEMBER_SPOTS,
  GUILD_STATION_POS,
} from '../guildTown';
import type { GuildYardPainter } from '../guildYardPainter';
import type { Point } from '../maps';
import { HEARTH_QUIET, YARD_TALES, type YardTaleId } from '../../story/guildTales';
import type { Interactable } from '../interactables';
import { preloadNpcs, type Npc } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { preloadGuildDecor } from './guildDecorArt';
import { GuildYardArt } from './guildYardArt';
import type { MapStage, StageDefinition } from './MapStage';

const TALK_SPOT = 'guild-talk-';
const HEARTH = 'guild-hearth', GARDEN = 'guild-garden', DUMMY = 'guild-dummy';
const CORNER = GUILD_DECOR_POS.corner[0]!;
/** 불 앞에 앉는 자리 (불은 길을 막는다) */
const HEARTH_SEAT: Point = { x: GUILD_DECOR_POS.center[0]!.x, y: GUILD_DECOR_POS.center[0]!.y + 44 };
const NO_SPOTS: readonly Interactable[] = [];

/** 별채 길드 터의 4개 시설, 4개 꾸미기 슬롯, 영입 단원 산책을 그리는 무대. */
class GuildTownStage implements MapStage, GuildYardPainter {
  private readonly ctx: StageContext;
  private readonly yard: GuildYardArt;
  private readonly memberNpcs = new Map<GuildMemberId, Npc>();
  private readonly spotsList: Interactable[];
  /** 쓸 수 있는 장식의 자리 (모닥불, 텃밭, 허수아비) */
  private decorSpots: readonly Interactable[] = [];
  private patch?: number;
  private patchCheckIn = 0;
  private drillAsked = false;
  private quietLine = 0;
  drilling = false;
  /** 새로 들려줄 이야기가 있는 단원 */
  private waiting = new Set<GuildMemberId>();
  private talkSpots: { -readonly [K in keyof Interactable]: Interactable[K] }[] = [];
  private cachedSpots: Interactable[] = [];
  private unsubscribe?: () => void;
  private greeted: boolean;
  private tale?: YardTaleId;

  constructor(ctx: StageContext) {
    this.ctx = ctx;
    this.spotsList = [
      { id: 'guild-hall', ...GUILD_STATION_POS.hall, radius: 110, markerHeight: 110, act: { button: '시설 관리', marker: '회관' } },
      { id: 'guild-smithy', ...GUILD_STATION_POS.smithy, radius: 105, markerHeight: 96, act: { button: '시설 관리', marker: '대장간' } },
      { id: 'guild-quarters', ...GUILD_STATION_POS.quarters, radius: 105, markerHeight: 96, act: { button: '길드원', marker: '숙소' } },
      { id: 'guild-board', ...GUILD_STATION_POS.board, radius: 110, markerHeight: 88, act: { button: '토벌·파견', marker: '게시판' } },
      { id: 'guild-exit', ...GUILD_EXIT_SPOT, radius: 95, markerHeight: 82, act: { button: '돌아가기', marker: '온 길' } },
    ];
    const state = this.currentState();
    this.greeted = !!state.greeted;
    this.tale = waitingYardTale(state);
    this.yard = new GuildYardArt(ctx.scene, state);
    this.syncDecorSpots(state);
    // 단원 NPC 스폰은 buildCharacters() 이후 호출되는 sync()에서 수행한다(배열 덮어쓰기 방지).
    this.unsubscribe = ctx.subscribeGuild?.(() => this.refreshState());
  }

  takeDrill(): Point | undefined {
    if (!this.drillAsked) return undefined;
    this.drillAsked = false;
    return CORNER;
  }

  /** 놓아 둔 장식 가운데 쓸 수 있는 것 */
  private syncDecorSpots(state: GuildSave): void {
    this.patch = patchStage(state, Date.now());
    const spots: Interactable[] = [];
    if (state.decor.center === 'center-campfire') {
      spots.push({ id: HEARTH, x: HEARTH_SEAT.x, y: HEARTH_SEAT.y, radius: 92, markerHeight: 92,
        act: { button: '곁에 앉기', marker: nextHearthTale(state) ? '모닥불 · 이야기 소리가 들린다' : '모닥불' } });
    }
    if (state.decor.corner === 'corner-pumpkin') {
      const act = this.patch === undefined ? { button: '심기', marker: '빈 텃밭' }
        : this.patch < PATCH.stages ? { button: '살피기', marker: '텃밭 · 자라는 중' } : { button: '거두기', marker: '텃밭 · 다 익었다' };
      spots.push({ id: GARDEN, ...CORNER, radius: 100, markerHeight: 74, act });
    }
    if (state.decor.corner === 'corner-dummy') {
      spots.push({ id: DUMMY, ...CORNER, radius: 100, markerHeight: 104, act: { button: '재어 보기', marker: state.drill ? `허수아비 · 기록 ${state.drill.damage}` : '허수아비' } });
    }
    this.decorSpots = spots;
    this.rebuildLiveSpots();
  }

  /** 텃밭은 실제 시간으로 자란다: 눈에 띄게 자랐을 때만 다시 그린다 */
  private watchPatch(dt: number): void {
    this.patchCheckIn -= dt;
    if (this.patchCheckIn > 0) return;
    this.patchCheckIn = 2;
    const state = this.currentState();
    if (patchStage(state, Date.now()) === this.patch) return;
    this.syncDecorSpots(state);
    this.yard.paint(state);
  }

  /** 모닥불 곁에 앉는다: 단원들이 일을 마치고 온 뒤라면 이야기 하나가 기다린다 */
  private sitByFire(): void {
    const { ctx } = this, tale = nextHearthTale(this.currentState());
    if (!tale) { ctx.callout(HEARTH_QUIET[this.quietLine++ % HEARTH_QUIET.length]!); return; }
    for (const id of tale.who) this.memberNpcs.get(id)?.talkedTo(ctx.now, GUILD_DECOR_POS.center[0]!);
    ctx.speak(tale.lines, () => ctx.guildYard?.heardHearth(tale.id));
  }

  /** 처음 들어선 날 한 번: 세드와 리안이 이곳이 어떤 곳인지 들려준다 */
  private greet(): void {
    const { ctx } = this;
    if (!this.greeted) {
      this.greeted = true;
      ctx.speak(GUILD_INTRO, () => ctx.guildGreeted?.());
      return;
    }
    // 등급이 올라 새 의뢰가 열렸으면 그 이야기를 한 번 들려준다.
    if (!this.tale) return;
    const { tale } = this;
    this.tale = undefined;
    ctx.speak(YARD_TALES[tale], () => ctx.guildYard?.heardTale(tale));
  }

  /** buildCharacters() 이후 호출되므로 여기서 합류 단원 NPC를 안전하게 세운다. */
  sync(): void {
    this.syncMembers(this.currentState());
  }

  get liveSpots(): readonly Interactable[] {
    return this.drilling ? NO_SPOTS : this.cachedSpots;
  }

  private rebuildLiveSpots(): void {
    this.cachedSpots = [...this.spotsList, ...this.decorSpots, ...this.talkSpots];
  }

  /** 단원은 마당을 거닌다: 말 거는 자리가 따라간다 */
  private followMembers(): void {
    for (const spot of this.talkSpots) {
      const npc = this.memberNpcs.get(spot.id.slice(TALK_SPOT.length) as GuildMemberId);
      if (npc) { spot.x = npc.x; spot.y = npc.y; }
    }
    // 머리 위의 느낌표. 퀘스트 표시를 새로 맞출 때 지워지므로, 바뀌었을 때만 다시 단다.
    for (const [id, npc] of this.memberNpcs) {
      const mark = this.waiting.has(id) ? 'sub-new' as const : undefined;
      if (npc.questMarker !== mark) npc.setQuestMarker(mark);
    }
  }

  /** 단원에게 말을 걸었다: 새 이야기가 있으면 그것을, 없으면 한마디를 들려준다 */
  private talkTo(id: GuildMemberId): void {
    const { ctx } = this, state = this.currentState(), member = state.members[id];
    if (!member) return;
    this.memberNpcs.get(id)?.talkedTo(ctx.now, ctx.hero);
    const bond = GUILD_BONDS[id], chapter = waitingTalk(state, id);
    if (chapter === undefined) { ctx.speak([{ speaker: GUILD_MEMBERS[id].name, text: bond.plain[member.talks ?? 0]! }]); return; }
    const { ask, lines } = bond.talks[chapter]!;
    if (!ask) {
      ctx.speak(lines(member.answer), () => {
        ctx.guildTalkHeard?.(id);
        const { name, desc } = GUILD_ARTS[id];
        if (chapter === bond.talks.length - 1) ctx.callout(`${GUILD_MEMBERS[id].name} 「${name}」 · ${desc}`);
      });
      return;
    }
    ctx.speak(lines(member.answer), () => ctx.ask?.({
      title: ask.title, hint: '어느 쪽을 골라도 괜찮다',
      options: ask.answers.map(({ label, reply }, answer) => ({ label, choose: () => {
        ctx.guildTalkHeard?.(id, answer);
        return { lines: reply };
      } })),
    }));
  }

  use(spotId: string): void {
    if (spotId.startsWith(TALK_SPOT)) { this.talkTo(spotId.slice(TALK_SPOT.length) as GuildMemberId); return; }
    if (spotId === HEARTH) { this.sitByFire(); return; }
    if (spotId === GARDEN) { this.ctx.callout(this.ctx.guildYard?.tend() ?? ''); return; }
    if (spotId === DUMMY) { this.drillAsked = true; return; }
    if (spotId === 'guild-exit') {
      this.ctx.leaveGuild?.();
      return;
    }
    const tabMap: Record<string, GuildTab> = {
      'guild-hall': 'facilities',
      'guild-smithy': 'facilities',
      'guild-quarters': 'members',
      'guild-board': 'hunts',
    };
    this.ctx.openGuild?.(tabMap[spotId] ?? 'facilities');
  }

  update(now: number, dt: number): void {
    this.greet();
    this.followMembers();
    this.yard.update(now);
    this.watchPatch(dt);
  }

  destroy(): void {
    this.unsubscribe?.();
    this.yard.destroy();
    for (const npc of this.memberNpcs.values()) this.ctx.removeNpc(npc);
    this.memberNpcs.clear();
  }

  private currentState(): GuildSave {
    return this.ctx.guildState?.() ?? parseGuild(this.ctx.readSave(GUILD_SAVE_KEY));
  }

  private refreshState(): void {
    const state = this.currentState();
    this.tale ??= waitingYardTale(state);
    this.yard.paint(state);
    this.syncDecorSpots(state);
    this.syncMembers(state);
  }

  private syncMembers(state: GuildSave): void {
    const home = new Set(membersAtHome(state));
    GUILD_MEMBER_IDS.forEach((id, idx) => {
      const here = home.has(id);
      const existing = this.memberNpcs.get(id);
      if (!here && existing) {
        this.ctx.removeNpc(existing);
        this.memberNpcs.delete(id);
        return;
      }
      if (here && !existing) {
        const def = GUILD_MEMBERS[id];
        const spot = GUILD_MEMBER_SPOTS[idx % GUILD_MEMBER_SPOTS.length];
        const npc = this.ctx.addNpc({
          id: `guild-${id}`,
          skin: def.skin,
          visualSkin: def.skin,
          name: def.name,
          role: def.role,
          x: spot.x,
          y: spot.y,
          height: def.height,
          dialogue: 'village-sign',
          wander: 60,
        });
        this.ctx.setTalkable(npc, false);
        this.memberNpcs.set(id, npc);
      }
    });
    this.waiting = new Set(GUILD_MEMBER_IDS.filter(id => waitingTalk(state, id) !== undefined));
    this.talkSpots = [...this.memberNpcs].map(([id, npc]) => ({
      id: `${TALK_SPOT}${id}`, x: npc.x, y: npc.y, radius: 84, markerHeight: GUILD_MEMBERS[id].height + 40,
      act: { button: '대화', marker: this.waiting.has(id) ? `${GUILD_MEMBERS[id].name} · 할 이야기가 있다` : GUILD_MEMBERS[id].name },
    }));
    this.rebuildLiveSpots();
  }
}

export const GUILD_TOWN_STAGE: StageDefinition<GuildTownStage> = {
  id: 'guild-town',
  preload(scene) {
    preloadGuildDecor(scene);
    preloadNpcs(scene, GUILD_MEMBER_IDS.map((id, idx) => {
      const def = GUILD_MEMBERS[id];
      const spot = GUILD_MEMBER_SPOTS[idx % GUILD_MEMBER_SPOTS.length];
      return {
        id: `guild-${id}`,
        skin: def.skin,
        visualSkin: def.skin,
        name: def.name,
        role: def.role,
        x: spot.x,
        y: spot.y,
        height: def.height,
        dialogue: 'village-sign',
      };
    }));
  },
  create(ctx) {
    return new GuildTownStage(ctx);
  },
};
