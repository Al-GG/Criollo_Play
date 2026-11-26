# Sapito (juego de la rana)

Juego 2 de **Criollo Play** (ver `../CLAUDE.md` para las reglas generales y el backend). Las rutas de este archivo son relativas a `sapito/`.
Es un juego 3D con three.js (copia local en `js/lib/three.js`, sin build ni npm) y funciona sin internet. El título de la ventana es "Sapito · Criollo Play", con el logo de Criollo Play (`#brand`, que enlaza a la portada `../`).

## Estructura
- `index.html`: HUD, barra de fuerza, botones, panel de fin de partida y el cargador de scripts.
- `js/*.js` son **scripts clásicos (no módulos)** que comparten variables globales. El orden de carga importa:
  `lib/three.js` → `escena` (escenario que toca, render, cámaras, luces, suelo y cancha, viento visual) → `lugares` (arma el lugar: fonda, patio de campo, caleta o Chiloé; de noche agrega farol y guirnaldas) → `mesa` (medidas, agujeros, rana, molino, puentes) → `tejo` (lanzamiento y física) → `controles` (apuntar, cargar fuerza, táctil) → `puntajes` (partida de 10 tejos y ranking) → `partido` (modos, turnos, rival de la compu, marcador) → `main` (ciclo `loop()`).
- `css/estilos.css`: estilos. `img/sapito.svg`: ícono de la pestaña.
- No declarar globales con nombres reservados del navegador (`top`, `name`, `status`, etc.) ni repetir nombres entre archivos.

## Reglas de juego (las tradicionales)
- Mesa (`MESA`): cajón de 55 × 55 cm a 85 cm de altura, a 3,25 m de la raya de lanzamiento (`RAYA_Z`). Tiene barandas bajas a los costados (8 cm) y atrás (10 cm), con el frente abierto (`WALLS`): el tejo rebota en ellas. Tiene 9 lugares (`HOLES` + la rana):
  - Rana al centro (boca `MOUTH`): **50** puntos.
  - Molino delante de la rana: **25** puntos.
  - Dos puentes en las esquinas delanteras: **10** puntos.
  - Cinco agujeros (a los lados y atrás): **5** puntos.
- La rana es de bronce con pátina (`frogTex`): cuerpo sentado, panza de bronce gastado, cabeza ancha, boca abierta pintada con fondo hondo y lengua, ojos saltones dorados que pestañean, buche que respira y patas con dedos. Al embocarle, se traga el tejo con un saltito (`frogGulp`, llamado desde `enterHole`). Es solo dibujo: la física usa `MOUTH` y `FROG_SPHERES`, que no cambian.
- Escenarios (`ESCENARIOS` en js/escena.js; se arman en js/lugares.js): **fonda** (ramada, banderines, bandera, pasto y arbustos), **campo** (patio con casa de adobe, corredor de tejas, parrón con uvas, horno de barro y gallinas que caminan y picotean detrás de la mesa), **caleta** (arena, tablas bajo la mesa hasta `canchaHasta`, botes de colores, redes, el mar con olas y espuma, gaviotas) y **chiloe** (iglesia de madera con tejuelas, palafitos de colores sobre el agua, cerco de madera, chilcos y ovejas que pastan detrás de la mesa; cielo nublado). Uno al azar por partida sin repetir el anterior (`sapito.ultimoEscenario`); `?escenario=caleta` lo fuerza; la tecla E o 🗺 pasa al siguiente (recarga). Cada lugar agrega lo que se mueve a `AMBIENTE`.
  - Desde la raya solo se ve el fondo hasta ~1 m de alto detrás de la mesa (la cámara mira hacia abajo): los detalles que importan van bajos y cerca (gallinas, ampolletas sobre los arbustos, el mar cerca). Para lucir el lugar hay una cámara panorámica (`CAMS.vista`, por escenario `ESC.vista`) que se usa con el menú abierto y al terminar la partida (`camWanted`).
  - Momento del día (`HORAS` en js/escena.js): **día**, **tarde** (sol bajo y naranjo) o **noche** (cielo oscuro; `addNightLights` pone un farol sobre la mesa, faroles y una guirnalda baja de ampolletas, y en la fonda también guirnaldas en la ramada). Al azar en cada partida; `?hora=noche` lo fuerza. `LUZ` mezcla los colores del lugar con los de la hora. El HUD muestra lugar · zona · hora.
  - Arena (caleta): el tejo que cae al suelo fuera de las tablas se entierra: no rebota y casi no desliza (`enArena`, `SAND_MU`).
