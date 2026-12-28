/** 게임 전역 상수. 화면 높이는 항상 720으로 고정하고 너비만 기기 비율에 맞춰 늘어난다. */
export const VIEW_HEIGHT = 720;
export const MIN_ASPECT = 4 / 3;
export const MAX_ASPECT = 2.4;

/** 로웬 주변 공용 지면 원화의 픽셀 크기. 개별 맵은 자체 지면 크기를 정의한다. */
export const WORLD_WIDTH = 3432;
export const WORLD_HEIGHT = 2288;

/** 플레이어 이동 속도(px/초). 세로 이동은 원근감을 위해 조금 느리게 한다. */
export const PLAYER_SPEED = 300;
/**
 * 주인공 걷기 그림을 기본 속도(초당 8장)로 넘길 때 발이 바닥에 맞는 이동 속도(px/초).
 * 걷기 그림은 실제 이동 속도 ÷ 이 값의 배율로 넘긴다. 전속력(300)에서 약 1.4배(초당 11장)로, 팔다리가 너무 바쁘게 움직이지 않게 보폭을 넉넉히 잡았다.
 */
export const HERO_WALK_NATURAL_SPEED = 220;
/** 검을 뽑았을 때 길이·손 위치는 유지하고 칼날 폭만 넓힌다. */
export const HERO_BLADE_WIDTH_SCALE = 1.35;
/** 막기 시작 시 발을 축으로 버티고 검을 홱 쳐올린 뒤 작은 호흡으로 안정된다. 각도는 라디안. */
export const HERO_GUARD_MOTION = {
  readyMs: 36, braceMs: 135, breathMs: 1100,
  braceLean: 0.024, restLean: 0.006, breathLean: 0.003,
  swordLift: 0.38, liftMs: 78,
};
export const VERTICAL_SPEED_RATIO = 0.7;

/** UI는 월드 오브젝트(깊이 = y좌표)보다 항상 위에 그린다. */
export const DEPTH_LIGHTING = 5000;
export const DEPTH_UI = 10000;

// ------------------------------------------------------------------ 전투

export const PLAYER = {
  maxHp: 100,
  damageMin: 9,
  damageMax: 13,
  /**
   * 콤보 단계별 설정. 버튼을 누르고 있거나 연타하면 1 → 2 → 3타로 이어진다.
   *  - intervalMs: 다음 공격으로 연결 가능한 시간(1·2타는 복귀 동작 전)
   *  - followPauseAtMs / followPauseMs: 타격 후 자세를 유지하는 시작 시각·길이
   *  - hitDelayMs: 기본 명중 시각. 실제 검날 판정은 타격 자세 전환부터 이 값 + hitWindowMs까지
   *  - damage / knockback: 기본값에 곱하는 배율
   *  - lungeDistance: 휘두르는 구간에서 전진할 거리(px)
   *  - lungeStartMs / lungeEndMs: 전진 구간(공격 시작 기준)
   */
  combo: [
    { intervalMs: 300, followPauseAtMs: 158, followPauseMs: 64, hitDelayMs: 88, damage: 1, knockback: 0.7, lungeDistance: 26, lungeStartMs: 36, lungeEndMs: 146 },
    { intervalMs: 285, followPauseAtMs: 148, followPauseMs: 60, hitDelayMs: 80, damage: 1.15, knockback: 0.85, lungeDistance: 32, lungeStartMs: 32, lungeEndMs: 138 },
    { intervalMs: 530, followPauseAtMs: 256, followPauseMs: 118, hitDelayMs: 168, damage: 1.3, knockback: 1.75, lungeDistance: 64, lungeStartMs: 96, lungeEndMs: 238 },
  ],
  /** 이 시간 안에 다음 공격을 이어야 콤보가 유지된다 (이전 공격이 끝난 뒤부터) */
  comboWindowMs: 380,
  /** 다음 공격이 가능해지기 직전의 짧은 입력을 기억할 시간(ms) */
  attackBufferMs: 150,
  /** 기본 명중 시각 이후 검날 추적 시간(ms), 검날 두께(px), 공격 방향을 기준으로 한 레인 반폭(px) */
  hitWindowMs: 50,
  bladeRadius: 6,
  attackLane: 52,
  /**
   * 정면(아래 방향) 공격의 사거리(지면 거리, 콤보 단계별). 정면에서는 화면 쪽으로 뻗은 칼이 원근 때문에
   * 짧게 그려져, 그려진 칼만으로 판정하면 바로 앞의 적도 못 맞힌다. 명중 구간 동안 판정 띠(attackLane) 안에서
   * 이 거리까지의 적도 맞는다. 뒷모습(위 방향) 공격도 화면 안쪽으로 뻗는 칼이라 같은 거리를 쓴다.
   */
  frontReach: [148, 158, 178],
  /** 입력이 없을 때 이 거리 안의 적 쪽으로 자동으로 돌아선다 */
  autoFaceRange: 230,
  knockback: 340,
  /** 맞은 뒤 무적 시간 */
  invulnerableMs: 700,
  respawnMs: 2200,
};

