/**
 * [관리자 작업실 문항 편집 리듀서(불변 상태 변경 함수)]
 * - 문항 추가(`insert`), 수정(`edit`), 삭제(`delete`), 순서 이동(`move`), 일괄 분류(`classify`) 시
 *   원본을 직접 변형하지 않고 새 작업본 객체를 반환하며, 삭제된 문항의 팩/미디어 연결을 함께 정리합니다.
 */
import type { Content } from "../admin/game-studio.ts";
import { itemKey, maxBatch, validateDraft, type Draft } from "./content-items.ts";

export type Change =
  | { type: "classify"; ids: string[]; category: string; difficulty: string }
  | { type: "insert"; rows: Draft[] }
  | { type: "edit"; id: string; row: Draft }
  | { type: "delete"; id: string }
  | { type: "move"; id: string; direction: -1 | 1 };

export function editItems(body:Content,change:Change):Content {
  let items = [...body.items];
  const index = "id" in change ? items.findIndex(i=>i.id===change.id) : -1;
  if ("id" in change && index<0) throw Error("문항이 변경됐어요. 다시 확인하세요.");
  if (change.type==="delete") {
    return {...body,items:items.filter(i=>i.id!==change.id),
      groups:body.groups.map(g=>({...g,members:g.members.filter(id=>id!==change.id)})),
      links:body.links.filter(m=>m.item_id!==change.id),answers:body.answers.filter(a=>a.item_id!==change.id)};
  }
  if (change.type==="move") {
    const next = index+change.direction;
    if (!items[next]) throw Error("순서를 바꿀 수 없어요.");
    [items[index],items[next]] = [items[next],items[index]];
  } else if (change.type==="classify") {
    const ids = new Set(change.ids);
    items = items.map(i=>ids.has(i.id) ? {...i,category:change.category.trim()||i.category,
      difficulty:(change.difficulty as Draft["difficulty"])||i.difficulty} : i);
  } else {
    const seen = new Set(items.filter((_,i)=>i!==index).map(itemKey));
    const rows = change.type==="insert" ? change.rows : [change.row];
    if (rows.length>maxBatch) throw Error("한 번에 500개까지 추가하세요.");
    for (const value of rows) {
      const row = validateDraft(value,body.game.id,true);
      if (seen.has(itemKey(row))) throw Error("중복된 문항입니다.");
      seen.add(itemKey(row));
      if (index>=0) items[index] = {...items[index],...row};
      else items.push({...row,id:crypto.randomUUID(),position:items.length});
    }
  }
  return {...body,items:items.map((item,position)=>({...item,position}))};
}
