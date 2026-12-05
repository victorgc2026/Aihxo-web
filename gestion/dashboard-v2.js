/* AIHXO · Dashboard operativo v3 */
(function(){
 const norm=v=>String(v||'').trim().toLowerCase();
 const isCancelled=o=>norm(o.status)==='cancelado';
 const isDelivered=o=>norm(o.status)==='entregado';
 const isFinished=o=>['terminado','listo','finalizado'].includes(norm(o.production_status))||norm(o.status)==='terminado';
 const ageDays=o=>{const raw=o.order_date||o.created_at;if(!raw)return 0;const d=new Date(raw);if(Number.isNaN(d.getTime()))return 0;return Math.max(0,Math.floor((Date.now()-d.getTime())/86400000))};
 const oldSetView=window.setView;
 window.setView=function(v){
   if(v==='production'){
     document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===v));
     const t=$('#title'); if(t)t.textContent='Producción';
     if(typeof window.produccionView==='function') window.produccionView($('#view')); else toast('Producción no disponible');
     closeMobileMenu(); return;
   }
   return oldSetView(v);
 };
 function addProductionNav(){
   const ordersBtn=document.querySelector('#nav button[data-view="orders"]');
   if(!ordersBtn||document.querySelector('#nav button[data-view="production"]'))return;
   const b=document.createElement('button');b.dataset.view='production';b.innerHTML='🏭 <span>Producción</span>';b.onclick=()=>window.setView('production');ordersBtn.insertAdjacentElement('afterend',b);
 }
 setTimeout(addProductionNav,0);
 window.dashboard=async function(c){
   addProductionNav();
   const current=orders.filter(o=>!isCancelled(o));
   const active=current.filter(o=>!isDelivered(o));
   const pending=active.filter(o=>norm(o.status)==='pendiente');
   const production=active.filter(o=>norm(o.status).includes('producción')||norm(o.status).includes('produccion'));
   const delivered=current.filter(isDelivered);
   const delayed=active.filter(o=>!isFinished(o)&&ageDays(o)>=3);
   const dtfPending=active.filter(o=>!isFinished(o)&&['pendiente','pedido',''].includes(norm(o.dtf_status)));
   const approvalPending=active.filter(o=>['pendiente cliente','pendiente','cambios solicitados'].includes(norm(o.design_approval_status)));
   const finishedPendingDelivery=active.filter(o=>isFinished(o));
   const paymentPending=current.filter(o=>!['pagado','cobrado'].includes(norm(o.payment_status)) && Number(o.total||0)>Number(o.amount_paid||0));
   const sales=current.reduce((a,o)=>a+(+o.total||0),0);
   const productCosts=current.reduce((a,o)=>a+(+o.product_cost||0),0);
   const margin=sales-productCosts;
   const [{data:stock,error:stockErr},{data:unlinked,error:prodErr}]=await Promise.all([
     supabaseClient.from('base_stock_items').select('id,garment_type,garment_id,supplier,supplier_model,size,color,quantity,min_stock,unit_cost').eq('active',true),
     supabaseClient.from('products').select('id,model,sku,legacy_variant,garment_id').eq('legacy_variant',false).is('garment_id',null)
   ]);
   if(stockErr||prodErr) console.error(stockErr||prodErr);
   const bs=stock||[];
   const sources=await Promise.all([
     supabaseClient.from('mug_models').select('id,name,color,size_label,stock,min_stock,unit_cost'),
     supabaseClient.from('workshop_material_balances').select('id,name,family,unit,quantity,min_stock,unit_cost'),
     supabaseClient.from('workshop_cricut_projects').select('id,name,status'),
     supabaseClient.from('workshop_order_line_status').select('line_id,state,result,phases,source_updated_at'),
     supabaseClient.from('custom_order_items').select('id,order_id,base_stock_item_id'),
     supabaseClient.from('custom_order_stock_allocations').select('line_id,returned_at'),
     supabaseClient.from('workshop_purchase_material_lines').select('id,ordered_quantity,received_quantity')
   ]);
   if(!c.isConnected)return;
   const [mugs,materials,cricut,taller,lines,allocations,receipts]=sources;
   const arr=r=>r.error?[]:(r.data||[]);
   const lowMugs=arr(mugs).filter(x=>Number(x.stock)<=Number(x.min_stock??0));
   const lowMaterials=arr(materials).filter(x=>Number(x.quantity)<=Number(x.min_stock??0));
   const activeIds=new Set(active.map(x=>x.id));
   const activeLines=arr(lines).filter(x=>activeIds.has(x.order_id));
   const activeLineIds=new Set(activeLines.map(x=>x.id));
   const linkedStates=arr(taller).filter(x=>activeLineIds.has(x.line_id));
   const assigned=new Set(arr(allocations).filter(x=>!x.returned_at).map(x=>x.line_id));
   const waiting=activeLines.filter(x=>x.base_stock_item_id&&!assigned.has(x.id));
   const pendingReceipts=arr(receipts).filter(x=>Number(x.received_quantity)<Number(x.ordered_quantity));
   const familyTotals={};
   for(const x of bs){const k=x.garment_type||'Otros';familyTotals[k]=(familyTotals[k]||0)+Number(x.quantity||0);}
   const show=(r,v)=>r.error?'—':v;
   const nav=id=>"document.getElementById('"+id+"')?.click()";
   const workshopCards=()=>[
     card('Tazas en almacén',show(mugs,arr(mugs).reduce((a,x)=>a+Number(x.stock||0),0)),show(mugs,lowMugs.length+' referencias bajo mínimos'),nav('aihxo-inventory-v2-nav')),
     card('Consumibles bajo mínimos',show(materials,lowMaterials.length),show(materials,arr(materials).length+' referencias registradas'),nav('aihxo-materials-v2-nav')),
     card('Proyectos Cricut abiertos',show(cricut,arr(cricut).filter(x=>['Pendiente','En curso'].includes(x.status)).length),show(cricut,'Pendientes y en curso'),nav('aihxo-cricut-studio-nav')),
     card('Artículos pendientes de asignar',lines.error||allocations.error?'—':waiting.length,'Solo pedidos activos vinculados al inventario',"setView('custom-orders')"),
     card('Artículos bloqueados en Taller',lines.error||taller.error?'—':linkedStates.filter(x=>x.state==='Bloqueado').length,'Según estados importados',"setView('custom-orders')"),
     card('Recepciones pendientes',show(receipts,pendingReceipts.length),'Líneas de compra de consumibles',nav('aihxo-material-purchases-nav'))
   ].join('');
   const missing=sources.map((r,i)=>r.error?['Tazas','Consumibles','Cricut','Estados de Taller','Artículos vinculados','Asignaciones','Recepciones'][i]:null).filter(Boolean);
   const quickLinks=[['Inventario general','aihxo-inventory-v2-nav'],['Materiales','aihxo-materials-v2-nav'],['Recepciones','aihxo-material-purchases-nav'],['Cricut Studio','aihxo-cricut-studio-nav'],['Maquinaria y fichas','aihxo-machines-nav']];
   const workshopPanel=()=>'<div class="section"><div><h2>Centro de control del taller</h2><div class="muted">Producción, aprovisionamiento y materiales · estados de Taller importados manualmente</div></div></div><div class="grid kpis">'+workshopCards()+'</div><div class="card"><h3>Accesos rápidos</h3><div style="display:flex;flex-wrap:wrap;gap:8px">'+quickLinks.map(([label,id])=>'<button class="secondary" onclick="'+nav(id)+'">'+label+'</button>').join('')+'</div></div>'+(missing.length?'<div class="card"><b>Datos no disponibles</b><p class="muted">'+esc(missing.join(', '))+' · Revisar conexión, permisos o migraciones. Los guiones no equivalen a cero.</p></div>':'')+'<div class="grid two"><div class="card"><h3>Existencias por familia</h3>'+(stockErr?'<p>No disponibles</p>':Object.entries(familyTotals).sort((a,b)=>a[0].localeCompare(b[0],'es')).map(([k,v])=>'<div class="statline"><span>'+esc(k)+'</span><b>'+v+' ud.</b></div>').join('')||'<p>Sin referencias.</p>')+'</div><div class="card"><h3>Reposición de consumibles</h3>'+(materials.error?'<p>No disponible</p>':lowMaterials.slice(0,12).map(x=>'<div class="statline"><span>'+esc(x.name)+'</span><b>'+esc(x.quantity)+' / '+esc(x.min_stock)+' '+esc(x.unit)+'</b></div>').join('')||'<p>Sin consumibles bajo mínimos.</p>')+'</div></div>';
   const low=bs.filter(x=>(+x.quantity||0)<=Number(x.min_stock??3)).sort((a,b)=>(+a.quantity||0)-(+b.quantity||0));
   const out=low.filter(x=>(+x.quantity||0)<=0);
   const units=bs.reduce((a,x)=>a+(+x.quantity||0),0);
   const stockValue=bs.reduce((a,x)=>a+(+x.quantity||0)*(+x.unit_cost||0),0);
   const needs=(unlinked||[]).length;
   const alertGroups=[delayed.length,dtfPending.length,approvalPending.length,finishedPendingDelivery.length,paymentPending.length,low.length,needs].filter(Boolean).length;
   const attentionItems=delayed.length+dtfPending.length+approvalPending.length+finishedPendingDelivery.length+paymentPending.length+low.length+needs;
   const card=(label,value,sub,onclick='')=>`<div class="card" ${onclick?`onclick="${onclick}" style="cursor:pointer"`:''}><div class="label">${label}</div><div class="kvalue">${value}</div><div class="sub">${sub||''}</div></div>`;
   const alert=(icon,title,text,action,view,tone='')=>`<div style="display:flex;align-items:center;gap:12px;padding:13px 0;border-bottom:1px solid #edf0f4${tone==='danger'?';background:#fff7f7;margin:0 -8px;padding-left:8px;padding-right:8px;border-radius:10px':''}"><div style="font-size:23px">${icon}</div><div style="flex:1;min-width:0"><b>${title}</b><div class="muted" style="font-size:13px;margin-top:2px">${text}</div></div><button class="secondary small" onclick="setView('${view}')">${action}</button></div>`;
   c.innerHTML=`<div class="page"><div class="section"><div><h2>Hoy en AIHXO</h2><div class="muted">Centro de mando · lo que requiere atención y el estado real del negocio</div></div><button class="primary" onclick="orderForm()">＋ Nuevo pedido</button></div>
   <div class="grid kpis">${card('Pedidos activos',active.length,`${pending.length} pendientes · ${production.length} en producción`,`setView('orders')`)}${card('Retrasados',delayed.length,delayed.length?'3 días o más sin terminar':'Todo en plazo',`setView('production')`)}${card('Cobros pendientes',paymentPending.length,paymentPending.length?`${money(paymentPending.reduce((a,o)=>a+Math.max(0,(+o.total||0)-(+o.amount_paid||0)),0))} pendientes`:'Al día',`setView('orders')`)}${card('Ventas registradas',money(sales),`${delivered.length} entregados`)}${card('Productos en blanco',stockErr?'—':units,stockErr?'Datos no disponibles':`${money(stockValue)} de coste`,`setView('stock')`)}${card('Alertas',alertGroups,`${attentionItems} elementos a revisar`)}</div>
   ${workshopPanel()}
   <div class="grid two"><div class="card"><div class="section"><div><h2>⚡ Requiere atención</h2><div class="muted">Prioridades operativas de hoy</div></div></div>
   ${delayed.length?alert('🔴',`${delayed.length} pedido${delayed.length===1?'':'s'} retrasado${delayed.length===1?'':'s'}`,`Llevan 3 días o más abiertos sin terminar`,'Producción','production','danger'):''}
   ${approvalPending.length?alert('🎨',`${approvalPending.length} diseño${approvalPending.length===1?'':'s'} pendiente${approvalPending.length===1?'':'s'} de aprobación`,'Esperando respuesta o cambios del cliente','Pedidos','orders'):''}
   ${dtfPending.length?alert('🖨️',`${dtfPending.length} pedido${dtfPending.length===1?'':'s'} con DTF pendiente`,'Revisar pedido, recepción o preparación del DTF','Producción','production'):''}
   ${finishedPendingDelivery.length?alert('✅',`${finishedPendingDelivery.length} pedido${finishedPendingDelivery.length===1?'':'s'} terminado${finishedPendingDelivery.length===1?'':'s'} pendiente${finishedPendingDelivery.length===1?'':'s'} de entregar`,'Listos para salida o recogida','Pedidos','orders'):''}
   ${paymentPending.length?alert('💶',`${paymentPending.length} cobro${paymentPending.length===1?'':'s'} pendiente${paymentPending.length===1?'':'s'}`,`${money(paymentPending.reduce((a,o)=>a+Math.max(0,(+o.total||0)-(+o.amount_paid||0)),0))} por cobrar`,'Pedidos','orders'):''}
   ${low.length?alert('📦',`${low.length} variante${low.length===1?'':'s'} con stock bajo`,`${out.length} están agotadas`,'Stock','stock'):''}
   ${needs?alert('👕',`${needs} producto${needs===1?'':'s'} sin prenda principal`,'Completar la vinculación del catálogo','Productos','products'):''}
   ${!alertGroups?'<div class="empty">Todo al día. No hay alertas operativas.</div>':''}</div>
   <div class="card"><div class="section"><div><h2>📋 Trabajo en curso</h2><div class="muted">Pedidos que todavía no están entregados</div></div><button class="secondary" onclick="setView('production')">Producción</button></div>${active.length?active.slice(0,8).map(o=>{const d=ageDays(o);return `<div class="statline"><span><b>${esc(o.order_number||'Pedido')}</b>${d>=3&&!isFinished(o)?' <span style="color:#c62828;font-weight:800">· '+d+' días</span>':''}<br><span class="muted">${esc(o.customer_name||'Sin cliente')} · ${esc(o.product_name||o.design||'')}</span></span><span style="text-align:right"><b>${money(o.total)}</b><br><span class="muted">${esc(o.status||'')}</span></span></div>`}).join(''):'<div class="empty">No hay trabajo pendiente.</div>'}</div></div>
   <div class="card"><div class="section"><div><h2>📦 Stock que necesita reposición</h2><div class="muted">Primero agotados y después las cantidades más bajas</div></div><button class="secondary" onclick="setView('stock')">Gestionar stock</button></div>${low.length?`<div class="table-wrap"><table><thead><tr><th>Familia / modelo</th><th>Talla o capacidad</th><th>Color</th><th>Actual</th><th>Mínimo</th></tr></thead><tbody>${low.slice(0,10).map(x=>`<tr><td>${esc([x.garment_type,x.supplier_model||x.supplier].filter(Boolean).join(' · '))}</td><td>${esc(x.size||'')}</td><td>${esc(x.color||'')}</td><td><b class="${(+x.quantity||0)<=0?'red':''}">${(+x.quantity||0)<=0?'AGOTADO':(+x.quantity||0)}</b></td><td>${Number(x.min_stock??3)}</td></tr>`).join('')}</tbody></table></div>`:stockErr?'<div class="empty">Stock no disponible.</div>':'<div class="empty">Stock correcto.</div>'}</div></div>`;
 };
})();