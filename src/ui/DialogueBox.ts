import { SPARROW_ILLUSTRATIONS } from '../world/stages/chapterSixteenArt';
import jornPortrait from '../assets/characters/jorn/dialogue-768.webp?url';
import noraPortrait from '../assets/characters/nora/dialogue-768.webp?url';
import sealedParcelUrl from '../assets/chapter14/parcel-sealed.webp?url';
import openParcelUrl from '../assets/chapter14/parcel-open.webp?url';
import notebookUrl from '../assets/chapter14/scout-notebook.webp?url';
import fatherLetterUrl from '../assets/chapter14/jorn-letter.webp?url';
import writingDeskUrl from '../assets/chapter14/writing-desk.webp?url';
import soupNoteUrl from '../assets/chapter14/soup-note.webp?url';
import sunVillagerAPortrait from '../assets/characters/sun-villager-a/dialogue-768.webp?url';
import sunVillagerBPortrait from '../assets/characters/sun-villager-b/dialogue-768.webp?url';
import parcelStrangerPortrait from '../assets/characters/parcel-stranger/dialogue-768.webp?url';
import clawMarksUrl from '../assets/chapter13/effects/claw-marks.webp?url';
import { GRABEN_ILLUSTRATIONS, preloadGrabenIllustrations } from '../world/grabenDetailArt';
import { SIGNED_RULES, STAMPED_ORDER } from '../world/stages/chapterFifteenArt';
import rickPortrait from '../assets/characters/rick/dialogue-768.webp?url';
import { iconKey } from './icons';
import orsaPortrait from '../assets/characters/orsa/dialogue-768.webp?url';
import hannaPortrait from '../assets/characters/hanna/dialogue-768.webp?url';
import pioPortrait from '../assets/characters/pio/dialogue-768.webp?url';
import magdaPortrait from '../assets/characters/magda/dialogue-768.webp?url';
import kargasPortrait from '../assets/monsters/kargas/dialogue.webp?url';
import hagelPortrait from '../assets/chapter4/hagel/dialogue-768.webp?url';
import deserterPortrait from '../assets/chapter4/caravan/deserters/a/dialogue.webp?url';
import Phaser from 'phaser';
import { DialogueLog, sessionDialogueLog } from '../story/dialogueLog';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';
import gordPortrait from '../assets/chapter4/main2/characters/gord/dialogue.webp?url';
import tavernPortrait from '../assets/chapter4/main2/characters/tavernkeeper/dialogue.webp?url';
import tomaPortrait from '../assets/chapter4/main2/characters/toma/dialogue-768.webp?url';
import enokPortrait from '../assets/characters/enok/dialogue-768.webp?url';
import enokEmptyPortrait from '../assets/characters/enok-empty/dialogue-768.webp?url';
import basquePortrait from '../assets/characters/basque/dialogue-768.webp?url';
import donaPortrait from '../assets/characters/dona/dialogue-768.webp?url';
import arinPortrait from '../assets/characters/arin/dialogue-768.webp?url';
import willowInnkeeperPortrait from '../assets/characters/willow-innkeeper/dialogue-768.webp?url';
import orwenPortrait from '../assets/commanders/orwen/dialogue-768.webp?url';
import razenPortrait from '../assets/characters/razen/dialogue-768.webp?url';
import velkaPortrait from '../assets/characters/velka/dialogue-768.webp?url';
import kairenPortrait from '../assets/characters/kairen/dialogue-768.webp?url';
import mirelPortrait from '../assets/characters/mirel/dialogue-768.webp?url';
import bramPortrait from '../assets/characters/bram/dialogue-768.webp?url';
import bellRingerMotherPortrait from '../assets/characters/bell-ringer-mother/dialogue-768.webp?url';
import bellRingerPortrait from '../assets/characters/bell-ringer/dialogue-768.webp?url';
import fishingElderPortrait from '../assets/chapter2/fishing-elder/dialogue-768.webp?url';
import ferryFisherPortrait from '../assets/characters/ferry-fisher/dialogue-768.webp?url';
import innkeeperWifePortrait from '../assets/characters/innkeeper-wife/dialogue-768.webp?url';
import millApprenticePortrait from '../assets/characters/mill-apprentice/dialogue-768.webp?url';
import fisherDaughterPortrait from '../assets/characters/fisher-daughter/dialogue-768.webp?url';
import herbalistElderPortrait from '../assets/characters/herbalist-elder/dialogue-768.webp?url';
import tobyPortrait from '../assets/characters/toby/dialogue-768.webp?url';
import heroNeutral from '../assets/hero/dialogue/neutral-768.png?url';
import { LANTERN_BOX_ILLUSTRATIONS } from '../world/lanternBoxArt';
import lineaSymptomJournalUrl from '../assets/chapter6/documents/linea-symptom-journal.webp?url';
import ancientLetterCopyUrl from '../assets/chapter6/documents/ancient-letter-copy.webp?url';
import rowenHomecomingUrl from '../assets/chapter6/rowen-homecoming.webp?url';
import serenaPortrait from '../assets/characters/serena/dialogue-768.webp?url';
import siaPortrait from '../assets/characters/sia/dialogue-768.webp?url';
import lineaPortrait from '../assets/characters/linea/dialogue-768.webp?url';
import ruanPortrait from '../assets/characters/ruan/dialogue-768.webp?url';
import hermanPortrait from '../assets/characters/herman/dialogue-768.webp?url';
import eilaPortrait from '../assets/characters/eila/dialogue-768.webp?url';
import merinaPortrait from '../assets/characters/merina/dialogue-768.webp?url';
import doranPortrait from '../assets/characters/doran/dialogue-768.webp?url';
import rosettaPortrait from '../assets/characters/rosetta/dialogue-768.webp?url';
import vernelPortrait from '../assets/characters/vernel/dialogue-768.webp?url';
import soldierPortrait from '../assets/characters/soldier/dialogue-768.webp?url';
import teonPortrait from '../assets/characters/teon/dialogue-768.webp?url';
import evanPortrait from '../assets/characters/evan/dialogue-768.webp?url';
import joanPortrait from '../assets/characters/joan/dialogue-768.webp?url';
import martaPortrait from '../assets/characters/marta/dialogue-768.webp?url';
import morganPortrait from '../assets/characters/morgan/dialogue-768.webp?url';
import finnPortrait from '../assets/characters/finn/dialogue-768.webp?url';
import dorPortrait from '../assets/characters/dor/dialogue-768.webp?url';
import fogInnkeeperPortrait from '../assets/characters/fog-innkeeper/dialogue-768.webp?url';
import fernPortrait from '../assets/characters/fern/dialogue-768.webp?url';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import type { DialogueLine, Portrait } from '../story/dialogues';
import type { MapId } from '../world/maps';
import { CHAPTER_FOUR_SIDE_ART, preloadChapterFourSideArt } from '../world/chapterFourSideArt';
import { preloadWillowQuestArt, WILLOW_QUEST_ART } from '../world/willowQuestArt';

