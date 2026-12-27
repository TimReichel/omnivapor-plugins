// Dauerhafter Test-Steam: nimmt Befehle über http://127.0.0.1:9911 an.
import {start} from './steam.mjs';import http from 'http';import fs from 'fs';
let s,log=[];
async function up(){if(s)await s.b.close();log=[];s=await start();const {c,p}=s;const l=x=>{x.on('console',m=>/404|font|unload|Transport/.test(m.text())||['error','warning'].includes(m.type())&&log.push(m.text().slice(0,600)));x.on('pageerror',e=>log.push('ERR '+String(e.stack).slice(0,500)))};c.on('page',l);
 await p.goto('https://steamloopback.host/');await p.waitForFunction(()=>window.App?.BFinishedInitBeforeLogin(),null,{timeout:15000});
 await p.evaluate(()=>{for(const f of __cb['SteamClient.User.RegisterForCurrentUserChanges']||[])f({strFamilyGroupID:'0',rgFamilyGroupMembers:[],strAccountName:'test',strSteamID:'76561197960287930',strAccountBalance:'',NotificationCounts:{}});for(const f of __cb['SteamClient.User.RegisterForLoginStateChange']||[])f('test',5,1,'',100,'')});
 await p.waitForFunction(()=>App.m_bServicesInitialized,null,{timeout:15000});
 const r=await p.evaluate(fs.readFileSync(new URL('oeffnen.js',import.meta.url),'utf8'));log=[];return r.slice(0,80)}
const W=()=>s.c.pages().find(x=>x.url().startsWith('about:blank'));
http.createServer(async(q,r)=>{let b='';for await(const d of q)b+=d;let o;try{const {op,a}=JSON.parse(b);const w=s&&op!="up"?W():null;
 if(op=='up')o=await up();
 else if(op=='ev')o=await s.p.evaluate(a);
 else if(op=='evw')o=await w.evaluate(a);
 else if(op=='click')o=await w.locator(a).first().click({timeout:4000});
 else if(op=='mouse')o=await w.mouse.click(...a);
 else if(op=='type')o=await w.keyboard.type(a);else if(op=='key')o=await w.keyboard.press(a);
 else if(op=='size')o=await w.setViewportSize(a);
 else if(op=='log'){o=log.join('\n');log=[]}
 else if(op=='shot'){const c=await s.c.newCDPSession(w);const x=await c.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(a,Buffer.from(x.data,'base64'));o='ok'}
 r.end(typeof o=='string'?o:JSON.stringify(o)??'')}catch(e){r.end('FEHLER '+String(e).slice(0,700))}}).listen(9911,'127.0.0.1');
