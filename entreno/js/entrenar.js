// Modo entrenar: la sesión paso a paso, con temporizador de descanso y el
// registro de peso y repeticiones de cada serie. El avance se guarda en el
// celular (localStorage) a cada paso, así una recarga no borra nada.

(function () {
  const L = window.Logica;
  const { num, norm, ymd, fmtKg } = L;
  const CLAVE = "entreno_en_curso";
  const ESFUERZOS = [
    ["facil", "Fácil", "me sobraban 4 o más"],
    ["justo", "Justo", "me sobraban 2 o 3"],
    ["limite", "Al límite", "no podía otra"],
  ];

  let S = null; // estado de la sesión en curso
  let reloj = null;
  let wakeLock = null;
  let audio = null;

  const A = () => window.App;
  const raiz = () => document.getElementById("entrenar");
  const guardarEstado = () => localStorage.setItem(CLAVE, JSON.stringify(S));

  function empezar(letra) {
    if (localStorage.getItem(CLAVE) && !confirmarDescartar()) return continuar();
    const min = A().D.perfil.minutos_sesion || 30;
    const ejs = A().planDe(letra);
    S = {
      letra,
      inicio: Date.now(),
      idx: 0,
      descansoFin: null,
      ejercicios: ejs.map((e) => {
        const cal = norm(e.ejercicio) === "calentamiento";
        const n = cal ? 0 : L.seriesAjustadas(e.series, min);
        const u = cal ? null : A().ultimaVez(e.ejercicio);
        const pesoPlan = num(e.peso_kg);
        return {
          ejercicio: e.ejercicio,
          cal,
          plan: { series: n, reps_min: e.reps_min, reps_max: e.reps_max, peso_kg: e.peso_kg, descanso_s: num(e.descanso_s) || 60, mancuernas: e.mancuernas, nota: e.nota },
          ultima: u,
          esfuerzo: "",
          series: Array.from({ length: n }, () => ({ peso: pesoPlan ?? "", reps: "", hecha: false })),
          hecho: false,
        };
      }),
    };
    guardarEstado();
    abrir();
  }

  // Sin confirm(): un diálogo del navegador bloquea la app instalada en algunos
  // celulares. Si hay una sesión a medias, se continúa esa.
  const confirmarDescartar = () => false;

  function continuar() {
    S = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (!S) return;
    abrir();
  }

  async function abrir() {
    raiz().hidden = false;
    document.body.classList.add("sin-scroll");
    await pedirPantalla();
    pintar();
    clearInterval(reloj);
    reloj = setInterval(tic, 250);
  }

  /** Mantiene la pantalla encendida mientras entrenas. */
  async function pedirPantalla() {
    try {
      wakeLock = (await navigator.wakeLock?.request("screen")) || null;
      wakeLock?.addEventListener?.("release", () => (wakeLock = null));
    } catch {
      wakeLock = null;
    }
  }

  function cerrar() {
    clearInterval(reloj);
    wakeLock?.release?.().catch(() => {});
    wakeLock = null;
    raiz().hidden = true;
    raiz().innerHTML = "";
    document.body.classList.remove("sin-scroll");
    A().render();
  }

  function pitar() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.25, 0.5].forEach((t, i) => {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.frequency.value = i === 2 ? 1320 : 880;
        g.gain.setValueAtTime(0.25, audio.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + t + 0.2);
        o.connect(g).connect(audio.destination);
        o.start(audio.currentTime + t);
        o.stop(audio.currentTime + t + 0.2);
      });
    } catch {
      /* sin audio */
    }
    navigator.vibrate?.([200, 100, 200]);
  }

  const mmss = (seg) => `${Math.floor(seg / 60)}:${String(Math.max(0, seg % 60)).padStart(2, "0")}`;

  function tic() {
    const t = document.getElementById("relojTotal");
    if (t) t.textContent = mmss(Math.floor((Date.now() - S.inicio) / 1000));
    const d = document.getElementById("descanso");
    if (!S.descansoFin || !d) return;
    const falta = Math.ceil((S.descansoFin - Date.now()) / 1000);
    if (falta <= 0) {
      S.descansoFin = null;
      guardarEstado();
      pitar();
      d.classList.add("listo");
      d.querySelector(".desc-num").textContent = "¡Vamos!";
      setTimeout(() => d.isConnected && !S?.descansoFin && d.remove(), 2500);
      return;
    }
    d.querySelector(".desc-num").textContent = mmss(falta);
  }

  function descanso(seg) {
    S.descansoFin = Date.now() + seg * 1000;
    guardarEstado();
    pintarDescanso();
  }

  function pintarDescanso() {
    document.getElementById("descanso")?.remove();
    if (!S.descansoFin) return;
    const div = document.createElement("div");
    div.id = "descanso";
    div.className = "descanso";
    div.innerHTML = `<span class="desc-tit">Descanso</span><span class="desc-num">${mmss(Math.ceil((S.descansoFin - Date.now()) / 1000))}</span>
      <div class="desc-btns"><button data-e="mas15">+15 s</button><button data-e="saltar">Saltar</button></div>`;
    raiz().appendChild(div);
  }

  // ---------- Pantallas ----------

  function pintar() {
    const esc = A().esc;
    const total = S.ejercicios.length;
    const fin = S.idx >= total;
    const cab = `<header class="ent-top"><button class="ent-x" data-e="salir" aria-label="Salir">✕</button>
      <div class="ent-tit"><strong>Rutina ${esc(S.letra)}</strong><small>${fin ? "Terminar" : `${S.idx + 1} de ${total}`} · <span id="relojTotal">0:00</span></small></div>
      <span></span></header>
      <div class="ent-barra"><span style="width:${Math.round((Math.min(S.idx, total) / total) * 100)}%"></span></div>`;
    raiz().innerHTML = cab + `<div class="ent-cuerpo">${fin ? pantallaFinal() : pantallaEjercicio(S.ejercicios[S.idx])}</div>`;
    pintarDescanso();
    tic();
  }

  function pantallaEjercicio(ej) {
    const esc = A().esc;
    const p = ej.plan;
    if (ej.cal) {
      return `<h2 class="ent-nombre">Calentamiento</h2>${A().detalleEjercicio("Calentamiento")}
        <button class="btn-sec btn-ancho" data-e="timer" data-seg="240">Iniciar 4 minutos</button>
        <div class="ent-nav"><span></span><button class="btn-primary" data-e="sig">Listo, a entrenar</button></div>`;
    }
    const obj = `${p.series} × ${A().rangoReps(p)}${A().unidad(p)} · ${A().pesoTxt(p)}`;
    const ult = ej.ultima ? `Última vez: ${esc(ej.ultima.reps.join(", "))}${ej.ultima.peso ? ` con ${fmtKg(ej.ultima.peso)}` : ""}` : "Primera vez con la app";
    const todas = ej.series.every((s) => s.hecha);
    return `<h2 class="ent-nombre">${esc(ej.ejercicio)}</h2>
      <p class="ent-obj">${esc(obj)}</p><p class="sub">${ult}</p>
      <details class="ent-tecnica"><summary>Cómo se hace</summary>${A().detalleEjercicio(ej.ejercicio)}</details>
      <div class="series">
        <div class="serie cab"><span>Serie</span><span>kg</span><span>Reps</span><span></span></div>
        ${ej.series
          .map(
            (s, i) => `<div class="serie${s.hecha ? " hecha" : ""}">
            <span class="serie-n">${i + 1}</span>
            <input type="number" inputmode="decimal" step="0.5" min="0" data-campo="peso" data-i="${i}" value="${esc(s.peso)}" placeholder="–" aria-label="Peso serie ${i + 1}">
            <input type="number" inputmode="numeric" min="0" data-campo="reps" data-i="${i}" value="${esc(s.reps)}" placeholder="${esc(p.reps_max || p.reps_min || "")}" aria-label="Repeticiones serie ${i + 1}">
            <button class="serie-ok" data-e="serie" data-i="${i}" aria-label="Serie ${i + 1} hecha">✓</button></div>`
          )
          .join("")}
        <button class="link-btn" data-e="mas-serie">+ Agregar serie</button>
      </div>
      ${
        todas
          ? `<fieldset class="esfuerzo"><legend>¿Cómo se sintió la última serie?</legend>${ESFUERZOS.map(
              ([v, t, d]) => `<button class="esf${ej.esfuerzo === v ? " activo" : ""}" data-e="esfuerzo" data-v="${v}"><strong>${t}</strong><small>${d}</small></button>`
            ).join("")}</fieldset>`
          : ""
      }
      <div class="ent-nav"><button class="btn-sec" data-e="ant"${S.idx === 0 ? " disabled" : ""}>Anterior</button>
      <button class="btn-primary" data-e="sig">${todas ? "Siguiente" : "Saltar"}</button></div>`;
  }

  function pantallaFinal() {
    const esc = A().esc;
    const hechos = S.ejercicios.filter((e) => !e.cal && e.series.some((s) => s.hecha));
    const min = Math.max(1, Math.round((Date.now() - S.inicio) / 60000));
    return `<h2 class="ent-nombre">¡Terminaste!</h2>
      <p class="sub">${hechos.length} ejercicios con registro.</p>
      <ul class="ses-lista">${hechos
        .map((e) => `<li><strong>${esc(e.ejercicio)}</strong> ${e.series.filter((s) => s.hecha).map((s) => esc(s.reps)).join(", ")}${num(e.series[0].peso) ? ` · ${fmtKg(num(e.series[0].peso))}` : ""}</li>`)
        .join("")}</ul>
      <form id="formFin" class="form">
        <label>Minutos <input name="duracion" type="number" min="1" inputmode="numeric" value="${min}"></label>
        ${A().selectorSensacion()}
        <label>Nota <textarea name="nota" rows="2" placeholder="Molestias, cómo dormiste…"></textarea></label>
        <button class="btn-primary btn-ancho" type="submit">Guardar sesión</button>
      </form>
      <div class="ent-nav"><button class="btn-sec" data-e="ant">Volver</button><span></span></div>`;
  }

  // ---------- Guardar ----------

  async function guardar(form) {
    const fd = new FormData(form);
    const fecha = ymd(new Date(S.inicio));
    const id = A().nuevoId(fecha);
    const hechos = S.ejercicios.filter((e) => !e.cal && e.series.some((s) => s.hecha && s.reps !== ""));
    if (!hechos.length) {
      A().toast("No anotaste ninguna serie.");
      return;
    }
    const seriesDe = (e) => e.series.filter((s) => s.hecha && s.reps !== "");
    const pesosDe = (e) => [...new Set(seriesDe(e).map((s) => (num(s.peso) == null ? "" : String(num(s.peso)))))].join("/");
    const fila = [
      id,
      fecha,
      "plan",
      `Rutina ${S.letra}`,
      hechos.map((e) => e.ejercicio).join("; "),
      hechos.map((e) => seriesDe(e).length).join(";"),
      hechos.map(pesosDe).join(";"),
      hechos.map((e) => seriesDe(e).map((s) => num(s.reps)).join(",")).join(";"),
      num(fd.get("duracion")) ?? "",
      num(fd.get("sensacion")) ?? "",
      "",
      String(fd.get("nota") || "").trim(),
    ];
    const filasSeries = hechos.flatMap((e) =>
      seriesDe(e).map((s, i) => [id, fecha, e.ejercicio, i + 1, num(s.peso) ?? "", num(s.reps), [e.plan.reps_min, e.plan.reps_max].filter((x) => x !== "" && x != null).join("-"), e.esfuerzo, ""])
    );
    await A().guardarSesion(fila, filasSeries);

    const equipo = A().D.equipo;
    const sugerencias = hechos
      .map((e) => ({ e, s: L.sugerencia({ ...e.plan, series: e.plan.series }, seriesDe(e).map((x) => ({ reps: x.reps, peso_kg: x.peso })), e.esfuerzo || "justo", equipo) }))
      .filter((x) => x.s.tipo !== "nada");
    localStorage.removeItem(CLAVE);
    pantallaSugerencias(sugerencias);
  }

  function pantallaSugerencias(lista) {
    const esc = A().esc;
    clearInterval(reloj);
    S.idx = S.ejercicios.length + 1;
    const cambios = lista.filter((x) => x.s.tipo === "subir" || x.s.tipo === "bajar");
    raiz().innerHTML = `<header class="ent-top"><span></span><div class="ent-tit"><strong>Sesión guardada ✓</strong><small>Rutina ${esc(S.letra)}</small></div><span></span></header>
      <div class="ent-cuerpo"><h2 class="ent-nombre">Para la próxima</h2>
      ${cambios.length ? "" : `<p class="sub">Ningún cambio de peso por ahora: sigue sumando repeticiones.</p>`}
      <div class="sugs">${lista
        .map(
          (x, i) => `<div class="card sug sug-${x.s.tipo}"><strong>${esc(x.e.ejercicio)}</strong><p>${esc(x.s.texto)}</p>
          ${x.s.tipo === "subir" || x.s.tipo === "bajar" ? `<button class="btn-primary" data-e="ajuste" data-i="${i}">${x.s.tipo === "subir" ? "Subir" : "Bajar"} a ${fmtKg(x.s.a)}</button>` : ""}</div>`
        )
        .join("")}</div>
      <button class="btn-sec btn-ancho" data-e="cerrar">Listo</button></div>`;
    raiz()._sugs = lista;
  }

  // ---------- Eventos ----------

  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("#entrenar [data-e]");
    if (!b || !S) return;
    const e = b.dataset.e;
    const ej = S.ejercicios[S.idx];
    if (e === "salir") {
      guardarEstado();
      cerrar();
      A().toast("Quedó guardado a medias: lo retomas desde Inicio.");
    } else if (e === "cerrar") {
      S = null;
      cerrar();
    } else if (e === "sig") {
      if (ej && !ej.cal && !ej.esfuerzo && ej.series.every((s) => s.hecha)) ej.esfuerzo = "justo";
      S.idx++;
      S.descansoFin = null;
      guardarEstado();
      pintar();
    } else if (e === "ant") {
      S.idx = Math.max(0, S.idx - 1);
      guardarEstado();
      pintar();
    } else if (e === "timer") {
      descanso(num(b.dataset.seg) || 60);
    } else if (e === "mas15") {
      S.descansoFin = (S.descansoFin || Date.now()) + 15000;
      guardarEstado();
    } else if (e === "saltar") {
      S.descansoFin = null;
      guardarEstado();
      document.getElementById("descanso")?.remove();
    } else if (e === "serie") {
      const i = num(b.dataset.i);
      const s = ej.series[i];
      if (s.hecha) {
        s.hecha = false;
      } else {
        if (s.reps === "") s.reps = num(ej.plan.reps_max) ?? num(ej.plan.reps_min) ?? "";
        s.hecha = true;
        // La serie siguiente parte con el mismo peso.
        if (ej.series[i + 1] && ej.series[i + 1].peso === "") ej.series[i + 1].peso = s.peso;
        const ultima = ej.series.every((x) => x.hecha);
        if (!ultima) descanso(ej.plan.descanso_s);
      }
      guardarEstado();
      pintar();
    } else if (e === "mas-serie") {
      const ult = ej.series[ej.series.length - 1];
      ej.series.push({ peso: ult?.peso ?? "", reps: "", hecha: false });
      guardarEstado();
      pintar();
    } else if (e === "esfuerzo") {
      ej.esfuerzo = b.dataset.v;
      guardarEstado();
      pintar();
      descanso(ej.plan.descanso_s);
    } else if (e === "ajuste") {
      const x = raiz()._sugs[num(b.dataset.i)];
      A().conCarga(b, async () => {
        await A().aceptarAjuste(x.e.ejercicio, x.s.desde, x.s.a, x.s.texto);
        b.textContent = "Listo ✓";
        b.disabled = true;
      });
      return;
    }
  });

  document.addEventListener("input", (ev) => {
    const inp = ev.target.closest("#entrenar [data-campo]");
    if (!inp || !S) return;
    const s = S.ejercicios[S.idx].series[num(inp.dataset.i)];
    s[inp.dataset.campo] = inp.value === "" ? "" : num(inp.value);
    guardarEstado();
  });

  document.addEventListener("submit", (ev) => {
    if (ev.target.id !== "formFin") return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    const btn = ev.target.querySelector("[type=submit]");
    A().conCarga(btn, () => guardar(ev.target));
  }, true);

  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && S && !raiz().hidden && !wakeLock) await pedirPantalla();
  });

  window.Entrenar = { empezar, continuar };
})();
