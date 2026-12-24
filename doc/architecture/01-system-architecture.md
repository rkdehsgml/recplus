# 01. RecPlus 시스템 아키텍처 해설서

> **목적**: 현재 레크플러스 웹 애플리케이션(`web/`)이 현업 관점에서 어떤 계층 구조(Layered Architecture)로 설계되어 있는지, 그리고 사용자의 클릭 한 번이 어떤 데이터 흐름을 타는지 완벽히 이해하고 설명할 수 있도록 정리한 문서입니다.

---

## 1. 아키텍처 핵심 설계 철학: "Local-First + Cloud-Enhanced"

일반적인 웹 서비스는 DB 연결이 끊기거나 로그인하지 않으면 아무것도 할 수 없습니다. 하지만 레크플러스의 도메인(대학 MT 숙소, 강당, 버스, 비로그인 첫 방문자) 특성상 **"서버 없이도 핵심 기획과 진행이 동작하고, 클라우드(Supabase)가 연결되면 계정 동기화·검수·미디어가 확장되는 하이브리드 구조"**를 채택하고 있습니다.

```mermaid
flowchart TD
  User["사용자 (기획자 / 진행자 / 관리자)"]

  subgraph Presentation["1. Presentation Layer (src/app, src/components)"]
    Pages["App Router Pages<br/>(/, /games, /create, /cuesheets, /play, /admin)"]
    SharedUI["Shared Components<br/>(layout, ui, mascots, media)"]
  end

  subgraph Domain["2. Domain & Engine Layer (src/engine, src/lib)"]
    Engine["Pure Engine (src/engine)<br/>recommend.ts · mood-flow.ts"]
    GamesLib["Games Domain (src/lib/games)<br/>카탈로그 · 검색필터 · 커스텀게임 · 문항팩"]
    EventsLib["Events Domain (src/lib/events)<br/>큐시트 · 임시저장 동기화 · 세션복구 · 일지"]
    AdminLib["Admin Domain (src/lib/admin)<br/>권한검증 · 오프라인 큐 · Draft Studio"]
  end

  subgraph Data["3. Data & Persistence Layer (src/lib/supabase, src/data)"]
    LocalStore["Browser Storage<br/>localStorage · IndexedDB · Service Worker"]
    StaticSeed["Static Fallback Seed<br/>src/data/generated-game-catalog.ts"]
    Supabase["Supabase Cloud<br/>Auth · PostgreSQL (RLS/RPC) · Storage"]
  end

  User --> Pages
  Pages --> SharedUI
  Pages --> Engine
  Pages --> GamesLib
  Pages --> EventsLib
  Pages --> AdminLib
  GamesLib --> StaticSeed
  GamesLib --> Supabase
  GamesLib --> LocalStore
  EventsLib --> LocalStore
  EventsLib --> Supabase
  AdminLib --> LocalStore
  AdminLib --> Supabase
```

---

## 2. 왜 폴더를 이렇게 나누었나요? (`refactor/v1` 도메인 분리 기준)

실무에서 프로젝트가 커질 때 가장 흔히 겪는 문제가 "화면 코드(`tsx`) 안에 DB 쿼리, 비즈니스 계산, 스타일이 다 섞여서 수정할 곳을 못 찾는 현상(스파게티 코드)"입니다. 레크플러스는 이를 막기 위해 **관심사 분리(Separation of Concerns)** 원칙에 따라 4개 층으로 역할이 나뉘어 있습니다.

1. **`src/app/` (라우팅 & 화면 조립 계층)**
   - Next.js App Router 규칙에 따라 **폴더 경로가 곧 URL**이 됩니다 (예: `src/app/play/[id]/page.tsx` → `/play/123`).
   - 여기서는 URL 파라미터를 읽고 하위 도메인 함수들을 호출해 화면에 배치하는 역할만 담당합니다.
2. **`src/components/` (재사용 UI 부품 계층)**
   - 비즈니스 데이터 저장 방식(Supabase인지 localStorage인지)을 몰라도 되는 순수 UI 부품들입니다 (`layout/`, `ui/`, `mascots/`, `media/`).
3. **`src/engine/` (순수 알고리즘 엔진 계층)**
   - **React도 모르고, Supabase도 모르는 100% 순수 TypeScript 함수들**입니다 (`recommend.ts`, `mood-flow.ts`).
   - 왜 분리했나요? 외부 의존성이 없기 때문에 `pnpm test`로 0.2초 만에 수십 가지 조건을 단위 테스트할 수 있고, 추후 서버 API(`/api/recommend`)나 모바일 앱에서도 코드 수정 없이 그대로 재사용할 수 있습니다.
4. **`src/lib/` (도메인 서비스 & 인프라 어댑터 계층)**
   - `games/`, `events/`, `admin/`, `auth/`, `assets/`, `supabase/`처럼 **업무 도메인 단위**로 묶여 있습니다.
   - "로그인 유저면 Supabase DB에 저장하고, 비회원이면 `localStorage`에 저장한다" 같은 저장소 분기 로직을 이 계층이 캡슐화하여 화면 컴포넌트의 복잡도를 낮춥니다.

---

## 3. 핵심 사용자 시나리오별 데이터 흐름 (면접·실무 핵심 포인트)

### 흐름 A: 게임 카탈로그 조회 (`useGameCatalog`)
1. 사용자가 `/games` 또는 `/create`에 진입합니다.
2. Supabase 환경 변수가 설정되어 있고 네트워크가 정상이면 `public.games` 및 `public.game_items`에서 **공개 승인된(`published`) 공식 게임**을 조회합니다.
3. 만약 오프라인이거나 비연결 환경이면, `web/data/*.csv`에서 빌드 시 생성해 둔 정적 시드(`src/data/generated-game-catalog.ts`)로 즉시 폴백하여 빈 화면 사고를 막습니다.

### 흐름 B: 행사 임시저장 및 멀티 디바이스 동기화 (`EventDraft`)
1. 사용자가 `/create`에서 조건을 고르거나 큐시트를 편집하면, 매 변경 시 먼저 브라우저 `localStorage`에 즉시 저장됩니다 (새로고침해도 유실 0%).
2. 로그인 상태라면 백그라운드에서 `sync_event_draft` RPC를 호출해 서버의 `event_drafts` 테이블과 버전(`revision`)을 맞춰 동기화합니다.
3. 만약 PC와 스마트폰에서 동시에 수정해 버전 충돌이 발생하면, 무조건 덮어쓰지 않고 사용자에게 어느 버전을 유지할지 선택권을 줍니다(**낙관적 동시성 제어, Optimistic Concurrency Control**).

### 흐름 C: 현장 진행 상태 복구 (`/play/[id]`)
1. 진행 중 타이머 초, 현재 문항 번호, 팀/개인 점수, 경품 추첨 기록이 변경될 때마다 로컬(`localStorage`)에 즉시 기록되고, 로그인 시 최대 5초 주기로 스로틀링(Throttling)되어 클라우드(`play_sessions`)에 백업됩니다.
2. 현장에서 스마트폰 배터리가 나가 재부팅하더라도, 다시 `/play/[id]`를 열면 직전 점수와 문항 순서가 그대로 복원되며 타이머만 안전하게 '일시정지' 상태로 대기합니다.
