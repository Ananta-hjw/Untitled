// 7장 북쪽 유적의 소품과 퍼즐. 원화는 월드 바닥과 별도로 놓아 충돌과 깊이 기준을 공유한다.
import type Phaser from 'phaser';
import fireUrl from '../../assets/maps/pond-village/odel-campfire.webp?url';
import { MonsterSprite, preloadMonsters } from '../../combat/MonsterSprite';
import type { Npc } from '../../entities/Npc';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { chapterNpcs } from '../../story/chapterOne';
import {
  RUINS_REST_SPOT, chapterSevenMoves, ruinsSteleStep, oreMined, oresShown, passBlocked, puzzleActive, puzzleSolved, puzzleSpotId, pulleyGateOpen,
  ruinsFireLit, ruinsOpen, ruinsRestOpen, statuesWoke, stoneDoorOpen,
} from '../../story/chapterSeven';
import { PUZZLE_STATUES, STATUE_GAZES, StatuePuzzle, puzzleLines, type StatueGaze } from '../../story/statuePuzzle';
import type { QuestState } from '../../story/quests';
import { drawOnce } from '../chapterOneArt';
import { MAPS, type Point } from '../maps';
import {
  ANCIENT_ORES, BEETLE_PASS, DOOR_STATUES, ENTRANCE_STELE, HORIZONTAL_WALLS, NORTH_RUINS, PASS_RUBBLE_FOOTPRINT, PULLEY, PULLEY_GATE,
  PULLEY_GATE_FOOTPRINT, RUINS_CAMPFIRE, STATUE_ROW, STONE_DOOR, TABLETS, VERTICAL_WALLS, WAKING_STATUES, WELL_RELIEF,
} from '../northRuins';
import { NPCS } from '../npcs';
import type { Obstacle } from '../obstacles';
import { defaultPropsTexture } from '../village';
import { VILLAGE_GATES } from '../villagePerimeter';
import { FIRE, placeFire } from './blizzardPass';
import { loadStageImage } from './frostRidge';
import type { StageChoice, StageDefinition } from './MapStage';

const RUINS_TEXTURES = import.meta.glob<string>('../../assets/maps/north-ruins-outer/objects/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const ART = {
  wall: 'ruins-wall', side: 'ruins-side', cap: 'ruins-cap',
  stele: 'ruins-stele', tablet: 'ruins-tablet', relief: 'ruins-relief',
  door: 'ruins-door', doorOpen: 'ruins-door-open',
  gate: 'ruins-gate', gateUp: 'ruins-gate-up', pulley: 'ruins-pulley',
  ore: 'ruins-ore', statue: 'ruins-statue', village: 'ruins-village-gate',
} as const;
const WALL_HEIGHT = 128;
const SIDE_WIDTH = 56;
const GAZE_VIEW: Record<StatueGaze | 'front', string> = { front: 'front', well: 'left', road: 'right', door: 'back' };

function preloadRuinsArt(scene: Phaser.Scene): void {
  for (const [path, url] of Object.entries(RUINS_TEXTURES)) {
    loadStageImage(scene, path.slice(path.lastIndexOf('/') + 1, -5), url);
  }
  drawOnce(scene, ART.ore, 84, 64, g => {
    g.strokeStyle = '#1f262e'; g.lineWidth = 3;
    for (const [x, y, s, c] of [[28, 42, 20, '#46525f'], [54, 40, 22, '#53616f'], [42, 26, 18, '#647484']] as const) {
      g.fillStyle = c; g.beginPath(); g.moveTo(x - s, y + s * 0.5); g.lineTo(x - s * 0.4, y - s * 0.8);
      g.lineTo(x + s * 0.7, y - s * 0.5); g.lineTo(x + s, y + s * 0.5); g.closePath(); g.fill(); g.stroke();
    }
  });
}

function buildWalls(scene: Phaser.Scene): Phaser.GameObjects.GameObject[] {
  const parts: Phaser.GameObjects.GameObject[] = [];
  const tile = (key: string, x: number, y: number, w: number, h: number, depth: number) =>
    parts.push(scene.add.tileSprite(x, y, w, h, key).setOrigin(0, 0).setDepth(depth));
  for (const { x, from, to } of VERTICAL_WALLS) {
    // 벽 끝은 윗면과 별도로 놓아 통로의 기존 너비를 지킨다.
    tile(ART.side, x - SIDE_WIDTH / 2, from - 100, SIDE_WIDTH, to - from + 22, to + 20);
    parts.push(scene.add.image(x, to + 22, ART.cap).setOrigin(0.5, 1).setDepth(to + 21));
  }
  for (const { y, from, to } of HORIZONTAL_WALLS) tile(ART.wall, from - 22, y + 22 - WALL_HEIGHT, to - from + 44, WALL_HEIGHT, y + 22);
  return parts;
}

