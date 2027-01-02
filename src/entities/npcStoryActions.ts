import heinDrumUrl from '../assets/guild/effects/hein-drum.webp?url';
import heinDrum from '../assets/guild/effects/hein-drum-frames.json';
import jornSignalUrl from '../assets/characters/jorn/mirror-work.webp?url';
import jornSignalData from '../assets/characters/jorn/mirror-work-frames.json';
import noraSignalUrl from '../assets/characters/nora/sun-song.webp?url';
import noraSignalData from '../assets/characters/nora/sun-song-frames.json';
import irisSignalUrl from '../assets/characters/iris/shutter.webp?url';
import irisSignalData from '../assets/characters/iris/shutter-frames.json';
import masonInstallUrl from '../assets/characters/graben-mason/install-support.webp?url';
import masonInstallData from '../assets/characters/graben-mason/install-support-frames.json';
import masonCarryUrl from '../assets/characters/graben-mason/carry.webp?url';
import masonCarryData from '../assets/characters/graben-mason/carry-frames.json';
import pioSparUrl from '../assets/characters/pio/spar.webp?url';
import pioSparFrames from '../assets/characters/pio/spar-frames.json';
import stretcherKnightUrl from '../assets/characters/graven-knight/stretcher-pose.webp?url';
import rickPosesUrl from '../assets/characters/rick/story-poses.webp?url';
import rickPoses from '../assets/characters/rick/story-poses.json';
import kairenPlateauUrl from '../assets/characters/kairen/actions.webp?url';
import kairenPlateauData from '../assets/characters/kairen/actions-frames.json';
import kairenBraceUrl from '../assets/chapter13/old-mine/kairen-brace.webp?url';
import kairenBraceData from '../assets/chapter13/old-mine/kairen-brace-frames.json';
import kairenGravityUrl from '../assets/chapter15/kairen/gravity.webp?url';
import kairenGravityData from '../assets/chapter15/kairen/gravity-frames.json';
import noraMirrorUrl from '../assets/chapter15/village/nora-mirror-signal.webp?url';
import noraMirrorData from '../assets/chapter15/village/nora-mirror-signal-frames.json';
import supperActionsUrl from '../assets/chapter15/village/supper-actions.webp?url';
import supperActionsData from '../assets/chapter15/village/supper-actions-frames.json';
import jornNoraUrl from '../assets/chapter15/village/jorn-nora.webp?url';
import masonRestUrl from '../assets/characters/quarry-mason-4/rest.webp?url';
import masonRestData from '../assets/characters/quarry-mason-4/rest-frames.json';
import masonLimpUrl from '../assets/characters/quarry-mason-4/limp.webp?url';
import masonLimp from '../assets/characters/quarry-mason-4/limp-frames.json';
import gravenKnightUrl from '../assets/characters/graven-knight/actions.webp?url';
import gravenKnightData from '../assets/characters/graven-knight/actions-frames.json';
import irisActionUrl from '../assets/characters/iris/actions.webp?url';
import irisActionFrames from '../assets/characters/iris/actions-frames.json';
import lumieraActionUrl from '../assets/commanders/lumiera/actions.webp?url';
import lumieraActionFrames from '../assets/commanders/lumiera/actions-frames.json';

