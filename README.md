# RecPlus (레크플러스)

> **새터 · MT · 워크숍 진행자의 3시간짜리 레크리에이션 기획과 PPT·진행 세팅을 5분으로 줄여주는 웹 플랫폼**

레크플러스는 레크리에이션을 떠맡은 학생회·동아리 임원과 워크숍 담당자가 **행사 상황에 맞는 검증된 게임·문항 조합을 추천받고, 자체 행사 PPT에 바로 합칠 수 있는 슬라이드(`.pptx`) 및 현장 진행 콘솔까지 한 번에 준비**할 수 있도록 돕는 서비스입니다.

- **핵심 원칙 1 — 참가자 앱 설치·접속 0**: 현장에서 QR 접속으로 분위기가 끊기지 않도록 진행자(와 프로젝터 화면)만으로 완결됩니다.
- **핵심 원칙 2 — 오프라인·무중단 폴백**: 네트워크나 외부 API가 불안정한 MT 현장에서도 정적 시드, `localStorage`/`IndexedDB`, PWA 캐시로 핵심 기능이 멈추지 않습니다.
- **핵심 원칙 3 — 검수된 콘텐츠 품질**: 공개 원본과 작업본(Draft Studio)을 분리하여 운영자 검수를 통과한 고품질 게임·문항만 노출합니다.

---

## 1. 시스템 아키텍처 요약

```mermaid
flowchart LR
  subgraph Client["Browser / PWA Client (Next.js 16 + React 19)"]
    UI["기획 위저드(/create) · 라이브러리(/games)<br/>현장 콘솔(/play) · 관리자 작업실(/admin)"]
    Local["Local Persistence<br/>(localStorage · IndexedDB · Service Worker)"]
  end

  subgraph Server["Next.js App Router (Vercel)"]
    SSR["Server Components & Route Handlers<br/>(/api/* · Auth Callback · Proxy)"]
    Engine["Recommendation & Cue Engine<br/>(Hard Filter + Hybrid LLM / Scoring Fallback)"]
  end

  subgraph Cloud["Supabase Backend"]
    Auth["Supabase Auth<br/>(Email · OAuth)"]
    PublicDB[("PostgreSQL (public)<br/>games · game_items · event_plans · runs")]
    PrivateDB[("PostgreSQL (private)<br/>game_drafts · backups · pack_editions")]
    Storage[("Private Storage<br/>(game-media bucket)")]
  end

  UI <--> Local
  UI <--> SSR
  UI <--> Engine
  SSR <--> Auth
  SSR <--> PublicDB
  SSR <--> PrivateDB
  UI <--> PublicDB
  UI <--> Storage
```

---

## 2. 기술 스택 (Tech Stack)

| 영역 | 기술 | 선택 근거 |
|---|---|---|
| **Framework** | Next.js 16.3 (App Router), React 19, TypeScript 5 | SSR/SSG 기반 검색엔진 노출(SEO)과 Route Handler API 단일 코드베이스 운영 |
| **Styling** | Tailwind CSS v4, CSS Modules, CSS Custom Properties | 게임 6대 아키타입별 컬러 토큰 일관성 유지 및 컴포넌트 스타일 격리 |
| **Backend & DB** | Supabase (PostgreSQL, Auth, Storage, RLS, RPC) | 관계형 데이터(`게임 ↔ 문항 ↔ 플랜 ↔ 실행 스냅샷`) 무결성 보장 및 DB 레벨 권한 통제(RLS) |
| **Offline & Sync** | PWA (`manifest.ts`, `sw.js`), `localStorage`, `IndexedDB` | 비로그인 즉시 체험 및 네트워크 불안정 환경에서의 진행 상태·관리자 작업본 보호 |
| **Package & Test** | `pnpm`, Node.js built-in Test Runner (`node --test`), ESLint 9 | 외부 무거운 테스트 의존성 없이 도메인 로직의 빠른 회귀 검증 |

---

## 3. 저장소 구조 (Repository Map)

```text
recplus/
├── AGENTS.md / CLAUDE.md       # 현업형 4단계 설계·개발·학습 협업 가이드
├── .github/
│   └── pull_request_template.md # PR 설계/변경/검증 체크리스트 템플릿
├── doc/                        # 기획 · 아키텍처 · 설계 명세 허브 (doc/README.md 참고)
│   ├── architecture/           # 시스템 아키텍처 및 DB·보안 설계 해설서
│   ├── roadmap/                # 시즌별 마스터 로드맵 (2027 새터·MT 파일럿 계획)
│   ├── adr/                    # 기술 의사결정 기록 (Architecture Decision Records)
│   ├── specs/                  # 기능별 PRD + DB 스키마 + API 통합 명세서
│   ├── troubleshooting/        # 트러블슈팅 및 엔지니어링 회고 로그
│   ├── operations/             # DB 감사, 데이터 계약, 배포 및 개발환경 가이드
│   └── archive/                # 초기 기획 브리프 및 HTML 프로토타입 아카이브
└── web/                        # Next.js 웹 애플리케이션 루트 (web/src/README.md 참고)
    ├── src/
    │   ├── app/                # URL 라우트별 페이지 및 API Route Handlers
    │   ├── components/         # 공통 레이아웃, 디자인 시스템 UI, 마스코트, 미디어 재생기
    │   ├── engine/             # 프레임워크 독립적인 큐시트 추천 · 에너지 흐름 정렬 엔진
    │   ├── lib/                # 도메인별 로직 (games, events, admin, assets, auth, supabase)
    │   └── data/               # 오프라인/비연결 폴백용 정적 시드 카탈로그
    ├── data/                   # 원본 시드 CSV (games.csv, game_items.csv 등)
    ├── scripts/                # 시드 생성, 도메인 단위 테스트, Supabase 읽기 전용 감사/E2E 스크립트
    └── supabase/               # SQL 마이그레이션(migrations/), 감사 쿼리(audits/), 운영 문서
```

---

## 4. 로컬 실행 및 검증 명령어

모든 웹 개발 명령어는 `web/` 디렉터리에서 실행합니다.

```bash
cd web

# 1. 의존성 설치
pnpm install

# 2. 환경 변수 설정 (.env.example 복사 후 값 입력 — 미입력 시 로컬 정적 시드 모드로 동작)
cp .env.example .env.local

# 3. 개발 서버 실행 (http://localhost:3000)
pnpm dev

# 4. 코드 품질 및 프로덕션 빌드 검증 (PR/배포 전 필수)
pnpm test     # 핵심 도메인(추천·교체·문항팩·작업실·일지) 단위 테스트 26종 실행
pnpm lint     # ESLint 코드 규칙 검사
pnpm build    # TypeScript 타입 검사 및 프로덕션 빌드 확인
```

---

## 5. 엔지니어링 워크플로우 (Design-First)

이 프로젝트는 기능 구현 전 설계와 의사결정 근거를 먼저 적립하는 현업 프로세스를 따릅니다. 자세한 원칙은 [AGENTS.md](./AGENTS.md) 및 [문서 허브(doc/README.md)](./doc/README.md)에서 확인할 수 있습니다.

1. **PRD & ADR 작성** (`doc/specs/`, `doc/adr/`): 왜 만드는지, 어떤 대안과 트레이드오프를 비교했는지 기록
2. **DB & API 계약 확정**: 테이블/RLS 변경안과 입출력·폴백 스키마 검수
3. **모듈 단위 구현 & 코드 리뷰**: 레이어별 분리 구현 및 데이터 흐름 검증
4. **자동화 테스트 & 트러블슈팅 기록** (`pnpm test`, `doc/troubleshooting/`)
