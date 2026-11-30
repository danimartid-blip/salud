// Lista del súper: lo que falta comprar, conectado con la Despensa.
// Sub-pestaña "Lista del súper" de Nutrición.
//
// Pestaña "Compras" (la escriben la app y la skill):
//   id | item | cantidad | unidad | lugar | grupo | estado | agregado | comprado | nota
//   id: "cp" + código. lugar: pasillo del súper (PASILLOS). estado: Pendiente | Comprado.
// La app nunca reescribe la pestaña: agrega filas, cambia celdas de una fila
// (buscándola por id al momento de escribir) y deja en blanco las que se borran.
// Un ítem se cruza con la Despensa por el nombre exacto (sin tildes ni mayúsculas).
// Es opcional, como Despensa. Usa enCola y filaDeId de despensa.js, y los helpers
// de app.js recién al ejecutarse.

const PASILLOS = ["Lácteos", "Carnes", "Frutas y verduras", "Abarrotes", "Congelados"];
const COLS_COMPRAS = ["id", "item", "cantidad", "unidad", "lugar", "grupo", "estado", "agregado", "comprado", "nota"];
const COLS_DESPENSA = ["id", "alimento", "cantidad", "unidad", "lugar", "grupo", "actualizado", "nota"];
const GUARDA_EN = { Abarrotes: "Despensa", Congelados: "Congelador" }; // el resto, al Refri

