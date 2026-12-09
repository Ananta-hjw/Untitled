// 맵 id → 그 맵에서 쓰는 연출 (docs/refactor-plan.md 3-2).
// 새 맵이나 새 장의 맵 연출은 GameScene을 고치지 않고 여기에 등록한다. 등록 순서대로 불린다.
// 지금은 비어 있고, 2단계부터 GameScene의 맵 분기를 하나씩 옮겨 온다.
import type { StageRegistry } from './MapStage';

export const MAP_STAGES: StageRegistry = {};
