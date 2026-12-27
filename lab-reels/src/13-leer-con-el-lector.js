let lectorCargando = null;
function cargarLector(){
  if (window.LectorBackline) return Promise.resolve(window.LectorBackline);
  return lectorCargando ??= new Promise((ok, mal) => {
    const sc = document.createElement("script"); sc.src = LECTOR + "lector.js";   // con versión: el celular no se queda con un lector viejo guardado
    sc.onload = () => window.LectorBackline ? ok(window.LectorBackline) : mal(new Error("El lector no cargó."));
    sc.onerror = () => { lectorCargando = null; mal(new Error("No pude cargar el lector. Revisa la conexión y vuelve a intentar.")); };
    document.head.append(sc);
  });
}

const pedirLeidas = nombre => fetch(`listas/${nombre}.leida.json`, {cache: "no-cache"}).then(r => r.ok ? r.json() : null).catch(() => null);
async function yaLeidas(pedido, archivos){
  const j = await pedido; if (!j?.extraccion || Object.keys(j.textos).length !== archivos.length) return null;
  const textos = await Promise.all(archivos.map(a => a.text()));
  return archivos.every((a, i) => j.textos[a.name] === textos[i]) ? j : null;
}

function fallo(titulo, texto, avisos){
  subida.estado = "error"; subida.error = {titulo, texto, avisos};
  pintarSubir();
  reels[0]?.scrollIntoView();
}

async function subirArchivos(archivos, tipo = "cargar", nombreDoc = null, leidas = null){
  if (!archivos.length) return;
  subida.estado = "leyendo";
  subida.archivos = archivos.map(f => ({nombre: f.name, estado: "en cola", clase: ""}));
  pintarSubir();
  reels[0]?.scrollIntoView();
  const lento = setTimeout(() => { const el = document.getElementById("lento"); if (el) el.textContent = "Sigue leyendo. Un PDF escaneado o una foto puede tardar hasta un minuto en el celular."; }, 12000);
  try { await leerYArmar(archivos, tipo, nombreDoc, leidas); }
  catch (err) { fallo("No se pudo leer", (err && err.message) || "Algo falló leyendo el archivo. Prueba otra vez o con otro archivo."); }
  finally { clearTimeout(lento); }
}

async function leerYArmar(archivos, tipo = "cargar", nombreDoc = null, leidas = null){
  if (V?.doc && !(nombreDoc && V.doc.nombre === nombreDoc)) await instantanea("antes de subir " + archivos.map(f => f.name).join(", "));
  const traza = [];
  let r = await yaLeidas(leidas, archivos);
  if (!r) {
    const L = await cargarLector();
    r = await L.leerTodo(archivos, {rutas: {pdfWorker: LECTOR + "pdf.worker.min.mjs", ocr: LECTOR + "ocr/"}, base: null, traza, sinNombre: true,
      alProgreso: (nombre, estado) => {
        const a = subida.archivos.find(x => x.nombre === nombre); if (!a) return;
        a.estado = estado; a.clase = /^error/.test(estado) ? "err" : /ítem/.test(estado) ? "ok" : "";
        const li = [...document.querySelectorAll("#subir .archivos li")].find(li => li.firstElementChild.textContent === nombre);
        if (li) { li.className = a.clase; li.lastElementChild.textContent = estado; }
      }});
  }
  const ext = r.extraccion;
  if (!ext.items.length) {
    const errores = subida.archivos.filter(a => a.clase === "err").map(a => a.nombre + ": " + a.estado);
    return fallo(errores.length ? "No se pudo leer" : "No encontré backline",
      errores.length ? "El lector no pudo abrir el archivo." : "Leí el documento pero no vi una lista de equipos (cantidad y descripción). Si es una foto, que sea nítida y de cerca; si es un PDF escaneado, prueba con una foto de la hoja.",
      [...errores, ...ext.avisos]);
  }
  const d = aDatos(ext, traza);
  const nombre = nombreDoc || (archivos.length === 1 ? archivos[0].name.replace(/\.[^.]+$/, "") : archivos.length + " archivos");
  // Las piezas que se agregaron a mano a este documento no se pierden al volver a leerlo.
  const capas = ponerCapas(d, nombre, await cargarShow(nombre));
  escribir(P + "listos:doc", null);
  const categorias = [...new Set(d.items.map(reelDe))];
  subida.estado = "listo";
  subida.resultado = {items: d.items.length, bandas: new Set(d.items.filter(i => !i.sinBanda).map(i => i.artistaId)).size, cats: categorias.length, dudosos: d.items.filter(i => i.porConfirmar).length, avisos: ext.avisos.length};
  destinoPendiente = "subir";
  const doc = {nombre, archivos: archivos.map(f => f.name), cuando: new Date().toISOString(), datos: d};
  guardarOrigen(doc, capas.origen);   // antes de enviar: la pantalla se pinta con esto
  enviar({tipo, doc});
}

