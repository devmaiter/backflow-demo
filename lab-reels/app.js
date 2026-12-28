/* Armado por lab-reels/armar.py desde lab-reels/src/: no editar a mano. */
/* ═══ src/00-base.js ═══ */
/* El lector de PDF usa Map.getOrInsert(Computed), que solo traen los navegadores más nuevos. */
for (const C of [Map, WeakMap]) {
  if (!C.prototype.getOrInsertComputed) C.prototype.getOrInsertComputed = function(k, f){ if (!this.has(k)) this.set(k, f(k)); return this.get(k); };
  if (!C.prototype.getOrInsert) C.prototype.getOrInsert = function(k, v){ if (!this.has(k)) this.set(k, v); return this.get(k); };
}
const BASE_IMG = "../extractor/data/";
const LECTOR = new URL(ENTORNO.rutas.lector, document.baseURI).href;   // el mismo lector de "Subir documento"
const ORDEN = ["Batería","Platillos","Percusión","Teclado","Ampli bajo","Ampli guitarra","Guitarra","Bajo","Vientos","Voces","Bases","In ears","Consolas","Escenario","Cables y energía","DJ","Otro"];
const EMOJI = {"Batería":"🥁","Platillos":"🔔","Percusión":"🪘","Teclado":"🎹","Ampli bajo":"🔊","Ampli guitarra":"📢","Guitarra":"🎸","Bajo":"🎸","Bases":"🎙️","Escenario":"🏗️","Cables y energía":"🔌","DJ":"🎧","In ears":"🎧","Consolas":"🎛️","Vientos":"🎷","Voces":"🎤","Extras":"✨","Otro":"📦"};
const HUE = {"Batería":20,"Platillos":45,"Percusión":5,"Teclado":265,"Ampli bajo":200,"Ampli guitarra":340,"Guitarra":30,"Bajo":180,"Bases":220,"Escenario":120,"Cables y energía":55,"DJ":290,"In ears":175,"Consolas":235,"Vientos":40,"Voces":310,"Extras":150,"Otro":0};
const PC = matchMedia("(hover: hover) and (pointer: fine)").matches;
const QUIETO = matchMedia("(prefers-reduced-motion: reduce)").matches;
const EN_MARCO = (() => { try { return window.top !== window; } catch { return true; } })();
const MARCA = ENTORNO.marca;
// Claves del almacenamiento: "<prefijo>:<nombre>" (el prefijo depende de la marca; ver entorno.js).
const P = ENTORNO.claves.app + ":", PREFIJOS = new RegExp("^(" + Object.values(ENTORNO.claves).join("|") + "):");

// Va entre pantalla y pantalla del HTML de un reel: así el feed sabe cuál cambió sin leerlo todo (ver pintar en 07-feed.js).
const CORTE = "<!--·-->";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slug = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
// Todo lo guardado pasa por el almacén (plataforma/almacen.js): la app no sabe si queda en el celular o en un servidor.
const leer = Almacen.leer, escribir = Almacen.escribir;
const AYUDA = !leer(P + "ayuda-vista", false);
escribir(P + "ayuda-vista", true);
if (!AYUDA) document.getElementById("teclas")?.remove();

function aviso(t, ms = 1800){
  const a = document.createElement("div"); a.className = "aviso"; a.textContent = t;
  document.body.append(a); setTimeout(() => a.remove(), ms);
}
let avisoLleno = 0;
addEventListener("almacen-lleno", () => {
  if (Date.now() - avisoLleno < 5000) return; avisoLleno = Date.now();
  aviso("⚠ Memoria del celular llena: esto NO quedó guardado", 5000);
});

/* ═══ src/01-estado-elm.js ═══ */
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

