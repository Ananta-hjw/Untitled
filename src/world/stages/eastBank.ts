// 동쪽 강변 (2장 끝, 3장): 조안과 헤어진 뒤의 입장 문구.
import { joanLeftParty } from '../../story/chapterThree';
import type { StageDefinition } from './MapStage';

export const EAST_BANK_HINT: StageDefinition = {
  id: 'east-bank-hint',
  create: () => ({
    hint: quests => joanLeftParty(quests) ? '동쪽 강변 · 동쪽 숲길 너머 지류를 따라 버들목으로 이어진다' : undefined,
  }),
};
