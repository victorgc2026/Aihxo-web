/* =========================================================
   AIHXO · STOCK DE CAMISETAS BASE
   ========================================================= */

window.renderStockCamisetas = async function () {

  const app = document.getElementById("view");

  app.innerHTML = `
    <div style="padding:16px;max-width:1100px;margin:auto">

      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:10px;
        margin-bottom:18px;
        flex-wrap:wrap;
      ">
        <div>
          <h2 style="margin:0">📦 Stock de artículos base</h2>
          <div style="opacity:.7;margin-top:4px">
            Inventario de artículos base
          </div>
        </div>

        <button onclick="mostrarNuevaCamiseta()">
          ＋ Nueva camiseta
        </button>
      </div>

      <div id="resumenStockCamisetas"
           style="
             display:grid;
             grid-template-columns:repeat(2,1fr);
             gap:8px;
             margin-bottom:15px;
           ">
      </div>

      <div style="
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
        gap:8px;
        margin-bottom:15px;
      ">
        <select id="filtroFamiliaArticulos" onchange="cargarStockCamisetas()">
          <option value="">Todas las familias</option>
          <option value="Camiseta">Camiseta</option><option value="Sudadera">Sudadera</option><option value="Taza">Taza</option><option value="Balón">Balón</option><option value="Bola de Navidad">Bola de Navidad</option><option value="Paraguas">Paraguas</option><option value="Puzle">Puzle</option><option value="Cojín">Cojín</option><option value="Botella">Botella</option><option value="Termo">Termo</option><option value="Tote bag">Tote bag</option><option value="Polo">Polo</option><option value="Otro">Otro</option>
        </select>
        <select id="filtroModeloCamisetas"
                onchange="cargarStockCamisetas()">
          <option value="">Todos los modelos</option>
        </select>

        <select id="filtroColorCamisetas"
                onchange="cargarStockCamisetas()">
          <option value="">Todos los colores</option>
        </select>

        <select id="filtroTallaCamisetas"
                onchange="cargarStockCamisetas()">
          <option value="">Todas las tallas / medidas</option>
        </select>
      </div>

      <div id="listaStockCamisetas">
        Cargando stock...
      </div>

      <div style="margin-top:20px">
        <button onclick="setView('stock')">← Stock</button>
      </div>

    </div>
  `;

  await cargarFiltrosCamisetas();
  await cargarStockCamisetas();
};


/* =========================================================
   CARGAR STOCK
   ========================================================= */

