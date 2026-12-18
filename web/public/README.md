# 정적 에셋 폴더 가이드 (`web/public/`)

이 폴더 안에 넣은 파일은 브라우저에서 `/폴더명/파일명` 주소로 바로 불러올 수 있으며, 서비스 워커(`sw.js`)를 통해 오프라인 현장에서도 캐시되어 안전하게 열립니다.

## 폴더 구조와 용도

```text
public/
├── games/
│   ├── types/          # 6가지 게임 유형(quiz, talk, survival, perform, pick, bomb) 기본 커버 (.webp)
│   └── covers/         # 개별 게임 전용 커버 이미지를 넣는 곳 (예: choseong.webp)
├── icons/              # 앱 로고 및 PWA 홈 화면 아이콘 (.svg, .png)
├── images/             # 랜딩 일러스트, 온보딩, 9:16 결과 공유 카드 배경 등 일반 이미지
├── sounds/
│   └── effects/        # 타이머 종료음, 정답/오답 효과음 등 오프라인 내장 오디오 (.mp3, .wav)
└── sw.js               # 오프라인 대응용 PWA 서비스 워커
```

## 새 에셋 추가 방법

1. **특정 게임의 전용 커버 이미지 넣기**
   - `public/games/covers/<게임ID>.webp` 위치에 파일을 넣습니다 (권장 비율 16:10 또는 4:3, 용량 300KB 이하 `.webp`).
   - `src/lib/assets/game-covers.ts`의 `gameCovers` 객체에 한 줄만 등록하면 전체 화면에 자동 적용됩니다.

2. **타이머 알림음 · 사운드보드 효과음 넣기**
   - `public/sounds/effects/` 폴더에 짧은 오디오 파일(`.mp3` 또는 `.wav`)을 넣습니다.
   - `src/lib/assets/asset-paths.ts`의 `SOUND_EFFECT_PATHS`에 경로를 등록해 사용합니다.

3. **문항별 퀴즈 이미지 · 음악 클립 (인물 사진, 노래 퀴즈 등)**
   - 정적 파일이 아니라 관리자가 수시로 올리는 문항 미디어는 코드 배포 없이 웹의 **`/admin/media` (관리자 미디어 보관함)** 화면에서 업로드합니다 (`game-media` 스토리지 버킷에 자동 WebP 변환·저장됨).
