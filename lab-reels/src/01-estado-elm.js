/* ── El estado vive en el núcleo en Elm (app/src/Backline/Tablero.elm): el documento, el perfil
   (admin o empleado), el modo (normal o festival), la búsqueda, los filtros y las fotos de cada banda.
   Elm decide qué puede hacer cada perfil y devuelve la vista; aquí solo se dibuja y se guarda. ── */
function estadoGuardado(){
  const t = leer(P + "tablero", null);
  if (t) return t;
  // Lo que se subió antes de que existiera el núcleo: se trae tal cual.
  const viejo = leer(P + "doc", null);
  return viejo ? {doc: viejo} : null;
}
const alAbrir = estadoGuardado();
const tablero = Elm.Tablero.init({flags: alAbrir});
let V = null;                 // la última vista que mandó Elm
let arrancado = false;
let destinoPendiente = null;  // a qué reel ir cuando llegue la próxima vista
const documentos = {pruebas: alAbrir?.pruebas || alAbrir?.doc || null, evento: alAbrir?.evento || null};
function enviar(m){
  const cual = V?.espacio === "evento" ? "evento" : "pruebas";
  if (m.tipo === "cargar") documentos[V?.perfil === "admin" ? cual : "pruebas"] = m.doc;   // la misma regla de Elm
  if (m.tipo === "cargar-evento") documentos.evento = m.doc;
  if (m.tipo === "borrar") documentos[cual] = null;
  tablero.ports.entrada.send(m);
}
let esperadas = 0, tEsperadas = null, porGuardar = null;
function enviarVarios(ms){
  if (!ms.length) return;
  esperadas += ms.length; esperarVistas(); ms.forEach(enviar);
}
// Si alguna no contesta (un mensaje que Elm no entiende), se dibuja con lo que haya.
function esperarVistas(){ clearTimeout(tEsperadas); tEsperadas = setTimeout(() => { if (esperadas) { esperadas = 0; mostrarVista(); } }, 500); }
const guardarTablero = v => { if (escribir(P + "tablero", v)) escribir(P + "doc", null); };   // lo viejo solo se quita si lo nuevo quedó
tablero.ports.guardar.subscribe(v => { if (esperadas) porGuardar = v; else { porGuardar = null; guardarTablero(v); } });
tablero.ports.error.subscribe(e => console.warn("tablero:", e));
tablero.ports.vista.subscribe(v => {
  V = v;
  if (esperadas && --esperadas) return esperarVistas();
  clearTimeout(tEsperadas); mostrarVista();
});
function mostrarVista(){
  if (porGuardar) { guardarTablero(porGuardar); porGuardar = null; }
  cargarFotosSitio();
  if (arrancado) setTimeout(() => recuperarPiezas().catch(() => {}).then(() => asegurarShow()).catch(() => {}), 600);
  pintarBarra();
  if (!arrancado) return;   // la primera vista la pinta el arranque
  const destino = destinoPendiente; destinoPendiente = null;
  pintar(destino);
  if (!document.getElementById("filtros").hidden) pintarFiltros();
  irAlEnlace();
}
let hashPendiente = location.hash.length > 1 && location.hash !== "#intro" ? location.hash.slice(1) : null;
function irAlEnlace(){
  const el = hashPendiente && document.getElementById(hashPendiente);
  if (el) el.scrollIntoView();
}
// Se sigue respetando mientras arranca (cada repintada vuelve a la banda del enlace); se suelta al tocar o a los 8 s.
function soltarEnlace(){ const soltar = () => { hashPendiente = null; }; ["touchstart","wheel","keydown","pointerdown"].forEach(t => addEventListener(t, soltar, {once: true, passive: true})); setTimeout(soltar, 8000); }
if (hashPendiente) soltarEnlace();

// Las cuentas del horario viven en backline/horario.js (se prueban en Node); aquí solo se les ponen nombres cortos.
const {tramo, minDeTrabajo, fechaDe, esHoy, yaPaso, enOrden, bandaDeAhora, horaTxt} = Horario;
const diaTrabajo = () => Horario.diaTrabajo(Date.now());
const pasoBanda = artistaId => yaPaso(diaDe(showSitio?.bandas?.find(x => x.id === artistaId) || {}));
/* En tiempo real: revisa la hora cada 30 s y, cuando entra otra banda, salta a ella. Si alguien tocó la pantalla
   hace menos de 1 minuto, espera para no sacarlo de lo que está mirando. */