window.cargarStockCamisetas = async function () {

  const contenedor = document.getElementById("listaStockCamisetas");
  if (!contenedor) return;

  const modelo =
    document.getElementById("filtroModeloCamisetas")?.value || "";

  const color =
    document.getElementById("filtroColorCamisetas")?.value || "";

  const talla =
    document.getElementById("filtroTallaCamisetas")?.value || "";

  let consulta = supabaseClient
    .from("base_stock_items")
    .select("*")
    .eq("active", true)
    .order("color")
    .order("size");

  const family=document.getElementById("filtroFamiliaArticulos")?.value||"";
  if(family) consulta=consulta.eq("garment_type",family);
  if (modelo) consulta = consulta.eq("supplier_model", modelo);
  if (color) consulta = consulta.eq("color", color);
  if (talla) consulta = consulta.eq("size", talla);

  const { data, error } = await consulta;

  if (error) {
    console.error(error);
    contenedor.innerHTML =
      `<div style="padding:15px">Error cargando el stock.</div>`;
    return;
  }

  const items = data || [];

  pintarResumenCamisetas(items);

  if (!items.length) {
    contenedor.innerHTML = `
      <div style="
        padding:30px 15px;
        text-align:center;
        opacity:.7;
        border:1px solid rgba(255,255,255,.12);
        border-radius:14px;
      ">
        Todavía no hay artículos registrados.<br><br>
        Pulsa <b>＋ Nueva camiseta</b>.
      </div>
    `;
    return;
  }

  contenedor.innerHTML = items.map(item => {

    const stock = Number(item.quantity || 0);
    const pending=(typeof orders!=='undefined'?orders:[]).filter(o=>!o.base_stock_allocated&&!['cancelado','entregado','enviado'].includes(String(o.status||'').toLowerCase())).reduce((sum,o)=>sum+(o.order_lines||[]).filter(l=>l.item_id===item.id).reduce((a,l)=>a+Math.max(0,Number(l.quantity||0)-Number(l.allocated_quantity??(l.allocated?l.quantity:0))),0),0);
    const minimo = Number(item.min_stock ?? 3);

    let estado = "🟢";
    let textoEstado = "Stock correcto";

    if (stock === 0) {
      estado = "🔴";
      textoEstado = "Sin stock";
    } else if (stock <= minimo) {
      estado = "🟠";
      textoEstado = "Stock bajo";
    }

    return `
      <div style="
        border:1px solid rgba(255,255,255,.12);
        border-radius:16px;
        padding:14px;
        margin-bottom:10px;
      ">

        <div style="
          display:flex;
          justify-content:space-between;
          gap:10px;
          align-items:flex-start;
        ">

          <div>
            <div style="font-weight:800;font-size:17px">
              ${escapeStock(item.garment_type || "Camiseta")}
              · ${escapeStock(item.color)}
              · ${escapeStock(item.size)}
            </div>

            <div style="opacity:.7;margin-top:4px">
              ${escapeStock(item.supplier || "Sin proveedor")}
              ${item.supplier_model
                ? " · " + escapeStock(item.supplier_model)
                : ""}
            </div>

            <div style="opacity:.7;margin-top:3px">
              ${escapeStock(item.audience || "Unisex")}${pending?` · <b>${pending} pendientes para pedidos</b>`:""}
            </div>
          </div>

          <div style="text-align:right">
            <div style="font-size:27px;font-weight:900">
              ${estado} ${stock}
            </div>

            <div style="font-size:12px;opacity:.7">
              ${textoEstado}
            </div>
          </div>

        </div>

        <div style="
          display:grid;
          grid-template-columns:1fr 1fr;
          gap:7px;
          margin-top:14px;
        ">

          <button onclick="movimientoCamiseta(
            '${item.id}',
            'entrada',
            ${stock}
          )">
            ＋ Entrada
          </button>

          <button onclick="movimientoCamiseta(
            '${item.id}',
            'salida',
            ${stock}
          )">
            − Salida
          </button>

          <button onclick="ajustarCamiseta(
            '${item.id}',
            ${stock}
          )">
            Ajustar
          </button>

          <button onclick="editarCamiseta('${item.id}')">
  ✏️ Editar
</button>
<button onclick="eliminarCamiseta('${item.id}')">
  🗑️ Eliminar
</button>
<button
  onclick="verHistorialCamiseta('${item.id}')"
  style="grid-column:1 / -1"
>
  📋 Historial
</button>
        </div>

      </div>
    `;
  }).join("");
};


/* =========================================================
   RESUMEN
   ========================================================= */

window.pintarResumenCamisetas = function (items) {

  const el = document.getElementById("resumenStockCamisetas");
  if (!el) return;

  const total =
    items.reduce((s, x) => s + Number(x.quantity || 0), 0);

  const sinStock =
    items.filter(x => Number(x.quantity || 0) === 0).length;

  const bajo =
    items.filter(x =>
      Number(x.quantity || 0) > 0 &&
      Number(x.quantity || 0) <= Number(x.min_stock ?? 3)
    ).length;

const valorStock = items.reduce(
  (s, x) =>
    s +
    Number(x.quantity || 0) *
    Number(x.unit_cost || 0),
  0
);
   
 el.innerHTML = `
  ${tarjetaResumenStock("Unidades", total)}
  ${tarjetaResumenStock("Stock bajo", bajo)}
  ${tarjetaResumenStock("Agotadas", sinStock)}
  ${tarjetaResumenStock(
    "Valor stock",
    valorStock.toLocaleString("es-ES", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + " €"
  )}
`; 
};


