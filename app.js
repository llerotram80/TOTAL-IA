'use strict';
const $=s=>document.querySelector(s), chat=$('#chat'), form=$('#form'), input=$('#input'), status=$('#status');
const endpoint='https://total-ia.joanmartorellm.workers.dev/';
let history=[], attachment=null, web=false, readAloud=localStorage.getItem('totalIAAutoVoice')==='true', busy=false, recognition=null, advanced=false;
let voicePrimed=false, activeUtterance=null, queuedSpeech=null, speechSequence=0;
let token=sessionStorage.getItem('totalIAConnection')||'';
const userId=localStorage.getItem('totalIAUserId')||crypto.randomUUID();
localStorage.setItem('totalIAUserId',userId);
const sayStatus=t=>status.textContent=t;
function add(t,cls){const d=document.createElement('div');d.className='msg '+cls;d.textContent=t;chat.append(d);chat.scrollTop=chat.scrollHeight;return d}
function button(parent,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b}
function dl(text,type,name){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function printPDF(text){const w=window.open('','_blank');if(!w){sayStatus('Permet les finestres emergents per imprimir el PDF.');return}w.document.title='Document Total IA';const p=w.document.createElement('pre');p.style.cssText='white-space:pre-wrap;overflow-wrap:break-word;font:16px/1.6 system-ui;margin:30px';p.textContent=text;w.document.body.append(p);w.print()}
function actions(d,text){const foot=document.createElement('footer');d.append(foot);button(foot,'TXT',()=>dl(text,'text/plain;charset=utf-8','Total-IA.txt'));button(foot,'PDF / imprimir',()=>printPDF(text));button(foot,'Escoltar',()=>speak(text,true));}
let voiceChoice=localStorage.getItem('totalIAVoiceURI')||'';
let voiceRate=Number(localStorage.getItem('totalIAVoiceRate')||'0.92');
if(!Number.isFinite(voiceRate))voiceRate=.92;
voiceRate=Math.max(.75,Math.min(1.15,voiceRate));
function caVoices(){
  if(!('speechSynthesis' in window))return [];
  const score=v=> (/premium|enhanced|millorada|natural|siri|neural/i.test(v.name)?100:0)+(v.localService?5:0)+(v.default?2:0);
  return speechSynthesis.getVoices().filter(v=>/^ca(?:[-_]|$)/i.test(v.lang)).sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name));
}
function preferredVoice(){
  const voices=caVoices();
  return voices.find(v=>v.voiceURI===voiceChoice)||voices[0]||null;
}
function voiceText(text){
  return String(text).replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g,'$1').replace(/https?:\/\/[^\s)]+/g,'').replace(/^\s*#{1,6}\s*/gm,'').replace(/^\s*[-*•]\s+/gm,'').replace(/[*_\x60]+/g,'').replace(/^\s*>\s?/gm,'').replace(/\n{2,}/g,'.\n').replace(/([.!?])\.\n/g,'$1\n').trim();
}
function applyVoice(u){
  const v=preferredVoice();if(v)u.voice=v;
  u.lang=v?.lang||'ca-ES';u.rate=voiceRate;u.pitch=1;u.volume=1;
}
function refreshVoiceOptions(){
  const select=$('#voiceChoice');if(!select)return;
  select.replaceChildren(new Option('Automàtica (català)',''));
  const all=caVoices();
  for(const v of all)select.append(new Option(v.name+' · '+v.lang,v.voiceURI));
  if(all.some(v=>v.voiceURI===voiceChoice))select.value=voiceChoice;else select.value='';
  $('#voiceInfo').textContent=all.length?'Veus disponibles en aquest dispositiu.':'El dispositiu no ha exposat cap veu catalana específica. S’utilitzarà la veu del sistema.';
  $('#voiceRate').value=String(voiceRate);$('#voiceRateValue').textContent=Math.round(voiceRate*100)+'%';
}
function setupVoiceSettings(){
  const toggle=$('#voiceSettings'), panel=$('#voicePanel');
  toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden){refreshVoiceOptions();panel.scrollIntoView({block:'nearest',behavior:'smooth'})}};
  $('#voiceChoice').onchange=e=>{voiceChoice=e.target.value;localStorage.setItem('totalIAVoiceURI',voiceChoice)};
  $('#voiceRate').oninput=e=>{voiceRate=Number(e.target.value);$('#voiceRateValue').textContent=Math.round(voiceRate*100)+'%';localStorage.setItem('totalIAVoiceRate',String(voiceRate))};
  $('#voicePreview').onclick=()=>{if(recognition){sayStatus('Atura el micròfon abans de provar la veu.');return}speak('Hola! Som Total IA. Com va tot? Digues-me què necessites i mirarem de fer-ho plegats.',true)};
  $('#voiceClose').onclick=()=>{panel.hidden=true;toggle.setAttribute('aria-expanded','false')};
  if('speechSynthesis' in window)speechSynthesis.addEventListener('voiceschanged',()=>{if(!panel.hidden)refreshVoiceOptions()});
}

