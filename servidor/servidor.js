'use strict';
// Backend de Criollo Play: API de puntajes máximos + servidor de los archivos del juego.
// Solo usa lo que trae Node.js (http, fs, sqlite): no hay que instalar nada. Requiere Node 22.13 o más nuevo.
//
//   GET  /api/salud                          → { ok, juegos }
//   GET  /api/puntajes?juego=volantines      → los mejores puntajes de ese juego
//   POST /api/puntajes                       → guarda un resultado; el puntaje lo calcula el servidor
//   GET  /cualquier/otra/ruta                → archivos del juego (la carpeta de arriba de servidor/)

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const PUERTO = Number(process.env.PUERTO) || 3000;
const RAIZ = path.resolve(__dirname, '..');                // donde está index.html del juego
const ARCHIVO_BD = process.env.BD || path.join(__dirname, 'datos', 'puntajes.db');   // BD=... para usar otro archivo (pruebas)
const ESPERA_ENTRE_ENVIOS = 5000;                          // ms mínimos entre dos envíos desde la misma IP
const LIMITE_MAXIMO = 50;                                  // cuántos puntajes se pueden pedir de una vez

// ---------- Juegos de Criollo Play ----------
// Cada juego define qué datos manda al terminar una partida, sus rangos válidos y cómo se calcula el puntaje.
// El puntaje lo calcula el servidor a partir de los datos: así no se puede mandar un número inventado.
// (La fórmula debe ser la misma que muestra el juego.)
const JUEGOS = {
  volantines: {
    nombre: 'Volantines',
    campos: {
      comisiones: { min: 0, max: 40, entero: true },   // volantines rivales cortados en la partida de 3 min
      alturaMax:  { min: 0, max: 200 },                // metros
      cortes:     { min: 0, max: 40, entero: true },   // veces que te cortaron
    },
    puntaje: d => Math.max(0, d.comisiones * 100 + Math.floor(d.alturaMax) * 2 - d.cortes * 25),
  },
  sapito: {
    nombre: 'Sapito',
    campos: {   // cuántos de los 10 tejos de la partida entraron en cada lugar
      rana:    { min: 0, max: 10, entero: true },
      molino:  { min: 0, max: 10, entero: true },
      puente:  { min: 0, max: 10, entero: true },
      agujero: { min: 0, max: 10, entero: true },
    },
    validar: d => d.rana + d.molino + d.puente + d.agujero <= 10 ? null : 'No caben más de 10 tejos en una partida',
    puntaje: d => d.rana * 50 + d.molino * 25 + d.puente * 10 + d.agujero * 5,
  },
  trompo: {
    nombre: 'Trompo',
    campos: {   // partida de 10 tiros
      tapitas:  { min: 0, max: 8, entero: true },     // tapitas que quedaron fuera de la troya (hay 8)
      segundos: { min: 0, max: 400, entero: true },   // segundos que bailaron los trompos, sumados
    },
    puntaje: d => d.tapitas * 50 + d.segundos * 5,
  },
};

// ---------- Base de datos ----------
fs.mkdirSync(path.dirname(ARCHIVO_BD), { recursive: true });
const bd = new DatabaseSync(ARCHIVO_BD);
bd.exec(`
  CREATE TABLE IF NOT EXISTS puntajes (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    juego   TEXT    NOT NULL,
    nombre  TEXT    NOT NULL,
    puntaje INTEGER NOT NULL,
    datos   TEXT    NOT NULL,                       -- JSON con el detalle de la partida
    fecha   TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_puntajes_juego ON puntajes (juego, puntaje DESC, id);
`);
const sqlInsertar = bd.prepare('INSERT INTO puntajes (juego, nombre, puntaje, datos) VALUES (?, ?, ?, ?)');
const sqlMejores = bd.prepare(`SELECT id, nombre, puntaje, datos, fecha FROM puntajes
  WHERE juego = ? ORDER BY puntaje DESC, id ASC LIMIT ?`);
// Puesto = cuántos tienen más puntaje (o el mismo, pero llegaron antes) + 1
const sqlPuesto = bd.prepare(`SELECT COUNT(*) AS n FROM puntajes
  WHERE juego = ? AND (puntaje > ? OR (puntaje = ? AND id < ?))`);
const sqlTotal = bd.prepare('SELECT COUNT(*) AS n FROM puntajes WHERE juego = ?');

// ---------- Validación ----------
// Nombre: 1 a 16 caracteres; letras (con tildes y ñ), números, espacios y . _ -
function limpiarNombre(n) {
  if (typeof n !== 'string') return null;
  n = n.trim().replace(/\s+/g, ' ');
  if (n.length < 1 || n.length > 16 || !/^[\p{L}\p{N} ._-]+$/u.test(n)) return null;
  return n;
}
function validarDatos(juego, cuerpo) {
  const datos = {};
  for (const [campo, regla] of Object.entries(juego.campos)) {
    const v = cuerpo[campo];
    if (typeof v !== 'number' || !Number.isFinite(v)) return `Falta "${campo}" o no es un número`;
    if (regla.entero && !Number.isInteger(v)) return `"${campo}" debe ser entero`;
    if (v < regla.min || v > regla.max) return `"${campo}" fuera de rango (${regla.min} a ${regla.max})`;
    datos[campo] = v;
  }
  const error = juego.validar && juego.validar(datos);   // reglas que cruzan varios campos
  return error || datos;
}

// Límite simple de envíos por IP (en memoria)
const ultimoEnvio = new Map();
function ipDe(req) {
  // Detrás de un túnel (Cloudflare / ngrok) la IP real viene en una cabecera
  return req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
    || req.socket.remoteAddress;
}

