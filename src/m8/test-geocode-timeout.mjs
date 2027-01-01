import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=readFileSync(process.argv[2]??new URL("./app.js",import.meta.url),"utf8");
const cut=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
const program=cut("async function reverseGeocode(", "// 一番新しい")+"\n"+cut("async function locate(", "// ③押したら保存")+"\nthis.locateForTest=locate;";
function hanging(signal){return new Promise((_,reject)=>{signal?.addEventListener("abort",()=>reject(new Error("aborted")),{once:true});});}
function setup(mode){
 const nodes=new Map(), $=id=>{if(!nodes.has(id))nodes.set(id,{disabled:false,textContent:"",innerHTML:""});return nodes.get(id)};
 let timeouts=0,cleared=0,attempts=0,judges=0;
 const ctx=vm.createContext({$,AbortController,
  setTimeout:(fn,ms)=>{assert.equal(ms,8000);timeouts++;return setTimeout(fn,5)},
  clearTimeout:id=>{cleared++;clearTimeout(id)},
  fetch:async(_url,opt)=>{attempts++;if(mode==="hang")return hanging(opt?.signal);if(mode==="body-hang")return {ok:true,json:()=>hanging(opt?.signal)};if(mode==="network")throw Error("network");if(mode==="http")return {ok:false};if(mode==="bad-json")return {ok:true,json:async()=>{throw Error("bad JSON")}};return {ok:true,json:async()=>({address:{state:"架空県",city:"架空市",suburb:"架空町"}})};},
  getPosition:async()=>({latitude:0,longitude:0}),_here:null,_locating:false,_saving:false,_visitsReady:Promise.resolve(),renderJudge:()=>{judges++}
 });
 vm.runInContext(program,ctx);
 return {$,ctx,counts:()=>[attempts,timeouts,cleared,judges]};
}
for(const mode of ["hang","body-hang","network","http","bad-json","success"]){
 const t=setup(mode);
 const timer=new Promise((_,rej)=>setTimeout(()=>rej(Error("location screen still locked")),100));
 await Promise.race([t.ctx.locateForTest(),timer]);
 assert.equal(t.$("btnSave").disabled,false);
 assert.equal(t.$("btnRelocate").disabled,false);
 assert.equal(t.ctx._locating,false);
 assert.deepEqual(t.counts(),[1,1,1,1]);
 if(mode==="success"){assert.equal(t.ctx._here.place,"架空市 架空町");assert.equal(t.$("herePlace").textContent,"架空町");}
 else {assert.equal(t.ctx._here.place,"0.0000, 0.0000");assert.match(t.$("hereSub").textContent,/座標で保存/);}
 console.log("PASS",mode);
}