- Pasto en 3D (`InstancedMesh` de matas, ~8.000) alrededor de la cancha y tapando su borde; fila de arbustos con florcitas frente a la ramada. Ambos se mecen con un viento **solo visual** (`windMaterial` agrega el vaivén en el shader con ráfagas que pasan como ondas; `windU.uTime` se actualiza en `updateAmbience`). Ese viento no tiene que ver con el aire que empuja al tejo.
- Aspecto: la cubierta no lleva números pintados; los puntajes flotan sobre cada agujero y sobre la rana como números semitransparentes que miran a la cámara (`pointsLabel`, sprites). El frente del cajón lleva el logo de Criollo Play pintado (`drawKiteLogo` dibuja el volantín en canvas: no se carga el SVG porque con doble click el navegador no deja usarlo como textura).
- La partida es de **10 tejos** (`TEJOS_POR_PARTIDA`), de corrido: sin mensajes entre tiros y se puede lanzar aunque el anterior se siga moviendo (pausa mínima `THROW_GAP`). Termina cuando se lanzaron los 10 y todo quedó quieto `END_SETTLE` segundos. El puntaje se calcula **según dónde está cada tejo** (`roundData`): si un tejo empuja a otro a un agujero, cuenta. El puntaje es la suma (`roundPoints`; **debe ser igual** a `JUEGOS.sapito.puntaje` en `../servidor/servidor.js`). El tejo que queda en la mesa o en el suelo vale 0.

## Modos (`js/partido.js`)
- Al entrar se elige en `#modo`: **Práctica** (10 tejos, entra al ranking) o **Partido** contra un rival de la compu: `TURNOS` = 3 turnos de 10 tejos, intercalados (tú, rival, tú, rival…). Gana el que suma más. R o ↻ vuelve a este menú.
- `match` guarda el modo, los jugadores (`players[i].turns` = puntos por turno), el turno y quién tira (`idx`). Fases: `jugando` → `cambio` (aviso 2,2 s, se retiran los tejos) → … → `fin` (panel con tabla por turno, Revancha / Cambiar modo). En partido no hay ranking (el backend espera 10 tejos).
- Al terminar sus 10 tejos, `endRound` (puntajes.js) llama a `partidoTurnEnd`. Durante el turno del rival, `updateControls` no hace nada (`isHumanTurn`).
- Rivales (`RIVALES`): la Tía Juanita (fácil, ~30 pts por turno), Don Lucho (normal, ~65) y el Campeón (difícil, ~95). Apuntan con `RIVAL_TARGETS` (fuerza y puntería para cada lugar, **calibrado con la física sin pulso ni aire**: si se cambia la física, recalibrar) más su error (`errP`, `errAim`) y eligen a qué tirar según `quiere`. Además les afecta el mismo pulso y aire que al jugador. Apuntan y cargan a la vista (mueven `ctl.aim` y `ctl.power`), y sus tejos son de bronce (`rivalTejoMat`).
- Marcador (`#marcador`): en partido reemplaza al logo de arriba a la derecha (`body.partido`).
- Multijugador (pendiente): el rival será el otro jugador; solo hay que reemplazar `rivalThink` por los tiros que lleguen por la red.

## Controles
- Mantener ESPACIO, el click o el botón "Lanzar" carga la fuerza: la barra sube y baja (`POWER_RATE`). Al soltar, se lanza.
- Al empezar una partida sale el mensaje de inicio: el primer click / ESPACIO / toque solo lo cierra (`ctl.ready`); recién después de soltar se puede cargar. Así no sale un tiro sin querer al hacer click para empezar.
- A/D, flechas o ◀ ▶ apuntan con rampa suave (`AIM_RAMP`), hasta ±6° (`AIM_MAX`). Con el mouse o el dedo: mientras se mantiene apretado para cargar, arrastrar a la derecha o izquierda apunta igual que la tecla (`dragAim`: zona muerta `DRAG_DEAD`, a fondo con `DRAG_FULL` px desde donde se apretó; pasa por la misma rampa). Después de cada tiro la puntería vuelve sola y suave al centro (`AIM_RETURN`, ~1 s); si el jugador apunta mientras vuelve, deja de volver. La barra de puntería (`#aimBar`) se llena desde el centro hacia ese lado, con un degradado de verde a rojo según qué tan lejos se apunta (igual que la de fuerza). En el suelo hay además una línea que muestra solo la dirección, no dónde cae.
- C cambia de cámara (`CAMS`: jugador / mesa), R empieza una nueva partida y T abre los puntajes.
- Botones táctiles (`setTouchUI`): siguen al último control usado. Tocar la pantalla los muestra; mover el mouse (más de 3 px) o apretar una tecla los esconde (y suelta las teclas que quedaran apretadas). También cambian si el navegador pasa de modo celular a PC (`matchMedia("(pointer: coarse)")`).

