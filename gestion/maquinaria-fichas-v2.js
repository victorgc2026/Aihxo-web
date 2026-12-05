/* AIHXO Gestión: maquinaria y recetas técnicas. Requiere SQL de maquinaria. */
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opt=(v,l)=>'<option value="'+esc(v)+'">'+esc(l)+'</option>';
const field=(n,l,t='text',extra='')=>'<label style="display:grid;gap:4px">'+l+'<input style="background:white;color:#111;padding:8px" name="'+n+'" type="'+t+'" '+extra+'></label>';
const select=(n,l,options)=>'<label style="display:grid;gap:4px">'+l+'<select name="'+n+'">'+options+'</select></label>';
const choices=a=>a.map(x=>opt(x,x)).join('');
const known=['Cricut Explore 5','Epson ET-2910','HP Envy 5540','Plancha 38 × 38 cm','Prensa de tazas','Plancha pequeña','Pistola SEEKONE'];
async function open(){
 if(document.getElementById('aihxo-machines-v2'))return;
 const root=document.createElement('section');root.id='aihxo-machines-v2';root.style.cssText='position:fixed;inset:0;z-index:2147482000;background:#07152f;color:white;overflow:auto;padding:20px;font:15px system-ui';
 root.innerHTML='<div style="max-width:1000px;margin:auto"><button id="wr-close">Cerrar</button><h1>Maquinaria y fichas técnicas</h1><nav style="display:flex;gap:8px;flex-wrap:wrap"><button data-tab="machines">Maquinaria</button><button data-tab="recipes">Fichas técnicas</button></nav><p id="wr-status" role="status"></p><div id="wr-body"></div></div>';document.body.appendChild(root);root.querySelector('#wr-close').onclick=()=>root.remove();
 const db=window.supabaseClient,status=root.querySelector('#wr-status'),body=root.querySelector('#wr-body');let tab='machines',machines=[],recipes=[],items=[],mugs=[],events=[];
 root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render();});
 async function load(){
 status.textContent='Cargando…';
 try{
 if(!db)throw Error('Conexión no disponible');
 const r=await Promise.all([db.from('workshop_machines').select('*').order('name'),db.from('workshop_recipes').select('*').order('name'),db.from('base_stock_items').select('id,garment_type,supplier_model,color,size').eq('active',true),db.from('mug_models').select('id,name,color,size_label'),db.from('workshop_machine_events').select('*').order('event_date',{ascending:false})]);
 const bad=r.find(x=>x.error);if(bad)throw bad.error;
 [machines,recipes,items,mugs,events]=r.map(x=>x.data||[]);render();status.textContent='Datos cargados.';
 }catch(e){status.textContent='Error: '+e.message;}
 }
 function bind(form,table,transform){
 form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button[type=submit]');button.disabled=true;try{const p=transform(Object.fromEntries(new FormData(form)));const r=await db.from(table).insert(p).select('id').single();if(r.error)throw r.error;await load();status.textContent='Registro guardado.';}catch(err){status.textContent='Error: '+err.message;button.disabled=false;}};
 }
 function render(){
 if(tab==='machines'){
 body.innerHTML='<h2>Equipos</h2><details><summary>Registrar equipo</summary><form id="wr-new-machine" style="display:grid;gap:10px">'+field('name','Nombre','text','required list="wr-known"')+'<datalist id="wr-known">'+known.map(x=>opt(x,x)).join('')+'</datalist>'+field('model','Modelo exacto')+field('serial_number','Número de serie')+field('purchased_on','Fecha de compra','date')+field('warranty_until','Fin de garantía','date')+select('status','Estado',choices(['Operativa','Mantenimiento','Fuera de servicio']))+field('accessories','Accesorios')+field('notes','Observaciones')+'<button type="submit">Guardar equipo</button></form></details>'+machines.map(m=>'<article style="border:1px solid #64748b;border-radius:10px;margin:12px 0;padding:12px"><h3>'+esc(m.name)+'</h3><div>'+esc(m.model)+' · '+esc(m.status)+'</div><p>Garantía: '+esc(m.warranty_until||'Sin dato')+' · Accesorios: '+esc(m.accessories)+'</p><p>'+esc(m.notes)+'</p><details><summary>Registrar incidencia o mantenimiento</summary><form data-event="'+esc(m.id)+'" style="display:grid;gap:8px">'+field('event_date','Fecha','date','required')+select('kind','Tipo',choices(['Mantenimiento','Incidencia','Cambio de accesorio','Revisión']))+field('notes','Descripción','text','required')+field('next_review','Próxima revisión','date')+'<button type="submit">Guardar evento</button></form></details><details><summary>Historial</summary>'+events.filter(x=>x.machine_id===m.id).map(x=>'<p>'+esc(x.event_date)+' · '+esc(x.kind)+' · '+esc(x.notes)+' · Próxima revisión: '+esc(x.next_review||'Sin fecha')+'</p>').join('')+'</details></article>').join('');
 bind(body.querySelector('#wr-new-machine'),'workshop_machines',p=>{for(const k of ['serial_number','purchased_on','warranty_until'])p[k]=p[k]||null;return p;});
 body.querySelectorAll('[data-event]').forEach(f=>bind(f,'workshop_machine_events',p=>({...p,machine_id:f.dataset.event,next_review:p.next_review||null})));
 }else{
 const products=opt('','Selecciona un producto')+items.map(x=>opt('base:'+x.id,[x.garment_type,x.supplier_model,x.color,x.size].filter(Boolean).join(' · '))).join('')+mugs.map(x=>opt('mug:'+x.id,['Taza',x.name,x.color,x.size_label].filter(Boolean).join(' · '))).join('');
 body.innerHTML='<h2>Fichas técnicas de personalización</h2><p>No se rellenan parámetros automáticamente: introduce valores comprobados y marca el estado de validación.</p><details><summary>Nueva ficha técnica</summary><form id="wr-recipe" style="display:grid;gap:10px">'+field('name','Nombre de la ficha','text','required')+select('product','Producto',products)+select('technique','Técnica',choices(['Sublimación','DTF','Vinilo textil','Vinilo adhesivo','DTF UV','Otra']))+select('machine_id','Máquina',opt('','Sin asignar')+machines.map(x=>opt(x.id,x.name)).join(''))+[['print_width_cm','Ancho de impresión (cm)'],['print_height_cm','Alto de impresión (cm)'],['temperature_c','Temperatura (°C)'],['duration_seconds','Tiempo (segundos)']].map(([n,l])=>field(n,l,'number','min="0.01" step="any"')).join('')+field('pressure','Presión')+field('paper','Papel o material de transferencia')+field('color_profile','Perfil de color')+select('mirror','Espejo',opt('','Sin definir')+opt('true','Sí')+opt('false','No'))+field('template_url','Enlace a plantilla','url')+select('validation_status','Validación',choices(['Borrador','En prueba','Validada']))+field('notes','Observaciones')+'<button type="submit">Guardar ficha</button></form></details>'+recipes.map(r=>'<article style="border:1px solid #64748b;border-radius:10px;margin:12px 0;padding:12px"><h3>'+esc(r.name)+'</h3><p>'+esc(r.technique)+' · '+esc(r.validation_status)+'</p><p>Máquina: '+esc(machines.find(m=>m.id===r.machine_id)?.name||'Sin asignar')+'</p><p>Medidas: '+esc(r.print_width_cm??'—')+' × '+esc(r.print_height_cm??'—')+' cm · Temperatura: '+esc(r.temperature_c??'—')+' °C · Tiempo: '+esc(r.duration_seconds??'—')+' s</p><p>Presión: '+esc(r.pressure||'Sin dato')+' · Papel: '+esc(r.paper||'Sin dato')+' · Espejo: '+(r.mirror==null?'Sin definir':r.mirror?'Sí':'No')+'</p><p>'+esc(r.notes)+'</p></article>').join('');
 bind(body.querySelector('#wr-recipe'),'workshop_recipes',p=>{if(!p.product)throw Error('Selecciona un producto');const [kind,id]=p.product.split(':');delete p.product;p.base_item_id=kind==='base'?id:null;p.mug_model_id=kind==='mug'?id:null;p.machine_id=p.machine_id||null;for(const k of ['print_width_cm','print_height_cm','temperature_c','duration_seconds'])p[k]=p[k]===''?null:Number(p[k]);p.mirror=p.mirror===''?null:p.mirror==='true';return p;});
 }
 }
 await load();
}
function inject(){const nav=document.getElementById('nav');if(!nav||document.getElementById('aihxo-machines-nav'))return;const b=document.createElement('button');b.id='aihxo-machines-nav';b.type='button';b.textContent='Maquinaria y fichas técnicas';b.onclick=open;nav.appendChild(b);}
new MutationObserver(inject).observe(document.documentElement,{childList:true,subtree:true});inject();
})();