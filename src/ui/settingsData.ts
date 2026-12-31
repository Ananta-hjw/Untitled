import { BLOCK, JUST_DODGE } from '../config.ts';
import type { SaveStorage } from '../entities/saveData.ts';

/**
 * 조작 설정과 그 저장.
 *
 * 진행 상황 저장(untitled-rpg.save)과는 따로 저장한다. 값 하나가 잘못돼 있어도 그 값만 기본값으로 돌린다.
 * Phaser를 쓰지 않는 순수 모듈이라 tools/settings.test.mjs가 직접 불러 검사한다.
 */

export const SETTINGS_KEY = 'untitled-rpg.settings';

export type Size = 'small' | 'normal' | 'large';
export type Timing = 'strict' | 'normal' | 'lenient';
export type AudioLevel = 'off' | 'low' | 'normal' | 'high';

export interface Settings {
  /** 공격·회피·대화 버튼 크기 */
  buttonSize: Size;
  joystickSize: Size;
  /** 저스트 회피 판정의 여유 */
  justDodgeTiming: Timing;
  /** 정밀 패링 판정의 여유 */
  parryTiming: Timing;
  /** 배경음 음량 */
  bgmVolume: AudioLevel;
  /** 효과음 음량 */
  sfxVolume: AudioLevel;
}

export const DEFAULT_SETTINGS: Settings = {
  buttonSize: 'normal', joystickSize: 'normal', justDodgeTiming: 'normal', parryTiming: 'normal', bgmVolume: 'normal', sfxVolume: 'high',
};

export const SIZES: readonly Size[] = ['small', 'normal', 'large'];
export const TIMINGS: readonly Timing[] = ['strict', 'normal', 'lenient'];
export const AUDIO_LEVELS: readonly AudioLevel[] = ['off', 'low', 'normal', 'high'];

export const SIZE_LABEL: Record<Size, string> = { small: '작게', normal: '보통', large: '크게' };
export const TIMING_LABEL: Record<Timing, string> = { strict: '엄격', normal: '보통', lenient: '여유' };
export const AUDIO_LABEL: Record<AudioLevel, string> = { off: '끄기', low: '작게', normal: '보통', high: '크게' };

const SIZE_SCALE: Record<Size, number> = { small: 0.85, normal: 1, large: 1.18 };
const TIMING_SCALE: Record<Timing, number> = { strict: 0.7, normal: 1, lenient: 1.3 };
const PARRY_TIMING_SCALE: Record<Timing, number> = { strict: 0.8, normal: 1, lenient: 1.35 };
const AUDIO_SCALE: Record<AudioLevel, number> = { off: 0, low: 0.35, normal: 0.65, high: 1 };

export function sizeScale(size: Size): number {
  return SIZE_SCALE[size];
}

export function audioScale(level: AudioLevel): number {
  return AUDIO_SCALE[level];
}

/** 저스트 회피로 인정하는 시간(ms) */
export function justDodgeWindowMs(timing: Timing): number {
  return Math.round(JUST_DODGE.windowMs * TIMING_SCALE[timing]);
}

/** 정밀 패링 판정 창 배율 */
export function parryWindowScale(timing: Timing): number {
  return PARRY_TIMING_SCALE[timing];
}

/** 첫 정밀 패링(헛막기 없음)으로 인정하는 시간(ms) */
export function perfectParryWindowMs(timing: Timing): number {
  return Math.round(BLOCK.whiffPerfectWindowsMs[0] * PARRY_TIMING_SCALE[timing]);
}

/** 목록에서 한 칸 앞(+1)이나 뒤(-1)의 값. 끝에서 멈춘다. */
export function stepOption<T>(options: readonly T[], current: T, direction: 1 | -1): T {
  const index = Math.max(0, options.indexOf(current));
  return options[Math.min(options.length - 1, Math.max(0, index + direction))];
}

export function parseSettings(raw: string | null): Settings {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
  } catch {
    // 깨진 설정은 모두 기본값으로
  }
  const pick = <T>(options: readonly T[], value: unknown, fallback: T): T =>
    options.includes(value as T) ? (value as T) : fallback;
  return {
    buttonSize: pick(SIZES, data.buttonSize, DEFAULT_SETTINGS.buttonSize),
    joystickSize: pick(SIZES, data.joystickSize, DEFAULT_SETTINGS.joystickSize),
    justDodgeTiming: pick(TIMINGS, data.justDodgeTiming, DEFAULT_SETTINGS.justDodgeTiming),
    parryTiming: pick(TIMINGS, data.parryTiming, DEFAULT_SETTINGS.parryTiming),
    bgmVolume: pick(AUDIO_LEVELS, data.bgmVolume, DEFAULT_SETTINGS.bgmVolume),
    sfxVolume: pick(AUDIO_LEVELS, data.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
  };
}

export function loadSettings(storage: SaveStorage | undefined): Settings {
  try {
    return parseSettings(storage?.getItem(SETTINGS_KEY) ?? null);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(storage: SaveStorage | undefined, settings: Settings): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
