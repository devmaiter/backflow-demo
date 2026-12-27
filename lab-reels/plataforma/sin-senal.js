(function () {
  const BASE = ENTORNO.bases.fotos, PRE = "sitio:";
  const archivo = Almacen.archivos(BASE);
  const guardar = (k, blob) => archivo("readwrite", st => st.put(blob, k)).catch(() => {});
  const leer = k => archivo("readonly", st => st.get(k)).catch(() => null);
  const CARPETA = (() => { try { return new URL(".", document.baseURI).pathname; } catch { return "/"; } })();
  const ruta = u => { try { const x = new URL(u, document.baseURI); return !/^https?:$/.test(x.protocol) || x.origin !== location.origin ? null : x.pathname.startsWith(CARPETA) ? x.pathname.slice(CARPETA.length) : x.pathname.replace(/^\/+/, ""); } catch { return null; } };
  const esDato = p => /^listas\/[^?]+\.(txt|json)$/.test(p || "");

  const GRANDE = 50000;
  function guardarCopia(p, t){
    const enBase = () => archivo("readwrite", st => st.put(new Blob([t]), PRE + p)).then(() => { try { localStorage.removeItem(PRE + p); } catch {} }, () => {});
    if (t.length > GRANDE) return enBase();
    try { localStorage.setItem(PRE + p, t); } catch { return enBase(); }
  }
  async function leerCopia(p){
    let t = null; try { t = localStorage.getItem(PRE + p); } catch {}
    if (t === null) { const b = await leer(PRE + p); if (b instanceof Blob) t = await b.text(); }
    return t;
  }
  window.CopiaSitio = Object.freeze({ya: p => { try { return localStorage.getItem(PRE + p); } catch { return null; } }, leer: p => leerCopia(p).catch(() => null)});
  const deCopia = (p, t) => new Response(t, {status: 200, headers: {"content-type": p.endsWith(".json") ? "application/json" : "text/plain"}});

  /* 1. Listados y .show.json: copia en el celular. */
  const original = window.fetch.bind(window);
  window.fetch = async function (entrada, opciones) {
    const p = ruta(typeof entrada === "string" ? entrada : entrada?.url);
    if (!esDato(p) || (opciones?.method && opciones.method !== "GET")) return original(entrada, opciones);
    try {
      const r = await original(entrada, opciones);
      if (r.ok) guardarCopia(p, await r.clone().text());
      else { const t = await leerCopia(p); if (t !== null) return deCopia(p, t); }
      return r;
    } catch (e) {
      const t = await leerCopia(p); if (t !== null) return deCopia(p, t);
      throw e;
    }
  };

  /* 2. Imágenes del sitio: si no cargan, la copia del celular. */
  const urls = new Map();
  document.addEventListener("error", async e => {
    const img = e.target; if (!(img instanceof HTMLImageElement) || img.dataset.sinSenal) return;
    const p = ruta(img.getAttribute("src") || ""); if (!p || !/\.(jpe?g|png|webp)$/i.test(p)) return;
    img.dataset.sinSenal = "1";
    if (!urls.has(p)) { const b = await leer(PRE + p); if (b instanceof Blob) urls.set(p, URL.createObjectURL(b)); }
    if (urls.has(p)) img.src = urls.get(p);
  }, true);

  /* 3. Bajar al celular todas las imágenes del sitio, una por una, sin estorbar. */
  async function precargar(){
    const show = (typeof showSitio !== "undefined" && showSitio?.bandas) || [];
    const lista = new Set();
    for (const b of show) { for (const u of Object.values(b.fotos || {}).flat()) lista.add(u); if (b.stageplot) lista.add(b.stageplot); if (b.plotSimple) lista.add(b.plotSimple); }
    for (const u of lista) {
      const p = ruta(u); if (!p || navigator.onLine === false) continue;
      if (await leer(PRE + p)) continue;
      try { const r = await original(u); if (r.ok) await guardar(PRE + p, await r.blob()); } catch {}
      await new Promise(r => setTimeout(r, 150));
    }
  }
  const arrancar = () => setTimeout(() => precargar().catch(() => {}), 8000);
  if (document.readyState === "complete") arrancar(); else addEventListener("load", arrancar);
  addEventListener("online", () => precargar().catch(() => {}));
})();
