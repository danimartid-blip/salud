// Foto del plato: sacas una foto, Gemini reconoce lo que hay y tú confirmas antes de anotar.
// Botón "📷 Foto" del Diario (diario.js). Aparece solo si config.js trae FOTO_IA_URL.
//
// La foto va al puente de Apps Script (scripts/foto-ia.gs), que guarda la llave de Gemini y
// verifica el token de Google de quien llama. A Gemini solo le llega la foto y los nombres de
// la tabla Alimentos: nada del perfil ni de los exámenes.
//
// Las calorías salen de la tabla Alimentos cuando Gemini reconoce uno de ahí (lo más exacto);
// si no, quedan las que estimó él, marcadas como estimadas.
//
// Se carga después de diario.js y usa sus helpers.

let fotoItems = []; // [{nombre, a (fila de Alimentos o null), cant, base:{kcal, prot}, gramos, usar}]

function pedirFotoPlato() {
  let inp = document.getElementById("fotoPlatoInput");
  if (!inp) {
    inp = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", id: "fotoPlatoInput", hidden: true });
    inp.setAttribute("capture", "environment");
    inp.addEventListener("change", () => {
      const f = inp.files?.[0];
      inp.value = "";
      if (f) analizarFoto(f);
    });
    document.body.append(inp);
  }
  inp.click();
}

/** Achica la foto a 1024 px por lado como máximo: menos datos y Gemini la lee igual de bien. */
async function achicarFoto(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.8);
  return { url, base64: url.split(",")[1] };
}

async function analizarFoto(file) {
  mostrarHoja(`<p class="det-grupo">Foto del plato</p><h2 id="hojaTitulo">Mirando tu plato…</h2>
    <div class="foto-cargando"><span class="foto-spinner"></span><p>Gemini está reconociendo los alimentos. Toma unos segundos.</p></div>`);
  try {
    const foto = await achicarFoto(file);
    const token = await window.SheetsAuth.getAccessToken();
    const res = await fetch(window.APP_CONFIG.FOTO_IA_URL, {
      method: "POST",
      // text/plain evita la consulta previa de CORS, que Apps Script no contesta.
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        token,
        planilla: window.APP_CONFIG.SPREADSHEET_ID,
        imagen: foto.base64,
        mime: "image/jpeg",
        alimentos: D.alimentos.map((a) => ({ nombre: a.nombre, porcion: a.porcion })),
      }),
    });
    const r = await res.json();
    if (!r.ok) throw new Error(r.error || "Error del servidor");
    fotoItems = (r.items || []).map((it) => {
      const a = D.alimentos.find((x) => norm(x.nombre) === norm(it.alimento)) || null;
      return a
        ? { nombre: it.nombre, a, cant: Math.max(0.5, Math.round((Number(it.porciones) || 1) * 2) / 2), gramos: it.gramos, usar: true }
        : { nombre: it.nombre, a: null, cant: 1, base: { kcal: Number(it.kcal) || 0, prot: Number(it.proteina_g) || 0 }, gramos: it.gramos, usar: true };
    });
    pintarFoto(foto.url, r.comentario);
  } catch (err) {
    console.error(err);
    mostrarHoja(`<p class="det-grupo">Foto del plato</p><h2 id="hojaTitulo">No se pudo leer la foto</h2>
      <p class="foto-error">${esc(err.message || "Revisa tu conexión.")}</p>
      <button type="button" class="btn-primary" data-foto-plato>Intentar otra vez</button>`);
  }
}

const kcalItem = (it) => Math.round((it.a ? num(it.a.kcal) || 0 : it.base.kcal) * it.cant);
const protItem = (it) => Math.round((it.a ? num(it.a.proteina_g) || 0 : it.base.prot) * it.cant);

