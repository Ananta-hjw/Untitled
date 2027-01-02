// 장면의 화면 틀 (12단계 ③, docs/refactor-plan.md): 조이스틱, 전투·물약·기술 버튼과 그 키, HUD,
// 일시정지 버튼과 설정, 미니맵·퀘스트 표시, 정보 버튼, 출구 안내를 만들고 자리를 잡는다(창들은 GamePanels.ts).
// 누를 때 무슨 일이 일어나는지(대화 넘기기, 창 열기, 일시정지 …)는 장면의 일이라 좁은 GameUiHost로 빌린다.
// 장면의 init()에서 새로 만든다. 만든 것들은 재시작 때 장면과 함께 사라진다.
import Phaser from 'phaser';
import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { VIEW_HEIGHT } from '../../config';
import type { SaveStorage } from '../../entities/saveData';
import { ActionButton } from '../../ui/ActionButton';
import { actionIcon, createActionIcons } from '../../ui/actionIcons';
import { BUTTON_RADIUS, JOYSTICK_REST, SKILL_SLOT_COUNT, combatButtonLayout, joystickRestPosition, joystickZone } from '../../ui/buttonLayout';
import { ExitHint } from '../../ui/ExitHint';
import { Hud } from '../../ui/Hud';
import { ITEM_ICON_TEXTURE } from '../../ui/itemIcons';
import { Minimap } from '../../ui/Minimap';
import type { PauseMenuOptions } from '../../ui/PauseMenu';
import { QuestTracker } from '../../ui/QuestTracker';
import { loadSettings, saveSettings, sizeScale, type Settings } from '../../ui/settingsData';
import { VirtualJoystick } from '../../ui/VirtualJoystick';
import type { Interactable } from '../../world/interactables';
import type { GameMap } from '../../world/maps';
import { nextStressCount } from '../../world/npcs';

type Key = Phaser.Input.Keyboard.Key;
type MoveKeys = Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Key>;

export interface GameUiHost {
  readonly scene: Phaser.Scene;
  readonly storage: SaveStorage | undefined;
  readonly map: GameMap;
  /** 성능 테스트로 더한 사람 수 (재시작해도 남는다) */
  readonly stressCount: number;
  /** 공명 버튼은 ResonanceSystem이 만든다. 크기와 자리만 여기서 맞춘다. */
  readonly resonanceButton: ActionButton | undefined;
  /** 전투 버튼이 이 누름을 받지 않을지 (대화·메뉴·창, 또는 대화를 넘긴 그 누름) */
  ignoreCombatPress(pointer: Phaser.Input.Pointer): boolean;
  /** 조이스틱을 잡아도 되는지 (메뉴·창·대화·오프닝 중에는 아니다) */
  canGrabJoystick(): boolean;
  unlockAudio(): void;
  /** 대화창은 화면 어디를 눌러도 넘어간다. */
  dialoguePointer(pointer?: Phaser.Input.Pointer): void;
  attackKeyDown(): void;
  blockKeyDown(key: Key, event?: KeyboardEvent): void;
  /** 맵 이름 아래 들어올 때의 안내 */
  hudHint(): string;
  drawHud(): void;
  /** 설정을 적용한 뒤: 저스트 회피 시간과 음량, 자리 다시 잡기 */
  settingsApplied(settings: Settings): void;
  resume(): void;
  backButton(): void;
  openQuestJournal(): void;
  openWorldMap(): void;
  /** 출구 안내의 문을 눌렀을 때 */
  tapDoor(door: Interactable): void;
  /** 일시정지 메뉴 가운데 장면이 정하는 것 (캐릭터 창, 보스 연습, 기억 대련, 지난 장, 마물 수첩 …) */
  readonly pauseMenu: Pick<PauseMenuOptions, 'onCharacter' | 'practice' | 'debugWeaponRank' | 'chapters' | 'notebook' | 'rematch' | 'guild' | 'miniGameOpen'>;
}

/** 이 키들의 새 누름을 하나도 남기지 않고 비운다. 하나라도 눌렸으면 true */
function drainKeys(keys: readonly Phaser.Input.Keyboard.Key[]): boolean {
  let hit = false;
  for (const key of keys) if (Phaser.Input.Keyboard.JustDown(key)) hit = true;
  return hit;
}

