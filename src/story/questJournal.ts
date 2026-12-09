import {
  QUESTS, completedSteps, isSubPaused, questSections, sectionRange,
  type QuestDef, type QuestId, type QuestProgress, type QuestState, type QuestStatus, type StepReward,
} from './quests.ts';

/**
 * 퀘스트 창(ui/QuestJournal.ts)에 보여 줄 글.
 * - summary: 목록에 나오는 한 줄 요약.
 * - log: 지금까지 있었던 일을 대화에서 줄여 적은 것. log[0]은 받을 때, log[k]는 k번째 목표를 마쳤을 때다.
 *   그래서 길이는 목표 수(steps가 없으면 1) + 1이다. 아직 하지 않은 목표의 글은 보이지 않는다(미리 알려 주지 않게).
 * - outcome: 퀘스트를 끝냈을 때(보고까지 마친 뒤) 들은 이야기.
 * - sections: 작은 단락(QuestDef.sections)이 있는 큰 퀘스트만, 단락마다 끝낸 뒤 보여 줄 한 줄 요약.
 * Phaser를 쓰지 않아 tools/quest-journal.test.mjs가 직접 불러 검사한다.
 */
export interface JournalEntry {
  summary: string;
  log: string[];
  outcome: string;
  sections?: string[];
}

