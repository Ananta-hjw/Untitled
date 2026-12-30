import Phaser from 'phaser';
import { DrawTape } from './drawTape';

type Context = Phaser.Renderer.WebGL.DrawingContext;
interface Submitter {
  batch(context: Context, indexes: ArrayLike<number>, vertices: ArrayLike<number>, colors: ArrayLike<number>, lighting?: boolean): void;
}
type Drawable = Phaser.GameObjects.Graphics & {
  commandBuffer: unknown[];
  customRenderNodes: { Submitter?: Submitter };
  defaultRenderNodes: { Submitter: Submitter };
  lighting?: boolean;
};
type Draw = (renderer: Phaser.Renderer.WebGL.WebGLRenderer, graphics: Drawable, context: Context, parent?: Phaser.GameObjects.Components.TransformMatrix) => void;

/**
 * 모든 Graphics가 바뀌지 않은 그림을 적어 둔 삼각형으로 다시 그리게 한다 (core/drawTape.ts). 보이는 모습은 같다.
 * Graphics는 만들어질 때 그리는 함수를 붙들어 두므로 게임을 만들기 전에 한 번 부른다.
 * 매 프레임 새로 그리는 그림은 명령이 달라 예전 길을 그대로 탄다.
 */
export function replayStillGraphics(): void {
  const prototype = Phaser.GameObjects.Graphics.prototype as unknown as { renderWebGL: Draw };
  const draw = prototype.renderWebGL, tapes = new WeakMap<Drawable, DrawTape>();
  let writing: DrawTape | undefined;
  const recorder: Submitter = { batch: (_context, indexes, vertices, colors) => writing?.add(indexes, vertices, colors) };

  prototype.renderWebGL = (renderer, graphics, context, parent) => {
    const { commandBuffer, customRenderNodes: nodes } = graphics;
    if (commandBuffer.length === 0) return;
    let tape = tapes.get(graphics);
    if (!tape) tapes.set(graphics, tape = new DrawTape());
    if (!tape.unchanged(commandBuffer) || nodes.Submitter || graphics.lighting) return draw(renderer, graphics, context, parent);

    const { calc } = Phaser.GameObjects.GetCalcMatrix(graphics, context.camera!, parent, !context.useCanvas);
    const savedAlpha = graphics.alpha;
    if (tape.fits(calc, savedAlpha)) context.camera!.addToRenderList(graphics);
    else {
      // 항상 불투명도 1 기준으로 삼각형을 적어 두면 페이드인·맥동(Math.sin)처럼 알파가 올라가는 프레임에서도
      // 정밀도 손실 없이 100% DrawTape 캐시를 재사용한다.
      tape.begin(calc, 1);
      writing = tape;
      nodes.Submitter = recorder;
      graphics.alpha = 1;
      try { draw(renderer, graphics, context, parent); }
      finally {
        graphics.alpha = savedAlpha;
        delete nodes.Submitter;
        writing = undefined;
      }
    }
    if (tape.indexes.length > 0) graphics.defaultRenderNodes.Submitter.batch(context, tape.indexes, tape.placed(calc), tape.tinted(savedAlpha), false);
  };
}
