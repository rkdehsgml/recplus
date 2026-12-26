# 03. 레크플러스 코드 & 함수 심화 해부서 (Deep Codebase Anatomy)

> **문서의 목적**
> 폴더 역할만 훑고 지나가는 요약본이 아니라, **실제 레크플러스 저장소에 작성된 TypeScript · React 19 · Next.js 16 · PostgreSQL(PL/pgSQL) 코드를 직접 발췌하여 문법 구조, 실행 순서, 현업 설계 패턴을 한 줄씩 해부한 심화 자습서**입니다. 에디터에서 실제 파일과 이 문서를 좌우로 나란히 띄워놓고 읽으시는 것을 권장합니다.

---

## 1장. TypeScript 타입 시스템 실전 해부 (`src/lib/games/`, `src/lib/events/`)

레크플러스는 단순한 `string`, `number` 수준을 넘어 **런타임 버그를 컴파일 타임(빌드 시점)에 원천 봉쇄하는 현업 TypeScript 패턴 4가지**를 적극적으로 사용하고 있습니다.

### 1.1 `as const`와 리터럴 유니온 타입 추출 (`src/lib/games/game-types.ts`)

```typescript
// [실제 코드: web/src/lib/games/game-types.ts 12~21행]
export const archetypes = ["QUIZ", "TALK", "SURVIVAL", "PERFORM", "PICK", "BOMB"] as const;
export type Archetype = (typeof archetypes)[number];
```

- **왜 이렇게 짰나요? (현업 포인트 — Single Source of Truth)**
  - 초보자는 배열 `const archetypes = [...]`를 만들고, 밑에 똑같은 글자를 복사해서 `type Archetype = "QUIZ" | "TALK" | ...`라고 두 번 적습니다. 그러면 나중에 유형을 추가할 때 한쪽만 고쳐서 버그가 납니다.
  - 뒤에 **`as const`**를 붙이면 TypeScript가 이 배열을 "그냥 문자열 배열(`string[]`)"이 아니라 **"절대 바뀌지 않는 6개 고정 단어 튜플"**로 인식합니다.
  - 이어서 **`(typeof archetypes)[number]`**라고 적으면 *"저 배열의 숫자 인덱스로 꺼낼 수 있는 값들의 집합"*인 `"QUIZ" | "TALK" | "SURVIVAL" | "PERFORM" | "PICK" | "BOMB"` 타입이 자동으로 만들어집니다.
  - 덕분에 **화면에서 버튼 목록을 돌릴 때(`archetypes.map(...)`)도 쓰고, DB 응답값이 유효한지 검사할 때도 쓰고, 타입 검사(`Archetype`)에도 쓰는 '단일 기준'**이 완성됩니다.

### 1.2 타입 조립 유틸리티: `&`(교차), `Pick`, `Partial`, `Omit`, `Record`

데이터가 단계(`게임 원본` → `추천된 슬롯` → `저장된 큐시트`)를 거칠 때마다 조금씩 필드가 추가되거나 빠집니다. 이를 매번 새로 정의하지 않고 기존 타입을 조립해서 씁니다.

```typescript
// [실제 코드: web/src/engine/recommend.ts 29~35행]
export type RecommendedGame = GameDefinition & {
  selectedItemIds?: string[];       // '?'는 있어도 되고 없어도 되는 선택(Optional) 속성
  allocatedDuration: number;
  reason: string;
  playMode: "team" | "personal";
};

// [실제 코드: web/src/components/layout/event-draft.tsx 25~26행]
type Slot = Pick<GameDefinition, "id" | "name"> &
  Partial<Pick<RecommendedGame, "allocatedDuration" | "reason" | "playMode" | "selectedItemIds">>;

// [실제 코드: web/src/lib/events/cuesheets.ts 31~33행]
type SavedCueSheetInput = Omit<SavedCueSheet, "cloudRevision" | "createdAt" | "games" | "id" | "updatedAt"> & {
  games: RecommendedGame[];
};
```

