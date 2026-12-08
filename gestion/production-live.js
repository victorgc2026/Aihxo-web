/* AIHXO Production Live — monitor de solo lectura */
(function(){
'use strict';
const original=window.produccionView;
if(typeof original!=='function')return;
const norm=v=>String(v||'').trim().toLowerCase();
const stages=['Pendiente llegada','Pendiente','Diseño','DTF','Lista para planchar','En producción','Terminado'];
const colors=['#f59e0b','#94a3b8','#c084fc','#38bdf8','#fbbf24','#60a5fa','#34d399'];
function stage(o){const p=norm(o.production_status);if(p==='pendiente llegada')return stages[0];if(p==='terminado'||norm(o.status)==='terminado')return stages[6];if(['en producción','en produccion'].includes(p))return stages[5];if(['lista para planchar','listo para planchar'].includes(p))return stages[4];if(['pendiente cliente','boceto preparado','enviado al cliente','cambios solicitados'].includes(norm(o.design_approval_status)))return stages[2];if(['pedido','recibido','listo'].includes(norm(o.dtf_status)))return stages[3];return stages[1]}
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e}
let active=null;
function openMonitor(){
if(active)return;
const root=el('section',null,'pl-root');root.setAttribute('aria-label','AIHXO Production Live');
const css=el('style');css.textContent='.pl-root{position:fixed;inset:0;z-index:2147483640;background:#07152f;color:#f8fafc;padding:24px;overflow:auto;font:16px system-ui,sans-serif;box-sizing:border-box}.pl-root *{box-sizing:border-box}.pl-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px}.pl-head h1{font-size:clamp(22px,3vw,40px);margin:0 auto 0 0;color:white}.pl-root button{background:#203659;color:white;border:1px solid #53647d;border-radius:8px;padding:10px 15px;cursor:pointer;font:inherit}.pl-info{color:#cbd5e1;margin:0 0 16px}.pl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}.pl-lane{background:#102344;border-radius:12px;padding:12px;border-top:4px solid;min-height:145px}.pl-lane h2{color:white;font-size:19px;margin:0 0 12px}.pl-card{background:#1b3153;border-radius:8px;padding:12px;margin:8px 0;overflow-wrap:anywhere}.pl-card strong{display:block;color:white;font-size:19px}.pl-card p{margin:5px 0;color:#dbeafe}.pl-card small{color:#b6c4d8}.pl-kpis{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:18px}.pl-kpi{background:#102344;padding:12px 20px;border-radius:10px;flex:1;min-width:130px}.pl-kpi b{display:block;font-size:32px;color:white}';
root.append(css);
const head=el('div',null,'pl-head');head.append(el('h1','AIHXO · Production Live'));
const full=el('button','Pantalla completa'),refresh=el('button','Actualizar'),exit=el('button','Salir');[full,refresh,exit].forEach(b=>b.type='button');head.append(full,refresh,exit);root.append(head);
const info=el('p','Conectando con Gestión…','pl-info'),kpis=el('div',null,'pl-kpis'),grid=el('div',null,'pl-grid');root.append(info,kpis,grid);document.body.append(root);
const state={root,timer:null,busy:false,last:null};active=state;
function close(){if(active!==state)return;active=null;clearInterval(state.timer);document.removeEventListener('keydown',key);if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});root.remove()}
function key(e){if(e.key==='Escape'&&!document.fullscreenElement)close()}
document.addEventListener('keydown',key);exit.onclick=close;
full.onclick=async()=>{try{if(document.fullscreenElement===root)await document.exitFullscreen();else if(root.requestFullscreen)await root.requestFullscreen();else info.textContent='Modo monitor activo; usa la pantalla completa del navegador.'}catch(e){info.textContent='Usa la pantalla completa del navegador.'}};
function render(rows){const work=rows.filter(o=>!['cancelado','entregado','enviado'].includes(norm(o.status))&&!['entregado','enviado'].includes(norm(o.production_status)));
const buckets=stages.map(s=>work.filter(o=>stage(o)===s));
kpis.replaceChildren();[['Pendientes',buckets.slice(0,5).reduce((a,b)=>a+b.length,0)],['Fabricando',buckets[5].length],['Terminados',buckets[6].length],['Esperando material',buckets[0].length]].forEach(([name,count])=>{const k=el('div',name,'pl-kpi');k.prepend(el('b',count));kpis.append(k)});
grid.replaceChildren();buckets.forEach((list,i)=>{const lane=el('div',null,'pl-lane');lane.style.borderColor=colors[i];lane.append(el('h2',stages[i]+' · '+list.length));if(!list.length)lane.append(el('small','Sin pedidos'));list.sort((a,b)=>String(a.order_date||a.created_at||'').localeCompare(String(b.order_date||b.created_at||''))).forEach(o=>{const card=el('article',null,'pl-card');card.append(el('strong',o.product_name||o.design||'Pedido'),el('p',[o.order_number,o.customer_name].filter(Boolean).join(' · ')),el('p',[o.quantity!=null?o.quantity+' ud.':'',o.size,o.color].filter(Boolean).join(' · ')),el('small',o.production_notes||''));lane.append(card)});grid.append(lane)})}
async function load(){if(active!==state||state.busy)return;if(!root.isConnected){close();return}state.busy=true;try{const client=window.supabaseClient;const session=await client.auth.getSession();if(!session.data.session){close();return}const result=await client.from('orders').select('id,order_number,customer_name,product_name,design,quantity,size,color,status,production_status,design_approval_status,dtf_status,production_notes,order_date,created_at');if(active!==state)return;if(result.error)throw result.error;render(result.data||[]);state.last=new Date();info.textContent='Actualizado: '+state.last.toLocaleTimeString('es-ES')+' · Actualización cada 15 s · Pedidos reales de Gestión'}catch(e){if(active===state)info.textContent='No se pudo actualizar. '+(state.last?'Última lectura: '+state.last.toLocaleTimeString('es-ES'):'Sin datos confirmados')+' · Reintentando cada 15 s.'}finally{state.busy=false}}
refresh.onclick=load;state.timer=setInterval(load,15000);load();
}
window.aihxoProductionLive=openMonitor;
window.produccionView=async function(c){await original.apply(this,arguments);if(!c||!c.isConnected||c.querySelector('[data-production-live]'))return;const section=c.querySelector('.section')||c;const b=el('button','▣ Production Live','secondary');b.type='button';b.dataset.productionLive='1';b.onclick=openMonitor;section.append(b)};
})();