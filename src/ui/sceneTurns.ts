import Phaser from 'phaser';
import { PaintTurns } from '../core/paintTurns';

const TURNS = new WeakMap<Phaser.Scene, PaintTurns>();

/** 이 장면의 화면 표시들이 함께 쓰는 글자 그리기 차례표. 프레임이 끝날 때 하나씩 한다. */
export function sceneTurns(scene: Phaser.Scene): PaintTurns {
  const known = TURNS.get(scene);
  if (known) return known;
  const turns = new PaintTurns();
  TURNS.set(scene, turns);
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, () => turns.work());
  // 장면이 다시 시작되면 글자들도 새로 만들어진다.
  scene.events.on(Phaser.Scenes.Events.SHUTDOWN, () => turns.clear());
  return turns;
}
