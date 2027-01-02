import type { Blade } from '../combat/blade.ts';
import { appearanceStage } from '../items/equipment.ts';

const BLADE_LENGTH_SCALE = {
  'wooden-sword': 1,
  'iron-sword': 1,
  'short-sword': 0.82,
  'long-sword': 1.14,
  'tempered-sword': 1.14,
  'radiant-sword': 1.14,
} as const;
export type WeaponId = keyof typeof BLADE_LENGTH_SCALE;

export function weaponId(id: string | undefined): WeaponId | null {
  return id && Object.hasOwn(BLADE_LENGTH_SCALE, id) ? id as WeaponId : null;
}

/**
 * 무기 칸 승급 단계(rank)에 대응하는 인게임 검 외형 ID.
 * 강화(+N)로는 외형이 바뀌지 않고, 승급 단계가 1·3·5에 닿을 때만 바뀐다(`appearanceStage`).
 * - 기본(0): 나무검
 * - 1·2단계 진화: 도란의 검 (철검 외형)
 * - 3·4단계 진화: 벼린 강철검
 * - 5단계 진화: 성광의 검
 */
export function weaponVisualForRank(rank: number): WeaponId {
  const stage = appearanceStage(rank);
  if (stage === 0) return 'wooden-sword';
  if (stage === 1) return 'iron-sword';
  if (stage === 5) return 'radiant-sword';
  return 'tempered-sword';
}

export function weaponLengthScale(id: WeaponId): number {
  return BLADE_LENGTH_SCALE[id];
}

export interface WeaponSmearStyle {
  outer: number;
  mid: number;
  core: number;
  widthScale: number;
}

/** 무기별 스윙 스미어·검기의 색감과 두께. */
const WEAPON_SMEAR: Record<WeaponId, WeaponSmearStyle> = {
  'wooden-sword': { outer: 0xd9a85b, mid: 0xffe0a3, core: 0xfff8e6, widthScale: 0.96 },
  'short-sword': { outer: 0x7ac5f0, mid: 0xd8f2ff, core: 0xffffff, widthScale: 0.92 },
  'tempered-sword': { outer: 0x85b8ae, mid: 0xd8eae7, core: 0xffffff, widthScale: 1.16 },
  'radiant-sword': { outer: 0xd4a358, mid: 0xffe8b4, core: 0xfffdf4, widthScale: 1.25 },
  'long-sword': { outer: 0xb4c7e4, mid: 0xeef5ff, core: 0xffffff, widthScale: 1.16 },
  'iron-sword': { outer: 0xe8c776, mid: 0xfff2c2, core: 0xffffff, widthScale: 1.1 },
};

export function weaponSmearStyle(id: WeaponId | null | undefined): WeaponSmearStyle {
  return id ? WEAPON_SMEAR[id] : WEAPON_SMEAR['wooden-sword'];
}

// Empty scabbard mouths in the 313.5px cells of the unarmed walk sheet, in row/pose order
// (measured on the armed sheet, then moved with its poses: UNARMED_WALK_SHIFT in tools/build_hero_frames.py).
const WALK = [
  [125, 150], [105, 150], [99, 150], [79, 151],
  [195, 131], [178, 131], [169, 132], [152, 131],
  [117, 130], [105, 134], [98, 130], [88, 134],
  [201, 136], [185, 135], [176, 136], [160, 135],
];
const DIAGONAL = [
  [200, 143], [201, 143], [200, 143], [201, 143],
  [137, 135], [137, 135], [137, 135], [137, 135],
  [142, 147], [144, 148], [142, 147], [144, 148],
  [178, 157], [178, 157], [178, 157], [178, 157],
];
interface PoseFrame { name: string; x: number; y: number; blade: Blade | null; sheathedBlade?: Blade }
/** Held weapons retain the combat anchors; walking exposes only the hilt above the empty scabbard. */
export function weaponPose(frame: PoseFrame): { blade: Blade; sheathed: boolean } {
  if (frame.blade) return { blade: frame.blade, sheathed: false };
  if (frame.sheathedBlade) return { blade: frame.sheathedBlade, sheathed: true };
  const diagonal = frame.name.startsWith('diagonal-');
  const index = Number(frame.name.slice(frame.name.lastIndexOf('-') + 1));
  const row = Math.floor(index / 4), col = index % 4;
  const [x, y] = (diagonal ? DIAGONAL : WALK)[index];
  const [offsetX, offsetY] = (diagonal ? [[3, 13], [0, 8], [19, 11], [2, 1]] : [[4, 6], [0, 2], [14, 6], [0, 3]])[row];
  const base = { x: Math.round(col * 313.5) + x + offsetX - frame.x, y: Math.round(row * 313.5) + y + offsetY - frame.y };
  const pointsRight = diagonal ? row === 1 || row === 2 : row === 0 || row === 2;
  return { blade: { base, tip: { x: base.x + (pointsRight ? 60 : -60), y: base.y + 80 } }, sheathed: true };
}
