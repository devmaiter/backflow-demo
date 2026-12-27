const nombreVisible = n => n === "Banda sin nombre" && V?.doc?.nombre === "lista-a-mano" ? "Lista de bodega" : n;

/* Abierto desde el cronograma (?rider=…&evento=…): el rider que el admin subió allá queda guardado en
   este dispositivo (IndexedDB "backline-riders") y se lee aquí como cualquier documento. */
async function riderDelCronograma(){
  const q = new URLSearchParams(window.LISTA_FIJA || location.search || ""), id = q.get("rider");
  // ?lista=listas/….txt: una lista guardada en el sitio (la hoja escrita a mano, ya pasada a texto). Varias listas
  // separadas por coma son un solo documento con una banda por lista (la hoja de salida de un evento con dos bandas);
  // &doc=nombre le da al documento un nombre fijo, para que chulos, fotos y notas no cambien de clave.
  const rutas = (q.get("lista") || "").split(",").map(r => r.trim()).filter(Boolean);
  // &pestana=bandas: el link abre directo en 🎤 Bandas (o en 📦 Alistando).
  if (/^(horarios|bandas)$/.test(q.get("pestana") || "")) escribir(P + "pestana", q.get("pestana"));
  if (rutas.length && rutas.every(r => /^listas\/[\w.-]+\.(txt|pdf|xlsx|csv)$/.test(r))) {
    const doc = /^[\w.-]{1,60}$/.test(q.get("doc") || "") ? q.get("doc") : null;
    // Los documentos que vienen de un link del sitio: al abrir la app sin link, se cambian solos por el de hoy.
    if (doc) escribir(P + "docs-de-lista", [...new Set([...leer(P + "docs-de-lista", []), doc])].slice(-30));
    ((...a) => { try { history.replaceState(...a); } catch {} })(null, "", location.pathname);
    const leidas = doc && pedirLeidas(doc); if (doc) leerShow(doc).catch(() => {});   // todo se pide de una vez, no en fila
    try {
      const intentos = await Promise.allSettled(rutas.map(async ruta => {
        const r = await fetch(ruta, {cache: "no-store"}); if (!r.ok) throw 0;
        const blob = await r.blob();
        if (doc && /^\s*#\s*tal\s+cual/i.test(await blob.slice(0, 40).text())) escribir(P + "tal-cual", [...new Set([...leer(P + "tal-cual", []), doc])].slice(-30));
        return new File([blob], ruta.split("/").pop(), {type: r.headers.get("content-type") || "text/plain"});
      }));
      const archivos = intentos.filter(x => x.status === "fulfilled").map(x => x.value), faltan = rutas.length - archivos.length;
      if (faltan) { recargarConSenal(); setTimeout(() => aviso(archivos.length ? `Sin señal: faltan ${faltan} de ${rutas.length} bandas. Se recarga sola cuando vuelva la señal` : "Sin señal: no cargó ninguna banda. Se recarga sola cuando vuelva la señal"), 1500); }
      if (!archivos.length) return;
      return subirArchivos(archivos, "cargar", doc, leidas);
    } catch { return aviso("No encontré esa lista"); }
  }
  if (q.get("evento")) escribir(P + "evento", q.get("evento"));
  if (!id) return;
  ((...a) => { try { history.replaceState(...a); } catch {} })(null, "", location.pathname);
  const guardado = await riders("readonly", st => st.get(id)).catch(() => null);
  if (!guardado) return aviso("No encontré ese rider en este dispositivo");
  subirArchivos([new File([guardado.blob], guardado.nombre, {type: guardado.tipo})], "cargar-evento");
}

/* El evento de hoy en el cronograma: si ya tiene riders, se cargan todos como el backline del evento
   (para cualquier perfil) y se entra directo a los reels, sin la entrada. Si ya estaban cargados, no
   se vuelven a leer. */
async function eventoDeHoy(){
  const hoy = new Date(), iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  const ev = leer(ENTORNO.claves.cronograma + ":eventos", []).find(e => e.desde <= iso && iso <= e.hasta);
  if (!ev) return false;
  const idsRiders = ev.escenarios.flatMap(e => e.bandas).map(b => b.rider?.archivoId).filter(Boolean);
  if (!idsRiders.length) return false;
  escribir(P + "evento", ev.nombre);
  const clave = ev.id + ":" + idsRiders.join(",");
  if (leer(P + "evento-cargado", "") === clave && V.hay?.evento) return true;
  const archivos = (await Promise.all(idsRiders.map(id => riders("readonly", st => st.get(id)).catch(() => null))))
    .filter(Boolean).map(g => new File([g.blob], g.nombre, {type: g.tipo}));
  if (!archivos.length) return false;
  escribir(P + "evento-cargado", clave);
  await subirArchivos(archivos, "cargar-evento");
  return true;
}

/* Con un rider ya cargado no hace falta la entrada: saludo corto y directo a los reels. */
function directoALosReels(){
  if (!V?.doc || !reels[1] || hashPendiente) return;   // con enlace directo se queda en esa banda
  if (actual === reels[0]) reels[1].scrollIntoView();
  const h = new Date().getHours(), ev = leer(P + "evento", "");
  aviso(`${h < 12 ? "Buen día" : h < 19 ? "Buenas tardes" : "Buenas noches"}, equipo${ev && V.espacio === "evento" ? ` · Hoy toca ${ev}` : ""}`);
}

// Las pestañas de arriba: Alistando / Bandas.
$b("pestanas").addEventListener("click", e => { const b = e.target.closest("[data-pestana]"); if (b) cambiarPestana(b.dataset.pestana); });

/* Notas: lo que se escribe se guarda solo; la foto de una nota queda en el celular. */
feed.addEventListener("input", e => {
  const t = e.target.closest("[data-nota-texto]"); if (!t) return;
  guardarBorrador(claveBorrador(t.dataset.notaTexto), {texto: t.value});
});
$b("nota-foto").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; const sec = notaFotoDe; notaFotoDe = null; if (!f || !sec) return;
  const blob = await achicar(f), k = "nota-foto-" + Date.now().toString(36);
  try { await idb("readwrite", st => st.put(blob, k)); } catch { return aviso("No se pudo guardar la foto"); }
  guardarBorrador(claveBorrador(sec), {foto: k});
  aviso("Foto lista: toca «Guardar nota»"); repintarQuieto();
});
