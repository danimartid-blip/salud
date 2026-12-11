# Entreno

App personal de entrenamiento en casa con mancuernas: cuestionario, plan con
progresión, modo entrenar paso a paso con temporizador de descanso y registro
de cada serie. Mobile-first, en español de Chile, instalable en el celular.

## Cómo funciona

- Sitio estático (GitHub Pages), sin backend. Mismo patrón que Mi Salud.
- Los datos viven en la planilla privada **"Entreno App - DB"** (carpeta
  "App Entreno" de Drive). La app la lee y escribe con el login de Google del
  propio usuario. **Este repositorio no contiene datos personales.**
- El peso corporal se lee de la planilla de Mi Salud (`Perfil`, `Medidas`), y al
  guardar una sesión se marca la meta `fuerza` del día en su pestaña `Registro`.

## Pestañas de la planilla

Las columnas están documentadas al inicio de `js/app.js`: `Perfil`, `Equipo`,
`Plan`, `Sesiones` (una fila por sesión), `Series` (una fila por serie),
`Ajustes` (cambios de peso aceptados) y `Videos` (catálogo de clases).

## Progresión

`js/logica.js` (con pruebas: `npm test`). Progresión doble: al completar todas
las series en el tope del rango sin ir al límite, propone el siguiente peso que
se puede armar con los discos de `Equipo`.

## Publicar un cambio

Subir `?v=AAAAMMDDHHMM` en `index.html` y `login.html` (el celular cachea
agresivo), y después `git add -A && git commit && git push`.