import rubbingUrl from '../assets/characters/vernel/tablet-rubbing.webp?url';
import rubbingData from '../assets/characters/vernel/tablet-rubbing-frames.json';
import bramMarkUrl from '../assets/chapter4/bram/shield-mark.webp?url';
import bramMark from '../assets/chapter4/bram/shield-mark-frames.json';
import type Phaser from 'phaser';
import type { NpcSkin } from '../world/npcs';
import rickDutyUrl from '../assets/chapter6/lit-night/rick-duty.webp?url';
import rickDuty from '../assets/chapter6/lit-night/rick-duty-frames.json';
import type { DialogueId } from '../story/dialogues';
import revealDieUrl from '../assets/chapter4/razen/reveal-die.webp?url';
import revealDie from '../assets/chapter4/razen/reveal-die-frames.json';
import bramDuel from '../assets/monsters/bram-duelist/animation_frames.json';
import bramAttackUrl from '../assets/monsters/bram-duelist/attack_cardinal.webp?url';
import bramDefenseUrl from '../assets/monsters/bram-duelist/defense-orders.webp?url';
import bramSkillsUrl from '../assets/monsters/bram-duelist/shove-shout-source.webp?url';
import bramOrdersUrl from '../assets/chapter4/bram/defense-orders.webp?url';
import bramOrders from '../assets/chapter4/bram/defense-orders-frames.json';
import refugeeShelterUrl from '../assets/chapter4/refugees/shelter.webp?url';
import refugeeShelter from '../assets/chapter4/refugees/shelter-frames.json';
import tomaPullUrl from '../assets/chapter4/main2/characters/toma/pull-cart.webp?url';
import tomaPull from '../assets/chapter4/main2/characters/toma/pull-cart-frames.json';
import ringUrl from '../assets/characters/bell-ringer/ring.webp?url';
import ringData from '../assets/characters/bell-ringer/ring-frames.json';
import bellowsUrl from '../assets/characters/toby/bellows.webp?url';
import bellowsData from '../assets/characters/toby/bellows-frames.json';
import cocoonUrl from '../assets/characters/toby/cocoon-512.webp?url';
import tobySleepwalkUrl from '../assets/characters/toby/sleepwalk.webp?url';
import tobySleepwalkData from '../assets/characters/toby/sleepwalk-frames.json';
import siaKnotUrl from '../assets/characters/sia/knot.webp?url';
import siaKnotData from '../assets/characters/sia/knot-frames.json';
import siaLanternUrl from '../assets/characters/sia/unlit-sky-lantern.webp?url';
import siaLanternData from '../assets/characters/sia/unlit-sky-lantern-frames.json';
import lineaRecoveryUrl from '../assets/characters/linea/recovery.webp?url';
import lineaRecoveryData from '../assets/characters/linea/recovery-frames.json';
import lineaCartUrl from '../assets/characters/linea/cart-seat.webp?url';
import lineaCartData from '../assets/characters/linea/cart-seat-frames.json';
import eilaTreatmentUrl from '../assets/characters/eila/treatment.webp?url';
import eilaTreatmentData from '../assets/characters/eila/treatment-frames.json';
import serenaCookingUrl from '../assets/characters/serena/cooking.webp?url';
import serenaCookingData from '../assets/characters/serena/cooking-frames.json';
import serenaPorridgeUrl from '../assets/characters/serena/wrap-porridge.webp?url';
import serenaPorridgeData from '../assets/characters/serena/wrap-porridge-frames.json';
import serenaNursingUrl from '../assets/characters/serena/nursing.webp?url';
import serenaNursingData from '../assets/characters/serena/nursing-frames.json';
import defenderRecoveryUrl from '../assets/characters/defender-recovery/recovery.webp?url';
import defenderRecoveryData from '../assets/characters/defender-recovery/recovery-frames.json';
import reliefUrl from '../assets/characters/village-relief/work.webp?url';
import reliefData from '../assets/characters/village-relief/work-frames.json';
import joanCocoonUrl from '../assets/characters/joan/cocoon-awaken.webp?url';
import joanCocoonData from '../assets/characters/joan/cocoon-awaken-frames.json';
import doranHammerUrl from '../assets/characters/doran/hammer.webp?url';
import doranHammerData from '../assets/characters/doran/hammer-frames.json';
import finnNightUrl from '../assets/characters/finn/night-watch.webp?url';
import finnNightData from '../assets/characters/finn/night-watch-frames.json';
import innRiverUrl from '../assets/characters/fog-innkeeper/river-wake.webp?url';
import innRiverData from '../assets/characters/fog-innkeeper/river-wake-frames.json';
import fisherDaughterUrl from '../assets/characters/fisher-daughter/testimony.webp?url';
import fisherDaughterData from '../assets/characters/fisher-daughter/testimony-frames.json';
import seatedPatientUrl from '../assets/characters/hospice-patient-seated/seated-rest.webp?url';
import seatedPatient from '../assets/characters/hospice-patient-seated/seated-rest-frames.json';
import mirelLettersUrl from '../assets/characters/mirel/read-letters.webp?url';
import mirelLetters from '../assets/characters/mirel/read-letters-frames.json';
import mirelRestUrl from '../assets/characters/mirel/spring-rest.webp?url';
import mirelRest from '../assets/characters/mirel/spring-rest-frames.json';
import mirelExhaustionUrl from '../assets/characters/mirel/combat-exhaustion.webp?url';
import mirelExhaustion from '../assets/characters/mirel/combat-exhaustion-frames.json';
import mirelTreatUrl from '../assets/chapter4/mirel/treat-patient.webp?url';
import mirelTreat from '../assets/chapter4/mirel/treat-patient-frames.json';
import magdaTreatmentUrl from '../assets/characters/magda/tend-patient.webp?url';
import magdaTreatment from '../assets/characters/magda/tend-patient-frames.json';
import herbalistUrl from '../assets/characters/herbalist-elder/tend-patient.webp?url';
import herbalistData from '../assets/characters/herbalist-elder/tend-patient-frames.json';

import joanStandUrl from '../assets/chapter2/rescue/joan/supported-stand.webp?url';
import joanStandData from '../assets/chapter2/rescue/joan/supported-stand-frames.json';
import fishingIdleUrl from '../assets/chapter2/fishing-elder/fish-idle.webp?url';
import fishingIdle from '../assets/chapter2/fishing-elder/fish-idle-frames.json';

import lowerPoleUrl from '../assets/characters/joan/lower-pole.webp?url';
import lowerPoleData from '../assets/characters/joan/lower-pole-frames.json';
import renMapUrl from '../assets/characters/razen/unfold-map.webp?url';
import renMapData from '../assets/characters/razen/unfold-map-frames.json';
import renCoinUrl from '../assets/characters/razen/coin-toss.webp?url';
import renCoinData from '../assets/characters/razen/coin-toss-frames.json';
import arinDrawingsUrl from '../assets/characters/arin/offer-drawings.webp?url';
import kayaCanteenUrl from '../assets/characters/kaya/campfire-canteen.webp?url';
import enokWristUrl from '../assets/characters/enok/check-wrist.webp?url';
import kayaAimUrl from '../assets/characters/kaya/bow-aim.webp?url';
import kayaBowUrl from '../assets/characters/kaya/bow-volley.webp?url';
import kayaBowData from '../assets/characters/kaya/bow-volley-frames.json';
import kayaSnareUrl from '../assets/characters/kaya/set-snare.webp?url';
import kayaSnareData from '../assets/characters/kaya/set-snare-frames.json';
import odelPetalUrl from '../assets/maps/pond-village/odel-petal-pickup.webp?url';
import odelPetalData from '../assets/maps/pond-village/odel-petal-pickup-frames.json';
import seatedPilgrimsUrl from '../assets/maps/pond-village/seated-pilgrims.webp?url';
import seatedPilgrimsData from '../assets/maps/pond-village/seated-pilgrims-frames.json';
import seatedVillagersUrl from '../assets/maps/pond-village/seated-villagers.webp?url';
import seatedVillagersData from '../assets/maps/pond-village/seated-villagers-frames.json';

