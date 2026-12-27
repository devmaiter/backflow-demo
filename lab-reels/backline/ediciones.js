(function (raiz) {
  const CAMPOS = ["cantidad", "referencia", "categoria"];
  const campos = x => ({cantidad: x.cantidad, referencia: x.referencia, categoria: x.categoria});
  const iguales = (a, b) => CAMPOS.every(c => a[c] === b[c]);
  const VACIO = Object.freeze({piezas: Object.freeze({}), quitadas: Object.freeze([])});

  /** El cambio que vale para cada pieza: el más nuevo (con la misma hora, siempre el mismo en todos los celulares). */
  function vigentes(cambios){
    const m = new Map();
    for (const c of cambios || []) {
      const v = m.get(c.pieza);
      if (!v || c.t > v.t || (c.t === v.t && JSON.stringify(c) > JSON.stringify(v))) m.set(c.pieza, c);
    }
    return m;
  }
  /** id → clave de cada pieza, en el orden de la lista. */
  function clavesDe(items, piezaDe){
    const n = new Map(), m = new Map();
    for (const x of items) { const p = piezaDe(x), k = (n.get(p) || 0) + 1; n.set(p, k); m.set(x.id, k > 1 ? p + "#" + k : p); }
    return m;
  }
  /** Pone los cambios encima de la lista. Devuelve las piezas como se ven y el `origen` para saber de dónde salieron. */
  function aplicar(lista, cambios, piezaDe){
    const claves = clavesDe(lista, piezaDe), items = [], piezas = {}, quitadas = [], de = new Map();
    // Entre varias con el mismo nombre, si la lista cambió de orden, el cambio es de la que dice lo mismo que cuando se hizo.
    const porClave = new Map(lista.map(x => [claves.get(x.id), x]));
    for (const [clave, c] of vigentes(cambios)) {
      let x = porClave.get(clave); const raiz = clave.replace(/#\d+$/, "");
      if (!x || !iguales(campos(x), c.antes)) x = lista.find(y => piezaDe(y) === raiz && !de.has(y.id) && iguales(campos(y), c.antes)) || x;
      if (x && !de.has(x.id)) de.set(x.id, c);
    }
    lista.forEach((x, i) => {
      const c = de.get(x.id);
      if (c?.quitada) { quitadas.push({i, item: x}); return; }
      let y = x;
      if (c) {
        // Dato por dato: vale el cambio si la lista todavía dice lo mismo que cuando se hizo.
        const nuevo = campos(x); for (const k of CAMPOS) if (c[k] !== c.antes[k] && c.antes[k] === x[k]) nuevo[k] = c[k];
        if (!iguales(nuevo, x)) y = {...x, ...nuevo, descripcion: x.descripcion === x.referencia ? nuevo.referencia : x.descripcion, porConfirmar: false};
      }
      items.push(y);
      if (y !== x) piezas[x.id] = {clave: claves.get(x.id), antes: {...campos(x), descripcion: x.descripcion, porConfirmar: !!x.porConfirmar}};
    });
    // Las que no cambiaron, pero cuya cuenta «#2» sí (se quitó o renombró una igual antes que ellas).
    const ahora = clavesDe(items, piezaDe);
    for (const x of items) if (!piezas[x.id] && ahora.get(x.id) !== claves.get(x.id)) piezas[x.id] = {clave: claves.get(x.id)};
    return {items, origen: {piezas, quitadas}};
  }
  /** Lo contrario de aplicar: la lista como venía. */
  function deshacer(items, origen){
    const o = origen || VACIO, lista = items.map(x => o.piezas[x.id]?.antes ? {...x, ...o.piezas[x.id].antes} : x);
    for (const q of [...(o.quitadas || [])].sort((a, b) => a.i - b.i)) if (!lista.some(x => x.id === q.item.id)) lista.splice(Math.min(q.i, lista.length), 0, q.item);
    return lista;
  }
  /** Suma un cambio a la lista de cambios (uno por pieza). `nuevo` null = quitar la pieza; igual a `antes` = sin cambio. */
  function anotar(cambios, clave, antes, nuevo, t = Date.now()){
    const previo = vigentes(cambios).get(clave), resto = (cambios || []).filter(c => c.pieza !== clave), a = campos(antes);
    if (nuevo && iguales(a, nuevo)) return resto;
    const cuando = Math.max(t, (previo?.t || 0) + 1);
    return [...resto, nuevo ? {pieza: clave, antes: a, ...campos(nuevo), t: cuando} : {pieza: clave, antes: a, quitada: true, t: cuando}];
  }
  const camposBien = x => !!x && typeof x === "object" && Number.isInteger(x.cantidad) && x.cantidad >= 0 && x.cantidad <= 9999
    && typeof x.referencia === "string" && x.referencia.length <= 400 && typeof x.categoria === "string" && x.categoria.length <= 60;
  /** ¿Tiene la forma que esta app escribe? (lo que llega de la nube se revisa antes de usarlo) */
  const valido = c => !!c && typeof c === "object" && !Array.isArray(c) && typeof c.pieza === "string" && c.pieza.length <= 600 && Number.isFinite(c.t) && camposBien(c.antes)
    && (c.quitada === true || (camposBien(c) && c.cantidad >= 1 && c.referencia.trim() !== ""));

  const api = Object.freeze({VACIO, vigentes, clavesDe, aplicar, deshacer, anotar, valido, campos});
  if (typeof module === "object" && module.exports) module.exports = api;   // Node (pruebas)
  raiz.Ediciones = api;                                                      // navegador
})(typeof window !== "undefined" ? window : globalThis);