/* ═══ src/02-subir.js ═══ */
/* ── Reel 0: subir un documento ── */
const subida = {estado: "inicio", archivos: [], resultado: null, error: ""};
const ESCENAS = ["Sube el rider de la banda", "La app lo lee por ti", "Y te sale el backline, listo para revisar"];
function htmlTutorial(leyendo){
  const filas = [["1", "Bombo 22”"], ["1", "Redoblante 14”"], ["2", "Tom 10” · 12”"], ["4", "Bases de platillo"], ["1", "Ampeg SVT + 8x10"]];
  const papel = `<span class="tuto-papel"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>`;
  return `
      <div class="tuto${leyendo ? " leyendo" : ""}" aria-hidden="true">
        ${leyendo ? "" : `<div class="tuto-prog"><i></i><i></i><i></i></div>`}
        <div class="tuto-escena e1"><span class="tuto-zona">${papel}</span></div>
        <div class="tuto-escena e2">${papel.replace("tuto-papel", "tuto-papel leido")}<span class="tuto-linea"></span></div>
        <div class="tuto-escena e3"><div class="tuto-hoja">${filas.map(([q, t], k) => `<p style="--k:${k}"><b>${q} x</b><span>${t}</span></p>`).join("")}</div></div>
      </div>
      ${leyendo ? "" : `<div class="tuto-textos" aria-live="off">${ESCENAS.map((t, k) => `<p class="t${k + 1}"><b>${k + 1}</b>${t}</p>`).join("")}</div>`}`;
}
const ICONO_RIDER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5"/><path d="M12 18v-6.5"/><path d="m9 14 3-3 3 3"/></svg>`;
const ICONO_CAMARA = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 4.5h-5L7.5 7H4.5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h15a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/></svg>`;
function htmlIntro(){
  return `
      <div class="intro">
        <div class="intro-final">
          <div class="acciones-subir">
            <button class="accion-subir principal" data-acc="elegir">${ICONO_RIDER}<span>Subir rider</span><small>PDF, Excel o correo</small></button>
            <button class="accion-subir" data-acc="foto">${ICONO_CAMARA}<span>Tomar foto</span><small>De la hoja impresa</small></button>
          </div>
        </div>
      </div>`;
}
function htmlSubir(){
  const s = subida;
  const pie = "";
  const lista = s.archivos.length ? `<ul class="archivos">${s.archivos.map(a => `<li class="${a.clase}"><span>${esc(a.nombre)}</span><span>${esc(a.estado)}</span></li>`).join("")}</ul>` : "";
  let cuerpo;
  if (s.estado === "leyendo") cuerpo = `
      ${htmlTutorial(true)}
      <h2>Leyendo<em>…</em></h2>
      <p class="sub" id="lento">Todo pasa en este dispositivo. Una foto tarda más porque hay que reconocer las letras.</p>${lista}`;
  else if (s.estado === "error") cuerpo = `
      <div class="encontre" aria-hidden="true"><strong>⚠</strong></div>
      <h2>${esc(s.error.titulo)}</h2>
      <p class="sub">${esc(s.error.texto)}</p>
      ${s.error.avisos?.length ? `<ul class="archivos">${s.error.avisos.slice(0, 6).map(a => `<li><span>${esc(a)}</span></li>`).join("")}</ul>` : ""}
      <div class="botones"><button class="btn" data-acc="elegir">Probar con otro archivo</button></div>${lista}`;
  else if (s.estado === "listo") {
    const r = s.resultado;
    cuerpo = `
      <div class="resultado-holo"><div class="holo" data-cat="Tarima"><div class="emoji" aria-hidden="true">🥁</div></div></div>
      <div class="encontre"><strong data-to="${r.bandas}">${r.bandas}</strong></div>
      <h2>${r.bandas === 1 ? "Banda" : "Bandas"} <em>${r.bandas === 1 ? "encontrada" : "encontradas"}</em></h2>
      ${r.dudosos || r.avisos ? `<p class="sub">${[r.dudosos ? `${r.dudosos} por confirmar` : "", r.avisos ? `${r.avisos} ${r.avisos === 1 ? "aviso" : "avisos"} del lector` : ""].filter(Boolean).join(" · ")}</p>` : ""}
      <div class="botones"><button class="btn" data-acc="ver">Ver mis reels ${PC ? "↓" : "↑"}</button><button class="btn sec" data-acc="otro">Subir otro</button></div>${lista}`;
  } else cuerpo = htmlIntro() + lista;
  return `
  <article class="reel subir" id="subir" data-n="1" aria-label="Subir documento">
    <div class="slides"><section class="slide">
      ${cuerpo}
      ${pie}
    </section></div>
    <input type="file" id="archivo" hidden multiple accept=".pdf,.xlsx,.xls,.csv,.txt,.eml,image/*">
    <input type="file" id="camara" hidden accept="image/*" capture="environment">
  </article>`;
}

function htmlReel(c, i, total){
  const n = 1 + c.bandas.length;
  const dias = Object.entries(c.bandasPorDia).map(([id,q]) => `<span class="chip">${esc(c.corto[id])} · ${q} ${q === 1 ? "banda" : "bandas"}</span>`).join("");
  const max = Math.max(1, ...c.resumen.map(r => r.q));
  const resumen = c.resumen.map(r => `<li><span class="q">${r.q}</span><span class="t">${esc(r.ref)}<div class="barra" style="width:${Math.max(8, 100*r.q/max)}%"></div></span></li>`).join("");
  const bandas = c.bandas.map(b => `
    <section class="slide banda">
      ${b.plot ? `<div class="fondo" style="background-image:url('${esc(b.plot)}')"></div>` : ""}
      <h3>${esc(b.nombre)}</h3>
      <p class="sub"><span class="hora">${esc(b.dia)}${b.show ? " · " + esc(b.show.inicio) : ""}</span> · ${b.items.reduce((s,x)=>s+x.cantidad,0)} piezas</p>
      ${b.plot ? `<img class="plot" src="${esc(b.plot)}" alt="Stage plot de ${esc(b.nombre)}" loading="lazy">` : ""}
      ${htmlFicha(b, c.cat)}
    </section>`).join(CORTE);
  return `
  <article class="reel" id="${c.id}" style="--h:${HUE[sinNum(c.cat)] ?? 20}" data-n="${n}" aria-label="${esc(c.cat)}">
    <div class="prog">${"<i></i>".repeat(n)}</div>
    <div class="cab"><b>${esc(c.cat)}</b><span class="n">${i+1}/${total}</span></div>
    <div class="slides">${CORTE}
      <section class="slide portada">
        <div class="holo" data-cat="${esc(c.holo)}"><div class="emoji" aria-hidden="true">${EMOJI[sinNum(c.cat)] || "📦"}</div></div>
        ${htmlOrigen()}
        <h2>${esc(c.cat)}</h2>
        <div class="big"><strong data-to="${c.equipos}">${c.equipos}</strong><span>${c.equipos === 1 ? "banda" : "bandas"}</span></div>
        <div class="dias">${dias}${c.dudosos ? `<span class="chip warn">${c.dudosos} por confirmar</span>` : ""}</div>
        <p class="pista">${PC ? "Pasa con › para ver banda por banda" : "Desliza para ver banda por banda"} <span class="flecha">→</span></p>
        <button class="ver-totales" aria-expanded="false">Totales de fondo ›</button>
        <div class="totales" hidden>
          <button class="cerrar">Cerrar ✕</button>
          <p class="sub">${showSitio.bandas.some(b => b.stage) ? "Lo que hay que tener: por stage, lo máximo que pide una banda en los cinco días (el equipo se queda en el stage); se suman Stage A y Stage B, igual que el consolidado." : "Por referencia, todas las bandas: se suma dentro del día y se toma el máximo entre días."} ${c.aTener} piezas.</p>
          <ul class="lista">${resumen}</ul>
        </div>
      </section>${CORTE}${bandas}${c.bandas.length ? CORTE : ""}
    </div>
    <button class="pasar ant" aria-label="Anterior" disabled>‹</button>
    <button class="pasar sig" aria-label="Siguiente">›</button>
  </article>`;
}

/* ═══ src/03-modo-normal.js ═══ */
/* ── Modo normal: una pantalla por banda con todo su rider, como viene, y sus fotos.
   Lo que el documento trae sin banda (un listado general) va al final, aparte. ── */
function ajustarCategoria(it){
  const r = (it.referencia || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  let c = it.categoria;
  if (/\(PERCUSION\)/.test(r) && c !== "Percusión") c = "Percusión";
  else if (c === "Otro" && /\bPLATOS\b|\bSTACK\b|\bCHOPAR\b|\bCHOPPER\b/.test(r)) c = "Platillos";
  return c === it.categoria ? it : {...it, categoria: c};
}
function armarBandas(d){
  const art = Object.fromEntries(d.artistas.map(a => [a.id, a.nombre]));
  const bandas = new Map();
  const deLa = (id, sinBanda) => {
    const k = sinBanda ? "sin-banda" : id;
    if (!bandas.has(k)) bandas.set(k, {id: k, artistaId: sinBanda ? null : id, nombre: sinBanda ? "Listado general" : nombreVisible(art[id] || id), items: [], secciones: []});
    return bandas.get(k);
  };
  for (const it0 of d.items) {
    const it = ajustarCategoria(it0);
    const b = deLa(it.artistaId, it.sinBanda);
    b.items.push(it);
    const g = it.grupo || "";
    let s = b.secciones.find(x => x.grupo === g);
    if (!s) b.secciones.push(s = {grupo: g, items: []});
    s.items.push(it);
  }
  // Pide vs propuesta (solo le llega al admin): toda la hoja de la banda, con el total de cada lado.
  for (const c of d.comparaciones || []) {
    const b = deLa(c.artistaId, false), piezas = l => l ? (l.cantidad ?? 1) : 0;
    b.cmp = [...(b.cmp || []), ...c.filas];
    b.pide = (b.pide || 0) + c.filas.reduce((s, f) => s + piezas(f.pide), 0);
    b.propone = (b.propone || 0) + c.filas.reduce((s, f) => s + piezas(f.propone), 0);
  }
  const ord = showSitio?.bandas ? ordenShow().map(x => x.id) : [], pos = id => { const k = ord.indexOf(id); return k < 0 ? 999 : k; };
  return [...bandas.values()].sort((a, b) => (a.id === "sin-banda") - (b.id === "sin-banda") || pasoBanda(a.artistaId) - pasoBanda(b.artistaId) || pos(a.artistaId) - pos(b.artistaId));
}

const showBanda = b => showSitio.bandas.find(x => x.id === b.artistaId);
const diaDe = sh => sh.dia || String(sh.nota || "").split("·")[0].trim();
function ordenShow(){
  const dias = [...new Set(showSitio.bandas.map(diaDe))];
  return showSitio.bandas.map((sh, i) => ({sh, i})).sort((a, c) =>
    yaPaso(diaDe(a.sh)) - yaPaso(diaDe(c.sh)) || (a.sh.orden ?? 99) - (c.sh.orden ?? 99) || dias.indexOf(diaDe(a.sh)) - dias.indexOf(diaDe(c.sh)) || a.i - c.i).map(x => x.sh);
}
const deShow = (bs, sh) => bs.find(b => b.artistaId === sh.id);
// La lista blanca en su propia pantalla, a la derecha de la portada.
// Secciones de la hoja de Excel (BATERIA, TECLADOS…): solo para pintar la lista blanca;
// los ids y las notas de cada pieza no cambian.
function seccionesHoja(b) {
  const c = b && b.artistaId && showSitio.secciones?.[b.artistaId];
  if (!c || !b.items || c.reduce((s, x) => s + x[1], 0) !== b.items.length) return null;
  let i = 0;
  const secs = c.map(([g, n]) => ({grupo: g, items: b.items.slice(i, i += n)}));
  const esVocal = s => /^\s*(vocal|voz|voces)\s*$/i.test(s.grupo || "");
  const voc = secs.filter(esVocal); if (!voc.length) return secs;
  const resto = secs.filter(s => !esVocal(s));
  const per = resto.find(s => /percu/i.test(s.grupo || ""));
  if (per) per.items = [...per.items, ...voc.flatMap(s => s.items)];
  else { const k = secs.indexOf(voc[0]); resto.splice(Math.min(k, resto.length), 0, {grupo: "PERCUSIÓN", items: voc.flatMap(s => s.items)}); }
  return resto;
}
const nombreSec = g => {
  const t = String(g || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (/bass|bajo|guitar/.test(t)) return "Bajo y guitarras";
  const u = t.replace(/bateria/g, "batería").replace(/percusion/g, "percusión");
  return u.charAt(0).toUpperCase() + u.slice(1).replace(/\bdj\b/g, "DJ");
};
// Nombre corto para que todos los botones quepan en una sola línea.
const cortoSec = g => { const n = nombreSec(g); return /^Bajo/.test(n) ? "Bajo/Gtr" : /^Percusi/.test(n) ? "Percu" : /^Bater.a y/.test(n) ? "Bat+Perc" : n.replace(/^Set /, ""); };
// Iconos de trazo, chiquitos, del color del texto.
const ICONOS_SEC = {
  bateria: '<ellipse cx="12" cy="9" rx="8" ry="3"/><path d="M4 9v6c0 1.7 3.6 3 8 3s8-1.3 8-3V9M8 3l4 5M16 3l-4 5"/>',
  percusion: '<path d="M8 4h8l-1.5 16h-5z"/><ellipse cx="12" cy="4" rx="4" ry="1.2"/>',
  guitarra: '<path d="M14 10l6-6M18 2l4 4M11 9a4 4 0 0 0-6 1c-2 2-3 6-1 8s6 1 8-1a4 4 0 0 0 1-6"/><circle cx="9" cy="15" r="1.4"/>',
  teclado: '<rect x="2" y="6" width="20" height="12" rx="1.5"/><path d="M6 6v7M10 6v7M14 6v7M18 6v7"/>',
  vocal: '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>',
  dj: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
  varios: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'
};
const iconoSec = g => {
  const t = String(g || "").toLowerCase();
  const k = /dj/.test(t) ? "dj" : /bater/.test(t) ? "bateria" : /percu/.test(t) ? "percusion" : /bass|bajo|guitar/.test(t) ? "guitarra" : /tecla/.test(t) ? "teclado" : /vocal|voz/.test(t) ? "vocal" : "varios";
  return `<svg class="ico-sec" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONOS_SEC[k]}</svg>`;
};
const slideListado = (titulo, b) => {
  const secs = seccionesHoja(b), bb = secs ? {...b, secciones: secs} : b;
  let ficha = htmlFicha(bb, null);
  if (secs) secs.forEach(s => { ficha = ficha.replace(`<h4 class="seccion">${esc(s.grupo)}</h4>`,
    `<h4 class="seccion sec-xl">${iconoSec(s.grupo)}<span>${esc(nombreSec(s.grupo))}</span><small>${s.items.length}</small></h4>`); });
  const nav = secs && secs.length > 1 ? `<nav class="secs-xl" aria-label="Ir a una sección">${secs.map((s, k) =>
    `<button type="button" data-acc="xl-sec" data-k="${k}" title="${esc(nombreSec(s.grupo))}"><span class="i">${iconoSec(s.grupo)}<small>${s.items.length}</small></span><span class="t">${esc(cortoSec(s.grupo))}</span></button>`).join("")}</nav>` : "";
  return `
      <section class="slide banda">
        <h3>En el listado</h3>
        <p class="sub">${esc(titulo)} · toca una pieza para marcarla ✓</p>
        <div class="excel">${nav}<div class="cab-xl"><span>Cant</span><span>Requerimiento</span></div>${ficha}</div>
      </section>`;
};
function imgsPlot(sh, aros = ""){
  const img = (src, alt) => `<img class="stageplot" src="${esc(src)}" alt="${esc(alt)}" decoding="async" style="display:block;width:100%;background:#fff;border-radius:6px">`;
  const simple = sh.plotSimple ? `<div style="margin-top:12px">${img(sh.plotSimple, "Plano simple de " + sh.nombre)}</div>` : "";
  const orig = sh.stageplot ? `${simple ? '<p class="sub" style="margin:14px 0 6px">Plano original de la banda</p>' : ""}<div class="plot-aros" style="position:relative;${simple ? "" : "margin-top:12px"}">${img(enlacePlano(sh.id, sh.stageplot), "Stage plot de " + sh.nombre)}${aros}</div>` : "";
  return simple + orig;
}
const SECS_PLOT = [["bat", "Batería", "Bat"], ["perc", "Percusión", "Percu"], ["bajo", "Bajo", "Bajo"], ["gtr", "Guitarras", "Gtr"], ["tec", "Teclados", "Teclas"], ["vien", "Vientos", "Vientos"], ["voz", "Voces", "Voces"]];
function arosConBotones(sh){
  const c = sh.circulos, ks = c && sh.stageplot ? SECS_PLOT.filter(([k]) => c[k]?.length) : [];
  if (!ks.length) return {nav: "", aros: ""};
  return {
    nav: `<nav class="secs-xl plot-secs" aria-label="Marcar una sección en el plano">${ks.map(([k, n, t]) =>
      `<button type="button" data-acc="plot-sec" data-k="${k}" title="${n}"><span class="i">${iconoSec(k === "voz" ? "voz" : n)}</span><span class="t">${t}</span></button>`).join("")}</nav>`,
    aros: ks.flatMap(([k]) => c[k].map(([x, y, d]) => `<span class="aro-sec" data-k="${k}" style="left:${x}%;top:${y}%;width:${d}%"></span>`)).join("")
  };
}
function etiquetaDia(dia){
  const hoy = diaTrabajo(), man = new Date(hoy); man.setDate(hoy.getDate() + 1);
  return esHoy(dia, hoy) ? `Hoy · ${dia}` : esHoy(dia, man) ? `Mañana · ${dia}` : dia;
}
// Dónde va una hora dentro de su día (la madrugada, después de la noche). Las mismas cuentas del letrero de «Ahora».
const minDe = (hora, desde) => tramo(hora, desde)[0] ?? 9999;
const soloHora = t => String(t || "").replace(/\s*\(.*?\)/g, "").trim();
function horasDeBanda(sh){
  return [...(sh.pruebas || []).map(p => ({sh, dia: p.dia, tipo: "prueba", hora: soloHora(p.hora), min: minDe(p.hora, p.desde), stage: p.stage, venue: p.venue})),
    {sh, dia: diaDe(sh), tipo: "show", hora: soloHora(sh.show), min: sh.show ? minDe(sh.show) : 9000 + (sh.orden ?? 99), stage: sh.stage, consola: sh.consola}];
}
const ordenDias = dias => enOrden(dias).sort((a, c) => yaPaso(a) - yaPaso(c));   // lo que ya pasó, al final
function htmlHorariosShow(bs){
  const base = filtroHoy() ? ordenShow().filter(sh => filtroHoy().includes(sh)) : ordenShow();
  const filtradas = V?.hayFiltro ? base.filter(sh => deShow(bs, sh)) : filtroHoy() ? base.filter(sh => deShow(bs, sh) || !deShow(bandasTodas(), sh)) : base;
  const otroDia = !filtradas.length && V?.hayFiltro && !filtroHoy() ? ordenShow().filter(sh => deShow(bs, sh)) : [];
  const orden = filtradas.length ? filtradas : otroDia.length ? otroDia : filtroHoy() ? [] : ordenShow();
  const todas = orden.flatMap(horasDeBanda);
  const fila = x => {
    const b = deShow(bs, x.sh) || deShow(bandasTodas(), x.sh), k = ordenShow().indexOf(x.sh);
    const ir = b ? `data-acc="ir" data-id="${esc(idBanda(b))}" data-slide="0"` : "";
    const que = x.tipo === "show" ? "🎤 Show" : "🎚 Prueba";
    const det = [x.stage ? "Stage " + x.stage : "", x.consola || ""].filter(Boolean).join(" · ");
    return `<li ${ir} data-banda-hor="${esc(x.sh.id)}" class="hor-fila${x.tipo === "show" ? " es-show" : ""}">
        <span class="hor-hora">${esc(x.hora || "Por confirmar")}</span>
        <span class="hor-banda">${esc(x.sh.nombre)}${b ? " ›" : ""}</span>
        <span class="hor-det">${que}${det ? " · " + esc(det) : ""}</span></li>`;
  };
  const dias = ordenDias(todas.map(x => x.dia));
  const lista = dias.map(d => `<h4 class="hor-dia">${esc(etiquetaDia(d))}</h4><ul class="hor-lista">${
    todas.filter(x => x.dia === d).sort((a, c) => a.min - c.min).map(fila).join("")}</ul>`).join("");
  return `
  <article class="reel" id="horarios" style="--h:40" data-n="1" aria-label="Horarios">
    <div class="prog"><i></i></div>
    <div class="cab"><b>Horarios</b><span class="n">${orden.length === 1 ? esc(orden[0].nombre) : "Pruebas y show"}</span></div>
    <div class="slides">
      <section class="slide banda hor-slide" style="overflow-y:auto">
        <h3>Horarios</h3>
        <p class="sub">Toca una banda para ir a su reel.</p>
        <div class="hor-todo">${lista || `<p class="sub">Ninguna banda de este día tiene lo que buscas. Quita los filtros o toca «📅 Todos».</p>`}</div>
      </section>
    </div>
  </article>`;
}
const GRUPOS_INP = ["Batería", "Percusión", "Bajo y guitarras", "Teclados", "Vientos", "Voces", "Otros"];
function grupoInput(n){
  const t = sinTildes(String(n)).toUpperCase();
  return /^(TB|TALKBACK)\b/.test(t) ? "Otros" : /\bVOX\b/.test(t) ? "Voces" : /GTR|ACUSTICA|GUITAR/.test(t) ? "Bajo y guitarras"
    : /TIMBAL|CONGA|BONGO|PERCU|JAMBLOCK|CAJON|GUIRA|CAMPANA/.test(t) ? "Percusión"
    : /KICK|SNARE|HI?T HAT|HIHAT|^T ?\d|FLOOR|^OH\b|PAD|RIDE|TOM|SPD/.test(t) ? "Batería"
    : /BASS|BAJO/.test(t) ? "Bajo y guitarras" : /KEY|NORD|LESLIE|PIANO|SYNTH/.test(t) ? "Teclados"
    : /SAX|TROMP|TROMB|TRUMPET|BRASS/.test(t) ? "Vientos" : /LEADER|GUEST|CORO/.test(t) ? "Voces" : "Otros";
}
const inputDe = sh => sh && showSitio.inputs?.bandas.find(x => x.id === sh.id);
function slideInputList(ib){
  const inp = showSitio.inputs;
  const pie = [ib.consola ? "Consola " + ib.consola : "", ib.drums ? "Drums " + ib.drums : "", ib.side ? "Side " + ib.side : ""].filter(Boolean);
  return `
      <section class="slide banda inp-slide" style="overflow-y:auto">
        <h3>Input list</h3>
        <p class="sub">${esc(ib.nombre)} · ${esc(inp.dia || "")}${pie.length ? " · " + esc(pie.join(" · ")) : ""} · ${ib.canales.length} canales</p>
        ${(() => { const gs = GRUPOS_INP.map(g => [g, ib.canales.filter(([, n]) => grupoInput(n) === g).length]).filter(([, c]) => c);
          return gs.length > 1 ? `<nav class="secs-xl inp-secs" aria-label="Marcar una sección">${gs.map(([g, c]) =>
            `<button type="button" data-acc="inp-sec" data-g="${esc(g)}" title="${esc(g)}"><span class="i">${iconoSec(g === "Voces" ? "voz" : g)}<small>${c}</small></span><span class="t">${esc(cortoSec(g))}</span></button>`).join("")}</nav>` : ""; })()}
        <ol class="inp-lista">${ib.canales.map(([ch, n]) => `<li data-g="${esc(grupoInput(n))}" data-acc="inp-ch"><span class="inp-ch">${ch}</span><span class="inp-n">${esc(n)}</span></li>`).join("")}</ol>
        <p class="sub" style="margin-top:14px">Sale del input list del festival${inp.titulo ? ` (${esc(inp.titulo)})` : ""}.</p>
      </section>`;
}
// Todas las bandas del documento, sin filtro (para llegar al reel aunque el filtro la esconda).
const bandasTodas = () => armarBandas(datos());
// En la portada de la banda: su horario completo (pruebas de hoy y mañana y el show).
function horarioDeBanda(sh){
  const hs = horasDeBanda(sh); if (!hs.length) return "";
  return `<div class="horario-banda" data-acc="ir" data-id="horarios" data-abrir="${esc(sh.id)}" style="cursor:pointer;margin:6px 0 8px;font-size:.92em;line-height:1.45">${
    ordenDias(hs.map(x => x.dia)).map(d => `<div><b style="color:var(--accent)">${esc(etiquetaDia(d))}</b>${hs.filter(x => x.dia === d).sort((a, c) => a.min - c.min)
      .map(x => `<br>${x.tipo === "show" ? "🎤 Show" : "🎚 Prueba"} ${esc(x.hora || "Por confirmar")}${x.stage ? " · Stage " + esc(x.stage) : ""}`).join("")}</div>`).join("")}</div>`;
}

function fotosFijadas(){
  const s = new Set();
  for (const b of showSitio?.bandas || []) for (const l of Object.values(b.fotos || {})) for (const u of l) { const m = /\/([^/]+)\.jpg$/.exec(u); if (m) s.add(m[1]); }
  return s;
}
const IC_MEDIA = {
  foto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/></svg>',
  galeria: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/></svg>',
  todo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/></svg>',
  reel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M3.5 8.5h17M8 3.5l3 5M13.5 3.5l3 5"/><path d="m10.3 11.5 4.2 2.5-4.2 2.5z" fill="currentColor"/></svg>'
};
const botonesMedia = k => `<div class="botones-foto grande"><button class="principal" data-acc="tomar-foto" data-banda="${esc(k)}">${IC_MEDIA.foto}Foto</button><button data-acc="tomar-video" data-banda="${esc(k)}">${IC_MEDIA.video}Video</button><button data-acc="subir-foto" data-banda="${esc(k)}">${IC_MEDIA.galeria}Galería</button></div>`;
const verMedia = {};   // la pestaña elegida (Todo, Fotos, Videos) de cada banda: no se pierde al volver a pintar
const verDe = k => verMedia[k] || "todo";
function rejillaMedia(fotos, quien){
  const ver = verDe(fotos.k), sel = x => `aria-selected="${ver === x}"`;
  const nv = fotos.filter(([f]) => /^f-vid-/.test(f)).length, nf = fotos.length - nv;
  const cifra = (n, uno, varios) => `<span><b>${n}</b>${n === 1 ? uno : varios}</span>`;
  return `${botonesMedia(fotos.k)}
        ${fotos.length ? `<div class="cifras-media">${cifra(fotos.length, "en total", "en total")}${cifra(nf, "foto", "fotos")}${cifra(nv, "video", "videos")}</div>
        <div class="pestanas-media" role="tablist" data-k="${esc(fotos.k)}"><button data-ver-media="todo" ${sel("todo")} aria-label="Todo">${IC_MEDIA.todo}</button><button data-ver-media="fotos" ${sel("fotos")} aria-label="Solo fotos">${IC_MEDIA.foto}</button><button data-ver-media="videos" ${sel("videos")} aria-label="Solo videos">${IC_MEDIA.reel}</button></div>` : `<div class="vacio-media"><span>${IC_MEDIA.foto}</span><b>Aún no hay fotos ni videos</b><small>Lo que suban aquí queda en este celular.</small></div>`}
        <div class="fila-fotos rejilla">${fotos.map(([f, kk]) => `<img data-foto="${esc(f)}" data-banda="${esc(kk)}" alt="Foto de ${esc(quien)}" loading="lazy">`).join("")}</div>`;
}
function htmlFotos(b){
  if (!b.artistaId) return "";
  // Primero las del montaje que vienen con el sitio (las ve todo el mundo), luego las de este celular.
  // Las que se subieron desde el stage plot (clave stageplot|<banda>) también van aquí, cada una con su clave para poder borrarla.
  const kPlot = "stageplot|" + b.artistaId, fij = fotosFijadas(), sinFijas = fs => (fs || []).filter(f => !fij.has(f));
  const fotos = [...fotosMontaje(showBanda(b)).map(f => [f, b.artistaId]), ...sinFijas(V.fotos[b.artistaId]).map(f => [f, b.artistaId]), ...sinFijas(V.fotos[kPlot]).map(f => [f, kPlot]),
    ...Object.entries(V.fotos).filter(([k]) => k.startsWith("seccion|" + b.artistaId + "|")).flatMap(([k, fs]) => sinFijas(fs).map(f => [f, k]))];
  fotos.k = b.artistaId;
  return `
      <div class="fotos-banda" data-ver="${verDe(fotos.k)}">${rejillaMedia(fotos, b.nombre)}</div>`;
}

const MOMENTOS = [["bodega", "En bodega"], ["evento", "En evento"]];
const clavePieza = (x, momento) => `pieza|${x.artistaId || "sin-banda"}|${x.grupo || ""}|${refOriginal(x)}|${momento}`;
// Las fotos de la pieza: las del sitio y las del dispositivo. Del dispositivo se buscan por banda, sección y
// nombre corto (sin lo de entre paréntesis), para no perder fotos si la nota de la pieza cambia.
const fotoAClave = new Map();
function fotosPieza(x, momento){
  const propias = [];
  const quiero = `${x.artistaId || "sin-banda"}|${x.grupo || ""}|`, nombre = corto(refOriginal(x)).toLowerCase();
  for (const [k, fs] of Object.entries(V?.fotos || {})) {
    if (!k.startsWith("pieza|" + quiero) || !k.endsWith("|" + momento)) continue;
    if (corto(k.slice(("pieza|" + quiero).length, -(momento.length + 1))).toLowerCase() !== nombre) continue;
    for (const f of fs) { fotoAClave.set(f, k); propias.push(f); }
  }
  return [...fotosDelSitio(x, momento), ...propias];
}
/* Las fotos que vienen con una lista del sitio (listas/<nombre>.fotos.json): se ven en cualquier celular y no
   se borran desde la app. Van como "url:…" para distinguirlas de las del dispositivo. */
let fotosSitio = {de: null, fotos: []};
function fotosDelSitio(x, momento){
  if (!V?.doc || fotosSitio.de !== V.doc.nombre) return [];
  const ref = (refOriginal(x) || "").toLowerCase();
  return fotosSitio.fotos.filter(f => f.momento === momento && ref.includes(String(f.pieza).toLowerCase())).flatMap(f => f.fotos.map(u => "url:" + u));
}
async function cargarFotosSitio(){
  const nombre = V?.doc?.nombre;
  if (!nombre || fotosSitio.de === nombre || !/^[\w.-]+$/.test(nombre)) return;
  fotosSitio = {de: nombre, fotos: []};
  try {
    const r = await fetch(`listas/${nombre}.fotos.json`, {cache: "no-store"});
    if (!r.ok) return;
    fotosSitio.fotos = (await r.json()).fotos || [];
    if (fotosSitio.fotos.length && arrancado) pintar(actual?.id);
  } catch {}
}
function chipsFotos(x){
  return MOMENTOS.map(([m, t]) => { const n = fotosPieza(x, m).length; return n ? `<span class="chip foto">📷 ${t.replace("En b", "B").replace("En e", "E")} ${n}</span>` : ""; }).join("");
}
// Las reglas del backline (qué lleva cada instrumento, a qué reel va cada pieza) viven en backline/reglas.js:
// sin pantalla ni almacenamiento, se pueden probar solas y usar en cualquier entorno.
const { REELES, GRUPOS, POR_CATEGORIA, DE_QUIEN, reelDe, HARDWARE, LLEVA, ELECTRONICA, hayCongas, sinTildesL, instrumentoDe,
  loTraeLaBanda, bandaTraeCabezal, corto, piezaDe, idFalta } = ReglasBackline;
/** Lo que le falta a una sección, con lo de este documento: una lista «tal cual» no se avisa, y lo descartado con
 *  «No hace falta» tampoco. */
function faltantes(items){
  if (V?.filtro?.texto || V?.filtro?.categoria) return [];
  const talCual = !!V?.doc && leer(P + "tal-cual", []).includes(V.doc.nombre);
  return ReglasBackline.faltantesDe(items, {talCual, descartadas: new Set(leer(claveNoFalta(), []))});
}
const claveNoFalta = () => P + "no-falta:" + (V?.doc?.nombre || "");
function htmlFaltan(items, conBotones){
  const f = faltantes(items); if (!f.length) return "";
  if (!conBotones) return `<p class="falta-aviso">⚠ Revisa: no pidió <b>${f.map(r => esc(r.pieza)).join("</b>, <b>")}</b></p>`;
  return `<div class="faltan"><p class="et">⚠ Le falta (revisa con la banda)</p>${f.map(r => `
    <div class="falta-fila"><span>${esc(r.pieza)}</span>
      ${V.puede.editar ? `<button data-falta-agregar="${esc(r.pieza)}" data-cat="${esc(r.categoria)}" data-de="${esc(items[0].id)}">+ Agregar</button>` : ""}
      <button data-falta-no="${esc(idFalta(items, r.pieza))}">No hace falta</button></div>`).join("")}</div>`;
}
// "+ Agregar": la pieza nueva en la sección (fotos y chulos no se tocan).
function agregarPieza(deId, pieza, categoria){
  const d = datosCompletos(), de = d.items.find(i => i.id === deId); if (!de || !V.doc) return;
  const nuevo = {...de, id: "agregado-" + Date.now().toString(36), cantidad: 1, categoria, referencia: pieza, descripcion: pieza,
    nota: "Agregado al revisar: el rider no lo pedía", propietario: {tipo: "propio"}, porConfirmar: false};
  // Si la lista la traía y la quitaron a mano, se devuelve esa misma (con su chulo y sus fotos), no una copia.
  const quitada = origen().quitadas.find(q => !esAgregado(q.item) && piezaDe(q.item) === piezaDe(nuevo));
  if (quitada) {
    if (!puedeEditarPieza(quitada.item)) return aviso(`${pieza}: la quitó el administrador de la lista`);
    return deshacerCambio(quitada.item.id) && aviso(`${pieza}: de vuelta en la lista`);
  }
  // La misma pieza con otro nombre (la corrigieron a mano): se dice cuál es, no se guarda una copia escondida.
  const ya = d.items.find(x => origen().piezas[x.id]?.antes && piezaDe({...x, referencia: refOriginal(x)}) === piezaDe(nuevo));
  if (ya) return aviso(`${pieza}: ya está en la lista como «${corto(ya.referencia)}»`, 3500);
  if (!guardarAgregado(nuevo)) return;
  rehacer();
  huboCambio();
  aviso(`${pieza}: agregado`);
}

/* ═══ src/04-agregados.js ═══ */
const claveAgregados = () => P + "agregados:" + (V?.doc?.nombre || "");
const esAgregado = x => String(x?.id || "").startsWith("agregado-");
// Una recuperada se guarda sin id: el suyo sale de su clave, igual en todos los celulares y en cada lectura.
function idAgregado(x){
  if (esAgregado(x)) return x.id;
  let h = 5381; for (const c of piezaDe(x)) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0;
  return "agregado-r" + h.toString(36);
}
function guardarAgregado(x){
  return escribir(claveAgregados(), [...leer(claveAgregados(), []).filter(y => piezaDe(y) !== piezaDe(x)), x]);
}
// Mete en d las piezas que falten (por banda, sección y nombre), cada una al final de su sección.
function ponerAgregados(d, extra){
  extra = (extra || []).filter(x => !/#\d+$/.test(String(x.referencia || "")));
  const hay = new Set(d.items.map(piezaDe));
  let n = 0;
  for (const x of extra) {
    if (hay.has(piezaDe(x))) continue;
    const plantilla = d.items.find(i => i.artistaId === x.artistaId) || d.items[0]; if (!plantilla) continue;
    const {cambio, ...pieza} = x;   // lo que le cambiaron a mano va con los demás cambios (ponerCapas)
    const nuevo = {...plantilla, ...pieza, id: idAgregado(x), diaId: plantilla.diaId, artistaId: x.artistaId || plantilla.artistaId};
    const deSeccion = d.items.filter(i => i.artistaId === nuevo.artistaId && (i.grupo || "") === (nuevo.grupo || ""));
    const i = deSeccion.length ? d.items.lastIndexOf(deSeccion.at(-1)) : d.items.length - 1;
    d.items.splice(i + 1, 0, nuevo); hay.add(piezaDe(nuevo)); n++;
  }
  return n;
}
function ponerCapas(d, nombre, bandas){
  const agregados = leer(P + "agregados:" + nombre, []);
  ponerAgregados(d, agregados);
  const delShow = ponerShow(d, bandas || []);
  // El cambio de una agregada vale solo para ella: la clave sale de la pieza, no de lo que diga el dato (llega de la nube).
  const claves = Ediciones.clavesDe(d.items, piezaDe);
  const cambios = [...leer(P + "ediciones:" + nombre, []), ...agregados.filter(a => a.cambio && claves.has(idAgregado(a))).map(a => ({...a.cambio, pieza: claves.get(idAgregado(a))}))];
  const r = Ediciones.aplicar(d.items, cambios, piezaDe);
  d.items = r.items;
  return {origen: r.origen, delShow};
}
// Vuelve a armar el documento abierto con las capas de ahora. Si no cambia nada, no toca la pantalla.
const huella = items => JSON.stringify(items.map(x => [x.id, x.artistaId, x.grupo || "", x.cantidad, x.referencia, x.categoria]));
function rehacer(){
  const nada = {cambio: false, delShow: 0}; if (!V?.doc) return nada;
  const doc = docCompleto(), guardados = new Set(leer(claveAgregados(), []).map(idAgregado));
  const todo = datosCompletos(), items = Ediciones.deshacer(todo.items, origen()).filter(x => !guardados.has(x.id));
  const d = {...todo, items, artistas: [...todo.artistas]};
  const {origen: o, delShow} = ponerCapas(d, doc.nombre, showSitio.de === doc.nombre ? showSitio.bandas : []);
  if (huella(d.items) === huella(todo.items)) { guardarOrigen(doc, o); return nada; }
  guardarOrigen(doc, o);
  const f = V.filtro;
  // Volver a cargar limpia la búsqueda y los filtros: quien estaba buscando sigue donde iba.
  enviarVarios([{tipo: V.espacio === "evento" ? "cargar-evento" : "cargar", doc: {...doc, datos: d}},
    ...(f?.texto ? [{tipo: "buscar", texto: f.texto}] : []), ...(f?.banda ? [{tipo: "banda", banda: f.banda}] : []), ...(f?.categoria ? [{tipo: "categoria", categoria: f.categoria}] : [])]);
  return {cambio: true, delShow};
}
/* Cambiar o quitar una pieza (nuevo = null). La lista la cambia solo el administrador; lo agregado a mano, cualquiera
   del equipo. Devuelve si quedó guardado. */
const puedeEditarPieza = x => !!V?.puede?.editar && (esAgregado(x) || (window.Equipo?.esAdmin() ?? true));
function guardarCambio(id, hacer){
  const x = datosCompletos().items.find(i => i.id === id) || origen().quitadas.find(q => q.item.id === id)?.item;
  if (!x || !puedeEditarPieza(x)) return false;
  const clave = clavesDeChulo(datosCompletos()).get(id) || claveQuitada(x), k = P + "ediciones:" + V.doc.nombre;
  const antes = Ediciones.campos(origen().piezas[id]?.antes || x);
  let ok;
  if (esAgregado(x)) {
    const l = leer(claveAgregados(), []); if (!l.some(a => idAgregado(a) === id)) l.push({...x, ...antes});
    ok = escribir(claveAgregados(), l.map(a => { if (idAgregado(a) !== id) return a; const {cambio, ...y} = a, c = hacer(cambio ? [cambio] : [], clave, antes)[0]; return c ? {...y, cambio: c} : y; }));
  } else ok = escribir(k, hacer(leer(k, []), clave, antes));
  if (!ok) return false;
  rehacer(); huboCambio(); return true;
}
// La clave de una pieza quitada: la que tenía en la lista completa.
const claveQuitada = x => Ediciones.clavesDe(Ediciones.deshacer(datosCompletos().items, origen()), piezaDe).get(x.id);
const cambiarPieza = (id, nuevo) => guardarCambio(id, (l, clave, antes) => Ediciones.anotar(l, clave, antes, nuevo));
const deshacerCambio = id => guardarCambio(id, (l, clave) => l.filter(c => c.pieza !== clave));
// Lo cambiado en este documento, para verlo y deshacerlo en Ajustes.
const cambiosHechos = () => [
  ...datosCompletos().items.filter(x => origen().piezas[x.id]?.antes).map(x => ({x, antes: origen().piezas[x.id].antes})),
  ...origen().quitadas.map(q => ({x: q.item, quitada: true}))];
async function piezasRecuperables(){
  const doc = V?.doc; if (!doc) return [];
  const de = [];
  const deTablero = txt => { try { const t = JSON.parse(txt || "{}"); for (const d of [t.pruebas, t.evento]) if (d?.nombre === doc.nombre) de.push(...(d.datos?.items || []).filter(i => String(i.id).startsWith("agregado-"))); } catch {} };
  // a) las copias internas de aquí
  for (const k of await instantaneas()) {
    try { const r = JSON.parse(await (await idb("readonly", st => st.get(k))).text()); deTablero(r.ls?.[P + "tablero"]); } catch {}
  }
  // b) fotos y chulos que quedaron sin pieza: la pieza se arma con lo que dice su clave
  const todos = datosCompletos().items;
  const actuales = new Set([...Ediciones.deshacer(todos, origen()), ...leer(claveAgregados(), [])].map(piezaDe));
  const artistas = new Set(todos.map(i => i.artistaId));
  const categoriaDe = nombre => Object.values(LLEVA).flat().find(r => sinTildesL(r.pieza) === sinTildesL(nombre))?.categoria;
  for (const k of Object.keys(V.fotos || {})) {
    if (!k.startsWith("pieza|")) continue;
    const partes = k.split("|"), art = partes[1], grupo = partes[2], ref = partes.slice(3, -1).join("|");
    if (!artistas.has(art)) continue;
    const x = {artistaId: art, grupo, referencia: ref, descripcion: ref, cantidad: 1, nota: "Recuperada: tenía fotos guardadas", propietario: {tipo: "propio"}, porConfirmar: false};
    const deGrupo = todos.find(i => i.artistaId === art && (i.grupo || "") === grupo);
    x.categoria = categoriaDe(corto(ref)) || deGrupo?.categoria || "Otro";
    if (!actuales.has(piezaDe(x))) de.push(x);
  }
  const delSitio = leer(P + "docs-de-lista", []).includes(doc.nombre);
  for (const nombre0 of delSitio ? [] : leer(P + "chulos2:" + doc.nombre, [])) {
    const nombre = String(nombre0).replace(/#\d+$/, "");
    if (actuales.has(nombre)) continue;
    const [art, grupo, ref] = String(nombre).split("|"); if (!artistas.has(art) || !ref) continue;
    const bonito = ref.charAt(0).toUpperCase() + ref.slice(1);
    const deGrupo = todos.find(i => i.artistaId === art && (i.grupo || "") === grupo);
    de.push({artistaId: art, grupo, referencia: bonito, descripcion: bonito, cantidad: 1, categoria: categoriaDe(bonito) || deGrupo?.categoria || "Otro", nota: "Recuperada: tenía chulo", propietario: {tipo: "propio"}, porConfirmar: false});
  }
  const guardados = new Set(leer(claveAgregados(), []).map(idAgregado));
  const unicas = new Map();
  for (const x of de) if (!guardados.has(x.id) && !unicas.has(piezaDe(x)) && !actuales.has(piezaDe(x))) unicas.set(piezaDe(x), x);
  return [...unicas.values()];
}

/* ═══ src/05-show.js ═══ */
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

/* ═══ src/06-notas-y-fotos-de-piezas.js ═══ */
const claveNotas = () => P + "notas:" + (V?.doc?.nombre || "");
const seccionDeItems = items => `${items[0]?.artistaId || "sin-banda"}|${items[0]?.grupo || ""}`;
const claveBorrador = sec => P + "nota-borrador:" + (V?.doc?.nombre || "") + "|" + sec;
const borradores = new Map();
const leerBorrador = clave => borradores.get(clave) ?? leer(clave, {});
function guardarBorrador(clave, cambio){ const b = {...leerBorrador(clave), ...cambio}; borradores.set(clave, b); return escribir(clave, b); }
const quitarBorrador = clave => { borradores.delete(clave); Almacen.quitar(clave); };
const todasNotas = () => leer(claveNotas(), []);
const notasDe = sec => todasNotas().filter(n => n.seccion === sec && !n.quitada).sort((a, b) => String(b.cuando || "").localeCompare(String(a.cuando || "")));
function cuandoNota(iso){
  const f = new Date(iso);
  return `${f.toLocaleDateString("es", {weekday: "short", day: "numeric", month: "short"})} · ${f.toLocaleTimeString("es", {hour: "numeric", minute: "2-digit"})}`;
}
let sinMicro = false;
const puedeGrabar = () => !sinMicro && !!navigator.mediaDevices?.getUserMedia && !!window.MediaRecorder && document.featurePolicy?.allowsFeature?.("microphone") !== false;
const TXT_GRABAR = "🎙 Grabar audio";
function htmlHistoriaNotas(titulo, items){
  const sec = seccionDeItems(items), notas = notasDe(sec), b = leerBorrador(claveBorrador(sec)), audio = puedeGrabar();
  return `
      <section class="slide banda historia-notas" data-seccion="${esc(sec)}">
        <h3>Notas</h3>
        <p class="ayuda-fotos"><b>Lo de última hora</b> de ${esc(titulo)}: ${audio ? "escribe, graba un audio o toma una foto" : "escribe o toma una foto"}. Queda con fecha y hora en este celular.</p>
        <div class="nota-nueva">
          <textarea data-nota-texto="${esc(sec)}" rows="3" placeholder="Ej.: el bajista pidió otra base"></textarea>
          ${b.audio || b.foto ? `<div class="nota-adjuntos">${b.audio ? `<span class="adj">🎙 Audio ${b.dur ? `(${b.dur} s)` : ""} listo</span>` : ""}${b.foto ? `<span class="adj">📷 Foto lista</span>` : ""}</div>` : ""}
          <div class="nota-botones">
            ${audio ? `<button data-nota="grabar" data-sec="${esc(sec)}">${TXT_GRABAR}</button>` : ""}
            <button data-nota="foto" data-sec="${esc(sec)}">📷 Foto</button>
            <button data-nota="guardar" data-sec="${esc(sec)}" class="principal">Guardar nota</button>
          </div>
        </div>
        ${notas.length ? notas.map(n => `
        <article class="nota">
          <p class="n-cuando">${esc(cuandoNota(n.cuando))}</p>
          ${n.texto ? `<p class="n-texto">${esc(n.texto)}</p>` : ""}
          ${n.audio ? `<audio controls preload="metadata" data-nota-media="${esc(n.audio)}"></audio>` : ""}
          ${n.foto ? `<img class="n-foto" data-nota-media="${esc(n.foto)}" data-foto-nota alt="Foto de la nota">` : ""}
          <button class="n-quitar" data-nota-quitar="${esc(n.id)}">Quitar</button>
        </article>`).join("") : `<p class="sub">Todavía no hay notas en esta sección.</p>`}
      </section>`;
}
// Lo que se va escribiendo no es parte del dibujo: se pone aparte, y nunca encima de lo que alguien está escribiendo.
function ponerBorradores(){
  for (const t of feed.querySelectorAll("[data-nota-texto]")) {
    const v = leerBorrador(claveBorrador(t.dataset.notaTexto)).texto || "";
    if (t !== document.activeElement && t.value !== v) t.value = v;
  }
}
const urlsNotas = new Map();
async function cargarMediaNotas(raiz = feed){
  for (const el of raiz.querySelectorAll("[data-nota-media]:not([src])")) {
    const k = el.dataset.notaMedia;
    if (!urlsNotas.has(k)) { const b = await idb("readonly", st => st.get(k)).catch(() => null); if (b) urlsNotas.set(k, URL.createObjectURL(b)); }
    if (urlsNotas.has(k)) el.src = urlsNotas.get(k);
  }
}
const repintarQuieto = () => pintar();

let grabando = null, pidiendoMicro = false;   // grabando = {rec, sec, t0, reloj, fin}: fin se cumple cuando el audio quedó guardado
async function grabarAudio(sec){
  if (grabando) return pararAudio();
  if (pidiendoMicro) return;
  if (!puedeGrabar()) return aviso("Aquí no se puede grabar audio: escribe la nota o toma una foto", 3000);
  pidiendoMicro = true;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); }
  catch { if (EN_MARCO) { sinMicro = true; repintarQuieto(); } return aviso(EN_MARCO ? "Aquí no se puede grabar audio: escribe la nota o toma una foto" : "Sin permiso para el micrófono: actívalo en el navegador", 3000); }
  finally { pidiendoMicro = false; }
  const partes = [], borrador = claveBorrador(sec), g = {sec, rec: new MediaRecorder(stream), t0: Date.now()};
  g.fin = new Promise(listo => {
    g.rec.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
    g.rec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop()); clearInterval(g.reloj);
      const dur = Math.round((Date.now() - g.t0) / 1000), blob = new Blob(partes, {type: g.rec.mimeType || "audio/mp4"}), k = "nota-audio-" + Date.now().toString(36);
      grabando = null; marcarGrabando();
      try { await idb("readwrite", st => st.put(blob, k)); guardarBorrador(borrador, {audio: k, dur}); aviso("Audio listo: toca «Guardar nota»"); }
      catch { aviso("No se pudo guardar el audio"); }
      repintarQuieto(); listo();
    };
  });
  g.rec.start();
  grabando = g; g.reloj = setInterval(marcarGrabando, 300); marcarGrabando();
}
function pararAudio(){ const g = grabando; if (!g) return Promise.resolve(); if (g.rec.state !== "inactive") g.rec.stop(); return g.fin; }
function marcarGrabando(){
  const txt = grabando && `${Math.round((Date.now() - grabando.t0) / 1000)} s`;
  let seVe = false;
  for (const b of feed.querySelectorAll('[data-nota="grabar"]')) {
    const suyo = grabando?.sec === b.dataset.sec, t = suyo ? `⏹ Detener · ${txt}` : TXT_GRABAR;
    b.classList.toggle("grabando", suyo); if (b.textContent !== t) b.textContent = t;
    if (suyo) { const r = b.getBoundingClientRect(); seVe = r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }
  }
  let fijo = document.getElementById("grabando-fijo");
  if (!grabando || seVe) { fijo?.remove(); return; }
  if (!fijo) {
    fijo = Object.assign(document.createElement("button"), {id: "grabando-fijo", type: "button"});
    fijo.addEventListener("click", () => pararAudio()); document.body.append(fijo);
  }
  fijo.textContent = `⏹ Grabando · ${txt}`;
}
let notaFotoDe = null, guardandoNota = false;

async function guardarNota(sec){
  if (guardandoNota) return;
  guardandoNota = true;
  try {
    if (grabando?.sec === sec) await pararAudio();
    const b = leerBorrador(claveBorrador(sec)), campo = document.querySelector(`[data-nota-texto="${CSS.escape(sec)}"]`), texto = (campo?.value || b.texto || "").trim();
    if (!texto && !b.audio && !b.foto) return aviso("Escribe algo, graba un audio o toma una foto");
    borradores.set(claveBorrador(sec), {...b, texto});   // si no queda guardada, lo escrito sigue en la pantalla
    if (!escribir(claveNotas(), [...todasNotas(), {id: "n-" + Date.now().toString(36), seccion: sec, texto, audio: b.audio || null, foto: b.foto || null, cuando: new Date().toISOString()}])) return;
    quitarBorrador(claveBorrador(sec)); campo?.blur();
    huboCambio(); aviso("Nota guardada"); repintarQuieto();
  } finally { guardandoNota = false; }
}

function htmlFotosPieza(x){
  return `<p class="et">Fotos</p>` + MOMENTOS.map(([m, t]) => {
    const k = clavePieza(x, m), fotos = fotosPieza(x, m);
    return `
    <div class="fotos-pieza">
      <p class="momento">${t}${fotos.length ? ` · ${fotos.length} ${fotos.length === 1 ? "foto" : "fotos"}` : ""}</p>
      <div class="fila-fotos">${fotos.map(f => `<img data-foto="${esc(f)}" data-banda="${esc(fotoAClave.get(f) || k)}" alt="Foto ${esc(t.toLowerCase())}">`).join("")}</div>
      <div class="botones-foto"><button data-acc="tomar-foto" data-banda="${esc(k)}">📷 Tomar foto</button><button data-acc="tomar-video" data-banda="${esc(k)}">🎥 Grabar video</button><button data-acc="subir-foto" data-banda="${esc(k)}">🖼 Subir</button></div>
    </div>`;
  }).join("");
}

/* El holograma que le toca a un grupo de ítems: el del equipo principal que haya (batería antes que
   platillos, ampli antes que bases…). Sin modelo 3D queda el emoji. */
const holoItems = new Map();
function htmlHolo(clave, items, real = ""){
  let cat = PRIORIDAD.find(c => items.some(x => x.categoria === c)) || "";
  // Un ítem que es solo el cabezal se dibuja como cabezal, no como caja: dice "head"/"cabezal", o es un
  // ampli de bajo sin ninguna palabra de caja (las cajas dicen 8x10, cabinet, caja, cabina…).
  const CAJA = /(\d ?x ?\d{2}|\b\d{3}e?\b|cab\b|cabinet|caja|cabina|enclosure|bafle|combo)/i;
  if (items.length === 1 && /^Ampli/.test(cat) && (/(head|cabezal)/i.test(items[0].referencia) || (cat === "Ampli bajo" && !CAJA.test(items[0].referencia)))) cat = "Cabezal";
  holoItems.set(clave, items.filter(x => (POR_HOLO[cat] || [cat]).includes(x.categoria)));
  return `<div class="holo" data-cat="${esc(cat)}" data-holo="${esc(clave)}"${real ? ` data-real="${esc(real)}"` : ""}><div class="emoji" aria-hidden="true">${EMOJI[cat] || (cat === "Cabezal" ? "🔊" : "🎤")}</div>${real ? `
          <div class="seg estilo-holo" role="group" aria-label="Cómo se ve"><button data-acc="estilo-holo" data-estilo="real">Real</button><button data-acc="estilo-holo" data-estilo="holograma">Holograma</button></div>` : ""}</div>`;
}
const estiloHolo = () => leer(P + "estilo-holo", "real");
function ponerEstilo(h, tocado){
  const real = estiloHolo() === "real" && h.dataset.real || "";
  const marcar = cual => h.querySelectorAll("[data-estilo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.estilo === cual));
  marcar(real ? "real" : "holograma"); h.classList.toggle("bajando", !!real);
  holo3d.ponerReal(real).then(bien => {
    if (real !== (estiloHolo() === "real" && h.dataset.real || "")) return;   // ya se tocó el otro
    h.classList.remove("bajando");
    if (bien || !h.isConnected) return;
    marcar("holograma"); if (tocado) aviso("No bajó la imagen real: revisa la señal", 3000);
  });
}
const POR_HOLO = {"Batería": ["Batería", "Platillos"]};
const sinTildes = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const pasar = `
    <button class="pasar ant" aria-label="Anterior" disabled>‹</button>
    <button class="pasar sig" aria-label="Siguiente">›</button>`;
const piezasDe = items => items.reduce((s, x) => s + x.cantidad, 0);
const conSeccionesDe = b => b.secciones.filter(s => s.items.length);
const idSeccion = (b, j) => `${idBanda(b)}-s${j + 1}`;

/* «Todo el equipo» (solo admin): cada sección con sus piezas y en qué va cada una: ✓ lista, foto en bodega,
   foto en evento, y lo que le falta. Tocar una pieza le pone o quita el chulo; tocar la sección va a ella. */
function htmlResumen(bs){
  const todas = bs.flatMap(b => b.items);
  const con = m => todas.filter(x => fotosPieza(x, m).length).length;
  const listas = todas.filter(x => chulos.has(x.id)).length;
  const faltan = bs.flatMap(b => conSeccionesDe(b).flatMap(s => faltantes(s.items))).length;
  const n = (v, t, cls = "") => `<div class="kpi ${cls}"><b>${v}</b><span>${t}</span></div>`;
  const celda = (x, m) => { const k = fotosPieza(x, m).length; return `<span class="c-foto${k ? " si" : ""}">${k ? "📷" + (k > 1 ? k : "") : "·"}</span>`; };
  const fila = x => `<li data-item="${esc(x.id)}"><span class="q">${x.cantidad}</span><span class="t">${esc(corto(x.referencia))}${x.propietario?.tipo === "tercero" ? `<small>${esc(x.propietario.nombre)}</small>` : ""}</span><span class="c-ok"></span>${celda(x, "bodega")}${celda(x, "evento")}</li>`;
  return `
  <article class="reel" id="resumen" style="--h:30" data-n="1" aria-label="Todo el equipo">
    <div class="prog"><i></i></div>
    <div class="cab"><b>Todo el equipo</b><span class="n">${hayShow() ? (pestana() === "bandas" ? "🎤 Bandas" : "🕒 Horarios") : "Administrador"}</span></div>
    <div class="slides">
      <section class="slide banda resumen">
        <h3>Todo el equipo</h3>
        ${htmlOrigen()}
        <div class="kpis">${n(piezasDe(todas), "piezas")}${n(listas, "✓ listas", "ok")}${n(con("bodega"), "📷 en bodega")}${n(con("evento"), "📷 en evento")}${n(faltan, "⚠ por revisar", faltan ? "warn" : "")}${n(todasNotas().filter(x => !x.quitada).length, "📝 notas")}</div>
        ${bs.map(b => conSeccionesDe(b).map((s, j) => `
        <button class="r-seccion" data-acc="ir-seccion" data-id="${esc(idSeccion(b, j))}">${esc(s.grupo || "Listado")}${bs.length > 1 ? ` · ${esc(b.nombre)}` : ""} <span>›</span></button>
        <div class="excel"><div class="cab-xl r-cab"><span>Cant</span><span>Equipo</span><span>✓</span><span>Bod.</span><span>Ev.</span></div>
          <ul class="lista">${s.items.map(fila).join("")}</ul></div>
        ${faltantes(s.items).length ? `<p class="falta-aviso">⚠ Le falta: <b>${faltantes(s.items).map(r => esc(r.pieza)).join("</b>, <b>")}</b></p>` : ""}`).join("")).join("")}
      </section>
    </div>
  </article>`;
}

function entradaBanda(b){
  const piezas = piezasDe(b.items);
  return {id: idBanda(b), e: b.artistaId ? "🎤" : "📋", nombre: b.nombre, x: `${piezas} ${piezas === 1 ? "pieza" : "piezas"}`, html: () => htmlBanda(b)};
}

const fotosMontaje = sh => Object.values(sh?.fotos || {}).flat().map(u => "url:" + u);
function slideStagePlot(sh){
  const {nav, aros} = arosConBotones(sh), falta = {"cargando": "Cargando el stage plot…", "sin señal": "Sin señal: el stage plot sale apenas vuelva."}[showSitio.planos] || "Todavía no está el stage plot de esta banda.";
  return `
      <section class="slide banda" style="overflow-y:auto">
        <h3>Stage plot</h3>
        <p class="sub">${esc(sh.nombre)}${sh.show ? ` · Show ${esc(sh.show)}` : ""}${sh.stage ? ` · Stage ${esc(sh.stage)}` : ""}</p>
        ${nav}${imgsPlot(sh, aros) || `<p class="sub" style="margin-top:12px">${falta}</p>`}
        ${htmlPlatillosUsados(sh)}
      </section>`;
}
function htmlPlatillosUsados(sh){
  const p = sh.platillos; if (!p?.lista?.length) return "";
  return `
        <div class="platillos-usados" style="margin-top:14px;padding:10px 12px;border-left:3px solid var(--accent);background:rgba(var(--velo),.06);border-radius:0 10px 10px 0">
          <p style="margin:0 0 6px;font:700 18px/1 var(--display);text-transform:uppercase;letter-spacing:.04em">🥁 Platillos que se usaron</p>
          ${p.nota ? `<p class="sub" style="margin:0 0 6px">${esc(p.nota)}</p>` : ""}
          <ul style="margin:0;padding-left:18px;font-size:15px;line-height:1.45">${p.lista.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
          ${p.pidio ? `<p class="sub" style="margin:8px 0 0">${esc(p.pidio)}</p>` : ""}
        </div>`;
}
function htmlBanda(b){
  const piezas = piezasDe(b.items), dudosos = b.items.filter(x => x.porConfirmar).length, id = idBanda(b);
  const secs = conSeccionesDe(b), sh = showBanda(b), ib = inputDe(sh);
  const pantallas = [`
      <section class="slide portada portada-banda">
        ${htmlHolo(`${id}|todo`, b.items, window.TARIMAS?.[slug(b.id)])}
        ${htmlOrigen()}
        ${capituloDe(b)}
        <h2${b.nombre.length > 18 ? ' class="largo"' : ""}>${esc(b.nombre)}</h2>
        ${dudosos ? `<p class="sub" style="margin:4px 0 8px"><span class="chip warn">${dudosos} por confirmar</span></p>` : ""}
        ${secs.length > 1 ? `<nav class="ir-secciones" aria-label="Secciones">${secs.map((s, j) => `<button data-acc="ir-seccion" data-id="${esc(id)}"><span aria-hidden="true">${EMOJI[PRIORIDAD.find(c => s.items.some(x => x.categoria === c))] || "·"}</span>${esc(s.grupo || "Listado")}${faltantes(s.items).length ? ` <b class="ojo">⚠ ${faltantes(s.items).length}</b>` : ""}</button>`).join("")}</nav>` : ""}
      </section>`,
    slideListado(b.nombre, b), sh && slideStagePlot(sh), ib && slideInputList(ib), `
      <section class="slide banda">
        <h3>Fotos</h3>
        ${V.puede.planilla && ENTORNO.rutas.planilla && b.items.length ? `<p class="sub"><button class="ir-planilla" style="margin:0" data-acc="planilla" data-banda="${esc(b.id)}">Planilla .xlsx</button></p>` : ""}
        ${htmlFotos(b)}
      </section>`,
    htmlHistoriaNotas(b.nombre, b.items)].filter(Boolean);
  return `
  <article class="reel" id="${esc(id)}" style="--h:20" data-n="${pantallas.length}" aria-label="${esc(b.nombre)}">
    <div class="prog">${"<i></i>".repeat(pantallas.length)}</div>
    <div class="cab"><b>${esc(b.nombre)}</b></div>
    <div class="slides">${[...["", ...pantallas], ""].join(CORTE)}</div>
    ${pasar}
  </article>`;
}

const idBanda = b => "banda-" + slug(b.id);

/* De qué documento sale lo que se ve y cuándo se subió en este celular, para que no aparezca
   una banda sin saber de dónde. */
function cuandoSeSubio(iso){
  const f = new Date(iso); if (isNaN(f)) return "";
  const hora = f.toLocaleTimeString("es", {hour: "numeric", minute: "2-digit"});
  const dias = Math.round((new Date().setHours(0,0,0,0) - new Date(f).setHours(0,0,0,0)) / 864e5);
  const fecha = f.toLocaleDateString("es", {day: "numeric", month: "short"});
  return dias === 0 ? `hoy, ${fecha} · ${hora}` : dias === 1 ? `ayer ${hora}` : `${f.toLocaleDateString("es", {day: "numeric", month: "short"})} ${hora}`;
}
function htmlOrigen(){
  if (!V?.doc) return "";
  const c = leer(P + "docs-de-lista", []).includes(V.doc.nombre) ? "" : cuandoSeSubio(V.doc.cuando);
  return `<p class="origen">Del documento <b>${esc(V.doc.nombre)}</b>${c ? ` · subido ${esc(c)}` : ""}</p>`;
}

function htmlNada(){
  const t = V.filtro.texto.trim();
  const fh = hayShow() && filtroHoy(), hoyTxt = fh ? String(diaDe(fh[0]) || "día de hoy").replace(/\s+de\s+[a-záéíóú]+$/i, "") : "";
  return `
  <article class="reel vacio-busqueda" id="nada" data-n="1" aria-label="Sin resultados" style="--h:0">
    <div class="slides"><section class="slide">
      <div class="encontre" aria-hidden="true"><strong>0</strong></div>
      <h2 style="font-family:var(--display);text-transform:uppercase;margin:0">No encontré ${t ? `«${esc(t)}»` : "nada con esos filtros"}</h2>
      <p class="sub">${hoyTxt ? `Ninguna banda del ${esc(hoyTxt)} lo pide. Busca con otra palabra, quita los filtros o mira los otros días.` : "Busca con otra palabra o quita los filtros."}</p>
      <div class="botones"><button class="btn" data-acc="limpiar">Quitar filtros</button>${hoyTxt ? '<button class="btn sec" data-acc="todos-los-dias">📅 Ver todos los días</button>' : ""}</div>
    </section></div>
  </article>`;
}

function contar(el){
  if (!el || !el.dataset.to) return;
  // Números chicos (1 banda, 2 bandas) van directo: la cuenta animada a veces se quedaba en 0.
  const to = +el.dataset.to; el.textContent = to; if (QUIETO || to < 10) return;
  const t0 = performance.now();
  const paso = t => { const k = Math.min(1, Math.max(0, (t - t0) / 700)); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(paso); };
  requestAnimationFrame(paso);
}

/* Holograma 3D de la rama de reconocimiento-3d en la portada. Si no hay WebGL se queda el emoji. */
let holo3d = null, holo3dListo = null;
function holograma(r){
  if (!V?.doc || !r) return;
  holo3dListo ??= import("./holograma.js?v=23").then(m => holo3d = m).catch(() => null);
  holo3dListo.then(() => {
    // El de la pantalla que se ve: la portada o la sección a la que se deslizó.
    const s = r.querySelector(".slides"), slides = s ? [...s.children] : [];
    const visible = slides[s ? Math.round(s.scrollLeft / Math.max(1, s.clientWidth)) : 0];
    const h = visible?.querySelector(".holo"), tipo = h && holo3d?.MODELO[h.dataset.cat];
    if (!tipo) { holo3d?.pausar(); return; }
    try {
      if (!holo3d.mostrar(h, tipo, holoItems.get(h.dataset.holo) ?? cats.find(c => c.id === r.id)?.items, h.dataset.cat)) return;
      document.querySelectorAll(".holo.con3d").forEach(x => x !== h && x.classList.remove("con3d"));
      h.classList.add("con3d");
      ponerEstilo(h);
    } catch { holo3d = null; }
  });
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) holo3d?.pausar();
  else if (actual) holograma(actual);
});

/* ═══ src/07-feed.js ═══ */
/* ── Feed ── */
const feed = document.getElementById("feed");
(function(){
  let ini = null;
  feed.addEventListener("touchstart", e => {
    const sl = e.target.closest(".slide.banda");
    if (!sl || e.touches.length !== 1) { ini = null; return; }
    ini = { x: e.touches[0].clientX, y: e.touches[0].clientY, sl,
      arriba: sl.scrollTop <= 2, abajo: sl.scrollTop + sl.clientHeight >= sl.scrollHeight - 2 };
  }, {passive: true});
  feed.addEventListener("touchend", e => {
    const s = ini; ini = null; if (!s) return;
    const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dy) < 60 || Math.abs(dy) < Math.abs(dx) * 1.5) return;   // poco o de lado: es cambiar de historia
    const reel = s.sl.closest(".reel"); if (!reel) return;
    const otro = el => { while (el && !(el.classList?.contains("reel") && el.offsetParent !== null)) el = dy < 0 ? el.nextElementSibling : el.previousElementSibling; return el; };
    const destino = dy < 0 && s.abajo ? otro(reel.nextElementSibling) : dy > 0 && s.arriba ? otro(reel.previousElementSibling) : null;
    if (!destino) return;
    // Se llega a la misma historia de la otra sección (de la lista a la lista), no a su portada.
    const de = reel.querySelector(".slides"), a = destino.querySelector(".slides");
    if (de && a) {
      const i = Math.round(de.scrollLeft / Math.max(1, de.clientWidth));
      a.scrollTo({left: Math.min(i, a.children.length - 1) * a.clientWidth, behavior: "instant"});
      const h = a.children[i]; if (h?.classList.contains("banda")) h.scrollTop = 0;
    }
    destino.scrollIntoView({behavior: "smooth"});
  }, {passive: true});
})();
let cats = [], entradas = [], reels = [], actual = null;

/* Qué reels van, en orden: [[id, su HTML], …]. */
function reelsQueVan(){
  const d = datos();
  let vacioHoy = false;
  if (festival()) {
    cats = armar(d);
    entradas = cats.map(c => ({id: c.id, e: EMOJI[sinNum(c.cat)] || "📦", nombre: c.cat, x: `${c.equipos} ${c.equipos === 1 ? "banda" : "bandas"}`}));
  } else {
    const bs = bandasDePestana(armarBandas(d));
    vacioHoy = hayShow() && !!filtroHoy() && V?.hayFiltro && !bs.length && pestana() === "bandas";
    cats = [];
    entradas = hayShow() && pestana() === "horarios" ? [
        {id: "horarios", e: "🕒", nombre: "Horarios", x: "pruebas y show", html: () => htmlHorariosShow(bs)},
      ] : [...(V?.perfil === "admin" && d.items.length ? [{id: "resumen", e: "📋", nombre: "Todo el equipo", x: `${piezasDe(bs.flatMap(b => b.items))} piezas`, html: () => htmlResumen(bs)}] : []),
      ...bs.map(entradaBanda)];
  }
  const nada = V?.doc && V.hayFiltro && (!V.encontrados || vacioHoy);
  return [["subir", htmlSubir()], ...(nada ? [["nada", htmlNada()]]
    : festival() ? cats.map((c, i) => [c.id, htmlReel(c, i, cats.length)])
    : entradas.map(x => [x.id, x.html()]))];
}

const pintados = new Map();   // id → {html, el, k: en qué pantalla de lado va}
const aElemento = html => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const pantallasDe = r => [...(r?.querySelector(".slides")?.children || [])];
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting || !e.target.isConnected) return;
  const r = e.target; actual = r;
  if (!r.classList.contains("visto")) { r.classList.add("visto"); contar(r.querySelector(".big strong, .encontre strong")); }
  holograma(r);
  try { history.replaceState(history.state, "", r.id === "subir" ? location.pathname : "#" + r.id); } catch {}
  pintarLado();
}), {root: feed, threshold: .6});

function marcarProgreso(p, k){
  p.k = k;
  const marcas = p.el.querySelectorAll(".prog i"), ant = p.el.querySelector(".pasar.ant"), sig = p.el.querySelector(".pasar.sig");
  if (!ant) return;
  marcas.forEach((m, j) => m.classList.toggle("on", j <= k));
  ant.disabled = k === 0; sig.disabled = k >= marcas.length - 1;
}
function escucharReel(p){
  const s = p.el.querySelector(".slides");
  s?.addEventListener("scroll", () => {
    const k = Math.round(s.scrollLeft / Math.max(1, s.clientWidth)); if (k === p.k) return;
    marcarProgreso(p, k);
    if (p.el === actual) holograma(actual);   // al llegar a otra pantalla, el holograma se pasa a la suya
  }, {passive: true});
  marcarProgreso(p, p.k || 0);
}
// Lo que solo está en la pantalla pasa a la nueva: las fotos y audios ya cargados (el mismo elemento, no parpadea ni se
// corta) y lo que la persona tenía marcado.
function heredar(vieja, nueva){
  const clave = x => [x.dataset.foto || x.dataset.notaMedia, x.dataset.banda || ""].join("|"), ya = new Map();
  for (const x of vieja.querySelectorAll("[data-foto], [data-nota-media]")) if (x.src || x.firstElementChild) ya.set(clave(x), x);
  for (const x of nueva.querySelectorAll("[data-foto], [data-nota-media]")) { const y = ya.get(clave(x)); if (y) { ya.delete(clave(x)); x.replaceWith(y); } }
  for (const sel of [".secs-xl button", ".aro-sec", ".inp-lista li"]) {
    const n = nueva.querySelectorAll(sel);
    vieja.querySelectorAll(sel).forEach((x, i) => { for (const c of ["on", "cerco"]) if (x.classList.contains(c)) n[i]?.classList.add(c); });
  }
  const xl = nueva.querySelector(".excel"), aire = vieja.querySelector(".excel")?.style.paddingBottom;
  if (xl && aire) xl.style.paddingBottom = aire;
}
/* Prepara el cambio de un reel: aquí solo se lee; lo que devuelve es lo que escribe. Leer y escribir intercalado obliga
   al celular a acomodar toda la página una y otra vez. */
function prepararCambio(p, html){
  const A = p.html.split(CORTE), B = html.split(CORTE), vivas = pantallasDe(p.el);   // [lo de antes, pantalla, pantalla…, lo de después]
  const visto = p.el.classList.contains("visto"), alto = x => visto ? x.scrollTop : 0;   // a donde nadie ha llegado no hay scroll que cuidar
  if (B.length > 2 && A.length === B.length && vivas.length === B.length - 2 && A[0] === B[0] && A.at(-1) === B.at(-1)) {
    const cambian = vivas.map((v, i) => A[i + 1] !== B[i + 1] && {v, n: aElemento(B[i + 1]), y: alto(v)}).filter(Boolean);
    return () => {
      p.html = html;
      let holo = false;
      for (const {n, v, y} of cambian) { holo ||= !!v.querySelector(".con3d"); heredar(v, n); v.replaceWith(n); if (y) n.scrollTop = y; }
      return holo;
    };
  }
  const nuevo = aElemento(html), lado = visto && p.el.querySelector(".slides")?.scrollLeft || 0, altos = vivas.map(alto);
  return () => {
    const viejo = p.el; heredar(viejo, nuevo);
    if (visto) nuevo.classList.add("visto");
    io.unobserve(viejo); viejo.replaceWith(nuevo);
    p.html = html; p.el = nuevo; if (actual === viejo) actual = nuevo;
    if (lado) nuevo.querySelector(".slides")?.scrollTo({left: lado, behavior: "instant"}); else p.k = 0;
    pantallasDe(nuevo).forEach((x, i) => { if (altos[i]) x.scrollTop = altos[i]; });
    escucharReel(p); io.observe(nuevo);
    return true;
  };
}
const ponerChulos = (raiz = feed) => raiz.querySelectorAll("[data-item]").forEach(x => x.classList.toggle("hecho", chulos.has(x.dataset.item)));
// La primera pantalla de verdad: en una copia fija, «Subir documento» está escondida.
const FIJA = document.documentElement.classList.contains("fija");
const primera = () => reels[1] ?? reels[0];

// Una sola vez por campo, y con un respiro: si no, el botón que se está tocando («Guardar nota») se cambiaba bajo el dedo.
let esperandoSoltar = null;
function alSoltar(campo){
  if (esperandoSoltar === campo) return; esperandoSoltar = campo;
  campo.addEventListener("blur", () => { esperandoSoltar = null; setTimeout(pintar, 400); }, {once: true});
}

/* Dibuja. Sin destino, uno se queda en el reel en que está (o en el primero, si ese ya no sale). Destino: el id de un
   reel, "subir" (arriba del todo) o "primera" (la primera banda). */
function pintar(destino){
  cargarListos(); cargarChulos();
  holoItems.clear();
  const van = reelsQueVan(), ids = new Set(van.map(x => x[0])), antes = reels, estaba = actual?.id;
  pintarSoloHoy();
  feed.setAttribute("aria-label", festival() ? "Backline por categoría" : "Backline por banda");
  // 1. Leer.
  const cambios = [], escribe = document.activeElement?.closest?.("#feed textarea");
  for (const [id, html] of van) {
    const p = pintados.get(id); if (!p || p.html === html) continue;
    // Donde alguien está escribiendo no se toca nada (se le cerraría el teclado): se pone al día al soltar.
    if (escribe && p.el.contains(escribe)) { alSoltar(escribe); continue; }
    cambios.push(prepararCambio(p, html));
  }
  // 2. Escribir.
  let holo = false;
  for (const cambiar of cambios) holo = cambiar() || holo;
  for (const [id, p] of pintados) if (!ids.has(id) && p.el.isConnected) { io.unobserve(p.el); p.el.remove(); }
  let previo = null;
  for (const [id, html] of van) {
    let p = pintados.get(id);
    if (!p) { p = {html, el: aElemento(html), k: 0}; pintados.set(id, p); escucharReel(p); }
    else if (!p.el.isConnected && p.k) marcarProgreso(p, 0);   // al sacarlo de la página perdió el scroll
    const nuevo = !p.el.isConnected, sitio = previo ? previo.nextElementSibling : feed.firstElementChild;
    if (sitio !== p.el) feed.insertBefore(p.el, sitio);
    if (nuevo) io.observe(p.el);
    previo = p.el;
  }
  reels = van.map(([id]) => pintados.get(id).el);
  ponerChulos(); ponerBorradores();
  // 3. En qué reel queda.
  const primeraVez = !antes.length, sigue = pintados.get(estaba)?.el, va = destino === "primera" || destino === "subir" && FIJA ? primera() : reels.find(r => r.id === destino);
  const queda = va || (reels.includes(sigue) ? sigue : primeraVez && !FIJA ? reels[0] : primera());
  const semovio = antes.length !== reels.length || antes.some((r, i) => r.id !== reels[i].id);
  actual = queda;
  if (va ? va.id !== estaba || semovio : semovio && !primeraVez) queda.scrollIntoView();
  if (holo) holograma(actual);
  pintarLado();
  cargarFotos(); cargarMediaNotas().catch(() => {});
}

/* Solo vuelve a dibujar el reel de subir. */
function pintarSubir(){
  const p = pintados.get("subir"), html = htmlSubir(); if (!p || p.html === html) return;
  prepararCambio(p, html)();
  reels[0] = p.el;
  if (subida.estado === "listo") holograma(p.el);
  contar(p.el.querySelector(".encontre strong"));
}

function marcar(r, forzar){
  const b = r.querySelector(".listo"); if (!b) return;
  const on = forzar ?? !listos.has(r.id);
  on ? listos.add(r.id) : listos.delete(r.id); guardarListos(); pintarLado();
  b.setAttribute("aria-pressed", on);
  if (on) { const c = r.querySelector(".corazon"); c.classList.remove("go"); void c.offsetWidth; c.classList.add("go"); }
}

const mover = {
  ArrowDown: () => reels[reels.indexOf(actual)+1]?.scrollIntoView({behavior:"smooth"}),
  ArrowUp: () => reels[reels.indexOf(actual)-1]?.scrollIntoView({behavior:"smooth"}),
  ArrowRight: (r = actual) => { const s = r.querySelector(".slides"); s.scrollBy({left: s.clientWidth, behavior:"smooth"}); },
  ArrowLeft: (r = actual) => { const s = r.querySelector(".slides"); s.scrollBy({left: -s.clientWidth, behavior:"smooth"}); },
};

feed.addEventListener("click", async e => {
  const r = e.target.closest(".reel"); if (!r) return;
  const acc = e.target.closest("[data-acc]")?.dataset.acc;
  // Tocar una sección lleva directo a su lista blanca (la pantalla de la derecha).
  // Botones de sección arriba de la lista blanca: baja hasta esa sección.
  // Stage plot: tocar una sección la encierra en el plano con un círculo animado; otro toque lo quita.
  if (acc === "plot-sec") {
    const btn = e.target.closest("[data-acc]"), sl = btn.closest(".slide"), ya = btn.classList.contains("on");
    sl.querySelectorAll(".plot-secs button").forEach(x => x.classList.toggle("on", !ya && x === btn));
    sl.querySelectorAll(".aro-sec").forEach(a => { a.classList.remove("on"); if (!ya && a.dataset.k === btn.dataset.k) { void a.offsetWidth; a.classList.add("on"); } });
    const pri = !ya && sl.querySelector(".aro-sec.on");
    if (pri) pri.scrollIntoView({behavior: "smooth", block: "center"});
    return;
  }
  if (acc === "inp-sec" || acc === "inp-ch") {
    const btn = e.target.closest("[data-acc]"), sl = btn.closest(".slide"), g = acc === "inp-sec" ? btn.dataset.g : null;
    if (g) {
      const ya = btn.classList.contains("on");
      sl.querySelectorAll(".inp-secs button").forEach(x => x.classList.toggle("on", !ya && x === btn));
      sl.querySelectorAll(".inp-lista li").forEach(li => li.classList.toggle("cerco", !ya && li.dataset.g === g));
      const pri = !ya && sl.querySelector(".inp-lista li.cerco");
      if (pri) pri.scrollIntoView({behavior: "smooth", block: "center"});
    } else {
      sl.querySelectorAll(".inp-secs button.on").forEach(x => x.classList.remove("on"));
      const on = btn.classList.contains("cerco") && sl.querySelectorAll(".inp-lista li.cerco").length === 1;
      sl.querySelectorAll(".inp-lista li").forEach(li => li.classList.toggle("cerco", !on && li === btn));
    }
    return;
  }
  if (acc === "xl-sec") {
    const btn = e.target.closest("[data-acc]"), sl = btn.closest(".slide");
    const h = sl?.querySelectorAll(".excel h4.seccion")[+btn.dataset.k]; if (!h) return;
    sl.querySelectorAll(".secs-xl button").forEach(x => x.classList.toggle("on", x === btn));
    let c = sl; while (c && !(c.scrollHeight > c.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(c).overflowY))) c = c.parentElement;
    if (!c) return;
    const nav = sl.querySelector(".secs-xl"), desde = c.scrollTop;
    const destino = () => c.scrollTop + h.getBoundingClientRect().top - (nav ? nav.getBoundingClientRect().bottom : c.getBoundingClientRect().top) - 4;
    let y = desde;
    // Las últimas secciones (Varios…) también suben hasta la barra: se agrega el espacio que falte al final de la lista.
    const xl = sl.querySelector(".excel");
    for (let i = 0; i < 4; i++) {
      const falta = destino() - (c.scrollHeight - c.clientHeight);
      if (xl && falta > 0) xl.style.paddingBottom = Math.ceil((parseFloat(xl.style.paddingBottom) || 0) + falta) + "px";
      y = Math.max(0, Math.min(c.scrollHeight - c.clientHeight, destino())); c.scrollTo({top: y, behavior: "instant"}); }
    c.scrollTo({top: desde, behavior: "instant"});
    c.scrollTo({top: y, behavior: "smooth"});
    return;
  }
  if (acc === "ir-seccion" || acc === "ir") {
    const btn = e.target.closest("[data-acc]");
    let el = document.getElementById(btn.dataset.id) || document.getElementById(btn.dataset.id.replace(/-s\d+$/, ""));
    // La banda está en la otra página (Horarios ⇄ Bandas): se cambia de página y se sigue.
    for (const p of ["bandas", "horarios"]) { if (el || !hayShow() || pestana() === p) continue; escribir(P + "pestana", p); pintarPestanas(); pintar(null); el = document.getElementById(btn.dataset.id) || document.getElementById(btn.dataset.id.replace(/-s\d+$/, "")); }
    if (!el) return;
    const s = el.querySelector(".slides");
    const kPlot = btn.dataset.plot && s ? [...s.children].findIndex(x => x.querySelector("img.stageplot")) : -1;
    const k = kPlot >= 0 ? kPlot : acc === "ir-seccion" ? 1 : +(btn.dataset.slide || 0);
    if (s && el.classList.contains("uno")) s.scrollTo({top: k ? s.children[Math.min(k, s.children.length - 1)].offsetTop - 60 : 0, behavior: "smooth"});
    else if (s) s.scrollTo({left: Math.min(k, s.children.length - 1) * s.clientWidth, behavior: "instant"});
    el.scrollIntoView({behavior: "smooth"});
    // Desde la portada de una banda: se abre su horario y se baja hasta ella.
    const d = btn.dataset.abrir && el.querySelector(`[data-banda-hor="${CSS.escape(btn.dataset.abrir)}"]`);
    if (d) { d.open = true; setTimeout(() => d.scrollIntoView({behavior: "smooth", block: "center"}), 350); }
    return;
  }
  if (acc === "estilo-holo") {
    const btn = e.target.closest("[data-acc]"), h = btn.closest(".holo"); if (!holo3d) return;
    escribir(P + "estilo-holo", btn.dataset.estilo);
    return ponerEstilo(h, true);
  }
  if (acc === "elegir") return document.getElementById("archivo").click();
  if (acc === "foto") return document.getElementById("camara").click();
  if (acc === "otro") { subida.estado = "inicio"; subida.archivos = []; return pintarSubir(); }
  if (acc === "borrar") {
    // Dos toques: el botón está en cada pantalla y se puede tocar sin querer.
    const btn = e.target.closest("[data-acc]");
    if (!btn.dataset.seguro) { btn.dataset.seguro = "1"; btn.textContent = "¿Borrar el documento? Toca otra vez"; return; }
    instantanea("antes de borrar el documento").finally(() => { escribir(P + "listos:doc", null); subida.estado = "inicio"; subida.archivos = []; destinoPendiente = "subir"; enviar({tipo: "borrar"}); });
    return; }
  if (acc === "limpiar") { document.getElementById("buscar").value = ""; destinoPendiente = "subir"; return enviar({tipo: "limpiar"}); }
  if (acc === "tomar-foto" || acc === "tomar-video" || acc === "subir-foto") { fotoDe = e.target.closest("[data-banda]").dataset.banda; return abrirCaptura(acc); }
  if (acc === "planilla") return abrirPlanilla(e.target.closest("[data-banda]").dataset.banda);
  const foto = e.target.closest("img[data-foto]");
  if (foto) return verFoto(foto);
  const bn = e.target.closest("[data-nota]");
  if (bn) {
    const sec = bn.dataset.sec;
    if (bn.dataset.nota === "grabar") return grabarAudio(sec);
    if (bn.dataset.nota === "foto") { notaFotoDe = sec; return $b("nota-foto").click(); }
    if (bn.dataset.nota === "guardar") return guardarNota(sec);
  }
  const nq = e.target.closest("[data-nota-quitar]");
  if (nq) {
    if (!nq.dataset.seguro) { nq.dataset.seguro = "1"; nq.textContent = "¿Quitar? Toca otra vez"; return; }
    if (!escribir(claveNotas(), todasNotas().map(n => n.id === nq.dataset.notaQuitar ? {...n, quitada: new Date().toISOString()} : n))) return;
    huboCambio(); aviso("Nota quitada · se puede recuperar en Ajustes"); return repintarQuieto();
  }
  const nf = e.target.closest("img[data-foto-nota]");
  if (nf?.src) { const v = $b("visor"); v.querySelector("img").src = nf.src; v.querySelector(".borrar-foto").hidden = true; return v.hidden = false; }
  if (e.target.closest(".historia-notas textarea")) return;
  const fa = e.target.closest("[data-falta-agregar]");
  if (fa) return agregarPieza(fa.dataset.de, fa.dataset.faltaAgregar, fa.dataset.cat);
  const fn = e.target.closest("[data-falta-no]");
  if (fn) { const no = new Set(leer(claveNoFalta(), [])); no.add(fn.dataset.faltaNo); escribir(claveNoFalta(), [...no]); return pintar(); }
  const fp = e.target.closest("[data-foto-pieza]");
  if (fp) return abrirMomentos(fp.dataset.fotoPieza);
  const det = e.target.closest("[data-detalle]");
  if (det) return abrirDetalle(det.dataset.detalle);
  const li = e.target.closest("[data-item]");
  if (li) return marcarChulo(li.dataset.item);
  if (acc === "ver") return reels[1]?.scrollIntoView({behavior: "smooth"});
  const vt = e.target.closest(".ver-totales, .totales .cerrar");
  if (vt) {
    const p = vt.closest(".portada"), abrir = vt.classList.contains("ver-totales");
    p.querySelector(".totales").hidden = !abrir;
    p.querySelector(".ver-totales").setAttribute("aria-expanded", abrir);
    return;
  }
  const vc = e.target.closest(".ver-cmp");
  if (vc) {
    const s = vc.closest(".banda"), on = !vc.classList.contains("on");
    vc.classList.toggle("on", on); vc.setAttribute("aria-pressed", on);
    s.querySelector(".rider").hidden = on; s.querySelector(".cmp-pane").hidden = !on;
    return;
  }
  if (e.target.closest(".listo")) return marcar(r);
  if (e.target.closest(".ir-subir")) return reels[0].scrollIntoView({behavior: "smooth"});
  if (e.target.closest(".compartir")) {
    const url = location.href.split("#")[0] + "#" + r.id, t = "Backline · " + r.getAttribute("aria-label");
    try { if (navigator.share) await navigator.share({title: t, url}); else { await navigator.clipboard.writeText(url); aviso("Enlace copiado"); } } catch {}
    return;
  }
  if (e.target.closest(".ver-indice")) return abrirIndice();
  const p = e.target.closest(".pasar");
  if (p) return mover[p.classList.contains("sig") ? "ArrowRight" : "ArrowLeft"](r);
  const img = e.target.closest(".plot");
  if (img) { const v = document.getElementById("visor"); v.querySelector("img").src = img.src; v.querySelector(".borrar-foto").hidden = true; v.hidden = false; }
});
feed.addEventListener("change", e => {
  // Un documento subido a mano no es del evento que se abrió desde el cronograma.
  if (e.target.matches("#archivo, #camara")) { const fs = [...e.target.files]; e.target.value = ""; escribir(P + "evento", null); subirArchivos(fs); }
});
// Doble toque en cualquier parte = listo, igual que el "me gusta".

document.getElementById("visor").addEventListener("click", e => {
  const v = e.currentTarget, b = v.querySelector(".borrar-foto");
  if (e.target === b) {
    // Dos toques para borrar: el primero pregunta.
    if (!b.dataset.seguro) { b.dataset.seguro = "1"; b.textContent = "¿Seguro? Toca otra vez para borrar"; return; }
    const {foto, banda} = b.dataset;
    // La imagen NO se borra del celular: queda en la papelera y se puede recuperar desde Ajustes.
    const papelera = leer(P + "papelera", []);
    papelera.push({foto, banda, cuando: new Date().toISOString()});
    escribir(P + "papelera", papelera);
    enviar({tipo: "quitar-foto", banda, foto});
    huboCambio();
    aviso("Foto quitada · se puede recuperar en Ajustes");
    refrescarDetalle();
  }
  v.hidden = true;
});

const indice = document.getElementById("indice");
const filaIndice = (c, cls, actualId) => `<button class="${cls}${c.sub ? " sub-fila" : ""}" data-id="${esc(c.id)}" aria-current="${actualId === c.id}"><span class="e">${c.e}</span><span>${esc(c.nombre)}</span><span class="x">${listos.has(c.id) ? '<span class="ok">✓ </span>' : ""}${esc(c.x)}</span></button>`;
const filaSubir = (cls, actualId) => `<button class="${cls}" data-id="subir" aria-current="${actualId === "subir"}"><span class="e">＋</span><span>Subir documento</span></button>`
  + (V?.puede?.planilla && ENTORNO.rutas.cronograma ? `<a class="${cls} enlace" href="${ENTORNO.rutas.cronograma}"><span class="e">📅</span><span>Cronograma</span></a>` : "");
function abrirIndice(){
  indice.querySelector("h4").textContent = festival() ? "Categorías" : "Bandas";
  document.getElementById("filas").innerHTML = filaSubir("fila") + entradas.map(c => filaIndice(c, "fila")).join("");
  indice.hidden = false;
}
indice.addEventListener("click", e => {
  const f = e.target.closest(".fila");
  if (f?.matches("a")) return;
  indice.hidden = true;
  if (f) document.getElementById(f.dataset.id).scrollIntoView({behavior: "smooth"});
});
addEventListener("keydown", e => {
  if (!detalle.hidden) { if (e.key === "Escape") detalle.hidden = true; return; }
  if (!indice.hidden || !document.getElementById("visor").hidden) { if (e.key === "Escape") indice.hidden = document.getElementById("visor").hidden = true; return; }
  const hoja = [...document.querySelectorAll(".hoja")].find(h => !h.hidden);
  if (hoja) { if (e.key === "Escape") hoja.hidden = true; return; }
  if (mover[e.key] && actual) { e.preventDefault(); mover[e.key](); }
});
document.getElementById("sube").addEventListener("click", () => mover.ArrowUp());
document.getElementById("baja").addEventListener("click", () => mover.ArrowDown());

// Índice fijo a la izquierda en PC.
const lado = document.getElementById("lado");
function pintarLado(){
  const ev = V?.espacio === "evento" ? leer(P + "evento", "") : "Mis pruebas";
  lado.innerHTML = `<h1>Backline en reels</h1><p>${ev ? `<b class="evento-actual">${esc(ev)}</b> · ` : ""}${esc(titulo())}</p>` + filaSubir("", actual?.id) + entradas.map(c => filaIndice(c, "", actual?.id)).join("");
  document.getElementById("sube").disabled = actual === reels[0];
  document.getElementById("baja").disabled = actual === reels[reels.length - 1];
}
lado.addEventListener("click", e => { const b = e.target.closest("button"); if (b) document.getElementById(b.dataset.id).scrollIntoView({behavior: "smooth"}); });

/* ═══ src/08-barra.js ═══ */
/* ── Barra de arriba: perfil, buscador y filtros ── */
const $b = id => document.getElementById(id);
function pintarBarra(){
  if (!V) return;
  pintarPestanas();
  const p = $b("perfil"), admin = V.perfil === "admin";
  p.textContent = admin ? "Admin" : "Empleado";
  p.classList.toggle("admin", admin);
  p.setAttribute("aria-label", `Perfil: ${p.textContent}. Toca para cambiar`);
  if (document.activeElement !== $b("buscar")) $b("buscar").value = V.filtro.texto;
  const n = (V.filtro.banda ? 1 : 0) + (V.filtro.categoria ? 1 : 0);
  const f = $b("filtrar");
  f.innerHTML = `Filtros${n ? ` · ${n}` : ""}${festival() ? '<span class="fest">Festival</span>' : ""}`;
  f.classList.toggle("on", n > 0);
  // Evento: lo oficial, sincronizado con el cronograma (el empleado lo ve pero no lo cambia).
  // Pruebas: el escritorio propio, donde cualquiera sube y prueba sin dañar el evento.
  const e = $b("espacio"), enEvento = V.espacio === "evento";
  e.hidden = !V.hay?.evento && !enEvento;
  e.classList.toggle("pruebas", !enEvento);
  e.innerHTML = enEvento ? `${V.puede.editar ? "" : "🔒 "}Evento` : "Mis pruebas";
  e.title = enEvento ? (V.puede.editar ? "Backline del evento. Toca para ir a Mis pruebas" : "Backline del evento: lo armó el admin y no se puede cambiar. Toca para ir a Mis pruebas")
    : "Tu escritorio: sube y prueba sin dañar el evento. Toca para volver al evento";
}
$b("espacio").addEventListener("click", () => {
  // Al cambiar de espacio se va a la primera banda de ese espacio (o a subir, si no hay nada).
  subida.estado = "inicio"; subida.archivos = []; destinoPendiente = "subir";
  enviar({tipo: "espacio", espacio: V.espacio === "evento" ? "pruebas" : "evento"});
  setTimeout(() => { if (V.doc && reels[1]) reels[1].scrollIntoView(); }, 80);
});
$b("perfil").addEventListener("click", () => {
  enviar({tipo: "perfil", perfil: V.perfil === "admin" ? "empleado" : "admin"});
  aviso(V.perfil === "admin" ? "Ahora eres admin" : "Ahora eres empleado");
});
let tecleo = null;
$b("buscar").addEventListener("input", e => {
  clearTimeout(tecleo);
  // Sin esperar a que termine de escribir no se redibuja en cada letra.
  tecleo = setTimeout(() => { destinoPendiente = "primera"; enviar({tipo: "buscar", texto: e.target.value}); }, 250);
});
$b("buscar").addEventListener("keydown", e => { if (e.key === "Enter") { e.target.blur(); setTimeout(() => reels[1]?.scrollIntoView({behavior: "smooth"}), 300); } });
$b("filtrar").addEventListener("click", () => { pintarFiltros("filtros"); $b("filtros").hidden = false; });
$b("ajustes")?.addEventListener("click", () => { pintarFiltros("ajustes"); $b("filtros").hidden = false; });
let hojaModo = "filtros";

function pintarFiltros(modo = hojaModo){
  hojaModo = modo;
  if (modo === "ajustes") return pintarAjustes();
  $b("panel-filtros").setAttribute("aria-label", "Filtros");
  const hoy = hayShow() && filtroHoy() ? new Set(filtroHoy().map(b => b.id)) : null;
  const catsHoy = hoy ? new Set(datos().items.filter(i => hoy.has(i.artistaId)).flatMap(i => [i.categoria || "Otro", ajustarCategoria(i).categoria])) : null;
  const o = hoy ? {...V.opciones, bandas: V.opciones.bandas.filter(b => hoy.has(b.id)), categorias: V.opciones.categorias.filter(c => catsHoy.has(c.nombre) || V.filtro.categoria === c.nombre).map(c => ({...c, n: null}))} : V.opciones, f = V.filtro;
  const visibles = hoy ? bandasDePestana(armarBandas(datos())).reduce((s, b) => s + b.items.length, 0) : V.encontrados;
  const chip = (attr, v, txt, on) => `<button data-${attr}="${esc(v ?? "")}" aria-pressed="${on}">${txt}</button>`;
  $b("panel-filtros").innerHTML = `
    <h4>Filtros</h4>
    ${V.puede.festival ? `
      <p class="et">Vista</p>
      <div class="seg" role="group" aria-label="Vista">${chip("modo", "normal", "Normal", V.modo === "normal")}${chip("modo", "festival", "Festival", V.modo === "festival")}</div>
      <p class="nota">Normal: cada banda con su backline como viene en el rider. Festival: varias bandas, un reel por categoría, conteo por día y totales de fondo.</p>` : ""}
    ${o.bandas.length > 1 ? `<p class="et">Banda</p><div class="chips">${chip("banda", "", "Todas", !f.banda)}${o.bandas.map(b => chip("banda", b.id, `${esc(b.nombre)} · ${b.n}`, f.banda === b.id)).join("")}</div>` : ""}
    ${o.categorias.length ? `<p class="et">Categoría</p><div class="chips">${chip("categoria", "", "Todas", !f.categoria)}${o.categorias.map(c => chip("categoria", c.nombre, c.n == null ? esc(c.nombre) : `${esc(c.nombre)} · ${c.n}`, f.categoria === c.nombre)).join("")}</div>` : `<p class="nota">Sube un documento para filtrar por banda y categoría.</p>`}
    <div class="botones"><button class="btn" data-cerrar>Ver ${visibles} ${visibles === 1 ? "ítem" : "ítems"}</button>${V.hayFiltro ? '<button class="btn sec" data-limpiar>Quitar filtros</button>' : ""}</div>`;
}
function pintarAjustes(){
  const panel = $b("panel-filtros");
  panel.setAttribute("aria-label", "Ajustes");
  const nube = document.querySelector(".nube");
  panel.innerHTML = `
    <h4>Ajustes</h4>
    <p class="et">Tema</p>
    ${window.Tema ? Tema.html() : ""}
    ${htmlCambios()}
    <p class="et">Respaldo</p>
    <p class="nota">${window.Equipo?.hayNube?.() ? "Los chulos, las notas y las fotos ya quedan en la nube del equipo. El respaldo es una copia tuya, aparte" : "Los chulos y las fotos quedan en este celular. Guarda un respaldo y mándalo por WhatsApp o guárdalo en Drive"}; con «Cargar respaldo» se recupera todo.</p>
    <div class="botones"><button class="btn sec" data-respaldo="guardar">💾 Guardar respaldo</button><button class="btn sec" data-respaldo="cargar">📂 Cargar respaldo</button></div>
    ${leer(P + "ultimo-respaldo", "") ? `<p class="nota">Último respaldo: ${esc(cuandoSeSubio(leer(P + "ultimo-respaldo", "")) || "")}.</p>` : `<p class="nota"><b>Todavía no has guardado ningún respaldo.</b></p>`}
    ${leer(P + "papelera", []).length ? `<div class="botones"><button class="btn sec" data-respaldo="papelera">♻️ Recuperar ${leer(P + "papelera", []).length} ${leer(P + "papelera", []).length === 1 ? "foto quitada" : "fotos quitadas"}</button></div>` : ""}
    ${Almacen.claves().filter(k => k.startsWith(P + "notas:")).flatMap(k => leer(k, [])).some(n => n.quitada) ? `<div class="botones"><button class="btn sec" data-respaldo="notas">♻️ Recuperar notas quitadas</button></div>` : ""}
    <div class="botones"><button class="btn sec" data-respaldo="instantanea">🕘 Volver a una copia interna</button></div>
    ${window.versionSinInternet && !window.ESTADO_LOCAL ? `<p class="et">Sin señal</p>
    <p class="nota">Baja un archivo con todo (bandas, chulos y fotos) para abrir la app sin internet.</p>
    <div class="botones"><button class="btn sec" data-respaldo="sin-internet">⬇ Versión sin internet</button></div>` : ""}
    ${nube ? `<p class="nota">Nube: <b>${esc(nube.textContent)}</b>. ${esc(nube.title || "")}</p>` : ""}
    <div class="botones"><button class="btn" data-cerrar>Listo</button></div>`;
}
// Lo que se le cambió a mano a la lista: qué decía, qué dice y, a quien puede, deshacerlo.
function htmlCambios(){
  const l = cambiosHechos(); if (!l.length) return "";
  const banda = Object.fromEntries(datosCompletos().artistas.map(a => [a.id, a.nombre]));
  return `<p class="et">Cambios a la lista · ${l.length}</p>${l.map(({x, antes, quitada}) => `
    <div class="falta-fila"><span>${esc(banda[x.artistaId] || "")}: ${quitada ? `<s>${esc(textoPieza(x))}</s> quitada` : `<b>${esc(textoPieza(x))}</b> (antes ${esc(textoPieza(antes))})`}</span>
      ${puedeEditarPieza(x) ? `<button data-deshacer="${esc(x.id)}">Deshacer</button>` : ""}</div>`).join("")}`;
}
$b("filtros").addEventListener("click", e => {
  const t = e.target.closest("button");
  if (!t) { if (e.target === e.currentTarget) e.currentTarget.hidden = true; return; }
  if (t.dataset.deshacer) { if (deshacerCambio(t.dataset.deshacer)) { aviso("Quedó como dice la lista"); pintarAjustes(); } return; }
  if (t.dataset.tema) { Tema.poner(t.dataset.tema); return pintarAjustes(); }
  if (t.dataset.respaldo === "sin-internet") { e.currentTarget.hidden = true; return window.versionSinInternet?.(); }
  if (t.dataset.respaldo === "guardar") return guardarRespaldo();
  if (t.dataset.respaldo === "cargar") return $b("respaldo-archivo").click();
  if (t.dataset.respaldo === "papelera") {
    enviarVarios(leer(P + "papelera", []).map(({foto, banda}) => ({tipo: "foto", banda, foto})));
    escribir(P + "papelera", []); huboCambio();
    e.currentTarget.hidden = true; return aviso("Fotos recuperadas");
  }
  if (t.dataset.respaldo === "instantanea") return elegirInstantanea();
  if (t.dataset.respaldo === "notas") {
    for (const k of Almacen.claves().filter(k => k.startsWith(P + "notas:"))) escribir(k, leer(k, []).map(({quitada, ...n}) => n));
    e.currentTarget.hidden = true; huboCambio(); aviso("Notas recuperadas"); return repintarQuieto();
  }
  destinoPendiente = "subir";
  if (t.dataset.modo !== undefined) return enviar({tipo: "modo", modo: t.dataset.modo});
  if (t.dataset.banda !== undefined) return enviar({tipo: "banda", banda: t.dataset.banda || null});
  if (t.dataset.categoria !== undefined) return enviar({tipo: "categoria", categoria: t.dataset.categoria || null});
  if (t.hasAttribute("data-limpiar")) { $b("buscar").value = ""; return enviar({tipo: "limpiar"}); }
  if (t.hasAttribute("data-cerrar")) { e.currentTarget.hidden = true; reels[1]?.scrollIntoView({behavior: "smooth"}); }
});

/* ═══ src/09-fotos-de-bandas.js ═══ */
/* ── Fotos de las bandas: la imagen queda en este dispositivo (IndexedDB) y el núcleo guarda de qué banda es. ── */
const idb = Almacen.archivos(ENTORNO.bases.fotos);
// Los riders que el cronograma guardó en este dispositivo.
const riders = Almacen.archivos(ENTORNO.bases.riders, "archivos");
const urlsFotos = new Map();
const esVideo = new Set();
/* Pone las fotos que falten, primero las de la pantalla que se está viendo. Las que ya están puestas no se tocan. */
const pidiendo = new WeakSet();
async function cargarFotos(raiz = feed){
  const faltan = [...raiz.querySelectorAll("img[data-foto]:not([src])")].filter(x => !pidiendo.has(x));
  faltan.forEach(x => pidiendo.add(x));
  const poner = x => ponerFoto(x).catch(() => {}).finally(() => pidiendo.delete(x));
  await Promise.all(faltan.filter(x => actual?.contains(x)).map(poner));
  const fila = faltan.filter(x => pidiendo.has(x));   // las demás, de a tres: una que se demore no frena a las otras
  await Promise.all([1, 2, 3].map(async () => { for (let x; (x = fila.shift());) await poner(x); }));
}
async function ponerFoto(img){
  const id = img.dataset.foto;
  if (id.startsWith("url:")) { img.loading = "lazy"; img.src = id.slice(4); return; }
  if (!urlsFotos.has(id)) {
    const blob = await idb("readonly", st => st.get(id)).catch(() => null);
    if (blob && !urlsFotos.has(id)) { urlsFotos.set(id, URL.createObjectURL(blob)); if (/^video\//.test(blob.type)) esVideo.add(id); }
  }
  const video = esVideo.has(id) || /^f-vid-/.test(id), url = urlsFotos.get(id);
  const deNube = !url && video && window.Equipo?.enlace?.(id);
  if (!url && !deNube) { img.alt = window.Equipo?.enlace?.(id) ? "Esperando señal…" : video ? "Video no está en este dispositivo" : "Foto no está en este dispositivo"; return; }
  if (!video) { img.src = url; return; }
  const caja = document.createElement("span"), v = Object.assign(document.createElement("video"), {muted: true, playsInline: true, preload: deNube ? "none" : "metadata", src: url || deNube});
  v.addEventListener("loadedmetadata", () => { try { v.currentTime = Math.min(0.1, v.duration || 0); } catch {} if (isFinite(v.duration)) caja.dataset.dur = Math.floor(v.duration / 60) + ":" + String(Math.round(v.duration % 60)).padStart(2, "0"); }, {once: true});
  caja.className = "mini-video " + (deNube ? "de-nube " : "") + img.className; caja.dataset.foto = id; if (img.dataset.banda) caja.dataset.banda = img.dataset.banda;
  caja.setAttribute("aria-label", "Video"); caja.appendChild(v);
  img.replaceWith(caja);
}
// Una foto del celular pesa varios MB: se achica a 1600 px antes de guardarla.
async function achicar(archivo){
  try {
    const bmp = await createImageBitmap(archivo), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement("canvas"), {width: Math.round(bmp.width * k), height: Math.round(bmp.height * k)});
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(b => ok(b || archivo), "image/jpeg", .82));
  } catch { return archivo; }
}
const MAX_VIDEO = 200 * 1048576;
let fotoDe = null;
for (const id of ["foto-camara", "foto-galeria", "foto-video"]) $b(id).addEventListener("change", e => {
  const archivos = [...e.target.files], banda = fotoDe;
  e.target.value = ""; fotoDe = null;
  guardarMedia(archivos, banda);
});
async function guardarMedia(archivos, banda){
  if (!banda || !archivos.length) return;
  let n = 0, nv = 0, grandes = 0;
  for (const a of archivos) {
    const video = /^video\//.test(a.type);
    // Un video va tal cual (no se achica); uno muy pesado no subiría con mala señal.
    if (video && a.size > MAX_VIDEO) { grandes++; continue; }
    const foto = (video ? "f-vid-" : "f-") + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
    const blob = video ? a : await achicar(a);   // antes de abrir la transacción: IndexedDB no espera promesas adentro
    try { await idb("readwrite", st => st.put(blob, foto)); } catch { continue; }
    n++; if (video) nv++;
    enviar({tipo: "foto", banda, foto});
    huboCambio();
  }
  const nf = n - nv, partes = [nf && (nf === 1 ? "1 foto" : `${nf} fotos`), nv && (nv === 1 ? "1 video" : `${nv} videos`)].filter(Boolean);
  // Si entraron 2 de 3 se dice: antes salía «Guardado: 2 fotos» y la que faltaba no se notaba.
  const noEntraron = archivos.length - n - grandes, pesado = grandes && `Video muy pesado (más de ${MAX_VIDEO / 1048576} MB): grábalo más corto`;
  const falto = noEntraron && (n ? `⚠ ${noEntraron} de ${archivos.length} no ${noEntraron === 1 ? "entró" : "entraron"} (¿falta espacio?)` : "No se pudo guardar en este dispositivo");
  aviso([n && `Guardado: ${partes.join(" y ")}`, falto, pesado].filter(Boolean).join(" · "), falto || pesado ? 5000 : 1800);
  refrescarDetalle();
}
function abrirCaptura(acc){
  const input = () => document.getElementById(({"tomar-foto": "foto-camara", "tomar-video": "foto-video"})[acc] || "foto-galeria").click();
  if (acc === "subir-foto" || !navigator.mediaDevices?.getUserMedia || (acc === "tomar-video" && !window.MediaRecorder)) return input();
  const banda = fotoDe;
  camaraPropia(acc === "tomar-video", banda).catch(() => { fotoDe = banda; input(); });
}
async function camaraPropia(deVideo, banda){
  const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: "environment"}, width: {ideal: 1920}, height: {ideal: 1080}}, audio: deVideo});
  fotoDe = null;
  const capa = document.createElement("div");
  capa.className = "camara-propia";
  capa.style.cssText = "position:fixed;inset:0;z-index:9999;background:#000;display:flex;flex-direction:column";
  capa.innerHTML = `<video playsinline muted autoplay style="flex:1;min-height:0;width:100%;object-fit:cover;background:#000"></video>
    <div style="display:flex;align-items:center;justify-content:space-around;padding:18px 12px calc(18px + env(safe-area-inset-bottom));background:#000">
      <button type="button" data-c="cerrar" style="font-weight:600;font-size:16px;font-family:inherit;color:#fff;background:none;border:0;padding:12px;min-width:84px">Cerrar</button>
      <button type="button" data-c="disparo" aria-label="${deVideo ? "Grabar" : "Tomar foto"}" style="width:74px;height:74px;border-radius:50%;border:5px solid #fff;background:${deVideo ? "#e10600" : "#fff"};padding:0"></button>
      <span data-c="tiempo" style="color:#fff;font-weight:600;font-size:16px;font-family:inherit;min-width:84px;text-align:center">${deVideo ? "0:00" : ""}</span>
    </div>`;
  document.body.appendChild(capa);
  const v = capa.querySelector("video"), disparo = capa.querySelector('[data-c="disparo"]'), tiempo = capa.querySelector('[data-c="tiempo"]');
  v.srcObject = stream;
  let rec = null, partes = [], reloj = null, t0 = 0;
  const cerrar = () => {
    if (rec?.state === "recording") return rec.stop();   // al terminar de guardar vuelve aquí
    if (!capa.isConnected) return;
    clearInterval(reloj); stream.getTracks().forEach(t => t.stop()); capa.remove(); removeEventListener("popstate", cerrar);
    if (history.state?.camara) history.back();
  };
  try { history.pushState({camara: 1}, ""); } catch {}
  addEventListener("popstate", cerrar);
  capa.querySelector('[data-c="cerrar"]').onclick = cerrar;
  disparo.onclick = async () => {
    if (!deVideo) {
      const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
      if (!c.width) return;
      disparo.disabled = true;
      c.getContext("2d").drawImage(v, 0, 0);
      const b = await new Promise(ok => c.toBlob(ok, "image/jpeg", .9));
      cerrar();
      b ? guardarMedia([new File([b], "foto.jpg", {type: "image/jpeg"})], banda) : aviso("La foto no salió: tómala otra vez");
      return;
    }
    if (rec && rec.state === "recording") { if (Date.now() - t0 > 700) { disparo.disabled = true; rec.stop(); } return; }   // un doble toque no la arranca y la corta, ni la para y arranca otra
    const tipo = ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(t => MediaRecorder.isTypeSupported?.(t)) || "";
    rec = new MediaRecorder(stream, {...(tipo ? {mimeType: tipo} : {}), videoBitsPerSecond: 4e6});   // un minuto cabe en los 30 MB que recibe la nube
    rec.ondataavailable = e => { if (e.data?.size) partes.push(e.data); };
    rec.onstop = () => {
      const mime = (rec.mimeType || tipo || "video/webm").split(";")[0];
      const b = new Blob(partes, {type: mime}); cerrar();
      if (b.size) guardarMedia([new File([b], "video." + (mime.includes("mp4") ? "mp4" : "webm"), {type: mime})], banda);
    };
    rec.start(1000); t0 = Date.now();
    disparo.style.borderRadius = "14px"; disparo.style.transform = "scale(.8)";
    reloj = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); tiempo.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }, 500);
  };
}

/* ═══ src/10-respaldo-y-evento-de-hoy.js ═══ */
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

/* ═══ src/11-editar.js ═══ */
/* ── Editar un ítem: el de la lista, solo el administrador; el agregado a mano, cualquiera (puedeEditarPieza). ── */
const editor = $b("editor"), form = editor.querySelector("form");
let editando = null;
const detalle = document.getElementById("detalle");
function abrirDetalle(id){
  const d = datos(), x = d.items.find(i => i.id === id); if (!x) return;
  const art = Object.fromEntries(d.artistas.map(a => [a.id, a.nombre]));
  const renglones = (d.pedidos || []).filter(p => p.artistaId === x.artistaId).flatMap(p => p.renglones || []).filter(r => r.itemId === x.id);
  const deSeccion = d.items.filter(i => i.id !== x.id && i.artistaId === x.artistaId && (i.grupo || "") === (x.grupo || ""));
  const enOtras = d.items.filter(i => i.artistaId !== x.artistaId && !i.sinBanda && i.categoria === x.categoria);
  const pieza = (i, banda) => `<button class="pieza" data-item="${esc(i.id)}"><b>${i.cantidad}</b>${esc(corto(i.referencia))}${banda ? `<small>${esc(art[i.artistaId] || "")}</small>` : ""}</button>`;
  const antes = origen().piezas[id]?.antes;
  const modelo = corto(x.referencia) !== x.referencia ? (x.referencia.match(/\(([^)]*)\)/g) || []).map(t => t.slice(1, -1)).join(" · ") : "";
  detalle.querySelector(".panel").innerHTML = `
    <div class="agarre" aria-hidden="true"></div>
    <p class="donde">${esc(x.sinBanda ? "Listado general" : art[x.artistaId] || "")}${x.grupo ? ` · ${esc(x.grupo)}` : ""}</p>
    <h4 class="titulo-pieza"><span class="cant">${x.cantidad} ×</span> ${esc(corto(x.referencia))}</h4>
    ${modelo ? `<p class="modelo">${esc(modelo)}</p>` : ""}
    <p class="chips-pieza"><span class="chip">${esc(x.categoria)}</span>${x.propietario?.tipo === "tercero" ? `<span class="chip ter">Lo trae ${esc(x.propietario.nombre || "la banda")}</span>` : ""}${x.porConfirmar ? `<span class="chip warn">Por confirmar</span>` : ""}</p>
    ${x.nota ? `<p class="nota">${esc(x.nota)}</p>` : ""}
    ${antes ? `<p class="nota">✏️ Cambiado a mano. La lista decía: <b>${esc(textoPieza(antes))}</b></p>` : ""}
    ${htmlFotosPieza(x)}
    ${renglones.length ? `<p class="et">Así lo pidió el rider</p><blockquote>${renglones.map(r => esc(r.texto)).join("<br>")}</blockquote>` : ""}
    ${deSeccion.length ? `<p class="et">En la misma sección</p><div class="piezas">${deSeccion.map(i => pieza(i, false)).join("")}</div>` : ""}
    ${enOtras.length ? `<p class="et">${esc(x.categoria)} en otras bandas</p><div class="piezas">${enOtras.slice(0, 12).map(i => pieza(i, true)).join("")}</div>` : ""}
    <div class="botones">${puedeEditarPieza(x) ? `<button class="btn" data-acc="editar-item" data-id="${esc(x.id)}">Editar</button>${antes ? `<button class="btn sec" data-acc="deshacer-item" data-id="${esc(x.id)}">Deshacer el cambio</button>` : ""}` : ""}<button class="btn sec" data-acc="cerrar-detalle">Cerrar</button></div>`;
  const vuelve = detalleId === id && !detalle.hidden, arriba = detalle.querySelector(".panel").scrollTop;
  detalleId = id;
  detalle.hidden = false;
  detalle.querySelector(".panel").scrollTop = vuelve ? arriba : 0;
  cargarFotos(detalle);
}
let detalleId = null;
const textoPieza = x => `${x.cantidad} × ${x.referencia}`;
/* El 📷 del listado: elegir si la foto es de la bodega o del evento, y tomarla o subirla. */
const momentos = Object.assign(document.createElement("div"), {className: "hoja", id: "momentos", hidden: true});
momentos.innerHTML = `<div class="panel" role="dialog" aria-label="Foto de la pieza"></div>`;
document.body.append(momentos);
function abrirMomentos(id){
  const x = datos().items.find(i => i.id === id); if (!x) return;
  momentos.querySelector(".panel").innerHTML = `
    <div class="agarre" aria-hidden="true"></div>
    <h4 class="titulo-pieza"><span class="cant">${x.cantidad} ×</span> ${esc(corto(x.referencia))}</h4>
    ${MOMENTOS.map(([m, t]) => { const k = clavePieza(x, m), n = fotosPieza(x, m).length; return `
    <p class="et">${t}${n ? ` · ${n} ${n === 1 ? "foto" : "fotos"}` : ""}</p>
    <div class="botones"><button class="btn" data-acc="tomar-foto" data-banda="${esc(k)}">📷 Tomar foto</button><button class="btn" data-acc="tomar-video" data-banda="${esc(k)}">🎥 Grabar video</button><button class="btn sec" data-acc="subir-foto" data-banda="${esc(k)}">🖼 Subir</button></div>`; }).join("")}
    <div class="botones"><button class="btn sec" data-acc="cerrar">Cancelar</button></div>`;
  momentos.hidden = false;
}
momentos.addEventListener("click", e => {
  const acc = e.target.closest("[data-acc]")?.dataset.acc;
  if (acc === "tomar-foto" || acc === "tomar-video" || acc === "subir-foto") { fotoDe = e.target.closest("[data-banda]").dataset.banda; momentos.hidden = true; return abrirCaptura(acc); }
  if (e.target === momentos || acc === "cerrar") momentos.hidden = true;
});
// Después de tomar o borrar una foto, la hoja abierta se vuelve a dibujar con lo nuevo.
const refrescarDetalle = () => setTimeout(() => { if (!detalle.hidden && detalleId) abrirDetalle(detalleId); }, 150);
detalle.addEventListener("click", e => {
  const otra = e.target.closest("[data-item]"); if (otra) return abrirDetalle(otra.dataset.item);
  const acc = e.target.closest("[data-acc]")?.dataset.acc;
  if (acc === "tomar-foto" || acc === "tomar-video" || acc === "subir-foto") { fotoDe = e.target.closest("[data-banda]").dataset.banda; return abrirCaptura(acc); }
  const foto = e.target.closest("img[data-foto]"); if (foto) return verFoto(foto);
  if (acc === "editar-item") { detalle.hidden = true; return abrirEditor(e.target.closest("[data-id]").dataset.id); }
  if (acc === "deshacer-item") { detalle.hidden = true; if (deshacerCambio(e.target.closest("[data-id]").dataset.id)) aviso("Quedó como dice la lista"); return; }
  if (e.target === detalle || acc === "cerrar-detalle") detalle.hidden = true;
});
// Se cierra también deslizándola hacia abajo.
{
  const panel = detalle.querySelector(".panel"); let y0 = null;
  panel.addEventListener("touchstart", e => { y0 = panel.scrollTop <= 0 ? e.touches[0].clientY : null; }, {passive: true});
  panel.addEventListener("touchmove", e => { if (y0 === null) return; panel.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - y0)}px)`; }, {passive: true});
  panel.addEventListener("touchend", e => {
    if (y0 === null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null;
    panel.style.transform = ""; if (dy > 90) detalle.hidden = true;
  });
}
function abrirEditor(id){
  const it = datos().items.find(x => x.id === id); if (!it) return;
  editando = it;
  const cats = [...new Set([...ORDEN, "Otro", it.categoria])];
  form.categoria.innerHTML = cats.map(c => `<option${c === it.categoria ? " selected" : ""}>${esc(c)}</option>`).join("");
  form.cantidad.value = it.cantidad; form.referencia.value = it.referencia;
  const q = form.querySelector('[data-acc="quitar"]'); q.textContent = "Quitar ítem"; delete q.dataset.seguro;
  editor.hidden = false;
  form.referencia.focus();
}
form.addEventListener("submit", e => {
  e.preventDefault();
  const cantidad = Math.round(+form.cantidad.value);
  if (!(cantidad >= 1 && cantidad <= 9999) || !form.referencia.value.trim()) return aviso("Pon una cantidad y el nombre del equipo");
  if (!cambiarPieza(editando.id, {cantidad, referencia: form.referencia.value.trim(), categoria: form.categoria.value})) return;   // no quedó: la hoja sigue abierta
  editor.hidden = true; aviso("Guardado");
});
editor.addEventListener("click", e => {
  const acc = e.target.closest("[data-acc]")?.dataset.acc;
  if (e.target === editor || acc === "cancelar") return editor.hidden = true;
  if (acc === "quitar") {
    const q = e.target.closest("[data-acc]");
    if (!q.dataset.seguro) { q.dataset.seguro = "1"; q.textContent = "¿Seguro? Toca otra vez"; return; }
    if (!cambiarPieza(editando.id, null)) return;
    editor.hidden = true; aviso("Ítem quitado · se puede devolver en Ajustes");
  }
});