let bandasDelShow = null, bandaAuto = null, ultimoToque = 0;
["touchstart","wheel","keydown","pointerdown"].forEach(t => addEventListener(t, () => { ultimoToque = Date.now(); }, {passive: true}));
async function irALaBandaDeAhora(inicial){
  if (inicial && (hashPendiente || location.hash.length > 1)) return;
  if (!bandasDelShow) {
    const doc = new URLSearchParams(window.LISTA_FIJA || location.search || "").get("doc"); if (!doc) return;
    try { bandasDelShow = (await leerShow(doc))?.bandas || []; } catch { return; }   // sin señal: en la próxima vuelta
  }
  pintarLetrero();
  const hoy = new Date(), x = bandaDeAhora(bandasDelShow, hoy);
  const clave = x ? x.b.id + "|" + x.que : null;
  if (!x || clave === bandaAuto) return;
  if (!inicial && Date.now() - ultimoToque < 60000) return;   // está mirando algo: se intenta en la próxima vuelta
  bandaAuto = clave;
  const id = "banda-" + slug(x.b.id);
  if (inicial) { if (hashPendiente) return; hashPendiente = id; soltarEnlace(); irAlEnlace(); }
  else document.getElementById(id)?.scrollIntoView({behavior: "smooth"});
  const ahora = minDeTrabajo(hoy);
  aviso(`${x.t[0] <= ahora ? "Ahora" : "Sigue"}: ${x.b.nombre} · ${x.que}`);
}
setInterval(() => irALaBandaDeAhora(false).catch(() => {}), 30000);
function pintarLetrero(){
  if (!bandasDelShow) return;
  const {ya, sig} = Horario.ahoraYSigue(bandasDelShow, new Date());
  let el = document.getElementById("letrero-ahora");
  if (!ya && !sig) { el?.remove(); return; }
  if (!el) {
    el = document.createElement("div"); el.id = "letrero-ahora";
    el.style.cssText = "position:fixed;z-index:9;left:10px;right:70px;bottom:calc(env(safe-area-inset-bottom) + 10px);background:rgba(var(--fondo-rgb),.92);backdrop-filter:blur(8px);border-left:4px solid var(--accent);border-radius:8px;padding:7px 10px;font-size:13px;line-height:1.4;color:var(--ink);cursor:pointer";
    el.addEventListener("click", e => { const id = e.target.closest("[data-banda]")?.dataset.show; if (id) irABandaShow(id); });
    document.body.append(el);
  }
  const fila = (rot, x, cuando) => `<div data-banda="banda-${esc(slug(x.b.id))}" data-show="${esc(x.b.id)}"><b style="color:var(--accent)">${rot}:</b> ${esc(x.b.nombre)} · ${x.que === "show" ? "🎤 show" : "🎚 prueba"} ${cuando}</div>`;
  el.innerHTML = (ya ? fila("Ahora", ya, "hasta " + horaTxt(ya.t[1])) : "") + (sig ? fila("Sigue", sig, horaTxt(sig.t[0])) : "");
}
setInterval(pintarLetrero, 30000);
function irABandaShow(showId){
  const esta = () => document.getElementById("banda-" + slug(showId));
  if (datosCompletos().items.some(x => x.artistaId === showId)) {
    if (!esta() && hayShow() && pestana() !== "bandas") { escribir(P + "pestana", "bandas"); pintarPestanas(); pintar(null); }
    if (!esta() && V.hayFiltro) { document.getElementById("buscar").value = ""; enviar({tipo: "limpiar"}); }
    if (!esta() && diaElegido()) elegirDia("");
  }
  const el = esta();
  if (el) { const s = el.querySelector(".slides"); if (s) s.scrollTo({top: 0, left: 0, behavior: "instant"}); el.scrollIntoView({behavior: "smooth"}); return; }
  // Sin listado: su fila en Horarios.
  if (pestana() !== "horarios") { escribir(P + "pestana", "horarios"); pintarPestanas(); pintar(null); }
  const fila = () => document.querySelector(`#horarios [data-banda-hor="${CSS.escape(showId)}"]`);
  if (!fila() && diaElegido()) elegirDia("");
  document.getElementById("horarios")?.scrollIntoView({behavior: "smooth"});
  setTimeout(() => fila()?.scrollIntoView({behavior: "smooth", block: "center"}), 350);
}