// 사용하는 특수 동작 시트만 명시적으로 묶어, 개별 원본 프레임·걷기/대기 중복 시트가 번들에 딸려 들어오지 않게 한다.
const SPECIAL_URLS = import.meta.glob<string>([
  '../assets/characters/bell-ringer/{caught,head-bowed}.webp',
  '../assets/characters/bell-ringer-mother/bed-rest.webp',
  '../assets/characters/arin/show-scar.webp',
  '../assets/characters/dor/tend-fire.webp',
  '../assets/characters/enok/staff-return.webp',
  '../assets/characters/evan/{defense,oar-swing,rowing,mooring,rope-pull,cocoon-guard,reunion,riverbank}.webp',
  '../assets/characters/finn/kite-flight.webp',
  '../assets/characters/marta/{bell-repair,wax-earplugs}.webp',
  '../assets/characters/mill-apprentice/{bell-strike,head-bowed}.webp',
  '../assets/characters/morgan/{pole-row,work,bell-ring,confession,confession-kneel,boat-work}.webp',
], { eager: true, query: '?url', import: 'default' });
const SPECIAL_DATA = import.meta.glob<{ frames: StoryFrame[] }>([
  '../assets/characters/bell-ringer/{caught,head-bowed}-frames.json',
  '../assets/characters/bell-ringer-mother/bed-rest-frames.json',
  '../assets/characters/arin/show-scar-frames.json',
  '../assets/characters/dor/tend-fire-frames.json',
  '../assets/characters/enok/staff-return-frames.json',
  '../assets/characters/evan/{defense,oar-swing,rowing,mooring,rope-pull,cocoon-guard,reunion,riverbank}-frames.json',
  '../assets/characters/finn/kite-flight-frames.json',
  '../assets/characters/marta/{bell-repair,wax-earplugs}-frames.json',
  '../assets/characters/mill-apprentice/{bell-strike,head-bowed}-frames.json',
  '../assets/characters/morgan/{pole-row,work,bell-ring,confession,confession-kneel,boat-work}-frames.json',
], { eager: true, import: 'default' });

function specialAction(skin: NpcSkin, name: string, bodyHeight: number, loop = false): StoryAction {
  const base = `../assets/characters/${skin}/${name}`;
  return { key: `npc-${skin}-${name}`, url: SPECIAL_URLS[`${base}.webp`],
    frames: SPECIAL_DATA[`${base}-frames.json`].frames, fps: 3, bodyHeight, onTalk: 'pause', loop, deferred: true };
}

export interface StoryFrame { name: string; x: number; y: number; w: number; h: number; originX: number; originY: number }
export interface StoryAction {
  key: string; url: string; frames: StoryFrame[]; fps: number;
  /** 인물이 같은 비율로 섰을 때의 시트 픽셀 높이. 소품이나 투명 여백은 제외한다. */
  bodyHeight: number;
  /** 다인 시트를 누가 재생하든 같은 배율을 쓰도록 기준 인물의 월드 키를 지정한다. */
  referenceHeight?: number;
  onTalk: 'stop' | 'pause' | 'keep' | 'face'; dialogue?: DialogueId;
  flipX?: boolean;
  labelOffset?: number;
  /** 그림을 돌려 놓는 각도 (도) */
  angle?: number;
  activity?: string;
  loop?: boolean;
  deferred?: boolean;
  /** Frame index used while the NPC follows a scripted path. */
  scriptedWalkFrame?: number;
  /** 걸은 거리에 맞춰 반복하는 이야기 자세. */
  scriptedWalkCycle?: readonly number[];
  /** 아래·왼쪽·오른쪽·위 순서의 이야기용 방향별 걸음. */
  directionalWalk?: readonly (readonly number[])[];
}
export const SIA_UNLIT_LANTERN = 'unlit-sky-lantern';
const evanRiverbank = specialAction('evan', 'riverbank', 365);
const evanRopePull = specialAction('evan', 'rope-pull', 350);
const evanCocoonGuard = specialAction('evan', 'cocoon-guard', 350);
const EVAN_HEIGHT = 148;
const evanReunion = { ...specialAction('evan', 'reunion', 350), referenceHeight: EVAN_HEIGHT };
const joanSupportedStand = {
  key: 'npc-joan-supported-stand', url: joanStandUrl, frames: joanStandData.frames,
  fps: 0, bodyHeight: joanStandData.bodyHeight, referenceHeight: EVAN_HEIGHT, onTalk: 'keep', deferred: true,
} satisfies StoryAction;
const MORGAN_CONFESSION_BODY = 385;
const morganWork = specialAction('morgan', 'work', 345);
/** 시트의 칸마다 한 장짜리 동작(대화 중이나 정지 자세로 쓴다) */
function singleFrames(action: StoryAction): Record<string, StoryAction> {
  return Object.fromEntries(action.frames.map(frame => [frame.name, { ...action, frames: [frame], fps: 0 }]));
}
/** 누운 어머니 그림의 키 기준(px): 인물 키(def.height)를 이 픽셀에 맞춰 줄인다. */
const BED_REST_BODY = 400;
const bellCaught = specialAction('bell-ringer', 'caught', 350);
const pondSeated = (skin: NpcSkin, url: string, data: { frames: StoryFrame[] }): Record<string, StoryAction> => ({
  'pond-seated': {
    key: url === seatedPilgrimsUrl ? 'pond-seated-pilgrims' : 'pond-seated-villagers', url,
    frames: data.frames.filter(f => f.name === skin), fps: 0, bodyHeight: 350, labelOffset: 117, onTalk: 'keep', deferred: true,
  },
});

const kayaAim = { key: 'npc-kaya-aim', url: kayaAimUrl, frames: [
  { name: 'aim', x: 0, y: 0, w: 384, h: 384, originX: .5, originY: 352 / 384 },
], fps: 0, bodyHeight: 305, onTalk: 'keep' } as const;

const markedFrames = (key: string, url: string, data: { frames: StoryFrame[] }, bodyHeight: number) =>
  singleFrames({ key, url, frames: data.frames, fps: 0, bodyHeight, onTalk: 'keep' });

/** 대화용 2×2 원화는 모두 같은 발 기준선(512px 원본 셀의 445px)을 쓴다. */
function dialogueSheet(key: string, url: string, bodyHeight: number, names: readonly string[]) {
  const cell = 384;
  return markedFrames(key, url, { frames: names.map((name, i) => ({
    name, x: (i % 2) * cell, y: Math.floor(i / 2) * cell, w: cell, h: cell,
    originX: .5, originY: 445 / 512,
  })) }, bodyHeight);
}

function measuredPoses(key: string, url: string, frames: readonly (StoryFrame & { bodyHeight: number })[]) {
  return Object.fromEntries(frames.map(frame => [frame.name, {
    key, url, frames: [frame], fps: 0, bodyHeight: frame.bodyHeight, onTalk: 'keep' as const,
  }]));
}

