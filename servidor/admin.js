'use strict';
// Administración de puntajes de Criollo Play: ver el ranking, borrar un puntaje o vaciar un juego.
// Ejecutar con doble click en admin.bat (o  node admin.js). Funciona con el servidor prendido o apagado.

const path = require('node:path');
const fs = require('node:fs');
const readline = require('node:readline');
const { DatabaseSync } = require('node:sqlite');

const ARCHIVO_BD = process.env.BD || path.join(__dirname, 'datos', 'puntajes.db');
if (!fs.existsSync(ARCHIVO_BD)) {
  console.log('Todavía no hay base de datos: se crea sola la primera vez que inicias el servidor (iniciar.bat).');
  process.exit(0);
}
const bd = new DatabaseSync(ARCHIVO_BD);
bd.exec('PRAGMA busy_timeout = 3000');   // si el servidor está guardando justo en ese momento, esperar
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
// Lee línea por línea (así también funciona si las respuestas vienen de un archivo o de otro programa)
const lineas = rl[Symbol.asyncIterator]();
async function preguntar(texto) {
  process.stdout.write(texto);
  const { value, done } = await lineas.next();
  return done ? '0' : value.trim();   // si se cierra la entrada, salir
}

function juegos() {
  return bd.prepare('SELECT juego, COUNT(*) AS n, MAX(puntaje) AS mejor FROM puntajes GROUP BY juego ORDER BY juego').all();
}
async function elegirJuego() {
  const lista = juegos();
  if (!lista.length) { console.log('\n  No hay puntajes guardados.'); return null; }
  if (lista.length === 1) return lista[0].juego;
  lista.forEach((j, i) => console.log(`  ${i + 1}. ${j.juego} (${j.n} puntajes)`));
  const i = parseInt(await preguntar('  Juego (número): '), 10) - 1;
  return lista[i] ? lista[i].juego : null;
}
function mostrar(juego, limite) {
  const filas = bd.prepare(`SELECT id, nombre, puntaje, datos, fecha FROM puntajes
    WHERE juego = ? ORDER BY puntaje DESC, id ASC LIMIT ?`).all(juego, limite);
  console.log(`\n  ${juego} · mejores ${filas.length}`);
  console.log('  ' + 'Puesto'.padEnd(7) + 'ID'.padEnd(6) + 'Nombre'.padEnd(18) + 'Puntaje'.padStart(8) + '   Detalle · Fecha (UTC)');
  filas.forEach((f, i) => {
    const d = Object.entries(JSON.parse(f.datos)).map(([k, v]) => `${k} ${v}`).join(', ');
    console.log('  ' + String(i + 1).padEnd(7) + String(f.id).padEnd(6) + f.nombre.padEnd(18) + String(f.puntaje).padStart(8) + `   ${d} · ${f.fecha}`);
  });
}

async function menu() {
  for (;;) {
    console.log('\n=== Criollo Play · administración de puntajes ===');
    const resumen = juegos();
    console.log(resumen.length ? resumen.map(j => `  ${j.juego}: ${j.n} puntajes, mejor ${j.mejor}`).join('\n') : '  (sin puntajes)');
    console.log('\n  1. Ver ranking (top 20)');
    console.log('  2. Ver todos los puntajes de un juego');
    console.log('  3. Borrar un puntaje (por ID)');
    console.log('  4. Borrar todos los puntajes de un nombre');
    console.log('  5. Vaciar el ranking de un juego');
    console.log('  0. Salir');
    const op = await preguntar('\nOpción: ');

    if (op === '0' || op === '') break;
    if (op === '1' || op === '2') {
      const j = await elegirJuego();
      if (j) mostrar(j, op === '1' ? 20 : 100000);
    } else if (op === '3') {
      const id = parseInt(await preguntar('  ID del puntaje a borrar (ver opción 1): '), 10);
      const f = bd.prepare('SELECT juego, nombre, puntaje FROM puntajes WHERE id = ?').get(id);
      if (!f) { console.log('  No existe ese ID.'); continue; }
      if ((await preguntar(`  ¿Borrar ${f.nombre} (${f.puntaje} pts, ${f.juego})? escribe "si": `)).toLowerCase() === 'si') {
        bd.prepare('DELETE FROM puntajes WHERE id = ?').run(id);
        console.log('  Borrado.');
      } else console.log('  Cancelado.');
    } else if (op === '4') {
      const nombre = await preguntar('  Nombre exacto: ');
      const n = bd.prepare('SELECT COUNT(*) AS n FROM puntajes WHERE nombre = ?').get(nombre).n;
      if (!n) { console.log('  No hay puntajes con ese nombre.'); continue; }
      if ((await preguntar(`  ¿Borrar los ${n} puntajes de "${nombre}"? escribe "si": `)).toLowerCase() === 'si') {
        bd.prepare('DELETE FROM puntajes WHERE nombre = ?').run(nombre);
        console.log(`  Borrados ${n}.`);
      } else console.log('  Cancelado.');
    } else if (op === '5') {
      const j = await elegirJuego();
      if (!j) continue;
      const n = bd.prepare('SELECT COUNT(*) AS n FROM puntajes WHERE juego = ?').get(j).n;
      if ((await preguntar(`  ¿Borrar los ${n} puntajes de ${j}? No se puede deshacer. Escribe "vaciar": `)).toLowerCase() === 'vaciar') {
        bd.prepare('DELETE FROM puntajes WHERE juego = ?').run(j);
        console.log(`  Ranking de ${j} vaciado.`);
      } else console.log('  Cancelado.');
    } else console.log('  Opción no válida.');
  }
  rl.close();
  bd.close();
}
menu();