- **`A & B` (Intersection Type)**: `A`의 모든 속성과 `B`의 모든 속성을 합친 새 타입을 만듭니다.
- **`Pick<원본타입, "꺼낼키1" | "꺼낼키2">`**: 큰 타입에서 필요한 속성 몇 개만 쏙 뽑아옵니다. 임시 바구니(`Slot`)에는 무거운 대본이나 규칙 배열을 다 들고 있을 필요가 없으니 `id`와 `name`만 뽑은 것입니다.
- **`Partial<타입>`**: 안에 있는 모든 필수 속성을 선택 속성(`?`)으로 바꿉니다. 아직 추천 전이라 `allocatedDuration`이 정해지지 않은 바구니 상태를 표현할 때 씁니다.
- **`Omit<원본타입, "제외할키">`**: 저장 직전 입력 데이터(`SavedCueSheetInput`)에는 아직 생성되지 않은 `id`나 `createdAt`이 없으므로, 완성본 타입에서 그 필드들만 뺀 타입을 안전하게 만듭니다.
- **`Record<키타입, 값타입>`**: 예: `Record<Phase, number>`는 `"opening"`, `"icebreak"`, `"main"`, `"finale"` 4개 키가 하나라도 빠지면 즉시 빨간 줄 에러를 내주는 안전한 사전(Dictionary) 타입입니다.

### 1.3 사용자 정의 타입 가드 (`value is T`) — 외부 데이터를 절대 믿지 마라

**중요 원리**: TypeScript의 타입 검사는 `pnpm build`를 할 때만 존재하고, 실제 사용자의 브라우저에서 실행될 때(런타임)는 모두 사라집니다. 따라서 **`localStorage`에서 읽은 JSON, URL 쿼리 문자열, Supabase DB의 `jsonb` 컬럼에서 온 값은 모두 정체를 알 수 없는 `unknown`으로 취급하고 직접 모양을 검사**해야 앱이 뻗지 않습니다.

```typescript
// [실제 코드: web/src/lib/games/game-database.ts 85~87행]
function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === "string" && values.includes(value as T);
}

// [실제 코드: web/src/lib/events/cuesheets.ts 56~65행]
function isSavedCueSheet(value: unknown): value is SavedCueSheet {
  if (!value || typeof value !== "object") return false;
  const cue = value as Partial<SavedCueSheet>;
  return (
    typeof cue.id === "string" &&
    typeof cue.name === "string" &&
    Array.isArray(cue.games) &&
    typeof cue.targetMinutes === "number"
  );
}
```

- 반환 타입 자리에 `boolean` 대신 **`value is SavedCueSheet`**라고 적는 문법을 **타입 가드(Type Guard)**라고 부릅니다.
- 이 함수가 `true`를 반환해 `if`문이나 `.filter(isSavedCueSheet)`를 통과한 순간부터, TypeScript 컴파일러는 *"아! 검증이 끝났으니 이제부터 이 변수는 `unknown`이 아니라 100% 안전한 `SavedCueSheet`구나!"*라고 인정해 줍니다.
- 덕분에 예전 버전 브라우저에 깨진 데이터가 저장되어 있어도 앱 전체가 하얀 에러 화면(White Screen of Death)으로 죽지 않고 깨진 항목만 걸러냅니다.

---

## 2장. 도메인별 핵심 알고리즘 & 함수 실행 흐름 완전 해부

### 2.1 큐시트 자동 추천 엔진 (`src/engine/recommend.ts` & `mood-flow.ts`)

현재 추천 엔진이 입력 하나를 받아 큐시트 배열을 뱉기까지의 **정확한 4단계 내부 연산**입니다.

