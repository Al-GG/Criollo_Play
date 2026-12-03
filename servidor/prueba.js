'use strict';
// Pruebas automáticas del backend: levanta el servidor con una base de datos temporal y prueba la API.
// Ejecutar con:  npm run prueba   (o  node prueba.js)

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PUERTO = 3555;
const BASE = `http://localhost:${PUERTO}`;
const BD = path.join(os.tmpdir(), `criollo-prueba-${process.pid}.db`);
let servidor;

// Cada envío simula una IP distinta (si no, el límite de 5 s entre envíos frena las pruebas)
let ip = 0;
const enviar = (cuerpo, ipFija) => fetch(BASE + '/api/puntajes', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ipFija || `10.0.0.${++ip}` },
  body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
});
const partida = (extra = {}) => ({ juego: 'volantines', nombre: 'Prueba', comisiones: 2, alturaMax: 30.5, cortes: 1, ...extra });

test.before(async () => {
  servidor = spawn(process.execPath, [path.join(__dirname, 'servidor.js')], {
    env: { ...process.env, PUERTO, BD }, stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {   // espera a que el servidor responda
    try { if ((await fetch(BASE + '/api/salud')).ok) return; } catch (e) {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('El servidor no arrancó');
});
test.after(async () => {
  const cerrado = new Promise(r => servidor.once('exit', r));
  servidor.kill();
  await cerrado;   // en Windows el archivo queda tomado hasta que el proceso termina
  for (const f of [BD, BD + '-wal', BD + '-shm']) fs.rmSync(f, { force: true });
});

test('salud: responde y lista los juegos', async () => {
  const r = await (await fetch(BASE + '/api/salud')).json();
  assert.equal(r.ok, true);
  assert.ok(r.juegos.includes('volantines'));
});

test('guardar: el servidor calcula el puntaje (2×100 + 30×2 − 1×25 = 235)', async () => {
  const res = await enviar(partida({ nombre: 'Ñandú Pérez' }));
  assert.equal(res.status, 201);
  const r = await res.json();
  assert.equal(r.puntaje, 235);
  assert.equal(r.puesto, 1);
});

test('guardar: ignora un puntaje inventado por el cliente', async () => {
  const r = await (await enviar(partida({ puntaje: 999999 }))).json();
  assert.equal(r.puntaje, 235);
});

test('ranking: ordenado de mayor a menor, con puesto', async () => {
  await enviar(partida({ nombre: 'Coni', comisiones: 6 }));    // 635
  await enviar(partida({ nombre: 'Tito', comisiones: 0 }));    // 35
  const r = await (await fetch(BASE + '/api/puntajes?juego=volantines&limite=10')).json();
  assert.equal(r.puntajes[0].nombre, 'Coni');
  assert.deepEqual(r.puntajes.map(p => p.puesto), r.puntajes.map((_, i) => i + 1));
  const pts = r.puntajes.map(p => p.puntaje);
  assert.deepEqual(pts, [...pts].sort((a, b) => b - a));
  assert.equal(r.total, 4);
});

test('validación: rechaza datos fuera de rango, nombres raros y juegos desconocidos', async () => {
  assert.equal((await enviar(partida({ comisiones: 500 }))).status, 400);
  assert.equal((await enviar(partida({ alturaMax: -3 }))).status, 400);
  assert.equal((await enviar(partida({ comisiones: 1.5 }))).status, 400);
  assert.equal((await enviar(partida({ cortes: 'dos' }))).status, 400);
  assert.equal((await enviar(partida({ nombre: '<script>' }))).status, 400);
  assert.equal((await enviar(partida({ nombre: '' }))).status, 400);
  assert.equal((await enviar(partida({ nombre: 'x'.repeat(17) }))).status, 400);
  assert.equal((await enviar(partida({ juego: 'rayuela' }))).status, 404);
  assert.equal((await enviar('esto no es JSON')).status, 400);
});

test('sapito: puntaje por tejo (2 ranas, 1 molino, 3 puentes, 2 agujeros = 165) y máximo 10 tejos', async () => {
  const sapo = (extra) => ({ juego: 'sapito', nombre: 'Rana', rana: 2, molino: 1, puente: 3, agujero: 2, ...extra });
  const res = await enviar(sapo());
  assert.equal(res.status, 201);
  assert.equal((await res.json()).puntaje, 165);
  assert.equal((await enviar(sapo({ agujero: 5 }))).status, 400);   // 11 tejos
  assert.equal((await enviar(sapo({ rana: -1 }))).status, 400);
  const r = await (await fetch(BASE + '/api/puntajes?juego=sapito')).json();
  assert.equal(r.puntajes[0].rana, 2);
});

test('trompo: puntaje por tapitas y segundos (3 tapitas, 40 s = 350) y máximo 8 tapitas', async () => {
  const trompo = (extra) => ({ juego: 'trompo', nombre: 'Trompo', tapitas: 3, segundos: 40, ...extra });
  const res = await enviar(trompo());
  assert.equal(res.status, 201);
  assert.equal((await res.json()).puntaje, 350);
  assert.equal((await enviar(trompo({ tapitas: 9 }))).status, 400);
  assert.equal((await enviar(trompo({ segundos: 12.5 }))).status, 400);
  const r = await (await fetch(BASE + '/api/puntajes?juego=trompo')).json();
  assert.equal(r.puntajes[0].segundos, 40);
});

test('límite: no deja enviar dos veces seguidas desde la misma IP', async () => {
  assert.equal((await enviar(partida(), '10.9.9.9')).status, 201);
  assert.equal((await enviar(partida(), '10.9.9.9')).status, 429);
});

test('archivos: sirve el juego, pero no la base de datos ni .git', async () => {
  assert.equal((await fetch(BASE + '/')).status, 200);
  assert.equal((await fetch(BASE + '/servidor/datos/puntajes.db')).status, 404);
  assert.equal((await fetch(BASE + '/servidor/servidor.js')).status, 404);
  assert.equal((await fetch(BASE + '/.git/config')).status, 404);
});
