# 04. 신규 기능(Phase 1~3) 통합 개발 명세서 (Master Blueprint)

> **목적**: 앞서 [`03-code-and-function-walkthrough.md`](./03-code-and-function-walkthrough.md)에서 살펴본 현재 코드베이스 위에, **2027년 2월 새터 & 3~4월 MT 파일럿을 위해 추가할 3단계 핵심 기능들이 구체적으로 어떤 원리로 동작하고, 어느 파일/함수를 어떻게 수정·추가해 구현하는지** 정리한 전체 기술 청사진입니다.

---

## 전체 변경 지도: 기존 코드 어디에 무엇이 추가되는가?

```mermaid
flowchart TB
  subgraph Current["현재 구현된 흐름"]
    C1["/create (장소·인원·모드·시간)"] --> C2["recommend.ts (고정 규칙 추천)"]
    C2 --> C3["/create/result (순서·시간·문항 편집)"]
    C3 --> C4["/cuesheets/[id] (저장 및 상세)"]
    C4 --> C5["/play/[id] (웹 진행 콘솔)"]
  end

  subgraph Phase1["[Phase 1] 하이브리드 AI 추천 & 기획 고도화"]
    P1_UI["/create 확장: 화면(PPT) 유무 + 분위기 칩 + 자연어 상황 한 줄"]
    P1_API["신규 서버 API: POST /api/recommend<br/>(1차 Hard Filter -> 2차 경량 LLM JSON -> 3차 가중치 폴백)"]
    P1_Reroll["/create/result 확장: 특정 게임 잠금(Lock) & 다른 조합 리롤"]
  end

  subgraph Phase2["[Phase 2] 실무형 .pptx 추출 & 스태프 패키지"]
    P2_PPT["신규 모듈: src/lib/events/export-pptx.ts<br/>(PptxGenJS 슬라이드 + 발표자 노트 MC 대본 자동 생성)"]
    P2_Staff["준비물 합산 체크리스트 + @media print A4 인쇄 뷰 + 공유/복제 링크"]
  end

  subgraph Phase3["[Phase 3] 검색 유입(SEO) · 스타터 프리셋 · 계측"]
    P3_SEO["/games, /games/[id] 서버 렌더링(SSR/ISR) + sitemap.ts + 카톡 OG"]
    P3_Preset["홈(/) 새터·MT 원클릭 스타터 코스 3종"]
    P3_Metric["퍼널 이벤트 계측 + /play Wake Lock(화면꺼짐 방지) 패치"]
  end

  P1_UI --> P1_API --> P1_Reroll
  C3 -.->|"확장"| P2_PPT
  C4 -.->|"확장"| P2_PPT
  C4 -.->|"확장"| P2_Staff
  C5 -.->|"안전 패치"| P3_Metric
```

---

## Phase 1. 하이브리드 AI 추천 & 기획 고도화 — 동작 원리와 구현 설계

### 1.1 어떻게 동작하나요? (Before vs After)
- **Before (현재)**: 브라우저 안에서 `recommendGames()` 함수를 동기적으로 바로 호출합니다. `energy` 낮은 순으로만 고정 정렬되어 매번 똑같은 게임만 나오고, *"프로젝터 없음"*, *"앞 행사 때문에 피곤하고 어색함"* 같은 맥락을 전혀 반영하지 못합니다.
- **After (추가 후)**:
  1. 사용자가 `/create`에서 기본 조건 + **`프로젝터(큰 화면) 사용 가능 여부`** + **`분위기 키워드 칩`** + **`상황 한 줄 설명(선택)`**을 입력합니다.
  2. 프론트엔드가 서버의 **`POST /api/recommend`**를 호출합니다. (API 키 보안을 위해 LLM 호출은 반드시 브라우저가 아닌 Next.js 서버 Route Handler에서 수행합니다.)
  3. 서버가 **① 물리적 불가능 제거(Hard Filter)** → **② 경량 LLM(Gemini Flash 등) Structured JSON 편성**을 수행해 1.5~2초 내로 맞춤 큐시트와 게임별 맞춤 코멘트(`reason`, `hostTip`)를 돌려줍니다.
  4. 만약 LLM 응답이 3.5초를 넘기거나 오프라인/에러가 발생하면, 즉시 새로 보강된 **③ 가중치 점수 알고리즘(`scoreBasedRecommend`)**이 대신 결과를 만들어 내려주므로 사용자는 절대 에러로 멈추지 않습니다.

