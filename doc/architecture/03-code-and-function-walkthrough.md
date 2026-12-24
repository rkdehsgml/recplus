# 03. 코드 & 함수 동작 완전 해설서 (언어 기초부터 전체 모듈 흐름까지)

> **누구를 위한 문서인가요?**
> TypeScript·React·Next.js 문법이 아직 낯설더라도, **현재 레크플러스에 구현된 모든 기능이 어떤 파일의 어떤 함수를 타고 작동하는지** 코드를 직접 열어보며 혼자 공부할 수 있도록 만든 **레크플러스 전용 코드 해설서**입니다.

---

## Part 1. 레크플러스 코드를 읽기 위한 필수 문법 6가지

코드를 열었을 때 가장 자주 보이는 문법 6개만 알면 전체 파일의 80%가 읽힙니다.

### 1) 모듈화 (`export`와 `import`) — 레고 블록 조립하기
프로그램을 파일 하나에 수만 줄로 짜면 고칠 수가 없어서, 역할별로 파일을 쪼갠 뒤 필요한 함수만 꺼내 씁니다.
- **`export` (내보내기)**: *"이 함수나 타입은 다른 파일에서 가져다 써도 돼!"*라는 표시입니다.
  - 예: `src/engine/recommend.ts` 안의 `export function recommendGames(...)`
- **`import` (가져오기)**: 다른 파일이 `export`한 부품을 내 파일로 불러옵니다.
  - 예: `import { recommendGames } from "@/engine/recommend";` (`@/`는 `web/src/` 폴더를 가리키는 별명입니다.)

### 2) TypeScript `type` — 데이터의 '설계 도면(규격)'
JavaScript는 변수에 숫자를 넣든 글자를 넣든 막지 않아서 실행 중에 에러가 잘 납니다. TypeScript는 **데이터 모양을 미리 약속(`type`)**해 두고 오타가 나면 빌드(`pnpm build`)할 때 미리 잡아줍니다.
- 레크플러스 전체에서 가장 중요한 타입 3개:
  1. **`GameDefinition`** (`src/lib/games/game-types.ts`): 게임 1개의 모든 정보(이름, 시간, 장소 배열, 대본, 문항 목록 등).
  2. **`RecommendedGame`** (`src/engine/recommend.ts`): `GameDefinition`에 큐시트 배정 시간(`allocatedDuration`), 추천 이유(`reason`), 팀/개인 모드(`playMode`)를 덧붙인 타입(`&` 기호로 합침).
  3. **`SavedCueSheet`** (`src/lib/events/cuesheets.ts`): 사용자가 이름을 붙여 최종 저장한 행사 큐시트 1건의 규격.

### 3) 서버 컴포넌트 vs 클라이언트 컴포넌트 (`"use client"`)
Next.js 16에서는 파일 맨 첫 줄에 `"use client";`가 있는지 없는지로 실행 위치가 갈립니다.
- **`"use client"`가 없는 파일 (서버 컴포넌트)**: 서버(Vercel)에서 먼저 실행되어 완성된 HTML을 만들어 내려줍니다. 검색엔진(SEO) 노출이나 비밀 환경변수 접근에 유리합니다. (예: `src/app/layout.tsx`)
- **`"use client"`가 있는 파일 (클라이언트 컴포넌트)**: 사용자의 브라우저에서 버튼 클릭, 타이머 작동, `localStorage` 읽기/쓰기 같은 **상호작용**을 처리합니다. (예: `src/app/play/[id]/play-content.tsx`)

### 4) React 상태(`useState`)와 생명주기(`useEffect`)
- **`const [secondsLeft, setSecondsLeft] = useState(600);`**
  - 일반 변수(`let a = 600`)는 값을 바꿔도 화면이 다시 그려지지 않습니다.
  - `useState`로 만든 상태를 `setSecondsLeft(599)` 함수로 바꾸면, **React가 자동으로 화면의 타이머 숫자를 새로 그려줍니다(Re-rendering)**.
- **`useEffect(() => { ... }, [의존성])`**
  - 화면이 처음 켜졌을 때 DB에서 게임 목록을 불러오거나, 1초마다 타이머를 줄이거나, 점수가 바뀔 때마다 자동 저장할 때 쓰는 **"자동 반응 트리거"**입니다. 대괄호 `[running]` 안의 값이 바뀔 때마다 다시 실행됩니다.