1. **1단계 — 자격 심사 (`fitsCurrentConditions`)**
   - `game.places.includes(input.place)`: 선택한 장소가 게임의 허용 장소 배열에 있는가?
   - `supportsMode(game, input.mode)`: 행사 모드가 `"both"`이거나 게임 모드가 `"both"`이면 통과, 아니면 둘이 정확히 일치해야 통과.
   - `supportsPeople(game, input.people)`: `people >= min`이고 `max`가 없거나 `people <= max`이면 통과.
   - `supportsTeamCount(game, input.teams)`: 실제 플레이 모드가 팀전일 때만 조 개수가 권장 팀 수 범위 안에 드는지 확인(개인전이면 조 개수 제약 무시).

2. **2단계 — 단계별 시간 예산 할당 (`recommendGames` 내부 루프)**
   - 예: 목표 시간이 `60분`일 때 `phaseRatios`에 따라:
     - `opening`: `60 * 0.10 = 6분`
     - `icebreak`: `60 * 0.15 = 9분`
     - `main`: `60 * 0.55 = 33분`
     - `finale`: `60 * 0.20 = 12분`
   - 각 단계의 후보 게임을 정렬할 때 우선순위 식:
     ```typescript
     Number(b.id === preferredId) - Number(a.id === preferredId) // 1순위: 유저가 지정한 게임
       || Number(b.source === "custom") - Number(a.source === "custom") // 2순위: 내가 만든 커스텀 게임
       || a.energy - b.energy // 3순위: 에너지가 낮은 게임부터 차근차근 배치
     ```
     *(JavaScript에서 `||` 연산자는 앞의 계산 결과가 `0`(동점)일 때만 다음 정렬 기준으로 넘어가는 연쇄 비교 트릭입니다!)*

3. **3단계 — 부족 시간 보충 및 5분 단위 스냅 보정**
   - 2단계까지 담은 게임들의 기본 권장 시간(`duration`) 합계가 60분에 못 미치면, 아직 안 뽑힌 후보 중 **에너지가 높은(`b.energy - a.energy`) 게임**부터 추가합니다.
   - 마지막으로 각 게임의 배정 시간(`allocatedDuration`)을 5분 단위로 올림/내림 조정하여 총합이 `targetMinutes`와 정확히 일치하도록 맞춥니다.

4. **4단계 — 분위기 곡선 재정렬 (`arrangeByMoodFlow` in `src/engine/mood-flow.ts`)**
   - 사용자가 편집 화면에서 게임을 막 추가하거나 순서를 섞은 뒤 `[분위기 흐름 자동 정렬]` 버튼을 누르면 호출됩니다.
   - `phase` 순서(`opening → icebreak → main → finale`)를 1차 기준으로 잡고, 같은 `phase` 안에서는 `energy`(1 → 5)가 점진적으로 상승하도록 정렬해 행사가 어색함 없이 달아오르게 만듭니다.

---

### 2.2 기기 간 임시저장 동기화와 낙관적 동시성 제어 (`src/lib/events/event-draft-sync.ts`)

이 파일은 현업 시니어 엔지니어들도 까다로워하는 **분산 상태 동기화(Local-First Sync State Machine)**의 정석을 보여줍니다.

#### 왜 복잡한 동기화 코드가 필요했나요?
사용자가 노트북으로 새터 큐시트를 짜다가 지하철을 타면서 스마트폰으로 같은 계정에 접속해 마저 수정할 수 있습니다. 이때 ① 타이핑할 때마다 매 글자마다 DB에 요청을 보내면 서버가 터지고(디바운싱 필요), ② 오프라인 지하철에서도 저장이 되어야 하며, ③ 노트북과 스마트폰에서 동시에 고쳤을 때 남의 작업을 몰래 덮어쓰면 안 됩니다(충돌 감지 필요).

#### `openDraftSession(user, publish)` 내부의 핵심 변수 3개
- `version`: **내가 마지막으로 확인한 서버의 버전 UUID** (`p_base`로 서버에 보냄).
- `mutation`: **내가 로컬에서 새로 수정할 때마다 발급하는 고유 변경 번호 UUID** (`p_mutation`으로 서버에 보냄). 서버 반영이 완료되면 다시 `null`로 비워집니다.
- `draft`: 실제 임시 행사 JSON 본문.