const deserterUrls = import.meta.glob<string>('../assets/chapter4/caravan/deserters/*/surrender.webp', { eager: true, query: '?url', import: 'default' });
const deserterFrames = import.meta.glob<{ frames: StoryFrame[] }>('../assets/chapter4/caravan/deserters/*/surrender-frames.json',
  { eager: true, import: 'default' });

const supperPoses = measuredPoses('npc-sunlit-supper', supperActionsUrl, supperActionsData.frames);

const bramIdleHeight = Math.max(...bramDuel.frames
  .filter(frame => frame.animation === 'walk' && frame.pose === 0).map(frame => frame.h * frame.scale));

function bramCombatPoses(sheet: keyof typeof bramDuel.sheets, url: string) {
  const ratio = 900 / bramDuel.sheets[sheet].width;
  return measuredPoses(`npc-bram-${sheet.slice(0, -4)}`, url, bramDuel.frames.filter(f => f.sheet === sheet)
    .map(f => ({ ...f, x: Math.round(f.x * ratio), y: Math.round(f.y * ratio),
      w: Math.round((f.x + f.w) * ratio) - Math.round(f.x * ratio),
      h: Math.round((f.y + f.h) * ratio) - Math.round(f.y * ratio), bodyHeight: bramIdleHeight * ratio / f.scale })));
}

const rubbing = {
  key: 'npc-vernel-tablet-rubbing', url: rubbingUrl, bodyHeight: rubbingData.bodyHeight,
  fps: 4, onTalk: 'keep', deferred: true,
} as const;
const [prepareRubbing, rubDown, rubUp, holdPaper, liftPaper, rollPaper] = rubbingData.frames;

/** 카이렌이 왼쪽을 보고 누를 때 자세 이름 뒤에 붙인다 */
export const GRAVITY_LEFT = '-left';
const gravityPoses = (suffix: '' | typeof GRAVITY_LEFT): Record<string, StoryAction> => Object.fromEntries(kairenGravityData.frames.map(frame => [frame.name + suffix, {
  key: 'npc-kairen-gravity', url: kairenGravityUrl, frames: [suffix ? { ...frame, originX: 1 - frame.originX } : frame], fps: 0,
  bodyHeight: kairenGravityData.bodyHeight, onTalk: 'keep', flipX: !!suffix, deferred: true,
}]));

