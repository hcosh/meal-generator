// node web/build.js: writes web/index.html (Claude page) and pi/public/index.html (Raspberry Pi)
const fs=require("fs"),p=f=>__dirname+"/"+f,rd=f=>fs.readFileSync(p(f),"utf8"),j=v=>JSON.stringify(v).replace(/</g,"\\u003c");
const m=require("./merge.js")(JSON.parse(rd("recipes.json")),fs.existsSync(p("originals.json"))?JSON.parse(rd("originals.json")):{});
const js=rd("thai.js")+"const ALIAS="+j(m.ALIAS)+";\nconst B=[\n"+m.B.map(j).join(",\n")+"\n];\n"+rd("app.js");
const page=rd("page.html").replace("/*APP*/",()=>js);
const swap=(s,a,b)=>{if(s.split(a).length!==2)throw Error("Expected once: "+a);return s.replace(a,()=>b)};
fs.writeFileSync(p("index.html"),fs.existsSync(p("search.js"))?swap(page,"<style>","<script>\n"+rd("search.js")+"</script>\n<style>"):page);
let pi=swap(page,"width=device-width,initial-scale=1","width=device-width,initial-scale=1,viewport-fit=cover");
pi=swap(pi,"<style>",'<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon.png"><meta name="apple-mobile-web-app-title" content="Måltid"><meta name="theme-color" content="#c5d031">\n<script>\n'+rd("../pi/shell.js")+rd("../pi/finder.js")+"</script>\n<style>");
fs.writeFileSync(p("../pi/public/index.html"),pi);
