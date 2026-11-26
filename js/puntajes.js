'use strict';
// Partida de 3 minutos y puntajes máximos (ranking)
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// El ranking vive en el backend de Criollo Play (servidor/servidor.js). Si el juego se abre desde ese servidor
// (http://localhost:3000, la IP del PC o un túnel), lo usa solo. Si no hay servidor (doble click, GitHub Pages
// o el servidor apagado), los récords se guardan en este navegador.

const ROUND_TIME = 180;                 // segundos por partida
const RANK_GAME = 'volantines';         // nombre del juego en el backend
const RANK_SHOW = 10;                   // cuántos puestos mostrar
const LOCAL_RECORDS = 'volantines.records';
const PLAYER_NAME_KEY = 'criolloplay.nombre';
// Dirección fija del backend para cuando el juego NO se abre desde el servidor (ej. GitHub Pages).
// Ejemplo: 'https://mi-dominio.ngrok-free.app'. Vacío = usar el servidor solo si el juego se abrió desde él.
const RANK_SERVER = '';

// Puntaje de una partida. Debe ser igual a la fórmula del servidor (JUEGOS.volantines.puntaje).
const roundPoints = d => Math.max(0, d.comisiones * 100 + Math.floor(d.alturaMax) * 2 - d.cortes * 25);

const round = { left: ROUND_TIME, maxAlt: 0, over: false, result: null, saved: false };
let rankOpen = false;

// ---------- Tiempo de la partida ----------
// Corre desde que el jugador empieza a tirar; se detiene mientras elige volantín o está en la ventana de sala.
function updateRound(dt) {
  if (!started || round.over || pickerOpen || lobbyOpen) return;
  if (player.state === 'flying') round.maxAlt = Math.max(round.maxAlt, player.pos.y);
  round.left = Math.max(0, round.left - dt);
  if (round.left === 0) endRound();
}
const roundData = () => ({ comisiones: score, alturaMax: Math.round(round.maxAlt * 10) / 10, cortes: lost });
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function endRound() {
  round.over = true;
  round.result = roundData();
  round.saved = false;
  keys.Space = keys.KeyS = keys.KeyA = keys.KeyD = false; mouseDown = false;
  openRanking(true);
}
function newRound() {
  round.left = ROUND_TIME; round.maxAlt = 0; round.over = false; round.result = null;
  score = 0; lost = 0;
  started = false;
  resetFlyer(player);
  closeRanking();
  showMsg(`¡Nueva partida!<small>${isTouchUI() ? 'Mantén el botón TIRAR' : 'Mantén ESPACIO o el click'} para empezar</small>`);
}
const isTouchUI = () => document.body.classList.contains('touch');

// ---------- Conexión con el backend ----------
function rankBase() {
  if (RANK_SERVER) return RANK_SERVER.replace(/\/$/, '');
  if (/^https?:$/.test(location.protocol) && !location.hostname.endsWith('github.io')) return '';   // mismo servidor
  return null;
}
// Pregunta si el servidor está; si no responde en 5 s se usan los récords locales (y se vuelve a probar la próxima vez)
let rankServer = null;   // promesa → true/false
function rankServerUp() {
  if (!rankServer) {
    const base = rankBase();
    const p = base === null ? Promise.resolve(false) : rankFetch('/api/salud').then(r => !!r.ok)
      .catch(() => { if (rankServer === p) rankServer = null; return false; });   // apagado: probar de nuevo la próxima vez
    rankServer = p;
    p.then(setRankDot);
  }
  return rankServer;
}
// Punto en el botón 🏆: verde = servidor de puntajes conectado, rojo = sin servidor (récords en este navegador)
const rankDot = document.getElementById('rankDot');
function setRankDot(up) {
  rankDot.classList.toggle('up', up);
  document.getElementById('btnRank').title = up ? 'Mejores puntajes (T) · servidor conectado' : 'Mejores puntajes (T) · sin servidor';
}
function rankServerDown() { rankServer = null; setRankDot(false); }
// Revisa al empezar y cada 15 s, para que el punto cambie solo si el servidor se prende o se apaga
rankServerUp();
if (rankBase() !== null) setInterval(() => { rankServer = null; rankServerUp(); }, 15000);
async function rankFetch(ruta, opciones = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(rankBase() + ruta, {
      ...opciones, signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
    });
    const datos = await r.json();
    if (!r.ok) throw new Error(datos.error || 'Error ' + r.status);
    return datos;
  } finally { clearTimeout(t); }
}

// ---------- Récords locales (respaldo sin servidor) ----------
function localRecords() {
  try { return JSON.parse(localStorage.getItem(LOCAL_RECORDS)) || []; } catch (e) { return []; }
}
function saveLocalRecord(nombre, d) {
  const lista = localRecords();
  const rec = { id: Date.now(), nombre, puntaje: roundPoints(d), ...d, fecha: new Date().toISOString() };
  lista.push(rec);
  lista.sort((a, b) => b.puntaje - a.puntaje || a.id - b.id);
  try { localStorage.setItem(LOCAL_RECORDS, JSON.stringify(lista.slice(0, 50))); } catch (e) {}
  return { id: rec.id, puntaje: rec.puntaje, puesto: lista.indexOf(rec) + 1 };
}

