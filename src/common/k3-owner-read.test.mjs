import test from "node:test";
import assert from "node:assert/strict";
import {makeK3OwnerRequest} from "./k3-owner-read.js";

async function verifyOwnerBridge(make) {
 const now=1797772200, good={aud:"sawa-roreki",iss:"https://securetoken.google.com/sawa-roreki",
   email_verified:true,auth_time:now,firebase:{sign_in_provider:"google.com",sign_in_second_factor:"totp"}};
 const req={action:"k3-view-list",kind:"ae"};
 const cases=[
   [{},null,1],
   [{missing:true},"owner_login_required",0],
   [{claims:{...good,aud:"ab01-9f35a"}},"owner_login_required",0],
   [{claims:{...good,firebase:{sign_in_provider:"google.com"}}},"owner_login_required",0],
   [{claims:{...good,auth_time:now-86400}},"owner_login_required",0],
   [{claims:{...good,auth_time:now+6}},"owner_login_required",0],
   [{claims:{...good,email_verified:false}},"owner_login_required",0],
   [{status:403},"owner_login_required",1],
   [{status:503},"owner_read_unavailable",1],
   [{change:"token"},"owner_session_changed",0],
   [{change:"read"},"owner_session_changed",1],
   [{change:"json"},"owner_session_changed",1],
   [{expire:true},"owner_login_required",1],
   [{request:{action:"k3-view-notes",kind:"ae",id:"x"}},"owner_reader_scope",0],
   [{request:{action:"k3-view-notes",kind:"bc",id:"x/y"}},"owner_reader_scope",0],
   [{request:{...req,db:"old"}},"owner_reader_scope",0],
 ];
 for(const [o,expected,num] of cases){
   let calls=0,generation=0,time=now*1000,answer=null;
   const auth={authStateReady:async()=>{},currentUser:o.missing?null:{getIdTokenResult:async()=>{
     if(o.change==="token")generation++;
     return {claims:o.claims??good,token:"fake"};
   }}};
   const request=make({auth,endpoint:"https://example.invalid",revision:()=>generation,now:()=>time,
     read:async(url,opts)=>{
       calls++;
       if(url!=="https://example.invalid" || opts.credentials!=="omit" || opts.redirect!=="error" || opts.cache!=="no-store" ||
           opts.headers.Authorization!=="Bearer fake" || opts.method!=="POST")throw Error("bad transport");
       if(o.change==="read")generation++;
       return {ok:!o.status,status:o.status??200,json:async()=>{
         if(o.change==="json")auth.currentUser=null;
         if(o.expire)time+=86400000;
         return {version:2};
       }};
     }});
   try{if((await request(o.request??req)).version!==2)throw Error("bad response")}catch(e){answer=e.message}
   if(answer!==expected||calls!==num)throw Error(`expected ${expected}/${num}, got ${answer}/${calls}`);
 }
 return cases.length;
}

test("K-3 owner read guard, transport and invalidation",async()=>assert.equal(await verifyOwnerBridge(makeK3OwnerRequest),16));
