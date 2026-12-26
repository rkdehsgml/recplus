# [Spec-003] 검색엔진 노출(SSR/SEO) · 새터 스타터 프리셋 · 파일럿 퍼널 계측 및 콘솔 안전 패치

- **작성일**: 2026-12-26
- **상태**: `Draft (검수 대기)`
- **관련 로드맵 단계**: Phase 3 (2027년 1월 하순 베타테스터 배포 및 2월 새터 실전 파일럿 준비 완성)

---

## 1. 제품 요구사항 정의 (PRD)

### 1.1 배경 및 해결하려는 문제 (User Problem & Business Blocker)
1. **검색엔진 크롤러에게 '빈 페이지'로 보이는 현상**: 현재 `/games`와 `/games/[id]`는 클라이언트에서 `useEffect`로 데이터를 불러온다. 구글·네이버 검색봇이 수집하는 초기 HTML에는 게임 제목과 규칙이 비어 있고 모든 게임 페이지의 `<title>`이 동일하며, 카카오톡에 링크를 공유해도 어떤 게임인지 알 수 없다.
2. **첫 방문자의 빈 화면 막막함 (Cold Start)**: 홍보 링크를 타고 처음 들어온 학생회 임원이 조건 입력부터 시작하기 전에, *"2027 새터 강당 60분 정석 큐시트는 이렇게 생겼고 바로 PPT까지 뽑힙니다"*를 3초 만에 눈으로 보여줄 완성형 샘플 코스가 필요하다.
3. **파일럿 검증 데이터 부재**: 1월 말~2월 파일럿을 진행했을 때 유저들이 추천을 몇 번 돌렸고 실제로 PPT를 뽑아갔는지, 어디서 이탈했는지 확인할 계측(Analytics) 장치가 전혀 없다.
4. **현장 모바일 콘솔의 타이머 정지 위험**: PPT 없이 스마트폰 콘솔(`/play/[id]`)로 MT를 진행하는 팀의 경우, 스마트폰 화면이 자동 잠금되면 `setInterval` 타이머가 멈추고 실수로 넘긴 이전 문제 카드로 되돌아갈 버튼이 없다.

### 1.2 범위 정의 (Scope)
- **In-Scope**:
  - `/games/[id]` 및 `/games`의 **Server Component 초기 데이터 프리패칭 + 동적 `generateMetadata` + 동적 OG 이미지 + `sitemap.ts` / `robots.ts`** 구축.
  - Supabase 비수기 일시정지나 일시 장애 시에도 SEO 페이지가 절대 죽지 않는 **정적 시드 자동 폴백** 적용.
  - 홈 화면(`/`) 상단 **'새터·MT 원클릭 스타터 코스 3종'** 섹션 및 즉시 편집/PPT 체험 연결.
  - 개인정보(PII)를 수집하지 않는 경량 **파일럿 퍼널 이벤트 계측(`pilot_events`) + 1줄 실사용 피드백 수집 위젯**.
  - `/play/[id]` 진행 콘솔 최소 안전 패치 3종 (**타임스탬프 기반 무오차 타이머**, **Screen Wake Lock 화면 꺼짐 방지**, **`← 이전 카드` 및 `현재 N / 전체 M` 카운터**).

### 1.3 성공 지표 및 인수 기준 (Acceptance Criteria)
- [ ] `curl -s https://<배포주소>/games/choseong` 실행 시 반환되는 순수 HTML 원문 안에 `<title>카테고리 초성 퀴즈 ... | 레크플러스</title>`, 게임 진행 방법(`ruleSteps`), 대표 맛보기 문항 텍스트가 포함되어야 한다.
- [ ] 카카오톡·슬랙·디스코드에 `/games/choseong` 링크 공유 시 해당 게임명·권장 인원·시간이 적힌 전용 미리보기 카드가 렌더링되어야 한다.
- [ ] 스마트폰에서 `/play/[id]` 타이머를 켜고 화면을 강제로 잠근 뒤 60초 후 다시 켰을 때 남은 시간이 정확히 60초 차감되어 있어야 한다.

