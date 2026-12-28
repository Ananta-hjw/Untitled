import type Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../../../config';
import { npcStoryAction, type StoryAction } from '../../../entities/npcStoryActions';
import type { NpcId } from '../../../world/npcs';
import type { CampfireLine, CampfireTalkId } from '../../../story/campfireTalks';
import { HOME_BED_SPOT, REST_POINTS, restKindForMap, type RestPointId } from '../../../story/restPoints';
import { PASS_FIRE } from '../../../world/eastPass';
import { POND_FIRE } from '../../../world/pondVillage';
import { CAMP_FIRE } from '../../../world/refugeeCamp';
import { FORK_SHELTER } from '../../../world/whiteSpringFork';
import type { MapId, Point } from '../../../world/maps';
import { RestFigure, type RestCue } from '../../RestStage';

import joanUrl from '../../../assets/characters/joan/campfire.webp?url';
import joanFrames from '../../../assets/characters/joan/campfire-frames.json';
import bramUrl from '../../../assets/characters/bram/campfire.webp?url';
import bramFrames from '../../../assets/characters/bram/campfire-frames.json';
import lampUrl from '../../../assets/effects/campfire/oil-lamp.webp?url';

import { NORTH_RUINS, RUINS_CAMPFIRE } from '../../../world/northRuins';
import { GORGE_FIRE } from '../../../world/pilgrimGorge';
import { GRABEN_CAMP, GRABEN_CAMP_FIRE } from '../../../world/grabenCamp';

const JOAN = { key: 'campfire-joan-pose', url: joanUrl, ...joanFrames };
const BRAM = { key: 'campfire-bram-pose', url: bramUrl, ...bramFrames };
// 현장에 배우가 없는 대화에서도 같은 월드 키를 쓴다.
const PARTNER_HEIGHT: Partial<Record<NpcId, number>> = { joan: 142, bram: 158, dor: 144, kaya: 140, odel: 140 };
const LAMP = 'campfire-oil-lamp';
const LIGHT = 'campfire-light';
const FIRES: Partial<Record<RestPointId, Point>> = {
  shelter: PASS_FIRE, 'pond-village': POND_FIRE, 'refugee-camp': CAMP_FIRE, 'white-spring-fork': FORK_SHELTER, 'north-ruins': RUINS_CAMPFIRE, 'pilgrim-gorge': GORGE_FIRE, [GRABEN_CAMP]: GRABEN_CAMP_FIRE,
};

export function campfirePartner(id: CampfireTalkId): NpcId | undefined {
  switch (id) {
    case 'joan-why': case 'joan-lamp': return 'joan';
    case 'bram-stance': case 'graben-camp-bram': return 'bram';
    case 'dor-fire': return 'dor';
    case 'kaya-awake': return 'kaya';
    case 'odel-dream': return 'odel';
  }
}

/**
 * 모닥불 전용 4칸 시트는 핵심 동료·주연(조안·브람·향후 엘라 등)에게만 제작한다.
 * 조연·쉼터 NPC는 새 모닥불 시트를 그리지 않고 기존 동작 시트를 재사용하거나 대사·초상화만으로 진행한다.
 */
function partnerArt(id: NpcId | undefined): Pick<StoryAction, 'key' | 'url' | 'frames' | 'bodyHeight'> | undefined {
  switch (id) {
    case 'joan': return JOAN;
    case 'bram': return BRAM;
    case 'dor': return npcStoryAction('dor', 'tend-fire');
    case 'kaya': return npcStoryAction('kaya', 'canteen-lap');
    case 'odel': return npcStoryAction('odel', 'pond-seated');
  }
}

export function preloadCampfireArt(scene: Phaser.Scene, map: MapId): void {
  const rest = restKindForMap(map);
  if (!rest) return;
  const load = (key: string, url: string) => {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  };
  if (rest !== 'camp') load(LAMP, lampUrl);
  if (map !== 'pond-village' && map !== 'refugee-camp' && map !== 'white-spring-fork' && map !== NORTH_RUINS) load(JOAN.key, JOAN.url);
  if (map === 'refugee-camp' || map === GRABEN_CAMP) load(BRAM.key, BRAM.url);
  if (map === 'pond-village') {
    for (const id of ['kaya', 'odel'] as const) {
      const art = partnerArt(id);
      if (art) load(art.key, art.url);
    }
  }
}

