// Biblioteca de ejercicios. Es contenido general (no datos personales), por eso
// vive en el repo. La clave es el nombre exacto que usa la pestaña Plan.
// video: demostración corta en un sitio público (MuscleWiki, Muscle & Strength
// o Bodybuilding.com). Solo se enlaza; nada se descarga ni se copia.

window.EJERCICIOS = {
  "Calentamiento": {
    musculos: ["Todo el cuerpo"],
    como: ["Trote suave en el lugar, 1 minuto.", "Círculos de hombros y caderas.", "10 sentadillas sin peso.", "10 bisagras de cadera sin peso."],
    errores: [],
    alternativa: "",
    cuidado: "",
  },
  "Sentadilla goblet": {
    musculos: ["Cuádriceps", "Glúteos", "Core"],
    video: "https://musclewiki.com/exercise/dumbbell-goblet-squat",
    como: ["Una mancuerna parada contra el pecho, codos adentro.", "Pies un poco más abiertos que los hombros.", "Baja como sentándote, codos por dentro de las rodillas.", "Sube empujando con los talones, pecho arriba."],
    errores: ["Rodillas que se van hacia adentro.", "Talones que se despegan del suelo.", "Espalda que se redondea abajo."],
    alternativa: "Sin mancuerna: sentadilla a una silla, lenta (3 s al bajar).",
    cuidado: "Bota el aire al subir; nunca aguantes la respiración (hernia). Si sientes tirón o bulto en la ingle, para.",
  },
  "Press de pecho en el suelo": {
    musculos: ["Pectoral", "Tríceps", "Hombro anterior"],
    video: "https://www.muscleandstrength.com/exercises/dumbbell-floor-press.html",
    como: ["Acostado de espalda, rodillas dobladas.", "Mancuernas sobre el pecho, codos a 45° del cuerpo.", "Empuja hacia el techo botando el aire.", "Baja lento hasta que el codo toque el suelo."],
    errores: ["Codos abiertos en cruz (carga el hombro).", "Dejar caer el codo de golpe contra el suelo.", "Arquear la espalda baja."],
    alternativa: "Sin mancuernas: flexiones inclinadas en una mesa.",
    cuidado: "Si el hombro duele (no solo cansancio), baja el peso.",
  },
  "Remo a una mano apoyado en silla": {
    musculos: ["Dorsal", "Espalda media", "Bíceps"],
    video: "https://www.bodybuilding.com/exercises/one-arm-dumbbell-row",
    como: ["Una mano y una rodilla en la silla, espalda plana.", "Brazo colgando con la mancuerna.", "Tira hacia la cadera, codo pegado y hacia atrás.", "Baja lento. Haz un lado y después el otro."],
    errores: ["Girar el tronco para subir.", "Tirar hacia el hombro en vez de la cadera.", "Encoger el hombro hacia la oreja."],
    alternativa: "Sin silla: remo inclinado de pie con las dos mancuernas, rodillas dobladas.",
    cuidado: "Bota el aire al tirar.",
  },
  "Peso muerto rumano": {
    musculos: ["Isquiotibiales", "Glúteos", "Espalda baja"],
    video: "https://musclewiki.com/exercise/dumbbell-romanian-deadlift",
    como: ["De pie, una mancuerna en cada mano frente a los muslos.", "Rodillas apenas dobladas y fijas.", "Lleva la cadera atrás; las mancuernas bajan pegadas a las piernas hasta media canilla.", "Vuelve apretando glúteos, botando el aire."],
    errores: ["Redondear la espalda.", "Doblar mucho las rodillas (se vuelve sentadilla).", "Alejar las mancuernas de las piernas."],
    alternativa: "Sin mancuernas: buenos días con las manos en el pecho, o puente de glúteo a una pierna.",
    cuidado: "Espalda siempre recta: el movimiento es de cadera.",
  },
  "Bicho muerto": {
    musculos: ["Core profundo", "Abdomen"],
    video: "https://musclewiki.com/exercise/dead-bug",
    como: ["Acostado, brazos al techo y rodillas en 90°.", "Estira un brazo atrás y la pierna contraria adelante.", "La espalda baja sigue pegada al suelo.", "Vuelve y cambia de lado, botando el aire al estirar."],
    errores: ["Arquear la espalda baja.", "Ir rápido.", "Aguantar la respiración."],
    alternativa: "Más fácil: mueve solo las piernas, brazos quietos al techo.",
    cuidado: "Reemplaza a los abdominales clásicos, que aprietan la zona de la hernia.",
  },
  "Zancada hacia atrás": {
    musculos: ["Glúteos", "Cuádriceps", "Equilibrio"],
    video: "https://musclewiki.com/exercise/dumbbell-alternating-reverse-lunge",
    como: ["De pie, mancuernas a los lados (o sin peso).", "Da un paso largo hacia atrás.", "Baja hasta que la rodilla de atrás casi toque el suelo.", "Vuelve empujando con la pierna de adelante."],
    errores: ["Rodilla de adelante que se va hacia adentro.", "Paso muy corto.", "Inclinar el tronco hacia adelante."],
    alternativa: "Si cuesta el equilibrio: sentadilla dividida estática, con una mano en la pared.",
    cuidado: "Rodilla alineada con el pie.",
  },
  "Flexiones inclinadas": {
    musculos: ["Pectoral", "Tríceps", "Core"],
    video: "https://musclewiki.com/exercise/incline-push-up",
    como: ["Manos en el borde de una mesa firme o del sofá.", "Cuerpo recto de cabeza a talones.", "Baja el pecho al borde, codos a 45°.", "Empuja botando el aire."],
    errores: ["Cadera caída o levantada.", "Codos abiertos en cruz.", "Bajar solo la cabeza."],
    alternativa: "Más fácil: contra la pared. Más difícil: superficie más baja.",
    cuidado: "Si el hombro duele, sube la superficie.",
  },
  "Puente de glúteo": {
    musculos: ["Glúteos", "Isquiotibiales"],
    video: "https://musclewiki.com/exercise/dumbbell-glute-bridge",
    como: ["Acostado, rodillas dobladas, mancuerna sobre la cadera.", "Sube la cadera apretando glúteos.", "Línea recta de rodillas a hombros; aguanta 1 segundo.", "Baja lento."],
    errores: ["Arquear la espalda en vez de apretar glúteos.", "Pies muy lejos (trabajan solo los isquios).", "Ir rápido."],
    alternativa: "Sin peso: puente a una pierna.",
    cuidado: "Bota el aire al subir.",
  },
  "Curl de bíceps": {
    musculos: ["Bíceps", "Antebrazo"],
    video: "https://www.bodybuilding.com/exercises/Dumbbell-Bicep-Curl",
    como: ["De pie, codos pegados al cuerpo.", "Sube las mancuernas doblando los codos.", "Aprieta arriba un segundo.", "Baja lento, 2 a 3 segundos."],
    errores: ["Balancear el cuerpo.", "Codos que se van hacia adelante.", "Bajar de golpe."],
    alternativa: "Sin mancuernas: curl con una mochila con libros o una bolsa con botellas.",
    cuidado: "",
  },
  "Elevaciones laterales": {
    musculos: ["Hombro lateral"],
    video: "https://www.muscleandstrength.com/exercises/dumbbell-lateral-raise.html",
    como: ["De pie, mancuernas a los lados.", "Codos apenas doblados.", "Sube hacia los costados solo hasta la altura del hombro.", "Baja lento."],
    errores: ["Subir sobre el hombro.", "Usar impulso.", "Encoger los hombros."],
    alternativa: "Con molestia: hazlo con la manilla sola o con botellas de agua.",
    cuidado: "Nunca sobre la altura del hombro (bursitis). Si duele, baja el peso.",
  },
};

/** Demostración del ejercicio; si no hay una curada, búsqueda en YouTube. */
window.videoDe = (nombre) =>
  window.EJERCICIOS[nombre]?.video || `https://www.youtube.com/results?search_query=${encodeURIComponent(`${nombre} con mancuernas técnica`)}`;
