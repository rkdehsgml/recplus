# 02. 데이터베이스 & 보안 아키텍처 해설서 (Supabase / PostgreSQL)

> **목적**: 레크플러스의 24개 SQL 마이그레이션(`web/supabase/migrations/`)에 녹아 있는 **현업 수준의 DB 설계 패턴 4가지(스키마 격리, RLS & RPC 보안, 원본·작업본 분리, 스냅샷 불변성)**를 이해하고 기술 면접이나 설계 리뷰에서 명확히 설명할 수 있도록 정리합니다.

---

## 1. 전체 핵심 엔티티 관계도 (ERD 요약)

```mermaid
erDiagram
  USERS ||--o| USER_ROLES : "권한(admin/user)"
  GAMES ||--o{ GAME_ITEMS : "공식/커스텀 문항"
  GAME_ITEMS ||--o{ GAME_ITEM_MEDIA : "단계별 미디어 연결"
  MEDIA_ASSETS ||--o{ GAME_ITEM_MEDIA : "원본 재사용"
  GAMES ||--o| PRIVATE_GAME_DRAFTS : "관리자 서버 작업본"
  GAMES ||--o{ PRIVATE_QUESTION_GROUPS : "분류 태그 · 문항팩"
  GAMES ||--o{ PRIVATE_GAME_RELEASES : "공개 이력 스냅샷"
  USERS ||--o{ EVENT_PLANS : "저장한 큐시트"
  EVENT_PLANS ||--o{ EVENT_PLAN_GAMES : "순서 · 시간 · 선택문항"
  EVENT_PLANS ||--o{ EVENT_RUNS : "실제 행사 실행 기록"
  EVENT_PLANS ||--o{ EVENT_JOURNAL_ENTRIES : "회차별 결과 · 메모"
```

---

## 2. 레크플러스 DB에 적용된 4대 현업 설계 패턴

### 패턴 ① `public` 스키마와 `private` 스키마의 물리적 격리
- **배경**: Supabase는 기본적으로 `public` 스키마의 테이블을 REST API(PostgREST)에 자동 노출합니다. RLS(행 단위 보안) 설정을 깜빡하면 비공개 데이터가 외부로 노출될 위험이 있습니다.
- **설계**:
  - **`public` 스키마**: 일반 사용자 화면에서도 조건부로 읽어야 하는 공개 카탈로그(`games`, `game_items`), 본인 소유 행사(`event_plans`, `play_sessions`) 배치 + 전 테이블 **RLS 활성화**.
  - **`private` 스키마**: 관리자가 편집 중인 미공개 게임 작업본(`private.game_drafts`), 백업본(`private.catalog_backups`), 공개 릴리스 히스토리(`private.game_releases`, `private.pack_editions`) 배치.
  - **효과**: `private` 스키마는 브라우저 REST API로 직접 테이블 조회가 원천 차단되며, 오직 관리자 권한 검사를 통과한 서버 저장 프로시저(RPC 함수)를 통해서만 접근할 수 있어 보안 사고 가능성을 구조적으로 제거했습니다.

### 패턴 ② RLS(Row Level Security) + 트랜잭션 RPC 패턴
- **왜 프론트엔드에서 `INSERT/UPDATE`를 여러 번 날리지 않고 RPC(SQL 함수)를 썼나요?**
  - 예: 관리자가 작업실 내용을 '공개하기' 누를 때 ① 기존 원본 백업 → ② 게임 메타데이터 수정 → ③ 문항 추가/수정/삭제 → ④ 문항팩 에디션 기록이 동시에 일어나야 합니다.
  - 프론트엔드에서 API를 4번 나눠 호출하면 2번까지 성공하고 네트워크가 끊겼을 때 **데이터가 반만 반영되는 정합성 깨짐**이 발생합니다.
  - 이를 PostgreSQL RPC 함수 하나의 **원자적 트랜잭션(Atomic Transaction — 전부 성공하거나 전부 롤백)**으로 묶고, 함수 첫 줄에서 `auth.uid()`와 `user_roles`를 대조해 권한 위변조를 막았습니다.

### 패턴 ③ CMS 원본·작업본 분리 (Draft Studio 아키텍처)
- **해결한 문제**: 이미 사람들이 조회하고 있는 공개 게임의 문항을 관리자가 실시간으로 직접 고치면, 수정 도중 오타나 반쪽짜리 문제가 실제 유저에게 그대로 노출됩니다.
- **설계**:
  - `public.games` / `public.game_items`는 **현재 라이브 서비스 중인 공개본**만 유지합니다.
  - 관리자의 모든 편집·문항 추가·태그 분류는 `private.game_drafts`에 JSON 작업본과 버전 해시로 별도 저장됩니다(오프라인일 때는 브라우저 `IndexedDB`에 먼저 큐잉 후 복구 시 자동 동기화).
  - 관리자가 변경점 비교(Diff)를 확인하고 **[공개하기]**를 승인할 때만 트랜잭션으로 라이브 테이블에 반영되며, 기존 문항 ID는 보존되어 이미 해당 문항을 담아둔 유저들의 큐시트가 깨지지 않습니다.

### 패턴 ④ 계획(Plan)과 실행(Run) 스냅샷 분리 + 멱등성(Idempotency)
- **해결한 문제**: 내가 3월 새터에 썼던 큐시트를 5월 MT 때 수정해버리면, 과거 3월 새터에서 어떤 게임을 했었는지 기록이 함께 뒤바뀌는 문제가 생깁니다. 또한 모바일 네트워크가 불안정할 때 저장 버튼이 두 번 전송되면 중복 데이터가 쌓일 수 있습니다.
- **설계**:
  - **미래의 편집 가능한 계획(`event_plans`)**과 **과거 현장의 실행 기록(`event_runs` / `event_journal_entries`)**을 분리해, 실행 시점의 게임 구성과 결과를 스냅샷으로 보존합니다.
  - 오프라인 큐 전송 및 실행 명령에는 클라이언트 생성 UUID(`request_id` / `runKey`)를 부여하여, 네트워크 재시도로 같은 요청이 두 번 도착해도 중복 생성 없이 최초 결과를 안전하게 돌려주는 **멱등성(Idempotency)**을 보장합니다.
