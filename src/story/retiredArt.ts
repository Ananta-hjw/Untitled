import type { QuestId, QuestState } from './quests.ts';

/**
 * 이야기가 지나가 다시 나오지 않는 그림 (Phaser 없음, tools/retired-art.test.mjs).
 *
 * 사람의 이야기 자세는 그 사람이 있는 맵이면 늘 함께 불러 오므로, 장이 쌓일수록 끝난 장면의 그림이 메모리를 채운다.
 * 여기 적힌 그림은 `until` 퀘스트를 마치면 불러오지 않는다 (world/textureMemory.ts가 맵의 그림을 부를 때 묻는다).
 * 키가 `-`로 끝나면 그 말로 시작하는 그림 모두다. 뒤 장에서 다시 쓰게 되면 그 줄을 지우거나 `until`을 뒤로 미룬다.
 */
interface RetiredArt {
  readonly until: QuestId;
  readonly keys: readonly string[];
}

const RETIRED: readonly RetiredArt[] = [
  // 1장 습격과 뒷수습: 6장부터 로웬은 되살아난 마을이고 시아는 없다
  { until: 'white-spring-promise', keys: ['npc-sia-', 'npc-village-relief', 'npc-defender-recovery', 'npc-serena-nursing', 'npc-eila-treatment'] },
  // 2장: 여관의 첫날 밤, 갈대밭의 종지기, 종의 혀, 안개섬
  { until: 'night-bell', keys: ['npc-finn-night-watch', 'npc-fog-innkeeper-river-wake', 'night-fog-path', 'night-fog-ripple'] },
  { until: 'two-bells', keys: ['npc-bell-ringer-caught', 'npc-bell-ringer-ring'] },
  { until: 'bell-tongue', keys: ['npc-marta-bell-repair', 'npc-mill-apprentice-bell-strike', 'npc-mill-apprentice-head-bowed'] },
  { until: 'rising-boat', keys: [
    'npc-joan-cocoon-awaken', 'npc-joan-supported-stand', 'npc-evan-reunion', 'npc-evan-rope-pull', 'npc-evan-cocoon-guard',
    'npc-morgan-work', 'npc-toby-cocoon', 'npc-toby-sleepwalk',
  ] },
  // 4장: 재너미 주막 뒷방에서 라젠이 정체를 밝히는 장면
  { until: 'station-informant', keys: ['npc-razen-reveal-die'] },
];

/** 지금 진행에서 더는 부르지 않는 그림인지 가리는 함수 */
export function retiredArt(quests: QuestState): (key: string) => boolean {
  const keys = RETIRED.filter(row => quests[row.until]?.status === 'done').flatMap(row => row.keys);
  const exact = new Set(keys.filter(key => !key.endsWith('-'))), prefixes = keys.filter(key => key.endsWith('-'));
  return key => exact.has(key) || prefixes.some(prefix => key.startsWith(prefix));
}
