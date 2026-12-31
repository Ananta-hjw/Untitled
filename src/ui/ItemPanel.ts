import Phaser from 'phaser';
import { itemIcon } from './itemIcons';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { ITEMS, ITEM_IDS, MAX_STACK, MAX_GOLD, SHOP_STOCK, canUse, countOf, itemEffectText, type Inventory, type ItemId, type ShopId, type UseStatus } from '../items/inventory';

const DEFAULT_USE_STATUS: UseStatus = { hp: 1, maxHp: 1, slowed: false, internalDamage: 0 };

/** 한 쪽에 보여 주는 줄 수. 물건이 더 많으면 ◀ ▶로 넘긴다. */
const ROWS_PER_PAGE = 3;
const SHOP_TITLE: Record<ShopId, string> = {
  merina: '메리나의 잡화점', fern: '페른의 수레', willow: '버들목 역참 여행 물품', 'white-spring': '하얀 샘 순례 용품점', graben: '그라벤 종탑 잡화점',
};

interface ItemRow {
  icon: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  note: Phaser.GameObjects.Text;
  stock: Phaser.GameObjects.Text;
  button: Phaser.GameObjects.Text;
  action?: PanelAction;
  enabled: boolean;
}
export interface PanelAction { type: 'use' | 'buy' | 'sell'; id: ItemId }

/** 구매·판매를 구분하고 거래 결과를 화면 안에서 확인한다. 열린 동안 게임은 멈춘다. */
export class ItemPanel {
  private readonly scene: Phaser.Scene;
  private readonly onAction: (action: PanelAction) => void;
  private readonly onClose: () => void;
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly gold: Phaser.GameObjects.Text;
  private readonly empty: Phaser.GameObjects.Text;
  private readonly closeButton: Phaser.GameObjects.Text;
  private readonly buyTab: Phaser.GameObjects.Text;
  private readonly sellTab: Phaser.GameObjects.Text;
  private readonly status: Phaser.GameObjects.Text;
  private readonly prevButton: Phaser.GameObjects.Text;
  private readonly nextButton: Phaser.GameObjects.Text;
  private readonly rows: ItemRow[] = [];
  private shop: ShopId = 'merina';
  private page = 0;
  private pages = 1;
  private open = false;
  private mode: 'bag' | 'shop' = 'bag';
  private tab: 'buy' | 'sell' = 'buy';
  private inventory!: Inventory;
  private useStatus: UseStatus = DEFAULT_USE_STATUS;
  private visibleRows = 0;
  private width = 0;

