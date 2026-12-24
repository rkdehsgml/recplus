# [Spec-NNN] 기능명 작성

- **작성일**: YYYY-MM-DD
- **상태**: `Draft(검토중)` | `Approved(승인됨)` | `Implemented(구현완료)`
- **관련 로드맵 단계**: Phase X
- **관련 ADR**: `doc/adr/NNN-...` (있을 경우)

---

## 1. 제품 요구사항 정의 (PRD)

### 1.1 배경 및 해결하려는 문제 (User Problem)
- **타겟 유저**: (예: 새터 레크리에이션을 처음 맡은 학과 학생회 기획국원)
- **현재의 불편함 (Pain Point)**: 
- **제공할 핵심 가치**: 

### 1.2 범위 정의 (Scope)
- **In-Scope (이번 개발에 포함)**:
  - 
- **Out-of-Scope (이번에는 제외하고 추후 확장)**:
  - 

### 1.3 성공 지표 및 완료 기준 (Acceptance Criteria)
- [ ] 시나리오 1: 
- [ ] 시나리오 2: 
- [ ] 측정 지표(KPI): (예: 추천 결과 생성 후 PPT 다운로드 전환율)

---

## 2. 데이터 및 DB 설계 (Database & Storage)

> DB 변경이 없으면 "기존 스키마 유지"로 표기합니다.

### 2.1 ERD / 테이블 스키마 변경안
| 테이블 / 스키마 | 컬럼명 | 타입 | 제약조건 / 기본값 | 설명 |
|---|---|---|---|---|
| `public.example` | `id` | `uuid` | `PK, default gen_random_uuid()` | 식별자 |

### 2.2 보안 및 권한 정책 (Supabase RLS / RPC)
- **조회(SELECT) 권한**: (예: `published` 상태만 비로그인 허용, 초안은 작성자/관리자만)
- **쓰기(INSERT/UPDATE/DELETE) 권한**: 
- **마이그레이션 파일명**: `web/supabase/migrations/YYYYMMDDHHMMSS_설명.sql`

---

## 3. API 및 비즈니스 로직 명세 (API Contract)

### 3.1 엔드포인트 개요
- **Method & Path**: `POST /api/...` (또는 클라이언트 순수 모듈 `src/engine/...`)
- **인증 필요 여부**: 불필요 / 로그인 필요 / 관리자 전용

### 3.2 Request 스키마
```json
{
  "exampleField": "value"
}
```

### 3.3 Response 스키마 (`200 OK`)
```json
{
  "ok": true,
  "data": {}
}
```

### 3.4 예외 처리 및 폴백 전략 (Error & Fallback)
| 상황 / 상태 코드 | 원인 | 시스템 대응 (Fallback / 사용자 안내) |
|---|---|---|
| `400 Bad Request` | 필수 파라미터 누락·범위 초과 | 잘못된 필드명과 안내 문구 반환 |
| `503 / Timeout` | 외부 LLM 또는 DB 응답 지연 (3초 초과) | 로컬 규칙 기반 폴백 엔진 결과 즉시 반환 |

---

## 4. UI 흐름 및 상태 설계 (Frontend Architecture)

- **수정/추가될 주요 파일**:
  - `web/src/app/...`
  - `web/src/lib/...`
- **주요 상태(State)와 데이터 흐름**:
  ```text
  [사용자 입력] -> [유효성 검사] -> [API 호출 / 로딩 UI] -> [결과 상태 반영 & 임시저장]
  ```
- **엣지 케이스 체크**: (모바일 화면 크기, 새로고침 시 상태 유지, 연타 방지 등)

---

## 5. 학습 및 구현 체크포인트 (Growth Notes)

- **이 기능에서 익힐 핵심 엔지니어링 개념**:
  - 
- **직접 작성/검증해 볼 핵심 로직**:
  - 
