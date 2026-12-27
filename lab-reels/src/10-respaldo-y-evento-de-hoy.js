const blobADataURL = b => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => mal(r.error); r.readAsDataURL(b); });
/* Sumar un estado guardado al de ahora sin perder nada: los chulos, los "no hace falta" y la papelera se
   unen; las fotos de cada pieza o banda se unen; lo que no estaba se agrega; un documento abierto se queda.
   Solo entran claves de la app (las de PREFIJOS) con texto; lo demás del archivo se ignora.
   Devuelve cuántos datos no se pudieron guardar (0 = todo entró). */
function sumarEstado(otro){
  const unir = (a, b) => [...new Map([...a, ...b].map(x => [JSON.stringify(x), x])).values()];
  let fallos = 0;
  const poner = (k, t) => { if (!Almacen.ponerCrudo(k, t)) fallos++; };
  for (const [k, v] of Object.entries(otro || {})) {
    if (!PREFIJOS.test(k) || typeof v !== "string") continue;
    const actual = Almacen.crudo(k);
    try {
      if (actual === null) { poner(k, v); continue; }
      const A = JSON.parse(actual), B = JSON.parse(v);
      if (Array.isArray(A) && Array.isArray(B)) { poner(k, JSON.stringify(unir(A, B))); continue; }
      if (k === P + "tablero" && A && B) {
        const fotos = {...(B.fotos || {})};
        for (const [c, fs] of Object.entries(A.fotos || {})) fotos[c] = unir(fotos[c] || [], fs);
        poner(k, JSON.stringify({...B, ...A, pruebas: A.pruebas || B.pruebas, evento: A.evento || B.evento, fotos}));
      }
      // Cualquier otro valor que ya existe se deja como está (lo de ahora manda).
    } catch {}
  }
  return fallos;
}
/* Copia interna automática (en este celular): una al día y antes de cualquier cosa que reemplace algo
   (borrar el documento, subir otro, cargar un respaldo). Se guardan las 5 últimas. */
