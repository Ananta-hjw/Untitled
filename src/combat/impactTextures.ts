import Phaser from 'phaser';
import combatBurstsUrl from '../assets/effects/combat/combat-bursts.webp?url';
import combatBurstsFrames from '../assets/effects/combat/combat-bursts-frames.json';
import elementBurstsUrl from '../assets/effects/combat/element-bursts.webp?url';
import elementBurstsFrames from '../assets/effects/combat/element-bursts-frames.json';

export const TEX = {
  flash: 'fx-flash',
  streak: 'fx-streak',
  ring: 'fx-ring',
  parryCrescent: 'fx-parry-crescent',
  dust: 'fx-dust',
  drop: 'fx-drop',
  star: 'fx-star',
  slash: 'fx-slash',
  slashInk: 'fx-slash-ink',
  orb: 'fx-orb',
  hurtVignette: 'fx-hurt-vignette',
  scarSlash: 'fx-scar-slash',
  scarCrater: 'fx-scar-crater',
  sealInk: 'fx-seal-ink',
  sealCross: 'fx-seal-cross',
  combatBursts: 'fx-combat-bursts',
  elementBursts: 'fx-element-bursts',
} as const;

/** 비네트의 빈 가운데 (화면 너비·높이의 비율) */
export const VIGNETTE_CLEAR = 0.33;

type FrameRect = { x: number; y: number; w: number; h: number };

/** 패링·뇌광 발도·4속성 브러시 이펙트 아틀라스 선로딩 */
export function preloadImpactEffects(scene: Phaser.Scene): void {
  if (!scene.textures.exists(TEX.combatBursts)) scene.load.image(TEX.combatBursts, combatBurstsUrl);
  if (!scene.textures.exists(TEX.elementBursts)) scene.load.image(TEX.elementBursts, elementBurstsUrl);
}

export function registerImpactAtlases(scene: Phaser.Scene): void {
  registerAtlasFrames(scene, TEX.combatBursts, combatBurstsFrames);
  registerAtlasFrames(scene, TEX.elementBursts, elementBurstsFrames);
}

function registerAtlasFrames(scene: Phaser.Scene, key: string, frames: Record<string, FrameRect>): void {
  if (!scene.textures.exists(key)) return;
  const tex = scene.textures.get(key);
  for (const [name, f] of Object.entries(frames)) {
    if (!tex.has(name)) tex.add(name, 0, f.x, f.y, f.w, f.h);
  }
}

