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
