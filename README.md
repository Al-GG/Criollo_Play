# Criollo Play 🇨🇱

Plataforma de **juegos tradicionales chilenos** para jugar en el navegador, en PC y en celular. Es un trabajo universitario: tiene 3 juegos y un backend propio de puntajes máximos.

**Entrar:** https://al-gg.github.io/Criollo_Play/

## Juegos

| Juego | Estado | Descripción |
|---|---|---|
| 🪁 [Volantines](volantines/README.md) | Listo: [jugar](https://al-gg.github.io/Criollo_Play/volantines/) | 3D: eleva tu volantín, cruza hilos y comisiona a los rivales. Tiene multijugador y ranking. |
| 🐸 [Sapito](sapito/README.md) | Listo: [jugar](https://al-gg.github.io/Criollo_Play/sapito/) | 3D: el juego de la rana. Lanza 10 tejos y embócale a la boca de la rana, al molino, a los puentes o a los agujeros. Tiene ranking. |
| 🌀 [Trompo](trompo/README.md) | Listo: [jugar](https://al-gg.github.io/Criollo_Play/trompo/) | 3D: lanza el trompo a la troya, dale el tirón para que baile y saca las tapitas del círculo. Tiene ranking. |

## Backend de puntajes

Hay un solo backend para los 3 juegos, en [servidor/](servidor/README.md). Está hecho con Node.js y SQLite, sin dependencias externas.

- **API REST:** `GET /api/puntajes?juego=...` entrega el ranking y `POST /api/puntajes` guarda una partida.
- **El servidor calcula el puntaje** a partir de los datos de la partida, y valida rangos y nombres. Así no se puede mandar un puntaje inventado.
- **Sirve la portada y los juegos.** Con el servidor prendido, el ranking funciona sin configurar nada.
- **Pruebas automáticas** (`npm run prueba`) y un **menú de administración** (`admin.bat`).

Para iniciarlo, haz doble click en `servidor/iniciar.bat` y abre http://localhost:3000.

En GitHub Pages no hay backend: los juegos funcionan igual, pero los récords se guardan en el navegador de cada jugador.

## Estructura

```
index.html      portada de Criollo Play
volantines/     juego 1 (three.js)
sapito/         juego 2 (three.js)
trompo/         juego 3 (three.js)
servidor/       backend de puntajes compartido (Node.js + SQLite)
```

Cada juego vive en su carpeta y se puede abrir con doble click en su `index.html`, sin instalar nada.

## Créditos

Desarrollado con apoyo de Claude Code (asistente de programación con IA). Los archivos `CLAUDE.md` tienen las instrucciones del proyecto que usa ese asistente.