const codigo = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const llano = (s) => norm(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
const aNumero = (s) => num(String(s ?? "").trim().replace(",", "."));
const comprado = (c) => norm(c.estado) === "comprado";
const pendientesSuper = () => D.compras.filter((c) => !comprado(c));
const enDespensaPorNombre = (n) => {
  const iguales = D.despensa.filter((p) => llano(p.alimento) === llano(n));
  return iguales.find(hayDe) || iguales[0] || null;
};

/** Lo que cada celular decidió no ver (comprados limpiados, sugerencias rechazadas). */
function ocultos(clave, agregar) {
  const k = `salud_${clave}_${window.APP_CONFIG?.SPREADSHEET_ID || ""}`;
  try {
    const set = new Set(JSON.parse(localStorage.getItem(k) || "[]"));
    if (agregar) {
      agregar.forEach((x) => set.add(x));
      localStorage.setItem(k, JSON.stringify([...set].slice(-400)));
    }
    return set;
  } catch {
    return new Set(agregar || []);
  }
}

function pasilloDe(nombre, grupo, lugar) {
  const n = llano(nombre), g = norm(grupo);
  if (/papel|detergente|jabon/.test(n)) return "Abarrotes";
  if (/atun|jurel|huevo|lenteja|poroto|garbanzo|mani\b/.test(n)) return "Abarrotes";
  if (g === "lacteo" || /queso|quesillo|yogur|\bleche\b|mantequilla|\bcrema\b/.test(n)) return "Lácteos";
  if (g === "proteico" || /pollo|carne|pavo|cerdo|vacuno|pescado|salmon|posta/.test(n)) return "Carnes";
  if (norm(lugar) === "congelador" || /congelad/.test(n)) return "Congelados";
  if (g === "fruta" || g.startsWith("verdura") || /palta|limon|\bpapa|tomate|cilantro|lechuga/.test(n)) return "Frutas y verduras";
  return "Abarrotes";
}

const porReponer = (p) => /\breponer\b/i.test(String(p.nota ?? ""));
/** Lo que se acabó o está marcado para reponer, y todavía no está en la lista. */
function sugerenciasSuper() {
  const enLista = new Set(pendientesSuper().map((c) => llano(c.item)));
  const no = ocultos("super_no");
  return D.despensa.filter((p) => {
    const n = llano(p.alimento);
    if (hayDe(p) && !porReponer(p)) return false;
    if (enLista.has(n) || no.has(`${p.id}|${p.actualizado}`) || /sobrante/.test(n) || ajeno(p)) return false;
    if (!porReponer(p) && D.despensa.some((o) => o !== p && llano(o.alimento) === n && hayDe(o))) return false; // queda en otra fila
    enLista.add(n);
    return true;
  });
}

const cantidadTxt = (c) => [num(c.cantidad) != null ? fmt(num(c.cantidad)) : String(c.cantidad ?? ""), c.unidad].filter((x) => x !== "" && x != null).join(" ");

function vistaCompras() {
  const pend = pendientesSuper();
  const pasillos = [...PASILLOS, ...new Set(pend.map((c) => c.lugar || "Otros").filter((l) => !PASILLOS.includes(l)))];
  const bloques = pasillos
    .map((l) => {
      const fs = pend.filter((c) => (c.lugar || "Otros") === l).sort((a, b) => String(a.item).localeCompare(String(b.item)));
      if (!fs.length) return "";
      return `<h2>${esc(l)} <span class="cuenta">${fs.length}</span></h2><div class="card"><ul class="desp-lista">${fs
        .map((c) => {
          const extra = [cantidadTxt(c), c.nota].filter(Boolean).join(" · ");
          return `<li class="super-item">
            <button type="button" class="agenda-check super-check" data-super-comprar="${esc(c.id)}" aria-label="Marcar comprado: ${esc(c.item)}"></button>
            <button type="button" class="desp-nombre super-nombre" data-super-comprar="${esc(c.id)}"><strong>${esc(c.item)}</strong>${extra ? `<small>${esc(extra)}</small>` : ""}</button>
            <button type="button" class="super-x" data-super-borrar="${esc(c.id)}" aria-label="Sacar de la lista: ${esc(c.item)}">×</button>
          </li>`;
        })
        .join("")}</ul></div>`;
    })
    .join("");

  const sug = sugerenciasSuper();
  const limpios = ocultos("super_limpio");
  const listos = D.compras.filter((c) => comprado(c) && !limpios.has(String(c.id))).sort((a, b) => String(b.comprado).localeCompare(String(a.comprado)));

  return `
  <button type="button" class="btn-primary diario-agregar" data-super-agregar>+ Agregar</button>
  ${
    sug.length
      ? `<div class="card super-sug"><strong>¿Agregar a la lista?</strong>
      <ul>${sug
        .map(
          (p) => `<li><span>${esc(p.alimento)}<small>${hayDe(p) ? "para reponer" : "se acabó"}</small></span>
          <button type="button" class="super-si" data-super-si="${esc(p.id)}">Agregar</button><button type="button" class="super-x" data-super-no="${esc(p.id)}" aria-label="No agregar ${esc(p.alimento)}">×</button></li>`
        )
        .join("")}</ul></div>`
      : ""
  }
  ${bloques || `<div class="card"><p class="vacio">No te falta nada por comprar.</p></div>`}
  ${
    listos.length
      ? `<div class="super-cab"><h2>Comprado <span class="cuenta">${listos.length}</span></h2><button type="button" class="desp-agotado" data-super-limpiar>Limpiar</button></div>
      <div class="card"><ul class="desp-lista">${listos
        .map(
          (c) => `<li class="super-item listo"><span class="agenda-check super-check" aria-hidden="true">✓</span><span class="desp-nombre"><strong>${esc(c.item)}</strong>${
            aFecha(c.comprado) ? `<small>${fechaMed({ fecha: c.comprado })}</small>` : ""
          }</span><button type="button" class="desp-agotado" data-super-volver="${esc(c.id)}">Deshacer</button></li>`
        )
        .join("")}</ul></div>`
      : ""
  }`;
}

// ---------- Escribir ----------

/** Fila (1-based) de un id en Compras, leída en el momento de escribir. */
async function filaDeCompra(id) {
  const ids = await window.SheetsApi.readRange("Compras!A2:A");
  const i = ids.findIndex((r) => String(r[0] ?? "") === String(id));
  return i < 0 ? null : i + 2;
}

function agregarCompra(datos) {
  const c = { id: codigo("cp"), item: "", cantidad: "", unidad: "", lugar: "Abarrotes", grupo: "", estado: "Pendiente", agregado: ymd(hoyUTC()), comprado: "", nota: "", ...datos };
  D.compras.push(c);
  pintar();
  showToast(`En la lista: ${c.item}`);
  enCola(
    () => window.SheetsApi.appendRow("Compras!A1", COLS_COMPRAS.map((k) => c[k] ?? "")),
    () => (D.compras = D.compras.filter((x) => x !== c)),
    "No se pudo agregar. Revisa tu conexión."
  );
}

const compraDe = (id) => D.compras.find((c) => String(c.id) === String(id));
const productoDe = (id) => D.despensa.find((p) => String(p.id) === String(id));

function borrarCompra(id) {
  const c = compraDe(id);
  if (!c || !confirm(`¿Sacar "${c.item}" de la lista?`)) return;
  D.compras = D.compras.filter((x) => x !== c);
  pintar();
  enCola(
    async () => {
      const r = await filaDeCompra(id);
      if (r) await window.SheetsApi.updateRange(`Compras!A${r}:J${r}`, [Array(10).fill("")]);
    },
    () => D.compras.push(c),
    "No se pudo sacar. Revisa tu conexión."
  );
}

/** Escribe estado y fecha de compra de un ítem (columnas G e I). */
async function escribirEstado(c) {
  const r = await filaDeCompra(c.id);
  if (!r) throw new Error("El ítem ya no está en la planilla.");
  await window.SheetsApi.updateRange(`Compras!G${r}:I${r}`, [[c.estado, c.agregado, c.comprado]]);
}

function volverALista(id) {
  const c = compraDe(id);
  if (!c) return;
  const antes = { estado: c.estado, comprado: c.comprado };
  Object.assign(c, { estado: "Pendiente", comprado: "" });
  pintar();
  showToast("Volvió a la lista. Si la sumaste a la Despensa, corrígela ahí.");
  enCola(() => escribirEstado(c), () => Object.assign(c, antes), "No se pudo guardar. Revisa tu conexión.");
}

/** La nota del producto después de reponerlo: sin "REPONER" ni "se acabó", y sin
 * el vencimiento viejo si ya no quedaba nada. */
function notaRepuesta(nota, quedaba, vence) {
  let n = String(nota ?? "")
    .replace(/\breponer\b(\s*\([^)]*\))?\.?/gi, "")
    .replace(/\bse (acab|termin)(ó|o|aron)(\s*\([^)]*\)|\s+el\s+[\d-]+)?\.?/gi, "");
  if (!quedaba) n = n.replace(/vence\s*\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\.?/gi, "");
  n = n.replace(/\s{2,}/g, " ").trim();
  return vence && !venceDe({ nota: n }) ? [`Vence ${vence}`, n].filter(Boolean).join(". ") : n;
}