export const QUEST_JOURNAL: Record<QuestId, JournalEntry> = {
  // ---------------------------------------------------------------- 1장 메인
  'ruan-training': {
    summary: '축제 전, 루안 스승님과 마지막 수련을 한다.',
    log: [
      '스승님이 축제 전 마지막 수련으로, 세 번째 일격까지 끝까지 이어 휘둘러 보라고 했다.',
      '세 번째 일격까지 세 번 이어 냈다.',
    ],
    outcome: '칼끝이 제대로 따라온다는 칭찬을 들었다.',
  },
  'ruan-dodge': {
    summary: '칼을 쥔 채 몸을 빼는 법을 익힌다.',
    log: [
      '상대가 몸을 움츠렸다 덤벼드는 순간에 빠지면 틈을 얻는다며, 세 번 피해 보라고 했다.',
      '몸이 기억할 때까지 세 번 몸을 뺐다.',
    ],
    outcome: '발이 가볍다는 말을 들었다. 하지만 매번 피할 수는 없다고 했다.',
  },
  'ruan-parry': {
    summary: '덤벼드는 순간 칼을 세워 공격을 받아낸다.',
    log: [
      '피할 수 없을 땐 칼로 받아내라며, 남쪽 들판의 슬라임으로 두 번 받아내 보라고 했다.',
      '들판의 슬라임이 덤벼드는 순간 칼을 세워 두 번 받아냈다.',
    ],
    outcome: '칼끝이 울리는 그 느낌을 잊지 말라고 했다.',
  },
  'ruan-field': {
    summary: '남쪽 들판의 슬라임으로 실전 감각을 익힌다.',
    log: [
      '남쪽 입구 너머 들판에서 슬라임 다섯 마리를 잡아 오라고 했다.',
      '남쪽 들판의 슬라임 다섯 마리를 물리쳤다.',
    ],
    outcome: '스승님이 잘 싸우고 돌아왔다고 칭찬했다.',
  },
  'eila-potion': {
    summary: '치유소의 에일라에게 물약 쓰는 법을 배운다.',
    log: [
      '스승님이 상처를 보이고 약 쓰는 법도 배우라며, 마을 북쪽 치유소의 에일라에게 보냈다.',
      '에일라는 다치면 참지 말고 물약을 마시라며, 물약 병은 두 번 마실 만큼 들었고 치유소에서 다시 채워 준다고 했다.',
      '물약 병으로 한 모금 마셔 보았다.',
    ],
    outcome: '에일라가 마신 만큼 병을 다시 채워 주었다. 물약은 아끼다 쓰러지면 소용없다고 했다.',
  },
  'vernel-resonance': {
    summary: '칼끝의 울림, 공명을 끌어내 본다.',
    log: [
      '에일라가 베르넬이 칼끝의 울림 이야기로 나를 찾는다고 전해 주었다.',
      '베르넬이 울림을 모아 몸에 두르는 옛 검사들 이야기를 들려주었다. 구슬 다섯 개가 차면 잠깐 동안 더 세게 베고 덜 다친다고 한다.',
      '칼끝의 울림을 끌어내 공명을 써 보았다.',
    ],
    outcome: '스승님도 그 울림을 안다며, 함부로 믿지도 버리지도 말라고 했다.',
  },
  'ruan-forest': {
    summary: '서쪽 숲길에 늘어난 마물을 정리한다.',
    log: [
      '테온 말로는 요즘 서쪽 숲길에 마물이 늘었다고 한다. 축제 전에 다섯 마리를 정리하기로 했다.',
      '서쪽 숲길의 마물 다섯 마리를 물리쳤다.',
    ],
    outcome: '이맘때 이렇게 늘어난 적은 없었다며, 숲에서 본 것을 테온에게 전해 달라고 했다.',
  },
  'watch-report': {
    summary: '숲의 상황을 남쪽 입구의 테온에게 전한다.',
    log: [
      '스승님이 숲에서 본 것을 남쪽 입구의 테온에게 직접 전해 달라고 했다.',
      '테온에게 숲에 마물이 평소보다 많았다고 전했다. 테온은 입구 경계를 더 살피겠다고 했다.',
    ],
    outcome: '테온이 축제 준비를 도와 달라며, 로제타 아주머니가 등불 재료를 챙겨 두었다고 했다.',
  },
  'festival-supplies': {
    summary: '여관에서 등불 재료를 받아 리네아에게 전한다.',
    log: [
      '테온이 여관에서 등불 재료를 받아 리네아에게 전해 달라고 했다.',
      '로제타 아주머니에게 등불 종이와 끈을 받았다.',
      '리네아에게 재료를 전했다. 이것만 달면 장식은 끝이라고 했다.',
    ],
    outcome: '시아도 돕겠다고 와서, 창문 끈을 또 자기가 묶어 준다고 했다.',
  },
  'sia-knot': {
    summary: '시아가 묶은 창문 끈 이야기를 듣는다.',
    log: [
      '리네아가 시아에게 말을 걸어 보라고 했다.',
      '시아가 리네아의 창문 끈을 두 번 감고 끝을 안쪽에 숨겨 단단히 묶었다. 등불은 나중에 같이 띄우자고 했다.',
      '리네아는 시아가 묶은 매듭은 보기만 해도 알아본다고 했다.',
    ],
    outcome: '헤르만 촌장님이 등불대를 세울 일손을 찾는다는 말을 들었다.',
  },
  'harvest-help': {
    summary: '헤르만 촌장님의 등불대 세우기를 돕는다.',
    log: [
      '촌장님께 도와드릴 일이 있는지 여쭤보기로 했다.',
      '촌장님이 대장간의 도란에게 걸쇠를, 잡화점의 메리나에게 초를 받아 와 달라고 했다.',
      '도란에게 등불 걸쇠를 받았다. 올해는 바람에 떨어지는 등불이 없을 거라고 한다.',
      '메리나에게 오래 타는 초를 받았다. 리네아와 시아 옆자리는 비워 두라고 했다.',
      '걸쇠와 초를 전해 광장의 등불대를 다 세웠다.',
    ],
    outcome: '촌장님이 남쪽 입구가 어수선하다며 해 지기 전에 살펴봐 달라고 했다.',
  },
  'evening-patrol': {
    summary: '해 지기 전에 남쪽 입구를 살핀다.',
    log: [
      '남쪽 입구를 살펴보고 테온에게 알려 주기로 했다.',
      '남쪽 입구에 처음 보는 잿빛 나방이 잔뜩 모여 있었다. 가까이 가도 날아가지 않았다.',
    ],
    outcome: '테온도 처음 보는 나방이라며, 들판 쪽에서 계속 날아오는 것 같다고 했다.',
  },
  'moth-trail': {
    summary: '들판에 모인 잿빛 나방을 쫓고 어디서 오는지 살핀다.',
    log: [
      '테온이 들판에 모인 나방을 쫓아 달라고 했다. 가루를 뒤집어쓰면 몸이 무거워진다고 한다.',
      '남쪽 들판의 잿빛 나방 넷을 쫓아냈다.',
      '나방이 앉았던 풀이 불에 탄 것도 아닌데 잿빛으로 바스러져 있었다.',
    ],
    outcome: '테온은 축제가 끝나면 촌장님께 말씀드리자며, 오늘 밤 입구는 자기가 지키겠다고 했다.',
  },
  'festival-eve': {
    summary: '준비를 마치고 수확제 잔치를 시작한다.',
    log: [
      '로제타 아주머니께 준비됐다고 하면 잔치가 시작된다고 했다.',
      '로제타 아주머니와 함께 광장의 잔치에 나갔다.',
    ],
    outcome: '모닥불 둘레에서 모두 함께 수확제를 즐겼다. 그리고 차가운 바람과 함께 경보가 울렸다.',
  },
  'village-raid': {
    summary: '수확제의 밤, 권속의 습격에서 마을을 지킨다.',
    log: [
      '수확제의 밤, 남쪽 입구로 권속이 들어왔다. 스승님과 함께 칼을 뽑았다.',
      '남쪽 입구로 들어온 권속을 막아 냈다.',
      '다친 테온이 몇 놈이 여관 골목으로 빠졌다며, 갇힌 사람들을 구해 달라고 했다.',
      '여관 앞 골목의 권속을 막아 냈다.',
      '여관으로 피한 어머니는 무사했다. 시아는 리네아와 북쪽 집 쪽으로 먼저 갔다고 한다.',
      '마을 북쪽 길을 막은 권속과 부식의 집행자를 쓰러뜨렸다.',
      '리네아의 집 옆 골목에 리네아가 들고 가던 손등불이 깨진 채 떨어져 있었고, 그 옆에 시아의 머리끈이 있었다.',
      '사람들이 쓰러진 리네아를 업어 왔고, 시아는 보이지 않는다고 했다. 스승님도 크게 다쳤다.',
    ],
    outcome: '권속은 물러갔다. 스승님은 가족부터 찾아보라며, 혼자 너무 멀리 가지는 말라고 했다.',
  },
  'missing-sia': {
    summary: '사라진 시아의 행방을 찾는다.',
    log: [
      '스승님이 어머니와 이야기하고 집도 살펴보라고 했다.',
      '어머니 말로는 시아가 아직 돌아오지 않았고 집에도 없다고 한다.',
      '집 문은 열려 있었지만 비어 있었다. 시아가 돌아온 흔적은 없었다.',
      '에일라 말로는 리네아의 몸에 권능의 흔적 같은 기운이 남아, 상처를 치료해도 사라지지 않는다고 한다.',
      '깨어난 리네아는 시아를 감싸 안았다가 갑자기 숨이 막혀 쓰러졌다고 했다. 눈을 떠 보니 시아가 없었다고 한다.',
    ],
    outcome: '헤르만 촌장님이 이번 일과 관계가 있을지 모를 오래된 서신을 꺼냈다고 한다.',
  },
  'sealed-letter': {
    summary: '촌장 집안의 오래된 서신을 확인한다.',
    log: [
      '에일라가 촌장님께 가 보라며, 서신은 베르넬이 알아볼지도 모른다고 했다.',
      '대대로 지켜 온 서신을 열었지만 글자가 너무 오래되어 읽을 수 없었다.',
      '베르넬은 서신의 표식이 북쪽 유적에서 본 것, 들판에서 나온 석판 조각의 무늬와 같다고 했다.',
    ],
    outcome: '베르넬이 유적에 들어갈 준비를 알아보기로 했다. 도란이 밤새 대장간 불을 켜 두고 나를 찾는다고 한다.',
  },
  'first-sword': {
    summary: '대장간의 도란을 찾아간다.',
    log: [
      '베르넬이 대장간의 도란에게 들러 보라고 했다.',
      '도란이 밤새 두들긴 검을 건네주었다. 리네아는 안정되어 자기 집으로 옮긴다고 한다.',
    ],
    outcome: '이 검은 앞으로 더 단단하게 고쳐 나갈 수 있으니, 언제든 대장간으로 오라고 했다.',
  },
  // ---------------------------------------------------------------- 2장 메인
  'fern-cart': {
    summary: '남문 안쪽에 들어온 행상인의 수레를 돕는다.',
    log: [
      '도란이 덮개가 다 찢긴 행상인 수레가 남문에 들어왔다며 가 보라고 했다.',
      '행상인 페른의 수레 덮개를 잿빛 나방 떼가 뜯었다고 한다. 넷쯤이 아직 남쪽 들판에 있다.',
      '남쪽 들판에 남은 잿빛 나방 넷을 쫓았다.',
      '페른이 동쪽 고개 너머 나루가 멈췄다는 소문과, 검은 짐승 무리가 누굴 호위하듯 동쪽 고개로 가더라는 이야기를 들려주었다.',
    ],
    outcome: '페른의 수레에서 여행 물품을 살 수 있게 되었다.',
  },
  farewell: {
    summary: '동쪽으로 떠나기 전, 모두에게 인사한다.',
    log: [
      '떠나기 전에 모두에게 인사부터 하기로 했다.',
      '스승님은 검과 눈을 믿고, 길에서 만나는 사람들에게 기대는 것도 실력이라고 했다.',
      '어머니는 시아를 데려오고, 꼭 돌아오라고 했다.',
      '리네아는 오늘부터 일지를 쓴다며, 시아에게 언니가 기다린다고 전해 달라고 했다.',
      '에일라는 교단에 리네아를 도울 치유사가 있을지 모르지만, 몸에서 힘을 꺼내는 검사는 절대 받지 말라고 했다.',
      '촌장님이 고갯길로 가는 길을 일러 주고, 마을 사람들이 모은 여비를 건네주었다.',
    ],
    outcome: '로웬은 마을 사람들이 지킨다고 했다. 동쪽으로 길을 나섰다.',
  },
  'mountain-pass': {
    summary: '동쪽 고갯길을 넘는다.',
    log: [
      '동문으로 나가 개울을 따라 고갯길로 향했다.',
      '고갯길을 막은 서리 딱정벌레 셋을 쫓았다.',
      '고개 중턱 돌 쉼터에서 약초꾼 도르를 만났다. 로웬의 경보 소리가 산까지 들렸고, 그 밤 무언가 떼 지어 고개를 넘어 동쪽으로 내려갔다고 한다.',
    ],
    outcome: '요즘 강 위 안개가 밤마다 짙어져 사공들이 배를 묶었다고 한다. 쉼터에서 쉬어 가라고 했다.',
  },
  'pass-shelter': {
    summary: '도르의 쉼터에서 하룻밤을 보낸다.',
    log: [
      '해가 기울면 안개 까마귀가 쉼터 둘레를 맴돈다며, 도르가 쫓아 달라고 했다.',
      '쉼터를 노리던 안개 까마귀 넷을 쫓았다.',
      '도르의 불가에서 하룻밤을 묵었다. 잠이 오지 않아 로웬 쪽 하늘을 오래 바라보았다.',
      '고개 꼭대기에서 물안개 나루를 내려다보았다. 해가 떴는데도 강 위에 안개가 걸려 있고, 배는 모두 묶여 있었다.',
      '도르는 밤마다 짙어지는 안개가 나루 사람들의 근심이라고 했다.',
    ],
    outcome: '나루까지는 내리막으로 반나절이라고 한다. 쉼터는 늘 비워 둘 테니 오가며 쉬어 가라고 했다.',
  },
  'still-ferry': {
    summary: '강을 건널 배를 찾아 멈춘 나루를 돌아본다.',
    log: [
      '도르가 나루의 사공 에반을 찾아가라고 했다.',
      '에반은 배를 띄우지 않겠다고 했다. 검은 무리는 개울이 합쳐지는 곳에서 물살 센 큰 강을 배도 없이 건너갔다고 한다.',
      '여관에서 사당 종의 저주 소문을 들었다. 밤에 종이 울리면 들은 사람이 강으로 걸어 들어가, 벌써 다섯이 사라졌다고 한다.',
      '대장간의 마르타가 풀무를 밟아 달라고 했다. 견습생 토비는 앓아누웠다고 한다.',
      '풀무를 밟다가 화덕 뒤 벽에 걸린 커다란 종 그림을 보았다.',
      '마르타는 자기 집안이 예전에 종을 부었다고만 했다.',
      '여관의 핀이 갈대밭 늪에 걸린 연을 찾아 달라고 했다.',
      '갈대밭 늪의 마물 셋을 쫓았다.',
      '핀의 연을 찾았다. 그 옆 진흙 속에 작은 놋쇠 종이 있었다.',
      '핀에게 연을 돌려주었다. 핀은 오늘 밤 귀를 꼭 막고, 밤엔 절대 밖에 나가지 말라고 했다.',
    ],
    outcome: '그 연은 조안이 만들어 준 것이라고 한다. 핀은 조안이 곧 돌아올 거라고 믿고 있다.',
  },
  'night-bell': {
    summary: '여관에서 밤을 보내며 종소리를 직접 겪는다.',
    log: [
      '핀 말대로 오늘 밤은 여관에서 묵기로 했다.',
      '방을 얻고 귀를 막고 잤다. 밤중에 종소리가 울리고, 여관 주인이 잠든 채 밖으로 걸어 나갔다.',
      '여관 주인을 가로막는 안개 환영 셋을 물리쳤다.',
      '물가에서 안개 위로 발을 올리던 여관 주인을 깨웠다.',
      '아버지를 끌어안은 핀을 달랬다. 핀은 조안의 일까지 아는 걸 전부 말해 주겠다고 했다.',
    ],
    outcome: '여관 주인은 십 년 전 돌아가신 어머니가 강 건너에서 불렀다고 했다. 잠든 사람만 디딜 수 있는 길이 있다.',
  },
  'missing-five': {
    summary: '사라진 다섯 사람의 가족을 찾아간다.',
    log: [
      '날이 밝으면 여관 주인에게 어젯밤 이야기를 더 듣기로 했다.',
      '여관 주인은 어릴 적 저녁 먹으라고 부르던 어머니 목소리를 들었다고 했다. 사라진 사람들의 가족을 찾아가 보라고 했다.',
      '어부의 딸: 아빠는 강에서 잃은 형이 부른다며 문을 열고 나갔다.',
      '약초 가게 할머니: 영감은 스무 해 전 열병으로 간 딸을 부르며 나갔다.',
      '방앗간 젊은이: 형은 군대에서 돌아오지 못한 친구 이름을 부르며 웃었다.',
      '에반: 조안이 제 엄마 목소리를 듣고 대신 갔다. 섬으로 세 번 저어 나갔지만 안개가 배를 돌려보냈다.',
      '마르타: 사위가 몇 해 전 잃은 아내, 마르타의 딸 목소리를 들었다.',
    ],
    outcome: '마르타는 그 목소리가 그리운 사람을 흉내 낼 뿐이니 따라가지 말라고 했다.',
  },
  'two-bells': {
    summary: '두 개의 종소리 중 하나를 쫓는다.',
    log: [
      '핀이 아는 걸 말해 주겠다고 해서 여관에 가 보기로 했다.',
      '핀은 종소리가 두 번 났다고 했다. 강 쪽은 맑고, 창고 쪽은 둔하다. 조안은 안개 위로 걸어갔다고 한다.',
      '해 질 무렵 창고 뒤 갈대밭에서 손종을 흔들던 사내를 붙잡았다. 사내는 입을 다물었고, 모르간이 자기 창고에 가둔다며 데려갔다.',
      '사내가 서 있던 자리에서 초록 녹이 슨 오래된 청동 부스러기를 주웠다.',
      '핀은 그런 사내들이 둘, 셋쯤이고 귀에 노란 것을 꽂고 있었다고 했다.',
      '에반에게 사람들은 빠져 죽은 게 아니라 안개 위로 걸어갔다고 전했다.',
    ],
    outcome: '가짜 종을 울리던 사람은 잡았다. 하지만 강 쪽의 맑은 종소리는 아직 남아 있다.',
  },
  'that-night': {
    summary: '그날 밤 사라진 토비의 발자국을 쫓는다.',
    log: [
      '그날 밤, 강 위에서 다시 맑은 종소리가 울리고 대장간 쪽에서 마르타의 외침이 들렸다.',
      '마르타의 견습생 토비가 이불만 남기고 사라졌다.',
      '광장 흙길에 맨발 자국이 일정한 걸음으로 강 쪽을 향해 나 있었다.',
      '발자국을 가리던 안개 환영 셋을 물리쳤다.',
      '발자국은 물가에서 끊겼다. 빠진 흔적 없이 안개 위로 걸어간 것이다.',
      '에반은 토비가 물 위로 걸어 나가는 걸 봤다고 했다. 진짜 종소리는 사당의 종소리와 똑같다고 한다.',
      '마르타는 청동 부스러기가 자기 집안만 쓰던 사당 종의 청동이라고 했다. 종은 사당에 없다. 누가 떼어 갔다.',
    ],
    outcome: '마르타가 할머니의 노래 첫 줄을 떠올렸다. "청동이 잠들면 안개가 깬다."',
  },
  'marta-song': {
    summary: '마르타 할머니가 부르던 노래의 뒷부분을 찾는다.',
    log: [
      '마르타 할머니께 노래의 뒷부분을 다시 여쭤보기로 했다.',
      '노래의 뒷부분은 나루 북쪽의 옛 주물터 벽에 있다. 큰 강에 드는 얕은 개울을 건너면 된다.',
      '큰 짐승 발자국이 개울 둑을 따라 큰 강으로 이어졌다. 에반이 검은 무리를 본 곳이다.',
      '물가 바위에 시아의 머리끈과 같은 색의 실이 걸려 있었다.',
      '주물터의 보랏빛 물방울 버섯 넷을 물리쳤다.',
      '주물터 벽에서 노래 전체를 찾았다. "꿈을 잣는 손이 사람을 부른다 / 혀를 단 청동이 다시 울면 / 안개는 다시 긴 잠에 든다."',
      '마르타는 "혀를 단 청동"이 종의 추라고 했다. 추 없는 종으로는 안개를 재울 수 없다.',
    ],
    outcome: '열흘 전 거푸집 밀랍이 몽땅 없어졌다고 한다. 청동 부스러기와 노란 밀랍이 모두 모르간의 창고 쪽을 가리킨다.',
  },
  'missing-bronze': {
    summary: '모르간의 창고에 숨어 들어가 사라진 청동 종과 밀랍을 찾는다.',
    log: [
      '청동 부스러기와 노란 밀랍이 모두 모르간의 창고를 가리킨다. 마르타 할머니와 먼저 이야기하기로 했다.',
      '낮에는 일꾼들이 창고를 지킨다. 상자 뒤로 숨어 조용히 들어가야 한다. 칼 소리와 구르는 소리도 들린다.',
      '창고 안에서 운반 장부를 찾았다. "뒷문 → 늪"이라는 기록이 되풀이된다.',
      '안쪽 구석의 천 아래에 사당의 청동 종이 있었다. 곁에는 노란 밀랍 자루가 놓여 있었다.',
      '들어온 모르간이 무릎을 꿇었다. 종을 떼어 온 것도, 가짜 종도, 밀랍도 그가 한 일이었다. 창고 뒷문은 갈대밭 늪으로 이어진다.',
      '강가에서 모르간이 에반에게 말뚝 물길을 털어놓았다. 에반은 "노는 네가 저어라"라고 했다. 섬에 갈 세 사람이 모였다.',
      '밀랍을 마르타 할머니께 가져갔다. 남은 것은 세 사람 몫뿐이다.',
    ],
    outcome: '누가 종을 떼어 갔는지는 사람들이 돌아올 때까지 시온·에반·마르타만 안다. 창고 뒷문의 빗장을 풀면 갈대밭 늪으로 이어지는 지름길이 된다.',
  },
  'bell-tongue': {
    summary: '추가 없는 종. 갈대밭 늪에 빠뜨린 종의 혀를 찾아온다.',
    log: [
      '종은 찾았지만, 노래는 "혀를 단 청동"이라고 했다.',
      '마르타 할머니가 종에 추가 없다고 했다. 종을 나른 모르간에게 물어봐야 한다.',
      '모르간은 추를 갈대밭 늪에 빠뜨렸다고 털어놓았다. 늪까지 앞장서겠다고 한다.',
      '늪 입구에서 모르간이 길을 지킨다. 늪 한가운데 진흙 아래에 쇠 냄새를 맡은 큰 마물이 있다.',
      '진흙 속에 숨었다 튀어나오는 "진흙 아가리"를 쓰러뜨렸다.',
      '진흙 속에서 종의 추를 찾았다.',
      '마르타 할머니가 추를 다시 달았다. 그날 밤 방앗간 젊은이가 종을 쳐 버렸지만, 소리는 둔하게 먹히고 안개는 더 짙어졌다. "종은 제자리에서만 운다."',
      '마르타 할머니께 종을 거는 법을 들었다. 쐐기, 도르래, 세 번 꿴 줄, 강 쪽을 보는 종의 입.',
    ],
    outcome: '종은 섬의 사당에 다시 매달아야 운다. 그리고 그것도 종이 돌아온 것을 알았다.',
  },
  'mist-island': {
    summary: '밀랍 귀마개와 배의 등불을 챙겨, 종을 싣고 안개섬으로 건너간다.',
    log: [
      '종을 섬의 사당에 다시 매달러 간다. 마르타 할머니를 먼저 찾아가자.',
      '마르타 할머니가 밀랍으로 세 사람 몫의 귀마개를 빚었다. "섬에서 아는 얼굴을 만나거든, 등불 아래 그림자부터 보라." 종을 거는 동안 내가 막기로 했다.',
      '모르간이 노를 저어 안개섬에 닿았다. 눈으로는 섬이 자꾸 엉뚱한 쪽에 보였지만, 모르간은 눈을 감고 저었다.',
      '갈림길의 두 표지석에 등불을 비추었다. 오른쪽 길의 표지석에는 그림자가 없었다. 환영이다.',
      '안개 속에 시아가 서 있었다. 곁의 나무에는 그림자가 졌지만, 시아에게는 없었다. 시아는 여기 없다.',
      '사당 둘레에 사람 크기의 안개 고치 여섯 개가 있었다. 가장 먼저 사라진 어부의 고치는 거의 투명했다. 고치는 칼로 갈라지지 않는다.',
      '에반이 조안의 고치 앞에 무릎을 꿇었다. 종은 갈림길까지 옮겨 두었다.',
    ],
    outcome: '사당 들보에 종을 매달면 고치가 풀린다. 그리고 그것이 기다리고 있다.',
  },
  'mist-weaver': {
    summary: '쓰러뜨릴 수 없는 권속에게서, 종이 매달릴 때까지 사람들을 지킨다.',
    log: [
      '모르간과 에반이 종을 메고 올라오기로 했다.',
      '"안개를 잣는 자"가 일어섰다. 칼로는 베어지지 않았지만, 종 가까이 온 몸은 풀리며 물러섰다. 다가오지 못하게 막는 것이 내 몫이었다.',
      '종이 들보에 매달려 울었다. 권속은 강바닥 어딘가로 빨려 들어가 다시 잠들었고, 고치가 이슬처럼 풀렸다.',
      '에반: "이긴 게 아니다. 재운 거지." 조안이 깨어났다.',
    ],
    outcome: '한 번도 제대로 벤 느낌이 없었다. 나는 아직 약하다.',
  },
  'rising-boat': {
    summary: '깨어난 사람들을 배에 태워 나루로 데려간다.',
    log: [
      '깨어난 사람들은 걷지 못한다. 모르간의 배에 눕혀 나루로 데려가야 한다.',
      '여섯 사람을 태운 배가 나루에 닿았다. 섬의 종소리가 강을 따라 들려왔다.',
      '나루의 강가에 가족들이 몰려나왔다. 약초 가게 할머니는 내 상처도 살펴 주고, 한 모금 더 담을 수 있는 물약 병을 건넸다.',
      '조안이 혼자 일어선 날 저녁, 모르간이 무릎을 꿇고 모든 것을 털어놓았다. 마르타 할머니와 에반이 속죄의 조건을 내렸다.',
      '조안이 길잡이로 함께 가겠다고 했다. 검은 무리는 강 건너 동쪽 숲으로 갔다.',
    ],
    outcome: '에반의 배가 다시 떴다. 조안과 함께 강을 건넌다.',
  },
  // ---------------------------------------------------------------- 3장 메인
  'white-flower-mark': {
    summary: '조안과 함께 검은 무리의 발자국을 따라 강가 길을 거슬러 오른다.',
    log: [
      '강을 건넜다. 검은 무리의 발자국이 동쪽 숲에서 지류를 따라 올라간다.',
      '바위 여울에서 발자국이 물속으로 사라졌다. 건너편은 사람이 오를 수 없는 바위 고원이다.',
      '여울가 바위에 흰 꽃이 새겨져 있었다. 조안은 순례자 표식이라고 했다.',
      '풀밭에서 마물에 둘러싸인 순례자 무리를 구했다.',
      '물빛 까치들이 물고 간 흰 꽃 지팡이 셋을 되찾았다.',
      '젊은 순례자 에녹에게 흰 꽃의 치유사 이야기를 들었다. 손을 얹으면 상처가 꽃처럼 아문다고 한다. 버들목에 그분께 나은 아이가 있다.',
      '버들목 역참지기 바스크에게 검은 무리의 소문을 부탁했다.',
      '아린의 손등에는 흰 꽃 모양으로 아문 흉터가 있었다.',
      '도나는 치유사가 사흘을 곁에 있었고, 고친 뒤에도 몹시 지쳐 있었다고 했다. "너무 늦기 전에 닿아야 온전히 낫는다"고.',
      '버들밭의 잿빛 반점의 사냥개 무리를 쓰러뜨렸다. 로웬을 습격한 것과 같은 부식의 기운이었다.',
      '도나에게 알렸다. 오늘은 여관에서 쉬기로 했다.',
      '버들목 여관 주인에게 도나의 이름을 대고 방을 얻었다.',
    ],
    outcome: '버들목 여관에서 하룻밤을 묵었다. 흰 꽃의 치유사라면 리네아를 고칠 수 있을지 모른다.',
    sections: [
      '바위 여울에서 발자국이 끊기고, 여울가에서 흰 꽃 표식을 찾았다.',
      '순례자들을 구하고 지팡이를 되찾아, 흰 꽃의 치유사 이야기를 들었다.',
      '버들목에 닿아 역참에 검은 무리의 소문을 부탁했다.',
      '아린과 도나에게 치유사 이야기를 듣고 버들밭의 사냥개 무리를 쓰러뜨렸다.',
    ],
  },
  'river-end-promise': {
    summary: '조안과 강길 끝에서 헤어지고, 로웬에서 온 편지를 읽고, 남동쪽 길을 알아본다.',
    log: [
      '조안이 내일 아침 버들목 강길 끝 나루터까지 같이 걷자고 했다. 거기까지가 조안이 약속한 길이다.',
      '강길 끝 나루터. 그 위로는 바위 협곡이라 배도 길도 못 오른다. 조안의 강길 안내는 여기까지다.',
      '조안은 아버지 곁으로 돌아간다. "그리운 목소리를 따라가지 마. 시아한테는 네 목소리로 가." 조안이 작은 배를 저어 물길을 내려갔다.',
      '역참에 로웬에서 온 편지 묶음이 와 있었다. 물안개 나루를 거쳐 배달꾼 렌이 날라 왔다.',
      '리네아의 편지는 밝았다. 끝 무렵 글씨가 흔들렸다. 손끝이 둔하고, 손등에 잿빛 점이 생겼다고 한다.',
      '에일라 선생님의 쪽지: 반점이 손끝까지 번졌다. 아직 늦지 않았다. 교단의 땅은 강 건너 남동쪽, 먼 고개 너머다. 검사는 절대 받지 말라고.',
      '페른 아저씨의 쪽지: 사람을 찾으려면 라젠이라는 정보상이 제일 빠르다. 바스크 씨에게 검은 무리의 소식을 다시 부탁하고, 먼저 리네아의 시간을 벌기로 했다.',
      '역참 마당의 지도장수 렌에게 수확제 등불 이야기를 해 주고 지도값을 반으로 깎았다.',
      '렌에게 큰 길 지도를 샀다. 흰 꽃의 치유사는 남동쪽 하얀 샘 치유원에 있고, 가는 길목에 연못골이 있다. 요 며칠 연못골에서 내려온 사람이 없다고 한다.',
      '바스크 씨에게 들었다. 연못골 역참 상자가 열흘째 비어 있다. 에녹 씨 일행도 그쪽으로 올라갔다.',
    ],
    outcome: '연못골을 지나 하얀 샘으로 간다. 리네아의 편지는 품에 넣었다. 답장은 치유사를 찾은 뒤에 쓴다.',
    sections: [
      '강길 끝 나루터에서 조안과 헤어졌다. 이제부터는 혼자 걷는다.',
      '로웬에서 온 편지를 읽었다. 리네아의 손에도 잿빛 반점이 번지기 시작했다.',
      '렌의 큰 길 지도로 남동쪽 하얀 샘까지의 길을 알았다. 길목의 연못골이 조용하다.',
    ],
  },
  'undying-garden': {
    summary: '꽃이 너무 핀 연못골. 물길을 막고 연못의 권속을 쓰러뜨려 묶인 사람들을 깨운다.',
    log: [
      '바스크 씨가 순례자 길을 알려 주었다. 마을 남동쪽 흙길로 나가 연못골로 간다. 에녹 씨 일행이 먼저 올라간 곳이다.',
      '연못골은 온통 꽃밭이었다. 넘친 우물물이 골목마다 고여 있고, 사람들이 덩굴에 감긴 채 눈을 뜨고 웃고 있었다.',
      '홀로 제정신인 사냥꾼 카야를 만났다. 우물물을 마신 사람부터 굳었다고 한다. 마을이 이렇게 된 지 열흘째다.',
      '역참 길 어귀 우물가에서 에녹 씨 일행을 찾았다. 덩굴에 감긴 채 시온을 알아보지 못했다. 카야와 함께 꽃이 짙은 쪽을 살피기로 했다.',
      '연못 사당 우물가에 치유사가 심고 간 흰 꽃 한 송이만 시들어 있었다. 연못으로 물을 대는 큰 물길 셋을 막아야 물이 멈춘다.',
      '서쪽 물길을 지키던 수로지기를 쓰러뜨렸다.',
      '서쪽 수문을 내렸다.',
      '북쪽 물길을 지키던 수로지기를 쓰러뜨렸다.',
      '북쪽 수문을 내렸다.',
      '동쪽 물길을 지키던 수로지기를 쓰러뜨렸다.',
      '동쪽 수문을 내렸다. 골목의 물이 빠지기 시작했지만 사람들은 그대로였다.',
      '연못 위로 물과 물풀이 엉겨 굳은 형상이 솟아올랐다. 얼굴의 물방울 속에 흰 꽃잎 한 장이 떠 있었다. "아프지 않다고 사는 게 아니야."',
      '시들지 않는 정원지기를 쓰러뜨렸다. 물길을 막아 둔 덕에 정원지기는 상처를 메우지 못했다. 카야가 연못가의 물풀 덩굴이를 맡아 주었다.',
      '물방울에 갇혀 있던 흰 꽃잎이 그제야 시들어 우물가에 떨어졌다. 덩굴이 느슨해졌다.',
      '카야와 해가 질 때까지 덩굴을 끊어 사람들을 꺼냈다. 다들 그냥 멈춰 있고 싶었다고 했다.',
      '깨어난 에녹 씨가 물었다. "어머니의 물이 사람을 이렇게 묶을 수도 있나요?" 대답하지 못했다. 에녹 씨 일행은 먼저 하얀 샘으로 떠났다.',
      '촌장 오델 씨에게 들었다. 치유사도 다 고치지 못한 나그네가 있었다. "늦출 수는 있지만, 다 뽑아내지는 못해요." 그래도 시간이 생겼다고 고마워했다고 한다.',
      '카야는 연못골에 남아 마을과 둘레 숲을 지키기로 했다.',
      '연못골 역참 상자에 리네아에게 보낼 답장을 넣었다. 치유사를 찾았어. 아직 만나지는 못했지만, 길은 알아.',
      '남동쪽 첫 갈림길에서 순례자에게 들었다. 하얀 샘의 흰 꽃의 치유사, 미렐 님.',
    ],
    outcome: '흰 꽃이 지나간 길. 산맥 너머 하얀 샘으로 간다.',
    sections: [
      '연못골 사람들이 덩굴에 묶여 웃고 있었다. 사냥꾼 카야만 제정신이었다.',
      '연못으로 드는 물길 셋을 막아 마을의 범람을 멈추었다.',
      '연못의 정원지기를 쓰러뜨렸다. 갇혀 있던 흰 꽃잎이 그제야 시들었다.',
      '사람들이 깨어났다. 치유에도 한계가 있다는 말을 들었다. 그래도 간다.',
      '리네아에게 답장을 보내고, 교단의 땅으로 가는 갈림길에 섰다.',
    ],
  },
  // ---------------------------------------------------------------- 2장 서브
  'linea-ink': {
    summary: '리네아가 일지를 쓸 잉크와 공책을 구해다 준다.',
    log: [
      '리네아가 일지를 써 보겠다며 메리나 아주머니 가게에서 잉크와 공책을 받아다 달라고 했다.',
      '메리나 아주머니가 제일 좋은 잉크와 공책을 값도 받지 않고 내주었다.',
      '리네아에게 건넸다. 리네아는 공책 뒤에서 떼어 낸 편지지를 주며, 가는 곳마다 편지를 써 달라고 했다.',
    ],
    outcome: '리네아의 일지 첫 장: 맑음, 시온이 잉크를 사 옴.',
  },
  'fern-cover': {
    summary: '나방이 갉아 놓은 페른의 수레 덮개를 간다.',
    log: [
      '페른이 수레 덮개를 갈 튼튼한 천을 잡화점에서 받아다 달라고 했다.',
      '메리나 아주머니에게 비가 새지 않는 기름 먹인 천을 받았다.',
      '페른과 함께 새 천을 씌워 수레를 말끔히 고쳤다.',
    ],
    outcome: '수레가 말끔해졌고, 페른이 수고비를 챙겨 주었다.',
  },
  'dor-herbs': {
    summary: '쉼터에 쓸 약초를 고갯길에서 캔다.',
    log: [
      '도르가 바위 그늘마다 숨은 톱니 잎 약초를 다섯 포기만 캐다 달라고 했다. 뿌리째 말고 윗잎만.',
      '고갯길에서 약초 한 포기를 캤다.',
      '약초 두 포기째를 캤다.',
      '약초 세 포기째를 캤다.',
      '약초 네 포기째를 캤다.',
      '약초 다섯 포기를 모두 캤다.',
    ],
    outcome: '도르가 갓 캔 약초를 달여 낸 진액을 물약에 섞었다. 이제 한 모금으로 상처를 더 많이 치료할 수 있다.',
  },
  'leaky-roof': {
    summary: '비가 새는 나루 여관의 지붕을 고친다.',
    log: [
      '핀의 어머니가 갈대밭 늪에서 지붕 이을 갈대 세 묶음을 가져다 달라고 했다.',
      '갈대 한 묶음을 주웠다.',
      '갈대 두 묶음째를 주웠다.',
      '갈대 세 묶음을 모두 주웠다.',
      '여관 주인과 함께 지붕의 새는 자리에 갈대를 촘촘히 얹었다.',
    ],
    outcome: '핀의 어머니가 고맙다며 수고비를 챙겨 주었다.',
  },
  'medicine-debt': {
    summary: '가짜 종을 울리던 사내의 어머니에게 약을 사다 드린다.',
    log: [
      '사내의 어머니는 약이 떨어진 지 며칠 됐다고 한다. 아들은 약값 때문에 모르간에게 빚을 졌다.',
      '약초 가게 할머니에게 60골드를 내고 달여 먹는 약초와 고약을 샀다.',
      '에일라 선생님에게 배운 대로 약을 달이고, 이불을 덮어 드렸다.',
    ],
    outcome: '집에 돌아온 사내가 약봉지를 보고 아무 말 없이 고개를 숙였다.',
  },
  'kite-again': {
    summary: '안개가 걷힌 강에서 핀과 연을 날린다.',
    log: [
      '안개가 걷히자 핀이 늪에서 찾아 준 빨간 연을 같이 날리자고 했다. 핀은 윗선착장 끝에서 기다린다.',
      '바람을 읽어 줄을 당기고 풀며 연을 강 한가운데 하늘까지 띄웠다.',
      '핀이 연을 올려다보며, 안개 때문에 한 번도 높이 못 띄웠던 연이라고 했다.',
    ],
    outcome: '핀이 연 꼬리 천으로 만든 행운 부적을 건네주었다.',
  },
  'marta-bellows': {
    summary: '마르타의 대장간 풀무에 다시 불을 지필 숯을 고갯길에서 가져온다.',
    log: [
      '섬에서 돌아온 토비가 풀무부터 찾았다. 그런데 안개 때문에 숯이 다 떨어졌다. 마르타가 고갯길 쉼터의 도르에게 숯을 받아 와 달라고 했다.',
      '도르는 쉼터 동쪽 가마에 숯을 구워 두었지만, 가마 온기를 찾아 서리 딱정벌레가 고갯길로 내려왔다고 했다.',
      '고갯길의 서리 딱정벌레 셋을 쫓아냈다.',
      '도르의 숯가마에서 단단하게 구운 참나무 숯 자루 셋을 챙겼다.',
      '토비가 풀무를 밟자 화로가 하얗게 달아올랐다. 마르타가 집안에서 사당 종을 붓고 남겨 둔 청동으로 반지를 두드렸다.',
    ],
    outcome: '마르타가 안쪽에 물결무늬를 새긴 청동 반지를 만들어 주었다. 풀무 가죽을 갈고 남은 무두질한 가죽 한 장도 건넸다.',
  },
  'shrine-lantern': {
    summary: '조안과 함께 안개섬 사당의 꺼진 등불을 다시 밝힌다.',
    log: [
      '조안이 섬 사당 안의 등잔을 다시 밝혀 달라고 했다. 예전에 조안의 어머니가 살아 계실 때 철마다 기름을 들고 건너가 불을 밝혔다고 한다.',
      '여관 주인이 여관 등잔에 쓰던 기름을 단지째 내주었다.',
      '약초 가게 할머니가 연기가 맑은 쑥 심지 세 가닥을 싸 주었다.',
      '안개섬 사당 안의 놋쇠 등잔에 기름을 붓고 심지에 불을 붙였다. 불빛이 마당까지 번졌다.',
      '에반이 나루에서도 섬의 불빛이 보인다고 했다. 안개가 다시 끼어도 저 불을 보고 배를 대면 된다.',
    ],
    outcome: '조안이 처음 깎은 작은 나무 노를 건네주었다.',
  },
  'river-angler': {
    summary: '강가의 낚시 노인을 괴롭히는 물 마물을 잡는다.',
    log: [
      '안개가 걷히자 강에 큰 물고기가 돌아왔다. 물고기를 따라 올라온 물 마물 셋이 아래 선착장 둘레에서 노인의 고기를 채 간다고 한다.',
      '아래 선착장 둘레의 물 마물 셋을 잡았다.',
      '노인이 큰 물고기를 낚아 올리고, 새벽마다 사당의 종이 울리던 옛 강 이야기를 들려주었다.',
    ],
    outcome: '노인이 미끼 값이라며 골드를 넉넉히 챙겨 주었다.',
  },
  'tangled-nets': {
    summary: '갈대밭 물가에 엉킨 그물을 풀어 온다.',
    log: [
      '나루 어부가 사라진 친구의 그물 셋이 갈대밭 물가에 엉켰다며 풀어 와 달라고 했다.',
      '엉킨 그물 하나를 풀었다.',
      '그물 두 개째를 풀었다.',
      '그물 세 개를 모두 풀었다.',
      '어부에게 그물을 돌려주었다. 안개가 걷히면 제일 먼저 배를 띄우겠다고 한다.',
    ],
    outcome: '어부가 섭섭지 않게 수고비를 챙겨 주었다.',
  },
  // ---------------------------------------------------------------- 1장 서브
  'doran-gel': {
    summary: '도란의 담금질에 쓸 슬라임 점액을 모은다.',
    log: [
      '도란이 슬라임 점액이 담금질에 그만이라며 다섯 마리분을 모아 오라고 했다.',
      '슬라임 다섯 마리의 점액을 모았다.',
    ],
    outcome: '도란이 점액으로 검을 공짜로 강화해 주었다. 앞으로는 골드를 가져오면 언제든 강화해 준다.',
  },
  'teon-lunch': {
    summary: '초소를 지키는 테온에게 도시락을 가져다준다.',
    log: [
      '테온이 초소를 비울 수 없어 밥을 못 먹었다며, 로제타 아주머니께 도시락을 받아다 달라고 했다.',
      '로제타 아주머니가 테온 몫과 내 몫까지 도시락을 싸 주었다.',
    ],
    outcome: '테온이 도시락을 받고 기뻐하며 내 몫까지 펼쳐 같이 먹었다. 심부름값도 받았다.',
  },
  'linea-flowers': {
    summary: '축제 등불을 꾸밀 하늘색 들꽃을 따 온다.',
    log: [
      '리네아가 축제 등불 옆에 꽂을 하늘색 들꽃을 남쪽 들판에서 따다 달라고 했다.',
      '남쪽 들판에서 하늘색 들꽃을 한 다발 꺾었다.',
    ],
    outcome: '리네아가 남은 줄기로 엮은 팔찌를 주었다.',
  },
  'sia-pebble': {
    summary: '시아의 비밀 선물, 예쁜 조약돌을 찾는다.',
    log: [
      '시아가 곧 리네아 생일이라며, 동쪽 개울가의 반짝이는 조약돌을 주워 달라고 했다. 리네아에게는 비밀이다.',
      '동쪽 개울가에서 물결에 깎여 반짝이는 조약돌을 주웠다.',
    ],
    outcome: '시아가 먼저 주워 둔 조약돌 하나와 비상금을 내 몫으로 주었다.',
  },
  'vernel-tablet': {
    summary: '들판에서 나온다는 낡은 석판 조각을 찾는다.',
    log: [
      '베르넬이 북쪽 유적과 관련이 있을지 모른다며, 남쪽 들판 바위 근처의 석판 조각을 찾아 달라고 했다.',
      '풀숲에 반쯤 묻힌 석판 조각에서 처음 보는 표식을 찾았다.',
    ],
    outcome: '북쪽 유적 외벽과 같은 양식의 표식이라고 한다. 표식을 옮겨 적은 연구 메모를 받았다.',
  },
  'eila-herbs': {
    summary: '치유소에 쓸 은빛 풀을 캐 온다.',
    log: [
      '에일라가 남쪽 들판에서 잎 끝이 은빛인 풀을 세 뿌리 캐다 달라고 했다.',
      '은빛 풀 한 뿌리를 캤다.',
      '은빛 풀 두 뿌리째를 캤다.',
      '은빛 풀 세 뿌리를 모두 캤다.',
    ],
    outcome: '에일라가 내 손이 유난히 따뜻하다며 잠깐 멈칫했다. 물약 병을 새로 달인 약으로 가득 채워 주었다.',
  },
  'serena-water': {
    summary: '어머니의 텃밭에 줄 맑은 물을 길어 온다.',
    log: [
      '어머니가 동쪽 개울가에서 맑은 물 한 통을 길어다 달라고 했다.',
      '동쪽 개울가에서 맑은 물을 길었다.',
    ],
    outcome: '어머니가 약속한 도시락을 싸 주었다. 따뜻할 때 먹고 보자기는 챙겨 두었다.',
  },
};

