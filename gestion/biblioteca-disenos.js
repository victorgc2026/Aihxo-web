/* AIHXO · Biblioteca privada de plantillas */
(function(){
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const Z=['pecho','espalda','manga','cuello','hombro','lateral','mockup','otro'];
let selected=null;
const ALLOWED=/\.(png|jpe?g|webp|pdf|svg)$/i;
function inferZone(name,defaultZone){const n=name.toLowerCase();return Z.find(z=>z!=='otro' && (n.includes(z)||({pecho:['front','delantera'],espalda:['back','trasera'],manga:['sleeve'],cuello:['neck'],hombro:['shoulder'],lateral:['side']}[z]||[]).some(t=>n.includes(t))))||defaultZone;}
async function zipReader(){if(window.JSZip)return window.JSZip;await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';script.onload=resolve;script.onerror=()=>reject(Error('No se pudo cargar el lector ZIP'));document.head.appendChild(script)});return window.JSZip;}
async function unpackZip(file){if(file.size>150*1024*1024)throw Error('ZIP demasiado grande (máx. 150 MB)');const JSZip=await zipReader();const zip=await JSZip.loadAsync(file);const items=[];let total=0;for(const entry of Object.values(zip.files)){if(entry.dir||entry.name.startsWith('__MACOSX/')||/\/\./.test(entry.name))continue;if(!ALLOWED.test(entry.name))continue;const blob=await entry.async('blob');total+=blob.size;if(blob.size>52428800||total>250*1024*1024||items.length>=300)throw Error('El ZIP supera los límites (50 MB por archivo, 250 MB total, 300 archivos)');items.push({file:new File([blob],entry.name.split('/').pop(),{type:blob.type||'application/octet-stream'}),relativePath:entry.name});}return items;}

async function check(x){if(x.error)throw x.error;return x.data;}
window.bibliotecaDisenosView=async function(c){
 c.innerHTML='<div class="page"><div class="card">Cargando biblioteca…</div></div>';
 try{
 const libs=await check(await supabaseClient.from('design_library').select('*').order('created_at',{ascending:false}));
 window._aihxoLibrary=libs;
 c.innerHTML='<div class="page"><div class="section"><div><h2>📁 Biblioteca de diseños</h2><div class="muted">Plantillas completas con medidas DTF y archivos agrupados</div></div></div><div class="card"><h3>Crear expediente</h3><form id="libNew"><div class="formgrid"><div class="field"><label>Nombre del diseño</label><input name="title" required placeholder="Ej. Gimnasia - Vega"></div><div class="field"><label>Cliente</label><input name="customer_name" placeholder="Nombre cliente"></div></div><div class="formgrid"><div class="field"><label>Prenda</label><input name="garment_model" id="libGarment" autocomplete="off" placeholder="Escribe parte del nombre: Mel, Est…" aria-controls="libGarmentMatches"><div id="libGarmentMatches" style="display:none;max-height:210px;overflow-y:auto;border:1px solid #d7dfeb;border-radius:9px;margin-top:5px;background:#fff"></div></div><div class="field"><label>Talla</label><select name="garment_size" id="libSize" disabled><option value="">Selecciona primero una prenda base</option></select></div></div><div class="field"><label>Color de prenda</label><select name="garment_color" id="libColor" disabled><option value="">Selecciona primero una prenda base</option></select><input id="libCustomColor" placeholder="Escribe el color (ej. arena, rosa pastel)" maxlength="80" style="display:none;margin-top:8px" autocomplete="off"></div><div class="field"><label>Pedido original</label><select name="order_id"><option value="">Sin vincular</option>'+((typeof orders!=='undefined'?orders:[]).map(o=>'<option value="'+E(o.id)+'">'+E((o.order_number||'')+' · '+(o.customer_name||''))+'</option>').join(''))+'</select></div><button class="primary" type="submit">Crear expediente</button></form></div><div class="card" style="margin-top:14px"><input id="libSearch" class="search" placeholder="Filtrar por cliente, diseño o prenda…"><div id="libList" style="display:grid;gap:10px;margin-top:12px"></div></div></div>';

 const quick=document.createElement('div');quick.className='card';quick.style.marginBottom='14px';
 quick.innerHTML='<h3>📷 Archivo rápido de diseños</h3><div class="muted">Guarda fotos de tus creaciones sin pedido ni prenda obligatoria.</div><form id="quickDesign"><div class="field"><label>Nombre del diseño *</label><input name="title" required maxlength="160" placeholder="Ej. Bola de Navidad Timeo"></div><div class="formgrid"><div class="field"><label>Persona o cliente (opcional)</label><input name="customer_name" maxlength="160"></div><div class="field"><label>Producto / descripción (opcional)</label><input name="garment_model" maxlength="240" placeholder="Bola, copos blancos, estrellas…"></div></div><div class="field"><label>Fotografías o diseños *</label><input name="photos" type="file" accept="image/png,image/jpeg,image/webp,.svg,.pdf" multiple required></div><button class="primary" type="submit">Guardar ficha y fotos</button><div class="muted" role="status" id="quickStatus"></div></form>';
 c.querySelector('.section').insertAdjacentElement('afterend',quick);
 quick.querySelector('form').onsubmit=async e=>{
 e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button'),status=quick.querySelector('#quickStatus'),f=new FormData(form),files=[...form.elements.photos.files];let id=null,done=0;
 if(!String(f.get('title')).trim()||!files.length){status.textContent='Introduce un nombre y selecciona archivos.';return;}
 if(files.some(file=>!ALLOWED.test(file.name)||file.size>52428800)){status.textContent='Usa PNG, JPG, WEBP, SVG o PDF de hasta 50 MB.';return;}
 btn.disabled=true;try{
 const {data:{user},error}=await supabaseClient.auth.getUser();if(error||!user)throw Error('Inicia sesión');
 const row=await check(await supabaseClient.from('design_library').insert({owner_id:user.id,title:String(f.get('title')).trim(),customer_name:String(f.get('customer_name')).trim(),garment_model:String(f.get('garment_model')).trim(),garment_size:'',garment_color:''}).select('id').single());id=row.id;
 for(const file of files){status.textContent='Guardando '+(done+1)+' de '+files.length+'…';const path=user.id+'/'+id+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
 await check(await supabaseClient.storage.from('design-library').upload(path,file,{contentType:file.type||'application/octet-stream'}));
 try{await check(await supabaseClient.from('design_library_files').insert({library_id:id,owner_id:user.id,storage_path:path,file_name:file.name.slice(0,240),zone:'otro'}));}catch(err){await supabaseClient.storage.from('design-library').remove([path]);throw err;}done++;}
 toast('Ficha y '+done+' archivo(s) guardados');await window.bibliotecaDisenosView(c);
 }catch(err){console.error(err);status.textContent='Error: '+err.message+(id?' · Ficha creada con '+done+' archivo(s). Abre la biblioteca de nuevo para completar la ficha.':'');if(id)btn.disabled=true;}finally{if(!id)btn.disabled=false;}
 };
 const garmentInput=c.querySelector('#libGarment'), garmentMatches=c.querySelector('#libGarmentMatches');
 let baseGarments=[],selectedGarment=null;
 const sizeSelect=c.querySelector('#libSize'),colorSelect=c.querySelector('#libColor'),customColor=c.querySelector('#libCustomColor');
 function colorMode(){const custom=colorSelect.value==='__other__';customColor.style.display=custom?'block':'none';customColor.required=custom;if(custom)customColor.focus();else customColor.value='';}
 colorSelect.addEventListener('change',colorMode);
 const choices=v=>Array.isArray(v)?v:(typeof v==='string'?v.split(',').map(x=>x.trim()).filter(Boolean):[]);
 function setOptions(select,values,label){select.replaceChildren();const hint=document.createElement('option');hint.value='';hint.textContent=values.length?'Seleccionar '+label:'Sin '+label+' registradas';select.appendChild(hint);for(const value of [...new Set(values.map(String).map(x=>x.trim()).filter(Boolean))]){const o=document.createElement('option');o.value=value;o.textContent=value;select.appendChild(o)}select.disabled=!values.length;}
 function chooseGarment(p){selectedGarment=p;garmentInput.value=[p.manufacturer,p.model].filter(Boolean).join(' · ');setOptions(sizeSelect,choices(p.sizes),'talla');setOptions(colorSelect,choices(p.colors),'colores');const other=document.createElement('option');other.value='__other__';other.textContent='＋ Otro color (escribir manualmente)';colorSelect.appendChild(other);colorSelect.disabled=false;colorMode();}
 function resetGarment(){selectedGarment=null;sizeSelect.disabled=true;colorSelect.disabled=true;setOptions(sizeSelect,[],'tallas');setOptions(colorSelect,[],'colores');customColor.style.display='none';customColor.required=false;customColor.value='';}

 const norm=t=>String(t||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
 function suggestGarments(){const q=norm(garmentInput.value.trim());garmentMatches.replaceChildren();if(!q||!baseGarments.length){garmentMatches.style.display='none';return;}
 const matched=baseGarments.filter(p=>norm([p.manufacturer,p.model,p.garment_type,p.audience].join(' ')).includes(q)).slice(0,15);
 if(!matched.length){garmentMatches.style.display='none';return;}
 matched.forEach(p=>{const b=document.createElement('button');b.type='button';b.style.cssText='display:block;width:100%;text-align:left;padding:10px 12px;background:#fff;border:0;border-bottom:1px solid #edf1f5;color:#17263e;font-size:15px';const name=[p.manufacturer,p.model].filter(Boolean).join(' · ');const sub=[p.garment_type,p.audience].filter(Boolean).join(' · ');b.textContent=name+(sub?' — '+sub:'');b.addEventListener('click',()=>{chooseGarment(p);garmentMatches.style.display='none';garmentInput.focus()});garmentMatches.appendChild(b)});garmentMatches.style.display='block';}
 try{const {data,error}=await supabaseClient.from('garments').select('id,manufacturer,model,garment_type,audience,active,sizes,colors').order('manufacturer').order('model');if(error)throw error;baseGarments=(data||[]).filter(p=>p.active!==false);suggestGarments();}catch(err){console.error('Error cargando prendas base:',err);garmentInput.placeholder='No se pudo cargar el catálogo de prendas base';}
 garmentInput.addEventListener('input',()=>{resetGarment();suggestGarments()});garmentInput.addEventListener('focus',suggestGarments);garmentInput.addEventListener('keydown',e=>{if(e.key==='Escape')garmentMatches.style.display='none'});
 garmentInput.addEventListener('blur',()=>setTimeout(()=>{garmentMatches.style.display='none'},180));
 c.querySelector('#libNew').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const row=Object.fromEntries(f.entries());if(row.garment_color==='__other__')row.garment_color=customColor.value.trim();if(!selectedGarment){toast('Selecciona una prenda del catálogo');return;}if(sizeSelect.options.length>1&&!row.garment_size){toast('Selecciona una talla');return;}if(!row.garment_color){toast('Selecciona un color');return;}if(!row.order_id)delete row.order_id;try{const {data:{user}}=await supabaseClient.auth.getUser();await check(await supabaseClient.from('design_library').insert({...row,owner_id:user.id}));toast('Expediente creado');bibliotecaDisenosView(c)}catch(err){console.error(err);toast('Error creando expediente')}};
 const paint=()=>{const q=(c.querySelector('#libSearch').value||'').toLowerCase();c.querySelector('#libList').innerHTML=libs.filter(x=>[x.title,x.customer_name,x.garment_model].join(' ').toLowerCase().includes(q)).map(x=>'<button class="secondary" style="padding:14px;text-align:left" data-lib="'+E(x.id)+'"><b>'+E(x.title)+'</b><div class="muted">'+E(x.customer_name||'Sin cliente')+' · '+E(x.garment_model||'')+' '+E(x.garment_size||'')+'</div></button>').join('')||'<div class="muted">No hay diseños coincidentes.</div>';c.querySelectorAll('[data-lib]').forEach(b=>b.onclick=()=>window.abrirBibliotecaDiseno(b.dataset.lib))};c.querySelector('#libSearch').oninput=paint;paint();
 }catch(err){console.error(err);c.innerHTML='<div class="page"><div class="card">No se pudo abrir la biblioteca. Comprueba la conexión y vuelve a intentarlo.</div></div>';}
};
window.abrirBibliotecaDiseno=async function(id){
selected=id;const row=(window._aihxoLibrary||[]).find(x=>x.id===id);if(!row)return;
const body=document.querySelector('#drawerBody'),drawer=document.querySelector('#drawer');drawer.classList.remove('hidden');
body.innerHTML='<h2>📁 '+E(row.title)+'</h2><div class="muted">'+E(row.customer_name||'')+' · '+E(row.garment_model||'')+' '+E(row.garment_size||'')+'</div><div class="card"><h3>Añadir archivos desde iPhone</h3><form id="libUpload"><div class="field"><label>Seleccionar uno o varios archivos</label><input type="file" id="libFiles" multiple accept=".png,.jpg,.jpeg,.webp,.pdf,.svg,image/*,application/pdf"></div><div class="field"><label>O importar una carpeta completa</label><input type="file" id="libFolder" webkitdirectory directory multiple><div class="muted" style="font-size:12px">Si tu iPhone no permite seleccionar carpetas, comprímela en Archivos y usa la siguiente opción.</div></div><div class="field"><label>O seleccionar un ZIP desde Archivos / iCloud Drive</label><input type="file" id="libZip" accept=".zip,application/zip"></div><label style="display:flex;align-items:center;gap:8px;margin:10px 0"><input type="checkbox" id="libAutoZone" checked> Detectar zona por nombre del archivo (pecho, espalda, manga…)</label><div class="field"><label>Zona de impresión</label><select name="zone">'+Z.map(z=>'<option>'+z+'</option>').join('')+'</select></div><div class="formgrid"><div class="field"><label>Ancho DTF (cm)</label><input name="width_cm" type="number" min="0.1" step="0.1"></div><div class="field"><label>Alto DTF (cm)</label><input name="height_cm" type="number" min="0.1" step="0.1"></div></div><div class="muted" style="font-size:12px">Las medidas son las de impresión. Si subes archivos de zonas distintas, hazlo por grupos. Máximo 50 MB por archivo.</div><button type="submit" class="primary" style="margin-top:12px">Importar archivos</button></form><div id="libUploadStatus" class="muted"></div></div><div class="card"><h3>Archivos guardados</h3><div id="libItems">Cargando…</div></div>';
body.querySelector('#libUpload').onsubmit=async e=>{
e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');btn.disabled=true;
const f=new FormData(e.currentTarget),status=body.querySelector('#libUploadStatus');
const standard=[...body.querySelector('#libFiles').files].map(file=>({file,relativePath:file.name}));
const folder=[...body.querySelector('#libFolder').files].map(file=>({file,relativePath:file.webkitRelativePath||file.name}));
const zipFile=body.querySelector('#libZip').files[0];
let files=[...standard,...folder];
let done=0;try{if(zipFile){status.textContent='Preparando ZIP…';files.push(...await unpackZip(zipFile));}
if(!files.length)throw Error('Selecciona archivos, una carpeta o un ZIP');
if(files.length>300)throw Error('Máximo 300 archivos por importación');
const {data:{user},error:authError}=await supabaseClient.auth.getUser();if(authError||!user)throw Error('Inicia sesión para importar');for(const item of files){const file=item.file;
if(file.size>52428800)throw Error(file.name+' supera 50 MB');
if(!ALLOWED.test(file.name))throw Error('Formato no admitido: '+file.name);
status.textContent='Importando '+(done+1)+' de '+files.length+'…';
const path=user.id+'/'+id+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
await check(await supabaseClient.storage.from('design-library').upload(path,file,{contentType:file.type||'application/octet-stream'}));
try{await check(await supabaseClient.from('design_library_files').insert({library_id:id,owner_id:user.id,storage_path:path,file_name:item.relativePath.slice(0,240),zone:(body.querySelector('#libAutoZone').checked?inferZone(item.relativePath,f.get('zone')):f.get('zone')),width_cm:f.get('width_cm')||null,height_cm:f.get('height_cm')||null}));}catch(err){await supabaseClient.storage.from('design-library').remove([path]);throw err;}
done++;
}toast(done+' archivos importados');await loadFiles(id);e.currentTarget.reset();
}catch(err){console.error(err);status.textContent='Error: '+err.message;}finally{btn.disabled=false;if(done)status.textContent=done+' archivo(s) importado(s).';}
};
await loadFiles(id);
};
async function loadFiles(id){
const el=document.querySelector('#libItems');if(!el||selected!==id)return;
try{const files=await check(await supabaseClient.from('design_library_files').select('*').eq('library_id',id).order('created_at',{ascending:false}));
el.innerHTML=files.map(x=>'<div style="padding:10px 0;border-bottom:1px solid rgba(128,128,128,.2)"><b>'+E(x.file_name)+'</b><div class="muted">'+E(x.zone)+' · '+(x.width_cm&&x.height_cm?x.width_cm+' × '+x.height_cm+' cm':'Medidas pendientes')+'</div><button class="secondary small" data-path="'+E(x.storage_path)+'">Abrir archivo</button></div>').join('')||'<div class="muted">Todavía no hay archivos. Impórtalos desde Archivos del iPhone.</div>';
for(const x of files.filter(x=>/\.(png|jpe?g|webp)$/i.test(x.file_name))){const b=[...el.querySelectorAll('[data-path]')].find(b=>b.dataset.path===x.storage_path);if(!b)continue;const r=await supabaseClient.storage.from('design-library').createSignedUrl(x.storage_path,600);if(!r.error&&b.isConnected){const img=document.createElement('img');img.src=r.data.signedUrl;img.alt=x.file_name;img.loading='lazy';img.style.cssText='display:block;max-width:100%;max-height:240px;object-fit:contain;border-radius:8px;margin:8px 0';b.before(img);}}
el.querySelectorAll('[data-path]').forEach(b=>b.onclick=async()=>{const r=await supabaseClient.storage.from('design-library').createSignedUrl(b.dataset.path,120);if(r.error){toast('No se pudo abrir el archivo');return;}window.open(r.data.signedUrl,'_blank','noopener');});
}catch(err){console.error(err);el.textContent='Error consultando archivos';}
}
const old=window.setView;window.setView=function(v){if(v==='design-library'){document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===v));const t=document.querySelector('#title');if(t)t.textContent='Biblioteca de diseños';window.bibliotecaDisenosView(document.querySelector('#view'));if(typeof closeMobileMenu==='function')closeMobileMenu();return;}return old(v)};
function nav(){const o=document.querySelector('#nav button[data-view="custom-designs"]')||document.querySelector('#nav button[data-view="orders"]');if(!o||document.querySelector('#nav button[data-view="design-library"]'))return;const b=document.createElement('button');b.dataset.view='design-library';b.innerHTML='📁 <span>Biblioteca de diseños</span>';b.onclick=()=>setView('design-library');o.insertAdjacentElement('afterend',b);}
setTimeout(nav,0);
})();