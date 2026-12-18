# 레크플러스 소스 코드 가이드 (`web/src/`)

직접 공부하면서 원하는 화면이나 로직을 빠르게 찾아 수정할 수 있도록 정리한 폴더 안내서입니다.

---

## 1. 한눈에 보는 폴더 역할

```text
src/
├── app/                # [라우트(URL) 화면] 폴더 경로가 곧 웹사이트 주소가 됩니다.
│   ├── _components/    # 홈(/) 전용 서브 컴포넌트 (카드 덱 슬라이더, 스크롤 등장 효과)
│   ├── games/          # /games (게임 라이브러리, 상세, 내 게임 만들기/수정, 문항 보기)
│   ├── create/         # /create (행사 조건 입력 위저드 -> /create/result 큐시트 편집)
│   ├── cuesheets/      # /cuesheets (저장한 내 행사 목록, 개별 행사 상세·기록)
│   ├── play/[id]/      # /play/[id] (현장 진행자 콘솔 + 프로젝터 관객 화면)
│   ├── admin/          # /admin (관리자 대시보드, 게임 작업실, 미디어, 가이드, 백업)
│   ├── login/          # /login (로그인 · 회원가입)
│   ├── account/        # /account (내 계정 관리 · 비밀번호 · 탈퇴)
│   ├── offline/        # /offline (오프라인 안내 및 오프라인 작업실 진입점)
│   └── terms, privacy, legal/  # 이용약관 · 개인정보처리방침 · 법적 고지
│
├── components/         # [여러 화면에서 재사용하는 공통 UI 컴포넌트]
│   ├── layout/         # 사이트 공통 틀 (상단 헤더, 하단 푸터, 사이드바, PWA 상태바, 임시행사 바구니)
│   ├── ui/             # 디자인 시스템 부품 (브랜드 로고, 버튼 스타일, 드롭다운, 확인 모달, 문항 추첨기)
│   ├── mascots/        # 캐릭터 에셋 ('큐' 앵무새 마스코트 + 5종 서브 크루 캐릭터 SVG)
│   └── media/          # 문항 이미지 · 오디오 클립 로더 및 재생기
│
├── engine/             # [큐시트 자동 추천 알고리즘]
│   ├── recommend.ts    # 조건 필터링 + 단계별 시간 비율 배정 + 5분 단위 시간 맞춤
│   └── mood-flow.ts    # 단계 안에서 에너지(1 -> 5)가 자연스럽게 오르도록 순서 정렬
│
├── lib/                # [도메인별 비즈니스 로직 · 저장소 · 에셋 설정]
│   ├── assets/         # 아이콘, 게임 커버 이미지 매핑, 효과음 경로, 스토리지 용량·규격 설정
│   ├── games/          # 게임 타입·라벨, 카탈로그 조회, 검색 필터, 커스텀 게임, 문항팩, 문항 검증/편집
│   ├── events/         # 큐시트 로컬/클라우드 저장, 임시행사 동기화, 현장 진행 세션 복구, 관객 화면 필터, 행사 일지
│   ├── admin/          # 관리자 권한 검사, 오프라인 편집 큐, 게임 작업실(Draft Studio) 동기화
│   ├── auth/           # 비밀번호 규칙 검증, 로그인 후 이동 주소 검증
│   └── supabase/       # 브라우저 · 서버 · 관리자용 Supabase 연결 클라이언트
│
└── data/               # [오프라인/비연결 폴백용 정적 시드 데이터]
                        # 원본은 web/data/*.csv 이며 scripts/build-game-seed.mjs 로 생성합니다.
```

---

## 2. 자주 수정하는 작업별 바로가기

- **홈 화면 카피·섹션 수정**: `src/app/page.tsx` + `src/app/page.module.css`
- **상단 메뉴 / 하단 사업자 정보 수정**: `src/components/layout/site-header.tsx`, `site-footer.tsx`
- **전체 색상 토큰 수정**: `src/app/design-tokens.css`, `src/lib/games/game-palette.ts`
- **새 게임 전용 커버 이미지나 효과음 연결**: `public/`에 파일 추가 후 `src/lib/assets/`에 경로 등록 (`public/README.md` 참고)
- **큐시트 추천 비율이나 추천 이유 문구 변경**: `src/engine/recommend.ts`
- **현장 진행 타이머·점수판·관객 화면 개선**: `src/app/play/[id]/play-content.tsx`, `audience.tsx`

---

## 3. 수정 후 확인 명령어 (`web/` 폴더 기준)

```bash
pnpm test     # 핵심 추천·문항·큐시트·일지 단위 테스트 실행
pnpm lint     # 코드 문법 및 규칙 검사
pnpm build    # 실제 배포용 타입 검사 및 프로덕션 빌드 검증
```
