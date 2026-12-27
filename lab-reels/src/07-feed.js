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
