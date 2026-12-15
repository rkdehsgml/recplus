"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { validateEditorial, type Editorial } from "@/lib/editorial";
import type { ManagedGame } from "../content/data";
import { saveGuide } from "./actions";
import s from "./page.module.css";

type Props = {
  game: ManagedGame;
  games: ManagedGame[];
  initial: Editorial;
  revision: number;
  unavailable: boolean;
};
export default function GuideEditor({ game, games, initial, revision, unavailable }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [version, setVersion] = useState(revision);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const key = encodeURIComponent(game.id);
  function change(part: Partial<Editorial>) {
    setDirty(true);
    setNotice("");
    setDraft({ ...draft, ...part });
  }
  function list<K extends "tips" | "trends" | "shows" | "collections">(
    key: K,
    index: number,
    value?: Editorial[K][number],
  ) {
    const rows = [...draft[key]];
    if (value === undefined) rows.splice(index, 1);
    else rows[index] = value;
    change({ [key]: rows });
  }
  async function save() {
    setBusy(true);
    try {
      const body = validateEditorial(draft);
      const result = await saveGuide(game.id, version, body);
      if (result.revision) {
        setVersion(result.revision);
        setDraft(body);
        setDirty(false);
        setNotice("저장했어요. 게임 상세에서 확인할 수 있어요.");
        router.refresh();
      } else setNotice(result.error ?? "저장하지 못했어요.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "저장에 실패했어요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className={s.page}>
      <Link href="/admin">‹ 관리자</Link>
      <h1>게임 가이드</h1>
      <select
        aria-label="게임 선택"
        value={game.id}
        disabled={busy}
        onChange={(e) => {
          if (!dirty || window.confirm("저장하지 않은 변경사항을 버리고 이동할까요?"))
            router.push("/admin/guides?game=" + encodeURIComponent(e.target.value));
        }}
      >
        {games.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
      <nav>
        <Link href={`/admin/games/${key}/edit`}>기본 정보</Link>
        <b>가이드와 기록</b>
        <Link href={`/admin/content?game=${key}`}>문항 관리</Link>
        <Link href={`/games/${key}`} target="_blank">
          게임 보기 ↗
        </Link>
      </nav>
      {unavailable && (
        <p role="alert">
          가이드 저장소를 불러오지 못했어요. 데이터베이스 마이그레이션과 접근 권한을 확인해 주세요. 현재는
          미리보기만 가능합니다.
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={busy}>
          <section>
            <h2>추천 상황과 진행 팁</h2>
            <label>
              게임 소개 뒤에 표시할 한 문장
              <input maxLength={250} value={draft.fit} onChange={(e) => change({ fit: e.target.value })} />
            </label>
            {draft.tips.map((tip, i) => (
              <article key={i}>
                <label>
                  진행 팁 {i + 1}
                  <textarea
                    required
                    maxLength={500}
                    value={tip}
                    onChange={(e) => list("tips", i, e.target.value)}
                  />
                </label>
                <button type="button" onClick={() => list("tips", i)}>
                  팁 삭제
                </button>
              </article>
            ))}
            <button type="button" onClick={() => list("tips", draft.tips.length, "")}>
              ＋ 진행 팁
            </button>
          </section>
          <section>
            <h2>유행 시기</h2>
            <p>표시 문구만 입력해도 됩니다. 검색에 사용할 연도는 선택 사항입니다.</p>
            {draft.trends.map((t, i) => (
              <article key={i}>
                <label>
                  표시 문구
                  <input
                    required
                    maxLength={50}
                    placeholder="예. 2020년대 초"
                    value={t.period}
                    onChange={(e) => list("trends", i, { ...t, period: e.target.value })}
                  />
                </label>
                <div>
                  {(["start", "end"] as const).map((k) => (
                    <label key={k}>
                      {k === "start" ? "시작 연도" : "종료 연도"}
                      <input
                        inputMode="numeric"
                        maxLength={4}
                        value={t[k]}
                        onChange={(e) => list("trends", i, { ...t, [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <label>
                  설명
                  <textarea
                    maxLength={500}
                    value={t.note}
                    onChange={(e) => list("trends", i, { ...t, note: e.target.value })}
                  />
                </label>
                <button type="button" onClick={() => list("trends", i)}>
                  유행 시기 삭제
                </button>
              </article>
            ))}
            <button
              type="button"
              onClick={() => list("trends", draft.trends.length, { period: "", start: "", end: "", note: "" })}
            >
              ＋ 유행 시기
            </button>
          </section>
          <section>
            <h2>방송 기록</h2>
            <p>프로그램명을 입력하세요. 연도와 회차는 나중에 추가해도 됩니다.</p>
            {draft.shows.map((show, i) => (
              <article key={i}>
                <label>
                  프로그램명
                  <input
                    required
                    maxLength={80}
                    value={show.program}
                    onChange={(e) => list("shows", i, { ...show, program: e.target.value })}
                  />
                </label>
                <div>
                  {(["year", "season", "episode"] as const).map((k) => (
                    <label key={k}>
                      {{ year: "방송 연도", season: "시즌", episode: "회차" }[k]}
                      <input
                        inputMode="numeric"
                        maxLength={4}
                        value={show[k]}
                        onChange={(e) => list("shows", i, { ...show, [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <label>
                  방송 당시 이름이나 규칙
                  <textarea
                    maxLength={500}
                    value={show.note}
                    onChange={(e) => list("shows", i, { ...show, note: e.target.value })}
                  />
                </label>
                <button type="button" onClick={() => list("shows", i)}>
                  방송 기록 삭제
                </button>
              </article>
            ))}
            <button
              type="button"
              onClick={() =>
                list("shows", draft.shows.length, { program: "", year: "", season: "", episode: "", note: "" })
              }
            >
              ＋ 방송 기록
            </button>
          </section>
          <section>
            <h2>추천 컬렉션</h2>
            <p>같은 이름을 입력한 게임은 라이브러리에서 함께 볼 수 있어요.</p>
            {draft.collections.map((title, i) => (
              <article key={i}>
                <label>
                  컬렉션 이름
                  <input
                    required
                    maxLength={40}
                    value={title}
                    onChange={(e) => list("collections", i, e.target.value)}
                  />
                </label>
                <button type="button" onClick={() => list("collections", i)}>
                  컬렉션에서 제외
                </button>
              </article>
            ))}
            <button type="button" onClick={() => list("collections", draft.collections.length, "")}>
              ＋ 컬렉션
            </button>
          </section>
        </fieldset>
        <footer>
          <span role="status">{notice || (dirty ? "저장 전 변경사항이 있어요." : game.name)}</span>
          <button disabled={unavailable || busy || !dirty}>{busy ? "저장 중…" : "변경사항 저장"}</button>
        </footer>
      </form>
    </main>
  );
}