#### 시간 순서대로 보는 동작 시나리오
1. **사용자 입력 (`update(draft)`)**:
   - 새 `mutation` UUID를 즉시 발급하고 브라우저 `localStorage`에 0.001초 만에 먼저 씁니다(`store`).
   - 화면 상태 배지를 `"pending"`("계정에 저장 중…")으로 바꾼 뒤 `schedule(450)`을 호출합니다.
   - **450ms 디바운스(Debounce)**: 사용자가 팀 이름을 `"1조"` 치느라 키보드를 연속으로 누르면 이전 타이머(`window.clearTimeout(timer)`)를 취소하고, **입력이 멈춘 뒤 0.45초 뒤에 딱 한 번만** 서버 통신(`sync()`)을 실행합니다.
2. **서버 RPC 대조 (`sync_event_draft` in `20261216030000_event_drafts.sql`)**:
   ```sql
   update public.event_drafts
      set version = p_mutation, body = p_body, updated_at = now()
    where owner_id = p_owner and version = p_base;
   ```
   - 핵심은 마지막 줄 **`and version = p_base`**입니다!
   - 만약 내가 알고 있던 서버 버전(`p_base`)과 현재 DB의 `version`이 같다면 → 아무도 안 건드렸으므로 안전하게 내 버전(`p_mutation`)으로 업데이트됩니다.
   - 만약 다른 기기(스마트폰)가 먼저 수정해서 DB의 `version`이 이미 바뀌어 있다면 → `where` 조건이 거짓이 되어 `UPDATE`가 0건 실행되고, 서버는 스마트폰이 저장해 둔 최신 `current_draft`를 그대로 돌려줍니다.
3. **충돌 감지 및 해결 (`conflict` → `resolve`)**:
   - 클라이언트 `sync()`가 응답을 받았는데 *"내가 보낸 `sent.mutation`과 서버가 돌려준 `remote.version`이 다르다!"*는 것을 발견하면 덮어쓰기를 멈추고 `status`를 `"conflict"`로 전환합니다.
   - 그러면 `event-draft.tsx` 하단에 **"다른 기기에서도 임시 행사를 변경했어요: [이 기기 유지] / [계정 버전 사용]"** 선택창이 뜨고, 사용자가 고른 쪽으로 기준 버전(`version`)을 맞춘 뒤 안전하게 재동기화합니다.

---

### 2.3 비동기 경쟁 상태(Race Condition) 방어 패턴 (`play-content.tsx` & `use-game-catalog.ts`)

React에서 비동기 DB 요청을 짤 때 가장 흔히 발생하는 버그가 **"컴포넌트가 이미 닫혔거나 사용자가 로그아웃했는데, 뒤늦게 도착한 이전 네트워크 응답이 현재 화면 상태를 덮어쓰는 버그"**입니다. 레크플러스 코드는 이를 두 가지 장치로 막고 있습니다.

```typescript
// [실제 코드: web/src/app/play/[id]/play-content.tsx 140~195행 요약]
useEffect(() => {
  let active = true;      // 장치 1: 화면이 언마운트(이탈)되었는지 추적
  let generation = 0;     // 장치 2: 몇 번째 요청 세대인지 번호표 부여

  async function loadPlanForCurrentUser() {
    const request = ++generation; // 요청 시작 시 내 번호표(예: 1번) 발급
    const { data } = await supabase.auth.getUser();
    // 기다리는 동안 화면을 나갔거나(!active), 새 요청(2번)이 시작됐다면 즉시 폐기!
    if (!active || request !== generation) return;

    const [cloud, cloudSession] = await Promise.all([
      loadCloudCueSheet(id),
      loadCloudPlaySession(id),
    ]);
    if (request !== generation) return;
    loadPlan(cloud ?? local, newestSession);
  }
  ...
  return () => { active = false; }; // 클린업(Cleanup) 함수: 페이지 이탈 시 실행
}, [id, catalogReady, packsReady]);
```