/** 회피: 짧게 미끄러지듯 이동하며 그동안은 맞지 않는다. */
export const DODGE = {
  distance: 250,
  durationMs: 300,
  cooldownMs: 3000,
  /** 마을(로웬·물안개 나루와 그 실내)에서 싸우지 않을 때의 재사용 대기 (ms). 전투 중이면 cooldownMs를 쓴다. */
  townCooldownMs: 1000,
  /** 회피가 끝난 직후에도 잠깐 더 무적 */
  graceMs: 80,
};

/** 안개를 잣는 자 · 안개 실 잣기 (게임 시계 ms, 바닥 좌표 px). */
export const MIST_THREADS = {
  name: '안개 실 잣기',
  firstCastMs: 1500,
  windupMs: 1300,
  strikeMs: 220,
  recoveryMs: 390,
  cooldownMs: 4900,
  afterCutMs: 1300,
  castRange: 620,
  rx: 84,
  ry: 57,
  knotLift: 47,
  knotRx: 30,
  knotRy: 35,
  unravelMs: 380,
} as const;

/** 습격 때 마을을 지키는 NPC. 시간은 게임 시계 기준이다. */
export const NPC_COMBAT = {
  engageRadius: 300, attackRange: 105, hitRange: 135, guardRange: 150,
  speed: 88, attackWindupMs: 210, attackMs: 520, attackCooldownMs: 1450,
  guardMs: 700, guardCooldownMs: 2300, hitMs: 320, invulnerableMs: 650,
  knockback: 45, blockStunMs: 220, artHeight: 336,
  profiles: {
    ruan: { hp: 180, damage: 15 },
    /**
     * 테온(남문의 경비대장): 막고 베는 근접. 6장 「불 켜진 밤」에 시온과 함께 싸울 때는 막아서기로 일격 하나를 대신 받는다
     * (1장의 그날 밤에는 시온 혼자 막게 두었다. 이번에는 옆에 선다). 습격의 밤에는 주인공 곁의 동료가 아니라 쓰이지 않는다.
     */
    teon: { hp: 120, damage: 10, intercept: { range: 260, cooldownMs: 14000 } },
    soldier: { hp: 75, damage: 7 },
    /**
     * 조안(창술사, 사공의 긴 노): 더 멀리서 찌르고 닿지만 준비가 길고 뜸하게 친다.
     * 위의 공통 값(attackRange 등)을 이 사람만 바꾼다.
     */
    joan: { hp: 120, damage: 10, style: 'polearm', attackRange: 150, hitRange: 185, attackWindupMs: 280, attackMs: 620, attackCooldownMs: 1750 },
    /**
     * 카야(3장 메인 3, 연못골의 사냥꾼): 원거리 유형 위에 카야만의 기술 둘을 얹는다.
     *  - volley 짧은 연사: cooldownMs마다 한 번, 화살 shots발을 gapMs 간격으로 이어 쏜다.
     *  - trap 덫 놓기: range 안의 적 발치에 windupMs 동안 덫을 놓는다. 덫은 armMs 뒤 날이 서고 lifeMs 동안 남으며,
     *    밟은 적(보스 아님)을 bindMs 동안 묶는다(공격이 끊긴다). 한 번 물면 사라진다.
     */
    kaya: {
      hp: 110, damage: 8, style: 'ranged', attackCooldownMs: 1500,
      volley: { shots: 3, gapMs: 140, cooldownMs: 6000 },
      trap: { range: 300, windupMs: 500, cooldownMs: 9000, armMs: 300, lifeMs: 8000, bindMs: 1600, radiusX: 48, radiusY: 24 },
    },
    /**
     * 브람(4장 메인 1, 행렬의 늙은 용병): 근접 유형, 무겁고 느리게 크게 친다. 보스도 노린다(entities/companion.ts).
     * 브람만의 기술 셋:
     *  - shove 어깨 밀치기: range 안에 붙은 적을 windupMs 뒤 밀쳐 낸다(피해 × damageScale, 밀어내기 push).
     *  - taunt 호통: range 안의 가장 가까운 적의 시선을 durationMs 동안 자기에게 끈다(보스도 끌린다).
     *  - intercept 막아서기: 주인공에게 닿으려는 일격 하나를 range 안에서 대신 막는다(cooldownMs마다 한 번, 맞지 않는다).
     */
    bram: {
      hp: 220, damage: 16, style: 'melee', attackRange: 115, hitRange: 150, attackWindupMs: 360, attackMs: 760, attackCooldownMs: 1900,
      shove: { range: 130, windupMs: 300, cooldownMs: 7000, damageScale: 1.3, push: 420 },
      taunt: { range: 380, windupMs: 450, cooldownMs: 12000, durationMs: 4500 },
      intercept: { range: 280, cooldownMs: 16000 },
    },
    /**
     * 미렐(5장 메인 2, 흰 꽃의 치유사): 보조 유형이지만 직접 치지도 쏘지도 않고(pacifist), 축복 대신 미렐만의 기술을 쓴다.
     * 체력은 채우지 않는다(회복은 물약 병·치유소·쉼터로만). engageRadius는 싸움이 났다고 알아채는 거리다(다가가지 않는다).
     *  - cleanse 흰 꽃 정화: range 안의 아군(주인공 먼저)에게 걸린 둔화와 잿빛 반점을 windupMs 뒤 지운다(cooldownMs마다).
     *  - ward 생명의 장막: 싸우는 중 range 안의 주인공에게 windupMs 동안 기도해, lastMs 동안 다음 일격 하나를 막는 막을 건다.
     *    건 뒤에는 exhaustMs 동안 무릎을 꿇고 숨을 고르며 아무것도 하지 않는다(고갈).
     */
    mirel: {
      hp: 90, damage: 0, style: 'support', pacifist: true, engageRadius: 700,
      cleanse: { range: 520, windupMs: 520, cooldownMs: 7000 },
      ward: { range: 520, windupMs: 900, cooldownMs: 24000, lastMs: 14000, exhaustMs: 3200 },
    },
    /**
     * 이리스(11장 메인 2, 그라벤 정찰병): 근접 유형, 가볍고 빠르다. 이리스만의 기술 셋:
     *  - dash 앞질러 베기: minRange~range 떨어진 적에게 windupMs 뒤 한달음에 달려가 벤다(피해 × damageScale). 먼저 보고 먼저 가는 것이 정찰병의 일이다.
     *  - hook 밧줄 갈고리: minRange~range 떨어진 적을 갈고리로 걸어 제 앞으로 당긴다(pull). 벽 밑을 돌며 늘 지니는 연장이다.
     *  - intercept 등 맞대기: 주인공의 등 뒤에서 오는 일격 하나만 대신 막는다(behindOnly).
     */
    iris: {
      hp: 120, damage: 11, attackWindupMs: 180, attackMs: 440, attackCooldownMs: 1100,
      dash: { minRange: 170, range: 340, windupMs: 320, cooldownMs: 6500, damageScale: 1.6 },
      hook: { minRange: 200, range: 420, windupMs: 420, cooldownMs: 11000, damageScale: 0.6, pull: 460 },
      intercept: { range: 300, cooldownMs: 12000, behindOnly: true },
    },
  },
} as const;

