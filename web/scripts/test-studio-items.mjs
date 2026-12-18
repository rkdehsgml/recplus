import test from "node:test";
import assert from "node:assert/strict";
import { editItems } from "../src/lib/games/edit-items.ts";

const row = { kind:"prompt", prompt:"바다", answer:"", hint:"", category:"", difficulty:"" };
const fixture = () => ({
  game:{id:"sample"},
  items:[{...row,id:"a",position:0},{...row,id:"b",prompt:"산",position:1}],
  groups:[{kind:"tag",members:["a","b"]},{kind:"pack",members:["a"]}],
  links:[{item_id:"a"},{item_id:"b"}],answers:[{item_id:"a"}],
});

test("작업본 수정·이동으로 기존 ID와 분류, 미디어가 유지된다",()=>{
  const live=fixture();
  const edited=editItems(live,{type:"edit",id:"a",row:{...row,prompt:"섬"}});
  const moved=editItems(edited,{type:"move",id:"a",direction:1});
  assert.equal(live.items[0].prompt,"바다");
  assert.equal(moved.items[1].prompt,"섬");
  assert.equal(moved.items[1].id,"a");
  assert.deepEqual(moved.groups,live.groups);
  assert.deepEqual(moved.links,live.links);
});

test("문항 삭제 시 해당 작업본의 연결만 정리한다",()=>{
  const live=fixture();
  const edited=editItems(live,{type:"delete",id:"a"});
  assert.deepEqual(edited.groups.map(g=>g.members),[["b"],[]]);
  assert.deepEqual(edited.links,[{item_id:"b"}]);
  assert.deepEqual(edited.answers,[]);
  assert.equal(live.items.length,2);
});

test("일괄 추가 중 중복이 있으면 원본에 일부만 저장하지 않는다",()=>{
  const live=fixture();
  assert.throws(()=>editItems(live,{type:"insert",rows:[{...row,prompt:"섬"},row]}),/중복/);
  assert.equal(live.items.length,2);
});
