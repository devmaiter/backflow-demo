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