### 1.2 구체적으로 어떤 파일과 함수를 만들고 수정하나요?

| 구분 | 대상 파일 경로 | 구현할 핵심 내용 및 함수 |
|---|---|---|
| **DB / 타입** | `web/src/lib/games/game-types.ts`<br/>`web/src/lib/games/editorial.ts` | • 게임 운영 메타데이터에 **`requiresScreen?: boolean`**(화면/PPT 필수 여부, 예: 인물 사진 퀴즈는 `true`, 손병호 게임은 `false`) 추가.<br/>• 기존 관리자 가이드(`Editorial`)의 추천 상황(`fit` / `bestWhen` / `avoidWhen`)을 LLM 프롬프트용 텍스트 카드로 변환하는 헬퍼 함수 작성. |
| **폴백/필터 엔진** | `web/src/engine/recommend.ts` | • `RecommendationInput` 타입 확장: `hasScreen?: boolean`, `moodTags?: string[]`, `situationNote?: string`, `lockedGameIds?: string[]`, `excludedGameIds?: string[]`.<br/>• **`filterEligibleGames(games, input)`**: 인원·장소·모드·화면 유무로 물리적으로 불가능한 게임을 1차 제거하는 순수 함수 분리.<br/>• **`scoreAndRecommendGames(eligibleGames, input)`**: 기존 고정 정렬 대신 가산점(분위기 일치 `+20`, 적정 인원 중앙 `+10`, 잠금 게임 `+1000`)과 감점(직전 노출 게임 `-35`) + 동점 랜덤 타이브레이커를 적용한 가중치 추천 함수 구현. |
| **백엔드 API** | `web/src/app/api/recommend/route.ts` *(신규)* | • `export async function POST(request: Request)` 구현.<br/>• 요청 JSON 검증(인원·시간 범위 체크 → 이상하면 `400` 반환).<br/>• `filterEligibleGames()`로 추린 후보 15~25개의 요약본만 프롬프트로 조립.<br/>• `AbortSignal.timeout(3500)`을 걸어 LLM API를 **JSON Schema 강제 모드**로 호출.<br/>• LLM이 반환한 `gameId`가 실제 후보 안에 있는지 검증 후 반환, 실패/타임아웃 시 즉시 `scoreAndRecommendGames()` 폴백 결과(`source: "fallback"`) 반환. |
| **프론트 UI** | `web/src/app/create/page.tsx`<br/>`web/src/app/create/result/editable-cue.tsx` | • `/create` 3단계에 프로젝터 유무 토글, 분위기 칩, 한 줄 메모 입력란 추가 및 `/api/recommend` 비동기 호출 로딩 UI 연결.<br/>• `EditableCue`의 각 게임 카드에 **`🔒 고정(Lock)`** 토글 버튼과 상단 **`🔄 고정한 게임 빼고 다시 추천받기`** 버튼 추가. |

---

## Phase 2. 실무형 `.pptx` 자동 추출 & 스태프 세팅 패키지 — 동작 원리와 구현 설계

### 2.1 어떻게 동작하나요?
학생회 기획단이 큐시트를 확정한 뒤 **`[📊 PPT 파일(.pptx) 내려받기]`**를 누르면, 별도 서버 업로드 없이 브라우저 메모리에서 `pptxgenjs` 라이브러리가 파워포인트 XML 규격의 슬라이드들을 조립해 즉시 `2027_새터_레크리에이션.pptx` 파일로 다운로드해 줍니다.

### 2.2 자동 생성될 PPT 슬라이드 구조 설계

