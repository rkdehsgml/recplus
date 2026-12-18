"use client";

/**
 * [게임 문항 미디어(이미지 · 오디오 클립) 로더 및 플레이어]
 * - Supabase Storage(`MEDIA_STORAGE_CONFIG.bucketName`)에서 비공개 미디어 파일을 내려받아
 *   브라우저 Object URL로 변환한 뒤 진행 화면과 관객 화면에 표시/재생합니다.
 */
import { useEffect, useRef, useState } from "react";
import { MEDIA_STORAGE_CONFIG } from "@/lib/assets";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export type Stage = "question" | "hint" | "answer";
export type Media = {
  kind: "image" | "audio";
  stage: Stage;
  object_path: string;
  start_ms: number;
  clip_ms: number | null;
};

export function useItemMedia(itemId?: string) {
  const [result, setResult] = useState<{ id: string; rows: Media[]; failed: boolean }>();
  useEffect(() => {
    if (!itemId || !isSupabaseConfigured()) return;
    let active = true;
    async function load(id: string) {
      const { data, error } = await createSupabaseBrowserClient().rpc("play_item_media", { p_item: id });
      if (active) setResult({ id, rows: data ?? [], failed: Boolean(error) });
    }
    const refresh = () => void load(itemId);
    refresh();
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      window.removeEventListener("online", refresh);
    };
  }, [itemId]);
  return result && result.id === itemId ? result : undefined;
}

function Clip({ url, start, length }: { url: string; start: number; length: number | null }) {
  const element = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const end = length == null ? Infinity : (start + length) / 1000;

  useEffect(() => {
    const audio = element.current!;
    let frame = 0;
    function check() {
      if (audio.currentTime >= end) audio.pause();
      else if (!audio.paused) frame = requestAnimationFrame(check);
    }
    audio.onplaying = () => {
      cancelAnimationFrame(frame);
      setPlaying(true);
      check();
    };
    audio.onpause = () => setPlaying(false);
    const pauseWhenHidden = () => {
      if (document.hidden && length !== null) audio.pause();
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      audio.onplaying = audio.onpause = null;
      audio.pause();
    };
  }, [url, start, end, length]);

  async function toggle() {
    const audio = element.current!;
    if (!audio.paused) return audio.pause();
    setFailed(false);
    try {
      audio.currentTime = start / 1000;
      await audio.play();
    } catch {
      setFailed(true);
    }
  }
  return <div>
    <audio src={url} ref={element} preload="auto" onTimeUpdate={e => {
      if (e.currentTarget.currentTime >= end) e.currentTarget.pause();
    }} />
    <button type="button" onClick={toggle}>{playing ? "음악 정지" : "음악 재생"}{length ? ` · ${length / 1000}초` : ""}</button>
    {failed && <p role="alert">음악을 재생할 수 없어요.</p>}
  </div>;
}

export function MediaFile({ media, projection = false }: { media: Media; projection?: boolean }) {
  const [loaded, setLoaded] = useState<{ path: string; url: string }>();
  const [attempt, setAttempt] = useState(0);
  const path = media.object_path;
  useEffect(() => {
    let active = true;
    let url = "";
    async function load() {
      const { data } = await createSupabaseBrowserClient().storage.from(MEDIA_STORAGE_CONFIG.bucketName).download(path);
      if (!active) return;
      if (data) url = URL.createObjectURL(data);
      setLoaded({ path, url });
    }
    void load();
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, attempt]);
  if (loaded?.path !== path) return <small>미디어 준비 중…</small>;
  if (!loaded.url) return <button type="button" onClick={() => setAttempt(n => n + 1)}>미디어 다시 불러오기</button>;
  if (media.kind === "audio") return <Clip key={[loaded.url, media.start_ms, media.clip_ms].join("-")} url={loaded.url} start={media.start_ms} length={media.clip_ms} />;
  // Private object URLs exist only in the browser, including the projector window.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={loaded.url} alt="게임 문항 이미지" style={{ objectFit: "contain", display: "block", margin: "8px auto",
    borderRadius: 14, width: "100%", maxHeight: projection ? "37vh" : 260 }} />;
}
