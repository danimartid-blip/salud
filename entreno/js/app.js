// App Entreno: carga de datos, vistas (Inicio, Plan, Historial, Cuestionario) y
// escritura en la planilla. El modo entrenar vive en entrenar.js.
//
// Pestañas de la planilla "Entreno App - DB":
//   Perfil   clave | valor | nota            (respuestas del cuestionario)
//   Equipo   item | cantidad | peso_kg | nota
//   Plan     dia | orden | ejercicio | series | reps_min | reps_max | peso_kg | descanso_s | mancuernas | activo | nota
//            (peso_kg = discos por mancuerna, sin la manilla; mancuernas = una | par)
//   Sesiones id | fecha | tipo | nombre | ejercicios | series | pesos | reps | duracion_min | sensacion | video_url | nota
//            (UNA fila por sesión; listas por ejercicio separadas por ";", reps de cada serie por ",")
//   Series   id_sesion | fecha | ejercicio | serie | peso_kg | reps | reps_meta | esfuerzo | nota
//   Ajustes  fecha | ejercicio | antes_kg | despues_kg | motivo | aceptado
//   Videos   id | titulo | url | duracion_min | tipo | equipo | verificado | hecho | nota   (etapa 2)
// La app solo AGREGA filas a Sesiones, Series y Ajustes; en Perfil y Plan cambia
// solo la celda que corresponde. Nunca borra.

const L = window.Logica;
const { num, norm, ymd, fmtKg } = L;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const D = { perfil: {}, equipo: [], plan: [], sesiones: [], series: [], ajustes: [], videos: [], salud: { peso: null, pesoFecha: null, metaPeso: null, medidas: [] } };

function aObjetos(filas) {
  const [cab = [], ...resto] = filas;
  const claves = cab.map((c) => String(c).trim());
  return resto
    .map((f, i) => {
      const o = { _fila: i + 2 };
      claves.forEach((c, j) => (o[c] = f[j] ?? ""));
      return o;
    })
    .filter((o) => claves.some((c) => String(o[c]).trim() !== ""));
}
/** Las fechas pueden llegar como texto o, si alguien las escribió a mano, como número de serie. */
function fechaTexto(v) {
  if (typeof v === "number") {
    const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
    return d.toISOString().slice(0, 10);
  }
  return String(v || "").slice(0, 10);
}

async function cargar() {
  const tabs = await window.SheetsApi.readTabs(window.APP_CONFIG.TABS);
  const perfil = aObjetos(tabs.Perfil);
  D.perfil = Object.fromEntries(perfil.map((p) => [String(p.clave).trim(), p.valor]));
  D.equipo = aObjetos(tabs.Equipo);
  D.plan = aObjetos(tabs.Plan);
  D.sesiones = aObjetos(tabs.Sesiones).map((s) => ({ ...s, fecha: fechaTexto(s.fecha) }));
  D.series = aObjetos(tabs.Series).map((s) => ({ ...s, fecha: fechaTexto(s.fecha) }));
  D.ajustes = aObjetos(tabs.Ajustes);
  D.videos = aObjetos(tabs.Videos);
  await cargarSalud();
}

/** Peso corporal desde Mi Salud. Si falla, la app sigue sin él. */
async function cargarSalud() {
  try {
    const id = D.perfil.salud_db || window.APP_CONFIG.SALUD_ID_DEFECTO;
    const t = await window.SheetsApi.readTabs(["Perfil", "Medidas"], id);
    const p = Object.fromEntries(aObjetos(t.Perfil).map((r) => [String(r.clave).trim(), r.valor]));
    const medidas = aObjetos(t.Medidas)
      .map((m) => ({ fecha: fechaTexto(m.fecha), peso: num(m.peso_kg), musculo: num(m.musculo_pct), grasa: num(m.grasa_pct) }))
      .filter((m) => m.peso)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    const ult = medidas[medidas.length - 1];
    D.salud = {
      peso: num(p.peso_kg) ?? ult?.peso ?? null,
      pesoFecha: fechaTexto(p.peso_fecha) || ult?.fecha || null,
      metaPeso: num(p.meta_peso_kg),
      talla: num(p.talla_m),
      nacimiento: fechaTexto(p.nacimiento),
      medidas,
    };
    if (ult && (!D.salud.pesoFecha || ult.fecha >= D.salud.pesoFecha)) {
      D.salud.peso = ult.peso;
      D.salud.pesoFecha = ult.fecha;
    }
  } catch (e) {
    console.warn("No se pudo leer Mi Salud", e);
  }
}

// ---------- Escritura ----------

async function setPerfil(clave, valor) {
  const col = await window.SheetsApi.readRange("Perfil!A1:A");
  const i = col.findIndex((f) => String(f[0]).trim() === clave);
  if (i >= 0) await window.SheetsApi.updateRange(`Perfil!B${i + 1}`, [[valor]]);
  else await window.SheetsApi.appendRows("Perfil!A1", [[clave, valor, ""]]);
  D.perfil[clave] = valor;
}

/** Cambia el peso sugerido de un ejercicio en todas las rutinas donde aparece. */
async function setPesoPlan(ejercicio, kg) {
  const filas = await window.SheetsApi.readRange("Plan!A1:J");
  const cab = filas[0].map((c) => String(c).trim());
  const cEj = cab.indexOf("ejercicio");
  const cPeso = cab.indexOf("peso_kg");
  const cAct = cab.indexOf("activo");
  const letra = String.fromCharCode(65 + cPeso);
  for (let i = 1; i < filas.length; i++) {
    if (norm(filas[i][cEj]) === norm(ejercicio) && norm(filas[i][cAct]) !== "no") {
      await window.SheetsApi.updateRange(`Plan!${letra}${i + 1}`, [[kg]]);
    }
  }
  D.plan.forEach((p) => {
    if (norm(p.ejercicio) === norm(ejercicio)) p.peso_kg = kg;
  });
}