const ACTIONS: Partial<Record<NpcSkin, Record<string, StoryAction>>> = {
  kairen: {
    'kairen-offer-bowl': {
      ...supperPoses['kairen-offer-bowl']!,
      flipX: true,
    },
    ...Object.fromEntries(Object.entries(measuredPoses('npc-kairen-plateau', kairenPlateauUrl, kairenPlateauData.frames))
      .map(([name, action]) => [name, { ...action, flipX: true, scriptedWalkFrame: 0 }])),
    // 15장: 검을 짚고 무게를 모아 누른다. 그림은 오른쪽을 보므로 GRAVITY_LEFT가 붙은 이름은 뒤집어 쓴다.
    ...gravityPoses(''), ...gravityPoses(GRAVITY_LEFT),
    'ceiling-brace': {
      key: 'npc-kairen-ceiling-brace', url: kairenBraceUrl, bodyHeight: kairenBraceData.bodyHeight,
      frames: [kairenBraceData.frames[0]!, kairenBraceData.frames[1]!, kairenBraceData.frames[2]!, kairenBraceData.frames[1]!],
      fps: 2, onTalk: 'keep',
    },
  },
  'graben-mason': {
    'carry-support': {
      key: 'npc-graben-mason-carry', url: masonCarryUrl, frames: masonCarryData.frames,
      bodyHeight: masonCarryData.bodyHeight, fps: 0, onTalk: 'keep', deferred: true,
      directionalWalk: [[0, 1], [2, 3], [4, 5], [6, 7]],
    },
    'install-support': {
      key: 'npc-graben-mason-install', url: masonInstallUrl, frames: masonInstallData.frames,
      bodyHeight: masonInstallData.bodyHeight, fps: 5, loop: false, onTalk: 'keep', deferred: true,
    },
  },
  'quarry-mason-4': {
    ...markedFrames('npc-quarry-mason-4-rest', masonRestUrl, masonRestData, masonRestData.bodyHeight),
    limp: {
      key: 'npc-quarry-mason-4-limp', url: masonLimpUrl, frames: masonLimp.frames, bodyHeight: masonLimp.bodyHeight,
      fps: 0, onTalk: 'keep', deferred: true, scriptedWalkCycle: [0, 1, 2, 3],
    },
  },
  'graven-knight': {
    ...measuredPoses('npc-graven-knight-actions', gravenKnightUrl, gravenKnightData.frames),
    stretcher: {
      key: 'npc-graven-knight-stretcher', url: stretcherKnightUrl, fps: 0, bodyHeight: 512,
      frames: [{ name: 'stretcher', x: 0, y: 0, w: 512, h: 162, originX: 0.5, originY: 1 }],
      labelOffset: 56, onTalk: 'keep', deferred: true,
    },
    march: {
      key: 'npc-graven-knight-actions', url: gravenKnightUrl, fps: 0, bodyHeight: 300, onTalk: 'keep',
      frames: gravenKnightData.frames.filter(f => f.name.startsWith('march-')), scriptedWalkCycle: [1, 0, 2, 0],
    },
  },
  iris: {
    ...measuredPoses('npc-iris-actions', irisActionUrl, irisActionFrames.frames),
    ...measuredPoses('npc-iris-shutter', irisSignalUrl, irisSignalData.frames),
  },
  jorn: {
    'jorn-ladle': supperPoses['jorn-ladle']!,
    ...measuredPoses('npc-jorn-mirror', jornSignalUrl, jornSignalData.frames),
    // 15장 「꼬마 신호지기」 뒤: 노라와 나란히 서서 신호대를 본다
    'with-nora': {
      key: 'npc-jorn-with-nora', url: jornNoraUrl, frames: [{ name: 'with-nora', x: 0, y: 0, w: 366, h: 520, originX: 0.36, originY: 0.985 }],
      fps: 0, bodyHeight: 505, onTalk: 'keep', deferred: true,
    },
  },
  nora: {
    ...measuredPoses('npc-nora-mirror-signal', noraMirrorUrl, noraMirrorData.frames),
    'sun-song': {
      key: 'npc-nora-song', url: noraSignalUrl, frames: noraSignalData.frames,
      bodyHeight: noraSignalData.bodyHeight, fps: 3, onTalk: 'keep',
    },
  },
  lumiera: measuredPoses('npc-lumiera-actions', lumieraActionUrl, lumieraActionFrames.frames),
  ...Object.fromEntries((['a', 'b', 'c'] as const).map(letter => {
    const root = `../assets/chapter4/caravan/deserters/${letter}/surrender`;
    return [`deserter-${letter}`, markedFrames(`npc-deserter-${letter}-surrender`,
      deserterUrls[`${root}.webp`], deserterFrames[`${root}-frames.json`], 300)];
  })),
  vernel: {
    inspect: { key: 'npc-village-relief', url: reliefUrl,
      frames: reliefData.frames.filter(f => f.name.startsWith('vernel-inspect-')),
      fps: 1, bodyHeight: 380, labelOffset: 125, onTalk: 'pause', activity: '권속 흔적 조사 중' },
    rubbing: { ...rubbing, frames: [prepareRubbing, rubDown, rubUp, rubDown] },
    'rubbing-pause': { ...rubbing, frames: [holdPaper], fps: 0 },
    'rubbing-finish': { ...rubbing, frames: [liftPaper, rollPaper], fps: 2, loop: false },
  },
  razen: markedFrames('npc-razen-reveal-die', revealDieUrl, revealDie, revealDie.frames[0].bodyHeight),
  bram: {
    ...measuredPoses('npc-bram-shield-mark', bramMarkUrl, bramMark.frames),
    ...measuredPoses('npc-bram-orders', bramOrdersUrl, bramOrders.frames.slice(3)),
    ...bramCombatPoses('attack_cardinal.png', bramAttackUrl),
    ...bramCombatPoses('defense-orders.png', bramDefenseUrl),
    ...bramCombatPoses('shove-shout-source.png', bramSkillsUrl),
  },
  ...Object.fromEntries((['pio', 'hanna', 'orsa'] as const).map(skin => [skin,
    {
      ...measuredPoses('npc-refugee-shelter', refugeeShelterUrl,
        refugeeShelter.frames.filter(frame => frame.name.startsWith(`${skin}-`))
          .map(frame => ({ ...frame, bodyHeight: refugeeShelter.frames.find(f => f.name === `${skin}-wary`)!.bodyHeight }))),
      ...(skin === 'pio' ? Object.fromEntries(Object.entries(measuredPoses('npc-pio-spar', pioSparUrl, pioSparFrames.frames))
        .map(([name, action]) => [name, { ...action, deferred: true }])) : {}),
    },
  ])),
  toma: {
    'pull-cart': { key: 'npc-toma-pull-cart', url: tomaPullUrl, frames: tomaPull.frames,
      bodyHeight: tomaPull.bodyHeight, fps: 0, onTalk: 'keep', scriptedWalkCycle: [0, 1, 2, 1] },
  },
  arin: {
    ...singleFrames({ ...specialAction('arin', 'show-scar', 340), deferred: false }),
    ...dialogueSheet('npc-arin-drawings', arinDrawingsUrl, 202,
      ['drawings-held', 'drawings-open', 'drawings-offer', 'drawings-hold']),
  },
  enok: {
    ...singleFrames({ ...specialAction('enok', 'staff-return', 310), deferred: false }),
    ...pondSeated('enok', seatedPilgrimsUrl, seatedPilgrimsData),
    ...dialogueSheet('npc-enok-wrist', enokWristUrl, 236,
      ['wrist-rest', 'wrist-turn', 'wrist-check', 'wrist-settle']),
  },
  ...Object.fromEntries((['pilgrim-a', 'pilgrim-b'] as const).map(skin => [skin, pondSeated(skin, seatedPilgrimsUrl, seatedPilgrimsData)])),
  ...Object.fromEntries(([
    'pond-villager-a', 'pond-villager-b', 'pond-villager-c', 'pond-villager-d',
  ] as const).map(skin => [skin, pondSeated(skin, seatedVillagersUrl, seatedVillagersData)])),
  odel: {
    ...pondSeated('odel', seatedVillagersUrl, seatedVillagersData),
    ...markedFrames('npc-odel-petal', odelPetalUrl, odelPetalData, 298),
  },
  kaya: {
    ...dialogueSheet('npc-kaya-canteen', kayaCanteenUrl, 225,
      ['canteen-lap', 'canteen-feel', 'canteen-close', 'canteen-look']),
    'bow-aim': { ...kayaAim, frames: [...kayaAim.frames] },
    ...markedFrames('npc-kaya-volley', kayaBowUrl, kayaBowData, 305),
    ...markedFrames('npc-kaya-snare', kayaSnareUrl, kayaSnareData, 305),
  },
  ren: {
    ...markedFrames('npc-ren-map', renMapUrl, renMapData, 304),
    ...markedFrames('npc-ren-coin', renCoinUrl, renCoinData, 304),
  },
  ...Object.fromEntries(([
    ['herman', 'record', '피해 상황 기록 중'],
    ['merina', 'supplies', '구호 물품 정리 중'], ['rosetta', 'blankets', '담요 준비 중'],
  ] as const).map(([skin, name, activity]) => [skin, { [name]: {
    key: 'npc-village-relief', url: reliefUrl,
    frames: reliefData.frames.filter(f => f.name.startsWith(`${skin}-${name}-`)),
    fps: 1, bodyHeight: 304, onTalk: 'pause' as const, activity,
  } }])),
  ...Object.fromEntries((['ruan', 'teon', 'soldier'] as const).map(skin => [skin,
    { ...Object.fromEntries((skin === 'teon' ? ['sentry'] : skin === 'soldier' ? ['rest', 'repair'] : ['rest']).map(name => [name, {
      key: 'npc-defender-recovery', url: defenderRecoveryUrl,
      frames: defenderRecoveryData.frames.filter(f => f.name.startsWith(`${skin}-${name}-`)),
      fps: name === 'repair' ? 2 : 1, bodyHeight: skin === 'teon' ? 304 : 380,
      labelOffset: skin === 'teon' ? undefined : 125, onTalk: 'pause' as const,
    }])),
      ...(skin === 'teon' ? { 'guild-drum': { key: 'npc-hein-drum', url: heinDrumUrl, frames: heinDrum.frames,
        bodyHeight: heinDrum.bodyHeight, fps: 5, loop: false, onTalk: 'keep' as const, deferred: true } } : {}),
    }])),
  rick: {
    'oak-hide': {
      key: 'npc-rick-story', url: rickPosesUrl, frames: [rickPoses.frames[3]!],
      fps: 0, onTalk: 'keep', bodyHeight: rickPoses.bodyHeight, labelOffset: 105, deferred: true,
    },
    'return-walk': {
      key: 'npc-rick-story', url: rickPosesUrl, frames: rickPoses.frames.slice(0, 3),
      fps: 0, onTalk: 'keep', bodyHeight: rickPoses.bodyHeight, scriptedWalkCycle: [1, 2], deferred: true,
    },
    'rick-oil-can': { key: 'npc-rick-torch-duty', url: rickDutyUrl, frames: rickDuty.frames.slice(0, 4),
      fps: 0, onTalk: 'keep', bodyHeight: rickDuty.bodyHeight, deferred: true, flipX: true, scriptedWalkCycle: [1, 2, 3, 2] },
    ...Object.fromEntries(rickDuty.frames.slice(4).map(frame => [frame.name, {
      key: 'npc-rick-torch-duty', url: rickDutyUrl, frames: [frame], fps: 0,
      onTalk: 'keep' as const, bodyHeight: rickDuty.bodyHeight, deferred: true, flipX: true,
    }])),
  },
  'fishing-elder': {
    'fish-idle': { key: 'npc-fishing-elder-fish-idle', url: fishingIdleUrl, frames: fishingIdle.frames,
      fps: fishingIdle.fps, bodyHeight: 255, onTalk: 'stop', loop: fishingIdle.loop },
  },
  dor: { 'tend-fire': { ...specialAction('dor', 'tend-fire', 430, true), deferred: false, labelOffset: 118 } },
  evan: {
    defense: specialAction('evan', 'defense', 344),
    'oar-swing': specialAction('evan', 'oar-swing', 335),
    rowing: specialAction('evan', 'rowing', 380),
    mooring: specialAction('evan', 'mooring', 350),
    'rope-pull': evanRopePull,
    'cocoon-guard': evanCocoonGuard,
    reunion: evanReunion,
    riverbank: evanRiverbank,
    ...Object.fromEntries(evanRiverbank.frames.map(frame => [frame.name, {
      ...evanRiverbank, frames: [frame], fps: 0, deferred: frame.name !== 'riverbank-sit',
    }])),
    // 퀘스트 13~15 안개섬: 고치 앞에 무릎 꿇기·지키기·실에 묶임, 도르래 줄 당기기(되풀이), 재회
    ...singleFrames(evanCocoonGuard),
    ...singleFrames(evanReunion),
    'rope-pull-loop': { ...evanRopePull, loop: true, fps: 2, activity: '줄 당기는 중' },
  },
  morgan: {
    'pole-row': specialAction('morgan', 'pole-row', 350),
    work: morganWork,
    'bell-ring': specialAction('morgan', 'bell-ring', 350),
    confession: specialAction('morgan', 'confession', MORGAN_CONFESSION_BODY),
    'confession-kneel': specialAction('morgan', 'confession-kneel', MORGAN_CONFESSION_BODY),
    // 퀘스트 11 뒤 강가에서 배 이음매를 손본다(점검 → 쐐기 준비 → 두드리기 → 확인을 되풀이).
    'boat-work': { ...specialAction('morgan', 'boat-work', 390, true), fps: 2, activity: '배 손질 중' },
    // 퀘스트 14: 들보의 고리를 쐐기로 고정하고 줄을 묶는다(되풀이). 한 자세씩도 쓴다.
    'work-loop': { ...morganWork, loop: true, fps: 2, activity: '종 고정 중' },
    ...singleFrames(morganWork),
  },
  marta: {
    'bell-repair': specialAction('marta', 'bell-repair', 350),
    'wax-earplugs': specialAction('marta', 'wax-earplugs', 350),
  },
  'mill-apprentice': {
    'bell-strike': specialAction('mill-apprentice', 'bell-strike', 340),
    'head-bowed': specialAction('mill-apprentice', 'head-bowed', 350),
  },
  // 서브 7 "약값": 침대에 누워 쉬는 어머니(침대는 실내 그림의 것), 돌아와 고개를 숙이는 아들.
  'bell-ringer-mother': { 'bed-rest': { ...specialAction('bell-ringer-mother', 'bed-rest', BED_REST_BODY), onTalk: 'keep' } },
  doran: {
    ...measuredPoses('npc-doran-hammer', doranHammerUrl, doranHammerData.frames
      .map(frame => ({ ...frame, name: `forge-${frame.name}`, bodyHeight: doranHammerData.bodyHeight }))),
    hammer: { key: 'npc-doran-hammer', url: doranHammerUrl, frames: doranHammerData.frames,
      fps: doranHammerData.fps, bodyHeight: doranHammerData.bodyHeight, onTalk: 'pause' },
  },
  serena: {
    ...Object.fromEntries(['nurse-left', 'nurse-right', 'wring-cloth'].map(name => [name, {
      key: 'npc-serena-nursing', url: serenaNursingUrl,
      frames: serenaNursingData.frames.filter(f => f.name.startsWith(name === 'wring-cloth' ? 'cloth-' : 'nurse-')),
      fps: 2, bodyHeight: name === 'wring-cloth' ? 304 : 380, onTalk: 'pause' as const,
      flipX: name === 'nurse-right', labelOffset: name === 'wring-cloth' ? undefined : 125,
    }])),
    'cook-at-hearth': {
      key: 'npc-serena-cooking', url: serenaCookingUrl, frames: serenaCookingData.frames,
      fps: serenaCookingData.fps, bodyHeight: serenaCookingData.bodyHeight, onTalk: 'face', deferred: true,
    },
    'wrap-porridge': {
      key: 'npc-serena-wrap-porridge', url: serenaPorridgeUrl, frames: serenaPorridgeData.frames,
      fps: serenaPorridgeData.fps, bodyHeight: serenaPorridgeData.bodyHeight, onTalk: 'keep', loop: false, deferred: true,
    },
  },
  eila: Object.fromEntries(['treat-left', 'treat-right', 'mix-herbs'].map(name => [name, {
    key: 'npc-eila-treatment', url: eilaTreatmentUrl,
    frames: eilaTreatmentData.frames.filter(f => f.name.startsWith(name === 'mix-herbs' ? 'mix-' : 'treat-')),
    fps: 2, bodyHeight: 304, onTalk: 'pause' as const, flipX: name === 'treat-right',
  }])),
  sia: {
    ...singleFrames({ key: 'npc-sia-knot', url: siaKnotUrl, frames: siaKnotData.frames, fps: 0,
      bodyHeight: siaKnotData.bodyHeight, onTalk: 'keep' }),
    [SIA_UNLIT_LANTERN]: {
      key: 'npc-sia-unlit-sky-lantern', url: siaLanternUrl, frames: siaLanternData.frames,
      fps: 0, bodyHeight: siaLanternData.bodyHeight, onTalk: 'keep', deferred: true, scriptedWalkFrame: 1,
    },
  },
  linea: {
    ...Object.fromEntries(lineaRecoveryData.frames.map(frame => [frame.name, {
      key: 'npc-linea-recovery', url: lineaRecoveryUrl, frames: [frame], fps: 0,
      bodyHeight: frame.name === 'journal' ? 650 : 385, onTalk: 'keep' as const,
    }])),
    // 손수레의 오른쪽 자세를 뒤집어 왼쪽에도 쓴다. 수레 바닥 기준점은 모든 프레임에서 같다.
    ...Object.fromEntries(lineaCartData.frames.flatMap(frame => {
      const action = { key: 'npc-linea-cart-seat', url: lineaCartUrl, frames: [frame], fps: 0,
        bodyHeight: lineaCartData.bodyHeight, onTalk: 'keep' as const, labelOffset: 128, deferred: true };
      if (frame.name === 'cart-seat' || frame.name === 'cart-seat-brace') {
        const left = frame.name.replace('cart-seat', 'cart-seat-left');
        return [[frame.name, action], [left, { ...action, flipX: true }]];
      }
      return [[frame.name, action]];
    })),
    // 자기 집의 세로 침대에 잠든 모습: 치유소에서 누운 그림을 머리가 베개 쪽으로 가게 돌린다.
    asleep: {
      key: 'npc-linea-recovery', url: lineaRecoveryUrl, frames: lineaRecoveryData.frames.filter(f => f.name === 'unconscious'), fps: 0,
      bodyHeight: 385, onTalk: 'keep' as const, angle: 58,
    },
  },
  // 퀘스트 6 "밤의 종소리": 핀의 밤샘(솜 끼고 깨어 있기 → 시온 깨우기 → 아버지가 간 쪽 가리키기 → 아버지 끌어안기),
  // 물가에서 깨어나는 여관 주인(깨어남 → 발이 물에 빠짐 → 뒤로 물러섬 → 정신 차림). 한 자세씩 쓴다.
  // 몸 높이는 서 있는 자세(핀 warn-father, 여관 주인 river-awake)의 발바닥~머리끝 픽셀이다.
  // `-left`는 좌우를 뒤집은 그림이다(여관 안에서 왼쪽 아래 문으로 나가는 아버지를 가리킬 때).
  finn: { ...Object.fromEntries(finnNightData.frames.flatMap(frame => [false, true].map(flipX => [`${frame.name}${flipX ? '-left' : ''}`, {
    key: 'npc-finn-night-watch', url: finnNightUrl, frames: [frame], fps: 0, bodyHeight: 346, onTalk: 'keep' as const, flipX,
  }]))), 'kite-flight': specialAction('finn', 'kite-flight', 346, true),
    // 서브 9 "다시 나는 연": 연 날리기 동안 줄의 상태에 따라 한 자세씩 (준비·풀기·당기기·버티기)
    ...Object.fromEntries(Object.entries(singleFrames(specialAction('finn', 'kite-flight', 346))).map(([name, action]) => [name, { ...action, onTalk: 'keep' as const }])) },
  'fog-innkeeper': Object.fromEntries(innRiverData.frames.map(frame => [frame.name, {
    key: 'npc-fog-innkeeper-river-wake', url: innRiverUrl, frames: [frame], fps: 0, bodyHeight: 329, onTalk: 'keep' as const,
  }])),
  // 퀘스트 7 "사라진 다섯"의 증인: 어부의 딸(아버지의 찌를 쥐고 이야기한다), 약초 가게 할머니(찻잔을 준비한다).
  // 몸 높이는 서 있는 자세의 발바닥~머리끝 픽셀(350)이다.
  'fisher-daughter': Object.fromEntries(fisherDaughterData.frames.map(frame => [frame.name, {
    key: 'npc-fisher-daughter-testimony', url: fisherDaughterUrl, frames: [frame], fps: 0, bodyHeight: 350, onTalk: 'keep' as const,
  }])),
  'herbalist-elder': Object.fromEntries(herbalistData.frames.map(frame => [frame.name, {
    key: 'npc-herbalist-elder-tend', url: herbalistUrl, frames: [frame], fps: 0, bodyHeight: 350, onTalk: 'keep' as const,
  }])),
  'hospice-patient-seated': {
    'seated-rest': { key: 'npc-hospice-patient-seated-rest', url: seatedPatientUrl, frames: seatedPatient.frames,
      fps: 0.6, bodyHeight: seatedPatient.bodyHeight, labelOffset: 118, onTalk: 'pause', loop: true, deferred: true },
  },
  // 5장 메인 1: 치유원 마당에서 앉은 환자에게 손을 얹는 미렐 (무릎을 꿇고 오른쪽을 본다)
  mirel: {
    ...measuredPoses('npc-mirel-read-letters', mirelLettersUrl, mirelLetters.frames),
    'combat-exhaustion': { key: 'npc-mirel-combat-exhaustion', url: mirelExhaustionUrl, frames: mirelExhaustion.frames,
      fps: 2, bodyHeight: mirelExhaustion.bodyHeight, onTalk: 'keep', deferred: true },
    'spring-rest': { key: 'npc-mirel-spring-rest', url: mirelRestUrl, frames: mirelRest.frames,
      fps: 0, bodyHeight: mirelRest.bodyHeight, labelOffset: 118, onTalk: 'keep', deferred: true },
    'treat-patient': { key: 'npc-mirel-treat', url: mirelTreatUrl, frames: mirelTreat.frames,
      fps: 1.5, bodyHeight: mirelTreat.frames[0]!.bodyHeight, onTalk: 'keep', loop: true, deferred: true, activity: '치료 중' },
    // 10장 메인 2: 밤새 리네아를 치료한 뒤 침상 곁에서 무릎을 꿇고 숨을 고르는 미렐 (침상 쪽인 왼쪽을 본다)
    'ward-care': { key: 'npc-mirel-combat-exhaustion', url: mirelExhaustionUrl, frames: mirelExhaustion.frames,
      fps: 0.9, bodyHeight: mirelExhaustion.bodyHeight, flipX: true, labelOffset: 118, onTalk: 'keep', loop: true, deferred: true, activity: '밤샘 치료 뒤 쉬는 중' },
  },
  magda: {
    'tend-patient': { key: 'npc-magda-tend', url: magdaTreatmentUrl, frames: magdaTreatment.frames,
      fps: 2, bodyHeight: magdaTreatment.bodyHeight, onTalk: 'keep', loop: false },
  },
  'bell-ringer': {
    caught: bellCaught,
    'head-bowed': { ...specialAction('bell-ringer', 'head-bowed', 372), onTalk: 'keep' },
    // 대화 중에는 게임 시계가 멈춰 애니메이션이 넘어가지 않으므로, 대사마다 한 자세씩 보여 준다(퀘스트 8).
    ...Object.fromEntries(bellCaught.frames.map(frame => [frame.name, { ...bellCaught, frames: [frame], fps: 0 }])),
    ring: { key: 'npc-bell-ringer-ring', url: ringUrl, frames: ringData.frames, fps: ringData.fps, bodyHeight: 296, onTalk: 'stop' },
  },
  joan: {
    ...singleFrames({ ...evanReunion, onTalk: 'keep' }),
    ...markedFrames('npc-joan-pole', lowerPoleUrl, lowerPoleData, 334),
    'lower-pole': { key: 'npc-joan-pole', url: lowerPoleUrl, frames: lowerPoleData.frames, fps: 3,
      bodyHeight: 334, onTalk: 'keep', loop: false },
    // 퀘스트 15: 에반에게 부축받아 일어서는 조안(두 사람이 한 그림). 대화마다 한 자세씩.
    'supported-stand': { ...joanSupportedStand, frames: joanSupportedStand.frames.slice(0, 1) },
    ...Object.fromEntries(Object.entries(singleFrames(joanSupportedStand)).map(([name, action]) => [`stand-${name}`, action])),
    cocoon: { key: 'npc-joan-cocoon-awaken', url: joanCocoonUrl, frames: joanCocoonData.frames.slice(0, 1),
      fps: 0, bodyHeight: 305, labelOffset: 157, onTalk: 'keep' },
    awaken: { key: 'npc-joan-cocoon-awaken', url: joanCocoonUrl, frames: joanCocoonData.frames,
      fps: 3, bodyHeight: 305, labelOffset: 157, onTalk: 'keep', loop: false },
  },
  toby: {
    bellows: { key: 'npc-toby-bellows', url: bellowsUrl, frames: bellowsData.frames, fps: 3, bodyHeight: 430, onTalk: 'pause' },
    sleepwalk: { key: 'npc-toby-sleepwalk', url: tobySleepwalkUrl, frames: tobySleepwalkData.frames,
      fps: tobySleepwalkData.fps, bodyHeight: tobySleepwalkData.bodyHeight, onTalk: 'keep' },
    cocoon: { key: 'npc-toby-cocoon', url: cocoonUrl, frames: [{ name: 'cocoon', x: 0, y: 0, w: 283, h: 512, originX: 0.5, originY: 0.99 }],
      fps: 0, bodyHeight: 430, onTalk: 'keep', dialogue: 'toby-cocoon' },
  },
};
export function npcStoryAction(skin: NpcSkin, name: string): StoryAction | undefined {
  const actions = ACTIONS[skin];
  return actions && Object.hasOwn(actions, name) ? actions[name] : undefined;
}
export function preloadNpcStoryActions(scene: Phaser.Scene, skin: NpcSkin, preview = false, requested?: ReadonlySet<string>): void {
  const actions = Object.entries(ACTIONS[skin] ?? {}).filter(([name, action]) =>
    !action.deferred || preview || requested?.has(name));
  for (const action of new Map(actions.map(([, a]) => [a.key, a])).values()) {
    if (!scene.textures.exists(action.key)) scene.load.image(action.key, action.url);
  }
}
export function registerNpcStoryActions(scene: Phaser.Scene, skin: NpcSkin): void {
  for (const action of Object.values(ACTIONS[skin] ?? {})) {
    if (!scene.textures.exists(action.key)) continue;
    const texture = scene.textures.get(action.key);
    for (const f of action.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
  }
}
