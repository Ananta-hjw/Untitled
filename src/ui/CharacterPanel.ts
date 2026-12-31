import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { STAT_IDS, STAT_INFO, statCardDetail, type DerivedStats, type StatBlock, type StatId } from '../entities/attributes';
import {
  ENHANCE_SLOT_IDS, GEAR, GEAR_IDS, MAX_GEAR_STACK, MAX_RANK, SLOT_IDS, SLOT_INFO,
  appearanceStage, armorAppearanceLabel, armorPromotionStatus, armorSetRank, nextAppearanceRank, canAffordPromotion, canSmithyWork,
  enhanceCost, fits, gearCount, gearForSale, isEnhanceSlot, promotionRecipe, rankLabel,
  slotDisplayName, slotIconId, slotStats, weaponAppearanceLabel, weaponDamageScale, gearScales, armorTakenScale,
  type AccessorySlotId, type EnhanceSlotId, type Gear, type GearId, type GearShopId, type SlotId,
} from '../items/equipment';
import { ITEMS, ITEM_IDS, canUse, countOf, itemEffectText, type Inventory, type ItemId } from '../items/inventory';
import { IconView, iconKey, type IconFallback } from './icons';
import { ITEM_ICON_TEXTURE } from './itemIcons';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';
import { upgradeStageTheme } from './upgradeTheme';

/**
 * 캐릭터 창: 상태(능력치 분배) · 장비(5개 기본 칸 + 장신구 2칸) · 아이템(가방) 탭.
 * 대장간(도란·마르타)에서는 같은 창에 [강화](골드 전용·상한 없음)와 [승급](골드+재료·외형 진화),
 * 장신구 거래 탭을 함께 띄운다. 페른의 수레는 장신구 구매·판매 전용.
 * 열린 동안 게임은 멈춘다.
 */

const DEPTH = DEPTH_UI + 40;
const GRID_COLUMNS = 5;
const CELL = 70;
const CELL_STEP = CELL + 10;
const GRID_CELLS = GRID_COLUMNS * 3;

export type CharacterTab = 'status' | 'equip' | 'items';
export type ShopTab = 'enhance' | 'promote' | 'buy' | 'sell';
export type BagFilter = 'all' | 'consumable' | 'material' | 'keepsake';

const BAG_FILTERS: ReadonlyArray<{ id: BagFilter; label: string }> = [
  { id: 'all', label: '전체' },
  { id: 'consumable', label: '소모품' },
  { id: 'material', label: '재료' },
  { id: 'keepsake', label: '기념품' },
];

/** 기념품 아이디 → 전용 대화 일러스트 텍스처(이미 올라와 있으면 우선 사용) */
const KEEPSAKE_ART_KEYS: Partial<Record<ItemId, readonly string[]>> = {
  'linea-letter-willow': ['willow-quest-linea-letter-willow'],
  'ren-road-map': ['willow-quest-ren-road-map-open', 'willow-quest-ren-road-map-rolled'],
  'flower-mark-letter': ['flower-letter-mark'],
};

export interface CharacterView {
  name: string;
  level: number;
  hp: number;
  /** 잿빛 가루·부식 웅덩이로 느려져 있는지 (해독 약초를 쓸 수 있는지) */
  slowed: boolean;
  /** 현재 쌓인 내상 수치 (내상 진정 향초 사용 가능 여부) */
  internalDamage?: number;
  pointsLeft: number;
  /** 이미 분배한 능력치 포인트 합계 (능력치 초기화 표시용) */
  spentPoints?: number;
  /** 능력치 초기화 골드 비용 */
  respecCost?: number;
  /** 최종 능력치(기본 + 분배 + 장비)와 그중 장비 몫 */
  stats: StatBlock;
  bonus: Partial<StatBlock>;
  derived: DerivedStats;
  inventory: Inventory;
  gear: Gear;
  /** 대장간 승급 기능 해금 여부(1장 '도란의 검' 완료 후 해금). 생략 시 true */
  promotionUnlocked?: boolean;
}

export interface CharacterActions {
  allocate(stat: StatId): void;
  respec?(): void;
  enhance(slot: EnhanceSlotId): void;
  promote(slot: EnhanceSlotId): void;
  equip(id: GearId, slot: SlotId): void;
  unequip(slot: SlotId): void;
  use(id: ItemId): void;
  buy(id: GearId): void;
  sell(id: GearId): void;
  close(): void;
}

type Entry = { type: 'item'; id: ItemId; count: number } | { type: 'gear'; id: GearId; count: number };

const STAT_COLORS: Record<StatId, number> = {
  str: 0x8a3a2c, vit: 0x3f7a3a, def: 0x4a5a72, dex: 0x2f7a72,
};

export function itemFallback(entry: Entry): IconFallback {
  if (entry.type === 'gear') return { glyph: GEAR[entry.id].name.slice(0, 2), color: 0x5a4a32 };
  const def = ITEMS[entry.id];
  return { glyph: def.name.slice(0, 2), color: def.kind === 'consumable' ? 0x7a3b2a : def.kind === 'keepsake' ? 0x6b562e : 0x3a5a3a };
}

function statsText(stats: Partial<StatBlock>): string {
  return (Object.entries(stats) as [StatId, number][]).filter(([, v]) => v > 0).map(([id, v]) => `${STAT_INFO[id].short} +${v}`).join('  ');
}

/** 대장간·상점 창의 제목 */
const GEAR_SHOP_TITLE: Record<GearShopId, string> = {
  doran: '도란의 대장간', fern: '페른의 수레 · 여행 장신구', marta: '마르타의 대장간', 'white-spring': '하얀 샘 순례 공방', graben: '그라벤 종탑 대장간',
};

export class CharacterPanel {
  private readonly scene: Phaser.Scene;
  private readonly actions: CharacterActions;
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly gold: Phaser.GameObjects.Text;
  private readonly status: Phaser.GameObjects.Text;
  private readonly closeButton: Phaser.GameObjects.Text;
  private readonly tabs: Record<CharacterTab, Phaser.GameObjects.Text>;
  private readonly shopTabs: Record<ShopTab, Phaser.GameObjects.Text>;
  // 상태 탭
  private readonly header: Phaser.GameObjects.Text;
  private readonly statRows: {
    icon: IconView;
    name: Phaser.GameObjects.Text;
    tag: Phaser.GameObjects.Text;
    value: Phaser.GameObjects.Text;
    gain: Phaser.GameObjects.Text;
    preview: { label: Phaser.GameObjects.Text; value: Phaser.GameObjects.Text }[];
    plus: Phaser.GameObjects.Text;
  }[] = [];
  private readonly summaryTitle: Phaser.GameObjects.Text;
  private readonly metrics: { label: Phaser.GameObjects.Text; value: Phaser.GameObjects.Text }[] = [];
  private readonly respecButton: Phaser.GameObjects.Text;
  private respecArmed = false;
  // 장비·강화·승급 칸 (일곱 칸: 0~4는 기본 칸, 5~6은 장신구 칸)
  private readonly slots: { icon: IconView; label: Phaser.GameObjects.Text; hit: Phaser.GameObjects.Zone }[] = [];
  private readonly slotRects = new Map<SlotId, { left: number; top: number; width: number; height: number }>();
  private readonly slotFx: Phaser.GameObjects.Graphics;
  private slotFxTween?: Phaser.Tweens.Tween;
  // 가방·상점 격자와 설명
  private readonly cells: IconView[] = [];
  private readonly cellNames: Phaser.GameObjects.Text[] = [];
  private readonly gridLabel: Phaser.GameObjects.Text;
  private readonly pageLabel: Phaser.GameObjects.Text;
  private readonly previous: Phaser.GameObjects.Text;
  private readonly next: Phaser.GameObjects.Text;
  private readonly detailIcon: IconView;
  private readonly detailName: Phaser.GameObjects.Text;
  private readonly detailBadge: Phaser.GameObjects.Text;
  private readonly detailSpecs: { label: Phaser.GameObjects.Text; value: Phaser.GameObjects.Text }[] = [];
  private readonly detailText: Phaser.GameObjects.Text;
  private readonly detailNote: Phaser.GameObjects.Text;
  private readonly actionButton: Phaser.GameObjects.Text;
  private readonly secondButton: Phaser.GameObjects.Text;
  private readonly bagFilterButtons: Record<BagFilter, Phaser.GameObjects.Text>;
  private readonly lightboxShade: Phaser.GameObjects.Rectangle;
  private readonly lightboxFrame: Phaser.GameObjects.Graphics;
  private readonly lightboxImage: Phaser.GameObjects.Image;
  private readonly lightboxTitle: Phaser.GameObjects.Text;
  private readonly lightboxDesc: Phaser.GameObjects.Text;
  private readonly lightboxClose: Phaser.GameObjects.Text;

