/** min 이상 max 이하의 정수 하나 (Phaser.Math.Between과 같은 셈). Phaser 없이도 쓸 수 있게 따로 둔다. */
export const randomInt = (min: number, max: number): number => Math.floor(Math.random() * (max - min + 1) + min);
