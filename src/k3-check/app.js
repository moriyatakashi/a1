import {connectK3OwnerReads} from "../common/k3-owner-read.js";
import {makeK3Probe} from "./probe.js";

const status=document.getElementById("status"), run=document.getElementById("run"), out=document.getElementById("result");
const labels={connecting:"ログイン状態を確認中",login:"a2で本人ログインしてから、戻って開き直してください",
  ready:"本人ログインを確認しました",running:"読み取りを確認中",unavailable:"本人用の読み取りを確認できませんでした",hidden:""};
const show={
 goalList:"目標の一覧",goalBody:"目標の本文",gateList:"関門の一覧",morningNotes:"朝の課題のメモ",
};
const probe=makeK3Probe({prepare:connectK3OwnerReads,reportReady:enabled=>{run.disabled=!enabled},
  report(value){
    out.replaceChildren();
    if(typeof value==="string"){status.textContent=labels[value]??"";return}
    status.textContent="読み取り確認結果";
    for(const [key,label] of Object.entries(show)){
      const item=document.createElement("li");
      item.textContent=label+"："+(value[key]?"読めました":"確認できませんでした");
      out.append(item);
    }
  }});
run.onclick=()=>void probe.run();
window.addEventListener("pagehide",()=>probe.stop());
window.addEventListener("pageshow",event=>{if(event.persisted)void probe.start()});
void probe.start();
