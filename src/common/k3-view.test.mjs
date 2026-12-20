import test from "node:test";
import assert from "node:assert/strict";
import { makeK3Reads } from "./k3-view.js";
import { gates, morning } from "../bc/bc.js";
import { goalTree } from "../m3/af-store.js";

async function verify(make) {
  let count=0;
  const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("assert "+JSON.stringify(a));count++;};
  async function rejects(fn){try{await fn()}catch{count++;return;}throw Error("expected refusal");}
  const calls=[];
  const legacy = {list:async(...args)=>{calls.push(args);return [{seq:1}]},notes:async(...args)=>{calls.push(args);return [{body:"旧"}]}};
  const fixture={id:"a1",seq:1,title:"目標",done:false,dueDate:"2027-01-03",parent:"ae-2",related:["bc-4"], body:"  goal\nbody", extra:"excluded"};
  const fields={id:"a1",seq:1,title:"目標",done:false,dueDate:"2027-01-03",parent:"ae-2",related:["bc-4"],body:"  goal\nbody"};
  const makeOwner=(data, n={version:2,notes:[{body:"判定",createdAt:"2026-12-20T21:00:00+09:00"}]})=>
    make({source:"owner",legacy,owner:async req=>{calls.push(req);return req.action==="k3-view-list"?data:n}});
  const l=make({legacy});
  eq(await l.list("ae"),[{seq:1}]);eq(calls.pop(),["ae",false]);
  eq(await l.list("bc",true),[{seq:1}]);eq(calls.pop(),["bc",true]);
  eq(await l.notes("bc","doc_1"),[{body:"旧"}]);eq(calls.pop(),["bc","doc_1"]);
  const r=makeOwner({version:2,rows:[fixture,{...fixture,id:"b2",seq:2,done:true}]});
  eq(await r.list("ae"),[fields]);eq(calls.pop(),{action:"k3-view-list",kind:"ae"});
  eq(await r.notes("bc","doc_1"),[{body:"判定",createdAt:"2026-12-20T21:00:00+09:00"}]);eq(calls.pop(),{action:"k3-view-notes",kind:"bc",id:"doc_1"});
  const bcFields={...fields};delete bcFields.body;
  eq(await makeOwner({version:2,rows:[fixture]}).list("bc"),[bcFields]);
  eq(calls.pop(),{action:"k3-view-list",kind:"bc"});
  await rejects(()=>makeOwner({version:2,rows:[{...fixture,body:undefined}]}).list("ae"));
  await rejects(()=>makeOwner({version:2,rows:[{...fixture,body:"x".repeat(20001)}]}).list("ae"));
  await rejects(()=>l.list("ah"));await rejects(()=>r.notes("bc","a/b"));
  await rejects(()=>make({source:"unexpected",legacy}));
  await rejects(()=>make({source:"owner",legacy}));
  for(const data of [{rows:[fixture]},{version:2,rows:[{...fixture,parent:undefined}]},{version:2,rows:[fixture,fixture]},
   {version:2,rows:[fixture,{...fixture,id:"b2"}]},{version:2,rows:[{...fixture,seq:"1"}]}, {version:2,rows:[{...fixture,related:"bc-4"}]}]){
    await rejects(()=>makeOwner(data).list("ae"));
  }
  await rejects(()=>makeOwner(null,{notes:[{text:"旧形式",when:""}]}).notes("bc","doc"));
  await rejects(()=>makeOwner(null,{version:2,notes:[{body:1,createdAt:""}]}).notes("bc","doc"));
  await rejects(()=>make({source:"owner",legacy,owner:async()=>{throw Error("not allowed")}}).list("bc"));
  eq(calls.filter(Array.isArray).length,0);
  return count;
}

test("K-3 legacy routing and owner payload contract", async () => assert.equal(await verify(makeK3Reads), 28));

test("a1 preserves goal tree, gate links and morning score with owner-shaped data", async () => {
  const rows = {
    ae: [
      {id:"a2",seq:2,title:"親目標",done:false,dueDate:"",parent:"",related:[],body:"親本文"},
      {id:"a3",seq:3,title:"子目標",done:false,dueDate:"2026-11-21",parent:"ae-2",related:["bc-4"],body:"子本文"},
    ],
    bc:[{id:"b4",seq:4,title:"関門",done:false,dueDate:"",parent:"",related:[]}],
  };
  const notes = [
    {body:"【朝の課題】2026-11-20\na 案を読む → A\nb 一行足す → B\nc 見直す → C",createdAt:"2026-11-20T00:00:00Z"},
    {body:"【課題の判定】2026-11-20 a できた / b できない / c できた",createdAt:"2026-11-21T00:00:00Z"},
  ];
  const owner=makeK3Reads({source:"owner",owner:async req=>req.action==="k3-view-list"
    ? {version:2,rows:rows[req.kind]} : {version:2,notes}});
  const ae=await owner.list("ae"), bc=await owner.list("bc",true);
  const data=await owner.notes("bc","b4");
  assert.deepEqual(goalTree(ae).map(row=>[row.seq,row.depth,row.body]),[[2,0,"親本文"],[3,1,"子本文"]]);
  assert.deepEqual(gates(bc,{ae},"2026-11-20")[0].kids.map(row=>row.key),["ae-3","ae-2"]);
  assert.equal(morning(data,"2026-11-21").latest.n,2);
});