function tarjetaResumenStock(titulo, numero) {
  return `
    <div style="
      border:1px solid rgba(255,255,255,.12);
      border-radius:13px;
      padding:11px 8px;
      text-align:center;
    ">
      <div style="font-size:22px;font-weight:900">
        ${numero}
      </div>
      <div style="font-size:11px;opacity:.7">
        ${titulo}
      </div>
    </div>
  `;
}


/* =========================================================
   NUEVA CAMISETA
   ========================================================= */

window.mostrarNuevaCamiseta = function () {

  const drawer = document.getElementById("drawer");
  const body = document.getElementById("drawerBody");

  if (!drawer || !body) {
    alert("No se pudo abrir el formulario.");
    return;
  }

  drawer.classList.remove("hidden");

  body.innerHTML = `
    <h2>👕 Nueva camiseta base</h2>

    <div class="muted" style="margin-bottom:18px">
      Añade una referencia de stock por modelo, color y talla.
    </div>

    <form id="formNuevaCamiseta" class="form">

      <div class="field">
        <label>Proveedor</label>
        <input
          name="supplier"
          placeholder="Ej. Mukua"
          required
        >
      </div>

      <div class="field">
        <label>Modelo del proveedor</label>
        <input
          name="supplier_model"
          placeholder="Ej. Melbourne Kids"
          required
        >
      </div>

      <div class="field">
        <label>Tipo de prenda</label>
        <select name="garment_type">
          <option value="Camiseta">Camiseta</option>
          <option value="Sudadera">Sudadera</option>
          <option value="Polo">Polo</option>
          <option value="Taza">Taza</option>
          <option value="Balón">Balón</option>
          <option value="Bola de Navidad">Bola de Navidad</option>
          <option value="Paraguas">Paraguas</option>
          <option value="Puzle">Puzle</option>
          <option value="Cojín">Cojín</option>
          <option value="Botella">Botella</option>
          <option value="Termo">Termo</option>
          <option value="Tote bag">Tote bag</option>
          <option value="Otro">Otro</option>
        </select>
      </div>

      <div class="field">
  <label>Público</label>
  <select
    name="audience"
    onchange="actualizarTallasPorPublico(this.value)"
  >
    <option value="Niño">Niño</option>
    <option value="Adulto">Adulto</option>
    <option value="Unisex">Unisex</option>
  </select>
</div>

     <div class="field">
  <label>Color</label>
  <select name="color" required>
    <option value="">Selecciona color</option>
    <option value="Blanco">Blanco</option>
    <option value="Negro">Negro</option>
    <option value="Arena">Arena</option>
    <option value="Dark Grey">Dark Grey</option>
    <option value="Lila">Lila</option>
    <option value="Azul Marino">Azul Marino</option>
    <option value="Verde Agua">Verde Agua</option>
    
  </select>
</div>

<div class="field">
  <label>Tallas y stock inicial</label>

  <div style="
    display:grid;
    grid-template-columns:1fr 90px;
    gap:8px;
    align-items:center;
  ">

    <div style="font-size:13px;opacity:.7">Talla</div>
    <div style="font-size:13px;opacity:.7">Unidades</div>

    <input name="size_1" placeholder="5/6">
    <input name="qty_1" type="number" min="0" step="1" value="0">

    <input name="size_2" placeholder="7/8">
    <input name="qty_2" type="number" min="0" step="1" value="0">

    <input name="size_3" placeholder="9/11">
    <input name="qty_3" type="number" min="0" step="1" value="0">

    <input name="size_4" placeholder="12/13">
    <input name="qty_4" type="number" min="0" step="1" value="0">

    <input name="size_5" placeholder="Otra talla">
    <input name="qty_5" type="number" min="0" step="1" value="0">

  </div>
</div>

<div class="field">
  <label>Stock mínimo por talla</label>
  <input
    name="min_stock"
    type="number"
    min="0"
    step="1"
    value="3"
    required
  >
</div>
      <div class="field">
        <label>Coste unitario €</label>
        <input
          name="unit_cost"
          type="number"
          min="0"
          step="0.01"
          placeholder="Ej. 3.50"
          value="0"
        >
      </div>

      <div class="field">
        <label>Notas</label>
        <textarea
          name="notes"
          rows="3"
          placeholder="Referencia, detalles del proveedor, etc."
        ></textarea>
      </div>

      <button class="primary" type="submit">
        Guardar camiseta
      </button>

      <button
        class="secondary"
        type="button"
        onclick="closeDrawer()"
      >
        Cancelar
      </button>

    </form>
  `;

  document.getElementById("formNuevaCamiseta").onsubmit =
    guardarNuevaCamiseta;
     actualizarTallasPorPublico("Niño");
};


