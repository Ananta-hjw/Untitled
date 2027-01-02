import type Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';
import {
  AUDIO_LABEL, AUDIO_LEVELS, DEFAULT_SETTINGS, SIZES, SIZE_LABEL, TIMINGS, TIMING_LABEL, sizeScale, justDodgeWindowMs, perfectParryWindowMs,
  type Settings,
} from './settingsData';

const DEPTH = DEPTH_UI + 40;

export interface PauseMenuOptions {
  settings: Settings;
  onResume: () => void;
  onSettingsChange: (settings: Settings) => void;
  canExit: boolean;
  onExit: () => void;
  /** 성능 테스트(디버그): 있으면 일시정지 하단에 보인다 */
  stressLabel?: () => string;
  onStress?: () => void;
  onCharacter: (tab: 'status' | 'items') => boolean;
  /** 보스 연습(디버그): 있으면 조작 설정 아래에 「보스 연습」을 보인다 (처음 화면의 설정에는 없다). */
  practice?: PracticeMenuOptions;
  /** 무기 승급(디버그): 있으면 조작 설정에 0~5단계 즉시 전환 행을 보인다 (처음 화면의 설정에는 없다). */
  debugWeaponRank?: DebugWeaponRankOptions;
  /** 지난 장 다시 보기: 있으면 일시정지 첫 화면에 「지난 장」을 보인다 (story/chapterCards.ts) */
  chapters?: ChapterMenuOptions;
  /** 마물 수첩: 받은 뒤부터 일시정지 첫 화면에 「마물 수첩」을 보인다 (story/monsterNotebook.ts) */
  notebook?: NotebookMenuOptions;
  /** 기억 속의 대련: 쓰러뜨린 보스를 기록·랭크·무피격 배지 도전으로 다시 겨룬다 (story/bossRematch.ts) */
  rematch?: RematchMenuOptions;
  /** 별채 길드 터: 15장 완료 뒤(또는 개발 ?guild=1) 일시정지 첫 화면에 「길드 터」를 보인다 (story/guild.ts) */
  guild?: GuildMenuOptions;
  /** 미니게임(물지게·탁자 놀이 등) 진행 중인지: 참이면 장 다시 보기·연습·대련 진입을 숨긴다. */
  miniGameOpen?: () => boolean;
}

export interface GuildMenuOptions {
  open: () => boolean;
  enter: () => boolean | void;
}

export interface RematchMenuOptions {
  list: () => ReadonlyArray<{ id: string; label: string }>;
  start: (id: string) => void;
}

export interface NotebookMenuOptions {
  owned: () => boolean;
  open: () => void;
}

export interface DebugWeaponRankOptions {
  /** 현재 무기 승급 단계 (0~5) */
  current: () => number;
  /** 무기 승급 단계를 즉시 바꾼다 (0~5) */
  set: (rank: number) => void;
}

export interface ChapterMenuOptions {
  /** 시작 카드를 본 장, 이야기 순서대로 (많아야 CHAPTER_SLOTS개를 보인다) */
  list: () => ReadonlyArray<{ n: number; label: string }>;
  play: (n: number) => void;
}

/** 「지난 장」·「보스 연습」 한 쪽에 놓을 단추 수 (2열 × 4행) */
const PAGE_SLOTS = 8;

export interface PracticeMenuOptions {
  bosses: ReadonlyArray<{ id: string; label: string }>;
  /** 지금 연습 중인 보스의 이름 */
  active: () => string | undefined;
  start: (id: string) => void;
  end: () => void;
}

const DEBUG_WEAPON_RANKS = [0, 1, 2, 3, 4, 5] as const;

function debugWeaponRankDescription(rank: number): string {
  if (rank >= 5) return `현재 ${rank}단 · 평소 백금 시안 → 공명 성광 보라+황금`;
  if (rank >= 3) return `현재 ${rank}단 · 평소 사파이어 파랑 → 공명 루비 진홍+황금`;
  if (rank >= 1) return `현재 ${rank}단 · 평소 에메랄드 초록 → 공명 태양 황금+주황`;
  return '현재 0단 · 평소·공명 모두 순백 궤적만';
}

