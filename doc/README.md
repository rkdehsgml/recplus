# RecPlus 문서 허브 (`doc/`)

레크플러스의 제품 기획, 시스템 아키텍처, 기술 의사결정(ADR), 기능별 API·DB 명세서, 운영 가이드를 체계적으로 관리하는 공간입니다.

---

## 1. 처음 파악할 때 & 자습할 때 읽는 추천 순서

### A. 아키텍처 & 현재 코드 완전 정복 (`doc/architecture/`)
1. **[01. 시스템 아키텍처 개요](./architecture/01-system-architecture.md)** — 프론트엔드, 추천 엔진, 백엔드, 오프라인 폴백의 3계층 구조와 전체 흐름도를 파악합니다.
2. **[02. 데이터베이스 & 보안 아키텍처](./architecture/02-database-and-security.md)** — Supabase `public`/`private` 스키마 격리, RLS & 트랜잭션 RPC, Draft Studio, 스냅샷 불변성을 이해합니다.
3. **[03. 코드 & 함수 심화 해부서 (Deep Codebase Anatomy)](./architecture/03-code-and-function-walkthrough.md)** — 실제 저장소의 TypeScript 고급 타입(`as const`, 타입 가드), 추천 알고리즘 수식, 450ms 디바운스 낙관적 동기화(`event-draft-sync`), Race Condition 방어, PL/pgSQL `FOR UPDATE` 행 잠금까지 코드 한 줄 단위로 파헤칩니다.
4. **[04. 신규 기능(Phase 1~3) 통합 아키텍처 청사진](./architecture/04-future-development-master-spec.md)** — 기존 코드 위에 앞으로 추가할 3단계 기능이 어디에 어떻게 연결되는지 큰 그림을 확인합니다.
5. **[05. 엔지니어링 & PM 역량 학습 커리큘럼](./architecture/05-engineering-study-curriculum.md)** — 개발 진도와 취업 역량(TS/JS, React/Next.js, API/LLM 폴백, DB/번들 최적화, SSR/SEO, PM 퍼널 계측)을 동시에 키우기 위한 **6대 학습 모듈 + 코드 읽기 미션 + 미니 실습 + 기술 면접 자가진단 질문집**입니다.

### B. 단계별 상세 기능 · DB · API 명세서 (`doc/specs/`)
코드를 한 줄도 짜기 전에 확정·검수하는 현업 수준의 상세 설계서입니다(각 명세서 말미에 **직접 코딩해 볼 DIY 챌린지 구간**이 포함되어 있습니다).
- **[Spec-001: 하이브리드 AI 큐시트 추천 엔진 & 기획 위저드 고도화](./specs/001-hybrid-ai-recommendation.md)** *(Phase 1)*
- **[Spec-002: 실무형 편집 가능 `.pptx` 자동 추출기 & 스태프 세팅 패키지](./specs/002-pptx-export-and-staff-package.md)** *(Phase 2)*
- **[Spec-003: 검색엔진 노출(SSR/SEO) · 새터 스타터 프리셋 · 파일럿 계측 및 콘솔 안전 패치](./specs/003-seo-ssr-presets-and-pilot-metrics.md)** *(Phase 3)*

### C. 로드맵 및 기술 의사결정 기록 (`doc/roadmap/`, `doc/adr/`)
- **[2027 새터·MT 파일럿 마스터 로드맵](./roadmap/2027-spring-pilot-roadmap.md)**
- **[ADR-001: 초기 벡터 RAG 대신 하이브리드 경량 LLM + 가중치 폴백 추천 채택](./adr/001-hybrid-llm-recommendation-before-vector-rag.md)**
- **[ADR-002: 대학 행사 실무를 반영한 커스텀 가능 `.pptx` 추출 및 콘솔 투트랙 전략](./adr/002-editable-pptx-export-for-university-workflows.md)**

---

## 2. 폴더별 역할 및 활용 규칙

| 폴더 | 현업 대응 문서 | 언제 작성/갱신하나요? |
|---|---|---|
| `architecture/` | System Architecture Doc | 전체 폴더 구조, 인증 흐름, 핵심 DB 모델 등 큰 뼈대가 바뀔 때 갱신합니다. |
| `roadmap/` | Product Roadmap | 시즌 목표와 단계별 우선순위(Milestone)를 조정할 때 갱신합니다. |
| `adr/` | Architecture Decision Record | 중요한 기술·구조 선택을 할 때 [`_template.md`](./adr/_template.md)를 복사해 대안과 선택 근거를 남깁니다. |
| `specs/` | PRD + ERD + API Spec | 새 기능 코드를 짜기 전 [`_template-feature-spec.md`](./specs/_template-feature-spec.md)를 복사해 요구사항·DB·API 계약을 먼저 작성하고 검수합니다. |
| `troubleshooting/` | Post-mortem / Tech Log | 까다로운 버그, 빌드/배포 오류, 성능 이슈를 해결했을 때 [`_template.md`](./troubleshooting/_template.md)로 기록합니다. |
| `operations/` | Runbook & Audit Docs | 개발 환경 세팅, Vercel 배포 체크리스트, Supabase DB 감사 및 파일럿 운영 정책을 보관합니다. |
| `archive/` | Historical Archive | 초기 기획 브리프(`early-docs/`)와 단일 HTML 프로토타입(`prototypes/`) 히스토리를 보존합니다. |

---

## 3. 코드 레벨 세부 가이드 바로가기

- 웹 소스 코드 도메인별 안내: [`../web/src/README.md`](../web/src/README.md)
- 정적 에셋(커버 이미지·효과음) 확장 안내: [`../web/public/README.md`](../web/public/README.md)
- UI 디자인 토큰 및 사이드바 규칙: [`../web/docs/recplus-ui-system.md`](../web/docs/recplus-ui-system.md)
- Supabase 운영 및 관리자 Draft Studio 설계: [`../web/supabase/README.md`](../web/supabase/README.md), [`../web/supabase/GAME_STUDIO.md`](../web/supabase/GAME_STUDIO.md)
