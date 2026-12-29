import type Phaser from 'phaser';

export interface LabelLook {
  color?: string;
  fontSize?: string;
  stroke?: string;
  strokeThickness?: number;
  /** 글자를 몇 배로 크게 그려 줄여 보일지. 클수록 그리고 올리는 값이 든다 */
  resolution?: number;
}

/**
 * 글자와 색·크기·테두리를 함께 바꾼다. Phaser의 Text는 setColor, setStroke, setText를 부를 때마다 글자를 통째로
 * 다시 그려 GPU에 올리므로, 전투 중에 이어 부르면 그 프레임이 튄다. 여기서는 바뀐 것이 있을 때 한 번만 그린다
 * (글자 높이를 다시 재야 하는 크기·테두리 굵기가 바뀔 때만 두 번). 새로 그렸으면 true.
 */
export function restyle(label: Phaser.GameObjects.Text, text: string, look: LabelLook = {}): boolean {
  const { style } = label;
  const color = look.color ?? style.color, stroke = look.stroke ?? style.stroke;
  const fontSize = look.fontSize ?? style.fontSize, strokeThickness = look.strokeThickness ?? style.strokeThickness;
  const resolution = look.resolution ?? style.resolution;
  const measured = fontSize !== style.fontSize || strokeThickness !== style.strokeThickness;
  const painted = color !== style.color || stroke !== style.stroke || resolution !== style.resolution;
  const changedText = label.text !== text;
  if (!measured && !painted && !changedText) return false;
  style.color = color;
  style.stroke = stroke;
  style.resolution = resolution;
  style.fontSize = fontSize;
  style.strokeThickness = strokeThickness;
  // 글자 크기·테두리와 문구가 함께 바뀔 때도 캔버스 재그리기 + WebGL 업로드를 1회로 합친다.
  if (measured) {
    if (changedText) (label as unknown as { _text: string })._text = text;
    style.update(true);
    return true;
  }
  if (changedText) label.setText(text);
  else if (painted) label.updateText();
  return true;
}
