# [Spec-002] 실무형 편집 가능 `.pptx` 자동 추출기 & 스태프 세팅 패키지

- **작성일**: 2026-12-26
- **상태**: `Draft (검수 대기)`
- **관련 로드맵 단계**: Phase 2 (2027 새터·OT 대강당 실무 워크플로우 통합)
- **관련 ADR**: [`ADR-002`](../adr/002-editable-pptx-export-for-university-workflows.md)

---

## 1. 제품 요구사항 정의 (PRD)

### 1.1 배경 및 해결하려는 문제 (User Problem)
- 대학 새내기 배움터(새터)·OT·워크숍 기획단은 학과 소개와 공지사항이 담긴 **자체 메인 PPT**를 반드시 만든다.
- 기존에는 게임을 정한 뒤에도 **문제 30~50개와 정답을 파워포인트 텍스트 박스에 한 장씩 복사·붙여넣기하고 진행 멘트를 따로 수첩에 적는 데 2시간 이상**을 소모했다.
- 또한 행사 당일 보조 스태프(음향/노트북 담당, 소품·점수 담당)에게 진행 순서와 준비물을 전달하기 위해 카카오톡으로 타임테이블을 다시 타이핑해야 했다.

### 1.2 제공할 핵심 가치
1. **1초 만에 뽑히는 편집 가능 `.pptx` 슬라이드 덱**: 내가 확정한 큐시트와 선별한 문항들이 표준 파워포인트(`.pptx`) 파일로 즉시 다운로드된다. 이미지가 아닌 **살아있는 텍스트 박스와 도형**으로 생성되어 학과 템플릿에 그대로 슬라이드 복사·붙여넣기 및 폰트·배경 수정이 가능하다.
2. **발표자 노트(Speaker Notes) 자동 세팅**: 파워포인트 '발표자 도구' 화면에 게임별 MC 첫 멘트(`hostScript`), 진행 팁, 권장 시간, 정답이 자동으로 기입되어 대본 수첩이 따로 필요 없다.
3. **원클릭 보조 스태프 패키지**: 게임별 준비물을 자동 합산한 체크리스트, 정답 스포일러가 제거된 **스태프용 A4 1장 인쇄 뷰**, 그리고 비로그인 스태프 열람 및 후임자 인수인계용 **공유·복제 링크**를 한 화면에서 제공한다.

### 1.3 범위 정의 (Scope)
- **In-Scope**:
  - 클라이언트 사이드 `.pptx` 생성 엔진(`pptxgenjs` 동적 임포트) 및 옵션 모달(테마 2종, 정답 배치 방식 2종).
  - `host-only`(몸으로 말해요 등 MC/출제자 전용 제시어) 게임의 **관객 스포일러 방지 경고 슬라이드** 자동 삽입.
  - 문항에 연결된 이미지 미디어(`stage === "question" | "answer"`)의 슬라이드 내 임베딩(실패/오프라인 시 텍스트 안내 폴백).
  - 큐시트 준비물 자동 합산 체크리스트(`aggregatePreparations`) 및 `@media print` 기반 A4 인쇄 레이아웃.
  - `event_plans` 토큰 기반 읽기 전용 공유 링크(`/share/[token]`) 및 내 보관함으로 복제하기 기능.
- **Out-of-Scope**:
  - 파워포인트 슬라이드 내부에 MP3 오디오 바이너리 직접 임베딩 (브라우저 호환성 및 용량 폭증 이슈가 크므로, 오디오 문항은 슬라이드와 발표자 노트에 재생 구간 안내를 표기하고 웹 콘솔 재생과 병행).

### 1.4 성공 지표 및 인수 기준 (Acceptance Criteria)
- [ ] 4개 게임(총 60문항) 기준 `.pptx` 생성 버튼 클릭 후 **3초 이내**에 파일 다운로드가 완료되고, MS PowerPoint · 미리캔버스 · Google Slides · 한쇼에서 깨짐 없이 열리고 텍스트 수정이 가능해야 한다.
- [ ] 초기 홈(`/`)이나 진행 화면(`/play`) 접속 시 `pptxgenjs` 번들이 다운로드되지 않아야 한다(버튼 클릭 시에만 Lazy Load).
- [ ] 공유 링크(`/share/[token]`)를 시크릿 창(비로그인)에서 열었을 때 작성자의 개인 메모·후기나 `owner_id` 노출 없이 큐시트 타임테이블만 안전하게 조회되어야 한다.

---

## 2. `.pptx` 슬라이드 생성 엔진 상세 명세 (`web/src/lib/events/export-pptx.ts`)