/** 딱정벌레가 쌓은 돌더미: 뒤에서 앞으로 겹쳐 길을 메운다 */
const RUBBLE = [{ dx: -10, y: BEETLE_PASS.top + 60, width: 180 }, { dx: 16, y: BEETLE_PASS.top + 135, width: 200 }, { dx: -8, y: BEETLE_PASS.bottom + 6, width: 210 }] as const;

/** 단계에 따라 막는 것들 */
const ruinsObstacles = (quests: QuestState): Obstacle[] => [
  ...(passBlocked(quests) ? [PASS_RUBBLE_FOOTPRINT] : []),
  ...(pulleyGateOpen(quests) ? [] : [PULLEY_GATE_FOOTPRINT]),
  ...(statuesWoke(quests) ? [] : WAKING_STATUES.map(i => ({ x: STATUE_ROW[i]!.x, y: STATUE_ROW[i]!.y - 6, rx: 36, ry: 15 }))),
  ...(ruinsFireLit(quests) ? [{ x: RUINS_CAMPFIRE.x, y: RUINS_CAMPFIRE.y - 6, rx: 44, ry: 18 }] : []),
  ...(oresShown(quests) ? ANCIENT_ORES.filter((_, i) => !oreMined(quests, i)).map(p => ({ x: p.x, y: p.y - 6, rx: 30, ry: 12 })) : []),
];

const VERNEL = 'vernel';
/** 자리를 옮기는 베르넬의 걸음 (시온보다 먼저 가 있어야 하므로 바쁘게 걷는다) */
const VERNEL_HURRY = 2.6;

/** 베르넬의 자리가 바뀌었으면 길목을 거쳐 그 자리로 걷게 한다. */
function walkVernel(ctx: StageContext, quests: QuestState): void {
  const npc: Npc | undefined = ctx.npcById(VERNEL);
  const def = chapterNpcs(MAPS[ctx.mapId].npcs, quests, ctx.mapId).find(n => n.id === VERNEL);
  if (!def) return;
  if (npc && npc.def.x === def.x && npc.def.y === def.y) return;
  const from: Point | undefined = npc && { x: npc.x, y: npc.y };
  if (npc) ctx.removeNpc(npc);
  const moved = ctx.addNpc(def);
  if (!from) return;
  moved.placeAt(from.x, from.y);
  moved.walkTo([...(chapterSevenMoves(quests)[0]?.via ?? []), { x: def.x, y: def.y }], VERNEL_HURRY);
}

export const NORTH_RUINS_STAGE: StageDefinition = {
  id: 'north-ruins',
  preload(scene) {
    preloadRuinsArt(scene);
    loadStageImage(scene, FIRE, fireUrl);
    preloadNpcs(scene, NPCS.filter(n => n.id === VERNEL));
    preloadMonsters(scene, [{ key: 'moss-statue' }]);
  },
  create(ctx) {
    const { scene } = ctx;
    const parts = buildWalls(scene);
    const stand = (key: string, at: Point, depth = at.y): Phaser.GameObjects.Image => {
      const image = scene.add.image(at.x, at.y, key).setOrigin(0.5, 1).setDepth(depth);
      parts.push(image);
      return image;
    };
    stand(ART.stele, ENTRANCE_STELE);
    TABLETS.forEach((at, i) => stand(`${ART.tablet}-${i}`, { x: at.x, y: at.y - 22 }).setDisplaySize(140, 131));
    stand(ART.relief, { x: WELL_RELIEF.x, y: WELL_RELIEF.y - 14 }, WELL_RELIEF.y + 1);
    stand(ART.pulley, PULLEY);
    const door = stand(ART.door, STONE_DOOR, STONE_DOOR.y + 2);
    const gate = stand(ART.gate, { x: (PULLEY_GATE.left + PULLEY_GATE.right) / 2, y: PULLEY_GATE.y + 22 });
    const rubble = RUBBLE.map(({ dx, y, width }) => {
      const pile = stand(defaultPropsTexture(ctx.mapId), { x: BEETLE_PASS.x + dx, y }).setFrame('boulders');
      return pile.setScale(width / pile.width);
    });
    const ores = ANCIENT_ORES.map(at => stand(ART.ore, at));
    const row = STATUE_ROW.map(at => {
      const statue = scene.add.existing(new MonsterSprite(scene, 'moss-statue'));
      statue.setPosition(at.x, at.y).setDepth(at.y);
      statue.snapFacing(0, 1);
      parts.push(statue);
      return statue;
    });

    const puzzle = new StatuePuzzle();
    const statues = PUZZLE_STATUES.map((_, i) => stand(`${ART.statue}-${i}-front`, DOOR_STATUES[i]!));
    const showGaze = (i: number, gaze: StatueGaze | undefined) => statues[i]!.setTexture(`${ART.statue}-${i}-${GAZE_VIEW[gaze ?? 'front']}`);
    let fire: Phaser.GameObjects.Image | undefined;
    let placed = false;

    return {
      sync(quests) {
        door.setTexture(stoneDoorOpen(quests) ? ART.doorOpen : ART.door);
        gate.setTexture(pulleyGateOpen(quests) ? ART.gateUp : ART.gate);
        for (const pile of rubble) pile.setVisible(passBlocked(quests));
        ores.forEach((ore, i) => ore.setVisible(oresShown(quests) && !oreMined(quests, i)));
        for (const i of WAKING_STATUES) row[i]!.setVisible(!statuesWoke(quests));
        if (puzzleSolved(quests)) PUZZLE_STATUES.forEach((statue, i) => showGaze(i, statue.answer));
        if (ruinsFireLit(quests)) fire ??= placeFire(scene, RUINS_CAMPFIRE, 'ruins-campfire');
        ctx.setObstacles(ruinsObstacles(quests));
        // 처음 부를 때는 맵이 베르넬을 이미 제자리에 세워 둔 뒤다.
        if (placed && !ctx.previewing) walkVernel(ctx, quests);
        placed = true;
      },
      choice(spotId): StageChoice | undefined {
        const index = PUZZLE_STATUES.findIndex((_, i) => puzzleSpotId(i) === spotId);
        if (index < 0 || !puzzleActive(ctx.quests)) return undefined;
        const statue = PUZZLE_STATUES[index]!, now = puzzle.gazes[index];
        return {
          title: statue.name,
          hint: `${statue.look} 어느 쪽을 보게 돌릴까요?${now ? ` (지금은 ${STATUE_GAZES.find(g => g.id === now)!.label})` : ''}`,
          options: STATUE_GAZES.map(gaze => ({ label: gaze.label, choose: () => {
            const turn = puzzle.turn(index, gaze.id);
            showGaze(index, gaze.id);
            return { lines: puzzleLines(index, gaze.id, turn), records: turn === 'solved' ? 'door-statues' as const : undefined };
          } })),
        };
      },
      spots: quests => ruinsRestOpen(quests) ? [{ ...RUINS_REST_SPOT }] : [],
      destroy() {
        for (const part of parts) part.destroy();
        fire?.destroy();
      },
    };
  },
};

