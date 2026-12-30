import Phaser from 'phaser';

/** 한 번에 묶어 그리는 그림 수. 거의 모든 휴대폰이 받는 가장 작은 최댓값이다. */
const BATCH_TEXTURES = 8;

/**
 * 서로 다른 그림을 여덟 장까지 한 번에 그린다. Phaser는 휴대폰에서 그림이 바뀔 때마다 끊어 그려 보스전에서 그리기가 150번을 넘었다.
 * 묶음에 든 그림 수마다 셰이더가 따로 있고 처음 쓸 때 만들어 싸움 중에 멈칫하므로, 켤 때 모두 만들어 둔다.
 */
export function batchTextures(game: Phaser.Game): void {
  if (!(game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const nodes = game.renderer.renderNodes;
  nodes.setMaxParallelTextureUnits(BATCH_TEXTURES);
  // 띠(Rope)와 타일은 몇 개 안 되어 묶어도 얻는 것이 없다. 셰이더가 늘지 않게 한 장씩 그린다.
  for (const name of ['BatchHandlerStrip', 'BatchHandlerTileSprite']) {
    (nodes.getNode(name) as Phaser.Renderer.WebGL.RenderNodes.BatchHandlerQuad).updateTextureCount(1);
  }
  const quads = nodes.getNode('BatchHandlerQuad') as Phaser.Renderer.WebGL.RenderNodes.BatchHandlerQuad;
  for (let count = 1; count <= nodes.maxParallelTextureUnits; count++) {
    quads.finalizeTextureCount(count);
    quads.programManager.getCurrentProgramSuite();
  }
}