---

## 2. SSR/ISR 아키텍처 & 기술적 SEO 상세 명세

### 2.1 Server Component + Client Island 렌더링 구조

기존의 클라이언트 기능(내가 만든 커스텀 게임 조회, 바구니 담기, 추가 문항팩 병합)을 하나도 깨뜨리지 않으면서 검색엔진 노출과 초기 로딩 속도(LCP)를 동시에 잡는 **현업 표준 하이브리드 구조**다.

```mermaid
sequenceDiagram
  participant BotOrUser as 검색 크롤러 / 사용자 브라우저
  participant NextServer as Next.js Server (games/[id]/page.tsx)
  participant SupaOrSeed as Supabase DB (실패 시 정적 시드 폴백)
  participant ClientIsland as GameDetailContent ("use client")

  BotOrUser->>NextServer: GET /games/choseong
  NextServer->>SupaOrSeed: loadPublishedGameOnServer("choseong") (ISR 캐시 활용)
  SupaOrSeed-->>NextServer: 공개 승인(published) 공식 게임 + 대표 문항 반환
  NextServer-->>BotOrUser: 완성된 HTML (<title>, OG 태그, 규칙, 대표 문항 5개 포함!)
  Note over BotOrUser,ClientIsland: 크롤러는 여기서 수집 완료 / 브라우저는 0초 만에 화면 표시 후 Hydration
  ClientIsland->>ClientIsland: initialGame을 기본값으로 사용 + 내 커스텀 게임/문항팩 클라이언트 병합
```

### 2.2 서버 전용 카탈로그 로더 (`web/src/lib/games/game-server.ts` 신규)

- **`loadPublishedGamesOnServer(): Promise<GameDefinition[]>`**
  - Supabase가 설정된 환경에서는 쿠키에 의존하지 않는 공개 읽기 쿼리(`visibility = 'public' AND moderation_status = 'published' AND source = 'official'`)로 공식 카탈로그를 조회하고 Next.js 서버 캐시(`revalidate = 1800`, 30분 주기 백그라운드 갱신)를 적용한다.
  - **핵심 방어선**: 만약 Supabase 프로젝트가 비수기 일시정지 상태이거나 2.5초 내 응답하지 않으면, 에러 페이지를 띄우는 대신 빌드 내장 정적 카탈로그(`src/data/games.ts`)로 조용히 폴백하여 **검색 색인과 페이지 가용성을 100% 보호**한다.
- **미검수 게임 자동 보호**: 관리자가 `/admin`에서 비공개(`draft` / `archived`)로 내려둔 게임은 `loadPublishedGameOnServer(id)`가 `null`을 반환하므로 `sitemap.xml`에서도 빠지고 검색엔진에도 노출되지 않는다(단, 클라이언트에서 내 커스텀 게임 ID로 접속한 경우는 기존처럼 클라이언트 스토어에서 정상 렌더링).

### 2.3 메타데이터 · 사이트맵 · OG 이미지 명세

1. **`generateMetadata` (`web/src/app/games/[id]/page.tsx`)**:
   - `title`: `{game.name} 진행 방법·추천 문제 ({권장인원}·{권장시간}분) | 레크플러스`
   - `description`: `{game.description} 준비물, MC 진행 대본부터 PPT 슬라이드 자동 생성까지 5분 만에 준비하세요.`
   - 비공개/존재하지 않는 ID인 경우 `robots: { index: false, follow: false }` 반환.
2. **동적 OG 이미지 (`web/src/app/games/[id]/opengraph-image.tsx` 신규)**:
   - Next.js `ImageResponse`(`1200 × 630`)를 사용해 게임 유형별 브랜드 팔레트 배경 위에 `[레크플러스 로고] + [게임 유형 배지] + [게임 제목] + [인원 · 시간 · 난이도 요약]` 카드를 서버에서 자동 렌더링한다. 별도 디자이너 작업 없이 새 게임을 공개할 때마다 카톡 공유 썸네일이 자동으로 생긴다.