interface VisibleActor { visible: boolean; setVisible(visible: boolean): void }
export interface CampfireView {
  readonly hero: VisibleActor & Point;
  readonly partner?: VisibleActor & { readonly def: { readonly height: number } };
  readonly armorStage: number;
  sound(cue: RestCue): void;
  followHero(): void;
  walkable(x: number, y: number): boolean;
}

/** 불빛은 피부나 옷 원화에 구워 넣지 않고, 모든 쉼터에서 재사용하는 투명 광원으로 그린다. */
function registerLight(scene: Phaser.Scene): void {
  if (scene.textures.exists(LIGHT)) return;
  const texture = scene.textures.createCanvas(LIGHT, 128, 128)!;
  const ctx = texture.getContext();
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,188,105,0.62)');
  gradient.addColorStop(.38, 'rgba(239,132,52,0.30)');
  gradient.addColorStop(1, 'rgba(195,80,40,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  texture.refresh();
}

/** 대사와 선택지 사이에도 살아 있는 한 장면. 전투 시계와 캐릭터의 실제 위치는 그대로 둔다. */
export class CampfireStage {
  private readonly figure: RestFigure;
  private readonly other?: Phaser.GameObjects.Image;
  private readonly otherArt?: NonNullable<ReturnType<typeof partnerArt>>;
  private readonly objects: Phaser.GameObjects.GameObject[];
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly sparks: Phaser.GameObjects.Graphics;
  private readonly fire: Point;
  private readonly outdoor: boolean;
  private readonly partnerId?: NpcId;
  private readonly hidden: { actor: VisibleActor; visible: boolean }[] = [];
  private elapsed = 0;
  private lineAt = 0;
  private nextCrackle = 2700;
  private gesture?: CampfireLine['gesture'];
  private speaking = false;
  private seated = false;
  private resting = false;

  constructor(private readonly scene: Phaser.Scene, point: RestPointId, id: CampfireTalkId, private readonly view: CampfireView) {
    const rest = REST_POINTS[point];
    const at = rest.kind === 'seat' ? { x: HOME_BED_SPOT.x, y: HOME_BED_SPOT.y - 12 }
      : rest.kind === 'camp' ? rest.at : { x: view.hero.x, y: view.hero.y };
    const fire = FIRES[point];
    this.outdoor = !!fire;
    this.partnerId = campfirePartner(id);
    const left = fire ? at.x > fire.x
      : !!this.partnerId && !view.walkable(at.x + 135, at.y) && view.walkable(at.x - 135, at.y);
    const side = left ? -1 : 1;
    this.fire = fire ?? { x: at.x + 62 * side, y: at.y - 7 };
    this.figure = new RestFigure(scene, rest.kind === 'seat' ? 'seat' : 'camp', view.armorStage);
    this.figure.pose(0);
    this.figure.image.setName('campfire-hero').setPosition(at.x, at.y).setDepth(at.y + 1).setFlipX(left);
    this.hidden.push({ actor: view.hero, visible: view.hero.visible });
    view.hero.setVisible(false);

    this.otherArt = partnerArt(this.partnerId);
    const partnerHeight = view.partner?.def.height ?? (this.partnerId && PARTNER_HEIGHT[this.partnerId]);
    if (this.otherArt && partnerHeight && scene.textures.exists(this.otherArt.key)) {
      const { key, frames, bodyHeight } = this.otherArt;
      const texture = scene.textures.get(key);
      for (const frame of frames) if (!texture.has(frame.name)) texture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
      const peer = fire ? { x: fire.x + 106 * side, y: fire.y + 30 } : { x: at.x + 135 * side, y: at.y + 5 };
      const frame = frames[0]!;
      this.other = scene.add.image(peer.x, peer.y, key, frame.name)
        .setOrigin(frame.originX, frame.originY).setDepth(peer.y + 1).setName('campfire-partner')
        .setScale(partnerHeight / bodyHeight).setFlipX((this.partnerId === 'dor' || this.partnerId === 'odel' || this.partnerId === 'joan') !== left);
      if (view.partner) {
        this.hidden.push({ actor: view.partner, visible: view.partner.visible });
        view.partner.setVisible(false);
      }
    }

    registerLight(scene);
    this.shade = scene.add.rectangle(0, 0, scene.scale.gameSize.width, VIEW_HEIGHT, 0x111b30, 0)
      .setOrigin(0).setDepth(DEPTH_UI - 12).setScrollFactor(0).setName('campfire-shade');
    this.glow = scene.add.image(this.fire.x, this.fire.y - 20, LIGHT).setDepth(this.fire.y - 36).setName('campfire-light');
    this.sparks = scene.add.graphics().setDepth(this.fire.y + 130).setName('campfire-embers');
    this.objects = [this.shade, this.glow, this.sparks, this.figure.image];
    if (this.other) this.objects.push(this.other);
    if (!this.outdoor && scene.textures.exists(LAMP)) {
      const lamp = scene.add.image(this.fire.x, this.fire.y, LAMP).setOrigin(.5, 1).setDepth(this.fire.y)
        .setName('campfire-lamp');
      lamp.setScale(33 / lamp.width);
      this.objects.push(lamp);
    }
    scene.cameras.main.stopFollow().pan((at.x + (this.other?.x ?? this.fire.x)) / 2, at.y + 39, 460, 'Sine.easeInOut', true);
    view.sound(this.outdoor ? 'fire' : 'room');
    this.update(0);
  }

