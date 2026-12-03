# Trompo

Juego 3 de **Criollo Play** (ver `../CLAUDE.md` para las reglas generales y el backend). Las rutas de este archivo son relativas a `trompo/`.
Es un juego 3D con three.js (copia local en `js/lib/three.js`, sin build ni npm) y funciona sin internet. El título de la ventana es "Trompo · Criollo Play", con el logo de Criollo Play (`#brand`, que enlaza a la portada `../`).

## Estructura
- `index.html`: HUD, barras de fuerza y puntería, botones, panel de fin de partida y el cargador de scripts.
- `js/*.js` son **scripts clásicos (no módulos)** que comparten variables globales. El orden de carga importa:
  `lib/three.js` → `escena` (render, cámaras, luces, hora del día, el patio con la troya) → `trompo` (modelo, tapitas, lanzamiento, tirón y física del baile) → `personaje` (el que lanza) → `controles` (apuntar, cargar, tirón, táctil) → `puntajes` (partida de 10 tiros y ranking) → `partido` (modos, el rival, rondas y sus puntos, marcador) → `main` (ciclo `loop()`).
- `css/estilos.css`: estilos (los mismos del Sapito, con lo propio del trompo al final). `img/trompo.svg`: ícono de la pestaña.
- No declarar globales con nombres reservados del navegador (`top`, `name`, `status`, etc.) ni repetir nombres entre archivos.

## Reglas de juego
- La **troya**: círculo rayado en la tierra de radio `CIRCLE_R` (0,6 m), centrado en el origen. Se lanza desde la raya `RAYA_Z`, a 2,5 m del centro (no hay medida oficial: tradicionalmente se lanza desde cerca, a un par de pasos). Adentro hay `N_TAPITAS` = 8 tapitas de bebida (`placeTapitas`, al azar sin juntarse).
- Partida de **10 tiros** (`TIROS_POR_PARTIDA`). Puntaje = tapitas fuera de la troya × 50 + segundos bailando × 5 (`PUNTOS`, `roundPoints`; **debe ser igual** a `JUEGOS.trompo.puntaje` en `../servidor/servidor.js`). Las tapitas se cuentan según dónde están al final (`tapaAfuera`); los segundos son la suma de lo que bailó cada trompo, en enteros (`round.segundos`, tope 400).
- Termina cuando se lanzaron los 10, el último trompo se cayó y las tapitas quedaron quietas (`END_SETTLE`).
- Se puede cargar el siguiente tiro con el trompo bailando: al lanzar, el anterior se recoge (deja de sumar segundos). Hay uno solo en juego (`tr`).

## Partido contra un rival (`js/partido.js`)
- Al entrar se elige en `#modo`: **Práctica** (la partida de 10 tiros de arriba, con ranking) o **Partido** contra un rival de la compu (`RIVALES`; el del partido en curso es `RIVAL`): **el Pato** (fácil: pulso malo, tirón casi nunca bueno, le tira más a las tapitas y su trompo tambalea mucho), **Don Beto** (normal) y **el Campeón** (difícil, con chupalla: buen pulso, buen tirón y casi siempre va por tu trompo). Cada uno tiene su pulso (`errDist`, `errAim`), cuánto busca el quiño (`quino`), su tirón (`tiron`: perfecto, bueno y a destiempo) y cómo baila su trompo (`baile`). Medido en 4 rondas contra un jugador parejo: el Pato ~95 pts, Don Beto ~235, el Campeón ~445. R o ↻ vuelven al menú. En partido no hay ranking.
- `RONDAS` = 10. En cada ronda tiran los dos, un tiro cada uno. Tú tiras cuando quieras (`puedeTirarJugador`). Él decide al azar, sin avisar (`match.orden`): `antes` (tira a los 0,9-2,5 s; si te adelantas antes de que empiece a cargar, pasa a `despues`), `despues` (tira 0,6-1,8 s después de que cae el tuyo, para apuntarle) o `juntos` (levanta el brazo cuando tú cargas, `rivalCarga = ctl.power`, y suelta cuando tú sueltas; si demoras más de 7 s, tira igual).
- Cuando tu trompo se cae, al suyo le quedan 1 a 3 s (`match.rivalMuere`): se le baja el giro y tambalea hasta caerse. Así no hay que esperarlo. La ronda termina cuando los dos se cayeron y las tapitas quedaron quietas; ahí se suman los segundos y se recogen. Las tapitas siguen entre rondas.
- El rival se para en cualquier parte alrededor de la troya, a la misma distancia que tu mano (`ubicarRival`, al azar al empezar el partido y el mismo para todas las rondas, a más de 70° de ti). Diestro o zurdo se sortea por partido (`match.zurdo`): el zurdo tiene el muñeco en espejo y su trompo gira al revés (`trR.s = -1`). Su trompo es verde y amarillo (`trompoMatRival`).
- Puntería del rival (`rivalLanza`): si tu trompo está bailando, el 70% de las veces le tira encima (quiño); si no, a una tapita que siga adentro. Error: el mismo pulso del jugador más `errDist`/`errAim`. Su tirón se sortea como el de una persona (15% perfecto, 30% bueno, 35% a destiempo, 20% sin tirón), para que no quede siempre derecho. Además su trompo no se "duerme" como el tuyo (`ladeo`, `endereza`, `roce` en `trR`): cae más ladeado, se endereza a un 30% de la velocidad y pierde giro un 35% más rápido; se le ve tambalear (inclinación media ~23°, baila ~6,6 s en promedio).
- Puntos (`PTS_PARTIDO`, vienen de `alEvento` en js/trompo.js): tapita sacada de la troya 50 (para el último trompo que la tocó; cada tapita se gana una sola vez, `ganada`), segundo bailando 5, quiño 100 (caer encima del trompo del otro), tumbarlo 75 (se cae antes de 1,5 s de tu golpe y el tuyo sigue bailando), sacarlo de la troya 50 (estaba adentro, `T.dentro`, y un golpe tuyo lo sacó, bailando o tirado). Marcador arriba a la derecha (`#marcador`); al final, panel con la tabla y Revancha / Cambiar modo.