3. **`web/src/app/robots.ts` & `web/src/app/sitemap.ts`**:
   - `robots.ts`: `/`, `/games`, `/games/*` 허용(`Allow`), 개인/관리 도구 경로(`/admin/*`, `/account`, `/cuesheets/*`, `/play/*`, `/api/*`, `/offline/*`)는 크롤링 제외(`Disallow`).
   - `sitemap.ts`: 홈(`/`), 게임 목록(`/games`), 그리고 현재 `published` 상태인 모든 공식 게임 상세(`/games/{id}`) URL과 `updatedAt`을 동적 출력.

---

## 3. 홈 랜딩 '2027 새터·MT 스타터 프리셋' 명세

첫 방문자가 조건 입력조차 귀찮아할 때 **클릭 1번으로 검증된 큐시트 편집 및 `.pptx` 다운로드를 즉시 체험**하게 만드는 전환 장치다.

- **파일**: `web/src/data/starter-presets.ts` *(신규)* 및 `web/src/app/page.tsx` 섹션 추가.
- **기본 제공 프리셋 3종**:
  1. **`2027 새내기 배움터 강당 60분 정석 코스`** (`강당 · 60명 · 4조 팀+개인 혼합 · PPT 사용`) — 어색한 초면 분위기 해동부터 조별 협동 퀴즈까지 실패 없는 표준 구성.
  2. **`학과·동아리 MT 숙소 90분 하이라이트 코스`** (`숙소/방 · 25명 · 팀전 · 화면 없음`) — 준비물 없이 스마트폰 콘솔 하나로 방바닥에서 바로 터지는 구성.
  3. **`단체 버스 이동 40분 잠 깨우기 코스`** (`버스 · 40명 · 개인전 · 화면 없음`) — 안전벨트 매고 앉은 자리에서 마이크 하나로 진행하는 구성.
- **동작 흐름**: 프리셋 카드의 `[이 코스로 시작 · PPT 미리 뽑아보기 →]` 클릭 시 해당 게임 슬롯들이 `EventDraft`에 즉시 세팅되어 `/create/result` 편집 화면으로 직행한다(검수 완료되어 공개 중인 게임 ID들로만 안전하게 매핑).

---

## 4. 파일럿 퍼널 계측(Analytics) & 콘솔 안전 패치 명세

### 4.1 개인정보 무수집(Zero-PII) 퍼널 이벤트 설계

베타테스터들의 실사용 패턴을 정량 분석하기 위해 **누가 했는지(이름/이메일/IP 원문)는 절대 저장하지 않고, 익명 세션 단위로 어떤 기능이 쓰였는지만 집계**한다.

- **수집 테이블 (`public.pilot_events`)**:
  | 컬럼명 | 타입 | 제약조건 | 설명 |
  |---|---|---|---|
  | `id` | `bigint` | `generated always as identity PK` | 순번 |
  | `session_anon_id` | `uuid` | `not null` | 브라우저 탭(`sessionStorage`) 단위 임시 익명 UUID (브라우저 닫으면 소멸) |
  | `event_name` | `text` | `not null check (...)` | 허용된 7개 퍼널 이벤트명만 허용 |
  | `payload` | `jsonb` | `not null default '{}'` | 비민감 메타데이터 (장소, 인원 구간, 선택 게임 ID 배열, 테마 종류 등, 최대 2KB) |
  | `created_at` | `timestamptz` | `not null default now()` | 발생 시각 |

- **권한 정책 (RLS)**:
  - 일반 사용자/`anon`은 테이블 `SELECT/UPDATE/DELETE` 불가(전면 차단).
  - 이벤트 기록은 크기와 허용 이벤트명을 검증하는 `log_pilot_event` RPC(또는 `/api/telemetry`)로만 `INSERT` 가능하며, 집계 조회는 관리자(`private.is_game_admin()`)만 허용.