// ---------- Respuestas ----------
const CORS = {
  'Access-Control-Allow-Origin': '*',   // el juego puede estar en otra dirección (GitHub Pages, otro PC)
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, ngrok-skip-browser-warning',
};
function responder(res, estado, objeto) {
  res.writeHead(estado, { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(objeto));
}
function leerCuerpo(req, max = 2048) {
  return new Promise((ok, falla) => {
    let txt = '';
    req.setEncoding('utf8');
    req.on('data', c => { txt += c; if (txt.length > max) { falla(new Error('muy grande')); req.destroy(); } });
    req.on('end', () => ok(txt));
    req.on('error', falla);
  });
}
const fila = (r, puesto) => ({ id: r.id, puesto, nombre: r.nombre, puntaje: r.puntaje, ...JSON.parse(r.datos), fecha: r.fecha });

// ---------- API ----------
async function api(req, res, url) {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }

  if (url.pathname === '/api/salud' && req.method === 'GET') {
    return responder(res, 200, { ok: true, juegos: Object.keys(JUEGOS) });
  }

  if (url.pathname === '/api/puntajes' && req.method === 'GET') {
    const clave = url.searchParams.get('juego');
    if (!JUEGOS[clave]) return responder(res, 404, { error: 'Juego desconocido' });
    const limite = Math.min(LIMITE_MAXIMO, Math.max(1, parseInt(url.searchParams.get('limite'), 10) || 10));
    const filas = sqlMejores.all(clave, limite).map((r, i) => fila(r, i + 1));
    return responder(res, 200, { juego: clave, total: sqlTotal.get(clave).n, puntajes: filas });
  }

  if (url.pathname === '/api/puntajes' && req.method === 'POST') {
    const ip = ipDe(req), ahora = Date.now();
    if (ahora - (ultimoEnvio.get(ip) || 0) < ESPERA_ENTRE_ENVIOS) {
      return responder(res, 429, { error: 'Espera unos segundos antes de enviar otro puntaje' });
    }
    let cuerpo;
    try { cuerpo = JSON.parse(await leerCuerpo(req)); } catch (e) { return responder(res, 400, { error: 'Datos inválidos' }); }
    if (!cuerpo || typeof cuerpo !== 'object') return responder(res, 400, { error: 'Datos inválidos' });

    const juego = JUEGOS[cuerpo.juego];
    if (!juego) return responder(res, 404, { error: 'Juego desconocido' });
    const nombre = limpiarNombre(cuerpo.nombre);
    if (!nombre) return responder(res, 400, { error: 'Nombre inválido (1 a 16 letras o números)' });
    const datos = validarDatos(juego, cuerpo);
    if (typeof datos === 'string') return responder(res, 400, { error: datos });

    const puntaje = juego.puntaje(datos);
    const { lastInsertRowid: id } = sqlInsertar.run(cuerpo.juego, nombre, puntaje, JSON.stringify(datos));
    ultimoEnvio.set(ip, ahora);
    const puesto = sqlPuesto.get(cuerpo.juego, puntaje, puntaje, id).n + 1;
    console.log(`  + ${juego.nombre}: ${nombre} ${puntaje} pts (puesto ${puesto})`);
    return responder(res, 201, { id: Number(id), puntaje, puesto, total: sqlTotal.get(cuerpo.juego).n });
  }

  responder(res, 404, { error: 'No existe' });
}

// ---------- Archivos del juego ----------
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.md': 'text/plain; charset=utf-8',
};
function archivo(req, res, url) {
  let ruta;
  try { ruta = decodeURIComponent(url.pathname); } catch (e) { ruta = '/'; }
  if (ruta.endsWith('/')) ruta += 'index.html';
  const completa = path.resolve(RAIZ, '.' + ruta);
  // No salir de la carpeta del juego ni mostrar el servidor (base de datos), .git u otros archivos ocultos
  const relativa = path.relative(RAIZ, completa);
  const oculto = relativa.startsWith('..') || path.isAbsolute(relativa)
    || relativa.split(path.sep).some(p => p.startsWith('.') || p === 'servidor');
  if (oculto) { res.writeHead(404); return res.end('No existe'); }
  // Carpeta sin "/" al final (ej. /volantines): redirigir, para que las rutas relativas del juego funcionen
  if (!ruta.endsWith('/') && fs.statSync(completa, { throwIfNoEntry: false })?.isDirectory()) {
    res.writeHead(301, { Location: url.pathname + '/' + url.search });
    return res.end();
  }
  fs.readFile(completa, (err, contenido) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('No existe'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(completa).toLowerCase()] || 'application/octet-stream' });
    res.end(contenido);
  });
}

const servidor = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    api(req, res, url).catch(err => { console.error(err); responder(res, 500, { error: 'Error del servidor' }); });
  } else if (req.method === 'GET' || req.method === 'HEAD') {
    archivo(req, res, url);
  } else {
    res.writeHead(405); res.end();
  }
});

servidor.listen(PUERTO, () => {
  const ips = Object.values(require('node:os').networkInterfaces()).flat()
    .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log('Criollo Play · servidor de puntajes');
  console.log(`  En este PC:        http://localhost:${PUERTO}`);
  ips.forEach(ip => console.log(`  En la misma red:   http://${ip}:${PUERTO}`));
  console.log(`  Base de datos:     ${ARCHIVO_BD}`);
  console.log('  (Ctrl + C para detener)');
});
