# Backend de Criollo Play

Servidor de **puntajes máximos** para los juegos de Criollo Play. Está hecho con Node.js y SQLite, y no usa librerías externas: el servidor web (`node:http`) y la base de datos (`node:sqlite`) vienen incluidos en Node.js.

Además de la API, sirve los archivos del juego. Si abres el juego desde este servidor, el ranking funciona sin configurar nada.

## Requisitos

- [Node.js](https://nodejs.org) 22.13 o más nuevo. No hay que ejecutar `npm install`, porque no tiene dependencias.

## Ejecutar

Haz doble click en `iniciar.bat`, o desde esta carpeta:

```
npm start
```

Después abre **http://localhost:3000**. Desde un celular en la misma red Wi-Fi, usa la dirección que muestra la consola, por ejemplo `http://192.168.0.8:3000`.

Los puntajes se guardan en `datos/puntajes.db`, un archivo SQLite que no se sube a GitHub.

| Variable de entorno | Para qué | Por defecto |
|---|---|---|
| `PUERTO` | Puerto del servidor | `3000` |
| `BD` | Archivo de la base de datos | `datos/puntajes.db` |

## Administrar los puntajes

Haz doble click en `admin.bat` (o ejecuta `npm run admin`). Se abre un menú para:

1. Ver el ranking (top 20) con el ID de cada puntaje.
2. Ver todos los puntajes de un juego.
3. Borrar un puntaje por su ID.
4. Borrar todos los puntajes de un nombre (por ejemplo, los de prueba).
5. Vaciar el ranking de un juego.

Antes de borrar, el menú pide confirmación. Funciona con el servidor prendido o apagado, y los cambios se ven al tiro en el juego.

## Pruebas automáticas

```
npm run prueba
```

Levanta el servidor con una base de datos temporal y prueba la API: el cálculo del puntaje, el orden del ranking, las validaciones, el límite de envíos y que no se puedan descargar archivos privados.

## API

### `GET /api/salud`
Indica si el servidor está funcionando.
```json
{ "ok": true, "juegos": ["volantines"] }
```

### `GET /api/puntajes?juego=volantines&limite=10`
Entrega los mejores puntajes de un juego (máximo 50).
```json
{
  "juego": "volantines", "total": 8,
  "puntajes": [
    { "id": 1, "puesto": 1, "nombre": "Coni", "puntaje": 716, "comisiones": 6, "alturaMax": 58, "cortes": 0, "fecha": "2026-11-25 21:04:10" }
  ]
}
```

### `POST /api/puntajes`
Guarda el resultado de una partida. El cliente manda **los datos de la partida, no el puntaje**: el servidor valida cada dato y calcula el puntaje. Así no se puede mandar un número inventado.
```json
{ "juego": "volantines", "nombre": "Ana María", "comisiones": 4, "alturaMax": 37.2, "cortes": 1 }
```
Respuesta `201`:
```json
{ "id": 9, "puntaje": 449, "puesto": 3, "total": 9 }
```
Errores posibles:
- `400`: datos inválidos o fuera de rango.
- `404`: el juego no existe.
- `429`: se mandaron dos puntajes en menos de 5 segundos desde la misma IP.

## Puntaje de Volantines

Partidas de 3 minutos:

**puntaje = comisiones × 100 + altura máxima (m) × 2 − veces que te cortaron × 25** (mínimo 0)

| Dato | Rango válido |
|---|---|
| `comisiones` | entero de 0 a 40 |
| `alturaMax` | 0 a 200 m |
| `cortes` | entero de 0 a 40 |

## Agregar otro juego de Criollo Play

En `servidor.js`, agrega una entrada en `JUEGOS` con sus campos, sus rangos y su fórmula:

```js
trompo: {
  nombre: 'Trompo',
  campos: { giros: { min: 0, max: 500, entero: true }, tiempo: { min: 0, max: 120 } },
  puntaje: d => d.giros * 10 + Math.floor(d.tiempo),
},
```

El juego manda `POST /api/puntajes` con `"juego": "trompo"` y esos campos. La tabla `puntajes` es la misma para todos los juegos: el detalle de cada partida se guarda como JSON en la columna `datos`.

## Publicarlo en internet (para la presentación)

Para que cualquiera juegue con el ranking desde su celular, sin estar en tu red, usa un túnel gratuito de Cloudflare. Le da a tu PC una dirección `https` pública sin abrir puertos en el router.

1. Instala el túnel, una sola vez:
   ```
   winget install --id Cloudflare.cloudflared
   ```
2. Con el servidor corriendo, en otra consola:
   ```
   cloudflared tunnel --url http://localhost:3000
   ```
3. Aparece una dirección como `https://palabras-al-azar.trycloudflare.com`. Compártela: abre el juego con el ranking y el multijugador.

La dirección cambia cada vez que inicias el túnel, y funciona solo mientras el PC y las dos consolas estén abiertos.

## Estructura de la base de datos

```sql
CREATE TABLE puntajes (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  juego   TEXT    NOT NULL,          -- 'volantines', ...
  nombre  TEXT    NOT NULL,          -- 1 a 16 caracteres
  puntaje INTEGER NOT NULL,          -- calculado por el servidor
  datos   TEXT    NOT NULL,          -- JSON con el detalle de la partida
  fecha   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_puntajes_juego ON puntajes (juego, puntaje DESC, id);
```