export class GameUi {
  joystick!: VirtualJoystick;
  attackButton!: ActionButton;
  dodgeButton!: ActionButton;
  blockButton?: ActionButton;
  flashButton?: ActionButton;
  potionButton?: ActionButton;
  skillButtons: ActionButton[] = [];
  pauseButton!: ActionButton;
  characterButton?: ActionButton;
  hud!: Hud;
  settings!: Settings;
  minimap?: Minimap;
  questTracker?: QuestTracker;
  exitHint?: ExitHint;
  attackKeys: Key[] = [];
  blockKeys: Key[] = [];
  flashKeys: Key[] = [];
  talkKeys: Key[] = [];
  dodgeKeys: Key[] = [];
  pauseKeys: Key[] = [];
  questKeys: Key[] = [];
  potionKeys: Key[] = [];
  skillKeys: Key[] = [];
  characterKeys: Key[] = [];
  mapKeys: Key[] = [];
  keys?: MoveKeys;
  private dodgeKeyPressed = false;
  private flashKeyPressed = false;
  private potionKeyPressed = false;
  private skillKeyPressed: boolean[] = Array(SKILL_SLOT_COUNT).fill(false);
  private backButtonListener?: Promise<PluginListenerHandle>;
  private readonly host: GameUiHost;

  constructor(host: GameUiHost) {
    this.host = host;
  }