/**
 * 화면 아래쪽 대화창.
 *
 * 왼쪽에 화자 그림, 이름표, 한 글자씩 나타나는 대사가 나온다.
 * advance()를 부르면 글자가 다 나오지 않았을 때는 한 번에 보여 주고, 다 나왔으면 다음 줄로 넘어간다.
 * 마지막 줄에서 넘기면 닫힌다. 모든 객체는 처음에 만들어 두고 다시 쓴다.
 */

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
import kayaPortrait from '../assets/characters/kaya/dialogue-768.webp?url';
import odelPortrait from '../assets/characters/odel/dialogue-768.webp?url';
import renPortrait from '../assets/characters/ren/dialogue-768.webp?url';
import forkPilgrimPortrait from '../assets/characters/fork-pilgrim/dialogue-768.webp?url';

import { FLOWER_LETTER_ART, preloadFlowerLetterArt } from '../world/flowerLetterArt';
import tessaPortrait from '../assets/characters/tessa/dialogue-768.webp?url';
import type { ChapterFiveNpcId } from '../story/chapterFive';
import hospiceExaminerPortrait from '../assets/characters/hospice-examiner/dialogue-768.webp?url';
import hospiceGatekeeperPortrait from '../assets/characters/hospice-gatekeeper/dialogue-768.webp?url';
import hospicePatientAPortrait from '../assets/characters/hospice-patient-a/dialogue-768.webp?url';
import hospicePatientBPortrait from '../assets/characters/hospice-patient-b/dialogue-768.webp?url';
import hospicePatientCPortrait from '../assets/characters/hospice-patient-c/dialogue-768.webp?url';
import hospicePatientSeatedPortrait from '../assets/characters/hospice-patient-seated/dialogue-768.webp?url';
import lilyAbbessPortrait from '../assets/characters/lily-abbess/dialogue-768.webp?url';
import lilyPriestPortrait from '../assets/characters/lily-priest/dialogue-768.webp?url';
import whiteSpringInnkeeperPortrait from '../assets/characters/white-spring-innkeeper/dialogue-768.webp?url';
import whiteSpringOutfitterPortrait from '../assets/characters/white-spring-outfitter/dialogue-768.webp?url';
import grabenGatekeeperPortrait from '../assets/characters/graben-gatekeeper/dialogue-768.webp?url';
import oldMasonPortrait from '../assets/characters/old-mason/dialogue-768.webp?url';
import grabenMasonPortrait from '../assets/characters/graben-mason/dialogue-768.webp?url';
import irisPortrait from '../assets/characters/iris/dialogue-768.webp?url';
import lumieraPortrait from '../assets/commanders/lumiera/dialogue-768.webp?url';
import gorgePilgrimPortrait from '../assets/characters/gorge-pilgrim/dialogue-768.png?url';
import gorgeGrandmaPortrait from '../assets/characters/gorge-grandma/dialogue-768.png?url';
import cartDriverPortrait from '../assets/characters/cart-driver/dialogue-768.png?url';

import clerkPortrait from '../assets/characters/graben-clerk/dialogue-768.webp?url';
import grabenSmithPortrait from '../assets/characters/graben-smith/dialogue-768.webp?url';
import grabenMerchantPortrait from '../assets/characters/graben-merchant/dialogue-768.webp?url';
import grabenMedicPortrait from '../assets/characters/graben-medic/dialogue-768.webp?url';
import benyaPortrait from '../assets/characters/benya/dialogue-768.webp?url';
import idaPortrait from '../assets/characters/ida/dialogue-768.webp?url';
import grabenKnightRecoveredPortrait from '../assets/characters/graben-knight-recovered/dialogue-768.webp?url';
import grabenKnightWearyPortrait from '../assets/characters/graben-knight-weary/dialogue-768.webp?url';

const CHAPTER_TWELVE_PORTRAITS = {
  'graben-clerk': { key: 'portrait-graben-clerk', url: clerkPortrait },
  'graben-smith': { key: 'portrait-graben-smith', url: grabenSmithPortrait },
  'graben-merchant': { key: 'portrait-graben-merchant', url: grabenMerchantPortrait },
  'graben-medic': { key: 'portrait-graben-medic', url: grabenMedicPortrait },
  'benya': { key: 'portrait-benya', url: benyaPortrait },
  'ida': { key: 'portrait-ida', url: idaPortrait },
  'graben-knight-recovered': { key: 'portrait-graben-knight-recovered', url: grabenKnightRecoveredPortrait },
  'graben-knight-weary': { key: 'portrait-graben-knight-weary', url: grabenKnightWearyPortrait },
} as const;

const WHITE_SPRING_PORTRAITS = {
  tessa: { key: 'portrait-tessa', url: tessaPortrait },
  'hospice-examiner': { key: 'portrait-hospice-examiner', url: hospiceExaminerPortrait },
  'hospice-gatekeeper': { key: 'portrait-hospice-gatekeeper', url: hospiceGatekeeperPortrait },
  'hospice-patient-a': { key: 'portrait-hospice-patient-a', url: hospicePatientAPortrait },
  'hospice-patient-b': { key: 'portrait-hospice-patient-b', url: hospicePatientBPortrait },
  'hospice-patient-c': { key: 'portrait-hospice-patient-c', url: hospicePatientCPortrait },
  'hospice-patient-seated': { key: 'portrait-hospice-patient-seated', url: hospicePatientSeatedPortrait },
  'lily-abbess': { key: 'portrait-lily-abbess', url: lilyAbbessPortrait },
  'lily-priest': { key: 'portrait-lily-priest', url: lilyPriestPortrait },
  'white-spring-innkeeper': { key: 'portrait-white-spring-innkeeper', url: whiteSpringInnkeeperPortrait },
  'white-spring-outfitter': { key: 'portrait-white-spring-outfitter', url: whiteSpringOutfitterPortrait },
} satisfies Record<ChapterFiveNpcId, { key: string; url: string }>;

