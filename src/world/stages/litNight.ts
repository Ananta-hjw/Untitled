// 6장 메인 4 「불 켜진 밤」의 연출 (story/litNight.ts): 횃불 셋, 북쪽 길로 드나드는 사람, 밤에 막히는 광장 길, 불러낼 짐승의 그림.
import type Phaser from 'phaser';
import torchStandUrl from '../../assets/chapter6/lit-night/torch-stand.webp?url';
import clawMarksUrl from '../../assets/chapter6/lit-night/wall-claw-marks.webp?url';
import brokenPotUrl from '../../assets/chapter6/lit-night/broken-pot.webp?url';
import tippedPotUrl from '../../assets/chapter6/lit-night/tipped-pot.webp?url';
import { DEPTH_LIGHTING } from '../../config';
import { FLAME_ART, FLAME_FRAME_MS, FLAME_FRAMES, preloadFlames } from '../../combat/flameArt';
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadNpcs } from '../../entities/Npc';
import { chapterNpcs } from '../../story/chapterOne';
import { RICK } from '../../story/forestVoice';
import { BEAST_WAVES, NORTH_WALL_TRACE_X, TORCHES, litNight, litNightStep, rickOnDuty, torchLit, torchesStand } from '../../story/litNight';
import { drawOnce } from '../chapterOneArt';
import { MAPS } from '../maps';
import { NPCS } from '../npcs';
import { VILLAGE_EDGE } from '../villagePerimeter';
import type { StageDefinition } from './MapStage';

const ART = { stand: 'night-torch-stand', flame: FLAME_ART, glow: 'night-torch-glow' } as const;
/** 불꽃 그림이 놓이는 높이 (기름 그릇의 가운데) */
const FLAME_Y = -112;
const RICK_DUTY_ART = { ...RICK, storyAction: 'rick-oil-can' };
const TRACES = [
  { key: 'night-wall-claw-marks', url: clawMarksUrl, x: NORTH_WALL_TRACE_X, y: VILLAGE_EDGE.north - 36, width: 68, depth: VILLAGE_EDGE.north + 1 },
  { key: 'night-broken-pot', url: brokenPotUrl, x: NORTH_WALL_TRACE_X + 93, y: VILLAGE_EDGE.north + 156, width: 78 },
  { key: 'night-tipped-pot', url: tippedPotUrl, x: NORTH_WALL_TRACE_X + 147, y: VILLAGE_EDGE.north + 183, width: 57 },
] as const;

/** 밤 그늘 위에 얹는 불빛 (길드 습격의 밤도 쓴다) */
export const NIGHT_GLOW = ART.glow;
export function drawNightGlow(scene: Phaser.Scene): void {
  drawOnce(scene, ART.glow, 256, 256, g => {
    const light = g.createRadialGradient(128, 128, 6, 128, 128, 126);
    light.addColorStop(0, 'rgba(255,196,110,0.75)');
    light.addColorStop(0.45, 'rgba(255,150,60,0.28)');
    light.addColorStop(1, 'rgba(255,130,40,0)');
    g.fillStyle = light;
    g.fillRect(0, 0, 256, 256);
  });
}

/** 받침과 불꽃은 따로 놓고 빛은 밤 그늘 위에 합성한다. */
function preloadTorch(scene: Phaser.Scene): void {
  if (!scene.textures.exists(ART.stand)) scene.load.image(ART.stand, torchStandUrl);
  preloadFlames(scene);
  drawNightGlow(scene);
}

/** 횃불 하나: 받침, 흔들리는 불꽃, 땅에 번지는 빛. 게임 시계로 흔들린다. */
class Torch {
  private readonly stand: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly flame: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly phaseMs: number) {
    this.stand = scene.add.image(x, y, ART.stand).setOrigin(0.5, 1).setScale(0.5).setDepth(y);
    this.flame = scene.add.image(x, y + FLAME_Y, ART.flame, 0)
      .setOrigin(0.5, 1).setScale(0.5).setDepth(y + 1).setVisible(false);
    // 밤 그늘 위에 얹어야 둘레가 밝아진다.
    this.glow = scene.add.image(x, y - 60, ART.glow).setBlendMode('ADD').setDepth(DEPTH_LIGHTING + 1).setVisible(false);
  }

  set lit(lit: boolean) {
    this.flame.setVisible(lit);
    this.glow.setVisible(lit);
  }

  update(now: number, night: boolean): void {
    if (!this.flame.visible) return;
    const elapsed = now + this.phaseMs;
    const frame = Math.floor(elapsed / FLAME_FRAME_MS) % FLAME_FRAMES;
    if (Number(this.flame.frame.name) !== frame) this.flame.setFrame(frame);
    const t = elapsed / 1000;
    this.glow.setScale((night ? 2.9 : 1.1) + Math.sin(t * 6.3) * 0.06).setAlpha(night ? 0.9 : 0.35);
  }

  destroy(): void {
    for (const part of [this.stand, this.glow, this.flame]) part.destroy();
  }
}

