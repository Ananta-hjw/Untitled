// 6장 「바람 쐬는 날」의 손수레 밀기 (규칙은 story/cartRide.ts, 화면은 world/CartRideStage.ts).
// 길가의 사람들을 세우고 놀이를 돌린 뒤, 리네아의 한마디까지 듣고 퀘스트에 알린다. 화면 UI와 카메라, 사람을 돌려준다.
import { Npc } from '../../../entities/Npc';
import type { InspectSpot } from '../../../story/quests';
import { CART_RIDE_SPOT, GREETINGS, HERO_BY_CART, greeterDef, rideEndLines } from '../../../story/lineaOuting';
import type { HandcartArt } from '../../../world/cartArt';
import { CartRideStage, type CartRideHost } from '../../../world/CartRideStage';
import type { CutsceneHost } from './Cutscenes';
import { hideScreenUi, restoreScreenUi, type Hideable } from './screenUi';

/** 연출이 쓰는 것(CutsceneHost) 말고 놀이만 더 빌리는 장면의 일 */
export interface CartRideTools extends Pick<CartRideHost, 'strideHero' | 'jolt' | 'greet'> {
  /** 리네아의 집 앞에 세워 둔 손수레 (world/stages/lineaOuting.ts) */
  readonly cart: HandcartArt | undefined;
  inspected(spot: InspectSpot): void;
}

export class CartRide {
  /** 지금 떠 있는 놀이 화면 */
  stage?: CartRideStage;
  private hidden: Hideable[] = [];
  private bystanders: Npc[] = [];
  private greeters: Npc[] = [];

  constructor(private readonly host: CutsceneHost, private readonly tools: CartRideTools) {}

  start(): void {
    const { host, tools } = this, linea = host.npcById('linea'), { cart } = tools;
    if (!linea || !cart || this.stage) return;
    host.clearAttackInput();
    host.stopJoystick();
    host.clearCallouts();
    this.hidden = hideScreenUi(host.scene, host.shade);
    linea.setQuestMarker(undefined);
    this.bystanders = host.npcs.filter(n => n !== linea && n.visible);
    for (const other of this.bystanders) other.setVisible(false);
    // 장면의 사람 목록에는 넣지 않는다: 놀이가 끝나면 사라진다.
    this.greeters = GREETINGS.map((greeting, i) => new Npc(host.scene, greeterDef(greeting, i)));
    this.stage = new CartRideStage({
      scene: host.scene, cart, linea, greeters: this.greeters,
      strideHero: (x, y, speed, ms) => tools.strideHero(x, y, speed, ms),
      jolt: () => tools.jolt(), greet: () => tools.greet(),
      end: jolts => this.finish(jolts),
    });
  }

  private finish(jolts: number | undefined): void {
    // 도중에 그만두면 시온도 수레도 집 앞으로 돌아온다(refreshQuests가 무대를 다시 맞춘다).
    if (jolts === undefined) {
      this.host.hero.placeAt(HERO_BY_CART.x, HERO_BY_CART.y);
      this.close();
      return;
    }
    this.stage?.hidePanel();
    this.host.say(rideEndLines(jolts), () => {
      this.close();
      this.tools.inspected(CART_RIDE_SPOT);
    });
  }

  private close(): void {
    const { host } = this;
    this.stage?.destroy();
    this.stage = undefined;
    for (const greeter of this.greeters) greeter.destroy();
    this.greeters = [];
    restoreScreenUi(this.hidden);
    this.hidden = [];
    for (const other of this.bystanders) if (other.active) other.setVisible(true);
    this.bystanders = [];
    host.scene.cameras.main.startFollow(host.hero, false, 0.12, 0.12, 0, host.cameraOffsetY);
    host.clearAttackInput();
    host.resume();
    host.refreshQuests();
  }
}