const PORTRAITS: Record<Portrait, { key: string; url: string }> = {
  ...WHITE_SPRING_PORTRAITS,
  ...CHAPTER_TWELVE_PORTRAITS,
  jorn: { key: 'portrait-jorn', url: jornPortrait },
  nora: { key: 'portrait-nora', url: noraPortrait },
  'sun-villager-a': { key: 'portrait-sun-villager-a', url: sunVillagerAPortrait },
  'sun-villager-b': { key: 'portrait-sun-villager-b', url: sunVillagerBPortrait },
  'parcel-stranger': { key: 'portrait-parcel-stranger', url: parcelStrangerPortrait },
  pio: { key: 'portrait-pio', url: pioPortrait },
  hanna: { key: 'portrait-hanna', url: hannaPortrait },
  orsa: { key: 'portrait-orsa', url: orsaPortrait },
  kargas: { key: 'portrait-kargas', url: kargasPortrait },
  hagel: { key: 'portrait-hagel', url: hagelPortrait },
  orwen: { key: 'portrait-orwen', url: orwenPortrait },
  magda: { key: 'portrait-magda', url: magdaPortrait },
  'deserter-a': { key: 'portrait-deserter-a', url: deserterPortrait },
  rick: { key: 'portrait-rick', url: rickPortrait },
  gord: { key: 'portrait-gord', url: gordPortrait },
  'tavern-keeper': { key: 'portrait-tavern-keeper', url: tavernPortrait },
  toma: { key: 'portrait-toma', url: tomaPortrait },
  enok: { key: 'portrait-enok', url: enokPortrait },
  'enok-empty': { key: 'portrait-enok-empty', url: enokEmptyPortrait },
  'basque': { key: 'portrait-basque', url: basquePortrait },
  'dona': { key: 'portrait-dona', url: donaPortrait },
  'arin': { key: 'portrait-arin', url: arinPortrait },
  'willow-innkeeper': { key: 'portrait-willow-innkeeper', url: willowInnkeeperPortrait },
  'toby': { key: 'portrait-toby', url: tobyPortrait },
  'bell-ringer': { key: 'portrait-bell-ringer', url: bellRingerPortrait },
  'bell-ringer-mother': { key: 'portrait-bell-ringer-mother', url: bellRingerMotherPortrait },
  'fishing-elder': { key: 'portrait-fishing-elder', url: fishingElderPortrait },
  'ferry-fisher': { key: 'portrait-ferry-fisher', url: ferryFisherPortrait },
  'innkeeper-wife': { key: 'portrait-innkeeper-wife', url: innkeeperWifePortrait },
  'mill-apprentice': { key: 'portrait-mill-apprentice', url: millApprenticePortrait },
  'fisher-daughter': { key: 'portrait-fisher-daughter', url: fisherDaughterPortrait },
  'herbalist-elder': { key: 'portrait-herbalist-elder', url: herbalistElderPortrait },
  'bram': { key: 'portrait-bram', url: bramPortrait },
  'mirel': { key: 'portrait-mirel', url: mirelPortrait },
  'kairen': { key: 'portrait-kairen', url: kairenPortrait },
  'velka': { key: 'portrait-velka', url: velkaPortrait },
  'razen': { key: 'portrait-razen', url: razenPortrait },
  'hero-neutral': { key: 'portrait-hero-neutral', url: heroNeutral },
  serena: { key: 'portrait-serena', url: serenaPortrait },
  sia: { key: 'portrait-sia', url: siaPortrait },
  linea: { key: 'portrait-linea', url: lineaPortrait },
  ruan: { key: 'portrait-ruan', url: ruanPortrait },
  herman: { key: 'portrait-herman', url: hermanPortrait },
  eila: { key: 'portrait-eila', url: eilaPortrait },
  merina: { key: 'portrait-merina', url: merinaPortrait },
  doran: { key: 'portrait-doran', url: doranPortrait },
  rosetta: { key: 'portrait-rosetta', url: rosettaPortrait },
  vernel: { key: 'portrait-vernel', url: vernelPortrait },
  teon: { key: 'portrait-teon', url: teonPortrait },
  soldier: { key: 'portrait-soldier', url: soldierPortrait },
  evan: { key: 'portrait-evan', url: evanPortrait },
  joan: { key: 'portrait-joan', url: joanPortrait },
  kaya: { key: 'portrait-kaya', url: kayaPortrait },
  odel: { key: 'portrait-odel', url: odelPortrait },
  ren: { key: 'portrait-ren', url: renPortrait },
  'fork-pilgrim': { key: 'portrait-fork-pilgrim', url: forkPilgrimPortrait },
  marta: { key: 'portrait-marta', url: martaPortrait },
  morgan: { key: 'portrait-morgan', url: morganPortrait },
  finn: { key: 'portrait-finn', url: finnPortrait },
  dor: { key: 'portrait-dor', url: dorPortrait },
  'fog-innkeeper': { key: 'portrait-fog-innkeeper', url: fogInnkeeperPortrait },
  fern: { key: 'portrait-fern', url: fernPortrait },
  'graben-gatekeeper': { key: 'portrait-graben-gatekeeper', url: grabenGatekeeperPortrait },
  'old-mason': { key: 'portrait-old-mason', url: oldMasonPortrait },
  'graben-mason': { key: 'portrait-graben-mason', url: grabenMasonPortrait },
  iris: { key: 'portrait-iris', url: irisPortrait },
  lumiera: { key: 'portrait-lumiera', url: lumieraPortrait },
  'gorge-pilgrim': { key: 'portrait-gorge-pilgrim', url: gorgePilgrimPortrait },
  'gorge-grandma': { key: 'portrait-gorge-grandma', url: gorgeGrandmaPortrait },
  'cart-driver': { key: 'portrait-cart-driver', url: cartDriverPortrait },
};
/** 기본 글자 출력 속도 (구두점·말줄임표에서 자연스럽게 숨을 고르므로 기본은 30자/초로 경쾌하게) */
const CHARS_PER_SECOND = 30;
const CHAR_STEP_MS = 1000 / CHARS_PER_SECOND;
const OPEN_FADE_MS = 120;
const PORTRAIT_EASE_MS = 110;

