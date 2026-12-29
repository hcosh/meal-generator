// Runs the app against a stand-in page and account, for node web/check.js. Every case here was once a real fault.
const fs=require("fs"),vm=require("vm"),path=require("path"),rd=f=>fs.readFileSync(path.join(__dirname,f),"utf8");
const RJ=JSON.parse(rd("recipes.json")),M=require("./merge.js")(RJ),sleep=ms=>new Promise(r=>setTimeout(r,ms)),copy=v=>JSON.parse(JSON.stringify(v));
async function app({ls={},docs=null,finder=null,hash=""}={}){
const store=new Map(Object.entries(ls).map(([k,v])=>[k,JSON.stringify(v)])),els={},on={},w={};
const el=i=>els[i]??={id:i,innerHTML:"",textContent:"",value:"",dataset:{},open:false,addEventListener(){},focus(){},blur(){},close(){this.open=false},showModal(){this.open=true},querySelector(){},select(){}};
const document={activeElement:null,getElementById:el,querySelectorAll:()=>[],addEventListener:(t,f)=>(on[t]??=[]).push(f)},srv={docs:docs||{},cb:null,down:false};
let h=hash;const location={get hash(){return h},set hash(v){h="#"+String(v).replace(/^#/,"");(on.hashchange||[]).forEach(f=>f())}};
Object.assign(w,{document,location,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},scrollTo(){},addEventListener:(t,f)=>(on[t]??=[]).push(f),setTimeout,clearTimeout,setInterval(){},URL,AbortController,console,navigator:{}});w.window=w;
if(finder)w.mmFinder=finder;const up=()=>{if(srv.down)throw{code:"unavailable"}};
if(docs)w.claude={use:async n=>n==="db"?{collection:()=>({doc:id=>({set:async v=>{up();srv.docs[id]=copy(v)},update:async v=>{up();if(!srv.docs[id])throw{code:"invalid_argument"};Object.assign(srv.docs[id],copy(v))}}),onSnapshot(cb){srv.cb=cb;srv.snap()}})}:n==="user"?{id:async()=>"u"}:null};
srv.snap=()=>srv.cb({metadata:{fromCache:false},docs:Object.entries(copy(srv.docs)).map(([id,b])=>({id,data:()=>b}))});
let err=null;try{vm.runInNewContext("{"+rd("thai.js")+"const ALIAS="+JSON.stringify(M.ALIAS)+";const B="+JSON.stringify(M.B)+";\n"+rd("app.js")+"\nwindow.T={get S(){return S},get by(){return by},get drafts(){return drafts},toLine,listText,save,loadData,getFound,find,go,slug,KEY,ui,ppl,xs,sites};}",w)}catch(e){err=e.stack}
await sleep(20);const fire=(t,target)=>(on[t]||[]).forEach(f=>f({target,preventDefault(){}}));
return{T:w.T,srv,err,$:el,document,fire,store,click:(ds,id="")=>{const b={dataset:ds,id};fire("click",{closest:()=>b})}}}
module.exports=async ok=>{let a;const done={taste:{done:true}},eq=(x,y,m)=>ok(JSON.stringify(x)===JSON.stringify(y),`app: ${m}: got ${JSON.stringify(x)}`);
// Every screen draws, with hostile text in every saved field
const X='"><img src=x onerror=alert(1)>',bad={en:X,cuisine:X,serves:X,mins:X,prep:X,cook:X,url:'https://x.com/"'+X,ing:["1|"+X+"|"+X,X],st:[X],part:true};
const hostile={"thai-state":{"u-my-1":bad,"u-my-2":{...bad,url:"javascript:alert(1)",st:"text",serves:4},"u-my-3":null,"r-my-1":{x:1,note:X,last:"2026-01-01",cooked:1,love:"loved"},"r-my-2":{x:1},extras:{items:[X]},taste:{done:true,words:X},sites:{list:[X,"a.com"]}},"mm-draft":{id:"",en:X,cuisine:X,serves:X,mins:X,url:"https://x.com/"+X,ing:X,st:X,raw:X}};
const F={search:async()=>({results:[{en:X,url:'https://a.com/'+X,site:X,about:X}],missed:[{site:X,why:X}]}),open:async x=>({en:"Found",cuisine:"X",serves:null,mins:null,url:x.url,ing:["2 lb boneless, skinless chicken thighs"],st:["Cook."],complete:false})};
a=await app({ls:hostile,finder:F});ok(!a.err,"app: does not start: "+a.err);if(a.err)return;
const views=["for-you","recipes","list","taste","add","find","my-1","my-2","edit-my-1",...Object.keys(a.T.by)];for(const v of views){let e="";try{a.T.go(v);if(v==="find"){a.fire("submit",{id:"qf"});a.$("qi").value="x";a.fire("submit",{id:"qf"});await sleep(5)}}catch(x){e=x.message}const o=a.$("main").innerHTML;ok(!e&&o.length>200,`app: ${v} does not draw: ${e}`);ok(!/<img|href="(?!https?:|shortcuts:)/i.test(o),`app: unescaped text on ${v}`)}
// Cook mode shows every step, and thumbnails show times without inventing any
a=await app({hash:"#green-curry"});a.click({cook:""});const ck=a.$("dlg").innerHTML,gc=a.T.by["green-curry"];ok((ck.match(/class="n"/g)||[]).length===gc.st.length&&ck.includes("Homemade paste"),"app: cook mode must show every step");
a.T.go("recipes");const ti=a.$("main").innerHTML;ok(ti.includes("<span>Prep 15 min</span><span>Cook 20 min</span>")&&ti.includes("<span>Cook 3 h</span>"),"app: thumbnails need prep and cook times");ok((ti.match(/No times in the book/g)||[]).length===22,"app: the book gives no times, so none may be shown");
a=await app({ls:{"thai-state":{"u-recipe-003":{en:"Mapo",ing:["1|x"],st:[],mins:35},"u-recipe-007":{en:"BPC",ing:["1|x"],st:[],mins:50}}}});eq([a.T.by["recipe-003"].prep,a.T.by["recipe-007"].prep,a.T.by["recipe-007"].mins],[15,0,50],"times in edits from earlier versions");
// Notes and two devices
a=await app({docs:{"r-green-curry":{note:"old"},...copy(done)},hash:"#green-curry"});const note=Object.assign(a.$("note"),{tagName:"TEXTAREA",value:"old",dataset:{note:"green-curry"}});a.document.activeElement=note;
a.srv.docs["r-green-curry"]={note:"NEW"};a.srv.snap();await sleep(10);a.document.activeElement=null;a.fire("focusout",note);await sleep(20);eq(a.srv.docs["r-green-curry"].note,"NEW","an untouched note must not replace a newer one");
note.value="typed";a.fire("input",note);a.fire("focusout",note);await sleep(20);eq(a.srv.docs["r-green-curry"].note,"typed","a typed note must be saved on leaving the field");
a.srv.docs["r-green-curry"].note="NEWER";a.click({love:"green-curry"});await sleep(20);eq(a.srv.docs["r-green-curry"],{note:"NEWER",love:"loved"},"rating must keep another device's note");
a=await app({docs:{extras:{items:["milk","tea"]},...copy(done)}});a.srv.down=true;a.T.save("extras",{items:["milk","eggs"]});await sleep(10);a.srv.down=false;a.srv.docs.extras={items:["milk","tea","bread"]};a.srv.snap();await sleep(20);eq(a.srv.docs.extras.items,["milk","bread","eggs"],"extra items from two devices must merge");
// Unfinished recipes
a=await app({docs:copy(done),finder:F,hash:"#add"});const type=(d,v)=>a.fire("input",{id:"f",value:v,dataset:{d}});type("en","Soup");a.T.find.res={results:[{en:"Found",url:"https://a.com/f/"}],missed:[]};a.T.go("find");await a.T.getFound(0);eq(a.T.drafts[""].en,"Soup","saving a found recipe must keep an unfinished one");ok(/unsaved/.test(a.T.find.err),"app: no message about the unfinished recipe");
a.T.go("edit-green-curry");type("en","Changed");a.T.go("add");eq([a.T.drafts[""].en,a.T.drafts["green-curry"].en],["Soup","Changed"],"each recipe keeps its own unfinished form");
a.click({cancel:""});a.T.go("find");await a.T.getFound(0);a.fire("submit",{id:"rf"});const id=a.T.ui.id;eq(a.T.by[id].serves,0,"unknown servings must stay unknown");eq(a.T.ppl(a.T.by[id],1),"1","unknown servings scale by batch");ok(a.T.by[id].warn,"app: a partly read recipe needs a warning");a.click({whole:id});ok(!a.T.by[id].warn,"app: the warning can be dismissed");
// Ingredient lines
for(const[s,want]of[["2 lb boneless, skinless chicken thighs","2 lb|boneless skinless chicken thighs|"],["1 large, ripe avocado, sliced","1|large ripe avocado|sliced"],["1 cup packed, fresh basil","1 cup|packed fresh basil|"],["1 large (about 200 g) onion, diced","1|large onion|diced, about 200 g"],["1,000 g flour","1000 g|flour|"],["1.000 g flour","1000 g|flour|"],["1,500 ml stock","1500 ml|stock|"],["1,5 dl milk","1.5 dl|milk|"],["1,250 kg beef","1.250 kg|beef|"],["2 cloves garlic, chopped","2 cloves|garlic|chopped"],["2 (14 oz) cans tomatoes","2|(14 oz) cans tomatoes|"],["1½ cups rice","1 1/2 cups|rice|"]])eq(a.T.toLine(s),want,s);
const long="ถั่วงอกและผักบุ้งไทยสดใหม่ๆ";ok(a.T.KEY.test("i-"+a.T.slug(long)),"app: a long name can't be saved");eq(a.T.slug("fish sauce"),"fish-sauce","short names must not change");
// Earlier versions' data
const old=M.B.map(b=>["u-"+b.id,{en:b.en,cuisine:b.cuisine,serves:b.serves,mins:b.mins,url:b.url,ing:b.ing.map(l=>{const[q,k,p]=l.split("|"),n={"black pepper":"ground pepper","dried rice noodles":"rice noodles",water:"water or stock","silken tofu":"tofu"}[k];return[q,n||k,p].filter(x=>x!==undefined).join("|")}),st:["Cook."]}]);
a=await app({ls:{"thai-state":Object.fromEntries(old)}});eq(M.B.filter(b=>!a.T.by[b.id].warn).map(b=>b.id),[],"recipes edited in an earlier version must keep their warning");
a=await app({ls:{"mm-draft":{id:"",en:"Kept"}},hash:"#add"});ok(a.$("main").innerHTML.includes("Kept"),"app: an unfinished recipe from the earlier version is lost")};