/* ═══ src/12-planilla.js ═══ */
/* ── Planilla .xlsx (solo el admin): la banda como va, con lo que se haya editado ── */
function abrirPlanilla(id){
  const b = armarBandas(datos()).find(x => x.id === id); if (!b) return;
  const mayuscula = t => t.charAt(0).toLocaleUpperCase("es") + t.slice(1);
  const filas = [];
  for (const s of b.secciones) {
    if (s.grupo) filas.push({tipo: "seccion", cantidad: null, texto: s.grupo.replace(/[\s:·|–—-]+$/, "").toUpperCase()});
    for (const x of s.items) filas.push({tipo: "item", cantidad: x.cantidad, texto: mayuscula(x.referencia) + (x.propietario?.tipo === "tercero" ? " (lo trae la banda)" : "")});
  }
  const fecha = (b.items.find(x => /^d-\d{4}-\d{2}-\d{2}$/.test(x.diaId))?.diaId || "").slice(2);
  escribir("planilla:desde-reels", {banda: b.artistaId ? b.nombre : "", rider: V.doc?.nombre || "", fecha, filas});
  const url = ENTORNO.rutas.planilla + "?desde=reels";
  window.open(url, "_blank") || (location.href = url);
}

/* ═══ src/13-leer-con-el-lector.js ═══ */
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


