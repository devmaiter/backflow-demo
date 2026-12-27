let showSitio = {de: null, bandas: []};
let esperandoSenal = false;
function recargarConSenal(){
  if (esperandoSenal) return; esperandoSenal = true;
  addEventListener("online", () => location.reload(), {once: true});
}
const rutaLista = (nombre, que) => `listas/${nombre}.${que}.json`;
// El .show.json lo usan la lista y el letrero de «Ahora»: se pide una sola vez. null = esta lista no tiene show; si falla
// por falta de señal, rechaza y la próxima vez se vuelve a pedir.
const pedidosShow = new Map();
function leerShow(nombre){
  if (!pedidosShow.has(nombre)) {
    const p = fetch(rutaLista(nombre, "show"), {cache: "no-store"}).then(r => r.ok ? r.json() : r.status >= 500 ? Promise.reject(new Error("show " + r.status)) : null);
    pedidosShow.set(nombre, p); p.catch(() => pedidosShow.delete(nombre));
  }
  return pedidosShow.get(nombre);
}
const comoShow = (nombre, j) => ({de: nombre, firma: JSON.stringify(j), bandas: j?.bandas || [], mismo: j?.mismo || null, secciones: j?.secciones || null, inputs: null, planos: "cargando"});
async function cargarShow(nombre){
  if (!nombre || !/^[\w.-]+$/.test(nombre)) return [];
  if (showSitio.de === nombre && showSitio.revisado) return showSitio.bandas;
  let j; try { j = await leerShow(nombre); } catch { recargarConSenal(); return showSitio.de === nombre ? showSitio.bandas : []; }
  if (showSitio.de !== nombre || showSitio.firma !== JSON.stringify(j)) ponerShowDe(nombre, j);   // si es igual a la copia, nada cambia
  showSitio.revisado = true;
  return showSitio.bandas;
}
function ponerShowDe(nombre, j){
  showSitio = comoShow(nombre, j);
  if (showSitio.bandas.length) traerPlanos(nombre).catch(() => {});   // sin esperarlos: pesan más que toda la app
}
// Al abrir, la primera pantalla sale con la copia del celular: con sus pestañas y el día. Lo que diga el sitio la reemplaza.
function showDeCopia(){
  const nombre = V?.doc?.nombre; if (!nombre || showSitio.de) return;
  try { const j = JSON.parse(window.CopiaSitio?.ya(rutaLista(nombre, "show")) || "null"); if (j?.bandas?.length) ponerShowDe(nombre, j); } catch {}
}
async function traerPlanos(nombre){
  const QUE = ["plots", "inputs", "aros"], antes = {};
  const poner = (datos, como = "listos") => {
    if (showSitio.de !== nombre || QUE.every(q => datos[q] === antes[q]) && showSitio.planos === como) return;
    Object.assign(antes, datos);
    const [plots, inputs, aros] = QUE.map(q => { try { return JSON.parse(datos[q] || "null"); } catch { return null; } });
    showSitio.bandas = showSitio.bandas.map(({plano, aro, ...b}) => {
      if (plano) delete b.stageplot; if (aro) delete b.circulos;   // los que puso la copia
      return {...b, ...(!b.stageplot && plots?.[b.id] ? {stageplot: plots[b.id], plano: true} : {}), ...(!b.circulos && aros?.[b.id] ? {circulos: aros[b.id], aro: true} : {})};
    });
    showSitio.inputs = inputs?.bandas?.length ? inputs : null;
    showSitio.planos = como;
    if (arrancado && hayShow()) pintar();
  };
  // null = no hay de eso para esta lista; lo que falla no viene en la respuesta.
  const leerTodos = async (cuales, una) => Object.fromEntries((await Promise.all(cuales.map(q => una(rutaLista(nombre, q)).then(t => [q, t], () => null)))).filter(Boolean));
  const copia = await leerTodos(QUE, async r => window.CopiaSitio?.leer(r));
  if (copia.plots) poner(copia);
  for (let faltan = QUE, espera = 8000; faltan.length && showSitio.de === nombre; espera = Math.min(300000, espera * 2)) {
    const r = await leerTodos(faltan, async r => { const x = await fetch(r, {cache: "no-cache"}); if (x.status >= 500) throw new Error(r); return x.ok ? x.text() : null; });
    faltan = faltan.filter(q => !(q in r));
    poner({...antes, ...r}, faltan.length ? "sin señal" : "listos");
    if (faltan.length) await new Promise(ok => { addEventListener("online", ok, {once: true}); setTimeout(ok, espera); });
  }
}
// Un plano viene escrito dentro del JSON (data:…, hasta 300 KB de texto). Con un enlace corto, el HTML de las bandas pasa
// de 2 MB a 400 KB y dibujar tarda la mitad.
const planosHechos = new Map();   // banda → {dato, url}
function enlacePlano(id, dato){
  const m = /^data:([\w/+.-]+);base64,/.exec(dato); if (!m) return dato;
  if (planosHechos.get(id)?.dato !== dato) {
    try {
      const b = atob(dato.slice(m[0].length)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
      planosHechos.set(id, {dato, url: URL.createObjectURL(new Blob([a], {type: m[1]}))});
    } catch { return dato; }
  }
  return planosHechos.get(id).url;
}
function ponerShow(d, bandas){
  let n = 0;
  const hay = new Set(d.items.map(piezaDe)), diaId = d.items[0]?.diaId || "d-doc";
  for (const b of bandas) {
    if (!d.artistas.some(a => a.id === b.id)) d.artistas = [...d.artistas, {id: b.id, nombre: b.nombre}];
    (b.piezas || []).forEach((p, i) => {
      const x = {id: `show-${b.id}-${i}`, diaId, artistaId: b.id, cantidad: p.cantidad || 1, categoria: p.categoria || "Otro", grupo: p.grupo || "",
        referencia: p.referencia, descripcion: p.referencia, nota: p.nota || b.nota || null, propietario: {tipo: "propio"}, porConfirmar: false};
      if (hay.has(piezaDe(x))) return;
      d.items = [...d.items, x]; hay.add(piezaDe(x)); n++;
    });
  }
  return n;
}
// La etiqueta de capítulo en la portada de cada banda: la lista de bodega o una banda del show.
function capituloDe(b){
  const show = showSitio.bandas.find(x => x.id === b.artistaId);
  if (show) return `<p class="capitulo show" data-acc="ir" data-id="horarios" data-abrir="${esc(show.id)}" style="cursor:pointer">🎤 Show${show.nota ? ` · ${esc(show.nota)}` : ""} ›</p>${horarioDeBanda(show)}`;
  // Lo que no es del show es lo que se alista en bodega («Lista de bodega», «Lo que llevamos»…).
  return showSitio.bandas.length ? `<p class="capitulo">📦 Bodega</p>` : "";
}
const hayShow = () => !festival() && showSitio.bandas.length > 0 && datos().items.some(i => showSitio.bandas.some(b => b.id === i.artistaId));
// Dos páginas: 🕒 Horarios (pruebas, show y stage plots) y 🎤 Bandas. Se abre en Bandas.
const pestana = () => { const p = leer(P + "pestana", "bandas"); return p === "horarios" ? "horarios" : "bandas"; };
const claveDia = () => diaTrabajo().toDateString();
const diaElegido = () => leer(P + "todos-dia", "") !== claveDia() ? ""
  : (leer(P + "dia-elegido", "") || (leer(P + "todos-los-dias", false) === true ? "todos" : ""));
const elegirDia = v => { escribir(P + "dia-elegido", v); escribir(P + "todos-los-dias", v === "todos"); escribir(P + "todos-dia", claveDia()); pintar("primera"); };
const verTodosLosDias = () => diaElegido() === "todos";
const diasDelShow = () => enOrden((showSitio?.bandas || []).map(diaDe).filter(Boolean));
const diaCorto = d => { const m = String(d).match(/^([^\s]+)\s+(\d{1,2})/); return m ? m[1].slice(0, 3).replace(/^./, c => c.toUpperCase()) + " " + m[2] : d; };
function showsDeHoy(){
  if (!hayShow()) return null;
  const hoy = diaTrabajo(), l = showSitio.bandas.filter(sh => esHoy(diaDe(sh), hoy));
  if (l.length) return l;
  const prox = diasDelShow().find(d => fechaDe(d) && !yaPaso(d));
  if (!prox) return null;   // el evento ya pasó: salen todos
  const pl = showSitio.bandas.filter(sh => diaDe(sh) === prox);
  pl.proximo = prox;
  return pl;
}
function bandasDelDia(){
  const e = diaElegido();
  if (e && e !== "todos") { const l = showSitio.bandas.filter(sh => diaDe(sh) === e); if (l.length) { l.proximo = e; return l; } }
  return showsDeHoy();
}
const filtroHoy = () => !verTodosLosDias() && bandasDelDia();
// El botón va en la barra de pestañas (al lado de Horarios y Bandas), no en el feed: allá lo tapa la barra.
function pintarSoloHoy(){
  const nav = document.getElementById("pestanas"); if (!nav) return;
  let b = document.getElementById("solo-hoy");
  const hoyL = showsDeHoy(), dias = diasDelShow();
  if (!hayShow() || !hoyL && dias.length < 2) { b?.remove(); return; }
  if (b && b.tagName !== "SELECT") { b.remove(); b = null; }
  if (!b) {
    b = document.createElement("select"); b.id = "solo-hoy"; b.setAttribute("aria-label", "Ver día");
    b.addEventListener("change", () => elegirDia(b.value));
    nav.append(b);
  }
  const cada = l => l.map(d => [d, "📅 " + diaCorto(d)]);
  const ops = hoyL ? [["", "📅 " + (hoyL.proximo ? diaCorto(hoyL.proximo) : "Hoy")], ...cada(dias.filter(d => d !== hoyL.proximo && !esHoy(d))), ["todos", "📅 Todos"]]
    : [["", "📅 Todos"], ...cada(dias)];
  const html = ops.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
  if (b.dataset.ops !== html) { b.innerHTML = html; b.dataset.ops = html; }
  const e = diaElegido(); b.value = ops.some(o => o[0] === e) ? e : "";
}
document.addEventListener("click", e => {
  if (!e.target.closest('[data-acc="todos-los-dias"]')) return;
  elegirDia("todos");
});
// Si la app queda abierta, a las 6 a.m. pasa sola al día nuevo.
let diaPintado = diaTrabajo().toDateString();
setInterval(() => { const d = diaTrabajo().toDateString(); if (d === diaPintado || document.activeElement?.matches?.("input, textarea, [contenteditable]")) return; diaPintado = d; try { pintar(null); } catch {} }, 60000);
function bandasDePestana(bs){
  if (!hayShow()) return bs;
  const show = new Set((filtroHoy() || showSitio.bandas).map(b => b.id));
  return bs.filter(b => show.has(b.artistaId));
}
function pintarPestanas(){
  const nav = $b("pestanas"); if (!nav) return;
  const ver = hayShow();
  nav.hidden = !ver;
  document.documentElement.classList.toggle("con-pestanas", ver);
  const bi = nav.querySelector('[data-pestana="inputs"]'); if (bi) bi.hidden = true;
  nav.querySelectorAll("[data-pestana]").forEach(b => b.setAttribute("aria-current", String(b.dataset.pestana === pestana())));
}
function cambiarPestana(p){
  if (p === pestana()) return reels[1]?.scrollIntoView({behavior: "smooth"});
  escribir(P + "pestana", p); pintarPestanas(); pintar("primera");
}
let showDe = null;
async function asegurarShow(){
  if (!V?.doc || showDe === V.doc.nombre + "|" + V.doc.cuando) return;
  showDe = V.doc.nombre + "|" + V.doc.cuando;
  const bandas = await cargarShow(V.doc.nombre); if (!bandas.length) return;
  const r = rehacer();
  if (!r.cambio) { if (hayShow()) { pintarPestanas(); pintar(); irAlEnlace(); } return; }
  showDe = null;   // cambió: se revisa otra vez y ahí se pintan las pestañas
  if (r.delShow) aviso(`Show: ${bandas.map(b => b.nombre).join(", ")} ${bandas.length === 1 ? "lista" : "listas"} para fotos y notas`);
}
let recuperadoDe = null;
async function recuperarPiezas(){
  if (!V?.doc || recuperadoDe === V.doc.nombre + "|" + V.doc.cuando) return;
  recuperadoDe = V.doc.nombre + "|" + V.doc.cuando;
  const faltan = await piezasRecuperables(); if (!faltan.length) return;
  for (const x of faltan) guardarAgregado(x);
  if (!rehacer().cambio) return;
  const n = faltan.length;
  aviso(`Recuperé ${n} ${n === 1 ? "pieza" : "piezas"} con sus fotos y chulos: ${faltan.map(x => corto(x.referencia)).join(", ")}`);
}