- **`Promise.all([A, B])`**: 큐시트 본문(`A`)과 이전 진행 상태(`B`)는 서로 기다릴 필요가 없으므로 직렬(0.3초 + 0.3초 = 0.6초)로 부르지 않고 **병렬로 동시에 출발시켜 0.3초 만에** 둘 다 받아오는 현업 성능 최적화 기법입니다.
- **`generation` 번호표**: 계정 상태가 바뀌어 `loadPlanForCurrentUser()`가 연달아 두 번 호출되었을 때, 느리게 도착한 1번 요청이 2번 요청의 최신 결과를 덮어쓰지 못하도록 `request !== generation`으로 차단합니다.

---

### 2.4 PostgreSQL 보안 & 원자적 발행 트랜잭션 해부 (`20261216020000_game_draft_studio.sql`)

백엔드 서버(Spring, NestJS 등)를 따로 두지 않고도 Supabase PostgreSQL 내부 함수(PL/pgSQL)만으로 엔터프라이즈급 데이터 무결성을 구현한 핵심 코드입니다. `studio_publish` 함수를 한 줄씩 뜯어보면 DB 설계 실력이 크게 늡니다.

1. **`security definer set search_path = ''`**
   - 기본적으로 SQL 함수는 호출한 유저의 권한으로 실행되지만, `private` 스키마 테이블은 일반 유저는 물론 로그인 세션(`authenticated`)에게도 권한이 완전히 박탈(`revoke all`)되어 있습니다.
   - `security definer`를 붙이면 **"이 함수 내부에서는 함수 생성자(DB 최고 관리자) 권한으로 `private` 테이블에 접근하되, 첫 줄(`if auth.uid() is distinct from p_owner or not private.is_game_admin()`)에서 관리자 자격을 직접 엄격히 문지기 검사하겠다"**는 뜻입니다.
   - 이때 `set search_path = ''`를 함께 적지 않으면 악의적인 사용자가 임시 스키마에 동명의 가짜 함수를 만들어 권한을 탈취하는 공격(Search Path Hijacking)이 가능해지므로, 빈 경로로 고정하고 모든 테이블 앞에 `public.`, `private.`을 명시한 것입니다.

2. **`perform 1 from public.games where id = p_game ... for update;`**
   - **비관적 행 잠금(Pessimistic Row Lock, `SELECT ... FOR UPDATE`)**입니다.
   - 관리자 A가 '공개하기'를 눌러 트랜잭션이 도는 0.1초 사이에 관리자 B가 동시에 같은 게임을 수정하거나 공개하려 하면, DB가 `games` 테이블의 해당 행을 잠가 순서대로 줄을 세움으로써 데이터가 뒤섞이는 참사를 막습니다.

3. **`md5(live::text) is distinct from p_base`**
   - 관리자가 작업실에서 편집을 시작했을 때의 원본 지문(`MD5 해시값`)과 지금 공개하려는 순간의 원본 지문이 같은지 비교합니다. 만약 그사이에 다른 경로로 원본이 바뀌었다면 `draft_conflict` 예외를 던지고 모든 변경을 자동 취소(Rollback)합니다.

4. **문항 ID 보존 Upsert (`on conflict(id) do update`)**
   - 게임을 새로 공개할 때 기존 문항을 전부 `DELETE`하고 새로 `INSERT`해버리면 어떻게 될까요? 이미 일반 유저들이 자기 큐시트에 골라 담아둔 문항 ID(`selected_item_ids`)나 연결된 미디어가 전부 끊어져 버립니다!
   - 그래서 **실제로 삭제된 문항만 골라 지우고(`not exists`), 기존 문항 ID는 유지한 채 내용과 순서(`position`)만 갱신(`on conflict(id) do update`)**하도록 정교하게 짜여 있습니다.

---

