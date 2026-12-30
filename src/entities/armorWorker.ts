import { paintArmorFrame, type ArmorPaint } from './armorPaint.ts';

/** 화면과 따로 도는 칠하기 일꾼: 그림 파일을 풀고 칠해 돌려준다. 그림 풀기까지 여기서 하므로 화면은 멈추지 않는다. */
export interface PaintOrder {
  picture: Blob;
  paint: ArmorPaint;
}

self.onmessage = async ({ data: { picture, paint } }: MessageEvent<PaintOrder>): Promise<void> => {
  try {
    const source = await createImageBitmap(picture);
    const canvas = new OffscreenCanvas(source.width, source.height);
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.drawImage(source, 0, 0);
    source.close();
    for (let i = 0; i < paint.frames.length; i++) paintArmorFrame(pen, paint, i);
    const painted = canvas.transferToImageBitmap();
    self.postMessage(painted, { transfer: [painted] });
  } catch {
    // 못 칠했다: 화면 쪽이 직접 칠한다.
    self.postMessage(undefined);
  }
};
