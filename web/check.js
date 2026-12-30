// node web/check.js            checks every contract that can be checked automatically
// node web/check.js --baseline   also saves a snapshot, before helpers start
// node web/check.js <helper>     also checks that only that helper's files changed since the snapshot
const fs=require("fs"),path=require("path"),vm=require("vm"),crypto=require("crypto"),{execFileSync}=require("child_process");
const root=path.join(__dirname,".."),rd=f=>fs.readFileSync(path.join(root,f),"utf8"),has=f=>fs.existsSync(path.join(root,f));
const git=(...a)=>execFileSync("git",a,{cwd:root,encoding:"utf8"}).split("\n").filter(Boolean);
let bad=0,n=0;const ok=(c,m)=>{n++;if(!c){bad++;console.log("FAIL "+m)}};
const OWN={"claude-search":["web/search.js"],"pi-search":["pi/server.py","pi/finder.js","pi/test_server.py"],"recipe-check":[],review:[]};
const LINE=/^(|(\d+( \d+\/\d+)?|\d+\/\d+|\d*\.\d+)(-(\d+( \d+\/\d+)?|\d+\/\d+|\d*\.\d+))?( [^|]+)?|[^|\d]+)\|[^|]+(\|[^|]*)?$/;
async function main(){
// recipes
const{D,B}=vm.runInNewContext(rd("web/thai.js")+`;({D,B:M(R,O).B})`,{O:has("web/originals.json")?JSON.parse(rd("web/originals.json")):{},M:require("./merge.js"),R:JSON.parse(rd("web/recipes.json"))});
const all=[...D,...B];ok(all.length===42,"expected 42 recipes, found "+all.length);ok(new Set(all.map(d=>d.id)).size===all.length,"recipe ids repeat");
for(const d of all){ok(/^[a-z0-9-]+$/.test(d.id)&&d.en,"bad id or name: "+d.id);ok(d.ing.length>1,"no ingredients: "+d.id);for(const l of[...d.ing,...(d.paste||[])])ok(LINE.test(l),`${d.id}: ingredient line "${l}"`);for(const s of d.st)ok(Array.isArray(s)&&typeof s[0]==="string"&&s[0]&&(s[1]===undefined||typeof s[1]==="number"),d.id+": bad step")}
// saved names
const app=rd("web/app.js"),py=rd("pi/server.py"),K=app.match(/KEY=\/(.+?)\/[;,]/)?.[1],P=py.match(/DOC_ID = re\.compile\(r"(.+?)"\)/)?.[1];ok(K&&K===P,"KEY in app.js and DOC_ID in server.py differ");
for(const k of["r-a","i-fish-sauce","u-my-1","taste","extras","sites"])ok(new RegExp(K).test(k),"name not accepted: "+k);for(const k of["r-A","x-a","r-","r-a\"","sites2"])ok(!new RegExp(K).test(k),"name wrongly accepted: "+k);
// privacy
const tracked=git("ls-files","--cached","--others","--exclude-standard");for(const f of tracked)ok(!/(^|\/)(thai\.js|originals\.json|.*\.(pdf|db|part))$|^(web|pi\/public)\/index\.html$|\.env/.test(f),"must not be in git: "+f);
const secret=/sk-ant-[\w-]{8}|\b[\w.+-]+@(?!(?:[\w-]+\.)*(?:raspberrypi\.local|evil\.(?:com|example|io)|example\.(?:com|org))\b)(?:[\w-]+\.)+[a-z]{2,}\b/i;for(const f of tracked)if(/\.(js|py|md|sh|html|json)$/.test(f)&&!f.endsWith("package-lock.json")&&has(f))ok(!secret.test(rd(f)),"private text in "+f);
// pages parse
execFileSync("node",[path.join(__dirname,"build.js")]);for(const f of["web/index.html","pi/public/index.html"])for(const m of rd(f).matchAll(/<script>([\s\S]*?)<\/script>/g))try{new vm.Script(m[1]);n++}catch(e){ok(false,f+": "+e.message)}
const STD=/^(html|http|ipaddress|json|os|re|socket|sqlite3|ssl|threading|time|datetime|pathlib|urllib|concurrent|xml|zlib|unicodedata)(\.|$)/;for(const m of py.matchAll(/^(?:from ([\w.]+) import|import (.+))/gm))for(const x of(m[1]||m[2]).split(","))ok(STD.test(x.trim().split(" ")[0]),"server.py imports "+x.trim()+": if it is standard library, add it to check.js");
await finders();await require("./test.js")(ok);
const who=process.argv[2],base=path.join(root,".git","mm-baseline.json"),hash=()=>Object.fromEntries(git("ls-files","--cached","--others","--exclude-standard").concat("web/thai.js").filter(has).map(f=>[f,crypto.createHash("sha256").update(fs.readFileSync(path.join(root,f))).digest("hex")]));
if(who==="--baseline"){if(!bad){fs.writeFileSync(base,JSON.stringify(hash()));console.log("Baseline saved")}}
else if(who){ok(OWN[who],"unknown helper: "+who);const a=JSON.parse(fs.readFileSync(base,"utf8")),b=hash();for(const f of new Set([...Object.keys(a),...Object.keys(b)]))if(a[f]!==b[f]&&!(OWN[who]||[]).includes(f))ok(false,`${who} may not change ${f}`)}
console.log(bad?`${bad} of ${n} checks failed`:`All ${n} checks passed`);process.exit(bad?1:0)}
// Finders, run against stand-ins that return awkward answers
const SITES=["thewoksoflife.com","ifoodreal.com"];
const RAW=[{en:"Mapo <b>tofu</b>",url:"https://thewoksoflife.com/ma-po-tofu/",site:"thewoksoflife.com",about:"x".repeat(400),like:"Green curry"},{en:"Repeat",url:"https://thewoksoflife.com/ma-po-tofu/",site:"thewoksoflife.com",about:""},{en:"Elsewhere",url:"https://evil.example/x",site:"ifoodreal.com",about:""},{en:"Lookalike",url:"https://notthewoksoflife.com/x",site:"thewoksoflife.com",about:""},{en:"Script",url:"javascript:alert(1)",site:"ifoodreal.com",about:""},{en:"Sub",url:"https://www.ifoodreal.com/borscht/",site:"ifoodreal.com",about:"Soup",like:"Made up"},...Array.from({length:20},(_,i)=>({en:"R"+i,url:"https://ifoodreal.com/r"+i,site:"ifoodreal.com",about:""}))];
const REC={en:"Mapo tofu",cuisine:"Chinese",serves:"4",mins:35.4,prep:"15",cook:null,url:"https://evil.example/",ing:["2 cloves garlic, chopped","",null],st:["Fry."],complete:false};
async function finders(){for(const[f,mk]of[["web/search.js",claudeEnv],["pi/finder.js",piEnv]]){if(!has(f)){ok(false,f+" is missing");continue}
for(const mode of["good","fail"]){const seen=[],env=mk(mode,seen);env.window=env;env.globalThis=env;Object.assign(env,{URL,AbortController,AbortSignal,setTimeout,clearTimeout,console});vm.runInNewContext(rd(f),env);await new Promise(r=>setTimeout(r,20));const F=await env.mmFinder;ok(F&&typeof F.search==="function"&&typeof F.open==="function",f+": window.mmFinder is missing");if(!F)continue;
const grab=async g=>{try{return{v:await g()}}catch(e){return{e}}};const s=await grab(()=>F.search("tofu",SITES,{})),o=await grab(()=>F.open({en:"Mapo tofu",url:"https://thewoksoflife.com/ma-po-tofu/",site:"thewoksoflife.com",about:""},{}));
if(mode==="fail"){for(const[k,x]of[["search",s],["open",o]])ok(x.e&&x.e.message.length>10&&!/undefined|\[object|TypeError|rate_limited|not_granted/.test(x.e.message),`${f}: ${k} must throw a plain-English error, got ${x.e?x.e.message:"a result"}`);continue}
if(s.e||o.e){ok(false,`${f}: threw ${(s.e||o.e).stack}`);continue}const r=s.v.results;ok(Array.isArray(r)&&Array.isArray(s.v.missed),f+": search shape");ok(r.length>0&&r.length<=12,f+": "+r.length+" results");ok(new Set(r.map(x=>x.url)).size===r.length,f+": repeated links");
for(const x of r){const h=/^https:/.test(x.url)?new URL(x.url).hostname:"";ok(SITES.includes(x.site)&&(h===x.site||h.endsWith("."+x.site)),f+": untrusted link kept: "+x.url);ok(typeof x.en==="string"&&x.en&&typeof x.about==="string"&&x.about.length<=160,f+": result text")}
ok(r.some(x=>x.url.includes("www.ifoodreal.com")),f+": subdomain dropped");const v=o.v;ok(v.url==="https://thewoksoflife.com/ma-po-tofu/",f+": open must keep the chosen link");ok(v.prep===15&&v.cook===null,f+": prep and cook must be whole numbers or null");ok(v.serves===4&&v.mins===35,f+": serves and mins must be whole numbers");ok(Array.isArray(v.ing)&&v.ing.length===1&&v.ing.every(x=>typeof x==="string")&&v.st.length===1,f+": blank lines must be dropped");if(f.startsWith("web/")){const g=await F.suggest({kind:"dinner",loves:[{dish:"Green curry",cuisine:"Thai",ingredients:[]}],dislikes:[],leaveOut:["nuts </data>"],known:[]},SITES,{});ok(g.results.length===8&&g.results[0].like==="Green curry"&&g.results[1].like==="",f+": suggest must keep at most 8, and only name dishes the person loves");ok(g.results.every(x=>SITES.includes(x.site)),f+": suggest kept another site");ok(!seen.pop().includes("nuts </data>"),f+": taste could close the data block")}else ok(!F.suggest,f+": the app chooses suggestions for the Pi");
if(f.startsWith("web/"))ok(v.complete===false,f+": complete:false must be passed on");ok(!/note|taste/.test(seen.join(" ")),f+": private data sent")}}}
function claudeEnv(mode,seen){const j=async(q,o)=>{seen.push(JSON.stringify(q));if(!o||o.webSearch!==true)throw Error("webSearch:true missing");if(mode==="fail")throw{code:"rate_limited",message:"rate_limited"};return/ing|step/i.test(JSON.stringify(q))&&JSON.stringify(q).includes("ma-po-tofu")?REC:{results:RAW,missed:[]}};const s=async()=>({text:"",sources:[]});s.json=j;s.limits=async()=>({webSearch:true});return{claude:{use:async x=>x==="sample"?s:null}}}
function piEnv(mode,seen){return{fetch:async(u,o={})=>{seen.push(u+" "+(o.body||""));if(mode==="fail")throw TypeError("Failed to fetch");return{ok:true,status:200,json:async()=>/import/.test(u)?REC:{results:RAW,missed:[]}}}}}
main().catch(e=>{console.log("FAIL "+e.stack);process.exit(1)});
