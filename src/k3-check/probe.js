export function makeK3Probe({prepare, report, reportReady=()=>{}, now=()=>Date.now()}) {
  let reads, releaser, expiry=0, generation=0, subscribed=false, ready=false, busy=false, tried=false, starting=false;
  let session=0;
  const canRun=()=>subscribed && ready && !busy && !tried && now()<expiry;
  const publish=()=>reportReady(canRun());
  return {
    async start() {
      if (subscribed || starting) return;
      const at=++generation;
      starting=true;
      report("connecting");
      try {
        const api=await prepare();
        if(at!==generation)return;
        reads=api.reads;
        subscribed=true;
        releaser=api.observe(state=>{
          if(at!==generation)return;
          session++;
          expiry=state?.expiresAt;
          ready=state?.ready===true && Number.isFinite(expiry) && expiry>now();
          if(!ready) {tried=false;report("login");}
          else if(!busy && !tried)report("ready");
          publish();
        });
      } catch {
        if(at===generation){subscribed=false;ready=false;report("unavailable");publish();}
      } finally {
        if(at===generation)starting=false;
      }
    },
    stop() {
      generation++;starting=false;subscribed=false;ready=false;busy=false;tried=false;
      if(releaser)releaser(); releaser=undefined; reads=undefined;
      report("hidden");publish();
    },
    async run() {
      if (!canRun()) {
        if(ready && now()>=expiry){ready=false;report("login");publish();}
        return;
      }
      const at=generation, api=reads, sessionExpiry=expiry, captured=session;
      const allowed=()=>at===generation && session===captured && ready && expiry===sessionExpiry && now()<expiry;
      tried=true;busy=true;report("running");publish();
      try {
        const goals=await api.list("ae");
        if(!allowed())return;
        const gates=await api.list("bc",true);
        if(!allowed())return;
        const morning=gates.find(g=>g.seq===4);
        const notes=morning ? await api.notes("bc",morning.id) : null;
        if(!allowed())return;
        report({goalList:true, goalBody:goals.some(g=>g.body.length>0), gateList:true, morningNotes:notes!==null});
      } catch(e) {
        if(at===generation && session===captured && ready)report(e?.message==="owner_login_required"?"login":"unavailable");
      } finally {
        if(at===generation){busy=false;if(session!==captured && ready && !tried)report("ready");publish();}
      }
    }
  };
}
