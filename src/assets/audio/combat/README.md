# 전투 효과음 (Combat Audio)

이 폴더에 아래 파일명으로 음원(`.mp3`, `.ogg`, `.wav`, `.m4a`, `.webm`)을 넣으면 `src/audio/combatAudio.ts`가 자동으로 불러와 재생합니다.
파일이 없는 항목은 기존 Web Audio 합성음으로 재생됩니다.

- `hit-1.mp3` : 1타 적 명중
- `hit-2.mp3` : 2타 적 명중
- `hit-3.mp3` : 3타 적 명중
- `parry-1.mp3` : 1회차 정밀 패링 (연속 패링 1타)
- `parry-2.mp3` : 2회차 연속 정밀 패링 (1.8초 이내 2타)
- `parry-3.mp3` : 3회차 이상 연속 정밀 패링 (1.8초 이내 3타+)
