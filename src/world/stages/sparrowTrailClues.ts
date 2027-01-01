import type { StageContext } from '../../scenes/game/GameContext';
import { GULLY_TRACES, chapterSixteenArtActive, chapterSixteenArtPreview, gullyStep, traceStep, tracesMeet } from '../../story/chapterSixteenSteps';
import { hero, say } from '../../story/chapterSixParts';
import { CHAPTER_ELEVEN_FOLK } from '../../story/chapterEleven';
import { CHAPTER_FIFTEEN_FOLK } from '../../story/chapterFifteen';
import { preloadNpcs } from '../../entities/Npc';
import { BARRACKS_DESK } from '../graben';
import { PATROL_FIRE } from '../plateauFoot';
import type { Interactable } from '../interactables';
import { PLATEAU_PROPS, registerPlateauProps } from './plateauProps';
import { loadStageImage } from './frostRidge';
import { loadSparrowArt, SPARROW_ART } from './chapterSixteenArt';
import type { StageChoice, StageDefinition } from './MapStage';

const TABLE = { x: 1920, y: 1000 };
const TRACE_SPOT: Interactable = { id: 'story-gully-traces', ...TABLE, radius: 125, markerHeight: 58 };
const SUPPER_SPOT: Interactable = { id: 'story-gully-supper', x: PATROL_FIRE.x - 66, y: PATROL_FIRE.y + 55, radius: 108, markerHeight: 65 };
const IRIS = CHAPTER_ELEVEN_FOLK.find(person => person.id === 'iris')!;
const KAIREN = CHAPTER_FIFTEEN_FOLK.find(person => person.id === 'kairen')!;
const TRACE_KEYS = ['chapter16-trace-tracks', SPARROW_ART.claw.key, SPARROW_ART.notebook.key, SPARROW_ART.mirror.key];
const TRACE_NAMES = ['북동', '남동', '남서', '북서'];
const TRACK_COLOR = ['#4b2b1e', '#733d16', '#25424b', '#75201b'];
const convergence = { x: 163, y: 100 };
const markerPoints = [{ x: 50, y: 160 }, { x: 264, y: 153 }, { x: 72, y: 47 }, { x: 238, y: 48 }];

export const SPARROW_BARRACKS_ART: StageDefinition = {
  id: 'sparrow-barracks-art',
  active: chapterSixteenArtActive,
  preload: scene => preloadNpcs(scene, [IRIS, KAIREN]),
  create(ctx) {
    return {
      sync(quests) {
        if (ctx.previewing) return;
        if (quests['three-sparrows']?.status === 'active' && !ctx.npcById('iris')) {
          ctx.addNpc({ ...IRIS, x: BARRACKS_DESK.x + 225, y: BARRACKS_DESK.y + 54, facing: 'left' });
        }
        if ((traceStep(quests) === 3 || gullyStep(quests) === 5) && !ctx.npcById('kairen')) {
          ctx.addNpc({ ...KAIREN, x: BARRACKS_DESK.x - 186, y: BARRACKS_DESK.y + 142, facing: 'down' });
        }
      },
    };
  },
};

export const SPARROW_SUPPER_STAGE: StageDefinition = {
  id: 'sparrow-supper',
  active: chapterSixteenArtActive,
  preload: scene => { loadSparrowArt(scene, 'supper'); preloadNpcs(scene, [IRIS]); },
  create(ctx) {
    const pot = ctx.scene.add.image(PATROL_FIRE.x + 55, PATROL_FIRE.y + 14, SPARROW_ART.supper.key)
      .setOrigin(.5, 1).setDepth(PATROL_FIRE.y + 14);
    pot.setScale(85 / pot.width).setName('gully-supper-pot').setVisible(false);
    return {
      sync(quests) {
        pot.setVisible(gullyStep(quests) === 0);
        if (gullyStep(quests) === 0 && !ctx.previewing && !ctx.npcById('iris')) {
          ctx.addNpc({ ...IRIS, x: SUPPER_SPOT.x - 45, y: SUPPER_SPOT.y - 16, facing: 'down-right' });
        }
      },
      get liveSpots() { return gullyStep(ctx.quests) === 0 ? [SUPPER_SPOT] : []; },
      choice: id => id === SUPPER_SPOT.id ? {
        title: '벽 밑 길의 저녁', hint: '불가에 국이 놓여 있다.', art: SPARROW_ART.supper.key,
        options: [{ label: '이리스와 밥 먹기', choose: () => ({
          records: 'gully-supper',
          lines: [hero('짜.'), say('iris', '이리스', '안 짜. 나 순찰 때마다 저 돌 더미에 등 기대고 밥 먹었어. 바로 뒤였네.')],
        }) }],
      } : undefined,
      destroy: () => pot.destroy(),
    };
  },
};

export const SPARROW_TRACE_STAGE: StageDefinition = {
  id: 'sparrow-traces',
  active: chapterSixteenArtActive,
  preload(scene) {
    loadSparrowArt(scene, 'map', 'notebook', 'mirror', 'claw');
    loadStageImage(scene, PLATEAU_PROPS.key, PLATEAU_PROPS.url);
  },
  create(ctx) { return new TrailBoard(ctx); },
};

class TrailBoard {
  private readonly board;
  private readonly table;
  private readonly tags;
  private readonly choices: Array<number | null> = [null, null, null, null];
  private selected = 0;