## 3장. 현재 저장소 전체 모듈 참조 지도 (Quick Reference)

개발하거나 코드를 찾으실 때 사전처럼 펼쳐보는 전체 모듈 매핑표입니다.

| 레이어 | 파일 경로 | 핵심 export 함수 / 컴포넌트 | 한 줄 역할 |
|---|---|---|---|
| **Engine** | `src/engine/recommend.ts` | `fitsCurrentConditions`, `replaceGame`, `recommendGames`, `playModeFor` | 조건 필터링, 단계 비율 배정, 단일 교체 순수 로직 |
| **Engine** | `src/engine/mood-flow.ts` | `arrangeByMoodFlow` | 단계(`phase`) 및 에너지(`1→5`) 기준 큐시트 정렬 |
| **Games** | `src/lib/games/game-types.ts` | `GameDefinition`, `GameItem`, `Archetype`, `*Labels` | 앱 전체 공통 게임 도메인 타입 및 한글 라벨 사전 |
| **Games** | `src/lib/games/game-database.ts` | `loadPublishedGames`, `gameFromDatabaseRow` | Supabase DB 조회 및 `snake_case → camelCase` 어댑터 |
| **Games** | `src/lib/games/game-discovery.ts` | 필터·정렬·인원/팀 라벨 포매터 함수군 | `/games` 라이브러리의 다중 조건 검색 및 표시 문구 생성 |
| **Games** | `src/lib/games/question-selection.ts` | `selectedQuestions`, `drawRandomQuestionIds`, `readSelection` | 전체 문항 중 일부 선택/랜덤 추첨 및 탭 간 선택 토큰 전달 |
| **Games** | `src/lib/games/content-items.ts` | CSV/JSON/엑셀 탭 파서, 중복 문항 검출, 수식 인젝션 방지 | 대량 문항 가져오기·내보내기 검증기 (`=CMD()` 엑셀 해킹 방어 포함) |
| **Events** | `src/lib/events/cuesheets.ts` | `loadCueSheets`, `saveCueSheet`, `copyPlan`, `guestPlans` | 비회원/캐시용 `localStorage` 큐시트 CRUD 및 `planItemId` 부여 |
| **Events** | `src/lib/events/event-plan-store.ts` | `persistPlan`, `loadCloudCueSheet`, `adoptGuestPlans` | 클라우드 큐시트 저장·조회 및 비회원 데이터의 로그인 계정 흡수 |
| **Events** | `src/lib/events/event-draft-sync.ts` | `openDraftSession` | 450ms 디바운스 기반 임시 행사 로컬-클라우드 버전 동기화 엔진 |
| **Events** | `src/lib/events/play-session.ts` | `savePlaySession`, `loadPlaySession`, `clearPlaySession` | 현장 진행 중 타이머·점수·셔플 순서 로컬 백업 및 복구 |
| **Events** | `src/lib/events/audience.ts` | `publicPrompt`, `standings` | 프로젝터 관객 화면용 정답/MC카드 마스킹 및 동점 공동 순위 계산 |
| **Events** | `src/lib/events/event-journal.ts` | `loadJournal`, `saveEntry`, `runEntry` | 행사 사전 메모 및 회차별 진행 결과 일지 저장소 |
| **Admin** | `src/lib/admin/game-studio.ts` | `storeWork`, `syncWork`, `publishWork` | IndexedDB 오프라인 큐 + `private.game_drafts` 작업본 동기화·발행 |
| **Admin** | `src/lib/admin/admin-access*.ts` | `getAdminAccess`, 서버 권한 가드 | 현재 로그인 유저의 `user_roles.role === 'admin'` 검증 |
| **Assets** | `src/lib/assets/asset-paths.ts` | `BRAND_ICON_PATHS`, `ARCHETYPE_COVER_PATHS`, `MEDIA_STORAGE_CONFIG` | 아이콘·유형별 기본 커버·효과음 경로 및 스토리지 업로드 규격 상수 |