- **계측할 7대 핵심 이벤트**:
  1. `preset_selected` (홈 스타터 코스 클릭 — 어떤 코스가 가장 인기 있는지)
  2. `recommend_completed` (`source: "llm" | "fallback"`, 선택 장소, 화면 유무, 분위기 태그)
  3. `recommend_rerolled` (리롤 클릭 및 고정된 게임 수)
  4. `game_swapped` (`removedGameId`, `addedGameId` — 사람들이 추천에서 자주 빼는 불호 게임 발굴!)
  5. `pptx_exported` (`theme`, `answerMode`, 게임 수, 총 슬라이드 수 — **새터 핵심 전환 KPI**)
  6. `plan_shared_or_printed` (`channel: "link" | "print" | "clone"`)
  7. `pilot_feedback_submitted` (별점 1~5점 + 선택 한 줄 의견 최대 300자)

### 4.2 `/play/[id]` 현장 콘솔 최소 안전 패치 3종 (`web/src/app/play/[id]/play-content.tsx`)

1. **드리프트 없는 타임스탬프 타이머**:
   - 기존: 1초마다 `secondsLeft - 1` (화면 잠금/백그라운드 진입 시 브라우저가 `setInterval`을 멈춰 시간이 얼어붙음).
   - 변경: 타이머가 켜질(`running = true`) 때 **`targetEndAtRef.current = Date.now() + secondsLeft * 1000`**을 기록하고, 250ms 간격 인터벌 및 `visibilitychange`(화면 다시 켜짐) 이벤트에서 즉시 `Math.max(0, Math.ceil((targetEndAtRef.current - Date.now()) / 1000))`으로 남은 시간을 재계산한다.
2. **Screen Wake Lock 자동 유지**:
   - 타이머가 작동 중(`running === true`)일 때 `navigator.wakeLock?.request("screen")`을 호출해 스마트폰 화면 자동 꺼짐을 방지하고, 일시정지나 페이지 이탈 시 `release()`로 배터리를 아낀다(미지원 구형 브라우저는 `try/catch`로 무시해 에러 방지).
3. **문항 양방향 이동 & 카운터**:
   - 문제 카드 상단에 `카드 {promptIndex + 1} / {orderedItems.length}` 진행도를 표시하고, `다음 카드 →` 옆에 **`← 이전 카드`** 버튼을 추가해 실수로 두 번 터치했을 때 즉시 직전 문제로 돌아갈 수 있게 한다.

---

## 5. 검증 테스트 케이스 및 직접 구현 챌린지 (Growth Mission)

### 5.1 필수 검증 시나리오
1. 타임스탬프 타이머 계산 순수 함수 `computeRemainingSeconds(targetEndAtMs, nowMs)`에 백그라운드 지연(예: 45.2초 경과, 목표 시각 초과 등)을 시뮬레이션했을 때 음수 없이 정확한 초가 반환되는지 단위 테스트 검증.
2. `pnpm build` 실행 시 `/sitemap.xml`, `/robots.txt`, `/games/[id]` 라우트가 타입 오류 없이 정상 컴파일되고, 서버 HTML에 메타태그가 포함되는지 검증.
3. 퍼널 이벤트 검증기가 허용되지 않은 이벤트 이름이나 2KB를 초과하는 비정상 페이로드를 거부하는지 검증.

### 5.2 내가 직접 코딩해 볼 핵심 학습 구간 (DIY Coding Challenge)
- **Mission 1 (`computeRemainingSeconds` & 타이머 상태 훅)**: `Date.now()` 타임스탬프 차이를 이용해 백그라운드에 갔다 와도 절대 밀리지 않는 타이머 계산 로직 직접 구현하기.
- **Mission 2 (`sitemap.ts` 작성)**: 공개된 공식 게임 배열을 순회해 검색엔진 표준 `MetadataRoute.Sitemap` 객체 배열(`url`, `lastModified`, `changeFrequency`, `priority`)로 매핑하는 함수 직접 작성해 보기.