/** Marca la meta "fuerza" del día en la planilla de Mi Salud (pestaña Registro). */
async function marcarFuerza(fecha) {
  const id = D.perfil.salud_db || window.APP_CONFIG.SALUD_ID_DEFECTO;
  try {
    const col = await window.SheetsApi.readRange("Registro!A1:B", id);
    const i = col.findIndex((f) => fechaTexto(f[0]) === fecha);
    if (i >= 0) {
      const ids = String(col[i][1] || "").split(",").map((s) => s.trim()).filter(Boolean);
      if (!ids.includes("fuerza")) await window.SheetsApi.updateRange(`Registro!B${i + 1}`, [[[...ids, "fuerza"].join(",")]], id);
    } else {
      await window.SheetsApi.appendRows("Registro!A1", [[fecha, "fuerza"]], id);
    }
  } catch (e) {
    console.warn("No se pudo marcar fuerza en Mi Salud", e);
  }
}

const nuevoId = (fecha) => `s${fecha.replace(/-/g, "")}${Math.random().toString(36).slice(2, 5)}`;

/** Guarda una sesión (plan o video). Si falla, queda pendiente en el celular. */
async function guardarSesion(fila, filasSeries = []) {
  localStorage.setItem("entreno_pendiente", JSON.stringify({ fila, filasSeries }));
  await window.SheetsApi.appendRows("Sesiones!A1", [fila]);
  if (filasSeries.length) await window.SheetsApi.appendRows("Series!A1", filasSeries);
  localStorage.removeItem("entreno_pendiente");
  await marcarFuerza(fila[1]);
  const cab = ["id", "fecha", "tipo", "nombre", "ejercicios", "series", "pesos", "reps", "duracion_min", "sensacion", "video_url", "nota"];
  D.sesiones.push(Object.fromEntries(cab.map((c, i) => [c, fila[i]])));
  const cabS = ["id_sesion", "fecha", "ejercicio", "serie", "peso_kg", "reps", "reps_meta", "esfuerzo", "nota"];
  filasSeries.forEach((f) => D.series.push(Object.fromEntries(cabS.map((c, i) => [c, f[i]]))));
}

async function reintentarPendiente() {
  const p = JSON.parse(localStorage.getItem("entreno_pendiente") || "null");
  if (!p) return;
  const ya = await window.SheetsApi.readRange("Sesiones!A1:A");
  if (ya.some((f) => f[0] === p.fila[0])) {
    localStorage.removeItem("entreno_pendiente");
    return;
  }
  await guardarSesion(p.fila, p.filasSeries);
}

async function aceptarAjuste(ejercicio, antes, despues, motivo) {
  await setPesoPlan(ejercicio, despues);
  const fila = [ymd(new Date()), ejercicio, antes, despues, motivo, "si"];
  await window.SheetsApi.appendRows("Ajustes!A1", [fila]);
  D.ajustes.push({ fecha: fila[0], ejercicio, antes_kg: antes, despues_kg: despues, motivo, aceptado: "si" });
}

// ---------- Utilidades de vista ----------

function toast(txt) {
  const t = $("toast");
  t.textContent = txt;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), 2600);
}

const planDe = (letra) =>
  D.plan.filter((p) => String(p.dia).trim().toUpperCase() === letra && norm(p.activo) !== "no").sort((a, b) => (num(a.orden) ?? 99) - (num(b.orden) ?? 99));

const fechaCorta = (k) => {
  const d = L.deYmd(k);
  return d.toLocaleDateString("es-CL", { weekday: "short", day: "numeric", month: "short" }).replace(".", "");
};

function rangoReps(p) {
  if (p.reps_min === "" && p.reps_max === "") return "";
  return p.reps_min === p.reps_max || p.reps_max === "" ? `${p.reps_min}` : `${p.reps_min}–${p.reps_max}`;
}
const unidad = (p) => (/por pierna/i.test(p.nota) ? " por pierna" : /por lado/i.test(p.nota) ? " por lado" : "");
function pesoTxt(p) {
  const k = num(p.peso_kg);
  if (k == null) return "Peso corporal";
  if (k === 0) return "Solo la manilla";
  return `${fmtKg(k)}${p.mancuernas === "una" ? " (1 mancuerna)" : " c/u"}`;
}

/** Última vez que se hizo un ejercicio: { fecha, reps:[...], peso }. */
function ultimaVez(ejercicio) {
  const filas = D.series.filter((s) => norm(s.ejercicio) === norm(ejercicio));
  if (!filas.length) return null;
  const fecha = filas.map((s) => s.fecha).sort().pop();
  const del = filas.filter((s) => s.fecha === fecha).sort((a, b) => num(a.serie) - num(b.serie));
  return { fecha, reps: del.map((s) => s.reps), peso: num(del[del.length - 1].peso_kg) };
}

// ---------- Vistas ----------