/**
 * 싸움 유형(직업이 아니라 AI가 움직이는 틀, entities/npcCombat.ts). 사람마다 프로필의 style로 고르고,
 * 사거리·박자는 유형의 기본값 위에 프로필 값이 덮인다. 고유 기술은 그 위에 사람마다 따로 얹는다.
 *  - melee   근접: 다가가서 치고, 정면 공격은 막는다 (루안·테온·병사).
 *  - polearm 긴 무기: 사거리 끝에서 치려고, 적이 keepAway보다 붙으면 물러서며 거리를 다시 잰다. 막기는 한다.
 *  - ranged  원거리: 멀리서 쏘고(shotSpeed px/초로 날아가 맞는다), keepAway 안으로 들어오면 뒷걸음질로 거리를 벌린다. 막지 않는다.
 *  - support 보조: 원거리처럼 약하게 쏘다가, 싸움 중에 bless.range 안의 아군(주인공을 먼저)에게 windupMs 동안
 *            기도해 축복을 건다: durationMs 동안 주는 피해 × damageScale, 받는 피해 × takenScale(cooldownMs마다 한 번,
 *            겹치지 않는다). 체력은 채우지 않는다(메트로배니아라 회복은 물약 병·치유소·쉼터로만). 막지 않는다.
 * backstepScale은 뒷걸음질 빠르기(NPC_COMBAT.speed에 곱한다). 긴 무기는 공격할 수 있는데 붙어 있으면 backstepMs까지만
 * 물러서고 그래도 붙어 있으면 그대로 친다(쫓아오는 적이 더 빨라도 손을 놓지 않게).
 */