/** 퀘스트의 목표 수 (steps가 없으면 1) */
export function stepCount(def: QuestDef): number {
  return def.steps?.length ?? 1;
}

/** 지금까지 마친 목표 수. 목표를 다 채웠으면(보고 전·후 모두) 목표 수와 같다. */
export function stepsDone(def: QuestDef, progress: QuestProgress): number {
  if (progress.status !== 'active') return stepCount(def);
  return Math.min(stepCount(def) - 1, progress.step ?? 0);
}

/** 상세 화면에 보여 줄 지금까지의 이야기 (아직 하지 않은 목표의 글은 빼고) */
export function journalLog(def: QuestDef, progress: QuestProgress, entry: JournalEntry = QUEST_JOURNAL[def.id]): string[] {
  const lines = entry.log.slice(0, stepsDone(def, progress) + 1);
  return progress.status === 'done' ? [...lines, entry.outcome] : lines;
}

// ---------------------------------------------------------------- 큰 단락 · 작은 단락

/**
 * 1·2장의 메인 퀘스트를 일지에서 묶는 큰 단락. 퀘스트 데이터는 그대로 두고 일지에서만 묶는다:
 * 큰 단락을 누르면 그 안의 퀘스트가 작은 단락으로, 작은 단락을 누르면 상세가 나온다.
 * 3장부터는 퀘스트 하나가 큰 단락이고 그 안의 QuestDef.sections가 작은 단락이다(여기 넣지 않는다).
 */