/* Se guardan por pieza (banda, sección y nombre), no por el número del ítem: así sobreviven a volver a abrir
   la misma lista o a que la lista se actualice. Antes se guardaban por "nombre|cuando" + "doc-N"; esos se
   recuperan al cargar (ver migrarChulos). */
const claveChulos = () => P + "chulos2:" + (V?.doc ? V.doc.nombre : "");

let chulos = new Set();   // ids de ítems del documento abierto que tienen chulo
/* Los cambios hechos a mano van en una capa encima de la lista (backline/ediciones.js). `origen` es lo que decía la
   lista de cada pieza cambiada: con eso el chulo y las fotos siguen con su pieza aunque le cambien el nombre. */
const claveDoc = doc => doc.nombre + "|" + doc.cuando;
let origenGuardado = leer(P + "origen", null);
const origen = () => { const doc = docCompleto(); return doc && origenGuardado?.doc === claveDoc(doc) ? origenGuardado : Ediciones.VACIO; };
function guardarOrigen(doc, o){ origenGuardado = {doc: claveDoc(doc), ...o}; escribir(P + "origen", origenGuardado); }
const refOriginal = x => origen().piezas[x.id]?.antes?.referencia ?? x.referencia;
function clavesDeChulo(d){
  const m = Ediciones.clavesDe(d.items, piezaDe), o = origen().piezas;
  for (const x of d.items) if (o[x.id]?.clave) m.set(x.id, o[x.id].clave);
  return m;
}
function cargarChulos(){
  const d = V?.doc ? datos() : null; if (!d) { chulos = new Set(); return; }
  const guardadas = new Set(leer(claveChulos(), []));
  migrarChulos(d, guardadas);
  const claves = clavesDeChulo(datosCompletos());
  chulos = new Set(d.items.filter(x => guardadas.has(claves.get(x.id))).map(x => x.id));
}
function migrarChulos(d, guardadas){
  const viejas = Almacen.claves().filter(k => k.startsWith(P + "chulos:" + V.doc.nombre + "|"));
  if (!viejas.length) return;
  const porId = new Map(d.items.map(x => [x.id, x]));
  for (const k of viejas) {
    const actual = k === P + "chulos:" + V.doc.nombre + "|" + V.doc.cuando;
    for (const id of leer(k, [])) {
      const n = Number(String(id).replace("doc-", ""));
      // De una carga anterior solo se confía en el número si es del tramo que no cambió entre versiones de la
      // lista (en la lista a mano, del bombo a los primeros PSM: doc-0 … doc-13).
      if (porId.has(id) && (actual || (V.doc.nombre === "lista-a-mano" && n <= 13))) guardadas.add(piezaDe(porId.get(id)));
    }
    // La clave vieja no se borra: queda de respaldo en el dispositivo.
  }
  escribir(claveChulos(), [...guardadas]);
}
function marcarChulo(id){
  const x = datos().items.find(i => i.id === id); if (!x) return;
  const guardadas = new Set(leer(claveChulos(), [])), k = clavesDeChulo(datosCompletos()).get(x.id) || piezaDe(x);
  guardadas.has(k) ? guardadas.delete(k) : guardadas.add(k);
  if (!escribir(claveChulos(), [...guardadas])) return;   // sin espacio: no se pinta un chulo que no quedó
  chulos.has(id) ? chulos.delete(id) : chulos.add(id);
  document.querySelectorAll(`[data-item="${CSS.escape(id)}"]`).forEach(el => el.classList.toggle("hecho", chulos.has(id)));
  navigator.vibrate?.(15);
  // En «Todo el equipo» el contador de listas cambia al tocar.
  const kOk = document.querySelector("#resumen .kpi.ok b"); if (kOk) kOk.textContent = datos().items.filter(i => chulos.has(i.id)).length;
  huboCambio();
}
let listos = new Set();
const cargarListos = () => { listos = new Set(leer(P + "listos:doc", [])); };
const guardarListos = () => escribir(P + "listos:doc", [...listos]);
const VACIO = {artistas: [], dias: [], bloques: [], stagePlots: [], items: []};
const datos = () => V?.doc?.datos || VACIO;
const docCompleto = () => documentos[V?.espacio === "evento" ? "evento" : "pruebas"] || V?.doc || null;
const datosCompletos = () => docCompleto()?.datos || VACIO;
const titulo = () => V?.doc ? V.doc.nombre : "Sube un documento para empezar";
const festival = () => V?.modo === "festival";

