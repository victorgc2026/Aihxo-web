/* Inventario unificado: lectura de fuentes existentes, sin doble descuento. */
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const families=['Camiseta','Sudadera','Taza','Cojín','Botella','Termo','Paraguas','Puzle','Bolsa deportiva','Tote bag','Llavero'];
const eur=v=>Number(v).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
async function open(){
 if(document.getElementById('aihxo-inventory-v2'))return;
 const root=document.createElement('section');root.id='aihxo-inventory-v2';root.style.cssText='position:fixed;inset:0;z-index:2147482000;background:#07152f;color:white;overflow:auto;padding:20px;font:15px system-ui';
 root.innerHTML='<div style="max-width:1100px;margin:auto"><button id="iv-close">Cerrar</button><h1>Inventario general</h1><p>Consulta de stock existente. Las cantidades textiles ya descuentan los pedidos asignados.</p><div id="iv-status" role="status">Cargando…</div><div id="iv-body"></div></div>';document.body.appendChild(root);root.querySelector('#iv-close').onclick=()=>root.remove();
 const status=root.querySelector('#iv-status'),body=root.querySelector('#iv-body');
 try{
 const db=window.supabaseClient;if(!db)throw Error('Conexión no disponible');
 const [base,mugs]=await Promise.all([db.from('base_stock_items').select('id,garment_type,supplier,supplier_model,color,size,quantity,min_stock,unit_cost,internal_sku').eq('active',true),db.from('mug_models').select('id,name,sku,color,size_label,stock,min_stock,unit_cost')]);
 if(base.error||mugs.error)throw Error((base.error||mugs.error).message);
 const rows=[...base.data.map(x=>({family:x.garment_type,sku:x.internal_sku,name:x.supplier_model,variant:[x.color,x.size].filter(Boolean).join(' · '),qty:x.quantity,min:x.min_stock,cost:x.unit_cost,source:'Stock base'})),...mugs.data.map(x=>({family:'Taza',sku:x.sku,name:x.name,variant:[x.color,x.size_label].filter(Boolean).join(' · '),qty:x.stock,min:x.min_stock,cost:x.unit_cost,source:'Tazas'}))];
 const categories=[...new Set([...families,...rows.map(x=>x.family)])];
 status.textContent='Fuentes cargadas: '+rows.length+' referencias. Las familias sin referencias aún no tienen inventario registrado.';
 body.innerHTML='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin:15px 0">'+categories.map(f=>{const a=rows.filter(x=>x.family===f);return '<button type="button" data-family="'+esc(f)+'" style="padding:12px;background:#1e293b;color:white;border:1px solid #64748b;border-radius:8px">'+esc(f)+'<br>'+a.length+' refs. · '+a.reduce((s,x)=>s+Number(x.qty||0),0)+' uds.</button>'}).join('')+'</div><label>Familia <select id="iv-family"><option value="">Todas</option>'+categories.map(f=>'<option>'+esc(f)+'</option>').join('')+'</select></label> <label>Buscar <input id="iv-search" placeholder="Modelo, color, SKU"></label> <label><input id="iv-low" type="checkbox"> Bajo mínimos</label><p><button id="iv-export">Exportar CSV</button></p><div id="iv-rows"></div>';
 const filtered=()=>{const f=body.querySelector('#iv-family').value,q=body.querySelector('#iv-search').value.toLowerCase(),low=body.querySelector('#iv-low').checked;return rows.filter(x=>(!f||x.family===f)&&(!q||[x.name,x.sku,x.variant].join(' ').toLowerCase().includes(q))&&(!low||(x.qty!=null&&x.min!=null&&Number(x.qty)<=Number(x.min))))};
 function render(){const a=filtered();body.querySelector('#iv-rows').innerHTML=a.length?a.map(x=>'<article style="border:1px solid #64748b;border-radius:8px;margin:8px 0;padding:12px"><strong>'+esc(x.family)+' · '+esc(x.name||x.sku||'Sin modelo')+'</strong><div>'+esc(x.variant)+' · '+esc(x.sku||'Sin SKU')+'</div><div>Stock: '+esc(x.qty??'Sin dato')+' · Mínimo: '+esc(x.min??'Sin dato')+' · Coste: '+(x.cost==null?'Sin dato':eur(x.cost))+'</div><small>'+esc(x.source)+(x.qty!=null&&x.min!=null&&Number(x.qty)<=Number(x.min)?' · Reponer':'')+'</small></article>').join(''):'No hay referencias con estos filtros.';}
 body.querySelectorAll('[data-family]').forEach(b=>b.onclick=()=>{body.querySelector('#iv-family').value=b.dataset.family;render()});
 ['iv-family','iv-search','iv-low'].forEach(id=>body.querySelector('#'+id).addEventListener('input',render));
 body.querySelector('#iv-export').onclick=()=>{const safe=v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};const csv=[['Familia','SKU','Modelo','Variante','Stock','Mínimo','Coste','Origen'],...filtered().map(x=>[x.family,x.sku,x.name,x.variant,x.qty,x.min,x.cost,x.source])].map(a=>a.map(safe).join(';')).join('\r\n');const u=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='aihxo-inventario.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};render();
 }catch(e){status.textContent='No se pudo cargar el inventario: '+e.message;}
}
function inject(){const nav=document.getElementById('nav');if(!nav||document.getElementById('aihxo-inventory-v2-nav'))return;const b=document.createElement('button');b.id='aihxo-inventory-v2-nav';b.type='button';b.textContent='Inventario general';b.onclick=open;nav.appendChild(b);}
new MutationObserver(inject).observe(document.documentElement,{childList:true,subtree:true});inject();
})();