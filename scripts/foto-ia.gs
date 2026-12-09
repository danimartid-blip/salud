/**
 * Puente "foto del plato" de Mi Salud (Google Apps Script, implementado como app web).
 *
 * La app manda la foto y su token de Google; este script verifica quién llama,
 * le pregunta a Gemini qué hay en el plato y devuelve una lista ordenada.
 * La llave de Gemini vive SOLO aquí, en las propiedades del script: nunca en el
 * repositorio (que es público) ni en el celular.
 *
 * Propiedades del script (Configuración del proyecto → Propiedades del script):
 *   GEMINI_KEY   la llave de Google AI Studio (la pega el dueño, nadie más)
 *   CLIENT_ID    el cliente OAuth de la app (el mismo de js/config.js)
 *   PLANILLAS    IDs de planilla permitidos, separados por coma
 *   MODELO       opcional; por defecto gemini-flash-latest
 *   TOPE_DIA     opcional; fotos máximas por día, por defecto 40
 *
 * Implementar → Nueva implementación → App web: ejecutar como "Yo",
 * acceso "Cualquier usuario". El acceso abierto es necesario para que el
 * navegador pueda llamarla; la seguridad la da la verificación del token:
 * solo pasa quien tiene un token emitido para ESTA app y puede leer una de
 * las planillas permitidas.
 */

function doPost(e) {
  try {
    const props = PropertiesService.getScriptProperties();
    const p = JSON.parse(e.postData.contents);
    verificar_(p.token, p.planilla, props);
    contar_(props);
    return json_({ ok: true, ...analizar_(p, props) });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function verificar_(token, planilla, props) {
  if (!token || !planilla) throw new Error("Falta el token o la planilla.");
  const permitidas = String(props.getProperty("PLANILLAS") || "").split(",").map((s) => s.trim());
  if (!permitidas.includes(planilla)) throw new Error("Planilla no autorizada.");
  const info = UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(token), { muteHttpExceptions: true });
  if (info.getResponseCode() !== 200) throw new Error("Sesión vencida. Vuelve a entrar.");
  const t = JSON.parse(info.getContentText());
  const cliente = props.getProperty("CLIENT_ID");
  if (t.aud !== cliente && t.azp !== cliente) throw new Error("Token de otra aplicación.");
  // Que el dueño del token de verdad pueda abrir esa planilla.
  const hoja = UrlFetchApp.fetch("https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(planilla) + "?fields=spreadsheetId", {
    headers: { Authorization: "Bearer " + token },
    muteHttpExceptions: true,
  });
  if (hoja.getResponseCode() !== 200) throw new Error("Sin acceso a la planilla.");
}

function contar_(props) {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const clave = "uso_" + Utilities.formatDate(new Date(), "America/Santiago", "yyyy-MM-dd");
    const n = Number(props.getProperty(clave) || 0) + 1;
    if (n > Number(props.getProperty("TOPE_DIA") || 40)) throw new Error("Llegaste al tope de fotos de hoy.");
    props.setProperty(clave, String(n));
  } finally {
    lock.releaseLock();
  }
}

function analizar_(p, props) {
  if (!p.imagen || String(p.imagen).length > 4e6) throw new Error("Foto vacía o demasiado grande.");
  const alimentos = (Array.isArray(p.alimentos) ? p.alimentos : []).slice(0, 400).map((a) => "- " + a.nombre + " | 1 porción = " + a.porcion).join("\n");
  const instruccion =
    "Eres nutricionista. Mira la foto de una comida y lista cada alimento que se ve, en español de Chile.\n" +
    "Para cada uno estima los gramos y, si calza con un alimento de esta tabla, copia su nombre EXACTO en 'alimento' " +
    "y di cuántas porciones de esa tabla son (múltiplos de 0.5). Si no calza con ninguno, deja 'alimento' vacío y estima kcal y proteína.\n" +
    "Incluye aceite o salsas solo si se ven. Si la foto no es comida, devuelve la lista vacía y explícalo en 'comentario'.\n\n" +
    "Tabla de alimentos:\n" + alimentos;
  const esquema = {
    type: "OBJECT",
    properties: {
      items: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            nombre: { type: "STRING" },
            alimento: { type: "STRING" },
            porciones: { type: "NUMBER" },
            gramos: { type: "NUMBER" },
            kcal: { type: "NUMBER" },
            proteina_g: { type: "NUMBER" },
          },
          required: ["nombre", "alimento", "porciones", "gramos", "kcal", "proteina_g"],
        },
      },
      comentario: { type: "STRING" },
    },
    required: ["items", "comentario"],
  };
  const modelo = props.getProperty("MODELO") || "gemini-flash-latest";
  const res = UrlFetchApp.fetch("https://generativelanguage.googleapis.com/v1beta/models/" + modelo + ":generateContent", {
    method: "post",
    contentType: "application/json",
    headers: { "x-goog-api-key": props.getProperty("GEMINI_KEY") },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{ parts: [{ text: instruccion }, { inline_data: { mime_type: p.mime || "image/jpeg", data: p.imagen } }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: esquema, temperature: 0.2 },
    }),
  });
  if (res.getResponseCode() !== 200) throw new Error("Gemini respondió " + res.getResponseCode() + ".");
  const r = JSON.parse(res.getContentText());
  const texto = r.candidates && r.candidates[0] && r.candidates[0].content.parts.map((x) => x.text || "").join("");
  if (!texto) throw new Error("Gemini no devolvió nada.");
  return JSON.parse(texto);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