/* ═══ src/14-logo-y-presentacion.js ═══ */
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

/* ═══ src/15-arranque.js ═══ */
/* ── Arranque ── */
if (location.hash === "#intro") ((...a) => { try { history.replaceState(...a); } catch {} })(null, "", location.pathname);
// Los filtros no se guardan: se arranca sin ellos, y así llega la primera vista.
enviar({tipo: "limpiar"});
(function arrancar(){
  if (!V) return setTimeout(arrancar, 20);
  arrancado = true;
  fotosSitio.de = null; cargarFotosSitio();
  // Al abrir: recuperar piezas que se hayan caído y sumar las bandas del show.
  setTimeout(() => recuperarPiezas().catch(() => {}).then(() => asegurarShow()).catch(() => {}), 1200);
  pintarPendiente();
  pintarBarra();
  if (!new URLSearchParams(window.LISTA_FIJA || location.search || "").get("lista")) setTimeout(() => avisarEventoNuevo().catch(() => {}), 1200);
  riderDelCronograma();
  showDeCopia(); if (V.doc) cargarShow(V.doc.nombre).catch(() => {});
  pintar(location.hash.slice(1));
  irAlEnlace();
  if (!location.hash) irALaBandaDeAhora(true).catch(() => {});
  if (!location.hash) setTimeout(directoALosReels, 1700);
  if (!location.hash) eventoDeHoy().then(ok => ok && setTimeout(directoALosReels, 300)).catch(() => {});
})();