### 2.1 추출 옵션 및 입력 인터페이스

```typescript
export type PptxThemeId = "clean-light" | "stage-dark";
export type PptxAnswerMode = "next-slide" | "notes-only";

export type PptxExportOptions = {
  /**
   * clean-light: 흰 배경(#FFFFFF) + 진회색 텍스트(#1D1D1F) -> 자체 학과 PPT 템플릿에 복붙·합치기 최적
   * stage-dark : 암색 배경(#111114) + 고대비 텍스트(#F5F5F7) -> 어두운 강당 프로젝터에 바로 띄우기 최적
   */
  theme: PptxThemeId;
  /**
   * next-slide: [문제 슬라이드] 바로 다음 장에 [정답 공개 슬라이드]를 별도 생성 (초성·인물·스피드 퀴즈 기본값)
   * notes-only: 슬라이드에는 문제만 띄우고 정답은 파워포인트 '발표자 노트'에만 기록 (슬라이드 장수 절약)
   */
  answerMode: PptxAnswerMode;
  /** 문항이 너무 많은 게임의 경우 게임당 최대 추출 문항 수 제한 (기본 30, 범위 5~100) */
  maxItemsPerGame?: number;
};
```

### 2.2 슬라이드 규격 및 테마 컬러 토큰 (`16:9 WIDE` — `13.33" × 7.5"`)

| 요소 | `clean-light` (복붙·커스텀용) | `stage-dark` (즉시 투사용) | 폰트 / 정렬 기준 |
|---|---|---|---|
| 배경색 (`bg`) | `FFFFFF` | `111114` | 마스터 슬라이드 단색 배경 |
| 보조 카드면 (`surface`) | `F5F5F7` | `1E1E24` | 타임테이블 표·규칙 박스 배경 |
| 주 텍스트 (`fg`) | `1D1D1F` | `F5F5F7` | `Malgun Gothic` / `Pretendard` (시스템 호환 폰트 스택) |
| 보조 라벨 (`muted`) | `6E6E73` | `A1A1AA` | 상단 게임명·문항 번호(`03 / 20`) |
| 포인트 (`accent`) | `0071E3` | `5AC8FA` | 배정 시간 배지·강조 번호 |
| 정답 강조 (`answer`) | `0071E3` | `FFD378` | 정답 공개 텍스트 |
| 경고 강조 (`warning`) | `D93025` | `FF6961` | `host-only` 스포일러 주의 슬라이드 |

### 2.3 슬라이드 시퀀스 생성 규칙 (5종 슬라이드 템플릿)

순수 변환 함수 **`buildSlideDeckModel(cue: SavedCueSheet, options: PptxExportOptions): SlideSpec[]`**가 먼저 테스트 가능한 JSON 형태의 슬라이드 설계도 배열을 만들고, 그다음 렌더러가 `pptxgenjs` 객체를 조립한다(이렇게 분리하면 `pptxgenjs` 없이도 슬라이드 순서와 노트 내용을 100% 단위 테스트할 수 있다!).

1. **[Type A] 행사 레크리에이션 타임테이블 표지 (1장)**
   - 본문: 행사명(`cue.name`), 총 진행 시간 및 인원 요약, 순서별 `[순번 | 게임명 | 진행방식(팀/개인) | 배정시간]` 표.
   - 발표자 노트: 전체 진행 요약 및 사전 준비물 합산 목록 자동 기입.

2. **[Type B] 게임 시작 타이틀 & 3단계 규칙 안내 (게임당 1장)**
   - 본문: 상단 배지(`GAME 01 · 팀전 · 15분`), 중앙 큰 제목(`game.name`), 하단 번호 매기기 목록(`game.ruleSteps` 1~4줄).
   - **발표자 노트 자동 포맷**:
     ```text
     [MC 오프닝 멘트]
     "{game.hostScript}"

     [운영 가이드]
     - 배정 시간: {allocatedDuration}분 (권장 {duration}분)
     - 추천 이유/팁: {reason}
     - 준비물: {preparations}
     ```

3. **[Type C] 스포일러 방지 안전 경고 장표 (*조건부 자동 삽입*)**
   - **삽입 조건**: 해당 게임의 출제 문항 중 `item.kind === "host-only"`(예: 몸으로 말해요, 스피드 설명 퀴즈 등 맞히는 참가자가 화면을 보면 안 되는 제시어)가 포함된 경우, 첫 문항 직전에 **자동으로 1장 삽입**.
   - 본문: `⚠️ 잠시만요! 맞히는 참가자는 지금 스크린을 등지고 서주세요!` + `다음 슬라이드부터 화면에 제시어가 크게 공개됩니다.`
   - 발표자 노트: `"맞히는 대표 참가자가 화면을 등졌는지 확인한 뒤 다음 슬라이드로 넘기세요."`