### 5) 커스텀 훅 (`use...`로 시작하는 함수)
여러 화면에서 똑같이 쓰는 `useState` + `useEffect` 묶음을 별도 함수로 빼둔 것입니다.
- `useGameCatalog()` (`src/lib/games/use-game-catalog.ts`): 호출 한 줄만으로 *"DB(또는 시드)에서 공식 게임 목록 불러오기 + 로딩 완료 여부(`loaded`) + 실패 여부(`failed`)"*를 한 번에 받아옵니다.
- `useEventDraft()` (`src/components/layout/event-draft.tsx`): 어느 페이지에서든 *"현재 작성 중인 임시 행사 바구니"*를 읽고 게임을 담거나(`add`) 뺄(`remove`) 수 있게 해줍니다.

### 6) 비동기 처리 (`async / await`와 `Promise`)
브라우저가 Supabase DB에 데이터를 요청하면 인터넷을 타고 0.1~0.5초 뒤에 답이 옵니다. 답이 올 때까지 화면이 멈추지 않게 기다렸다가 다음 줄을 실행하라는 문법이 `async` 함수 안의 `await`입니다.

---

## Part 2. 현재 개발되어 있는 전체 시스템 5대 기능과 함수 작동 원리

현재 레크플러스는 크게 **5개의 큰 기능 줄기**가 이미 완성되어 돌아가고 있습니다.

### 줄기 1. 앱 공통 껍데기와 전역 상태 (`layout.tsx` & `proxy.ts`)

사용자가 어떤 주소로 들어오든 가장 먼저 거치는 관문입니다.

```mermaid
sequenceDiagram
  participant Browser as 사용자 브라우저
  participant Proxy as src/proxy.ts (서버 문지기)
  participant Layout as src/app/layout.tsx
  participant Draft as EventDraftProvider (임시행사 동기화)

  Browser->>Proxy: 페이지 접속 요청
  Proxy->>Proxy: updateSupabaseSession()으로 로그인 쿠키 갱신
  Proxy->>Layout: 화면 렌더링 진입
  Layout->>Draft: 상단 헤더(SiteHeader) + 서비스워커(PwaRuntime) + 임시행사 감싸기
  Draft->>Draft: openDraftSession()으로 비회원(localStorage) 또는 회원(DB) 임시행사 연결
```

- **`src/proxy.ts`**: 모든 페이지 요청 앞에서 Supabase 로그인 세션 쿠키가 만료되었으면 자동으로 갱신해 줍니다.
- **`src/app/layout.tsx`**: 모든 페이지의 공통 틀입니다. 여기서 `<EventDraftProvider>`로 전체 페이지를 감싸 두었기 때문에, 사용자가 `/games`에서 게임을 담고 `/create`로 이동해도 담은 게임 목록이 사라지지 않고 따라다닙니다.
- **`src/components/layout/pwa-runtime.tsx` & `public/sw.js`**: 브라우저에 서비스 워커를 등록해 정적 화면과 에셋을 기기에 캐싱(오프라인 대비)합니다.

---

### 줄기 2. 게임 카탈로그 로딩과 어댑터 패턴 (`/games`, `src/lib/games/*`)

DB의 테이블 구조와 화면에서 쓰기 편한 객체 구조는 모양이 다릅니다. 이를 깔끔하게 변환해 주는 구간입니다.

- **핵심 호출 순서**:
  `GamesPage(/games)` → `useGameCatalog()` → `loadPublishedGames()` (`game-database.ts`) → `gameFromDatabaseRow()` → 화면 렌더링
- **세부 함수 역할**:
  1. **`useGameCatalog()`** (`use-game-catalog.ts`):
     - `isSupabaseConfigured()`가 `true`이면 Supabase DB에 질의하는 `loadPublishedGames()`를 호출하고, `.env.local`이 없는 로컬 연습 모드면 정적 파일(`src/data/games.ts`)을 불러옵니다.
  2. **`gameFromDatabaseRow(row)`** (`game-database.ts`):
     - **어댑터(Adapter) 함수**입니다. DB에서는 컬럼명이 `duration_minutes`, `host_script`, `people_min` 같은 스네이크 표기법(`snake_case`)이고 이상한 값이 들어있을 수도 있습니다.
     - 이 함수가 데이터 타입을 꼼꼼히 검사한 뒤 프론트엔드 표준 규격인 `GameDefinition`(`duration`, `hostScript`, `profile.people.min`)으로 안전하게 변환합니다.
  3. **`game-discovery.ts`**:
     - 사용자가 `/games`에서 상황(`MT`, `새터`), 인원, 검색어를 입력했을 때 조건에 맞는 게임만 걸러내고 정렬하는 필터 함수들이 모여 있습니다.
  4. **`custom-games.ts` & `item-packs.ts`**:
     - 일반 사용자가 `/games/new`에서 직접 만든 '내 게임'과 추가 문항팩을 로컬 및 클라우드에 저장하고, 공개 검수(`submitCustomGame`)를 요청하는 모듈입니다.

---