export interface JournalArc {
  id: string;
  chapter: number;
  title: string;
  /** 큰 단락을 끝낸 뒤 목록에 보여 줄 한 줄 요약 */
  summary: string;
  quests: QuestId[];
}

export const JOURNAL_ARCS: JournalArc[] = [
  {
    id: 'ch1-training', chapter: 1, title: '마지막 수련',
    summary: '축제를 앞두고 루안 스승님에게 싸우는 법의 기본을 다시 익혔다.',
    quests: ['ruan-training', 'ruan-dodge', 'ruan-parry', 'ruan-field', 'eila-potion', 'vernel-resonance', 'ruan-forest'],
  },
  {
    id: 'ch1-festival', chapter: 1, title: '수확제 전날',
    summary: '수확제를 앞둔 마을의 일손을 돕고, 들판에 나타난 잿빛 나방의 흔적을 쫓았다.',
    quests: ['watch-report', 'festival-supplies', 'sia-knot', 'harvest-help', 'evening-patrol', 'moth-trail', 'festival-eve'],
  },
  {
    id: 'ch1-raid', chapter: 1, title: '꺼져 가는 등불',
    summary: '수확제 밤 마을을 덮친 권속을 막아 냈지만, 시아는 돌아오지 않았다.',
    quests: ['village-raid', 'missing-sia', 'sealed-letter', 'first-sword'],
  },
  {
    id: 'ch2-departure', chapter: 2, title: '동쪽으로',
    summary: '시아의 흔적을 좇아 로웬을 떠나 동쪽 고갯길을 넘었다.',
    quests: ['fern-cart', 'farewell', 'mountain-pass', 'pass-shelter'],
  },
  {
    id: 'ch2-ferry', chapter: 2, title: '멈춘 나루',
    summary: '배가 멈춘 물안개 나루에서 밤마다 울리는 종소리와 사라진 사람들을 쫓았다.',
    quests: ['still-ferry', 'night-bell', 'missing-five', 'two-bells', 'that-night'],
  },
  {
    id: 'ch2-bell', chapter: 2, title: '종의 노래',
    summary: '마르타의 노래를 따라 사라진 종을 되찾고, 안개섬에 갇힌 사람들을 깨워 다시 배를 띄웠다.',
    quests: ['marta-song', 'missing-bronze', 'bell-tongue', 'mist-island', 'mist-weaver', 'rising-boat'],
  },
];