  layout(): void { this.shade.setSize(this.scene.scale.gameSize.width, VIEW_HEIGHT); }

  line(line: CampfireLine): void {
    this.lineAt = this.elapsed;
    this.gesture = line.gesture;
    this.speaking = line.portrait === this.partnerId;
    if (this.gesture === 'tend-fire' || this.gesture === 'stir-fire') this.view.sound('fire');
    this.drawPartner();
  }

  waitForAnswer(): void {
    this.gesture = 'look';
    this.drawPartner();
  }

  /** 쉬기 연출은 같은 자리에서 앉아 있는 시온을 이어서 그린다. */
  handoff(): boolean {
    this.resting = true;
    this.figure.image.setVisible(false);
    return this.figure.image.flipX;
  }

  update(step: number): void {
    this.elapsed += step;
    const t = this.elapsed;
    if (!this.resting) {
      const seated = t >= 370;
      if (seated !== this.seated || !seated) this.figure.pose(seated ? 2 : t < 135 ? 0 : 1);
      this.seated = seated;
      this.drawPartner();
      if (this.outdoor && t >= this.nextCrackle) {
        this.nextCrackle = t + 3200;
        this.view.sound('fire');
      }
    }
    this.shade.setFillStyle(0x111b30, (this.outdoor ? .32 : .24) * Math.min(1, t / 390));
    const flicker = .92 + .05 * Math.sin(t / 120) + .03 * Math.sin(t / 57);
    this.glow.setDisplaySize(this.outdoor ? 332 : 185, this.outdoor ? 194 : 120).setAlpha(flicker);
    this.drawSparks();
  }

  private drawPartner(): void {
    const other = this.other;
    if (!other || !this.otherArt) return;
    const t = this.elapsed - this.lineAt;
    let pose = 0;
    if (this.partnerId === 'joan') {
      pose = this.gesture === 'look-down' ? 2 : this.gesture === 'look' ? 1
        : this.gesture === 'settle' ? 0 : this.speaking ? 3 : 1;
    } else if (this.partnerId === 'bram') {
      pose = this.speaking ? 2 : (this.gesture === 'stir-fire' || this.gesture === 'tend-fire') ? 3 : Math.floor(t / 470) % 2;
    } else if (this.partnerId === 'dor' && this.gesture === 'tend-fire') {
      pose = t < 210 ? 1 : t < 490 ? 2 : 3;
    }
    const frame = this.otherArt.frames[pose]!;
    if (other.frame.name !== frame.name) other.setFrame(frame.name).setOrigin(frame.originX, frame.originY);
  }

  private drawSparks(): void {
    const g = this.sparks.clear();
    if (!this.outdoor) return;
    const tending = (this.gesture === 'tend-fire' || this.gesture === 'stir-fire') && this.elapsed - this.lineAt < 920;
    const count = tending ? 9 : 4;
    for (let i = 0; i < count; i++) {
      const life = ((this.elapsed + i * 217) % 1030) / 1030;
      g.fillStyle(i % 2 ? 0xffbf72 : 0xffe0a3, (1 - life) * .82)
        .fillCircle(this.fire.x + (i % 3 - 1) * 11 + Math.sin(i * 5 + life * 4) * life * 18,
          this.fire.y - 39 - life * (tending ? 83 : 50), i % 2 ? 1.7 : 1.15);
    }
  }

  destroy(restore = true): void {
    for (const object of this.objects) if (object.scene) object.destroy();
    if (!restore) return;
    for (const { actor, visible } of this.hidden) actor.setVisible(visible);
    this.scene.cameras.main.panEffect.reset();
    this.view.followHero();
  }
}
