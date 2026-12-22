
'use strict';
const $=id=>document.getElementById(id), icon=(name)=>{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');const use=document.createElementNS('http://www.w3.org/2000/svg','use');use.setAttribute('href','#ic-'+name);svg.append(use);return svg;};
const UNKNOWN='Sin artista', collator=new Intl.Collator('es',{numeric:true,sensitivity:'base'}), audio=$('audio');
let tracks=[],db=null,dbOk=false,storageIssue=false,availableIds=new Set(),filesInMemory=new Map(),selected=new Set(),collapsed=new Set(),artistFilter='',sourceFilter='all',search='',view='artist',currentId=null,currentObjectUrl=null,playNonce=0,shuffle=false,repeat='off',shuffleBag=[],shuffleStarted=false,history=[],historyPos=-1,editId=null,dragId=null,drawerType='add',busy=false,saveQueue=Promise.resolve(),toastTimer=null,storedPrefs={},playlists=[],listeningHistory=[],activeCollection='library',activePlaylistId=null,playlistEditId=null,archiveCandidates=[],archiveBusy=false,pendingHistoryId=null;
const id=()=>crypto.randomUUID?.()||'c'+Date.now().toString(36)+Math.random().toString(36).slice(2);
const clean=s=>String(s??'').trim().slice(0,500), artistKey=s=>clean(s).normalize('NFD').replace(/[̀-́̈]/g,'').toLocaleLowerCase('es'), formatTime=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'0:00';
const isUrl=s=>{try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)}catch{return false}};
const fileName=s=>clean(s).replace(/\.[^.]+$/,'');
const splitName=s=>{const base=fileName(s),m=base.match(/^(.+?)\s+[-–—]\s+(.+)$/);return m?{artist:clean(m[1]),title:clean(m[2])}:{artist:UNKNOWN,title:base||'Sin título'}};
function guessUrl(s){try{const u=new URL(s);const raw=decodeURIComponent(u.pathname.split('/').pop()||'');return splitName(raw||'Archivo con enlace')}catch{return {artist:UNKNOWN,title:'Archivo con enlace'}}}
function toast(msg,error=false){const el=$('toast');el.textContent=msg;el.classList.toggle('error',error);el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),4500)}
function setStorage(msg,state){$('storage-text').textContent=msg;$('storage-dot').className='storage-dot '+(state||'')}
function updatePreviewStatus(){const has=!!currentId;const playing=has&&!audio.paused;$('preview-status').textContent=playing?'Vista previa en curso':has?'Vista previa en pausa':'Vista previa inactiva';$('preview-dot').classList.toggle('active',playing);$('preview-quick').disabled=!has;$('preview-quick').replaceChildren(icon(playing?'pause':'play'));$('preview-quick').setAttribute('aria-label',playing?'Pausar vista previa':'Continuar vista previa')}
function togglePreview(){const player=$('player'),expanded=player.classList.toggle('collapsed')===false;$('preview-toggle').setAttribute('aria-expanded',String(expanded));$('preview-toggle').firstChild.textContent=expanded?'Ocultar vista previa ':'Mostrar vista previa '}
function savePrefs(){storedPrefs={theme:document.documentElement.dataset.theme||'light',view,volume:audio.volume,repeat,shuffle,artistFilter,sourceFilter};try{localStorage.setItem('mi_espacio_v4_prefs',JSON.stringify(storedPrefs))}catch{}}
function setTheme(theme){document.documentElement.dataset.theme=theme==='dark'?'dark':'light';$('theme').replaceChildren(icon(theme==='dark'?'sun':'moon'));savePrefs()}
function openDb(name='mi_espacio_v4'){return new Promise((resolve,reject)=>{if(!('indexedDB' in window))return reject(Error('IndexedDB no disponible'));const req=indexedDB.open(name,2);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains('tracks'))d.createObjectStore('tracks',{keyPath:'id'});if(!d.objectStoreNames.contains('files'))d.createObjectStore('files',{keyPath:'id'});if(!d.objectStoreNames.contains('playlists'))d.createObjectStore('playlists',{keyPath:'id'});if(!d.objectStoreNames.contains('plays'))d.createObjectStore('plays',{keyPath:'id'})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('No se pudo abrir la base de datos'));req.onblocked=()=>reject(Error('Base de datos bloqueada'))})}
function txDone(tx){return new Promise((res,rej)=>{tx.oncomplete=res;tx.onerror=()=>rej(tx.error||Error('Error de guardado'));tx.onabort=()=>rej(tx.error||Error('Guardado cancelado'))})}
function dbAll(store){return new Promise((res,rej)=>{const q=db.transaction(store,'readonly').objectStore(store).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
function dbKeys(store){return new Promise((res,rej)=>{const q=db.transaction(store,'readonly').objectStore(store).getAllKeys();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
function dbGetFile(key){if(filesInMemory.has(key))return Promise.resolve(filesInMemory.get(key));if(!dbOk)return Promise.resolve(null);return new Promise((res,rej)=>{const q=db.transaction('files','readonly').objectStore('files').get(key);q.onsuccess=()=>res(q.result?.file||null);q.onerror=()=>rej(q.error)})}
function queueTask(fn){if(!dbOk)return Promise.resolve(false);const done=saveQueue.then(fn,fn).then(()=>true).catch(e=>{storageIssue=true;setStorage('Algunos cambios no se guardaron','bad');toast('No se pudo guardar: '+e.message,true);return false});saveQueue=done.then(()=>{});return done}
function saveTracks(){const snapshot=tracks.map((t,i)=>({...t,position:i}));try{localStorage.setItem('mi_espacio_v4_tracks',JSON.stringify(snapshot))}catch{}return queueTask(async()=>{const tx=db.transaction('tracks','readwrite'),store=tx.objectStore('tracks');store.clear();for(const t of snapshot)store.put(t);await txDone(tx)})}
function saveFile(t,file){filesInMemory.set(t.id,file);return queueTask(async()=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').put({id:t.id,file});await txDone(tx);availableIds.add(t.id)})}
function deleteFile(key){filesInMemory.delete(key);availableIds.delete(key);return queueTask(async()=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(key);await txDone(tx)})}
function changed(){void saveTracks();render()}
function fallbackTracks(){try{const data=JSON.parse(localStorage.getItem('mi_espacio_v4_tracks')||'[]');return Array.isArray(data)?data.filter(t=>t&&['url','local'].includes(t.type)&&(t.type==='local'||isUrl(t.url))).sort((a,b)=>(a.position??0)-(b.position??0)).map(({position,...rest})=>rest):[]}catch{return []}}
function filtered(){return tracks.filter(t=>(sourceFilter==='all'||t.type===sourceFilter)&&(!artistFilter||artistKey(t.artist)===artistFilter)&&(!search||artistKey(t.title).includes(search)||artistKey(t.artist).includes(search)||artistKey(t.filename).includes(search)))}
function ordered(){const arr=filtered();return view==='artist'?arr.sort((a,b)=>collator.compare(a.artist,b.artist)||tracks.indexOf(a)-tracks.indexOf(b)):arr}
function artists(){const m=new Map();for(const t of tracks){const key=artistKey(t.artist),o=m.get(key)||{name:t.artist||UNKNOWN,count:0};o.count++;m.set(key,o)}return [...m].sort((a,b)=>collator.compare(a[1].name,b[1].name))}
function sourceLabel(t){if(t.type==='url')return ['Con enlace',''];if(availableIds.has(t.id)||filesInMemory.has(t.id))return ['Local','local'];return ['Sin archivo','missing']}
function renderNav(){const urlN=tracks.filter(t=>t.type==='url').length;$('nav-all-n').textContent=tracks.length;$('nav-url-n').textContent=urlN;$('nav-local-n').textContent=tracks.length-urlN;for(const [btn,active] of [['nav-all',sourceFilter==='all'&&!artistFilter],['nav-url',sourceFilter==='url'&&!artistFilter],['nav-local',sourceFilter==='local'&&!artistFilter]])$(''+btn).classList.toggle('active',active);
 const nav=$('artist-nav');nav.replaceChildren();for(const [key,obj] of artists()){const b=document.createElement('button');b.className='navitem'+(artistFilter===key?' active':'');b.append(icon('folder'));const span=document.createElement('span');span.textContent=obj.name;span.style.cssText='overflow:hidden;text-overflow:ellipsis;white-space:nowrap';const n=document.createElement('span');n.className='count';n.textContent=obj.count;b.append(span,n);b.title=obj.name;b.onclick=()=>{artistFilter=artistFilter===key?'':key;sourceFilter='all';$('source-filter').value='all';savePrefs();render()};nav.append(b)}
 const data=document.createElement('datalist');data.id='artist-suggestions';for(const [,a] of artists()){const o=document.createElement('option');o.value=a.name;data.append(o)}$('artist-suggestions').replaceChildren(...data.children);
}
function updateSelection(){const all=tracks.length,sel=selected.size;const chk=$('select-all');chk.checked=all>0&&sel===all;chk.indeterminate=sel>0&&sel<all;$('select-all-label').textContent='Seleccionar todas ('+all+')';$('bulk').classList.toggle('hidden',sel===0);$('selected-label').textContent=sel+' seleccionada'+(sel===1?'':'s');$('bulk-apply').disabled=!sel;$('bulk-remove').disabled=!sel;$('deselect').disabled=!sel;$('select-visible').disabled=!ordered().length;}
function groupCheckbox(items){const input=document.createElement('input');input.type='checkbox';input.setAttribute('aria-label','Seleccionar grupo');const ids=items.map(t=>t.id),n=ids.filter(id=>selected.has(id)).length;input.checked=n===ids.length;input.indeterminate=n>0&&n<ids.length;input.onchange=()=>{if(input.checked)ids.forEach(x=>selected.add(x));else ids.forEach(x=>selected.delete(x));render()};return input}
function renderRow(t){const row=document.createElement('div');row.className='track'+(currentId===t.id?' playing':'');row.dataset.id=t.id;if(view==='manual'){row.draggable=true;row.title='Arrastra para cambiar el orden';row.ondragstart=e=>{dragId=t.id;row.classList.add('dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',t.id)};row.ondragover=e=>{e.preventDefault();row.classList.add('drag-target')};row.ondragleave=()=>row.classList.remove('drag-target');row.ondrop=e=>{e.preventDefault();row.classList.remove('drag-target');const from=dragId||e.dataTransfer.getData('text/plain');moveTo(from,t.id)};row.ondragend=()=>{dragId=null;document.querySelectorAll('.drag-target,.dragging').forEach(x=>x.classList.remove('drag-target','dragging'))}};
 const pick=document.createElement('input');pick.type='checkbox';pick.className='pick';pick.checked=selected.has(t.id);pick.setAttribute('aria-label','Seleccionar '+t.title);pick.onchange=()=>{if(pick.checked)selected.add(t.id);else selected.delete(t.id);render()};
 const p=document.createElement('button');p.className='playrow';p.title='Reproducir '+t.title;p.setAttribute('aria-label','Reproducir '+t.title);p.append(icon(currentId===t.id&&!audio.paused?'pause':'play'));p.onclick=()=>currentId===t.id?togglePlay():void selectTrack(t.id,true);
 const info=document.createElement('div');info.className='track-name';const title=document.createElement('strong');title.textContent=t.title;const desc=document.createElement('small');desc.textContent=t.type==='url'?'Enlace externo':t.filename||'Archivo local';info.append(title,desc);
 const artist=document.createElement('div');artist.className='artist-cell';artist.textContent=t.artist||UNKNOWN;artist.title=t.artist;
 const status=document.createElement('div');status.className='source-cell';const [label,cls]=sourceLabel(t),chip=document.createElement('span');chip.className='chip '+cls;const dot=document.createElement('span');dot.className='tiny-dot';chip.append(dot,document.createTextNode(label));status.append(chip);
 const actions=document.createElement('div');actions.className='row-actions';const edit=document.createElement('button');edit.className='icon-plain';edit.title='Editar título, artista o enlace';edit.setAttribute('aria-label','Editar '+t.title);edit.append(icon('edit'));edit.onclick=()=>openEdit(t.id);actions.append(edit);
 if(view==='manual'){for(const [sym,d] of [['up',-1],['down',1]]){const b=document.createElement('button');b.className='icon-plain move';b.title=d===-1?'Subir':'Bajar';b.setAttribute('aria-label',b.title+' '+t.title);const i=tracks.findIndex(x=>x.id===t.id);b.disabled=d===-1?i===0:i===tracks.length-1;b.append(icon(sym));b.onclick=()=>moveBy(t.id,d);actions.append(b)}}
 row.ondblclick=e=>{if(e.target.closest('button,input'))return;void selectTrack(t.id,true)};row.append(pick,p,info,artist,status,actions);return row;
}
function renderList(){const container=$('list');container.replaceChildren();const list=ordered();$('visible-count').textContent=list.length+' visibles';$('hint').textContent=view==='manual'?'En «Mi orden» puedes arrastrar filas o usar ↑ y ↓.':'Selecciona un grupo o usa «Seleccionar todas» para editar varios archivos.';
 if(!list.length){const el=document.createElement('div');el.className='empty';el.append(icon('folder'));const h=document.createElement('h3');h.textContent=tracks.length?'No hay resultados':'No hay archivos todavía';const p=document.createElement('p');p.textContent=tracks.length?'Prueba con otra búsqueda o elimina los filtros.':'Añade MP3 desde este equipo o pega enlaces directos a archivos de audio.';el.append(h,p);const b=document.createElement('button');b.className='btn primary';b.textContent=tracks.length?'Ver todos':'Añadir archivos';b.onclick=()=>{if(tracks.length){artistFilter='';sourceFilter='all';search='';$('search').value='';$('source-filter').value='all';render()}else openDrawer('add')};el.append(b);container.append(el);return}
 if(view==='manual'){for(const t of list)container.append(renderRow(t));return}
 const grouped=new Map();for(const t of list){const key=artistKey(t.artist);if(!grouped.has(key))grouped.set(key,{name:t.artist||UNKNOWN,items:[]});grouped.get(key).items.push(t)}
 for(const [key,group] of grouped){const heading=document.createElement('div');heading.className='group-heading';const pick=groupCheckbox(group.items);pick.setAttribute('aria-label','Seleccionar todas de '+group.name);const fold=document.createElement('button');fold.className='collapse'+(collapsed.has(key)?' closed':'');fold.title='Contraer o expandir grupo';fold.append(icon('chevron'));fold.onclick=()=>{if(collapsed.has(key))collapsed.delete(key);else collapsed.add(key);renderList()};const label=document.createElement('div');label.className='group-label';const name=document.createElement('span');name.textContent=group.name;const n=document.createElement('span');n.className='group-count';n.textContent='('+group.items.length+')';label.append(name,n);heading.append(pick,fold,label);container.append(heading);if(!collapsed.has(key))for(const t of group.items)container.append(renderRow(t))}
}
function render(){renderNav();$('stat-total').textContent=tracks.length;$('stat-urls').textContent=tracks.filter(t=>t.type==='url').length;$('stat-local').textContent=tracks.filter(t=>t.type==='local').length;$('stat-artists').textContent=artists().length;$('source-filter').value=sourceFilter;$('view-artist').classList.toggle('active',view==='artist');$('view-manual').classList.toggle('active',view==='manual');$('view-artist').setAttribute('aria-pressed',view==='artist');$('view-manual').setAttribute('aria-pressed',view==='manual');updateSelection();renderList();$('play').disabled=!tracks.length;$('next').disabled=!tracks.length;$('prev').disabled=!tracks.length;$('shuffle').classList.toggle('active',shuffle);$('shuffle').setAttribute('aria-pressed',shuffle);$('repeat').classList.toggle('active',repeat!=='off');$('repeat').title='Repetir: '+({off:'desactivado',all:'toda la lista',one:'una canción'}[repeat]);$('repeat').setAttribute('aria-label',$('repeat').title);$('repeat').setAttribute('aria-pressed',repeat!=='off');$('repeat').style.position='relative';$('repeat').dataset.repeat=repeat;$('compact-summary').textContent=tracks.length+' elemento'+(tracks.length===1?'':'s')+' · '+artists().length+' grupo'+(artists().length===1?'':'s');updatePreviewStatus()}
function moveBy(key,delta){const i=tracks.findIndex(t=>t.id===key),j=i+delta;if(i<0||j<0||j>=tracks.length)return;[tracks[i],tracks[j]]=[tracks[j],tracks[i]];changed()}
function moveTo(from,to){const i=tracks.findIndex(t=>t.id===from),j=tracks.findIndex(t=>t.id===to);if(i<0||j<0||i===j)return;const [t]=tracks.splice(i,1);tracks.splice(j,0,t);changed()}
function openEdit(key){const t=tracks.find(x=>x.id===key);if(!t)return;editId=key;$('edit-name').value=t.title;$('edit-artist').value=t.artist;$('edit-url-box').classList.toggle('hidden',t.type!=='url');$('edit-url').value=t.url||'';$('edit-modal').classList.add('open');$('edit-modal').setAttribute('aria-hidden','false');$('backdrop').classList.add('show');$('edit-name').focus()}
function closeEdit(){$('edit-modal').classList.remove('open');$('edit-modal').setAttribute('aria-hidden','true');editId=null;if(!$('drawer').classList.contains('open'))$('backdrop').classList.remove('show')}
function openDrawer(type){closeEdit();drawerType=type;$('drawer-title').textContent=type==='add'?'Añadir archivos':'Copias y opciones';$('drawer-subtitle').textContent=type==='add'?'Importa contenido a tu biblioteca.':'Gestiona tu biblioteca y tus respaldos.';$('add-panel').classList.toggle('hidden',type!=='add');$('options-panel').classList.toggle('hidden',type!=='options');$('drawer').classList.add('open');$('drawer').setAttribute('aria-hidden','false');$('backdrop').classList.add('show');$('drawer-close').focus()}
function closeDrawer(){$('drawer').classList.remove('open');$('drawer').setAttribute('aria-hidden','true');if(!$('edit-modal').classList.contains('open'))$('backdrop').classList.remove('show')}
function setAddTab(type){$('tab-local').classList.toggle('active',type==='local');$('tab-url').classList.toggle('active',type==='url');$('local-panel').classList.toggle('hidden',type!=='local');$('url-panel').classList.toggle('hidden',type!=='url');$('tab-archive').classList.toggle('active',type==='archive');$('archive-panel').classList.toggle('hidden',type!=='archive')}
function stopAudio(){pendingHistoryId=null;playNonce++;audio.pause();audio.removeAttribute('src');audio.load();if(currentObjectUrl){URL.revokeObjectURL(currentObjectUrl);currentObjectUrl=null}currentId=null;$('now-title').textContent='Ningún archivo seleccionado';$('now-artist').textContent='Elige una canción para comenzar';$('play').replaceChildren(icon('play'));$('play').setAttribute('aria-label','Reproducir');$('seek').disabled=true;$('seek').value=0;$('elapsed').textContent='0:00';$('duration').textContent='0:00';updatePreviewStatus()}
async function selectTrack(key,start){const t=tracks.find(x=>x.id===key);if(!t)return;if(key===currentId){if(start)await playAudio();return}const nonce=++playNonce;audio.pause();audio.removeAttribute('src');audio.load();if(currentObjectUrl){URL.revokeObjectURL(currentObjectUrl);currentObjectUrl=null}let src=t.url;if(t.type==='local'){let file=null;try{file=await dbGetFile(t.id)}catch{}if(nonce!==playNonce)return;if(!file){availableIds.delete(t.id);toast('Este MP3 no está guardado. Vuelve a añadir el archivo original.',true);render();return}src=currentObjectUrl=URL.createObjectURL(file)}if(nonce!==playNonce){if(currentObjectUrl){URL.revokeObjectURL(currentObjectUrl);currentObjectUrl=null}return}currentId=t.id;pendingHistoryId=t.id;audio.src=src;audio.load();$('now-title').textContent=t.title;$('now-artist').textContent=t.artist||UNKNOWN;$('elapsed').textContent='0:00';$('duration').textContent='0:00';render();if(start)await playAudio()}
async function playAudio(){if(!audio.src){const first=ordered()[0]||tracks[0];if(first)await selectTrack(first.id,true);return}try{await audio.play()}catch(e){if(e.name!=='AbortError')toast('No se pudo reproducir. Comprueba el enlace, el formato o los permisos.',true)}}
function togglePlay(){if(!currentId){void playAudio();return}if(audio.paused)void playAudio();else audio.pause()}
function sequence(){const list=ordered();return list.length?list:tracks}
function nextTrack(delta=1,auto=false){const list=sequence();if(!list.length)return;if(auto&&repeat==='one'&&currentId){pendingHistoryId=currentId;audio.currentTime=0;void playAudio();return}let t;if(shuffle&&delta>0){const options=list.filter(x=>x.id!==currentId);if(!options.length){if(repeat==='off'&&auto)return;t=list[0]}else{if(!shuffleBag.length){if(auto&&shuffleStarted&&repeat==='off')return;shuffleBag=options.map(x=>x.id);for(let i=shuffleBag.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffleBag[i],shuffleBag[j]]=[shuffleBag[j],shuffleBag[i]]}shuffleStarted=true}let key=shuffleBag.pop();if(!options.some(x=>x.id===key))key=options[Math.floor(Math.random()*options.length)].id;t=list.find(x=>x.id===key)}if(currentId){history.push(currentId);if(history.length>100)history.shift()}}else if(shuffle&&delta<0&&history.length){t=tracks.find(x=>x.id===history.pop())||list[0]}else{const i=list.findIndex(x=>x.id===currentId);const next=i<0?0:i+delta;if(next>=list.length){if(auto&&repeat==='off')return;t=list[0]}else if(next<0)t=list[list.length-1];else t=list[next]}if(t)void selectTrack(t.id,true)}
function removeTracks(ids){if(!ids.length)return;if(!confirm('¿Eliminar '+ids.length+' archivo'+(ids.length===1?'':'s')+' de la biblioteca?'))return;const gone=new Set(ids);if(gone.has(currentId))stopAudio();const removed=tracks.filter(t=>gone.has(t.id));tracks=tracks.filter(t=>!gone.has(t.id));for(const t of removed)if(t.type==='local')void deleteFile(t.id);selected.clear();changed();toast('Se eliminaron '+ids.length+' archivos de la lista.')}
const ascii=b=>String.fromCharCode(...b), be32=(b,p)=>b[p]*16777216+b[p+1]*65536+b[p+2]*256+b[p+3], syncSize=(b,p)=>((b[p]&127)*2097152)+((b[p+1]&127)*16384)+((b[p+2]&127)*128)+(b[p+3]&127);
function deUnsync(bytes){const out=[];for(let i=0;i<bytes.length;i++){out.push(bytes[i]);if(bytes[i]===255&&bytes[i+1]===0)i++}return Uint8Array.from(out)}
function textFrame(bytes){if(bytes.length<2)return '';const charset=['windows-1252','utf-16','utf-16be','utf-8'][bytes[0]];if(!charset)return '';try{return new TextDecoder(charset).decode(bytes.subarray(1)).replace(/^\uFEFF/,'').split('\0')[0].trim()}catch{return ''}}
async function readTags(file){const result={artist:'',title:''};const h=new Uint8Array(await file.slice(0,10).arrayBuffer());if(h.length===10&&ascii(h.subarray(0,3))==='ID3'&&[2,3,4].includes(h[3])){const version=h[3],size=syncSize(h,6);if(size<=16*1024*1024&&size<=file.size-10){let data=new Uint8Array(await file.slice(10,10+size).arrayBuffer());if(version<4&&(h[5]&128))data=deUnsync(data);let pos=0;if(version>=3&&(h[5]&64))pos=version===3?4+be32(data,0):syncSize(data,0);const len=version===2?3:4,head=version===2?6:10;while(pos+head<=data.length){const key=ascii(data.subarray(pos,pos+len));if(!/^[A-Z0-9]+$/.test(key))break;const n=version===2?data[pos+3]*65536+data[pos+4]*256+data[pos+5]:version===4?syncSize(data,pos+4):be32(data,pos+4);if(n<1||pos+head+n>data.length)break;const flags=version===2?0:data[pos+9];if(!((version===3&&(flags&192))||(version===4&&(flags&12)))){let body=data.subarray(pos+head,pos+head+n);if(version===4&&((h[5]&128)||(flags&2)))body=deUnsync(body);if(version===3&&(flags&32)||version===4&&(flags&64))body=body.subarray(1);if(version===4&&(flags&1))body=body.subarray(4);if(['TPE1','TP1','TIT2','TT2'].includes(key)){const val=textFrame(body);if(val)result[key==='TPE1'||key==='TP1'?'artist':'title']=val}}pos+=head+n;if(result.artist&&result.title)break}}}if((!result.artist||!result.title)&&file.size>=128){const tail=new Uint8Array(await file.slice(file.size-128).arrayBuffer());if(ascii(tail.subarray(0,3))==='TAG'){const decode=b=>new TextDecoder('windows-1252').decode(b).split('\0')[0].trim();result.title ||=decode(tail.subarray(3,33));result.artist ||=decode(tail.subarray(33,63))}}return result}
async function addFiles(files){if(!files.length)return;let added=0,duplicates=0,restored=0,notSaved=0;for(const file of files){if(!file.type.startsWith('audio/')&&!/\.(mp3|m4a|wav|ogg)$/i.test(file.name))continue;const existing=tracks.find(t=>t.type==='local'&&t.filename===file.name&&t.size===file.size&&t.lastModified===file.lastModified);if(existing){if(!availableIds.has(existing.id)&&!filesInMemory.has(existing.id)){if(await saveFile(existing,file))restored++;else notSaved++}else duplicates++;continue}let tags={};try{tags=await readTags(file)}catch{}const guessed=splitName(file.name),t={id:id(),type:'local',title:clean(tags.title)||guessed.title,artist:clean(tags.artist)||guessed.artist,url:'',filename:file.name,size:file.size,lastModified:file.lastModified,mime:file.type||'audio/mpeg',source:tags.artist?'ID3':guessed.artist!==UNKNOWN?'Nombre (revisar)':'Sin etiqueta'};tracks.push(t);const ok=await saveFile(t,file);if(!ok)notSaved++;added++}changed();toast('Añadidos: '+added+'. Recuperados: '+restored+'. Duplicados: '+duplicates+'.'+(notSaved?' Atención: '+notSaved+' no se guardaron permanentemente.':''),notSaved>0);if(added||restored)closeDrawer()}
function addUrls(){const lines=$('urls').value.split(/\r?\n/).map(clean).filter(Boolean),known=new Set(tracks.filter(t=>t.type==='url').map(t=>t.url));let added=0,duplicate=0,invalid=0;for(const line of lines){const parts=line.split('|').map(clean);let artist,title,url;if(parts.length>=3){artist=parts[0];title=parts[1];url=parts.slice(2).join('|')}else if(parts.length===1){url=parts[0];({artist,title}=guessUrl(url))}else{invalid++;continue}if(!isUrl(url)){invalid++;continue}if(known.has(url)){duplicate++;continue}tracks.push({id:id(),type:'url',title:title||'Sin título',artist:artist||UNKNOWN,url,filename:'',source:'Enlace'});known.add(url);added++}if(added){$('urls').value='';changed();closeDrawer()}toast('Enlaces añadidos: '+added+'. Duplicados: '+duplicate+'. Inválidos: '+invalid+'.',invalid>0)}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
function manifest(full=true){return {version:4,format:'mi-espacio-v4',createdAt:new Date().toISOString(),view,tracks:tracks.filter(t=>full||t.type==='url').map((t,i)=>({...t,position:i})),playlists:playlists.map(p=>({...p,ids:p.ids.filter(k=>full||tracks.some(t=>t.id===k&&t.type==='url'))})),listeningHistory:full?listeningHistory:[]}}
function exportJSON(publicOnly=false){const obj=publicOnly?{version:4,canciones:tracks.filter(t=>t.type==='url').map(t=>({id:t.id,titulo:t.title,artista:t.artist,url:t.url}))}:manifest();download(new Blob([JSON.stringify(obj,null,2)+'\n'],{type:'application/json'}),publicOnly?'biblioteca_enlaces.json':'space_jam_organizacion.json');toast('Archivo JSON preparado. Revisa las descargas del navegador.')}
function parseJSON(data){if(!data||typeof data!=='object')throw Error('JSON no válido');let items;if(Array.isArray(data.tracks))items=data.tracks;else if(Array.isArray(data.canciones))items=data.canciones;else throw Error('No se encontró una lista de canciones');if(items.length>10000)throw Error('Demasiadas canciones');return items.map(x=>{const type=x.type==='local'?'local':'url',url=clean(x.url),title=clean(x.title||x.titulo)||'Sin título',artist=clean(x.artist||x.artista)||UNKNOWN;if(type==='url'&&!isUrl(url))return null;return {id:clean(x.id)||id(),type,title,artist,url:type==='url'?url:'',filename:clean(x.filename),size:Number(x.size)||0,lastModified:Number(x.lastModified)||0,mime:clean(x.mime),source:'Importado',favorite:!!x.favorite,folderId:clean(x.folderId),albumId:clean(x.albumId)}}).filter(Boolean)}
async function importJSON(file){try{const data=JSON.parse(await file.text()),items=parseJSON(data);let added=0,updated=0;for(const t of items){if(t.type==='url'){const found=tracks.find(x=>x.type==='url'&&x.url===t.url);if(found){found.title=t.title;found.artist=t.artist;updated++}else{t.id=id();tracks.push(t);added++}}else{const found=tracks.find(x=>x.type==='local'&&x.filename===t.filename&&x.size===t.size);if(found){found.title=t.title;found.artist=t.artist;updated++}}}changed();toast('Organización importada: '+added+' enlaces nuevos y '+updated+' datos actualizados. Los MP3 locales no están en el JSON.')}catch(e){toast('No se pudo importar: '+e.message,true)}}
// ZIP sin compresión: funciona sin bibliotecas externas. El respaldo contiene el audio local.
const zipEncoder=new TextEncoder(),zipDecoder=new TextDecoder('utf-8'),crcTable=(()=>{const a=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;a[n]=c>>>0}return a})();
function crcUpdate(crc,bytes){for(const b of bytes)crc=crcTable[(crc^b)&255]^(crc>>>8);return crc>>>0}
async function fileCRC(blob){let c=0xFFFFFFFF;for(let p=0;p<blob.size;p+=1048576)c=crcUpdate(c,new Uint8Array(await blob.slice(p,p+1048576).arrayBuffer()));return (c^0xFFFFFFFF)>>>0}
function zipLocal(name,size,crc){const b=new ArrayBuffer(30),v=new DataView(b);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint32(14,crc,true);v.setUint32(18,size,true);v.setUint32(22,size,true);v.setUint16(26,name.length,true);return b}
function zipCentral(name,size,crc,offset){const b=new ArrayBuffer(46),v=new DataView(b);v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x0800,true);v.setUint32(16,crc,true);v.setUint32(20,size,true);v.setUint32(24,size,true);v.setUint16(28,name.length,true);v.setUint32(42,offset,true);return b}
function zipEnd(count,size,offset){const b=new ArrayBuffer(22),v=new DataView(b);v.setUint32(0,0x06054b50,true);v.setUint16(8,count,true);v.setUint16(10,count,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);return b}
async function exportZIP(){if(busy)return;busy=true;$('export-zip').disabled=true;try{await saveQueue;const list=tracks.map((t,i)=>({...t,position:i})),entries=[],skipped=[];for(const [i,t] of list.entries()){if(t.type!=='local')continue;let file=null;try{file=await dbGetFile(t.id)}catch{}if(!file){skipped.push(t.title);continue}t.path='audios/'+String(i+1).padStart(4,'0')+(t.filename.match(/\.[a-z0-9]{1,6}$/i)?.[0]||'.mp3');entries.push({path:t.path,blob:file})}if(skipped.length&&!confirm(skipped.length+' MP3 no están disponibles para incluir en el ZIP. ¿Exportar los demás?'))return;const m={version:4,format:'mi-espacio-v11-zip',tracks:list,playlists,listeningHistory,v11:v11ExportState()};entries.unshift({path:'biblioteca.json',blob:new Blob([JSON.stringify(m,null,2)],{type:'application/json'})});const parts=[],centers=[];let offset=0,centralSize=0;for(let i=0;i<entries.length;i++){const entry=entries[i],name=zipEncoder.encode(entry.path),size=entry.blob.size;if(size>0xFFFFFFFF||offset+30+name.length+size>0xFFFFFFFF)throw Error('Se supera el límite ZIP de 4 GB');toast('Preparando respaldo '+(i+1)+'/'+entries.length+'…');const crc=await fileCRC(entry.blob);parts.push(zipLocal(name,size,crc),name,entry.blob);centers.push(zipCentral(name,size,crc,offset),name);offset+=30+name.length+size;centralSize+=46+name.length}if(entries.length>65535||offset+centralSize>0xFFFFFFFF)throw Error('ZIP demasiado grande');download(new Blob([...parts,...centers,zipEnd(entries.length,centralSize,offset)],{type:'application/zip'}),'space_jam_biblioteca.zip');toast('ZIP generado con '+(entries.length-1)+' archivos locales y '+tracks.filter(t=>t.type==='url').length+' enlaces.')}catch(e){toast('No se pudo exportar ZIP: '+e.message,true)}finally{busy=false;$('export-zip').disabled=false}}
const u16=(v,p)=>v.getUint16(p,true),u32=(v,p)=>v.getUint32(p,true);
async function zipEntries(file){const start=Math.max(0,file.size-65557),tail=new Uint8Array(await file.slice(start).arrayBuffer()),v=new DataView(tail.buffer);let e=-1;for(let p=tail.length-22;p>=0;p--){if(u32(v,p)===0x06054b50&&p+22+u16(v,p+20)===tail.length){e=p;break}}if(e<0)throw Error('ZIP inválido o incompatible');const count=u16(v,e+10),size=u32(v,e+12),dirStart=u32(v,e+16);if(count>10000||size>32*1024*1024||dirStart+size>file.size)throw Error('Índice ZIP incompatible');const dir=new DataView(await file.slice(dirStart,dirStart+size).arrayBuffer()),out=new Map();let p=0;for(let i=0;i<count;i++){if(p+46>dir.byteLength||u32(dir,p)!==0x02014b50)throw Error('Índice ZIP dañado');const flags=u16(dir,p+8),method=u16(dir,p+10),packed=u32(dir,p+20),unpacked=u32(dir,p+24),nameLength=u16(dir,p+28),extra=u16(dir,p+30),comment=u16(dir,p+32),offset=u32(dir,p+42);if(p+46+nameLength+extra+comment>dir.byteLength)throw Error('ZIP truncado');if((flags&1)||method!==0||packed!==unpacked)throw Error('Solo se admite ZIP sin compresión');const name=zipDecoder.decode(new Uint8Array(dir.buffer,p+46,nameLength));if(out.has(name))throw Error('ZIP con entradas duplicadas');out.set(name,{size:unpacked,offset});p+=46+nameLength+extra+comment}return out}
async function zipBlob(file,entry){const head=new DataView(await file.slice(entry.offset,entry.offset+30).arrayBuffer());if(head.byteLength!==30||u32(head,0)!==0x04034b50)throw Error('Entrada ZIP inválida');const start=entry.offset+30+u16(head,26)+u16(head,28);if(start+entry.size>file.size)throw Error('Audio incompleto');return file.slice(start,start+entry.size)}
async function importZIP(file){if(busy)return;busy=true;$('import-zip').disabled=true;try{const entries=await zipEntries(file),entry=entries.get('biblioteca.json');if(!entry||entry.size>5*1024*1024)throw Error('No se encontró biblioteca.json');const manifest=JSON.parse(await (await zipBlob(file,entry)).text());if(![2,4,11].includes(manifest.version)||!Array.isArray(manifest.tracks)||manifest.tracks.length>10000)throw Error('Biblioteca ZIP incompatible');let added=0,skipped=0,unsaved=0;for(const [i,raw] of manifest.tracks.entries()){if(!raw||typeof raw!=='object')continue;const type=raw.type==='url'?'url':raw.type==='local'?'local':manifest.version===2?'local':'url',name=clean(raw.filename),url=clean(raw.url);if(type==='url'){if(!isUrl(url)||tracks.some(x=>x.type==='url'&&x.url===url)){skipped++;continue}tracks.push({id:id(),type:'url',title:clean(raw.title)||'Sin título',artist:clean(raw.artist)||UNKNOWN,url,filename:'',source:'Importado',favorite:!!raw.favorite,folderId:clean(raw.folderId),albumId:clean(raw.albumId)});added++;continue}if(tracks.some(x=>x.type==='local'&&x.filename===name&&x.size===Number(raw.size))){skipped++;continue}const path=clean(raw.path),audioEntry=entries.get(path);if(!audioEntry){skipped++;continue}if(!/^audios\/[0-9]{4,}\.[a-z0-9]{1,6}$/i.test(path))throw Error('Ruta de audio no válida');const blob=await zipBlob(file,audioEntry),local=new File([blob],name||'audio.mp3',{type:clean(raw.mime)||'audio/mpeg',lastModified:Number(raw.lastModified)||Date.now()}),t={id:id(),type:'local',title:clean(raw.title)||fileName(name),artist:clean(raw.artist)||UNKNOWN,url:'',filename:local.name,size:local.size,lastModified:local.lastModified,mime:local.type,source:'Importado',favorite:!!raw.favorite,folderId:clean(raw.folderId),albumId:clean(raw.albumId)};tracks.push(t);if(!await saveFile(t,local))unsaved++;added++;if(i%5===0)toast('Importando '+(i+1)+'/'+manifest.tracks.length+'…')}changed();toast('ZIP importado: '+added+' añadidos, '+skipped+' omitidos.'+(unsaved?' '+unsaved+' no guardados.':''),unsaved>0)}catch(e){toast('No se pudo importar ZIP: '+e.message,true)}finally{busy=false;$('import-zip').disabled=false}}
async function migrateV3(){let old;try{old=JSON.parse(localStorage.getItem('mi_espacio_editor_v3')||'null')}catch{}if(!old?.canciones?.length)return false;let oldDb=null;try{oldDb=await new Promise((res,rej)=>{const req=indexedDB.open('mi_espacio_v3_archivos');req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error)})}catch{}let n=0;for(const raw of old.canciones){const t={id:id(),type:raw.type==='local'?'local':'url',title:clean(raw.title)||'Sin título',artist:clean(raw.artist)||UNKNOWN,url:clean(raw.url),filename:clean(raw.filename),size:Number(raw.size)||0,lastModified:Number(raw.lastModified)||0,mime:clean(raw.mime),source:'Versión anterior'};if(t.type==='url'&&!isUrl(t.url))continue;if(t.type==='local'){let file=null;if(oldDb?.objectStoreNames.contains('files')){try{file=await new Promise((res,rej)=>{const q=oldDb.transaction('files','readonly').objectStore('files').get(raw.id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>rej(q.error)})}catch{}}if(file instanceof Blob){t.size=file.size;t.filename=t.filename||file.name;await saveFile(t,file)}}tracks.push(t);n++}oldDb?.close();if(n){await saveTracks();toast('Se encontraron '+n+' elementos de V3. Comprueba los archivos locales.');return true}return false}
async function init(){audio.volume=.75;try{const prefs=JSON.parse(localStorage.getItem('mi_espacio_v4_prefs')||'null');if(prefs){storedPrefs=prefs;view=prefs.view==='manual'?'manual':'artist';repeat=['off','all','one'].includes(prefs.repeat)?prefs.repeat:'off';shuffle=!!prefs.shuffle;audio.volume=Number.isFinite(Number(prefs.volume))?Math.max(0,Math.min(1,Number(prefs.volume))):.75;sourceFilter=['all','url','local'].includes(prefs.sourceFilter)?prefs.sourceFilter:'all';artistFilter=clean(prefs.artistFilter);document.documentElement.dataset.theme=prefs.theme==='dark'?'dark':'light'}}catch{}$('theme').replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));$('volume').value=audio.volume;$('volume-label').textContent=Math.round(audio.volume*100)+'%';try{db=await openDb();dbOk=true;tracks=(await dbAll('tracks')).sort((a,b)=>(a.position??0)-(b.position??0)).map(({position,...rest})=>rest);availableIds=new Set(await dbKeys('files'));await loadExtras();if(!tracks.length){tracks=fallbackTracks();if(tracks.length)await saveTracks();else await migrateV3()}setStorage('Guardado local disponible','ok')}catch(e){dbOk=false;loadExtrasFallback();if(!tracks.length)tracks=fallbackTracks();let metadataOk=false;try{localStorage.setItem('mi_espacio_v4_probe','1');localStorage.removeItem('mi_espacio_v4_probe');metadataOk=true}catch{}setStorage(metadataOk?'Solo organización; audio no guardado':'Sin guardado permanente','bad');toast('No se pudo activar IndexedDB. Los MP3 podrían perderse al cerrar; conserva un respaldo.',true)}render()}
$('add').onclick=()=>openDrawer('add');$('tools').onclick=$('side-tools').onclick=$('mobile-tools').onclick=()=>openDrawer('options');$('drawer-close').onclick=closeDrawer;$('backdrop').onclick=()=>{closeEdit();closePlaylistModal();closeDrawer()};$('tab-local').onclick=()=>setAddTab('local');$('tab-url').onclick=()=>setAddTab('url');$('tab-archive').onclick=()=>setAddTab('archive');$('choose-files').onclick=()=>$('files').click();$('files').onchange=e=>{const list=[...e.target.files];e.target.value='';void addFiles(list)};
const dropzone=$('dropzone');dropzone.ondragover=e=>{e.preventDefault();dropzone.classList.add('dragover')};dropzone.ondragleave=()=>dropzone.classList.remove('dragover');dropzone.ondrop=e=>{e.preventDefault();dropzone.classList.remove('dragover');void addFiles([...e.dataTransfer.files])};$('add-urls').onclick=addUrls;
$('theme').onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');$('search').oninput=e=>{search=artistKey(e.target.value);render()};$('source-filter').onchange=e=>{sourceFilter=e.target.value;artistFilter='';savePrefs();render()};$('nav-all').onclick=()=>{sourceFilter='all';artistFilter='';savePrefs();render()};$('nav-url').onclick=()=>{sourceFilter='url';artistFilter='';savePrefs();render()};$('nav-local').onclick=()=>{sourceFilter='local';artistFilter='';savePrefs();render()};$('view-artist').onclick=()=>{view='artist';savePrefs();render()};$('view-manual').onclick=()=>{view='manual';savePrefs();render()};$('select-all').onchange=e=>{if(e.target.checked)tracks.forEach(t=>selected.add(t.id));else selected.clear();render()};$('select-visible').onclick=()=>{ordered().forEach(t=>selected.add(t.id));render()};$('deselect').onclick=()=>{selected.clear();render()};$('bulk-apply').onclick=()=>{const artist=clean($('bulk-artist').value);if(!artist||!selected.size){toast('Marca canciones y escribe un artista.',true);return}let n=0;for(const t of tracks)if(selected.has(t.id)){t.artist=artist;n++}selected.clear();$('bulk-artist').value='';changed();toast('Artista asignado a '+n+' canciones.')};$('bulk-remove').onclick=()=>removeTracks([...selected]);$('sort-az').onclick=()=>{tracks.sort((a,b)=>collator.compare(a.artist,b.artist)||collator.compare(a.title,b.title));changed();toast('Ordenado por artista y título.')};
$('edit-cancel').onclick=closeEdit;$('edit-save').onclick=()=>{const t=tracks.find(x=>x.id===editId);if(!t)return;const title=clean($('edit-name').value),artist=clean($('edit-artist').value);if(!title||!artist){toast('El título y el artista son obligatorios.',true);return}if(t.type==='url'){const url=clean($('edit-url').value);if(!isUrl(url)){toast('Escribe una URL http o https válida.',true);return}t.url=url;if(currentId===t.id)stopAudio()}t.title=title;t.artist=artist;closeEdit();changed();toast('Archivo actualizado.')};
$('preview-toggle').onclick=togglePreview;$('preview-quick').onclick=togglePlay;$('play').onclick=togglePlay;$('prev').onclick=()=>nextTrack(-1);$('next').onclick=()=>nextTrack(1);$('shuffle').onclick=()=>{shuffle=!shuffle;shuffleBag=[];shuffleStarted=false;savePrefs();render()};$('repeat').onclick=()=>{repeat=repeat==='off'?'all':repeat==='all'?'one':'off';savePrefs();render();toast('Repetición: '+({off:'desactivada',all:'toda la lista',one:'canción actual'}[repeat]))};$('volume').oninput=e=>{audio.volume=Number(e.target.value);$('volume-label').textContent=Math.round(audio.volume*100)+'%';savePrefs()};$('seek').oninput=e=>{if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=Number(e.target.value)/100*audio.duration};audio.onloadedmetadata=()=>{$('duration').textContent=formatTime(audio.duration);$('seek').disabled=!Number.isFinite(audio.duration)};audio.ontimeupdate=()=>{$('elapsed').textContent=formatTime(audio.currentTime);if(Number.isFinite(audio.duration)&&audio.duration>0)$('seek').value=100*audio.currentTime/audio.duration};audio.onplay=audio.onpause=()=>{$('play').replaceChildren(icon(audio.paused?'play':'pause'));$('play').setAttribute('aria-label',audio.paused?'Reproducir':'Pausar');updatePreviewStatus();renderList()};audio.onended=()=>nextTrack(1,true);audio.onerror=()=>{if(currentId)toast('No se pudo cargar el audio. Comprueba el enlace o el archivo.',true)};
$('export-json').onclick=()=>exportJSON(false);$('export-public').onclick=()=>exportJSON(true);$('import-json').onclick=()=>$('json-file').click();$('json-file').onchange=e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importJSON(f)};$('export-zip').onclick=()=>void exportZIP();$('import-zip').onclick=()=>$('zip-file').click();$('zip-file').onchange=e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importZIP(f)};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeEdit();closePlaylistModal();closeDrawer()}if((e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.tagName==='SELECT'||$('drawer').classList.contains('open')||$('edit-modal').classList.contains('open')||$('playlist-modal').classList.contains('open')||document.querySelector('.v11-modal.open')))return;if(e.altKey&&e.key.toLowerCase()==='p'){e.preventDefault();togglePreview();return}if(e.code==='Space'){e.preventDefault();togglePlay()}if(e.ctrlKey&&e.key.toLowerCase()==='f'){e.preventDefault();$('search').focus()}});
window.addEventListener('beforeunload',()=>{if(currentObjectUrl)URL.revokeObjectURL(currentObjectUrl)});