const ARC_OF = new Map<QuestId, JournalArc>(JOURNAL_ARCS.flatMap(arc => arc.quests.map(id => [id, arc] as const)));

/** 작은 단락 하나: 1·2장은 퀘스트 하나 전체, 3장부터는 큰 퀘스트의 단계 범위 */
export interface JournalSection {
  quest: QuestDef;
  progress: QuestProgress;
  /** questSections(quest)에서의 번호 */
  index: number;
  title: string;
  /** 이 단락의 단계 [처음, 끝) */
  range: readonly [number, number];
  /** 퀘스트 전체가 이 단락 하나인지 (1·2장, 서브) */
  whole: boolean;
  status: QuestStatus;
  /** 이 퀘스트의 일지 글 */
  entry: JournalEntry;
}

/** 큰 단락 하나 (목록의 한 줄) */
export interface JournalBlock {
  id: string;
  title: string;
  main: boolean;
  chapter?: number;
  /** 지금까지 시작한 작은 단락 (이야기 순서) */
  sections: JournalSection[];
  /** 작은 단락 전체 수 */
  total: number;
  status: QuestStatus;
  /** 큰 단락을 끝낸 뒤의 한 줄 요약 */
  summary: string;
  /** 작은 단락이 하나뿐(서브)이라 누르면 바로 상세를 연다 */
  direct: boolean;
}

