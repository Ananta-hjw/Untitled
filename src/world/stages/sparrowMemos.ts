import type Phaser from 'phaser';
import paperUrl from '../../assets/chapter16/sparrow-memos/paper.webp?url';
import inkUrl from '../../assets/chapter16/sparrow-memos/ink.webp?url';
import firstUrl from '../../assets/chapter16/sparrow-memos/memo-1.webp?url';
import secondUrl from '../../assets/chapter16/sparrow-memos/memo-2.webp?url';
import thirdUrl from '../../assets/chapter16/sparrow-memos/memo-3.webp?url';
import completeUrl from '../../assets/chapter16/sparrow-memos/overlaid.webp?url';
import { chapterSixteenArtActive, chapterSixteenArtPreview, sparrowStep } from '../../story/chapterSixteenSteps';
import { hero, say, scene as narration } from '../../story/chapterSixParts';
import { loadSparrowArt } from './chapterSixteenArt';
import { MEMO_ORDINALS, SparrowMemos } from '../../story/sparrowMemos';
import { BARRACKS_DESK } from '../graben';
import type { Interactable } from '../interactables';
import { loadStageImage } from './frostRidge';
import type { StageChoice, StageDefinition } from './MapStage';

const PAPER = 'sparrow-memo-paper';
const INK = 'sparrow-memo-ink';
const PAGES = ['sparrow-memo-first', 'sparrow-memo-second', 'sparrow-memo-third'] as const;
const COMPLETE = 'sparrow-memo-complete';
const BOARD = 'sparrow-memo-board';
const SAVE = 'untitled-rpg.sparrow-memos';
const SHEET_SIZE = 512;
const SPOT: Interactable = {
  id: 'story-sparrow-memos', ...BARRACKS_DESK, y: BARRACKS_DESK.y + 54, radius: 101, markerHeight: 105,
  act: { button: '살펴보기', marker: '▼ 얇은 종이 석 장' },
};

