import type Phaser from 'phaser';

export interface LabelLook {
  color?: string;
  fontSize?: string;
  stroke?: string;
  strokeThickness?: number;
}

/**
 * 글자와 색·크기·테두리를 함께 바꾼다. Phaser의 Text는 setColor, setStroke, setText를 부를 때마다 글자를 통째로
 * 다시 그려 GPU에 올리므로, 전투 중에 이어 부르면 그 프레임이 튄다. 여기서는 바뀐 것이 있을 때 한 번만 그린다
 * (글자 높이를 다시 재야 하는 크기·테두리 굵기가 바뀔 때만 두 번).
 */
export function restyle(label: Phaser.GameObjects.Text, text: string, look: LabelLook = {}): void {
  const { style } = label;
  const color = look.color ?? style.color, stroke = look.stroke ?? style.stroke;
  const fontSize = look.fontSize ?? style.fontSize, strokeThickness = look.strokeThickness ?? style.strokeThickness;
  const measured = fontSize !== style.fontSize || strokeThickness !== style.strokeThickness;
  const painted = color !== style.color || stroke !== style.stroke;
  style.color = color;
  style.stroke = stroke;
  style.fontSize = fontSize;
  style.strokeThickness = strokeThickness;
  if (measured) style.update(true);
  if (label.text !== text) label.setText(text);
  else if (painted && !measured) label.updateText();
}
