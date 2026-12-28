#!/usr/bin/env python3
"""Pone esta demo al día con BackFlow (repositorio de trabajo, privado) sin traer ningún dato real.

    python sincronizar.py                 trae lo último de la rama principal y actualiza la demo
    python sincronizar.py --revisar       solo dice qué cambiaría
    python sincronizar.py --desde RUTA    dónde está la copia de BackFlow (si no, ../Backflow-)

Lo que hace, en orden:
  1. Lee de git (no de la carpeta: ahí puede haber trabajo a medias) SOLO los archivos de COPIAR.
  2. Les hace los cambios de CAMBIOS. Cada uno tiene que encontrar su sitio una sola vez; si no, se detiene.
  3. Quita los comentarios que cuentan cosas internas (fechas, quién pidió qué, nombres).
  4. Revisa todo. Si algo falla se detiene y no toca ningún archivo:
     - ningún nombre real: los saca de las listas de BackFlow y de un archivo privado que vive fuera de este repo;
     - ningún correo, teléfono, IP, clave ni dirección web que no se conozca;
     - ninguna palabra con mayúscula que nadie haya revisado (sincronizar.palabras.txt): así se nota un nombre nuevo;
     - los datos de ejemplo son los de la demo (PROPIOS), están marcados como de prueba y no sobra ningún archivo.
  5. Escribe lo que cambió. Correrlo dos veces deja lo mismo.

No hace commits ni sube nada: el cambio se lee con git diff.

Si se detiene por palabras sin revisar: léelas, y si ninguna es un nombre, `--aceptar-palabras` las anota.
"""
import argparse, io, json, os, pathlib, re, subprocess, sys, tarfile, unicodedata

AQUI = pathlib.Path(__file__).resolve().parent
PALABRAS = AQUI / "sincronizar.palabras.txt"
PRIVADO = pathlib.Path(os.environ.get("BACKFLOW_NOMBRES") or pathlib.Path.home() / ".memoria-privada" / "backflow-demo-nombres.txt")

# Lo único que se copia. Un archivo nuevo de BackFlow no entra hasta que se escriba aquí.
CODIGO = [f"lab-reels/{f}" for f in (
    "armar.py", "index.html", "app.webmanifest", "icono.svg", "version.json",
    "entorno.js", "tema.js", "receta.js", "holograma.js", "tablero.js",
    "backline/reglas.js", "backline/horario.js", "backline/ediciones.js",
    "plataforma/almacen.js", "plataforma/guardar-archivo.js", "plataforma/hora.js", "plataforma/sin-senal.js",
    "src/00-base.js", "src/01-estado-elm.js", "src/02-subir.js", "src/03-modo-normal.js", "src/04-agregados.js",
    "src/05-show.js", "src/06-notas-y-fotos-de-piezas.js", "src/07-feed.js", "src/08-barra.js",
    "src/09-fotos-de-bandas.js", "src/10-respaldo-y-evento-de-hoy.js", "src/11-editar.js", "src/12-planilla.js",
    "src/13-leer-con-el-lector.js", "src/14-logo-y-presentacion.js", "src/15-arranque.js")]
# Librerías ya armadas: van tal cual. En BackFlow el lector está dentro de otra carpeta: se busca.
LECTOR = [f"lector/{f}" for f in (
    "lector.js", "pdf.worker.min.mjs", "ocr/worker.min.js", "ocr/core/tesseract-core-lstm.wasm.js",
    "ocr/core/tesseract-core-simd-lstm.wasm.js", "ocr/core/tesseract-core-relaxedsimd-lstm.wasm.js",
    "ocr/lang/spa.traineddata.gz", "ocr/lang/eng.traineddata.gz")]
THREE = "reconocimiento-3d/vendor/three.js"
# Lo que es de la demo y nunca se pisa.
PROPIOS = ["lab-reels/README.md", "lab-reels/evento.js", "lab-reels/tarima/real.js"]
ARMADO = "lab-reels/app.js"
# Archivos de BackFlow que la página pide y la demo no usa (la nube del equipo, la instalación y la copia en un archivo).
SIN = ["plataforma/nube.js", "plataforma/estado-fijo.js", "plataforma/version-local.js", "plataforma/instalar.js"]