## Varios trompos y sus choques (`js/trompo.js`)
- Cada trompo es un objeto (`nuevoTrompo(dueno, s)`): `tr` es el tuyo y `trR` el del rival (js/partido.js lo agrega a `trompos`). `s` = sentido de giro (+1 / −1): la precesión, el caminar y el escupir tapitas van para ese lado.
- Trompo contra trompo (`chocaTrompos`): chocan por la parte ancha (`CUERPO_R` a la altura `CUERPO_H` del eje, corrida según lo ladeado). La velocidad con que se rozan es |s₁w₁ + s₂w₂|·R: si giran para el mismo lado se rozan fuerte y salen rebotando ("¡Chispazo!"); si giran al revés casi no rebotan, pero se pasan giro. Cada choque les quita giro y los ladea, más al que gira lento.
- Quiño (`aterriza`): si un trompo cae a menos de 6 cm del cuerpo de otro, a ese le quita la mitad del giro y lo ladea mucho (casi seguro se cae).

## El lanzamiento y el tirón (`js/trompo.js`)
- Fuerza = distancia (`DIST_MIN`..`DIST_MAX`: la troya queda entre el 25% y el 75% de la barra, el centro al 50%; así las tapitas cercanas no exigen soltar apenas se aprieta), puntería hasta ±`AIM_MAX`. Pulso: `ERR_DIST`, `ERR_AIM`. Vuela en parábola desde `HAND` en `tr.T` segundos, de punta hacia adelante, y se endereza al bajar.
- **El tirón**: hay que volver a apretar justo cuando toca el suelo (un anillo en el suelo se cierra hasta ese momento y aparece "¡Tirón!"). `calidadTiron`: ±`TIRON_PERFECTO` = perfecto (q=1), hasta `TIRON_BUENO` = bueno, si no "muy pronto"/"tarde" (q≈0,3) o "sin tirón" (q=0,12). Hasta `TIRON_VENTANA` después de caer, apretar cuenta como intento de tirón (así un toque tarde no lanza otro trompo). La calidad da el giro inicial `w` = 30 + 90·q rad/s y la inclinación `theta`. Con mal tirón, a veces cae de lado y no baila.
- **Quiñe**: si cae encima de una tapita, la púa la manda lejos (salta y rueda).
- Un toque corto no lanza: hay que cargar al menos 0,08 de fuerza.