export const FIGHT_STYLES = {
  melee: { guard: true, keepAway: 0 },
  polearm: { guard: true, keepAway: 95, backstepScale: 0.7, backstepMs: 450 },
  ranged: {
    guard: false, keepAway: 210, backstepScale: 0.8, engageRadius: 420,
    attackRange: 360, hitRange: 400, attackWindupMs: 380, attackMs: 640, attackCooldownMs: 1600, shotSpeed: 620,
  },
  support: {
    guard: false, keepAway: 190, backstepScale: 0.8, engageRadius: 400,
    attackRange: 320, hitRange: 360, attackWindupMs: 420, attackMs: 680, attackCooldownMs: 2200, shotSpeed: 520,
    bless: { range: 340, windupMs: 650, cooldownMs: 20000, durationMs: 8000, damageScale: 1.1, takenScale: 0.9 },
  },
} as const;

export const ENEMY = {
  maxHp: 42,
  damage: 8,
  chaseSpeed: 125,
  aggroX: 380,
  aggroY: 220,
  attackRangeX: 95,
  attackRangeY: 30,
  /** 돌진이 실제로 닿는 범위 (준비 동작 중에 이 밖으로 피하면 빗나간다) */
  strikeRangeX: 130,
  strikeRangeY: 44,
  windupMs: 560,
  strikeMs: 80,
  returnMs: 220,
  recoverMs: 900,
  staggerMs: 420,
  knockback: 260,
  /** 쓰러진 몬스터가 다시 나타나기까지 (게임 시계 ms) */
  respawnMs: 30000,
  /** 적끼리 이 거리(가로/세로) 안으로 겹치면 separationSpeed(px/초)로 서로 밀어낸다 */
  separationX: 64,
  separationY: 24,
  separationSpeed: 70,
};

/**
 * 저스트 회피: 적의 공격이 닿기 직전에 회피하면 성공한다.
 *  - windowMs: 공격이 닿는 순간보다 이만큼 먼저 회피를 시작했어도 인정한다 (그보다 이르면 일반 회피)
 *  - slowScale / slowMs / rampMs: 성공하면 게임 시간이 slowScale배로 느려진다.
 *    slowMs는 실제 시간(ms)이고, 마지막 rampMs 동안 원래 속도로 돌아온다.
 *  - counterMs / counterDamage: 그 뒤 counterMs(게임 시간) 안에 시작한 공격 한 번은 반격 돌진 일섬(현재 단수 배수 × counterTierScale, 최소 counterDamage배)
 *  - stunMs: 피한 적은 이 시간 동안 멈칫한다
 *  - cooldownRefundRatio: 성공하면 회피 재사용 대기 시간의 이 비율(30%)만 줄어든다.
 */
export const JUST_DODGE = {
  windowMs: 200,
  slowScale: 0.3,
  slowMs: 650,
  rampMs: 250,
  counterMs: 1500,
  counterDamage: 4.5,
  counterTierScale: 3,
  stunMs: 1300,
  cooldownRefundRatio: 0.3,
};

/**
 * 타격감.
 *  - *HitStopMs: 칼이 닿거나 맞은 순간 게임 시간을 멈추는 길이(실제 시간 ms)
 *  - squashMs / squash: 맞은 적이 납작해졌다가 출렁이며 돌아오는 시간과 정도
 */
