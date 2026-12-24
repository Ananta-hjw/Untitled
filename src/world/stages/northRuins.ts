// 7장 북쪽 유적의 연출 (story/chapterSeven.ts, world/northRuins.ts): 돌벽과 석비·석판·석상·문을 코드로 그리고,
// 단계에 맞춰 돌더미·쇠창살 문·돌문을 여닫고, 베르넬을 자리에서 자리로 걷게 하고, 돌문 앞 석상 셋을 돌리는 퍼즐을 연다.
// 전용 원화가 오면 이 파일의 그림(ART)만 바꾸면 된다.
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
  PULLEY_GATE_FOOTPRINT, RUINS_CAMPFIRE, RUINS_FRAME, STATUE_ROW, STONE_DOOR, TABLETS, VERTICAL_WALLS, WAKING_STATUES, WELL_RELIEF,
} from '../northRuins';
import { NPCS } from '../npcs';
import type { Obstacle } from '../obstacles';
import { defaultPropsTexture } from '../village';
import { VILLAGE_GATES } from '../villagePerimeter';
import { FIRE, placeFire } from './blizzardPass';
import { loadStageImage } from './frostRidge';
import type { StageChoice, StageDefinition } from './MapStage';

type Ink = CanvasRenderingContext2D;
const STONE = { light: '#a7ab9f', face: '#868c82', shade: '#626a62', dark: '#3f4742', moss: '#6d8450', line: '#4d554e' } as const;
const RUNE = '#cfd8c2';

/** 자리마다 늘 같은 무늬가 나오게 하는 작은 난수 */
function grain(seed: number): () => number {
  let a = seed;
  return () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
}