/* El holograma de cada reel: el del equipo principal del grupo (en "Teclado" sin teclados,
   solo bases, salen las bases) y armado solo con lo que pide ese grupo. */
const PRINCIPAL = {"Batería": ["Batería", "Platillos"], "Bajo": ["Ampli bajo", "Bajo"], "Guitarra": ["Ampli guitarra", "Guitarra"], "Teclado": ["Teclado"]};
const PRIORIDAD = ["Batería","Ampli bajo","Ampli guitarra","Teclado","Percusión","Platillos","Guitarra","Bajo","Bases","In ears","Consolas"];
const sinNum = r => r.replace(/\s\d$/, "");   // "Guitarra 1" se ve como Guitarra
function catHolograma(reel, items){
  reel = sinNum(reel);
  const hay = new Set(items.map(i => i.categoria));
  if (reel === "Extras") return reel;   // Extras lleva su emoji, no holograma
  return [...(PRINCIPAL[reel] || [reel]), ...PRIORIDAD].find(c => hay.has(c)) || reel;
}

const normRef = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const canonRef = t => { const n = normRef(t), c = showSitio.mismo?.[n]; return c ? normRef(c) : n; };
const showMeta = id => { const b = showSitio.bandas.find(x => x.id === id); return b && b.dia && b.stage ? b : null; };

/* Agrupa los ítems por reel: totales por día (se suman), "a tener" = máximo entre días,
   resumen por referencia y una ficha por banda. */