async function guardarNuevaCamiseta(e) {

  e.preventDefault();

  const form = new FormData(e.target);

  const minimo = Number(form.get("min_stock"));
  const coste = Number(form.get("unit_cost") || 0);

  if (!Number.isInteger(minimo) || minimo < 0) {
    alert("El stock mínimo no es válido.");
    return;
  }

  if (coste < 0) {
    alert("El coste no es válido.");
    return;
  }

  const tallas = [];

  for (let i = 1; i <= 5; i++) {

    const talla = String(form.get(`size_${i}`) || "").trim();
    const cantidadTexto = form.get(`qty_${i}`);

    if (!talla) continue;

    const cantidad = Number(cantidadTexto || 0);

    if (!Number.isInteger(cantidad) || cantidad < 0) {
      alert(`El stock de la talla ${talla} no es válido.`);
      return;
    }

    tallas.push({
      talla,
      cantidad
    });
  }

  if (!tallas.length) {
    alert("Introduce al menos una talla.");
    return;
  }

  const proveedor =
    String(form.get("supplier") || "").trim();

  const modelo =
    String(form.get("supplier_model") || "").trim();

  const tipo =
    String(form.get("garment_type") || "Camiseta").trim();

  const publico =
    String(form.get("audience") || "Unisex").trim();

  const color =
    String(form.get("color") || "").trim();

  const notas =
    String(form.get("notes") || "").trim();

  const nuevas = tallas.map(x => ({
    garment_type: tipo,
    supplier: proveedor,
    supplier_model: modelo,
    audience: publico,
    color: color,
    size: x.talla,
    quantity: x.cantidad,
    min_stock: minimo,
    unit_cost: coste,
    notes: notas
  }));

  const { data, error } = await supabaseClient
    .from("base_stock_items")
    .insert(nuevas)
    .select();

  if (error) {

    if (error.code === "23505") {
      alert(
        "Alguna de esas tallas ya existe para ese proveedor, modelo y color."
      );
    } else {
      console.error(error);
      alert("No se pudieron guardar las camisetas.");
    }

    return;
  }

  for (const item of (data || [])) {

    const cantidad = Number(item.quantity || 0);

    if (cantidad > 0) {
      await guardarMovimientoCamiseta(
        item.id,
        "entrada",
        cantidad,
        0,
        cantidad,
        "Stock inicial"
      );
    }
  }

  closeDrawer();

  await cargarFiltrosCamisetas();
  await cargarStockCamisetas();

  toast(
    tallas.length === 1
      ? "Camiseta añadida"
      : `${tallas.length} tallas añadidas`
  );
}
/* =========================================================
   EDITAR CAMISETA
   ========================================================= */

window.editarCamiseta = async function (id) {

  const { data: item, error } = await supabaseClient
    .from("base_stock_items")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !item) {
    console.error(error);
    alert("No se pudo cargar la ficha.");
    return;
  }

  const drawer = document.getElementById("drawer");
const body = document.getElementById("drawerBody");

if (!drawer || !body) {
  alert("No se pudo abrir la ficha.");
  return;
}

