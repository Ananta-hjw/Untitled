import type Phaser from 'phaser';
import { sceneTurns } from '../../../ui/sceneTurns';

export type Hideable = Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown };

/** 화면에 고정된 UI(체력 막대·버튼·미니맵 등)를 모두 숨기고, 되살릴 목록을 돌려준다. keep은 그대로 둔다(밤 그늘). */
export function hideScreenUi(scene: Phaser.Scene, keep: Phaser.GameObjects.GameObject | undefined): Hideable[] {
  // 아직 그려지지 않은 알림이 숨긴 뒤에 떠오르지 않게, 먼저 모두 띄우고 함께 숨긴다.
  sceneTurns(scene).flush();
  const hidden = scene.children.list.filter((o): o is Hideable & { visible: boolean; scrollFactorX: number } =>
    o !== keep && 'scrollFactorX' in o && (o as { scrollFactorX: number }).scrollFactorX === 0 && 'visible' in o && (o as { visible: boolean }).visible);
  for (const o of hidden) o.setVisible(false);
  return hidden;
}

export function restoreScreenUi(hidden: readonly Hideable[]): void {
  for (const o of hidden) if (o.active) o.setVisible(true);
}