## Física del tejo (`js/tejo.js`)
- Sale de la mano (`RELEASE`) en globo a 34° (`ELEV`), con velocidad entre `V_MIN` y `V_MAX` según la fuerza. La mesa queda más o menos entre el 41% y el 63% de la barra. Cada tiro tiene un pequeño error al azar, el pulso (`ERR_POWER`, `ERR_YAW`, `ERR_ELEV`, `ERR_HAND`), y en vuelo lo empuja un **aire** imperceptible que cambia de a poco (`aireAt`, suma de senos lentos, máx. `AIRE_MAX` m/s²). Medido: el mismo tiro exacto varía ±1,4 cm de lado y ±2,9 cm de alto al pasar el borde de la mesa. Así ningún tiro es igual.
- Se simula con 10 pasos por cuadro. El tejo entra a la boca si cruza el plano de la boca dentro de la elipse. Rebota en la rana (`collideFrog`): cabeza, cuerpo y patas como esferas (`FROG_SPHERES`; las patas con más rebote, `e`) y los brazos como cápsulas (`FROG_CAPSULES`); si queda casi quieto apoyado sobre ella (entre un pie y el cuerpo), se da por detenido (`tj.slow`). También rebota en las aspas del molino (que giran: `molinoAngle`), en el tablero de los puentes (que tapa la parte de atrás del agujero), en las barandas (`collideWalls`: cajas, rebote `WALL_E`; si queda sobre el borde se ladea y cae) y en los costados del cajón. Tope de seguridad: ningún tejo se mueve más de 8 s.
- Al caer en la cubierta: si está dentro de un agujero, entra; si no, pega seco (pierde el 70% de la velocidad horizontal) y desliza con roce (`SURF_MU`). Deslizando también puede entrar a un agujero o caerse por el borde.
- Giro (`tj.q` orientación, `tj.w` velocidad de giro): cada choque llama `kickSpin` (eje = normal del choque × velocidad, fuerza `SPIN_HIT`, tope `SPIN_MAX`). Si cae a la madera ladeado más de `EDGE_TILT` (25°), cae de canto: rebota de lado hacia la punta baja y se endereza un poco. Apoyado se asienta hasta quedar plano. Al caerse por el borde de la mesa se va de punta.
- Los tejos quedan donde cayeron: en la mesa, en el suelo o **a la vista dentro del agujero** (apilados si caen varios en el mismo). Solo el de la rana desaparece (se lo tragó).
- Choques entre tejos (`collideTejos`, rebote `TT_E`): de lado se reparten el golpe (misma masa) y uno puede caer encima de otro (`landOn`). Un tejo quieto que recibe un golpe se despierta (`wake`) y vuelve a deslizar. La física avanza todos los tejos juntos, paso a paso (`stepTejos`).
- `tj.result` queda en `rana`, `molino`, `puente`, `agujero`, `mesa` o `suelo` (`null` mientras se mueve). `onTejoDone(tj)` se llama cuando un tejo para o entra.

## Probar
- Doble click en `index.html`. Para jugar con ranking: `../servidor/iniciar.bat` y abrir `http://localhost:3000/sapito/`.
- Prueba de física (Claude): en una copia, anular `requestAnimationFrame`, fijar `Math.random = () => 0.5`, lanzar con `launchTejo(fuerza, punteria)` y avanzar con `stepTejos(1/120, 10)` hasta que termine. Así se puede barrer una grilla de tiros.
- Para ver la escena: `preserveDrawingBuffer: true` en `js/escena.js` y volcar `renderer.domElement.toDataURL()` a un `<img>`.