### 줄기 3. 행사 조건 입력 → 자동 추천 → 큐시트 편집 및 저장 (`/create` → `/create/result` → `/cuesheets`)

레크플러스의 심장부인 기획 파이프라인입니다.

```mermaid
flowchart LR
  A["/create (CreateForm)<br/>장소·인원·방식·시간 입력"] -->|"createEventPlan()"| B["src/engine/recommend.ts<br/>recommendGames()"]
  B -->|"초기 추천 리스트"| C["/create/result (EditableCue)<br/>시간조정·교체·문항선택"]
  C -->|"replaceGame() / arrangeByMoodFlow()"| C
  C -->|"저장 클릭: persistPlan()"| D["event-plan-store.ts<br/>로컬 저장 + Supabase save_event_plan RPC"]
```

- **세부 함수 작동 원리**:
  1. **`createEventPlan()`** (`src/app/create/page.tsx`):
     - 사용자가 1~3단계에서 입력한 조건을 모아 `RecommendationInput` 객체를 만듭니다.
     - 미리 바구니(`slots`)에 담아둔 게임이 있다면 그 시간을 먼저 빼고, 남은 시간(`remaining`)만큼 `recommendGames()`를 호출해 빈자리를 채운 뒤 `/create/result`로 이동시킵니다.
  2. **`recommendGames(allGames, input, preferredId)`** (`src/engine/recommend.ts`):
     - **1단계 (`fitsCurrentConditions`)**: 장소(`places.includes`), 모드(`team/personal`), 인원 최소~최대 범위를 통과하는 게임만 남깁니다.
     - **2단계 (`phaseRatios` 루프)**: 전체 시간이 60분이면 `오프닝(10%) → 아이스브레이킹(15%) → 메인(55%) → 피날레(20%)` 목표 비율에 맞춰 에너지가 낮은 게임부터 채웁니다.
     - **3단계 (시간 보정)**: 총합 시간이 60분보다 모자라면 남은 후보 게임을 더 넣고, 5분 단위로 각 게임의 `allocatedDuration`을 늘리거나 줄여 정확히 목표 시간을 맞춥니다.
  3. **`EditableCue` 컴포넌트** (`src/app/create/result/editable-cue.tsx`):
     - **`replaceGame(cue, index, newGame)`**: 특정 순서의 게임 1개만 다른 게임으로 바꿉니다. 이때 기존에 배정해 둔 시간(예: 15분)과 팀/개인전 방식을 그대로 유지시켜 큐시트 전체 시간이 틀어지지 않게 합니다.
     - **`arrangeByMoodFlow(cue)`** (`src/engine/mood-flow.ts`): 사용자가 순서를 막 섞었을 때 `오프닝 → 피날레` 단계와 `에너지 1 → 5` 상승 곡선에 맞게 다시 예쁘게 정렬해 줍니다.
     - **`QuestionPicker`** (`src/components/ui/question-picker.tsx`): 게임 안의 문항 50개 중 오늘 행사에 쓸 15개만 체크하거나 랜덤 추첨해 `selectedItemIds` 배열로 저장합니다.
  4. **`persistPlan()`** (`src/lib/events/event-plan-store.ts`):
     - **[저장]** 버튼을 누르면 호출됩니다. 비로그인 상태면 `cuesheets.ts`를 통해 브라우저 `localStorage`에 저장하고, 로그인 상태면 Supabase의 버전 관리 저장 함수(RPC)를 호출해 클라우드 `event_plans`, `event_plan_games` 테이블에 스냅샷과 함께 원자적으로 저장합니다.

---

### 줄기 4. 현장 진행 콘솔 & 듀얼 관객 화면 (`/play/[id]`)

저장된 큐시트를 현장에서 실행하는 모듈(`src/app/play/[id]/play-content.tsx`, `audience.tsx`)입니다.