## Física del baile
- Estados de `tr.estado`: `vuelo` → `baila` → `cae` → `tendido` (o `nada`).
- El giro se gasta: dw/dt = −(`W_ROCE`[0] + `W_ROCE`[1]·w). Con buen tirón baila ~14-15 s; sin tirón, 0-5 s.
- Sobre `W_CRIT` se endereza solo (y si casi no se ladea con mucho giro, "¡Se durmió!"); bajo `W_CRIT` se ladea cada vez más rápido hasta `THETA_CAE` y se cae. Tendido queda a `THETA_TENDIDO` (calculado con el perfil para que no se entierre) y rueda en círculo alrededor de la púa hasta parar.
- Precesión: el eje da vueltas a `PRECESION / w` rad/s (más rápido mientras menos gira). La púa corre de lado según lo ladeado (`CAMINA`): el trompo camina en círculos. Al caer sigue corriendo un poco hacia adelante (30% de la velocidad del vuelo, ~40 cm). Nutación: un temblor chico solo visual.
- Choques con las tapitas (`chocaTapitas`): la parte baja del cuerpo (`CONTACTO_R`) las empuja y el giro las escupe de lado (∝ w): con buen giro salen lejos. Cada choque le quita giro y lo ladea un poco. Las tapitas se frenan con roce, chocan entre ellas y no salen del patio.

## Personaje y cámaras
- `js/personaje.js`: el muñeco articulado de Volantines y el Sapito, con un trompo en la mano (`enMano`). Al cargar sube el brazo por detrás de la cabeza; al soltar lo baja de golpe (`personajeLanzo`). Un instante se ve el cordel saliendo de la mano (`handWorld`). En la cámara de juego (detrás del hombro) se ve medio transparente (`PERSONAJE_ALFA`, cambia de a poco en `updateTransparencia`); el trompo de la mano no, porque usa el material de todos los trompos.
- Cámaras (`CAMS`, C o 🎥 rota con `CAM_ORDEN`): juego (detrás y a la izquierda del que lanza, para que no tape la troya; si tu trompo queda lejos de la troya se aleja y sube hasta ALEJAR_MAX m para que se vea, se queda así mientras algún trompo gire y después vuelve despacio: `updateCamJuego` en js/main.js; la de arriba hace lo mismo: sube y se corre hacia el trompo), siguiendo al trompo (`cerca`, se mueve en `updateCercaCam`; en el partido, con esta cámara, hay siempre un cuadro chico `#pip` que muestra al otro (al que no sigue la cámara grande): parte mirando la troya como tu cámara (también mientras su trompo va en el aire), se centra en su trompo cuando cae al suelo y, cuando termina de caerse, vuelve a la vista de la troya; se dibuja con scissor en `renderPip`, y tocarlo intercambia las vistas, `pipCambio`. En PC va abajo a la izquierda; en celular, debajo del HUD) y desde arriba. Antes del primer tiro y al terminar se usa la panorámica (`vista`).
- Escena (`js/escena.js`): patio de tierra de pueblo con pared de adobe encalada, tejas, el almacén, pimientos, una banca, tarros con flores y pasto en las orillas. Hora al azar (`HORAS`: día o tarde; `?hora=tarde` la fuerza).

## Controles
- Mantener ESPACIO, el click o "Lanzar" carga la fuerza (la barra sube y baja, `POWER_RATE`); soltar lanza. Apretar otra vez al caer = tirón.
- A/D, flechas o ◀ ▶ apuntan con rampa (`AIM_RAMP`); también arrastrando el mouse o el dedo mientras se carga (`dragAim`). Después de cada tiro la puntería vuelve sola al centro.
- El primer click / tecla solo cierra el mensaje de inicio (`ctl.ready`). Después del tirón hay que soltar antes de cargar otra vez (`ctl.soltar`).
- C cámara, R nueva partida, T puntajes. Botones táctiles con `setTouchUI` (siguen al último control usado), igual que en el Sapito.

## Probar
- Doble click en `index.html`. Para jugar con ranking: `../servidor/iniciar.bat` y abrir `http://localhost:3000/trompo/`.
- Prueba de física (Claude): en una copia, llamar `launchTrompo(fuerza, punteria)`, marcar `tr.tiron` cerca de `tr.T` y avanzar con `updateTrompo(1/60)` hasta que `tr.estado === 'tendido'`. Ver `tr.baile`, `roundData()`.
- Prueba de una partida (Claude): servidor de prueba en node que sirve la copia y recibe informes por POST, y un `probe.js` que manda `KeyboardEvent` de ESPACIO/A/D (cargar, soltar, tirón) y fotos del canvas (`preserveDrawingBuffer: true` en la copia).
