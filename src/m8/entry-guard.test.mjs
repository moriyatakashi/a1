import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const visitSrc=readFileSync(new URL("./app.js",import.meta.url),"utf8");
const memoSrc=readFileSync(new URL("../m12/app.js",import.meta.url),"utf8");
function fields(){
 const all=new Map();return id=>{if(!all.has(id))all.set(id,{disabled:false,readOnly:false,value:"",textContent:"",innerHTML:"",addEventListener(k,fn){this[k]=fn},focus(){}});return all.get(id)};
}
function visit(){
 const $=fields(),location={lat:1,lng:2,place:"fixture",pref:"fixture",city:"fixture",town:"fixture"};
 let resolve,reject,starts=0,locates=0,record;
 const getPosition=()=>{locates++;return Promise.resolve({latitude:3,longitude:4})};
 const saveVisit=(p)=>{starts++;record=p;return new Promise((r,j)=>{resolve=r;reject=j})};
 const fn=visitSrc.slice(visitSrc.indexOf("async function locate()"),visitSrc.indexOf("function onLoginSuccess()"));
 const h=new Function("$","location","getPosition","saveVisit",`let _here=location,_saving=false,_locating=false,_visits=[],_visitsReady=Promise.resolve(),window={__credential:true};const GRAN_LABEL={};function todayStr(){return "2027-01-01"}function hhmm(){return "12:00"}function renderJudge(){}function saveErrorText(){return "error"}async function reverseGeocode(){return null}${fn};return {locate,onSave};`)($,location,getPosition,saveVisit);
 return {...h,$,starts:()=>starts,locates:()=>locates,record:()=>record,resolve:()=>resolve({}),reject:()=>reject(Error("mock"))};
}
test("訪問：保存中は二重タップ・再測位を止めて押した場所を固定",async()=>{
 const h=visit(),p=h.onSave();
 assert.equal(h.$("btnSave").disabled,true);assert.equal(h.$("btnRelocate").disabled,true);
 await h.locate();await h.onSave();assert.equal(h.locates(),0);assert.equal(h.starts(),1);assert.equal(h.record().place,"fixture");
 h.resolve();await p;assert.equal(h.$("btnRelocate").disabled,false);assert.equal(h.$("btnSave").disabled,true);
 await h.onSave();assert.equal(h.starts(),1);
 await h.locate();assert.equal(h.locates(),1);assert.equal(h.$("btnSave").disabled,false);
});
test("訪問：失敗後も操作不能にならない",async()=>{
 const h=visit(),p=h.onSave();h.reject();await p;assert.equal(h.$("btnSave").disabled,false);assert.equal(h.$("btnRelocate").disabled,false);assert.match(h.$("hereSaved").textContent,/エラー/);
});
function memo(){
 const $=fields();let resolve,reject,starts=0,record;
 const createBb=p=>{starts++;record=p;return new Promise((r,j)=>{resolve=r;reject=j})};
 const fn=memoSrc.slice(memoSrc.indexOf("function init()"),memoSrc.indexOf("window.aaWhenLoggedIn(init)"));
 new Function("document","createBb","isDenied","renderList",fn+";init();")({getElementById:$},createBb,()=>false,()=>{});
 $("newTitle").value=" title ";$("newBody").value=" body ";
 return {$,starts:()=>starts,record:()=>record,resolve:()=>resolve({seq:42}),reject:()=>reject(Error("fixture"))};
}
test("メモ：保存中の自動消去・重複送信を防ぎ、結果を表示",async()=>{
 const h=memo(),p=h.$("btnAdd").click();
 assert.equal(h.$("newTitle").readOnly,true);assert.equal(h.$("newBody").readOnly,true);assert.match(h.$("postResult").textContent,/追加しています/);
 await h.$("btnAdd").click();assert.equal(h.starts(),1);assert.deepEqual(h.record(),{title:"title",body:"body"});
 h.$("newBody").value="next draft";h.resolve();await p;assert.equal(h.$("newBody").value,"next draft");assert.equal(h.$("newTitle").value," title ");assert.match(h.$("postResult").textContent,/bb-42/);assert.equal(h.$("newBody").readOnly,false);
});
test("メモ：保存失敗で本文を保ち、再確認できる案内を表示",async()=>{
 const h=memo(),p=h.$("btnAdd").click();h.reject();await p;assert.equal(h.$("newTitle").value," title ");assert.equal(h.$("newBody").value," body ");assert.match(h.$("postResult").textContent,/確認してから再試行/);assert.equal(h.$("btnAdd").disabled,false);
});