document.head.insertAdjacentHTML("beforeend", `<style>.opciones-banda{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 0}.btn-ir{border:1.5px solid var(--accent);background:var(--surface2);color:var(--ink);border-radius:999px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer}.seccion-portada>.btn-ir{margin-top:14px;align-self:flex-start}.horario li>*{grid-column:1/-1}.horario summary::-webkit-details-marker{display:none}.horario details[open] summary{color:var(--accent)}.inp-lista{list-style:none;margin:12px 0 0;padding:0;columns:2;column-gap:18px}.inp-lista li{position:relative;display:flex;gap:10px;align-items:baseline;padding:7px 6px;border-bottom:1px solid rgba(var(--velo),.14);break-inside:avoid;cursor:pointer;transition:opacity .2s}.inp-lista:has(li.cerco) li:not(.cerco){opacity:.38}.inp-lista li.cerco{background:rgba(var(--accent-rgb),.12)}.plot-secs{margin:12px -4px 0;border-radius:10px}.aro-sec{position:absolute;aspect-ratio:1;border:4px solid #e10600;border-radius:50%;box-shadow:0 0 0 2px #fff,inset 0 0 0 2px #fff;transform:translate(-50%,-50%);pointer-events:none;opacity:0}.aro-sec.on{animation:aro-in .5s cubic-bezier(.2,1.4,.4,1) forwards,aro-late 1.6s .5s ease-in-out infinite}@keyframes aro-in{from{transform:translate(-50%,-50%) scale(1.7);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}@keyframes aro-late{0%,100%{transform:translate(-50%,-50%) scale(1);opacity:1}50%{transform:translate(-50%,-50%) scale(1.08);opacity:.85}}.inp-secs{margin:12px -4px 0;border-radius:10px}.inp-ch{min-width:2ch;text-align:right;font-weight:800;color:var(--accent);font-variant-numeric:tabular-nums}.inp-n{font-weight:600;color:var(--ink)}@media (max-width:359px){.inp-lista{columns:1}}#horarios .hor-slide{padding-left:14px;padding-right:14px}.hor-todo{margin-top:8px}.hor-dia{margin:22px 0 0;padding:8px 12px;background:var(--accent);color:var(--accent-ink);font-size:1.05em;font-weight:800;text-transform:uppercase;letter-spacing:.02em}.hor-lista{list-style:none;margin:0;padding:0}.hor-fila{display:flex;flex-direction:column;gap:2px;padding:14px 12px;border-bottom:1px solid rgba(var(--velo),.14);cursor:pointer}.hor-fila:active{background:rgba(var(--accent-rgb),.18)}.hor-fila.es-show{background:rgba(var(--accent-rgb),.1);border-left:4px solid var(--accent)}.hor-hora{font-size:1.45em;font-weight:800;color:var(--accent);line-height:1.1}.hor-banda{font-size:1.15em;font-weight:700;color:var(--ink)}.hor-det{font-size:.88em;color:var(--ink2)}</style>`);

