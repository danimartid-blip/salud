// Pruebas de js/logica.js: node scripts/probar-logica.mjs
import fs from "fs";
import vm from "vm";
import assert from "assert/strict";

const ctx = { globalThis: {} };
ctx.globalThis = ctx;
vm.runInNewContext(fs.readFileSync(new URL("../js/logica.js", import.meta.url), "utf8"), ctx);
const L = ctx.Logica;

const equipo = [
  { item: "Manilla de mancuerna", cantidad: 2, peso_kg: 1 },
  { item: "Disco de 2 kg", cantidad: 4, peso_kg: 2 },
  { item: "Disco de 3 kg", cantidad: 4, peso_kg: 3 },
];
assert.deepEqual([...L.pesosPosibles(equipo, "par")], [0, 2, 3, 4, 5, 6, 7, 8, 10]);
const una = [...L.pesosPosibles(equipo, "una")];
assert.ok(una.includes(20) && !una.includes(19) && una.includes(11));

const ej = { series: 3, reps_min: 10, reps_max: 12, peso_kg: 6, mancuernas: "par" };
let s = L.sugerencia(ej, [{ reps: 12, peso_kg: 6 }, { reps: 12, peso_kg: 6 }, { reps: 12, peso_kg: 6 }], "justo", equipo);
assert.equal(s.tipo, "subir"); assert.equal(s.a, 7);
s = L.sugerencia(ej, [{ reps: 12, peso_kg: 6 }, { reps: 11, peso_kg: 6 }, { reps: 10, peso_kg: 6 }], "justo", equipo);
assert.equal(s.tipo, "mantener");
s = L.sugerencia(ej, [{ reps: 9, peso_kg: 6 }, { reps: 8, peso_kg: 6 }, { reps: 7, peso_kg: 6 }], "limite", equipo);
assert.equal(s.tipo, "bajar"); assert.equal(s.a, 5);
s = L.sugerencia({ ...ej, peso_kg: 10 }, [{ reps: 12, peso_kg: 10 }, { reps: 12, peso_kg: 10 }, { reps: 12, peso_kg: 10 }], "facil", equipo);
assert.equal(s.tipo, "dificil");
s = L.sugerencia({ series: 3, reps_min: 8, reps_max: 12, peso_kg: "" }, [{ reps: 12 }, { reps: 12 }, { reps: 12 }], "justo", equipo);
assert.equal(s.tipo, "dificil");
s = L.sugerencia({ ...ej, mancuernas: "una", peso_kg: 10 }, [{ reps: 12, peso_kg: 10 }, { reps: 12, peso_kg: 10 }, { reps: 12, peso_kg: 10 }], "justo", equipo);
assert.equal(s.a, 11);

const plan = [{ dia: "A", activo: "si" }, { dia: "B", activo: "si" }];
assert.equal(L.rutinaQueSigue(plan, []), "A");
assert.equal(L.rutinaQueSigue(plan, [{ tipo: "plan", nombre: "Rutina A", fecha: "2026-12-08" }]), "B");
assert.equal(L.rutinaQueSigue(plan, [{ tipo: "video", nombre: "x", fecha: "2026-12-09" }]), "A");

const perfil = { dias_preferidos: "lun,jue", mezcla: "rutina+video" };
assert.deepEqual(JSON.parse(JSON.stringify(L.semanaTipo(perfil))), [{ dia: "lun", tipo: "rutina" }, { dia: "jue", tipo: "video" }]);
const sem = L.semanaActual(perfil, plan, [], new Date(2026, 11, 14)); // lunes 14-12
assert.equal(sem[0].tipo, "rutina"); assert.equal(sem[0].letra, "A"); assert.equal(sem[3].tipo, "video");

const ses = [{ fecha: "2026-11-19" }, { fecha: "2026-11-24" }, { fecha: "2026-11-26" }, { fecha: "2026-12-01" }, { fecha: "2026-12-04" }];
assert.equal(L.racha(ses, 2, new Date(2026, 11, 9)), 2); // semanas del 24-11 y 1-12
assert.equal(L.seriesAjustadas(3, 20), 2);
assert.equal(L.seriesAjustadas(3, 45), 4);
console.log("✓ lógica OK");
const vids = [
  { titulo: "30 full", url: "u1", duracion_min: 30, tipo: "cuerpo completo" },
  { titulo: "30 full hombro", url: "u6", duracion_min: 30, tipo: "cuerpo completo", nota: "Ojo hombro" },
  { titulo: "20 piernas", url: "u2", duracion_min: 20, tipo: "tren inferior" },
  { titulo: "10 arms", url: "u3", duracion_min: 10, tipo: "tren superior" },
  { titulo: "10 core", url: "u4", duracion_min: 10, tipo: "core", nota: "Ojo hernia" },
];
let r = L.recomendarVideos(vids, [], 30);
assert.equal(r[0].titulo, "30 full"); assert.equal(r.length, 1);
r = L.recomendarVideos(vids, [{ tipo: "video", video_url: "u1", fecha: "2026-12-10" }], 30);
assert.equal(r[0].titulo, "20 piernas"); assert.equal(r[1].titulo, "10 arms"); assert.equal(r.length, 2);
console.log("✓ recomendación OK");