function mossy(g: Ink, w: number, h: number, seed: number, amount: number): void {
  const r = grain(seed);
  for (let i = 0; i < amount; i++) {
    g.globalAlpha = 0.25 + r() * 0.35;
    g.fillStyle = STONE.moss;
    g.beginPath();
    g.ellipse(r() * w, r() * h, 6 + r() * 16, 4 + r() * 8, r(), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

function blocks(g: Ink, x: number, y: number, w: number, h: number, course: number, seed: number): void {
  const r = grain(seed);
  g.fillStyle = STONE.face;
  g.fillRect(x, y, w, h);
  for (let row = 0; row * course < h; row++) {
    const top = y + row * course;
    for (let bx = x - (row % 2) * 34; bx < x + w;) {
      const bw = 58 + r() * 34;
      const left = Math.max(x, bx), right = Math.min(x + w, bx + bw), bottom = Math.min(y + h, top + course);
      g.fillStyle = r() > 0.5 ? '#8f958a' : r() > 0.4 ? '#7f867c' : '#777e75';
      g.fillRect(left, top, right - left, bottom - top);
      g.strokeStyle = STONE.line;
      g.lineWidth = 2.5;
      g.strokeRect(left, top, right - left, bottom - top);
      g.fillStyle = 'rgba(255,255,245,0.13)';
      g.fillRect(left + 2, top + 2, right - left - 4, 4);
      bx += bw;
    }
  }
}

/** 서신·석비·돌문에 새겨진 표식: 둥근 고리 안의 물방울과 아래로 뻗은 세 갈래 */
function mark(g: Ink, x: number, y: number, r: number, color: string): void {
  g.strokeStyle = color;
  g.lineWidth = Math.max(2.5, r * 0.1);
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  g.beginPath();
  g.moveTo(x, y - r * 0.62);
  g.quadraticCurveTo(x + r * 0.5, y + r * 0.1, x, y + r * 0.42);
  g.quadraticCurveTo(x - r * 0.5, y + r * 0.1, x, y - r * 0.62);
  g.stroke();
  for (const dx of [-0.5, 0, 0.5]) {
    g.beginPath(); g.moveTo(x + r * dx * 0.7, y + r); g.lineTo(x + r * dx * 1.4, y + r * 1.45); g.stroke();
  }
}

/** 석판의 그림: 사람은 머리와 몸통만, 갑옷은 어깨가 넓다 */
function person(g: Ink, x: number, y: number, h: number, armored = false, faceless = false): void {
  g.beginPath(); g.arc(x, y - h * 0.82, h * 0.16, 0, Math.PI * 2);
  if (faceless) g.stroke(); else g.fill();
  const w = h * (armored ? 0.34 : 0.2);
  g.beginPath(); g.moveTo(x - w, y - h * 0.58); g.lineTo(x + w, y - h * 0.58); g.lineTo(x + w * 0.7, y); g.lineTo(x - w * 0.7, y); g.closePath(); g.fill();
}
function well(g: Ink, x: number, y: number, s: number): void {
  g.beginPath(); g.ellipse(x, y, s, s * 0.4, 0, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(x - s, y); g.lineTo(x - s, y + s * 0.7); g.moveTo(x + s, y); g.lineTo(x + s, y + s * 0.7); g.stroke();
  g.beginPath(); g.ellipse(x, y + s * 0.7, s, s * 0.4, 0, 0, Math.PI); g.stroke();
}
const TABLET_PICTURES: readonly ((g: Ink) => void)[] = [
  g => {
    well(g, 90, 92, 20);
    for (const x of [38, 142]) { g.strokeRect(x - 15, 62, 30, 24); g.beginPath(); g.moveTo(x - 20, 62); g.lineTo(x, 44); g.lineTo(x + 20, 62); g.stroke(); }
    person(g, 62, 134, 34); person(g, 118, 134, 34); person(g, 148, 138, 42, true);
    g.fillRect(160, 108, 13, 11);
  },
  g => {
    g.strokeRect(66, 38, 48, 64); g.beginPath(); g.moveTo(90, 38); g.lineTo(90, 102); g.stroke();
    person(g, 90, 132, 44, true);
    for (const x of [34, 52, 130, 148]) { g.beginPath(); g.arc(x, 132, 5, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(x, 132, 9, 0, Math.PI * 2); g.stroke(); }
  },
  g => { well(g, 90, 104, 30); person(g, 90, 92, 46, false, true); },
];

const ART = {
  wall: 'ruins-wall', side: 'ruins-side', cap: 'ruins-cap', floor: 'ruins-floor', stele: 'ruins-stele', tablet: 'ruins-tablet', relief: 'ruins-relief',
  door: 'ruins-door', doorOpen: 'ruins-door-open', gate: 'ruins-gate', gateUp: 'ruins-gate-up', pulley: 'ruins-pulley', 
  ore: 'ruins-ore', statue: 'ruins-statue', village: 'ruins-village-gate',
} as const;
/** 벽 한 토막의 길이. 토막을 이어 붙여 벽을 만들고, 남는 길이는 잘라 쓴다. */
const SEGMENT = 320;
const WALL_HEIGHT = 128;
const SIDE_WIDTH = 56;
const GAZE_VIEW: Record<StatueGaze | 'front', string> = { front: 'front', well: 'left', road: 'right', door: 'back' };

function drawStatue(g: Ink, index: number, view: string): void {
  const child = index === 1, armored = index === 2;
  const cx = 60, base = 176, h = child ? 92 : armored ? 118 : 128;
  g.fillStyle = STONE.shade; g.beginPath(); g.ellipse(cx, base - 4, 44, 14, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = STONE.face; g.beginPath(); g.ellipse(cx, base - 12, 42, 13, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = STONE.dark; g.lineWidth = 3; g.stroke();
  const foot = base - 16, head = foot - h, side = view === 'left' ? -1 : view === 'right' ? 1 : 0;
  const width = (armored ? 34 : child ? 20 : 25) * (side ? 0.78 : 1);
  g.fillStyle = STONE.face;
  g.beginPath(); g.moveTo(cx - width, head + h * 0.36); g.quadraticCurveTo(cx, head + h * 0.24, cx + width, head + h * 0.36);
  g.lineTo(cx + width * 1.15, foot); g.lineTo(cx - width * 1.15, foot); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(40,48,42,0.28)'; g.fillRect(cx + width * 0.2, head + h * 0.38, width * 0.75, h * 0.6);
  g.fillStyle = STONE.light; g.beginPath(); g.arc(cx + side * 3, head + h * 0.17, h * 0.15, 0, Math.PI * 2); g.fill(); g.stroke();
  // 바라보는 쪽: 앞이면 두 눈, 옆이면 코와 눈 하나, 뒤면 머리 뒤의 금
  g.fillStyle = STONE.dark;
  const eye = head + h * 0.16;
  if (view === 'front' && !child) for (const d of [-5, 5]) g.fillRect(cx + d - 2, eye, 4, 5);
  if (side) {
    g.fillStyle = STONE.light; g.beginPath(); g.moveTo(cx + side * h * 0.15, eye - 3); g.lineTo(cx + side * h * 0.23, eye + 6); g.lineTo(cx + side * h * 0.14, eye + 9); g.fill(); g.stroke();
    g.fillStyle = STONE.dark; if (!child) g.fillRect(cx + side * h * 0.09 - 2, eye, 4, 5);
  }
  if (view === 'back') { g.beginPath(); g.moveTo(cx, eye - 8); g.lineTo(cx, eye + 10); g.stroke(); }
  // 저마다 든 것: 등불, 빈손, 무릎의 칼
  const handX = cx + side * width * 0.9, handY = head + h * 0.56;
  if (index === 0 && view !== 'back') {
    g.fillStyle = '#c2bd95'; g.fillRect(handX - 10, handY - 6, 20, 24); g.strokeRect(handX - 10, handY - 6, 20, 24);
    g.beginPath(); g.arc(handX, handY - 8, 8, Math.PI, 0); g.stroke();
  }
  if (armored) {
    g.fillStyle = STONE.shade;
    for (const d of side ? [0] : [-1, 1]) { g.beginPath(); g.ellipse(cx + d * width * 0.82, head + h * 0.4, 13, 10, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
    if (view !== 'back') { g.save(); g.translate(cx + side * 8, head + h * 0.68); g.rotate(side ? side * 0.25 : 0.06); g.fillStyle = STONE.light; g.fillRect(-32, -4, 64, 8); g.strokeRect(-32, -4, 64, 8); g.fillRect(-22, -10, 5, 20); g.restore(); }
  }
  const r = grain(31 + index);
  g.fillStyle = STONE.moss;
  for (let i = 0; i < 7; i++) { g.globalAlpha = 0.55; g.beginPath(); g.ellipse(cx - width + r() * width * 2, head + h * (0.34 + r() * 0.6), 4 + r() * 6, 3 + r() * 3, 0, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
}

function makeRuinsArt(scene: Phaser.Scene): void {
  drawOnce(scene, ART.wall, SEGMENT, WALL_HEIGHT, g => {
    blocks(g, 0, 30, SEGMENT, WALL_HEIGHT - 30, 32, 71);
    g.fillStyle = STONE.light; g.fillRect(0, 6, SEGMENT, 26);
    g.strokeStyle = STONE.line; g.lineWidth = 2.5; for (let x = 0; x < SEGMENT; x += 80) g.strokeRect(x, 6, 80, 26);
    const shade = g.createLinearGradient(0, 30, 0, WALL_HEIGHT);
    shade.addColorStop(0, 'rgba(30,38,34,0)'); shade.addColorStop(1, 'rgba(24,30,28,0.55)');
    g.fillStyle = shade; g.fillRect(0, 30, SEGMENT, WALL_HEIGHT - 30);
    mossy(g, SEGMENT, 40, 17, 14);
  });
  drawOnce(scene, ART.side, SIDE_WIDTH, SEGMENT, g => {
    g.fillStyle = STONE.light; g.fillRect(0, 0, SIDE_WIDTH, SEGMENT);
    g.strokeStyle = STONE.line; g.lineWidth = 2.5; for (let y = 0; y < SEGMENT; y += 64) g.strokeRect(1, y, SIDE_WIDTH - 2, 64);
    g.fillStyle = 'rgba(30,38,34,0.28)'; g.fillRect(SIDE_WIDTH - 13, 0, 13, SEGMENT);
    mossy(g, SIDE_WIDTH, SEGMENT, 23, 13);
  });
  drawOnce(scene, ART.cap, SIDE_WIDTH, 100, g => { blocks(g, 0, 0, SIDE_WIDTH, 100, 32, 5); g.fillStyle = 'rgba(24,30,28,0.32)'; g.fillRect(0, 0, SIDE_WIDTH, 100); });
  drawOnce(scene, ART.floor, 256, 256, g => {
    const r = grain(91);
    for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) {
      if (r() < 0.08) continue;
      g.globalAlpha = 0.62 + r() * 0.26; g.fillStyle = r() > 0.5 ? '#b4b7aa' : '#9ba295';
      g.fillRect(x + 2, y + 2, 59 - r() * 5, 59 - r() * 5);
      g.strokeStyle = '#59625a'; g.lineWidth = 2; g.strokeRect(x + 2, y + 2, 59, 59);
    }
    g.globalAlpha = 1;
  });
  drawOnce(scene, ART.stele, 132, 190, g => {
    g.fillStyle = STONE.shade; g.fillRect(10, 162, 112, 24);
    g.fillStyle = STONE.face; g.beginPath(); g.moveTo(22, 166); g.lineTo(26, 42); g.quadraticCurveTo(66, -10, 106, 42); g.lineTo(110, 166); g.closePath(); g.fill();
    g.strokeStyle = STONE.dark; g.lineWidth = 4; g.stroke();
    mark(g, 66, 72, 26, RUNE);
    g.lineWidth = 2.5; for (let y = 122; y < 156; y += 11) { g.beginPath(); g.moveTo(42, y); g.lineTo(90, y); g.stroke(); }
    const r = grain(8); g.fillStyle = STONE.moss; for (let i = 0; i < 10; i++) { g.globalAlpha = 0.6; g.beginPath(); g.ellipse(24 + r() * 84, 140 + r() * 30, 9, 5, 0, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  });
  TABLET_PICTURES.forEach((draw, i) => drawOnce(scene, `${ART.tablet}-${i}`, 180, 168, g => {
    g.fillStyle = STONE.shade; g.fillRect(4, 4, 172, 160);
    g.fillStyle = '#9ba094'; g.fillRect(12, 12, 156, 142);
    g.strokeStyle = STONE.dark; g.lineWidth = 4; g.strokeRect(6, 6, 168, 154);
    g.strokeStyle = '#454d47'; g.fillStyle = '#454d47'; g.lineWidth = 3;
    draw(g);
  }));
  drawOnce(scene, ART.relief, 130, 110, g => { g.fillStyle = STONE.shade; g.fillRect(4, 4, 122, 102); g.strokeStyle = RUNE; g.lineWidth = 5; well(g, 65, 46, 34); });
  for (const [key, open] of [[ART.door, false], [ART.doorOpen, true]] as const) drawOnce(scene, key, 300, 240, g => {
    blocks(g, 0, 20, 300, 220, 44, 41);
    g.fillStyle = STONE.dark; g.fillRect(46, 34, 208, 206);
    if (open) {
      const dark = g.createLinearGradient(0, 34, 0, 240); dark.addColorStop(0, '#0b0f12'); dark.addColorStop(1, '#1d2527');
      g.fillStyle = dark; g.fillRect(58, 44, 184, 196);
      g.fillStyle = STONE.face; g.fillRect(58, 44, 16, 196); g.fillRect(226, 44, 16, 196);
    } else {
      g.fillStyle = '#7b8279'; g.fillRect(58, 44, 184, 196);
      g.strokeStyle = STONE.dark; g.lineWidth = 3; g.strokeRect(70, 56, 160, 184);
      mark(g, 150, 126, 46, RUNE);
    }
    mossy(g, 300, 44, 57, 10);
  });
  for (const [key, up] of [[ART.gate, false], [ART.gateUp, true]] as const) drawOnce(scene, key, 236, 190, g => {
    g.fillStyle = '#5b4a38'; g.fillRect(0, 10, 236, 26); g.strokeStyle = '#2e241a'; g.lineWidth = 3; g.strokeRect(0, 10, 236, 26);
    const bottom = up ? 62 : 186;
    g.strokeStyle = '#4c4238'; g.lineWidth = 8; for (let x = 18; x < 236; x += 25) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x, bottom); g.stroke(); }
    if (!up) for (const y of [84, 144]) { g.beginPath(); g.moveTo(8, y); g.lineTo(228, y); g.stroke(); }
    g.strokeStyle = 'rgba(176,110,60,0.6)'; g.lineWidth = 2; for (let x = 16; x < 236; x += 25) { g.beginPath(); g.moveTo(x, 44); g.lineTo(x, bottom - 12); g.stroke(); }
  });
  drawOnce(scene, ART.pulley, 100, 150, g => {
    g.strokeStyle = '#5b4632'; g.lineWidth = 12; for (const [a, b] of [[16, 34], [84, 66]]) { g.beginPath(); g.moveTo(a!, 144); g.lineTo(b!, 22); g.stroke(); }
    g.beginPath(); g.moveTo(24, 22); g.lineTo(76, 22); g.stroke();
    g.strokeStyle = '#7a5b42'; g.lineWidth = 9; g.beginPath(); g.arc(50, 66, 29, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 4; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(50, 66); g.lineTo(50 + Math.cos(a) * 36, 66 + Math.sin(a) * 36); g.stroke(); }
    g.strokeStyle = '#3e3a35'; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(21, 66); g.lineTo(18, 146); g.stroke(); g.setLineDash([]);
  });
  drawOnce(scene, ART.ore, 84, 64, g => {
    g.strokeStyle = '#1f262e'; g.lineWidth = 3;
    for (const [x, y, s, c] of [[28, 42, 20, '#46525f'], [54, 40, 22, '#53616f'], [42, 26, 18, '#647484']] as const) {
      g.fillStyle = c; g.beginPath(); g.moveTo(x - s, y + s * 0.5); g.lineTo(x - s * 0.4, y - s * 0.8); g.lineTo(x + s * 0.7, y - s * 0.5); g.lineTo(x + s, y + s * 0.6); g.closePath(); g.fill(); g.stroke();
    }
    g.strokeStyle = '#a9c3d6'; g.lineWidth = 2; g.beginPath(); g.moveTo(36, 18); g.lineTo(46, 30); g.moveTo(54, 32); g.lineTo(62, 44); g.stroke();
  });
  PUZZLE_STATUES.forEach((_, i) => {
    for (const view of Object.values(GAZE_VIEW)) drawOnce(scene, `${ART.statue}-${i}-${view}`, 120, 190, g => drawStatue(g, i, view));
  });
}

/** 맵을 여는 동안 바뀌지 않는 돌벽과 바닥 */
function buildWalls(scene: Phaser.Scene): Phaser.GameObjects.GameObject[] {
  const { left, right, north, south } = RUINS_FRAME;
  const parts: Phaser.GameObjects.GameObject[] = [
    scene.add.tileSprite(left, north, right - left, south - north, ART.floor).setOrigin(0, 0).setDepth(-60).setAlpha(0.92),
  ];
  const tile = (key: string, x: number, y: number, w: number, h: number, depth: number) =>
    parts.push(scene.add.tileSprite(x, y, w, h, key).setOrigin(0, 0).setDepth(depth));
  for (const { x, from, to } of VERTICAL_WALLS) {
    // 세로 벽은 위에서 내려다본 윗면이다. 아래 끝에만 벽의 앞면이 보인다.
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
    makeRuinsArt(scene);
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
    TABLETS.forEach((at, i) => stand(`${ART.tablet}-${i}`, { x: at.x, y: at.y - 22 }).setScale(0.78));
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