  /**
   * 조이스틱, 공격·회피·막기 버튼, 키, HUD. 버튼과 대화 넘기기는 같은 누름 이벤트를 듣는다:
   * 공격 버튼 뒤, 회피 버튼 앞에서 대화 넘기기를 듣게 하는 순서를 지금처럼 지킨다.
   */
  buildControls(): void {
    const { host } = this;
    const scene = host.scene;
    const ignore = (pointer: Phaser.Input.Pointer) => host.ignoreCombatPress(pointer);
    // 포인터 수는 main.ts의 activePointers로 설정한다. 재시작 때 추가하지 않는다.
    this.joystick = new VirtualJoystick(scene, {
      x: JOYSTICK_REST.x, y: VIEW_HEIGHT - JOYSTICK_REST.y,
      // 메뉴·창·대화·오프닝 중에는 그 아래 버튼을 누르는 것이므로 조이스틱을 잡지 않는다.
      canGrab: () => host.canGrabJoystick(),
    });

    createActionIcons(scene);
    this.attackButton = new ActionButton(scene, { x: 0, y: VIEW_HEIGHT - 170, label: '공격', fontSize: 22, icon: actionIcon('attack'), ignore });
    // 대화창은 화면 어디를 눌러도 넘어간다. 첫 입력(터치·클릭·키보드) 시 전투 음원도 즉시 미리 디코딩한다.
    const unlockAudio = () => host.unlockAudio();
    const dialoguePointer = (pointer?: Phaser.Input.Pointer) => host.dialoguePointer(pointer);
    host.unlockAudio();
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, unlockAudio);
    scene.input.keyboard?.on('keydown', unlockAudio);
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, dialoguePointer);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.input.off(Phaser.Input.Events.POINTER_DOWN, unlockAudio);
      scene.input.keyboard?.off('keydown', unlockAudio);
      scene.input.off(Phaser.Input.Events.POINTER_DOWN, dialoguePointer);
    });
    this.dodgeButton = new ActionButton(scene, {
      x: 0,
      y: VIEW_HEIGHT - 95,
      radius: BUTTON_RADIUS.dodge,
      label: '회피',
      icon: actionIcon('dodge'),
      cooldown: true,
      ignore,
      color: 0x2f4a86,
      fontSize: 24,
    });
    this.blockButton = new ActionButton(scene, { x: 0, y: 0, radius: BUTTON_RADIUS.block, label: '막기', icon: actionIcon('block'), color: 0x5a6b7a, fontSize: 22, cooldown: true, ignore });
    this.flashButton = new ActionButton(scene, { x: 0, y: 0, radius: BUTTON_RADIUS.flash, label: '일섬', icon: actionIcon('flash'), color: 0x5c3a1e, fontSize: 20, ignore });
    this.flashButton.setEnabled(false);
    const keyboard = scene.input.keyboard;
    this.blockKeys = keyboard ? [keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.L)] : [];
    this.flashKeys = keyboard ? [
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.U),
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R),
    ] : [];
    const flashDown = () => { this.flashKeyPressed = true; };
    for (const key of this.flashKeys) key.on('down', flashDown);
    const blockDown = (key: Key, event?: KeyboardEvent) => host.blockKeyDown(key, event);
    for (const key of this.blockKeys) key.on('down', blockDown);
    const blockKeys = this.blockKeys;
    const flashKeys = this.flashKeys;
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const key of blockKeys) key.off('down', blockDown);
      for (const key of flashKeys) key.off('down', flashDown);
    });

    if (keyboard) {
      this.attackKeys = [
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.J),
      ];
      const attackDown = () => host.attackKeyDown();
      for (const key of this.attackKeys) key.on('down', attackDown);
      const attackKeys = this.attackKeys;
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        for (const key of attackKeys) key.off('down', attackDown);
      });
      this.talkKeys = [
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E),
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER),
      ];
      this.dodgeKeys = [
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.K),
      ];
      const dodgeDown = () => { this.dodgeKeyPressed = true; };
      for (const key of this.dodgeKeys) key.on('down', dodgeDown);
      const dodgeKeys = this.dodgeKeys;
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        for (const key of dodgeKeys) key.off('down', dodgeDown);
      });
      this.keys = keyboard.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.UP,
        down: Phaser.Input.Keyboard.KeyCodes.DOWN,
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        w: Phaser.Input.Keyboard.KeyCodes.W,
        a: Phaser.Input.Keyboard.KeyCodes.A,
        s: Phaser.Input.Keyboard.KeyCodes.S,
        d: Phaser.Input.Keyboard.KeyCodes.D,
      }) as MoveKeys;
    }

    this.hud = new Hud(scene, host.hudHint());
    host.drawHud();
  }

  /** 일시정지 버튼과 설정(읽어서 적용한다), Esc, 안드로이드 뒤로가기, 미니맵·퀘스트 표시 */
  buildPause(): void {
    const { host } = this;
    const scene = host.scene;
    this.settings = loadSettings(host.storage);
    this.pauseButton = new ActionButton(scene, { x: 0, y: 0, radius: 30, label: 'II', color: 0x2a2018, fontSize: 22 });
    const keyboard = scene.input.keyboard;
    this.pauseKeys = keyboard ? [keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC)] : [];
    // 안드로이드 뒤로가기: 바로 앱을 끄지 않고 일시정지 메뉴를 연다 (웹에서는 아무 일도 없다).
    try {
      this.backButtonListener = App.addListener('backButton', () => host.backButton());
      this.backButtonListener.catch(() => undefined);
    } catch {
      this.backButtonListener = undefined;
    }
    this.applySettings(this.settings);
    this.minimap = new Minimap(scene, host.map);
    this.questTracker = new QuestTracker(scene, () => host.openQuestJournal());
    this.questKeys = keyboard ? [keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.O)] : [];
  }

  /** 일시정지 메뉴의 내용 (GamePanels가 메뉴를 처음 열 때 묻는다) */
  pauseOptions(): PauseMenuOptions {
    const { host } = this;
    const { scene } = host;
    return {
      settings: this.settings,
      onResume: () => host.resume(),
      onSettingsChange: (settings) => {
        this.applySettings(settings);
        saveSettings(host.storage, settings);
      },
      canExit: Capacitor.isNativePlatform(),
      // 게임 종료: 앱 화면만 닫으면(finish) 같은 프로세스에 이전 게임(그림·WebGL·게임 루프)이 남아,
      // 다시 켰을 때 두 게임 몫의 메모리로 버벅인다. 먼저 Phaser 게임을 완전히 정리하고 앱을 닫는다.
      onExit: () => window.setTimeout(() => {
        scene.game.destroy(true);
        void App.exitApp();
      }, 0),
      stressLabel: import.meta.env.DEV ? () => `성능 테스트: ${host.stressCount ? `${host.stressCount}명` : '끔'}` : undefined,
      // 마을에서 사람 수를 바꿔 다시 시작한다. 끔 → 50 → 100 → 200 → 끔 (DEV 전용).
      onStress: import.meta.env.DEV ? () => scene.scene.restart({ map: 'village', stress: nextStressCount(host.stressCount) }) : undefined,
      ...host.pauseMenu,
    };
  }

  /** 회복 물약 병 버튼(키 Q)과 기술 칸(키 1–4). 물약 그림은 registerItemIcons 뒤에 쓴다. */
  buildQuickBar(): void {
    const { host } = this;
    const scene = host.scene;
    const ignore = (pointer: Phaser.Input.Pointer) => host.ignoreCombatPress(pointer);
    const scale = sizeScale(this.settings.buttonSize);
    const keyboard = scene.input.keyboard;
    // 회복 물약 병 버튼 (키 Q): 등록 없이 늘 물약 병이다. 글자는 남은 횟수.
    this.potionButton = new ActionButton(scene, { x: 0, y: 0, radius: BUTTON_RADIUS.item, label: '', color: 0x3e2221, fontSize: 18, icon: { texture: ITEM_ICON_TEXTURE, frame: 'potion' }, cooldown: true, ignore });
    this.potionButton.setSizeScale(scale);
    this.potionKeys = keyboard ? [keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q)] : [];
    const potionDown = () => { this.potionKeyPressed = true; };
    for (const key of this.potionKeys) key.on('down', potionDown);
    this.skillButtons = Array.from({ length: SKILL_SLOT_COUNT }, () =>
      new ActionButton(scene, {
        x: 0, y: 0, radius: BUTTON_RADIUS.skill, label: '', icon: actionIcon('shatter'), color: 0x3b2d22, fontSize: 13, cooldown: true, ignore,
      }));
    for (const button of this.skillButtons) button.setSizeScale(scale);
    const digits = [Phaser.Input.Keyboard.KeyCodes.ONE, Phaser.Input.Keyboard.KeyCodes.TWO, Phaser.Input.Keyboard.KeyCodes.THREE,
      Phaser.Input.Keyboard.KeyCodes.FOUR];
    this.skillKeys = keyboard ? digits.slice(0, SKILL_SLOT_COUNT).map(code => keyboard.addKey(code)) : [];
    const skillHandlers = this.skillKeys.map((key, idx) => {
      const fn = () => { this.skillKeyPressed[idx] = true; };
      key.on('down', fn);
      return { key, fn };
    });
    const potionKeys = this.potionKeys;
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const key of potionKeys) key.off('down', potionDown);
      for (const { key, fn } of skillHandlers) key.off('down', fn);
    });
  }

  /**
   * 히트스톱 중에도 놓치지 않은 키보드 입력 걸쇠를 꺼내고 비운다.
   * 같은 누름이 Phaser의 JustDown에도 남아 있으므로 함께 비운다. 그러지 않으면 다음 프레임에 한 번 더 눌린 것으로 센다.
   */
  consumeDodgeKey(): boolean {
    const hit = drainKeys(this.dodgeKeys) || this.dodgeKeyPressed;
    this.dodgeKeyPressed = false;
    return hit;
  }

  consumeFlashKey(): boolean {
    const hit = drainKeys(this.flashKeys) || this.flashKeyPressed;
    this.flashKeyPressed = false;
    return hit;
  }

  consumePotionKey(): boolean {
    const hit = drainKeys(this.potionKeys) || this.potionKeyPressed;
    this.potionKeyPressed = false;
    return hit;
  }

  consumeSkillKey(index: number): boolean {
    const key = this.skillKeys[index];
    const hit = drainKeys(key ? [key] : []) || !!this.skillKeyPressed[index];
    this.skillKeyPressed[index] = false;
    return hit;
  }

  clearSkillKeys(): void {
    for (let i = 0; i < this.skillKeyPressed.length; i++) this.skillKeyPressed[i] = false;
    for (const key of this.skillKeys) Phaser.Input.Keyboard.JustDown(key);
  }

  clearQuickKeys(): void {
    this.potionKeyPressed = false;
    for (const key of this.potionKeys) Phaser.Input.Keyboard.JustDown(key);
  }

  clearDodgeKey(): void {
    this.dodgeKeyPressed = false;
    for (const key of this.dodgeKeys) Phaser.Input.Keyboard.JustDown(key);
  }

  clearFlashKey(): void {
    this.flashKeyPressed = false;
    for (const key of this.flashKeys) Phaser.Input.Keyboard.JustDown(key);
  }

  /** 정보 버튼(키 C·I), 월드맵을 여는 미니맵과 키 M, 출구 안내 */
  buildMapControls(): void {
    const { host } = this;
    const scene = host.scene;
    const keyboard = scene.input.keyboard;
    // 캐릭터 창 버튼(일시정지 버튼 아래). I: 아이템, C: 상태
    this.characterButton = new ActionButton(scene, { x: 0, y: 0, radius: 30, label: '정보', color: 0x2a2018, fontSize: 17 });
    this.characterKeys = keyboard
      ? [keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C), keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.I)] : [];
    this.exitHint = new ExitHint(scene, host.map, (door) => host.tapDoor(door));
    this.minimap?.onTap(() => host.openWorldMap());
    this.mapKeys = keyboard ? [keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M)] : [];
  }

  /** 버튼·조이스틱 크기와 저스트 회피 시간. 자리도 다시 잡는다. */
  applySettings(settings: Settings): void {
    this.settings = settings;
    const buttons = sizeScale(settings.buttonSize);
    this.attackButton.setSizeScale(buttons);
    this.dodgeButton.setSizeScale(buttons);
    this.blockButton?.setSizeScale(buttons);
    this.flashButton?.setSizeScale(buttons);
    this.potionButton?.setSizeScale(buttons);
    this.host.resonanceButton?.setSizeScale(buttons);
    for (const button of this.skillButtons) button.setSizeScale(buttons);
    this.joystick.setSizeScale(sizeScale(settings.joystickSize));
    this.host.settingsApplied(settings);
  }

  /** 화면 너비가 바뀔 때 이 틀이 만든 것의 자리를 잡는다. 장면의 layout()이 부른다. */
  layout(width: number): void {
    this.hud.layout(width);
    // 전투 버튼 자리는 ui/buttonLayout.ts가 정한다(서로 겹치지 않음을 tools/button-layout.test.mjs가 검사).
    const buttonScale = sizeScale(this.settings.buttonSize);
    const buttons = combatButtonLayout(width, VIEW_HEIGHT, buttonScale);
    this.joystick.setZone(joystickZone(width, VIEW_HEIGHT, buttonScale));
    const rest = joystickRestPosition(width, VIEW_HEIGHT, buttonScale, this.joystick.size);
    this.joystick.setPosition(rest.x, rest.y);
    this.attackButton.setPosition(buttons.attack.x, buttons.attack.y);
    this.dodgeButton.setPosition(buttons.dodge.x, buttons.dodge.y);
    this.blockButton?.setPosition(buttons.block.x, buttons.block.y);
    this.flashButton?.setPosition(buttons.flash.x, buttons.flash.y);
    this.potionButton?.setPosition(buttons.item.x, buttons.item.y);
    this.host.resonanceButton?.setPosition(buttons.resonance.x, buttons.resonance.y);
    this.skillButtons.forEach((button, i) => button.setPosition(buttons.skills[i].x, buttons.skills[i].y));
    this.pauseButton.setPosition(width - 46, 74);
    this.characterButton?.setPosition(width - 46, 148);
    // 미니맵은 일시정지 버튼 왼쪽, 퀘스트 목록은 그 아래에 오른쪽으로 맞춘다.
    this.minimap?.layout(width - 172, 92);
    if (this.minimap) this.questTracker?.layout(width - 20, this.minimap.bottom + 4);
    this.exitHint?.layout(width);
  }

  /** 장면이 끝날 때: 안드로이드 뒤로가기 듣기를 멈춘다. */
  destroy(): void {
    void this.backButtonListener?.then((listener) => listener.remove()).catch(() => undefined);
    this.backButtonListener = undefined;
  }
}