function armar(d){
  const art = Object.fromEntries(d.artistas.map(a => [a.id, a.nombre]));
  const dia = Object.fromEntries(d.dias.map(x => [x.id, x.nombre]));
  const corto = Object.fromEntries(d.dias.map(x => [x.id, x.nombre.replace(/^(\S{3})\S*/, "$1").replace(/ · .*/, "")]));
  const show = {}; for (const b of d.bloques) if (b.tipo === "show" && b.artistaId) show[b.diaId + "|" + b.artistaId] = b;
  const plot = {}; for (const p of d.stagePlots) plot[p.artistaId] = BASE_IMG + p.archivo;
  const diasShow = d.dias.filter(x => x.tipo === "show").map(x => x.id);
  const cats = new Map();
  for (const it of d.items) {
    const r = reelDe(it);
    if (!cats.has(r)) cats.set(r, []);
    cats.get(r).push(it);
  }
  const porGrupo = d.items.some(i => i.grupo);
  const pos = c => REELES.indexOf(c);
  // Todo lo de cada banda y día, en el orden del documento: la ficha se muestra como viene en el rider.
  const deBanda = new Map();
  for (const it of d.items) { if (it.sinBanda) continue; const k = it.diaId + "|" + it.artistaId; if (!deBanda.has(k)) deBanda.set(k, []); deBanda.get(k).push(it); }
  return [...cats.keys()].sort((a,b) => pos(a) - pos(b)).map(cat => {
    const items = cats.get(cat);
    const porDia = Object.fromEntries(diasShow.map(id => [id, 0]));
    const refs = new Map(), bandas = new Map();
    for (const it of items) {
      porDia[it.diaId] = (porDia[it.diaId] || 0) + it.cantidad;
      // Con show.json (día y stage de cada banda): las bandas de un mismo stage tocan una tras otra y
      // comparten el equipo, así que por stage cuenta lo máximo de una banda; los stages del día se suman.
      // La misma pieza escrita distinto en otra hoja («mismo» en el show.json) cuenta como una sola.
      const m = showMeta(it.artistaId), rk = canonRef(it.referencia);
      const r = refs.get(rk) || {ref: showSitio.mismo?.[normRef(it.referencia)] || it.referencia, dias:{}};
      const dk = m ? "todo" : it.diaId, sk = m ? m.stage : it.artistaId;   // el equipo de cada stage se queda todos los días (igual que el consolidado)
      const dd = r.dias[dk] || (r.dias[dk] = {}), ss = dd[sk] || (dd[sk] = {});
      ss[it.artistaId] = (ss[it.artistaId] || 0) + it.cantidad;
      refs.set(rk, r);
      if (it.sinBanda) continue; // listado general: solo en los totales
      const k = it.diaId + "|" + it.artistaId;
      if (!bandas.has(k)) bandas.set(k, {nombre: art[it.artistaId] || it.artistaId, dia: dia[it.diaId], show: show[k], plot: plot[it.artistaId], items: []});
      bandas.get(k).items.push(it);
    }
    // Pide / propuesta de este reel. Las dos columnas del Excel no van alineadas renglón por
    // renglón, así que cada lado entra por su propio reel y se compara el total.
    for (const c of d.comparaciones || []) {
      const enReel = l => !!l && reelDe({grupo: l.grupo, categoria: l.categoria, referencia: l.texto}) === cat;
      const filas = c.filas.filter(f => enReel(f.pide) || enReel(f.propone))
        .map(f => ({fila: f.fila, pide: enReel(f.pide) ? f.pide : null, propone: enReel(f.propone) ? f.propone : null}));
      if (!filas.length) continue;
      const k = c.diaId + "|" + c.artistaId;
      if (!bandas.has(k)) bandas.set(k, {nombre: art[c.artistaId] || c.artistaId, dia: dia[c.diaId], show: show[k], plot: plot[c.artistaId], items: []});
      const b = bandas.get(k);
      b.cmp = [...(b.cmp || []), ...filas];
      const piezas = l => l ? (l.cantidad ?? 1) : 0;
      b.pide = (b.pide || 0) + filas.reduce((s, f) => s + piezas(f.pide), 0);
      b.propone = (b.propone || 0) + filas.reduce((s, f) => s + piezas(f.propone), 0);
    }
    // Como viene en el rider: las secciones de la banda que tienen algo de este reel,
    // completas y en su orden ("DRUM" con su pedal y su banqueta, aunque esos sean de otra categoría).
    for (const [k, b] of bandas) {
      const secciones = [];
      for (const it of deBanda.get(k) || []) {
        const g = it.grupo || "";
        let s = secciones.find(x => x.grupo === g);
        if (!s) secciones.push(s = {grupo: g, items: []});
        s.items.push(it);
      }
      b.secciones = secciones.filter(s => s.items.some(it => reelDe(it) === cat));
    }
    const resumen = [...refs.values()].map(r => ({ref: r.ref, q: Math.max(...Object.values(r.dias).map(dd =>
      Object.values(dd).reduce((s, ss) => s + Math.max(...Object.values(ss)), 0)))})).sort((a,b) => porGrupo ? 0 : b.q - a.q || a.ref.localeCompare(b.ref));   // con grupos, como en el rider
    const orden = [...bandas.values()].sort((a,b) => (a.dia + (a.show?.inicio || "")).localeCompare(b.dia + (b.show?.inicio || "")));
    // Lo grande de la portada son las bandas (por banda y día) que tienen algo en este reel.
    const equipos = orden.filter(b => b.items.length).length;
    const bandasPorDia = {};
    for (const [k, b] of bandas) if (b.items.length) { const id = k.split("|")[0]; bandasPorDia[id] = (bandasPorDia[id] || 0) + 1; }
    return {cat, id: slug(cat), items, holo: catHolograma(cat, items), porDia, bandasPorDia, corto, aTener: resumen.reduce((s,r) => s + r.q, 0), equipos, resumen, bandas: orden, dudosos: items.filter(i => i.porConfirmar).length};
  });
}

function dueno(p){
  if (p === "ARTISTA") return {tipo: "tercero", nombre: "la banda"};
  if (!p || /^(cn|propio|producci[oó]n)$/i.test(p)) return {tipo: "propio"};
  return {tipo: "tercero", nombre: /^[A-Z]{2,4}$/.test(p) ? p : p.toLowerCase().replace(/(^|\s)\p{L}/gu, m => m.toUpperCase())};
}

