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
