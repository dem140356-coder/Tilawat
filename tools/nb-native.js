/* Android (Capacitor) bridge: background playback service, notification controls,
   CORS-free downloads, back button, file save/share, settings card. No-op in a normal browser. */
(function(){
"use strict";
const C=window.Capacitor;
const NB=window.NB={on:false};
try{NB.on=!!(C&&C.isNativePlatform&&C.isNativePlatform());}catch(e){}
if(!NB.on)return;
const PL=C.Plugins||{};
const BG=PL.BgAudio,APP=PL.App,FS=PL.Filesystem,SH=PL.Share,HTTP=PL.CapacitorHttp;
document.documentElement.classList.add("native");
try{OFF.standalone=true;}catch(e){}

/* ---------- 1) Background playback ---------- */
const media=()=>{const l=[[LA,"Lehja library"],[NA,"Naat"]];try{if(typeof CT!=="undefined"&&CT.a)l.push([CT.a,"Qiraat check"]);}catch(e){}return l;};
let lastKey="",stopT=0,permAsked=false,lastGeneric=null;
function isPlayingAny(){return media().some(x=>x[0]&&!x[0].paused&&!x[0].ended);}
function nbSync(){
  if(!BG)return;
  const eng=!!P.on,any=isPlayingAny();
  if(!eng&&!any){
    if(!stopT)stopT=setTimeout(()=>{stopT=0;if(!P.on&&!isPlayingAny()&&lastKey){lastKey="";BG.stop().catch(()=>{});}},2500);
    return;
  }
  clearTimeout(stopT);stopT=0;
  let title,text,playing,skip;
  if(eng){
    const e=P.cur(),c=P.cfg||{};
    if(!e)return;
    title=SURAHS[e.s-1]+" \u00b7 ayat "+e.a;
    text=(showQ()?rn(e.r||c.reciter):"Tilawat")+(c.label?" \u00b7 "+c.label:"");
    playing=!P.paused;skip=true;
  }else{
    const cur=media().find(x=>x[0]&&!x[0].paused);
    title=(cur?cur[1]:"Audio");text="Tilawat aur Hifz";playing=true;skip=false;
  }
  const key=[eng,title,text,playing,skip].join("|");
  if(key===lastKey)return;
  lastKey=key;
  const go=()=>BG.update({title,text,playing,skip}).catch(()=>{});
  if(!permAsked){permAsked=true;BG.requestNotif().then(go,go);}else go();
}
(function hook(){
  const t=P.tick;
  P.tick=function(){const r=t.apply(this,arguments);try{nbSync();}catch(e){}return r;};
  ["play","pause","ended","emptied"].forEach(ev=>document.addEventListener(ev,e=>{
    const t=e.target;
    if(t instanceof HTMLMediaElement){if(ev==="play"&&media().some(x=>x[0]===t))lastGeneric=t;setTimeout(()=>{try{nbSync();}catch(err){}},0);}
  },true));
})();
function genericToggle(force){
  const pl=media().find(x=>x[0]&&!x[0].paused);
  if(pl&&force!=="play")pl[0].pause();
  else if(!pl&&lastGeneric&&force!=="pause")lastGeneric.play().catch(()=>{});
}
if(BG&&BG.addListener)BG.addListener("action",ev=>{
  const a=ev&&ev.action;
  try{
    if(P.on){
      if(a==="next")P.next();
      else if(a==="prev")P.prev();
      else if(a==="stop")P.stop();
      else if(a==="play"){if(P.paused)P.toggle();}
      else if(a==="pause"){if(!P.paused)P.toggle();}
      else P.toggle();
    }else{
      if(a==="stop"){media().forEach(x=>{try{x[0].pause();}catch(e){}});}
      else genericToggle(a==="play"||a==="pause"?a:undefined);
    }
  }catch(e){console.error(e);}
});

/* ---------- 2) Android back button ---------- */
if(APP&&APP.addListener)APP.addListener("backButton",()=>{
  const sh=document.getElementById("sheet");
  if(sh&&sh.classList.contains("show")){closeSheet();return;}
  if(typeof tab!=="undefined"&&tab!=="home"){
    const b=document.querySelector('#nav [data-tab="home"]');
    if(b){b.click();}else{tab="home";render();window.scrollTo(0,0);}
    return;
  }
  if(APP.minimizeApp)APP.minimizeApp();else if(APP.exitApp)APP.exitApp();
});

/* ---------- 3) Downloads that work offline: native HTTP fallback when CORS blocks fetch ---------- */
const nativeHosts=new Set();
const _fetch=window.fetch.bind(window);
function b64ToBytes(b){const s=atob(b),n=s.length,u=new Uint8Array(n);for(let i=0;i<n;i++)u[i]=s.charCodeAt(i);return u;}
async function viaNative(url,method,init){
  const bin=/\.(mp3|ogg|m4a|wav|aac|png|jpe?g|webp)(\?|$)/i.test(url);
  const r=await HTTP.request({url,method,responseType:bin?"arraybuffer":"text",connectTimeout:20000,readTimeout:90000});
  let body=r.data;
  if(bin&&typeof body==="string")body=b64ToBytes(body);
  else if(!bin&&body!=null&&typeof body!=="string")body=JSON.stringify(body);
  const st=r.status||200,noBody=st===204||st===205||st===304||method==="HEAD";
  return new Response(noBody?null:body,{status:st,headers:r.headers||{}});
}
if(HTTP&&HTTP.request){
  window.fetch=async function(input,init){
    const url=typeof input==="string"?input:(input&&input.url)||"";
    const method=((init&&init.method)||(input&&input.method)||"GET").toUpperCase();
    if(!/^https?:\/\//i.test(url)||url.indexOf(location.origin)===0||(method!=="GET"&&method!=="HEAD"))return _fetch(input,init);
    let host="";try{host=new URL(url).host;}catch(e){}
    if(nativeHosts.has(host)){return viaNative(url,method,init);}
    try{return await _fetch(input,init);}
    catch(err){
      if(init&&init.signal&&init.signal.aborted)throw err;
      try{const r=await viaNative(url,method,init);nativeHosts.add(host);return r;}catch(e2){throw err;}
    }
  };
}

/* ---------- 4) Saving files (backup, naat, ayat image): blob downloads don't work in WebView -> Share sheet ---------- */
async function nbSave(url,name){
  try{
    const b=await(await _fetch(url)).blob();
    const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(",")[1]||"");r.onerror=()=>rej(r.error);r.readAsDataURL(b);});
    const safe=String(name||"file").replace(/[^\w.\-\u0600-\u06FF]+/g,"_");
    const w=await FS.writeFile({path:safe,data:b64,directory:"CACHE"});
    await SH.share({title:name,dialogTitle:"Save / Share",url:w.uri});
  }catch(e){if(!(e&&/cancel/i.test(String(e.message||e))))toast("File save nahi ho saki.");}
}
if(FS&&SH){
  const _ac=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download&&/^blob:/.test(this.href)){nbSave(this.href,this.download);return;}
    return _ac.apply(this,arguments);
  };
}

