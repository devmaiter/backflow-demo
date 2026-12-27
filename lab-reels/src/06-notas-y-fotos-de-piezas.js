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
        <p class="ayuda-fotos"><b>Lo de última hora</b> de ${esc(titulo)}: ${audio ? "escribe, graba un audio o toma una foto" : "escribe o toma una foto"}. Queda con fecha y hora y lo ve todo el equipo.</p>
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