export const HIT_FEEL = {
  // 연타 중에 툭툭 끊겨 보이지 않도록 짧고 날카롭게 멈춘다.
  hitStopMs: 32,
  /** 치명타: 일반 타격보다 길고 마무리 일격보다 짧게 멈춘다 */
  critHitStopMs: 48,
  finisherHitStopMs: 62,
  counterHitStopMs: 80,
  /** 정밀 패링(1·2회): 경쾌하게 '탁-탁!' 튕겨내는 짧은 정지 */
  parryHitStopMs: 44,
  /** 3연속 정밀 패링: 클라이맥스를 각인시키는 묵직한 정지 */
  parryHeavyHitStopMs: 88,
  /** 보스 연속 패링 파훼: 마지막 타를 받아냈을 때의 묵직한 정지 */
  chainBreakHitStopMs: 115,
  /** 차지 패링: 붉은 강공격·장막을 파훼하는 최고 등급 정지 */
  unboundHitStopMs: 135,
  /** 불완전 막기: 정밀 패링보다 짧고 둔탁한 정지 */
  imperfectGuardHitStopMs: 30,
  /** 적을 쓰러뜨린 막타의 시원한 짧은 정지 */
  killHitStopMs: 55,
  hurtHitStopMs: 60,
  /** 보스 강타·큰 피해(최대 체력 15% 이상) 피격 시 더 묵직한 정지 */
  hurtHeavyHitStopMs: 92,
  /** 치명타 확률(기본 10%)과 기본 치명타 피해 배율(120%, 반격에는 치명타가 붙지 않는다) */
  critChance: 0.1,
  critDamage: 1.2,
  /** 화면 흔들림: [길이(ms), 세기]. 묵직하게, 하지만 화면이 어지럽지 않게 짧게 */
  shake: {
    normal: [55, 0.0042],
    crit: [85, 0.008],
    finisher: [115, 0.011],
    counter: [135, 0.012],
    parry: [85, 0.0075],
    parryHeavy: [115, 0.01],
    chainBreak: [130, 0.011],
    unbound: [155, 0.0135],
    imperfectGuard: [65, 0.0045],
    hurt: [125, 0.0105],
    hurtHeavy: [185, 0.0138],
    kill: [90, 0.006],
  } as Record<'normal' | 'crit' | 'finisher' | 'counter' | 'parry' | 'parryHeavy' | 'chainBreak' | 'unbound' | 'imperfectGuard' | 'hurt' | 'hurtHeavy' | 'kill', readonly [number, number]>,
  /** 마무리 일격·치명타의 넉백 배율 */
  heavyKnockback: 1.35,
  squashMs: 280,
  squash: 0.32,
};

/**
 * 시온이 막지 못하고 정통으로 맞았을 때의 피격 손맛 설정.
 * 반동·경직·무적 깜박임·가장자리 붉은 비네트·카메라 역줌 펀치를 한곳에서 조율한다.
 */
export const HERO_HURT_FEEL = {
  /** 최대 체력 대비 이 비율 이상 한 번에 잃으면 강피격(묵직한 연출·사운드·진동)으로 처리한다 */
  heavyDamageRatio: 0.15,
  /** 직접 피격 시 조작이 잠깐 멈추는 짧은 경직(ms) — 일반 / 강피격 */
  hitstunMs: 110,
  heavyHitstunMs: 155,
  /** 신체 젖힘·찌그러짐 탄성 반동 지속 시간(ms) — 일반 / 강피격 */
  recoilMs: 220,
  heavyRecoilMs: 280,
  /** 피격 후 무적 시간 동안 깜박이는 주기(ms)와 최소 투명도 */
  blinkPeriodMs: 75,
  blinkMinAlpha: 0.38,
  /** 피격 역줌 펀치(화면이 살짝 뒤로 밀렸다가 복구) */
  zoomOutPeak: 0.976,
  heavyZoomOutPeak: 0.958,
  zoomInMs: 28,
  zoomOutMs: 185,
  /** 화면 가장자리 붉은 비네트 세기와 지속 시간(ms) */
  vignetteAlpha: 0.46,
  heavyVignetteAlpha: 0.68,
  vignetteMs: 240,
  heavyVignetteMs: 330,
} as const;

/**
 * 공격 손맛·반격 돌진 일섬·처치 피니시·히트 카운터 설정.
 * 패링(1.075~1.12)보다 미세하게 낮은 줌 위계를 써서 전투 전체의 완급을 살린다.
 */
