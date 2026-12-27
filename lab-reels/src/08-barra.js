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