/* V6 — Colecciones, actividad e importación de Archive.org */
const EXTRA_PLAYLISTS='mi_espacio_v6_playlists', EXTRA_PLAYS='mi_espacio_v6_history';
function sanitizePlaylists(raw){return Array.isArray(raw)?raw.slice(0,100).filter(p=>p&&typeof p==='object'&&typeof p.name==='string'&&Array.isArray(p.ids)).map(p=>({id:clean(p.id)||id(),name:clean(p.name).slice(0,80)||'Sin nombre',ids:[...new Set(p.ids.filter(x=>typeof x==='string'))].slice(0,10000)})):[]}
function sanitizeHistory(raw){return Array.isArray(raw)?raw.slice(0,500).filter(x=>x&&typeof x==='object'&&typeof x.title==='string').map(x=>({id:clean(x.id)||id(),trackId:clean(x.trackId),title:clean(x.title),artist:clean(x.artist),playedAt:clean(x.playedAt)})):[]}
function loadExtrasFallback(){try{playlists=sanitizePlaylists(JSON.parse(localStorage.getItem(EXTRA_PLAYLISTS)||'[]'))}catch{playlists=[]}try{listeningHistory=sanitizeHistory(JSON.parse(localStorage.getItem(EXTRA_PLAYS)||'[]'))}catch{listeningHistory=[]}}
async function loadExtras(){loadExtrasFallback();try{const [p,h]=await Promise.all([dbAll('playlists'),dbAll('plays')]);if(p.length)playlists=sanitizePlaylists(p);if(h.length)listeningHistory=sanitizeHistory(h).sort((a,b)=>b.playedAt.localeCompare(a.playedAt)).slice(0,500)}catch(e){console.warn('No se pudieron leer colecciones:',e)}}
function saveExtras(){try{localStorage.setItem(EXTRA_PLAYLISTS,JSON.stringify(playlists));localStorage.setItem(EXTRA_PLAYS,JSON.stringify(listeningHistory))}catch(e){if(!dbOk)setStorage('No se guardaron las colecciones','bad')}
 return queueTask(async()=>{const tx=db.transaction(['playlists','plays'],'readwrite');const p=tx.objectStore('playlists'),h=tx.objectStore('plays');p.clear();h.clear();for(const x of playlists)p.put(x);for(const x of listeningHistory)h.put(x);await txDone(tx)})}
function activePlaylist(){return playlists.find(p=>p.id===activePlaylistId)||null}
function openCollection(kind,pid=null){activeCollection=kind;activePlaylistId=kind==='playlist'?pid:null;artistFilter='';sourceFilter='all';selected.clear();view=kind==='playlist'?'manual':view;shuffleBag=[];shuffleStarted=false;savePrefs();render()}
function openPlaylistModal(playlist=null){playlistEditId=playlist?.id||null;$('playlist-modal-title').textContent=playlist?'Renombrar lista':'Nueva lista';$('playlist-name').value=playlist?.name||'';$('playlist-modal').classList.add('open');$('playlist-modal').setAttribute('aria-hidden','false');$('backdrop').classList.add('show');$('playlist-name').focus()}
function closePlaylistModal(){$('playlist-modal').classList.remove('open');$('playlist-modal').setAttribute('aria-hidden','true');playlistEditId=null;if(!$('drawer').classList.contains('open')&&!$('edit-modal').classList.contains('open'))$('backdrop').classList.remove('show')}
function savePlaylistModal(){const name=clean($('playlist-name').value).slice(0,80);if(!name){toast('Escribe un nombre para la lista.',true);return}let p=playlistEditId?activePlaylist():null;if(playlistEditId)p=playlists.find(x=>x.id===playlistEditId);if(p){p.name=name;toast('Lista renombrada.')}else{p={id:id(),name,ids:[]};playlists.push(p);toast('Lista creada. Marca canciones y añádelas.')}closePlaylistModal();void saveExtras();openCollection('playlist',p.id)}
function addToPlaylist(){const p=playlists.find(x=>x.id===$('bulk-playlist').value);if(!p){toast('Elige primero una lista de destino.',true);return}let count=0;for(const t of tracks)if(selected.has(t.id)&&!p.ids.includes(t.id)){p.ids.push(t.id);count++}selected.clear();void saveExtras();render();toast(count+' canciones añadidas a «'+p.name+'».')}
function unlinkFromPlaylist(){const p=activePlaylist();if(!p)return;const before=p.ids.length;p.ids=p.ids.filter(k=>!selected.has(k));selected.clear();void saveExtras();render();toast((before-p.ids.length)+' canciones retiradas de esta lista. No se borraron de la biblioteca.')}
function deletePlaylist(){const p=activePlaylist();if(!p||!confirm('¿Eliminar la lista «'+p.name+'»? Las canciones no se borrarán.'))return;playlists=playlists.filter(x=>x.id!==p.id);void saveExtras();openCollection('library');toast('Lista eliminada; canciones conservadas.')}
function moveInPlaylist(from,to){const p=activePlaylist();if(!p)return;const i=p.ids.indexOf(from),j=p.ids.indexOf(to);if(i<0||j<0||i===j)return;p.ids.splice(i,1);p.ids.splice(j,0,from);void saveExtras();render()}
function moveInPlaylistBy(key,d){const p=activePlaylist();if(!p)return;const i=p.ids.indexOf(key),j=i+d;if(i<0||j<0||j>=p.ids.length)return;[p.ids[i],p.ids[j]]=[p.ids[j],p.ids[i]];void saveExtras();render()}
function logPlayback(){if(!pendingHistoryId||currentId!==pendingHistoryId)return;const t=tracks.find(x=>x.id===currentId);pendingHistoryId=null;if(!t)return;listeningHistory.unshift({id:id(),trackId:t.id,title:t.title,artist:t.artist||UNKNOWN,playedAt:new Date().toISOString()});listeningHistory=listeningHistory.slice(0,500);$('nav-history-n').textContent=listeningHistory.length;void saveExtras();if(activeCollection==='history')render()}
function renderHistory(){const box=$('history-list');box.replaceChildren();$('nav-history-n').textContent=listeningHistory.length;if(!listeningHistory.length){const empty=document.createElement('div');empty.className='empty';empty.innerHTML='<h3>Sin actividad registrada</h3><p>Cuando reproduzcas una canción, aparecerá aquí con su fecha y hora.</p>';box.append(empty);return}
 for(const item of listeningHistory){const row=document.createElement('div');row.className='history-row';const title=document.createElement('div'),strong=document.createElement('strong'),sub=document.createElement('span');strong.textContent=item.title;sub.className='muted';sub.textContent='Reproducción registrada';title.append(strong,sub);const artist=document.createElement('span');artist.className='muted history-artist';artist.textContent=item.artist||UNKNOWN;const when=document.createElement('span');when.className='muted history-time';const d=new Date(item.playedAt);when.textContent=Number.isNaN(d.getTime())?'Fecha desconocida':new Intl.DateTimeFormat('es-PE',{dateStyle:'short',timeStyle:'short'}).format(d);const b=document.createElement('button');b.className='btn small';b.textContent='Abrir';const found=tracks.find(t=>t.id===item.trackId);b.disabled=!found;b.title=found?'Reproducir esta canción':'Ya no está en la biblioteca';b.onclick=()=>void selectTrack(item.trackId,true);row.append(title,artist,when,b);box.append(row)}}
