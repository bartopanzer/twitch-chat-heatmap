// ==UserScript==
// @name         ChatMap for Twitch VODs
// @namespace    https://github.com/bartopanzer/twitch-chat-heatmap
// @version      0.3.1
// @description  Chat activity heatmap for Twitch VODs to find key moments, with time range selection, local progress saving and optional TXT chat export.
// @author       bartopanzer
// @homepageURL  https://github.com/bartopanzer/twitch-chat-heatmap
// @supportURL   https://github.com/bartopanzer/twitch-chat-heatmap/issues
// @match        https://www.twitch.tv/*
// @run-at       document-start
// @grant        none
// @license      MIT
// ==/UserScript==
/*
ChatMap for Twitch VODs 0.3.1

Draws a chat activity heatmap under the seek bar of a Twitch VOD, saves
progress locally and can export the chat as a TXT log. You can load the
whole VOD or only a time range; ranges loaded later are added to the saved
progress.

Requests go only to Twitch's GraphQL endpoint; no remote libraries or
external servers. Session headers are held temporarily in memory and never
written to the local database, exports or the info panel. Progress and
message IDs are stored in IndexedDB.
Chat export defaults to NO. If enabled, subsequently fetched chat text and
usernames are saved locally. Turning it off stops new text collection; it
does not erase text already saved. Reset deletes this VOD's local records.
Enable it before a fresh scan: previously counted messages cannot be
reconstructed from IDs alone. Export can be partial.
Browser storage is origin-scoped, not a private encrypted vault.

Loading uses up to four workers, adaptive slowdown and bounded retries.
Progress is checkpointed every few thousand messages, with a short pause.
When you resume, unfinished intervals restart a few seconds before where
they stopped, using a fresh time-based request instead of an old cursor;
duplicates are ignored. If Twitch rejects the page cursors of an interval,
that interval continues second by second with time-based requests; a single
second holding more messages than one page may then be partial.
Twitch may reject requests; complete retrieval is not guaranteed. 100%
describes interval traversal according to received responses, not an
independent audit of the chat or the exported text.
The panel background is a faint animation drawn by the script itself
(no image or network file); it is disabled when the browser asks for
reduced motion.
Unofficial, not affiliated with Twitch. Not a firewall.
*/
(function(){
'use strict';
if(window.__BP_VOD_CHATMAP)return;window.__BP_VOD_CHATMAP=true;
const VER='0.3.1',API='https://gql.twitch.tv/gql',CLIENT='kimne78kx3ncx6brgo4mv6wki5h1ko';
const FEEDBACK_URL='https://greasyfork.org/it/scripts/603809-twitch-vod-chatmap';
const GITHUB_URL='https://github.com/bartopanzer/twitch-chat-heatmap/issues';
const KEEP=['client-id','client-integrity','authorization','x-device-id','client-session-id','client-version','accept-language'];
// rewind: seconds re-read on resume. checkpoint: new messages between forced saves.
// breatheEvery/breatheMs: a short pause after that many new messages.
const CFG={parallel:4,delay:500,maxTasks:12000,maxRequests:60000,rewind:30,checkpoint:2000,breatheEvery:5000,breatheMs:3000};
const nativeFetch=window.fetch;
let headers=null,hash='b70a3591ff0f4e0313d126c6a1502d79a1c02baebb288227c582044aa76adf6a';
let state=null,panel=null,els={},collapsed=false,copyMsg='',mx=null;
try{collapsed=localStorage.getItem('bpcm-collapsed')==='1';}catch(_){}
// Interface language: English by default; browser language only if enabled from the panel.
const BROWSER=(navigator.language||'en').slice(0,2).toLowerCase();
let langPref='en';try{langPref=localStorage.getItem('bpcm-lang')==='auto'?'auto':'en';}catch(_){}
const EN={export:'export:',range:'range:',end:'end',lang:'language:',yes:'yes',no:'no',load:'load',resume:'resume',loading:'loading',complete:'complete',opening:'opening',pause:'pause',exportBtn:'export',exporting:'exporting',reset:'reset',msgs:'msgs',info:'info',support:'Support me by rating the script',report:'To report a problem, press copy and send it with your report.',copy:'copy',copied:'copied',failed:'copy failed',confirm:'Delete all local progress and saved chat text for this VOD?',saveFail:'local saving failed, progress is only held in memory'};
const I18N={
 it:{name:'Italiano',export:'esportazione:',range:'intervallo:',end:'fine',lang:'lingua:',yes:'sì',no:'no',load:'carica',resume:'riprendi',loading:'carico',complete:'completo',opening:'apertura',pause:'pausa',exportBtn:'esporta',exporting:'esporto',reset:'azzera',msgs:'msg',info:'info',support:'Supportami votando lo script',report:'Per segnalare un problema premi copia e invialo con la segnalazione.',copy:'copia',copied:'copiato',failed:'copia non riuscita',confirm:'Eliminare tutti i progressi locali e il testo chat salvato per questo VOD?',saveFail:'salvataggio locale non riuscito, i progressi restano solo in memoria'},
 es:{name:'Español',export:'exportar:',range:'rango:',end:'fin',lang:'idioma:',yes:'sí',no:'no',load:'cargar',resume:'reanudar',loading:'cargando',complete:'completo',opening:'abriendo',pause:'pausa',exportBtn:'exportar',exporting:'exportando',reset:'reiniciar',msgs:'msj',info:'info',support:'Apóyame valorando el script',report:'Para informar de un problema pulsa copiar y envíalo con tu informe.',copy:'copiar',copied:'copiado',failed:'error al copiar',confirm:'¿Eliminar todo el progreso local y el texto del chat guardado de este VOD?',saveFail:'error al guardar localmente, el progreso solo está en memoria'},
 fr:{name:'Français',export:'export :',range:'plage :',end:'fin',lang:'langue :',yes:'oui',no:'non',load:'charger',resume:'reprendre',loading:'chargement',complete:'terminé',opening:'ouverture',pause:'pause',exportBtn:'exporter',exporting:'export',reset:'réinitialiser',msgs:'msg',info:'infos',support:'Soutenez-moi en notant le script',report:'Pour signaler un problème, appuyez sur copier et envoyez-le avec votre signalement.',copy:'copier',copied:'copié',failed:'échec de la copie',confirm:'Supprimer toute la progression locale et le texte du chat enregistré pour cette VOD ?',saveFail:'échec de la sauvegarde locale, la progression reste en mémoire'},
 de:{name:'Deutsch',export:'Export:',range:'Bereich:',end:'Ende',lang:'Sprache:',yes:'ja',no:'nein',load:'laden',resume:'fortsetzen',loading:'lädt',complete:'fertig',opening:'öffnet',pause:'Pause',exportBtn:'exportieren',exporting:'exportiert',reset:'zurücksetzen',msgs:'Nachr.',info:'Info',support:'Unterstütze mich mit einer Bewertung des Skripts',report:'Um ein Problem zu melden, drücke Kopieren und sende es mit deiner Meldung.',copy:'kopieren',copied:'kopiert',failed:'Kopieren fehlgeschlagen',confirm:'Alle lokalen Fortschritte und gespeicherten Chattexte dieses VODs löschen?',saveFail:'Lokales Speichern fehlgeschlagen, Fortschritt nur im Speicher'},
 pt:{name:'Português',export:'exportar:',range:'intervalo:',end:'fim',lang:'idioma:',yes:'sim',no:'não',load:'carregar',resume:'retomar',loading:'a carregar',complete:'concluído',opening:'a abrir',pause:'pausa',exportBtn:'exportar',exporting:'a exportar',reset:'repor',msgs:'msg',info:'info',support:'Apoia-me avaliando o script',report:'Para reportar um problema, prime copiar e envia-o com o teu relatório.',copy:'copiar',copied:'copiado',failed:'falha ao copiar',confirm:'Eliminar todo o progresso local e o texto do chat guardado deste VOD?',saveFail:'falha ao guardar localmente, o progresso fica só em memória'}
};
const t=k=>(langPref==='auto'&&I18N[BROWSER]&&I18N[BROWSER][k])||EN[k]||k;
const videoId=()=>(location.pathname.match(/^\/videos\/(\d+)(?:\/|$)/)||[])[1]||null;
let previousVideo=videoId();
const abortError=()=>new DOMException('Cancelled','AbortError');
function check(s,job){if(state!==s||s.job!==job||job.signal.aborted)throw abortError();}
function sleep(ms,signal){return new Promise((resolve,reject)=>{
 if(signal.aborted)return reject(abortError());
 const cancel=()=>{clearTimeout(timer);reject(abortError());};
 const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);
 signal.addEventListener('abort',cancel,{once:true});
});}
// Observe only the exact Twitch GraphQL endpoint. Never log header values.
window.fetch=function(input,init){
 try{
  const raw=typeof input==='string'?input:input instanceof URL?input.href:input&&input.url;
  if(raw&&new URL(raw,location.href).href===API){
   const h=new Headers((init&&init.headers)||(input instanceof Request?input.headers:undefined));
   if(h.get('client-integrity')){const selected={};KEEP.forEach(k=>{const v=h.get(k);if(v)selected[k]=v;});headers=selected;}
   if(init&&typeof init.body==='string'&&init.body.includes('VideoCommentsByOffsetOrCursor'))for(const op of [].concat(JSON.parse(init.body))){
    const v=op.extensions&&op.extensions.persistedQuery&&op.extensions.persistedQuery.sha256Hash;
    if(op.operationName==='VideoCommentsByOffsetOrCursor'&&/^[a-f0-9]{64}$/i.test(v||''))hash=v;
   }
  }
 }catch(_){}
 return nativeFetch.apply(this,arguments);
};
async function gql(s,job,body){
 check(s,job);if(s.cooldown>Date.now())await sleep(s.cooldown-Date.now(),job.signal);check(s,job);const controller=new AbortController();let timedOut=false;
 const cancel=()=>controller.abort();job.signal.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(()=>{timedOut=true;controller.abort();},20000);
 try{
  const response=await nativeFetch.call(window,API,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8',...(headers||{'client-id':CLIENT})},body:JSON.stringify(body),signal:controller.signal});
  if(!response.ok){const e=new Error('Request rejected');e.http=response.status;if(response.status===429){const h=response.headers.get('Retry-After'),seconds=Number(h);e.retryMs=h?(Number.isFinite(seconds)?seconds*1000:Date.parse(h)-Date.now()):30000;}throw e;}
  const result=await response.json();check(s,job);
  if(result.errors?.length){const e=new Error('Twitch GraphQL error');e.integrity=result.errors.some(x=>/integrity/i.test(x.message||''));throw e;}
  if(!result.data)throw new Error('Invalid response');return result.data;
 }catch(e){check(s,job);if(timedOut)throw new Error('Twitch request timed out');throw e;}
 finally{clearTimeout(timer);job.signal.removeEventListener('abort',cancel);}
}
// IndexedDB stores deduplication IDs separately from optional chat text.
let dbPromise;
function database(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open('BP-VOD-ChatMap',1);
  req.onupgradeneeded=()=>{
   const db=req.result;
   db.createObjectStore('progress',{keyPath:'id'});
   const ids=db.createObjectStore('ids',{keyPath:['vod','id']});ids.createIndex('vod','vod');
   const chat=db.createObjectStore('chat',{keyPath:['vod','id']});chat.createIndex('vod','vod');
  };
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(new Error('Local database unavailable'));
 });return dbPromise;
}
function transactionDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(new Error('Local saving failed'));tx.onabort=()=>reject(new Error('Local transaction cancelled'));});}
// Saves run one at a time; a state discarded by reset never writes again.
function save(s){
 if(!s.bins||s.dead)return Promise.resolve();
 s.saveP=(s.saveP||Promise.resolve()).then(()=>writeSave(s));
 return s.saveP;
}
async function writeSave(s){
 if(s.dead)return;
 // Snapshot taken in one synchronous step: counts, tasks and new IDs always match.
 const pending=s.pending.splice(0),text=s.pendingText.splice(0);
 const record={id:s.id,duration:s.duration,bins:Array.from(s.bins),tasks:s.tasks.map(x=>({...x,status:x.status==='busy'?'pending':x.status})),total:s.total,metadata:s.metadata||null};
 try{
  const db=await database(),tx=db.transaction(['progress','ids','chat'],'readwrite'),done=transactionDone(tx);
  tx.objectStore('progress').put(record);
  for(const id of pending)tx.objectStore('ids').put({vod:s.id,id});
  for(const row of text)tx.objectStore('chat').put(row);
  await done;s.unsaved=false;
 }catch(_){s.pending=pending.concat(s.pending);s.pendingText=text.concat(s.pendingText);s.unsaved=true;}
}
async function restore(s){
 try{
  const db=await database(),tx=db.transaction(['progress','ids'],'readonly');
  const progress=tx.objectStore('progress').get(s.id);
  const keys=tx.objectStore('ids').index('vod').getAllKeys(IDBKeyRange.only(s.id));
  const done=transactionDone(tx);await done;
  if(state!==s)return;
  const d=progress.result;
  if(d&&Number.isFinite(d.duration)&&d.duration>0&&Array.isArray(d.bins)&&d.bins.length===Math.ceil(d.duration/60)&&Array.isArray(d.tasks)&&Number.isFinite(d.total)){
   const valid=d.tasks.every(x=>Number.isFinite(x.a)&&Number.isFinite(x.b)&&x.a>=0&&x.b>x.a&&x.b<=d.duration&&['pending','busy','done','blocked'].includes(x.status)&&Number.isInteger(x.depth)&&x.depth>=0&&x.depth<=8);
   if(valid){s.duration=d.duration;s.bins=new Uint32Array(d.bins);s.ids=new Set(keys.result.map(k=>k[1]));s.total=d.total;s.savedTotal=d.total;s.metadata=d.metadata;s.tasks=d.tasks.map(x=>({...x,status:x.status==='busy'?'pending':x.status,cursor:typeof x.cursor==='string'?x.cursor:null}));}
  }
 }catch(_){s.unsaved=true;}
 finally{if(state===s){s.ready=true;render();}}
}
function fresh(skipRestore){
 if(state){state.job?.abort();save(state);detach(state);}
 const s=state={id:videoId(),job:null,running:false,ready:false,duration:0,bins:null,ids:new Set(),tasks:[],total:0,savedTotal:0,breathAt:0,dirty:true,unsaved:false,error:null,requests:0,pending:[],pendingText:[],capture:false,metadata:null,workers:4,wait:500,cooldown:0,exporting:false,fromText:'00:00:00',toText:''};
 if(!skipRestore)s.restoring=restore(s);return s;
}
async function metadata(s,job){
 try{
  const d=await gql(s,job,{query:`query{video(id:"${s.id}"){title createdAt publishedAt lengthSeconds owner{login displayName}}}`});
  check(s,job);if(d.video)s.metadata=d.video;
 }catch(_){check(s,job);}
}
function safeText(v){return String(v??'').replace(/[\r\n]+/g,' ').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');}
function clock(sec){const n=Math.max(0,Math.floor(sec));return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(x=>String(x).padStart(2,'0')).join(':');}
// Time range: empty end means "until the end of the VOD".
function parseTime(txt){
 txt=String(txt||'').trim();if(!txt)return null;
 if(!/^\d+(:\d{1,2}){0,2}$/.test(txt))return NaN;
 const p=txt.split(':').map(Number);
 if(p.slice(1).some(x=>x>59))return NaN;
 return p.reduce((a,x)=>a*60+x,0);
}
function parseRange(s){
 if(!s||!(s.duration>0))return null;
 const f=parseTime(s.fromText),e=parseTime(s.toText);
 if(Number.isNaN(f)||Number.isNaN(e))return {error:'Invalid time. Use HH:MM:SS'};
 const from=f===null?0:f,to=e===null?s.duration:Math.min(e,s.duration);
 if(from>=s.duration)return {error:'Start is beyond the end of the VOD'};
 if(to<=from)return {error:'End must be after start'};
 return {from,to};
}
// Add tasks only for parts of [from,to) that are not already in the saved progress.
function fillGaps(s,from,to){
 const sorted=s.tasks.slice().sort((a,b)=>a.a-b.a),gaps=[];
 let cur=from;
 for(const x of sorted){
  if(x.b<=cur)continue;if(x.a>=to)break;
  if(x.a>cur)gaps.push([cur,Math.min(x.a,to)]);
  cur=Math.max(cur,x.b);if(cur>=to)break;
 }
 if(cur<to)gaps.push([cur,to]);
 for(const [a,b] of gaps){
  const span=b-a,count=Math.min(96,Math.max(1,Math.ceil(span/900)));
  const bounds=Array.from({length:count+1},(_,i)=>i===0?a:i===count?b:Math.floor(a+span*i/count));
  bounds.slice(0,-1).forEach((x,i)=>{if(bounds[i+1]>x)s.tasks.push({a:x,b:bounds[i+1],depth:0,status:'pending',cursor:null});});
 }
 s.tasks.sort((x,y)=>x.a-y.a);
}
// On resume, unfinished intervals drop their old cursor and restart a few seconds earlier.
function rewindTasks(s,inRange){
 for(const x of s.tasks){
  if(x.status==='pending'&&inRange(x)&&Number.isFinite(x.at)&&x.at>x.a){
   x.cursor=null;x.start=Math.max(x.a,Math.floor(x.at-CFG.rewind));
  }
 }
}
function loadedRanges(s){
 const out=[];
 for(const x of s.tasks.filter(x=>x.status==='done').sort((a,b)=>a.a-b.a)){
  const last=out[out.length-1];
  if(last&&x.a<=last[1]+1)last[1]=Math.max(last[1],x.b);else out.push([x.a,x.b]);
 }
 return out;
}
function covered(s,from,to){
 let n=0;for(const x of s.tasks)if(x.status==='done')n+=Math.max(0,Math.min(x.b,to)-Math.max(x.a,from));
 return n;
}
async function exportChat(s){
 if(s.running||s.exporting||!s.ready)return;
 s.exporting=true;render();
 try{
  await save(s);const db=await database();
  const tx=db.transaction('chat','readonly'),done=transactionDone(tx),req=tx.objectStore('chat').index('vod').getAll(IDBKeyRange.only(s.id));
  await done;const rows=req.result.sort((a,b)=>a.offset-b.offset||a.id.localeCompare(b.id));
  if(!rows.length){s.error='No chat text saved. Select YES before starting a fresh scan.';return;}
  const m=s.metadata||{},ranges=loadedRanges(s),complete=ranges.length===1&&ranges[0][0]<=1&&ranges[0][1]>=s.duration-1;
  const lines=[
   'ChatMap for Twitch VODs '+VER+' — Chat export',
   'VOD URL: https://www.twitch.tv/videos/'+s.id,
   'VOD ID: '+s.id,
   'Channel: '+safeText(m.owner?.displayName||m.owner?.login||'Unavailable'),
   'Title: '+safeText(m.title||'Unavailable'),
   'Live start (UTC): Unavailable — VOD creation time is not assumed to be the live start.',
   'VOD created (UTC): '+safeText(m.createdAt||'Unavailable'),
   'VOD published (UTC): '+safeText(m.publishedAt||'Unavailable'),
   'VOD duration: '+clock(s.duration),
   'Exported (UTC): '+new Date().toISOString(),
   'Loaded intervals: '+(ranges.length?ranges.slice(0,12).map(r=>clock(r[0])+'-'+clock(r[1])).join(', ')+(ranges.length>12?', ...':''):'None'),
   'Map traversal: '+(complete?'Complete according to API responses':'Partial'),
   'Text coverage: Not independently verified; only text fetched while export was YES is included.',
   'Saved text messages: '+rows.length,
   'Timestamp format: [HH:MM:SS] relative to the VOD, not wall-clock time.',
   '',...rows.map(r=>'['+clock(r.offset)+'] '+safeText(r.user)+': '+safeText(r.text))
  ];
  const blob=new Blob(['\ufeff',lines.join('\r\n'),'\r\n'],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Twitch-VOD-'+s.id+'-chat.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 }catch(_){s.error='Chat export failed. Storage or browser memory may be insufficient.';}
 finally{s.exporting=false;render();}
}
// Deletes this VOD's records with one range delete per store (fast even with huge chats).
async function clearVod(s){
 const db=await database(),tx=db.transaction(['progress','ids','chat'],'readwrite'),done=transactionDone(tx);
 tx.objectStore('progress').delete(s.id);
 try{
  const range=IDBKeyRange.bound([s.id],[s.id,[]]);
  tx.objectStore('ids').delete(range);tx.objectStore('chat').delete(range);
 }catch(_){
  for(const name of ['ids','chat']){
   const req=tx.objectStore(name).index('vod').openCursor(IDBKeyRange.only(s.id));
   req.onsuccess=()=>{const c=req.result;if(c){c.delete();c.continue();}};
  }
 }
 await done;
}
// Reset: the panel and the heatmap go to zero immediately, then local data is deleted.
async function resetVod(s){
 s.dead=true;s.job?.abort();s.running=false;s.pending=[];s.pendingText=[];
 detach(s);
 const n=fresh(true);render();
 let failed=false;
 try{await s.saveP;await clearVod(s);}catch(_){failed=true;}
 if(state!==n)return;
 n.restoring=restore(n);
 if(failed)n.error='Reset failed';
}
async function duration(s,job){
 const video=document.querySelector('video');if(video&&Number.isFinite(video.duration)&&video.duration>0)return video.duration;
 try{const d=await gql(s,job,{query:`query{video(id:"${s.id}"){lengthSeconds}}`});if(d.video&&Number.isFinite(d.video.lengthSeconds)&&d.video.lengthSeconds>0)return d.video.lengthSeconds;}catch(e){check(s,job);if(e.http===429)throw e;}
 for(let i=0;i<20;i++){check(s,job);const v=document.querySelector('video');if(v&&Number.isFinite(v.duration)&&v.duration>0)return v.duration;await sleep(500,job.signal);}
 throw new Error('Start playback to read the VOD duration');
}
// Time-based fallback: when page cursors are unusable, continue from the last second seen.
// Returns true when the interval is finished. A second is never retried twice.
function walkNext(t,lastSeen){
 const prev=Math.floor(t.start??t.a);
 let next=Number.isFinite(lastSeen)?Math.floor(lastSeen):prev;
 if(next<=prev){next=prev+1;t.skips=(t.skips||0)+1;}
 t.walk=true;t.cursor=null;
 if(next>=t.b)return true;
 t.start=next;return false;
}
async function work(s,job,t){
 t.status='busy';let burst=0;
 try{
  step:while(true){
   check(s,job);
   const cursorUsed=t.cursor;let data;
   for(let attempt=0;;attempt++){
    if(s.requests>=CFG.maxRequests)throw new Error('Request limit reached; resume later');s.requests++;
    try{
     data=await gql(s,job,{operationName:'VideoCommentsByOffsetOrCursor',variables:{videoID:s.id,...(t.cursor?{cursor:t.cursor}:{contentOffsetSeconds:Math.floor(t.start??t.a)})},extensions:{persistedQuery:{version:1,sha256Hash:hash}}});break;
    }catch(e){
     check(s,job);
     if(e.http===429){s.workers=Math.max(1,Math.floor(s.workers/2));s.wait=Math.min(8000,s.wait*2);s.cooldown=Math.max(s.cooldown||0,Date.now()+Math.max(30000,Math.min(300000,e.retryMs||30000)));if(attempt>=1)throw new Error('Twitch rate limit: pause and resume later');await sleep(s.cooldown-Date.now(),job.signal);continue;}
     if(e.integrity){
      if(!cursorUsed){t.status='blocked';throw new Error('Twitch also rejected a time-based request');}
      // Cursor rejected: keep going by time instead of splitting the interval.
      if(walkNext(t,t.at)){t.status='done';return;}
      continue step;
     }
     if(attempt>=1)throw e;await sleep(1500,job.signal);
    }
   }
   check(s,job);
   const comments=data.video?.comments;if(!comments)throw new Error('VOD chat unavailable');
   const edges=comments.edges||[],more=!!comments.pageInfo?.hasNextPage;
   let cursor=null,reached=false,lastSeen=NaN;
   for(const edge of edges){
    cursor=edge.cursor||cursor;
    const n=edge.node,offset=n?.contentOffsetSeconds;
    if(Number.isFinite(offset)&&!(lastSeen>=offset))lastSeen=offset;
    if(!Number.isFinite(offset)||offset<t.a)continue;
    if(offset>=t.b){reached=true;continue;}
    if(typeof n.id!=='string'||!n.id)throw new Error('Message IDs missing; loading paused to prevent duplicates');
    if(!(t.at>=offset))t.at=offset;
    if(!s.ids.has(n.id)){s.ids.add(n.id);s.pending.push(n.id);s.bins[Math.min(Math.floor(offset/60),s.bins.length-1)]++;s.total++;s.dirty=true;}
    if(s.capture&&n.message&&Array.isArray(n.message.fragments)){
     s.pendingText.push({vod:s.id,id:n.id,offset,user:n.commenter?.displayName||n.commenter?.login||'[unknown]',text:n.message.fragments.map(f=>typeof f.text==='string'?f.text:'').join('')});
    }
   }
   // Checkpoint: save without waiting, so a stall never loses more than a few thousand messages.
   if(s.total-s.savedTotal>=CFG.checkpoint){s.savedTotal=s.total;save(s);}
   if(reached||!more){t.status='done';t.cursor=null;return;}
   if(t.walk||!cursor||cursor===t.cursor){
    if(walkNext(t,lastSeen)){t.status='done';return;}
   }else t.cursor=cursor;
   if(++burst>=8){t.status='pending';return;}
   render();await sleep(s.wait,job.signal);
  }
 }finally{if(t.status==='busy')t.status='pending';}
}
async function run(s){
 if(s.running||!s.ready||s.exporting)return;
 const job=new AbortController();s.job=job;s.running=true;s.error=null;s.requests=0;s.breathAt=s.total;
 s.tasks.forEach(x=>{if(x.status==='blocked')x.status='pending';});render();
 try{
  if(!headers){const until=Date.now()+3000;while(!headers&&Date.now()<until){check(s,job);await sleep(200,job.signal);}}
  if(!s.metadata)await metadata(s,job);
  if(!s.bins){
   s.duration=await duration(s,job);check(s,job);s.bins=new Uint32Array(Math.ceil(s.duration/60));s.tasks=[];
  }
  const range=parseRange(s);
  if(range.error)throw new Error(range.error);
  fillGaps(s,range.from,range.to);
  const inRange=x=>x.b>range.from&&x.a<range.to;
  rewindTasks(s,inRange);
  while(true){
   check(s,job);const batch=s.tasks.filter(x=>x.status==='pending'&&inRange(x)).slice(0,s.workers);if(!batch.length)break;
   const results=await Promise.allSettled(batch.map(x=>work(s,job,x)));
   check(s,job);s.savedTotal=s.total;await save(s);render();
   const failure=results.find(r=>r.status==='rejected');if(failure)throw failure.reason;
   await sleep(s.wait,job.signal);
   if(s.total-s.breathAt>=CFG.breatheEvery){s.breathAt=s.total;await sleep(CFG.breatheMs,job.signal);}
  }
  s.running=false;s.error=s.tasks.some(x=>inRange(x)&&x.status!=='done')?'Partial map: some intervals could not be completed':null;
 }catch(e){
  if(state!==s||s.job!==job||job.signal.aborted)return;
  job.abort();s.running=false;s.error=e.message;
 }finally{
  if(state===s&&s.job===job){s.tasks.forEach(x=>{if(x.status==='busy')x.status='pending';});save(s);render();}
 }
}
function suspend(){if(!state)return;state.job?.abort();state.running=false;state.error=null;state.tasks.forEach(x=>{if(x.status==='busy')x.status='pending';});save(state);render();}
function detach(s){s.wrap?.remove();s.tip?.remove();s.wrap=null;s.tip=null;}
function draw(s){
 const bar=document.querySelector('[data-a-target="player-seekbar"]');if(!bar||!s.bins)return;
 if(!s.wrap){
  s.wrap=document.createElement('div');s.canvas=document.createElement('canvas');s.tip=document.createElement('div');
  Object.assign(s.wrap.style,{position:'absolute',left:'0',top:'100%',width:'100%',height:'12px',padding:'3px 0',boxSizing:'border-box',zIndex:'5'});
  Object.assign(s.canvas.style,{display:'block',width:'100%',height:'6px',pointerEvents:'none',imageRendering:'pixelated'});
  Object.assign(s.tip.style,{position:'absolute',top:'calc(100% + 15px)',background:'#18181b',color:'#fff',padding:'3px 6px',font:'11px monospace',pointerEvents:'none',display:'none',whiteSpace:'nowrap',zIndex:'6'});
  s.wrap.append(s.canvas);
  s.wrap.addEventListener('mousemove',e=>{
   const r=s.wrap.getBoundingClientRect();if(!r.width)return;const x=Math.max(0,Math.min(.9999,(e.clientX-r.left)/r.width));
   const i=Math.min(s.bins.length-1,Math.floor(x*s.duration/60));
   const a=i*60,b=Math.min(s.duration,a+60),complete=covered(s,a,b)>=b-a-.5;
   s.tip.textContent=`${Math.floor(i/60)}:${String(i%60).padStart(2,'0')} · ${s.bins[i].toLocaleString('en-US')} messages${complete?'':' (partial)'}`;
   s.tip.style.display='block';s.tip.style.left=Math.max(0,Math.min(x*r.width-s.tip.offsetWidth/2,r.width-s.tip.offsetWidth))+'px';
  });s.wrap.addEventListener('mouseleave',()=>s.tip.style.display='none');s.dirty=true;
 }
 if(getComputedStyle(bar).position==='static')bar.style.position='relative';
 if(!bar.contains(s.wrap)){bar.append(s.wrap,s.tip);s.dirty=true;}
 if(!s.dirty)return;
 const nz=Array.from(s.bins).filter(x=>x>0).sort((a,b)=>a-b),norm=nz.length?nz[Math.min(nz.length-1,Math.floor(nz.length*.98))]:1;
 s.canvas.width=s.bins.length;s.canvas.height=1;const ctx=s.canvas.getContext('2d');if(!ctx)return;
 const img=ctx.createImageData(s.bins.length,1);
 s.bins.forEach((n,i)=>{const v=Math.min(1,n/norm);img.data.set(n?[Math.round(90+165*v),Math.round(220-116*v),Math.round(198-91*v),255]:[0,0,0,90],i*4);});ctx.putImageData(img,0,0);s.dirty=false;
}
// ---------- Terminal-style panel ----------
const CSS=`
.bpcm{position:absolute;right:8px;bottom:8px;z-index:30;box-sizing:border-box;width:min(360px,calc(100% - 16px));max-height:calc(100% - 16px);overflow:auto;padding:8px 12px 9px;background:rgba(10,12,11,.93);color:#d4dcd6;border:1px solid #2d3a32;border-radius:6px;font:14px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;text-align:left;letter-spacing:0}
.bpcm.float{position:fixed;right:16px;bottom:20px;z-index:2147483647;width:min(360px,calc(100vw - 32px));max-height:70vh}
.bpcm *{box-sizing:border-box}
.bpcm>*:not(.mx){position:relative;z-index:1}
.bpcm .mx{position:absolute;left:0;top:0;z-index:0;pointer-events:none;opacity:.3}
.bpcm button{margin:0;padding:0 2px;background:none;border:0;border-radius:2px;color:#7ee787;font:inherit;cursor:pointer}
.bpcm button:hover:not(:disabled){text-decoration:underline}
.bpcm button:disabled{color:#56635b;cursor:default}
.bpcm button:focus-visible,.bpcm summary:focus-visible,.bpcm a:focus-visible{outline:1px solid #7ee787;outline-offset:1px}
.bpcm .tog{padding:0 8px;border:1px solid #3a4a40;border-radius:4px;line-height:1.35}
.bpcm .tog:hover:not(:disabled){border-color:#7ee787;text-decoration:none}
.bpcm .tog:disabled{border-color:#2a3530}
.bpcm .tog.on{background:#7ee787;border-color:#7ee787;color:#0a0c0b}
.bpcm input{width:9ch;margin:0;padding:0 2px;background:transparent;border:0;border-bottom:1px solid #3a4a40;border-radius:0;color:#d4dcd6;font:inherit;text-align:center}
.bpcm input::placeholder{color:#6f7c74}
.bpcm input:disabled{color:#56635b}
.bpcm input:focus{outline:none;border-bottom-color:#7ee787}
.bpcm .bar{display:flex;justify-content:space-between;align-items:baseline;width:100%;padding:0 0 5px;border-bottom:1px solid #2d3a32;margin-bottom:2px}
.bpcm .bar:hover:not(:disabled){text-decoration:none}
.bpcm .ttl{color:#7ee787;font-weight:700;letter-spacing:.3px}
.bpcm .cur{display:inline-block;width:.6em;height:1em;margin-left:3px;vertical-align:-2px;background:#7ee787}
@media (prefers-reduced-motion:no-preference){.bpcm .cur{animation:bpcm-blink 1.1s steps(1) infinite}}
@keyframes bpcm-blink{50%{opacity:0}}
.bpcm .ver{color:#8a978f;font-weight:400}
.bpcm .row{margin-top:5px}
.bpcm .dim{color:#8a978f}
.bpcm .err{color:#ffa198;margin-top:4px;overflow-wrap:anywhere}
.bpcm .btns{display:flex;flex-wrap:wrap;gap:2px 10px;margin-top:7px}
.bpcm details{margin-top:8px;border-top:1px solid #2d3a32;padding-top:6px}
.bpcm summary{cursor:pointer;color:#a3b0a8}
.bpcm .links{display:flex;gap:14px;margin:6px 0 2px}
.bpcm a{color:#7ee787}
.bpcm .note1{color:#d9a45a}
.bpcm .note2{color:#c98a5b}
.bpcm pre{margin:6px 0;font:inherit;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;color:#a3b0a8}
.bpcm [hidden]{display:none!important}
`;
const E=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function diag(){
 const s=state,r=parseRange(s),done=s?s.tasks.filter(x=>x.status==='done').length:0,blocked=s?s.tasks.filter(x=>x.status==='blocked').length:0,walking=s?s.tasks.filter(x=>x.walk&&x.status!=='done').length:0,skips=s?s.tasks.reduce((n,x)=>n+(x.skips||0),0):0;
 return ['Version: '+VER,'VOD: '+(s?.id||'-'),'Running: '+(s?.running?'yes':'no'),'Range: '+(r&&!r.error?clock(r.from)+'-'+clock(r.to):'-'),'Intervals: '+done+'/'+(s?.tasks.length||0)+(blocked?' ('+blocked+' blocked)':'')+(walking?' ('+walking+' by time)':''),'Messages: '+(s?.total||0)+(skips?' ('+skips+' crowded seconds may be partial)':''),'Chat export: '+(s?.capture?'yes':'no'),'Language: '+(langPref==='auto'?BROWSER:'en'),'Local saving: '+(s?.unsaved?'failed':'ok'),'Last error: '+(s?.error||'none'),'Browser: '+navigator.userAgent.replace(/Mozilla\/5\.0 /,'').slice(0,90)].join('\n');
}
function setLang(v){langPref=v;try{localStorage.setItem('bpcm-lang',v);}catch(_){}render();}
// Faint "matrix rain" drawn on a canvas inside the panel: no image file, no network.
const MX={size:14,fps:12,chars:'01ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄ23456789'};
function startMatrix(){
 const reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(reduce)return;
 const c=E('canvas','mx');c.setAttribute('aria-hidden','true');panel.prepend(c);
 const ctx=c.getContext('2d');if(!ctx)return;
 mx={c,ctx,w:0,h:0,drops:[],last:0,raf:0,active:false};
 document.addEventListener('visibilitychange',updateMatrix);
}
function fitMatrix(){
 const w=panel.clientWidth,h=panel.scrollHeight;
 if(!w||!h||(w===mx.w&&h===mx.h))return;
 mx.w=w;mx.h=h;mx.c.width=w;mx.c.height=h;mx.c.style.width=w+'px';mx.c.style.height=h+'px';
 mx.drops=Array.from({length:Math.ceil(w/MX.size)},()=>-Math.floor(Math.random()*30));
}
function matrixFrame(now){
 mx.raf=0;if(!mx.active)return;
 if(now-mx.last>=1000/MX.fps){
  mx.last=now;fitMatrix();
  const {ctx,w,h}=mx;
  ctx.globalCompositeOperation='destination-out';ctx.fillStyle='rgba(0,0,0,0.12)';ctx.fillRect(0,0,w,h);
  ctx.globalCompositeOperation='source-over';ctx.font=MX.size+'px monospace';ctx.fillStyle='#3fb950';
  for(let i=0;i<mx.drops.length;i++){
   const y=mx.drops[i];
   if(y>=0)ctx.fillText(MX.chars[Math.floor(Math.random()*MX.chars.length)],i*MX.size,y*MX.size);
   mx.drops[i]=(y*MX.size>h&&Math.random()>.96)?-Math.floor(Math.random()*12):y+1;
  }
 }
 mx.raf=requestAnimationFrame(matrixFrame);
}
function updateMatrix(){
 if(!mx)return;
 const on=!!panel&&panel.style.display!=='none'&&!collapsed&&!document.hidden;
 mx.active=on;mx.c.style.display=on?'block':'none';
 if(on&&!mx.raf)mx.raf=requestAnimationFrame(matrixFrame);
}
function build(){
 const style=E('style');style.id='bpcm-style';style.textContent=CSS;(document.head||document.documentElement).append(style);
 panel=E('section','bpcm');panel.setAttribute('aria-label','ChatMap for Twitch VODs');
 const bar=E('button','bar');bar.type='button';
 const ttl=E('span','ttl');ttl.append(document.createTextNode('$ chatmap-for-twitch-vods'),E('span','cur'));
 els.fold=E('span','dim','[-]');
 const right=E('span','ver','v'+VER+' ');right.append(els.fold);
 bar.append(ttl,right);
 bar.addEventListener('click',()=>{collapsed=!collapsed;try{localStorage.setItem('bpcm-collapsed',collapsed?'1':'0');}catch(_){}render();});
 els.body=E('div');
 els.line1=E('div','row');els.line1.setAttribute('role','status');els.line1.setAttribute('aria-live','polite');
 els.line2=E('div','dim');
 const rng=E('div','row');els.rangeLabel=E('span','dim');rng.append(els.rangeLabel,document.createTextNode(' '));
 function timeInput(key){
  const i=E('input');i.type='text';i.inputMode='numeric';i.maxLength=9;i.spellcheck=false;i.autocomplete='off';
  i.addEventListener('input',()=>{if(state)state[key]=i.value;});
  i.addEventListener('change',()=>render());
  for(const ev of ['keydown','keyup','keypress'])i.addEventListener(ev,e=>e.stopPropagation());
  return i;
 }
 els.from=timeInput('fromText');els.to=timeInput('toText');
 rng.append(els.from,document.createTextNode(' - '),els.to);
 const exp=E('div','row');els.expLabel=E('span','dim');exp.append(els.expLabel,document.createTextNode(' '));
 function toggle(value){const b=E('button','tog');b.type='button';b.addEventListener('click',()=>{if(state&&!state.running&&!state.exporting){state.capture=value;render();}});exp.append(b,document.createTextNode(' '));return b;}
 els.yes=toggle(true);els.no=toggle(false);
 els.langRow=E('div','row');els.langLabel=E('span','dim');els.langRow.append(els.langLabel,document.createTextNode(' '));
 els.langEn=E('button','tog','English');els.langEn.type='button';els.langEn.addEventListener('click',()=>setLang('en'));
 els.langLocal=E('button','tog',I18N[BROWSER]?I18N[BROWSER].name:'');els.langLocal.type='button';els.langLocal.addEventListener('click',()=>setLang('auto'));
 els.langRow.append(els.langEn,document.createTextNode(' '),els.langLocal);
 const btns=E('div','btns');
 function btn(fn){const b=E('button');b.type='button';b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();try{fn();}catch(_){if(state){state.job?.abort();state.running=false;state.error='Internal error';}render();}});btns.append(b);return b;}
 els.start=btn(()=>{const s=state||fresh();run(s);});
 els.pause=btn(suspend);
 els.export=btn(()=>{if(state)exportChat(state);});
 els.reset=btn(()=>{
  const s=state;if(!s||s.running||s.exporting||!s.ready)return;
  if(!window.confirm(t('confirm')))return;
  resetVod(s);
 });
 els.err=E('div','err');
 els.det=E('details');els.sum=E('summary');els.det.append(els.sum);
 els.support=E('div','note1');els.det.append(els.support);
 const links=E('div','links');
 for(const [name,url] of [['Greasy Fork',FEEDBACK_URL],['GitHub',GITHUB_URL]]){const a=E('a','',name);a.href=url;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
 els.report=E('div','note2');els.det.append(links,els.report);
 els.pre=E('pre','',diag());
 els.copy=E('button');els.copy.type='button';
 els.copy.addEventListener('click',()=>{
  els.pre.textContent=diag();
  const done=m=>{copyMsg=m;render();setTimeout(()=>{copyMsg='';render();},1800);};
  try{navigator.clipboard.writeText(diag()).then(()=>done(t('copied')),()=>done(t('failed')));}catch(_){done(t('failed'));}
 });
 els.det.append(els.pre,els.copy);
 els.body.append(els.line1,els.line2,rng,exp,els.langRow,btns,els.err,els.det);
 panel.append(bar,els.body);
 startMatrix();
}
function chatHost(){
 for(const q of ['.video-chat','.chat-shell','.chat-room']){
  const el=document.querySelector(q);
  if(el){const r=el.getBoundingClientRect();if(r.width>160&&r.height>180)return el;}
 }
 return null;
}
// Inside the lower part of the chat when found; floating fallback otherwise.
function mountPanel(){
 const host=chatHost();
 if(host){
  if(panel.parentElement!==host){if(getComputedStyle(host).position==='static')host.style.position='relative';host.append(panel);}
  panel.classList.remove('float');
 }else{
  if(panel.parentElement!==document.body)document.body.append(panel);
  panel.classList.add('float');
 }
}
function render(){
 if(!videoId()){if(panel)panel.style.display='none';updateMatrix();return;}
 if(!document.body)return;
 if(!panel)build();
 mountPanel();panel.style.display='block';
 const s=state,r=parseRange(s),R=r&&!r.error?r:s?.duration?{from:0,to:s.duration}:null;
 const len=R?R.to-R.from:0,got=R?covered(s,R.from,R.to):0;
 const done=!!R&&len>0&&got>=len-1;
 const percent=done?100:len?Math.min(99,Math.floor(got/len*100)):0;
 const filled=Math.round(percent/100*16);
 els.line1.textContent='> '+percent+'%  ['+'#'.repeat(filled)+'-'.repeat(16-filled)+']';
 els.line2.textContent=(s?.total||0).toLocaleString('en-US')+' '+t('msgs');
 const locked=!s?.ready||!!s?.running||!!s?.exporting;
 els.rangeLabel.textContent=t('range');els.from.disabled=els.to.disabled=locked;
 els.to.placeholder=s?.duration?clock(s.duration):t('end');els.from.placeholder='00:00:00';
 if(s){if(document.activeElement!==els.from&&els.from.value!==s.fromText)els.from.value=s.fromText;if(document.activeElement!==els.to&&els.to.value!==s.toText)els.to.value=s.toText;}
 els.expLabel.textContent=t('export');els.yes.textContent=t('yes');els.no.textContent=t('no');
 els.langRow.hidden=!I18N[BROWSER];els.langLabel.textContent=t('lang');
 els.langEn.classList.toggle('on',langPref==='en');els.langLocal.classList.toggle('on',langPref==='auto');
 els.langEn.setAttribute('aria-pressed',String(langPref==='en'));els.langLocal.setAttribute('aria-pressed',String(langPref==='auto'));
 els.start.textContent='['+t(!s?.ready?'opening':done?'complete':s?.running?'loading':s?.tasks.length?'resume':'load')+']';
 els.start.disabled=done||locked;
 els.pause.textContent='['+t('pause')+']';els.pause.disabled=!s?.running;
 els.export.textContent='['+t(s?.exporting?'exporting':'exportBtn')+']';els.export.disabled=!s?.ready||!!s?.running||!!s?.exporting;
 els.reset.textContent='['+t('reset')+']';els.reset.disabled=locked;
 els.yes.disabled=els.no.disabled=locked;
 els.yes.classList.toggle('on',!!s?.capture);els.no.classList.toggle('on',!s?.capture);
 els.yes.setAttribute('aria-pressed',String(!!s?.capture));els.no.setAttribute('aria-pressed',String(!s?.capture));
 const msg=s?.error?'! '+s.error:s?.unsaved?'! '+t('saveFail'):'';
 els.err.textContent=msg;els.err.hidden=!msg;
 els.sum.textContent=t('info');els.support.textContent=t('support');els.report.textContent=t('report');els.copy.textContent=copyMsg||t('copy');
 els.body.hidden=collapsed;els.fold.textContent=collapsed?'[+]':'[-]';
 if(els.det.open)els.pre.textContent=diag();
 updateMatrix();
 if(s)draw(s);
}
setInterval(()=>{
 const id=videoId();if(id!==previousVideo){if(state){state.job?.abort();save(state);detach(state);state=null;}previousVideo=id;}
 if(id&&!state)fresh();render();
},500);
window.addEventListener('pagehide',()=>{if(state)save(state);});
})();
