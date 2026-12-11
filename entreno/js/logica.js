// Lógica pura del plan: semana, rutina que toca, pesos posibles y progresión.
// Sin DOM ni red, para poder probarla con node (scripts/probar-logica.mjs).

(function (raiz) {
  const DIAS = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];
  const DIAS_LARGO = { lun: "Lunes", mar: "Martes", mie: "Miércoles", jue: "Jueves", vie: "Viernes", sab: "Sábado", dom: "Domingo" };
  const ORDEN_SEMANA = ["lun", "mar", "mie", "jue", "vie", "sab", "dom"];

  const pad = (n) => String(n).padStart(2, "0");
  /** Fecha local AAAA-MM-DD (hora de Chile en su celular). */
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const deYmd = (s) => {
    const [y, m, d] = String(s).slice(0, 10).split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  /** Lunes de la semana de d. */
  function lunesDe(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dow = (x.getDay() + 6) % 7;
    x.setDate(x.getDate() - dow);
    return x;
  }
  const sumarDias = (d, n) => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  };

  const num = (v) => {
    if (v === "" || v == null) return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  };
  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();

  /** Pesos de discos posibles por mancuerna, según el equipo.
   * "par": las dos mancuernas iguales, así que cada una usa como mucho la mitad
   * de cada tipo de disco. "una": una sola mancuerna con todos los discos. */
  function pesosPosibles(equipo, modo) {
    const discos = [];
    for (const e of equipo || []) {
      const m = /disco/i.test(e.item || "");
      const kg = num(e.peso_kg);
      const cant = num(e.cantidad) || 0;
      if (m && kg) discos.push({ kg, cant: modo === "una" ? cant : Math.floor(cant / 2) });
    }
    let sumas = new Set([0]);
    for (const d of discos) {
      const nuevas = new Set();
      for (const s of sumas) for (let i = 0; i <= d.cant; i++) nuevas.add(Math.round((s + i * d.kg) * 100) / 100);
      sumas = nuevas;
    }
    return [...sumas].sort((a, b) => a - b);
  }

  /** Días de la semana con lo que toca: [{dia:"lun", tipo:"rutina"|"video"}]. */
  function semanaTipo(perfil) {
    const dias = String(perfil.dias_preferidos || "lun,jue")
      .split(",")
      .map((s) => norm(s).slice(0, 3))
      .filter((d) => DIAS.includes(d))
      .sort((a, b) => ORDEN_SEMANA.indexOf(a) - ORDEN_SEMANA.indexOf(b));
    const mezcla = norm(perfil.mezcla || "rutina+video");
    return dias.map((dia, i) => ({
      dia,
      tipo: mezcla === "videos" ? "video" : mezcla === "rutinas" ? "rutina" : i % 2 === 0 ? "rutina" : "video",
    }));
  }

  const letrasPlan = (plan) => [...new Set(plan.filter((p) => norm(p.activo) !== "no").map((p) => String(p.dia).trim().toUpperCase()))].sort();

  /** La rutina que sigue a la última sesión de plan anotada. */
  function rutinaQueSigue(plan, sesiones) {
    const letras = letrasPlan(plan);
    if (!letras.length) return null;
    const ult = sesiones
      .filter((s) => norm(s.tipo) === "plan")
      .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.id).localeCompare(String(a.id)))[0];
    if (!ult) return letras[0];
    const m = /rutina\s+([a-z])/i.exec(ult.nombre || "");
    const i = m ? letras.indexOf(m[1].toUpperCase()) : -1;
    return letras[(i + 1) % letras.length];
  }

  /** La semana actual, día por día, con lo hecho y lo que toca. */
  function semanaActual(perfil, plan, sesiones, hoy = new Date()) {
    const lunes = lunesDe(hoy);
    const tipos = semanaTipo(perfil);
    const hoyK = ymd(hoy);
    let letra = rutinaQueSigue(plan, sesiones.filter((s) => String(s.fecha) < ymd(lunes)));
    const letras = letrasPlan(plan);
    const avanzar = () => {
      const i = letras.indexOf(letra);
      letra = letras[(i + 1) % letras.length];
    };
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = sumarDias(lunes, i);
      const k = ymd(d);
      const dia = DIAS[d.getDay()];
      const hechas = sesiones.filter((s) => String(s.fecha).slice(0, 10) === k);
      const prog = tipos.find((t) => t.dia === dia);
      const item = { fecha: k, dia, nombreDia: DIAS_LARGO[dia], esHoy: k === hoyK, pasado: k < hoyK, hechas, tipo: prog?.tipo || null, letra: null };
      const hizoPlan = hechas.find((s) => norm(s.tipo) === "plan");
      if (hizoPlan) {
        const m = /rutina\s+([a-z])/i.exec(hizoPlan.nombre || "");
        if (m) letra = m[1].toUpperCase();
        item.letra = letra;
        avanzar();
      } else if (prog?.tipo === "rutina" && !item.pasado) {
        item.letra = letra;
        avanzar();
      }
      out.push(item);
    }
    return out;
  }

  /** Semanas seguidas (hacia atrás) cumpliendo la meta de días. La semana en
   * curso suma si ya cumplió; si no, no corta la racha. */
  function racha(sesiones, metaSemana, hoy = new Date()) {
    const porSemana = new Map();
    for (const s of sesiones) {
      if (!s.fecha) continue;
      const k = ymd(lunesDe(deYmd(s.fecha)));
      if (!porSemana.has(k)) porSemana.set(k, new Set());
      porSemana.get(k).add(String(s.fecha).slice(0, 10));
    }
    const cuenta = (d) => porSemana.get(ymd(d))?.size || 0;
    let lunes = lunesDe(hoy);
    let n = cuenta(lunes) >= metaSemana ? 1 : 0;
    lunes = sumarDias(lunes, -7);
    while (cuenta(lunes) >= metaSemana) {
      n++;
      lunes = sumarDias(lunes, -7);
    }
    return n;
  }

  /** Series según el tiempo disponible: 30 min es el plan tal cual. */
  function seriesAjustadas(series, minutos) {
    const s = num(series) || 1;
    const m = num(minutos) || 30;
    if (s <= 1) return s;
    if (m <= 20) return Math.max(1, s - 1);
    if (m >= 45) return s + 1;
    return s;
  }

  /** Minutos estimados de una rutina: ~40 s por serie + descanso + 4 min de calentamiento. */
  function minutosEstimados(ejercicios, minutos) {
    let seg = 0;
    for (const e of ejercicios) {
      if (norm(e.ejercicio) === "calentamiento") {
        seg += 240;
        continue;
      }
      const s = seriesAjustadas(e.series, minutos);
      const porLado = /por lado|por pierna/i.test(e.nota || "") ? 2 : 1;
      seg += s * (40 * porLado + (num(e.descanso_s) || 60)) + 20;
    }
    return Math.round(seg / 60);
  }

  /** Qué hacer la próxima vez con un ejercicio, según lo anotado hoy.
   * Progresión doble: si todas las series llegan al tope del rango sin ir al
   * límite, sube al siguiente peso posible y vuelve al piso del rango.
   * esfuerzo: "facil" (~6), "justo" (~8) o "limite" (~10). */
  function sugerencia(ej, series, esfuerzo, equipo) {
    const hechas = series.filter((s) => num(s.reps) != null);
    if (!hechas.length) return { tipo: "nada", texto: "Sin series anotadas." };
    const min = num(ej.reps_min);
    const max = num(ej.reps_max);
    const objetivo = num(ej.series) || hechas.length;
    const pesoBase = Math.max(...hechas.map((s) => num(s.peso_kg) ?? -1));
    const sinPeso = num(ej.peso_kg) == null && pesoBase <= 0;
    const tope = max != null && hechas.length >= objetivo && hechas.every((s) => num(s.reps) >= max);
    const bajo = min != null && hechas.some((s) => num(s.reps) < min);

    if (tope && esfuerzo !== "limite") {
      if (sinPeso) return { tipo: "dificil", texto: "Completaste todo: la próxima vez pasa a una versión más difícil o baja más lento (3 segundos)." };
      const pesos = pesosPosibles(equipo, ej.mancuernas === "una" ? "una" : "par");
      const sig = pesos.find((p) => p > pesoBase);
      if (sig == null) return { tipo: "dificil", texto: "Ya usas todos los discos: suma una serie o baja más lento (3 segundos)." };
      return { tipo: "subir", desde: pesoBase, a: sig, texto: `Completaste ${hechas.length}×${max}. Sube a ${fmtKg(sig)} y vuelve a ${min ?? max} repeticiones.` };
    }
    if (bajo && esfuerzo === "limite" && !sinPeso && pesoBase > 0) {
      const pesos = pesosPosibles(equipo, ej.mancuernas === "una" ? "una" : "par");
      const ant = [...pesos].reverse().find((p) => p < pesoBase);
      if (ant != null) return { tipo: "bajar", desde: pesoBase, a: ant, texto: `Fue al límite y no llegaste a ${min}. Baja a ${fmtKg(ant)}.` };
    }
    if (tope && esfuerzo === "limite") return { tipo: "mantener", texto: "Llegaste al tope pero al límite: repite este peso una vez más." };
    return { tipo: "mantener", texto: `Mantén ${sinPeso ? "el ejercicio" : fmtKg(pesoBase)} y busca sumar repeticiones.` };
  }

  /** Clases de Camila para un día de video: una principal (cuerpo completo o
   * piernas) que quepa en el tiempo y, si sobran 10 minutos o más, una corta de
   * otro tipo. Prefiere las que no ha hecho o hizo hace más tiempo. Las que
   * tienen "hernia" u "hombro" en la nota (abdominales clásicos o peso sobre la
   * cabeza) no se recomiendan solas; se ven igual en el catálogo. */
  function recomendarVideos(videos, sesiones, minutos) {
    const m = num(minutos) || 30;
    const ultimaVez = (v) => {
      const f = sesiones
        .filter((s) => norm(s.tipo) === "video" && (s.video_url === v.url || norm(s.nombre) === norm(v.titulo)))
        .map((s) => String(s.fecha))
        .sort()
        .pop();
      return f || String(v.hecho || "") || "";
    };
    const aptos = videos.filter((v) => v.url && num(v.duracion_min) && !/hernia|hombro/i.test(v.nota || ""));
    const pref = (v) => (norm(v.tipo) === "cuerpo completo" ? 0 : 1);
    const orden = (a, b) => ultimaVez(a).localeCompare(ultimaVez(b)) || pref(a) - pref(b) || num(b.duracion_min) - num(a.duracion_min);
    const principal = aptos.filter((v) => ["cuerpo completo", "tren inferior"].includes(norm(v.tipo)) && num(v.duracion_min) <= m).sort(orden)[0];
    if (!principal) return [];
    const out = [principal];
    let resto = m - num(principal.duracion_min);
    const extras = aptos.filter((v) => v !== principal && norm(v.tipo) !== norm(principal.tipo) && norm(v.tipo) !== "cuerpo completo").sort(orden);
    for (const v of extras) {
      if (resto < 10) break;
      if (num(v.duracion_min) <= resto && !out.some((o) => norm(o.tipo) === norm(v.tipo))) {
        out.push(v);
        resto -= num(v.duracion_min);
      }
    }
    return out;
  }

  const fmtKg = (v) => `${String(v).replace(".", ",")} kg`;

  const api = { DIAS, DIAS_LARGO, ORDEN_SEMANA, ymd, deYmd, lunesDe, sumarDias, num, norm, pesosPosibles, semanaTipo, letrasPlan, rutinaQueSigue, semanaActual, racha, seriesAjustadas, minutosEstimados, sugerencia, recomendarVideos, fmtKg };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Logica = api;
})(typeof window !== "undefined" ? window : globalThis);
