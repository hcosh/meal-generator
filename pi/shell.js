// Gives the app the same storage calls it uses on the Claude page, backed by the Pi.
window.mmWhere="Saved to your Raspberry Pi.";
window.mmShortcut=true;
window.mmImport=async url=>{const r=await fetch("/api/import",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url})}).catch(()=>{throw Error("Your Raspberry Pi can’t be reached just now.")});const v=await r.json();if(!r.ok)throw Error(v.error);return v};
window.claude=(()=>{let writes=0,open=0;
const send=method=>async(id,v)=>{writes++;open++;try{const r=await fetch("/api/docs/"+id,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(v),signal:timeout(10000)});if(!r.ok)throw Error("save failed")}finally{writes++;open--}};
const timeout=ms=>{const c=new AbortController;setTimeout(()=>c.abort(),ms);return c.signal};
const db={collection:()=>({doc:id=>({set:v=>send("PUT")(id,v),update:v=>send("PATCH")(id,v)}),onSnapshot(cb){let busy=false;
const poll=async()=>{if(busy||open||document.hidden)return;busy=true;const n=writes;try{const r=await fetch("/api/state",{signal:timeout(10000)});if(r.ok){const v=await r.json();
// A save that overlapped this read makes the answer out of date, so wait for the next one.
if(n===writes)cb({metadata:{fromCache:false},docs:Object.entries(v.docs).map(([id,b])=>({id,data:()=>b}))})}}catch{}busy=false};
poll();setInterval(poll,15000);document.addEventListener("visibilitychange",poll);addEventListener("online",poll)}})};
return{use:async n=>n==="db"?db:n==="user"?{id:async()=>"home"}:null}})();
if("serviceWorker"in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});
