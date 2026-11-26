# Sapito · Criollo Play 🐸

Segundo juego de [**Criollo Play**](../README.md): **el juego de la rana** (o del sapo), clásico de las fondas y ramadas. En una mesa de madera con agujeros y una rana de bronce con la boca abierta, tienes 10 tejos para sumar la mayor cantidad de puntos.

**Jugar en línea:** https://al-gg.github.io/Criollo_Play/sapito/

## Puntaje

| Dónde entra el tejo | Puntos |
|---|---|
| 🐸 Boca de la rana | 50 |
| Molino (delante de la rana, con aspas que giran) | 25 |
| Puentes (esquinas delanteras) | 10 |
| Agujeros (los otros cinco) | 5 |
| Queda en la mesa o cae al suelo | 0 |

Hay dos modos: **Práctica** (10 tejos, tu puntaje entra al ranking) y **Partido** contra un rival: 3 turnos de 10 tejos intercalados (tú, el rival, tú, el rival…), y gana el que suma más. Hay tres rivales: la Tía Juanita (fácil), Don Lucho (normal) y el Campeón (difícil). Durante el partido, arriba a la derecha va el marcador.

**Con un amigo, en línea:** en el menú, uno aprieta **Crear sala** y le pasa el código (por ejemplo `SAPO-4821`) al otro, que lo escribe y aprieta **Unirse**. Juegan el mismo partido de 3 turnos, cada uno desde su PC o celular, en el mismo lugar y a la misma hora del día. Mientras uno tira, el otro ve sus tejos en vivo. Necesita internet: usa PeerJS (WebRTC), y los navegadores se conectan directo entre sí.

Cada turno de 10 tejos se juega de corrido, sin pausas. Los tejos quedan donde cayeron y **los nuevos pueden chocar a los anteriores**: si empujas un tejo de la mesa a un agujero, también cuenta. Al terminar, escribes tu nombre y entras al ranking.

## Controles

| Acción | PC | Celular |
|---|---|---|
| Cargar fuerza y lanzar | Mantener `ESPACIO` o el click, y soltar | Mantener **Lanzar** y soltar |
| Apuntar | `A` `D` o flechas, o arrastrar el mouse mientras cargas | botones ◀ ▶, o arrastrar el dedo mientras cargas |
| Cambiar cámara (juego, detrás del personaje o cerca de la mesa) | `C` | 🎥 |
| Nueva partida | `R` | ↻ |
| Cambiar escenario | `E` | 🗺 |
| Mejores puntajes | `T` | 🏆 |

Mientras mantienes, la barra de fuerza sube y baja: el truco es soltar en el momento justo.

## Escenarios

Cada partida sale en un lugar distinto, al azar: la **fonda** dieciochera, un **patio de campo** (casa de adobe con corredor, parrón con uvas, horno de barro y gallinas que picotean), una **caleta** (botes de colores, redes, el mar y gaviotas; el tejo que cae a la arena se entierra) o **Chiloé** (iglesia de madera con tejuelas, palafitos sobre el agua, cerco y ovejas pastando). Además cambia el **momento del día**: día, tarde (atardecer naranjo) o noche (farol sobre la mesa y guirnaldas de ampolletas). Con `E` o el botón 🗺 se cambia de lugar, y `?escenario=caleta` (o `fonda`, `campo`, `chiloe`) lo fija; `?hora=noche` (o `dia`, `tarde`) fija la hora. Mientras eliges el modo, una cámara panorámica muestra el lugar completo.

## Personajes

Al empezar cada turno, el que va a tirar **saluda a la cámara**, se da vuelta hacia la rana y la cámara pasa por detrás. Un click o ESPACIO se salta el saludo. Al cargar la fuerza echa el brazo atrás y al soltar lanza. En el partido el rival tiene su propio personaje (la Tía Juanita, Don Lucho y el Campeón con su chupalla) y espera a un costado mientras tiras.

## Física

El tejo se lanza en globo y tiene física de verdad:
- Puede **entrar a la boca** de la rana (que se lo traga con un saltito) o **rebotar** en su cabeza.
- Las **barandas** de los costados y de atrás lo hacen rebotar, así que un tiro largo puede volver a la mesa.
- Las **aspas del molino** giran y lo pueden desviar.
- Los **puentes** tapan la parte de atrás de su agujero.
- Al caer en la madera, **pega seco y desliza**: puede resbalar hasta un agujero o caerse por el borde.
- Cuando **choca** con algo (la rana, una baranda, un aspa, el borde) sale **dando vueltas**. Si cae a la madera **de canto**, rebota de lado hacia la punta que tocó primero.

Cada tiro tiene un pequeño error al azar, como el pulso de una persona, y en el aire hay corrientes imperceptibles que cambian de a poco. No se notan, pero hacen que ningún tiro sea igual a otro.

## Estructura del código

```
index.html        HUD, barra de fuerza, botones y cargador de scripts
css/estilos.css   estilos
img/sapito.svg    ícono
js/
  lib/three.js    three.js (copia local)
  escena.js       escenario que toca, render, cámaras, luces, suelo y cancha
  lugares.js      arma cada lugar: fonda, patio de campo, caleta y Chiloé (y las luces de noche)
  mesa.js         mesa con agujeros, rana, molino y puentes (medidas reales)
  tejo.js         lanzamiento y física del tejo
  controles.js    apuntar, cargar fuerza, botones táctiles
  puntajes.js     partida de 10 tejos y ranking (habla con el backend)
  partido.js      modos, partido de 3 turnos contra un rival (la compu o un amigo) y marcador
  personaje.js    los personajes que lanzan y el saludo al empezar cada turno
  red.js          multijugador en línea con un amigo (PeerJS)
  main.js         ciclo principal y HUD
```

## Cómo ejecutarlo

- **Solo el juego:** doble click en `index.html`. Los récords quedan en el navegador.
- **Con ranking:** inicia el backend de Criollo Play (`../servidor/iniciar.bat`) y abre http://localhost:3000/sapito/.
