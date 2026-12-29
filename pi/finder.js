// Finds recipes online through the Pi. The contract is section 4 of docs/contracts.md.
window.mmFinder=(()=>{
const post=async(path,body,signal,ms)=>{const c=new AbortController,stop=()=>c.abort();let late=false;const t=setTimeout(()=>{late=true;stop()},ms);
if(signal){if(signal.aborted)stop();else signal.addEventListener("abort",stop)}
try{const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:c.signal});const v=await r.json().catch(e=>{if(c.signal.aborted)throw e;return null});
if(!r.ok||!v||typeof v!=="object")return{error:v&&typeof v.error==="string"&&v.error||"Your Raspberry Pi didn’t answer properly. Try again in a minute."};return{v}}
catch{if(signal&&signal.aborted){const e=Error("The search was stopped.");e.name="AbortError";throw e}return{error:late?"That took too long. Try again in a minute.":"Your Raspberry Pi can’t be reached just now."}}
finally{clearTimeout(t);if(signal)signal.removeEventListener("abort",stop)}};
const ask=async(...a)=>{const{v,error}=await post(...a);if(error)throw Error(error);return v};
const list=v=>Array.isArray(v)?v:[],text=v=>typeof v==="string"?v.trim():"",lines=v=>list(v).map(text).filter(Boolean);
const whole=v=>{const n=v===null||v===""||typeof v==="boolean"?NaN:Math.round(Number(v));return Number.isFinite(n)&&n>0?n:null};
// example.com also covers its subdomains, and www.example.com also covers example.com.
const onSite=(url,site)=>{try{const u=new URL(url),s=site.toLowerCase();return u.protocol==="https:"&&!u.username&&(u.hostname===s||u.hostname.endsWith("."+s)||"www."+u.hostname===s)}catch{return false}};
return{
async search(query,sites,{signal}={}){const v=await ask("/api/search",{query,sites},signal,30000),seen=new Set,results=[];
for(const r of list(v.results)){if(!r||results.length>11)continue;const en=text(r.en),url=text(r.url);if(!en||seen.has(url)||!sites.includes(r.site)||!onSite(url,r.site))continue;seen.add(url);results.push({en,url,site:r.site,about:text(r.about).slice(0,160)})}
return{results,missed:list(v.missed).filter(m=>m&&sites.includes(m.site)).map(m=>({site:m.site,why:text(m.why)||"This site couldn’t be searched."}))}},
async open(result,{signal}={}){const v=await ask("/api/import",{url:result.url},signal,45000);
return{en:text(v.en)||text(result.en),cuisine:text(v.cuisine),serves:whole(v.serves),mins:whole(v.mins),prep:whole(v.prep),cook:whole(v.cook),url:result.url,ing:lines(v.ing),st:lines(v.st)}}}})();