interface OptionRow {
  key: keyof Settings;
  label: Phaser.GameObjects.Text;
  description: Phaser.GameObjects.Text;
  choices: Array<{ value: string; button: Phaser.GameObjects.Text }>;
}

type PauseView = 'closed' | 'main' | 'settings' | 'exit' | 'practice' | 'chapters' | 'rematch';

export class PauseMenu {
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly help: Phaser.GameObjects.Text;
  private readonly genre: Phaser.GameObjects.Text;
  private readonly resumeButton: Phaser.GameObjects.Text;
  private readonly characterButton: Phaser.GameObjects.Text;
  private readonly bagButton: Phaser.GameObjects.Text;
  private readonly settingsButton: Phaser.GameObjects.Text;
  private readonly exitButton: Phaser.GameObjects.Text;
  private readonly confirmExitButton: Phaser.GameObjects.Text;
  private readonly stressButton: Phaser.GameObjects.Text;
  private readonly backButton: Phaser.GameObjects.Text;
  private readonly resetButton: Phaser.GameObjects.Text;
  private readonly practiceButton: Phaser.GameObjects.Text;
  private readonly practiceEndButton: Phaser.GameObjects.Text;
  private readonly practiceNote: Phaser.GameObjects.Text;
  private readonly practiceChoices: Array<{ id: string; button: Phaser.GameObjects.Text }> = [];
  private readonly chaptersButton: Phaser.GameObjects.Text;
  private readonly notebookButton: Phaser.GameObjects.Text;
  private readonly rematchButton: Phaser.GameObjects.Text;
  private readonly guildButton: Phaser.GameObjects.Text;
  private readonly chapterNote: Phaser.GameObjects.Text;
  private readonly chapterChoices: Array<{ n: number; button: Phaser.GameObjects.Text }> = [];
  private readonly rematchNote: Phaser.GameObjects.Text;
  private readonly rematchChoices: Array<{ id: string; button: Phaser.GameObjects.Text }> = [];
  private readonly pagePrevButton: Phaser.GameObjects.Text;
  private readonly pageNextButton: Phaser.GameObjects.Text;
  private readonly pageLabel: Phaser.GameObjects.Text;
  private readonly preview: Phaser.GameObjects.Graphics;
  private readonly previewLabel: Phaser.GameObjects.Text;
  private readonly rows: OptionRow[] = [];
  private readonly weaponRankLabel: Phaser.GameObjects.Text;
  private readonly weaponRankDescription: Phaser.GameObjects.Text;
  private readonly weaponRankChoices: Array<{ rank: number; button: Phaser.GameObjects.Text }> = [];
  private settings: Settings;
  private view: PauseView = 'closed';
  private settingsOnly = false;
  private chapterPage = 0;
  private practicePage = 0;
  private rematchPage = 0;
  private width = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly options: PauseMenuOptions) {
    this.settings = { ...options.settings };
    this.shade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x080604, .67)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH).setInteractive();
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    this.title = menuText(scene, DEPTH + 2, '', 38, MENU_COLOR.ink, true).setOrigin(0, .5);
    this.help = menuText(scene, DEPTH + 2, '', 18, MENU_COLOR.muted).setOrigin(0, .5);
    this.genre = menuText(scene, DEPTH + 2, '장르 · 메트로배니아', 17, MENU_COLOR.muted).setOrigin(.5);

    const button = (label: string, tap: () => void, size?: number) => menuButton(scene, DEPTH + 2, label, tap, size);
    this.resumeButton = button('계속하기', () => this.close(), 25);
    this.characterButton = button('캐릭터 정보', () => this.openCharacter('status'));
    this.bagButton = button('가방', () => this.openCharacter('items'));
    this.settingsButton = button('조작 설정', () => this.show('settings'));
    this.exitButton = button('게임 종료', () => this.show('exit'), 17);
    this.confirmExitButton = button('게임 종료', options.onExit);
    this.stressButton = button(options.stressLabel?.() ?? '', () => options.onStress?.(), 17);
    this.backButton = button('완료', () => this.back());
    this.resetButton = button('기본값 복원', () => this.apply({ ...DEFAULT_SETTINGS }), 18);
    this.practiceButton = button('보스 연습 (디버그)', () => { this.practicePage = 0; this.show('practice'); }, 18);
    this.practiceEndButton = button('연습 끝내기', () => this.endPractice(), 17);
    this.practiceNote = menuText(scene, DEPTH + 2, '', 17, MENU_COLOR.muted).setOrigin(0, .5).setLineSpacing(6);
    for (const boss of options.practice?.bosses ?? []) {
      this.practiceChoices.push({ id: boss.id, button: button(boss.label, () => this.startPractice(boss.id), 18) });
    }
    this.chaptersButton = button('지난 장', () => { this.chapterPage = 0; this.show('chapters'); });
    this.notebookButton = button('마물 수첩', () => this.openNotebook());
    this.rematchButton = button('기억 대련', () => { this.rematchPage = 0; this.show('rematch'); });
    this.guildButton = button('길드 터', () => this.enterGuild());
    this.chapterNote = menuText(scene, DEPTH + 2, '', 17, MENU_COLOR.muted).setOrigin(0, .5).setLineSpacing(6);
    for (let i = 0; i < PAGE_SLOTS; i++) {
      const choice = { n: 0, button: button('', () => this.playChapter(choice.n), 19) };
      this.chapterChoices.push(choice);
    }
    this.rematchNote = menuText(scene, DEPTH + 2, '', 17, MENU_COLOR.muted).setOrigin(0, .5).setLineSpacing(6);
    for (let i = 0; i < PAGE_SLOTS; i++) {
      const choice = { id: '', button: button('', () => this.startRematch(choice.id), 16) };
      this.rematchChoices.push(choice);
    }
    this.pagePrevButton = button('◀ 이전', () => this.turnPage(-1), 17);
    this.pageNextButton = button('다음 ▶', () => this.turnPage(1), 17);
    this.pageLabel = menuText(scene, DEPTH + 2, '', 17, MENU_COLOR.gold, true).setOrigin(.5);
    this.preview = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 2);
    this.previewLabel = menuText(scene, DEPTH + 2, '', 17, MENU_COLOR.muted).setOrigin(0, .5).setLineSpacing(7);

    const rowDefs = [
      { key: 'buttonSize', label: '동작 버튼', description: '공격 · 회피 · 대화 버튼의 크기', values: SIZES, labels: SIZE_LABEL },
      { key: 'joystickSize', label: '이동 조이스틱', description: '왼손 이동 조작 영역의 크기', values: SIZES, labels: SIZE_LABEL },
      { key: 'justDodgeTiming', label: '저스트 회피', description: '저스트 회피가 인정되는 시간', values: TIMINGS, labels: TIMING_LABEL },
      { key: 'parryTiming', label: '정밀 패링', description: '정밀 패링이 인정되는 시간', values: TIMINGS, labels: TIMING_LABEL },
      { key: 'bgmVolume', label: '배경음', description: '지역 · 보스전 배경음 크기', values: AUDIO_LEVELS, labels: AUDIO_LABEL },
      { key: 'sfxVolume', label: '효과음', description: '전투 타격 · 패링 효과음 크기', values: AUDIO_LEVELS, labels: AUDIO_LABEL },
    ] as const;
    for (const { key, label, description, values, labels } of rowDefs) {
      this.rows.push({
        key,
        label: menuText(scene, DEPTH + 2, label, 22, MENU_COLOR.ink, true).setOrigin(0, .5),
        description: menuText(scene, DEPTH + 2, description, 17, MENU_COLOR.muted).setOrigin(0, .5),
        choices: values.map(value => ({ value, button: button((labels as Record<string, string>)[value], () => {
          if (this.view === 'settings' && this.settings[key] !== value) this.apply({ ...this.settings, [key]: value });
        }, 18) })),
      });
    }
    this.weaponRankLabel = menuText(scene, DEPTH + 2, '무기 승급 (디버그)', 20, MENU_COLOR.ink, true).setOrigin(0, .5);
    this.weaponRankDescription = menuText(scene, DEPTH + 2, '', 14, MENU_COLOR.muted).setOrigin(0, .5);
    for (const rank of DEBUG_WEAPON_RANKS) {
      this.weaponRankChoices.push({
        rank,
        button: button(`${rank}단`, () => {
          if (this.view !== 'settings' || !this.options.debugWeaponRank) return;
          this.options.debugWeaponRank.set(rank);
          this.place();
        }, 16),
      });
    }
    this.show('closed');
  }

  get isOpen(): boolean { return this.view !== 'closed'; }

  open(): void {
    if (this.isOpen) return;
    this.settingsOnly = false;
    this.show('main');
  }

  openSettings(): void {
    if (this.isOpen) return;
    this.settingsOnly = true;
    this.show('settings');
  }

  close(): void {
    if (!this.isOpen) return;
    this.show('closed');
    this.options.onResume();
  }

  back(): void {
    if (this.view === 'practice') this.show('settings');
    else if (this.view === 'chapters' || this.view === 'rematch') this.show('main');
    else if (this.view === 'exit' || (this.view === 'settings' && !this.settingsOnly)) this.show('main');
    else this.close();
  }

  layout(width: number): void {
    this.width = width;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);
    if (this.isOpen) this.place();
  }

  private openCharacter(tab: 'status' | 'items'): void {
    this.show('closed');
    if (!this.options.onCharacter(tab)) this.show('main');
  }

  private openNotebook(): void {
    this.show('closed');
    this.options.notebook?.open();
  }

  private enterGuild(): void {
    this.show('closed');
    if (this.options.guild?.enter() === false) this.options.onResume();
  }

  private startPractice(id: string): void {
    if (this.view !== 'practice') return;
    this.show('closed');
    this.options.practice?.start(id);
  }

  private playChapter(n: number): void {
    if (this.view !== 'chapters' || !n) return;
    this.show('closed');
    this.options.chapters?.play(n);
  }

  private startRematch(id: string): void {
    if (this.view !== 'rematch' || !id) return;
    this.show('closed');
    this.options.rematch?.start(id);
  }

  private endPractice(): void {
    if (!this.options.practice?.active()) return;
    this.show('closed');
    this.options.practice.end();
  }

  private apply(settings: Settings): void {
    this.settings = settings;
    this.options.onSettingsChange({ ...settings });
    this.place();
  }

  private turnPage(delta: number): void {
    if (this.view === 'chapters') {
      const total = this.options.chapters?.list().length ?? 0;
      const pages = Math.max(1, Math.ceil(total / PAGE_SLOTS));
      const next = Math.max(0, Math.min(pages - 1, this.chapterPage + delta));
      if (next !== this.chapterPage) { this.chapterPage = next; this.show('chapters'); }
    } else if (this.view === 'practice') {
      const pages = Math.max(1, Math.ceil(this.practiceChoices.length / PAGE_SLOTS));
      const next = Math.max(0, Math.min(pages - 1, this.practicePage + delta));
      if (next !== this.practicePage) { this.practicePage = next; this.show('practice'); }
    } else if (this.view === 'rematch') {
      const total = this.options.rematch?.list().length ?? 0;
      const pages = Math.max(1, Math.ceil(total / PAGE_SLOTS));
      const next = Math.max(0, Math.min(pages - 1, this.rematchPage + delta));
      if (next !== this.rematchPage) { this.rematchPage = next; this.show('rematch'); }
    }
  }

  private show(view: PauseView): void {
    this.view = view;
    const open = this.isOpen, main = view === 'main', settings = view === 'settings', exit = view === 'exit', practice = view === 'practice';
    const chapters = view === 'chapters', rematch = view === 'rematch';
    const allChapters = chapters ? this.options.chapters?.list() ?? [] : [];
    const chapterPages = Math.max(1, Math.ceil(allChapters.length / PAGE_SLOTS));
    this.chapterPage = Math.max(0, Math.min(chapterPages - 1, this.chapterPage));
    const list = chapters ? allChapters.slice(this.chapterPage * PAGE_SLOTS, (this.chapterPage + 1) * PAGE_SLOTS) : [];
    this.chapterChoices.forEach((choice, i) => {
      choice.n = list[i]?.n ?? 0;
      choice.button.setText(list[i]?.label ?? '').setVisible(i < list.length);
    });
    const allRematches = (main || rematch) ? this.options.rematch?.list() ?? [] : [];
    const rematchPages = Math.max(1, Math.ceil(allRematches.length / PAGE_SLOTS));
    this.rematchPage = Math.max(0, Math.min(rematchPages - 1, this.rematchPage));
    const rematchSlice = rematch ? allRematches.slice(this.rematchPage * PAGE_SLOTS, (this.rematchPage + 1) * PAGE_SLOTS) : [];
    this.rematchChoices.forEach((choice, i) => {
      choice.id = rematchSlice[i]?.id ?? '';
      choice.button.setText(rematchSlice[i]?.label ?? '').setVisible(i < rematchSlice.length);
    });
    const practicePages = Math.max(1, Math.ceil(this.practiceChoices.length / PAGE_SLOTS));
    this.practicePage = Math.max(0, Math.min(practicePages - 1, this.practicePage));
    const pStart = this.practicePage * PAGE_SLOTS, pEnd = pStart + PAGE_SLOTS;
    const inMiniGame = !!this.options.miniGameOpen?.();
    this.chapterNote.setVisible(chapters);
    this.rematchNote.setVisible(rematch);
    this.chaptersButton.setVisible(main && !inMiniGame && !!this.options.chapters);
    this.notebookButton.setVisible(main && !!this.options.notebook?.owned());
    this.rematchButton.setVisible(main && !inMiniGame && allRematches.length > 0);
    this.guildButton.setVisible(main && !inMiniGame && !!this.options.guild?.open());
    const practicing = !!this.options.practice?.active();
    this.shade.setVisible(open);
    this.panel.setVisible(open);
    this.title.setVisible(open);
    this.help.setVisible(settings);
    this.genre.setVisible(settings);
    for (const object of [this.resumeButton, this.characterButton, this.bagButton, this.settingsButton]) object.setVisible(main);
    this.stressButton.setVisible(main && !!this.options.stressLabel && !!this.options.onStress);
    this.exitButton.setVisible(main && this.options.canExit);
    this.backButton.setVisible(settings || exit || practice || chapters || rematch);
    this.practiceButton.setVisible(settings && !inMiniGame && !!this.options.practice);
    this.practiceEndButton.setVisible((main || practice || rematch) && practicing);
    this.practiceNote.setVisible(practice);
    this.practiceChoices.forEach((choice, i) => choice.button.setVisible(practice && i >= pStart && i < pEnd));
    const showPager = (chapters && chapterPages > 1) || (practice && practicePages > 1) || (rematch && rematchPages > 1);
    this.pagePrevButton.setVisible(showPager);
    this.pageNextButton.setVisible(showPager);
    this.pageLabel.setVisible(showPager);
    this.confirmExitButton.setVisible(exit);
    for (const object of [this.resetButton, this.preview, this.previewLabel]) object.setVisible(settings);
    for (const row of this.rows) {
      for (const object of [row.label, row.description, ...row.choices.map(c => c.button)]) object.setVisible(settings);
    }
    const showWeaponDebug = settings && !!this.options.debugWeaponRank;
    this.weaponRankLabel.setVisible(showWeaponDebug);
    this.weaponRankDescription.setVisible(showWeaponDebug);
    for (const choice of this.weaponRankChoices) choice.button.setVisible(showWeaponDebug);
    if (open) this.place();
  }

  private place(): void {
    const width = this.width || this.scene.scale.gameSize.width;
    const cx = width / 2, settings = this.view === 'settings', exit = this.view === 'exit', practice = this.view === 'practice';
    const chapters = this.view === 'chapters', rematch = this.view === 'rematch';
    const hasStress = !!(this.options.stressLabel && this.options.onStress);
    const hasPracticeEnd = !!this.options.practice?.active();
    const hasFooter = hasStress || this.options.canExit || hasPracticeEnd;
    const hasWeaponDebug = !!this.options.debugWeaponRank;
    const hasRematchBtn = this.rematchButton.visible;
    const hasGuildBtn = this.guildButton.visible;
    const mainWidth = hasGuildBtn ? 960 : this.options.notebook?.owned() || hasRematchBtn ? 840 : 702;
    const w = Math.min(width - 48, settings || practice || chapters || rematch ? 868 : exit ? 530 : mainWidth);
    const h = settings ? (hasWeaponDebug ? 672 : 648) : practice || chapters || rematch ? 610 : exit ? 203 : hasFooter ? 344 : 272;
    const x = cx - w / 2, y = (VIEW_HEIGHT - h) / 2, right = x + w;
    const g = this.panel;
    drawMenuFrame(g, x, y, w, h);
    this.title.setPosition(x + 30, y + (settings ? 42 : 46)).setText(
      settings ? '조작 · 소리 설정'
        : practice ? '보스 연습 (디버그)'
          : rematch ? '기억 속의 대련'
            : chapters ? '지난 장'
              : exit ? '게임을 종료할까요?' : '일시정지',
    );
    g.lineStyle(1, 0x574737).lineBetween(x + 30, y + (settings ? 72 : 78), right - 30, y + (settings ? 72 : 78));

    if (exit) {
      this.backButton.setText('취소');
      placeMenuButton(g, this.backButton, x + 122, y + 145, 160, 56);
      placeMenuButton(g, this.confirmExitButton, right - 122, y + 145, 160, 56, 'danger');
      return;
    }
    if (practice) {
      this.placePractice(g, x, y, w, right);
      return;
    }
    if (rematch) {
      this.placeRematch(g, x, y, w, right);
      return;
    }
    if (chapters) {
      this.placeChapters(g, x, y, w, right);
      return;
    }
    if (!settings) {
      placeMenuButton(g, this.resumeButton, cx, y + 136, w - 60, 62, 'primary');
      const row = [
        this.characterButton, this.bagButton,
        ...(this.options.notebook?.owned() ? [this.notebookButton] : []),
        ...(hasRematchBtn ? [this.rematchButton] : []),
        ...(hasGuildBtn ? [this.guildButton] : []),
        ...(this.options.chapters ? [this.chaptersButton] : []),
        this.settingsButton,
      ];
      const buttonWidth = (w - 60 - 12 * (row.length - 1)) / row.length;
      const fontSize = row.length >= 6 ? '17px' : '21px';
      row.forEach((button, index) => {
        button.setFontSize(fontSize);
        placeMenuButton(g, button, x + 30 + buttonWidth / 2 + index * (buttonWidth + 12), y + 215, buttonWidth, 62);
      });
      if (hasFooter) {
        g.lineStyle(1, 0x493b2f).lineBetween(x + 30, y + 264, right - 30, y + 264);
        if (hasStress) {
          this.stressButton.setText(this.options.stressLabel!());
          placeMenuButton(g, this.stressButton, x + 137, y + 302, 214, 44);
        }
        if (this.options.canExit) placeMenuButton(g, this.exitButton, right - 95, y + 302, 130, 44, 'danger');
        if (hasPracticeEnd) {
          const left = hasStress ? x + 254 : x + 30, end = this.options.canExit ? right - 170 : right - 30;
          placeMenuButton(g, this.practiceEndButton, (left + end) / 2, y + 302, Math.min(240, end - left - 12), 44, 'danger');
        }
      }
      return;
    }

    this.help.setText('변경 즉시 저장').setOrigin(1, .5).setPosition(right - 30, y + 42);
    const rowStart = hasWeaponDebug ? y + 102 : y + 108;
    const rowStep = hasWeaponDebug ? 54 : 61;
    const cardH = hasWeaponDebug ? 48 : 54;
    const btnH = hasWeaponDebug ? 34 : 38;
    this.rows.forEach((row, index) => {
      const cy = rowStart + index * rowStep;
      drawMenuCard(g, x + 24, cy - cardH / 2, w - 48, cardH);
      row.label.setFontSize(hasWeaponDebug ? '18px' : '19px').setPosition(x + 42, cy - 9);
      row.description.setFontSize(hasWeaponDebug ? '13px' : '14px').setPosition(x + 42, cy + 11);
      const isAudio = row.key === 'bgmVolume' || row.key === 'sfxVolume';
      const isTiming = row.key === 'justDodgeTiming' || row.key === 'parryTiming';
      const labels = (isAudio ? AUDIO_LABEL : isTiming ? TIMING_LABEL : SIZE_LABEL) as Record<string, string>;
      const count = row.choices.length;
      const btnW = isAudio ? 84 : 106;
      const step = isAudio ? 92 : 115;
      const anchor = isAudio ? right - 74 : right - 91;
      row.choices.forEach((choice, order) => {
        const selected = this.settings[row.key] === choice.value;
        const label = labels[choice.value];
        choice.button.setFontSize(isAudio ? '15px' : '17px').setText(selected ? `✓ ${label}` : label);
        placeMenuButton(g, choice.button, anchor - (count - 1 - order) * step, cy, btnW, btnH, selected ? 'selected' : 'quiet');
      });
    });
    if (hasWeaponDebug) {
      const currentRank = this.options.debugWeaponRank!.current();
      const wy = y + 432;
      drawMenuCard(g, x + 24, wy - 25, w - 48, 50);
      this.weaponRankLabel.setFontSize('18px').setPosition(x + 42, wy - 9);
      this.weaponRankDescription.setFontSize('13px').setPosition(x + 42, wy + 11).setText(debugWeaponRankDescription(currentRank));
      const count = this.weaponRankChoices.length;
      const btnW = 64, step = 70, anchor = right - 64;
      this.weaponRankChoices.forEach((choice, order) => {
        const selected = currentRank === choice.rank;
        choice.button.setFontSize('15px').setText(selected ? `✓ ${choice.rank}단` : `${choice.rank}단`);
        placeMenuButton(g, choice.button, anchor - (count - 1 - order) * step, wy, btnW, 34, selected ? 'selected' : 'quiet');
      });
    }
    const previewY = hasWeaponDebug ? y + 506 : y + 498;
    drawMenuCard(g, x + 24, previewY - 31, w - 48, 62);
    const a = sizeScale(this.settings.buttonSize), j = sizeScale(this.settings.joystickSize);
    this.preview.clear().lineStyle(2, 0xdab87a).strokeCircle(x + 68, previewY, 17 * a)
      .lineStyle(2, 0xaeb2a0).strokeCircle(x + 134, previewY, 22 * j)
      .fillStyle(0xaeb2a0, .75).fillCircle(x + 134, previewY, 7 * j);
    const timing = this.settings.justDodgeTiming;
    const parry = this.settings.parryTiming;
    this.previewLabel.setFontSize('16px').setPosition(x + 182, previewY).setText(
      `동작 ${Math.round(a * 100)}% · 이동 ${Math.round(j * 100)}% · 회피 ${justDodgeWindowMs(timing)}ms · 패링 ${perfectParryWindowMs(parry)}ms\n배경음 ${AUDIO_LABEL[this.settings.bgmVolume]} · 효과음 ${AUDIO_LABEL[this.settings.sfxVolume]}`);
    this.backButton.setOrigin(.5).setText('완료');
    const footerY = hasWeaponDebug ? y + 610 : y + 588;
    if (this.options.practice) {
      this.genre.setPosition(cx, y + 42);
      placeMenuButton(g, this.practiceButton, cx, footerY, 214, 50, 'quiet');
    } else {
      this.genre.setPosition(cx, footerY);
    }
    placeMenuButton(g, this.resetButton, x + 114, footerY, 176, 50);
    placeMenuButton(g, this.backButton, right - 123, footerY, 196, 50, 'primary');
  }

  /** 지난 장 목록: 시작 카드를 본 장을 쪽당 8개(2열 × 4행)로 놓는다. 누르면 그 장의 카드를 다시 튼다. */
  private placeChapters(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, right: number): void {
    const shown = this.chapterChoices.filter(choice => choice.button.visible);
    const total = this.options.chapters?.list().length ?? 0;
    const pages = Math.max(1, Math.ceil(total / PAGE_SLOTS));
    this.chapterNote.setPosition(x + 36, y + 124).setText(shown.length
      ? '장을 고르면 그 장의 시작 카드와, 마친 장이면 정리 화면을 다시 본다.'
      : '아직 다시 볼 장이 없다.');
    const columns = 2, gap = 14, cardW = (w - 48 - gap) / columns;
    shown.forEach((choice, index) => {
      const column = index % columns, row = Math.floor(index / columns);
      placeMenuButton(g, choice.button, x + 24 + cardW / 2 + column * (cardW + gap), y + 210 + row * 76, cardW, 60, 'quiet');
    });
    if (pages > 1) this.placePager(g, x + w / 2, y + 552, this.chapterPage, pages);
    this.backButton.setOrigin(.5).setText('돌아가기');
    placeMenuButton(g, this.backButton, right - 123, y + 552, 196, 54, 'primary');
  }

  /** 보스 연습 목록: 쪽당 8개(2열 × 4행), 지금 연습 중이면 「연습 끝내기」 */
  private placePractice(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, right: number): void {
    const active = this.options.practice?.active();
    const pages = Math.max(1, Math.ceil(this.practiceChoices.length / PAGE_SLOTS));
    const shown = this.practiceChoices.filter(choice => choice.button.visible);
    this.help.setVisible(false);
    this.practiceNote.setPosition(x + 36, y + 124).setText(active
      ? `연습 중: ${active}\n다른 보스를 고르면 처음 저장 그대로 그 보스와 다시 싸운다.`
      : '고른 보스 앞으로 바로 옮겨 싸운다. 지금 저장은 맡겨 두고,\n「연습 끝내기」를 누르거나 처음 화면에서 다시 시작하면 그대로 되돌린다.');
    const columns = 2, gap = 14, cardW = (w - 48 - gap) / columns;
    shown.forEach((choice, index) => {
      const column = index % columns, row = Math.floor(index / columns);
      const bx = x + 24 + cardW / 2 + column * (cardW + gap), by = y + 210 + row * 76;
      placeMenuButton(g, choice.button, bx, by, cardW, 60, 'quiet');
    });
    if (active) placeMenuButton(g, this.practiceEndButton, x + 122, y + 552, 196, 54, 'danger');
    if (pages > 1) this.placePager(g, x + w / 2, y + 552, this.practicePage, pages);
    this.backButton.setOrigin(.5).setText('돌아가기');
    placeMenuButton(g, this.backButton, right - 123, y + 552, 196, 54, 'primary');
  }

  /** 기억 속의 대련 목록: 이미 쓰러뜨린 보스를 쪽당 8개(2열 × 4행)로 보여 준다. */
  private placeRematch(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, right: number): void {
    const shown = this.rematchChoices.filter(choice => choice.button.visible);
    const total = this.options.rematch?.list().length ?? 0;
    const pages = Math.max(1, Math.ceil(total / PAGE_SLOTS));
    const active = this.options.practice?.active();
    this.rematchNote.setPosition(x + 36, y + 124).setText(
      '쓰러뜨린 보스를 다시 떠올려 기록(클리어 타임 · S랭크 · 무피격)에 도전한다.\n져도 잃는 것이 없으며, 최초 달성마다 상금이 본편 저장에 기록된다.',
    );
    const columns = 2, gap = 14, cardW = (w - 48 - gap) / columns;
    shown.forEach((choice, index) => {
      const column = index % columns, row = Math.floor(index / columns);
      placeMenuButton(g, choice.button, x + 24 + cardW / 2 + column * (cardW + gap), y + 210 + row * 76, cardW, 60, 'quiet');
    });
    if (active) placeMenuButton(g, this.practiceEndButton, x + 122, y + 552, 196, 54, 'danger');
    if (pages > 1) this.placePager(g, x + w / 2, y + 552, this.rematchPage, pages);
    this.backButton.setOrigin(.5).setText('돌아가기');
    placeMenuButton(g, this.backButton, right - 123, y + 552, 196, 54, 'primary');
  }

  private placePager(g: Phaser.GameObjects.Graphics, cx: number, cy: number, page: number, pages: number): void {
    const hasPrev = page > 0, hasNext = page < pages - 1;
    placeMenuButton(g, this.pagePrevButton, cx - 92, cy, 92, 46, hasPrev ? 'quiet' : 'disabled');
    this.pageLabel.setText(`${page + 1} / ${pages}`).setPosition(cx, cy);
    placeMenuButton(g, this.pageNextButton, cx + 92, cy, 92, 46, hasNext ? 'quiet' : 'disabled');
  }
}