  private open = false;
  private lightboxOpen = false;
  private mode: 'character' | 'smithy' = 'character';
  /** 대장간·상점 모드에서 지금 연 상점 (도란·페른·마르타·하얀 샘) */
  private gearShop: GearShopId = 'doran';
  private tab: CharacterTab = 'status';
  private shopTab: ShopTab = 'enhance';
  private bagFilter: BagFilter = 'all';
  private view?: CharacterView;
  private entries: Entry[] = [];
  private selectedEntry?: Entry;
  private page = 0;
  private selectedSlot: SlotId = 'weapon';
  private width = 0;

  constructor(scene: Phaser.Scene, actions: CharacterActions) {
    this.scene = scene;
    this.actions = actions;
    this.shade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x080604, .70)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH).setInteractive();
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    this.slotFx = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 5).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.title = this.text('', 32, MENU_COLOR.ink, true).setOrigin(0, .5);
    this.gold = this.text('', 19, MENU_COLOR.gold, true).setOrigin(1, 0.5);
    this.status = this.text('', 17, MENU_COLOR.muted).setOrigin(0, 0.5);
    this.closeButton = this.button('닫기', () => this.close());
    this.tabs = {
      status: this.button('상태', () => this.switchTab('status')),
      equip: this.button('장비', () => this.switchTab('equip')),
      items: this.button('아이템', () => this.switchTab('items')),
    };
    this.shopTabs = {
      enhance: this.button('강화', () => this.switchShopTab('enhance')),
      promote: this.button('승급', () => this.switchShopTab('promote')),
      buy: this.button('장신구', () => this.switchShopTab('buy')),
      sell: this.button('판매', () => this.switchShopTab('sell')),
    };

    this.header = this.text('', 20, MENU_COLOR.gold, true).setOrigin(0, .5);
    for (const id of STAT_IDS) {
      const preview = Array.from({ length: 4 }, () => ({
        label: this.text('', 14, '#cfc5b2').setOrigin(0, .5),
        value: this.text('', 14, MENU_COLOR.gold, true).setOrigin(1, .5),
      }));
      this.statRows.push({
        icon: new IconView(scene, 42, DEPTH + 2),
        name: this.text('', 19, MENU_COLOR.ink, true).setOrigin(0, .5),
        tag: this.text('', 13, '#b49a6d', true).setOrigin(0, .5),
        value: this.text('', 19, MENU_COLOR.gold, true).setOrigin(0, .5),
        gain: this.text('', 14, '#bfb49f').setOrigin(0, .5),
        preview,
        plus: this.button('+', () => { this.respecArmed = false; this.actions.allocate(id); }),
      });
    }
    this.summaryTitle = this.text('전투 능력', 21, MENU_COLOR.ink, true).setOrigin(0, .5);
    for (const label of ['공격력', '체력', '받는 피해', '회피 재사용 대기', '치명타 확률', '치명타 피해']) {
      this.metrics.push({
        label: this.text(label, 17, '#cfc5b2').setOrigin(0, .5),
        value: this.text('', 18, MENU_COLOR.ink, true).setOrigin(1, .5),
      });
    }
    this.respecButton = menuButton(scene, DEPTH + 3, '', () => this.onRespecTap(), 16);

    for (const slot of SLOT_IDS) {
      this.slots.push({
        icon: new IconView(scene, 48, DEPTH + 2),
        label: this.text('', 17, MENU_COLOR.ink).setOrigin(0, .5).setLineSpacing(4),
        hit: scene.add.zone(0, 0, 1, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTH + 5)
          .setInteractive({ useHandCursor: true }).on('pointerup', () => this.selectSlot(slot)),
      });
    }

    this.gridLabel = this.text('', 20, MENU_COLOR.ink, true).setOrigin(0, .5);
    this.pageLabel = this.text('', 17, MENU_COLOR.muted).setOrigin(.5);
    this.previous = this.button('‹', () => this.changePage(-1));
    this.next = this.button('›', () => this.changePage(1));
    for (let i = 0; i < GRID_CELLS; i++) {
      this.cells.push(new IconView(scene, CELL, DEPTH + 2, () => this.selectCell(i)));
      this.cellNames.push(this.text('', 14, MENU_COLOR.muted).setOrigin(.5, 0).setAlign('center').setWordWrapWidth(CELL_STEP - 4, true)
        .setInteractive({ useHandCursor: true }).on('pointerup', () => this.selectCell(i)));
    }
    this.detailIcon = new IconView(scene, 60, DEPTH + 2);
    this.detailName = this.text('', 22, MENU_COLOR.ink, true);
    this.detailBadge = this.text('', 15, MENU_COLOR.gold, true).setOrigin(0, .5);
    for (let i = 0; i < 6; i++) {
      this.detailSpecs.push({
        label: this.text('', 15, '#c2b6a0').setOrigin(0, .5),
        value: this.text('', 16, MENU_COLOR.ink, true).setOrigin(1, .5),
      });
    }
    this.detailText = this.text('', 16, '#ede4d4').setLineSpacing(6);
    this.detailNote = this.text('', 14, '#b5a892').setLineSpacing(4);
    this.actionButton = this.button('', () => this.primary());
    this.secondButton = this.button('', () => this.secondary());
    this.bagFilterButtons = {
      all: this.button('전체', () => this.setBagFilter('all')),
      consumable: this.button('소모품', () => this.setBagFilter('consumable')),
      material: this.button('재료', () => this.setBagFilter('material')),
      keepsake: this.button('기념품', () => this.setBagFilter('keepsake')),
    };
    const lbDepth = DEPTH + 12;
    this.lightboxShade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x050403, 0.86)
      .setOrigin(0).setScrollFactor(0).setDepth(lbDepth).setInteractive().on('pointerup', () => this.closeLightbox());
    this.lightboxFrame = scene.add.graphics().setScrollFactor(0).setDepth(lbDepth + 1);
    this.lightboxImage = scene.add.image(0, 0, '__DEFAULT').setScrollFactor(0).setDepth(lbDepth + 2);
    this.lightboxTitle = menuText(scene, lbDepth + 2, '', 24, MENU_COLOR.gold, true).setOrigin(0.5);
    this.lightboxDesc = menuText(scene, lbDepth + 2, '', 16, '#ede4d4').setOrigin(0.5, 0).setAlign('center').setLineSpacing(6);
    this.lightboxClose = menuButton(scene, lbDepth + 3, '닫기 ×', () => this.closeLightbox(), 18);
    this.hideAll();
  }

  get isOpen(): boolean { return this.open; }
  get currentTab(): CharacterTab { return this.tab; }
  get currentShopTab(): ShopTab { return this.shopTab; }

  shortcut(tab: CharacterTab): void {
    if (this.mode === 'smithy' || tab === this.tab) this.close();
    else this.switchTab(tab);
  }

  /** 캐릭터 창(상태·장비·아이템)을 연다. */
  show(tab: CharacterTab, view: CharacterView, fromPause = false): void {
    this.mode = 'character';
    this.closeButton.setText(fromPause ? '뒤로' : '닫기');
    this.tab = tab;
    this.openWith(view);
  }

  /** 지금 연 대장간·장신구 상점 */
  get shop(): GearShopId { return this.gearShop; }

  /** 대장간·장신구 상점: 도란·마르타는 강화가 기본 탭(승급 탭 별도), 페른은 장신구 구매가 기본 탭이다. */
  showSmithy(view: CharacterView, shop: GearShopId = 'doran'): void {
    this.mode = 'smithy';
    this.gearShop = shop;
    this.closeButton.setText('닫기');
    this.shopTab = canSmithyWork(shop) ? 'enhance' : 'buy';
    this.openWith(view);
  }

  close(): void {
    if (this.lightboxOpen) { this.closeLightbox(); return; }
    if (!this.open) return;
    this.open = false;
    this.hideAll();
    this.actions.close();
  }

  setStatus(message: string, error = false): void {
    this.status.setText(message).setColor(error ? MENU_COLOR.danger : MENU_COLOR.gold).setVisible(this.open && !!message);
  }

  /** 강화·승급 직후 해당 장비 슬롯 카드 위로 금빛 테두리 펄스 + 대각선 광택 스윕을 흘린다. */
  flashSlot(slot: EnhanceSlotId, evolved = false, stage = 1): void {
    if (!this.open) return;
    const rect = this.slotRects.get(slot);
    if (!rect) return;
    const theme = upgradeStageTheme(stage);
    const fx = this.slotFx;
    this.slotFxTween?.stop();
    const proxy = { t: 0 };
    fx.setVisible(true);
    this.slotFxTween = this.scene.tweens.add({
      targets: proxy,
      t: 1,
      duration: evolved ? 520 : 380,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        const p = proxy.t;
        const { left, top, width, height } = rect;
        fx.clear();
        // 테두리 발광 펄스
        const borderAlpha = Math.sin(p * Math.PI) * (evolved ? 0.95 : 0.72);
        fx.lineStyle(evolved ? 3.5 : 2.5, evolved ? theme.primary : 0xe8c474, borderAlpha);
        fx.strokeRoundedRect(left, top, width, height, 10);
        // 대각선 광택 스윕(슬롯 좌→우 통과)
        const sweepW = evolved ? 42 : 30;
        const sx = left - sweepW + (width + sweepW * 2) * p;
        const x1 = Math.max(left + 2, sx);
        const x2 = Math.min(left + width - 2, sx + sweepW);
        if (x2 > x1) {
          const sweepAlpha = Math.sin(p * Math.PI) * (evolved ? 0.58 : 0.36);
          fx.fillStyle(evolved ? theme.glow : 0xfff0c4, sweepAlpha);
          fx.fillRoundedRect(x1, top + 2, x2 - x1, height - 4, 6);
        }
      },
      onComplete: () => {
        fx.clear().setVisible(false);
      },
    });
  }

  /** 장면이 바뀐 상태를 넘겨 다시 그린다. */
  refresh(view: CharacterView): void {
    this.view = view;
    if (!this.open) return;
    this.entries = this.collectEntries(view);
    const kept = this.selectedEntry && this.entries.find((e) => e.type === this.selectedEntry!.type && e.id === this.selectedEntry!.id);
    this.selectedEntry = kept;
    this.page = kept ? Math.floor(this.entries.indexOf(kept) / this.pageSize) : Math.min(this.page, this.pageCount - 1);
    this.render();
  }

  layout(width: number): void {
    this.width = width;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);
    if (this.open) this.render();
  }

  // ---------------------------------------------------------------- 선택

  private openWith(view: CharacterView): void {
    this.open = true;
    this.lightboxOpen = false;
    this.respecArmed = false;
    this.bagFilter = 'all';
    this.selectedEntry = undefined;
    this.selectedSlot = 'weapon';
    this.page = 0;
    this.setStatus('');
    this.refresh(view);
  }

  private setBagFilter(filter: BagFilter): void {
    if (!this.open || this.mode !== 'character' || this.tab !== 'items' || this.bagFilter === filter) return;
    this.bagFilter = filter;
    this.selectedEntry = undefined;
    this.page = 0;
    this.setStatus('');
    if (this.view) this.refresh(this.view);
  }

  private openKeepsakeLightbox(id: ItemId): void {
    const def = ITEMS[id];
    const width = this.width || this.scene.scale.gameSize.width;
    const cardW = Math.min(width - 80, 680), cardH = 540;
    const left = (width - cardW) / 2, top = (VIEW_HEIGHT - cardH) / 2;
    this.lightboxOpen = true;
    this.lightboxShade.setSize(width, VIEW_HEIGHT).setVisible(true);
    if (this.lightboxShade.input) this.lightboxShade.input.hitArea.setSize(width, VIEW_HEIGHT);
    const g = this.lightboxFrame.clear().setVisible(true);
    drawMenuFrame(g, left, top, cardW, cardH);
    this.lightboxTitle.setText(def.name).setPosition(width / 2, top + 40).setVisible(true);
    this.lightboxDesc.setText(def.description).setWordWrapWidth(cardW - 72, true).setPosition(width / 2, top + 392).setVisible(true);
    placeMenuButton(g, this.lightboxClose, width / 2, top + cardH - 42, 136, 44, 'quiet');
    this.lightboxClose.setVisible(true);

    let key: string | undefined;
    let frameName: string | undefined;
    for (const candidate of KEEPSAKE_ART_KEYS[id] ?? []) {
      if (this.scene.textures.exists(candidate)) { key = candidate; break; }
    }
    if (!key) {
      const standalone = iconKey('items', id);
      if (this.scene.textures.exists(standalone)) key = standalone;
      else if (this.scene.textures.exists(ITEM_ICON_TEXTURE) && this.scene.textures.get(ITEM_ICON_TEXTURE).has(id)) {
        key = ITEM_ICON_TEXTURE; frameName = id;
      }
    }
    if (key) {
      this.lightboxImage.setTexture(key, frameName).setPosition(width / 2, top + 226).setVisible(true);
      const fr = this.lightboxImage.frame;
      const scale = Math.min((cardW - 96) / Math.max(1, fr.width), 280 / Math.max(1, fr.height), 1.6);
      this.lightboxImage.setScale(scale);
    } else {
      this.lightboxImage.setVisible(false);
    }
  }

  private closeLightbox(): void {
    this.lightboxOpen = false;
    for (const o of [this.lightboxShade, this.lightboxFrame, this.lightboxImage, this.lightboxTitle, this.lightboxDesc, this.lightboxClose]) {
      o.setVisible(false);
    }
  }

  private switchTab(tab: CharacterTab): void {
    if (!this.open || this.mode !== 'character' || tab === this.tab) return;
    this.tab = tab;
    this.respecArmed = false;
    this.selectedEntry = undefined;
    this.page = 0;
    this.setStatus('');
    if (this.view) this.refresh(this.view);
  }

  private switchShopTab(tab: ShopTab): void {
    if (!this.open || this.mode !== 'smithy' || tab === this.shopTab) return;
    if ((tab === 'enhance' || tab === 'promote') && !canSmithyWork(this.gearShop)) return;
    this.shopTab = tab;
    this.selectedEntry = undefined;
    if ((tab === 'enhance' || tab === 'promote') && !isEnhanceSlot(this.selectedSlot)) this.selectedSlot = 'weapon';
    this.page = 0;
    this.setStatus('');
    if (this.view) this.refresh(this.view);
  }

  private selectSlot(slot: SlotId): void {
    this.selectedSlot = slot;
    this.selectedEntry = undefined;
    this.page = 0;
    this.setStatus('');
    if (this.view) this.refresh(this.view);
  }

  private selectCell(index: number): void {
    const selected = this.entries[this.page * this.pageSize + index];
    if (!selected) return;
    this.selectedEntry = selected;
    this.setStatus('');
    this.render();
  }

  private get equipmentView(): boolean { return this.mode === 'character' && this.tab === 'equip'; }

  private get pageSize(): number { return this.equipmentView ? 8 : GRID_CELLS; }

  private get pageCount(): number { return Math.max(1, Math.ceil(this.entries.length / this.pageSize)); }

  private changePage(delta: number): void {
    const next = this.page + delta;
    if (next < 0 || next >= this.pageCount) return;
    this.page = next;
    this.selectedEntry = undefined;
    this.setStatus('');
    this.render();
  }

  private collectEntries(view: CharacterView): Entry[] {
    const gearEntries = (ids: GearId[], counts: (id: GearId) => number) =>
      ids.map((id): Entry => ({ type: 'gear', id, count: counts(id) }));
    if (this.mode === 'smithy') {
      if (this.shopTab === 'enhance' || this.shopTab === 'promote') return [];
      return this.shopTab === 'buy'
        ? gearEntries(gearForSale(this.gearShop), (id) => gearCount(view.gear, id))
        : gearEntries(GEAR_IDS.filter((id) => gearCount(view.gear, id) > 0 && GEAR[id].sellPrice > 0), (id) => gearCount(view.gear, id));
    }
    if (this.tab === 'equip') {
      if (isEnhanceSlot(this.selectedSlot)) return [];
      return gearEntries(GEAR_IDS.filter((id) => gearCount(view.gear, id) > 0 && fits(id, this.selectedSlot)), (id) => gearCount(view.gear, id));
    }
    const items = ITEM_IDS.filter((id) => countOf(view.inventory, id) > 0
      && (this.bagFilter === 'all' || ITEMS[id].kind === this.bagFilter))
      .map((id): Entry => ({ type: 'item', id, count: countOf(view.inventory, id) }));
    const gears = this.bagFilter === 'all'
      ? gearEntries(GEAR_IDS.filter((id) => gearCount(view.gear, id) > 0), (id) => gearCount(view.gear, id))
      : [];
    return [...items, ...gears];
  }

  // ---------------------------------------------------------------- 버튼

  private primary(): void {
    const entry = this.selectedEntry, view = this.view;
    if (!view) return;
    if (this.mode === 'smithy') {
      if (this.shopTab === 'enhance') {
        const slot: EnhanceSlotId = isEnhanceSlot(this.selectedSlot) ? this.selectedSlot : 'weapon';
        this.actions.enhance(slot);
        return;
      }
      if (this.shopTab === 'promote') {
        const slot: EnhanceSlotId = isEnhanceSlot(this.selectedSlot) ? this.selectedSlot : 'weapon';
        this.actions.promote(slot);
        return;
      }
      if (entry?.type === 'gear') (this.shopTab === 'buy' ? this.actions.buy : this.actions.sell)(entry.id);
      return;
    }
    if (entry?.type === 'item') {
      if (ITEMS[entry.id].kind === 'keepsake') this.openKeepsakeLightbox(entry.id);
      else this.actions.use(entry.id);
    }
    else if (entry?.type === 'gear') this.actions.equip(entry.id, this.tab === 'equip' && !isEnhanceSlot(this.selectedSlot) ? this.selectedSlot : this.slotForEntry(view.gear));
    else if (this.tab === 'equip' && !isEnhanceSlot(this.selectedSlot) && view.gear.equipped[this.selectedSlot]) this.actions.unequip(this.selectedSlot);
  }

  private secondary(): void {
    const view = this.view;
    if (view && this.mode === 'character' && this.tab === 'equip' && !isEnhanceSlot(this.selectedSlot) && view.gear.equipped[this.selectedSlot]) {
      this.actions.unequip(this.selectedSlot);
    }
  }

  private slotForEntry(gear: Gear): AccessorySlotId {
    return !gear.equipped.accessory1 ? 'accessory1' : !gear.equipped.accessory2 ? 'accessory2' : 'accessory1';
  }

  private render(): void {
    const view = this.view;
    if (!view) return;
    this.hideAll();
    const width = this.width || this.scene.scale.gameSize.width;
    const panelWidth = Math.min(1180, width - 48);
    const left = (width - panelWidth) / 2, top = 32, height = 656;
    const x = left + 26, right = left + panelWidth - 26;
    const g = this.panel.setVisible(true);
    this.shade.setVisible(true);
    drawMenuFrame(g, left, top, panelWidth, height);
    g.lineStyle(1, 0x534537).lineBetween(x, top + 75, right, top + 75);
    this.title.setPosition(x, top + 40).setText(this.mode === 'smithy'
      ? GEAR_SHOP_TITLE[this.gearShop] : `${view.name}  ·  Lv. ${view.level}`).setVisible(true);
    this.gold.setText(`${view.inventory.gold.toLocaleString()} G`).setPosition(right - 112, top + 40).setVisible(true);
    placeMenuButton(g, this.closeButton, right - 44, top + 40, 88, 46);
    this.status.setPosition(x, top + 621).setWordWrapWidth(right - x)
      .setVisible(!!this.status.text);

    const navY = top + 107;
    const contentY = top + 149;
    if (this.mode === 'smithy') {
      const smithy = canSmithyWork(this.gearShop);
      this.shopTabs.buy.setText(smithy ? '장신구' : '구매');
      const visibleTabs: readonly ShopTab[] = smithy ? ['enhance', 'promote', 'buy', 'sell'] : ['buy', 'sell'];
      const tabW = smithy ? 114 : 124;
      const tabStep = tabW + 10;
      visibleTabs.forEach((tab, i) => placeMenuButton(g, this.shopTabs[tab], x + tabW / 2 + i * tabStep,
        navY, tabW, 46, this.shopTab === tab ? 'selected' : 'quiet'));
      if (this.shopTab === 'enhance') this.renderSmithySlots(view, x, right, contentY, 'enhance');
      else if (this.shopTab === 'promote') this.renderSmithySlots(view, x, right, contentY, 'promote');
      else this.renderInventory(view, x, right, contentY);
    } else {
      (['status', 'equip', 'items'] as const).forEach((tab, i) => placeMenuButton(g, this.tabs[tab], x + 62 + i * 134,
        navY, 124, 46, this.tab === tab ? 'selected' : 'quiet'));
      if (this.tab === 'status') this.renderStatus(view, x, right, contentY);
      else if (this.equipmentView) this.renderEquip(view, x, right, contentY);
      else this.renderInventory(view, x, right, contentY);
    }
  }

  private renderStatus(view: CharacterView, x: number, right: number, y: number): void {
    const g = this.panel;
    const summaryWidth = Math.min(348, Math.max(284, (right - x) * .33));
    const summaryX = right - summaryWidth;
    const columnGap = 12, cardWidth = (summaryX - x - 18 - columnGap) / 2;
    const cardHeight = 188, rowPitch = 198;
    const totalHeight = 36 + rowPitch + cardHeight;
    this.header.setText(`남은 포인트  ${view.pointsLeft}`).setPosition(x, y + 14).setVisible(true);
    STAT_IDS.forEach((id, i) => {
      const row = this.statRows[i];
      const left = x + (i % 2) * (cardWidth + columnGap), top = y + 36 + Math.floor(i / 2) * rowPitch;
      const info = STAT_INFO[id], bonus = view.bonus[id] ?? 0;
      const detail = statCardDetail(view.level, view.stats, id, gearScales(view.gear));
      drawMenuCard(g, left, top, cardWidth, cardHeight);
      row.icon.set('stats', id, { glyph: info.short, color: STAT_COLORS[id] }).setPosition(left + 32, top + 33).setVisible(true);
      row.name.setText(info.name).setPosition(left + 62, top + 21).setVisible(true);
      row.tag.setText(info.short).setPosition(left + 64 + row.name.width + 6, top + 22).setVisible(true);
      row.value.setOrigin(0, .5).setText(bonus ? `${view.stats[id]}  (+${bonus})` : `${view.stats[id]}`)
        .setPosition(left + 62, top + 45).setVisible(true);
      placeMenuButton(g, row.plus, left + cardWidth - 33, top + 34, 46, 46, view.pointsLeft ? 'primary' : 'disabled');
      // 상단 헤더와 설명·미리보기 구역 구분선
      g.lineStyle(1, 0x4b3f33).lineBetween(left + 12, top + 64, left + cardWidth - 12, top + 64);
      row.gain.setText(detail.summary).setPosition(left + 14, top + 80).setVisible(true);
      // 다음 +1 포인트 변화량 표 (어두운 안쪽 카드에 좌우 정렬)
      const boxX = left + 12, boxY = top + 96, boxW = cardWidth - 24, boxH = cardHeight - 108;
      g.fillStyle(0x1b1714, 1).fillRoundedRect(boxX, boxY, boxW, boxH, 7)
        .lineStyle(1, 0x3b3128).strokeRoundedRect(boxX, boxY, boxW, boxH, 7);
      const count = detail.rows.length;
      const fontSize = count === 1 ? '16px' : '14px';
      const stepY = count === 1 ? 0 : (boxH - 16) / count;
      detail.rows.forEach((item, idx) => {
        const slot = row.preview[idx];
        if (!slot) return;
        const ry = count === 1 ? boxY + boxH / 2 : boxY + 8 + stepY * (idx + 0.5);
        slot.label.setFontSize(fontSize).setText(item.label).setPosition(boxX + 12, ry).setVisible(true);
        slot.value.setFontSize(fontSize).setText(item.value)
          .setColor(item.capped ? MENU_COLOR.faint : '#f7d88b')
          .setPosition(boxX + boxW - 12, ry).setVisible(true);
      });
    });

    const d = view.derived;
    const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
    const values = [
      `${d.damageMin}–${d.damageMax}`,
      `${view.hp} / ${d.maxHp}`,
      pct(d.damageTaken), pct(d.dodgeCooldown),
      pct(d.critChance), pct(d.critDamage),
    ];
    drawMenuCard(g, summaryX, y, summaryWidth, totalHeight);
    this.summaryTitle.setPosition(summaryX + 18, y + 24).setVisible(true);
    g.lineStyle(1, 0x4e4338).lineBetween(summaryX + 18, y + 48, right - 18, y + 48);
    // 기본(0~1) / 방어·회피(2~3) / 치명타(4~5) 3그룹으로 간격·구분선을 두어 한눈에 읽히게 배치한다.
    const rowOffsets = [76, 118, 176, 218, 276, 318];
    g.lineStyle(1, 0x3f352b).lineBetween(summaryX + 18, y + 147, right - 18, y + 147);
    g.lineStyle(1, 0x3f352b).lineBetween(summaryX + 18, y + 247, right - 18, y + 247);
    this.metrics.forEach(({ label, value }, i) => {
      const rowY = y + rowOffsets[i];
      if (i % 2 === 0) g.fillStyle(0x2d2721, 0.55).fillRoundedRect(summaryX + 10, rowY - 16, summaryWidth - 20, 32, 6);
      label.setPosition(summaryX + 20, rowY).setVisible(true);
      value.setText(values[i])
        .setColor(i === 0 || i === 3 || i === 5 ? MENU_COLOR.gold : MENU_COLOR.ink)
        .setPosition(right - 20, rowY).setVisible(true);
    });
    if (this.actions.respec) {
      const spent = view.spentPoints ?? 0;
      const cost = view.respecCost ?? 100;
      const canPay = spent > 0 && view.inventory.gold >= cost;
      if (!canPay) this.respecArmed = false;
      const label = spent <= 0
        ? '능력치 초기화 (분배 없음)'
        : this.respecArmed
          ? `한 번 더 눌러 초기화 (−${cost.toLocaleString()} G)`
          : `능력치 초기화  ${cost.toLocaleString()} G`;
      const style = !canPay ? 'disabled' : this.respecArmed ? 'danger' : 'quiet';
      this.respecButton.setText(label);
      placeMenuButton(g, this.respecButton, summaryX + summaryWidth / 2, y + totalHeight - 36, summaryWidth - 28, 44, style);
    }
  }

  private onRespecTap(): void {
    const view = this.view;
    if (!view || !this.actions.respec) return;
    const spent = view.spentPoints ?? 0;
    const cost = view.respecCost ?? 100;
    if (spent <= 0) {
      this.setStatus('되돌릴 분배 능력치가 없어요.', true);
      return;
    }
    if (view.inventory.gold < cost) {
      this.setStatus(`골드가 부족해요. 능력치 초기화에는 ${cost.toLocaleString()} G가 필요합니다.`, true);
      return;
    }
    if (!this.respecArmed) {
      this.respecArmed = true;
      this.setStatus(`분배한 ${spent}포인트를 모두 되돌릴까요? 버튼을 한 번 더 누르면 ${cost.toLocaleString()} G를 내고 초기화합니다.`);
      this.render();
      return;
    }
    this.respecArmed = false;
    this.actions.respec();
  }

  private renderSlotCard(slot: SlotId, index: number, view: CharacterView, left: number, top: number, tileWidth: number): void {
    const g = this.panel;
    const info = SLOT_INFO[slot], cell = this.slots[index];
    this.slotRects.set(slot, { left, top, width: tileWidth, height: 76 });
    drawMenuCard(g, left, top, tileWidth, 76, slot === this.selectedSlot);
    if (isEnhanceSlot(slot)) {
      const lv = view.gear.enhance[slot];
      const rk = view.gear.rank[slot];
      const armorStage = armorSetRank(view.gear);
      const dim = lv === 0 && rk === 0 && slot !== 'weapon' && slot !== 'body';
      cell.icon.set('items', slotIconId(slot, rk, armorStage), { glyph: info.name.slice(0, 2), color: 0x5a4a32 }, undefined, dim);
      cell.label.setText(`${info.name}  +${lv}\n${rankLabel(rk)}`)
        .setColor(rk > 0 ? MENU_COLOR.gold : dim ? MENU_COLOR.muted : MENU_COLOR.ink);
    } else {
      const id = view.gear.equipped[slot];
      if (id) cell.icon.set('items', id, itemFallback({ type: 'gear', id, count: 1 }));
      else cell.icon.set('slots', info.kind, { glyph: info.name.slice(0, 2), color: 0x352e24 }, undefined, true);
      cell.label.setText(`${info.name}\n${id ? GEAR[id].name : '비어 있음'}`).setColor(id ? MENU_COLOR.ink : MENU_COLOR.muted);
    }
    cell.icon.setSelected(false).setPosition(left + 34, top + 38).setVisible(true);
    cell.label.setWordWrapWidth(tileWidth - 75, true).setPosition(left + 64, top + 38).setVisible(true);
    cell.hit.setSize(tileWidth, 76).setPosition(left, top).setVisible(true);
    if (cell.hit.input) {
      cell.hit.input.hitArea.setSize(tileWidth, 76);
      cell.hit.input.enabled = true;
    }
  }

  private renderEquip(view: CharacterView, x: number, right: number, y: number): void {
    const listX = x + Math.floor((right - x) * .505);
    const tileWidth = (listX - x - 30) / 2;
    this.header.setText('칸 강화 · 승급 · 장신구').setPosition(x, y + 17).setVisible(true);
    SLOT_IDS.forEach((slot, i) => {
      const left = x + (i % 2) * (tileWidth + 10), top = y + 42 + Math.floor(i / 2) * 86;
      this.renderSlotCard(slot, i, view, left, top, tileWidth);
    });

    if (isEnhanceSlot(this.selectedSlot)) {
      this.renderSlotDetail(view, this.selectedSlot, listX, right, y, y + 426, 'inspect');
      return;
    }
    const equipped = view.gear.equipped[this.selectedSlot];
    this.renderGrid(listX, right, y, `${SLOT_INFO[this.selectedSlot].name}에 낄 수 있는 장신구`, 4);
    const detailTop = this.entries.length > 4 ? y + 196 : y + 124;
    this.renderDetail(view, listX, right, detailTop, y + 426, equipped);
  }

  private renderSmithySlots(view: CharacterView, x: number, right: number, y: number, kind: 'enhance' | 'promote'): void {
    const listX = x + Math.floor((right - x) * .505);
    const tileWidth = (listX - x - 30) / 2;
    const heading = kind === 'enhance'
      ? '강화할 칸 선택 (골드만 필요 · 상한 없음)'
      : '승급할 칸 선택 (골드 + 재료 필요 · 외형 진화)';
    this.header.setText(heading).setPosition(x, y + 17).setVisible(true);
    ENHANCE_SLOT_IDS.forEach((slot, i) => {
      const left = x + (i % 2) * (tileWidth + 10), top = y + 42 + Math.floor(i / 2) * 86;
      this.renderSlotCard(slot, i, view, left, top, tileWidth);
    });
    const slot: EnhanceSlotId = isEnhanceSlot(this.selectedSlot) ? this.selectedSlot : 'weapon';
    this.renderSlotDetail(view, slot, listX, right, y, y + 426, kind);
  }

  /** 설명칸 공통 레이아웃: 헤더 구분선 + 안쪽 수치 표 + 밝은 본문 설명 + 하단 안내/경고 */
  private renderDetailBody(
    x: number,
    right: number,
    y: number,
    bottom: number,
    specs: Array<{ label: string; value: string; color?: string }>,
    description: string,
    note?: { text: string; danger?: boolean },
    hasButton = false,
  ): void {
    const g = this.panel;
    const compact = bottom - y < 260;
    const innerX = x + 16, innerW = right - x - 32;
    const dividerY = y + (compact ? 65 : 84);
    g.lineStyle(1, 0x4e4236).lineBetween(innerX, dividerY, right - 16, dividerY);

    let cursorY = dividerY + (compact ? 5 : 12);
    if (specs.length > 0) {
      const rowH = compact ? 20 : 30;
      const boxH = specs.length * rowH + (compact ? 4 : 14);
      g.fillStyle(0x1b1714, 1).fillRoundedRect(innerX, cursorY, innerW, boxH, 8)
        .lineStyle(1, 0x3d332a).strokeRoundedRect(innerX, cursorY, innerW, boxH, 8);
      const labelSize = compact ? '13px' : '15px';
      const valSize = compact ? '13px' : '16px';
      specs.forEach((sp, i) => {
        const slot = this.detailSpecs[i];
        if (!slot) return;
        const ry = cursorY + (compact ? 2 : 7) + rowH * (i + 0.5);
        if (i > 0) g.lineStyle(1, 0x2a231d).lineBetween(innerX + 10, ry - rowH / 2, innerX + innerW - 10, ry - rowH / 2);
        slot.label.setFontSize(labelSize).setText(sp.label).setPosition(innerX + 12, ry).setVisible(true);
        slot.value.setFontSize(valSize).setText(sp.value).setColor(sp.color ?? MENU_COLOR.ink)
          .setPosition(innerX + innerW - 12, ry).setVisible(true);
      });
      cursorY += boxH + (compact ? 4 : 14);
    }

    if (description) {
      this.detailText
        .setFontSize(compact ? '13px' : '16px')
        .setColor('#ede4d4')
        .setLineSpacing(compact ? 2 : 6)
        .setWordWrapWidth(innerW - 4, true)
        .setText(description)
        .setPosition(innerX + 2, cursorY)
        .setVisible(true);
      cursorY += this.detailText.height + (compact ? 4 : 12);
    }

    if (note?.text) {
      this.detailNote
        .setFontSize(note.danger ? '15px' : '14px')
        .setFontStyle(note.danger ? 'bold' : 'normal')
        .setColor(note.danger ? MENU_COLOR.danger : '#b3a68e')
        .setWordWrapWidth(innerW - 4, true)
        .setText(note.text);
      const maxNoteBottom = hasButton ? bottom - (compact ? 48 : 64) : bottom - 12;
      const noteY = Math.min(cursorY, Math.max(dividerY + 6, maxNoteBottom - this.detailNote.height));
      this.detailNote.setPosition(innerX + 2, noteY).setVisible(true);
    }
  }

  private renderSlotDetail(
    view: CharacterView,
    slot: EnhanceSlotId,
    x: number,
    right: number,
    y: number,
    bottom: number,
    mode: 'inspect' | 'enhance' | 'promote',
  ): void {
    const g = this.panel;
    drawMenuCard(g, x, y, right - x, bottom - y);
    const lv = view.gear.enhance[slot];
    const rk = view.gear.rank[slot];
    const armor = armorPromotionStatus(view.gear);
    const dim = lv === 0 && rk === 0 && slot !== 'weapon' && slot !== 'body';
    this.detailIcon.set('items', slotIconId(slot, rk, armor.stage), { glyph: SLOT_INFO[slot].name.slice(0, 2), color: 0x5a4a32 }, undefined, dim)
      .setPosition(x + 48, y + 44).setVisible(true);
    this.detailName.setFontSize('22px').setText(slotDisplayName(slot, lv, rk)).setPosition(x + 88, y + 18)
      .setWordWrapWidth(right - x - 102, true).setVisible(true);
    const badge = slot === 'weapon' ? weaponAppearanceLabel(rk) : armorAppearanceLabel(armor.stage);
    this.detailBadge.setText(badge).setColor(MENU_COLOR.gold).setPosition(x + 88, y + 58).setVisible(true);

    // 무기 승급은 능력치 대신 최종 공격력 배율을 준다.
    const effect = (enhance: number, rank: number) => {
      const parts = [statsText(slotStats(slot, enhance, rank))].filter(Boolean);
      if (slot === 'weapon' && rank > 0) parts.push(`공격력 ×${weaponDamageScale(rank)}`);
      return parts.join(' · ');
    };
    const curText = effect(lv, rk) || '없음';
    const specs: Array<{ label: string; value: string; color?: string }> = [
      { label: '현재 효과', value: curText, color: MENU_COLOR.ink },
    ];

    if (mode === 'inspect') {
      specs.push({ label: `다음 강화 (+${lv + 1})`, value: effect(lv + 1, rk), color: MENU_COLOR.gold });
      if (slot !== 'weapon' && armor.nextStage !== null) {
        const miss = armor.missing.map((s) => SLOT_INFO[s].name).join('·');
        specs.push({ label: armorMatchLabel(armor.nextStage), value: `${armor.readyCount}/${armor.total} · 미달 ${miss}`, color: '#d8ccb6' });
      }
      this.renderDetailBody(
        x, right, y, bottom, specs,
        SLOT_INFO[slot].description,
        { text: '※ 대장간 [강화] 골드로 능력치 상승(상한 없음) · [승급] 골드+재료, 1·3·5단계에서 외형 진화' },
        false,
      );
      return;
    }

    if (mode === 'enhance') {
      const cost = enhanceCost(slot, lv);
      const enabled = view.inventory.gold >= cost;
      specs.push({ label: `강화 시 (+${lv + 1})`, value: effect(lv + 1, rk), color: MENU_COLOR.gold });
      specs.push({ label: '필요 골드', value: `${cost.toLocaleString()} G`, color: enabled ? MENU_COLOR.gold : MENU_COLOR.danger });
      this.renderDetailBody(
        x, right, y, bottom, specs,
        SLOT_INFO[slot].description,
        enabled
          ? { text: '※ 강화는 골드만으로 능력치를 올리며 외형은 바뀌지 않습니다.' }
          : { text: '골드가 부족합니다.', danger: true },
        true,
      );
      const buttonY = bottom - 36, buttonWidth = right - x - 36;
      this.actionButton.setText(`강화 (+${lv + 1})  ${cost.toLocaleString()} G`);
      placeMenuButton(g, this.actionButton, x + 18 + buttonWidth / 2, buttonY, buttonWidth, 48, enabled ? 'primary' : 'disabled');
      return;
    }

    // 승급 모드 (1장 '도란의 검' 완료 후 해금 — 골드 + 재료 필요)
    if (view.promotionUnlocked === false) {
      this.renderDetailBody(
        x, right, y, bottom, specs,
        "1장 '도란의 검' 퀘스트를 완료하면 대장간 승급이 해금됩니다.\n지금은 [강화] 탭에서 골드로 장비 능력치를 올릴 수 있습니다.",
        undefined,
        true,
      );
      const buttonY = bottom - 36, buttonWidth = right - x - 36;
      this.actionButton.setText('도란의 검 완료 후 해금');
      placeMenuButton(g, this.actionButton, x + 18 + buttonWidth / 2, buttonY, buttonWidth, 48, 'disabled');
      return;
    }

    const recipe = promotionRecipe(slot, rk);
    if (!recipe) {
      this.renderDetailBody(x, right, y, bottom, specs, `최대 승급(${rankLabel(MAX_RANK)})에 도달했습니다.`, undefined, true);
      const buttonY = bottom - 36, buttonWidth = right - x - 36;
      this.actionButton.setText(`최대 승급 (${rankLabel(MAX_RANK)})`);
      placeMenuButton(g, this.actionButton, x + 18 + buttonWidth / 2, buttonY, buttonWidth, 48, 'disabled');
      return;
    }

    specs.push({ label: `승급 시 (${rankLabel(recipe.targetRank)})`, value: effect(lv, recipe.targetRank), color: MENU_COLOR.gold });
    if (slot === 'weapon') {
      specs.push({ label: '외형 변화', value: weaponAppearanceChange(rk, recipe.targetRank), color: '#d8ccb6' });
    } else if (armor.nextStage !== null) {
      const miss = armor.missing.map((s) => SLOT_INFO[s].name).join('·');
      specs.push({ label: armorMatchLabel(armor.nextStage), value: `${armor.readyCount}/${armor.total} · 미달 ${miss}`, color: '#d8ccb6' });
      specs.push({ label: '세트 보너스', value: `받는 피해 −${Math.round((1 - armorTakenScale(armor.nextStage)) * 100)}%`, color: '#d8ccb6' });
    }
    const goldOk = view.inventory.gold >= recipe.gold;
    const matOk = recipe.materials.every((m) => countOf(view.inventory, m.id) >= m.count);
    const matText = recipe.materials.map((m) => `${ITEMS[m.id].name} ${countOf(view.inventory, m.id)}/${m.count}`).join(' · ');
    specs.push({ label: '필요 골드', value: `${recipe.gold.toLocaleString()} G`, color: goldOk ? MENU_COLOR.gold : MENU_COLOR.danger });
    specs.push({ label: '필요 재료', value: matText, color: matOk ? MENU_COLOR.ink : MENU_COLOR.danger });
    const enabled = canAffordPromotion(view.inventory, slot, rk);
    this.renderDetailBody(
      x, right, y, bottom, specs, '',
      !enabled ? { text: !goldOk ? '골드가 부족합니다.' : '승급 재료가 부족합니다.', danger: true } : undefined,
      true,
    );
    const buttonY = bottom - 36, buttonWidth = right - x - 36;
    this.actionButton.setText(`승급 (${rankLabel(recipe.targetRank)})  ${recipe.gold.toLocaleString()} G`);
    placeMenuButton(g, this.actionButton, x + 18 + buttonWidth / 2, buttonY, buttonWidth, 48, enabled ? 'primary' : 'disabled');
  }

  private renderInventory(view: CharacterView, x: number, right: number, y: number): void {
    const detailX = x + Math.max(410, Math.floor((right - x) * .49));
    const isBag = this.mode === 'character' && this.tab === 'items';
    const title = this.mode === 'smithy' ? this.shopTab === 'buy' ? '판매 장신구' : '판매 가능한 장신구' : '가방';
    if (isBag) {
      BAG_FILTERS.forEach((f, i) => {
        const btn = this.bagFilterButtons[f.id];
        btn.setFontSize('15px').setText(f.label).setVisible(true);
        placeMenuButton(this.panel, btn, x + 76 + i * 82, y + 17, 74, 32, this.bagFilter === f.id ? 'selected' : 'quiet');
      });
    }
    this.renderGrid(x, detailX - 16, y, title, GRID_COLUMNS);
    this.renderDetail(view, detailX, right, y, y + 426);
  }

  private renderGrid(x: number, right: number, y: number, title: string, columns: number): void {
    const g = this.panel;
    const rowStep = this.equipmentView ? CELL_STEP : 108;
    this.gridLabel.setText(title).setPosition(x, y + 17).setVisible(true);
    this.cells.forEach((cell, i) => {
      if (i >= this.pageSize) return;
      const entry = this.entries[this.page * this.pageSize + i];
      if (!entry) return;
      const cx = x + CELL / 2 + (i % columns) * CELL_STEP;
      const cy = y + 41 + CELL / 2 + Math.floor(i / columns) * rowStep;
      const smithyBuy = this.mode === 'smithy' && this.shopTab === 'buy';
      cell.set('items', entry.id, itemFallback(entry), smithyBuy ? undefined : entry.count)
        .setSelected(this.selectedEntry?.type === entry.type && this.selectedEntry.id === entry.id)
        .setPosition(cx, cy).setVisible(true);
      if (!this.equipmentView) {
        const name = entry.type === 'gear' ? GEAR[entry.id].name : ITEMS[entry.id].name;
        this.cellNames[i].setText(name).setPosition(cx, cy + CELL / 2 + 4).setVisible(true);
      }
    });
    if (this.pageCount > 1) {
      const cx = this.equipmentView ? right - 75 : (x + right) / 2;
      const cy = this.equipmentView ? y + 17 : y + 41 + 3 * rowStep + 20;
      const arrow = this.equipmentView ? 50 : 77;
      this.pageLabel.setText(`${this.page + 1} / ${this.pageCount}`).setPosition(cx, cy).setVisible(true);
      placeMenuButton(g, this.previous, cx - arrow, cy, 50, 46, this.page > 0 ? 'quiet' : 'disabled');
      placeMenuButton(g, this.next, cx + arrow, cy, 50, 46, this.page + 1 < this.pageCount ? 'quiet' : 'disabled');
    }
  }

  private renderDetail(view: CharacterView, x: number, right: number, y: number, bottom: number, equipped?: GearId): void {
    const g = this.panel;
    drawMenuCard(g, x, y, right - x, bottom - y);
    const entry = this.selectedEntry;
    const shown: Entry | undefined = entry ?? (equipped ? { type: 'gear', id: equipped, count: 1 } : undefined);
    if (!shown) {
      const empty = this.entries.length === 0;
      this.detailName.setFontSize('22px').setText(empty ? (this.equipmentView ? '착용할 장신구 없음' : this.mode === 'smithy' ? '판매할 장신구 없음' : '빈 가방')
        : this.equipmentView ? '장신구 선택' : '아이템 선택').setPosition(x + 18, y + 21).setVisible(true);
      if (!empty) this.detailText.setFontSize('16px').setColor('#c9bfa9').setText('아이콘을 누르면 상세 정보가 표시됩니다.')
        .setPosition(x + 18, y + 58).setWordWrapWidth(right - x - 36).setVisible(true);
      return;
    }

    const compact = bottom - y < 260;
    this.detailIcon.set('items', shown.id, itemFallback(shown)).setPosition(x + 48, y + (compact ? 34 : 44)).setVisible(true);
    const specs: Array<{ label: string; value: string; color?: string }> = [];
    let badge = '', description = '', label = '', enabled = true, canRemove = false;
    let note: { text: string; danger?: boolean } | undefined;

    if (shown.type === 'item') {
      const def = ITEMS[shown.id];
      this.detailName.setText(def.name);
      const kindLabel = def.kind === 'consumable' ? '소모품' : def.kind === 'keepsake' ? '증표' : '재료';
      badge = `${kindLabel}  ·  보유 ${shown.count}개`;
      const effect = itemEffectText(shown.id);
      if (effect) specs.push({ label: '효과', value: effect, color: MENU_COLOR.gold });
      description = def.description;
      if (def.kind === 'consumable') {
        label = '사용';
        enabled = canUse(shown.id, { hp: view.hp, maxHp: view.derived.maxHp, slowed: view.slowed, internalDamage: view.internalDamage });
        if (!enabled) label = def.cures === 'rally' ? '회복할 내상 없음' : '해제할 상태 없음';
      } else if (def.kind === 'keepsake') {
        label = '그림 크게 보기';
        enabled = true;
      }
    } else {
      const def = GEAR[shown.id];
      this.detailName.setText(def.name);
      const statLine = statsText(def.stats);
      if (statLine) specs.push({ label: '능력치', value: statLine, color: MENU_COLOR.gold });
      if (def.passive) specs.push({ label: '고유 효과', value: def.passive.label, color: '#9ee8c4' });
      description = def.description;
      if (this.mode === 'smithy') {
        const buying = this.shopTab === 'buy';
        const owned = gearCount(view.gear, shown.id);
        const maxed = buying && owned >= MAX_GEAR_STACK;
        const price = buying ? def.price ?? Infinity : def.sellPrice;
        enabled = buying ? view.inventory.gold >= price && !maxed : owned > 0 && def.sellPrice > 0;
        label = `${buying ? '구매' : '판매'}  ${price} G`;
        badge = `보유 ${owned}개`;
        specs.push({ label: buying ? '구매 가격' : '판매 가격', value: `${price.toLocaleString()} G`, color: enabled ? MENU_COLOR.gold : MENU_COLOR.danger });
        if (maxed) note = { text: `최대 보유 수량(${MAX_GEAR_STACK}개)에 도달했습니다.`, danger: true };
        else if (buying && !enabled) note = { text: '골드가 부족합니다.', danger: true };
      } else if (!entry && equipped) {
        badge = '착용 중';
        label = '장신구 해제';
      } else {
        badge = `장신구  ·  보유 ${gearCount(view.gear, shown.id)}개`;
        label = '장착';
        canRemove = this.equipmentView && !!equipped;
        if (equipped) {
          const current = GEAR[equipped];
          const changes = STAT_IDS.flatMap(id => {
            const diff = (def.stats[id] ?? 0) - (current.stats[id] ?? 0);
            return diff ? [`${STAT_INFO[id].short} ${diff > 0 ? '+' : '−'}${Math.abs(diff)}`] : [];
          });
          specs.push({ label: `교체 (${current.name})`, value: changes.length ? changes.join(' · ') : '능력치 변화 없음', color: changes.length ? '#b7e8a4' : MENU_COLOR.muted });
        }
      }
    }
    this.detailName.setFontSize(compact ? '18px' : '22px').setPosition(x + 88, y + (compact ? 9 : 18)).setWordWrapWidth(right - x - 102, true).setVisible(true);
    if (badge) this.detailBadge.setFontSize(compact ? '14px' : '15px').setText(badge).setColor(MENU_COLOR.gold).setPosition(x + 88, y + (compact ? 45 : 58)).setVisible(true);
    this.renderDetailBody(x, right, y, bottom, specs, description, note, !!label);
    if (!label) return;
    const buttonY = bottom - (compact ? 26 : 34), buttonH = compact ? 38 : 48;
    const buttonWidth = canRemove ? (right - x - 46) / 2 : right - x - 36;
    this.actionButton.setText(label);
    placeMenuButton(g, this.actionButton, x + 18 + buttonWidth / 2, buttonY, buttonWidth, buttonH, enabled ? 'primary' : 'disabled');
    if (canRemove) {
      this.secondButton.setText('현재 장신구 해제');
      placeMenuButton(g, this.secondButton, right - 18 - buttonWidth / 2, buttonY, buttonWidth, buttonH);
    }
  }

  private hideAll(): void {
    this.slotFxTween?.stop();
    this.slotFx.clear().setVisible(false);
    for (const o of [this.shade, this.panel, this.title, this.gold, this.status, this.closeButton, this.header, this.summaryTitle, this.respecButton,
      this.gridLabel, this.pageLabel, this.previous, this.next, this.detailName, this.detailBadge, this.detailText, this.detailNote, this.actionButton, this.secondButton,
      ...Object.values(this.tabs), ...Object.values(this.shopTabs), ...Object.values(this.bagFilterButtons),
      this.lightboxShade, this.lightboxFrame, this.lightboxImage, this.lightboxTitle, this.lightboxDesc, this.lightboxClose]) o.setVisible(false);
    for (const row of this.statRows) {
      row.icon.setVisible(false);
      for (const text of [row.name, row.tag, row.value, row.gain, row.plus]) text.setVisible(false);
      for (const p of row.preview) { p.label.setVisible(false); p.value.setVisible(false); }
    }
    for (const sp of this.detailSpecs) { sp.label.setVisible(false); sp.value.setVisible(false); }
    for (const slot of this.slots) {
      slot.icon.setVisible(false);
      slot.label.setVisible(false);
      slot.hit.setVisible(false);
      if (slot.hit.input) slot.hit.input.enabled = false;
    }
    for (const cell of this.cells) cell.setVisible(false);
    for (const name of this.cellNames) name.setVisible(false);
    for (const { label, value } of this.metrics) { label.setVisible(false); value.setVisible(false); }
    this.detailIcon.setVisible(false);
  }

  private text(content: string, size: number, color: string, bold = false): Phaser.GameObjects.Text {
    return menuText(this.scene, DEPTH + 3, content, size, color, bold);
  }

  private button(label: string, onTap: () => void): Phaser.GameObjects.Text {
    return menuButton(this.scene, DEPTH + 3, label, onTap);
  }
}

/** 방어구 네 부위 일치 행의 제목: 그 단계에서 외형도 바뀌면 알린다. */
function armorMatchLabel(stage: number): string {
  return `4부위 일치 (${rankLabel(stage)}${appearanceStage(stage) === stage ? ' · 외형' : ''})`;
}

/** 무기 승급의 외형 변화: 1·3·5단계에 닿을 때만 바뀌고, 아니면 다음 외형 단계를 알린다. */
function weaponAppearanceChange(rank: number, target: number): string {
  if (appearanceStage(target) > appearanceStage(rank)) return `${weaponAppearanceLabel(rank)} → ${weaponAppearanceLabel(target)}`;
  const next = nextAppearanceRank(target);
  return next === null ? '없음' : `없음 · 다음 외형 ${rankLabel(next)}`;
}