// Guarda el resultado: en el servidor si está, si no en el navegador
async function submitScore(nombre, d) {
  if (await rankServerUp()) {
    try {
      const r = await rankFetch('/api/puntajes', { method: 'POST', body: JSON.stringify({ juego: RANK_GAME, nombre, ...d }) });
      return { ...r, where: 'server' };
    } catch (e) {
      if (e.name !== 'AbortError' && !/fetch|network/i.test(e.message)) throw e;   // error de validación: mostrarlo
      rankServerDown();   // no respondió: guardar en local y volver a probar la próxima vez
    }
  }
  return { ...saveLocalRecord(nombre, d), where: 'local' };
}
async function loadRanking() {
  if (await rankServerUp()) {
    try {
      const r = await rankFetch(`/api/puntajes?juego=${RANK_GAME}&limite=${RANK_SHOW}`);
      return { list: r.puntajes, total: r.total, where: 'server' };
    } catch (e) { rankServerDown(); }
  }
  const l = localRecords();
  return { list: l.slice(0, RANK_SHOW).map((r, i) => ({ ...r, puesto: i + 1 })), total: l.length, where: 'local' };
}

// ---------- Panel de fin de partida / ranking ----------
const rankEl = document.getElementById('fin');
const $r = id => document.getElementById(id);
let myLastId = null;

function openRanking(fromRoundEnd = false) {
  if (pickerOpen || (lobbyOpen && !fromRoundEnd)) return;
  if (lobbyOpen) closeLobby();
  rankOpen = true;
  rankEl.hidden = false;
  const over = round.over;
  $r('finTitle').textContent = over ? '¡Se acabó el tiempo!' : '🏆 Mejores puntajes';
  $r('finResult').hidden = !over;
  $r('finForm').hidden = !over || round.saved;
  $r('finAgain').hidden = !over;
  $r('finClose').hidden = over;
  $r('finStatus').textContent = '';
  if (over) {
    const d = round.result;
    $r('finPoints').textContent = roundPoints(d);
    $r('finDetail').innerHTML =
      `✂️ ${d.comisiones} comisiones × 100 = <b>${d.comisiones * 100}</b><br>` +
      `📏 Altura máxima ${Math.floor(d.alturaMax)} m × 2 = <b>${Math.floor(d.alturaMax) * 2}</b><br>` +
      `💔 Te cortaron ${d.cortes} ${d.cortes === 1 ? 'vez' : 'veces'} × −25 = <b>${-d.cortes * 25}</b>`;
    let nombre = '';
    try { nombre = localStorage.getItem(PLAYER_NAME_KEY) || ''; } catch (e) {}
    $r('finName').value = nombre;
    if (!round.saved && !isTouchUI()) setTimeout(() => $r('finName').focus(), 50);
  }
  refreshRankList();
}
function closeRanking() { rankEl.hidden = true; rankOpen = false; }

async function refreshRankList() {
  $r('finList').innerHTML = '<li class="empty">Cargando...</li>';
  const { list, total, where } = await loadRanking();
  $r('finWhere').textContent = where === 'server' ? `· Criollo Play (${total} partidas)` : '';
  const ol = $r('finList');
  ol.innerHTML = '';
  if (!list.length) { ol.innerHTML = '<li class="empty">Todavía no hay puntajes. ¡Sé el primero!</li>'; return; }
  for (const r of list) {
    const li = document.createElement('li');
    if (r.id !== undefined && r.id === myLastId) li.className = 'me';
    const pos = document.createElement('span'); pos.className = 'pos';
    pos.textContent = r.puesto <= 3 ? ['🥇', '🥈', '🥉'][r.puesto - 1] : r.puesto + '.';
    const nom = document.createElement('span'); nom.className = 'nom'; nom.textContent = r.nombre;   // textContent: sin HTML
    const det = document.createElement('span'); det.className = 'det';
    det.textContent = `✂️${r.comisiones} · ${Math.floor(r.alturaMax)} m`;
    const pts = document.createElement('b'); pts.textContent = r.puntaje;
    li.append(pos, nom, det, pts);
    ol.appendChild(li);
  }
}

$r('finForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!round.result || round.saved) return;   // sin partida terminada o ya guardada
  const nombre = $r('finName').value.trim().replace(/\s+/g, ' ');
  if (!nombre) { $r('finStatus').textContent = 'Escribe tu nombre'; return; }
  if (!/^[\p{L}\p{N} ._-]{1,16}$/u.test(nombre)) { $r('finStatus').textContent = 'Usa solo letras, números y espacios (máx. 16)'; return; }
  try { localStorage.setItem(PLAYER_NAME_KEY, nombre); } catch (e) {}
  $r('finSave').disabled = true;
  $r('finStatus').textContent = 'Guardando...';
  try {
    const r = await submitScore(nombre, round.result);
    round.saved = true;
    myLastId = r.id;
    $r('finForm').hidden = true;
    $r('finStatus').textContent = `¡Guardado! Quedaste en el puesto ${r.puesto}`;
    refreshRankList();
  } catch (err) {
    $r('finStatus').textContent = 'No se pudo guardar: ' + err.message;
  } finally { $r('finSave').disabled = false; }
});
$r('finAgain').addEventListener('click', newRound);
$r('finClose').addEventListener('click', closeRanking);
document.getElementById('btnRank').addEventListener('click', () => rankOpen && !round.over ? closeRanking() : openRanking());
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyT') { if (rankOpen && !round.over) closeRanking(); else if (!rankOpen) openRanking(); }
  if (e.code === 'Escape' && rankOpen && !round.over) closeRanking();
});