```text
[슬라이드 1] 전체 레크리에이션 타임테이블 표지 (행사명, 총 시간, 게임 순서 요약)
   ↓ (큐시트의 각 게임마다 반복)
[슬라이드 2] 게임 타이틀 & 진행 규칙 3줄 안내 (발표자 노트: MC 오프닝 대본 + 진행 팁 자동 삽입!)
   ↓
[슬라이드 3] (만약 kind === "host-only", 즉 '몸으로 말해요'처럼 맞히는 사람이 보면 안 되는 게임일 경우)
             ⚠️ "주의! 맞히는 참가자는 지금 스크린을 등지고 서주세요!" 안전 경고 슬라이드 자동 삽입
   ↓ (선택된 문항 N개 반복)
[슬라이드 4~] 문제 카드 슬라이드 (큰 글씨 중앙 배치 + 연결된 이미지 포함)
              → 옵션에 따라 [다음 슬라이드에 정답 표시] 또는 [발표자 노트에 정답 기재]
```

### 2.3 구체적으로 어떤 파일과 함수를 만들고 수정하나요?

| 구분 | 대상 파일 경로 | 구현할 핵심 내용 및 함수 |
|---|---|---|
| **PPT 생성 모듈** | `web/src/lib/events/export-pptx.ts` *(신규)* | • `pptxgenjs` 패키지 활용(클라이언트에서 버튼 클릭 시에만 `await import("pptxgenjs")` 동적 로딩하여 초기 웹사이트 로딩 속도 저하 0% 유지!).<br/>• **`buildCueSheetPptx(cue: SavedCueSheet, options: PptxExportOptions)`**:<br/>  - `theme`: `"clean-light"`(자체 학과 PPT에 복붙하기 좋은 깔끔한 흰 배경) \| `"stage-dark"`(바로 강당에 띄우기 좋은 고대비 다크 배경).<br/>  - `answerPlacement`: `"next-slide"`(문제 다음 장에 정답 슬라이드 생성) \| `"notes-only"`(슬라이드엔 문제만, 정답은 발표자 노트에).<br/>  - 각 슬라이드의 `slide.addNotes(...)` API를 호출해 `game.hostScript`와 배정 시간, 정답을 발표자 노트에 기록. |
| **준비물 & 인쇄** | `web/src/lib/events/preparations.ts` *(신규)*<br/>`web/src/app/cuesheets/[id]/event-detail.tsx` | • **`aggregatePreparations(games)`**: 큐시트 내 모든 게임의 `profile.preparations` 배열을 순회하며 중복 준비물을 합치고 어느 게임에 필요한지 매핑(예: `스케치북·매직 — 몸으로 말해요, 이심전심`).<br/>• CSS `@media print` 스타일시트를 추가해 **`[🖨️ 스태프용 A4 큐시트 인쇄]`** 클릭 시 상단 메뉴·버튼은 숨기고 흑백 A4 1~2장 분량의 깔끔한 타임테이블+준비물+규칙 요약표로 인쇄/PDF 저장. |
| **공유/복제 링크** | `web/supabase/migrations/..._plan_share.sql`<br/>`web/src/app/share/[token]/page.tsx` *(신규)* | • `event_plans` 테이블에 선택적 `share_token`(UUID) 컬럼 및 읽기 전용 조회 RPC(`get_shared_event_plan`) 추가 (원본 소유자 정보·개인 메모는 제외하고 타임테이블과 선택 문항 구성만 반환).<br/>• 스태프는 링크만으로 비로그인 열람 가능, 후임 기획자는 **`[내 행사로 복제해서 수정하기]`** 클릭 한 번으로 내 보관함에 사본 저장. |

---

## Phase 3. 검색 노출(SEO) · 새터 스타터 프리셋 · 파일럿 계측 — 동작 원리와 구현 설계

