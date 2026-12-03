# Criollo Play

Plataforma de 3 juegos tradicionales chilenos para el navegador (PC y celular). Es un trabajo universitario que incluye un backend propio.
Repositorio en GitHub: `Al-GG/Criollo_Play`. GitHub Pages publica la raíz: https://al-gg.github.io/Criollo_Play/ (portada), `/volantines/`, `/sapito/` y `/trompo/`.

## Estructura
- `index.html`: portada de Criollo Play, con una tarjeta por juego. Si se abre desde el backend, muestra el top 3 de cada juego.
- `volantines/`: juego 1, en 3D con three.js. Tiene su propio `CLAUDE.md` con su estructura y sus mecánicas.
- `sapito/`: juego 2, el juego de la rana (sapo), en 3D con three.js. Tiene su propio `CLAUDE.md`.
- `trompo/`: juego 3, el trompo en la troya, en 3D con three.js. Tiene su propio `CLAUDE.md`.
- `servidor/`: backend de puntajes compartido por los 3 juegos. Usa Node.js 22.13+ con `node:http` y `node:sqlite`, **sin dependencias npm**.
  - `npm start` (puerto 3000) sirve la API (`/api/...`) y **todo el repositorio**: la portada en `/` y cada juego en `/<juego>/`. Por eso, desde un juego, la API se pide como `/api/...`.
  - Cada juego se registra en `JUEGOS` de `servidor/servidor.js`, con sus campos, sus rangos y su fórmula. **El puntaje lo calcula el servidor**, y la fórmula que muestra el juego debe ser la misma.
  - `npm run prueba` corre las pruebas (`node:test`). `admin.bat` / `npm run admin` abre un menú para ver y borrar puntajes. Más detalles en `servidor/README.md`.
  - Es local: se entra desde el PC y desde la misma red Wi-Fi. Desde internet, solo con un túnel (Cloudflare).

## Reglas para todos los juegos
- Textos y comentarios en español (chileno).
- Cada juego vive en su carpeta, con rutas **relativas** (así funciona en `/<juego>/`, en GitHub Pages y con doble click). No tocar un juego al trabajar en otro.
- Debe funcionar en PC (teclado y mouse) y en celular (botones táctiles visibles solo en pantallas táctiles).
- Controles suaves: las entradas usan rampas graduales, nunca valores bruscos.
- Mantener todo simple: sin frameworks, sin build y sin npm en los juegos. Se abren con doble click (scripts clásicos, no módulos), y three.js va como copia local si se usa.
- Marca: el título de la ventana es "<Juego> · Criollo Play", con el logo de Criollo Play en pantalla (el volantín dieciochero `volantines/img/volantin.svg`).
- Puntajes: al terminar una partida, mandar los datos (no el puntaje) a `POST /api/puntajes` con `juego: '<clave>'`. Sin servidor (doble click o GitHub Pages), guardar en `localStorage` sin avisos, y mostrar el estado del servidor con un punto verde o rojo.
- Claves de `localStorage` con el prefijo del juego (`volantines.`, `sapito.`, `trompo.`). El nombre del jugador es compartido: `criolloplay.nombre`.

## Probar
- Con backend: `servidor/iniciar.bat` (o `npm start` en `servidor/`) y abrir http://localhost:3000.
- Prueba automática (Claude): Firefox headless (`firefox.exe -headless -no-remote -profile <dir> -screenshot out.png <url>`, ejecutar fuera del sandbox). Trabajar sobre una copia en el scratchpad. Cerrar solo los procesos de prueba (PowerShell: `Get-CimInstance Win32_Process` filtrando `CommandLine`), nunca todos los Firefox ni todos los `node.exe`.
- Commit y push solo cuando el usuario lo pida.
