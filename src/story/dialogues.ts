import type { ChapterThirteenNpcId } from './chapterThirteen.ts';
import type { ChapterFourteenNpcId } from './chapterFourteen.ts';
/**
 * 대사 모음.
 *
 * 평소 대사와 장소별 기본 대사다. 문장만 바꾸면 게임에 바로 반영된다. 퀘스트 대사는 quests.ts와 장별 파일에 있다.
 * 대화할 수 있는 대상과 위치는 src/world/interactables.ts에서 정한다.
 * 이 파일은 Phaser를 쓰지 않아 tools/dialogue.test.mjs가 직접 불러 검사한다.
 */

import type { PilgrimId, PondNpcId } from './chapterThree.ts';
import type { PlateauSkin } from '../world/npcs.ts';
import type { ChapterTenNpcId } from './chapterTen.ts';
import type { ExtraSkin, NpcSkin } from '../world/npcs.ts';

/** 대화창 왼쪽에 크게 나오는 그림. 마을 사람은 자기 id를 쓴다. 그림이 없는 화자(표지판 등)는 비워 둔다. */
/** 초상화가 없는 사람(창고 일꾼)은 빼고 */
export type Portrait = ChapterFourteenNpcId | 'hero-neutral' | 'hagel' | 'orwen' | 'kargas' | 'lumiera' | 'iris' | 'graben-gatekeeper' | 'graben-mason' | ChapterTenNpcId | Exclude<NpcSkin, 'graven-knight' | ExtraSkin | PlateauSkin | Exclude<ChapterThirteenNpcId, 'old-mason'> | PilgrimId | 'deserter-b' | 'deserter-c' | Exclude<PondNpcId, 'kaya' | 'odel' | 'fork-pilgrim'>>;
export type WillowQuestIllustration = 'linea-letter-willow' | 'eila-note' | 'fern-note' | 'ren-road-map-rolled' | 'ren-road-map-open' | 'dispatch-box';

export type ChapterFourSideIllustration =
  | 'pio-branch-practice' | 'pio-wooden-sword-guard' | 'bram-woodcarving'
  | 'ravine-elder-rescue' | 'hollow-pine-boy' | 'shoeless-teamster' | 'goat-girl-reunion';
export type FlowerLettersIllustration = 'flower-thank-you-letters' | 'flower-writing-paper' | 'flower-replies' | 'flower-mark-letter';
export type GrabenIllustration =
  | 'graben-overlook' | 'graben-tower-view' | 'graben-rules' | 'graben-roster' | 'graben-notes' | 'graben-sealed-order';
export type DialogueIllustration = GrabenIllustration | WillowQuestIllustration | ChapterFourSideIllustration | FlowerLettersIllustration
  | 'pilgrim-cart-pass' | 'rowen-homecoming' | 'sia-recovered-lantern' | 'sia-wax-note'
  | 'chapter14-parcel-sealed' | 'chapter14-parcel-open'
  | 'chapter14-notebook' | 'chapter14-jorn-letter' | 'chapter14-letter-desk' | 'chapter14-soup-note'
  | 'chapter15-stamped-order' | 'chapter15-signed-rules'
  | 'chapter16-footprint' | 'chapter16-journal-open' | 'chapter16-journal-found' | 'chapter16-notebook'
  | 'linea-symptom-journal' | 'ancient-letter-copy' | 'stone-clad-claw-marks'
  | 'ruins-tablet-0' | 'ruins-tablet-1' | 'ruins-tablet-2';

export interface DialogueLine {
  speaker: string;
  text: string;
  portrait?: Portrait;
  illustration?: DialogueIllustration;
  backdrop?: GrabenIllustration;
}

export const HERO_NAME = '시온';

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });

