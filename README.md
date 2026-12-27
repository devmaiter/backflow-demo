# BackFlow

El backline de un evento, en el celular y como reels: una categoría por pantalla
(Batería, Bajo, Guitarra, Teclado…), pieza por pieza, con lo que pide cada banda.

**El problema:** los riders llegan en PDF, en fotos o en correos, y el backline se arma
copiando a mano a una hoja. Así es como falta la silla de la batería o la base del teclado.
**Lo que hace BackFlow:** lee el rider en el mismo celular, sin mandarlo a ningún servidor,
y lo convierte en una lista para revisar en la bodega y en la tarima. Cada pieza se marca
como lista, se le toma foto y se le deja una nota. Queda la evidencia de cómo salió y cómo llegó cada equipo.

Se usó en eventos reales: 2 festivales, unas 15 bandas y 168 equipos.

## Probarlo

- En vivo: `https://devmaiter.github.io/backflow-demo/`, que abre un festival de ejemplo
  con 3 bandas inventadas.
- En el PC: `python -m http.server 8000` en esta carpeta y abrir
  http://localhost:8000/lab-reels/.

## Qué hay aquí

- `lab-reels/`: la app. El código está en `src/`, y `armar.py` lo junta en `app.js`.
- `lab-reels/listas/`: las listas de un evento, en texto. Aquí solo hay ejemplos.
- `hoy/evento.json`: el evento que abre la app cuando se entra sin link.
- `sincronizar.py`: trae la última versión de la app desde el repositorio de trabajo (`python sincronizar.py`)
  y se detiene si encuentra un nombre, un contacto o una clave de verdad. Solo lo puede correr quien tenga ese repositorio.
- `lector/`: el lector de PDF, fotos (OCR) y Excel. Corre en el navegador con sus propios
  archivos; el rider no sale del celular.
- `reconocimiento-3d/vendor/`: Three.js, para los hologramas 3D de cada equipo.

Un evento propio se abre con
`lab-reels/?lista=listas/<archivo>.txt&doc=<nombre-del-evento>`.
Los chulos, las fotos y las notas se guardan en el celular, separados por evento.

## Notas

- Para abrir la página hace falta internet (todavía no hay modo sin conexión), y la letra se
  baja de Google Fonts. Ya abierta, leer un rider no usa la red.
- Este repo no trae fotos ni riders reales: las bandas de `listas/` son inventadas.
- `lab-reels/tablero.js` es el núcleo en Elm ya compilado. Su código fuente y el historial
  completo del desarrollo están en el repositorio de trabajo, que es privado porque tiene riders reales de clientes.

Hecho por [Julián (devmaiter)](https://github.com/devmaiter).