/** 대사 한 줄의 글자별 등장 시각(ms): 쉼표·마침표·말줄임표에서 사람 말처럼 잠깐 숨을 고른다 */
function buildRevealSchedule(text: string): number[] {
  const times: number[] = [];
  let acc = 0;
  for (let i = 0; i < text.length; i++) {
    acc += CHAR_STEP_MS;
    times.push(acc);
    const ch = text[i]!;
    const next = text[i + 1];
    if (ch === '…') acc += 210;
    else if (ch === ',') acc += 90;
    else if (ch === '—') acc += 100;
    else if ((ch === '.' || ch === '?' || ch === '!') && next && next !== '.' && next !== '?' && next !== '!' && next !== '"' && next !== ')' && next !== '」') {
      acc += 165;
    }
  }
  return times;
}
const ROWEN_HOMECOMING_ART = { key: 'dialogue-rowen-homecoming', url: rowenHomecomingUrl };
const LINEA_SYMPTOM_JOURNAL_ART = { key: 'dialogue-linea-symptom-journal', url: lineaSymptomJournalUrl };
const ANCIENT_LETTER_COPY_ART = { key: 'dialogue-ancient-letter-copy', url: ancientLetterCopyUrl };
const PARCEL_ART = {
  'chapter14-parcel-sealed': { key: 'dialogue-chapter14-parcel-sealed', url: sealedParcelUrl },
  'chapter14-parcel-open': { key: 'dialogue-chapter14-parcel-open', url: openParcelUrl },
} as const;
const CHAPTER_FOURTEEN_DOCUMENTS = {
  'chapter14-notebook': { key: 'dialogue-chapter14-notebook', url: notebookUrl, map: 'graben-street' },
  'chapter14-jorn-letter': { key: 'dialogue-chapter14-jorn-letter', url: fatherLetterUrl, map: 'graben-street' },
  'chapter14-letter-desk': { key: 'dialogue-chapter14-letter-desk', url: writingDeskUrl, map: 'in-graben-barracks' },
  'chapter14-soup-note': { key: 'dialogue-chapter14-soup-note', url: soupNoteUrl, map: 'graben-camp' },
} as const;
const STORY_PANORAMA_MARGIN = 24;
const CLAD_CLAW_ART = { key: 'stone-clad-claw-marks', url: clawMarksUrl } as const;
const QUEST_ILLUSTRATIONS = {
  ...SPARROW_ILLUSTRATIONS,
  'stone-clad-claw-marks': CLAD_CLAW_ART,
  'linea-symptom-journal': LINEA_SYMPTOM_JOURNAL_ART,
  'ancient-letter-copy': ANCIENT_LETTER_COPY_ART,
  // 회랑에 놓는 석판 텍스처를 조사창에서도 같은 키로 쓴다.
  'ruins-tablet-0': { key: 'ruins-tablet-0' },
  'ruins-tablet-1': { key: 'ruins-tablet-1' },
  'ruins-tablet-2': { key: 'ruins-tablet-2' },
  'rowen-homecoming': ROWEN_HOMECOMING_ART,
  ...LANTERN_BOX_ILLUSTRATIONS,
  ...WILLOW_QUEST_ART,
  ...CHAPTER_FOUR_SIDE_ART,
  ...FLOWER_LETTER_ART,
  ...GRABEN_ILLUSTRATIONS,
  ...PARCEL_ART,
  ...CHAPTER_FOURTEEN_DOCUMENTS,
  'chapter15-stamped-order': STAMPED_ORDER,
  'chapter15-signed-rules': SIGNED_RULES,
  'pilgrim-cart-pass': { key: iconKey('items', 'pilgrim-cart-pass') },
};
const PANEL_HEIGHT = 168;
const MARGIN = 22;
const PORTRAIT_HEIGHT = 360;
const PORTRAIT_WIDTH = 220;

const CORE_PORTRAITS = new Set<Portrait>([
  'hero-neutral', 'serena', 'sia', 'linea', 'eila', 'fern', 'bram', 'mirel', 'razen', 'ren', 'joan', 'dor', 'kairen', 'velka',
]);
const ROWEN_PORTRAITS = new Set<Portrait>(['ruan', 'herman', 'merina', 'doran', 'rosetta', 'vernel', 'teon', 'soldier', 'rick']);
const FERRY_PORTRAITS = new Set<Portrait>([
  'toby', 'bell-ringer', 'bell-ringer-mother', 'fishing-elder', 'ferry-fisher', 'innkeeper-wife',
  'mill-apprentice', 'fisher-daughter', 'herbalist-elder', 'marta', 'morgan', 'finn', 'fog-innkeeper', 'evan',
]);
const WILLOW_PORTRAITS = new Set<Portrait>([
  'basque', 'dona', 'arin', 'willow-innkeeper', 'enok', 'enok-empty', 'kaya', 'odel', 'fork-pilgrim',
]);
const CH4_PORTRAITS = new Set<Portrait>(['pio', 'hanna', 'orsa', 'gord', 'tavern-keeper', 'toma']);
const CH10_PORTRAITS = new Set<Portrait>(['gorge-pilgrim', 'gorge-grandma', 'cart-driver']);