export const SPARROW_MEMOS_STAGE: StageDefinition = {
  id: 'sparrow-memos',
  active: chapterSixteenArtActive,
  preload(scene) {
    loadSparrowArt(scene, 'journalOpen', 'journalFound');
    loadStageImage(scene, PAPER, paperUrl);
    loadStageImage(scene, INK, inkUrl);
    PAGES.forEach((key, i) => loadStageImage(scene, key, [firstUrl, secondUrl, thirdUrl][i]!));
    loadStageImage(scene, COMPLETE, completeUrl);
  },
  create(ctx) {
    const { scene } = ctx, puzzle = new SparrowMemos();
    const desk = scene.add.image(BARRACKS_DESK.x - 16, BARRACKS_DESK.y - 139, PAGES[0])
      .setDisplaySize(53, 40).setDepth(BARRACKS_DESK.y + 2).setName('sparrow-memos-on-desk');
    const board = scene.textures.createCanvas(BOARD, 760, 208);
    let done = ctx.readSave(SAVE) === 'aligned', attempts = 0;
    if (done) desk.setTexture(COMPLETE).setDisplaySize(53, 40);

    const drawBoard = () => {
      if (!board) return;
      const pen = board.context;
      const paper = scene.textures.get(PAPER).getSourceImage();
      const ink = scene.textures.get(INK).getSourceImage();
      if (!(paper instanceof HTMLImageElement) || !(ink instanceof HTMLImageElement)) return;
      pen.clearRect(0, 0, 760, 208);
      puzzle.poses.forEach(({ turns, flipped }, i) => {
        const selected = i === puzzle.current, x = 90 + 152 * i, y = 94;
        pen.drawImage(paper, x - 65, y - 65, 130, 130);
        pen.save();
        pen.translate(x, y);
        pen.rotate(turns * Math.PI / 2);
        pen.scale(flipped ? -1 : 1, 1);
        pen.drawImage(ink, SHEET_SIZE * i, 0, SHEET_SIZE, SHEET_SIZE, -65, -65, 130, 130);
        pen.restore();
        pen.strokeStyle = selected ? '#e5bd73' : '#896d4a';
        pen.lineWidth = selected ? 3 : 1;
        pen.strokeRect(x - 69, y - 69, 138, 138);
        pen.font = selected ? 'bold 21px sans-serif' : '21px sans-serif';
        pen.fillStyle = '#f5e8d1';
        pen.textAlign = 'center';
        pen.fillText(MEMO_ORDINALS[i]!, x, 196);
      });
      // 같은 그림 크기로 포갠다. 겹치지 않은 부리가 창 쪽에서 갈라져 보인다.
      pen.drawImage(paper, 531, 8, 172, 172);
      puzzle.poses.forEach(({ turns, flipped }, i) => {
        pen.save();
        pen.translate(617, 94);
        pen.rotate(turns * Math.PI / 2);
        pen.scale(flipped ? -1 : 1, 1);
        pen.globalAlpha = i === puzzle.current ? 0.9 : 0.55;
        pen.drawImage(ink, SHEET_SIZE * i, 0, SHEET_SIZE, SHEET_SIZE, -86, -86, 172, 172);
        pen.restore();
      });
      pen.font = 'bold 21px sans-serif';
      pen.fillStyle = '#f5e8d1';
      pen.textAlign = 'center';
      pen.fillText('창에 겹친 모습', 617, 206);
      board.refresh();
    };

    const completed = (): StageChoice => ({
      title: '겹친 편지', art: COMPLETE,
      hint: '흩어진 획이 한 문장이 되었다. 「시아가 왔었다」',
      options: [{ label: '편지 내려놓기', choose: () => ({ lines: [{ speaker: '시온', portrait: 'hero-neutral', text: '살아 있어. 리네아를 보러 왔었어. 몇 번이나.' }] }) }],
    });

    const revelation = () => ({
      records: 'sparrow-memos' as const,
      lines: [
        { ...narration('며칠 전, 하얀 샘', '창틀에 미렐이 꽂은 꽃이 이레째 시들지 않았다. 리네아가 베개 밑에서 일기장을 꺼낸다.'), illustration: 'chapter16-journal-open' as const },
        { ...say('linea', '리네아', '꽃이 시든 날. 끈이 다시 묶인 날. 반점이 번지지 않고 몸이 편했던 날. 전부 같은 날이었어.'), illustration: 'chapter16-journal-found' as const },
        say('linea', '리네아', '두 번 감고 끝은 안쪽으로. 그렇게 매듭을 짓는 아이는 하나밖에 없잖아.'),
        hero('살아 있어. 리네아를 보러 왔었어. 몇 번이나.'),
      ],
    });
    const solution = (): StageChoice => sparrowStep(ctx.quests) === 1 ? {
      ...completed(), options: [{ label: '병실에서 있었던 일', choose: revelation }],
    } : completed();

    const choosing = (): StageChoice => {
      drawBoard();
      return {
        title: '겹쳐 보기 · ' + MEMO_ORDINALS[puzzle.current], art: BOARD,
        hint: attempts > 1 ? '이리스: 참새 부리부터 맞춰 봐!' : '종이를 돌리거나 뒤집어 세 장의 참새를 포개 보자.',
        options: [
          { label: '다른 장 고르기', choose: () => { puzzle.selectNext(); return { next: choosing() }; } },
          { label: '오른쪽으로 돌리기', choose: () => { puzzle.rotate(); return { next: choosing() }; } },
          { label: '좌우로 뒤집기', choose: () => { puzzle.flip(); return { next: choosing() }; } },
          { label: '원본 메모 읽기', choose: () => ({ next: {
            title: MEMO_ORDINALS[puzzle.current], art: PAGES[puzzle.current],
            hint: ['꽃이 시든 날', '끈이 다시 묶인 날', '반점이 번지지 않고 몸이 편했던 날'][puzzle.current],
            options: [{ label: '다시 겹쳐 보기', choose: () => ({ next: choosing() }) }],
          } }) },
          { label: '겹친 편지 확인', choose: () => {
            if (!puzzle.matched) { attempts++; return { next: choosing() }; }
            done = true;
            ctx.writeSave(SAVE, 'aligned');
            desk.setTexture(COMPLETE).setDisplaySize(53, 40);
            return { next: solution() };
          } },
        ],
      };
    };

    return {
      get liveSpots() {
        const visible = chapterSixteenArtPreview() || (sparrowStep(ctx.quests) ?? 0) >= 1;
        desk.setVisible(visible);
        return visible ? [SPOT] : [];
      },
      choice: id => id !== SPOT.id ? undefined : done ? solution() : choosing(),
      destroy: () => { desk.destroy(); if (board) scene.textures.remove(BOARD); },
    };
  },
};