function vistaInicio() {
  const meta = num(D.perfil.dias_semana) || 2;
  const semana = L.semanaActual(D.perfil, D.plan, D.sesiones);
  const hechasSemana = new Set(semana.flatMap((d) => d.hechas.map((s) => s.fecha))).size;
  const racha = L.racha(D.sesiones, meta);
  const hoy = semana.find((d) => d.esHoy);
  const proxima = semana.find((d) => !d.pasado && !d.esHoy && d.tipo && !d.hechas.length);
  const letraSig = L.rutinaQueSigue(D.plan, D.sesiones);
  const pend = localStorage.getItem("entreno_pendiente");
  const enCurso = localStorage.getItem("entreno_en_curso");

  let hoyHtml;
  if (hoy.hechas.length) {
    hoyHtml = `<div class="card hoy hoy-ok"><div class="hoy-kicker">Hoy</div><h3>¡Entrenamiento listo! ✓</h3><p>${esc(hoy.hechas.map((s) => s.nombre).join(" + "))}</p></div>`;
  } else if (hoy.tipo === "rutina") {
    const ejs = planDe(hoy.letra);
    hoyHtml = `<div class="card hoy"><div class="hoy-kicker">Hoy te toca</div><h3>Rutina ${esc(hoy.letra)}</h3>
      <p>${ejs.filter((e) => norm(e.ejercicio) !== "calentamiento").map((e) => esc(e.ejercicio)).join(" · ")}</p>
      <p class="sub">Unos ${L.minutosEstimados(ejs, D.perfil.minutos_sesion)} minutos</p>
      <button class="btn-primary btn-grande" data-accion="entrenar" data-letra="${esc(hoy.letra)}">Empezar</button></div>`;
  } else if (hoy.tipo === "video") {
    const rec = L.recomendarVideos(D.videos, D.sesiones, D.perfil.minutos_sesion);
    hoyHtml = `<div class="card hoy hoy-video"><div class="hoy-kicker">Hoy te toca</div><h3>Clase de Camila Ramón</h3>
      ${rec.length ? `<p>${rec.map((v) => `<strong>${esc(v.titulo)}</strong> (${esc(v.duracion_min)} min)`).join(" + ")}</p>
      <div class="fila-btn"><a class="btn-sec" href="${esc(rec[0].url)}" target="_blank" rel="noopener">Abrir en Spotify</a>
      <button class="btn-primary" data-accion="video" data-vid="${esc(rec[0].id)}">Marcar hecha</button></div>
      <a class="link-mas" href="#videos">Ver otras clases</a>` : `<p>Elige una clase y anótala.</p><button class="btn-primary" data-accion="video">Anotar video</button>`}</div>`;
  } else {
    hoyHtml = `<div class="card hoy hoy-descanso"><div class="hoy-kicker">Hoy</div><h3>Descanso</h3>
      <p>${proxima ? `Lo próximo: <strong>${esc(proxima.nombreDia)}</strong>, ${proxima.tipo === "rutina" ? `Rutina ${esc(proxima.letra)}` : "video de Camila"}.` : "Ya no te queda nada programado esta semana."}</p></div>`;
  }

  return `
    ${pend ? `<div class="card aviso"><p>Hay una sesión que no se alcanzó a guardar.</p><button class="btn-primary" data-accion="reintentar">Guardarla ahora</button></div>` : ""}
    ${enCurso ? `<div class="card aviso"><p>Tienes un entrenamiento a medias.</p><div class="fila-btn"><button class="btn-primary" data-accion="continuar">Continuar</button><button class="btn-sec" data-accion="descartar">Descartarlo</button></div></div>` : ""}
    ${hoyHtml}
    ${D.perfil.cuestionario_fecha ? "" : `<div class="card aviso"><p>Revisa tu cuestionario: lo llené con lo que sé de ti, confirma o corrige.</p><a class="btn-primary" href="#perfil">Ver cuestionario</a></div>`}
    <div class="tiles">
      <div class="tile ${hechasSemana >= meta ? "tile-ok" : ""}"><span class="tile-num">${hechasSemana}/${meta}</span><span class="tile-txt">esta semana</span></div>
      <div class="tile"><span class="tile-num">${racha}</span><span class="tile-txt">${racha === 1 ? "semana" : "semanas"} seguidas cumpliendo</span></div>
      <div class="tile"><span class="tile-num">${D.salud.peso ? String(D.salud.peso).replace(".", ",") : "–"}</span><span class="tile-txt">kg${D.salud.metaPeso ? ` · meta ${String(D.salud.metaPeso).replace(".", ",")}` : ""}</span></div>
    </div>
    <h2>Tu semana</h2>
    <div class="card lista semana">${semana
      .filter((d) => d.tipo || d.hechas.length)
      .map((d) => {
        const hecho = d.hechas.length > 0;
        const que = hecho ? d.hechas.map((s) => esc(s.nombre)).join(" + ") : d.tipo === "rutina" ? `Rutina ${esc(d.letra)}` : "Video de Camila";
        const estado = hecho ? `<span class="pill pill-ok">Hecho</span>` : d.pasado ? `<span class="pill pill-atencion">Pendiente</span>` : d.esHoy ? `<span class="pill pill-info">Hoy</span>` : "";
        return `<div class="fila-dia${d.esHoy ? " es-hoy" : ""}"><div><strong>${esc(d.nombreDia)}</strong><small>${que}</small></div>${estado}</div>`;
      })
      .join("")}</div>
    <h2>¿Entrenas otro día?</h2>
    <div class="fila-btn">
      <button class="btn-sec" data-accion="entrenar" data-letra="${esc(letraSig || "A")}">Rutina ${esc(letraSig || "A")}</button>
      <button class="btn-sec" data-accion="video">Anotar un video</button>
    </div>
`;
}