/* Archive.org: búsqueda por palabras o enlace directo, sin clave de API */
let archiveSearchTerm='',archiveSearchPage=0,archiveSearchTotal=0,archiveSearchMode='link',archiveSearchSeen=new Set(),archiveLoadErrors=0;
function archiveMessage(message,error=false){const el=$('archive-message');el.textContent=message;el.classList.toggle('hidden',!message);el.classList.toggle('error',error)}
function parseArchiveLink(value){let u;try{u=new URL(value)}catch{throw Error('Escribe una URL de Archive.org o usa el buscador de artistas y canciones.')}if(!['archive.org','www.archive.org'].includes(u.hostname)||u.protocol!=='https:')throw Error('Introduce una URL https://archive.org válida.');const parts=u.pathname.split('/').filter(Boolean);if(!['details','download','embed','metadata'].includes(parts[0])||!parts[1])throw Error('Utiliza una URL de /details/ o /download/ de Archive.org.');const identifier=decodeURIComponent(parts[1]);if(identifier.length>180||identifier.includes('/')||identifier==='.')throw Error('Identificador no válido.');const specific=parts.length>2?decodeURIComponent(parts.slice(2).join('/')).replace(/\+/g,' '):'';return {identifier,specific}}
function archiveAudioFiles(data,identifier){const files=Array.isArray(data.files)?data.files:[];const result=[],used=new Set();for(const f of files){if(!f||typeof f.name!=='string'||!/\.(mp3|m4a|ogg|oga|wav)$/i.test(f.name))continue;if(/_64kb\.mp3$/i.test(f.name)&&files.some(x=>x?.name===f.name.replace(/_64kb\.mp3$/i,'.mp3')))continue;if(used.has(f.name))continue;used.add(f.name);const parsed=splitName(f.name.split('/').pop()),creator=Array.isArray(data.metadata?.creator)?data.metadata.creator[0]:data.metadata?.creator;const artist=clean(f.artist)||(parsed.artist!==UNKNOWN?parsed.artist:clean(creator)||UNKNOWN);const title=clean(f.title)||parsed.title;const path=f.name.split('/').map(encodeURIComponent).join('/');result.push({title,artist,url:'https://archive.org/download/'+encodeURIComponent(identifier)+'/'+path,name:f.name,selected:true,identifier})}return result}
async function archiveFetchJSON(url,timeoutMs=16000){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),timeoutMs);try{const response=await fetch(url,{signal:controller.signal,credentials:'omit'});if(!response.ok)throw Error('Archive.org respondió '+response.status);return await response.json()}finally{clearTimeout(timeout)}}
function archiveSetBusy(busy){archiveBusy=busy;$('archive-check').disabled=busy;$('archive-search').disabled=busy;$('archive-more').disabled=busy;$('archive-check').textContent=busy?'Consultando…':'Consultar enlace';$('archive-search').textContent=busy?'Buscando…':'Buscar';$('archive-more').textContent=busy?'Buscando…':'Ver más resultados'}
function archiveReset(mode){archiveCandidates=[];archiveSearchMode=mode;archiveSearchPage=0;archiveSearchTotal=0;archiveSearchSeen=new Set();archiveLoadErrors=0;$('archive-results').classList.add('hidden');$('archive-more').style.display='none';archiveMessage('')}
function archiveNormalize(text){return String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es')}
function archiveMatchScore(c,term,record){const q=archiveNormalize(term),song=archiveNormalize(c.title+' '+c.artist+' '+c.name),group=archiveNormalize(record.title+' '+record.creator);return song.includes(q)?2:group.includes(q)?1:0}
async function searchArchive(more=false){if(archiveBusy)return;const term=clean($('archive-query').value).trim();if(term.length<2){archiveMessage('Escribe al menos dos caracteres del artista o de la canción.',true);return}if(/^https?:\/\//i.test(term)){$('archive-url').value=term;return checkArchive()}if(!more||term!==archiveSearchTerm){archiveReset('search');archiveSearchTerm=term}archiveSetBusy(true);archiveMessage('Buscando publicaciones de audio…');const page=archiveSearchPage+1;
 try{
  // Archive.org usa búsqueda Solr para localizar publicaciones, no canciones individuales.
  const quoted=term.replace(/[\\"]/g,' ').replace(/[(){}\[\]:+~^*?!|&]/g,' ').trim();
  const params=new URLSearchParams();params.set('q','mediatype:audio AND "'+quoted+'"');params.append('fl[]','identifier');params.append('fl[]','title');params.append('fl[]','creator');params.set('rows','12');params.set('page',String(page));params.set('output','json');params.append('sort[]','downloads desc');
  const data=await archiveFetchJSON('https://archive.org/advancedsearch.php?'+params.toString(),20000);
  const response=data?.response,docs=Array.isArray(response?.docs)?response.docs:[];
  if(!response||!Array.isArray(response.docs))throw Error('La respuesta de búsqueda no tiene el formato esperado.');
  archiveSearchTotal=Math.max(0,Number(response.numFound)||0);archiveSearchPage=page;
  if(!docs.length){archiveMessage(archiveCandidates.length?'No hay más publicaciones para esta búsqueda.':'No se encontraron publicaciones de audio. Prueba otro nombre o una canción.',false);$('archive-more').style.display='none';if(archiveCandidates.length)renderArchiveResults();return}
  const entries=docs.filter(d=>typeof d.identifier==='string'&&!archiveSearchSeen.has(d.identifier));entries.forEach(d=>archiveSearchSeen.add(d.identifier));
  let processed=0;const batches=[];for(let i=0;i<entries.length;i+=4)batches.push(entries.slice(i,i+4));
  const found=[];let failed=0;
  for(const batch of batches){const results=await Promise.all(batch.map(async doc=>{try{const metadata=await archiveFetchJSON('https://archive.org/metadata/'+encodeURIComponent(doc.identifier),10000);if(!metadata||!Array.isArray(metadata.files))return [];const title=Array.isArray(doc.title)?doc.title[0]:doc.title,creator=Array.isArray(doc.creator)?doc.creator[0]:doc.creator;const rec={title:clean(title)||clean(metadata.metadata?.title)||doc.identifier,creator:clean(creator)||clean(metadata.metadata?.creator)||''};const files=archiveAudioFiles(metadata,doc.identifier).slice(0,50);for(const f of files){f.selected=false;f.collection=rec.title;f.collectionCreator=rec.creator;f.relevance=archiveMatchScore(f,term,rec)}return files}catch(e){failed++;return []}}));for(const list of results)found.push(...list);processed+=batch.length;archiveMessage('Revisando archivos de audio… '+processed+'/'+entries.length)}
  archiveLoadErrors+=failed;
  // Priorizar canciones coincidentes; no descartar el resto de pistas de la publicación.
  const groupScores=new Map();for(const f of found)groupScores.set(f.identifier,Math.max(groupScores.get(f.identifier)||0,f.relevance));found.sort((a,b)=>(groupScores.get(b.identifier)||0)-(groupScores.get(a.identifier)||0)||a.identifier.localeCompare(b.identifier,'es')||b.relevance-a.relevance);
  const known=new Set(archiveCandidates.map(c=>c.url));for(const f of found){if(!known.has(f.url)){archiveCandidates.push(f);known.add(f.url)}}
  const moreAvailable=archiveSearchPage*12<archiveSearchTotal;
  $('archive-more').style.display=moreAvailable?'inline-flex':'none';
  if(archiveCandidates.length){renderArchiveResults();archiveMessage(archiveCandidates.length+' pistas encontradas en publicaciones de Archive.org.'+(failed?' '+failed+' publicaciones no pudieron consultarse.':'')+(moreAvailable?' Puedes cargar más resultados.':''));}
  else archiveMessage('No se encontraron pistas compatibles en estas publicaciones.'+(moreAvailable?' Pulsa «Ver más resultados» para continuar.':'')+(failed?' Algunas publicaciones no pudieron consultarse.':''),false);
  if(!archiveCandidates.length&&moreAvailable){$('archive-results').classList.remove('hidden');updateArchiveCount()}
 }catch(e){archiveMessage('No se pudo buscar en Archive.org: '+(e.name==='AbortError'?'la consulta tardó demasiado':e.message)+'. Revisa la conexión o prueba un enlace directo.',true);toast('Error al buscar en Archive.org.',true)}finally{archiveSetBusy(false)}}
async function checkArchive(){if(archiveBusy)return;const value=$('archive-url').value.trim();if(!value){archiveMessage('Pega un enlace o utiliza el buscador de arriba.',true);return}if(!/^https?:\/\//i.test(value)){$('archive-query').value=value;return searchArchive(false)}archiveReset('link');archiveSetBusy(true);archiveMessage('Consultando los archivos del enlace…');try{const {identifier,specific}=parseArchiveLink(value);const data=await archiveFetchJSON('https://archive.org/metadata/'+encodeURIComponent(identifier));if(!data?.metadata||!Array.isArray(data.files))throw Error('No se encontró un registro público con archivos.');archiveCandidates=archiveAudioFiles(data,identifier);if(!archiveCandidates.length)throw Error('No se encontraron archivos de audio compatibles en esta publicación.');if(archiveCandidates.length>500)throw Error('La publicación contiene más de 500 audios; usa un enlace más específico.');if(specific){const norm=x=>x.replace(/\+/g,' ').replace(/%20/g,' ').toLocaleLowerCase();let matches=0;for(const c of archiveCandidates){c.selected=norm(c.name)===norm(specific);if(c.selected)matches++}if(!matches){for(const c of archiveCandidates)c.selected=false;toast('El archivo indicado no coincidió exactamente. Marca manualmente el que quieras.',true)}}for(const c of archiveCandidates){c.collection=clean(data.metadata?.title)||identifier;c.collectionCreator=clean(data.metadata?.creator)||''}renderArchiveResults();archiveMessage('Se encontraron '+archiveCandidates.length+' audios. Marca los que quieras añadir.')}catch(e){archiveMessage('No se pudo consultar Archive.org: '+(e.name==='AbortError'?'tiempo de espera agotado':e.message),true);toast('No se pudo consultar el enlace.',true)}finally{archiveSetBusy(false)}}
function renderArchiveResults(){
 const box=$('archive-items');box.replaceChildren();$('archive-results').classList.remove('hidden');
 // Agrupar por identificador de publicación, incluso cuando los resultados no sean contiguos.
 const groups=new Map();
 archiveCandidates.forEach((c,index)=>{const key=c.identifier||'sin-origen';if(!groups.has(key))groups.set(key,[]);groups.get(key).push({c,index})});
 for(const [key,items] of groups){
  const first=items[0].c;
  const group=document.createElement('div');group.className='archive-group';
  const left=document.createElement('div');left.className='archive-group-left';
  const pick=document.createElement('label');pick.className='archive-group-pick';
  const check=document.createElement('input');check.type='checkbox';check.dataset.archiveGroup=key;
  check.setAttribute('aria-label','Seleccionar todas las pistas de '+(first.collection||key));
  check.title='Seleccionar o desmarcar toda esta publicación';
  check.onchange=()=>{for(const {c} of items)c.selected=check.checked;updateArchiveCount()};
  pick.append(check);
  const detail=document.createElement('div');detail.className='archive-group-title';
  const strong=document.createElement('strong');strong.textContent=first.collection||'Publicación de Archive.org';
  const sub=document.createElement('span');sub.className='archive-group-info';sub.textContent=first.collectionCreator||'Archivo de audio';
  detail.append(strong,sub);left.append(pick,detail);
  const actions=document.createElement('div');actions.className='archive-group-actions';
  const count=document.createElement('span');count.className='archive-group-count';count.dataset.archiveGroupCount=key;
  const link=document.createElement('a');link.href='https://archive.org/details/'+encodeURIComponent(key);
  link.target='_blank';link.rel='noopener noreferrer';link.textContent='Ver origen';
  actions.append(count,link);group.append(left,actions);box.append(group);
  for(const {c,index} of items){
   const label=document.createElement('label');label.className='archive-item';
   const chk=document.createElement('input');chk.type='checkbox';chk.dataset.archiveIndex=String(index);
   chk.checked=!!c.selected;chk.onchange=()=>{c.selected=chk.checked;updateArchiveCount()};
   const txt=document.createElement('span');txt.className='name';
   const title=document.createElement('strong');title.textContent=c.title;
   const desc=document.createElement('span');desc.className='muted';desc.textContent=c.artist+' · '+c.name;
   txt.append(title,desc);label.append(chk,txt);box.append(label)
  }
 }
 updateArchiveCount();
}
function updateArchiveCount(){
 const count=archiveCandidates.filter(c=>c.selected).length;
 $('archive-summary').textContent=count+' seleccionadas de '+archiveCandidates.length;
 $('archive-import').disabled=count===0;
 const all=$('archive-select-all');all.checked=archiveCandidates.length>0&&count===archiveCandidates.length;
 all.indeterminate=count>0&&count<archiveCandidates.length;
 const box=$('archive-items');
 // Sin reconstruir el listado: mantiene la posición del scroll y los checkboxes visibles.
 box.querySelectorAll('input[data-archive-index]').forEach(chk=>{
  const item=archiveCandidates[Number(chk.dataset.archiveIndex)];if(item)chk.checked=!!item.selected
 });
 box.querySelectorAll('input[data-archive-group]').forEach(chk=>{
  const items=archiveCandidates.filter(c=>(c.identifier||'sin-origen')===chk.dataset.archiveGroup);
  const selectedCount=items.filter(c=>c.selected).length;
  chk.checked=items.length>0&&selectedCount===items.length;
  chk.indeterminate=selectedCount>0&&selectedCount<items.length;
  const counter=[...box.querySelectorAll('[data-archive-group-count]')].find(x=>x.dataset.archiveGroupCount===chk.dataset.archiveGroup);
  if(counter)counter.textContent=selectedCount+'/'+items.length+' seleccionadas'
 });
}
function importArchive(){const known=new Set(tracks.filter(t=>t.type==='url').map(t=>t.url));let added=0,duplicates=0;for(const c of archiveCandidates.filter(c=>c.selected)){if(known.has(c.url)){duplicates++;continue}tracks.push({id:id(),type:'url',title:clean(c.title)||'Sin título',artist:clean(c.artist)||UNKNOWN,url:c.url,filename:'',source:'Archive.org'});known.add(c.url);added++}if(added){changed();closeDrawer()}toast('Archive.org: '+added+' añadidas'+(duplicates?' · '+duplicates+' repetidas omitidas':'')+'.')}
function mergeExtrasFromManifest(data,before){if(!data||typeof data!=='object')return;const mapping=new Map();for(const raw of before){if(!raw||typeof raw!=='object')continue;const type=raw.type==='url'?'url':'local';const found=type==='url'?tracks.find(t=>t.type==='url'&&t.url===raw.url):tracks.find(t=>t.type==='local'&&t.filename===raw.filename&&t.size===Number(raw.size));if(found&&typeof raw.id==='string')mapping.set(raw.id,found.id)}let count=0;for(const p of sanitizePlaylists(data.playlists)){const ids=[...new Set(p.ids.map(k=>mapping.get(k)).filter(Boolean))];if(!ids.length&&p.ids.length)continue;playlists.push({id:id(),name:p.name,ids});count++}for(const h of sanitizeHistory(data.listeningHistory)){const trackId=mapping.get(h.trackId);if(trackId)listeningHistory.push({...h,id:id(),trackId})}listeningHistory.sort((a,b)=>b.playedAt.localeCompare(a.playedAt));listeningHistory=listeningHistory.slice(0,500);if(count||data.listeningHistory?.length){void saveExtras();render()}}
// Se reutiliza la biblioteca V5 sin perder sus archivos guardados.
const v5Filtered=filtered;filtered=function(){let list=v5Filtered();if(activeCollection==='playlist'){const p=activePlaylist();const ids=new Set(p?.ids||[]);list=list.filter(t=>ids.has(t.id))}return list};
const v5Ordered=ordered;ordered=function(){if(activeCollection==='playlist'){const p=activePlaylist();const order=new Map((p?.ids||[]).map((key,i)=>[key,i]));return filtered().sort((a,b)=>(order.get(a.id)??999999)-(order.get(b.id)??999999))}return v5Ordered()};
const v5RenderNav=renderNav;renderNav=function(){v5RenderNav();for(const btn of ['nav-all','nav-url','nav-local'])$(btn).classList.toggle('active',activeCollection==='library'&&$(btn).classList.contains('active'));$('nav-history').classList.toggle('active',activeCollection==='history');$('nav-history-n').textContent=listeningHistory.length;$('artist-nav').querySelectorAll('button').forEach(b=>{const prior=b.onclick;b.onclick=()=>{activeCollection='library';activePlaylistId=null;prior()}});const nav=$('playlist-nav');nav.replaceChildren();for(const p of playlists){const b=document.createElement('button');b.className='navitem'+(activeCollection==='playlist'&&activePlaylistId===p.id?' active':'');b.append(icon('folder'));const label=document.createElement('span');label.className='playlist-name';label.textContent=p.name;const n=document.createElement('span');n.className='count';n.textContent=p.ids.filter(k=>tracks.some(t=>t.id===k)).length;b.append(label,n);b.title=p.name;b.onclick=()=>openCollection('playlist',p.id);nav.append(b)}const sel=$('bulk-playlist'),value=sel.value;sel.replaceChildren(new Option('Elegir lista…',''));for(const p of playlists)sel.add(new Option(p.name,p.id));sel.value=playlists.some(p=>p.id===value)?value:'';const mobile=$('mobile-collection');mobile.replaceChildren(new Option('Todos los archivos','library'),new Option('Con enlace','url'),new Option('Solo aquí','local'),new Option('Historial','history'));for(const p of playlists)mobile.add(new Option('Lista: '+p.name,'playlist:'+p.id));mobile.value=activeCollection==='playlist'?'playlist:'+activePlaylistId:activeCollection==='history'?'history':sourceFilter==='all'?'library':sourceFilter;};
const v5UpdateSelection=updateSelection;updateSelection=function(){v5UpdateSelection();const eligible=activeCollection==='playlist'?ordered():tracks;const count=eligible.filter(t=>selected.has(t.id)).length;const check=$('select-all');check.checked=eligible.length>0&&count===eligible.length;check.indeterminate=count>0&&count<eligible.length;$('select-all-label').textContent='Seleccionar todas ('+eligible.length+')';$('bulk-unlink-playlist').style.display=activeCollection==='playlist'?'inline-flex':'none'};
const v5RenderRow=renderRow;renderRow=function(t){const row=v5RenderRow(t);if(activeCollection==='playlist'&&view==='manual'){const p=activePlaylist(),index=p?.ids.indexOf(t.id)??-1;row.querySelectorAll('button.move').forEach((b,i)=>{b.disabled=i===0?index===0:index===p.ids.length-1})}return row};
const v5MoveBy=moveBy;moveBy=function(key,delta){if(activeCollection==='playlist')return moveInPlaylistBy(key,delta);return v5MoveBy(key,delta)};
const v5MoveTo=moveTo;moveTo=function(from,to){if(activeCollection==='playlist')return moveInPlaylist(from,to);return v5MoveTo(from,to)};
const v5RenderList=renderList;renderList=function(){if(activeCollection==='history'){renderHistory();return}return v5RenderList()};
const v5Render=render;render=function(){v5Render();const isHistory=activeCollection==='history',isPlaylist=activeCollection==='playlist',p=activePlaylist();$('history-view').classList.toggle('hidden',!isHistory);document.querySelector('.workspace').classList.toggle('hidden',isHistory);$('playlist-tools').classList.toggle('hidden',!isPlaylist);$('playlist-description').textContent=p?p.ids.filter(k=>tracks.some(t=>t.id===k)).length+' elementos · Orden personalizado':'';$('breadcrumb').textContent='Space Jam / '+(isHistory?'Actividad':isPlaylist?'Colecciones':'Índice');$('page-title').textContent=isHistory?'Historial':isPlaylist?p?.name||'Lista':'Archivos';$('page-description').textContent=isHistory?'Consulta las reproducciones registradas en este equipo.':isPlaylist?'Colección personalizada de archivos.':'Consulta y organiza los elementos de tu colección.';$('compact-summary').textContent=isHistory?listeningHistory.length+' reproducciones registradas':isPlaylist?(p?.ids.filter(k=>tracks.some(t=>t.id===k)).length||0)+' elementos en esta lista':tracks.length+' elementos · '+artists().length+' grupos';$('playlist-create-top').classList.toggle('hidden',isHistory);$('view-artist').disabled=isPlaylist;const emptyPlaylist=isPlaylist&&!(p?.ids.some(k=>tracks.some(t=>t.id===k)));if(emptyPlaylist){$('play').disabled=true;$('next').disabled=true;$('prev').disabled=true}if(isHistory)renderHistory();};
const v5RemoveTracks=removeTracks;removeTracks=function(ids){const before=tracks.length;v5RemoveTracks(ids);if(tracks.length!==before){const gone=new Set(ids);for(const p of playlists)p.ids=p.ids.filter(k=>!gone.has(k));void saveExtras()}};
const v5ImportJSON=importJSON;importJSON=async function(file){let raw=null;try{raw=JSON.parse(await file.text())}catch{}await v5ImportJSON(file);if(raw){const before=Array.isArray(raw.tracks)?raw.tracks:[];mergeExtrasFromManifest(raw,before)}};
const v5ImportZIP=importZIP;importZIP=async function(file){let manifest=null;try{const entries=await zipEntries(file),entry=entries.get('biblioteca.json');if(entry&&entry.size<5*1024*1024)manifest=JSON.parse(await (await zipBlob(file,entry)).text())}catch{}await v5ImportZIP(file);if(manifest)mergeExtrasFromManifest(manifest,manifest.tracks||[])};
const v5Init=init;init=async function(){await v5Init();if(activeCollection==='playlist'&&!activePlaylist())activeCollection='library';render()};
// Botones de colecciones e historial
$('new-playlist').onclick=$('playlist-create-top').onclick=()=>openPlaylistModal();$('playlist-cancel').onclick=closePlaylistModal;$('playlist-save').onclick=savePlaylistModal;$('playlist-name').onkeydown=e=>{if(e.key==='Enter')savePlaylistModal()};$('playlist-rename').onclick=()=>{const p=activePlaylist();if(p)openPlaylistModal(p)};$('playlist-delete').onclick=deletePlaylist;
$('nav-history').onclick=()=>openCollection('history');$('nav-all').onclick=()=>openCollection('library');$('nav-url').onclick=()=>{openCollection('library');sourceFilter='url';savePrefs();render()};$('nav-local').onclick=()=>{openCollection('library');sourceFilter='local';savePrefs();render()};
$('select-all').onchange=e=>{const eligible=activeCollection==='playlist'?ordered():tracks;if(e.target.checked)eligible.forEach(t=>selected.add(t.id));else eligible.forEach(t=>selected.delete(t.id));render()};$('bulk-add-playlist').onclick=addToPlaylist;$('bulk-unlink-playlist').onclick=unlinkFromPlaylist;$('mobile-collection').onchange=e=>{const value=e.target.value;if(value.startsWith('playlist:'))openCollection('playlist',value.slice(9));else if(value==='history')openCollection('history');else{openCollection('library');sourceFilter=value==='url'||value==='local'?value:'all';savePrefs();render()}};$('sort-az').onclick=()=>{if(activeCollection==='playlist'){const p=activePlaylist();if(!p)return;p.ids.sort((a,b)=>{const x=tracks.find(t=>t.id===a),y=tracks.find(t=>t.id===b);return collator.compare(x?.artist||'',y?.artist||'')||collator.compare(x?.title||'',y?.title||'')});void saveExtras();render();toast('Lista ordenada por artista y título.')}else{tracks.sort((a,b)=>collator.compare(a.artist,b.artist)||collator.compare(a.title,b.title));changed();toast('Ordenado por artista y título.')}};
$('clear-history').onclick=()=>{if(!listeningHistory.length)return;if(!confirm('¿Borrar el historial de reproducciones de este navegador?'))return;listeningHistory=[];void saveExtras();render();toast('Historial borrado.')};
$('archive-check').onclick=()=>void checkArchive();$('archive-search').onclick=()=>void searchArchive(false);$('archive-query').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();void searchArchive(false)}};$('archive-url').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();void checkArchive()}};$('archive-more').onclick=()=>void searchArchive(true);$('archive-select-all').onchange=e=>{archiveCandidates.forEach(c=>c.selected=e.target.checked);updateArchiveCount()};$('archive-import').onclick=importArchive;
// Registrar solo al comenzar una reproducción nueva, no al reanudar una pausa.
audio.addEventListener('play',logPlayback);


/* V9 — Guardado verificable y copia HTML con biblioteca incorporada.
   No se envía ningún archivo local a internet. */
const V9_KEY='mi_espacio_v9_snapshot';
let v9Hydrating=true,v9LocalWritable=false,v9LastSaved=0,v9UnbackedChanges=false;
function v9ReadLocal(){try{const x=JSON.parse(localStorage.getItem(V9_KEY)||'null');return v9Valid(x)?x:null}catch{return null}}
function v9ReadEmbedded(){try{const s=$('mi-espacio-embedded');if(!s)return null;const x=JSON.parse(s.textContent);return v9Valid(x)?x:null}catch{return null}}
function v9Valid(x){return !!(x&&x.version===9&&Array.isArray(x.tracks)&&x.tracks.length<=10000&&Number.isFinite(x.savedAt))}
const v9LocalAtStart=v9ReadLocal(),v9EmbeddedAtStart=v9ReadEmbedded();
function v9SanitizeTracks(raw){const seen=new Set();return raw.filter(x=>x&&typeof x==='object').sort((a,b)=>(Number(a.position)||0)-(Number(b.position)||0)).map(t=>{
 const type=t.type==='local'?'local':'url',url=clean(t.url),key=clean(t.id)||id();if(type==='url'&&!isUrl(url))return null;if(seen.has(key))return null;seen.add(key);
 return {id:key,type,title:clean(t.title)||'Sin título',artist:clean(t.artist)||UNKNOWN,url:type==='url'?url:'',filename:clean(t.filename),size:Number(t.size)||0,lastModified:Number(t.lastModified)||0,mime:clean(t.mime),source:clean(t.source)||'Guardado',favorite:!!t.favorite,folderId:clean(t.folderId),albumId:clean(t.albumId)}
}).filter(Boolean)}
function v9Snapshot(onlyLinks=false){const list=tracks.filter(t=>!onlyLinks||t.type==='url'),keys=new Set(list.map(t=>t.id));return {version:9,savedAt:Date.now(),tracks:list.map((t,i)=>({...t,position:i})),playlists:playlists.map(p=>({...p,ids:p.ids.filter(k=>keys.has(k))})),listeningHistory:listeningHistory.filter(h=>keys.has(h.trackId)).slice(0,500)}}
function v9WriteSnapshot(){const data=v9Snapshot(),raw=JSON.stringify(data);try{localStorage.setItem(V9_KEY,raw);if(localStorage.getItem(V9_KEY)!==raw)throw Error('No se pudo verificar el guardado');v9LocalWritable=true;v9LastSaved=data.savedAt;return true}catch(e){v9LocalWritable=false;return false}}
function v9SetStatus(okIdb){if(v9LocalWritable&&okIdb)setStorage('Enlaces y archivos: guardado local activo','ok');else if(v9LocalWritable)setStorage('Enlaces guardados; MP3 locales no garantizados','ok');else if(okIdb)setStorage('Guardado IndexedDB; conserva una copia HTML','ok');else setStorage('Guardado bloqueado: descarga una copia HTML','bad')}
const v9OldSaveTracks=saveTracks;
saveTracks=function(){const done=v9OldSaveTracks();if(!v9Hydrating){v9WriteSnapshot();v9UnbackedChanges=!v9LocalWritable&&!dbOk&&tracks.length>0;v9SetStatus(dbOk);void done.then(ok=>{if(!ok&&dbOk)v9SetStatus(false)})}return done};
const v9OldSaveExtras=saveExtras;
saveExtras=function(){const done=v9OldSaveExtras();if(!v9Hydrating){v9WriteSnapshot();v9UnbackedChanges=!v9LocalWritable&&!dbOk&&tracks.length>0;v9SetStatus(dbOk);void done.then(ok=>{if(!ok&&dbOk)v9SetStatus(false)})}return done};
const v9OldInit=init;
init=async function(){await v9OldInit();let chosen=v9LocalAtStart;
 if(v9EmbeddedAtStart)chosen=(v9LocalAtStart?.libraryId&&v9EmbeddedAtStart.libraryId&&v9LocalAtStart.libraryId===v9EmbeddedAtStart.libraryId&&v9LocalAtStart.savedAt>v9EmbeddedAtStart.savedAt)?v9LocalAtStart:v9EmbeddedAtStart;
 if(chosen){tracks=v9SanitizeTracks(chosen.tracks);playlists=sanitizePlaylists(chosen.playlists);listeningHistory=sanitizeHistory(chosen.listeningHistory).sort((a,b)=>b.playedAt.localeCompare(a.playedAt));}
 v9Hydrating=false;
 if(chosen){await saveTracks();await saveExtras()}else v9WriteSnapshot();
 v9SetStatus(dbOk);render();
 if(location.protocol==='file:'&&!v9LocalWritable&&!dbOk)toast('El navegador no permite guardar. Usa «Guardar copia» para conservar tus enlaces.',true);
};
async function v9CheckStorage(){let ok=false;try{const probe='mi_espacio_v9_probe',value='ok-'+Date.now();localStorage.setItem(probe,value);ok=localStorage.getItem(probe)===value;localStorage.removeItem(probe)}catch{}v9LocalWritable=ok;let idbOk=false;
 if(dbOk){try{await saveQueue;const items=await dbAll('tracks');idbOk=items.length===tracks.length&&items.every(t=>tracks.some(x=>x.id===t.id))}catch{}}
 v9SetStatus(idbOk);toast(ok&&idbOk?'Comprobación correcta. Prueba también cerrar y reabrir el mismo HTML.':ok?'Los enlaces se pueden guardar, pero los MP3 locales no están verificados.':idbOk?'IndexedDB responde, pero localStorage está restringido. Conserva una copia HTML.':'No hay almacenamiento verificable. Guarda una copia HTML con tus enlaces.',!ok&&!idbOk)
}
function v9PortableHTML(){const data=v9Snapshot(true),root=document.documentElement.cloneNode(true),existing=root.querySelector('#mi-espacio-embedded');existing?.remove();
 for(const target of ['list','artist-nav','playlist-nav','history-list','archive-items'])root.querySelector('#'+target)?.replaceChildren();
 root.querySelector('#drawer')?.classList.remove('open');root.querySelector('#backdrop')?.classList.remove('show');root.querySelector('#edit-modal')?.classList.remove('open');root.querySelector('#playlist-modal')?.classList.remove('open');root.querySelector('#toast')?.classList.remove('show');
 const script=root.ownerDocument.createElement('script');script.id='mi-espacio-embedded';script.type='application/json';script.textContent=JSON.stringify(data).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 const main=root.querySelector('script:not([type="application/json"])');if(!main)throw Error('No se encontró el código del reproductor');main.before(script);
 return {html:'<!DOCTYPE html>\n'+root.outerHTML,number:data.tracks.length};
}
function v9DownloadHTML(){try{const {html,number}=v9PortableHTML();download(new Blob([html],{type:'text/html;charset=utf-8'}),'space_jam_mis_enlaces.html');v9UnbackedChanges=false;toast('Copia HTML preparada con '+number+' enlaces, playlists e historial. Los MP3 locales no están incluidos.')}catch(e){toast('No se pudo crear la copia HTML: '+e.message,true)}}
// V10 replaces the V9 quick backup with a visible save action.
// V10 assigns the export button after initializing the new file save controller.
$('check-storage').onclick=()=>void v9CheckStorage();
window.addEventListener('beforeunload',e=>{if(v9UnbackedChanges&&tracks.length){e.preventDefault();e.returnValue=''}});

/* V10 — guardar el contenido de la biblioteca dentro de un HTML elegido por la persona.
   A diferencia de localStorage, este método no requiere que el navegador conserve datos.
   El usuario debe autorizar el acceso al archivo; nunca se escribe sin esa acción. */
let v10Ready=false,v10Handle=null,v10FileName='',v10Serial=0,v10SavedSerial=0,v10SaveTimer=null,v10WritePromise=Promise.resolve(),v10WriteFailed=false;
const v10Status=$('v10-save-status');
function v10Message(message,state='neutral'){v10Status.textContent=message;v10Status.dataset.state=state}
function v10SuggestedName(){try{return decodeURIComponent(location.pathname.split('/').pop())||'space_jam_biblioteca.html'}catch{return 'space_jam_biblioteca.html'}}
function v10Changed(){if(!v10Ready)return;v10Serial++;v10Message(v10Handle?'Cambios pendientes · guardando en el archivo…':'Cambios sin guardar en el HTML · pulsa «Copia HTML»','dirty');if(v10Handle){clearTimeout(v10SaveTimer);v10SaveTimer=setTimeout(()=>void v10Persist(),550)}}
const v10PrevSaveTracks=saveTracks;
saveTracks=function(){const result=v10PrevSaveTracks();v10Changed();return result};
const v10PrevSaveExtras=saveExtras;
saveExtras=function(){const result=v10PrevSaveExtras();v10Changed();return result};
const v10PrevInit=init;
init=async function(){await v10PrevInit();v10Ready=true;
  if(v9EmbeddedAtStart){v10Message('Biblioteca cargada desde este HTML ('+tracks.filter(t=>t.type==='url').length+' enlaces). Nuevos cambios requieren guardar el archivo.','saved')}
  else if(tracks.length||playlists.length||listeningHistory.length){v10Serial++;v10Message('Datos recuperados del navegador, pero todavía no guardados en este HTML. Pulsa «Copia HTML».','dirty')}
  else v10Message('Sin copia guardada en este HTML. Añade canciones y pulsa «Copia HTML».');
};
function v10BuildHTML(){return v9PortableHTML().html}
async function v10WriteToFile(handle){const html=v10BuildHTML(),stream=await handle.createWritable();try{await stream.write(new Blob([html],{type:'text/html;charset=utf-8'}));await stream.close()}catch(e){try{await stream.abort()}catch{}throw e}}
function v10Persist(){if(!v10Handle)return Promise.resolve(false);
 const targetSerial=v10Serial;
 v10WritePromise=v10WritePromise.catch(()=>{}).then(async()=>{
  if(!v10Handle)return false;
  if(v10SavedSerial>=targetSerial)return true;
  try{await v10WriteToFile(v10Handle);v10SavedSerial=targetSerial;v10WriteFailed=false;v9UnbackedChanges=false;if(v10Serial>v10SavedSerial){v10Message('Guardando los últimos cambios…','dirty');clearTimeout(v10SaveTimer);v10SaveTimer=setTimeout(()=>void v10Persist(),250)}else v10Message('Guardado en «'+v10FileName+'». Puedes recargar ese archivo.','saved');return true}
  catch(e){v10WriteFailed=true;v10Message('No se pudo escribir en el archivo: '+e.message,'error');toast('No se pudo guardar: '+e.message,true);return false}
 });return v10WritePromise;
}
async function v10ChooseAndSave(){
 clearTimeout(v10SaveTimer);
 if(v10Handle){await v10Persist();return}
 if(typeof window.showSaveFilePicker==='function'){
  try{
   const handle=await window.showSaveFilePicker({suggestedName:v10SuggestedName(),types:[{description:'Página HTML con biblioteca',accept:{'text/html':['.html']}}]});
   v10Handle=handle;v10FileName=handle.name||'biblioteca.html';v10Serial++;
   const ok=await v10Persist();
   if(ok)toast('Guardado en '+v10FileName+'. Si elegiste el archivo que tienes abierto, F5 recuperará los cambios.');
   return;
  }catch(e){
   if(e.name==='AbortError')return;
   v10Handle=null;v10Message('El navegador no permitió escribir el HTML. Descarga y abre una copia nueva.','error');
  }
 }
 // Descarga alternativa: la página abierta no puede modificarse sin permiso.
 try{const html=v10BuildHTML();download(new Blob([html],{type:'text/html;charset=utf-8'}),'space_jam_biblioteca_guardada.html');
  v10Message('Se descargó una copia. Debes abrir el HTML descargado: el archivo original sigue sin actualizarse.','dirty');
  toast('Copia descargada. Abre «space_jam_biblioteca_guardada.html» para recuperar las canciones.');
 }catch(e){v10Message('No se pudo crear la copia: '+e.message,'error');toast('Error al guardar: '+e.message,true)}
}
$('v10-save').onclick=()=>void v10ChooseAndSave();
$('export-portable-html').onclick=()=>void v10ChooseAndSave();
window.addEventListener('beforeunload',e=>{if(v10Ready&&v10Serial>v10SavedSerial&&tracks.length){e.preventDefault();e.returnValue=''}});

/* Space Jam V12 — Favoritas, carpetas, cola, edición masiva, fundidos,
   recuperación, duplicados, enlaces y respaldos. Sin dependencias externas. */
const V11_STATE_KEY='mi_espacio_v11_settings',V11_MAX_QUEUE=300;
let v11Folders=[],v11Queue=[],v11Resume={trackId:'',position:0},v11FadeSeconds=0,v11LibraryId='',v11Loaded=false,v11FolderEditId=null,v11ActiveFolderId=null,v11BaseVolume=.75,v11ResumeSeek=null,v11LastProgressSave=0,v11LinkChecks=new Map(),v11LinkController=null,v11Checking=false;
const v11Clamp=(n,low,high)=>Math.min(high,Math.max(low,Number(n)||0));
function v11SanitizeFolders(raw){const seen=new Set();return (Array.isArray(raw)?raw:[]).slice(0,200).filter(x=>x&&typeof x==='object').map(x=>({id:clean(x.id)||id(),name:clean(x.name).slice(0,80)})).filter(x=>{if(!x.name||seen.has(x.id))return false;seen.add(x.id);return true})}
function v11SanitizeState(raw){const x=raw&&typeof raw==='object'?raw:{};return {folders:v11SanitizeFolders(x.folders),queue:(Array.isArray(x.queue)?x.queue:[]).filter(t=>typeof t==='string').slice(0,V11_MAX_QUEUE),resume:{trackId:clean(x.resume?.trackId),position:v11Clamp(x.resume?.position,0,86400)},fadeSeconds:[0,2,4,6].includes(Number(x.fadeSeconds))?Number(x.fadeSeconds):0}}
function v11ExportState(){return {folders:v11Folders.map(f=>({...f})),queue:v11Queue.slice(0,V11_MAX_QUEUE),resume:{...v11Resume},fadeSeconds:v11FadeSeconds}}
function v11ReadStored(){try{return JSON.parse(localStorage.getItem(V11_STATE_KEY)||'null')}catch{return null}}
function v11StateChanged({trackChange=false,quiet=false}={}){
 if(!v11Loaded)return;
 try{localStorage.setItem(V11_STATE_KEY,JSON.stringify({libraryId:v11LibraryId,...v11ExportState()}))}catch{}
 if(dbOk&&db.objectStoreNames.contains('v11meta'))void queueTask(async()=>{const tx=db.transaction('v11meta','readwrite');tx.objectStore('v11meta').put({id:'state',libraryId:v11LibraryId,...v11ExportState()});await txDone(tx)});
 if(trackChange)void saveTracks();else{v9WriteSnapshot();v10Changed()}
 if(!quiet)render();
}
// Versión 3 conserva las tablas de las versiones anteriores y añade preferencias V11.
openDb=function(name='mi_espacio_v4'){return new Promise((resolve,reject)=>{if(!('indexedDB' in window)||!indexedDB)return reject(Error('IndexedDB no disponible'));const req=indexedDB.open(name,3);req.onupgradeneeded=()=>{const d=req.result;for(const store of ['tracks','files','playlists','plays','v11meta'])if(!d.objectStoreNames.contains(store))d.createObjectStore(store,{keyPath:'id'})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('No se pudo abrir la base de datos'));req.onblocked=()=>reject(Error('Base de datos bloqueada'))})};
const v11OriginalV10Changed=v10Changed;
v10Changed=function(){v11OriginalV10Changed();if(!v10Handle)v10Message('Cambios pendientes · exporta «Respaldo» antes de recargar.','dirty')};
const v11OriginalSnapshot=v9Snapshot;
v9Snapshot=function(onlyLinks=false){const result=v11OriginalSnapshot(onlyLinks);result.libraryId=v11LibraryId;const state=v11ExportState();if(onlyLinks){const allowed=new Set(result.tracks.map(t=>t.id));state.queue=state.queue.filter(k=>allowed.has(k));if(!allowed.has(state.resume.trackId))state.resume={trackId:'',position:0}}result.v11=state;return result};
const v11OriginalManifest=manifest;
manifest=function(full=true){const result=v11OriginalManifest(full);result.v11=v11ExportState();result.version=11;result.format='mi-espacio-v11';return result};
const v11OriginalSavePrefs=savePrefs;
savePrefs=function(){v11OriginalSavePrefs();if(v11Loaded){storedPrefs.volume=v11BaseVolume;try{localStorage.setItem('mi_espacio_v4_prefs',JSON.stringify(storedPrefs))}catch{}}};
const v11PreviousFiltered=filtered;
filtered=function(){let list=v11PreviousFiltered();if(activeCollection==='favorites')list=list.filter(t=>!!t.favorite);else if(activeCollection==='folder')list=list.filter(t=>t.folderId===v11ActiveFolderId);return list};
function v11OpenCollection(kind,folderId=null){activeCollection=kind;activePlaylistId=null;v11ActiveFolderId=kind==='folder'?folderId:null;sourceFilter='all';artistFilter='';selected.clear();shuffleBag=[];shuffleStarted=false;savePrefs();render()}
function v11ModalOpen(name){closeDrawer();for(const el of document.querySelectorAll('.v11-modal.open')){el.classList.remove('open');el.setAttribute('aria-hidden','true')}const el=$(name);el.classList.add('open');el.setAttribute('aria-hidden','false');$('backdrop').classList.add('show');el.querySelector('input:not([type="hidden"]),button')?.focus()}
function v11ModalClose(name){const el=$(name);el.classList.remove('open');el.setAttribute('aria-hidden','true');if(!document.querySelector('.modal.open')&&!$('drawer').classList.contains('open'))$('backdrop').classList.remove('show')}
function v11CloseModals(){for(const el of document.querySelectorAll('.v11-modal.open'))v11ModalClose(el.id)}
const v11OriginalBackdrop=$('backdrop').onclick;
$('backdrop').onclick=()=>{v11CloseModals();v11OriginalBackdrop?.()};
const v11OriginalRenderNav=renderNav;
renderNav=function(){v11OriginalRenderNav();$('v11-nav-fav-n').textContent=tracks.filter(t=>t.favorite).length;$('v11-nav-fav').classList.toggle('active',activeCollection==='favorites');
 const nav=$('v11-folder-nav');nav.replaceChildren();for(const f of v11Folders){const b=document.createElement('button');b.className='navitem'+(activeCollection==='folder'&&v11ActiveFolderId===f.id?' active':'');b.append(icon('folder'));const label=document.createElement('span');label.className='playlist-name';label.textContent=f.name;const count=document.createElement('span');count.className='count';count.textContent=tracks.filter(t=>t.folderId===f.id).length;b.append(label,count);b.title=f.name;b.onclick=()=>v11OpenCollection('folder',f.id);nav.append(b)}
 const mobile=$('mobile-collection'),prior=mobile.value;mobile.add(new Option('Favoritas','favorites'));for(const f of v11Folders)mobile.add(new Option('Carpeta: '+f.name,'folder:'+f.id));mobile.value=activeCollection==='favorites'?'favorites':activeCollection==='folder'?'folder:'+v11ActiveFolderId:prior;
};
const v11OriginalUpdateSelection=updateSelection;
updateSelection=function(){v11OriginalUpdateSelection();const eligible=activeCollection==='library'?tracks:ordered(),n=eligible.filter(t=>selected.has(t.id)).length,check=$('select-all');check.checked=eligible.length>0&&n===eligible.length;check.indeterminate=n>0&&n<eligible.length;$('select-all-label').textContent='Seleccionar todas ('+eligible.length+')';for(const id of ['v11-bulk-fav','v11-bulk-queue','v11-bulk-edit'])$(id).disabled=!selected.size};
$('select-all').onchange=e=>{const eligible=activeCollection==='library'?tracks:ordered();if(e.target.checked)eligible.forEach(t=>selected.add(t.id));else eligible.forEach(t=>selected.delete(t.id));render()};
$('v11-nav-fav').onclick=()=>v11OpenCollection('favorites');
$('mobile-collection').onchange=e=>{const value=e.target.value;if(value==='favorites')v11OpenCollection('favorites');else if(value.startsWith('folder:'))v11OpenCollection('folder',value.slice(7));else if(value.startsWith('playlist:'))openCollection('playlist',value.slice(9));else if(value==='history')openCollection('history');else{openCollection('library');sourceFilter=['url','local'].includes(value)?value:'all';savePrefs();render()}};
function v11ToggleFavorite(trackId){const t=tracks.find(x=>x.id===trackId);if(!t)return;t.favorite=!t.favorite;v11StateChanged({trackChange:true});toast(t.favorite?'Añadida a Favoritas.':'Retirada de Favoritas.')}
function v11Enqueue(ids){let added=0;for(const key of ids){if(v11Queue.length>=V11_MAX_QUEUE)break;if(tracks.some(t=>t.id===key)){v11Queue.push(key);added++}}if(added)v11StateChanged();toast(added+' canción'+(added===1?'':'es')+' añadida'+(added===1?'':'s')+' a la cola.')}
const v11OriginalRenderRow=renderRow;
renderRow=function(t){const row=v11OriginalRenderRow(t),actions=row.querySelector('.row-actions');const fav=document.createElement('button');fav.className='icon-plain v11-fav'+(t.favorite?' active':'');fav.title=t.favorite?'Quitar de favoritas':'Marcar favorita';fav.setAttribute('aria-label',fav.title+' '+t.title);fav.append(icon('star'));fav.onclick=()=>v11ToggleFavorite(t.id);const queue=document.createElement('button');queue.className='icon-plain v11-add-queue';queue.title='Añadir a cola';queue.setAttribute('aria-label','Añadir a cola '+t.title);queue.append(icon('list-plus'));queue.onclick=()=>v11Enqueue([t.id]);actions.prepend(queue);actions.prepend(fav);if(v11Queue.includes(t.id))row.classList.add('v11-row-queued');const check=v11LinkChecks.get(t.id);if(check){const source=row.querySelector('.source-cell');const hint=document.createElement('small');hint.style.cssText='display:block;font-size:9px;margin-top:3px;color:var(--muted)';hint.textContent=check.label;source.append(hint)}return row};
const v11OriginalRender=render;
render=function(){v11OriginalRender();const fav=activeCollection==='favorites',folder=activeCollection==='folder',f=v11Folders.find(x=>x.id===v11ActiveFolderId),isSpecial=fav||folder;
 $('v11-folder-tools').classList.toggle('hidden',!folder);$('v11-folder-description').textContent=f?tracks.filter(t=>t.folderId===f.id).length+' elementos · Carpeta personalizada':'';
 if(isSpecial){$('breadcrumb').textContent='Space Jam / '+(fav?'Favoritas':'Carpetas');$('page-title').textContent=fav?'Favoritas':f?.name||'Carpeta';$('page-description').textContent=fav?'Archivos que has marcado como favoritos.':'Organiza canciones sin modificar sus archivos.';$('compact-summary').textContent=ordered().length+' elementos en esta colección'}
 $('v11-queue-n').textContent='Cola ('+v11Queue.length+')';$('v11-resume').disabled=!tracks.some(t=>t.id===v11Resume.trackId);$('v11-fade').value=String(v11FadeSeconds);
};
function v11OpenFolderModal(folder=null){v11FolderEditId=folder?.id||null;$('v11-folder-modal-title').textContent=folder?'Renombrar carpeta':'Nueva carpeta';$('v11-folder-name').value=folder?.name||'';v11ModalOpen('v11-folder-modal')}
function v11SaveFolder(){const name=clean($('v11-folder-name').value).slice(0,80);if(!name){toast('Escribe un nombre para la carpeta.',true);return}if(v11Folders.some(f=>artistKey(f.name)===artistKey(name)&&f.id!==v11FolderEditId)){toast('Ya existe una carpeta con ese nombre.',true);return}let f=v11Folders.find(x=>x.id===v11FolderEditId);if(f)f.name=name;else{f={id:id(),name};v11Folders.push(f)}v11ModalClose('v11-folder-modal');v11StateChanged();v11OpenCollection('folder',f.id);toast('Carpeta guardada.')}
$('v11-folder-new').onclick=()=>v11OpenFolderModal();$('v11-folder-save').onclick=v11SaveFolder;$('v11-folder-cancel').onclick=()=>v11ModalClose('v11-folder-modal');$('v11-folder-name').onkeydown=e=>{if(e.key==='Enter')v11SaveFolder()};
$('v11-folder-rename').onclick=()=>{const f=v11Folders.find(x=>x.id===v11ActiveFolderId);if(f)v11OpenFolderModal(f)};
$('v11-folder-delete').onclick=()=>{const f=v11Folders.find(x=>x.id===v11ActiveFolderId);if(!f||!confirm('¿Eliminar la carpeta «'+f.name+'»? Las canciones seguirán en la biblioteca.'))return;v11Folders=v11Folders.filter(x=>x.id!==f.id);for(const t of tracks)if(t.folderId===f.id)t.folderId='';v11StateChanged({trackChange:true});v11OpenCollection('library');toast('Carpeta eliminada. Se conservaron las canciones.')};
$('v11-bulk-fav').onclick=()=>{const items=tracks.filter(t=>selected.has(t.id)),to=items.some(t=>!t.favorite);for(const t of items)t.favorite=to;selected.clear();v11StateChanged({trackChange:true});toast(to?'Canciones marcadas como favoritas.':'Favoritas retiradas.')};
$('v11-bulk-queue').onclick=()=>{const ids=ordered().filter(t=>selected.has(t.id)).map(t=>t.id);v11Enqueue(ids)};
function v11BulkOpen(){if(!selected.size)return;$('v11-bulk-caption').textContent=selected.size+' archivos seleccionados. Solo se modifican los campos que completes.';for(const field of ['v11-bulk-title-find','v11-bulk-title-replace','v11-bulk-new-artist'])$(field).value='';$('v11-bulk-favorite').value='keep';const sel=$('v11-bulk-new-folder');sel.replaceChildren(new Option('No cambiar','keep'),new Option('Sin carpeta','none'));for(const f of v11Folders)sel.add(new Option(f.name,f.id));v11ModalOpen('v11-bulk-modal')}
$('v11-bulk-edit').onclick=v11BulkOpen;$('v11-bulk-cancel').onclick=()=>v11ModalClose('v11-bulk-modal');
$('v11-bulk-save').onclick=()=>{const find=$('v11-bulk-title-find').value,replace=$('v11-bulk-title-replace').value,artist=clean($('v11-bulk-new-artist').value),folder=$('v11-bulk-new-folder').value,fav=$('v11-bulk-favorite').value;let n=0;for(const t of tracks){if(!selected.has(t.id))continue;if(find&&t.title.includes(find)){const updated=t.title.split(find).join(replace).trim();if(updated)t.title=updated}if(artist)t.artist=artist;if(folder!=='keep')t.folderId=folder==='none'?'':folder;if(fav!=='keep')t.favorite=fav==='yes';n++}selected.clear();v11ModalClose('v11-bulk-modal');v11StateChanged({trackChange:true});toast('Actualizados '+n+' archivos.')};
function v11QueueRender(){const box=$('v11-queue-items');box.replaceChildren();if(!v11Queue.length){const el=document.createElement('div');el.className='v11-list-row muted';el.textContent='No hay canciones pendientes.';box.append(el);return}v11Queue.forEach((key,i)=>{const t=tracks.find(x=>x.id===key);if(!t)return;const row=document.createElement('div');row.className='v11-list-row';const name=document.createElement('div');name.className='v11-label';const strong=document.createElement('strong');strong.textContent=(i+1)+'. '+t.title;const small=document.createElement('small');small.textContent=t.artist;name.append(strong,small);row.append(name);for(const [txt,d] of [['↑',-1],['↓',1]]){const b=document.createElement('button');b.className='btn small';b.textContent=txt;b.title=d===-1?'Subir':'Bajar';b.disabled=d===-1?i===0:i===v11Queue.length-1;b.onclick=()=>{[v11Queue[i],v11Queue[i+d]]=[v11Queue[i+d],v11Queue[i]];v11StateChanged({quiet:true});v11QueueRender()};row.append(b)}const del=document.createElement('button');del.className='btn small danger';del.textContent='Quitar';del.onclick=()=>{v11Queue.splice(i,1);v11StateChanged({quiet:true});v11QueueRender();render()};row.append(del);box.append(row)})}
$('v11-queue-open').onclick=()=>{v11QueueRender();v11ModalOpen('v11-queue-modal')};$('v11-queue-close').onclick=()=>v11ModalClose('v11-queue-modal');$('v11-queue-clear').onclick=()=>{v11Queue=[];v11StateChanged({quiet:true});v11QueueRender();render()};
const v11PreviousNextTrack=nextTrack;
nextTrack=function(delta=1,auto=false){if(delta>0&&!(auto&&repeat==='one')){while(v11Queue.length){const key=v11Queue.shift();v11StateChanged({quiet:true});if(tracks.some(t=>t.id===key)){void selectTrack(key,true);render();return}}}return v11PreviousNextTrack(delta,auto)};
// Recuperar posición: no se reproduce automáticamente al cargar la página.
function v11SavePosition(force=false){if(!currentId||!Number.isFinite(audio.currentTime))return;const now=Date.now();if(!force&&now-v11LastProgressSave<5000)return;v11LastProgressSave=now;v11Resume={trackId:currentId,position:Math.floor(audio.currentTime)};$('v11-resume').disabled=false;v11StateChanged({quiet:true})}
function v11ApplyFade(){let gain=1;if(v11FadeSeconds>0&&Number.isFinite(audio.duration)&&audio.duration>0){gain=Math.min(1,v11Clamp(audio.currentTime/v11FadeSeconds,0,1),v11Clamp((audio.duration-audio.currentTime)/v11FadeSeconds,0,1))}const wanted=v11Clamp(v11BaseVolume*gain,0,1);if(Math.abs(audio.volume-wanted)>.005)audio.volume=wanted}
$('v11-fade').onchange=e=>{v11FadeSeconds=Number(e.target.value);v11StateChanged({quiet:true});v11ApplyFade();toast(v11FadeSeconds?'Fundido de '+v11FadeSeconds+' segundos activado (sin solapamiento).':'Fundido desactivado.')};
$('volume').oninput=e=>{v11BaseVolume=v11Clamp(e.target.value,0,1);$('volume-label').textContent=Math.round(v11BaseVolume*100)+'%';v11ApplyFade();savePrefs()};
audio.addEventListener('timeupdate',()=>{v11ApplyFade();v11SavePosition()});
audio.addEventListener('loadedmetadata',()=>{if(v11ResumeSeek&&v11ResumeSeek.trackId===currentId){const pos=v11ResumeSeek.position;v11ResumeSeek=null;try{audio.currentTime=Math.min(pos,Number.isFinite(audio.duration)?Math.max(0,audio.duration-1):pos)}catch{}}v11ApplyFade()});
audio.addEventListener('pause',()=>v11SavePosition(true));
const v11OldEnded=audio.onended;
audio.onended=()=>{v11Resume={trackId:currentId||'',position:0};v11StateChanged({quiet:true});v11OldEnded?.()};
$('v11-resume').onclick=()=>{const t=tracks.find(x=>x.id===v11Resume.trackId);if(!t){toast('La última canción ya no está disponible.',true);return}const pos=v11Resume.position;v11ResumeSeek={trackId:t.id,position:pos};if(currentId===t.id&&audio.readyState>=1){audio.currentTime=pos;v11ResumeSeek=null;void playAudio()}else void selectTrack(t.id,true)};
const v11OriginalRemoveTracks=removeTracks;
removeTracks=function(ids){const count=tracks.length;v11OriginalRemoveTracks(ids);if(tracks.length===count)return;const gone=new Set(ids);v11Queue=v11Queue.filter(x=>!gone.has(x));if(gone.has(v11Resume.trackId))v11Resume={trackId:'',position:0};v11StateChanged({quiet:true})};
function v11HistoryRows(){const q=artistKey($('v11-history-search').value),from=$('v11-history-from').value,to=$('v11-history-to').value;return listeningHistory.filter(x=>{const text=artistKey(x.title+' '+x.artist);if(q&&!text.includes(q))return false;const date=new Date(x.playedAt);if(!Number.isFinite(date.getTime()))return !from&&!to;const local=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');return (!from||local>=from)&&(!to||local<=to)})}
renderHistory=function(){const box=$('history-list');box.replaceChildren();$('nav-history-n').textContent=listeningHistory.length;const items=v11HistoryRows();$('v11-history-count').textContent=items.length+' de '+listeningHistory.length+' registros';if(!items.length){const empty=document.createElement('div');empty.className='empty';const h=document.createElement('h3');h.textContent=listeningHistory.length?'Sin coincidencias':'Sin actividad registrada';const p=document.createElement('p');p.textContent=listeningHistory.length?'Cambia los filtros para ver más resultados.':'Cuando reproduzcas una canción, aparecerá aquí.';empty.append(h,p);box.append(empty);return}for(const item of items){const row=document.createElement('div');row.className='history-row';const title=document.createElement('div'),strong=document.createElement('strong'),sub=document.createElement('span');strong.textContent=item.title;sub.className='muted';sub.textContent='Reproducción registrada';title.append(strong,sub);const artist=document.createElement('span');artist.className='muted history-artist';artist.textContent=item.artist||UNKNOWN;const when=document.createElement('span');when.className='muted history-time';const d=new Date(item.playedAt);when.textContent=Number.isNaN(d.getTime())?'Fecha desconocida':new Intl.DateTimeFormat('es-PE',{dateStyle:'short',timeStyle:'short'}).format(d);const b=document.createElement('button');b.className='btn small';b.textContent='Abrir';b.disabled=!tracks.some(t=>t.id===item.trackId);b.onclick=()=>void selectTrack(item.trackId,true);row.append(title,artist,when,b);box.append(row)}};
for(const key of ['v11-history-search','v11-history-from','v11-history-to'])$(key).addEventListener('input',()=>{if(activeCollection==='history')renderHistory()});
$('v11-history-clear').onclick=()=>{for(const key of ['v11-history-search','v11-history-from','v11-history-to'])$(key).value='';renderHistory()};
function v11DuplicateGroups(){const map=new Map();for(const t of tracks){const k=artistKey(t.artist)+'\u0000'+artistKey(t.title);if(!map.has(k))map.set(k,[]);map.get(k).push(t)}const urlMap=new Map();for(const t of tracks.filter(t=>t.type==='url')){let url=t.url;try{const u=new URL(url);u.hash='';url=u.href}catch{}if(!urlMap.has(url))urlMap.set(url,[]);urlMap.get(url).push(t)}const groups=[...map.values()].filter(a=>a.length>1);for(const group of urlMap.values())if(group.length>1&&!groups.some(a=>group.every(t=>a.includes(t))))groups.push(group);return groups}
function v11ShowDuplicates(){const groups=v11DuplicateGroups(),box=$('v11-dupes-items');box.replaceChildren();if(!groups.length){const row=document.createElement('div');row.className='v11-list-row muted';row.textContent='No se detectaron títulos/artistas ni enlaces duplicados.';box.append(row)}else groups.forEach((items,i)=>{const head=document.createElement('div');head.className='v11-list-row v11-group';head.textContent='Posible duplicado '+(i+1)+' · '+items.length+' coincidencias';box.append(head);for(const t of items){const row=document.createElement('div');row.className='v11-list-row';const label=document.createElement('div');label.className='v11-label';const name=document.createElement('strong');name.textContent=t.title;const sub=document.createElement('small');sub.textContent=t.artist+' · '+(t.type==='url'?'Enlace':'Archivo local');label.append(name,sub);const b=document.createElement('button');b.className='btn small';b.textContent='Ver';b.onclick=()=>{v11ModalClose('v11-dupes-modal');openCollection('library');$('search').value=t.title;search=artistKey(t.title);render()};row.append(label,b);box.append(row)}});v11ModalOpen('v11-dupes-modal')}
$('v11-dupes-open').onclick=v11ShowDuplicates;$('v11-dupes-close').onclick=()=>v11ModalClose('v11-dupes-modal');
// HEAD/Range: un error de CORS o de red NO demuestra que un enlace esté roto.
async function v11CheckOne(t,signal){let response;const opts={mode:'cors',credentials:'omit',cache:'no-store',signal};try{response=await fetch(t.url,{...opts,method:'HEAD'});if([405,501].includes(response.status))response=null}catch(e){if(signal.aborted)throw e;response=null}if(!response){try{response=await fetch(t.url,{...opts,method:'GET',headers:{Range:'bytes=0-0'}});if(response.body)void response.body.cancel().catch(()=>{})}catch(e){if(signal.aborted)throw e;return {state:'unknown',label:'No verificable',detail:'La red o CORS impidió comprobar el enlace'}}}if(response.type==='opaque')return {state:'unknown',label:'No verificable',detail:'Respuesta opaca'};if(response.ok)return {state:'ok',label:'Accesible',detail:'HTTP '+response.status};if([404,410].includes(response.status))return {state:'broken',label:'No encontrado',detail:'HTTP '+response.status};if([401,403].includes(response.status))return {state:'restricted',label:'Acceso restringido',detail:'HTTP '+response.status};return {state:'unknown',label:'No verificable',detail:'HTTP '+response.status}}
function v11RenderLinkChecks(){const box=$('v11-links-items');box.replaceChildren();for(const t of tracks.filter(t=>t.type==='url'&&v11LinkChecks.has(t.id))){const check=v11LinkChecks.get(t.id),row=document.createElement('div');row.className='v11-list-row';const label=document.createElement('div');label.className='v11-label';const name=document.createElement('strong');name.textContent=t.title;const info=document.createElement('small');info.textContent=t.artist+' · '+check.label+' · '+check.detail;label.append(name,info);row.append(label);box.append(row)}if(!box.children.length){const row=document.createElement('div');row.className='v11-list-row muted';row.textContent='No hay resultados todavía.';box.append(row)}}
async function v11CheckLinks(onlySelected=false){if(v11Checking)return;const all=tracks.filter(t=>t.type==='url'&&(!onlySelected||selected.has(t.id)));if(!all.length){toast('No hay enlaces en esa selección.',true);return}if(all.length>50)toast('Se comprobarán los primeros 50 enlaces.');const items=all.slice(0,50);v11Checking=true;v11LinkController=new AbortController();$('v11-links-all').disabled=$('v11-links-selected').disabled=true;$('v11-links-stop').disabled=false;let cursor=0,done=0;const signal=v11LinkController.signal;
 const worker=async()=>{while(cursor<items.length&&!signal.aborted){const t=items[cursor++];let result;try{const child=new AbortController(),onAbort=()=>child.abort();signal.addEventListener('abort',onAbort,{once:true});const timer=setTimeout(()=>child.abort(),9000);try{result=await v11CheckOne(t,child.signal)}finally{clearTimeout(timer);signal.removeEventListener('abort',onAbort)}}catch(e){result={state:'unknown',label:'No verificable',detail:signal.aborted?'Cancelado':'Tiempo de espera o bloqueo'}}if(signal.aborted)break;v11LinkChecks.set(t.id,{...result,checkedAt:new Date().toISOString()});done++;$('v11-links-status').textContent='Comprobados '+done+' de '+items.length+' · '+[...v11LinkChecks.values()].filter(x=>x.state==='broken').length+' no encontrados';v11RenderLinkChecks()}};
 try{await Promise.all(Array.from({length:Math.min(3,items.length)},worker))}finally{v11Checking=false;$('v11-links-all').disabled=$('v11-links-selected').disabled=false;$('v11-links-stop').disabled=true;$('v11-links-status').textContent=(signal.aborted?'Comprobación detenida. ':'Comprobación terminada. ')+done+' de '+items.length+' enlaces revisados.';render()}}
$('v11-check-open').onclick=()=>{v11RenderLinkChecks();v11ModalOpen('v11-links-modal')};$('v11-links-close').onclick=()=>v11ModalClose('v11-links-modal');$('v11-links-all').onclick=()=>void v11CheckLinks(false);$('v11-links-selected').onclick=()=>void v11CheckLinks(true);$('v11-links-stop').onclick=()=>v11LinkController?.abort();
$('v11-shortcuts-open').onclick=()=>v11ModalOpen('v11-shortcuts-modal');$('v11-shortcuts-close').onclick=()=>v11ModalClose('v11-shortcuts-modal');
document.addEventListener('keydown',e=>{if(e.key==='Escape'){v11CloseModals();return}if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select,[contenteditable="true"]')||$('drawer').classList.contains('open')||document.querySelector('.modal.open'))return;const key=e.key.toLowerCase();if(key==='?'){e.preventDefault();v11ModalOpen('v11-shortcuts-modal')}else if(key==='n'){e.preventDefault();nextTrack(1)}else if(key==='b'){e.preventDefault();nextTrack(-1)}else if(key==='f'&&currentId){e.preventDefault();v11ToggleFavorite(currentId)}else if(key==='q'){e.preventDefault();v11QueueRender();v11ModalOpen('v11-queue-modal')}});
function v11MergeImported(data){if(!data||typeof data!=='object')return;const raw=Array.isArray(data.tracks)?data.tracks:[],state=data.v11&&typeof data.v11==='object'?v11SanitizeState(data.v11):null;const folderMap=new Map();if(state)for(const f of state.folders){let found=v11Folders.find(x=>artistKey(x.name)===artistKey(f.name));if(!found){found={id:id(),name:f.name};v11Folders.push(found)}folderMap.set(f.id,found.id)}const mapping=new Map();for(const r of raw){const found=r.type==='url'?tracks.find(t=>t.type==='url'&&t.url===r.url):tracks.find(t=>t.type==='local'&&t.filename===r.filename&&t.size===Number(r.size));if(!found)continue;if(typeof r.id==='string')mapping.set(r.id,found.id);if(Object.prototype.hasOwnProperty.call(r,'favorite'))found.favorite=!!r.favorite;if(r.folderId&&folderMap.has(r.folderId))found.folderId=folderMap.get(r.folderId)}if(state){v11Queue=[...v11Queue,...state.queue.map(x=>mapping.get(x)).filter(Boolean)].slice(0,V11_MAX_QUEUE);const key=mapping.get(state.resume.trackId);if(key)v11Resume={trackId:key,position:state.resume.position};v11FadeSeconds=state.fadeSeconds}v11StateChanged({trackChange:true})}
const v11PreviousImportJSON=importJSON;
importJSON=async function(file){let data=null;try{data=JSON.parse(await file.text())}catch{}await v11PreviousImportJSON(file);if(data)v11MergeImported(data)};
const v11PreviousImportZIP=importZIP;
importZIP=async function(file){let data=null;try{const entries=await zipEntries(file),entry=entries.get('biblioteca.json');if(entry&&entry.size<5*1024*1024)data=JSON.parse(await (await zipBlob(file,entry)).text())}catch{}await v11PreviousImportZIP(file);if(data)v11MergeImported(data)};
$('v11-backup').onclick=()=>exportJSON(false);
const v11PreviousInit=init;
init=async function(){await v11PreviousInit();v11BaseVolume=audio.volume;const embedded=v9EmbeddedAtStart,local=v9LocalAtStart,chosen=embedded?(local?.libraryId&&embedded.libraryId&&local.libraryId===embedded.libraryId&&local.savedAt>embedded.savedAt?local:embedded):local;
 v11LibraryId=clean(chosen?.libraryId)||id();let state=chosen?.v11||null;
 if(!state){const stored=v11ReadStored();if(stored&&(!chosen?.libraryId||stored.libraryId===v11LibraryId))state=stored}
 if(!state&&dbOk&&db.objectStoreNames.contains('v11meta')){try{const saved=(await dbAll('v11meta')).find(x=>x.id==='state');if(saved&&(!chosen?.libraryId||saved.libraryId===v11LibraryId))state=saved}catch{}}
 const parsed=v11SanitizeState(state);v13Albums=parsed.albums;v11Folders=parsed.folders;v11Queue=parsed.queue.filter(k=>tracks.some(t=>t.id===k));v11Resume=tracks.some(t=>t.id===parsed.resume.trackId)?parsed.resume:{trackId:'',position:0};v11FadeSeconds=parsed.fadeSeconds;v11Loaded=true;v11ApplyFade();render();
 if(location.protocol==='file:')v10Message('Archivo local: el guardado automático puede fallar. Exporta «Respaldo» o «Copia HTML» antes de cerrar.','dirty');
};


/* Cloudflare D1: sincronización de metadatos de enlaces. Nunca se suben MP3 locales. */
let cloudConnected=false,cloudApplying=false,cloudDirty=false,cloudSaving=false,cloudConflict=false,cloudRevision=0,cloudBearer='',cloudTimer=null;
const cloudStatus=$('cloud-status'),cloudConnectButton=$('cloud-connect'),cloudSyncButton=$('cloud-sync');
function cloudSet(message,state=''){
 cloudStatus.textContent=message;cloudStatus.className='cloud-status'+(state?' '+state:'');
}
function cloudUI(){
 cloudConnectButton.querySelector('span').textContent=cloudConnected?'Reconectar':'Conectar nube';
 cloudSyncButton.style.display=cloudConnected?'inline-flex':'none';
 if(cloudConnected){$('v10-save-status').style.display='none';document.querySelector('.summary-muted').textContent='· Biblioteca en nube'}
 else {$('v10-save-status').style.display='';document.querySelector('.summary-muted').textContent='· Vista local'}
}
async function cloudRequest(path,opts={}){
 const headers={'Accept':'application/json',...(opts.body?{'Content-Type':'application/json'}:{}),...(cloudBearer?{'Authorization':'Bearer '+cloudBearer}:{})};
 let response;
 try{response=await fetch(path,{...opts,headers:{...headers,...opts.headers},credentials:'same-origin',cache:'no-store'})}
 catch(e){throw Error('No se pudo conectar al servidor. Revisa la red y el dominio publicado.')}
 let result={};try{result=await response.json()}catch{}
 if(!response.ok){const err=Error(result.error||('HTTP '+response.status));err.status=response.status;throw err}
 return result;
}
function cloudSnapshot(){
 const links=tracks.filter(t=>t.type==='url'&&isUrl(t.url)).slice(0,5000),ids=new Set(links.map(t=>t.id));
 const settings=v11ExportState();settings.queue=settings.queue.filter(k=>ids.has(k));
 if(!ids.has(settings.resume.trackId))settings.resume={trackId:'',position:0};
 return {version:11,format:'mi-espacio-cloud-v1',libraryId:v11LibraryId,
  tracks:links.map((t,i)=>({...t,position:i})),
  playlists:playlists.map(p=>({id:p.id,name:p.name,ids:p.ids.filter(k=>ids.has(k))})),
  listeningHistory:listeningHistory.filter(h=>ids.has(h.trackId)).slice(0,500),
  v11:settings,preferences:{theme:document.documentElement.dataset.theme||'light',view,volume:v11BaseVolume,repeat,shuffle}};
}
function cloudCleanData(data){
 if(!data||typeof data!=='object')throw Error('Los datos guardados en la nube no son válidos.');
 const seen=new Set();const urlTracks=[];
 for(const raw of (Array.isArray(data.tracks)?data.tracks:[]).slice(0,5000)){
  if(!raw||raw.type!=='url'||!isUrl(raw.url))continue;
  const key=clean(raw.id)||id();if(seen.has(key))continue;seen.add(key);
  urlTracks.push({...raw,id:key,title:clean(raw.title)||'Sin título',artist:clean(raw.artist)||UNKNOWN,type:'url',url:raw.url});
 }
 const pls=sanitizePlaylists(data.playlists).map(p=>({...p,ids:p.ids.filter(k=>seen.has(k))}));
 const plays=sanitizeHistory(data.listeningHistory).filter(h=>seen.has(h.trackId)).slice(0,500);
 return {tracks:urlTracks,playlists:pls,listeningHistory:plays,state:v11SanitizeState(data.v11),libraryId:clean(data.libraryId),prefs:data.preferences||{}};
}
async function cloudApply(data){
 const remote=cloudCleanData(data);
 cloudApplying=true;
 try{
  const localFiles=tracks.filter(t=>t.type==='local');
  tracks=[...remote.tracks,...localFiles];playlists=remote.playlists;listeningHistory=remote.listeningHistory;
  v13Albums=remote.state.albums;v11Folders=remote.state.folders;v11Queue=remote.state.queue.filter(k=>tracks.some(t=>t.id===k));
  v11Resume=tracks.some(t=>t.id===remote.state.resume.trackId)?remote.state.resume:{trackId:'',position:0};
  v11FadeSeconds=remote.state.fadeSeconds;v11LibraryId=remote.libraryId||v11LibraryId;
  if(remote.prefs.theme)setTheme(remote.prefs.theme);
  if(Number.isFinite(Number(remote.prefs.volume))){v11BaseVolume=v11Clamp(remote.prefs.volume,0,1);$('volume').value=v11BaseVolume;$('volume-label').textContent=Math.round(v11BaseVolume*100)+'%'}
  v11ApplyFade();selected.clear();activeCollection='library';activePlaylistId=null;v11ActiveFolderId=null;
  await saveTracks();await saveExtras();v11StateChanged({quiet:true});render();
 }finally{cloudApplying=false}
}
function cloudSchedule(delay=1100){
 if(!cloudConnected||cloudApplying||cloudConflict)return;
 cloudDirty=true;cloudSet('Cambios pendientes · sincronizando…','pending');
 clearTimeout(cloudTimer);cloudTimer=setTimeout(()=>void cloudFlush(),delay);
}
async function cloudFlush(){
 if(!cloudConnected||cloudApplying||cloudConflict)return;
 if(cloudSaving){cloudDirty=true;return}
 if(!cloudDirty)return;
 clearTimeout(cloudTimer);cloudSaving=true;cloudDirty=false;let success=false;
 try{
  const data=cloudSnapshot();
  const response=await cloudRequest('/api/library',{method:'PUT',body:JSON.stringify({revision:cloudRevision,data})});
  cloudRevision=response.revision;success=true;
  cloudSet('Guardado en nube · '+new Date().toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'}),'connected');
 }catch(e){
  cloudDirty=true;
  if(e.status===409){cloudConflict=true;cloudConnected=false;cloudSet('Conflicto: otra sesión guardó cambios. Pulsa Reconectar para recuperar la versión de la nube.','error');cloudUI()}
  else if(e.status===401){cloudConnected=false;cloudSet('Sesión vencida. Vuelve a conectar con tu clave.','error');cloudUI()}
  else cloudSet('No se guardó en nube: '+e.message+' · Pulsa Sincronizar para reintentar.','error');
 }finally{cloudSaving=false;if(cloudDirty&&cloudConnected&&!cloudConflict&&success)cloudSchedule(500)}
}
async function cloudConnect({auto=false}={}){
 if(location.protocol==='file:'){
  cloudSet('Esta copia local no tiene servidor. Abre la dirección publicada de Cloudflare.','error');return;
 }
 cloudSet('Conectando a la biblioteca…','pending');
 try{
  try{await cloudRequest('/api/session')}
  catch(e){
   if(e.status!==401)throw e;
   if(auto){cloudSet('Biblioteca protegida. Pulsa Conectar nube e introduce tu clave.');return}
   const key=prompt('Clave privada de Space Jam (APP_KEY de Cloudflare):');
   if(!key){cloudSet('Conexión cancelada.');return}
   cloudBearer=key;
   await cloudRequest('/api/login',{method:'POST',body:JSON.stringify({key})});
  }
  const result=await cloudRequest('/api/library');
  const data=result.data;
  if(data){
   const remote=cloudCleanData(data);
   const a=tracks.filter(t=>t.type==='url').map(t=>t.url).sort().join('\n');
   const b=remote.tracks.map(t=>t.url).sort().join('\n');
   if(!auto&&a&&a!==b&&!confirm('La nube tiene una biblioteca distinta. ¿Cargarla ahora? Los enlaces locales no sincronizados se reemplazarán. Puedes exportar Respaldo antes.')){
    cloudSet('Conexión cancelada para conservar tus cambios locales.');return;
   }
   await cloudApply(data);
  }else if(tracks.some(t=>t.type==='url')){
   if(!confirm('La base de datos está vacía. ¿Subir los enlaces y playlists de este equipo a la nube?')){
    cloudSet('No se subió la biblioteca. Exporta Respaldo antes de continuar.');return;
   }
  }
  cloudRevision=result.revision;cloudConnected=true;cloudConflict=false;cloudDirty=false;cloudUI();
  cloudSet(data?'Biblioteca recuperada de D1 · '+tracks.filter(t=>t.type==='url').length+' enlaces.':'Nube conectada · biblioteca nueva.','connected');
  if(!data&&tracks.some(t=>t.type==='url')){cloudSchedule(100);await new Promise(r=>setTimeout(r,150));}
 }catch(e){cloudConnected=false;cloudUI();cloudSet('No se pudo conectar: '+e.message,'error');if(!auto)toast('Nube: '+e.message,true)}
}
cloudConnectButton.onclick=()=>void cloudConnect();
cloudSyncButton.onclick=()=>{if(!cloudConnected){void cloudConnect();return}cloudDirty=true;void cloudFlush()};
const cloudOldSaveTracks=saveTracks;
saveTracks=function(...args){const result=cloudOldSaveTracks(...args);cloudSchedule(1100);return result};
const cloudOldSaveExtras=saveExtras;
saveExtras=function(...args){const result=cloudOldSaveExtras(...args);cloudSchedule(1100);return result};
const cloudOldStateChanged=v11StateChanged;
v11StateChanged=function(opts={}){const result=cloudOldStateChanged(opts);cloudSchedule(opts.quiet?12000:1100);return result};
const cloudOldInit=init;
init=async function(){await cloudOldInit();cloudUI();if(location.protocol==='file:')cloudSet('Versión local: para guardar en D1, abre la URL publicada en Cloudflare.');else await cloudConnect({auto:true})};

/* Space Jam V12 · Hesu + Pey. Una biblioteca, acciones identificadas por perfil.
   No se suben archivos MP3 locales. La clave APP_KEY sigue protegiendo el acceso. */
const V12_NAMES={hesu:'Hesu',pey:'Pey'},V12_PROFILE_KEY='space_jam_v12_profile';
let v12Profile='',v12Ready=false,v12Favorites={hesu:new Set(),pey:new Set()},v12History=[],v12Presence={},v12Queues={hesu:{queue:[],revision:0},pey:{queue:[],revision:0}},v12HistoryFilter='all',v12FavoriteFilter='all',v12QueueView='mine',v12QueueTimer=null,v12QueueSaving=false,v12QueueDirty=false,v12Polling=false,v12PendingPlay='',v12SharedBase=null,v12SharedSaved='',v12LiveTimer=null,v12PollingTimer=null,v12PresenceLast='',v12LastSharedError=false,v12LiveOpen=false;
const v12Clone=x=>JSON.parse(JSON.stringify(x));
const v12Eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const v12Name=p=>V12_NAMES[p]||'V11';
function v12HasFav(t,p){return p==='legacy'?!!t.favorite:v12Favorites[p]?.has(t.id)||false}
function v12FavMatch(t,filter=v12FavoriteFilter){if(filter==='hesu'||filter==='pey')return v12HasFav(t,filter);if(filter==='both')return v12HasFav(t,'hesu')&&v12HasFav(t,'pey');return !!t.favorite||v12HasFav(t,'hesu')||v12HasFav(t,'pey')}
function v12FavLabel(t){const p=['hesu','pey'].filter(x=>v12HasFav(t,x));if(p.length===2)return '♥ Hesu y Pey';if(p.length===1)return '♥ '+v12Name(p[0]);return t.favorite?'★ Favorito anterior (V11)':''}
function v12SharedProjection(data){const d=data||{};return {
 tracks:(Array.isArray(d.tracks)?d.tracks:[]).filter(t=>t&&t.type==='url').map(t=>{const x={...t};delete x.position;return x}),
 playlists:(Array.isArray(d.playlists)?d.playlists:[]).map(p=>({id:p.id,name:p.name,ids:p.ids||[],createdBy:p.createdBy||''})),
 folders:(Array.isArray(d.v11?.folders)?d.v11.folders:[]).map(f=>({id:f.id,name:f.name}))
}}
function v12Fingerprint(data){return JSON.stringify(v12SharedProjection(data))}
const v12OldSnapshot=cloudSnapshot;
cloudSnapshot=function(){const data=v12OldSnapshot();data.version=12;data.format='space-jam-cloud-v12';
 // Mantener los registros V11 sin atribuirlos a un perfil por error.
 data.listeningHistory=Array.isArray(v12LegacyHistory)?v12LegacyHistory:[];
 const old=v12SharedBaseRaw||{};data.v11.queue=old.v11?.queue||[];data.v11.resume=old.v11?.resume||{trackId:'',position:0};data.v11.fadeSeconds=old.v11?.fadeSeconds||0;
 data.preferences=old.preferences||{};data.playlists=playlists.map(p=>({id:p.id,name:p.name,ids:p.ids.filter(k=>data.tracks.some(t=>t.id===k)),createdBy:p.createdBy||''}));
 return data;
};
let v12LegacyHistory=[],v12SharedBaseRaw=null;
const v12OriginalCleanData=cloudCleanData;
cloudCleanData=function(data){const cleaned=v12OriginalCleanData(data);for(const p of cleaned.playlists){const original=(data.playlists||[]).find(x=>x.id===p.id);p.createdBy=original?.createdBy||''}return cleaned};
const v12OldApply=cloudApply;
cloudApply=async function(data){
 const previousQueue=v11Queue.slice(),previousResume={...v11Resume},previousFade=v11FadeSeconds;
 await v12OldApply(data);
 v12LegacyHistory=sanitizeHistory(data.listeningHistory).slice(0,500);
 if(v12Profile){v11Queue=previousQueue;v11Resume=previousResume;v11FadeSeconds=previousFade;v11ApplyFade()}
 v12SharedBaseRaw=v12Clone(data);v12SharedBase=v12SharedProjection(data);v12SharedSaved=v12Fingerprint(data);
 render();
};
// Solo los cambios de biblioteca/listas/carpetas usan el documento V11 compartido.
const v12OriginalCloudSchedule=cloudSchedule;
cloudSchedule=function(delay=1100){
 if(!cloudConnected||cloudApplying||!v12Ready||!v12Profile||cloudConflict)return;
 if(v12Fingerprint(cloudSnapshot())===v12SharedSaved)return;
 v12OriginalCloudSchedule(delay);
};
// Tres vías: conserva modificaciones independientes de ambos equipos en caso de 409.
function v12MergeArray(base,local,remote,key,strip){
 const a=new Map(base.map(x=>[x[key],x])),b=new Map(local.map(x=>[x[key],x])),c=new Map(remote.map(x=>[x[key],x]));
 const keys=new Set([...a.keys(),...b.keys(),...c.keys()]),out=new Map(),conflicts=[];
 for(const k of keys){const old=a.get(k),mine=b.get(k),theirs=c.get(k),same=(x,y)=>v12Eq(strip?strip(x):x,strip?strip(y):y);
  let chosen;if(same(mine,old))chosen=theirs;else if(same(theirs,old)||same(mine,theirs))chosen=mine;else{conflicts.push(k);continue}
  if(chosen)out.set(k,chosen)
 }
 const seq=items=>items.map(x=>x[key]).filter(k=>out.has(k));const bOrder=JSON.stringify(base.map(x=>x[key])),lOrder=JSON.stringify(local.map(x=>x[key])),rOrder=JSON.stringify(remote.map(x=>x[key]));const localReordered=lOrder!==bOrder&&local.length===base.length&&local.every(x=>a.has(x[key]));const remoteReordered=rOrder!==bOrder&&remote.length===base.length&&remote.every(x=>a.has(x[key]));if(localReordered&&remoteReordered&&lOrder!==rOrder)conflicts.push('orden');const order=localReordered&&!remoteReordered?[...local,...remote]:[...remote,...local];return {items:[...new Set(seq(order))].map(k=>out.get(k)),conflicts};
}
function v12ThreeWay(base,local,remote){
 const t=v12MergeArray(base.tracks,local.tracks,remote.tracks,'id',x=>x?{...x,position:undefined}:x);
 const p=v12MergeArray(base.playlists,local.playlists,remote.playlists,'id');
 const f=v12MergeArray(base.folders,local.folders,remote.folders,'id');
 return {tracks:t.items,playlists:p.items,folders:f.items,conflicts:[...t.conflicts,...p.conflicts,...f.conflicts]};
}
async function v12ApplyMerge(remoteData,merge){
 const data=v12Clone(remoteData);data.tracks=merge.tracks.map((t,i)=>({...t,position:i}));data.playlists=merge.playlists;
 data.v11={...(data.v11||{}),folders:merge.folders};
 await cloudApply(data);
 // La base para el siguiente guardado es el último estado real del servidor.
 v12SharedBaseRaw=v12Clone(remoteData);v12SharedBase=v12SharedProjection(remoteData);v12SharedSaved=v12Fingerprint(remoteData);
}
cloudFlush=async function(){
 if(!cloudConnected||cloudApplying||cloudConflict||!v12Ready||!v12Profile)return;
 if(cloudSaving){cloudDirty=true;return}
 if(!cloudDirty)return;
 clearTimeout(cloudTimer);cloudSaving=true;cloudDirty=false;
 try{
  let snapshot=cloudSnapshot();
  for(let attempt=0;attempt<4;attempt++){
   try{
    const result=await cloudRequest('/api/library',{method:'PUT',body:JSON.stringify({revision:cloudRevision,data:snapshot})});
    cloudRevision=result.revision;v12SharedBaseRaw=v12Clone(snapshot);v12SharedBase=v12SharedProjection(snapshot);v12SharedSaved=v12Fingerprint(snapshot);
    cloudSet('Guardado en nube · '+new Date().toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'}),'connected');break;
   }catch(e){
    if(e.status!==409||attempt===3)throw e;
    const latest=await cloudRequest('/api/library');
    if(!latest.data)throw Error('La biblioteca remota no está disponible.');
    const merged=v12ThreeWay(v12SharedBase||v12SharedProjection({}),v12SharedProjection(snapshot),v12SharedProjection(latest.data));
    if(merged.conflicts.length){cloudConflict=true;cloudSet('Hay cambios simultáneos en los mismos elementos. Exporta Respaldo antes de Reconectar. No se sobrescribió nada.','error');toast('Conflicto en '+merged.conflicts.length+' elementos. Guarda un respaldo.',true);return}
    await v12ApplyMerge(latest.data,merged);cloudRevision=latest.revision;snapshot=cloudSnapshot();
    toast('Se combinaron cambios independientes de ambos perfiles.');
   }
  }
 }catch(e){cloudDirty=true;if(e.status===401){cloudConnected=false;cloudUI()}cloudSet('No se guardó la biblioteca: '+e.message+' · Conserva un respaldo y reintenta.','error')}
 finally{cloudSaving=false;if(cloudDirty&&cloudConnected&&!cloudConflict)cloudSchedule(500)}
};
// No enviar la cola ni el progreso personal en cada escritura del documento común.
const v12PreviousStateChanged=v11StateChanged;
v11StateChanged=function(opts={}){
 const prev=cloudApplying;cloudApplying=true;
 try{return v12PreviousStateChanged(opts)}finally{
  cloudApplying=prev;
  if(v12Ready&&v12Profile){cloudSchedule(900);if(!v12Eq(v11Queue,v12Queues[v12Profile]?.queue||[]))v12QueueSchedule()}
 }
};
// Las playlists se sincronizan con el documento común; el historial ya no.
const v12OldSaveExtras=saveExtras;
saveExtras=function(...args){const prev=cloudApplying;cloudApplying=true;let result;
 try{result=v12OldSaveExtras(...args)}finally{cloudApplying=prev}
 if(v12Ready&&v12Profile)cloudSchedule(950);
 return result;
};
const v12OldFiltered=filtered;
filtered=function(){return activeCollection==='favorites'?v11PreviousFiltered().filter(t=>v12FavMatch(t)):v12OldFiltered()};
const v12OldRenderNav=renderNav;
renderNav=function(){v12OldRenderNav();$('v11-nav-fav-n').textContent=tracks.filter(t=>v12FavMatch(t,'all')).length;
 const profile=$('v12-current-profile');if(profile)profile.textContent=v12Profile?v12Name(v12Profile):'Elegir perfil';$('nav-history-n').textContent=v12AllHistory().length;for(const [i,p] of playlists.entries()){const b=$('playlist-nav')?.children[i];if(b&&p.createdBy&&V12_NAMES[p.createdBy])b.title=p.name+' · Creada por '+v12Name(p.createdBy)}
};
const v12OldChanged=changed;
changed=function(){const known=new Set((v12SharedBase?.tracks||[]).map(t=>t.id));for(const t of tracks)if(!known.has(t.id)&&!t.addedBy&&v12Profile)t.addedBy=v12Profile;return v12OldChanged()};
const v12OldRenderRow=renderRow;
renderRow=function(t){const row=v12OldRenderRow(t),btn=row.querySelector('.v11-fav');if(btn){const liked=v12HasFav(t,v12Profile);btn.classList.toggle('active',liked);btn.title=liked?'Quitar mi favorito':'Añadir a mis favoritos';btn.setAttribute('aria-label',btn.title+' '+t.title);btn.replaceChildren(icon('heart'));btn.onclick=()=>void v12ToggleFavorite(t.id)}
 if(t.addedBy&&V12_NAMES[t.addedBy]){const author=document.createElement('small');author.className='v12-fav-note';author.textContent='Agregada por '+v12Name(t.addedBy);row.querySelector('.track-name')?.append(author)}const label=v12FavLabel(t);if(label){const note=document.createElement('small');note.className='v12-fav-note';note.textContent=label;row.querySelector('.track-name')?.append(note)}return row;
};
const v12OldRender=render;
render=function(){v12OldRender();$('v12-fav-filters').classList.toggle('hidden',activeCollection!=='favorites');v12UpdateLiveVisibility();
 if(activeCollection==='favorites'){$('page-description').textContent='Favoritos de ambos perfiles; filtra por Hesu, Pey o los que comparten.'}if(activeCollection==='playlist'){const p=activePlaylist();if(p?.createdBy&&V12_NAMES[p.createdBy])$('playlist-description').textContent+=' · Creada por '+v12Name(p.createdBy)}
 for(const b of document.querySelectorAll('[data-v12-fav]'))b.classList.toggle('active',b.dataset.v12Fav===v12FavoriteFilter);
 v12RenderPresence();
};
async function v12ToggleFavorite(trackId){
 if(!cloudConnected||!v12Profile){toast('Conecta la nube y elige un perfil para marcar favoritos.',true);v12ShowProfile();return}
 const set=v12Favorites[v12Profile],liked=!set.has(trackId);if(liked)set.add(trackId);else set.delete(trackId);render();
 try{await cloudRequest('/api/v12/favorite',{method:'POST',body:JSON.stringify({profile:v12Profile,trackId,active:liked})});toast(liked?'Favorita de '+v12Name(v12Profile)+'.':'Retirada de los favoritos de '+v12Name(v12Profile)+'.')}
 catch(e){if(liked)set.delete(trackId);else set.add(trackId);render();toast('No se guardó el favorito: '+e.message,true)}
}
v11ToggleFavorite=function(trackId){void v12ToggleFavorite(trackId)};
$('v11-bulk-fav').onclick=async()=>{if(!v12Profile)return v12ShowProfile();const items=tracks.filter(t=>selected.has(t.id)),target=items.some(t=>!v12Favorites[v12Profile].has(t.id));selected.clear();render();let ok=0;for(const t of items){try{await cloudRequest('/api/v12/favorite',{method:'POST',body:JSON.stringify({profile:v12Profile,trackId:t.id,active:target})});if(target)v12Favorites[v12Profile].add(t.id);else v12Favorites[v12Profile].delete(t.id);ok++}catch{}}render();toast(ok+' favoritos actualizados para '+v12Name(v12Profile)+(ok<items.length?'. Algunos fallaron.':'.'),ok<items.length)};
// La edición masiva de favoritos V11 se traduce al perfil activo sin tocar el legado.
const v12BulkSave=$('v11-bulk-save').onclick;
$('v11-bulk-save').onclick=()=>{const fav=$('v11-bulk-favorite').value,ids=[...selected];$('v11-bulk-favorite').value='keep';v12BulkSave();if(fav!=='keep'&&v12Profile)void (async()=>{for(const trackId of ids){try{await cloudRequest('/api/v12/favorite',{method:'POST',body:JSON.stringify({profile:v12Profile,trackId,active:fav==='yes'})});if(fav==='yes')v12Favorites[v12Profile].add(trackId);else v12Favorites[v12Profile].delete(trackId)}catch{toast('Algunos favoritos no se guardaron.',true)}}render()})()};
for(const b of document.querySelectorAll('[data-v12-fav]'))b.onclick=()=>{v12FavoriteFilter=b.dataset.v12Fav;render()};
// Historial V11: se conserva con etiqueta "Anterior", sin atribución inventada.
function v12AllHistory(){const legacy=v12LegacyHistory.map(x=>({id:x.id,profile:'legacy',trackId:x.trackId,title:x.title,artist:x.artist,playedAt:x.playedAt}));const recent=v12History.map(x=>({id:x.event_id,profile:x.profile_id,trackId:x.track_id,title:x.title,artist:x.artist,playedAt:new Date(x.played_at).toISOString()}));return [...recent,...legacy].sort((a,b)=>b.playedAt.localeCompare(a.playedAt)).slice(0,1000)}
renderHistory=function(){const box=$('history-list');box.replaceChildren();const all=v12AllHistory();$('nav-history-n').textContent=all.length;
 const q=artistKey($('v11-history-search').value),from=$('v11-history-from').value,to=$('v11-history-to').value;
 const rows=all.filter(x=>{if(v12HistoryFilter!=='all'&&x.profile!==v12HistoryFilter)return false;if(q&&!artistKey(x.title+' '+x.artist).includes(q))return false;const d=new Date(x.playedAt);const local=Number.isFinite(d.getTime())?d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'):'';return (!from||local>=from)&&(!to||local<=to)});
 $('v11-history-count').textContent=rows.length+' de '+all.length+' registros';
 if(!rows.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='Sin reproducciones para este filtro.';box.append(empty);return}
 for(const x of rows){const row=document.createElement('div');row.className='history-row';const title=document.createElement('div'),strong=document.createElement('strong'),sub=document.createElement('span');strong.textContent=x.title;sub.className='muted';sub.textContent=x.profile==='legacy'?'Historial anterior (V11)':('Escuchada por '+v12Name(x.profile));title.append(strong,sub);const artist=document.createElement('span');artist.className='muted history-artist';artist.textContent=x.artist||UNKNOWN;const when=document.createElement('span');when.className='muted history-time';const d=new Date(x.playedAt);when.textContent=!Number.isFinite(d.getTime())?'Fecha desconocida':new Intl.DateTimeFormat('es-PE',{dateStyle:'short',timeStyle:'short'}).format(d);const button=document.createElement('button');button.className='btn small';button.textContent='Abrir';button.disabled=!tracks.some(t=>t.id===x.trackId);button.onclick=()=>void selectTrack(x.trackId,true);row.append(title,artist,when,button);box.append(row)}
};
$('v12-history-profile').onchange=e=>{v12HistoryFilter=e.target.value;renderHistory()};
$('clear-history').textContent='Borrar mi historial';
$('clear-history').onclick=async()=>{if(!v12Profile)return v12ShowProfile();if(!confirm('¿Borrar solo el historial de '+v12Name(v12Profile)+'? No afectará al otro perfil ni a los registros anteriores V11.'))return;try{await cloudRequest('/api/v12/history',{method:'DELETE',body:JSON.stringify({profile:v12Profile})});v12History=v12History.filter(x=>x.profile_id!==v12Profile);renderHistory();toast('Se borró el historial de '+v12Name(v12Profile)+'.')}catch(e){toast('No se pudo borrar: '+e.message,true)}};
// Las colas son personales, pero ambos pueden verlas y copiar canciones.
function v12QueueSchedule(){if(!cloudConnected||!v12Profile||!v12Ready)return;v12QueueDirty=true;clearTimeout(v12QueueTimer);v12QueueTimer=setTimeout(()=>void v12QueueFlush(),450)}
async function v12QueueFlush(){if(!cloudConnected||!v12Profile||!v12QueueDirty)return;if(v12QueueSaving)return;
 v12QueueSaving=true;v12QueueDirty=false;const profile=v12Profile,queue=v11Queue.slice(0,300),revision=v12Queues[profile]?.revision??0;
 try{const r=await cloudRequest('/api/v12/queue',{method:'POST',body:JSON.stringify({profile,queue,revision})});v12Queues[profile]={queue,revision:r.revision};}
 catch(e){v12QueueDirty=true;toast('No se guardó la cola: '+e.message,true);if(e.status===409){v12QueueDirty=false;await v12LoadState({quiet:true});toast('La cola cambió en otra sesión. Revisa antes de editar.',true)}}
 finally{v12QueueSaving=false;if(v12QueueDirty)setTimeout(()=>void v12QueueFlush(),650)}
}
function v12QueueRows(){return v12QueueView==='mine'?v11Queue:(v12Queues[v12QueueView]?.queue||[])}
v11QueueRender=function(){const box=$('v11-queue-items');box.replaceChildren();const list=v12QueueRows(),mine=v12QueueView==='mine';$('v11-queue-clear').style.display=mine?'inline-flex':'none';
 for(const [i,key] of list.entries()){const t=tracks.find(x=>x.id===key),row=document.createElement('div');row.className='v11-list-row';const label=document.createElement('div');label.className='v11-label';const title=document.createElement('strong');title.textContent=(i+1)+'. '+(t?.title||'Archivo no disponible aquí');const sub=document.createElement('small');sub.textContent=t?.artist||'Solo existe en otro equipo o fue eliminado';label.append(title,sub);row.append(label);
 if(mine){for(const [symbol,d] of [['↑',-1],['↓',1]]){const b=document.createElement('button');b.className='btn small';b.textContent=symbol;b.disabled=i+d<0||i+d>=list.length;b.onclick=()=>{[v11Queue[i],v11Queue[i+d]]=[v11Queue[i+d],v11Queue[i]];v11StateChanged({quiet:true});v11QueueRender()};row.append(b)}const remove=document.createElement('button');remove.className='btn small danger';remove.textContent='Quitar';remove.onclick=()=>{v11Queue.splice(i,1);v11StateChanged({quiet:true});v11QueueRender();render()};row.append(remove)}
 else{const copy=document.createElement('button');copy.className='btn small';copy.textContent='A mi cola +';copy.disabled=!t;copy.onclick=()=>{v11Enqueue([key]);toast('Copiada a mi cola sin interrumpir al otro.');v11QueueRender()};row.append(copy)}box.append(row)}
 if(!list.length){const empty=document.createElement('div');empty.className='v11-list-row muted';empty.textContent='No hay canciones pendientes.';box.append(empty)}
};
$('v12-queue-view').onchange=e=>{v12QueueView=e.target.value;v11QueueRender()};
// Se envía actividad solo con perfil seleccionado. Un estado viejo se considera desconectado.
async function v12SendPresence(status){if(!cloudConnected||!v12Profile||!v12Ready)return;const t=tracks.find(x=>x.id===currentId);const body={profile:v12Profile,status,trackId:t?.id||'',title:t?.title||'',artist:t?.artist||''};
 const signature=JSON.stringify(body);if(signature===v12PresenceLast&&status!=='playing')return;v12PresenceLast=signature;
 try{await cloudRequest('/api/v12/presence',{method:'POST',body:JSON.stringify(body)});v12Presence[v12Profile]={profile_id:v12Profile,...body,updated_at:Date.now()};v12RenderPresence()}catch{}
}
function v12RenderPresence(){const panel=$('v12-live-cards');if(!panel)return;panel.replaceChildren();const labels=[];for(const p of ['hesu','pey']){const s=v12Presence[p]||{},fresh=Date.now()-Number(s.updated_at||0)<55000,status=fresh?s.status:'offline';const dot=document.querySelector('[data-live="'+p+'"]');if(dot){dot.classList.toggle('playing',status==='playing');dot.classList.toggle('paused',status==='paused');dot.title=v12Name(p)+': '+(status==='playing'?'reproduciendo':status==='paused'?'en pausa':'sin actividad')}labels.push(v12Name(p)+': '+(status==='playing'?'reproduciendo':status==='paused'?'en pausa':'sin actividad'));const card=document.createElement('div');card.className='v12-live-card';const header=document.createElement('div');header.className='v12-live-header';const name=document.createElement('strong');name.textContent=v12Name(p);const chip=document.createElement('span');chip.className='v12-live-state '+(status==='playing'?'active':'');chip.textContent=status==='playing'?'● Reproduciendo':status==='paused'?'En pausa':'Sin actividad';header.append(name,chip);card.append(header);
 const title=document.createElement('div');title.className='v12-live-title';title.textContent=status==='offline'?'Sin reproducción reciente':(s.title||'Sin canción');card.append(title);
 const artist=document.createElement('div');artist.className='muted small';artist.textContent=status==='offline'?'':(s.artist||'');card.append(artist);
 if(status!=='offline'&&s.track_id){const b=document.createElement('button');b.className='btn small';b.textContent='Escuchar esta canción';b.disabled=!tracks.some(t=>t.id===s.track_id);b.onclick=()=>{v12LiveOpen=false;v12UpdateLiveVisibility();void selectTrack(s.track_id,true)};card.append(b)}panel.append(card)}const trigger=$('v12-activity-toggle');if(trigger)trigger.setAttribute('aria-label','Actividad. '+labels.join('. '));
}
function v12UpdateLiveVisibility(){const trigger=$('v12-activity-toggle'),panel=$('v12-live-panel');if(!trigger||!panel)return;if(!cloudConnected)v12LiveOpen=false;trigger.disabled=!cloudConnected;trigger.title=cloudConnected?'Ver la actividad de Hesu y Pey':'Conecta la nube para ver la actividad';trigger.setAttribute('aria-expanded',String(v12LiveOpen));panel.classList.toggle('hidden',!v12LiveOpen)}
$('v12-activity-toggle').onclick=()=>{if(!cloudConnected)return;v12LiveOpen=!v12LiveOpen;v12UpdateLiveVisibility();if(v12LiveOpen)v12RenderPresence()};
$('v12-live-close').onclick=()=>{v12LiveOpen=false;v12UpdateLiveVisibility();$('v12-activity-toggle').focus()};
document.addEventListener('pointerdown',e=>{if(v12LiveOpen&&!e.target.closest('.v12-activity-wrap')){v12LiveOpen=false;v12UpdateLiveVisibility()}});
document.addEventListener('keydown',e=>{if(v12LiveOpen&&e.key==='Escape'){v12LiveOpen=false;v12UpdateLiveVisibility();$('v12-activity-toggle').focus()}});
// Perfil: identificación voluntaria; quien conozca APP_KEY puede elegir cualquiera.
function v12ShowProfile(){$('v12-profile-modal').classList.add('open');$('v12-profile-modal').setAttribute('aria-hidden','false');$('backdrop').classList.add('show')}
function v12SelectProfile(profile){if(!V12_NAMES[profile])return;
 const old=v12Profile;if(old&&old!==profile&&(v12QueueDirty||v12QueueSaving)){toast('Espera a que se guarde tu cola antes de cambiar de perfil.',true);return}if(old&&old!==profile)void v12SendPresence('offline');
 v12Profile=profile;try{localStorage.setItem(V12_PROFILE_KEY,profile)}catch{}
 $('v12-profile-modal').classList.remove('open');$('v12-profile-modal').setAttribute('aria-hidden','true');$('backdrop').classList.remove('show');
 v12QueueDirty=false;clearTimeout(v12QueueTimer);v11Queue=(v12Queues[profile]?.queue||[]).slice();v12QueueView='mine';$('v12-queue-view').value='mine';v12PresenceLast='';render();void v12SendPresence(audio.paused?'paused':'playing');
}
$('v12-current-profile').onclick=v12ShowProfile;
const v12OldBackdropClick=$('backdrop').onclick;$('backdrop').onclick=()=>{if($('v12-profile-modal').classList.contains('open')){if(v12Profile){$('v12-profile-modal').classList.remove('open');$('v12-profile-modal').setAttribute('aria-hidden','true');$('backdrop').classList.remove('show')}return}v12OldBackdropClick?.()};
$('v12-pick-hesu').onclick=()=>v12SelectProfile('hesu');$('v12-pick-pey').onclick=()=>v12SelectProfile('pey');
async function v12LoadState({quiet=false}={}){if(!cloudConnected)return;
 const state=await cloudRequest('/api/v12/state');
 v12Favorites={hesu:new Set(),pey:new Set()};for(const f of state.favorites||[])v12Favorites[f.profile_id]?.add(f.track_id);
 v12History=state.history||[];v12Presence={};for(const p of state.presence||[])v12Presence[p.profile_id]=p;
 for(const q of state.queues||[])v12Queues[q.profile_id]={queue:q.queue,revision:q.revision};
 if(v12Profile&&!v12QueueDirty&&!v12QueueSaving)v11Queue=(v12Queues[v12Profile]?.queue||[]).slice();
 if(!quiet)render();if(activeCollection==='history')renderHistory();if($('v11-queue-modal').classList.contains('open'))v11QueueRender();
}
async function v12Refresh(){if(v12Polling||!cloudConnected||!v12Ready)return;v12Polling=true;try{await v12LoadState({quiet:true});renderNav();v12RenderPresence();if(activeCollection==='favorites')renderList()}catch{}finally{v12Polling=false}}
const v12OriginalConnect=cloudConnect;
cloudConnect=async function(opts={}){await v12OriginalConnect(opts);if(!cloudConnected)return;
 try{
  if(!v12SharedBase){v12SharedBaseRaw=cloudSnapshot();v12SharedBase=v12SharedProjection(v12SharedBaseRaw);v12SharedSaved=v12Fingerprint(v12SharedBaseRaw)}
  await v12LoadState({quiet:true});v12Ready=true;
  if(!v12Profile){let stored='';try{stored=localStorage.getItem(V12_PROFILE_KEY)||''}catch{}if(V12_NAMES[stored])v12SelectProfile(stored);else v12ShowProfile()}
  render();clearInterval(v12PollingTimer);v12PollingTimer=setInterval(()=>void v12Refresh(),12000);clearInterval(v12LiveTimer);v12LiveTimer=setInterval(()=>{if(v12Profile&&cloudConnected)void v12SendPresence(audio.paused?'paused':'playing');v12RenderPresence()},20000);
  cloudSet('Nube conectada · Space Jam V12 · '+(v12Profile?v12Name(v12Profile):'elige un perfil'),'connected');
 }catch(e){v12Ready=false;cloudSet('Nube conectada, pero las funciones V12 no iniciaron: '+e.message,'error');toast('Error V12. Comprueba que el Worker tenga permisos de D1.',true)}
};
cloudConnectButton.onclick=()=>void cloudConnect();
cloudSyncButton.onclick=()=>{if(!cloudConnected)return void cloudConnect();cloudDirty=v12Fingerprint(cloudSnapshot())!==v12SharedSaved;void cloudFlush();void v12QueueFlush();void v12Refresh()};
const v12OriginalSelectTrack=selectTrack;
selectTrack=async function(key,start){if(start&&key!==currentId)v12PendingPlay=key;return v12OriginalSelectTrack(key,start)};
audio.addEventListener('play',()=>{const t=tracks.find(x=>x.id===currentId);if(t&&v12Profile&&v12Ready&&v12PendingPlay===t.id){v12PendingPlay='';const eventId=id();const event={event_id:eventId,profile_id:v12Profile,track_id:t.id,title:t.title,artist:t.artist||UNKNOWN,played_at:Date.now()};v12History.unshift(event);v12History=v12History.slice(0,500);if(activeCollection==='history')renderHistory();void cloudRequest('/api/v12/history',{method:'POST',body:JSON.stringify({id:eventId,profile:v12Profile,trackId:t.id,title:t.title,artist:t.artist||UNKNOWN})}).catch(e=>toast('No se registró el historial: '+e.message,true))}void v12SendPresence('playing')});
audio.addEventListener('pause',()=>void v12SendPresence('paused'));
window.addEventListener('pagehide',()=>{if(v12Profile&&cloudConnected){const t=tracks.find(x=>x.id===currentId);navigator.sendBeacon?.('/api/v12/presence',new Blob([JSON.stringify({profile:v12Profile,status:'offline',trackId:t?.id||'',title:t?.title||'',artist:t?.artist||''})],{type:'application/json'}))}});
// Identificación del autor de playlists nuevas y canciones añadidas (sin modificar las anteriores).
const v12OriginalPlaylistSave=savePlaylistModal;
savePlaylistModal=function(){const prior=new Set(playlists.map(p=>p.id));v12OriginalPlaylistSave();for(const p of playlists)if(!prior.has(p.id))p.createdBy=v12Profile||'';if(playlists.some(p=>!prior.has(p.id)))void saveExtras()};
$('playlist-save').onclick=savePlaylistModal;
const v12OldManifest=manifest;
manifest=function(full=true){const out=v12OldManifest(full);out.v12={exportedAt:new Date().toISOString(),profiles:['hesu','pey'],favorites:Object.fromEntries(['hesu','pey'].map(p=>[p,[...v12Favorites[p]]])),history:v12History,queues:v12Queues};return out};
const v12OriginalInit=init;
init=async function(){await v12OriginalInit();$('v12-current-profile').textContent=v12Profile?v12Name(v12Profile):'Elegir perfil'};

/* Space Jam V13 · Álbumes dentro de cada artista. Compatible con V12.1. */
let v13Albums=[],v13AlbumId='',v13ArtistContext='',v13LastCollection='library',v13AlbumEditId='',v13AssignAfterCreate=null;
const v13AlbumById=key=>v13Albums.find(a=>a.id===key)||null;
const v13SameArtist=(a,b)=>artistKey(a)===artistKey(b);
const v13AlbumsFor=artist=>v13Albums.filter(a=>v13SameArtist(a.artist,artist)).sort((a,b)=>collator.compare(a.name,b.name));
const v13Element=(tag,cls='',text='')=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const v13Button=(text,fn,cls='btn small')=>{const b=v13Element('button',cls,text);b.type='button';b.onclick=fn;return b};
function v13CoverURL(raw){const value=String(raw||'').trim();if(!value)return '';try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&value.length<=2048?value:''}catch{return ''}}
function v13SanitizeAlbums(raw){const seen=new Set();return (Array.isArray(raw)?raw:[]).slice(0,1000).filter(a=>a&&typeof a==='object').map(a=>({id:clean(a.id)||id(),name:clean(a.name).slice(0,150),artist:clean(a.artist)||UNKNOWN,year:/^\d{4}$/.test(String(a.year||''))?String(a.year):'',cover:v13CoverURL(a.cover)})).filter(a=>{if(!a.name||seen.has(a.id))return false;seen.add(a.id);return true})}
function v13Reconcile(){if(!v11Loaded)return;for(const t of tracks){if(!t.albumId)continue;const a=v13AlbumById(t.albumId);if(!a||!v13SameArtist(t.artist,a.artist))t.albumId=''}}
const v13OldSanitizeState=v11SanitizeState;
v11SanitizeState=function(raw){return {...v13OldSanitizeState(raw),albums:v13SanitizeAlbums(raw?.albums)}};
const v13OldExportState=v11ExportState;
v11ExportState=function(){return {...v13OldExportState(),albums:v13Albums.map(a=>({...a}))}};
const v13OldSaveTracks=saveTracks;
saveTracks=function(...args){v13Reconcile();return v13OldSaveTracks(...args)};
const v13OldSharedProjection=v12SharedProjection;
v12SharedProjection=function(data){return {...v13OldSharedProjection(data),albums:v13SanitizeAlbums(data?.v11?.albums)}};
const v13OldThreeWay=v12ThreeWay;
v12ThreeWay=function(base,local,remote){const out=v13OldThreeWay(base,local,remote),albums=v12MergeArray(base.albums||[],local.albums||[],remote.albums||[],'id');return {...out,albums:albums.items,conflicts:[...out.conflicts,...albums.conflicts.map(k=>'álbum:'+k)]}};
v12ApplyMerge=async function(remoteData,merge){const data=v12Clone(remoteData);data.tracks=merge.tracks.map((t,i)=>({...t,position:i}));data.playlists=merge.playlists;data.v11={...(data.v11||{}),folders:merge.folders,albums:merge.albums||[]};await cloudApply(data);v12SharedBaseRaw=v12Clone(remoteData);v12SharedBase=v12SharedProjection(remoteData);v12SharedSaved=v12Fingerprint(remoteData)};
function v13EnsureAlbum(artist,name,details={}){let a=v13Albums.find(x=>v13SameArtist(x.artist,artist)&&artistKey(x.name)===artistKey(name));if(!a){if(v13Albums.length>=1000)throw Error('Se alcanzó el límite de 1000 álbumes.');a={id:id(),name:clean(name).slice(0,150),artist:clean(artist)||UNKNOWN,year:details.year||'',cover:v13CoverURL(details.cover)};v13Albums.push(a)}return a}
function v13MergeImported(data){if(!data||typeof data!=='object')return;const incoming=v13SanitizeAlbums(data.v11?.albums),albumMap=new Map();for(const a of incoming){const local=v13EnsureAlbum(a.artist,a.name,a);albumMap.set(a.id,local.id)}const raw=Array.isArray(data.tracks)?data.tracks:Array.isArray(data.canciones)?data.canciones:[];for(const r of raw){if(!r||!Object.prototype.hasOwnProperty.call(r,'albumId'))continue;const t=r.type==='local'?tracks.find(x=>x.type==='local'&&x.filename===r.filename&&x.size===Number(r.size)):tracks.find(x=>x.type==='url'&&x.url===r.url);if(!t)continue;const a=v13AlbumById(albumMap.get(r.albumId));if(a&&v13SameArtist(t.artist,a.artist))t.albumId=a.id;else if(!r.albumId)t.albumId=''}v11StateChanged({trackChange:true})}
const v13OldMergeImported=v11MergeImported;
v11MergeImported=function(data){v13OldMergeImported(data);v13MergeImported(data)};
const v13OldExportJSON=exportJSON;
exportJSON=function(publicOnly=false){if(!publicOnly)return v13OldExportJSON(false);const links=tracks.filter(t=>t.type==='url'),used=new Set(links.map(t=>t.albumId)),out={version:13,canciones:links.map(t=>({id:t.id,titulo:t.title,artista:t.artist,url:t.url,albumId:t.albumId||''})),v11:{albums:v13Albums.filter(a=>used.has(a.id)).map(a=>({...a}))}};download(new Blob([JSON.stringify(out,null,2)+'\n'],{type:'application/json'}),'space_jam_catalogo_con_albumes.json');toast('Catálogo de enlaces y álbumes preparado.')};
const v13OldPortableHTML=v9PortableHTML;
v9PortableHTML=function(){const out=v13OldPortableHTML(),doc=new DOMParser().parseFromString(out.html,'text/html');for(const node of doc.querySelectorAll('#v13-albums-panel,#v13-new-album,#v13-bulk-album,#v13-assign-selected,#v13-new-from-selection,.v13-import-box,#v13-edit-album,#v13-edit-album-label,#v13-album-modal,#space-jam-v13-album-styles'))node.remove();return {...out,html:'<!DOCTYPE html>\n'+doc.documentElement.outerHTML}};
const v13OldArtists=artists;
artists=function(){const result=v13OldArtists(),known=new Set(result.map(([k])=>k));for(const a of v13Albums){const key=artistKey(a.artist);if(!known.has(key)){result.push([key,{name:a.artist,count:0}]);known.add(key)}}return result.sort((a,b)=>collator.compare(a[1].name,b[1].name))};
const v13OldFiltered=filtered;
filtered=function(){let list=v13OldFiltered();if(activeCollection==='library'&&artistFilter&&v13AlbumId)list=list.filter(t=>v13AlbumId==='__none__'?!t.albumId:t.albumId===v13AlbumId);return list};
const v13OldSequence=sequence;
sequence=function(){return activeCollection==='library'&&artistFilter&&v13AlbumId?ordered():v13OldSequence()};
function v13ArtistName(){return artists().find(([key])=>key===artistFilter)?.[1].name||''}
function v13OpenArtist(artist,album=''){activeCollection='library';v13LastCollection='library';activePlaylistId=null;v11ActiveFolderId=null;artistFilter=artistKey(artist);v13ArtistContext=artistFilter;v13AlbumId=album;sourceFilter='all';search='';$('search').value='';selected.clear();view='artist';shuffleBag=[];shuffleStarted=false;savePrefs();render()}
function v13Cover(a){const cover=v13Element('span','v13-cover');cover.append(icon('music'));if(a.cover){const img=document.createElement('img');img.src=a.cover;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();cover.append(img)}return cover}
function v13OpenAlbumModal(album=null,assignIds=null){v13AlbumEditId=album?.id||'';v13AssignAfterCreate=assignIds?assignIds.slice():null;$('v13-album-heading').textContent=album?'Editar álbum':'Crear álbum';$('v13-album-name').value=album?.name||'';const chosen=assignIds?.length?tracks.find(t=>t.id===assignIds[0])?.artist:'';$('v13-album-artist').value=album?.artist||chosen||v13ArtistName();$('v13-album-artist').readOnly=!!album||!!assignIds?.length;$('v13-album-year').value=album?.year||'';$('v13-album-cover').value=album?.cover||'';$('v13-album-error').textContent='';v11ModalOpen('v13-album-modal');$('v13-album-name').focus()}
function v13Commit(){v11StateChanged({trackChange:true})}
function v13SaveAlbum(){const name=clean($('v13-album-name').value).slice(0,150),artist=clean($('v13-album-artist').value),year=$('v13-album-year').value.trim(),rawCover=$('v13-album-cover').value.trim(),cover=v13CoverURL(rawCover);const fail=msg=>{$('v13-album-error').textContent=msg};if(!name||!artist)return fail('Completa el nombre del álbum y su artista.');if(year&&!/^\d{4}$/.test(year))return fail('Escribe un año de cuatro cifras o deja el campo vacío.');if(rawCover&&!cover)return fail('La portada debe ser un enlace http o https válido, de hasta 2048 caracteres.');if(v13Albums.some(a=>a.id!==v13AlbumEditId&&v13SameArtist(a.artist,artist)&&artistKey(a.name)===artistKey(name)))return fail('Este artista ya tiene un álbum con ese nombre.');let a=v13AlbumById(v13AlbumEditId);if(a)Object.assign(a,{name,year,cover});else{try{a=v13EnsureAlbum(artist,name,{year,cover})}catch(e){return fail(e.message)}}const assign=v13AssignAfterCreate;let n=0;if(assign){const ids=new Set(assign);for(const t of tracks)if(ids.has(t.id)&&v13SameArtist(t.artist,a.artist)){t.albumId=a.id;n++}}v13AssignAfterCreate=null;v11ModalClose('v13-album-modal');v13Commit();if(assign){selected.clear();v13OpenArtist(a.artist,a.id);toast('Álbum creado · '+n+' canciones asignadas.')}else if($('drawer').classList.contains('open')){v13UpdateImportOptions(a.id);toast('Álbum guardado.')}else{v13OpenArtist(a.artist,a.id);toast('Álbum guardado.')}}
function v13DeleteAlbum(album){if(!confirm('¿Eliminar el álbum «'+album.name+'»? Sus canciones se conservarán en «Sin álbum».'))return;v13Albums=v13Albums.filter(a=>a.id!==album.id);for(const t of tracks)if(t.albumId===album.id)t.albumId='';v13AlbumId='';v13Commit();toast('Álbum eliminado; se conservaron las canciones.')}
function v13AssignSelected(){if(!selected.size)return;const value=$('v13-bulk-album').value;if(!value){toast('Elige un álbum o «Sin álbum».',true);return}const a=value==='__none__'?null:v13AlbumById(value);const items=tracks.filter(t=>selected.has(t.id));if(a&&items.some(t=>!v13SameArtist(t.artist,a.artist))){toast('Las canciones deben tener el mismo artista que el álbum. Puedes corregir el artista con «Aplicar».',true);return}for(const t of items)t.albumId=a?.id||'';selected.clear();v13Commit();toast(items.length+' canciones '+(a?'asignadas a «'+a.name+'».':'movidas a «Sin álbum».'))}
function v13CreateFromSelection(){const items=tracks.filter(t=>selected.has(t.id));if(!items.length)return;const artist=items[0].artist;if(items.some(t=>!v13SameArtist(t.artist,artist))){toast('Para crear un álbum, selecciona canciones de un mismo artista.',true);return}v13OpenAlbumModal(null,items.map(t=>t.id))}
function v13UpdateBulkOptions(){const select=$('v13-bulk-album'),prior=select.value,items=tracks.filter(t=>selected.has(t.id));select.replaceChildren(new Option('Elegir álbum…',''),new Option('Sin álbum','__none__'));const artist=items[0]?.artist,same=artist&&items.every(t=>v13SameArtist(t.artist,artist));if(same)for(const a of v13AlbumsFor(artist))select.add(new Option(a.name,a.id));if([...select.options].some(o=>o.value===prior))select.value=prior;select.title=same?'Álbumes de '+artist:'Selecciona canciones de un mismo artista';$('v13-new-from-selection').disabled=!same;$('v13-assign-selected').disabled=!items.length}
function v13UpdateImportOptions(preferred){const select=$('v13-import-album');if(!select)return;const prior=preferred??select.value;select.replaceChildren(new Option('Sin asignar álbum',''));const groups=new Map();for(const a of [...v13Albums].sort((a,b)=>collator.compare(a.artist,b.artist)||collator.compare(a.name,b.name))){let group=groups.get(a.artist);if(!group){group=document.createElement('optgroup');group.label=a.artist;groups.set(a.artist,group);select.append(group)}group.append(new Option(a.name,a.id))}select.value=v13AlbumById(prior)?prior:'';const a=v13AlbumById(select.value);$('v13-import-note').textContent=a?'Las canciones nuevas se añadirán a «'+a.name+'» y tomarán el artista '+a.artist+'.':'Puedes asignar un álbum ahora o agrupar las canciones después.'}
function v13ApplyImportDestination(before,albumId){const a=v13AlbumById(albumId);if(!a)return;let n=0;for(const t of tracks)if(!before.has(t.id)){t.artist=a.artist;t.albumId=a.id;n++}if(n){changed();toast(n+' canciones añadidas a «'+a.name+'» · '+a.artist+'.')}}
const v13OldAddFiles=addFiles;
addFiles=async function(files){const before=new Set(tracks.map(t=>t.id)),album=$('v13-import-album').value;await v13OldAddFiles(files);v13ApplyImportDestination(before,album)};
const v13OldAddURLs=addUrls;
addUrls=function(){const before=new Set(tracks.map(t=>t.id)),album=$('v13-import-album').value;v13OldAddURLs();v13ApplyImportDestination(before,album)};
const v13OldImportArchive=importArchive;
importArchive=function(){const before=new Set(tracks.map(t=>t.id)),album=$('v13-import-album').value;v13OldImportArchive();v13ApplyImportDestination(before,album)};
// Algunos botones V12 guardaban una referencia a la función anterior.
$('add-urls').onclick=()=>addUrls();$('archive-import').onclick=()=>importArchive();
const v13OldOpenDrawer=openDrawer;
openDrawer=function(type){v13OldOpenDrawer(type);if(type==='add')v13UpdateImportOptions(v13AlbumById(v13AlbumId)?v13AlbumId:'')};
const v13OldOpenEdit=openEdit;
openEdit=function(key){v13OldOpenEdit(key);const t=tracks.find(x=>x.id===key);if(!t)return;v13EditOptions(t.albumId||'')};
function v13EditOptions(preferred){const sel=$('v13-edit-album'),prior=preferred??sel.value,artist=$('edit-artist').value;sel.replaceChildren(new Option('Sin álbum',''));for(const a of v13AlbumsFor(artist))sel.add(new Option(a.name,a.id));sel.value=v13AlbumsFor(artist).some(a=>a.id===prior)?prior:''}
$('edit-artist').addEventListener('input',()=>v13EditOptions());
const v13OldEditSave=$('edit-save').onclick;
$('edit-save').onclick=()=>{const key=editId,album=$('v13-edit-album').value;v13OldEditSave();if(editId!==null)return;const t=tracks.find(x=>x.id===key);if(t){const a=v13AlbumById(album);t.albumId=a&&v13SameArtist(t.artist,a.artist)?a.id:'';changed()}};
const v13OldUpdateSelection=updateSelection;
updateSelection=function(){v13OldUpdateSelection();if(activeCollection==='library'&&artistFilter){const eligible=ordered(),n=eligible.filter(t=>selected.has(t.id)).length,check=$('select-all');check.checked=eligible.length>0&&n===eligible.length;check.indeterminate=n>0&&n<eligible.length;$('select-all-label').textContent='Seleccionar todas ('+eligible.length+')'}v13UpdateBulkOptions()};
$('select-all').onchange=e=>{const eligible=activeCollection==='library'&&!artistFilter?tracks:ordered();for(const t of eligible)if(e.target.checked)selected.add(t.id);else selected.delete(t.id);render()};
const v13OldRenderRow=renderRow;
renderRow=function(t){const row=v13OldRenderRow(t),a=v13AlbumById(t.albumId);if(a){const sub=v13Element('small','v13-track-album','Álbum: '+a.name);row.querySelector('.track-name')?.append(sub)}return row};
function v13AlbumHeading(a,items,key){const header=v13Element('div','group-heading v13-album-heading'),pick=groupCheckbox(items),fold=v13Button('',()=>{collapsed.has(key)?collapsed.delete(key):collapsed.add(key);renderList()},'collapse'+(collapsed.has(key)?' closed':''));fold.append(icon('chevron'));fold.setAttribute('aria-label','Contraer o expandir '+(a?.name||'Sin álbum'));fold.setAttribute('aria-expanded',String(!collapsed.has(key)));const label=v13Element('div','group-label',a?.name||'Sin álbum');label.append(v13Element('span','group-count','('+items.length+')'));header.append(pick,fold,label);return header}
const v13OldRenderList=renderList;
renderList=function(){if(activeCollection!=='library'||view!=='artist')return v13OldRenderList();const list=ordered();if(!list.length||!list.some(t=>!!v13AlbumById(t.albumId)))return v13OldRenderList();const box=$('list');box.replaceChildren();$('visible-count').textContent=list.length+' visibles';const groups=new Map();for(const t of list){const key=artistKey(t.artist);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t)}for(const [artist,items] of groups){const heading=v13Element('div','group-heading'),fold=v13Button('',()=>{collapsed.has(artist)?collapsed.delete(artist):collapsed.add(artist);renderList()},'collapse'+(collapsed.has(artist)?' closed':''));fold.append(icon('chevron'));fold.setAttribute('aria-label','Contraer o expandir '+items[0].artist);fold.setAttribute('aria-expanded',String(!collapsed.has(artist)));const label=v13Element('div','group-label',items[0].artist);label.append(v13Element('span','group-count','('+items.length+')'));heading.append(groupCheckbox(items),fold,label);box.append(heading);if(collapsed.has(artist))continue;const albumGroups=new Map();for(const t of items){const key=t.albumId||'';if(!albumGroups.has(key))albumGroups.set(key,[]);albumGroups.get(key).push(t)}for(const [album,rows] of albumGroups){const a=v13AlbumById(album),key='v13:'+artist+':'+album;box.append(v13AlbumHeading(a,rows,key));if(!collapsed.has(key))for(const t of rows)box.append(renderRow(t))}}};
const v13OldRenderNav=renderNav;
renderNav=function(){v13OldRenderNav();const mobile=$('mobile-collection');for(const [key,a] of artists())mobile.add(new Option('Artista: '+a.name,'artist:'+key));if(activeCollection==='library'&&artistFilter)mobile.value='artist:'+artistFilter};
const v13OldMobileChange=$('mobile-collection').onchange;
$('mobile-collection').onchange=e=>{const value=e.target.value;if(value.startsWith('artist:')){const key=value.slice(7),a=artists().find(([k])=>k===key);if(a)v13OpenArtist(a[1].name)}else v13OldMobileChange(e)};
function v13RenderAlbums(){const panel=$('v13-albums-panel'),artist=v13ArtistName();panel.classList.toggle('hidden',activeCollection!=='library'||!artistFilter||!artist);if(panel.classList.contains('hidden'))return;panel.replaceChildren();const top=v13Element('div','v13-albums-top'),label=v13Element('div');label.append(v13Element('strong','','Álbumes de '+artist),v13Element('div','muted small','Agrupa las canciones de este artista en sus álbumes.'));const tools=v13Element('div','v13-album-actions');tools.append(v13Button('Todas las canciones',()=>v13OpenArtist(artist),'btn small'+(!v13AlbumId?' active':'')),v13Button('Crear álbum',()=>v13OpenAlbumModal(),'btn small primary'));top.append(label,tools);panel.append(top);const grid=v13Element('div','v13-album-grid');for(const a of v13AlbumsFor(artist)){const count=tracks.filter(t=>t.albumId===a.id&&v13SameArtist(t.artist,artist)).length,card=v13Element('article','v13-album-card'+(v13AlbumId===a.id?' active':''));const open=v13Button('',()=>v13OpenArtist(a.artist,a.id),'v13-album-open');open.append(v13Cover(a));const name=v13Element('span','v13-album-info');name.append(v13Element('strong','',a.name),v13Element('small','muted',[a.year,count+' canciones'].filter(Boolean).join(' · ')));open.append(name);open.setAttribute('aria-label','Abrir álbum '+a.name);open.setAttribute('aria-pressed',String(v13AlbumId===a.id));const actions=v13Element('div','v13-album-actions');const play=v13Button('Reproducir',()=>{v13OpenArtist(a.artist,a.id);const first=ordered()[0];if(first)void selectTrack(first.id,true)});play.disabled=!count;actions.append(play,v13Button('Editar',()=>v13OpenAlbumModal(a)),v13Button('Eliminar',()=>v13DeleteAlbum(a),'btn small danger'));card.append(open,actions);grid.append(card)}const unassigned=tracks.filter(t=>v13SameArtist(t.artist,artist)&&!t.albumId).length;const none=v13Button('Sin álbum · '+unassigned,()=>v13OpenArtist(artist,'__none__'),'btn small'+(v13AlbumId==='__none__'?' active':''));panel.append(grid,none);if(!grid.children.length)panel.append(v13Element('p','muted small v13-album-empty','Todavía no hay álbumes. Crea uno o selecciona canciones para agruparlas.'))}
const v13OldRender=render;
render=function(){if(v13ArtistContext!==artistFilter||v13LastCollection!==activeCollection){v13ArtistContext=artistFilter;v13LastCollection=activeCollection;v13AlbumId='';selected.clear()}if(v13AlbumId&&v13AlbumId!=='__none__'&&!v13AlbumById(v13AlbumId))v13AlbumId='';v13OldRender();v13RenderAlbums();if(activeCollection==='library'&&artistFilter){const a=v13AlbumById(v13AlbumId),artist=v13ArtistName();$('breadcrumb').textContent='Space Jam / '+artist+(v13AlbumId?' / '+(a?.name||'Sin álbum'):'');$('page-title').textContent=a?.name||(v13AlbumId==='__none__'?'Sin álbum':artist);$('page-description').textContent=a?artist+(a.year?' · '+a.year:''):'Álbumes y canciones de '+artist+'.';$('compact-summary').textContent=ordered().length+' canciones visibles · '+v13AlbumsFor(artist).length+' álbumes'}if($('drawer').classList.contains('open')&&drawerType==='add')v13UpdateImportOptions()};
// La interfaz se crea con DOM y textContent; los nombres nunca se interpretan como HTML.
const v13Panel=v13Element('section','v13-albums-panel hidden');v13Panel.id='v13-albums-panel';v13Panel.setAttribute('aria-label','Álbumes del artista');$('library-toolbar').after(v13Panel);
const v13TopButton=v13Button('Nuevo álbum',()=>v13OpenAlbumModal(),'btn');v13TopButton.id='v13-new-album';$('add').before(v13TopButton);
const v13BulkSelect=v13Element('select','select');v13BulkSelect.id='v13-bulk-album';v13BulkSelect.setAttribute('aria-label','Álbum para las canciones seleccionadas');const v13AssignButton=v13Button('Asignar álbum',v13AssignSelected);v13AssignButton.id='v13-assign-selected';const v13CreateButton=v13Button('Crear álbum con selección',v13CreateFromSelection);v13CreateButton.id='v13-new-from-selection';$('bulk-remove').before(v13BulkSelect,v13AssignButton,v13CreateButton);
const v13ImportBox=v13Element('div','help-card v13-import-box'),v13ImportLabel=v13Element('label','form-label','Álbum para las canciones nuevas');v13ImportLabel.htmlFor='v13-import-album';const v13ImportSelect=v13Element('select','field');v13ImportSelect.id='v13-import-album';const v13ImportNote=v13Element('p','muted small');v13ImportNote.id='v13-import-note';v13ImportBox.append(v13ImportLabel,v13ImportSelect,v13ImportNote);$('add-panel').prepend(v13ImportBox);v13ImportSelect.onchange=()=>v13UpdateImportOptions();v13UpdateImportOptions();
const v13EditLabel=v13Element('label','form-label','Álbum');v13EditLabel.id='v13-edit-album-label';v13EditLabel.htmlFor='v13-edit-album';const v13EditSelect=v13Element('select','field');v13EditSelect.id='v13-edit-album';$('edit-url-box').before(v13EditLabel,v13EditSelect);
const v13Modal=v13Element('div','modal v11-modal');v13Modal.id='v13-album-modal';v13Modal.setAttribute('role','dialog');v13Modal.setAttribute('aria-modal','true');v13Modal.setAttribute('aria-hidden','true');v13Modal.setAttribute('aria-labelledby','v13-album-heading');const v13Heading=v13Element('h2','','Crear álbum');v13Heading.id='v13-album-heading';v13Modal.append(v13Heading,v13Element('p','muted','Organiza las canciones del artista sin modificar los archivos de audio.'));
for(const [key,label,max] of [['name','Nombre del álbum',150],['artist','Artista',300],['year','Año (opcional)',4],['cover','URL de portada (opcional)',2048]]){const lab=v13Element('label','form-label',label);lab.htmlFor='v13-album-'+key;const input=v13Element('input','field');input.id=lab.htmlFor;input.maxLength=max;if(key==='artist')input.setAttribute('list','artist-suggestions');if(key==='year')input.inputMode='numeric';if(key==='cover'){input.type='url';input.placeholder='https://.../portada.jpg'}v13Modal.append(lab,input)}const v13Error=v13Element('p','v13-error');v13Error.id='v13-album-error';v13Error.setAttribute('role','alert');const v13Actions=v13Element('div','actions');v13Actions.append(v13Button('Cancelar',()=>{v13AssignAfterCreate=null;v11ModalClose('v13-album-modal')},'btn'),v13Button('Guardar álbum',v13SaveAlbum,'btn primary'));v13Modal.append(v13Error,v13Actions);document.body.append(v13Modal);
v13Modal.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();v13SaveAlbum()}if(e.key==='Tab'){const focus=[...v13Modal.querySelectorAll('input:not([readonly]),button')];if(e.shiftKey&&document.activeElement===focus[0]){e.preventDefault();focus.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===focus.at(-1)){e.preventDefault();focus[0].focus()}}});
const v13Style=document.createElement('style');v13Style.id='space-jam-v13-album-styles';v13Style.textContent=`
.v13-albums-panel{padding:16px;border-bottom:1px solid var(--line);background:var(--surface2)}.v13-albums-top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}.v13-albums-top strong{font-size:14px}.v13-albums-top .small{margin-top:3px}.v13-album-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-bottom:12px}.v13-album-card{padding:12px;background:var(--surface);border:1px solid var(--line);border-radius:8px;min-width:0}.v13-album-card.active{border-color:var(--primary);background:var(--primary-soft)}.v13-album-open{display:flex;gap:12px;align-items:center;width:100%;text-align:left;border:0;background:transparent;padding:0;color:var(--ink);border-radius:6px}.v13-cover{display:grid;place-items:center;position:relative;overflow:hidden;flex:none;width:54px;height:54px;border-radius:6px;background:var(--surface3);color:var(--primary);border:1px solid var(--line)}.v13-cover svg{width:22px;height:22px}.v13-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.v13-album-info{min-width:0}.v13-album-info strong{font-size:13px;display:block;overflow-wrap:anywhere}.v13-album-info small{font-size:11px;display:block;margin-top:4px}.v13-album-actions{display:flex;gap:6px;flex-wrap:wrap}.v13-album-card>.v13-album-actions{margin-top:12px}.v13-album-card .btn{padding:5px 7px;font-size:11px}.v13-album-heading{padding-left:34px!important;background:var(--surface2);border-top:0}.v13-album-heading .group-label{font-size:12px;font-weight:550}.v13-track-album{color:var(--primary-ink)!important}.v13-import-box{margin:0 0 18px}.v13-import-box p{margin:8px 0 0}.v13-error{color:var(--danger);font-size:12px;margin:12px 0 0}.v13-album-empty{margin:12px 0 0}#v13-album-modal{z-index:56}#v13-bulk-album{max-width:240px}body:has(#v13-album-modal.open) .modal:not(#v13-album-modal){visibility:hidden}@media(max-width:630px){.v13-albums-top{align-items:flex-start;flex-direction:column}.v13-album-grid{grid-template-columns:1fr}.v13-albums-panel{padding:13px}.v13-album-heading{padding-left:20px!important}}
`;document.head.append(v13Style);
const v13OldInit=init;
init=async function(){await v13OldInit();v13Reconcile();v11StateChanged({trackChange:true,quiet:true});render()};

/* Space Jam V14 · Sección Álbumes y selectores actualizados al guardar. */
let v14AlbumContext=null,v14PendingAlbum='',v14Refreshing=false;
const v14SortAlbums=()=>[...v13Albums].sort((a,b)=>collator.compare(a.artist,b.artist)||collator.compare(a.name,b.name));
function v14FillAlbumSelect(select,preferred=''){
 select.replaceChildren(new Option('Elegir álbum…',''),new Option('Sin álbum','__none__'));
 const groups=new Map();for(const a of v14SortAlbums()){const key=artistKey(a.artist);let group=groups.get(key);if(!group){group=document.createElement('optgroup');group.label=a.artist;groups.set(key,group);select.append(group)}group.append(new Option(a.name,a.id))}
 select.value=[...select.options].some(o=>o.value===preferred)?preferred:'';
}
function v14AlbumAssignmentNote(){const note=$('v14-assignment-note'),a=v13AlbumById($('v13-bulk-album').value),items=tracks.filter(t=>selected.has(t.id));if(!note)return;const mismatch=a?items.filter(t=>!v13SameArtist(t.artist,a.artist)).length:0;note.textContent=a?(mismatch?'Este álbum es de '+a.artist+'. Se pedirá confirmar el cambio de artista de '+mismatch+' canción'+(mismatch===1?'':'es')+'.':'Álbum de '+a.artist+'. Se conservarán los títulos y enlaces.'):'La lista muestra todos tus álbumes, agrupados por artista.'}
v13UpdateBulkOptions=function(){const select=$('v13-bulk-album');if(!select)return;const prior=v14PendingAlbum||select.value;v14FillAlbumSelect(select,prior);v14PendingAlbum='';const items=tracks.filter(t=>selected.has(t.id));select.title='Todos los álbumes, agrupados por artista';$('v13-assign-selected').disabled=!items.length;const same=items.length&&items.every(t=>v13SameArtist(t.artist,items[0].artist));$('v13-new-from-selection').disabled=!same;v14AlbumAssignmentNote()};
v13AssignSelected=function(){const items=tracks.filter(t=>selected.has(t.id)),key=$('v13-bulk-album').value;if(!items.length)return;if(!key){toast('Elige un álbum o «Sin álbum».',true);return}const a=key==='__none__'?null:v13AlbumById(key);if(key!=='__none__'&&!a){v13UpdateBulkOptions();toast('Ese álbum ya no está disponible. Elige otro.',true);return}const other=a?items.filter(t=>!v13SameArtist(t.artist,a.artist)):[];if(other.length&&!confirm('El álbum «'+a.name+'» pertenece a '+a.artist+'. ¿Cambiar el artista de '+other.length+' canción'+(other.length===1?'':'es')+' a «'+a.artist+'» y asignarlas a este álbum? Los títulos y enlaces se conservarán.'))return;for(const t of items){if(a)t.artist=a.artist;t.albumId=a?.id||''}selected.clear();v13Commit();toast(items.length+' canción'+(items.length===1?' asignada':'es asignadas')+(a?' a «'+a.name+'».':' a «Sin álbum».'))};
$('v13-assign-selected').onclick=()=>v13AssignSelected();$('v13-bulk-album').onchange=v14AlbumAssignmentNote;
const v14AssignmentNote=v13Element('span','muted small');v14AssignmentNote.id='v14-assignment-note';$('v13-new-from-selection').after(v14AssignmentNote);
function v14RefreshSelectors(preferred=''){if(preferred)v14PendingAlbum=preferred;v13UpdateBulkOptions();v13UpdateImportOptions(preferred||undefined);if($('edit-modal').classList.contains('open'))v13EditOptions(preferred||undefined)}
v13EditOptions=function(preferred){const select=$('v13-edit-album'),prior=preferred??select.value;v14FillAlbumSelect(select,prior);select.options[0].textContent='Sin álbum';select.options[1].remove();select.value=v13AlbumById(prior)?prior:''};
const v14OriginalEditSave=$('edit-save').onclick;
$('edit-save').onclick=()=>{const a=v13AlbumById($('v13-edit-album').value);if(a&&!v13SameArtist($('edit-artist').value,a.artist)){if(!confirm('El álbum «'+a.name+'» pertenece a '+a.artist+'. ¿Cambiar el artista de esta canción a «'+a.artist+'» y asignarla al álbum?'))return;$('edit-artist').value=a.artist}v14OriginalEditSave()};
function v14Capture(){return {collection:activeCollection,playlist:activePlaylistId,folder:v11ActiveFolderId,artist:artistFilter,album:v13AlbumId,source:sourceFilter,search,searchText:$('search').value,view,selected:[...selected],drawer:$('drawer').classList.contains('open')?drawerType:'',edit:editId}}
function v14Restore(context){activeCollection=context.collection;activePlaylistId=context.playlist;v11ActiveFolderId=context.folder;artistFilter=context.artist;v13ArtistContext=context.artist;v13LastCollection=context.collection;v13AlbumId=context.album&&(!v13AlbumById(context.album)&&context.album!=='__none__')?'':context.album;sourceFilter=context.source;search=context.search;$('search').value=context.searchText;view=context.view;selected=new Set(context.selected.filter(k=>tracks.some(t=>t.id===k)))}
const v14OriginalOpenAlbum=v13OpenAlbumModal;
v13OpenAlbumModal=function(album=null,assignIds=null){v14AlbumContext={...v14Capture(),assign:!!assignIds,editing:!!album};v14OriginalOpenAlbum(album,assignIds);if(!album&&!$('v13-album-artist').value){const items=tracks.filter(t=>selected.has(t.id));if(items.length&&items.every(t=>v13SameArtist(t.artist,items[0].artist)))$('v13-album-artist').value=items[0].artist}};
const v14OriginalSaveAlbum=v13SaveAlbum;
v13SaveAlbum=function(){const context=v14AlbumContext,prior=new Set(v13Albums.map(a=>a.id)),editing=v13AlbumEditId;v14OriginalSaveAlbum();if($('v13-album-modal').classList.contains('open'))return;const a=v13Albums.find(a=>!prior.has(a.id))||v13AlbumById(editing);if(!a)return;
 if(context&&!context.assign&&(context.selected.length||context.drawer||context.collection==='albums')){v14Restore(context);v14PendingAlbum=a.id;render();if(context.drawer){openDrawer(context.drawer);v13UpdateImportOptions(a.id)}v14RefreshSelectors(a.id);toast(context.selected.length?'Álbum guardado. Ya está seleccionado en «Asignar álbum»; tus canciones siguen marcadas.':'Álbum guardado y listas actualizadas.')}else v14RefreshSelectors(a.id);
 v14AlbumContext=null;
};
$('v13-album-modal').querySelector('.actions .primary').onclick=()=>v13SaveAlbum();
// Crear desde el panel de importación conserva su contexto y selecciona el álbum nuevo.
const v14ImportCreate=v13Button('Crear álbum',()=>v13OpenAlbumModal());v14ImportCreate.id='v14-import-create';$('v13-import-note').before(v14ImportCreate);
function v14OpenAlbums(){activeCollection='albums';activePlaylistId=null;v11ActiveFolderId=null;artistFilter='';v13ArtistContext='';v13LastCollection='albums';v13AlbumId='';sourceFilter='all';search='';$('search').value='';selected.clear();shuffleBag=[];shuffleStarted=false;render()}
function v14AlbumCard(a){const count=tracks.filter(t=>t.albumId===a.id).length,card=v13Element('article','v13-album-card'),open=v13Button('',()=>v13OpenArtist(a.artist,a.id),'v13-album-open');open.append(v13Cover(a));const info=v13Element('span','v13-album-info');info.append(v13Element('strong','',a.name),v13Element('small','muted',a.artist),v13Element('small','muted',[a.year,count+(count===1?' canción':' canciones')].filter(Boolean).join(' · ')));open.append(info);open.setAttribute('aria-label','Abrir álbum '+a.name+' de '+a.artist);const actions=v13Element('div','v13-album-actions'),play=v13Button('Reproducir',()=>{v13OpenArtist(a.artist,a.id);const first=ordered()[0];if(first)void selectTrack(first.id,true)});play.disabled=!count;actions.append(v13Button('Abrir álbum',()=>v13OpenArtist(a.artist,a.id)),play,v13Button('Editar',()=>v13OpenAlbumModal(a)),v13Button('Eliminar',()=>v13DeleteAlbum(a),'btn small danger'));card.append(open,actions);return card}
function v14RenderCatalog(){const box=$('list');box.replaceChildren();const results=v14SortAlbums().filter(a=>!search||artistKey(a.name+' '+a.artist+' '+a.year).includes(search)),tools=v13Element('div','v14-catalog-tools');tools.append(v13Element('span','muted small',results.length+' de '+v13Albums.length+' álbumes'),v13Button('Crear álbum',()=>v13OpenAlbumModal(),'btn small primary'));const refresh=v13Button(v14Refreshing?'Actualizando…':'Actualizar álbumes',()=>void v14RefreshAlbums());refresh.id='v14-refresh-albums';refresh.disabled=v14Refreshing;tools.append(refresh);box.append(tools);if(!results.length){const empty=v13Element('div','empty');empty.append(icon('music'),v13Element('h3','',v13Albums.length?'No hay álbumes para esta búsqueda':'Todavía no tienes álbumes'),v13Element('p','',v13Albums.length?'Busca por nombre de álbum o artista.':'Crea un álbum y después selecciona las canciones que quieres asignarle.'),v13Button('Crear álbum',()=>v13OpenAlbumModal(),'btn primary'));box.append(empty);return}const grid=v13Element('div','v13-album-grid v14-catalog-grid');for(const a of results)grid.append(v14AlbumCard(a));box.append(grid)}
const v14OriginalRenderList=renderList;
renderList=function(){if(activeCollection==='albums')return v14RenderCatalog();return v14OriginalRenderList()};
const v14Nav=v13Button('',v14OpenAlbums,'navitem');v14Nav.id='v14-nav-albums';v14Nav.append(icon('music'),v13Element('span','','Álbumes'));const v14Count=v13Element('span','count');v14Count.id='v14-albums-count';v14Nav.append(v14Count);$('v11-nav-fav').after(v14Nav);
const v14TopNav=v13Button('Álbumes',v14OpenAlbums,'btn');v14TopNav.id='v14-top-albums';$('v13-new-album').before(v14TopNav);
const v14OriginalNav=renderNav;
renderNav=function(){v14OriginalNav();$('v14-albums-count').textContent=v13Albums.length;$('v14-nav-albums').classList.toggle('active',activeCollection==='albums');$('v14-top-albums').classList.toggle('active',activeCollection==='albums');$('mobile-collection').add(new Option('Álbumes ('+v13Albums.length+')','albums'));if(activeCollection==='albums')$('mobile-collection').value='albums'};
const v14OriginalMobile=$('mobile-collection').onchange;
$('mobile-collection').onchange=e=>{if(e.target.value==='albums')v14OpenAlbums();else v14OriginalMobile(e)};
const v14OriginalRender=render;
render=function(){v14OriginalRender();const catalog=activeCollection==='albums';$('library-tools').classList.toggle('hidden',catalog);document.querySelector('.table-header').classList.toggle('hidden',catalog);$('source-filter').classList.toggle('hidden',catalog);$('view-artist').parentElement.classList.toggle('hidden',catalog);$('search').placeholder=catalog?'Buscar álbum o artista':'Buscar en archivos';$('search').setAttribute('aria-label',catalog?'Buscar álbum o artista':'Buscar canción o artista');if(catalog){$('breadcrumb').textContent='Space Jam / Álbumes';$('page-title').textContent='Álbumes';$('page-description').textContent='Todos tus álbumes en un solo lugar. Abre uno para ver y organizar sus canciones.';$('compact-summary').textContent=v13Albums.length+' álbumes · '+new Set(v13Albums.map(a=>artistKey(a.artist))).size+' artistas';$('bulk').classList.add('hidden')}};
async function v14RefreshAlbums(){if(v14Refreshing)return;v14Refreshing=true;render();try{v14RefreshSelectors();if(!cloudConnected){toast('Lista de álbumes actualizada en este navegador.');return}if(cloudSaving){toast('Hay un guardado en curso. Vuelve a pulsar Actualizar cuando termine.');return}if(cloudDirty)await cloudFlush();if(cloudDirty||cloudConflict||cloudSaving){toast('Conserva tus cambios pendientes antes de actualizar desde la nube.',true);return}const latest=await cloudRequest('/api/library');if(!latest.data||latest.revision===cloudRevision){toast('Tus álbumes ya están actualizados.');return}const merged=v12ThreeWay(v12SharedBase||v12SharedProjection({}),v12SharedProjection(cloudSnapshot()),v12SharedProjection(latest.data));if(merged.conflicts.length){toast('Hay cambios simultáneos. Conserva un Respaldo antes de Reconectar.',true);return}const context=v14Capture();await v12ApplyMerge(latest.data,merged);cloudRevision=latest.revision;v14Restore(context);v14RefreshSelectors();cloudSchedule(900);toast('Álbumes recuperados y listas actualizadas.')}catch(e){toast('No se pudieron actualizar los álbumes: '+e.message,true)}finally{v14Refreshing=false;render()}}
const v14OriginalPortable=v9PortableHTML;
v9PortableHTML=function(){const out=v14OriginalPortable(),doc=new DOMParser().parseFromString(out.html,'text/html');for(const el of doc.querySelectorAll('#v14-nav-albums,#v14-top-albums,#v14-assignment-note,#v14-import-create,#space-jam-v14-styles'))el.remove();return {...out,html:'<!DOCTYPE html>\n'+doc.documentElement.outerHTML}};
const v14Style=document.createElement('style');v14Style.id='space-jam-v14-styles';v14Style.textContent='.v14-catalog-tools{display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding:16px;border-bottom:1px solid var(--line)}.v14-catalog-tools>span{margin-right:auto}.v14-catalog-grid{padding:16px;margin:0}#v14-assignment-note{flex-basis:100%;font-size:12px}#v14-import-create{margin-top:9px}.v14-catalog-grid .v13-cover{width:68px;height:68px}.v14-catalog-grid .v13-album-card{padding:15px}.v14-catalog-grid .v13-album-info strong{font-size:14px}';document.head.append(v14Style);
v14RefreshSelectors();

/* Space Jam V15: catálogo común, bibliotecas personales y mensajes de conexión. */
let v15Scope='mine',v15Expanded=new Set(),v15ExpandDefault=false,v15Busy=false;
let v15Membership={hesu:new Set(),pey:new Set()},v15LoadSerial={hesu:0,pey:0};
let v15ArchiveErrors=[],v15ArchiveRetry=null,v15PreviousFocus=null;
const v15Member=(t,p=v12Profile)=>!!p&&!!v15Membership[p]?.has(t.id);
const v15PersonalView=()=>v15Scope==='mine'&&['library','albums'].includes(activeCollection);
const v15ScopeTracks=()=>tracks.filter(t=>v15Scope==='catalog'||v15Member(t));
const v15ScopeAlbums=()=>v14SortAlbums().filter(a=>v15Scope==='catalog'||tracks.some(t=>t.albumId===a.id&&v15Member(t)));
function v15CacheKey(p){return 'space_jam_v15_library:'+v11LibraryId+':'+p}
function v15ReadCache(p){try{const a=JSON.parse(localStorage.getItem(v15CacheKey(p))||'[]');return new Set(Array.isArray(a)?a.filter(k=>typeof k==='string'):[])}catch{return new Set()}}
function v15SaveCache(p){try{localStorage.setItem(v15CacheKey(p),JSON.stringify([...v15Membership[p]]))}catch{}}
async function v15LoadMembership(profile=v12Profile){
 if(!profile||!cloudConnected||v15Busy)return;
 const serial=++v15LoadSerial[profile];
 const result=await cloudRequest('/api/v15/library?profile='+encodeURIComponent(profile));
 if(serial!==v15LoadSerial[profile]||v15Busy)return;
 const locals=[...v15Membership[profile]].filter(k=>tracks.some(t=>t.id===k&&t.type==='local'));
 v15Membership[profile]=new Set([...(result.trackIds||[]),...locals]);v15SaveCache(profile);
}
function v15OpenScope(scope){
 v15Scope=scope==='catalog'?'catalog':'mine';selected.clear();v15Expanded.clear();v15ExpandDefault=false;
 activeCollection='library';activePlaylistId=null;v11ActiveFolderId=null;artistFilter='';v13ArtistContext='';v13LastCollection='library';v13AlbumId='';
 sourceFilter='all';search='';$('search').value='';view='artist';shuffleBag=[];shuffleStarted=false;render();
}
async function v15ChangeMembership(keys,action='add',quiet=false){
 if(!v12Profile){v12ShowProfile();return false}
 if(v15Busy){if(!quiet)toast('Espera a que termine el guardado de tu biblioteca.');return false}
 const profile=v12Profile,unique=[...new Set(keys)],items=unique.map(k=>tracks.find(t=>t.id===k)).filter(Boolean);
 if(!items.length)return false;
 const remote=items.filter(t=>t.type==='url').map(t=>t.id),locals=items.filter(t=>t.type==='local').map(t=>t.id);
 if(remote.length&&!cloudConnected){toast('Conecta la nube para guardar tu biblioteca personal.',true);return false}
 v15Busy=true;v15LoadSerial[profile]++;render();
 try{
  if(remote.length){
   // Las canciones nuevas deben existir antes de registrar su pertenencia personal.
   if(action==='add'&&v12Fingerprint(cloudSnapshot())!==v12SharedSaved){
    if(cloudSaving)throw Error('El catálogo se está guardando. Espera un momento y vuelve a añadir la selección.');
    cloudDirty=true;await cloudFlush();
    if(cloudDirty||cloudConflict)throw Error('Guarda primero los cambios del catálogo y vuelve a intentarlo.');
   }
   const result=await cloudRequest('/api/v15/library',{method:'POST',body:JSON.stringify({profile,action,trackIds:remote})});
   const keptLocals=[...v15Membership[profile]].filter(k=>tracks.some(t=>t.id===k&&t.type==='local'));
   v15Membership[profile]=new Set([...(result.trackIds||[]),...keptLocals]);
  }
  for(const k of locals)action==='add'?v15Membership[profile].add(k):v15Membership[profile].delete(k);
  v15SaveCache(profile);selected.clear();
  if(!quiet)toast(action==='add'?'Añadido a la biblioteca de '+v12Name(profile)+'.':'Quitado de tu biblioteca. Sigue disponible en el catálogo compartido.');
  return true;
 }catch(e){toast('No se pudo actualizar tu biblioteca: '+e.message,true);return false}
 finally{v15Busy=false;render()}
}
function v15MembershipButton(items){
 const all=items.length>0&&items.every(t=>v15Member(t));
 const b=v13Button(all?'✓ En mi biblioteca':'+ Añadir a mi biblioteca',()=>void v15ChangeMembership(items.map(t=>t.id),all?'remove':'add'));
 b.classList.toggle('active',all);b.disabled=v15Busy||!items.length;
 b.title=all?'Quitar de mi biblioteca; conservar en el catálogo':'Añadir las canciones actuales a mi biblioteca';
 b.setAttribute('aria-label',b.title);return b;
}
const v15OriginalFiltered=filtered;
filtered=function(){const list=v15OriginalFiltered();return v15PersonalView()?list.filter(t=>v15Member(t)):list};
// Una biblioteca vacía nunca inicia una canción del catálogo por accidente.
sequence=function(){const list=ordered();return v15PersonalView()?list:(list.length?list:tracks)};
const v15OriginalPlayAudio=playAudio;
playAudio=async function(){if(!currentId&&!audio.src&&v15PersonalView()){const first=ordered()[0];if(first)await selectTrack(first.id,true);return}return v15OriginalPlayAudio()};
const v15OriginalSelectProfile=v12SelectProfile;
v12SelectProfile=function(profile){
 if(v15Busy){toast('Espera a que se guarde tu biblioteca antes de cambiar de perfil.');return}
 const prior=v12Profile;v15OriginalSelectProfile(profile);if(v12Profile!==profile)return;
 if(prior!==profile){v15Membership[profile]=v15ReadCache(profile);v15OpenScope('mine')}
 void v15LoadMembership(profile).then(()=>{if(v12Profile===profile)render()}).catch(()=>toast('No se pudo actualizar tu biblioteca personal. Se conserva la última selección disponible.',true));
};
$('v12-pick-hesu').onclick=()=>v12SelectProfile('hesu');$('v12-pick-pey').onclick=()=>v12SelectProfile('pey');
// Se consulta dentro del ciclo de actualización existente, sin crear otro intervalo.
const v15OriginalRefresh=v12Refresh;
v12Refresh=async function(){await v15OriginalRefresh();try{await v15LoadMembership();render()}catch{}};
const v15OriginalApply=cloudApply;
cloudApply=async function(data){const context=v14Capture();await v15OriginalApply(data);v14Restore(context);render()};
const v15OriginalRenderRow=renderRow;
renderRow=function(t){const row=v15OriginalRenderRow(t);row.querySelector('.row-actions')?.prepend(v15MembershipButton([t]));return row};
function v15VisibleArtistGroups(){
 const list=ordered(),groups=new Map();for(const t of list){const key=artistKey(t.artist);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t)}return groups;
}
const v15OriginalRenderList=renderList;
renderList=function(){
 if(activeCollection!=='library'||view!=='artist')return v15OriginalRenderList();
 const list=ordered(),box=$('list');box.replaceChildren();$('visible-count').textContent=list.length+' visibles';
 if(!list.length){
  const empty=v13Element('div','empty');empty.append(icon('folder'),v13Element('h3','',v15Scope==='mine'?'Tu biblioteca está vacía':'No hay resultados'));
  empty.append(v13Element('p','',v15Scope==='mine'?'Explora el catálogo y añade los artistas, álbumes o canciones que quieras ver aquí.':'Prueba otra búsqueda o añade canciones al catálogo.'));
  empty.append(v13Button(v15Scope==='mine'?'Explorar catálogo':'Añadir canciones',()=>v15Scope==='mine'?v15OpenScope('catalog'):openDrawer('add'),'btn primary'));box.append(empty);return;
 }
 for(const [key,items] of v15VisibleArtistGroups()){
  const isOpen=!!artistFilter||(v15ExpandDefault?!v15Expanded.has(key):v15Expanded.has(key));
  const header=v13Element('div','group-heading v15-artist-heading');
  const fold=v13Button('',()=>{v15Expanded.has(key)?v15Expanded.delete(key):v15Expanded.add(key);renderList()},'collapse'+(isOpen?'':' closed'));
  fold.append(icon('chevron'));fold.setAttribute('aria-label',(isOpen?'Cerrar artista ':'Abrir artista ')+items[0].artist);fold.setAttribute('aria-expanded',String(isOpen));
  // En el detalle de un artista, la flecha regresa a la vista de artistas cerrados.
  if(artistFilter)fold.onclick=()=>{artistFilter='';v13AlbumId='';v15Expanded.clear();v15ExpandDefault=false;render()};
  const label=v13Button(items[0].artist,()=>fold.onclick(),'v15-artist-name');
  const count=v13Element('span','group-count',items.length+(items.length===1?' canción':' canciones'));
  const full=tracks.filter(t=>artistKey(t.artist)===key);
  header.append(groupCheckbox(items),fold,label,count,v15MembershipButton(v15Scope==='mine'?items:full));box.append(header);
  if(!isOpen)continue;
  const groups=new Map();for(const t of items){const k=t.albumId||'';if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t)}
  for(const [album,rows] of groups){
   const a=v13AlbumById(album),collapseKey='v15:'+key+':'+album;
   if(a||groups.size>1)box.append(v13AlbumHeading(a,rows,collapseKey));
   if(!collapsed.has(collapseKey))for(const t of rows)box.append(renderRow(t));
  }
 }
};
const v15OriginalAlbumCard=v14AlbumCard;
v14AlbumCard=function(a){const card=v15OriginalAlbumCard(a),items=tracks.filter(t=>t.albumId===a.id&&(v15Scope==='catalog'||v15Member(t)));const counts=card.querySelectorAll('.v13-album-info small');if(counts.length)counts[counts.length-1].textContent=[a.year,items.length+' canciones'].filter(Boolean).join(' · ');card.querySelector('.v13-album-actions')?.prepend(v15MembershipButton(items));return card};
v14RenderCatalog=function(){const box=$('list');box.replaceChildren();const albums=v15ScopeAlbums(),results=albums.filter(a=>!search||artistKey(a.name+' '+a.artist+' '+a.year).includes(search));const tools=v13Element('div','v14-catalog-tools');tools.append(v13Element('span','muted small',results.length+' álbumes'),v13Button('Crear álbum',()=>v13OpenAlbumModal(),'btn small primary'));tools.append(v13Button('Actualizar álbumes',()=>void v14RefreshAlbums()));box.append(tools);const grid=v13Element('div','v13-album-grid v14-catalog-grid');for(const a of results)grid.append(v14AlbumCard(a));if(!results.length)grid.append(v13Element('p','muted',v15Scope==='mine'?'Añade canciones de un álbum desde Explorar catálogo para verlo aquí.':'No hay álbumes para esta búsqueda.'));box.append(grid)};
v13RenderAlbums=function(){
 const panel=$('v13-albums-panel'),artist=v13ArtistName();panel.replaceChildren();panel.classList.toggle('hidden',activeCollection!=='library'||!artistFilter||!artist);if(panel.classList.contains('hidden'))return;
 const top=v13Element('div','v13-albums-top');top.append(v13Element('strong','','Álbumes de '+artist),v13Button('Todas las canciones',()=>v13OpenArtist(artist)),v13Button('Crear álbum',()=>v13OpenAlbumModal()));panel.append(top);
 const grid=v13Element('div','v13-album-grid');for(const a of v15ScopeAlbums().filter(a=>v13SameArtist(a.artist,artist)))grid.append(v14AlbumCard(a));panel.append(grid);
 const n=v15ScopeTracks().filter(t=>v13SameArtist(t.artist,artist)&&!t.albumId).length;panel.append(v13Button('Sin álbum · '+n,()=>v13OpenArtist(artist,'__none__')));
};
const v15OriginalNav=renderNav;
renderNav=function(){
 v15OriginalNav();const visible=v15ScopeTracks(),groups=new Map();for(const t of visible){const k=artistKey(t.artist);if(!groups.has(k))groups.set(k,{name:t.artist,count:0});groups.get(k).count++}
 if(v15Scope==='catalog')for(const a of v13Albums){const k=artistKey(a.artist);if(!groups.has(k))groups.set(k,{name:a.artist,count:0})}
 const nav=$('artist-nav');nav.replaceChildren();for(const [,a] of [...groups].sort((a,b)=>collator.compare(a[1].name,b[1].name))){const b=v13Button('',()=>v13OpenArtist(a.name),'navitem');b.append(icon('folder'),v13Element('span','playlist-name',a.name),v13Element('span','count',String(a.count)));nav.append(b)}
 const mine=$('nav-all');mine.classList.toggle('active',activeCollection==='library'&&v15Scope==='mine'&&!artistFilter&&sourceFilter==='all');
 $('v15-nav-catalog').classList.toggle('active',activeCollection==='library'&&v15Scope==='catalog'&&!artistFilter);
 $('nav-all-n').textContent=tracks.filter(t=>v15Member(t)).length;$('v15-catalog-count').textContent=tracks.length;
 $('nav-url-n').textContent=visible.filter(t=>t.type==='url').length;$('nav-local-n').textContent=visible.filter(t=>t.type==='local').length;
 $('v14-albums-count').textContent=v15ScopeAlbums().length;
 const mobile=$('mobile-collection');for(const option of [...mobile.options])if(option.value.startsWith('artist:'))option.remove();
 for(const [k,a] of groups)mobile.add(new Option('Artista: '+a.name,'artist:'+k));
 mobile.options[0].textContent='Mi biblioteca';mobile.add(new Option('Explorar catálogo','catalog'));if(activeCollection==='library'&&!artistFilter&&sourceFilter==='all')mobile.value=v15Scope==='catalog'?'catalog':'library';
};
const v15OriginalMobile=$('mobile-collection').onchange;
$('mobile-collection').onchange=e=>{if(e.target.value==='catalog')v15OpenScope('catalog');else if(e.target.value==='library')v15OpenScope('mine');else v15OriginalMobile(e)};
$('nav-all').childNodes.forEach(n=>{if(n.nodeType===Node.TEXT_NODE)n.textContent='Mi biblioteca '});$('nav-all').onclick=()=>v15OpenScope('mine');
const v15CatalogNav=v13Button('',()=>v15OpenScope('catalog'),'navitem');v15CatalogNav.id='v15-nav-catalog';const v15CatalogCount=v13Element('span','count');v15CatalogCount.id='v15-catalog-count';v15CatalogNav.append(icon('grid'),document.createTextNode('Explorar catálogo '),v15CatalogCount);$('nav-all').after(v15CatalogNav);
const v15Controls=v13Element('div','v15-scope-controls');
v15Controls.append(v13Button('Mi biblioteca',()=>v15OpenScope('mine'),'btn'),v13Button('Explorar catálogo',()=>v15OpenScope('catalog'),'btn'));
v15Controls.append(v13Button('Actualizar catálogo',async()=>{await v14RefreshAlbums();try{await v15LoadMembership();render()}catch{toast('No se pudo actualizar tu biblioteca personal.',true)}}));
const v15Status=v13Element('span','muted small');v15Status.id='v15-library-status';v15Controls.append(v15Status);$('library-toolbar').before(v15Controls);
const v15ArtistTools=v13Element('div','v15-artist-tools');v15ArtistTools.id='v15-artist-tools';
v15ArtistTools.append(v13Button('Cerrar artistas',()=>{artistFilter='';v13AlbumId='';v15ExpandDefault=false;v15Expanded.clear();view='artist';render()}),v13Button('Expandir artistas',()=>{v15ExpandDefault=true;v15Expanded.clear();view='artist';render()}));$('library-tools').after(v15ArtistTools);
const v15BulkAdd=v13Button('Añadir selección a mi biblioteca',()=>void v15ChangeMembership([...selected],'add'));v15BulkAdd.id='v15-bulk-add';$('bulk-remove').before(v15BulkAdd);
const v15GlobalRemove=v13Button('Eliminar del catálogo compartido',()=>v15DeleteFromCatalog([...selected]),'btn small danger');v15GlobalRemove.id='v15-global-remove';$('bulk-remove').after(v15GlobalRemove);
const v15OriginalRemoveTracks=removeTracks;
function v15DeleteFromCatalog(ids){v15OriginalRemoveTracks(ids)}
removeTracks=function(ids){return v15ChangeMembership(ids,'remove')};$('bulk-remove').onclick=()=>void removeTracks([...selected]);
const v15OriginalSelection=updateSelection;
updateSelection=function(){v15OriginalSelection();const eligible=ordered(),count=eligible.filter(t=>selected.has(t.id)).length,check=$('select-all');check.checked=eligible.length>0&&count===eligible.length;check.indeterminate=count>0&&count<eligible.length;$('select-all-label').textContent='Seleccionar todas ('+eligible.length+')'};
$('select-all').onchange=e=>{for(const t of ordered())e.target.checked?selected.add(t.id):selected.delete(t.id);render()};
// Las importaciones nuevas se incorporan a la biblioteca de quien las añade.
function v15WrapImport(fn){return async function(...args){const before=new Set(tracks.map(t=>t.id)),profile=v12Profile;const result=await fn(...args);const added=tracks.filter(t=>!before.has(t.id));if(profile===v12Profile&&profile&&added.length)await v15ChangeMembership(added.map(t=>t.id),'add',true);return result}}
addFiles=v15WrapImport(addFiles);addUrls=v15WrapImport(addUrls);importArchive=v15WrapImport(importArchive);
const v15OriginalManifest=manifest;
manifest=function(full=true){const out=v15OriginalManifest(full);out.v15={memberships:Object.fromEntries(['hesu','pey'].map(p=>[p,[...v15Membership[p]]]))};return out};
const v15OriginalRender=render;
render=function(){
 v15OriginalRender();const library=activeCollection==='library',albums=activeCollection==='albums',visible=v15ScopeTracks();
 v15Controls.classList.toggle('hidden',!library&&!albums);v15Controls.children[0].classList.toggle('active',v15Scope==='mine');v15Controls.children[1].classList.toggle('active',v15Scope==='catalog');
 v15Status.textContent=v15Busy?'Guardando…':v12Profile?'Biblioteca de '+v12Name(v12Profile):'Elige un perfil para ver tu biblioteca';
 $('v12-current-profile').disabled=v15Busy;
 $('v15-artist-tools').classList.toggle('hidden',!library||view!=='artist');
 document.querySelector('.table-header').classList.toggle('hidden',albums||(library&&view==='artist'&&!artistFilter));
 $('bulk-remove').textContent='Quitar de mi biblioteca';$('bulk-remove').disabled=v15Busy||!selected.size;$('v15-bulk-add').disabled=v15Busy||!selected.size;
 $('v15-global-remove').classList.toggle('hidden',!library||v15Scope!=='catalog');
 if(library&&!artistFilter){$('page-title').textContent=v15Scope==='mine'?'Mi biblioteca':'Explorar catálogo';$('breadcrumb').textContent='Space Jam / '+$('page-title').textContent;$('page-description').textContent=v15Scope==='mine'?'Tu selección personal de canciones, álbumes y artistas.':'Toda la música compartida. Añade a tu biblioteca lo que quieras escuchar.';$('compact-summary').textContent=visible.length+' canciones · '+new Set(visible.map(t=>artistKey(t.artist))).size+' artistas'}
 if(albums){$('page-description').textContent=v15Scope==='mine'?'Álbumes con canciones guardadas en tu biblioteca.':'Álbumes del catálogo compartido.';$('compact-summary').textContent=v15ScopeAlbums().length+' álbumes'}
 if(v15PersonalView()&&!ordered().length){$('next').disabled=true;$('prev').disabled=true;if(!currentId)$('play').disabled=true}
};
// Un diálogo accesible y específico: un fallo de Archive no implica que no haya internet.
const v15Dialog=document.createElement('dialog');v15Dialog.id='v15-connection-dialog';v15Dialog.setAttribute('aria-labelledby','v15-connection-title');v15Dialog.setAttribute('aria-describedby','v15-connection-text');
const v15DialogTitle=v13Element('h2');v15DialogTitle.id='v15-connection-title';const v15DialogText=v13Element('p','muted');v15DialogText.id='v15-connection-text';
const v15DialogActions=v13Element('div','actions');const v15Close=v13Button('Cerrar',()=>v15Dialog.close(),'btn');
const v15Retry=v13Button('Reintentar',()=>{const action=v15ArchiveRetry;v15Dialog.close();if(action)void action()},'btn primary');v15DialogActions.append(v15Close,v15Retry);v15Dialog.append(v15DialogTitle,v15DialogText,v15DialogActions);document.body.append(v15Dialog);
function v15ShowConnection(problem,retry=null){v15ArchiveRetry=retry;v15DialogTitle.textContent=problem.title;v15DialogText.textContent=problem.message;v15Retry.hidden=!retry;if(!v15Dialog.open){v15PreviousFocus=document.activeElement;v15Dialog.showModal()}v15Close.focus()}
v15Dialog.addEventListener('close',()=>{if(v15PreviousFocus?.isConnected)v15PreviousFocus.focus()});
function v15ArchiveProblem(error){
 if(navigator.onLine===false)return {title:'No hay conexión a internet',message:'Archive.org no está disponible mientras tu equipo esté sin conexión. Revisa tu conexión y vuelve a intentarlo. Tu biblioteca se conserva.'};
 if(error?.code==='timeout')return {title:'Archive.org tardó demasiado',message:'La consulta no terminó a tiempo. Espera un momento y vuelve a intentarlo. Tu biblioteca se conserva.'};
 if([401,403].includes(error?.status))return {title:'Archive.org rechazó la solicitud',message:'El servidor no permitió consultar este contenido. Puede requerir permisos o tener una restricción. Tu biblioteca se conserva.'};
 if(error?.status===429)return {title:'Archive.org recibió demasiadas consultas',message:'Espera un momento antes de volver a buscar. Tu biblioteca se conserva.'};
 if(error?.status>=500)return {title:'Archive.org no está respondiendo correctamente',message:'El servicio devolvió un error. Prueba más tarde. Tu biblioteca se conserva.'};
 if(error?.code==='format')return {title:'Respuesta de Archive.org no válida',message:'No se pudo leer la respuesta de la consulta. Vuelve a intentarlo más tarde.'};
 return {title:'No se pudo conectar con Archive.org',message:'No fue posible completar la conexión. Puede deberse al servicio, a la red o a los permisos del navegador. Reintenta cuando esté disponible. Tu biblioteca se conserva.'};
}
archiveFetchJSON=async function(url,timeoutMs=16000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  if(navigator.onLine===false){const e=Error('Sin conexión a internet');e.code='offline';throw e}
  const response=await fetch(url,{signal:controller.signal,credentials:'omit'});
  if(!response.ok){const e=Error('Archive.org respondió '+response.status);e.status=response.status;throw e}
  try{return await response.json()}catch(error){if(error.name==='AbortError')throw error;const e=Error('Respuesta no válida');e.code='format';throw e}
 }catch(error){const e=Error(error.message||'No se pudo completar la conexión');e.code=error.name==='AbortError'?'timeout':error.code;e.status=error.status;v15ArchiveErrors.push(e);throw e}
 finally{clearTimeout(timer)}
};
function v15WrapArchiveOperation(fn,kind){return async function(...args){
 if(archiveBusy)return;v15ArchiveErrors=[];const result=await fn(...args);
 if(v15ArchiveErrors.length&&($('archive-message').classList.contains('error')||!archiveCandidates.length)){
  const problem=v15ArchiveProblem(v15ArchiveErrors[0]);archiveMessage(problem.message,true);v15ShowConnection(problem,()=>kind==='search'?searchArchive(false):checkArchive());
 }
 return result;
}}
searchArchive=v15WrapArchiveOperation(searchArchive,'search');checkArchive=v15WrapArchiveOperation(checkArchive,'link');
$('archive-search').onclick=()=>void searchArchive(false);$('archive-check').onclick=()=>void checkArchive();
audio.addEventListener('error',()=>{
 let host='';try{host=new URL(audio.currentSrc||audio.src).hostname}catch{}
 if(!/(^|\.)archive\.org$/i.test(host)||!currentId)return;
 const problem=navigator.onLine===false?v15ArchiveProblem({code:'offline'}):audio.error?.code===2?v15ArchiveProblem({}):{title:'No se pudo reproducir el archivo de Archive.org',message:'El enlace puede no estar disponible o el formato no ser compatible. Revisa el archivo de origen. Esto no borra la canción de tu biblioteca.'};
 const key=currentId;v15ShowConnection(problem,()=>{stopAudio();return selectTrack(key,true)});
});
window.addEventListener('offline',()=>{if($('archive-panel')&&!$('archive-panel').classList.contains('hidden')&&$('drawer').classList.contains('open'))v15ShowConnection(v15ArchiveProblem({code:'offline'}),()=>searchArchive(false))});
// Los elementos V15 se regeneran al abrir una copia HTML; evitar IDs duplicados.
const v15OriginalPortable=v9PortableHTML;
v9PortableHTML=function(){const out=v15OriginalPortable(),doc=new DOMParser().parseFromString(out.html,'text/html');for(const node of doc.querySelectorAll('#v15-nav-catalog,.v15-scope-controls,#v15-artist-tools,#v15-bulk-add,#v15-global-remove,#v15-connection-dialog,#space-jam-v15-styles'))node.remove();return {...out,html:'<!DOCTYPE html>\n'+doc.documentElement.outerHTML}};
const v15Style=document.createElement('style');v15Style.id='space-jam-v15-styles';v15Style.textContent=`
.main{align-self:start;margin:0 auto}.page-top{display:block}.page-actions{display:flex;flex-wrap:wrap;justify-content:flex-start;margin-top:16px}.page-top .mobile-collection{margin-top:14px}.drawer:not(.open){visibility:hidden;pointer-events:none}
.v15-scope-controls,.v15-artist-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 15px;border-bottom:1px solid var(--line)}.v15-scope-controls>span{margin-left:auto}.v15-artist-heading{min-height:58px;padding-top:12px;padding-bottom:12px;gap:9px}.v15-artist-name{border:0;background:none;color:var(--ink);font-weight:650;text-align:left;flex:1 1 140px;min-width:100px;overflow-wrap:anywhere;cursor:pointer}.v15-artist-heading>.group-count{flex:none}.v15-artist-heading>.btn{margin-left:auto;flex:none}.row-actions>.btn{max-width:36px;min-width:30px;overflow:hidden;white-space:nowrap;padding:5px;font-size:0}.row-actions>.btn:before{content:'+';font-size:17px}.row-actions>.btn.active:before{content:'✓';font-size:13px}.row-actions>.btn.active{color:var(--good)}
#v15-connection-dialog{width:min(440px,calc(100vw - 28px));border:1px solid var(--line);border-radius:14px;padding:25px;background:var(--surface);color:var(--ink);box-shadow:0 25px 90px #172a3d50}#v15-connection-dialog::backdrop{background:rgba(16,30,45,.5)}#v15-connection-dialog h2{font-size:20px}#v15-connection-dialog p{font-size:13px;line-height:1.6}#v15-connection-dialog .actions{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}@media(max-width:630px){.v15-artist-heading{flex-wrap:wrap}.v15-artist-heading>.btn{margin-left:32px;flex-basis:auto}.v15-scope-controls>span{width:100%;margin:0}}
`;document.head.append(v15Style);
const v15OriginalInit=init;
init=async function(){await v15OriginalInit();if(v12Profile){v15Membership[v12Profile]=v15ReadCache(v12Profile);try{await v15LoadMembership()}catch{toast('No se pudo consultar tu biblioteca personal. Revisa la conexión con la nube.',true)}}v15OpenScope('mine');render()};

void init();