(() => {
  document.head.insertAdjacentHTML("beforeend", `<style>
    #zoom-plot{position:fixed;inset:0;z-index:9999;background:#000;touch-action:none;overflow:hidden;user-select:none;-webkit-user-select:none}
    #zoom-plot .zp-lienzo{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
    #zoom-plot .zp-lienzo img{display:block;width:100%;height:auto;background:#fff;pointer-events:none;-webkit-user-drag:none}
    #zoom-plot .zp-cerrar{position:absolute;top:calc(10px + env(safe-area-inset-top,0px));right:12px;z-index:2;width:48px;height:48px;border-radius:50%;border:2px solid var(--accent);background:#111;color:#fff;font:800 22px/1 system-ui,sans-serif;cursor:pointer}
    #zoom-plot .zp-ayuda{position:absolute;left:0;right:0;bottom:calc(14px + env(safe-area-inset-bottom,0px));text-align:center;color:rgba(255,255,255,.75);font-size:13px;pointer-events:none}
    #zoom-plot .zp-borrar{position:absolute;z-index:2;left:50%;transform:translateX(-50%);bottom:calc(44px + env(safe-area-inset-bottom,0px));padding:10px 16px;border-radius:999px;background:rgba(0,0,0,.75);border:1px solid #ffa83a;color:#ffa83a;font:600 14px/1 system-ui,sans-serif;cursor:pointer}
    img.stageplot,img.plot{cursor:zoom-in}
  </style>`);
  const caja = document.createElement("div");
  caja.id = "zoom-plot"; caja.hidden = true;
  caja.innerHTML = `<button class="zp-cerrar" aria-label="Cerrar">✕</button><div class="zp-lienzo"></div><button class="zp-borrar" hidden>Borrar esta foto</button><p class="zp-ayuda">Amplía con dos dedos · doble toque para acercar</p>`;
  document.body.appendChild(caja);
  const lienzo = caja.querySelector(".zp-lienzo"), ayuda = caja.querySelector(".zp-ayuda"), borrar = caja.querySelector(".zp-borrar");
  let s = 1, tx = 0, ty = 0;
  const pintar = () => { lienzo.style.transform = `translate(${tx}px,${ty}px) scale(${s})`; };
  const limitar = v => Math.min(6, Math.max(1, v));
  function encajar(){
    const W = caja.clientWidth, H = caja.clientHeight;
    lienzo.style.width = W + "px";
    const h = lienzo.offsetHeight;
    s = 1; tx = 0; ty = h < H ? (H - h) / 2 : 0; pintar();
  }
  function abrir(origen){
    // Se copia con los círculos rojos encima, si los tiene.
    const copia = (origen.closest(".plot-aros") || origen).cloneNode(true);
    copia.removeAttribute("style"); copia.style.position = "relative";
    lienzo.replaceChildren(copia);
    caja.hidden = false; ayuda.hidden = false;
    const img = copia.tagName === "IMG" ? copia : copia.querySelector("img");
    if (img && !img.complete) img.addEventListener("load", encajar, {once: true});
    encajar();
    // Las fotos propias (no las del sitio) se pueden borrar desde aquí, con dos toques.
    const f = origen.dataset?.foto;
    borrar.hidden = !f || f.startsWith("url:"); borrar.textContent = "Borrar esta foto"; delete borrar.dataset.seguro;
    borrar.dataset.foto = f || ""; borrar.dataset.banda = origen.dataset?.banda || "";
    try { history.pushState({zoomFoto: 1}, ""); } catch {}
  }
  function cerrar(desdeAtras){
    if (caja.hidden) return;
    if (!desdeAtras && history.state?.zoomFoto) { try { history.back(); return; } catch {} }
    caja.hidden = true; lienzo.replaceChildren(); puntos.clear();
  }
  addEventListener("popstate", () => { if (!caja.hidden) cerrar(true); });
  // Toda foto se abre aquí (stage plots, fotos de bandas, secciones, piezas y notas): el zoom es de la foto, no de la página.
  document.addEventListener("click", e => {
    const img = e.target.closest?.("img.stageplot, img.plot, img[data-foto], img[data-foto-nota], img.n-foto");
    if (!img || caja.contains(img) || !img.currentSrc && !img.src || img.closest(".presenta")) return;
    if (img.matches("[data-foto]") && img.closest(".fila-fotos")) return; // estas se ven en reels
    e.preventDefault(); e.stopPropagation(); abrir(img);
  }, true);
  caja.querySelector(".zp-cerrar").addEventListener("click", e => { e.stopPropagation(); cerrar(); });
  borrar.addEventListener("click", e => {
    e.stopPropagation();
    if (!borrar.dataset.seguro) { borrar.dataset.seguro = "1"; borrar.textContent = "¿Seguro? Toca otra vez para borrar"; return; }
    const {foto, banda} = borrar.dataset; if (!foto || !banda) return;
    const papelera = leer(P + "papelera", []); papelera.push({foto, banda, cuando: new Date().toISOString()}); escribir(P + "papelera", papelera);
    enviar({tipo: "quitar-foto", banda, foto}); huboCambio(); aviso("Foto quitada · se puede recuperar en Ajustes");
    try { refrescarDetalle(); } catch {}
    cerrar();
  });
  document.addEventListener("keydown", e => { if (!caja.hidden && e.key === "Escape") cerrar(); });
  addEventListener("resize", () => { if (!caja.hidden) encajar(); });

  // Dedos: uno mueve, dos amplían alrededor del punto medio.
  const puntos = new Map();
  let ini = null, ultimoToque = 0;
  const foto = () => {
    const p = [...puntos.values()];
    const m = p.length > 1 ? {x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2} : {x: p[0].x, y: p[0].y};
    const d = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
    ini = {m, d, s, tx, ty, n: p.length};
  };
  caja.addEventListener("pointerdown", e => {
    if (e.target.closest(".zp-cerrar, .zp-borrar")) return;
    caja.setPointerCapture?.(e.pointerId);
    puntos.set(e.pointerId, {x: e.clientX, y: e.clientY}); foto(); ayuda.hidden = true;
    if (puntos.size === 1) {
      const ahora = Date.now();
      if (ahora - ultimoToque < 300) {
        const s2 = s > 1.2 ? 1 : 2.5;
        if (s2 === 1) encajar();
        else { tx = e.clientX - (e.clientX - tx) * (s2 / s); ty = e.clientY - (e.clientY - ty) * (s2 / s); s = s2; pintar(); }
        ultimoToque = 0; foto(); return;
      }
      ultimoToque = ahora;
    }
  });
  caja.addEventListener("pointermove", e => {
    if (!puntos.has(e.pointerId)) return;
    puntos.set(e.pointerId, {x: e.clientX, y: e.clientY});
    const p = [...puntos.values()];
    if (p.length > 1 && ini.n > 1) {
      const m = {x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2};
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const s2 = limitar(ini.s * d / (ini.d || 1));
      tx = m.x - (ini.m.x - ini.tx) * (s2 / ini.s);
      ty = m.y - (ini.m.y - ini.ty) * (s2 / ini.s);
      s = s2;
    } else {
      tx = ini.tx + (p[0].x - ini.m.x); ty = ini.ty + (p[0].y - ini.m.y);
    }
    pintar();
  });
  const soltar = e => { puntos.delete(e.pointerId); if (puntos.size) foto(); else if (s <= 1.01) encajarSiSeSalio(); };
  function encajarSiSeSalio(){
    // A tamaño normal, si quedó corrido, vuelve a su sitio.
    const H = caja.clientHeight, h = lienzo.offsetHeight;
    if (h <= H) encajar();
    else { tx = 0; ty = Math.min(0, Math.max(H - h, ty)); pintar(); }
  }
  caja.addEventListener("pointerup", soltar);
  caja.addEventListener("pointercancel", soltar);
  // En la web de escritorio: la rueda del mouse también amplía.
  caja.addEventListener("wheel", e => {
    e.preventDefault();
    const s2 = limitar(s * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    tx = e.clientX - (e.clientX - tx) * (s2 / s); ty = e.clientY - (e.clientY - ty) * (s2 / s); s = s2;
    if (s <= 1.01) encajar(); else pintar();
  }, {passive: false});
})();

(() => {
  document.head.insertAdjacentHTML("beforeend", `<style>
    #reels{position:fixed;inset:0;z-index:10000;background:#000;color:#fff;font-family:system-ui,-apple-system,sans-serif}
    #reels[hidden]{display:none}
    #reels .rv-pista{position:absolute;inset:0;overflow-y:auto;scroll-snap-type:y mandatory;overscroll-behavior:contain;scrollbar-width:none}
    #reels .rv-pista::-webkit-scrollbar{display:none}
    #reels .rv-s{position:relative;height:100%;scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden}
    #reels .rv-s>img,#reels .rv-s>video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;-webkit-user-drag:none}
    #reels .rv-s::after{content:"";position:absolute;left:0;right:0;bottom:0;height:34%;background:linear-gradient(transparent,rgba(0,0,0,.65));pointer-events:none}
    #reels .rv-pie{position:absolute;z-index:1;left:16px;right:76px;bottom:calc(26px + env(safe-area-inset-bottom,0px));pointer-events:none;text-shadow:0 1px 3px rgba(0,0,0,.6)}
    #reels .rv-pie b{display:block;font-size:15px;font-weight:700}
    #reels .rv-pie small{display:block;margin-top:3px;font-size:12.5px;opacity:.8}
    #reels .rv-play{position:absolute;z-index:1;left:50%;top:50%;width:74px;height:74px;margin:-37px 0 0 -37px;border-radius:50%;background:rgba(0,0,0,.45);pointer-events:none;opacity:0;transition:opacity .15s}
    #reels .rv-play::before{content:"";position:absolute;left:29px;top:22px;border-style:solid;border-width:15px 0 15px 24px;border-color:transparent transparent transparent #fff}
    #reels .rv-s.pausa .rv-play{opacity:1}
    #reels .rv-barra{position:absolute;z-index:1;left:0;right:0;bottom:env(safe-area-inset-bottom,0px);height:3px;background:rgba(255,255,255,.22)}
    #reels .rv-barra i{display:block;height:100%;width:0;background:#fff}
    #reels .rv-top{position:absolute;z-index:3;left:0;right:0;top:0;display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px 16px;background:linear-gradient(rgba(0,0,0,.45),transparent);pointer-events:none}
    #reels .rv-n{font-size:14px;font-weight:700;font-variant-numeric:tabular-nums;text-shadow:0 1px 3px rgba(0,0,0,.6)}
    #reels button{pointer-events:auto;border:0;color:#fff;cursor:pointer;-webkit-tap-highlight-color:transparent}
    #reels .rv-x{width:42px;height:42px;border-radius:50%;background:rgba(0,0,0,.35);font-size:20px;line-height:1}
    #reels .rv-lado{position:absolute;z-index:3;right:10px;bottom:calc(70px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;align-items:center;gap:16px}
    #reels .rv-lado button{display:flex;flex-direction:column;align-items:center;gap:3px;background:none;font-size:11px;font-weight:600;text-shadow:0 1px 3px rgba(0,0,0,.6)}
    #reels .rv-lado svg{width:30px;height:30px;filter:drop-shadow(0 1px 3px rgba(0,0,0,.6))}
    #reels .rv-borrar.seguro{color:#ff6b5e}
    #reels .rv-aviso{position:absolute;z-index:3;left:50%;top:calc(64px + env(safe-area-inset-top,0px));transform:translateX(-50%);padding:8px 14px;border-radius:999px;background:rgba(0,0,0,.7);font-size:13px;white-space:nowrap;transition:opacity .3s}
    #reels .rv-aviso.fuera{opacity:0;pointer-events:none}
  </style>`);
  const SVG = {
    son: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    mudo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6M16 9l6 6"/></svg>',
    borrar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>'
  };
  const caja = document.createElement("div");
  caja.id = "reels"; caja.hidden = true;
  caja.innerHTML = `<div class="rv-pista"></div>
    <div class="rv-top"><span class="rv-n"></span><button class="rv-x" aria-label="Cerrar">✕</button></div>
    <div class="rv-lado"><button class="rv-son" aria-label="Sonido"></button><button class="rv-borrar" aria-label="Borrar">${SVG.borrar}<span>Borrar</span></button></div>
    <div class="rv-aviso fuera"></div>`;
  document.body.appendChild(caja);
  const pista = caja.querySelector(".rv-pista"), n = caja.querySelector(".rv-n"), son = caja.querySelector(".rv-son"),
    borrar = caja.querySelector(".rv-borrar"), avisoR = caja.querySelector(".rv-aviso");
  let items = [], cur = -1, sonido = true, obs = null, tAviso = 0;
  const srcDe = id => id.startsWith("url:") ? id.slice(4) : urlsFotos.get(id);
  const slides = () => [...pista.children];
  const decir = t => { avisoR.textContent = t; avisoR.classList.remove("fuera"); clearTimeout(tAviso); tAviso = setTimeout(() => avisoR.classList.add("fuera"), 2600); };
  const pintarSon = () => { son.innerHTML = (sonido ? SVG.son : SVG.mudo) + `<span>${sonido ? "Sonido" : "Mudo"}</span>`; };
  function reproducir(v){
    v.muted = !sonido;
    const p = v.play();
    if (p) p.catch(() => {
      if (v.muted) return;
      // El celular no deja arrancar con sonido sin un toque: sigue mudo y se avisa.
      sonido = false; pintarSon(); v.muted = true; v.play().catch(() => {}); decir("🔇 Toca el parlante para el sonido");
    });
  }
  function activar(i){
    if (i === cur || !items[i]) return;
    cur = i; n.textContent = `${i + 1} / ${items.length}`;
    slides().forEach((s, j) => { const v = s.querySelector("video"); if (v && j !== i) { v.pause(); s.classList.remove("pausa"); } });
    const it = items[i], v = slides()[i]?.querySelector("video");
    son.hidden = !it.video;
    borrar.hidden = it.id.startsWith("url:"); borrar.classList.remove("seguro"); borrar.querySelector("span").textContent = "Borrar";
    if (v) { if (!v.src) v.src = it.src; v.currentTime = 0; reproducir(v); }
  }
  function abrir(el){
    const fila = el.closest(".fila-fotos"), els = [...fila.querySelectorAll("[data-foto]")].filter(x => x === el || x.offsetParent !== null);
    const pie = (el.closest(".slide")?.querySelector(".sub")?.textContent || el.closest("[aria-label].reel")?.getAttribute("aria-label") || "").replace(/^🎤\s*/, "");
    items = els.map(x => ({id: x.dataset.foto, banda: x.dataset.banda || "", video: x.classList.contains("mini-video") || /^f-vid-/.test(x.dataset.foto), el: x, src: srcDe(x.dataset.foto) || x.querySelector?.("video")?.src || x.currentSrc || x.src})).filter(x => x.src);
    const inicio = Math.max(0, items.findIndex(x => x.el === el));
    if (!items.length) return;
    pista.innerHTML = items.map((x, i) => `<section class="rv-s" data-i="${i}">${x.video ? `<video playsinline loop preload="metadata"></video><span class="rv-play"></span><div class="rv-barra"><i></i></div>` : `<img alt="">`}<div class="rv-pie"><b>${esc(pie || "Fotos")}</b><small>${x.video ? "Video" : "Foto"} ${i + 1} de ${items.length}</small></div></section>`).join("");
    slides().forEach((s, i) => {
      const m = s.querySelector("img,video"), {id, src} = items[i], deLaNube = items[i].video && !urlsFotos.has(id) && !id.startsWith("url:");
      if (!deLaNube) m.src = src;   // el de la nube se pide solo al llegar a él: los demás no gastan datos (ver activar)
      // Un video de la nube se ve mientras baja; si este navegador no puede así, se baja entero y sigue.
      if (deLaNube) m.addEventListener("error", async () => {
        decir("Bajando el video…");
        const b = await window.Equipo?.bajar?.(id); if (!(b instanceof Blob)) return decir("No se pudo bajar el video: revisa la señal");
        urlsFotos.set(id, URL.createObjectURL(b)); if (!m.isConnected) return;
        m.src = urlsFotos.get(id); if (i === cur) reproducir(m);
      }, {once: true});
    });
    for (const s of slides()) {
      const v = s.querySelector("video"); if (!v) continue;
      const barra = s.querySelector(".rv-barra i");
      v.addEventListener("timeupdate", () => { barra.style.width = (v.duration ? v.currentTime / v.duration * 100 : 0) + "%"; });
      v.addEventListener("play", () => s.classList.remove("pausa"));
      v.addEventListener("pause", () => s.classList.add("pausa"));
    }
    cur = -1; caja.hidden = false; pintarSon();
    pista.scrollTop = inicio * pista.clientHeight;
    // Se arranca dentro del mismo toque: así el celular deja el sonido.
    activar(inicio);
    obs?.disconnect();
    obs = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) activar(+e.target.dataset.i); }, {root: pista, threshold: 0.6});
    slides().forEach(s => obs.observe(s));
    try { history.pushState({reels: 1}, ""); } catch {}
  }
  function cerrar(desdeAtras){
    if (caja.hidden) return;
    if (!desdeAtras && history.state?.reels) { try { history.back(); return; } catch {} }
    obs?.disconnect(); obs = null;
    slides().forEach(s => s.querySelector("video")?.pause());
    caja.hidden = true; pista.innerHTML = ""; items = []; cur = -1;
  }
  addEventListener("popstate", () => { if (!caja.hidden) cerrar(true); });
  document.addEventListener("keydown", e => { if (caja.hidden) return; if (e.key === "Escape") cerrar();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); pista.scrollBy({top: (e.key === "ArrowDown" ? 1 : -1) * pista.clientHeight, behavior: "smooth"}); } }, true);
  document.addEventListener("click", e => {
    const el = e.target.closest?.(".fila-fotos [data-foto]");
    if (!el || caja.contains(el) || el.closest(".presenta")) return;
    if (!srcDe(el.dataset.foto) && !el.querySelector?.("video")?.src && !el.currentSrc && !el.src) return;
    e.preventDefault(); e.stopPropagation(); abrir(el);
  }, true);
  caja.querySelector(".rv-x").addEventListener("click", e => { e.stopPropagation(); cerrar(); });
  document.addEventListener("click", e => {
    const t = e.target.closest?.("[data-ver-media]"); if (!t) return;
    e.stopPropagation(); const c = t.closest(".fotos-banda"); c.dataset.ver = t.dataset.verMedia;
    const kk = t.closest("[data-k]")?.dataset.k; if (kk) verMedia[kk] = t.dataset.verMedia;
    c.querySelectorAll("[data-ver-media]").forEach(x => x.setAttribute("aria-selected", x === t));
  }, true);
  // Toque en el video: pausa o sigue, como en reels.
  pista.addEventListener("click", e => {
    const v = e.target.closest(".rv-s")?.querySelector("video"); if (!v) return;
    if (v.paused) reproducir(v); else v.pause();
  });
  son.addEventListener("click", e => {
    e.stopPropagation(); sonido = !sonido; pintarSon();
    const v = slides()[cur]?.querySelector("video"); if (v) { v.muted = !sonido; if (v.paused) reproducir(v); }
  });
  borrar.addEventListener("click", e => {
    e.stopPropagation();
    const it = items[cur]; if (!it || it.id.startsWith("url:")) return;
    if (!borrar.classList.contains("seguro")) { borrar.classList.add("seguro"); borrar.querySelector("span").textContent = "¿Seguro?"; return; }
    const papelera = leer(P + "papelera", []); papelera.push({foto: it.id, banda: it.banda, cuando: new Date().toISOString()}); escribir(P + "papelera", papelera);
    enviar({tipo: "quitar-foto", banda: it.banda, foto: it.id}); huboCambio();
    aviso(`${it.video ? "Video quitado" : "Foto quitada"} · se puede recuperar en Ajustes`);
    try { refrescarDetalle(); } catch {}
    cerrar();
  });
})();
