# 아이콘

상태창·장비창·아이템창에 쓰는 아이콘을 여기에 넣으면 게임이 자동으로 읽습니다(`src/ui/icons.ts`).
슬라임 점액과 해독 약초 등은 `src/assets/items/icons.webp`의 공용 프레임을 재사용합니다. 이 폴더에 같은 ID의 개별 이미지가 있으면 우선 사용하고, 둘 다 없는 칸은 색 상자와 글자로 임시 아이콘을 그립니다.

- 형식: 투명 배경 PNG(또는 WebP), 정사각형 권장. 128 × 128 이상이면 충분합니다. 칸의 82% 크기로 줄여 그립니다.
- 파일 이름 = id. 폴더별로 아래 이름을 씁니다.

| 폴더 | 파일 이름 |
| --- | --- |
| `items/` (소모품·재료) | `slime-gel`, `antidote-herb`, `iron-shard`, `bronze-ingot`, `resonance-ore` |
| `items/` (기념품) | `serena-lunch`, `sia-pebble`, `vernel-memo`, `linea-letter-paper`, `joan-oar`, `marta-wax-earplug`(아직 그림 없음, 임시 아이콘) |
| `items/` (장신구) | `clover-charm`, `blue-bead`, `wildflower-bracelet`, `bronze-bell-earring`, `reed-knot-bracelet`, `finn-kite-charm`, `bronze-ring` |
| `stats/` (능력치) | `str`, `vit`, `def`, `dex` |
| `slots/` (빈 장비 칸, 흐리게 표시) | `weapon`, `head`, `body`, `hands`, `feet`, `accessory` |

예: `src/assets/icons/items/antidote-herb.webp`, `src/assets/icons/stats/str.png`

### 지금 게임에서 쓰지 않는 그림

아래 그림은 파일만 남아 있고 게임 아이템이 아니다. 지우지 않고 보관한다.

- `potion`(회복 물약은 가방 아이템이 아니라 물약 병이 되었다), `lunch`·`travel-biscuit`(체력을 채우는 음식은 없앴다), `blue-dew`(마나를 없앴다)
- 기본 칸 장비 `wooden-sword`, `short-sword`, `long-sword`, `iron-sword`, `cloth-hood`, `worn-tunic`, `leather-armor`, `leather-gloves`, `light-boots`, `travel-cloak`: 방어구·무기는 사지 않고 칸을 강화·승급한다. 예전 저장의 이 장비는 `LEGACY_ITEM_MAP`으로 칸 단계로 바뀐다.
- `stats/int.png`, `stats/luk.png`: 능력치는 힘·체력·방어력·민첩 넷뿐이다.

## 중세 RPG 장비 아이콘

`items/short-sword.webp`, `long-sword.webp`, `cloth-hood.webp`, `worn-tunic.webp`는 중세 RPG풍으로 제작한 투명 배경 256×256 아이콘입니다. 기존 철검·가죽 갑옷을 화풍 기준으로 사용했습니다. 짧은 검은 넓고 짧은 날, 긴 검은 긴 날과 손잡이, 천 두건은 소박한 리넨, 낡은 수련복은 덧댄 천과 해진 옷단으로 구분합니다.

원화는 `src/assets/items/starter-gear-source.png`이며 `python3 tools/build_starter_gear_icons.py`로 2×2 원화를 나누고 투명 여백을 맞춘 실행 파일을 재생성합니다. `IconView`가 같은 ID의 파일을 자동으로 연결하므로 장비창·가방·대장간에서 글자 대체 표시 없이 그림을 사용합니다.

페른의 여행 상품 그림은 `items/travel-biscuit.webp`·`blue-dew.webp`·`antidote-herb.webp`·`travel-cloak.webp`에 있습니다(지금 페른은 해독 약초와 갈대 매듭 팔찌만 판다). 모두 투명 배경 256 × 256이며 공용 아이템 시트에도 같은 ID로 등록했습니다. 원본과 수레 그림의 구성은 `../items/fern/README.md`, 재생성은 `python3 tools/build_fern_assets.py`를 참고하세요.

`items/leather-gloves.webp`, `light-boots.webp`, `clover-charm.webp`, `blue-bead.webp`도 같은 화풍의 256×256 투명 아이콘입니다. 장갑·장화는 갈색 가죽과 황동 버클, 네잎 부적은 청동 테두리 안의 네잎클로버, 목걸이는 가죽끈과 둥근 푸른 유리 구슬로 표현했습니다. 원화 `src/assets/items/accessory-gear-source.png`도 같은 생성 스크립트에서 처리합니다. 목걸이 끈은 윗부분까지 온전히 표시합니다.