drawer.classList.remove("hidden");

  document.getElementById("drawerBody").innerHTML = `
    <h2 style="margin-top:0">✏️ Editar camiseta base</h2>

    <form id="formEditarCamiseta">

      <div class="field">
        <label>Proveedor</label>
        <input
          name="supplier"
          value="${escapeStock(item.supplier)}"
          required
        >
      </div>

      <div class="field">
        <label>Modelo del proveedor</label>
        <input
          name="supplier_model"
          value="${escapeStock(item.supplier_model)}"
          required
        >
      </div>

      <div class="field">
        <label>Tipo de prenda</label>
        <select name="garment_type">
          <option value="Camiseta">Camiseta</option>
          <option value="Sudadera">Sudadera</option>
          <option value="Polo">Polo</option>
          <option value="Taza">Taza</option>
          <option value="Balón">Balón</option>
          <option value="Bola de Navidad">Bola de Navidad</option>
          <option value="Paraguas">Paraguas</option>
          <option value="Puzle">Puzle</option>
          <option value="Cojín">Cojín</option>
          <option value="Botella">Botella</option>
          <option value="Termo">Termo</option>
          <option value="Tote bag">Tote bag</option>
          <option value="Otro">Otro</option>
        </select>
      </div>

      <div class="field">
        <label>Público</label>
        <select name="audience">
          <option value="Niño">Niño</option>
          <option value="Adulto">Adulto</option>
          <option value="Unisex">Unisex</option>
        </select>
      </div>

     <div class="field">
  <label>Color</label>
  <select name="color" required>
    <option value="Blanco" ${item.color === 'Blanco' ? 'selected' : ''}>Blanco</option>
    <option value="Negro" ${item.color === 'Negro' ? 'selected' : ''}>Negro</option>
    <option value="Arena" ${item.color === 'Arena' ? 'selected' : ''}>Arena</option>
    <option value="Dark Grey" ${item.color === 'Dark Grey' ? 'selected' : ''}>Dark Grey</option>
    <option value="Lila" ${item.color === 'Lila' ? 'selected' : ''}>Lila</option>
    <option value="Azul Marino" ${item.color === 'Azul Marino' ? 'selected' : ''}>Azul Marino</option>
    <option value="Verde Agua" ${item.color === 'Verde Agua' ? 'selected' : ''}>Verde Agua</option>
    
  </select>
</div>

      <div class="field">
        <label>Talla</label>
        <input
          name="size"
          value="${escapeStock(item.size)}"
          required
        >
      </div>

      <div class="field">
        <label>Stock mínimo</label>
        <input
          name="min_stock"
          type="number"
          min="0"
          step="1"
          value="${Number(item.min_stock ?? 3)}"
          required
        >
      </div>

      <div class="field">
        <label>Coste unitario €</label>
        <input
          name="unit_cost"
          type="number"
          min="0"
          step="0.01"
          value="${Number(item.unit_cost || 0)}"
        >
      </div>

      <div class="field">
        <label>Notas</label>
        <textarea
          name="notes"
          rows="3"
        >${escapeStock(item.notes || "")}</textarea>
      </div>

      <button class="primary" type="submit">
        Guardar cambios
      </button>

      <button
        class="secondary"
        type="button"
        onclick="closeDrawer()"
      >
        Cancelar
      </button>

    </form>
  `;

  const formulario =
    document.getElementById("formEditarCamiseta");

  if (![...formulario.elements.garment_type.options].some(o=>o.value===item.garment_type) && item.garment_type) formulario.elements.garment_type.add(new Option(item.garment_type,item.garment_type));
  formulario.elements.garment_type.value = item.garment_type || "Camiseta";

  if (![...formulario.elements.color.options].some(o=>o.value===item.color) && item.color) formulario.elements.color.add(new Option(item.color,item.color));
  formulario.elements.color.value=item.color;
  formulario.elements.audience.value =
    item.audience || "Unisex";

  formulario.onsubmit = function (e) {
    guardarEdicionCamiseta(e, id);
  };
};

