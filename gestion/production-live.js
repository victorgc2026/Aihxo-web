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
const machines=['Sin asignar','Cricut Explore 5','Epson sublimación','Plancha textil 38×38','Prensa de tazas','Trabajo manual / externo'];
function readPlan(){try{return JSON.parse(localStorage.getItem('aihxo-pl-plan-v2')||'{}')||{}}catch{return {}}}
function savePlan(plan){try{localStorage.setItem('aihxo-pl-plan-v2',JSON.stringify(plan));return true}catch{return false}}
function age(o){const t=Date.parse(o.order_date||o.created_at||'');return Number.isFinite(t)?Math.max(0,Math.floor((Date.now()-t)/86400000)):0}
function lateDesign(o){return !!o.design_due_date&&o.design_due_date<new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'})&&stage(o)==='Diseño'}

function openMonitor(){
if(active)return;
const root=el('section',null,'pl-root');root.setAttribute('aria-label','AIHXO Production Live');
const css=el('style');css.textContent='.pl-root{position:fixed;inset:0;z-index:2147483640;background:#07152f;color:#f8fafc;padding:24px;overflow:auto;font:16px system-ui,sans-serif;box-sizing:border-box}.pl-root *{box-sizing:border-box}.pl-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px}.pl-head h1{font-size:clamp(22px,3vw,40px);margin:0 auto 0 0;color:white}.pl-root button{background:#203659;color:white;border:1px solid #53647d;border-radius:8px;padding:10px 15px;cursor:pointer;font:inherit}.pl-info{color:#cbd5e1;margin:0 0 16px}.pl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}.pl-lane{background:#102344;border-radius:12px;padding:12px;border-top:4px solid;min-height:145px}.pl-lane h2{color:white;font-size:19px;margin:0 0 12px}.pl-card{background:#1b3153;border-radius:8px;padding:12px;margin:8px 0;overflow-wrap:anywhere}.pl-card strong{display:block;color:white;font-size:19px}.pl-card p{margin:5px 0;color:#dbeafe}.pl-card small{color:#b6c4d8}.pl-kpis{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:18px}.pl-kpi{background:#102344;padding:12px 20px;border-radius:10px;flex:1;min-width:130px}.pl-kpi b{display:block;font-size:32px;color:white}';
root.append(css);
const head=el('div',null,'pl-head');head.append(el('h1','AIHXO · Production Live'));
const full=el('button','Pantalla completa'),refresh=el('button','Actualizar'),exit=el('button','Salir');[full,refresh,exit].forEach(b=>b.type='button');head.append(full,refresh,exit);root.append(head);
const info=el('p','Conectando con Gestión…','pl-info'),kpis=el('div',null,'pl-kpis'),grid=el('div',null,'pl-grid');const controls=el('div',null,'pl-head'),station=el('div',null,'pl-kpis');
const byMachine=el('button','Vista por máquinas'),sound=el('button','Activar sonido'),edit=el('button','Planificar'),urgentOnly=el('button','Solo urgentes');
[byMachine,sound,edit,urgentOnly].forEach(b=>b.type='button');controls.append(byMachine,sound,edit,urgentOnly);
const local=el('p','Asignaciones y prioridades manuales: guardadas únicamente en este navegador.','pl-info');
root.append(info,controls,local,kpis,station,grid);document.body.append(root);
const state={root,timer:null,busy:false,last:null,rows:[],plan:readPlan(),machineView:false,editing:false,urgentOnly:false,audio:null,seen:null};active=state;
function close(){if(active!==state)return;active=null;clearInterval(state.timer);document.removeEventListener('keydown',key);if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});if(state.audio)state.audio.close().catch(()=>{});root.remove()}
function key(e){if(e.key==='Escape'&&!document.fullscreenElement)close()}
document.addEventListener('keydown',key);exit.onclick=close;
full.onclick=async()=>{try{if(document.fullscreenElement===root)await document.exitFullscreen();else if(root.requestFullscreen)await root.requestFullscreen();else info.textContent='Modo monitor activo; usa la pantalla completa del navegador.'}catch(e){info.textContent='Usa la pantalla completa del navegador.'}};
function urgent(o){return state.plan[o.id]?.priority==='Urgente'||lateDesign(o)}
function machine(o){const m=state.plan[o.id]?.machine;return machines.includes(m)?m:machines[0]}
function redraw(){render(state.rows)}
byMachine.onclick=()=>{state.machineView=!state.machineView;byMachine.textContent=state.machineView?'Vista por fases':'Vista por máquinas';redraw()};
edit.onclick=()=>{state.editing=!state.editing;edit.textContent=state.editing?'Cerrar planificación':'Planificar';redraw()};
urgentOnly.onclick=()=>{state.urgentOnly=!state.urgentOnly;urgentOnly.textContent=state.urgentOnly?'Todos los pedidos':'Solo urgentes';redraw()};
sound.onclick=async()=>{if(state.audio){await state.audio.close().catch(()=>{});state.audio=null;sound.textContent='Activar sonido';return}try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error();state.audio=new Audio();await state.audio.resume();sound.textContent='Desactivar sonido'}catch{state.audio=null;sound.textContent='Sonido no disponible'}};
function beep(){try{if(!state.audio||state.audio.state!=='running')return;const o=state.audio.createOscillator(),g=state.audio.createGain();o.frequency.value=660;g.gain.value=.06;o.connect(g);g.connect(state.audio.destination);o.start();o.stop(state.audio.currentTime+.22)}catch{}}
function selectField(values,current,label,onChange){const sel=el('select');sel.setAttribute('aria-label',label);sel.style.cssText='max-width:100%;margin:5px 0;padding:7px;background:#102344;color:white;border:1px solid #53647d;border-radius:6px;display:block';values.forEach(v=>{const op=el('option',v);op.value=v;sel.append(op)});sel.value=current;sel.onchange=()=>onChange(sel.value);return sel}
function setPlan(id,key,value){state.plan[id]={...state.plan[id],[key]:value};if(!savePlan(state.plan))local.textContent='No se pudo guardar en el navegador; cambios temporales.';redraw()}
function render(rows){state.rows=rows;const work=rows.filter(o=>!['cancelado','entregado','enviado'].includes(norm(o.status))&&!['entregado','enviado'].includes(norm(o.production_status)));
const buckets=stages.map(s=>work.filter(o=>stage(o)===s));
const unfinished=work.filter(o=>stage(o)!=='Terminado');
station.replaceChildren();machines.forEach(m=>{const k=el('div',m,'pl-kpi');k.prepend(el('b',unfinished.filter(o=>machine(o)===m).length));station.append(k)});
const visible=state.urgentOnly?work.filter(urgent):work;
const labels=state.machineView?machines:stages;
const lanes=labels.map(s=>visible.filter(o=>state.machineView?machine(o)===s:stage(o)===s));
kpis.replaceChildren();[['Pendientes',buckets.slice(0,5).reduce((a,b)=>a+b.length,0)],['Fabricando',buckets[5].length],['Terminados',buckets[6].length],['Esperando material',buckets[0].length],['Urgentes',unfinished.filter(urgent).length]].forEach(([name,count])=>{const k=el('div',name,'pl-kpi');k.prepend(el('b',count));kpis.append(k)});
grid.replaceChildren();lanes.forEach((list,i)=>{const lane=el('div',null,'pl-lane');lane.style.borderColor=colors[i%colors.length];lane.append(el('h2',labels[i]+' · '+list.length));if(!list.length)lane.append(el('small','Sin pedidos'));list.sort((a,b)=>Number(urgent(b))-Number(urgent(a))||String(a.order_date||a.created_at||'').localeCompare(String(b.order_date||b.created_at||''))).forEach(o=>{const card=el('article',null,'pl-card');card.append(el('strong',o.product_name||o.design||'Pedido'),el('p',[o.order_number,o.customer_name].filter(Boolean).join(' · ')),el('p',[o.quantity!=null?o.quantity+' ud.':'',o.size,o.color].filter(Boolean).join(' · ')),el('small',o.production_notes||''));if(urgent(o)){card.style.border='2px solid #f87171';card.prepend(el('p',lateDesign(o)?'⚠ Plazo de diseño vencido':'⚠ Urgente'))}card.append(el('small',machine(o)+' · '+stage(o)+' · '+age(o)+' días desde pedido'));if(state.editing){card.append(selectField(machines,machine(o),'Estación de trabajo',v=>setPlan(o.id,'machine',v)),selectField(['Normal','Urgente'],state.plan[o.id]?.priority||'Normal','Prioridad',v=>setPlan(o.id,'priority',v)))}lane.append(card)});grid.append(lane)})}
async function load(){if(active!==state||state.busy)return;if(!root.isConnected){close();return}state.busy=true;try{const client=window.supabaseClient;const session=await client.auth.getSession();if(!session.data.session){close();return}const result=await client.from('orders').select('id,order_number,customer_name,product_name,design,quantity,size,color,status,production_status,design_approval_status,dtf_status,production_notes,order_date,created_at,design_due_date');if(active!==state)return;if(result.error)throw result.error;const rows=result.data||[];const ids=new Set(rows.filter(o=>!['cancelado','entregado','enviado'].includes(norm(o.status))&&!['entregado','enviado','terminado'].includes(norm(o.production_status))&&norm(o.status)!=='terminado').map(o=>o.id));if(state.seen&&[...ids].some(id=>!state.seen.has(id)))beep();state.seen=ids;render(rows);state.last=new Date();info.textContent='Actualizado: '+state.last.toLocaleTimeString('es-ES')+' · Actualización cada 15 s · Pedidos reales de Gestión'}catch(e){if(active===state)info.textContent='No se pudo actualizar. '+(state.last?'Última lectura: '+state.last.toLocaleTimeString('es-ES'):'Sin datos confirmados')+' · Reintentando cada 15 s.'}finally{state.busy=false}}
refresh.onclick=load;state.timer=setInterval(load,15000);load();
}
window.aihxoProductionLive=openMonitor;
window.produccionView=async function(c){await original.apply(this,arguments);if(!c||!c.isConnected||c.querySelector('[data-production-live]'))return;const section=c.querySelector('.section')||c;const b=el('button','▣ Production Live','secondary');b.type='button';b.dataset.productionLive='1';b.onclick=openMonitor;section.append(b)};
})();