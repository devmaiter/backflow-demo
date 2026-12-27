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