export const DIALOGUES = {
  'toby-cocoon': [{ speaker: '시온', portrait: 'hero-neutral', text: '토비야! …숨은 쉬는데, 불러도 안 깨. 서두르자.' }],
  'npc-toby': [{ speaker: '토비', portrait: 'toby', text: '풀무는 제가 맡을게요. 불이 약해지면 마르타 선생님이 바로 아시거든요.' }],
  'npc-bell-ringer': [{ speaker: '종을 울리던 사내', portrait: 'bell-ringer', text: '…시키는 대로 했을 뿐이야. 더는 묻지 마.' }],
  'npc-bell-ringer-mother': [{ speaker: '사내의 어머니', portrait: 'bell-ringer-mother', text: '우리 아들이 자꾸 늦게 오네요. 내 약 때문에 무리하는 건 아닌지….' }],
  'npc-fishing-elder': [{ speaker: '낚시 노인', portrait: 'fishing-elder', text: '찌를 가만히 보고 있으면 강물이 어떻게 흐르는지 보여. 던지는 것보다 기다리는 게 낚시지.' }],
  'fog-sia-illusion': [
    { speaker: '안개 속', text: '안개 속에 선 작은 아이가 시온을 보고 말없이 손을 흔든다.' },
    hero('등불을 비춰도 그림자가 없어. …시아는 여기 없어.'),
  ],
  'npc-ferry-fisher': [{ speaker: '나루 어부', portrait: 'ferry-fisher', text: '갈대밭 물가에 그물 세 개가 엉켰어. 마물이 어슬렁거려 손도 못 대고 있지.' }],
  'npc-innkeeper-wife': [{ speaker: '핀의 어머니', portrait: 'innkeeper-wife', text: '비만 오면 여관 지붕이 새요. 잘 마른 갈대를 얹으면 한동안은 버틸 텐데.' }],
  'npc-mill-apprentice': [{ speaker: '방앗간 젊은이', portrait: 'mill-apprentice', text: '물레방아가 멈춘 뒤로 방앗간이 조용해졌어요. 형이 빨리 돌아왔으면 좋겠는데….' }],
  'npc-fisher-daughter': [{ speaker: '어부의 딸', portrait: 'fisher-daughter', text: '아빠 찌를 꼭 쥐고 기다리고 있어요. 강 안개가 얼른 걷혔으면 좋겠어요.' }],
  'npc-herbalist-elder': [{ speaker: '약초 가게 할머니', portrait: 'herbalist-elder', text: '요즘 나루 밤안개가 영 심상치 않구먼. 젊은이도 밤엔 조심하게.' }],
  'npc-bram': [{ speaker: '브람', portrait: 'bram', text: '앞서 가라. 뒤에 남은 사람은 내가 챙기겠다.' }],
  'npc-mirel': [{ speaker: '미렐', portrait: 'mirel', text: '잠깐 쉬어 가세요. 상처부터 살펴볼게요.' }],
  'npc-kairen': [{ speaker: '카이렌', portrait: 'kairen', text: '불편한 것이 있으면 말씀하십시오.' }],
  'npc-velka': [{ speaker: '벨카', portrait: 'velka', text: '내 앞길은 내가 정해. 너도 남의 말만 듣고 걷지는 마.' }],
  'npc-razen': [{ speaker: '라젠', portrait: 'razen', text: '어떤 소식을 찾나? 듣고 싶은 말과 필요한 말은 다를 수 있지.' }],
  'east-pass-sign': [{ speaker: '이정표', text: '동쪽 고갯길 · 서쪽: 동쪽 개울가 · 동쪽: 물안개 나루\n고개 쉼터에서 쉬어 가세요. 안개 까마귀 무리를 조심하세요.' }],
  'npc-fog-innkeeper': [{ speaker: '여관 주인', portrait: 'fog-innkeeper', text: '방은 남아돌아. 묵어 갈 거면 밤엔 귀를 꼭 막고, 문밖으로는 한 발짝도 나가지 말게.' }],
  'village-sign': [
    { speaker: '표지판', text: '로웬 마을 광장\n북쪽: 집들 · 남쪽: 들판 · 서쪽: 숲길 · 동쪽: 개울가' },
    { speaker: HERO_NAME, portrait: 'hero-neutral', text: '표지판에 누가 수확제 리본을 묶어 놨네. 리네아 솜씨다.' },
  ],
  'south-field-sign': [
    { speaker: '표지판', text: '남쪽 들판\n북쪽: 로웬 마을 (슬라임·물방울 버섯 출몰 주의)' },
    { speaker: HERO_NAME, portrait: 'hero-neutral', text: '풀이 무릎까지 자랐네. 슬라임이 숨어 있기 딱 좋겠어.' },
  ],
  'west-forest-sign': [
    { speaker: '표지판', text: '서쪽 숲길\n동쪽: 로웬 마을\n물방울 버섯·쇠비늘 도마뱀 출몰 주의' },
    { speaker: HERO_NAME, portrait: 'hero-neutral', text: '낮인데도 컴컴하네. 길에서 벗어나지 말자.' },
  ],
  'east-stream-sign': [
    { speaker: '표지판', text: '동쪽 개울가\n서쪽: 로웬 마을 · 동쪽: 동쪽 고갯길' },
    { speaker: HERO_NAME, portrait: 'hero-neutral', text: '물소리 시원하다. 바위가 미끄러우니까 천천히 가자.' },
  ],

  'hooded-figure': [{ speaker: '두건 쓴 사람', text: '…….' }],
  'guard-west': [{ speaker: '서문 병사', portrait: 'soldier', text: '이 문을 나가면 서쪽 숲길입니다. 길로만 다니시고, 어두워지기 전에 돌아오세요.' }],
  'guard-east': [{ speaker: '동문 병사', portrait: 'soldier', text: '개울에 가세요? 바위가 젖어서 미끄럽습니다. 어제도 한 분 빠졌어요.' }],
  'npc-rick': [{ speaker: '릭', portrait: 'rick', text: '…저 이제 문 앞을 잘 지켜요.' }],
  'guard-south': [{ speaker: '남문 병사', portrait: 'soldier', text: '문밖은 남쪽 들판입니다. 물약은 채우셨죠? 위험하면 바로 뛰어 들어오세요.' }],
  'guard-patrol': [{ speaker: '순찰 병사', portrait: 'soldier', text: '순찰 중입니다. 축제 전날이라 다들 들떠 있네요. …저도 조금요.' }],

  // 2장 인물의 기본 대사. 조안은 구출 뒤의 대사이며, 본편에서는 구출 단계에 맞춰 배치한다.
  'npc-evan': [
    { speaker: '에반', portrait: 'evan', text: '지금은 배를 띄우지 않아. 밤에 종이 울리거든… 귀를 막고 있어.' },
  ],
  'npc-joan': [
    { speaker: '조안', portrait: 'joan', text: '여울 너머까지는 내가 안내할게. 강가에서는 발밑부터 살펴.' },
  ],
  'east-bank-trail': [
    { speaker: HERO_NAME, portrait: 'hero-neutral', text: '발톱 자국이 깊네. 주물터 가는 길에서 본 거랑 똑같아.' },
    { speaker: '조안', portrait: 'joan', text: '아빠가 말한 동쪽 숲길이 여기야. 북쪽 여울에서 내려오다가 숲으로 꺾었네. 이거 따라가자.' },
  ],
  'npc-marta': [
    { speaker: '마르타', portrait: 'marta', text: '쇠도 청동도 서두르면 못 써. 어디, 고칠 물건이 있느냐?' },
  ],
  'npc-morgan': [
    { speaker: '모르간', portrait: 'morgan', text: '나루에 오신 걸 환영합니다. 곤란한 일이 있으면 말씀하시지요.' },
  ],
  'npc-finn': [
    { speaker: '핀', portrait: 'finn', text: '어른들은 내 말을 잘 안 믿어. 하지만 난 봤어. 밤에 강가에서.' },
  ],
  'npc-warehouse-worker': [{ speaker: '창고 일꾼', text: '바쁘다, 바빠. 짐 나르는데 앞길 막지 마.' }],
  'npc-fern': [
    { speaker: '페른', portrait: 'fern', text: '어서 오게. 길 떠나는 사람한테 필요한 건 다 있네. 천천히 골라 보게.' },
  ],
  'npc-dor': [
    { speaker: '도르', portrait: 'dor', text: '고개를 넘을 참인가? 물부터 한 모금 마시게. 산길에서는 쉬어 가는 것도 일이야.' },
  ],

  // 로웬 마을 사람들의 첫날 대사 (docs/story-chapter1.md: 수확제 전날, 평화로운 하루. 아주 작은 복선만 둔다)
  'npc-serena': [
    { speaker: '세레나', portrait: 'serena', text: '시온, 나가니? 오늘 저녁은 축제 전야니까 해 지기 전에 들어오렴.' },
    { speaker: '세레나', portrait: 'serena', text: '시아가 아침부터 뭘 그렇게 몰래 만드는지 모르겠구나. 너는 알고 있지?' },
    hero('글쎄요. 저도 비밀이라고 들었어요.'),
    { speaker: '세레나', portrait: 'serena', text: '너희 둘 다 비밀이 많아졌어. …다 컸다는 거겠지.' },
  ],
  'npc-sia': [
    { speaker: '시아', portrait: 'sia', text: '오빠! 엄마한테 비밀인 거 있는데, 이따 수련 끝나고 알려 줄게!' },
    hero('또 뭔데? 사고만 치지 마.'),
    { speaker: '시아', portrait: 'sia', text: '사고 아니거든! 아, 언니네 창문 끈이 헐거워졌대. 이따 내가 가서 묶어 줘야지.' },
    { speaker: '시아', portrait: 'sia', text: '…요즘 밤마다 이상한 꿈을 꿔. 누가 멀리서 부르는 것 같은.' },
    hero('요즘 잠을 설쳐서 그래. 걱정 마, 오늘 밤엔 재밌게 놀자.'),
    { speaker: '시아', portrait: 'sia', text: '응! 축제 때 같이 등불 띄우는 거 잊지 마!' },
  ],
  'npc-linea': [
    { speaker: '리네아', portrait: 'linea', text: '아직 안 갔어? 루안 아저씨가 광장 수련소에서 기다리실걸. 늦으면 또 잔소리 듣겠다.' },
    hero('알았어, 지금 바로 갈게.'),
    { speaker: '리네아', portrait: 'linea', text: '등불 장식은 내가 마저 해 놓을게. 오늘 밤 잔치 끝나고 시아랑 셋이서 띄우자!' },
  ],
  'npc-ruan': [
    { speaker: '루안', portrait: 'ruan', text: '왔구나. 축제 전 마지막 수련이다. 대충 할 생각은 말아라.' },
    { speaker: '루안', portrait: 'ruan', text: '검은 힘으로 휘두르는 게 아니다. 상대를 보고, 물러설 때를 아는 거지.' },
    { speaker: '루안', portrait: 'ruan', text: '…그리고 등 뒤에 누가 있는지 잊지 않는 것. 나는 그걸 늦게 배웠다.' },
    hero('네, 스승님.'),
  ],
  'npc-herman': [
    { speaker: '헤르만', portrait: 'herman', text: '축제 준비는 순조롭네. 올해는 수확도 넉넉하고.' },
    { speaker: '헤르만', portrait: 'herman', text: '…요즘 밤이 유난히 조용하구먼. 괜한 걱정이겠지만.' },
    { speaker: '헤르만', portrait: 'herman', text: '허허, 늙으면 걱정만 는다네. 오늘은 다들 마음껏 즐기게.' },
  ],
  'npc-eila': [
    { speaker: '에일라', portrait: 'eila', text: '다친 데는 없지? 수련하다 다치면 참지 말고 바로 오렴.' },
    { speaker: '에일라', portrait: 'eila', text: '축제 날엔 꼭 다치는 사람이 나오거든. 약초를 넉넉히 말려 둬야겠다.' },
    hero('작년엔 도란 아저씨가 등불 매달다 떨어지셨죠.'),
    { speaker: '에일라', portrait: 'eila', text: '그래, 올해는 사다리부터 내가 붙잡고 있어야겠어.' },
  ],
  'npc-merina': [
    { speaker: '메리나', portrait: 'merina', text: '어서 와! 들판이나 숲길 나갈 때 해독 약초 하나 챙겨 둘래? 독에 걸렸을 때 바로 씹으면 돼.' },
    hero('알겠어요, 들판 나가기 전에 꼭 챙길게요.'),
    { speaker: '메리나', portrait: 'merina', text: '장부를 보면 마을 사정이 다 보여. 올해는 다들 웃는 얼굴이야. 테온은 외상값만 빼고.' },
  ],
  'npc-doran': [
    { speaker: '도란', portrait: 'doran', text: '오, 시온! 그 나무검 들고 또 수련 가냐?' },
    hero('아저씨가 진짜 검 두들겨 주실 때까지는 이걸로 버텨야죠.'),
    { speaker: '도란', portrait: 'doran', text: '하하, 꼭 한 자루 두들겨 주마! 그때까지 손목 아껴 두라고!' },
    { speaker: '도란', portrait: 'doran', text: '요즘 숲에서 잡혔다는 도마뱀 비늘을 하나 봤는데, 쇠처럼 단단하더라. 마물 주제에 웬 쇠비늘인지.' },
  ],
  'npc-rosetta': [
    { speaker: '로제타', portrait: 'rosetta', text: '어머, 시온! 오늘 밤 광장에서 축제 전야 잔치 하는 거 알지? 음식은 우리 여관에서 다 차려 내갈 거야.' },
    { speaker: '로제타', portrait: 'rosetta', text: '마을 사람이 다 모여도 국은 넉넉해. 냄비째 들고 나갈 거니까 그릇만 챙겨 와.' },
    { speaker: '로제타', portrait: 'rosetta', text: '배고프면 언제든 들러. 국은 늘 끓고 있으니까.' },
  ],
  'npc-vernel': [
    { speaker: '베르넬', portrait: 'vernel', text: '아, 미안. 이 옛 기록을 옮겨 적느라 정신이 팔려서 못 봤네.' },
    { speaker: '베르넬', portrait: 'vernel', text: '여기 그려진 표식… 북쪽 유적 입구 쪽에서 본 것과 비슷한데. 안쪽은 무너져서 들어가 보질 못했어.' },
    { speaker: '베르넬', portrait: 'vernel', text: '축제가 끝나면 다시 가 볼 생각이야. 그때 너도 같이 갈래? 하하, 농담이야.' },
    hero('농담이라도 불러 주세요. 저도 안쪽이 좀 궁금하거든요.'),
  ],
  'npc-teon': [
    { speaker: '테온', portrait: 'teon', text: '시온! 오늘도 들판 나가? 슬라임 조심하고.' },
    hero('응, 수련 끝나면 한번 둘러보려고. 요즘 별일 없었어?'),
    { speaker: '테온', portrait: 'teon', text: '숲길 쪽에 마물이 늘었대. 루안 선생님께도 말씀드려 놨어.' },
    { speaker: '테온', portrait: 'teon', text: '그래도 남쪽 입구는 내가 지키니까 걱정 마! 오늘 밤 잔치 때도 자리 안 비울 거야.' },
  ],
  // 3장 사람들 (평소 대사는 story/chapterThree.ts chapterThreeDialogue가 먼저 고른다)
  'npc-enok': [{ speaker: '에녹', portrait: 'enok', text: '어머니 아우레아의 은총이 함께하시길.' }],
  'npc-pilgrim': [{ speaker: '순례자', text: '흰 꽃의 치유사님을 뵈러 가는 길이에요.' }],
  'npc-basque': [{ speaker: '바스크', portrait: 'basque', text: '버들목 역참이오.' }],
  'npc-ren': [{ speaker: '렌', portrait: 'ren', text: '지도 한 장? 길 잃는 값보다는 싸.' }],
  'npc-dona': [{ speaker: '도나', portrait: 'dona', text: '어서 오세요.' }],
  'npc-arin': [{ speaker: '아린', portrait: 'arin', text: '안녕!' }],
  'npc-willow-innkeeper': [{ speaker: '여관 주인', portrait: 'willow-innkeeper', text: '버들목 여관이오.' }],
  // 연못골 사람들 (3장 메인 3)
  'npc-kaya': [{ speaker: '카야', portrait: 'kaya', text: '물은 내 물통 걸로 마셔.' }],
  'npc-odel': [{ speaker: '오델', portrait: 'odel', text: '연못골일세.' }],
  'npc-pond-villager': [{ speaker: '연못골 사람', text: '아프지 않아…' }],
  'npc-fork-pilgrim': [{ speaker: '순례자', portrait: 'fork-pilgrim', text: '하얀 샘까지는 아직 멀어요.' }],
  // 4장 (story/chapterFour.ts). 탈영병 일행 중 첫째 사내가 대표로 이야기한다.
  'npc-pio': [{ speaker: '피오', portrait: 'pio', text: '형 칼, 나도 언젠가 그렇게 휘두를 거야.' }],
  'npc-hanna': [{ speaker: '한나', portrait: 'hanna', text: '고맙다는 말은 따뜻한 죽으로 할게요.' }],
  'npc-orsa': [{ speaker: '오르사', portrait: 'orsa', text: '여기 적힌 이름은 다 살아서 북쪽에 닿아야 하오.' }],
  'npc-deserter': [{ speaker: '굶주린 탈영병', portrait: 'deserter-a', text: '…빵 고맙다.' }],
  'npc-gord': [{ speaker: '고드', portrait: 'gord', text: '재너미 역참지기 고드요. 편지든 사람이든, 고개를 넘는 건 다 여기서 쉬어 가지.' }],
  'npc-toma': [{ speaker: '토마', portrait: 'toma', text: '바퀴가 또 삐걱거려. 눈보라 고개까지는 버텨야 할 텐데.' }],
  // 5장 (story/chapterFive.ts)
  'npc-lily-priest': [{ speaker: '순례 사제', portrait: 'lily-priest', text: '백합 수도회의 순례 수레라오. 앓는 이들을 하얀 샘까지 실어 나르지.' }],
  'npc-hospice-gatekeeper': [{ speaker: '치유원 문지기', portrait: 'hospice-gatekeeper', text: '하얀 샘 치유원입니다. 외부인은 수도회의 증표가 있어야 합니다.' }],
  'npc-white-spring-innkeeper': [{ speaker: '여관 안주인', portrait: 'white-spring-innkeeper', text: '순례자 여관이에요. 치유원 줄이 길어서 다들 여기서 묵고 올라가요.' }],
  'npc-white-spring-outfitter': [{ speaker: '용품점 장인', portrait: 'white-spring-outfitter', text: '어서 오세요. 순례길 여행 물품도 갖추고 있고, 이가 나간 칼날이나 닳은 가죽도 손봐 드립니다.' }],
  'npc-lily-abbess': [{ speaker: '수녀 원장', portrait: 'lily-abbess', text: '백합 수도회의 원장이에요. 줄은 저 끝까지랍니다.' }],
  'npc-hospice-examiner': [{ speaker: '검사 담당 수사', portrait: 'hospice-examiner', text: '백합 수도회에서 몸 안의 흐름을 살피는 일을 맡고 있습니다.' }],
  'npc-hospice-patient-a': [{ speaker: '순례자', portrait: 'hospice-patient-a', text: '미렐 님 손이 닿으면 다 낫는대요.' }],
  'npc-hospice-patient-b': [{ speaker: '순례자', portrait: 'hospice-patient-b', text: '미렐 님 손이 닿으면 다 낫는대요.' }],
  'npc-hospice-patient-c': [{ speaker: '순례자', portrait: 'hospice-patient-c', text: '미렐 님 손이 닿으면 다 낫는대요.' }],
  'npc-hospice-patient-seated': [{ speaker: '환자', portrait: 'hospice-patient-seated', text: '미렐 님 손이 닿으면 다 낫는대요.' }],
  'npc-gorge-pilgrim': [{ speaker: '순례자', portrait: 'gorge-pilgrim', text: '국이 이렇게 맛있는 거였나. 세 그릇째예요.' }],
  'npc-gorge-grandma': [{ speaker: '순례자 할머니', portrait: 'gorge-grandma', text: '밥은 먹고 다니지? 여기 국이 맛있어.' }],
  'npc-lumiera': [{ speaker: '루미에라', portrait: 'lumiera', text: '다음에 또 만나면, 그때는 앉아서 얘기해요.' }],
  'npc-iris': [{ speaker: '이리스', portrait: 'iris', text: '소리만 안 지르면 돼. 벽이 잠귀가 밝거든.' }],
  'npc-graben-gatekeeper': [{ speaker: '문지기', portrait: 'graben-gatekeeper', text: '용건을 말씀하십시오.' }],
  'npc-old-mason': [{ speaker: '석공', text: '머리 조심하시오. 돌은 말을 안 하고 떨어지니까.' }],
  'npc-graben-mason': [{ speaker: '석공', portrait: 'graben-mason', text: '조심하세요, 돌 떨어져요.' }],
  'npc-graben-knight': [{ speaker: '그라벤 기사', text: '구령을 기다리는 중입니다.' }],
  'npc-graben-clerk': [{ speaker: '서기관', text: '제7조 서류 건으로 오셨습니까.' }],
  'npc-graben-merchant': [{ speaker: '그라벤 상인', text: '종탑 거리 잡화점입니다. 필요한 물건이 있으면 말씀하세요.' }],
  'npc-graben-smith': [{ speaker: '그라벤 대장장이', text: '쇠 다듬으러 왔소? 모루는 늘 달궈져 있소.' }],
  'npc-graben-medic': [{ speaker: '기사단 의무병', text: '다친 곳이 있으시면 봐 드리겠습니다.' }],
  'npc-benya': [{ speaker: '베냐', text: '포구에서 그물 깁던 솜씨로 천막을 고치고 있소.' }],
  'npc-ida': [{ speaker: '이다', text: '우리 염소, 성벽 밑 풀도 잘 먹어.' }],
  // 14장 (story/chapterFourteen.ts)
  'npc-jorn': [{ speaker: '요른', portrait: 'jorn', text: '왔냐.' }],
  'npc-nora': [{ speaker: '노라', portrait: 'nora', text: '지붕 아래 점 하나, 콩알만 한 우리 아이!' }],
  'npc-sun-villager': [{ speaker: '마을 사람', text: '여긴 해가 하루에 한 시간밖에 안 들어요. 거울이 나머지를 벌어다 주지.' }],
  'npc-parcel-stranger': [{ speaker: '낯선 나그네', text: '실례합니다.' }],
  'npc-cart-driver': [{ speaker: '수레 몰이꾼', portrait: 'cart-driver', text: '말이 놀라 줄을 끊고 먼저 성읍에 와 있더이다. 나보다 낫소.' }],
  'npc-tessa': [{ speaker: '테사', portrait: 'tessa', text: '버들목에서 왔어요. 치유원 줄이 너무 길어서 여기서 며칠째 기다리고 있어요.' }],
  'npc-magda': [{ speaker: '마그다', portrait: 'magda', text: '언 손발은 쑥물에 담그고, 베인 데는 이리 보여요.' }],
  'npc-tavern-keeper': [{ speaker: '주막 주인', portrait: 'tavern-keeper', text: '뜨끈한 국 한 그릇? 행렬 사람이면 반값이오.' }],
} satisfies Record<string, DialogueLine[]>;

export type DialogueId = keyof typeof DIALOGUES;