function sectionStatus(quest: QuestDef, progress: QuestProgress, range: readonly [number, number]): QuestStatus {
  if (progress.status === 'done') return 'done';
  // 보고만 남았으면 마지막 단락은 아직 끝나지 않았다(보고할 차례)
  if (progress.status === 'ready' && range[1] === stepCount(quest)) return 'ready';
  return completedSteps(quest, progress) >= range[1] ? 'done' : 'active';
}

/** 이 퀘스트에서 지금까지 시작한 작은 단락들 */
export function questJournalSections(quest: QuestDef, progress: QuestProgress, entry: JournalEntry = QUEST_JOURNAL[quest.id]): JournalSection[] {
  const sections = questSections(quest);
  const whole = !quest.sections;
  const done = completedSteps(quest, progress);
  const result: JournalSection[] = [];
  sections.forEach((section, index) => {
    const range = sectionRange(quest, index);
    if (index > 0 && done < range[0]) return;
    result.push({ quest, progress, index, title: section.title, range, whole, status: sectionStatus(quest, progress, range), entry });
  });
  return result;
}

function blockStatus(sections: JournalSection[], finished: boolean): QuestStatus {
  if (finished) return 'done';
  return sections.some(s => s.status === 'ready') ? 'ready' : 'active';
}

/** 받은 퀘스트를 큰 단락으로 묶는다 (이야기 순서). 습격의 밤 동안 멈춘 서브 의뢰는 뺀다. */
export function journalBlocks(
  state: QuestState,
  quests: readonly QuestDef[] = QUESTS,
  arcs: readonly JournalArc[] = JOURNAL_ARCS,
  journal: Readonly<Record<string, JournalEntry>> = QUEST_JOURNAL,
): JournalBlock[] {
  const arcOf = arcs === JOURNAL_ARCS ? ARC_OF : new Map(arcs.flatMap(arc => arc.quests.map(id => [id, arc] as const)));
  const byId = new Map(quests.map(q => [q.id, q]));
  const blocks: JournalBlock[] = [];
  const seenArcs = new Set<string>();
  for (const quest of quests) {
    const progress = state[quest.id];
    if (!progress || (progress.status !== 'done' && isSubPaused(quest, state))) continue;
    const arc = arcOf.get(quest.id);
    if (arc) {
      if (seenArcs.has(arc.id)) continue;
      seenArcs.add(arc.id);
      const sections = arc.quests.flatMap(id => {
        const def = byId.get(id), p = state[id];
        return def && p ? questJournalSections(def, p, journal[id]) : [];
      });
      const last = arc.quests[arc.quests.length - 1]!;
      blocks.push({
        id: arc.id, title: arc.title, main: true, chapter: arc.chapter, sections, total: arc.quests.length,
        status: blockStatus(sections, state[last]?.status === 'done'), summary: arc.summary, direct: false,
      });
      continue;
    }
    const entry = journal[quest.id]!;
    const sections = questJournalSections(quest, progress, entry);
    blocks.push({
      id: quest.id, title: quest.title, main: !!quest.main, sections, total: questSections(quest).length,
      status: blockStatus(sections, progress.status === 'done'), summary: entry.summary,
      direct: !quest.sections,
    });
  }
  return blocks;
}

