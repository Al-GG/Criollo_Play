# Volantines

Juego 3D de elevar volantines hecho con three.js (copia local en `js/lib/three.js`, sin build ni npm). Funciona sin internet, salvo el multijugador.
Es el juego 1 de **Criollo Play** (ver `../CLAUDE.md` para las reglas generales y el backend). Las rutas de este archivo son relativas a `volantines/`. El título de la ventana es "Volantines · Criollo Play", con el logo en pantalla (`#brand`, y grande en el selector).

## Estructura
- `index.html`: HUD, botones y el cargador. El cargador trae `js/lib/three.js` (deja `window.THREE`) y luego los scripts de `js/` **en orden**.
- `js/*.js` son **scripts clásicos (no módulos)** que comparten variables globales; así el juego se abre con doble click, sin servidor. El orden de carga importa: un archivo solo puede usar al cargar lo definido en archivos anteriores (en tiempo de juego todo está disponible).
- Orden: `base` (atajos) → `rivales` (personalidades, grupo, IA) → `escenarios` (renderer, biomas, cielo, terreno, ambiente) → `personaje` → `volantin` (tipos, forma, física, giros) → `estado` (variables compartidas, crea jugador y rivales) → `viento` → `controles` (teclado/táctil, selector) → `comision` (cruce de hilos, cola, hilo) → `red` (multijugador) → `puntajes` (partida de 3 min y ranking) → `main` (dibujo por cuadro y ciclo `loop()`).
- `css/estilos.css`: estilos.
- `img/volantin.svg`: volantín dieciochero, ícono de la pestaña y logo de Criollo Play.
- No declarar globales con nombres reservados del navegador (`top`, `name`, `status`, etc.) ni repetir nombres entre archivos.

## Reglas
- Textos del juego y comentarios en español (chileno).
- Controles siempre suaves: toda entrada (tirar, dar hilo, dirigir) usa rampa gradual, nunca valores bruscos.
- Debe funcionar en PC (teclado/mouse) y celular (botones táctiles, solo visibles en pantallas táctiles).
- Mantener todo simple: sin frameworks. three.js va en `js/lib/three.js` (r160 convertido a script clásico que deja `window.THREE`; no editar a mano). PeerJS se carga por CDN solo al usar el multijugador. El backend no usa paquetes de npm.