# archivo → [(qué se busca, por qué se cambia)]. Se busca por la forma del código, sin escribir nombres.
CAMBIOS = {
    "armar.py": [(r" \(lo corre construir-sitio\.sh\)", "")],
    "app.webmanifest": [(r'"name": "Backline", "short_name": "Backline"', '"name": "BackFlow", "short_name": "BackFlow"')],
    "index.html": [
        (r"<title>[^<]*</title>", "<title>BackFlow · Backline en reels</title>"),
        (r'(apple-mobile-web-app-title" content=")[^"]*', r"\1BackFlow"),
        (r'<meta name="\w+:search"[^>]*>\n', ""),
        (r"el backline de [^.\n]* como reels", "el backline de un evento como reels"),
        (r"\.presenta\{[\s\S]*?\.presenta\.quieto \.pr-final\{opacity:1\}\n", ""),   # la presentación para una empresa
        *[(rf'<script src="{re.escape(f)}"></script>\n', "") for f in SIN]],
    "entorno.js": [
        (r'\n    \w+: Object\.freeze\(\{ app: "lab-reels", fotos: "backline-fotos" \}\),', ""),
        # La planilla y el cronograma son otras páginas que la demo no trae: en null, sus botones no salen.
        (r'rutas: Object\.freeze\(\{[^}]*\}\)', 'rutas: Object.freeze({ lector: "../lector/", hoy: "../hoy/", planilla: null, cronograma: null })')],
    "plataforma/guardar-archivo.js": [
        (r"  // Si nadie contesta[\s\S]*?const SIN = \{[\s\S]*?\n  \};\n\n", ""),
        (r"    const (\w+) = await permiso\(\);\n    if \(\1\) \{[\s\S]*?\n    \}\n", ""),
        (r"if \(enMarco\(\)\) return [^\n]*", 'if (enMarco()) return {listo: false, motivo: "Esta página está dentro de otra y no deja guardar archivos: ábrela sola en el navegador"};')],
    "src/00-base.js": [(r"const MUESTRA = [^\n]*\n", ""), (r"const DEMO = [^\n]*\n", "")],
    # Un proveedor con sigla corta queda en mayúsculas, sin nombrar a ninguno.
    "src/01-estado-elm.js": [(r"/\^\([^)]*\)\$/i\.test\(p\) \? p\.toUpperCase\(\)", "/^[A-Z]{2,4}$/.test(p) ? p")],
    # La demo no tiene la nube del equipo: lo que se sube queda solo en el celular, y así se dice.
    "src/03-modo-normal.js": [
        (r"Lo que suban aquí lo ve todo el equipo\.", "Lo que suban aquí queda en este celular."),
        (r"(/LEADER\|GUEST\|CORO)\|\w+/", r"\1/")],
    "src/04-agregados.js": [(r"  // b\) [^\n]*\n  if \(MARCA\) \{\n[\s\S]*?\n  \}\n  // c\) ", "  // b) ")],
    "src/06-notas-y-fotos-de-piezas.js": [
        (r"Queda con fecha y hora y lo ve todo el equipo\.", "Queda con fecha y hora en este celular."),
        (r"V\.puede\.planilla && b\.items\.length", "V.puede.planilla && ENTORNO.rutas.planilla && b.items.length")],
    "src/07-feed.js": [
        (r'  if \(acc === "muestra"\)[^\n]*\n', ""),
        (r'\(V\?\.puede\?\.planilla \? (`<a class="\$\{cls\} enlace" href=")\.\./cronograma/', r"(V?.puede?.planilla && ENTORNO.rutas.cronograma ? \1${ENTORNO.rutas.cronograma}")],
    "src/08-barra.js": [
        (r'\n    \$\{MARCA \? `<div class="botones"><button class="btn sec" data-respaldo="\w+">[^\n]*', ""),
        (r'\n  if \(t\.dataset\.respaldo === "\w+"\) \{[^\n]*return traerDe\w+\(\)[^\n]*', "")],
    "src/10-respaldo-y-evento-de-hoy.js": [
        (r"const CLAVE_\w+ = ENTORNO\.\w+\.app [\s\S]*?\n\}\n", ""),
        (r"\|\^\([\w|-]+\)\$/\.test\(V\.doc\.nombre\)", "/.test(V.doc.nombre)")],
    "src/12-planilla.js": [(r'  window\.open\("\.\./planilla/[^\n]*', '  const url = ENTORNO.rutas.planilla + "?desde=reels";\n  window.open(url, "_blank") || (location.href = url);')],
    "src/13-leer-con-el-lector.js": [(r"\nasync function probarMuestra\(\)\{\n[\s\S]*?\n\}\n", "\n")],
    "src/14-logo-y-presentacion.js": [
        (r"const ESCENAS_BODEGA = \[\n[\s\S]*?\n\];\n", ""),
        (r"function presentacion\(\)\{\n[\s\S]*?\n\}\n", ""),
        (r"// Después de la presentación:[^\n]*\nfunction irALaBanda\(\)\{\n[\s\S]*?\n\}\n", "")],
    "src/15-arranque.js": [
        (r"if \(DEMO\)[^\n]*\n", ""),
        (r'  if \(MARCA && !leer\(P \+ "importado-[\s\S]*?\n  \}\n', "")],
}

