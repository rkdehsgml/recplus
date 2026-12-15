"use server";

import { getAdminClient } from "@/lib/admin-access-server";
import { validateEditorial, type Editorial } from "@/lib/editorial";

export async function saveGuide(id: string, revision: number, input: Editorial) {
  const client = await getAdminClient();
  if (!client) return { error: "관리자만 저장할 수 있어요." };
  let body;
  try {
    body = validateEditorial(input);
  } catch {
    return { error: "빈 항목을 지우고 연도와 회차를 확인해 주세요." };
  }
  const table = client.from("game_guides");
  const write =
    revision === 0
      ? table.insert({ game_id: id, body })
      : table
          .update({ body, revision: revision + 1 })
          .eq("game_id", id)
          .eq("revision", revision);
  const { data, error } = await write.select("revision").single();
  if (error || !data) return { error: "저장할 수 없어요. 최신 내용을 확인하고 다시 시도해 주세요." };
  return { revision: data.revision as number };
}
