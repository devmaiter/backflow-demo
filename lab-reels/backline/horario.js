(function (raiz) {
  const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  const CORTE = 6 * 60;   // 6 a.m.
  const alDiaDeTrabajo = m => m != null && m < CORTE ? m + 1440 : m;

  /** "2:40", "13:15", "1:00 p.m." → minutos del día (null si no hay hora). */
  function minutosDe(t){
    const m = String(t).match(/(\d{1,2}):(\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)?/i); if (!m) return null;
    let h = +m[1]; const ap = (m[3] || "").toLowerCase()[0];
    if (ap === "p" && h < 12) h += 12; if (ap === "a" && h === 12) h = 0;
    return h * 60 + +m[2];
  }
  const SEPARA = /\s*[–—-]\s*|\s+(?:a|hasta)\s+(?=\d)/i, MITAD = /[ap]\.?\s*m/i, LARGO = 8 * 60;
  function tramo(texto, desde){
    const [a, b = ""] = String(texto).split(SEPARA), final = minutosDe(b);
    let fin = alDiaDeTrabajo(final), i = alDiaDeTrabajo(minutosDe(desde || a));
    if (!desde && i != null && fin != null && !MITAD.test(a) && MITAD.test(b)) {
      const ap = b.match(MITAD)[0], en = mitad => alDiaDeTrabajo(minutosDe(a + " " + mitad)), cabe = x => fin >= x && fin - x <= LARGO;
      const igual = en(ap), otra = en(/^a/i.test(ap) ? "p.m." : "a.m.");
      // «11:10 – 12:10 p.m.» en un show es la medianoche mal escrita: se queda de noche.
      const medianoche = final >= 720 && final < 780 && igual > fin;
      i = !cabe(igual) && cabe(otra) && !medianoche ? otra : igual;
    }
    if (i == null || fin == null) return [i, fin];
    while (fin < i) fin += 720;
    if (!MITAD.test(b) && fin - i > LARGO && fin - 720 >= i) fin -= 720;   // «1:00 p.m. – 2:00»: el final es de la tarde
    return [i, fin];
  }
  const minDeTrabajo = d => alDiaDeTrabajo(d.getHours() * 60 + d.getMinutes());
  /** La fecha del día de trabajo (a las 2 a.m. del 21 todavía es el 20). */
  const diaTrabajo = (ahora = Date.now()) => new Date(+ahora - CORTE * 60e3);

  const SEMANA = ["domingo","lunes","martes","miercoles","jueves","viernes","sabado"], CERCA = 62 * 864e5;
  const soloFecha = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  function fechaDe(dia, hoy = diaTrabajo()){
    const t = String(dia || "").toLowerCase(), m = t.match(/(\d{1,2})\s+de\s+([a-záéíóú]+)/), mes = m ? MESES.indexOf(m[2]) : -1; if (mes < 0) return null;
    const base = soloFecha(hoy), lejos = d => Math.abs(d - base);
    const posibles = [-1, 0, 1].map(k => new Date(hoy.getFullYear() + k, mes, +m[1])).sort((a, b) => lejos(a) - lejos(b));
    if (lejos(posibles[0]) <= CERCA) return posibles[0];
    const sem = SEMANA.findIndex(d => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().startsWith(d));
    return posibles.find(d => d.getDay() === sem) || posibles[0];
  }
  const esHoy = (dia, hoy = diaTrabajo()) => +fechaDe(dia, hoy) === +soloFecha(hoy);
  /** El día ya pasó (contra el día de trabajo). */
  function yaPaso(dia, hoy = diaTrabajo()){ const f = fechaDe(dia, hoy); return !!f && f < soloFecha(hoy); }
  /** Los días en el orden en que pasan; los que no dicen fecha, al final y como venían. */
  const enOrden = (dias, hoy = diaTrabajo()) => [...new Set(dias)].map(d => [d, +(fechaDe(d, hoy) ?? 8e15)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);

  /** Los tramos de hoy (shows y pruebas), en orden. Uno sin hora de fin dura hasta el siguiente (o 45 min).
      «Por confirmar» no cuenta. */
  function tramosDeHoy(bandas, ahora = new Date()){
    const hoy = diaTrabajo(ahora), ts = [];
    for (const b of bandas || []) {
      if (b.show && esHoy(b.dia, hoy)) ts.push({b, que: "show", t: tramo(b.show)});
      for (const p of b.pruebas || []) if (esHoy(p.dia, hoy)) ts.push({b, que: "prueba", t: tramo(p.hora, p.desde)});
    }
    const con = ts.filter(x => x.t[0] != null).sort((x, y) => x.t[0] - y.t[0]);
    con.forEach((x, i) => { if (x.t[1] == null) x.t[1] = con[i + 1]?.t[0] ?? x.t[0] + 45; });
    return con;
  }
  /** Lo de ahora y lo que sigue: {ya, sig} (cualquiera puede faltar). */
  function ahoraYSigue(bandas, ahora = new Date()){
    const m = minDeTrabajo(ahora), ts = tramosDeHoy(bandas, ahora);
    const ya = ts.find(x => x.t[0] <= m && m < x.t[1]) || null;
    const sig = ts.find(x => x.t[0] > m && x !== ya) || null;
    return {ya, sig, ts};
  }
  /** La banda a la que abre la app: la que está en tarima; en un cambio o antes de empezar, la que sigue;
      después del último tramo del día, ninguna. */
  function bandaDeAhora(bandas, ahora = new Date()){
    const {ya, sig, ts} = ahoraYSigue(bandas, ahora);
    if (!ts.length || minDeTrabajo(ahora) >= Math.max(...ts.map(x => x.t[1]))) return null;
    return ya || sig;
  }
  /** 1540 → "1:40 a.m." */
  const horaTxt = m => { const h = Math.floor(m / 60) % 24, mm = String(m % 60).padStart(2, "0"); return `${h % 12 || 12}:${mm} ${h < 12 ? "a.m." : "p.m."}`; };

  const api = Object.freeze({MESES, minutosDe, tramo, minDeTrabajo, diaTrabajo, fechaDe, esHoy, yaPaso, enOrden, tramosDeHoy, ahoraYSigue, bandaDeAhora, horaTxt});
  if (typeof module === "object" && module.exports) module.exports = api;   // Node (pruebas)
  raiz.Horario = api;                                                       // navegador
})(typeof window !== "undefined" ? window : globalThis);
