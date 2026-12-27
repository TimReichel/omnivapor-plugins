// Ergänzt den Platzhalter um Verknüpfungen, die sich wie in Steam verhalten.
(()=>{const S=JSON.parse(localStorage.sc||'{}');const o=window.__over,L=window.__log=[];const save=()=>localStorage.sc=JSON.stringify(S);
const mk=id=>({appid:+id,display_name:S[id].name,sort_as:S[id].name.toLowerCase(),visible_in_game_list:true,app_type:1073741824,gameid:String((BigInt(id)<<32n)|0x02000000n),subscribed_to:true,installed:true,store_tag:[],store_category:[],per_client_data:[{clientid:'0',client_name:'x',display_status:11,installed:true,is_available_on_current_platform:true}],local_per_client_data:{clientid:'0',display_status:11,installed:true,is_available_on_current_platform:true}});
let cb;const push=(l,rm=[],full=false)=>cb({__p:{full_update:full,update_complete:true,removed_appid:rm,app_overview:l}});
const reg=o['SteamClient.Apps.RegisterForAppOverviewChanges'];o['SteamClient.Apps.RegisterForAppOverviewChanges']=f=>{cb=f;const r=reg(f);setTimeout(()=>push(Object.keys(S).map(mk)),1500);return r};
o['SteamClient.Apps.AddShortcut']=async(n,e,a,c)=>{const id=2500000000+Object.keys(S).length+Math.floor(Math.random()*1e6);S[id]={name:'wscript.exe',exe:e,art:{}};save();L.push(['add',id,n]);setTimeout(()=>push([mk(id)]),300);return id};
o['SteamClient.Apps.SetShortcutName']=(id,n)=>{S[id].name=n;save();push([mk(id)])};
for(const [f,k] of [['Exe','exe'],['StartDir','dir'],['LaunchOptions','opt'],['Icon','icon']])o['SteamClient.Apps.SetShortcut'+f]=(id,v)=>{S[id][k]=v;save()};
o['SteamClient.Apps.RemoveShortcut']=id=>{L.push(['weg',id,S[id]?.name]);delete S[id];save();push([],[id])};
o['SteamClient.Apps.SetCustomArtworkForApp']=async(id,d,t,k)=>{S[id].art[k]=t+':'+d.length;(window.__art??={})[S[id].name+k]=d;save()};
const det=o['SteamClient.Apps.RegisterForAppDetails'];o['SteamClient.Apps.RegisterForAppDetails']=(id,f)=>S[id]?det(620,d=>f({...d,unAppID:id,strDisplayName:S[id].name,strShortcutExe:S[id].exe,strShortcutStartDir:S[id].dir,strShortcutLaunchOptions:S[id].opt,strLaunchOptions:S[id].opt})):det(id,f);
// Ohne diese beiden Angaben zeigt Steam den Hinweis, die Notizen und die Screenshots nicht.
setInterval(()=>{const c=window.appDetailsCache?.m_mapAppDetailsCache,s=window.settingsStore?.m_ClientSettings;if(c)for(const id in S)c.has(+id)||c.set(+id,new Map());if(s&&!s.screenshot_key)s.screenshot_key={display_name:'F12'}},500);
window.__S=S})();