### 3.1 왜 지금 `/games/[id]`가 검색엔진에 안 잡히고, 어떻게 고치나요?
- **현재 원인**: `web/src/app/games/[id]/page.tsx`가 6줄짜리 파일이며 내부의 `<GameDetailContent />`가 `"use client"`입니다. 즉 서버는 텅 빈 HTML만 내려보내고, 브라우저가 켜진 뒤에야 `useEffect`로 Supabase에서 게임 설명을 가져옵니다. 검색 로봇은 빈 페이지로 인식하고, 카카오톡에 링크를 보내도 전부 똑같은 기본 제목만 뜹니다.
- **해결 원리 (Next.js Server Component + Client Island 패턴)**:
  1. `games/[id]/page.tsx` 서버 컴포넌트에서 먼저 **공개(`published`) 상태인 공식 게임 1건**을 서버용 Supabase 클라이언트(`src/lib/supabase/server.ts`, 실패 시 정적 시드 폴백)로 직접 조회합니다.
  2. Next.js 표준 함수인 **`export async function generateMetadata({ params })`**를 추가해 게임마다 고유한 `<title>`(예: `카테고리 초성 퀴즈 진행 방법 · 추천 문제 | 레크플러스`)과 오픈그래프(OG) 설명을 HTML `<head>`에 심어줍니다.
  3. 서버에서 이미 조회한 `initialGame` 데이터를 `<GameDetailContent initialGame={game} />`의 `props`로 넘겨주면, **검색엔진도 첫 HTML에서 게임 규칙과 대표 문항 5개를 100% 읽고, 사용자 브라우저에서도 로딩 깜빡임("게임을 불러오는 중…") 없이 0초 만에 화면이 뜹니다!**

### 3.2 구체적으로 어떤 파일과 함수를 만들고 수정하나요?

| 구분 | 대상 파일 경로 | 구현할 핵심 내용 및 함수 |
|---|---|---|
| **서버 렌더링 & SEO** | `web/src/app/games/[id]/page.tsx`<br/>`web/src/app/games/page.tsx`<br/>`web/src/app/sitemap.ts` *(신규)*<br/>`web/src/app/robots.ts` *(신규)* | • 서버 단 공식 게임 로더(`loadPublishedGameOnServer(id)`) 추가.<br/>• `generateMetadata`로 게임별 동적 메타태그·카톡 공유 프리뷰 생성.<br/>• `sitemap.ts`에서 공개된 공식 게임 URL 목록을 자동 생성해 구글 서치 콘솔·네이버 서치어드바이저 색인 지원. |
| **새터·MT 스타터 팩** | `web/src/data/starter-templates.ts` *(신규)*<br/>`web/src/app/page.tsx` | • 홈 랜딩 페이지 상단에 베타테스터가 클릭 한 번으로 즉시 완성본 큐시트와 PPT 추출을 체험할 수 있는 대표 프리셋 3종(`새터 강당 60분 정석`, `학과 MT 숙소 90분`, `버스 이동 40분`) 배치. |
| **파일럿 계측 & 콘솔 패치** | `web/src/lib/analytics/track.ts` *(신규)*<br/>`web/src/app/play/[id]/play-content.tsx` | • 핵심 퍼널 이벤트(`recommend_requested`, `cue_rerolled`, `pptx_exported`, `plan_shared`, `play_started`) 기록 유틸리티 및 PPT 다운로드 직후 1줄 피드백 수집 모달.<br/>• `/play/[id]` 타이머를 `목표 종료 시각(targetEndTime - Date.now())` 방식으로 보정하고 `navigator.wakeLock.request("screen")` 및 `← 이전 카드` 버튼을 추가해 모바일 진행 안정성 확보. |

---

## 요약: 앞으로 개발을 진행할 때의 학습 포인트

위 3단계를 순서대로 하나씩 구현해 나가면서 자연스럽게 아래의 **현업 풀스택 핵심 기술**을 모두 직접 다루고 이해하게 됩니다:

1. **Phase 1에서 배우는 것**: 순수 도메인 함수 분리(단위 테스트), Next.js 백엔드 API(`Route Handler`), 외부 AI API 연동 시 보안(환경변수 은닉)·스키마 검증(Structured Output)·타임아웃 폴백 설계.
2. **Phase 2에서 배우는 것**: 대용량 외부 라이브러리의 동적 임포트(`Dynamic Import` 번들 최적화), 클라이언트 바이너리 파일(`.pptx`) 생성, 브라우저 인쇄 미디어쿼리(`@media print`), 토큰 기반 읽기 전용 공유 보안(Supabase RPC).
3. **Phase 3에서 배우는 것**: CSR(클라이언트 렌더링)과 SSR/ISR(서버 렌더링)의 실제 차이와 초기 로딩 최적화, 기술적 SEO(`Metadata`, `OpenGraph`, `Sitemap`), 제품 퍼널 데이터 계측(Product Analytics).