function aDatos(ext, traza){
  // Los reels son por banda: lo que el lector marcó como listado general (la hoja no dice de qué
  // banda es) no sale como si fuera una banda, pero sí entra en los totales de fondo.
  // Si el documento no trae ninguna banda, el listado se muestra como ficha.
  const conBanda = ext.items.some(i => !i.sinBanda);
  // "Opción 2": alternativa del rider, no se pide además de la opción 1.
  const fuente = ext.items.filter(i => !/no suma/.test(i.nota || ""));
  const fechas = [...new Set(fuente.map(i => i.fecha).filter(Boolean))].sort();
  const nombreDia = f => new Date(f + "T12:00").toLocaleDateString("es", {weekday: "long", day: "numeric"}).replace(/^./, c => c.toUpperCase());
  const dias = fechas.map(f => ({id: "d-" + f, nombre: nombreDia(f), tipo: "show"}));
  if (fuente.some(i => !i.fecha)) dias.push({id: "d-doc", nombre: "Del documento", tipo: "show"});
  const artistas = new Map();
  const items = fuente.map((i, n) => {
    const nombre = (i.artista || "").trim() || "Sin banda";
    const id = slug(nombre) || "sin-banda";
    artistas.set(id, nombre);
    const ref = (i.descripcion || "").replace(/^[.·•\-–]\s*\d+\s+(?=\D)/, "");   // ". 1 Hi-hat stand"
    return {id: "doc-" + n, diaId: i.fecha ? "d-" + i.fecha : "d-doc", artistaId: id, cantidad: Math.max(0, Math.round(+i.cantidad || 0)) || 1,
      categoria: i.categoria || "Otro", grupo: (i.grupo || "").trim(), referencia: ref, descripcion: i.nota || ref,
      nota: i.nota || null,   // la nota del rider, para la ficha
      propietario: dueno(i.proveedor), porConfirmar: !!i.dudoso,
      ...(conBanda && i.sinBanda ? {sinBanda: true} : {})};
  });
  // "Cant | Requerimiento | Cant | Propuesta": lo que pide cada banda junto a lo que se le propone.
  const comparaciones = (ext.comparaciones || []).map(c => {
    const nombre = (c.artista || "").trim() || "Sin banda";
    const id = slug(nombre) || "sin-banda";
    artistas.set(id, artistas.get(id) || nombre);
    return {artistaId: id, diaId: c.fecha ? "d-" + c.fecha : "d-doc", hoja: c.hoja, filas: c.filas};
  });
  return {artistas: [...artistas].map(([id, nombre]) => ({id, nombre})), dias, bloques: [], stagePlots: [], items, comparaciones,
    pedidos: pedidosDe(ext, traza, fuente, items)};
}

const PRIVADO = /@|\+?\d[\d\s().-]{7,}\d|\bwww\.|https?:/i;
function pedidosDe(ext, traza, fuente, items){
  if (!traza?.length || new Set(traza.map(r => r.documento)).size !== 1) return [];
  const idDe = new Map(fuente.map((it, n) => [ext.items.indexOf(it), items[n]]));
  const porBanda = new Map(), antes = [];
  let banda = null;
  const poner = (b, r) => { if (!porBanda.has(b)) porBanda.set(b, []); porBanda.get(b).push(r); };
  for (const r of traza) {
    const enBackline = r.seccion === "backline" || ["item", "grupo"].includes(r.etiqueta) || (r.seccion === "neutra" && r.grupo);
    if (!enBackline || PRIVADO.test(r.texto) || r.etiqueta === "banda") continue;
    const it = r.item !== null && r.item !== undefined ? idDe.get(r.item) : null;
    const tipo = it ? "item" : ["grupo", "seccion"].includes(r.etiqueta) ? "grupo" : r.etiqueta === "no-backline" ? "fuera" : r.etiqueta === "item" ? "alternativa" : "nota";
    const opciones = tipo === "grupo" && /opciones de la banda: /.test(r.motivo) ? r.motivo.replace(/^.*opciones de la banda: /, "").split(" · ") : null;
    const renglon = {texto: r.texto, tipo, ...(it ? {itemId: it.id} : {}), ...(opciones ? {opciones} : {}), ...(tipo === "fuera" ? {motivo: r.motivo} : {})};
    if (it && !it.sinBanda) {
      if (banda === null) antes.splice(0).forEach(x => poner(it.artistaId, x));
      banda = it.artistaId;
    }
    if (banda === null) antes.push(renglon); else poner(banda, renglon);
  }
  return [...porBanda].map(([artistaId, renglones]) => ({artistaId, renglones}));
}

