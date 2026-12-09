/* El entorno de los reels: lo único que cambia si la app se muda (otra marca, otro servidor, otra base de datos).
   El resto del código no escribe nombres de claves, bases ni rutas: los toma de aquí.

   Otra marca: antes de este archivo, window.MARCA = {nombre, logo, prefijo}. Sus datos
   quedan aparte en el celular: claves "<prefijo>:", "<prefijo>-cronograma:" y bases "<prefijo>-fotos", "<prefijo>-riders".
   Sin marca son las de siempre: "lab-reels:", "cronograma:", "backline-fotos", "backline-riders".
   Estos nombres NO se cambian sin migrar lo guardado: nada de lo que hay en el celular se puede perder. */
(function () {
  const marca = window.MARCA || null;
  const p = marca?.prefijo || "lab-reels";
  window.ENTORNO = Object.freeze({
    marca,
    /** Prefijos de las claves de localStorage (cada clave es "<prefijo>:<nombre>"). */
    claves: Object.freeze({ app: p, cronograma: marca ? `${p}-cronograma` : "cronograma", planilla: "planilla" }),
    /** Bases de IndexedDB: las fotos (y copias internas) y los riders del cronograma. */
    bases: Object.freeze({ fotos: marca ? `${p}-fotos` : "backline-fotos", riders: marca ? `${p}-riders` : "backline-riders" }),
    /** Dónde están el lector y el evento del día, relativo a esta página. La planilla y el cronograma son
        otras páginas: en null, sus botones no salen. */
    rutas: Object.freeze({ lector: "../lector/", hoy: "../hoy/", planilla: null, cronograma: null }),
  });
})();