function vistaPlan() {
  const letras = L.letrasPlan(D.plan);
  const tipos = L.semanaTipo(D.perfil);
  const min = D.perfil.minutos_sesion || 30;
  const pendientes = D.ajustes.length;
  return `
    <div class="card"><p>${tipos.map((t) => `<strong>${L.DIAS_LARGO[t.dia]}</strong>: ${t.tipo === "rutina" ? "rutina (A y B se alternan)" : "video de Camila"}`).join("<br>")}</p>
    <p class="sub">Sesiones de ${esc(min)} minutos. Esfuerzo meta ${esc(D.perfil.esfuerzo_meta || "7-8")}: terminar cada serie con 2 o 3 repeticiones en reserva. El peso son los discos por mancuerna, sin la manilla.</p></div>
    ${letras
      .map((l) => {
        const ejs = planDe(l);
        return `<h2>Rutina ${esc(l)} <span class="cuenta">~${L.minutosEstimados(ejs, min)} min</span></h2>
        <div class="card lista">${ejs
          .map((e) => {
            const cal = norm(e.ejercicio) === "calentamiento";
            const u = cal ? null : ultimaVez(e.ejercicio);
            const s = L.seriesAjustadas(e.series, min);
            return `<details class="ej"><summary><div class="ej-tit"><strong>${esc(e.ejercicio)}</strong>
              <small>${cal ? "4 minutos" : `${s} × ${esc(rangoReps(e))}${unidad(e)} · ${pesoTxt(e)} · descanso ${esc(e.descanso_s)} s`}</small>
              ${u ? `<small class="ult">Última vez: ${esc(u.reps.join(", "))}${u.peso ? ` con ${fmtKg(u.peso)}` : ""}</small>` : ""}</div></summary>
              <div class="ej-cuerpo">${detalleEjercicio(e.ejercicio)}</div></details>`;
          })
          .join("")}</div>
        <button class="btn-primary btn-ancho" data-accion="entrenar" data-letra="${esc(l)}">Entrenar Rutina ${esc(l)}</button>`;
      })
      .join("")}
    <h2>Cómo sube el peso</h2>
    <div class="card"><p class="sub">Cuando completas todas las series en el tope del rango sin ir al límite, la app te propone el siguiente peso que puedes armar con tus discos y vuelves al piso del rango. Si una serie se te hizo al límite y no llegaste al piso, te propone bajar.${pendientes ? ` Llevas ${pendientes} ${pendientes === 1 ? "ajuste" : "ajustes"}.` : ""}</p></div>`;
}