/** 진행 중 탭: 메인 먼저, 이야기 순서대로 */
export function activeBlocks(state: QuestState): JournalBlock[] {
  return journalBlocks(state).filter(b => b.status !== 'done').sort((a, b) => Number(b.main) - Number(a.main));
}

/** 완료 탭: 메인 먼저, 각자 최근(이야기 뒤쪽) 것부터 */
export function doneBlocks(state: QuestState): JournalBlock[] {
  return journalBlocks(state).filter(b => b.status === 'done').reverse().sort((a, b) => Number(b.main) - Number(a.main));
}

/** 큰 단락에서 지금 하고 있는 작은 단락 (끝난 큰 단락이면 마지막 것) */
export function currentSection(block: JournalBlock): JournalSection {
  return block.sections.find(s => s.status !== 'done') ?? block.sections[block.sections.length - 1]!;
}

/** 끝낸 작은 단락 수 */
export function sectionsDone(block: JournalBlock): number {
  return block.sections.filter(s => s.status === 'done').length;
}

/** 작은 단락을 끝낸 뒤 목록에 보여 줄 한 줄 요약 */
export function sectionSummary(section: JournalSection): string {
  const { entry } = section;
  return section.whole ? entry.summary : entry.sections?.[section.index] ?? entry.summary;
}