  constructor(private readonly ctx: StageContext) {
    const { scene } = ctx;
    this.board = scene.textures.createCanvas('chapter16-trace-board', 640, 400);
    this.tags = scene.textures.createCanvas(TRACE_KEYS[0]!, 300, 200);
    this.table = scene.add.image(TABLE.x, TABLE.y - 14, SPARROW_ART.map.key).setOrigin(.5, 1).setDepth(TABLE.y).setName('chapter16-trace-table');
    this.table.setScale(102 / this.table.width).setVisible(false);
    this.drawTrackSample();
  }

  get liveSpots(): readonly Interactable[] {
    const visible = traceStep(this.ctx.quests) === 2 || chapterSixteenArtPreview();
    this.table.setVisible(visible);
    return visible ? [TRACE_SPOT] : [];
  }

  choice(id: string): StageChoice | undefined {
    return id === TRACE_SPOT.id ? this.panel() : undefined;
  }

  private panel(): StageChoice {
    this.draw();
    const direction = this.choices[this.selected];
    const trace = GULLY_TRACES[this.selected]!;
    return {
      title: '세 줄이 만나는 곳',
      hint: trace.name + ' · ' + (direction == null ? '지도에서 뺌' : TRACE_NAMES[direction]) + '\n' + trace.clue,
      art: this.board?.key ?? SPARROW_ART.map.key,
      options: [
        { label: '다음 흔적', choose: () => { this.selected = (this.selected + 1) % GULLY_TRACES.length; return { next: this.panel() }; } },
        { label: '지도에 놓고 돌리기', choose: () => { this.choices[this.selected] = direction == null ? 0 : (direction + 1) % 4; return { next: this.panel() }; } },
        { label: '지도에서 빼기', choose: () => { this.choices[this.selected] = null; return { next: this.panel() }; } },
        { label: '흔적 자세히 보기', choose: () => ({ next: {
          title: trace.name, hint: trace.clue, art: TRACE_KEYS[this.selected],
          options: [{ label: '지도로 돌아가기', choose: () => ({ next: this.panel() }) }],
        } }) },
        { label: '만나는 지점 확인', choose: () => tracesMeet(this.choices)
          ? { records: 'gully-traces', lines: [say('iris', '이리스', '세 줄이 만났어. 벽 밑 길의 우리 모닥불 옆, 지도에 막혔다고 적힌 돌 더미야.')] }
          : { next: { ...this.panel(), hint: '세 줄이 만나지 않는다. 나란한 자국과 지나간 방향을 다시 보자.' } } },
      ],
    };
  }

  private drawTrackSample(): void {
    if (!this.tags) return;
    const ink = this.tags.context;
    ink.fillStyle = '#b19869';
    ink.fillRect(0, 0, 300, 200);
    registerPlateauProps(this.ctx.scene);
    const frame = this.ctx.scene.textures.getFrame(PLATEAU_PROPS.key, 'tracks');
    const source = frame?.source.image;
    if (frame && source instanceof HTMLImageElement) {
      const scale = Math.min(252 / frame.cutWidth, 158 / frame.cutHeight);
      const w = frame.cutWidth * scale, h = frame.cutHeight * scale;
      ink.drawImage(source, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, (300 - w) / 2, (200 - h) / 2, w, h);
    }
    this.tags.refresh();
  }

  private draw(): void {
    if (!this.board) return;
    const pen = this.board.context;
    const map = this.ctx.scene.textures.get(SPARROW_ART.map.key).getSourceImage();
    pen.clearRect(0, 0, 640, 400);
    if (map instanceof HTMLImageElement) pen.drawImage(map, 0, 0, 640, 400);
    pen.save();
    pen.scale(2, 2);
    markerPoints.forEach(({ x, y }, i) => {
      const dir = this.choices[i], correct = GULLY_TRACES[i]!.direction ?? 2;
      const base = Math.atan2(convergence.y - y, convergence.x - x);
      pen.strokeStyle = pen.fillStyle = TRACK_COLOR[i]!;
      pen.lineWidth = i === this.selected ? 4 : 2;
      pen.setLineDash(i === 3 ? [4, 5] : []);
      if (dir != null) {
        const angle = base + (dir - correct) * Math.PI / 2;
        const length = Math.hypot(convergence.x - x, convergence.y - y) + 7;
        pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length); pen.stroke();
      }
      pen.beginPath(); pen.arc(x, y, i === this.selected ? 6 : 4, 0, Math.PI * 2); pen.fill();
    });
    pen.restore();
    this.board.refresh();
  }

  destroy(): void {
    this.table.destroy();
    if (this.board) this.ctx.scene.textures.remove(this.board.key);
    if (this.tags) this.ctx.scene.textures.remove(this.tags.key);
  }
}

export const SPARROW_WARD_ART: StageDefinition = {
  id: 'sparrow-ward-flower',
  active: chapterSixteenArtActive,
  preload: scene => loadSparrowArt(scene, 'flower'),
  create(ctx) {
    const flower = ctx.scene.add.image(1082, 460, SPARROW_ART.flower.key)
      .setOrigin(.5, 1).setDepth(495).setName('chapter16-ward-window-flower');
    flower.setScale(43 / flower.height);
    return { destroy: () => flower.destroy() };
  },
};
