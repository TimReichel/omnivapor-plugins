// Öffnet Steams echte Oberfläche in Chrome. Statt des Clients antwortet der Platzhalter in stub.js.
// Anfragen beantwortet der Browser selbst aus dem Ordner STEAMUI, nichts geht ins Netz.
import {createRequire} from 'module';import fs from 'fs';import path from 'path';const {chromium}=createRequire('/')('playwright');
const hier=path.dirname(new URL(import.meta.url).pathname);const root=process.env.STEAMUI;const T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
export async function start(stub=path.join(hier,'stub.js'),opt={}){
 const b=await chromium.launch({args:['--disable-popup-blocking','--remote-debugging-port=8080']});
 const c=await b.newContext({viewport:{width:1280,height:800},...opt});
 await c.route('**/*',r=>{const u=new URL(r.request().url());
  if(u.host!='steamloopback.host')return r.abort();
  const p=decodeURIComponent(u.pathname);const f=path.join(root,p=='/'?'index.html':p);
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.fulfill({status:404,body:''});
  let body=fs.readFileSync(f);if(f.includes('5ad53110ba.js'))body=String(body).replace('if(eNe(c))return c.then(','if(eNe(c))return Promise.race([c,new Promise(r=>setTimeout(()=>{r()},1200)).then(()=>{(window.__slow??=[]).push(t)})]).then(').replace('let n=await e.s_internalState.EnsureSubscribedToNamespace(t);if(n!=1)throw Error(n.toString());','await Promise.race([e.s_internalState.EnsureSubscribedToNamespace(t).catch(()=>0),new Promise(r=>setTimeout(r,800))]);').replace(/\)\.unregister([,}])/g,")?.unregister$1").replace(/this\.m_FriendsUIFriendStore(?=\.)/g,'(this.m_FriendsUIFriendStore??X.FriendStore)').replace('let t=cVt.deserializeBinary(e)','let t=(window.__cVt=cVt,e.__p?cVt.fromObject(e.__p):cVt.deserializeBinary(e))');
  return r.fulfill({body,contentType:T[path.extname(f)]||'application/octet-stream'})});
 await c.addInitScript(fs.readFileSync(stub,'utf8'));
 return {b,c,p:await c.newPage()}}