/* La ficha de una banda: como viene en el rider (sus secciones, en orden) y, si el Excel trae
   "Requerimiento | Propuesta", el botón para verlos lado a lado. */
function htmlFicha(b, cat){
  // Sin categoría (modo normal) se ve todo igual. El admin toca un ítem para editarlo.
  const editable = V?.puede?.editar;
  const item = x => `<li class="${!cat || reelDe(x) === cat ? "" : "otra"}${editable ? " editable" : ""}" data-item="${esc(x.id)}"><span class="q">${x.cantidad}</span><span class="t">${esc(corto(x.referencia))}
        ${corto(x.referencia) !== x.referencia ? `<small class="modelo">${esc((x.referencia.match(/\(([^)]*)\)/g) || []).map(p => p.slice(1, -1)).join(" · "))}</small>` : ""}
        ${x.nota ? `<small>${esc(x.nota)}</small>` : x.grupo === undefined && x.descripcion !== x.referencia ? `<small>${esc(x.descripcion)}</small>` : ""}
        ${x.propietario?.tipo === "tercero" ? `<span class="chip ter">Lo trae ${esc(x.propietario.nombre || "un tercero")}</span>` : ""}
        ${x.porConfirmar ? `<span class="chip warn">Por confirmar</span>` : ""}${chipsFotos(x)}</span><button class="foto-pieza" data-foto-pieza="${esc(x.id)}" aria-label="Tomar o subir foto">📷</button><button class="ver-pieza" data-detalle="${esc(x.id)}" aria-label="Ver detalle">›</button></li>`;
  const conTitulos = b.secciones.some(s => s.grupo);
  const rider = b.secciones.length
    ? b.secciones.map(s => `${conTitulos ? `<h4 class="seccion">${esc(s.grupo || "Listado")}</h4>` : ""}<ul class="lista">${s.items.map(item).join("")}</ul>`).join("")
    : `<p class="sub">La propuesta no trae nada${cat ? ` de ${esc(cat.toLowerCase())}` : ""} para esta banda. Mira lo que pidió en "Pide vs propuesta".</p>`;
  if (!b.cmp) return `<div class="rider">${rider}</div>`;
  // Sin nada propuesto en esta categoría, la ficha abre directo en la comparación.
  const abierta = !b.secciones.length;
  return `
      <button class="ver-cmp${abierta ? " on" : ""}" aria-pressed="${abierta}"><span>⇄</span> Pide vs propuesta${b.pide !== b.propone ? ` <b>${b.pide} ≠ ${b.propone}</b>` : ""}</button>
      <div class="rider"${abierta ? " hidden" : ""}>${rider}</div>
      <div class="cmp-pane"${abierta ? "" : " hidden"}>${htmlComparar(b)}</div>`;
}

/* Lo que pide la banda | la propuesta, en el orden de la hoja, con el total de cada lado. */
function htmlComparar(b){
  const lado = l => l
    ? `<span class="q${l.cantidad === null ? " sin" : ""}">${l.cantidad ?? "·"}</span><span class="t">${esc(l.texto)}</span>`
    : "";
  const distinto = b.pide !== b.propone;
  return `
      <div class="vs${distinto ? " distinto" : ""}" title="${distinto ? "No cuadra: revisa qué falta o qué sobra" : "Cuadra el total"}">
        <div><b>${b.pide}</b><span>pide la banda</span></div>
        <span class="flecha">${distinto ? "≠" : "="}</span>
        <div><b>${b.propone}</b><span>propuesta</span></div>
      </div>
      <div class="cmp">
        <div class="cab-cmp"><span>Pide</span><span>Propuesta</span></div>
        ${b.cmp.map(f => `<div class="fila-cmp" title="Fila ${f.fila} de la hoja"><div class="${f.pide ? "" : "vacio"}">${lado(f.pide)}</div><div class="${f.propone ? "" : "vacio"}">${lado(f.propone)}</div></div>`).join("")}
      </div>`;
}