/**
 * 작은 단락의 지난 이야기. log[0]은 첫 단락, log[k](k번째 목표를 마침)는 그 목표가 든 단락에 속한다.
 * 아직 하지 않은 목표의 글은 빼고, 퀘스트를 끝냈으면 마지막 단락 끝에 outcome을 붙인다.
 */
export function sectionLog(section: JournalSection): string[] {
  const { quest, progress, range, entry } = section;
  const visible = stepsDone(quest, progress);
  const lines: string[] = [];
  for (let k = 0; k <= visible; k++) {
    const step = k === 0 ? 0 : k - 1;
    if (step >= range[0] && step < range[1] && entry.log[k]) lines.push(entry.log[k]!);
  }
  const last = range[1] === stepCount(quest);
  return progress.status === 'done' && last ? [...lines, entry.outcome] : lines;
}

/** 이 단락을 마치며 받는 중간 보상 (단계의 reward) */
export function sectionStepRewards(section: JournalSection): StepReward[] {
  const steps = section.quest.steps ?? [];
  return steps.slice(section.range[0], section.range[1]).flatMap(step => step.reward ? [step.reward] : []);
}

/** 이 단락 안의 단계 보상(중간 보상·물약 횟수 증가)과 실제 수령 여부(해당 단계 완료 즉시 지급) */
export function sectionStepRewardStates(section: JournalSection): Array<{
  reward?: StepReward;
  flaskCharges: number;
  claimed: boolean;
}> {
  const steps = section.quest.steps ?? [];
  const done = completedSteps(section.quest, section.progress);
  const [from, to] = section.range;
  const list: Array<{ reward?: StepReward; flaskCharges: number; claimed: boolean }> = [];
  for (let i = from; i < to; i++) {
    const step = steps[i];
    if (!step) continue;
    const flaskCharges = !section.whole ? (step.rewardFlaskCharges ?? 0) : 0;
    if (step.reward || flaskCharges) list.push({ reward: step.reward, flaskCharges, claimed: done > i });
  }
  return list;
}

/** 이 단락 안의 단계에 붙은 물약 병 최대 횟수 증가 합계 */
export function sectionFlaskCharges(section: JournalSection): number {
  const steps = section.quest.steps ?? [];
  const [from, to] = section.range;
  let total = 0;
  for (let i = from; i < to; i++) total += steps[i]?.rewardFlaskCharges ?? 0;
  return total;
}

/** 이 단락이 퀘스트의 마지막 단락이라 끝 보상(퀘스트의 reward*)을 함께 보여 주는지 */
export function sectionHasFinalReward(section: JournalSection): boolean {
  return section.range[1] === stepCount(section.quest);
}