/** Marca comprado y, si `suma` trae cantidad, la suma a su fila de Despensa o crea la fila. */
function comprar(id, suma) {
  const c = compraDe(id);
  if (!c || comprado(c)) return;
  const hoy = ymd(hoyUTC());
  const antes = { estado: c.estado, comprado: c.comprado };
  Object.assign(c, { estado: "Comprado", comprado: hoy });

  let p = null, pAntes = null, nuevo = false, cargado = false;
  if (suma) {
    p = enDespensaPorNombre(c.item);
    nuevo = !p;
    if (nuevo) {
      p = { id: codigo("dp"), alimento: c.item, cantidad: suma.n, unidad: suma.unidad, lugar: suma.lugar, grupo: c.grupo || "", actualizado: hoy, nota: suma.vence ? `Vence ${suma.vence}` : "" };
      D.despensa.push(p);
    } else {
      pAntes = { ...p };
      const q = num(p.cantidad);
      // "disponible", sin número: no hay a qué sumarle.
      Object.assign(p, { cantidad: q == null ? p.cantidad : redondeo3(q + suma.n), actualizado: hoy, nota: notaRepuesta(p.nota, q == null || q > 0, suma.vence) });
    }
  }
  const sacar = () => (nuevo ? (D.despensa = D.despensa.filter((x) => x !== p)) : p && Object.assign(p, pAntes));

  cerrarHoja();
  pintar();
  showToast(!suma ? `Comprado: ${c.item}` : num(p.cantidad) == null ? `Comprado: ${c.item}` : `Comprado. En la Despensa: ${fmt(num(p.cantidad))} ${p.unidad}`);

  enCola(
    async () => {
      await escribirEstado(c);
      cargado = true;
    },
    () => {
      Object.assign(c, antes);
      sacar();
    },
    "No se pudo guardar. Revisa tu conexión y vuelve a intentar."
  );
  if (!suma) return;
  enCola(
    async () => {
      if (!cargado) return; // no quedó comprado: no se suma nada
      const r = nuevo ? null : await filaDeId(p.id);
      if (!r) return window.SheetsApi.appendRow("Despensa!A1", COLS_DESPENSA.map((k) => p[k] ?? ""));
      // Se suma a lo que diga la planilla ahora: pudo cambiar por el chat desde que se abrió la app.
      const [fila = []] = await window.SheetsApi.readRange(`Despensa!A${r}:H${r}`);
      const q = num(fila[2]);
      const cant = q == null ? fila[2] ?? "" : redondeo3(q + suma.n);
      const nota = notaRepuesta(fila[7], q == null || q > 0, suma.vence);
      await window.SheetsApi.updateRange(`Despensa!G${r}:H${r}`, [[hoy, nota]]);
      await window.SheetsApi.updateRange(`Despensa!C${r}`, [[cant]]);
      Object.assign(p, { cantidad: cant, nota });
    },
    sacar,
    "Quedó comprado, pero no se pudo sumar a la Despensa. Súmalo ahí."
  );
}
// Más fino que redondo(): hay cantidades como 0,38 barras o 1,35 botellas.
const redondeo3 = (v) => Math.round(v * 1000) / 1000;

