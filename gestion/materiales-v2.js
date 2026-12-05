/* AIHXO: almacén de consumibles. Requiere workshop-materials-proposal.sql. */
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const families=['Vinilo adhesivo','Vinilo textil','Smart Materials','Vinilo imprimible','Papel sublimación','DTF','Tinta','Cartulina','Laminado','Embalaje','Cinta térmica','Transportador','Otro'];
const units=['ud','hoja','cm','cm2','ml','g'];
async function open(){
 if(document.getElementById('aihxo-materials-v2'))return;
 const root=document.createElement('section');root.id='aihxo-materials-v2';root.style.cssText='position:fixed;inset:0;z-index:2147482000;background:#07152f;color:white;overflow:auto;padding:20px;font:15px system-ui';
 root.innerHTML='<div style="max-width:1000px;margin:auto"><button id="wm-close">Cerrar</button><h1>Materiales y consumibles</h1><p>Almacén independiente del stock de productos en blanco.</p><div id="wm-status" role="status"></div><div id="wm-content"></div></div>';document.body.appendChild(root);root.querySelector('#wm-close').onclick=()=>root.remove();
 const db=window.supabaseClient,status=root.querySelector('#wm-status'),body=root.querySelector('#wm-content');let rows=[],suppliers=[];
 const field=(n,l,t='text',extra='')=>'<label style="display:grid;gap:4px">'+l+'<input style="color:#111;background:white;padding:8px" name="'+n+'" type="'+t+'" '+extra+'></label>';
 const select=(n,l,opts)=>'<label style="display:grid;gap:4px">'+l+'<select name="'+n+'">'+opts+'</select></label>';
 const option=(v,l)=>'<option value="'+esc(v)+'">'+esc(l)+'</option>';
 function showError(e){status.textContent='Error: '+e.message;}
 async function load(){
 status.textContent='Cargando…';
 try{
 if(!db)throw Error('Conexión no disponible');
 const [m,s]=await Promise.all([db.from('workshop_material_balances').select('*').order('family').order('name'),db.from('suppliers').select('id,name').order('name')]);
 if(m.error||s.error)throw Error((m.error||s.error).message);
 rows=m.data||[];suppliers=s.data||[];render();status.textContent=rows.length+' referencias registradas.';
 }catch(e){showError(e);}
 }
 function render(){
 body.innerHTML='<details><summary>Alta de material</summary><form id="wm-new" style="display:grid;gap:10px;padding:12px 0">'+field('sku','Referencia interna','text','required')+field('name','Nombre','text','required')+select('family','Familia',families.map(x=>option(x,x)).join(''))+field('color','Color')+select('supplier_id','Proveedor',option('','Sin asignar')+suppliers.map(s=>option(s.id,s.name)).join(''))+select('unit','Unidad de inventario',units.map(x=>option(x,x)).join(''))+field('width_cm','Ancho del rollo (cm, opcional)','number','min="0.01" step="any"')+field('min_stock','Stock mínimo','number','required min="0" step="any" value="0"')+field('unit_cost','Coste por unidad de inventario (€)','number','min="0" step="any"')+field('location','Ubicación')+field('notes','Observaciones')+'<button>Guardar referencia</button></form></details><hr><label>Buscar <input id="wm-search"></label> <label><input id="wm-low" type="checkbox"> Bajo mínimos</label><div id="wm-list"></div>';
 const form=body.querySelector('#wm-new');form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('button');b.disabled=true;try{const p=Object.fromEntries(new FormData(form));p.supplier_id=p.supplier_id||null;for(const k of ['width_cm','unit_cost'])p[k]=p[k]===''?null:Number(p[k]);p.min_stock=Number(p.min_stock);const r=await db.from('workshop_materials').insert(p).select('id').single();if(r.error)throw r.error;await load();status.textContent='Referencia guardada. Registra una entrada para añadir existencias.';}catch(err){showError(err);b.disabled=false;}};
 function list(){
 const q=body.querySelector('#wm-search').value.toLowerCase(),low=body.querySelector('#wm-low').checked;
 const matches=rows.filter(x=>[x.name,x.sku,x.family,x.color].join(' ').toLowerCase().includes(q)&&(!low||Number(x.quantity)<=Number(x.min_stock)));
 body.querySelector('#wm-list').innerHTML=matches.map(x=>'<article style="border:1px solid #64748b;border-radius:10px;padding:12px;margin:10px 0"><strong>'+esc(x.name)+' · '+esc(x.color)+'</strong><div>'+esc(x.sku)+' · '+esc(x.family)+' · '+esc(x.location)+'</div><p>Disponible: '+esc(x.quantity)+' '+esc(x.unit)+' · Mínimo: '+esc(x.min_stock)+(Number(x.quantity)<=Number(x.min_stock)?' · REPONER':'')+'</p><div>Coste por '+esc(x.unit)+': '+esc(x.unit_cost??'Sin dato')+' €</div><form data-movement="'+esc(x.id)+'" style="display:grid;gap:8px;margin-top:8px">'+select('direction','Movimiento',option('1','Entrada')+option('-1','Salida'))+field('quantity','Cantidad ('+esc(x.unit)+')','number','min="0.000001" step="any" required')+field('reason','Motivo','text','required')+field('reference','Pedido o proyecto (opcional)')+'<button>Registrar movimiento</button></form><button type="button" data-history="'+esc(x.id)+'">Ver historial</button><div data-history-body="'+esc(x.id)+'"></div></article>').join('')||'Sin materiales con estos filtros.';
 body.querySelectorAll('[data-movement]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;try{const p=new FormData(f),delta=Number(p.get('direction'))*Number(p.get('quantity'));const r=await db.from('workshop_material_movements').insert({material_id:f.dataset.movement,delta,reason:p.get('reason'),reference:p.get('reference')}).select('id').single();if(r.error)throw r.error;await load();status.textContent='Movimiento registrado.';}catch(err){showError(err);b.disabled=false;}});
 body.querySelectorAll('[data-history]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const r=await db.from('workshop_material_movements').select('delta,reason,reference,created_at').eq('material_id',b.dataset.history).order('created_at',{ascending:false}).limit(100);if(r.error)throw r.error;b.nextElementSibling.innerHTML=(r.data||[]).map(m=>'<p>'+esc(new Date(m.created_at).toLocaleString('es-ES'))+' · '+esc(m.delta)+' · '+esc(m.reason)+' · '+esc(m.reference)+'</p>').join('')||'Sin movimientos.';}catch(e){showError(e);}finally{b.disabled=false;}});
 }
 body.querySelector('#wm-search').oninput=list;body.querySelector('#wm-low').onchange=list;list();
 }
 await load();
}
function inject(){const nav=document.getElementById('nav');if(!nav||document.getElementById('aihxo-materials-v2-nav'))return;const b=document.createElement('button');b.id='aihxo-materials-v2-nav';b.type='button';b.textContent='Materiales y consumibles';b.onclick=open;nav.appendChild(b);}
new MutationObserver(inject).observe(document.documentElement,{childList:true,subtree:true});inject();
})();