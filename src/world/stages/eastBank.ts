// 동쪽 강변 (2장 끝, 3장): 조안과 헤어진 뒤의 입장 문구. 9장: 마중 나온 하얀 수레와, 순례 협곡으로 내려가는 남쪽 길목.
import { LINEA_AT_EAST_BANK, WAGON_AT_EAST_BANK, gorgeOpen, wagonAtEastBank } from '../../story/chapterNine';
import { joanLeftParty } from '../../story/chapterThree';
import { PILGRIM_GORGE } from '../pilgrimGorge';
import type { StageDefinition } from './MapStage';
import { placeSeat, placeWagon, preloadWagon, wagonFootprint } from './whiteCartArt';

export const EAST_BANK_HINT: StageDefinition = {
  id: 'east-bank-hint',
  create: () => ({
    hint: quests => joanLeftParty(quests) ? '동쪽 강변 · 동쪽 숲길 너머 지류를 따라 버들목으로 이어진다' : undefined,
  }),
};

export const EAST_BANK_WAGON: StageDefinition = {
  id: 'east-bank-wagon',
  preload(scene, quests) { if (wagonAtEastBank(quests)) preloadWagon(scene); },
  create(ctx) {
    const here = wagonAtEastBank(ctx.quests);
    const parts = here ? [placeWagon(ctx.scene, WAGON_AT_EAST_BANK, 'white-wagon'), placeSeat(ctx.scene, LINEA_AT_EAST_BANK)] : [];
    if (here) ctx.addObstacles([wagonFootprint(WAGON_AT_EAST_BANK)]);
    return {
      hint: quests => wagonAtEastBank(quests) ? '동쪽 강변 · 하얀 순례 수레가 마중 나와 있다' : undefined,
      exitBlock: (exit, quests) => exit.to !== PILGRIM_GORGE || gorgeOpen(quests) ? undefined
        : wagonAtEastBank(quests) ? '하얀 수레와 함께 떠나야 해' : '순례 수레가 다니는 낮은 길이다 · 지금은 갈 일이 없어',
      destroy() { for (const part of parts) part.destroy(); },
    };
  },
};
