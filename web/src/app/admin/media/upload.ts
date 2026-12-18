/**
 * [관리자 미디어 에셋 전처리 & Supabase Storage 업로더]
 * - 이미지는 브라우저에서 최대 1920px WebP로 자동 압축·변환하고, 오디오는 재생 길이를 검증합니다.
 * - 파일의 SHA-256 해시로 중복 업로드를 방지하며 `MEDIA_STORAGE_CONFIG.bucketName` 버킷에 저장합니다.
 */
import { ARCHETYPE_COVER_PATHS, MEDIA_STORAGE_CONFIG } from "@/lib/assets";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export type Asset = {
  id: string;
  title: string;
  kind: "audio" | "image";
  duration_ms: number | null;
  object_path: string;
  sha256: string;
  state: "pending" | "ready" | "archived";
};
const formats = new Set<string>(MEDIA_STORAGE_CONFIG.supportedMimeTypes);

async function prepare(file: File) {
  const mime = file.type.replace("audio/x-wav", "audio/wav").replace("audio/x-m4a", "audio/mp4");
  if (!formats.has(mime) || !file.size || file.size > MEDIA_STORAGE_CONFIG.maxFileSizeBytes) {
    throw Error("지원 형식과 파일 크기(최대 25MB)를 확인해주세요.");
  }
  if (mime.startsWith("image/")) {
    const image = await createImageBitmap(file);
    try {
      const scale = Math.min(1, MEDIA_STORAGE_CONFIG.maxImageDimensionPx / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(data => data ? resolve(data) : reject(Error("이미지 변환 실패")), "image/webp", MEDIA_STORAGE_CONFIG.webpQuality);
      });
      return { blob, kind: "image", width_px: canvas.width, height_px: canvas.height };
    } finally {
      image.close();
    }
  }
  const blob = file.slice(0, file.size, mime);
  const url = URL.createObjectURL(blob);
  try {
    const audio = new Audio();
    const duration = await new Promise<number>((resolve, reject) => {
      audio.onloadedmetadata = () => resolve(audio.duration);
      audio.onerror = () => reject(Error("이 브라우저에서 읽을 수 없는 음악 파일입니다."));
      audio.src = url;
    });
    if (!Number.isFinite(duration) || duration <= 0) throw Error("음악 길이를 확인할 수 없어요.");
    return { blob, kind: "audio", duration_ms: Math.round(duration * 1000) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadAsset(file: File, rights: string) {
  const db = createSupabaseBrowserClient();
  const { blob, ...metadata } = await prepare(file);
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  const table = db.from("media_assets");
  const existing = await table.select("*").eq("sha256", hash).maybeSingle();
  if (existing.error) throw Error("미디어 목록과 관리자 권한을 확인하세요.");
  if (existing.data?.state === "ready") return existing.data as Asset;
  if (existing.data?.state === "archived") throw Error("보관 처리된 파일입니다.");
  const path = existing.data?.object_path ?? metadata.kind + "/" + hash;
  if (!existing.data) {
    const { error } = await table.insert({
      ...metadata, object_path: path, sha256: hash, size_bytes: blob.size, mime_type: blob.type,
      title: file.name.slice(0, 200), rights_note: rights,
    });
    if (error) throw Error("파일 정보 저장 실패. 같은 파일로 다시 시도하세요.");
  }
  // Resume a pending upload without overwriting a previously committed object.
  const bucket = db.storage.from(MEDIA_STORAGE_CONFIG.bucketName);
  const { error } = await bucket.upload(path, blob, { contentType: blob.type });
  if (error) {
    const stored = await bucket.download(path);
    if (!stored.data || stored.data.size !== blob.size) throw Error("파일 업로드 실패. 같은 파일로 다시 시도하세요.");
    const check = new Uint8Array(await crypto.subtle.digest("SHA-256", await stored.data.arrayBuffer()));
    if (!check.every((value, index) => value === new Uint8Array(digest)[index])) throw Error("저장된 파일이 일치하지 않아요.");
  }
  const result = await table.update({ state: "ready", rights_note: rights }).eq("sha256", hash)
    .eq("state", "pending").select("*").single();
  if (result.error) throw Error("업로드 확인 실패. 같은 파일로 다시 시도하세요.");
  return result.data as Asset;
}

// Short original chime for a rehearsal, encoded as mono 16-bit PCM.
export async function sampleFiles() {
  const response = await fetch(ARCHETYPE_COVER_PATHS.QUIZ);
  if (!response.ok) throw Error("예시 이미지를 불러오지 못했어요.");
  const image = new File([await response.blob()], "퀴즈 카드.webp", { type: "image/webp" });
  const rate = 22050;
  const notes = [523, 659, 784, 988, 880, 784, 659, 523];
  const length = rate * 4;
  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const t = (i / rate) % 0.5;
    const envelope = Math.min(1, t * 100, (0.5 - t) * 100) * Math.exp(-4 * t);
    const phase = 2 * Math.PI * notes[Math.floor(2 * i / rate)] * t;
    view.setInt16(44 + 2 * i, 12000 * envelope * Math.sin(phase), true);
  }
  return [image, new File([buffer], "여덟 음의 아침.wav", { type: "audio/wav" })];
}