async function instantanea(motivo){
  try {
    const ls = {};
    for (const k of Almacen.claves()) if (PREFIJOS.test(k)) ls[k] = Almacen.crudo(k);
    const clave = "instantanea-" + new Date().toISOString();
    await idb("readwrite", st => st.put(new Blob([JSON.stringify({motivo, ls})], {type: "application/json"}), clave));
    const todas = (await idb("readonly", st => st.getAllKeys())).filter(k => String(k).startsWith("instantanea-")).sort();
    for (const k of todas.slice(0, -5)) await idb("readwrite", st => st.delete(k));
  } catch {}
}
async function instantaneas(){
  try { return (await idb("readonly", st => st.getAllKeys())).filter(k => String(k).startsWith("instantanea-")).sort().reverse(); } catch { return []; }
}
{
  const hoy = new Date().toISOString().slice(0, 10);
  if (leer(P + "instantanea-dia", "") !== hoy) { escribir(P + "instantanea-dia", hoy); setTimeout(() => instantanea("la del día"), 4000); }
}
async function elegirInstantanea(){
  const ks = await instantaneas();
  const motivos = {};
  for (const k of ks) { try { motivos[k] = JSON.parse(await (await idb("readonly", st => st.get(k))).text()).motivo || ""; } catch {} }
  const hora = k => new Date(k.replace("instantanea-", "")).toLocaleString("es-CO", {day: "numeric", month: "short", hour: "numeric", minute: "2-digit"});
  const panel = $b("panel-filtros");
  panel.innerHTML = `<h4>Copias internas</h4>
    <p class="nota">La app guarda sola una copia al día y antes de borrar o reemplazar algo. Al volver a una, se <b>suma</b> a lo de ahora: no se pierde ningún chulo ni foto.</p>
    ${ks.length ? ks.map(k => `<div class="botones"><button class="btn sec" data-instantanea="${esc(k)}" style="text-transform:none;text-align:left">${esc(hora(k))}<small style="display:block;font:400 13px/1.2 'IBM Plex Sans',sans-serif;opacity:.75">${esc(motivos[k] || "")}</small></button></div>`).join("") : `<p class="nota">Todavía no hay copias internas.</p>`}
    <div class="botones"><button class="btn" data-cerrar>Cerrar</button></div>`;
}
$b("filtros").addEventListener("click", async e => {
  const k = e.target.closest("[data-instantanea]")?.dataset.instantanea; if (!k) return;
  e.stopImmediatePropagation();
  try {
    const blob = await idb("readonly", st => st.get(k)); const r = JSON.parse(await blob.text());
    await instantanea("antes de volver a una copia");
    const faltan = sumarEstado(r.ls || {});
    aviso(faltan ? `⚠ Copia sumada a medias: ${faltan} ${faltan === 1 ? "dato no entró" : "datos no entraron"}. Volviendo a abrir…` : "Copia sumada. Volviendo a abrir…", faltan ? 4000 : 1800);
    setTimeout(() => location.replace(location.pathname), faltan ? 4000 : 800);
  } catch { aviso("No se pudo abrir esa copia"); }
}, true);
async function avisarEventoNuevo(){
  if (MARCA) return;
  let e; try { const r = await fetch(ENTORNO.rutas.hoy + "evento.json?t=" + Date.now(), {cache: "no-store"}); if (!r.ok) return; e = await r.json(); } catch { return; }
  if (!Array.isArray(e?.listas) || !e.listas.length || !/^[\w.-]{1,60}$/.test(e.doc || "")) return;
  if (!e.listas.every(r => /^listas\/[\w.-]+\.(txt|pdf|xlsx|csv)$/.test(r))) return;
  if (V?.doc?.nombre === e.doc) return;
  const delSitio = !V?.doc || leer(P + "docs-de-lista", []).includes(V.doc.nombre) || /^(salida|listado)-\d{4}-\d{2}-\d{2}$/.test(V.doc.nombre);
  const ir = `?lista=${e.listas.map(encodeURIComponent).join(",")}&doc=${encodeURIComponent(e.doc)}`;
  if (delSitio) { location.replace(ir); return; }
  if (leer(P + "evento-visto", "") === e.doc) return;
  document.getElementById("evento-nuevo")?.remove();
  const el = Object.assign(document.createElement("div"), {id: "evento-nuevo", className: "evento-nuevo"});
  el.innerHTML = `<span>📅 Evento de hoy: <b>${esc(e.titulo || e.doc)}</b></span><a href="${ir}">Abrir</a><button aria-label="Cerrar">×</button>`;
  el.querySelector("button").addEventListener("click", () => { escribir(P + "evento-visto", e.doc); el.remove(); });
  document.body.append(el);
}
/* Aviso de cambios sin respaldo: cada chulo, foto o pieza agregada suma uno; al guardar el respaldo vuelve a 0. */
function huboCambio(){ escribir(P + "cambios", leer(P + "cambios", 0) + 1); pintarPendiente(); }
function pintarPendiente(){
  let el = document.getElementById("pendiente");
  const n = leer(P + "cambios", 0);
  // Nunca se ha guardado un respaldo y ya hay chulos o fotos: también se avisa.
  const hayDatos = Almacen.claves().some(k => k.startsWith(P + "chulos") && (Almacen.crudo(k) || "[]") !== "[]") || Object.keys(V?.fotos || {}).length > 0;
  const primero = !n && !leer(P + "ultimo-respaldo", "") && hayDatos;
  if (!n && !primero) { el?.remove(); return; }
  if (!el) { el = Object.assign(document.createElement("button"), {id: "pendiente", className: "pendiente"}); el.addEventListener("click", guardarRespaldo); document.body.append(el); }
  el.textContent = primero ? "💾 Guarda tu primer respaldo" : `💾 ${n} ${n === 1 ? "cambio" : "cambios"} sin respaldo · Guardar`;
}
let respaldando = false;
async function guardarRespaldo(){
  if (respaldando) return; respaldando = true;
  try {
    aviso("Armando el respaldo…");
    const ls = {}, hoy = new Date(), dos = n => String(n).padStart(2, "0");
    for (const k of Almacen.claves()) if (PREFIJOS.test(k)) ls[k] = Almacen.crudo(k);
    // Por partes: con muchas fotos, armarlo en un solo texto se comía la memoria del celular.
    const partes = [`{"formato":"respaldo-lab-reels/1","cuando":${JSON.stringify(hoy.toISOString())},"localStorage":${JSON.stringify(ls)},"fotos":{`];
    // Lo que no se pueda leer (todo, o una foto dañada) se dice, y el respaldo no cuenta como completo.
    let n = 0, sinLeer = 0;
    const archivos = await Almacen.listarArchivos(ENTORNO.bases.fotos).catch(() => null);
    for (const [k, v] of archivos || []) {
      if (!(v instanceof Blob) || /^(instantanea-|sitio:listas\/)/.test(String(k))) continue;
      let url; try { url = await blobADataURL(v); } catch { sinLeer++; continue; }
      partes.push(new Blob([(n++ ? "," : "") + JSON.stringify(String(k)) + ":" + JSON.stringify(url)]));
    }
    partes.push("}}");
    const f = `${hoy.getFullYear()}-${dos(hoy.getMonth() + 1)}-${dos(hoy.getDate())}-${dos(hoy.getHours())}${dos(hoy.getMinutes())}`;
    const r = await GuardarArchivo(new File(partes, `respaldo-reels-${f}.json`, {type: "application/json"}), {titulo: "Respaldo de los reels", compartir: true});
    if (!r.listo) return r.motivo && aviso(r.motivo, 6000);
    if (!archivos || sinLeer) return aviso(`⚠ Respaldo ${r.como} ${archivos ? `sin ${sinLeer} ${sinLeer === 1 ? "foto" : "fotos"}` : "SIN fotos"}: no se pudieron leer. Los cambios siguen pendientes`, 6000);
    escribir(P + "cambios", 0); escribir(P + "ultimo-respaldo", new Date().toISOString()); pintarPendiente();
    aviso(`Respaldo ${r.como}: ${n} ${n === 1 ? "foto" : "fotos"} y los chulos`, 3000);
    if (!$b("filtros").hidden && hojaModo === "ajustes") pintarAjustes();
  } finally { respaldando = false; }
}
$b("respaldo-archivo").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  let r; try { r = JSON.parse(await f.text()); } catch { return aviso("Ese archivo no es un respaldo"); }
  if (r?.formato !== "respaldo-lab-reels/1") return aviso("Ese archivo no es un respaldo de los reels");
  // Las fotos se suman (no se borra ninguna); lo guardado en el celular se reemplaza por lo del respaldo.
  // Solo entra lo que viene DENTRO del archivo (fotos, videos y audios), nunca direcciones de afuera.
  let malas = 0;
  for (const [k, url] of Object.entries(r.fotos || {})) {
    if (typeof url !== "string" || !/^data:(image\/|video\/|audio\/|application\/octet-stream)/.test(url) || /^(instantanea-|sitio:)/.test(k)) { malas++; continue; }
    try { const blob = await (await fetch(url)).blob(); await idb("readwrite", st => st.put(blob, k)); } catch { malas++; }
  }
  await instantanea("antes de cargar un respaldo");
  const propios = leer(P + "cambios", 0);   // lo de este celular que todavía no está en ningún respaldo sigue pendiente
  const datosFuera = sumarEstado(r.localStorage || {}), completo = !malas && !datosFuera;
  if (completo) { escribir(P + "cambios", propios); if (!propios) escribir(P + "ultimo-respaldo", new Date().toISOString()); }
  const falto = [malas && `${malas} ${malas === 1 ? "foto no entró" : "fotos no entraron"}`, datosFuera && `${datosFuera} ${datosFuera === 1 ? "dato no entró" : "datos no entraron"}`].filter(Boolean).join(" y ");
  aviso(completo ? "Respaldo cargado (sumado a lo que había). Volviendo a abrir…" : `⚠ Respaldo cargado a medias: ${falto}. Volviendo a abrir…`, completo ? 1800 : 4000);
  setTimeout(() => location.replace(location.pathname), completo ? 800 : 4000);
});
// Que el navegador no borre los datos de la app (fotos y chulos) cuando le falte espacio.
navigator.storage?.persist?.().catch(() => {});

function verFoto(img){
  const v = $b("visor"), b = v.querySelector(".borrar-foto");
  if (!img.src) return;
  v.querySelector("img").src = img.src;
  b.hidden = img.dataset.foto.startsWith("url:"); b.textContent = "Borrar esta foto"; delete b.dataset.seguro;
  b.dataset.foto = img.dataset.foto; b.dataset.banda = img.dataset.banda;
  v.hidden = false;
}