export const ATTACK_FEEL = {
  comboTimeoutMs: 3600,
  counterRushRange: 280,
  counterRushStopGap: 72,
  counterRushMinLunge: 64,
  counterRushDefaultLunge: 92,
  counterRushMaxLunge: 155,
  critZoomPeak: 1.032,
  finisherZoomPeak: 1.04,
  killZoomPeak: 1.045,
  counterZoomPeak: 1.058,
  lastKillZoomPeak: 1.085,
  zoomInMs: 28,
  zoomOutMs: 160,
  lastKillSlowMs: 185,
  lastKillSlowScale: 0.35,
};

/**
 * 스타일리시 전투 연출·기믹 상수:
 *  - 대시 공격(Dash Strike), 태세 붕괴 브레이크 일섬(Break Finisher),
 *    공명 각성 충격파, 동적 전투 카메라 선행/보스 대치 프레이밍, 바닥 검흔·균열 수명.
 */
export const STYLE_COMBAT = {
  /** 회피 종료 직후 대시 공격으로 이어지는 입력 창(게임 시계 ms) */
  dashStrikeWindowMs: 220,
  /** 회피 진행률이 이 값 이상일 때 공격을 누르면 회피 끝자락을 캔슬하고 즉시 대시 공격으로 전환 */
  dashCancelProgress: 0.80,
  /** 대시 공격 추가 전진 거리(px), 피해 배율, 검날 리치 배율 */
  dashStrikeLungeBonus: 68,
  dashStrikeDamageScale: 1.25,
  dashStrikeReachScale: 1.18,
  /** 태세 붕괴(기절) 적에게 브레이크 일섬(처형 일격)이 발동하는 땅 위 거리(px) */
  breakFinisherRange: 235,
  /** 브레이크 일섬 피해 배율과 보너스 공명 조각(구슬 하나 = 3조각, 일섬은 1조각) */
  /** 브레이크 일섬 기본(0단) 즉시 피해 배율 (단수별 계산은 combat/absorb.ts breakFinisherDamageScale = 단수 × 6배) */
  breakFinisherDamageScale: 3.0,
  breakFinisherResonanceParts: 1,
  breakFinisherZoomPeak: 1.095,
  breakFinisherSlowMs: 165,
  breakFinisherSlowScale: 0.42,
  /** 공명 각성 시 주변 비보스 적을 밀쳐 내며 경직시키는 반경(px)과 경직 시간(ms) */
  resonanceBurstRadius: 210,
  resonanceBurstPush: 320,
  resonanceBurstStunMs: 420,
  resonanceBurstZoomPeak: 1.075,
  resonanceBurstSlowMs: 170,
  resonanceBurstSlowScale: 0.48,
  /** 동적 전투 카메라: 공격 방향 선행 오프셋과 보스전 2인 대치 프레이밍 상한(px) */
  cameraLeadX: 24,
  cameraLeadY: 14,
  cameraLeadDecayMs: 420,
  cameraBossWeight: 0.28,
  cameraBossMaxX: 110,
  cameraBossMaxY: 54,
  cameraBossMaxRange: 680,
  /** 바닥 검흔·균열 잔흔 유지 시간(게임 시계 ms) */
  groundScarSlashMs: 2800,
  groundScarCraterMs: 3400,
} as const;

/** 밀려나는 속도가 줄어드는 정도(초당) */
export const KNOCKBACK_DAMPING = 7;

// ------------------------------------------------------------------ 성장

/**
 * 경험치와 레벨.
 *  - 다음 레벨까지 필요한 경험치 = xpBase + xpStep × (L - 1) + xpCurve × (L - 1)²
 *    → Lv.1→2: 100, Lv.2→3: 190, Lv.3→4: 340, Lv.4→5: 550, Lv.5→6: 820, Lv.10→11: 3,070 …
 *    (레벨이 오를수록 필요 경험치가 2차 곡선으로 가파르게 늘어난다)
 *  - 레벨이 오를 때마다 최대 체력 +hpPerLevel, 공격력(최소·최대 모두) +damagePerLevel (소수점은 반올림)
 *    레벨만으로 오르는 기본 성장이다. 나머지는 레벨업 포인트로 올리는 능력치(ATTRIBUTES)와 장비가 더한다.
 * 레벨 1의 체력·공격력은 위의 PLAYER.maxHp, damageMin, damageMax다.
 */
export const PROGRESSION = {
  /** 슬라임 한 마리를 잡으면 얻는 경험치 */
  slimeXp: 10,
  xpBase: 100,
  xpStep: 60,
  xpCurve: 30,
  maxLevel: 100,
  hpPerLevel: 4,
  damagePerLevel: 0.5,
};