# Un comentario con algo de esto es del trabajo interno, no del código: se quita entero.
INTERNO = re.compile(r"usuari|pidi[oó]|pedido|lo dijo|lo decidi|\w+: «|\bvio \w|\w+\.md\b|artefacto|nube\.js|version-local|hacer-marcas|construir|leer-listas"
                     r"|\b\d{1,2}-(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\b|\b20\d\d-\d\d|\bv\d+\b|\?demo=", re.I)
PELIGROS = {
    "correo": re.compile(r"[\w.+-]+@[\w-]+\.[a-z]{2,}", re.I),
    "teléfono": re.compile(r"(?<![\w.#-])(?:\+?57[ .-]?)?3\d{2}[ .-]?\d{3}[ .-]?\d{4}(?![\w.-])"),
    "IP": re.compile(r"(?<![\w.])(?!127\.0\.0\.1)(?:\d{1,3}\.){3}\d{1,3}(?![\w.])"),
    "clave": re.compile(r"AIza[\w-]{20}|gh[pousr]_\w{20}|sk-[\w-]{20}|AKIA\w{12}|BEGIN [A-Z ]*PRIVATE KEY|firebase|firestore|apiKey|supabase|(?:password|secret|token)\s*[:=]\s*[\"'][^\"']{6}", re.I),
}
WEB = re.compile(r"https?://([\w.-]+)")
WEB_CONOCIDAS = {"fonts.googleapis.com", "www.w3.org", "localhost", "x", "github.com", "devmaiter.github.io", "package.elm-lang.org", "www.microsoft.com"}
PALABRA = re.compile(r"[A-ZÁÉÍÓÚÑÜ][a-záéíóúñü]{2,}|[A-ZÁÉÍÓÚÑÜ]{3,}")


class Alto(Exception):
    pass


def plano(t):
    """Sin tildes y en minúsculas, para comparar."""
    return "".join(c for c in unicodedata.normalize("NFD", t) if not unicodedata.combining(c)).lower()


def comentarios_js(s):
    """Dónde está cada comentario de un .js, sin confundirse con textos, plantillas ni expresiones regulares."""
    sale, i, n, pila, antes = [], 0, len(s), [], ""   # antes: el último trozo de código (decide si / divide o abre una regex)
    def plantilla(j):
        while j < n:
            if s[j] == "\\": j += 2; continue
            if s[j] == "`": return j + 1, False
            if s.startswith("${", j): return j + 2, True
            j += 1
        raise Alto("una plantilla sin cerrar")
    while i < n:
        c = s[i]
        if c.isspace(): i += 1
        elif s.startswith("//", i):
            j = s.find("\n", i); j = n if j < 0 else j; sale.append((i, j)); i = j
        elif s.startswith("/*", i):
            j = s.index("*/", i) + 2; sale.append((i, j)); i = j
        elif c in "\"'":
            j = i + 1
            while s[j] != c: j += 2 if s[j] == "\\" else 1
            i, antes = j + 1, "x"
        elif c == "`" or (c == "}" and pila and pila[-1] == 0):
            if c == "}": pila.pop()
            i, sigue = plantilla(i + 1)
            if sigue: pila.append(0)
            antes = "(" if sigue else "x"
        elif c == "/" and (antes in ("", "return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do") or antes[-1] in "(,=:[!&|?{};+-*%~^<>"):
            j, clase = i + 1, False
            while s[j] != "/" or clase:
                if s[j] == "\\": j += 1
                elif s[j] == "[": clase = True
                elif s[j] == "]": clase = False
                j += 1
            i, antes = j + 1, "x"
        elif c.isalnum() or c in "_$":
            j = i
            while j < n and (s[j].isalnum() or s[j] in "_$"): j += 1
            antes = s[i:j]; i = j
        else:
            if pila: pila[-1] += (c == "{") - (c == "}")
            antes = c; i += 1
    return sale