4. **[Type D] 문항(문제/질문/제시어) 슬라이드 (선택된 문항 수만큼 반복)**
   - 상단 헤더: 좌측 `{game.name}`, 우측 진행 번호 `{index + 1} / {items.length}`.
   - 중앙 본문: 글자 길이에 따른 **동적 폰트 크기 자동 조절** (20자 이하 `52pt`, 21~50자 `40pt`, 51자 이상 `30pt`, 중앙 정렬, 줄바꿈 보존).
   - 힌트/이미지 처리: 문항에 `question` 단계 이미지가 있으면 상단 중앙(`높이 3.6"`)에 비율 유지 배치하고 텍스트를 하단으로 내림. 텍스트 힌트(`item.hint`)는 발표자 노트에 `[힌트: ...]`로 기본 기입해 MC가 타이밍을 봐서 구두로 줄 수 있게 함.
   - 발표자 노트: `정답: {item.answer || "정답 없음(토크/제시어)"}` + `힌트: {item.hint || "없음"}`.

5. **[Type E] 정답 공개 슬라이드 (*조건부: `item.kind === "quiz"`이고 `item.answer`가 있으며 `options.answerMode === "next-slide"`일 때*)**
   - 상단: 작게 원래 문제(`item.prompt`, `20pt`, 보조색) 재표시.
   - 중앙: `정답` 라벨 + **`{item.answer}`** (`56pt` 굵게, 포인트 컬러). (`answer` 단계 원본 이미지가 있으면 함께 배치).

### 2.4 파일명 새니타이징 및 성능/에러 방어
- **안전한 파일명 변환 (`toSafePptxFilename`)**: 윈도우/맥 금지 특수문자(`\ / : * ? " < > |`)를 언더스코어(`_`)로 치환하고 공백을 정리해 `{행사명}_레크플러스.pptx`로 저장.
- **동적 로딩**: `const PptxGenJS = (await import("pptxgenjs")).default;`로 코드 스플리팅 적용.
- **이미지 페치 타임아웃**: 미디어 Signed URL 이미지를 불러올 때 개별 3초 타임아웃을 두어, 인터넷이 느려 이미지 1장 로드에 실패하더라도 PPT 전체 생성이 멈추지 않고 텍스트 슬라이드로 완주하도록 방어.

---

## 3. 준비물 체크리스트 & 스태프 A4 인쇄 뷰 명세

### 3.1 준비물 자동 합산 함수 (`web/src/lib/events/preparations.ts`)

```typescript
export type AggregatedPreparation = {
  key: string;         // 공백·대소문자 정규화된 비교 키
  label: string;       // 화면 표시용 준비물 이름 (예: "스케치북·매직")
  gameNames: string[]; // 이 준비물을 사용하는 게임 목록 (예: ["몸으로 말해요", "이심전심"])
};

export function aggregatePreparations(games: SavedCueSheetGame[]): AggregatedPreparation[]
```
- `"없음"`, `"준비물 없음"`, 빈 문자열(`""`)은 자동으로 필터링해 제외한다.
- 큐시트 상세(`/cuesheets/[id]`)에서 체크박스를 누르면 `localStorage`(`recplus.prep-checks.v1.{planId}`)에 체크 여부를 기억해 행사 전날 장보기 체크리스트로 바로 쓸 수 있게 한다.

### 3.2 스태프용 A4 인쇄 레이아웃 (`@media print`)
- 별도의 무거운 PDF 생성 라이브러리를 추가하지 않고 브라우저 네이티브 인쇄/PDF 저장 엔진을 활용한다.
- 인쇄 시(`@media print`):
  - 전역 상단 헤더(`SiteHeader`), 하단 푸터(`SiteFooter`), 임시행사 바(`EventBasket`), 탭 버튼, 편집 버튼은 전부 `display: none !important;` 처리.
  - A4 세로 규격 흑백 고대비 표 형태로 **`[행사 개요 & 준비물 체크박스] → [시간표 순서 | 게임명 | 팀/개인 | 배정 시간 | 3줄 진행 규칙]`**만 깔끔하게 출력하며, 각 게임 블록에 `break-inside: avoid`를 걸어 페이지 경계에서 글자가 반으로 잘리지 않게 한다.
  - **보안 디테일**: 보조 스태프나 출연진이 종이를 힐끗 봐도 게임이 망가지지 않도록 **퀴즈 정답 텍스트는 인쇄본에 출력하지 않는다**.

