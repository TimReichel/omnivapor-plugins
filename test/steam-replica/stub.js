(()=>{if(window.SteamClient)return;const calls=window.__calls={};const over=window.__over={
'SteamClient.URL.GetSteamURLList':async l=>Object.fromEntries(l.map(k=>[k,{url:'https://'+(k.startsWith('Store')?'store.steampowered.com':'steamcommunity.com')+'/'+k+'/',feature:0}])),
'SteamClient.User.GetLoginUsers':async()=>[],
'SteamClient.Storage.GetString':async()=>{throw Error('nf')},'SteamClient.MachineStorage.GetString':async()=>{throw Error('nf')},
'SteamClient.RoamingStorage.GetJSON':async()=>{throw Error('nf')},'SteamClient.Storage.GetJSON':async()=>{throw Error('nf')},'SteamClient.MachineStorage.GetJSON':async()=>{throw Error('nf')},
'SteamClient.Browser.GetBrowserID':()=>1,'SteamClient.Settings.GetCurrentLanguage':async()=>window.top.__lang||'english',
'SteamClient.InstallFolder.GetInstallFolders':async()=>[],'SteamClient.Browser.GetSteamBrowserID':()=>1,
};
const games=window.__games=[[427520,'Factorio',5400,1],[730,'Counter-Strike 2',61000,1],[294100,'RimWorld',300,0],[1145360,'Hades',0,0],[413150,'Stardew Valley',2000,1],[367520,'Hollow Knight',45,0],[1245620,'ELDEN RING',900,1],[620,'Portal 2',700,0],[1086940,"Baldur's Gate 3",0,0],[570940,'DARK SOULS™: REMASTERED',12,0]];
for(let i=0;i<60;i++)games.push([900000+i*10,'Test game '+String(i).padStart(2,'0'),i%3?i*30:0,0]);
const overview=()=>({__p:{full_update:true,update_complete:true,removed_appid:[],app_overview:games.map(([appid,n,t,inst])=>({appid,display_name:n,sort_as:n.toLowerCase(),visible_in_game_list:true,app_type:1,subscribed_to:true,minutes_playtime_forever:t,rt_last_time_played:t?1766000000-appid*3:0,installed:!!inst,store_tag:[],store_category:[],per_client_data:[{clientid:'0',client_name:'x',display_status:inst?11:9,installed:!!inst,is_available_on_current_platform:true}],local_per_client_data:{clientid:'0',display_status:inst?11:9,installed:!!inst,is_available_on_current_platform:true}}))}});
over['SteamClient.UI.GetUIMode']=async()=>window.__wt==0?4:7;
over['SteamClient.UI.GetDesiredSteamUIWindows']=async()=>[{unID:window.__wt===0?2:1,windowType:window.__wt??5,nBrowserID:1,unPID:0,appid:0}];
over['SteamClient.Apps.RegisterForAppOverviewChanges']=f=>{setTimeout(()=>f(overview()),50);return{unregister(){}}};
const win={nUsableLeft:0,nUsableTop:0,nUsableWidth:1600,nUsableHeight:900,nFullLeft:0,nFullTop:0,nFullWidth:1600,nFullHeight:900,flHorizontalScale:1,flVerticalScale:1};
over['SteamClient.Window.GetDefaultMonitorDimensions']=async()=>win;
over['SteamClient.System.GetSystemInfo']=async()=>({nSteamVersion:1,sSteamAPI:'',eGamingDeviceType:0});
over['SteamClient.System.Audio.GetDevices']=async()=>({activeOutputDeviceId:0,activeInputDeviceId:0,overrideOutputDeviceId:0,overrideInputDeviceId:0,vecDevices:[]});
over['SteamClient.System.Audio.GetApps']=async()=>({rgApps:[],apps:[]});
over['SteamClient.Friends.GetCoplayData']=async()=>({currentUsers:[],recentUsers:[]});
over['SteamClient.Apps.RegisterForAppDetails']=(id,f)=>{const g=games.find(x=>x[0]==id);setTimeout(()=>f({unAppID:id,strDisplayName:g[1],eDisplayStatus:g[3]?11:9,bIsSubscribedTo:true,bOverlayEnabled:true,vecDLC:[],vecLanguages:[],vecBetas:[],vecChildConfigApps:[],vecDeckCompatTestResults:[],vecScreenShots:[],libraryAssets:{logoPosition:null,strCapsuleImage:'',strHeroImage:'',strLogoImage:''},achievements:{nAchieved:0,nTotal:0,vecHighlight:[],vecUnachieved:[],vecAchievedHidden:[]},iInstallFolder:0,lDiskUsageBytes:1e9,strInstallFolder:'',bIsFreeApp:false,bWorkshopVisible:false,vecChinaHDRequiredLicences:[],vecSteamOSCompatTestResults:[],rtLastTimePlayed:0,nPlaytimeForever:g[2],vecPlatforms:['windows'],vecMusicAlbums:[],strDeveloperName:'',strDeveloperURL:'',strLaunchOptions:'',strHomepageURL:'',strSelectedBeta:'',strFlatpakAppID:'',strCompatToolName:'',strCompatToolDisplayName:'',eCloudStatus:1,eCloudSync:0,eSteamInputControllerMask:0,eAutoUpdateValue:0,eEnableThirdPartyControllerConfiguration:0,eSteamDeckCompatibilityCategory:0,cAppCloudStorage:0,strExternalSubscriptionURL:'',bCloudAvailable:false,vecLegalNotes:[],associations:{rgDevelopers:[],rgPublishers:[],rgFranchises:[]}}),50);return{unregister(){}}};
const cb=window.__cb={};
const mk=(path)=>{const f=function(){};return new Proxy(f,{get(t,k){if(typeof k==='symbol'||k==='then')return undefined;if(Object.hasOwn(t,k)&&k!=='name'&&k!=='length')return t[k];return t[k]=mk(path+'.'+k)},set(t,k,v){t[k]=v;return true},has(){return true},
 apply(t,th,a){calls[path]=(calls[path]||0)+1;const n=path.split('.').pop();if(/^(Register|AddListener)/.test(n)){if(over[path])return over[path](...a);(cb[path]??=[]).push(a.find(x=>typeof x==='function'));if(n==='RegisterForUIModeChanged'&&window.__ready)setTimeout(()=>a[0](window.__wt==0?4:7));return{unregister(){},Unregister(){},invoke(){}}}const o=over[path];if(o)return o(...a);return Promise.resolve(undefined)}})};
over['SteamClient.BrowserView.Create']=over['SteamClient.BrowserView.CreatePopup']=()=>{const v={};return new Proxy(v,{get:(t,k)=>typeof k==='symbol'||k==='then'?undefined:t[k]??=(...a)=>k==='on'||k==='off'?undefined:Promise.resolve(undefined)})};
window.SteamClient=mk('SteamClient');window.__mk=mk})();
