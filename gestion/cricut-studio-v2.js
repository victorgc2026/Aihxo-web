/* AIHXO Cricut Studio. Requires the workshop materials and pieces SQL proposals. */
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opt=(v,l)=>'<option value="'+esc(v)+'">'+esc(l)+'</option>';
const field=(n,l,t='text',extra='')=>'<label style="display:grid;gap:4px">'+l+'<input style="background:white;color:#111;padding:8px" name="'+n+'" type="'+t+'" '+extra+'></label>';
const select=(n,l,o)=>'<label style="display:grid;gap:4px">'+l+'<select name="'+n+'">'+o+'</select></label>';
const choices=a=>a.map(v=>opt(v,v)).join('');
const fmt=n=>Number(n).toLocaleString('es-ES',{maximumFractionDigits:4});
async function open(){
 if(document.getElementById('aihxo-cricut-studio'))return;
 const root=document.createElement('section');root.id='aihxo-cricut-studio';root.style.cssText='position:fixed;inset:0;z-index:2147482000;background:#07152f;color:white;overflow:auto;padding:20px;font:15px system-ui';
 root.innerHTML='<div style="max-width:1000px;margin:auto"><button id="cs-close">Cerrar</button><h1>Cricut Studio</h1><nav style="display:flex;flex-wrap:wrap;gap:8px"><button data-tab="projects">Proyectos</button><button data-tab="pieces">Rollos y retales</button><button data-tab="history">Historial de cortes</button></nav><p id="cs-status" role="status"></p><div id="cs-body"></div></div>';document.body.appendChild(root);
 root.querySelector('#cs-close').onclick=()=>root.remove();
 const db=window.supabaseClient,status=root.querySelector('#cs-status'),body=root.querySelector('#cs-body');let tab='projects',materials=[],pieces=[],projects=[],cuts=[],ready=false;
 root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;if(ready)render();});
 async function load(){
 ready=false;status.textContent='Cargando…';body.innerHTML='';
 try{if(!db)throw Error('Conexión no disponible');
 const r=await Promise.all([db.from('workshop_material_balances').select('id,name,sku,color,quantity,unit,unit_cost').eq('unit','cm2'),db.from('workshop_material_pieces').select('*').order('created_at',{ascending:false}),db.from('workshop_cricut_projects').select('*').order('created_at',{ascending:false}),db.from('workshop_cricut_cuts').select('*').order('created_at',{ascending:false})]);
 const bad=r.find(x=>x.error);if(bad)throw bad.error;[materials,pieces,projects,cuts]=r.map(x=>x.data||[]);ready=true;render();status.textContent='Datos cargados.';return true;
 }catch(e){status.textContent='No se pudo cargar Cricut Studio: '+e.message;return false;}
 }
 const material=id=>materials.find(m=>m.id===id);
 const project=id=>projects.find(p=>p.id===id);
 const label=m=>m?[m.name,m.color,m.sku].filter(Boolean).join(' · '):'Material no disponible';
 const box=(s)=>'<article style="border:1px solid #64748b;border-radius:10px;padding:12px;margin:12px 0">'+s+'</article>';
 function bind(form,action){form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button[type=submit]');button.disabled=true;try{const result=await action(Object.fromEntries(new FormData(form)));if(result.error)throw result.error;const ok=await load();if(ok)status.textContent='Registro guardado.';}catch(err){status.textContent='Error: '+err.message;button.disabled=false;}};}
 function render(){
 if(tab==='projects'){
 body.innerHTML='<details><summary>Nuevo proyecto</summary><form id="cs-project" style="display:grid;gap:10px">'+field('name','Nombre','text','required')+field('order_reference','Referencia de pedido')+field('design_url','Enlace al diseño','url')+select('technique','Técnica',choices(['Vinilo adhesivo','Vinilo textil','Vinilo imprimible','Cartulina','Otra']))+field('tool','Herramienta de corte')+select('mirror','Espejo',opt('false','No')+opt('true','Sí'))+select('status','Estado',choices(['Pendiente','En curso','Terminado','Cancelado']))+field('notes','Observaciones')+'<button type="submit">Guardar proyecto</button></form></details>'+projects.map(p=>box('<h3>'+esc(p.name)+'</h3><p>'+esc(p.technique)+' · '+esc(p.order_reference)+' · '+esc(p.tool)+'</p><p>'+esc(p.notes)+'</p><p>Espejo: '+(p.mirror?'Sí':'No')+' · Cortes: '+cuts.filter(c=>c.project_id===p.id).length+'</p><form data-project="'+esc(p.id)+'">'+select('status','Estado', ['Pendiente','En curso','Terminado','Cancelado'].map(s=>'<option '+(s===p.status?'selected ':'')+'value="'+s+'">'+s+'</option>').join(''))+'<button type="submit">Actualizar estado</button></form>')).join('');
 bind(body.querySelector('#cs-project'),p=>db.from('workshop_cricut_projects').insert({...p,design_url:p.design_url||null,mirror:p.mirror==='true'}).select('id').single());
 body.querySelectorAll('[data-project]').forEach(f=>bind(f,p=>db.from('workshop_cricut_projects').update({status:p.status}).eq('id',f.dataset.project).select('id').single()));
 }else if(tab==='pieces'){
 const active=pieces.filter(p=>p.active);
 body.innerHTML='<p>Las piezas se asignan a superficie ya existente en el almacén. No se crea stock nuevo.</p><details><summary>Asignar rollo, hoja o retal</summary><form id="cs-piece" style="display:grid;gap:10px">'+select('material','Material',opt('','Seleccionar')+materials.map(m=>opt(m.id,label(m)+' · '+fmt(Number(m.quantity)-active.filter(p=>p.material_id===m.id).reduce((s,p)=>s+Number(p.width_cm)*Number(p.length_cm),0))+' cm² sin asignar')).join(''))+select('kind','Tipo',choices(['Rollo','Retal','Hoja']))+field('width','Ancho (cm)','number','min="0.01" step="any" required')+field('length','Largo (cm)','number','min="0.01" step="any" required')+'<button type="submit">Registrar pieza</button></form></details><p><label>Buscar material <input id="cs-search"></label></p><div id="cs-pieces-list"></div>';
 bind(body.querySelector('#cs-piece'),p=>{if(!p.material)throw Error('Selecciona material');return db.rpc('workshop_register_piece',{p_material:p.material,p_kind:p.kind,p_width:Number(p.width),p_length:Number(p.length)});});
 function list(){
 const q=body.querySelector('#cs-search').value.toLowerCase();
 body.querySelector('#cs-pieces-list').innerHTML=active.filter(p=>label(material(p.material_id)).toLowerCase().includes(q)).map(p=>box('<h3>'+esc(label(material(p.material_id)))+'</h3><p>'+esc(p.kind)+' · '+fmt(p.width_cm)+' × '+fmt(p.length_cm)+' cm · '+fmt(Number(p.width_cm)*Number(p.length_cm))+' cm²</p><details><summary>Registrar corte</summary><form data-cut="'+esc(p.id)+'" style="display:grid;gap:8px">'+select('project','Proyecto',opt('','Sin proyecto')+projects.filter(x=>['Pendiente','En curso'].includes(x.status)).map(x=>opt(x.id,x.name)).join(''))+field('width','Ancho del corte (cm)','number','min="0.01" step="any" required max="'+Number(p.width_cm)+'"')+field('length','Largo del corte (cm)','number','min="0.01" step="any" required max="'+Number(p.length_cm)+'"')+'<p data-preview></p><button type="submit">Confirmar corte y generar retales</button></form></details>')).join('')||'No hay piezas disponibles.';
 body.querySelectorAll('[data-cut]').forEach(f=>{
 const piece=active.find(p=>p.id===f.dataset.cut);
 f.oninput=()=>{const p=new FormData(f),w=Number(p.get('width')),l=Number(p.get('length'));f.querySelector('[data-preview]').textContent=w>0&&l>0&&w<=Number(piece.width_cm)&&l<=Number(piece.length_cm)?'Consumo: '+fmt(w*l)+' cm². Restante: '+fmt(piece.width_cm)+' × '+fmt(Number(piece.length_cm)-l)+' cm. Retal lateral: '+fmt(Number(piece.width_cm)-w)+' × '+fmt(l)+' cm.':'Introduce medidas válidas.';};
 bind(f,p=>{if(!confirm('¿Confirmar el corte real y descontar el material?'))throw Error('Operación cancelada');return db.rpc('workshop_record_cut',{p_piece:f.dataset.cut,p_project:p.project||null,p_width:Number(p.width),p_length:Number(p.length)});});
 });
 }
 body.querySelector('#cs-search').oninput=list;list();
 }else{
 body.innerHTML=cuts.map(c=>{const p=pieces.find(p=>p.id===c.piece_id);return box('<strong>'+esc(project(c.project_id)?.name||'Sin proyecto')+'</strong><p>'+esc(label(material(p?.material_id)))+' · '+fmt(c.width_cm)+' × '+fmt(c.length_cm)+' cm · '+fmt(c.consumed_cm2)+' cm²</p><small>'+esc(new Date(c.created_at).toLocaleString('es-ES'))+'</small>');}).join('')||'Todavía no hay cortes registrados.';
 }
 }
 await load();
}
function inject(){const nav=document.getElementById('nav');if(!nav||document.getElementById('aihxo-cricut-studio-nav'))return;const b=document.createElement('button');b.id='aihxo-cricut-studio-nav';b.type='button';b.textContent='Cricut Studio';b.onclick=open;nav.appendChild(b);}
new MutationObserver(inject).observe(document.documentElement,{childList:true,subtree:true});inject();
})();