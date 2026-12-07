/* AIHXO · Captura rápida local, sin movimientos de stock. */
(function(){
'use strict';
const key='aihxo.quickorders.v1';
const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch(e){throw Error('No se pudieron leer los prepedidos')}};
const write=a=>localStorage.setItem(key,JSON.stringify(a));
const el=(tag,txt)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;return n};
const button=(txt,fn)=>{const b=el('button',txt);b.type='button';b.className='secondary';b.onclick=fn;return b};
const refresh=()=>{const b=document.getElementById('quick-orders-button');if(b){try{b.textContent='⚡ Pedido rápido ('+read().filter(x=>!x.done).length+')'}catch(e){b.textContent='⚡ Pedido rápido'}}};
function open(edit){
if(!document.getElementById('nav'))return;
document.getElementById('quick-orders-panel')?.remove();
const p=el('section');p.id='quick-orders-panel';p.style.cssText='position:fixed;inset:0;z-index:2147483500;background:#07152f;color:white;overflow:auto;padding:20px;padding-bottom:calc(30px + env(safe-area-inset-bottom));font:16px system-ui';
const wrap=el('div');wrap.style.cssText='max-width:640px;margin:auto';p.append(wrap);document.body.append(p);
wrap.append(button('Cerrar',()=>p.remove()),el('h2','⚡ Pedidos rápidos'),el('p','Solo necesitas escribir o dictar el encargo. Los datos se guardan en este dispositivo.'));
const form=el('form');form.style.cssText='display:grid;gap:12px';wrap.append(form);
function field(name,label,type,value){const l=el('label',label);l.style.cssText='display:grid;gap:5px';const x=el(type==='textarea'?'textarea':'input');x.name=name;if(type!=='textarea')x.type=type;else x.rows=4;x.value=value||'';x.style.cssText='width:100%;box-sizing:border-box;padding:12px;border:1px solid #aeb8c7;border-radius:8px;background:white;color:#111;font:16px system-ui';l.append(x);form.append(l);return x}
const desc=field('description','¿Qué te han pedido? *','textarea',edit?.description);desc.required=true;
field('customer','Cliente (opcional)','text',edit?.customer);field('contact','Contacto (opcional)','tel',edit?.contact);const price=field('price','Precio total acordado (€)','number',edit?.price);price.min='0';price.step='.01';field('due','Fecha de entrega','date',edit?.due);
const status=el('p');status.setAttribute('role','status');
const save=el('button','Guardar prepedido');save.type='submit';save.className='primary';save.style.cssText='padding:16px;font-weight:bold';form.append(save,status);
form.onsubmit=e=>{e.preventDefault();const f=new FormData(form);const description=String(f.get('description')).trim();if(!description){status.textContent='Escribe el encargo.';return}try{const a=read();const item={id:edit?.id||crypto.randomUUID(),created:edit?.created||new Date().toISOString(),description,customer:String(f.get('customer')).trim(),contact:String(f.get('contact')).trim(),price:String(f.get('price')),due:String(f.get('due')),done:false};write([item,...a.filter(x=>x.id!==item.id)]);refresh();open();}catch(err){status.textContent='No guardado: '+err.message}};
wrap.append(el('h3','Pendientes'));
let list;try{list=read().filter(x=>!x.done)}catch(e){wrap.append(el('p',e.message));return}
if(!list.length)wrap.append(el('p','No hay prepedidos pendientes.'));
for(const x of list){const card=el('article');card.style.cssText='border:1px solid #718096;border-radius:12px;padding:12px;margin:12px 0;display:grid;gap:8px';card.append(el('strong',x.customer||'Cliente sin identificar'),el('div',x.description),el('small',new Date(x.created).toLocaleString('es-ES')+(x.price!==''?' · '+x.price+' €':'')+(x.due?' · Entrega '+x.due:'')));
const actions=el('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
actions.append(button('Editar',()=>open(x)),button('Pasar a pedido',async()=>{if(typeof window.nuevoPedidoPersonalizado!=='function'){alert('El formulario de pedidos no está disponible.');return}try{await window.nuevoPedidoPersonalizado();const f=document.getElementById('customOrderForm');if(!f)throw Error('No se abrió el pedido');const values={coCustomer:x.customer,coContact:x.contact,coBrief:x.description+(x.price!==''?'\nPrecio total acordado: '+x.price+' €':''),coDue:x.due};for(const [id,v] of Object.entries(values)){const input=document.getElementById(id);if(input)input.value=v||''}p.remove();const note=el('p','Prepedido trasladado. Completa los artículos y guarda el pedido. Después marca el prepedido como formalizado.');note.style.cssText='color:#946200;font-weight:bold';f.prepend(note);}catch(e){alert(e.message)}}),button('Marcar formalizado',()=>{if(!confirm('¿El pedido oficial ya está guardado?'))return;try{write(read().map(y=>y.id===x.id?{...y,done:true}:y));refresh();open()}catch(e){alert(e.message)}}),button('Eliminar',()=>{if(!confirm('¿Eliminar este prepedido?'))return;try{write(read().filter(y=>y.id!==x.id));refresh();open()}catch(e){alert(e.message)}}));card.append(actions);wrap.append(card)}
}
function inject(){const nav=document.getElementById('nav');if(!nav||document.getElementById('quick-orders-button'))return;const b=button('⚡ Pedido rápido',()=>open());b.id='quick-orders-button';nav.prepend(b);refresh()}
new MutationObserver(inject).observe(document.documentElement,{childList:true,subtree:true});inject();
})();