// ---------- Hojas ----------

const chips = (ops, act, attr) => `<div class="alta-comidas">${ops.map((o) => `<button type="button" class="filtro${o === act ? " activo" : ""}" ${attr}="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
const marcarChip = (attr, val) => document.querySelectorAll(`[${attr}]`).forEach((x) => x.classList.toggle("activo", x.getAttribute(attr) === val));

let altaSuper = null; // { grupo, pasillo a mano }

function abrirAltaCompra() {
  altaSuper = { grupo: "", aMano: false };
  mostrarHoja(`
    <p class="det-grupo">Lista del súper</p>
    <h2 id="hojaTitulo">¿Qué falta comprar?</h2>
    <div class="desp-form">
      <input id="superItem" class="buscar" placeholder="Busca o escribe lo que quieras" autocomplete="off">
      <div id="superRes" class="super-res"></div>
      <div class="alta-otro-nums">
        <input id="superCant" class="buscar" inputmode="decimal" placeholder="Cantidad" value="1" aria-label="Cantidad">
        <input id="superUni" class="buscar" placeholder="Unidad" value="unidades" aria-label="Unidad">
      </div>
      <p class="alta-rompe-tit">¿En qué parte del súper?</p>
      ${chips(PASILLOS, "Abarrotes", "data-super-pasillo")}
      <input id="superNota" class="buscar" placeholder="Nota (opcional)" autocomplete="off">
      <button type="button" class="btn-primary" data-super-guardar>Agregar a la lista</button>
    </div>`);
}

function resultadosSuper(q) {
  const t = llano(q);
  if (t.length < 2) return "";
  const vistos = new Set();
  const res = [
    ...D.despensa.map((p) => ({ tipo: "d", n: p.alimento, det: hayDe(p) ? `tienes ${cantidadTxt(p)}` : "se acabó" })),
    ...D.alimentos.map((a) => ({ tipo: "a", n: a.nombre, det: GRUPOS[norm(a.grupo)] || "" })),
  ].filter((r) => llano(r.n).includes(t) && !vistos.has(llano(r.n)) && vistos.add(llano(r.n)));
  return res
    .slice(0, 6)
    .map((r) => `<button type="button" data-super-elegir="${esc(r.n)}" data-tipo="${r.tipo}"><span>${esc(r.n)}</span><small>${esc(r.det)}</small></button>`)
    .join("");
}

function elegirSuper(nombre, tipo) {
  const p = tipo === "d" ? D.despensa.find((x) => x.alimento === nombre) : null;
  const o = p || D.alimentos.find((x) => x.nombre === nombre);
  if (!o) return;
  $("superItem").value = nombre;
  $("superRes").innerHTML = "";
  if (p && num(p.cantidad) != null && p.unidad) $("superUni").value = p.unidad;
  altaSuper.grupo = norm(o.grupo);
  altaSuper.aMano = true;
  marcarChip("data-super-pasillo", pasilloDe(nombre, o.grupo, p?.lugar));
}

function guardarCompra() {
  const item = $("superItem").value.trim();
  if (!item) return showToast("Escribe qué falta comprar.");
  if (pendientesSuper().some((c) => llano(c.item) === llano(item))) return showToast("Eso ya está en tu lista.");
  const cant = $("superCant").value.trim();
  if (cant && !(aNumero(cant) > 0)) return showToast("Revisa la cantidad.");
  const datos = {
    item,
    cantidad: cant ? aNumero(cant) : "",
    unidad: $("superUni").value.trim(),
    lugar: document.querySelector("[data-super-pasillo].activo")?.dataset.superPasillo || "Abarrotes",
    grupo: altaSuper.grupo,
    nota: $("superNota").value.trim(),
  };
  cerrarHoja();
  agregarCompra(datos);
}