## Mecánicas actuales
- Física del volantín: arrastre + sustentación según el viento relativo; el hilo es una restricción de largo.
- Viento cambia de tipo cada 10 s (`WIND_TYPES`) y es más fuerte en altura. Rayas blancas lo muestran.
- Personaje articulado; el hilo sale de su mano derecha.
- Ambiente: hora del día al azar (`TIMES`: mañana, mediodía, atardecer; `?hora=atardecer` la fuerza), banderas chilenas de Fiestas Patrias flameando con el viento (solo hacia adelante), bandadas de pájaros, y un barco en el horizonte en escenarios con mar.
- Escenarios (`BIOMES`): campo, bosque, desierto, playa, ciudad, cerros. Uno al azar por partida (sin repetir el anterior); `?escenario=playa` lo fuerza y la tecla E cambia. El área de juego (radio ~35 m alrededor de z=-15) siempre queda plana.
- Jugador y rivales comparten la misma física (`createFlyer` / `stepFlyer`); rivales con IA (`aiThink`). En cada partida salen 3 o 4 rivales al azar de `RIVAL_POOL`, en posiciones al azar cercanas (`RIVAL_SPOT`, separados al menos 4,5 m).
- Rivales: primero suben a 30-40 m y luego juegan según su personalidad (`STYLES`: rápido, pícaro, defensivo). Siempre elevan los 3; al azar 1 o 2 (máx. `MAX_ATTACKERS`) van a tu altura a atacarte.
- Tipos de volantín (`KITE_TYPES`): ñecla, volantín, chonchón, pavo; cada uno con su física, resistencia de hilo, fuerza de corte y forma. El jugador elige al empezar (tecla V o botón 🪁 para cambiar); los rivales reciben uno al azar. `PLAYER_CAN_PICK = false` desactiva el selector.
- Mouse (como en el Sapito y el Trompo): mantener el click tira; arrastrando mientras se mantiene, a los lados dirige (como A/D) y hacia arriba da hilo (como S, deja de tirar); hacia abajo sigue tirando. Proporcional al arrastre (`dragEje`: zona muerta `DRAG_DEAD`, a fondo con `DRAG_FULL` px) y pasa por las mismas rampas. `mouseMando()` lo entrega a `loop()` en js/main.js. Mientras se arrastra aparece un mando chico (`#mando`) donde se apretó.
- Botones táctiles (`setTouchUI` en js/controles.js): siguen al último control usado. Tocar la pantalla los muestra; mover el mouse (más de 3 px) o apretar una tecla los esconde, suelta las teclas que quedaran apretadas y cambia el texto del mensaje de inicio. También cambian si el navegador pasa de modo celular a PC (`matchMedia("(pointer: coarse)")`).
- Comisión: si dos hilos se cruzan quedan enredados; tirar o dar hilo "serrucha" y daña el hilo del otro hasta cortarlo.
- Partida y ranking (`js/puntajes.js`): partidas de 3 min (`ROUND_TIME`, el tiempo corre desde el primer tirón). Puntaje = comisiones×100 + altura máx.×2 − cortes×25 (`roundPoints`; **debe ser igual** a `JUEGOS.volantines.puntaje` en `../servidor/servidor.js`, que es quien lo calcula de verdad). Al terminar, panel `#fin` con nombre y ranking; botón 🏆 o tecla T. Si el juego se abre desde el servidor (http y no github.io) usa su API (`/api/puntajes`); si no (doble click, GitHub Pages, servidor caído) guarda los récords en `localStorage` sin mostrar avisos. Un punto en el botón 🏆 (`#rankDot`) indica el estado del servidor: verde conectado, rojo sin servidor (se revisa cada 15 s). `RANK_SERVER` fija otra dirección del backend.
- Multijugador (`js/red.js`, PeerJS): botón 👥 o tecla M. El anfitrión crea la sala (código VOLA-1234) y manda: viento, rivales IA y cortes. Cada invitado simula su propio volantín y envía su estado (~20/s); el anfitrión envía todo (~15/s). Unirse recarga la página con `?unirse=1234`. El código lleva el escenario y la hora del anfitrión (código % 18 = escenario × 3 + hora, `SALA_COMBO` en js/escenarios.js), así el invitado carga lo mismo de entrada: recargar y reconectarse al tiro a veces fallaba (quedaba en "Conectando..."). Queda de respaldo la recarga con `?escenario=...&hora=...` si el anfitrión avisa otro lugar. El invitado reintenta la conexión hasta 4 veces si falla o no responde en 9 s. Cada invitado toma el lugar de un rival IA. Los volantineros que llegan por la red tienen `f.remote = true` (no se simulan localmente).

## Probar
- PC: abrir `index.html` con doble click (no necesita internet, salvo para el multijugador).
- Con ranking o en celular: `../servidor/iniciar.bat` y entrar a `http://localhost:3000/volantines/` (o a `http://IP-DEL-PC:3000/volantines/` desde la misma red).
- Prueba automática (Claude): Firefox headless (`firefox.exe -headless -no-remote -profile <dir> -screenshot out.png file:///...`, requiere ejecutar fuera del sandbox). Para ver la escena 3D: copiar el proyecto, poner `preserveDrawingBuffer: true` en `js/escenarios.js`, simular N cuadros con `loop()` en `js/main.js` y volcar `renderer.domElement.toDataURL()` a un `<img>`.
- Prueba de multijugador (Claude): dos Firefox headless con perfiles distintos (anfitrión con código fijo + invitado con `?unirse=`); cada uno descarga un informe de texto y una foto del canvas a su carpeta (prefs `browser.download.dir`). Cerrar solo esos procesos por perfil (PowerShell: `Get-CimInstance Win32_Process` filtrando `CommandLine` por la carpeta del perfil; `wmic` no existe en Windows 11), nunca todos los Firefox.
- Prueba del ranking (Claude): iniciar el backend en una copia (`PUERTO=3997`) y abrir el juego desde `http://localhost:3997/volantines/`. Al simular cuadros con `loop()`, anular `requestAnimationFrame` mientras tanto (cada `loop()` agenda otro cuadro y se acumulan). Detener después los `node.exe` de prueba.