  constructor(scene: Phaser.Scene, onAction: (action: PanelAction) => void, onClose: () => void) {
    this.scene = scene;
    this.onAction = onAction;
    this.onClose = onClose;
    this.shade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x080604, 0.72)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI + 40).setInteractive();
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 41);
    this.title = menuText(scene, DEPTH_UI + 42, '', 32, MENU_COLOR.ink, true).setOrigin(0, 0.5);
    this.gold = menuText(scene, DEPTH_UI + 42, '', 24, MENU_COLOR.gold, true).setOrigin(1, 0.5);
    this.empty = menuText(scene, DEPTH_UI + 42, '', 23, MENU_COLOR.muted).setOrigin(0.5).setAlign('center').setLineSpacing(14);
    this.status = menuText(scene, DEPTH_UI + 42, '', 19, MENU_COLOR.muted).setOrigin(0, 0.5);
    this.closeButton = menuButton(scene, DEPTH_UI + 42, '닫기', () => this.close(), 21);
    this.buyTab = menuButton(scene, DEPTH_UI + 42, '구매', () => this.switchTab('buy'), 21);
    this.sellTab = menuButton(scene, DEPTH_UI + 42, '판매', () => this.switchTab('sell'), 21);
    this.prevButton = menuButton(scene, DEPTH_UI + 42, '◀', () => this.turnPage(-1), 21);
    this.nextButton = menuButton(scene, DEPTH_UI + 42, '▶', () => this.turnPage(1), 21);
    for (let i = 0; i < ROWS_PER_PAGE; i++) {
      const row: ItemRow = {
        icon: itemIcon(scene, 'slime-gel').setDepth(DEPTH_UI + 42),
        name: menuText(scene, DEPTH_UI + 42, '', 24, MENU_COLOR.ink, true).setOrigin(0, 0.5),
        note: menuText(scene, DEPTH_UI + 42, '', 19, MENU_COLOR.muted).setOrigin(0, 0.5),
        stock: menuText(scene, DEPTH_UI + 42, '', 16, MENU_COLOR.faint).setOrigin(0, 0.5),
        button: menuButton(scene, DEPTH_UI + 42, '', () => { if (row.action) this.onAction(row.action); }, 20),
        enabled: false,
      };
      this.rows.push(row);
    }
    this.setVisible(false);
  }

  get isOpen(): boolean { return this.open; }

  /** 가방 또는 상점을 연다. 상점마다 파는 물건이 다르다(SHOP_STOCK). */
  show(mode: 'bag' | 'shop', inventory: Inventory, shop: ShopId = 'merina', status?: UseStatus): void {
    this.mode = mode;
    this.shop = shop;
    this.tab = 'buy';
    this.page = 0;
    this.open = true;
    if (status) this.useStatus = status;
    this.setVisible(true);
    this.setStatus(mode === 'shop' ? '한 번 누를 때마다 1개씩 거래합니다.' : '사용할 물품을 선택하세요.');
    this.refresh(inventory, this.useStatus);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.setVisible(false);
    this.onClose();
  }

  setStatus(message: string, error = false): void {
    this.status.setText(message).setColor(error ? MENU_COLOR.danger : MENU_COLOR.gold);
  }

  private turnPage(by: number): void {
    const page = Math.max(0, Math.min(this.pages - 1, this.page + by));
    if (!this.open || page === this.page) return;
    this.page = page;
    this.refresh(this.inventory);
  }

  private switchTab(tab: 'buy' | 'sell'): void {
    if (!this.open || tab === this.tab) return;
    this.tab = tab;
    this.page = 0;
    this.setStatus(tab === 'buy' ? '한 번 누를 때마다 1개씩 구매합니다.' : '한 번 누를 때마다 1개씩 판매합니다.');
    this.refresh(this.inventory);
  }

  refresh(inventory: Inventory, status?: UseStatus): void {
    if (!this.open) return;
    this.inventory = inventory;
    if (status) this.useStatus = status;
    const all = this.mode === 'shop' && this.tab === 'buy'
      ? SHOP_STOCK[this.shop]
      : ITEM_IDS.filter(id => countOf(inventory, id) > 0 && (this.mode !== 'shop' || (ITEMS[id].sellPrice > 0 && ITEMS[id].kind !== 'keepsake')));
    this.pages = Math.max(1, Math.ceil(all.length / ROWS_PER_PAGE));
    this.page = Math.min(this.page, this.pages - 1);
    const ids = all.slice(this.page * ROWS_PER_PAGE, (this.page + 1) * ROWS_PER_PAGE);
    this.visibleRows = ids.length;
    this.rows.forEach((row, i) => {
      const id = ids[i];
      for (const object of [row.icon, row.name, row.note, row.stock, row.button]) object.setVisible(!!id);
      row.action = undefined;
      row.enabled = false;
      if (!id) { row.button.disableInteractive(); return; }
      const def = ITEMS[id], count = countOf(inventory, id);
      const type = this.mode === 'bag' ? 'use' : this.tab;
      const full = type === 'buy' && count >= MAX_STACK;
      const short = type === 'buy' && inventory.gold < def.price!;
      const capped = type === 'sell' && inventory.gold + def.sellPrice > MAX_GOLD;
      const usable = type !== 'use' || def.kind === 'consumable';
      const ready = type !== 'use' || (usable && canUse(id, this.useStatus));
      const enabled = usable && ready && !full && !short && !capped;
      const reason = type === 'use' && usable && !ready
        ? (this.useStatus.hp <= 0 ? '사용 불가' : def.cures === 'rally' ? '회복할 내상 없음' : '해제할 상태 없음')
        : '';
      row.enabled = enabled;
      row.icon.setFrame(id).setDisplaySize(82, 82);
      row.name.setText(def.name);
      row.note.setText(itemEffectText(id));
      row.stock.setText(full ? `보유 ${count} / ${MAX_STACK}개 · 가방이 가득 찼어요`
        : short ? `보유 ${count}개 · 골드 ${(def.price! - inventory.gold).toLocaleString()} G 부족`
        : capped ? `보유 ${count}개 · 골드 보관 한도에 도달해요`
        : reason ? `보유 ${count}개 · ${reason}`
        : `보유 ${count}개${type === 'sell' ? ` · 1개당 ${def.sellPrice} G` : ''}`)
        .setColor(full || short || capped ? MENU_COLOR.danger : MENU_COLOR.faint);
      row.button.setText(type === 'buy' ? `구매 ${def.price} G` : type === 'sell' ? `판매 ${def.sellPrice} G` : !usable ? (def.kind === 'keepsake' ? '기념품' : '재료') : ready ? '1개 사용' : reason);
      if (enabled) row.action = { type, id };
    });
    this.title.setText(this.mode === 'bag' ? '가방' : SHOP_TITLE[this.shop]);
    this.gold.setText(`보유 골드  ${inventory.gold.toLocaleString()} G`);
    this.empty.setText(this.mode === 'shop' ? '판매할 물품이 없어요.\n모험에서 얻은 재료를 가져와 주세요.' : '가방이 비어 있어요.\n잡화점에서 필요한 물품을 준비해 보세요.').setVisible(ids.length === 0);
    this.place();
  }

  layout(width: number): void {
    this.width = width;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);
    if (this.open) this.place();
  }

  private place(): void {
    const width = this.width || this.scene.scale.gameSize.width;
    const panelWidth = Math.min(1000, width - 64), left = (width - panelWidth) / 2, top = 40, height = 640;
    const g = this.panel;
    drawMenuFrame(g, left, top, panelWidth, height);
    g.lineStyle(1, 0x574737).lineBetween(left + 30, top + 82, left + panelWidth - 30, top + 82);
    this.title.setPosition(left + 32, top + 46);
    this.gold.setPosition(left + panelWidth - 32, top + 46);
    if (this.mode === 'shop') {
      placeMenuButton(g, this.buyTab, left + 122, top + 122, 180, 52, this.tab === 'buy' ? 'selected' : 'quiet');
      placeMenuButton(g, this.sellTab, left + 314, top + 122, 180, 52, this.tab === 'sell' ? 'selected' : 'quiet');
    } else {
      this.buyTab.setVisible(false);
      this.sellTab.setVisible(false);
    }
    if (this.pages > 1) {
      placeMenuButton(g, this.prevButton, left + panelWidth - 156, top + 122, 76, 52, this.page > 0 ? 'quiet' : 'disabled');
      placeMenuButton(g, this.nextButton, left + panelWidth - 68, top + 122, 76, 52, this.page < this.pages - 1 ? 'quiet' : 'disabled');
    } else {
      this.prevButton.setVisible(false);
      this.nextButton.setVisible(false);
    }
    this.empty.setPosition(width / 2, top + 336);
    this.rows.forEach((row, i) => {
      const y = top + 228 + i * 114;
      if (i < this.visibleRows) {
        drawMenuCard(g, left + 24, y - 50, panelWidth - 48, 102, false);
        g.fillStyle(0x181411).fillRoundedRect(left + 38, y - 41, 82, 82, 8);
        g.lineStyle(1, 0x6d5841).strokeRoundedRect(left + 38, y - 41, 82, 82, 8);
        row.icon.setPosition(left + 79, y);
        row.name.setPosition(left + 140, y - 26);
        row.note.setPosition(left + 140, y + 4);
        row.stock.setPosition(left + 140, y + 32);
        placeMenuButton(g, row.button, left + panelWidth - 134, y, 192, 62, row.enabled ? 'primary' : 'disabled');
      } else {
        row.button.setVisible(false);
      }
    });
    g.lineStyle(1, 0x574737).lineBetween(left + 30, top + 544, left + panelWidth - 30, top + 544);
    this.status.setPosition(left + 32, top + 588).setWordWrapWidth(panelWidth - 250);
    placeMenuButton(g, this.closeButton, left + panelWidth - 112, top + 588, 156, 54, 'quiet');
  }

  private setVisible(visible: boolean): void {
    for (const o of [this.shade, this.panel, this.title, this.gold, this.closeButton, this.status]) o.setVisible(visible);
    if (!visible) {
      this.buyTab.setVisible(false);
      this.sellTab.setVisible(false);
      this.prevButton.setVisible(false);
      this.nextButton.setVisible(false);
      this.empty.setVisible(false);
      for (const row of this.rows) for (const o of [row.icon, row.name, row.note, row.stock, row.button]) o.setVisible(false);
    }
  }
}