- **세부 함수 작동 원리**:
  1. **초기 로드 및 복구 (`loadPlan`)**:
     - 큐시트 원본과 함께, 이전에 진행하다가 꺼진 기록(`loadPlaySession` / `loadCloudPlaySession`)이 있는지 확인합니다. 기록이 있으면 당시 진행 중이던 게임 번호(`currentIndex`), 남은 초(`secondsLeft`), 팀/개인 점수(`scores`, `personalScores`), 섞어둔 문제 순서(`itemOrders`)를 그대로 되살립니다.
  2. **랜덤 비복원 문항 출제 (`createItemOrders` & `orderedGameItems`)**:
     - 게임 시작 시 문항 ID 배열을 한 번 랜덤하게 섞어(`itemOrders`) 저장해 둡니다. 덕분에 새로고침을 해도 이미 낸 문제가 다시 나오지 않고 순서대로 진행됩니다.
  3. **미디어 단계별 로딩 (`useItemMedia`)**:
     - 현재 문항(`item.id`)에 연결된 이미지나 오디오 클립이 있는지 Supabase RPC로 조회해 `question(문제) → hint(힌트) → answer(정답)` 단계에 맞는 미디어를 화면에 띄웁니다.
  4. **프로젝터 관객 화면 포털 (`Audience` 컴포넌트 — `audience.tsx`)**:
     - `openScreen()`이 `window.open("", "_blank", "popup...")`으로 빈 브라우저 팝업 창을 하나 띄웁니다.
     - 그다음 React의 **`createPortal(JSX, screen.document.body)`**이라는 기술을 써서, 별도 서버 통신 없이도 진행자 화면의 상태(`대기 / 규칙 / 게임 / 순위 / 추첨`)를 새 팝업 창 화면에 실시간으로 투사합니다. 이때 `publicPrompt(item)` 함수가 정답과 `host-only`(MC 전용 제시어)는 관객 창에 절대 나가지 않게 걸러줍니다.
  5. **행사 종료 및 일지 기록 (`finishSession`)**:
     - 행사가 끝나면 각 게임의 `완료/건너뜀` 상태와 최종 점수를 `event-journal.ts`의 `saveEntry()`로 행사 일지(`event_journal_entries`)에 영구 기록하고, 임시 진행 세션을 비운 뒤 `/cuesheets/[id]?tab=records`로 이동합니다.

---

### 줄기 5. 관리자 오프라인 작업실 (Draft Studio — `/admin`, `src/lib/admin/game-studio.ts`)

운영자님이 앞으로 가장 많이 쓰실 **문항 검수·편집 시스템**의 내부 작동 원리입니다.

```mermaid
flowchart LR
  Editor["관리자 편집 화면<br/>(/admin/content)"] -->|"1. storeWork()"| IDB[("브라우저 IndexedDB<br/>(recplus-studio-v1)")]
  IDB -->|"2. syncWork() / flush()"| DraftDB[("Supabase private.game_drafts<br/>(서버 작업본)")]
  DraftDB -->|"3. publishWork() ('공개하기')"| LiveDB[("Supabase public.games & game_items<br/>(실제 유저 노출 원본)")]
```

- 왜 이렇게 3단으로 짰나요?
  1. **`storeWork()`**: 관리자가 문항을 고치고 저장을 누르면 인터넷이 끊겨 있어도 0.01초 만에 브라우저 내부 DB인 **IndexedDB**에 먼저 저장(`pending: true`)됩니다. 작업한 문항이 날아갈 일이 없습니다.
  2. **`syncWork()` → `flush()`**: 온라인 상태면 백그라운드에서 Supabase `studio_save` RPC를 호출해 `private.game_drafts`(서버 작업본)에 업로드합니다. 이때 실제 유저들이 보는 `public.games`는 전혀 건드리지 않으므로, 검수 도중 미완성 문항이 유저에게 노출되지 않습니다.
  3. **`publishWork()` ('공개하기' 버튼)**: 검수가 완전히 끝났을 때 누르면, 서버가 기존 공개본을 `private.catalog_backups`에 자동 백업한 뒤 작업본 전체를 한 트랜잭션으로 `public.games`와 `public.game_items`에 반영합니다.

---

## Part 3. 혼자 코드를 공부할 때 추천하는 실습 루트

에디터(VS Code / Cursor / Antigravity)에서 아래 4개 파일을 순서대로 열어서 주석과 함수 이름을 눈으로만 따라가 보세요.

1. **`web/src/lib/games/game-types.ts`** (173줄) → *"아, 레크플러스에서 게임 데이터 하나는 이런 속성들로 이루어져 있구나!"* 파악
2. **`web/src/engine/recommend.ts`** (192줄) → React 문법이 전혀 없는 순수 로직 파일입니다. *"조건 필터링 → 비율 배정 → 시간 맞춤이 이렇게 함수 3개로 돌아가는구나!"* 파악
3. **`web/src/app/create/page.tsx`** (236줄) → *"사용자가 버튼을 누를 때 `change()`로 상태를 바꾸고, 마지막에 `createEventPlan()`에서 방금 본 `recommendGames()`를 부르는구나!"* 연결 확인
4. **`web/scripts/test-v02.mjs`** → *"단위 테스트라는 게 대단한 게 아니라, 함수에 가짜 입력값을 넣어보고 기대한 결과가 나오는지만 검사(`assert`)하는 거구나!"* 확인

여기까지 눈에 익으시면 다음 문서인 **[04. 신규 기능(Phase 1~3) 통합 개발 명세서](./04-future-development-master-spec.md)**에서 앞으로 추가될 코드들이 위 함수들 어디에 어떻게 꽂히는지 완벽하게 이해하실 수 있습니다.