function syncVoiceButton(){
  $('#listen').setAttribute('aria-pressed',String(readAloud));
  $('#listen').textContent=readAloud?'🔊 Veu activada':'🔊 Llegir respostes';
  localStorage.setItem('totalIAAutoVoice',String(readAloud));
}
function audioMode(type){try{if(navigator.audioSession)navigator.audioSession.type=type}catch{}}
const appleMobile=/iPhone|iPad|iPod/.test(navigator.userAgent)|| (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function unlockVoice(){
  if(voicePrimed||!('speechSynthesis' in window))return;
  // iOS necessita que la síntesi s'iniciï des d'un toc real.
  try{
    const u=new SpeechSynthesisUtterance('.');
    u.lang='ca-ES';u.volume=0;
    u.onstart=()=>{voicePrimed=true};
    speechSynthesis.speak(u);
  }catch{}
}
function speak(text,manual=false){
  if(!('speechSynthesis' in window)){sayStatus('La lectura de veu no està disponible en aquest navegador.');return}
  if(manual)audioMode('playback');
  if(recognition&&!manual){queuedSpeech=text;return}
  const seq=++speechSequence;
  try{
    audioMode('playback');
    if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel();
    if(speechSynthesis.paused)speechSynthesis.resume();
    const u=new SpeechSynthesisUtterance(voiceText(text)||text);
    activeUtterance=u;applyVoice(u);
    let started=false;
    u.onstart=()=>{started=true;voicePrimed=true;if(seq===speechSequence)sayStatus('Llegint la resposta…')};
    u.onend=()=>{if(seq===speechSequence){activeUtterance=null;sayStatus(text.startsWith('Veu preparada')?'Ara pitja Veu i parla.':'Resposta rebuda.')}};
    u.onerror=e=>{if(seq===speechSequence){activeUtterance=null;if(e.error!=='canceled'&&e.error!=='interrupted'){voicePrimed=false;sayStatus('No he pogut reproduir la veu automàticament. Pitja Escoltar.')}}};
    speechSynthesis.speak(u);
    setTimeout(()=>{if(seq===speechSequence&&!started&&activeUtterance===u){voicePrimed=false;sayStatus('La veu no s’ha iniciat. Pitja Escoltar per activar-la.')}},3500);
  }catch{voicePrimed=false;sayStatus('No he pogut reproduir la veu. Pitja Escoltar.')}
}
function toggleRead(){
  readAloud=!readAloud;syncVoiceButton();
  if(readAloud){speak('Veu activada.',true)}
  else if('speechSynthesis'in window){++speechSequence;queuedSpeech=null;speechSynthesis.cancel();activeUtterance=null;sayStatus('Veu desactivada.')}
}
function voice(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){sayStatus('Usa el micròfon del teclat per dictar. Aquest navegador no té reconeixement de veu web.');input.focus();return}
  if(recognition){recognition.stop();return}
  if(busy){sayStatus('Espera que acabi la resposta.');return}
  if('speechSynthesis' in window&&speechSynthesis.speaking){++speechSequence;speechSynthesis.cancel();activeUtterance=null}
  readAloud=true;syncVoiceButton();
  if(appleMobile&&!voicePrimed){speak('Veu preparada. Torna a pitjar el micròfon i parla.',true);return}
  audioMode('play-and-record');unlockVoice();
  const sr=new SR();recognition=sr;sr.lang='ca-ES';sr.interimResults=false;sr.continuous=false;
  let transcript='';
  sr.onstart=()=>{sayStatus('Escoltant…');$('#voice').setAttribute('aria-pressed','true')};
  sr.onresult=e=>{transcript=e.results[0][0].transcript};
  sr.onerror=e=>sayStatus('No s’ha pogut reconèixer la veu: '+e.error);
  sr.onend=()=>{
    recognition=null;$('#voice').setAttribute('aria-pressed','false');audioMode('playback');
    if(transcript){input.value=[input.value,transcript].filter(Boolean).join(' ');form.requestSubmit()}
    else if(queuedSpeech&&readAloud){const t=queuedSpeech;queuedSpeech=null;setTimeout(()=>speak(t),250)}
  };
  try{sr.start()}catch(e){recognition=null;sayStatus('No s’ha pogut iniciar el micròfon. Usau el dictat del teclat.')}
}
function renderAttachment(){const a=$('#attachment');a.replaceChildren();if(!attachment)return;if(attachment.image){const img=document.createElement('img');img.src=attachment.image;img.alt='Foto seleccionada';a.append(img)}const s=document.createElement('span');s.textContent=attachment.name;a.append(s);button(a,'Treure',()=>{attachment=null;renderAttachment()})}
async function pickFile(file,isImage){if(!file)return;try{if(isImage){if(!file.type.startsWith('image/')||file.size>15000000)throw Error('Selecciona una imatge de fins a 15 MB.');const bitmap=await createImageBitmap(file);const ratio=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();attachment={name:file.name,image:canvas.toDataURL('image/jpeg',.78)}}else{if(file.size>500000||!/\.(txt|md|csv|tsv|json|log)$/i.test(file.name))throw Error('Admetem fitxers TXT, MD, CSV, TSV, JSON i LOG de fins a 500 KB.');const text=await file.text();if(text.length>30000)throw Error('El document supera 30.000 caràcters; divideix-lo abans d’enviar-lo.');attachment={name:file.name,text}}renderAttachment();input.focus();sayStatus('Fitxer adjuntat. No s’envia fins que pitgis Enviar.')}catch(e){sayStatus(e.message)}}
async function probe(){advanced=false;try{const r=await fetch(endpoint+'v2/capabilities',{cache:'no-store',signal:AbortSignal.timeout(6000)});if(r.ok){const d=await r.json();advanced=d.protocol==='total-ia-v2';return advanced}}catch{}return false}
$('#photo').onchange=e=>{pickFile(e.target.files[0],true);e.target.value=''};$('#camera').onchange=e=>{pickFile(e.target.files[0],true);e.target.value=''};$('#document').onchange=e=>{pickFile(e.target.files[0],false);e.target.value=''};
$('#takePhoto').onclick=()=>$('#camera').click();$('#listen').onclick=toggleRead;syncVoiceButton();setupVoiceSettings();
$('#createDoc').onclick=()=>{input.value='Redacta un document sobre: ';input.focus()};
$('#connect').onclick=async()=>{if(!await probe()){sayStatus('El servidor avançat encara no està activat a Cloudflare.');return}const v=prompt('Clau privada de Total IA (només per a aquesta sessió):','');if(v===null)return;token=v.trim();if(token)sessionStorage.setItem('totalIAConnection',token);else sessionStorage.removeItem('totalIAConnection');sayStatus(token?'Clau desada per a aquesta sessió.':'Clau eliminada.')};
document.querySelectorAll('.tool').forEach(b=>{b.onclick=()=>{switch(b.dataset.name){case 'Fotos':$('#photo').click();break;case 'Documents':$('#document').click();break;case 'Veu':voice();break;case 'Internet':web=!web;b.setAttribute('aria-pressed',String(web));sayStatus(web?'Cerca web activada per a la pròxima pregunta.':'Cerca web desactivada.');input.focus();break}};if(b.dataset.name==='Veu')b.id='voice'});
form.querySelector('button').addEventListener('click',()=>{if(readAloud)unlockVoice()});
form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;let t=input.value.trim();if(!t&&!attachment)return;if(!t)t='Analitza aquest fitxer.';busy=true;const send=form.querySelector('button');send.disabled=true;
try{
const item=attachment, useAdvanced=web||!!item?.image;
if(useAdvanced){if(!await probe()){sayStatus('Fotos i cerca IA necessiten l’activació del servidor avançat. El missatge es conserva.');if(web){const d=add('Encara no puc fer la cerca directament. Pots consultar-la al navegador:','bot');const link=document.createElement('a');link.href='https://www.google.com/search?q='+encodeURIComponent(t);link.target='_blank';link.rel='noopener noreferrer';link.textContent='Cercar a Internet';d.append(document.createElement('br'),link)}return}if(!token){sayStatus('Prem Connexió avançada i introdueix la clau privada.');return}}
const question=item?.text!==undefined?t+'\n\nDocument adjunt: '+item.name+'\n---\n'+item.text+'\n---':t;
const user=add(t+(item?'\n📎 '+item.name:''),'user');if(item?.image){const img=document.createElement('img');img.src=item.image;img.alt='Foto adjuntada';user.append(img)}const pending=add('Pensant…','bot');input.value='';attachment=null;renderAttachment();
try{const payload={message:question,history:history.slice(-16),userId};if(useAdvanced){payload.web=web;if(web)payload.searchQuery=t;if(item?.image)payload.image=item.image;payload.history=history.slice(-12)}
const headers={'Content-Type':'application/json'};if(useAdvanced)headers.Authorization='Bearer '+token;
const r=await fetch(endpoint+(useAdvanced?'v2/chat':''),{method:'POST',headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(60000)});const d=await r.json();if(!r.ok||!d.reply)throw Error(d.error||'El servidor no ha respost correctament.');pending.textContent=d.reply;history.push({role:'user',content:t},{role:'assistant',content:d.reply});if(Array.isArray(d.sources)){for(const s of d.sources){try{const url=new URL(s.url);if(url.protocol!=='https:'&&url.protocol!=='http:')continue;const a=document.createElement('a');a.href=url.href;a.textContent=s.title||url.hostname;a.target='_blank';a.rel='noopener noreferrer';pending.append(document.createElement('br'),a)}catch{}}}actions(pending,d.reply);sayStatus('Resposta rebuda.');if(readAloud){if(recognition)queuedSpeech=d.reply;else setTimeout(()=>{if(readAloud)speak(d.reply)},700)}
}catch(err){pending.textContent='No he pogut completar la consulta: '+err.message;input.value=t;attachment=item;renderAttachment();sayStatus('Pots tornar a provar-ho.');}
}finally{busy=false;send.disabled=false;chat.scrollTop=chat.scrollHeight}});
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(readAloud)unlockVoice();form.requestSubmit()}});
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