function filaFoto(it, i) {
  const cant = it.a
    ? `<b>${fmt(it.cant)}</b> ${it.cant === 1 ? "porción" : "porciones"}`
    : `<b>${it.cant === 1 ? "tal cual" : `× ${fmt(it.cant)}`}</b>`;
  const sub = it.a
    ? `${esc(it.a.nombre)} · 1 porción = ${esc(it.a.porcion)}`
    : `No está en tu tabla · kcal estimadas`;
  return `<li class="foto-item${it.usar ? "" : " fuera"}">
    <button type="button" class="foto-check" data-foto-usar="${i}" aria-pressed="${it.usar}" aria-label="${it.usar ? "Quitar" : "Incluir"} ${esc(it.nombre)}">${it.usar ? "✓" : ""}</button>
    <span class="foto-nom"><strong>${esc(it.nombre)}</strong><small>${sub}${it.gramos ? ` · ~${Math.round(it.gramos)} g` : ""}</small></span>
    <span class="foto-cant">
      <button type="button" data-foto-cant="${i}" data-paso="-0.5" aria-label="Menos">−</button>
      <span>${cant}</span>
      <button type="button" data-foto-cant="${i}" data-paso="0.5" aria-label="Más">+</button>
    </span>
    <span class="foto-kcal">${kcalItem(it)}</span>
  </li>`;
}

function cuerpoFoto() {
  const elegidos = fotoItems.filter((x) => x.usar);
  const total = elegidos.reduce((s, x) => s + kcalItem(x), 0);
  const prot = elegidos.reduce((s, x) => s + protItem(x), 0);
  return `${fotoItems.length ? `<ul class="foto-lista">${fotoItems.map(filaFoto).join("")}</ul>` : `<p class="vacio">No reconocí alimentos en la foto.</p>`}
    <p class="alta-total">${total} kcal · ${prot} g de proteína</p>
    <p class="foto-nota">Revisa las cantidades: la foto calcula al ojo y no ve el aceite ni las salsas. Lo que está en tu tabla se calcula con tu tabla.</p>
    <button type="button" class="btn-primary" data-foto-guardar ${elegidos.length ? "" : "disabled"}>Anotar ${elegidos.length} ${elegidos.length === 1 ? "alimento" : "alimentos"}</button>`;
}

function pintarFoto(url, comentario) {
  const cuerpo = document.getElementById("fotoCuerpo");
  if (!url && cuerpo) return (cuerpo.innerHTML = cuerpoFoto()); // solo lo que cambia: no salta al inicio
  const actual = comidaPorHora();
  mostrarHoja(`
    <p class="det-grupo">Foto del plato</p>
    <h2 id="hojaTitulo">Esto vi en tu plato</h2>
    <img class="foto-prev" src="${url}" alt="Tu foto">
    ${comentario ? `<p class="foto-coment">${esc(comentario)}</p>` : ""}
    <div class="alta-comidas">${COMIDAS_DIA.map(([c]) => `<button type="button" class="filtro${c === actual ? " activo" : ""}" data-alta-comida="${c}">${c}</button>`).join("")}</div>
    <div id="fotoCuerpo">${cuerpoFoto()}</div>`);
}

function guardarFoto() {
  const comida = document.querySelector("[data-alta-comida].activo")?.dataset.altaComida || comidaPorHora();
  const filas = fotoItems
    .filter((x) => x.usar)
    .map((it) =>
      it.a
        ? {
            alimento: it.cant === 1 ? `${it.a.nombre} (${it.a.porcion})` : `${it.a.nombre} × ${fmt(it.cant)}`,
            grupo: norm(it.a.grupo),
            porciones: it.cant,
            kcal: kcalItem(it),
            proteina_g: protItem(it),
            nota: "📷 foto",
            rompe: rompeDe(it.a).join(","),
          }
        : {
            alimento: it.cant === 1 ? it.nombre : `${it.nombre} × ${fmt(it.cant)}`,
            grupo: "extra",
            porciones: "",
            kcal: kcalItem(it),
            proteina_g: protItem(it),
            nota: "📷 estimado por foto",
            rompe: "",
          }
    );
  if (filas.length) guardarComidas(filas, comida);
}

document.addEventListener("click", (ev) => {
  const t = (sel) => ev.target.closest(sel);
  if (t("[data-foto-plato]")) return pedirFotoPlato();
  const u = t("[data-foto-usar]");
  if (u) {
    const it = fotoItems[Number(u.dataset.fotoUsar)];
    it.usar = !it.usar;
    return pintarFoto();
  }
  const c = t("[data-foto-cant]");
  if (c) {
    const it = fotoItems[Number(c.dataset.fotoCant)];
    it.cant = Math.max(0.5, it.cant + Number(c.dataset.paso));
    return pintarFoto();
  }
  if (t("[data-foto-guardar]")) return guardarFoto();
});
