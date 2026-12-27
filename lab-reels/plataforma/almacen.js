/* El almacén: la única puerta para guardar y leer (inversión de dependencias). La app pide «guarda esto» y no sabe
   dónde queda. Hoy queda en el celular (localStorage para datos, IndexedDB para fotos y audios). Para mudarse a un
   servidor o a otra base se escribe otro adaptador con las mismas funciones y se pasa a Almacen.usar(…), sin tocar
   el resto de la app.

   Adaptador de datos (texto por clave): { obtener(clave) → texto | null, poner(clave, texto), quitar(clave), claves() → [clave] }
   Adaptador de archivos (Blob por clave, por base): { ejecutar(base, modo, accion) → Promise, listar(base) → Promise<[[clave, Blob]]> },
   con la forma de IndexedDB. */
(function () {
  const enCelular = {
    obtener: k => localStorage.getItem(k),
    poner: (k, v) => localStorage.setItem(k, v),
    quitar: k => localStorage.removeItem(k),
    claves: () => Object.keys(localStorage),
  };
  const bases = new Map();   // nombre → Promise<IDBDatabase>
  // Cada base tiene un solo almacén: "fotos" (fotos, audios, copias internas) o "archivos" (riders del cronograma).
  const abrir = (nombre, almacen = "fotos") => {
    if (!bases.has(nombre)) {
      const p = new Promise((ok, mal) => {
        try {
          const r = indexedDB.open(nombre, 1);
          r.onupgradeneeded = () => r.result.createObjectStore(almacen);
          r.onsuccess = () => {
            // El celular puede cerrar la base (iPhone en segundo plano): la próxima vez se abre otra vez.
            r.result.onclose = () => bases.delete(nombre);
            r.result.onversionchange = () => { r.result.close(); bases.delete(nombre); };
            ok(r.result);
          };
          r.onerror = () => mal(r.error);
        } catch (err) { mal(err); }
      });
      p.catch(() => bases.delete(nombre));   // si no abrió, no se queda dañada hasta recargar
      bases.set(nombre, p);
    }
    return bases.get(nombre);
  };
  const transaccion = async (base, almacen, modo) => {
    try { return (await abrir(base, almacen)).transaction(almacen, modo); }
    catch (e) { if (e?.name !== "InvalidStateError") throw e; bases.delete(base); return (await abrir(base, almacen)).transaction(almacen, modo); }
  };
  const alFallar = (tx, mal) => { tx.onerror = tx.onabort = () => mal(tx.error || new DOMException("No se pudo guardar", "AbortError")); };
  const archivosEnCelular = {
    async ejecutar(base, modo, accion, almacen = "fotos") {
      const tx = await transaccion(base, almacen, modo);
      return new Promise((ok, mal) => {
        alFallar(tx, mal);
        const q = accion(tx.objectStore(almacen));
        tx.oncomplete = () => ok(q?.result);
      });
    },
    async listar(base) {
      const tx = await transaccion(base, "fotos", "readonly");
      return new Promise((ok, mal) => {
        alFallar(tx, mal);
        const q = tx.objectStore("fotos").openCursor(), todos = [];
        q.onsuccess = () => { const c = q.result; if (c) { todos.push([c.key, c.value]); c.continue(); } };
        tx.oncomplete = () => ok(todos);
      });
    },
  };
  let datos = enCelular, archivos = archivosEnCelular;
  const guardar = (clave, hacer) => {
    try { hacer(); return true; }
    catch (error) { try { dispatchEvent(new CustomEvent("almacen-lleno", {detail: {clave, error}})); } catch {} return false; }
  };

  window.Almacen = Object.freeze({
    /** Cambia dónde se guarda: Almacen.usar({datos, archivos}). Lo que no se pase sigue igual. */
    usar(a) { if (a?.datos) datos = a.datos; if (a?.archivos) archivos = a.archivos; },
    actuales: () => ({datos, archivos}),
    /** El valor guardado (JSON), o `def` si no hay o no se puede leer. */
    leer(k, def) { try { return JSON.parse(datos.obtener(k)) ?? def; } catch { return def; } },
    /** Guarda un valor (JSON); null lo quita. Nunca lanza: devuelve si quedó guardado. */
    escribir: (k, v) => guardar(k, () => v === null ? datos.quitar(k) : datos.poner(k, JSON.stringify(v))),
    /** El texto tal cual (para respaldos y copias). */
    crudo(k) { try { return datos.obtener(k); } catch { return null; } },
    ponerCrudo: (k, texto) => guardar(k, () => datos.poner(k, texto)),
    quitar(k) { try { datos.quitar(k); } catch {} },
    claves() { try { return datos.claves(); } catch { return []; } },
    /** Archivos (fotos, audios, copias internas) de una base: Almacen.archivos(base)(modo, store => store.put(…)). */
    archivos: (base, almacen = "fotos") => (modo, accion) => archivos.ejecutar(base, modo, accion, almacen),
    /** Todos los archivos de una base, como [[clave, Blob]] (para el respaldo). */
    listarArchivos: base => archivos.listar(base),
  });
})();
