// Config. Este repo es público: acá va SOLO código y los ID de las planillas.
// Ningún dato personal vive en el repo: todo se lee en vivo desde las planillas
// privadas, con el login de Google del propio usuario. Un ID no es una llave:
// Google solo entrega la planilla a una cuenta con permiso sobre ella.

/** Planilla de la app (carpeta "App Entreno" en Drive). Un enlace con `?db=<ID>`
 * la cambia y queda guardada en ese celular. */
const PLANILLA_ENTRENO = (() => {
  const POR_DEFECTO = "1lCZewlhF-x0vQFtM5OWZANOEeNbXBUe2xY2vPwtStx8";
  try {
    const delEnlace = new URLSearchParams(location.search).get("db");
    if (delEnlace && /^[\w-]{25,80}$/.test(delEnlace)) {
      localStorage.setItem("entreno_db", delEnlace);
      history.replaceState(null, "", location.pathname + location.hash);
    }
    return localStorage.getItem("entreno_db") || POR_DEFECTO;
  } catch {
    return POR_DEFECTO;
  }
})();

window.APP_CONFIG = {
  // Mismo cliente OAuth que Mi Salud y Finanzas (mismo origen github.io).
  CLIENT_ID: "410252619718-jog7oi0j0cubhfcr8kee8p28kq4g8b3u.apps.googleusercontent.com",
  SPREADSHEET_ID: PLANILLA_ENTRENO,
  // Planilla de Mi Salud por defecto; Perfil.salud_db de la app la reemplaza.
  // De ahí se LEE el peso (Medidas, Perfil) y se marca la meta "fuerza" en Registro.
  SALUD_ID_DEFECTO: "1wGdx3_Y1vvQtYHXDuJywQDbC9osgKjHTWUfg2svbSBU",
  SCOPES: "https://www.googleapis.com/auth/spreadsheets",
  TABS: ["Perfil", "Equipo", "Plan", "Sesiones", "Series", "Ajustes", "Videos"],
};
