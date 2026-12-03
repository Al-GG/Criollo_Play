# Trompo · Criollo Play 🌀

Tercer juego de [**Criollo Play**](../README.md): el **trompo**, el de toda la vida en el patio del colegio. Se lanza a la **troya**, un círculo rayado en la tierra con tapitas adentro, y hay que hacerlo bailar y sacar las tapitas del círculo.

**Jugar en línea:** https://al-gg.github.io/Criollo_Play/trompo/

## Cómo se juega

Tienes **10 tiros**. En cada uno:

1. **Apunta y carga la fuerza.** Mientras mantienes apretado, la barra sube y baja; la fuerza dice qué tan lejos cae.
2. **Suelta para lanzar.** El trompo sale en globo desde la mano.
3. **¡El tirón!** Vuelve a apretar justo cuando el trompo toca el suelo (un anillo blanco se cierra hasta ese momento). Mientras más a tiempo, más rápido gira y más derecho baila. Con un tirón perfecto se "duerme", casi quieto y derechito. Sin tirón apenas baila, o cae de lado.

Mientras baila, el trompo camina por la troya y **escupe las tapitas que toca**: mientras más rápido gira, más lejos las manda. Si cae justo encima de una tapita es un **quiñe** y la tapita sale volando. Puedes lanzar el siguiente tiro con el trompo bailando: el anterior se recoge.

## Modos

- **Práctica:** 10 tiros solo, y tu puntaje entra al ranking.
- **Partido contra un rival:** **el Pato** (fácil: un cabro chico que tira a lo loco), **Don Beto** (normal) o **el Campeón** (difícil: buen tirón y casi siempre te busca el quiño). 10 rondas, cada uno con su trompo. El rival se para en un lugar al azar alrededor de la troya, a tu misma distancia (y ahí se queda todo el partido), y puede ser diestro (su trompo gira igual que el tuyo) o zurdo (gira al revés: los choques son distintos). Tú tiras cuando quieras, y él a veces lanza antes que tú, a veces espera que caiga el tuyo para apuntarle y a veces tira al mismo tiempo que tú. Cuando tu trompo se cae, al suyo le queda poco. Su trompo es verde y amarillo.

| En el partido | Puntos |
|---|---|
| Tapita que sacas de la troya | 50 |
| Cada segundo bailando | 5 |
| Pegarle desde arriba (quiño: tu trompo cae encima del suyo) | 100 |
| Tumbarlo (se cae por tu golpe y el tuyo sigue bailando) | 75 |
| Sacarlo de la troya de un golpe | 50 |

- **Con amigos, en línea (hasta 3 jugadores):** en el menú, uno aprieta **Crear sala** y les pasa el código (por ejemplo `TROM-4821`) a uno o dos amigos, que lo escriben y aprietan **Unirse**. Cuando están todos, el que creó la sala aprieta **¡A jugar!**. Juegan el mismo partido de 10 rondas, cada uno desde su PC o celular y desde su lado de la troya (de a 3, en triángulo). Necesita internet (PeerJS).

Cuando dos trompos chocan: si giran para el mismo lado se rozan fuerte y salen rebotando (un chispazo); si giran al revés casi ruedan uno sobre el otro y el más rápido le pasa giro al más lento. Cada choque los ladea, y más al que gira lento.

## Puntaje de la práctica

| | Puntos |
|---|---|
| Cada tapita fuera de la troya al terminar | 50 |
| Cada segundo bailando (sumando los 10 tiros) | 5 |

Al terminar, escribes tu nombre y entras al ranking.

## Controles

| Acción | PC | Celular |
|---|---|---|
| Cargar fuerza y lanzar | Mantener `ESPACIO` o el click, y soltar | Mantener **Lanzar** y soltar |
| Tirón | Apretar otra vez justo al caer | Tocar **Lanzar** otra vez justo al caer |
| Apuntar | `A` `D` o flechas, o arrastrar el mouse mientras cargas | botones ◀ ▶, o arrastrar el dedo mientras cargas |
| Cambiar cámara (juego, siguiendo al trompo, desde arriba o panorámica) | `C` | 🎥 |
| Nueva partida / cambiar modo | `R` | ↻ |
| Cambiar escenario | `E` | 🗺 |
| Mejores puntajes | `T` | 🏆 |

## Física

El trompo tiene física de trompo de verdad, simplificada:
- **El giro se gasta** con el roce del suelo.
- Con mucho giro se **endereza solo**; con poco, se **ladea** cada vez más hasta que **se cae** y queda rodando en el suelo.
- El eje **da vueltas** (precesión), más rápido mientras menos gira, y la púa se va corriendo por el suelo según para dónde está ladeado.
- Cada vez que choca una tapita pierde un poco de giro.

## Escenarios

Cada partida sale en un lugar distinto, al azar:
- **Patio de tierra** del almacén del pueblo: pared de adobe encalada con tejas, pimientos, una banca y flores en tarros.
- **Patio del colegio** (escuela rural): muro con zócalo azul, la bandera flameando, la campana, aromos con flores amarillas y un luche rayado en la tierra.
- **Plaza de Armas**: maicillo, pileta, glorieta, palmeras chilenas, bancas verdes y palomas que caminan y picotean.
- **Calle de cerro** en Valparaíso: tierra colorada, casas de colores subiendo el cerro, escalera, cables y un perro durmiendo.

También cambia el **momento del día**: día, tarde o noche (se prenden los faroles y algunas ventanas). Con `E` o el botón 🗺 se cambia de lugar; `?escenario=plaza` (o `pueblo`, `colegio`, `cerro`) lo fija y `?hora=noche` (o `dia`, `tarde`) fija la hora. El pasto y las plantas se mecen con el viento.

## Estructura del código

```
index.html        HUD, barras, botones y cargador de scripts
css/estilos.css   estilos
img/trompo.svg    ícono
js/
  lib/three.js    three.js (copia local)
  escena.js       qué lugar y hora tocan, render, cámaras, luces, suelo, la troya y el viento
  lugares.js      arma cada lugar: pueblo, colegio, plaza y cerro (y los faroles de noche)
  trompo.js       el trompo y las tapitas: lanzamiento, tirón y física del baile
  personaje.js    el que lanza
  controles.js    apuntar, cargar, tirón, botones táctiles
  puntajes.js     partida de 10 tiros y ranking (habla con el backend)
  partido.js      partido contra un rival: rondas, puntería del rival, puntos y marcador
  red.js          multijugador en línea con un amigo (PeerJS)
  main.js         ciclo principal y HUD
```

## Cómo ejecutarlo

- **Solo el juego:** doble click en `index.html`. Los récords quedan en el navegador.
- **Con ranking:** inicia el backend de Criollo Play (`../servidor/iniciar.bat`) y abre http://localhost:3000/trompo/.