/** `everyone`: 개발용 인물 미리보기(`?npcs=`)처럼 다른 권역 사람이 이 맵에 서 있을 때는 초상화를 모두 둔다. */
export function preloadDialogue(scene: Phaser.Scene, map: MapId, everyone = false): void {
  preloadChapterFourSideArt(scene, map);
  preloadGrabenIllustrations(scene, map);
  preloadFlowerLetterArt(scene, map);
  for (const art of Object.values(CHAPTER_FOURTEEN_DOCUMENTS)) {
    if (map === art.map && !scene.textures.exists(art.key)) scene.load.image(art.key, art.url);
  }
  if (map === 'graben-street') {
    for (const { key, url } of Object.values(LANTERN_BOX_ILLUSTRATIONS)) {
      if (!scene.textures.exists(key)) scene.load.image(key, url);
    }
  }
  if (map === 'graben-camp') {
    for (const { key, url } of Object.values(PARCEL_ART)) {
      if (!scene.textures.exists(key)) scene.load.image(key, url);
    }
  }
  if (map === 'stone-gorge' && !scene.textures.exists(CLAD_CLAW_ART.key)) {
    scene.load.image(CLAD_CLAW_ART.key, CLAD_CLAW_ART.url);
  }
  if (map === 'east-stream' && !scene.textures.exists(ROWEN_HOMECOMING_ART.key)) {
    scene.load.image(ROWEN_HOMECOMING_ART.key, ROWEN_HOMECOMING_ART.url);
  }
  const chapterSixDocument = map === 'in-linea' ? LINEA_SYMPTOM_JOURNAL_ART : map === 'village' || map === 'graben' || map === 'graben-street' ? ANCIENT_LETTER_COPY_ART : undefined;
  if (chapterSixDocument && !scene.textures.exists(chapterSixDocument.key)) {
    scene.load.image(chapterSixDocument.key, chapterSixDocument.url);
  }
  const whiteSpringMap = map.startsWith('in-white-spring-') || map === 'lily-pilgrim-road' || map === 'white-spring-town' || map === 'white-spring-hospice' || map === 'spring-source' || map === 'lily-herb-garden';
  const ferryMap = map === 'ferry-village' || map.startsWith('in-ferry-') || map === 'mist-island' || map === 'reed-swamp' || map === 'abandoned-foundry' || map === 'east-bank' || map === 'east-pass';
  const willowMap = map === 'willow-village' || map.startsWith('in-willow-') || map === 'willow-field' || map === 'river-road' || map === 'pilgrim-road' || map === 'pond-village' || map === 'pond-backwood';
  const ch4Map = map === 'frost-ridge-road' || map === 'jaeneomi-station' || map.startsWith('in-jaeneomi-') || map === 'messenger-post' || map === 'refugee-camp' || map === 'blizzard-pass' || map === 'white-spring-fork';
  const whiteCartMap = map === 'east-bank' || map === 'pilgrim-gorge';
  const gorgeMap = map === 'stone-gorge' || map === 'old-mine';
  const ch11Map = map === 'plateau-foot' || map === 'dry-gully' || map === 'graben' || map === 'in-graben-barracks' || map === 'graben-street' || map === 'graben-camp' || map === 'sunlit-village' || map === 'in-sunlit-cellar' || gorgeMap;
  const rowenMap = !whiteSpringMap && !ferryMap && !willowMap && !ch4Map && !whiteCartMap && !ch11Map;

  const neededKeys = new Set<string>();
  for (const [rawId, { key, url }] of Object.entries(PORTRAITS)) {
    const id = rawId as Portrait;
    let keep = everyone || CORE_PORTRAITS.has(id);
    if (!keep && Object.hasOwn(CHAPTER_TWELVE_PORTRAITS, id)) {
      keep = id === 'benya' || id === 'ida' ? map === 'graben-camp'
        : id.startsWith('graben-knight-') ? map === 'graben' : map === 'graben-street';
    }
    if (!keep && Object.hasOwn(WHITE_SPRING_PORTRAITS, id)) keep = whiteSpringMap;
    // 9장: 하얀 수레의 사제는 하얀 샘 밖으로 마중을 나온다.
    if (!keep && id === 'lily-priest') keep = whiteCartMap;
    if (!keep && FERRY_PORTRAITS.has(id)) keep = ferryMap;
    if (!keep && WILLOW_PORTRAITS.has(id)) keep = willowMap;
    if (!keep && CH4_PORTRAITS.has(id)) keep = ch4Map || map === 'graben-camp';
    if (!keep && ROWEN_PORTRAITS.has(id)) keep = rowenMap;
    if (!keep && id === 'magda') keep = map === 'in-jaeneomi-apothecary';
    if (!keep && id === 'deserter-a') keep = map === 'refugee-camp';
    if (!keep && id === 'kargas') keep = map === 'pilgrim-gorge';
    // 협곡은 이리스의 원화 미리보기(stages/chapterElevenArt.ts)에서만 쓴다.
    if (!keep && id === 'iris') keep = map === 'plateau-foot' || map === 'dry-gully' || map === 'graben' || map === 'in-graben-barracks' || map === 'graben-street' || map === 'sunlit-village' || map === 'in-sunlit-cellar' || gorgeMap || (import.meta.env.DEV && map === 'pilgrim-gorge');
    if (!keep && CH10_PORTRAITS.has(id)) keep = map === 'pilgrim-gorge' || whiteSpringMap;
    if (!keep && id === 'graben-gatekeeper') keep = map === 'graben';
    if (!keep && (id === 'jorn' || id === 'nora' || id === 'sun-villager-a' || id === 'sun-villager-b')) keep = map === 'sunlit-village' || map === 'in-sunlit-cellar';
    if (!keep && id === 'parcel-stranger') keep = map === 'graben-camp';
    if (!keep && id === 'old-mason') keep = gorgeMap;
    if (!keep && id === 'graben-mason') keep = map === 'graben' || gorgeMap;
    if (!keep && id === 'lumiera') keep = map === 'in-white-spring-hospice-ward' || map === 'in-white-spring-hospice-prayer';
    if (!keep && id === 'orwen') keep = map === 'north-ruins-sanctum';
    if (!keep && id === 'hagel') keep = map === 'blizzard-pass';
    if (!keep) continue;
    neededKeys.add(key);
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
  // 다른 권역의 지역 주민 초상화는 VRAM에서 해제한다.
  for (const existing of scene.textures.getTextureKeys()) {
    if (existing.startsWith('portrait-') && !neededKeys.has(existing)) {
      scene.textures.remove(existing);
    }
  }
  if (map === 'in-willow-station') preloadWillowQuestArt(scene, ['eila-note', 'fern-note']);
  if (map === 'willow-village') preloadWillowQuestArt(scene, ['ren-road-map-open']);
  if (map === 'messenger-post') preloadWillowQuestArt(scene, ['dispatch-box']);
}

const LOG_PAGE_SIZE = 5;

export class DialogueBox {
  private readonly scene: Phaser.Scene;
  private readonly log: DialogueLog;
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly portrait: Phaser.GameObjects.Image;
  private readonly illustration: Phaser.GameObjects.Image;
  private readonly backdrop: Phaser.GameObjects.Image;
  private readonly nameText: Phaser.GameObjects.Text;
  private readonly bodyText: Phaser.GameObjects.Text;
  private readonly nextMark: Phaser.GameObjects.Text;
  private readonly logButton: Phaser.GameObjects.Text;
  private readonly logShade: Phaser.GameObjects.Rectangle;
  private readonly logPanel: Phaser.GameObjects.Graphics;
  private readonly logTitle: Phaser.GameObjects.Text;
  private readonly logEmpty: Phaser.GameObjects.Text;
  private readonly logRows: Array<{ speaker: Phaser.GameObjects.Text; body: Phaser.GameObjects.Text }> = [];
  private readonly logPrev: Phaser.GameObjects.Text;
  private readonly logNext: Phaser.GameObjects.Text;
  private readonly logPageLabel: Phaser.GameObjects.Text;
  private readonly logClose: Phaser.GameObjects.Text;
  private logOpen = false;
  private logPage = 0;
  private logButtonBounds = { x: 0, y: 0, w: 0, h: 0 };
  private lines: readonly DialogueLine[] = [];
  private index = 0;
  private shown = 0;
  private elapsed = 0;
  private openElapsed = OPEN_FADE_MS;
  private portraitElapsed = PORTRAIT_EASE_MS;
  private lastPortrait?: Portrait;
  private hasAnyPortrait = false;
  private revealAt: number[] = [];
  private onClose?: () => void;
  private onLine?: (index: number) => void;
  private width = 0;

  constructor(scene: Phaser.Scene, log: DialogueLog = sessionDialogueLog) {
    this.scene = scene;
    this.log = log;
    const depth = DEPTH_UI + 20;
    this.shade = scene.add.rectangle(0, 0, 10, 10, 0x000000, 0.35).setOrigin(0).setScrollFactor(0).setDepth(depth).setInteractive();
    this.backdrop = scene.add.image(0, 0, '__DEFAULT').setName('dialogue-backdrop')
      .setScrollFactor(0).setDepth(depth + 0.5).setTint(0xd3d6df);
    this.portrait = scene.add.image(0, 0, PORTRAITS['hero-neutral'].key).setOrigin(0.5, 1).setScrollFactor(0).setDepth(depth + 1);
    this.illustration = scene.add.image(0, 0, '__DEFAULT').setName('dialogue-illustration')
      .setScrollFactor(0).setDepth(depth + 1);
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(depth + 2);
    this.nameText = scene.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#1a1008',
        backgroundColor: '#e8c37a',
        padding: { x: 14, y: 5 },
        resolution: 2,
      })
      .setOrigin(0, 1)
      .setScrollFactor(0)
      .setDepth(depth + 3);
    this.bodyText = scene.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '25px',
        color: '#f5ead2',
        lineSpacing: 8,
        resolution: 2,
      })
      .setScrollFactor(0)
      .setDepth(depth + 3);
    this.nextMark = scene.add
      .text(0, 0, '▼', { fontFamily: FONT, fontSize: '20px', color: '#e8c37a', resolution: 2 })
      .setOrigin(1, 1)
      .setScrollFactor(0)
      .setDepth(depth + 3);
    this.logButton = scene.add
      .text(0, 0, '기록 (H)', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e8c37a',
        backgroundColor: '#261b12',
        padding: { x: 12, y: 5 },
        resolution: 2,
      })
      .setOrigin(1, 1)
      .setScrollFactor(0)
      .setDepth(depth + 4)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.logButton.setColor('#fff2cf'))
      .on('pointerout', () => this.logButton.setColor('#e8c37a'))
      .on('pointerup', () => this.toggleLog());

    const logDepth = depth + 10;
    this.logShade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x070503, 0.78)
      .setOrigin(0).setScrollFactor(0).setDepth(logDepth).setInteractive();
    this.logPanel = scene.add.graphics().setScrollFactor(0).setDepth(logDepth + 1);
    this.logTitle = menuText(scene, logDepth + 2, '대화 기록', 28, MENU_COLOR.gold, true).setOrigin(0, 0.5);
    this.logEmpty = menuText(scene, logDepth + 2, '기록된 대사가 아직 없어요.', 18, MENU_COLOR.muted).setOrigin(0.5);
    for (let i = 0; i < LOG_PAGE_SIZE; i++) {
      this.logRows.push({
        speaker: menuText(scene, logDepth + 2, '', 15, MENU_COLOR.gold, true).setOrigin(0, 0),
        body: menuText(scene, logDepth + 2, '', 14, '#f5ead2').setOrigin(0, 0).setLineSpacing(2),
      });
    }
    this.logPrev = menuButton(scene, logDepth + 2, '◀ 이전', () => this.turnLogPage(-1), 17);
    this.logNext = menuButton(scene, logDepth + 2, '다음 ▶', () => this.turnLogPage(1), 17);
    this.logPageLabel = menuText(scene, logDepth + 2, '', 16, MENU_COLOR.muted, true).setOrigin(0.5);
    this.logClose = menuButton(scene, logDepth + 2, '닫기', () => this.closeLog(), 18);
    this.setLogVisible(false);
    this.setVisible(false);
  }

  get isOpen(): boolean {
    return this.lines.length > 0;
  }

  get isLogOpen(): boolean {
    return this.logOpen;
  }

  /** 포인터가 대화 기록 버튼이나 기록 창 위에 있는지 (전역 대화 넘기기를 막기 위해) */
  isPointerOnControls(x: number, y: number): boolean {
    if (this.logOpen) return true;
    const b = this.logButtonBounds;
    return this.logButton.visible && x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 6 && y <= b.y + b.h + 6;
  }

  toggleLog(): void {
    if (!this.isOpen) return;
    if (this.logOpen) this.closeLog();
    else this.openLog();
  }

  openLog(): void {
    if (!this.isOpen) return;
    this.logOpen = true;
    this.logPage = Math.max(0, this.log.pageCount(LOG_PAGE_SIZE) - 1);
    this.setLogVisible(true);
    this.drawLogOverlay();
  }

  closeLog(): void {
    if (!this.logOpen) return;
    this.logOpen = false;
    this.setLogVisible(false);
  }

  private turnLogPage(delta: number): void {
    if (!this.logOpen) return;
    const pages = this.log.pageCount(LOG_PAGE_SIZE);
    const next = Math.max(0, Math.min(pages - 1, this.logPage + delta));
    if (next === this.logPage) return;
    this.logPage = next;
    this.drawLogOverlay();
  }

  open(lines: readonly DialogueLine[], onClose?: () => void, onLine?: (index: number) => void): void {
    if (lines.length === 0) return;
    this.lines = lines;
    this.onClose = onClose;
    this.onLine = onLine;
    this.index = 0;
    this.openElapsed = 0;
    this.lastPortrait = undefined;
    this.hasAnyPortrait = lines.some(l => !!l.portrait && this.scene.textures.exists(PORTRAITS[l.portrait].key));
    this.setVisible(true);
    this.showLine();
    this.applyEase();
  }

  /** 탭하거나 키를 눌렀을 때. */
  advance(): void {
    if (!this.isOpen || this.logOpen) return;
    const text = this.lines[this.index].text;
    if (this.shown < text.length) {
      this.shown = text.length;
      this.bodyText.setText(text);
      return;
    }
    this.index++;
    if (this.index >= this.lines.length) {
      this.close();
      return;
    }
    this.showLine();
  }

  close(): void {
    if (!this.isOpen) return;
    this.closeLog();
    this.lines = [];
    this.setVisible(false);
    const onClose = this.onClose;
    this.onClose = undefined;
    this.onLine = undefined;
    onClose?.();
  }

  /** 글자를 하나씩 보여 준다. deltaMs는 화면 갱신 간격. */
  update(deltaMs: number): void {
    if (!this.isOpen) return;
    const text = this.lines[this.index].text;
    this.elapsed += deltaMs;
    const easingOpen = this.openElapsed < OPEN_FADE_MS;
    const easingPortrait = this.portrait.visible && this.portraitElapsed < PORTRAIT_EASE_MS;
    if (easingOpen) this.openElapsed = Math.min(OPEN_FADE_MS, this.openElapsed + deltaMs);
    if (easingPortrait) this.portraitElapsed = Math.min(PORTRAIT_EASE_MS, this.portraitElapsed + deltaMs);
    if (easingOpen || easingPortrait) this.applyEase();
    if (this.shown < text.length) {
      let next = this.shown;
      while (next < text.length && (this.revealAt[next] ?? 0) <= this.elapsed) next++;
      if (next !== this.shown) {
        this.shown = next;
        this.bodyText.setText(text.slice(0, next));
      }
    }
    const done = this.shown >= text.length;
    this.nextMark.setVisible(done).setAlpha(done ? 0.55 + 0.45 * Math.abs(Math.sin(this.elapsed / 260)) : 0);
  }

  layout(width: number, height = VIEW_HEIGHT): void {
    this.width = width;
    this.shade.setSize(width, height);
    this.shade.input?.hitArea.setSize(width, height);
    this.logShade.setSize(width, height);
    this.logShade.input?.hitArea.setSize(width, height);
    if (this.isOpen) this.drawPanel();
    if (this.logOpen) this.drawLogOverlay();
  }

  private showLine(): void {
    this.onLine?.(this.index);
    const line = this.lines[this.index];
    this.log.push(line.speaker, line.text);
    this.shown = 0;
    this.elapsed = 0;
    this.revealAt = buildRevealSchedule(line.text);
    this.bodyText.setText('');
    this.nameText.setText(line.speaker);
    if (line.portrait) {
      const { key } = PORTRAITS[line.portrait];
      if (this.scene.textures.exists(key)) {
        if (this.lastPortrait !== line.portrait) {
          this.portraitElapsed = 0;
          this.lastPortrait = line.portrait;
        }
        this.portrait.setTexture(key).setVisible(true);
        this.portrait.setScale(PORTRAIT_HEIGHT / this.portrait.height);
      } else {
        this.portrait.setVisible(false);
        this.lastPortrait = undefined;
      }
    } else {
      this.portrait.setVisible(false);
      this.lastPortrait = undefined;
    }
    const art = line.illustration && QUEST_ILLUSTRATIONS[line.illustration];
    if (art && this.scene.textures.exists(art.key)) this.illustration.setTexture(art.key).setVisible(true);
    else this.illustration.setVisible(false);
    const backdrop = line.backdrop && GRABEN_ILLUSTRATIONS[line.backdrop];
    if (backdrop && this.scene.textures.exists(backdrop.key)) this.backdrop.setTexture(backdrop.key).setVisible(true);
    else this.backdrop.setVisible(false);
    this.drawPanel();
    this.applyEase();
  }

  private applyEase(): void {
    const openT = Math.min(1, this.openElapsed / OPEN_FADE_MS);
    const panelAlpha = 0.25 + 0.75 * openT;
    this.panel.setAlpha(panelAlpha);
    this.nameText.setAlpha(panelAlpha);
    this.bodyText.setAlpha(panelAlpha);
    this.logButton.setAlpha(panelAlpha);
    this.shade.setAlpha(openT);
    if (this.portrait.visible) {
      const pT = Math.min(1, this.portraitElapsed / PORTRAIT_EASE_MS);
      const ease = 1 - (1 - pT) ** 2;
      const baseX = MARGIN + PORTRAIT_WIDTH / 2 + 10;
      this.portrait.setPosition(baseX - (1 - ease) * 12, VIEW_HEIGHT - MARGIN + 6).setAlpha(panelAlpha * (0.35 + 0.65 * ease));
    }
  }

  private drawPanel(): void {
    const width = this.width || this.scene.scale.gameSize.width;
    const illustration = this.lines[this.index]?.illustration;
    const panorama = illustration?.startsWith('chapter16-') || illustration === 'rowen-homecoming' || illustration === 'graben-overlook' || illustration === 'graben-tower-view';
    // 대화 안에 초상화 화자가 있으면 초상화 없는 화자·지문 줄에서도 창 폭을 고정해 좌우 220px 튐을 없앤다.
    const reservePortrait = this.portrait.visible || (this.hasAnyPortrait && !panorama);
    const left = MARGIN + (reservePortrait ? PORTRAIT_WIDTH : 0);
    const right = width - MARGIN;
    const top = VIEW_HEIGHT - MARGIN - PANEL_HEIGHT;
    if (this.backdrop.visible) {
      this.backdrop.setPosition(width / 2, 0).setOrigin(0.5, 0)
        .setScale(Math.max(width / this.backdrop.width, VIEW_HEIGHT / this.backdrop.height));
    }

    const g = this.panel;
    g.clear();
    g.fillStyle(0x140c06, 0.9);
    g.fillRoundedRect(left, top, right - left, PANEL_HEIGHT, 14);
    g.lineStyle(3, 0xe8c37a, 0.85);
    g.strokeRoundedRect(left, top, right - left, PANEL_HEIGHT, 14);

    this.portrait.setPosition(MARGIN + PORTRAIT_WIDTH / 2 + 10, VIEW_HEIGHT - MARGIN + 6);
    if (this.illustration.visible) {
      const illustration = this.lines[this.index].illustration;
      const largeDocument = illustration === 'ren-road-map-open' || illustration === 'linea-symptom-journal' || illustration === 'ancient-letter-copy' || illustration?.startsWith('ruins-tablet-') || illustration === 'graben-rules'
        || illustration === 'graben-roster' || illustration === 'graben-notes' || illustration === 'stone-clad-claw-marks'
        || illustration === 'chapter15-stamped-order' || illustration === 'chapter15-signed-rules'
        || (illustration !== undefined && Object.hasOwn(CHAPTER_FOURTEEN_DOCUMENTS, illustration));
      const rulesBoard = illustration === 'graben-rules';
      const panorama = illustration?.startsWith('chapter16-') || illustration === 'rowen-homecoming' || illustration === 'graben-overlook' || illustration === 'graben-tower-view';
      const gap = panorama ? STORY_PANORAMA_MARGIN : 32;
      const hasGrabenPortrait = illustration?.startsWith('graben-') && this.portrait.visible;
      const artLeft = hasGrabenPortrait ? Math.max(left, MARGIN + PORTRAIT_WIDTH + 24) : left;
      const availableWidth = Math.max(80, right - artLeft - gap);
      const maxWidth = panorama ? availableWidth : Math.min(availableWidth, rulesBoard ? 620 : largeDocument ? 540 : 245);
      const maxHeight = panorama ? top - 2 * gap : rulesBoard ? 400 : largeDocument ? 300 : 236;
      this.illustration.setPosition((artLeft + right) / 2, top - gap - maxHeight / 2)
        .setScale(Math.min(maxWidth / this.illustration.width, maxHeight / this.illustration.height));
    }
    this.nameText.setPosition(left + 22, top + 6);
    this.logButton.setPosition(right - 14, top + 4);
    this.logButtonBounds = {
      x: this.logButton.x - this.logButton.width,
      y: this.logButton.y - this.logButton.height,
      w: this.logButton.width,
      h: this.logButton.height,
    };
    const bodyWrap = right - left - 70;
    if (this.bodyText.style.wordWrapWidth !== bodyWrap) this.bodyText.setWordWrapWidth(bodyWrap, true);
    this.bodyText.setPosition(left + 28, top + 30);
    this.nextMark.setPosition(right - 18, top + PANEL_HEIGHT - 12);
  }

  private drawLogOverlay(): void {
    const width = this.width || this.scene.scale.gameSize.width;
    const panelW = Math.min(width - 64, 880);
    const panelH = 620;
    const x = (width - panelW) / 2;
    const y = (VIEW_HEIGHT - panelH) / 2;
    const right = x + panelW;
    const g = this.logPanel;
    drawMenuFrame(g, x, y, panelW, panelH);
    g.lineStyle(1, 0x574737).lineBetween(x + 24, y + 66, right - 24, y + 66);
    this.logTitle.setPosition(x + 28, y + 36);

    const pages = this.log.pageCount(LOG_PAGE_SIZE);
    const slice = this.log.pageSlice(this.logPage, LOG_PAGE_SIZE);
    this.logEmpty.setPosition(x + panelW / 2, y + panelH / 2 - 20).setVisible(slice.length === 0);

    const rowTop = y + 76;
    const rowH = 88;
    const rowGap = 6;
    const innerW = panelW - 48;
    this.logRows.forEach((row, i) => {
      const entry = slice[i];
      if (!entry) {
        row.speaker.setVisible(false);
        row.body.setVisible(false);
        return;
      }
      const ry = rowTop + i * (rowH + rowGap);
      drawMenuCard(g, x + 24, ry, innerW, rowH);
      row.speaker.setText(entry.speaker).setPosition(x + 38, ry + 6).setVisible(true);
      row.body.style.wordWrapWidth = innerW - 28;
      row.body.style.wordWrapUseAdvanced = true;
      row.body.setText(entry.text).setPosition(x + 38, ry + 25).setVisible(true);
    });

    const footerY = y + panelH - 36;
    const cx = x + panelW / 2;
    const hasPrev = this.logPage > 0;
    const hasNext = this.logPage + 1 < pages;
    placeMenuButton(g, this.logPrev, cx - 102, footerY, 102, 44, hasPrev ? 'quiet' : 'disabled');
    this.logPageLabel.setText(`${this.logPage + 1} / ${pages}`).setPosition(cx, footerY);
    placeMenuButton(g, this.logNext, cx + 102, footerY, 102, 44, hasNext ? 'quiet' : 'disabled');
    placeMenuButton(g, this.logClose, right - 88, footerY, 128, 44, 'primary');
  }

  private setLogVisible(visible: boolean): void {
    for (const o of [this.logShade, this.logPanel, this.logTitle, this.logEmpty, this.logPrev, this.logNext, this.logPageLabel, this.logClose]) {
      o.setVisible(visible);
    }
    for (const row of this.logRows) {
      row.speaker.setVisible(visible);
      row.body.setVisible(visible);
    }
  }

  private setVisible(visible: boolean): void {
    for (const object of [this.shade, this.panel, this.nameText, this.bodyText, this.nextMark, this.logButton]) object.setVisible(visible);
    if (!visible) {
      this.portrait.setVisible(false);
      this.illustration.setVisible(false);
      this.backdrop.setVisible(false);
      this.closeLog();
    }
  }
}