async function guardarEdicionCamiseta(e, id) {

  e.preventDefault();

  const form = new FormData(e.target);

  const minimo = Number(form.get("min_stock"));
  const coste = Number(form.get("unit_cost") || 0);

  if (!Number.isInteger(minimo) || minimo < 0) {
    alert("El stock mínimo no es válido.");
    return;
  }

  if (coste < 0) {
    alert("El coste no es válido.");
    return;
  }

  const cambios = {
    supplier:
      String(form.get("supplier") || "").trim(),

    supplier_model:
      String(form.get("supplier_model") || "").trim(),

    garment_type:
      String(form.get("garment_type") || "Camiseta").trim(),

    audience:
      String(form.get("audience") || "Unisex").trim(),

    color:
      String(form.get("color") || "").trim(),

    size:
      String(form.get("size") || "").trim(),

    min_stock: minimo,

    unit_cost: coste,

    notes:
      String(form.get("notes") || "").trim()
  };

  if (!cambios.color || !cambios.size) {
    alert("Color y talla son obligatorios.");
    return;
  }

  const { error } = await supabaseClient
    .from("base_stock_items")
    .update(cambios)
    .eq("id", id);

  if (error) {

    if (error.code === "23505") {
      alert(
        "Ya existe una ficha con ese proveedor, modelo, público, color y talla."
      );
    } else {
      console.error(error);
      alert("No se pudieron guardar los cambios.");
    }

    return;
  }

  closeDrawer();

  await cargarFiltrosCamisetas();
  await cargarStockCamisetas();

  toast("Ficha actualizada");
}
/* =========================================================
   ENTRADAS Y SALIDAS
   ========================================================= */

window.movimientoCamiseta = async function (
  id,
  tipo,
  stockActual
) {

  const texto = prompt(
    tipo === "entrada"
      ? "¿Cuántas camisetas entran?"
      : "¿Cuántas camisetas salen?"
  );

  if (texto === null) return;

  const cantidad = Number(texto);

  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    alert("Introduce una cantidad válida.");
    return;
  }

  let nuevoStock;

  if (tipo === "entrada") {
    nuevoStock = stockActual + cantidad;
  } else {
    nuevoStock = stockActual - cantidad;
  }

  if (nuevoStock < 0) {
    alert("No hay suficientes camisetas en stock.");
    return;
  }

  const motivo =
    prompt(
      tipo === "entrada"
        ? "Motivo / compra (opcional):"
        : "Motivo de salida (opcional):",
      tipo === "entrada"
        ? "Compra a proveedor"
        : "Uso en pedido"
    ) || "";

  const { error } = await supabaseClient
    .from("base_stock_items")
    .update({
      quantity: nuevoStock,
      updated_at: new Date().toISOString()
    })
    .eq("id", id);

  if (error) {
    console.error(error);
    alert("No se pudo actualizar el stock.");
    return;
  }

  await guardarMovimientoCamiseta(
    id,
    tipo,
    tipo === "entrada" ? cantidad : -cantidad,
    stockActual,
    nuevoStock,
    motivo
  );

  await cargarStockCamisetas();
};


/* =========================================================
   AJUSTE MANUAL
   ========================================================= */

window.ajustarCamiseta = async function (
  id,
  stockActual
) {

  const texto = prompt(
    "Stock real contado:",
    String(stockActual)
  );

  if (texto === null) return;

  const nuevoStock = Number(texto);

  if (!Number.isInteger(nuevoStock) || nuevoStock < 0) {
    alert("Introduce un stock válido.");
    return;
  }

  if (nuevoStock === stockActual) return;

  const motivo =
    prompt(
      "Motivo del ajuste:",
      "Recuento manual"
    ) || "Recuento manual";

  const { error } = await supabaseClient
    .from("base_stock_items")
    .update({
      quantity: nuevoStock,
      updated_at: new Date().toISOString()
    })
    .eq("id", id);

  if (error) {
    console.error(error);
    alert("No se pudo ajustar el stock.");
    return;
  }

  await guardarMovimientoCamiseta(
    id,
    "ajuste",
    nuevoStock - stockActual,
    stockActual,
    nuevoStock,
    motivo
  );

  await cargarStockCamisetas();
};


