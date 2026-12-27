(function () {
  const CLAVE = "backline-tema";
  const TEMAS = [
    {id: "negro",     nombre: "Negro",          grupo: "Oscuros", bg: "#0b0b0c", sup: "#1f1f21", acc: "#f4f4f5", ink: "#f4f4f5"},
    {id: "escenario", nombre: "Escenario",      grupo: "Oscuros", bg: "#000000", sup: "#1a1a1a", acc: "#ff6a1f", ink: "#ffffff"},
    {id: "gaffer",    nombre: "Gaffer",         grupo: "Oscuros", bg: "#0d0d0b", sup: "#22221c", acc: "#ffd21f", ink: "#fafaf2"},
    {id: "azul",      nombre: "Azul noche",     grupo: "Oscuros", bg: "#070b14", sup: "#16203a", acc: "#4da3ff", ink: "#eef3ff"},
    {id: "consola",   nombre: "Consola",        grupo: "Oscuros", bg: "#050a07", sup: "#142019", acc: "#35d07f", ink: "#e9f7ee"},
    {id: "roja",      nombre: "Luz roja",       grupo: "Oscuros", bg: "#0a0000", sup: "#200707", acc: "#ff3b2f", ink: "#ffd9d4"},
    {id: "blanco",    nombre: "Blanco",         grupo: "Claros",  bg: "#ffffff", sup: "#eceef2", acc: "#0b63ce", ink: "#111418"},
    {id: "papel",     nombre: "Papel",          grupo: "Claros",  bg: "#f3efe6", sup: "#ebe5d8", acc: "#c0392b", ink: "#1d1a16"},
    {id: "dia",       nombre: "Día",            grupo: "Claros",  bg: "#f6faf7", sup: "#e8f1eb", acc: "#0a7a4b", ink: "#0f1a14"}
  ];
  const oscuro = matchMedia("(prefers-color-scheme: dark)");
  const elegido = () => { try { return localStorage.getItem(CLAVE) || "auto"; } catch { return "auto"; } };
  const real = id => id === "auto" ? (oscuro.matches ? "negro" : "blanco") : (TEMAS.some(t => t.id === id) ? id : "negro");
  const claro = id => TEMAS.find(t => t.id === real(id))?.grupo === "Claros";

  function aplicar() {
    const id = real(elegido()), t = TEMAS.find(x => x.id === id), h = document.documentElement;
    h.dataset.tema = id;
    h.classList.toggle("tema-claro", t.grupo === "Claros");
    let m = document.querySelector('meta[name="theme-color"]');
    if (!m) { m = document.createElement("meta"); m.name = "theme-color"; document.head.append(m); }
    m.content = t.bg;
    document.dispatchEvent(new CustomEvent("tema", {detail: {id, claro: t.grupo === "Claros"}}));
  }

  function poner(id) {
    try { localStorage.setItem(CLAVE, id); } catch {}
    aplicar();
  }

  // Las tarjetas de muestra, como en el portafolio: un mini celular con el fondo, una barra y el color de acento.
  const muestra = t => `<span class="muestra" style="--m-bg:${t.bg};--m-sup:${t.sup};--m-acc:${t.acc};--m-ink:${t.ink}"><i></i><i></i><i></i></span>`;
  function html() {
    const e = elegido();
    const boton = (t, on) => `<button class="tema-op" data-tema="${t.id}" aria-pressed="${on}">${muestra(t)}<span class="tema-nom">${t.nombre}</span></button>`;
    const auto = {id: "auto", nombre: "Automático", bg: "linear-gradient(135deg,#0b0b0c 50%,#ffffff 50%)", sup: "#888", acc: "#888", ink: "#888"};
    const grupo = g => `<p class="et">${g}</p><div class="temas">${TEMAS.filter(t => t.grupo === g).map(t => boton(t, e === t.id)).join("")}</div>`;
    return `<div class="temas">${boton(auto, e === "auto")}</div>
      <p class="nota">Automático sigue al celular: de noche oscuro, de día claro.</p>${grupo("Oscuros")}${grupo("Claros")}`;
  }

  oscuro.addEventListener?.("change", () => { if (elegido() === "auto") aplicar(); });
  window.Tema = {lista: TEMAS, elegido, real: () => real(elegido()), claro: () => claro(elegido()), poner, html, aplicar};
  aplicar();
})();
