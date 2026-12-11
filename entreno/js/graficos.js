// Gráficos en SVG, sin librerías. Una serie por gráfico (un solo color, sin
// leyenda), línea de 2 px con marcadores de 8 px, barras con punta redondeada
// de 4 px apoyadas en la base, grilla tenue y una referencia punteada opcional
// (meta). Tocar o pasar el dedo por un punto muestra su valor.

(function () {
  const W = 340;
  const H = 180;
  const M = { t: 14, r: 12, b: 26, l: 34 };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = (v) => (Math.round(v * 10) / 10).toLocaleString("es-CL");

  function escala(min, max, a, b) {
    const d = max - min || 1;
    return (v) => a + ((v - min) / d) * (b - a);
  }

  /** Marcas "bonitas" para el eje Y. */
  function marcas(min, max, n = 4) {
    const paso0 = (max - min || 1) / n;
    const pot = 10 ** Math.floor(Math.log10(paso0));
    const paso = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= paso0);
    const ini = Math.floor(min / paso) * paso;
    const out = [];
    for (let v = ini; v <= max + paso * 0.001; v += paso) out.push(Math.round(v * 100) / 100);
    return out;
  }

  function ejes(ys, y, etiquetasX) {
    const grid = ys.map((v) => `<line class="g-grid" x1="${M.l}" x2="${W - M.r}" y1="${y(v)}" y2="${y(v)}"/><text class="g-eje" x="${M.l - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join("");
    const xs = etiquetasX.map(([x, t]) => `<text class="g-eje" x="${x}" y="${H - 8}" text-anchor="middle">${esc(t)}</text>`).join("");
    return grid + xs;
  }

  /** Etiquetas de X: como mucho 5, repartidas. */
  function pocas(n) {
    if (n <= 5) return [...Array(n).keys()];
    const paso = (n - 1) / 4;
    return [0, 1, 2, 3, 4].map((i) => Math.round(i * paso));
  }

  /** puntos: [{x: etiqueta corta, v: número, tip: texto}] */
  function linea(puntos, { meta, unidad = "", metaTxt = "meta" } = {}) {
    if (!puntos.length) return "";
    const vals = puntos.map((p) => p.v).concat(meta != null ? [meta] : []);
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    const pad = (max - min) * 0.15 || Math.max(1, Math.abs(max) * 0.1);
    min -= pad;
    max += pad;
    const ys = marcas(min, max);
    min = Math.min(min, ys[0]);
    max = Math.max(max, ys[ys.length - 1]);
    const y = escala(min, max, H - M.b, M.t);
    const x = puntos.length === 1 ? () => (M.l + W - M.r) / 2 : escala(0, puntos.length - 1, M.l + 8, W - M.r - 8);
    const d = puntos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
    const ult = puntos[puntos.length - 1];
    return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(puntos.map((p) => `${p.x}: ${fmt(p.v)} ${unidad}`).join(", "))}">
      ${ejes(ys, y, pocas(puntos.length).map((i) => [x(i), puntos[i].x]))}
      ${meta != null ? `<line class="g-meta" x1="${M.l}" x2="${W - M.r}" y1="${y(meta)}" y2="${y(meta)}"/><text class="g-meta-txt" x="${W - M.r}" y="${y(meta) - 5}" text-anchor="end">${esc(metaTxt)} ${fmt(meta)}</text>` : ""}
      <path class="g-linea" d="${d}"/>
      ${puntos.map((p, i) => `<circle class="g-punto" cx="${x(i)}" cy="${y(p.v)}" r="4"/>`).join("")}
      <text class="g-valor" x="${x(puntos.length - 1)}" y="${y(ult.v) - 10}" text-anchor="${puntos.length > 1 ? "end" : "middle"}">${fmt(ult.v)} ${esc(unidad)}</text>
      ${puntos.map((p, i) => `<rect class="g-hit" x="${x(i) - 14}" y="${M.t}" width="28" height="${H - M.t - M.b}" data-tip="${esc(p.tip || `${p.x}: ${fmt(p.v)} ${unidad}`)}"/>`).join("")}
    </svg>`;
  }

  function barras(puntos, { meta, unidad = "", metaTxt = "meta" } = {}) {
    if (!puntos.length) return "";
    const max0 = Math.max(...puntos.map((p) => p.v), meta ?? 0, 1);
    const ys = marcas(0, max0 * 1.1);
    const max = ys[ys.length - 1];
    const y = escala(0, max, H - M.b, M.t);
    const ancho = (W - M.l - M.r) / puntos.length;
    const bw = Math.min(28, ancho - 6);
    const cx = (i) => M.l + ancho * i + ancho / 2;
    const barra = (p, i) => {
      if (p.v <= 0) return "";
      const top = y(p.v);
      const base = H - M.b;
      const r = Math.min(4, base - top);
      const l = cx(i) - bw / 2;
      return `<path class="g-barra${p.actual ? " actual" : ""}" d="M${l},${base}V${top + r}Q${l},${top} ${l + r},${top}H${l + bw - r}Q${l + bw},${top} ${l + bw},${top + r}V${base}Z"/>`;
    };
    return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(puntos.map((p) => `${p.x}: ${fmt(p.v)} ${unidad}`).join(", "))}">
      ${ejes(ys, y, puntos.map((p, i) => [cx(i), p.x]))}
      ${puntos.map(barra).join("")}
      <line class="g-base" x1="${M.l}" x2="${W - M.r}" y1="${H - M.b}" y2="${H - M.b}"/>
      ${meta != null ? `<line class="g-meta" x1="${M.l}" x2="${W - M.r}" y1="${y(meta)}" y2="${y(meta)}"/><text class="g-meta-txt" x="${W - M.r}" y="${y(meta) - 5}" text-anchor="end">${esc(metaTxt)} ${fmt(meta)}</text>` : ""}
      ${puntos.map((p, i) => `<rect class="g-hit" x="${cx(i) - ancho / 2}" y="${M.t}" width="${ancho}" height="${H - M.t - M.b}" data-tip="${esc(p.tip || `${p.x}: ${fmt(p.v)} ${unidad}`)}"/>`).join("")}
    </svg>`;
  }

  // Tooltip compartido: sigue el dedo o el mouse sobre las zonas .g-hit.
  function mostrar(ev) {
    const hit = ev.target.closest?.(".g-hit");
    const tip = document.getElementById("gtip");
    if (!hit) {
      if (tip) tip.hidden = true;
      document.querySelectorAll(".g-hit.activo").forEach((h) => h.classList.remove("activo"));
      return;
    }
    document.querySelectorAll(".g-hit.activo").forEach((h) => h.classList.remove("activo"));
    hit.classList.add("activo");
    const t = tip || Object.assign(document.body.appendChild(document.createElement("div")), { id: "gtip", className: "gtip" });
    t.textContent = hit.dataset.tip;
    t.hidden = false;
    const r = hit.getBoundingClientRect();
    const tw = t.offsetWidth;
    t.style.left = `${Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2))}px`;
    t.style.top = `${r.top + window.scrollY - t.offsetHeight - 6}px`;
  }
  document.addEventListener("pointerover", mostrar);
  document.addEventListener("pointerdown", mostrar);

  window.Graficos = { linea, barras };
})();