/* =========================================================
   HISTORIAL
   ========================================================= */

async function guardarMovimientoCamiseta(
  itemId,
  tipo,
  diferencia,
  anterior,
  nuevo,
  motivo
) {

  const { error } = await supabaseClient
    .from("base_stock_movements")
    .insert({
      item_id: itemId,
      movement_type: tipo,
      quantity_delta: diferencia,
      previous_quantity: anterior,
      new_quantity: nuevo,
      reason: motivo || ""
    });

  if (error) {
    console.error(
      "Error guardando movimiento de stock:",
      error
    );
  }
}
/* =========================================================
   HISTORIAL DE MOVIMIENTOS
   ========================================================= */

window.verHistorialCamiseta = async function (id) {

  const drawer = document.getElementById("drawer");
  const body = document.getElementById("drawerBody");

  if (!drawer || !body) {
    alert("No se pudo abrir el historial.");
    return;
  }

  const { data: item, error: errorItem } = await supabaseClient
    .from("base_stock_items")
    .select("*")
    .eq("id", id)
    .single();

  if (errorItem || !item) {
    console.error(errorItem);
    alert("No se pudo cargar la camiseta.");
    return;
  }

  const { data: movimientos, error } = await supabaseClient
    .from("base_stock_movements")
    .select("*")
    .eq("item_id", id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    alert("No se pudo cargar el historial.");
    return;
  }

  drawer.classList.remove("hidden");

  const lista = (movimientos || []).map(mov => {

    const fecha = new Date(mov.created_at)
      .toLocaleString("es-ES");

    let icono = "🔄";
    let tipo = "Ajuste";

    if (mov.movement_type === "entrada") {
      icono = "🟢";
      tipo = "Entrada";
    }

    if (mov.movement_type === "salida") {
      icono = "🔴";
      tipo = "Salida";
    }

    const diferencia = Number(mov.quantity_delta || 0);

    return `
      <div style="
        border:1px solid rgba(255,255,255,.12);
        border-radius:14px;
        padding:12px;
        margin-bottom:10px;
      ">

        <div style="
          display:flex;
          justify-content:space-between;
          gap:10px;
        ">
          <strong>
            ${icono} ${tipo}
          </strong>

          <span style="font-weight:800">
            ${diferencia > 0 ? "+" : ""}${diferencia}
          </span>
        </div>

        <div style="
          margin-top:6px;
          font-size:13px;
          opacity:.75;
        ">
          ${escapeStock(fecha)}
        </div>

        <div style="
          margin-top:6px;
          font-size:14px;
        ">
          Stock:
          ${Number(mov.previous_quantity || 0)}
          →
          <strong>${Number(mov.new_quantity || 0)}</strong>
        </div>

        ${
          mov.reason
            ? `
              <div style="
                margin-top:6px;
                font-size:13px;
                opacity:.8;
              ">
                ${escapeStock(mov.reason)}
              </div>
            `
            : ""
        }

      </div>
    `;
  }).join("");

  body.innerHTML = `
    <h2 style="margin-top:0">
      📋 Historial
    </h2>

    <div style="
      margin-bottom:18px;
      opacity:.8;
    ">
      ${escapeStock(item.garment_type || "Camiseta")}
      · ${escapeStock(item.color)}
      · ${escapeStock(item.size)}
    </div>

    ${
      lista ||
      `
        <div style="
          padding:20px;
          text-align:center;
          opacity:.7;
        ">
          Todavía no hay movimientos registrados.
        </div>
      `
    }

    <button
      class="secondary"
      type="button"
      onclick="closeDrawer()"
      style="margin-top:10px"
    >
      Cerrar
    </button>
  `;
};

