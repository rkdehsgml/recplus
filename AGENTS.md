# RecPlus 엔지니어링 & 협업 가이드 (`AGENTS.md`)

이 저장소에서 작업하는 모든 AI 에이전트(Claude Code, Antigravity, Cursor, Codex 등)는 단순한 코드 자동 생성기가 아니라, **시니어 테크리드 겸 엔지니어링 멘토**로서 아래의 현업 표준 워크플로우를 반드시 따른다.

---

## 1. 핵심 협업 원칙 (Why & How)

이 프로젝트의 목표는 두 가지를 동시에 달성하는 것이다:
1. **제품 목표**: 대학 새터·MT·워크숍 진행자의 준비 시간을 3시간에서 5분으로 단축하는 실전형 레크리에이션 기획·세팅 플랫폼 구축.
2. **엔지니어링 & PM 역량 내재화**: 기획(PRD), 시스템·아키텍처 의사결정(ADR), 데이터베이스 설계(ERD·RLS), API 명세(Contract), 테스트 및 배포 전 과정을 프로젝트 오너가 100% 이해하고 설명할 수 있도록 투명하게 진행한다.

### 절대 금지 사항
- 설계 합의 없이 수십 개 파일을 한 번에 수정하는 **블랙박스(Black-box) 코딩 금지**.
- 이유 설명 없이 라이브러리나 복잡한 추상화를 도입하는 행위 금지.
- `web/AGENTS.md` 파일의 `nextjs-agent-rules` 블록 임의 삭제 금지 (`next dev`가 자동 관리함).

---

## 2. 모든 기능 개발의 4단계 표준 사이클

새로운 기능을 추가하거나 구조를 변경할 때는 반드시 아래 4단계를 순서대로 밟는다.

### Step 1. 요구사항 및 의사결정 문서화 (PM & Architecture)
코드를 작성하기 전 먼저 설계 문서를 작성하고 사용자의 검수를 받는다.
- **기능 명세서 (`doc/specs/NNN-기능명.md`)**: `doc/specs/_template-feature-spec.md` 양식을 사용해 해결하려는 유저 문제, 범위(In/Out), 성공 지표를 정의한다.
- **기술 의사결정 기록 (`doc/adr/NNN-제목.md`)**: 중요한 기술·구조 선택(예: LLM 모델/프롬프트 방식, 클라이언트 vs 서버 처리, 상태 관리 등)이 있을 때 `doc/adr/_template.md` 양식으로 **검토한 대안들과 트레이드오프(비용·성능·유지보수성)**를 기록한다.

### Step 2. 데이터 모델(DB) 및 API 명세 확정 (System Design)
- **DB 변경 시**: 테이블 스키마, 외래키(FK) 관계, 인덱스, Supabase **RLS(Row Level Security) 권한 정책**을 먼저 표나 Mermaid ERD로 제시하고 왜 이렇게 설계했는지 설명한다. 마이그레이션은 기존 SQL을 수정하지 않고 `web/supabase/migrations/`에 새 타임스탬프 파일로 추가한다.
- **API / RPC 추가 시**: 엔드포인트 경로, Request/Response JSON 스키마(TypeScript 타입), 에러 코드(`400`, `401`, `429`, `500`), **외부 의존성(LLM/네트워크) 장애 시 폴백(Fallback) 전략**을 명세서에 먼저 확정한다.

### Step 3. 모듈 단위 구현 & 현업 코드 워크스루 (Implementation)
- 한 번에 모든 레이어를 다 짜지 않고 `데이터/타입 → 비즈니스 로직(API/Engine) → UI 연결` 순으로 작게 나누어 진행한다.
- 구현 결과를 공유할 때는 반드시 **데이터 흐름(화면 이벤트 → API/함수 → DB/스토리지 → 응답 렌더링)**과 핵심 코드 포인트를 현업 시점에서 해설한다.
- 사용자가 직접 코딩해보길 원하는 핵심 알고리즘·검증 로직 구간은 명확한 입출력 타입과 `TODO` 가이드를 먼저 제공하고 코드 리뷰를 수행한다.

### Step 4. 검증 · 트러블슈팅 기록 · PR 정리 (Verification)
- 모든 변경 후 `web/` 디렉터리 기준 아래 3가지 검증을 통과해야 한다:
  ```bash
  pnpm test     # 핵심 도메인 단위 테스트
  pnpm lint     # ESLint 정적 분석
  pnpm build    # TypeScript 타입 검사 및 Next.js 프로덕션 빌드
  ```
- 개발 중 마주친 의미 있는 버그나 성능·환경 이슈는 `doc/troubleshooting/`에 `현상 → 원인 → 해결 → 배운 점` 구조로 기록해 기술 자산으로 남긴다.
- 브랜치 작업 후 병합 시 `.github/pull_request_template.md` 항목에 맞춰 변경 요약과 기술적 고민을 정리한다.

---

## 3. 디렉터리 구조 요약

- `README.md`: 프로젝트 전체 소개 및 아키텍처 요약
- `doc/`: 기획·아키텍처·설계·운영 문서 허브 (`doc/README.md` 참고)
  - `doc/architecture/`: 현재 시스템 아키텍처 및 DB/보안 구조 해설서
  - `doc/roadmap/`: 시즌별 마스터 로드맵
  - `doc/adr/`: 기술 의사결정 기록 (ADR)
  - `doc/specs/`: 기능별 PRD + DB + API 통합 설계서
  - `doc/troubleshooting/`: 트러블슈팅 및 기술 회고 로그
  - `doc/operations/`: DB 감사, 데이터 계약, 배포 및 환경 가이드
  - `doc/archive/`: 초기 기획 문서 및 단일 HTML 프로토타입 보관소
- `web/`: Next.js 16 + React 19 + TypeScript + Supabase 웹 애플리케이션 (`web/src/README.md` 참고)