export function makeTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX.flash)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  // 가운데가 밝고 가장자리로 갈수록 옅어지는 원
  const radial = (key: string, r: number, steps: number, power: number) => {
    g.clear();
    for (let i = steps; i >= 1; i--) {
      const k = i / steps;
      g.fillStyle(0xffffff, Math.pow(1 - k, power) * 0.9 + 0.02).fillCircle(r, r, r * k);
    }
    g.generateTexture(key, r * 2, r * 2);
  };
  radial(TEX.flash, 64, 16, 1.6);
  radial(TEX.dust, 24, 8, 1.2);
  // 면도날 스파크 한 줄기: 극도로 가늘고 길게 뻗는 강철 불티
  g.clear().fillStyle(0xffffff, 1).fillPoints([
    new Phaser.Math.Vector2(0, 2), new Phaser.Math.Vector2(62, 0), new Phaser.Math.Vector2(96, 2), new Phaser.Math.Vector2(62, 4),
  ], true);
  g.generateTexture(TEX.streak, 96, 4);
  // 충격파 고리
  g.clear().lineStyle(6, 0xffffff, 0.9).strokeCircle(64, 64, 58).lineStyle(14, 0xffffff, 0.25).strokeCircle(64, 64, 52);
  g.generateTexture(TEX.ring, 128, 128);
  // 양 끝이 가늘어지는 초승달. 긴 축을 실제 검날에 맞춰 회전시킨다.
  const arc = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    return new Phaser.Math.Vector2(4 + 120 * t, 28 - 18 * Math.sin(Math.PI * t));
  });
  const inner = arc.map(({ x, y }, i) => new Phaser.Math.Vector2(x, y + 8 * Math.sin(Math.PI * i / 24))).reverse();
  g.clear().lineStyle(5, 0xffffff, 0.19).strokePoints(arc).fillStyle(0xffffff, 1).fillPoints([...arc, ...inner], true);
  g.generateTexture(TEX.parryCrescent, 128, 56);
  // 파편 방울
  g.clear().fillStyle(0xffffff, 1).fillCircle(9, 9, 8).fillStyle(0xffffff, 0.5).fillCircle(9, 9, 9);
  g.generateTexture(TEX.drop, 18, 18);
  // 4방향 예리한 십자 섬광(패링 섬광 · 공격 예고 안광)
  const s = 64;
  g.clear();
  g.fillStyle(0xffffff, 0.28).fillCircle(s, s, 14);
  g.fillStyle(0xffffff, 0.96).fillPoints([
    new Phaser.Math.Vector2(s, 0), new Phaser.Math.Vector2(s + 5, s - 5),
    new Phaser.Math.Vector2(s * 2, s), new Phaser.Math.Vector2(s + 5, s + 5),
    new Phaser.Math.Vector2(s, s * 2), new Phaser.Math.Vector2(s - 5, s + 5),
    new Phaser.Math.Vector2(0, s), new Phaser.Math.Vector2(s - 5, s - 5),
  ], true);
  g.fillStyle(0xffffff, 1).fillCircle(s, s, 6);
  g.generateTexture(TEX.star, s * 2, s * 2);
  // 날카롭게 찢어지는 백은 참격선
  g.clear();
  g.fillStyle(0xffffff, 0.34).fillPoints([
    new Phaser.Math.Vector2(0, 6), new Phaser.Math.Vector2(120, 0.5), new Phaser.Math.Vector2(240, 6), new Phaser.Math.Vector2(120, 11.5),
  ], true);
  g.fillStyle(0xffffff, 1).fillPoints([
    new Phaser.Math.Vector2(10, 6), new Phaser.Math.Vector2(120, 3.5), new Phaser.Math.Vector2(230, 6), new Phaser.Math.Vector2(120, 8.5),
  ], true);
  g.generateTexture(TEX.slash, 240, 12);
  // 참격선 뒤의 비-가산 먹빛 칼자국(대비 강화)
  g.clear();
  g.fillStyle(0xffffff, 0.92).fillPoints([
    new Phaser.Math.Vector2(0, 8), new Phaser.Math.Vector2(120, 1), new Phaser.Math.Vector2(240, 8), new Phaser.Math.Vector2(120, 15),
  ], true);
  g.generateTexture(TEX.slashInk, 240, 16);
  // 공명 흡입 조각 오브
  radial(TEX.orb, 16, 10, 1.8);
  // 바닥 검흔(어두운 패임 + 미세한 잔열)
  g.clear();
  g.fillStyle(0x0c0908, 0.56).fillPoints([
    new Phaser.Math.Vector2(4, 14), new Phaser.Math.Vector2(80, 4), new Phaser.Math.Vector2(156, 14), new Phaser.Math.Vector2(80, 24),
  ], true);
  g.fillStyle(0x1c1410, 0.78).fillPoints([
    new Phaser.Math.Vector2(14, 14), new Phaser.Math.Vector2(80, 8), new Phaser.Math.Vector2(146, 14), new Phaser.Math.Vector2(80, 20),
  ], true);
  g.lineStyle(2, 0xd8a86a, 0.42).beginPath().moveTo(24, 14).lineTo(136, 14).strokePath();
  g.generateTexture(TEX.scarSlash, 160, 28);
  // 바닥 충격 균열(방사형 갈라짐 + 어두운 분화구)
  const cr = 72;
  g.clear();
  g.fillStyle(0x100b08, 0.46).fillCircle(cr, cr, 34);
  g.fillStyle(0x070504, 0.62).fillCircle(cr, cr, 18);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (i % 2 === 0 ? 0.12 : -0.1);
    const r1 = 12;
    const r2 = i % 2 === 0 ? 64 : 50;
    const midA = a + (i % 2 === 0 ? 0.14 : -0.14);
    g.lineStyle(i % 2 === 0 ? 3.2 : 2.2, 0x0a0706, 0.8).beginPath()
      .moveTo(cr + Math.cos(a) * r1, cr + Math.sin(a) * r1)
      .lineTo(cr + Math.cos(midA) * (r2 * 0.55), cr + Math.sin(midA) * (r2 * 0.55))
      .lineTo(cr + Math.cos(a) * r2, cr + Math.sin(a) * r2)
      .strokePath();
    g.lineStyle(1, 0xcab08a, 0.22).beginPath()
      .moveTo(cr + Math.cos(a) * (r1 + 2), cr + Math.sin(a) * (r1 + 2))
      .lineTo(cr + Math.cos(midA) * (r2 * 0.52), cr + Math.sin(midA) * (r2 * 0.52))
      .strokePath();
  }
  g.generateTexture(TEX.scarCrater, cr * 2, cr * 2);
  // 일섬 먹빛 원형 바탕(끊어진 붓선 느낌의 어두운 인장 원)
  const ir = 96;
  g.clear();
  g.fillStyle(0xffffff, 0.44).fillCircle(ir, ir, 46);
  g.lineStyle(11, 0xffffff, 0.86);
  g.beginPath().arc(ir, ir, 66, -0.35, Math.PI * 1.48, false).strokePath();
  g.lineStyle(5, 0xffffff, 0.62);
  g.beginPath().arc(ir, ir, 74, Math.PI * 0.15, Math.PI * 1.72, false).strokePath();
  g.generateTexture(TEX.sealInk, ir * 2, ir * 2);
  // 일섬 기하학 검광 인장(가는 원 + 안쪽 마름모 + 4방향 바늘 끝)
  const sr = 110;
  g.clear();
  g.lineStyle(2.5, 0xffffff, 0.85).strokeCircle(sr, sr, 58);
  g.lineStyle(1.5, 0xffffff, 0.48).strokeCircle(sr, sr, 72);
  g.lineStyle(3, 0xffffff, 0.95).strokePoints([
    new Phaser.Math.Vector2(sr, sr - 42),
    new Phaser.Math.Vector2(sr + 42, sr),
    new Phaser.Math.Vector2(sr, sr + 42),
    new Phaser.Math.Vector2(sr - 42, sr),
  ], true);
  // 4방향 날카로운 검광 바늘
  const needle = (dx: number, dy: number) => {
    const px = -dy * 4.5, py = dx * 4.5;
    g.fillStyle(0xffffff, 0.96).fillPoints([
      new Phaser.Math.Vector2(sr + dx * 16 + px, sr + dy * 16 + py),
      new Phaser.Math.Vector2(sr + dx * 104, sr + dy * 104),
      new Phaser.Math.Vector2(sr + dx * 16 - px, sr + dy * 16 - py),
      new Phaser.Math.Vector2(sr + dx * 6, sr + dy * 6),
    ], true);
  };
  needle(1, 0); needle(-1, 0); needle(0, 1); needle(0, -1);
  g.generateTexture(TEX.sealCross, sr * 2, sr * 2);
  g.destroy();
  // 시온 피격용 화면 가장자리 붉은 비네트(가운데는 완전히 비워 시야를 가리지 않는다)
  if (!scene.textures.exists(TEX.hurtVignette)) {
    const w = 512, h = 288;
    const canvas = scene.textures.createCanvas(TEX.hurtVignette, w, h);
    if (canvas) {
      const ctx = canvas.getContext();
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(1, h / w);
      const grad = ctx.createRadialGradient(0, 0, w * VIGNETTE_CLEAR, 0, 0, w * 0.62);
      grad.addColorStop(0, 'rgba(180, 18, 22, 0)');
      grad.addColorStop(0.47, 'rgba(190, 22, 26, 0.24)');
      grad.addColorStop(0.81, 'rgba(165, 14, 18, 0.72)');
      grad.addColorStop(1, 'rgba(108, 6, 12, 0.96)');
      ctx.fillStyle = grad;
      ctx.fillRect(-w, -w, w * 2, w * 2);
      ctx.restore();
      canvas.refresh();
    }
  }
}
