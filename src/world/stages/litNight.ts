// 6장 메인 4 「불 켜진 밤」의 연출 (story/litNight.ts): 횃불 셋, 북쪽 길로 드나드는 사람, 밤에 막히는 광장 길, 불러낼 짐승의 그림.
import type Phaser from 'phaser';
import { DEPTH_LIGHTING } from '../../config';
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadNpcs } from '../../entities/Npc';
import { chapterNpcs } from '../../story/chapterOne';
import { RICK } from '../../story/forestVoice';
import { BEAST_WAVES, TORCHES, litNight, litNightStep, torchLit, torchesStand } from '../../story/litNight';
import { drawOnce } from '../chapterOneArt';
import { MAPS } from '../maps';
import { NPCS } from '../npcs';
import type { StageDefinition } from './MapStage';

const ART = { stand: 'night-torch-stand', glow: 'night-torch-glow' } as const;
/** 불꽃 그림이 놓이는 높이 (기름 그릇의 가운데) */
const FLAME_Y = -112;

/** 세 발 받침과 기름 그릇, 둘레를 밝히는 빛 (전용 그림이 생기기 전까지 쓰는 코드 그림) */
function drawTorch(scene: Phaser.Scene): void {
  drawOnce(scene, ART.stand, 120, 260, g => {
    const pole = (x: number) => {
      for (const [width, color] of [[17, '#24170c'], [9, '#7a4f29']] as const) {
        g.beginPath(); g.moveTo(60, 62); g.lineTo(x, 248); g.lineWidth = width; g.strokeStyle = color; g.stroke();
      }
    };
    pole(16); pole(104); pole(60);
    g.beginPath(); g.moveTo(30, 178); g.lineTo(90, 178); g.lineWidth = 9; g.strokeStyle = '#4a3423'; g.stroke();
    g.beginPath(); g.moveTo(14, 34); g.lineTo(106, 34); g.lineTo(84, 82); g.lineTo(36, 82); g.closePath();
    g.fillStyle = '#4b525c'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#1d1712'; g.stroke();
    g.beginPath(); g.ellipse(60, 34, 46, 12, 0, 0, Math.PI * 2); g.fillStyle = '#2b2018'; g.fill(); g.stroke();
  });
  drawOnce(scene, ART.glow, 256, 256, g => {
    const light = g.createRadialGradient(128, 128, 6, 128, 128, 126);
    light.addColorStop(0, 'rgba(255,196,110,0.75)');
    light.addColorStop(0.45, 'rgba(255,150,60,0.28)');
    light.addColorStop(1, 'rgba(255,130,40,0)');
    g.fillStyle = light;
    g.fillRect(0, 0, 256, 256);
  });
}

/** 횃불 하나: 받침, 흔들리는 불꽃, 땅에 번지는 빛. 게임 시계로 흔들린다. */
class Torch {
  private readonly stand: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly flame: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly x: number, private readonly y: number, private readonly phase: number) {
    this.stand = scene.add.image(x, y, ART.stand).setOrigin(0.5, 0.96).setScale(0.5).setDepth(y);
    this.flame = scene.add.graphics().setPosition(x, y + FLAME_Y).setDepth(y + 1).setVisible(false);
    // 밤 그늘 위에 얹어야 둘레가 밝아진다.
    this.glow = scene.add.image(x, y - 60, ART.glow).setBlendMode('ADD').setDepth(DEPTH_LIGHTING + 1).setVisible(false);
  }

  set lit(lit: boolean) {
    this.flame.setVisible(lit);
    this.glow.setVisible(lit);
  }

  update(now: number, night: boolean): void {
    if (!this.flame.visible) return;
    const t = now / 1000 + this.phase, sway = Math.sin(t * 7) * 4 + Math.sin(t * 11.3) * 2, tall = 40 + Math.sin(t * 9.1) * 5;
    const g = this.flame.clear();
    for (const [color, width, height] of [[0xe2531c, 21, 1], [0xff9a2e, 15, 0.76], [0xffe08a, 8, 0.48]] as const) {
      g.fillStyle(color, 0.95).fillEllipse(0, -4, width * 2, width * 1.1);
      g.fillTriangle(-width, -6, width, -6, sway * height, -tall * height - 6);
    }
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
    drawTorch(scene);
    preloadNpcs(scene, [RICK, ...NPCS.filter(n => ['teon', 'vernel', 'ruan'].includes(n.id))]);
    preloadMonsters(scene, Object.values(BEAST_WAVES).flat());
  },
  create(ctx) {
    const torches: Torch[] = [];
    let placed = false;
    return {
      sync(quests) {
        if (torchesStand(quests) && torches.length === 0) {
          torches.push(...TORCHES.map((p, i) => new Torch(ctx.scene, p.x, p.y, i * 1.7)));
          ctx.setObstacles(TORCHES.map(p => ({ x: p.x, y: p.y - 6, rx: 24, ry: 11 })));
        }
        torches.forEach((torch, i) => { torch.lit = torchLit(quests, i); });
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
      destroy() { for (const torch of torches) torch.destroy(); },
    };
  },
};

const TRAINING_CREW = [RICK.id, 'guard-plaza-west', 'guard-plaza-east'];

/** 로웬 광장: 루안이 병사들을 모으면 릭과 순찰 병사 둘이 수련장으로 걸어온다. */
export const LIT_NIGHT_TRAINING: StageDefinition = {
  id: 'lit-night-training',
  active: quests => (litNightStep(quests) ?? Infinity) <= 3,
  create(ctx) {
    let placed = false;
    return {
      sync(quests) {
        if (ctx.previewing || !placed) { placed = true; return; }
        const defs = chapterNpcs(MAPS[ctx.mapId].npcs, quests, ctx.mapId);
        for (const id of TRAINING_CREW) {
          const def = defs.find(n => n.id === id), npc = ctx.npcById(id);
          if (!def || !npc || def.wander !== undefined || (npc.def.x === def.x && npc.def.y === def.y)) continue;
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
