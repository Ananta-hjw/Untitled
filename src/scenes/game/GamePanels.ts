// 게임을 멈추고 열리는 창들: 일시정지 메뉴, 월드맵, 퀘스트 창, 마물 수첩, 캐릭터 창, 가방·상점, 고르기 창, 쓰러짐 창.
// 처음 열 때 만든다(LazyPanel): 맵에 들어갈 때마다 모두 만들면 글자 수백 개를 그리느라 화면이 멈칫한다.
// 장면의 create()에서 새로 만들고, 만든 창은 재시작 때 장면과 함께 사라진다. 어느 창이 입력을 받는지는 장면의 OverlayStack이 정한다.
import type Phaser from 'phaser';
import { CharacterPanel, type CharacterActions } from '../../ui/CharacterPanel';
import { DeathPanel } from '../../ui/DeathPanel';
import { ItemPanel, type PanelAction } from '../../ui/ItemPanel';
import { NotebookPanel } from '../../ui/NotebookPanel';
import { PauseMenu, type PauseMenuOptions } from '../../ui/PauseMenu';
import { QuestJournal } from '../../ui/QuestJournal';
import { StoryChoice } from '../../ui/StoryChoice';
import { WorldMap } from '../../ui/WorldMap';
import { GuildPanel, type GuildPanelActions } from '../../ui/GuildPanel';
import type { GameMap } from '../../world/maps';
import { LazyPanel } from './LazyPanel';

export interface GamePanelsHost {
  readonly scene: Phaser.Scene;
  readonly map: GameMap;
  /** 일시정지 메뉴의 내용. 메뉴를 만들 때 한 번 묻는다. */
  pauseOptions(): PauseMenuOptions;
  readonly characterActions: CharacterActions;
  readonly guildActions: GuildPanelActions;
  itemAction(action: PanelAction): void;
  /** 창이 닫혀 게임으로 돌아간다. */
  resume(): void;
}

export class GamePanels {
  readonly pause: LazyPanel<PauseMenu>;
  readonly worldMap: LazyPanel<WorldMap>;
  readonly journal: LazyPanel<QuestJournal>;
  readonly notebook: LazyPanel<NotebookPanel>;
  readonly character: LazyPanel<CharacterPanel>;
  readonly items: LazyPanel<ItemPanel>;
  readonly choice: LazyPanel<StoryChoice>;
  readonly death: LazyPanel<DeathPanel>;
  readonly guild: LazyPanel<GuildPanel>;

  constructor(host: GamePanelsHost) {
    const { scene } = host;
    const resume = () => host.resume();
    this.pause = new LazyPanel(() => new PauseMenu(scene, host.pauseOptions()));
    this.worldMap = new LazyPanel(() => new WorldMap(scene, host.map, resume));
    this.journal = new LazyPanel(() => new QuestJournal(scene, resume));
    this.notebook = new LazyPanel(() => new NotebookPanel(scene, resume));
    this.character = new LazyPanel(() => new CharacterPanel(scene, host.characterActions));
    this.items = new LazyPanel(() => new ItemPanel(scene, action => host.itemAction(action), resume));
    this.choice = new LazyPanel(() => new StoryChoice(scene, resume));
    this.death = new LazyPanel(() => new DeathPanel(scene));
    this.guild = new LazyPanel(() => new GuildPanel(scene, host.guildActions, resume));
  }

  layout(width: number): void {
    for (const panel of [this.pause, this.worldMap, this.journal, this.notebook, this.character, this.items, this.choice, this.death, this.guild]) panel.layout(width);
  }
}