/** 로웬 마을 북쪽 울타리의 나무 문: 베르넬에게 수첩을 받으면 열린다. 베르넬은 먼저 유적으로 올라간다. */
export const NORTH_VILLAGE_GATE: StageDefinition = {
  id: 'north-village-gate',
  preload(scene) {
    const width = Math.round(VILLAGE_GATES.north.right - VILLAGE_GATES.north.left);
    drawOnce(scene, ART.village, width, 118, g => {
      for (let x = 0; x < width; x += 19) {
        g.fillStyle = x % 38 ? '#7d5d3f' : '#8a6847'; g.fillRect(x, 8 + (x % 38 ? 4 : 0), 18, 108);
        g.strokeStyle = '#3f2c1c'; g.lineWidth = 2; g.strokeRect(x, 8 + (x % 38 ? 4 : 0), 18, 108);
      }
      g.fillStyle = '#5e432c'; for (const y of [30, 84]) { g.fillRect(0, y, width, 13); g.strokeRect(0, y, width, 13); }
      g.fillStyle = '#4b4f52'; g.fillRect(width / 2 - 26, 55, 52, 13); g.strokeRect(width / 2 - 26, 55, 52, 13);
    });
  },
  create(ctx) {
    const { left, right, y } = VILLAGE_GATES.north;
    const leaf = ctx.scene.add.image((left + right) / 2, y + 10, ART.village).setOrigin(0.5, 1).setDepth(y + 10);
    const closed: Obstacle = { x: (left + right) / 2, y: y - 8, rx: (right - left) / 2, ry: 22, shape: 'rect' };
    let open: boolean | undefined;
    return {
      sync(quests) {
        if (open === ruinsOpen(quests)) return;
        const first = open === undefined;
        open = ruinsOpen(quests);
        leaf.setVisible(!open);
        if (!open) { ctx.addObstacles([closed]); return; }
        if (first) return;
        ctx.setObstacles([]);
        const vernel = ctx.npcById(VERNEL);
        if (vernel) ctx.sendNpcAway(vernel, [{ x: (left + right) / 2, y: y + 70 }, { x: (left + right) / 2, y: y - 20 }], 1.5);
      },
      exitBlock: (exit, quests) => exit.to !== NORTH_RUINS || ruinsOpen(quests) ? undefined
        : ruinsSteleStep(quests) === undefined ? '북쪽 문에 빗장이 걸려 있어' : '베르넬한테 먼저 들르자',
      destroy() { leaf.destroy(); },
    };
  },
};