def comentarios(nombre, s):
    if nombre.endswith(".js"): return comentarios_js(s)
    if nombre.endswith(".html"):
        return [(m.start(1) + c.start(), m.start(1) + c.end()) for m in re.finditer(r"<style>([\s\S]*?)</style>", s) for c in re.finditer(r"/\*[\s\S]*?\*/", m[1])]
    return []


def sin_internos(nombre, s, reales):
    """Quita los comentarios internos. Varias líneas // seguidas son un solo comentario: se van o se quedan juntas."""
    grupos = []
    for a, b in comentarios(nombre, s):
        solo = not s[s.rfind("\n", 0, a) + 1:a].strip()
        if grupos and solo and grupos[-1][2] and s.startswith("//", a) and s.startswith("//", grupos[-1][0]) and not s[grupos[-1][1]:a].strip() and s[grupos[-1][1]:a].count("\n") == 1:
            grupos[-1][1] = b
        else:
            grupos.append([a, b, solo])
    for a, b, solo in reversed(grupos):
        t = s[a:b]
        if not (INTERNO.search(t) or lineas_con_nombre(t, reales)): continue
        fin_linea = s.find("\n", b); fin_linea = len(s) if fin_linea < 0 else fin_linea
        ini = s.rfind("\n", 0, a) + 1
        if solo and not s[b:fin_linea].strip(): s = s[:ini] + s[fin_linea + 1:]
        elif not s[b:fin_linea].strip(): s = s[:a].rstrip(" \t") + s[b:]
        else: s = s[:a] + s[b:]
    return s


def git(repo, *args):
    r = subprocess.run(["git", "-C", str(repo), *args], capture_output=True)
    if r.returncode: raise Alto(f"git {args[0]}: {r.stderr.decode('utf-8', 'replace').strip()[:300]}")
    return r.stdout


def leer_de_git(repo, ref, rutas):
    with tarfile.open(fileobj=io.BytesIO(git(repo, "-c", "core.autocrlf=false", "archive", "--format=tar", ref, "--", *rutas))) as t:
        return {m.name: t.extractfile(m).read() for m in t.getmembers() if m.isfile()}