/* ---------- 5) Settings: background card, hide browser-only (PWA) bits ---------- */
function nbDecorate(){
  if(typeof tab==="undefined"||tab!=="prog")return;
  const v=document.getElementById("view");if(!v)return;
  v.querySelectorAll(".off-row").forEach(r=>{if(/Chrome App Install|PWA Offline Files|Poora Offline HTML/.test(r.textContent||""))r.style.display="none";});
  v.querySelectorAll("details").forEach(d=>{if(/Chrome mein Offline App/.test(d.textContent||""))d.style.display="none";});
  const first=v.querySelector(".card h2");
  if(first&&/Chrome Online/.test(first.textContent)){
    first.textContent="Offline download";
    const p=first.parentElement.querySelector("p.mute");
    if(p)p.textContent="Quran text aur audio phone ke andar mehfooz ho jati hai, phir bina internet ke chalti hai.";
  }
  if(!v.querySelector("#nbcard")&&BG){
    const card=document.createElement("div");card.className="card";card.id="nbcard";
    card.innerHTML=`<h2>Background mein tilawat</h2>
      <p class="mute" style="margin-top:0">Screen band ho ya doosri app khuli ho, tilawat chalti rehti hai. Notification, lock screen aur Bluetooth/headset ke buttons se roko, chalao, agli ya pichli ayat.</p>
      <div class="off-row"><span>Battery restriction<br><span class="mute" id="nbbat" style="font-size:.8rem">check ho raha hai...</span></span><button class="sm" data-nb="bat">Theek karein</button></div>
      <div class="off-row"><span>Notification ki ijazat</span><button class="sm" data-nb="notif">Ijazat dein</button></div>
      <p class="mute" style="font-size:.8rem;margin-bottom:0">Agar phir bhi tilawat ruk jaye (Xiaomi, Oppo, Vivo, Samsung): Settings, Apps, Tilawat, Battery mein Unrestricted chunein aur Auto-start chalu karein.</p>`;
    const h1=v.querySelector("h1");if(h1)h1.after(card);else v.prepend(card);
    BG.batteryExempt({ask:false}).then(r=>{const el=document.getElementById("nbbat");if(el)el.textContent=r&&r.ignoring?"Theek hai, koi rukawat nahi":"Abhi restricted hai, isay hata dein";}).catch(()=>{});
  }
}
if(typeof render==="function"){
  const _render=render;
  render=function(){const r=_render.apply(this,arguments);try{nbDecorate();}catch(e){}return r;};
}
document.addEventListener("click",e=>{
  const el=e.target.closest&&e.target.closest("[data-nb]");if(!el||!BG)return;
  if(el.dataset.nb==="bat")BG.batteryExempt({ask:true}).then(r=>toast(r&&r.ignoring?"Battery restriction pehle se hata hui hai.":"Screen par 'Allow' dabayein.")).catch(()=>{});
  if(el.dataset.nb==="notif")BG.requestNotif().then(r=>toast(r&&r.granted?"Notification ki ijazat mil gayi.":"Settings, Apps, Tilawat, Notifications se ijazat dein.")).catch(()=>{});
});
})();
