// Read only. Tokens stay in the SDK and request header; no storage or logging here.
export function makeK3OwnerRequest({auth, endpoint, read, revision=()=>0, now=()=>Date.now()}) {
  return async payload => {
    const keys=Object.keys(payload || {}).sort().join(",");
    const list=payload?.action==="k3-view-list" && ["ae","bc"].includes(payload.kind) && keys==="action,kind";
    const notes=payload?.action==="k3-view-notes" && payload.kind==="bc" && keys==="action,id,kind" &&
      typeof payload.id==="string" && /^[A-Za-z0-9_-]{1,96}$/.test(payload.id);
    if(!list&&!notes)throw Error("owner_reader_scope");
    await auth.authStateReady();
    const user=auth.currentUser, generation=revision();
    if(!user)throw Error("owner_login_required");
    const check=()=>{if(auth.currentUser!==user || revision()!==generation)throw Error("owner_session_changed")};
    const info=await user.getIdTokenResult();
    check();
    const c=info?.claims, f=c?.firebase;
    const validAge=()=>{
      const age=Math.floor(now()/1000)-c?.auth_time;
      return Number.isSafeInteger(c?.auth_time) && c.auth_time>0 && age>=-5 && age<86400;
    };
    if(c?.aud!=="sawa-roreki" || c?.iss!=="https://securetoken.google.com/sawa-roreki" ||
      c.email_verified!==true || f?.sign_in_provider!=="google.com" || f?.sign_in_second_factor!=="totp" ||
      !validAge() || typeof info.token!=="string" || !/^\S{1,8192}$/.test(info.token))throw Error("owner_login_required");
    const response=await read(endpoint,{method:"POST",headers:{Authorization:"Bearer "+info.token,"Content-Type":"application/json"},
      body:JSON.stringify(payload),cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(15000)});
    check();
    if(!validAge() || [401,403].includes(response.status))throw Error("owner_login_required");
    if(!response.ok)throw Error("owner_read_unavailable");
    const data=await response.json();
    check();
    if(!validAge())throw Error("owner_login_required");
    return data;
  };
}

export const K3_OWNER_PANELS_ENABLED = false;
export const k3OwnerSignInPath = "/a2/tasks/k3/";
const endpoint = "https://sawa-owner-se-qr4p4ojpcq-dt.a.run.app";
const config = {
  apiKey: "AIzaSyDC02m-6rtywp6qmXQ8LGQ-VSfXBIRvxO8",
  authDomain: "sawa-roreki.firebaseapp.com",
  projectId: "sawa-roreki",
  appId: "1:745419768759:web:cc63690386424c42cd1e32"
};
let connecting;

// Called only by an explicitly wired owner view. Existing a1 pages use the old reader.
export function connectK3OwnerReads() {
  connecting ??= (async () => {
    const [apps, sdk, {makeK3Reads}] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js"),
      import("./k3-view.js"),
    ]);
    const name = "a2-tasks";
    const existing = apps.getApps().find(app => app.name === name);
    if (existing && (existing.options.projectId !== config.projectId || existing.options.appId !== config.appId)) {
      throw Error("owner_reader_config");
    }
    const auth = existing ? sdk.getAuth(existing) : sdk.initializeAuth(apps.initializeApp(config, name), {
      persistence:sdk.browserLocalPersistence, popupRedirectResolver:sdk.browserPopupRedirectResolver,
    });
    let epoch=0;
    sdk.onAuthStateChanged(auth, () => { epoch++; });
    await auth.authStateReady();
    const request=makeK3OwnerRequest({auth,endpoint,read:(url,options)=>fetch(url,options),revision:()=>epoch});
    return {reads:makeK3Reads({source:"owner",owner:request}), observe(onChange) {
      let last=0, disposed=false;
      const unsubscribe=sdk.onAuthStateChanged(auth, async user=>{
        const seq=++last;
        onChange({ready:false});
        if(!user)return;
        try{
          const {claims:c}=await user.getIdTokenResult();
          if(disposed || last!==seq || auth.currentUser!==user)return;
          if(c?.aud==="sawa-roreki" && c.email_verified===true &&
             c.firebase?.sign_in_provider==="google.com" && c.firebase?.sign_in_second_factor==="totp" &&
             Number.isSafeInteger(c.auth_time) && c.auth_time>0 && c.auth_time<=Math.floor(Date.now()/1000)+5){
            onChange({ready:true,expiresAt:(c.auth_time+86400)*1000});
          }
        }catch{ /* Remain cleared. */ }
      });
      return ()=>{disposed=true;last++;unsubscribe();};
    }};
  })().catch(error => { connecting=undefined; throw error; });
  return connecting;
}