/**
 * 능력치(상태창). 모두 base에서 시작하고, 레벨이 오를 때마다 pointsPerLevel 포인트를 받아 직접 올린다.
 * 장비도 능력치를 더한다. 각 능력치가 base보다 1 높을 때마다:
 *  - 힘(STR): 공격력 +damagePerStr (+0.6)
 *  - 체력(VIT): 최대 체력 +hpPerVit (+3)
 *  - 방어력(DEF): 포인트당 받는 피해 −defensePerDef(−1%), 최대 −80%(받는 피해 최소 minDamageTaken = 20%, 최종 피해 최소 1)
 *  - 민첩(DEX): 치명타 확률 +critPerDex (기본 10%에서 시작, 최대 100%),
 *               치명타 배율 +critDamagePerDex (기본 1.2배에서 시작),
 *               회피 재사용 대기 −dodgePerDex (1 − dodgePerDex × 초과분 배, 최소 minDodgeScale, 즉 최대 30% 감소)
 */
export const ATTRIBUTES = {
  base: 5,
  pointsPerLevel: 2,
  damagePerStr: 0.6,
  hpPerVit: 3,
  defensePerDef: 0.01,
  minDamageTaken: 0.2,
  dodgePerDex: 0.005,
  minDodgeScale: 0.7,
  critPerDex: 0.005,
  critDamagePerDex: 0.01,
};

/**
 * 승급 보너스(강화와 달리 배율이라 레벨이 높아도 체감이 같다).
 *  - 무기 승급 1단계마다 최종 공격력 +weaponDamage (1단계 ×1.25, 2단계 ×1.5 …)
 *  - 방어구 4부위가 모두 같은 단계 이상(외형 진화 단계)이면 그 단계마다 받는 피해 −armorSetTaken (1단계 −8%)
 */
export const PROMOTION_BONUS = {
  weaponDamage: 0.25,
  armorSetTaken: 0.08,
};

/**
 * 공명: 패링에 성공할 때마다 체력 옆의 구슬이 1/3씩 찬다(orbs개, 칸 하나는 parts조각).
 * 구슬 cost조각(=다섯 개 전부)을 쓰면 durationMs(게임 시간) 동안 주는 피해가 damageScale배, 받는 피해가 takenScale배, 이동 속도가 speedScale배가 된다.
 * 이야기를 진행하며 perParry·durationMs·damageScale·takenScale을 하나씩 늘려 줄 예정이다.
 */
export const RESONANCE = {
  orbs: 5,
  parts: 3,
  perParry: 1,
  cost: 15,
  durationMs: 10000,
  damageScale: 1.2,
  takenScale: 0.8,
  speedScale: 1.2,
};

/**
 * 막기(2단 패링, 막기 버튼·키 L): 누르는 순간부터 windowMs 동안만 막는다(누르고 있어도 길어지지 않는다).
 *  - 정밀 패링 창(whiffPerfectWindowsMs의 첫 값, 170ms) 안(정밀 패링): 피해 0, 공명 충전, 힘 흡수(피격·불완전 막기 전까지 유지), 회피 쿨 0.5초 감소, 막기 쿨 즉시 초기화(기절 없음).
 *  - 정밀 패링 창 ~ windowMs 사이(불완전 막기): 담아 둔 정밀 패링 기운이 흩어지고, 원래 피해의 일부를 회복 가능한 내상으로만 받으며(죽지 않음),
 *    뒤로 밀리며 적은 짧게 멈칫한다. 막기 쿨은 헛막기보다 짧게 돌아온다.
 *  - 헛막으면 cooldownMs(450ms) 동안 다시 막을 수 없고, whiffMemoryMs(800ms) 안에 또 헛연타하면
 *    정밀 패링 창만 단계적으로 줄어든다(170 → 110 → 80ms). 성공하거나 잠깐 쉬면 즉시 170ms로 복구된다.
 *  - 적의 예비 동작이 짧고 연타로 몰아치는 대신(combat/enemyCombo.ts) 판정 창은 넉넉하게 둔다.
 */
