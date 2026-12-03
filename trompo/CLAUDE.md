# Trompo

Juego 3 de **Criollo Play** (ver `../CLAUDE.md` para las reglas generales y el backend). Las rutas de este archivo son relativas a `trompo/`.
Es un juego 3D con three.js (copia local en `js/lib/three.js`, sin build ni npm) y funciona sin internet. El título de la ventana es "Trompo · Criollo Play", con el logo de Criollo Play (`#brand`, que enlaza a la portada `../`).

## Estructura
- `index.html`: HUD, barras de fuerza y puntería, botones, panel de fin de partida y el cargador de scripts.
- `js/*.js` son **scripts clásicos (no módulos)** que comparten variables globales. El orden de carga importa:
  `lib/three.js` → `escena` (render, cámaras, luces, hora del día, el patio con la troya) → `trompo` (modelo, tapitas, lanzamiento, tirón y física del baile) → `personaje` (el que lanza) → `controles` (apuntar, cargar, tirón, táctil) → `puntajes` (partida de 10 tiros y ranking) → `main` (ciclo `loop()`).
- `css/estilos.css`: estilos (los mismos del Sapito, con lo propio del trompo al final). `img/trompo.svg`: ícono de la pestaña.
- No declarar globales con nombres reservados del navegador (`top`, `name`, `status`, etc.) ni repetir nombres entre archivos.

## Reglas de juego
- La **troya**: círculo rayado en la tierra de radio `CIRCLE_R` (0,6 m), centrado en el origen. Se lanza desde la raya `RAYA_Z`, a 2,5 m del centro (no hay medida oficial: tradicionalmente se lanza desde cerca, a un par de pasos). Adentro hay `N_TAPITAS` = 8 tapitas de bebida (`placeTapitas`, al azar sin juntarse).
- Partida de **10 tiros** (`TIROS_POR_PARTIDA`). Puntaje = tapitas fuera de la troya × 50 + segundos bailando × 5 (`PUNTOS`, `roundPoints`; **debe ser igual** a `JUEGOS.trompo.puntaje` en `../servidor/servidor.js`). Las tapitas se cuentan según dónde están al final (`tapaAfuera`); los segundos son la suma de lo que bailó cada trompo, en enteros (`round.segundos`, tope 400).
- Termina cuando se lanzaron los 10, el último trompo se cayó y las tapitas quedaron quietas (`END_SETTLE`).
- Se puede cargar el siguiente tiro con el trompo bailando: al lanzar, el anterior se recoge (deja de sumar segundos). Hay uno solo en juego (`tr`).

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
- Cámaras (`CAMS`, C o 🎥 rota con `CAM_ORDEN`): juego (detrás y a la izquierda del que lanza, para que no tape la troya), siguiendo al trompo (`cerca`, se mueve en `updateCercaCam`) y desde arriba. Antes del primer tiro y al terminar se usa la panorámica (`vista`).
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
