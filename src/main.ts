import Phaser from 'phaser';
import { MAX_ASPECT, MIN_ASPECT, VIEW_HEIGHT } from './config';
import { frameRate, shouldRunFrame } from './core/frameRate';
import { replayStillGraphics } from './core/stillGraphics';
import { batchTextures } from './core/textureBatches';
import { stabilizeTextureSampling } from './core/textureSampling';
import { GameScene } from './scenes/GameScene';
import { PrologueScene } from './scenes/PrologueScene';
import { TitleScene } from './scenes/TitleScene';
import { browserStorage, type SaveStorage } from './entities/saveData';

/** 화면 높이는 720으로 고정하고, 기기 비율에 맞춰 너비만 정한다. */
function viewWidth(): number {
  const aspect = Phaser.Math.Clamp(window.innerWidth / Math.max(1, window.innerHeight), MIN_ASPECT, MAX_ASPECT);
  return Math.round(VIEW_HEIGHT * aspect);
}

// 처음 화면(TitleScene)에서 시작한다. 개발 중 ?map=으로 특정 맵을 열면(브라우저 테스트 포함) 처음 화면을 건너뛴다.
// ?prologue로 열면 세계관 프롤로그 5컷 연출을 바로 재생한다.
const query = import.meta.env.DEV ? new URLSearchParams(window.location.search) : undefined;
const startPrologue = !!query?.has('prologue');
const skipTitle = !!query?.has('map');

replayStillGraphics();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#0d0907',
  render: { pathDetailThreshold: 2 },
  // Phaser 기본 deltaHistory(10프레임 이동평균)는 일시적 1프레임 지연을 10프레임에 걸쳐 번지게 해
  // 빠른 투사체 속도가 꿀렁이는 느낌을 만든다. GameScene이 자체적으로 step 상한(50ms)을 관리하므로 끈다.
  fps: { smoothStep: false },
  callbacks: { postBoot: booted => { stabilizeTextureSampling(booted); batchTextures(booted); } },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: viewWidth(),
    height: VIEW_HEIGHT,
  },
  // 자체 Web Audio(BgmPlayer + CombatAudio)가 공유 AudioContext 1개만 쓰므로 Phaser 내장 사운드 매니저는 끈다.
  audio: { noAudio: true },
  // 동시에 누를 수 있는 터치 수: 조이스틱 + 공격 + 회피
  input: { activePointers: 3 },
  scene: startPrologue ? [PrologueScene, TitleScene, GameScene]
    : skipTitle ? [GameScene, TitleScene, PrologueScene]
      : [TitleScene, PrologueScene, GameScene],
});

// 화면 갱신(requestAnimationFrame)마다 그리지 않고 frameRate.fps만큼만 그린다(core/frameRate.ts).
// 건너뛴 갱신에서는 Phaser의 시계도 멈춰 있으므로, 다음에 그릴 때 지난 시간 전체가 한 번에 넘어간다.
// 벽시계(performance.now) 대신 브라우저가 넘긴 rAF vsync 시각(time)끼리 비교해,
// 3~4ms의 미세한 지연이 다음 프레임 강제 드롭(30fps 끊김)으로 증폭되는 현상을 막는다.
const loop = game.loop;
const loopStep = loop.step.bind(loop);
let lastDrawn = -Infinity;
loop.step = (time: number) => {
  const sample = Number.isFinite(time) ? time : performance.now();
  if (lastDrawn !== -Infinity && sample >= lastDrawn && !shouldRunFrame(sample - lastDrawn, frameRate.fps)) return;
  lastDrawn = sample;
  loopStep(time);
};

function resize(): void {
  const width = viewWidth();
  if (width !== game.scale.gameSize.width) game.scale.setGameSize(width, VIEW_HEIGHT);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

// 길게 눌렀을 때 뜨는 메뉴가 조작을 방해하지 않게 막는다.
window.addEventListener('contextmenu', (event) => event.preventDefault());

if (import.meta.env.DEV) {
  const dev = window as unknown as { __game: Phaser.Game; __saves?: SaveStorage };
  dev.__game = game;
  // 화면 테스트가 진행 저장을 읽고 바꾸는 창구(진행 키는 묶은 저장 `untitled-rpg.game`의 칸이다).
  dev.__saves = browserStorage();
}
