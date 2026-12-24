# RecPlus 문서 허브 (`doc/`)

레크플러스의 제품 기획, 시스템 아키텍처, 기술 의사결정(ADR), 기능별 API·DB 명세서, 운영 가이드를 체계적으로 관리하는 공간입니다.

---

## 1. 처음 파악할 때 읽는 추천 순서

1. **[시스템 아키텍처 개요](./architecture/01-system-architecture.md)** — 프론트엔드, 추천 엔진, 백엔드, 오프라인 폴백이 어떻게 맞물려 돌아가는지 전체 지도를 파악합니다.
2. **[데이터베이스 & 보안 아키텍처](./architecture/02-database-and-security.md)** — Supabase `public`/`private` 스키마 분리, RLS 권한 통제, 관리자 Draft Studio(원본·작업본 분리), 행사 스냅샷 구조를 이해합니다.
3. **[코드 & 함수 동작 완전 해설서 (자습용 교과서)](./architecture/03-code-and-function-walkthrough.md)** — TypeScript/React 필수 문법 6가지부터 현재 구현된 5대 기능의 실제 파일·함수 호출 흐름을 코드 레벨에서 설명합니다.
4. **[신규 기능(Phase 1~3) 통합 개발 명세서 (청사진)](./architecture/04-future-development-master-spec.md)** — 기존 코드 어느 위치에 하이브리드 AI 추천, `.pptx` 자동 추출, SSR SEO 기능이 어떤 함수와 원리로 끼워지는지 구체적인 구현 설계도를 다룹니다.
5. **[2027 새터·MT 파일럿 마스터 로드맵](./roadmap/2027-spring-pilot-roadmap.md)** — 현재 콘텐츠 검수 전략과 단계별 일정 우선순위를 확인합니다.
6. **기술 의사결정 기록 (ADR)**
   - [ADR-001: 초기 벡터 RAG 대신 하이브리드 경량 LLM + 가중치 폴백 추천 채택](./adr/001-hybrid-llm-recommendation-before-vector-rag.md)
   - [ADR-002: 대학 행사 실무를 반영한 커스텀 가능 `.pptx` 추출 및 콘솔 투트랙 전략](./adr/002-editable-pptx-export-for-university-workflows.md)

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