/** 마을 북쪽: 횃불과 사람들, 밤의 짐승 */
export const LIT_NIGHT_STAGE: StageDefinition = {
  id: 'lit-night',
  active: quests => (litNightStep(quests) ?? Infinity) < Infinity,
  preload(scene) {
    preloadTorch(scene);
    for (const { key, url } of TRACES) if (!scene.textures.exists(key)) scene.load.image(key, url);
    preloadNpcs(scene, [RICK_DUTY_ART, ...NPCS.filter(n => ['teon', 'vernel', 'ruan'].includes(n.id))]);
    preloadMonsters(scene, Object.values(BEAST_WAVES).flat());
  },
  create(ctx) {
    const torches: Torch[] = [];
    const traces = TRACES.map(trace => {
      const { x, y, key, width } = trace;
      const image = ctx.scene.add.image(x, y, key).setOrigin(.5, 'depth' in trace ? .5 : 1);
      return image.setScale(width / image.width).setDepth('depth' in trace ? trace.depth : y);
    });
    let placed = false;
    return {
      sync(quests) {
        const step = litNightStep(quests);
        for (const trace of traces) trace.setVisible(step !== undefined && step < Infinity);
        if (torchesStand(quests) && torches.length === 0) {
          torches.push(...TORCHES.map((p, i) => new Torch(ctx.scene, p.x, p.y, i * FLAME_FRAME_MS)));
          ctx.setObstacles(TORCHES.map(p => ({ x: p.x, y: p.y - 6, rx: 24, ry: 11 })));
        }
        torches.forEach((torch, i) => { torch.lit = torchLit(quests, i); });
        const rick = ctx.npcById(RICK.id), duty = rickOnDuty(quests);
        if (rick && rick.currentStoryAction !== duty?.action) rick.setStoryAction(duty?.action);
        if (!placed && !ctx.previewing && step === 4 && rick && duty) {
          rick.placeAt(duty.at.x - 24, duty.at.y + 120);
          rick.walkTo([duty.at]);
        }
        // 처음 부를 때는 맵이 사람을 이미 세워 둔 뒤다. 그 뒤로는 이야기에 새로 들어온 사람만 광장 쪽 길에서 걸어온다.
        if (ctx.previewing || !placed) { placed = true; return; }
        for (const def of chapterNpcs(MAPS[ctx.mapId].npcs, quests, ctx.mapId)) {
          if (ctx.npcById(def.id)) continue;
          const npc = ctx.addNpc(def);
          // 함께 싸우던 테온은 싸우던 자리에서 돌아선다(GameScene.syncGuestCompanion).
          if (def.id === 'teon') continue;
          npc.placeAt(def.x - 60, def.y + 260);
          npc.walkTo([{ x: def.x, y: def.y }]);
        }
      },
      update(now) { for (const torch of torches) torch.update(now, litNight(ctx.quests)); },
      exitBlock: (_exit, quests) => litNight(quests) ? '짐승이 내려오는 동안에는 북쪽 길을 비울 수 없어' : undefined,
      hint: quests => {
        const step = litNightStep(quests) ?? 0;
        return litNight(quests) ? '마을 북쪽 · 횃불 곁에서 짐승을 쫓아내세요' : step >= 4 && step <= 6 ? '마을 북쪽 · 해가 지기 전에 횃불을 켜세요' : undefined;
      },
      destroy() {
        for (const torch of torches) torch.destroy();
        for (const trace of traces) trace.destroy();
      },
    };
  },
};

const TRAINING_CREW = [RICK.id, 'guard-plaza-west', 'guard-plaza-east'];

/** 로웬 광장: 루안이 병사들을 모으면 릭과 순찰 병사 둘이 수련장으로 걸어온다. */
export const LIT_NIGHT_TRAINING: StageDefinition = {
  id: 'lit-night-training',
  active: quests => (litNightStep(quests) ?? Infinity) <= 3,
  preload(scene) { preloadNpcs(scene, [RICK_DUTY_ART]); },
  create(ctx) {
    let placed = false;
    return {
      sync(quests) {
        const rick = ctx.npcById(RICK.id), action = rickOnDuty(quests)?.action;
        if (rick && rick.currentStoryAction !== action) rick.setStoryAction(action);
        if (ctx.previewing || !placed) { placed = true; return; }
        const defs = chapterNpcs(MAPS[ctx.mapId].npcs, quests, ctx.mapId);
        for (const id of TRAINING_CREW) {
          const def = defs.find(n => n.id === id), npc = ctx.npcById(id);
          if (!npc) continue;
          if (!def) {
            ctx.removeNpc(npc);
            continue;
          }
          if (def.wander !== undefined || (npc.def.x === def.x && npc.def.y === def.y)) continue;
          const { x, y } = npc;
          ctx.removeNpc(npc);
          const moved = ctx.addNpc(def);
          moved.placeAt(x, y);
          moved.walkTo([{ x: def.x, y: def.y }]);
        }
      },
    };
  },
};