function abrirComprar(id) {
  const c = compraDe(id);
  if (!c) return;
  const p = enDespensaPorNombre(c.item);
  const sinNumero = p && num(p.cantidad) == null;
  const mismaUnidad = !p || llano(p.unidad) === llano(c.unidad);
  const n = mismaUnidad && num(c.cantidad) ? String(num(c.cantidad)).replace(".", ",") : "";
  mostrarHoja(`
    <p class="det-grupo">Comprado</p>
    <h2 id="hojaTitulo">${esc(c.item)}</h2>
    <div class="desp-form">
      <label class="alta-rompe-tit" for="superN">¿Cuánto compraste?</label>
      <div class="alta-otro-nums">
        <input id="superN" class="buscar" inputmode="decimal" placeholder="Cantidad" value="${n}">
        ${p ? `<span class="super-uni">${esc(p.unidad)}</span>` : `<input id="superNUni" class="buscar" placeholder="Unidad" value="${esc(c.unidad || "unidades")}" aria-label="Unidad">`}
      </div>
      <p class="familia-intro">${
        sinNumero ? "En tu Despensa está sin cantidad: solo se actualiza la fecha." : p ? `En tu Despensa hay ${esc(cantidadTxt(p))}: se le suma.${mismaUnidad ? "" : ` Anótalo en ${esc(p.unidad)}.`}` : "No está en tu Despensa: se agrega."
      }</p>
      ${p ? "" : `<p class="alta-rompe-tit">¿Dónde lo guardas?</p>${chips(LUGARES, GUARDA_EN[c.lugar] || "Refri", "data-super-donde")}`}
      <label class="alta-rompe-tit" for="superVence">Vence (opcional)</label>
      <input id="superVence" class="buscar" type="date">
      <button type="button" class="btn-primary" data-super-ok="${esc(c.id)}">Comprado y a la Despensa</button>
      <button type="button" class="super-solo" data-super-solo="${esc(c.id)}">Solo marcar comprado, sin sumar</button>
    </div>`);
}

function confirmarCompra(id) {
  const n = aNumero($("superN").value);
  if (!(n > 0)) return showToast("Escribe cuánto compraste.");
  const v = $("superVence").value; // AAAA-MM-DD
  comprar(id, {
    n,
    unidad: $("superNUni")?.value.trim() || "unidades",
    lugar: document.querySelector("[data-super-donde].activo")?.dataset.superDonde || "Despensa",
    vence: v ? v.split("-").reverse().join("-") : "",
  });
}

document.addEventListener("click", (ev) => {
  const t = (sel) => ev.target.closest(sel);
  let b;
  if (t("[data-super-agregar]")) return abrirAltaCompra();
  if (t("[data-super-guardar]")) return guardarCompra();
  if ((b = t("[data-super-elegir]"))) return elegirSuper(b.dataset.superElegir, b.dataset.tipo);
  if ((b = t("[data-super-pasillo]"))) {
    altaSuper.aMano = true;
    return marcarChip("data-super-pasillo", b.dataset.superPasillo);
  }
  if ((b = t("[data-super-donde]"))) return marcarChip("data-super-donde", b.dataset.superDonde);
  if ((b = t("[data-super-comprar]"))) return abrirComprar(b.dataset.superComprar);
  if ((b = t("[data-super-ok]"))) return confirmarCompra(b.dataset.superOk);
  if ((b = t("[data-super-solo]"))) return comprar(b.dataset.superSolo, null);
  if ((b = t("[data-super-borrar]"))) return borrarCompra(b.dataset.superBorrar);
  if ((b = t("[data-super-volver]"))) return volverALista(b.dataset.superVolver);
  if ((b = t("[data-super-si]"))) {
    const p = productoDe(b.dataset.superSi);
    if (p) agregarCompra({ item: p.alimento, unidad: p.unidad, lugar: pasilloDe(p.alimento, p.grupo, p.lugar), grupo: p.grupo });
    return;
  }
  if ((b = t("[data-super-no]"))) {
    const p = productoDe(b.dataset.superNo);
    if (p) ocultos("super_no", [`${p.id}|${p.actualizado}`]);
    return pintar();
  }
  if (t("[data-super-limpiar]")) {
    ocultos("super_limpio", D.compras.filter(comprado).map((c) => String(c.id)));
    pintar();
  }
});

document.addEventListener("input", (ev) => {
  if (ev.target.id !== "superItem") return;
  $("superRes").innerHTML = resultadosSuper(ev.target.value);
  altaSuper.grupo = "";
  if (!altaSuper.aMano) marcarChip("data-super-pasillo", pasilloDe(ev.target.value, "", ""));
});
