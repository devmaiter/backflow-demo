(function () {
  const marca = window.MARCA || null;
  const p = marca?.prefijo || "lab-reels";
  window.ENTORNO = Object.freeze({
    marca,
    /** Prefijos de las claves de localStorage (cada clave es "<prefijo>:<nombre>"). */
    claves: Object.freeze({ app: p, cronograma: marca ? `${p}-cronograma` : "cronograma", planilla: "planilla" }),
    /** Bases de IndexedDB: las fotos (y copias internas) y los riders del cronograma. */
    bases: Object.freeze({ fotos: marca ? `${p}-fotos` : "backline-fotos", riders: marca ? `${p}-riders` : "backline-riders" }),
    /** Dónde están el lector y el evento del día, relativo a esta página. */
    rutas: Object.freeze({ lector: "../lector/", hoy: "../hoy/", planilla: null, cronograma: null }),
  });
})();