function detalleEjercicio(nombre) {
  const info = window.EJERCICIOS[nombre];
  const cal = norm(nombre) === "calentamiento";
  if (!info) return `<a class="link-video" href="${esc(window.videoDe(nombre))}" target="_blank" rel="noopener">▶ Ver cómo se hace</a>`;
  return `${cal ? "" : `<a class="btn-video" href="${esc(window.videoDe(nombre))}" target="_blank" rel="noopener">▶ Ver demostración</a>`}
    ${info.musculos?.length && !cal ? `<p class="musculos">${info.musculos.map((m) => `<span>${esc(m)}</span>`).join("")}</p>` : ""}
    ${cal ? "" : `<h4>Técnica</h4>`}<ol class="como">${info.como.map((c) => `<li>${esc(c)}</li>`).join("")}</ol>
    ${info.errores?.length ? `<h4>Errores comunes</h4><ul class="errores">${info.errores.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
    ${info.alternativa ? `<h4>Alternativa</h4><p class="sub">${esc(info.alternativa)}</p>` : ""}
    ${info.cuidado ? `<p class="cuidado">${esc(info.cuidado)}</p>` : ""}`;
}

function vistaBiblioteca() {
  const enPlan = new Set(D.plan.filter((p) => norm(p.activo) !== "no").map((p) => p.ejercicio));
  const nombres = Object.keys(window.EJERCICIOS).filter((n) => norm(n) !== "calentamiento");
  return `<div class="card"><p class="sub">Toca un ejercicio para ver su demostración, los músculos que trabaja, la técnica, los errores comunes y qué hacer si no tienes el equipo.</p></div>
    <div class="card lista">${nombres
      .map((n) => {
        const info = window.EJERCICIOS[n];
        return `<details class="ej"><summary><div class="ej-tit"><strong>${esc(n)}</strong><small>${esc((info.musculos || []).join(" · "))}${enPlan.has(n) ? " · en tu plan" : ""}</small></div></summary>
          <div class="ej-cuerpo">${detalleEjercicio(n)}</div></details>`;
      })
      .join("")}</div>`;
}

// ---------- Videos de Camila ----------

let filtroVideo = "todos";
const TIPOS_VIDEO = ["todos", "cuerpo completo", "tren inferior", "tren superior", "core"];

function tarjetaVideo(v, opts = {}) {
  const hecho = ultimaVezVideo(v);
  return `<div class="card video">
    <div class="video-top"><span class="video-min">${esc(v.duracion_min)}<small>min</small></span>
      <div class="ej-tit"><strong>${esc(v.titulo)}</strong><small>${esc(v.tipo)} · ${esc(v.equipo || "equipo por confirmar")}</small>
      ${hecho ? `<small class="ult">Hecha el ${esc(fechaCorta(hecho))}</small>` : ""}</div></div>
    ${v.nota ? `<p class="sub">${esc(v.nota)}</p>` : ""}
    ${String(v.verificado).toLowerCase().startsWith("si") ? "" : `<p class="sub">Datos por confirmar.</p>`}
    <div class="fila-btn"><a class="btn-sec" href="${esc(v.url)}" target="_blank" rel="noopener">Abrir en Spotify</a>
    <button class="btn-primary" data-accion="video" data-vid="${esc(v.id)}">${opts.textoHecho || "Marcar hecha"}</button></div></div>`;
}

function ultimaVezVideo(v) {
  return D.sesiones
    .filter((s) => norm(s.tipo) === "video" && (s.video_url === v.url || norm(s.nombre) === norm(v.titulo)))
    .map((s) => s.fecha)
    .sort()
    .pop();
}

function vistaVideos() {
  const rec = L.recomendarVideos(D.videos, D.sesiones, D.perfil.minutos_sesion);
  const lista = D.videos.filter((v) => filtroVideo === "todos" || norm(v.tipo) === filtroVideo).sort((a, b) => num(b.duracion_min) - num(a.duracion_min));
  return `
    <h2>Para tu próximo día de video</h2>
    ${rec.length ? rec.map((v) => tarjetaVideo(v)).join("") : `<div class="card"><p class="vacio">No hay clases en el catálogo.</p></div>`}
    <p class="sub nota-peloton">Son las clases en español de Camila Ramón (Peloton) en Spotify: se abren en tu app de Spotify. Solo las enlazo. No te recomiendo solas las que tienen peso sobre la cabeza (hombro) ni las de core con abdominales clásicos (hernia); si las haces, sigue la nota de cada una.</p>
    <h2>Catálogo <span class="cuenta">${D.videos.length}</span></h2>
    <div class="filtros">${TIPOS_VIDEO.map((t) => `<button class="filtro${filtroVideo === t ? " activo" : ""}" data-accion="filtro-video" data-t="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}</div>
    ${lista.map((v) => tarjetaVideo(v)).join("") || `<div class="card"><p class="vacio">Nada con ese filtro.</p></div>`}
    <button class="btn-sec btn-ancho" data-accion="video">Anotar otra clase</button>`;
}

function vistaHistorial() {
  const ses = [...D.sesiones].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  if (!ses.length) return `<div class="card"><p class="vacio">Todavía no hay sesiones.</p></div>`;
  return `<h2>Tus sesiones <span class="cuenta">${ses.length}</span></h2>${ses
    .map((s) => {
      const ejs = String(s.ejercicios || "").split(";").map((x) => x.trim()).filter(Boolean);
      const reps = String(s.reps || "").split(";");
      const pesos = String(s.pesos || "").split(";");
      const series = String(s.series || "").split(";");
      return `<details class="card ses"><summary><div class="ej-tit"><strong>${esc(s.nombre)}</strong>
        <small>${esc(fechaCorta(s.fecha))}${s.duracion_min ? ` · ${esc(s.duracion_min)} min` : ""}${s.sensacion ? ` · te sentiste ${esc(s.sensacion)}/10` : ""}</small></div>
        <span class="pill ${norm(s.tipo) === "video" ? "pill-info" : "pill-ok"}">${norm(s.tipo) === "video" ? "Video" : "Plan"}</span></summary>
        <ul class="ses-lista">${ejs
          .map((e, i) => {
            const r = (reps[i] || "").trim();
            const p = (pesos[i] || "").trim();
            const n = (series[i] || "").trim();
            return `<li><strong>${esc(e)}</strong>${r ? ` ${esc(r)}` : n ? ` ${esc(n)} series` : ""}${p && p !== "0" ? ` · ${esc(p)} kg` : ""}</li>`;
          })
          .join("")}</ul>
        ${s.video_url ? `<a class="link-video" href="${esc(s.video_url)}" target="_blank" rel="noopener">▶ Ver el video</a>` : ""}
        ${s.nota ? `<p class="sub">${esc(s.nota)}</p>` : ""}</details>`;
    })
    .join("")}`;
}

// ---------- Progreso ----------

let ejGrafico = null;
const etiquetaFecha = (k) => L.deYmd(k).toLocaleDateString("es-CL", { day: "numeric", month: "short" }).replace(".", "");

function vistaProgreso() {
  const G = window.Graficos;
  const meta = num(D.perfil.dias_semana) || 2;
  const manilla = num(D.perfil.manilla_kg) || 0;
  const modo = (ej) => D.plan.find((p) => norm(p.ejercicio) === norm(ej))?.mancuernas || "";

  // Peso por ejercicio
  const ordenPlan = [...new Set(D.plan.map((p) => p.ejercicio))];
  const conDatos = [...new Set(D.series.map((s) => s.ejercicio))].sort((a, b) => (ordenPlan.indexOf(a) + 1 || 99) - (ordenPlan.indexOf(b) + 1 || 99));
  if (!conDatos.includes(ejGrafico)) ejGrafico = conDatos[0] || null;
  let graficoEj = `<p class="vacio">Cuando anotes tu primera rutina en el modo entrenar, acá vas a ver cómo sube el peso de cada ejercicio.</p>`;
  if (ejGrafico) {
    const filas = D.series.filter((s) => s.ejercicio === ejGrafico);
    const fechas = [...new Set(filas.map((s) => s.fecha))].sort();
    const conPeso = filas.some((s) => num(s.peso_kg) > 0);
    const puntos = fechas.map((f) => {
      const del = filas.filter((s) => s.fecha === f).sort((a, b) => num(a.serie) - num(b.serie));
      const reps = del.map((s) => num(s.reps) || 0);
      const kg = Math.max(...del.map((s) => num(s.peso_kg) || 0));
      return conPeso
        ? { x: etiquetaFecha(f), v: kg, tip: `${etiquetaFecha(f)}: ${fmtKg(kg)} × ${reps.join(", ")}` }
        : { x: etiquetaFecha(f), v: reps.reduce((a, b) => a + b, 0), tip: `${etiquetaFecha(f)}: ${reps.join(", ")} reps` };
    });
    graficoEj = `<div class="filtros">${conDatos.map((e) => `<button class="filtro${e === ejGrafico ? " activo" : ""}" data-accion="ej-grafico" data-ej="${esc(e)}">${esc(e)}</button>`).join("")}</div>
      <p class="g-tit">${conPeso ? "Peso por mancuerna (discos)" : "Repeticiones totales"} · ${esc(ejGrafico)}</p>
      ${G.linea(puntos, { unidad: conPeso ? "kg" : "reps" })}`;
  }

  // Semanas: últimas 8
  const lunesHoy = L.lunesDe(new Date());
  const semanas = Array.from({ length: 8 }, (_, i) => L.sumarDias(lunesHoy, -7 * (7 - i)));
  const enSemana = (fecha, lunes) => fecha >= ymd(lunes) && fecha < ymd(L.sumarDias(lunes, 7));
  const etSem = (l) => l.toLocaleDateString("es-CL", { day: "numeric", month: "numeric" });
  const volumen = semanas.map((l) => {
    const v = D.series
      .filter((s) => enSemana(s.fecha, l) && num(s.peso_kg) != null && num(s.reps))
      .reduce((a, s) => a + (num(s.peso_kg) + manilla) * num(s.reps) * (modo(s.ejercicio) === "par" ? 2 : 1), 0);
    return { x: etSem(l), v: Math.round(v), tip: `Semana del ${etSem(l)}: ${Math.round(v).toLocaleString("es-CL")} kg levantados` };
  });
  const sesionesSem = semanas.map((l) => {
    const n = new Set(D.sesiones.filter((s) => enSemana(s.fecha, l)).map((s) => s.fecha)).size;
    return { x: etSem(l), v: n, tip: `Semana del ${etSem(l)}: ${n} ${n === 1 ? "día" : "días"} entrenados` };
  });

  // Peso corporal: últimos 60 días
  const desde = ymd(L.sumarDias(new Date(), -60));
  const medidas = D.salud.medidas.filter((m) => m.fecha >= desde);
  const porDia = new Map(medidas.map((m) => [m.fecha, m]));
  const pesoPts = [...porDia.values()].map((m) => ({ x: etiquetaFecha(m.fecha), v: m.peso, tip: `${etiquetaFecha(m.fecha)}: ${String(m.peso).replace(".", ",")} kg${m.musculo ? ` · músculo ${String(m.musculo).replace(".", ",")} %` : ""}` }));

  const total = new Set(D.sesiones.map((s) => s.fecha)).size;
  const racha = L.racha(D.sesiones, meta);
  const hayVolumen = volumen.some((v) => v.v > 0);
  return `
    <div class="tiles">
      <div class="tile"><span class="tile-num">${total}</span><span class="tile-txt">días entrenados</span></div>
      <div class="tile ${racha ? "tile-ok" : ""}"><span class="tile-num">${racha}</span><span class="tile-txt">${racha === 1 ? "semana seguida" : "semanas seguidas"} cumpliendo ${meta}</span></div>
      <div class="tile"><span class="tile-num">${D.salud.peso ? String(D.salud.peso).replace(".", ",") : "–"}</span><span class="tile-txt">kg de peso</span></div>
    </div>
    <h2>Peso levantado por ejercicio</h2>
    <div class="card">${graficoEj}</div>
    <h2>Días entrenados por semana</h2>
    <div class="card">${window.Graficos.barras(sesionesSem, { meta, metaTxt: "meta" })}</div>
    <h2>Volumen semanal</h2>
    <div class="card">${hayVolumen ? `<p class="g-tit">Kilos levantados (peso con manilla × repeticiones), solo rutinas anotadas</p>${window.Graficos.barras(volumen, { unidad: "kg" })}` : `<p class="vacio">Aparece cuando anotes series con peso en el modo entrenar. Las clases en video no suman acá porque no tienen series.</p>`}</div>
    <h2>Peso corporal</h2>
    <div class="card">${pesoPts.length ? `<p class="g-tit">Últimos 60 días, desde Mi Salud</p>${window.Graficos.linea(pesoPts, { meta: D.salud.metaPeso, unidad: "kg" })}` : `<p class="vacio">No encontré pesajes recientes en Mi Salud.</p>`}</div>
    <a class="btn-sec btn-ancho" href="#historial">Ver todas las sesiones</a>`;
}

// ---------- Cuestionario ----------

const OPCIONES = {
  objetivo: ["Bajar grasa sin perder músculo", "Ganar músculo", "Ganar fuerza", "Salud general y energía"],
  nivel: ["Principiante", "Intermedio", "Avanzado"],
  minutos_sesion: [20, 30, 45, 60],
  dias_semana: [2, 3, 4],
  mezcla: [
    ["rutina+video", "Rutina y video de Camila, alternados"],
    ["rutinas", "Solo rutinas con registro"],
    ["videos", "Solo videos de Camila"],
  ],
};

function vistaPerfil() {
  const p = D.perfil;
  const dias = String(p.dias_preferidos || "").split(",").map((s) => s.trim());
  const sel = (k, opts) =>
    `<select name="${k}">${opts
      .map((o) => {
        const [v, t] = Array.isArray(o) ? o : [o, o];
        return `<option value="${esc(v)}"${String(p[k]) === String(v) ? " selected" : ""}>${esc(t)}</option>`;
      })
      .join("")}</select>`;
  const discos = D.equipo.filter((e) => /disco/i.test(e.item)).map((e) => `${e.cantidad} de ${String(e.peso_kg).replace(".", ",")} kg`).join(" y ");
  const edad = D.salud.nacimiento ? Math.floor((Date.now() - L.deYmd(D.salud.nacimiento)) / 3.15576e10) : null;
  return `
    <div class="card">
      <p class="sub">Esto lo llené con lo que ya sé de ti. Corrige lo que no calce y toca Guardar.${p.cuestionario_fecha ? ` Última revisión: ${esc(fechaCorta(fechaTexto(p.cuestionario_fecha)))}.` : ""}</p>
      <div class="datos-fijos">
        ${D.salud.peso ? `<span><strong>${String(D.salud.peso).replace(".", ",")} kg</strong>peso${D.salud.pesoFecha ? ` (${esc(fechaCorta(D.salud.pesoFecha))})` : ""}</span>` : ""}
        ${D.salud.metaPeso ? `<span><strong>${String(D.salud.metaPeso).replace(".", ",")} kg</strong>meta</span>` : ""}
        ${D.salud.talla ? `<span><strong>${String(D.salud.talla).replace(".", ",")} m</strong>estatura</span>` : ""}
        ${edad ? `<span><strong>${edad}</strong>años</span>` : ""}
      </div>
      <p class="sub">Peso y meta vienen de Mi Salud.</p>
    </div>
    <form id="formPerfil" class="card form">
      <label>Tu objetivo ${sel("objetivo", OPCIONES.objetivo)}</label>
      <label>Días por semana ${sel("dias_semana", OPCIONES.dias_semana)}</label>
      <fieldset><legend>Qué días</legend><div class="dias">${L.ORDEN_SEMANA.map(
        (d) => `<label class="dia-chk"><input type="checkbox" name="dia" value="${d}"${dias.includes(d) ? " checked" : ""}><span>${L.DIAS_LARGO[d].slice(0, 2)}</span></label>`
      ).join("")}</div></fieldset>
      <label>Minutos por sesión ${sel("minutos_sesion", OPCIONES.minutos_sesion)}</label>
      <label>Cómo combinar ${sel("mezcla", OPCIONES.mezcla)}</label>
      <label>Tu nivel ${sel("nivel", OPCIONES.nivel)}</label>
      <fieldset><legend>Tu equipo</legend>
        <p class="sub">2 manillas y ${esc(discos || "sin discos anotados")}.</p>
        <label>Peso de cada manilla (kg) <input name="manilla_kg" type="number" step="0.1" min="0" inputmode="decimal" value="${esc(p.manilla_kg)}"></label>
      </fieldset>
      <label>Lesiones <textarea name="lesiones" rows="2">${esc(p.lesiones)}</textarea></label>
      <label>Molestias <textarea name="molestias" rows="2">${esc(p.molestias)}</textarea></label>
      <label>Lo que te gusta <textarea name="gustan" rows="2">${esc(p.gustan)}</textarea></label>
      <label>Lo que no te gusta <textarea name="no_gustan" rows="2" placeholder="Por ejemplo: zancadas, flexiones…">${esc(p.no_gustan)}</textarea></label>
      <label>Otros deportes <input name="otros_deportes" value="${esc(p.otros_deportes)}"></label>
      <button class="btn-primary btn-ancho" type="submit">Guardar</button>
    </form>`;
}

async function guardarPerfil(form) {
  const fd = new FormData(form);
  const cambios = {};
  for (const k of ["objetivo", "dias_semana", "minutos_sesion", "mezcla", "nivel", "manilla_kg", "lesiones", "molestias", "gustan", "no_gustan", "otros_deportes"]) {
    let v = String(fd.get(k) ?? "").trim();
    if (["dias_semana", "minutos_sesion", "manilla_kg"].includes(k) && v !== "") v = Number(v.replace(",", "."));
    if (String(v) !== String(D.perfil[k] ?? "")) cambios[k] = v;
  }
  const dias = fd.getAll("dia").join(",");
  if (dias && dias !== D.perfil.dias_preferidos) cambios.dias_preferidos = dias;
  const n = num(cambios.dias_semana ?? D.perfil.dias_semana);
  const nDias = (cambios.dias_preferidos ?? D.perfil.dias_preferidos ?? "").split(",").filter(Boolean).length;
  if (n && nDias !== n) {
    toast(`Marcaste ${nDias} días y elegiste ${n} por semana. Ajusta uno de los dos.`);
    return;
  }
  for (const [k, v] of Object.entries(cambios)) await setPerfil(k, v);
  await setPerfil("cuestionario_fecha", ymd(new Date()));
  if (!D.perfil.plan_inicio) await setPerfil("plan_inicio", ymd(new Date()));
  toast("Guardado ✓");
  location.hash = "#inicio";
}

// ---------- Anotar un video ----------

function abrirVideo(vid) {
  const v = D.videos.find((x) => x.id === vid) || {};
  const hoy = ymd(new Date());
  const m = $("modal");
  m.innerHTML = `<div class="hoja"><div class="hoja-top"><h3>Anotar un video</h3><button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">✕</button></div>
    <form id="formVideo" class="form">
      <input type="hidden" name="vid" value="${esc(v.id || "")}">
      <label>Nombre de la clase <input name="titulo" required value="${esc(v.titulo || "")}" placeholder="Ej: 30 min Full Body Strength"></label>
      <label>Enlace (opcional) <input name="url" type="url" inputmode="url" value="${esc(v.url || "")}" placeholder="https://…"></label>
      <div class="dos"><label>Minutos <input name="duracion" type="number" min="1" inputmode="numeric" value="${esc(v.duracion_min || D.perfil.minutos_sesion || 30)}"></label>
      <label>Fecha <input name="fecha" type="date" value="${hoy}" max="${hoy}"></label></div>
      <label>Peso que usaste (kg por mancuerna, discos) <input name="peso" type="number" step="0.5" min="0" inputmode="decimal"></label>
      ${selectorSensacion()}
      <label>Nota <textarea name="nota" rows="2"></textarea></label>
      <button class="btn-primary btn-ancho" type="submit">Guardar</button>
    </form></div>`;
  m.hidden = false;
  document.body.classList.add("sin-scroll");
}

function selectorSensacion(valor = "") {
  return `<fieldset><legend>¿Cómo te sentiste? <small>1 = muy mal · 10 = excelente</small></legend><div class="sensacion">${Array.from(
    { length: 10 },
    (_, i) => `<label><input type="radio" name="sensacion" value="${i + 1}"${String(valor) === String(i + 1) ? " checked" : ""}><span>${i + 1}</span></label>`
  ).join("")}</div></fieldset>`;
}

async function guardarVideo(form) {
  const fd = new FormData(form);
  const fecha = String(fd.get("fecha") || ymd(new Date()));
  const titulo = String(fd.get("titulo")).trim();
  const peso = String(fd.get("peso") || "").trim();
  const fila = [nuevoId(fecha), fecha, "video", titulo, `Clase: ${titulo}`, "", peso, "", num(fd.get("duracion")) ?? "", num(fd.get("sensacion")) ?? "", String(fd.get("url") || "").trim(), String(fd.get("nota") || "").trim()];
  await guardarSesion(fila);
  const vid = String(fd.get("vid") || "");
  if (vid) {
    try {
      const col = await window.SheetsApi.readRange("Videos!A1:A");
      const i = col.findIndex((f) => String(f[0]) === vid);
      if (i >= 0) await window.SheetsApi.updateRange(`Videos!H${i + 1}`, [[fecha]]);
      const v = D.videos.find((x) => x.id === vid);
      if (v) v.hecho = fecha;
    } catch (e) {
      console.warn(e);
    }
  }
  cerrarModal();
  toast("Video anotado ✓");
  render();
}

function cerrarModal() {
  $("modal").hidden = true;
  $("modal").innerHTML = "";
  document.body.classList.remove("sin-scroll");
}

// ---------- Router ----------

const VISTAS = {
  inicio: ["Hoy", vistaInicio],
  plan: ["Tu plan", vistaPlan],
  videos: ["Camila", vistaVideos],
  ejercicios: ["Ejercicios", vistaBiblioteca],
  progreso: ["Progreso", vistaProgreso],
  historial: ["Historial", vistaHistorial],
  perfil: ["Cuestionario", vistaPerfil],
};

function render() {
  const tab = (location.hash || "#inicio").slice(1);
  const [titulo, fn] = VISTAS[tab] || VISTAS.inicio;
  $("titulo").textContent = titulo;
  $("vista").innerHTML = fn();
  const activa = tab === "historial" ? "progreso" : VISTAS[tab] ? tab : "inicio";
  document.querySelectorAll(".tabbar a").forEach((a) => a.classList.toggle("activo", a.dataset.tab === activa));
  window.scrollTo(0, 0);
}

async function conCarga(btn, fn) {
  if (btn) btn.disabled = true;
  try {
    await fn();
  } catch (e) {
    console.error(e);
    toast(e.message || "No se pudo guardar. Intenta de nuevo.");
  } finally {
    if (btn) btn.disabled = false;
  }
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-accion]");
  if (!b) return;
  const a = b.dataset.accion;
  if (a === "entrenar") window.Entrenar.empezar(b.dataset.letra);
  else if (a === "continuar") window.Entrenar.continuar();
  else if (a === "video") abrirVideo(b.dataset.vid);
  else if (a === "ej-grafico") {
    ejGrafico = b.dataset.ej;
    render();
  } else if (a === "filtro-video") {
    filtroVideo = b.dataset.t;
    render();
  }
  else if (a === "descartar") {
    if (b.dataset.seguro) {
      localStorage.removeItem("entreno_en_curso");
      render();
    } else {
      b.dataset.seguro = "1";
      b.textContent = "Toca de nuevo para borrarlo";
    }
  }
  else if (a === "cerrar-modal") cerrarModal();
  else if (a === "reintentar") conCarga(b, async () => (await reintentarPendiente(), toast("Guardado ✓"), render()));
});

document.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const btn = f.querySelector("[type=submit]");
  if (f.id === "formPerfil") conCarga(btn, () => guardarPerfil(f));
  else if (f.id === "formVideo") conCarga(btn, () => guardarVideo(f));
});

window.addEventListener("hashchange", render);

async function init() {
  if (!window.SheetsAuth.requireAuthOrRedirect()) return;
  $("btnPerfil").addEventListener("click", () => (location.hash = "#perfil"));
  $("btnSalir").addEventListener("click", () => {
    window.SheetsAuth.logout();
    location.replace("login.html");
  });
  $("btnRecargar").addEventListener("click", () => conCarga($("btnRecargar"), async () => (await cargar(), render(), toast("Actualizado ✓"))));
  try {
    await cargar();
    $("cargando").hidden = true;
    render();
  } catch (e) {
    console.error(e);
    $("cargando").hidden = true;
    $("error").hidden = false;
    $("error").innerHTML = `<strong>No se pudieron leer tus datos.</strong><p>${esc(e.message)}</p><button class="btn-primary" onclick="location.reload()">Reintentar</button>`;
  }
}

window.App = { D, esc, planDe, rangoReps, unidad, pesoTxt, ultimaVez, detalleEjercicio, selectorSensacion, guardarSesion, aceptarAjuste, nuevoId, toast, render, conCarga };
init();