def nombres_reales(repo, ref):
    """Los nombres que no pueden salir: bandas y eventos de BackFlow, más los del archivo privado."""
    if not PRIVADO.is_file():
        raise Alto(f"falta la lista privada de nombres ({PRIVADO}): un nombre por línea. Sin ella no se puede revisar.")
    nombres = {l.strip() for l in PRIVADO.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")}
    if not nombres: raise Alto(f"la lista privada de nombres está vacía ({PRIVADO})")
    de_todos = r"^(lista-a-mano|lo-que-llevamos|otras-bandas|listado-[\d-]+)$"   # nombres de archivo que no dicen quién es
    for ruta, b in leer_de_git(repo, ref, ["lab-reels/listas", "lab-reels/tarima"]).items():
        p = pathlib.PurePosixPath(ruta)
        if p.parts[1] == "tarima":
            if len(p.parts) > 3: nombres.add(p.parts[2])
            continue
        base = p.name.split(".")[0]
        if not re.match(de_todos, base): nombres.add(re.sub(r"^tn-", "", base))
        if p.name.endswith(".show.json"):
            nombres |= {x["nombre"] for x in json.loads(b).get("bandas", []) if x.get("nombre")}
    reglas = []
    for x in sorted(nombres):
        partes = re.findall(r"[a-z0-9]+", plano(x))
        if not partes: continue
        junto, r = "".join(partes), r"[^a-z0-9]*".join(partes)
        # Los cortos solo cuentan como palabra entera; los largos, también pegados (traerDe…).
        reglas.append((junto, re.compile(r if len(junto) >= 6 else rf"(?<![a-z0-9]){r}(?![a-z0-9])")))
    return reglas


def lineas_con_nombre(t, reales):
    """En qué líneas de un texto sale un nombre real, aunque venga con tildes, pegado o partido por signos."""
    t = plano(t); junto = re.sub(r"[^a-z0-9]+", "", t)   # primero lo rápido: casi ningún nombre está
    return sorted({t.count("\n", 0, m.start()) + 1 for j, r in reales if j in junto for m in r.finditer(t)})


def nombres_de_mas(t, antes, reales):
    """Si un texto trae algún nombre real más veces que como estaba antes."""
    t, antes = plano(t), plano(antes)
    return any(len(r.findall(t)) > len(r.findall(antes)) for _, r in reales)


def publicado(ruta):
    r = subprocess.run(["git", "-C", str(AQUI), "show", f"origin/main:{ruta}"], capture_output=True)
    return r.stdout.replace(b"\r\n", b"\n") if not r.returncode else None


def adaptar(repo, ref, reales):
    rutas = git(repo, "ls-tree", "-r", "--name-only", ref).decode("utf-8").split("\n")
    lector = [r.removesuffix("lector/lector.js") for r in rutas if re.fullmatch(r"([\w-]+/)?lector/lector\.js", r)]
    if len(lector) != 1: raise Alto(f"BackFlow debía tener un lector y tiene {len(lector)}")
    librerias = {**{lector[0] + f: f for f in LECTOR}, THREE: THREE}
    todo = leer_de_git(repo, ref, CODIGO + list(librerias))
    sale = {}
    for ruta in CODIGO:
        s, nombre = todo[ruta].decode("utf-8").replace("\r\n", "\n"), ruta.removeprefix("lab-reels/")
        for busca, pone in CAMBIOS.get(nombre, []):
            s, n = re.subn(busca, pone, s)
            if n != 1: raise Alto(f"{ruta}: esto debía estar una vez y está {n}: {busca[:70]}  (BackFlow cambió: hay que ajustar CAMBIOS)")
        sale[ruta] = sin_internos(nombre, s, reales).encode("utf-8")
    for de, a in librerias.items(): sale[a] = todo[de]
    # app.js, igual que lo hace lab-reels/armar.py
    partes = ["/* Armado por lab-reels/armar.py desde lab-reels/src/: no editar a mano. */"]
    for ruta in sorted(r for r in sale if re.match(r"lab-reels/src/\d\d-.*\.js$", r)):
        partes += [f"\n/* ═══ src/{ruta.rsplit('/', 1)[1]} ═══ */\n", sale[ruta].decode("utf-8")]
    sale[ARMADO] = "".join(partes).encode("utf-8")
    return sale


def revisar(nuevo, reales, aceptar):
    """Mira la demo como va a quedar: lo que llega y lo que ya estaba."""
    mal = []
    seguidos = [r for r in git(AQUI, "ls-files", "-co", "--exclude-standard", "-z").decode("utf-8").split("\0") if r and (AQUI / r).is_file()]
    queda = {**{r: (AQUI / r).read_bytes() for r in seguidos}, **nuevo}

    # Los datos de ejemplo: los que nombra hoy/evento.json, marcados como de prueba, y nada más.
    ev = json.loads(queda.get("hoy/evento.json", b"{}"))
    if ev.get("prueba") is not True: mal.append('hoy/evento.json: falta la marca "prueba": true')
    ejemplo = {f"lab-reels/{l}" for l in ev.get("listas", [])}
    datos = {f"lab-reels/listas/{ev.get('doc')}.{x}.json" for x in ("show", "fotos", "plots", "inputs", "aros", "leida")}
    for r in sorted(ejemplo | datos | set(PROPIOS)):
        if r not in queda: mal.append(f"{r}: falta (es de la demo)")
    for r in sorted(queda):
        if r.startswith(("lab-reels/", "lector/", "hoy/", "reconocimiento-3d/")) and r not in nuevo and r not in ejemplo | datos | set(PROPIOS) | {"hoy/evento.json"}:
            mal.append(f"{r}: sobra (ni se copia de BackFlow ni es de la demo)")

    # Todo lo que piden la página y los módulos existe.
    html = queda["lab-reels/index.html"].decode("utf-8")
    for f in re.findall(r'<script src="([^"]+)"', html):
        if f"lab-reels/{f}" not in queda: mal.append(f"lab-reels/index.html: pide {f}, que no está")

    conocidas = set(PALABRAS.read_text(encoding="utf-8").split()) if PALABRAS.is_file() else set()
    sin_revisar = {}
    for ruta, b in sorted(queda.items()):
        if lineas_con_nombre(ruta, reales): mal.append(f"nombre real en una ruta: {ruta.count('/')} carpetas adentro")
        if ruta.endswith(".gz"): continue
        try: t = b.decode("utf-8")
        except UnicodeDecodeError: mal.append(f"{ruta}: no es texto; aquí no va"); continue
        # Solo se dice dónde: el nombre no se escribe ni en la pantalla.
        con_nombre = [f"{ruta}:{k}: nombre real" for k in lineas_con_nombre(t, reales)]
        if ruta in LECTOR + [THREE]:
            # Una librería trae palabras comunes que coinciden con un nombre: si ya estaban publicadas, solo se avisa.
            # Si cambió y trae un nombre nuevo, o uno más veces que antes, se detiene.
            if con_nombre and not nombres_de_mas(t, (publicado(ruta) or b"").decode("utf-8"), reales): print("OJO, ya estaba publicado: " + ", ".join(con_nombre))
            else: mal += con_nombre
            continue
        mal += con_nombre
        for k, linea in enumerate(t.split("\n"), 1):
            if ruta != "sincronizar.py":
                mal += [f"{ruta}:{k}: {que}" for que, r in PELIGROS.items() if r.search(linea)]
            mal += [f"{ruta}:{k}: dirección web desconocida" for h in WEB.findall(linea) if h not in WEB_CONOCIDAS]
        if ruta in CODIGO or ruta.startswith(("hoy/", "lab-reels/listas/")) or ruta in PROPIOS:
            for m in PALABRA.finditer(t):
                p = plano(m[0])
                if p not in conocidas: sin_revisar.setdefault(p, f"{ruta}:{t.count(chr(10), 0, m.start()) + 1}")
    if mal: raise Alto("no pasa la revisión:\n  " + "\n  ".join(mal[:60]) + (f"\n  … y {len(mal) - 60} más" if len(mal) > 60 else ""))
    if sin_revisar:
        lista = "\n  ".join(f"{p}  ({d})" for p, d in sorted(sin_revisar.items()))
        if not aceptar: raise Alto(f"{len(sin_revisar)} palabras con mayúscula que nadie ha revisado. Si ninguna es un nombre, corre con --aceptar-palabras:\n  {lista}")
        PALABRAS.write_text("\n".join(sorted(conocidas | set(sin_revisar))) + "\n", encoding="utf-8", newline="\n")
        print(f"anotadas {len(sin_revisar)} palabras en {PALABRAS.name}")


def main():
    ap = argparse.ArgumentParser(description="Pone la demo al día con BackFlow, sin datos reales.")
    ap.add_argument("--desde", type=pathlib.Path, default=AQUI.parent / "Backflow-")
    ap.add_argument("--ref", help="una versión concreta (si no, la última de origin/main)")
    ap.add_argument("--revisar", action="store_true", help="no escribe nada")
    ap.add_argument("--aceptar-palabras", action="store_true")
    a = ap.parse_args()
    if a.revisar and a.aceptar_palabras: ap.error("--revisar no escribe: no va con --aceptar-palabras")
    if not a.ref: git(a.desde, "fetch", "--quiet", "origin", "main")
    ref = git(a.desde, "rev-parse", "--verify", (a.ref or "origin/main") + "^{commit}").decode().strip()

    reales = nombres_reales(a.desde, ref)
    nuevo = adaptar(a.desde, ref, reales)
    revisar(nuevo, reales, a.aceptar_palabras)

    cambian = [r for r, b in nuevo.items() if not (AQUI / r).is_file() or (AQUI / r).read_bytes().replace(b"\r\n", b"\n") != b.replace(b"\r\n", b"\n")]
    for r in cambian:
        print(("cambiaría " if a.revisar else "cambió ") + r)
        if not a.revisar:
            (AQUI / r).parent.mkdir(parents=True, exist_ok=True)
            (AQUI / r).write_bytes(nuevo[r])
    print(f"listo: {len(cambian)} de {len(nuevo)} archivos {'cambiarían' if a.revisar else 'cambiaron'}; revisado contra {len(reales)} nombres reales, ninguno sale")


if __name__ == "__main__":
    for x in (sys.stdout, sys.stderr): x.reconfigure(encoding="utf-8")
    try: main()
    except Alto as e: sys.exit(f"ALTO, no se cambió nada: {e}")
