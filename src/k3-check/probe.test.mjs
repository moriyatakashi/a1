import test from "node:test";
import assert from "node:assert/strict";
import {makeK3Probe} from "./probe.js";

async function verifyProbe(make) {
  const tick=()=>Promise.resolve();
  let f,call=[],reports=[],buttons=[],ready,release=0,fetchGoal, time=10;
  const start=()=>make({prepare:async()=>({reads:{
    list:async kind=>{call.push(kind);return kind==="ae"? await fetchGoal():[{seq:4,id:"bc4"}]},
    notes:async(kind,id)=>{call.push(kind+"/"+id);return [{body:"DO NOT RENDER"}]},
  },observe:cb=>{ready=cb;return ()=>{release++}}}),report:m=>reports.push(m),reportReady:v=>buttons.push(v),now:()=>time});
  let n=0;
  const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(`expected ${b}, got ${a}`);n++};
  fetchGoal=async()=>[{body:"PRIVATE"}];f=start();
  await f.start();await f.run();eq(call,[]);
  ready({ready:false});eq(reports.at(-1),"login");eq(buttons.at(-1),false);
  ready({ready:true,expiresAt:100});eq(reports.at(-1),"ready");eq(call,[]);
  await f.run();await f.run();eq(call,["ae","bc","bc/bc4"]);
  eq(reports.at(-1),{goalList:true,goalBody:true,gateList:true,morningNotes:true});
  if(JSON.stringify(reports).includes("PRIVATE")||JSON.stringify(reports).includes("DO NOT RENDER"))throw Error("data leak");
  n++;
  f.stop();eq(release,1);eq(reports.at(-1),"hidden");
  let resolve;fetchGoal=()=>new Promise(r=>{resolve=r});
  f=start();call=[];await f.start();ready({ready:true,expiresAt:100});
  const inFlight=f.run();await tick();await f.run();eq(call,["ae"]);
  ready({ready:false});resolve([{body:"PRIVATE"}]);await inFlight;eq(call,["ae"]);eq(reports.at(-1),"login");
  ready({ready:true,expiresAt:9});await f.run();eq(call,["ae"]);
  f.stop();eq(release,2);
  return n;
}

test("No pre-click reads, no private text, no stale follow-on calls",async()=>assert.equal(await verifyProbe(makeK3Probe),15));