/* =========================================================
   FILTROS
   ========================================================= */

window.cargarFiltrosCamisetas = async function () {

  const modeloActual =
    document.getElementById("filtroModeloCamisetas")?.value || "";
  const colorActual =
    document.getElementById("filtroColorCamisetas")?.value || "";
  const tallaActual =
    document.getElementById("filtroTallaCamisetas")?.value || "";

  const { data, error } = await supabaseClient
    .from("base_stock_items")
    .select("supplier_model,color,size");

  if (error) return;

  const modelos = [
    ...new Set(
      (data || []).map(x => x.supplier_model).filter(Boolean)
    )
  ].sort((a,b) => String(a).localeCompare(String(b), "es", {sensitivity:"base"}));

  const colores = [
    ...new Set(
      (data || []).map(x => x.color).filter(Boolean)
    )
  ].sort((a,b) => String(a).localeCompare(String(b), "es", {sensitivity:"base"}));

  const tallas = [
    ...new Set(
      (data || []).map(x => x.size).filter(Boolean)
    )
  ];

  const filtroModelo =
    document.getElementById("filtroModeloCamisetas");

  const filtroColor =
    document.getElementById("filtroColorCamisetas");

  const filtroTalla =
    document.getElementById("filtroTallaCamisetas");

  if (filtroModelo) {
    filtroModelo.innerHTML =
      `<option value="">Todos los modelos</option>` +
      modelos.map(x =>
        `<option value="${escapeStock(x)}">
          ${escapeStock(x)}
        </option>`
      ).join("");
    filtroModelo.value = modeloActual;
  }

  if (filtroColor) {
    filtroColor.innerHTML =
      `<option value="">Todos los colores</option>` +
      colores.map(x =>
        `<option value="${escapeStock(x)}">
          ${escapeStock(x)}
        </option>`
      ).join("");
    filtroColor.value = colorActual;
  }

  if (filtroTalla) {
    filtroTalla.innerHTML =
      `<option value="">Todas las tallas</option>` +
      tallas.map(x =>
        `<option value="${escapeStock(x)}">
          ${escapeStock(x)}
        </option>`
      ).join("");
    filtroTalla.value = tallaActual;
  }
};

/* =========================================================
   TALLAS AUTOMÁTICAS SEGÚN PÚBLICO
   ========================================================= */

window.actualizarTallasPorPublico = function (publico) {

  const tallas =
    publico === "Niño"
      ? ["5/6", "7/8", "9/11", "12/13", ""]
      : ["S", "M", "L", "XL", "2XL"];

  for (let i = 1; i <= 5; i++) {

    const campo = document.querySelector(
      `[name="size_${i}"]`
    );

    if (!campo) continue;

    campo.value = tallas[i - 1];

    if (i === 5 && publico === "Niño") {
      campo.placeholder = "Otra talla";
    } else {
      campo.placeholder = "";
    }
  }
};
/* =========================================================
   SEGURIDAD TEXTO
   ========================================================= */

function escapeStock(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
window.eliminarCamiseta = async function (id) {

  const { data, error } = await supabaseClient
    .from('base_stock_items')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    alert('No se pudo cargar la ficha.');
    return;
  }

  const stock = Number(data.quantity || 0);

  if (stock > 0) {
    alert(
      `No puedes eliminar esta ficha porque todavía tiene ${stock} unidades en stock.`
    );
    return;
  }

  const confirmar = confirm(
    `¿Eliminar esta ficha?\n\n` +
    `${data.supplier || ''} · ${data.supplier_model || ''}\n` +
    `${data.size || ''} · ${data.color || ''}\n\n` +
    `Esta acción no se puede deshacer.`
  );

  if (!confirmar) return;

  const { error: deleteError } = await supabaseClient
    .from('base_stock_items')
    .delete()
    .eq('id', id);

  if (deleteError) {
    alert('No se pudo eliminar la ficha.');
    return;
  }

  await cargarStockCamisetas();
};
