// 1장 「축제 전야」의 광장 (story/festivalGames.ts): 놀이를 여는 도란·메리나·시아가 걸어 나오고, 방울 틀과 호박 더미가 선다.
import { preloadNpcs } from '../../entities/Npc';
import { preloadFestival } from '../../scenes/FestivalStage';
import { chapterPhase } from '../../story/chapterOne';
import {
  BELL_POLES, FESTIVAL_PLACES, FESTIVAL_WALK_IN, PUMPKIN_PILE, PUMPKIN_PILE_FOOTPRINT, festivalGamesOpen, festivalHostGame, festivalHosts,
} from '../../story/festivalGames';
import type { QuestState } from '../../story/quests';
import { GAME_ART, preloadFestivalGameArt } from '../festivalGames/art';
import { BellFrame } from '../festivalGames/bellFrame';
import { NPCS } from '../npcs';
import type { MapStage, StageDefinition } from './MapStage';

export interface FestivalSquare extends MapStage { readonly bells: BellFrame | undefined }

export const FESTIVAL_SQUARE: StageDefinition<FestivalSquare> = {
  id: 'festival-square',
  active: quests => !!quests['moth-trail'] && chapterPhase(quests) === 'day',
  preload(scene) {
    preloadFestival(scene);
    preloadNpcs(scene, festivalHosts(NPCS));
    preloadFestivalGameArt(scene);
  },
  create(ctx) {
    let bells: BellFrame | undefined;
    const build = () => {
      bells = new BellFrame(ctx.scene);
      for (const { x, y, size } of PUMPKIN_PILE) ctx.scene.add.image(x, y, GAME_ART.pumpkin).setDisplaySize(size, size).setOrigin(0.5, 0.88).setDepth(y);
      ctx.addObstacles([...BELL_POLES.map(p => ({ ...p, rx: 12, ry: 8 })), PUMPKIN_PILE_FOOTPRINT]);
    };
    const sync = (quests: QuestState) => {
      if (bells || !festivalGamesOpen(quests)) return;
      build();
      for (const def of ctx.previewing ? [] : festivalHosts(NPCS)) {
        if (ctx.npcById(def.id)) continue;
        const game = festivalHostGame(def.id)!, [from, ...way] = FESTIVAL_WALK_IN[game.host];
        const npc = ctx.addNpc(def);
        npc.placeAt(from!.x, from!.y);
        npc.walkTo([...way, FESTIVAL_PLACES[game.id].at], 1.7);
      }
    };
    return {
      get bells() { return bells; },
      sync,
      update: now => bells?.update(now),
      hint: quests => festivalGamesOpen(quests) ? '로웬 마을 광장 · 축제 놀이가 열렸습니다' : undefined,
    };
  },
};
