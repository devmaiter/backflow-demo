(function () {
  const enMarco = () => { try { return window.top !== window; } catch { return true; } };
  window.GuardarArchivo = async function (archivo, {titulo = archivo.name, compartir = false} = {}) {
    if (compartir && navigator.canShare?.({files: [archivo]})) {
      try { await navigator.share({files: [archivo], title: titulo}); return {listo: true, como: "compartido"}; }
      catch (e) { if (e?.name === "AbortError") return {listo: false, motivo: ""}; }
    }
    if (enMarco()) return {listo: false, motivo: "Esta página está dentro de otra y no deja guardar archivos: ábrela sola en el navegador"};
    const a = Object.assign(document.createElement("a"), {href: URL.createObjectURL(archivo), download: archivo.name});
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return {listo: true, como: "descargado"};
  };
})();