export const BLOCK = {
  /** 전방 패링·막기 판정 각도(총 130°, 바라보는 방향 기준 ±65°). 자동 보정 없이 입력·시선 방향 그대로 판정한다. */
  guardAngleDeg: 130,
  /** 정밀 패링 창(ms). 첫 값이 평소 창이고, 헛막기를 연타하면 다음 값으로 줄어든다(combat/parry.ts effectivePerfectWindowMs). */
  whiffPerfectWindowsMs: [170, 110, 80] as const,
  whiffMemoryMs: 800,
  windowMs: 300,
  imperfectDamageRatio: 0.4,
  internalHealDelayMs: 2400,
  internalHealPerSec: 12,
  internalHealOnHit: 4,
  internalHealOnParry: 8,
  imperfectKnockback: 210,
  perfectRecoil: 58,
  enemyKnockback: 185,
  imperfectStunMs: 420,
  imperfectCooldownMs: 60,
  /** 패링 입력 버퍼(실제 시간 ms): 히트스톱·회피 끝·짧은 쿨타임 직전 누름을 놓치지 않는다. */
  parryBufferMs: 150,
  /** 정밀 패링 직후 동일 방향 초근접 동시 다중 타격 연쇄 패링 유예(게임 시계 ms). */
  multiParryGraceMs: 110,
  /**
   * 근접 공격자가 몸이 겹칠 만큼 가까우면(바닥 타원: 가로 반지름 x, 세로 반지름 y) 정면에서 온 공격으로 친다.
   * 예비 동작 중 따라붙거나 돌진으로 스쳐 지나가는 적(부식의 추적자·보스 돌진 등)은 겹칠 때 조준이 뒤로 넘어가
   * 정면 타이밍에 막아도 옆·등 공격으로 뚫리는 억울함을 막는다.
   */
  overlapGuard: { x: 64, y: 52 },
  /**
   * 겹침 판정 안에서도 등 뒤에 선 적의 공격은 막지 못한다(돌진은 예외). 다만 이 바닥 타원 안까지 몸이 포개지면
   * 앞뒤를 가릴 수 없어 정면으로 친다. 적은 보통 BODY_SPACING(combat/spacing.ts, 62×40)에서 멈춰 서므로 그보다 한참 작다.
   */
  overlapCore: { x: 30, y: 24 },
  /** 패링 직후 피격 보호 전용 유예(게임 시계 ms, 새 패링 판정은 막지 않는다). */
  parryGraceMs: 90,
  /** 정밀 패링 직후 전용 발도 반격(Riposte) 스텝·검호로 이어지는 시간 창(게임 시계 ms). */
  riposteWindowMs: 450,
  /** 발도 반격 시 추가 전방 스텝 거리(px)와 피해 배율. */
  riposteLungeBonus: 26,
  riposteDamageScale: 1.32,
  chainWindowMs: 1800,
  slowOutMs: 115,
  /** 3연속 정밀 패링에 거는 짧은 여운 슬로우아웃(1·2회는 슬로우 없이 경쾌하게 연결). */
  chainSlowOutMs: 45,
  slowOutScale: 0.5,
  unboundSlowOutMs: 175,
  unboundSlowOutScale: 0.38,
  zoomPeak: 1.06,
  zoomChainPeak: 1.095,
  zoomChainBreakPeak: 1.105,
  zoomUnboundPeak: 1.12,
  zoomInMs: 26,
  zoomOutMs: 175,
  chargeHoldMs: 310,
  unboundWindowMs: 240,
  chargeMoveScale: 0.2,
  /** 차지 패링 성공 시 회피 쿨타임을 즉시 초기화(resetCooldown)한다. */
  unboundDodgeRefundMs: 3000,
  chainBreakResonanceBonus: 1,
  unboundResonanceParts: 3,
  /** 일반 몬스터 안광 예고 → 타격까지의 여유(ms): 반응(~190ms) 후 170ms 정밀 패링 창 한가운데에 걸리도록 정렬 */
  glintLeadMs: 310,
  /** 보스·중간 보스·정예의 일반 안광 예고 → 타격까지의 여유(ms) */
  bossGlintLeadMs: 360,
  /** 빨간 안광(회피·차지 패링 대상) 예고 → 타격까지의 여유(ms): 반응 + 차지 패링 충전(310ms)까지 넉넉히 확보 */
  unblockableGlintLeadMs: 740,
  cooldownMs: 450,
  /** 일반 정밀 패링은 기절(스턴)을 주지 않고 공격만 끊어 평소 회복으로 넘긴다(연속 파훼·차지 패링만 특수 경직). */
  stunMs: 0,
  moveScale: 0.4,
  dodgeRefundMs: 1000,
};
