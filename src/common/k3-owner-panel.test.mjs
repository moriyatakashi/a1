import test from "node:test";
import assert from "node:assert/strict";
import {mountK3OwnerPanel} from "./k3-owner-panel.js";

async function verify(mount) {
  const listeners=new Map(), observers=[], timers=new Map(), marks=[], renders=[];
  let time=1000, disconnects=0, tid=0, passed=0;
  const events={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
  const flush=async()=>{for(let i=0;i<7;i++)await Promise.resolve();};
  const eq=(x,y)=>{if(JSON.stringify(x)!==JSON.stringify(y))throw Error(`expected ${y}, got ${x}`);passed++};
  const unmount=mount({
    events,now:()=>time,clear:mark=>marks.push(mark),
    setTimer:(fn)=>{timers.set(++tid,fn);return tid},cancelTimer:id=>timers.delete(id),
    connect:async()=>({reads:{id:"only-owner"},observe:fn=>{observers.push(fn);return ()=>{disconnects++}}}),
    render:(reads,commit)=>{renders.push({reads,commit});}
  });
  await flush();eq(observers.length,1);
  observers[0]({ready:false});eq(marks.at(-1),"login");eq(renders.length,0);
  observers[0]({ready:true,expiresAt:2000});await flush();eq(renders[0].reads.id,"only-owner");
  renders[0].commit(()=>marks.push("private"));eq(marks.at(-1),"private");
  observers[0]({ready:false});renders[0].commit(()=>marks.push("stale"));eq(marks.at(-1),"login");eq(timers.size,0);
  observers[0]({ready:true,expiresAt:3000});await flush();const current=renders.at(-1);
  listeners.get("pagehide")();current.commit(()=>marks.push("stale"));eq(marks.at(-1),"hidden");eq(disconnects,1);
  listeners.get("pageshow")();await flush();eq(observers.length,2);
  observers[0]({ready:true,expiresAt:3000});await flush();eq(renders.length,2);
  observers[1]({ready:true,expiresAt:3000});await flush();eq(renders.length,3);
  time=3000;const fn=timers.values().next().value;fn();renders.at(-1).commit(()=>marks.push("after expiry"));eq(marks.at(-1),"login");
  observers[1]({ready:true,expiresAt:2999});await flush();eq(marks.at(-1),"login");eq(renders.length,3);
  unmount();eq(disconnects,2);eq(listeners.size,0);eq(marks.at(-1),"detached");
  return passed;
}

test("K-3 private display lifetime, no stale commits",async()=>assert.equal(await verify(mountK3OwnerPanel),18));