---

## 4. 스태프 열람 & 후임자 인수인계용 공유 링크 설계 (`/share/[token]`)

### 4.1 DB 스키마 및 보안 RPC 설계 (`web/supabase/migrations/YYYYMMDDHHMMSS_event_plan_sharing.sql`)

> **왜 `event_plans` RLS를 전체 공개로 풀지 않나요?**
> `event_plans` 테이블 자체를 비로그인 `anon`에게 열어버리면 UUID 추측이나 목록 조회 설정 실수 시 타인의 비공개 행사 목록·소유자 ID가 노출될 수 있다. 따라서 테이블 RLS는 그대로 잠가두고, **공유 토큰(`share_token`)이 정확히 일치하는 단 1건의 비민감 필드만 정제해서 반환하는 Security Definer RPC**로 격리한다.

| 테이블 / 함수 | 스키마 정의 및 동작 | 권한 통제 |
|---|---|---|
| `public.event_plans` 컬럼 추가 | `share_token uuid unique default null`, `shared_at timestamptz default null` | 소유자만 토큰 발급/해제 가능 |
| `public.rotate_event_plan_share_token(p_plan_id uuid, p_enable boolean)` | 로그인한 소유자(`owner_id = auth.uid()`)인지 검증 후, `p_enable = true`면 새 UUID 발급(이미 있으면 유지 또는 재발급), `false`면 `null`로 초기화해 기존 공유 링크 즉시 무효화 | `authenticated` 전용 |
| `public.get_shared_event_plan(p_token uuid)` | `share_token = p_token and archived_at is null`인 플랜과 `event_plan_games`를 조회해 **`owner_id`와 개인 일지(`event_journal_entries`)를 완전히 제외한 공개용 JSON DTO**만 반환 | `anon`, `authenticated` 실행 허용 |

### 4.2 공유 화면(`/share/[token]`) 사용자 흐름
1. **보조 스태프(비로그인)**: 카톡 단톡방에서 링크 클릭 → 로그인 없이 오늘 행사 타임테이블, 준비물 목록, 게임별 규칙 열람 및 A4 인쇄 가능.
2. **후임 기획부장 / 타 학과 진행자**: 상단 **`[📋 내 행사 보관함으로 복제해서 수정하기]`** 버튼 클릭 → `copyPlan()`을 통해 내 로컬 보관함(또는 로그인 계정)에 독립된 새 행사 플랜 사본으로 즉시 복사된 후 `/cuesheets/[newId]?tab=edit` 편집 화면으로 진입! (원본 행사는 절대 수정되지 않음).

---

## 5. 검증 테스트 케이스 및 직접 구현 챌린지 (Growth Mission)

### 5.1 필수 단위 테스트 시나리오 (`web/scripts/test-pptx-and-prep.mjs`)
1. `buildSlideDeckModel()`에 일반 퀴즈 게임(`quiz`)과 MC 전용 제시어 게임(`host-only`)이 섞인 큐시트를 넣었을 때:
   - `host-only` 게임 앞에만 스포일러 방지 경고 슬라이드(`Type C`)가 정확히 삽입되는지 검증.
   - `answerMode: "next-slide"`일 때는 정답 슬라이드(`Type E`)가 생성되고, `"notes-only"`일 때는 정답 슬라이드 없이 발표자 노트에 정답이 들어가는지 검증.
2. `aggregatePreparations()`가 `"스케치북"`, `" 스케치북 "`처럼 공백이 다른 중복 준비물을 하나로 합치고 `"없음"`을 제외하는지 검증.
3. `toSafePptxFilename('2027 컴공 새터: 1부/2부?')` 호출 시 금지 문자가 제거된 안전한 `.pptx` 파일명이 반환되는지 검증.

### 5.2 내가 직접 코딩해 볼 핵심 학습 구간 (DIY Coding Challenge)
- **Mission 1 (`aggregatePreparations` 함수)**: `Map` 자료구조와 문자열 `.trim()`을 활용해 여러 게임의 준비물 배열을 중복 없이 합산하고 출처 게임 이름들을 묶어주는 순수 함수(약 25줄) 직접 구현하기.
- **Mission 2 (`buildSlideDeckModel` 슬라이드 조립 루프)**: 큐시트 데이터를 받아 표지 → 규칙 → (조건부 경고) → 문항/정답 슬라이드 설계도 배열로 펼쳐주는 핵심 변환 로직 직접 작성해 보기.
