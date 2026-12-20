// Owns only the private K-3 display region, not the surrounding a1 page.
export function mountK3OwnerPanel({connect, render, clear, events, now=()=>Date.now(), setTimer=setTimeout, cancelTimer=clearTimeout}) {
  let generation=0, connection=0, visible=true, detached=false, timer, unsubscribe;
  function invalidate(reason) {
    generation++;
    if(timer!==undefined){cancelTimer(timer);timer=undefined;}
    clear(reason);
  }
  function accept(value, reads, id) {
    if(detached || !visible || id!==connection)return;
    if(!value?.ready || !Number.isFinite(value.expiresAt) || value.expiresAt<=now()){
      invalidate("login");return;
    }
    invalidate("reading");
    const at=generation;
    const fresh=()=>!detached && visible && connection===id && generation===at && now()<value.expiresAt;
    timer=setTimer(()=>{if(generation===at && connection===id && visible && !detached)invalidate("login");},value.expiresAt-now());
    const commit=callback=>{if(fresh())callback();};
    Promise.resolve().then(()=>{if(fresh())return render(reads,commit);}).catch(error=>{
      if(fresh())invalidate(error?.message==="owner_login_required"?"login":"read_error");
    });
  }
  function subscribe() {
    const id=++connection;
    invalidate("reading");
    Promise.resolve().then(connect).then(({reads,observe})=>{
      if(detached || !visible || id!==connection)return;
      unsubscribe=observe(value=>accept(value,reads,id));
    }).catch(()=>{
      if(!detached && visible && id===connection)invalidate("read_error");
    });
  }
  function suspend(reason) {
    visible=false;
    connection++;
    const stop=unsubscribe;
    unsubscribe=undefined;
    if(stop)stop();
    invalidate(reason);
  }
  function hide(){suspend("hidden");}
  function show(){if(!detached && !visible){visible=true;subscribe();}}
  events.addEventListener("pagehide",hide);
  events.addEventListener("pageshow",show);
  subscribe();
  return ()=>{
    if(detached)return;
    detached=true;
    events.removeEventListener("pagehide",hide);
    events.removeEventListener("pageshow",show);
    suspend("detached");
  };
}
