'use strict';
// Partida de 10 tiros y puntajes máximos (ranking)
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// El ranking vive en el backend de Criollo Play (../servidor/servidor.js). Si el juego se abre desde ese servidor
// (http://localhost:3000/trompo/, la IP del PC o un túnel), lo usa solo. Si no hay servidor (doble click,
// GitHub Pages o el servidor apagado), los récords se guardan en este navegador, sin avisos.

const TIROS_POR_PARTIDA = 10;
const RANK_GAME = 'trompo';             // nombre del juego en el backend
const RANK_SHOW = 10;
const LOCAL_RECORDS = 'trompo.records';
const PLAYER_NAME_KEY = 'criolloplay.nombre';   // compartido entre los juegos de Criollo Play
const RANK_SERVER = '';                 // dirección fija del backend (vacío = usarlo solo si el juego se abrió desde él)

// Puntaje de una partida. Debe ser igual a la fórmula del servidor (JUEGOS.trompo.puntaje).
const PUNTOS = { tapita: 50, segundo: 5 };
const roundPoints = d => d.tapitas * PUNTOS.tapita + d.segundos * PUNTOS.segundo;

const round = { thrown: 0, over: false, result: null, saved: false, waitNext: 0, settle: 0, segundos: 0 };
let rankOpen = false;
const END_SETTLE = 1.0;   // segundos con todo quieto antes de cerrar la partida

// Tapitas que están fuera de la troya ahora (si una vuelve a entrar, deja de contar) y segundos enteros bailando
function roundData() {
  return { tapitas: tapitas.filter(tapaAfuera).length, segundos: Math.min(400, Math.floor(round.segundos)) };
}
// Termina cuando se lanzaron los 10 trompos, el último se cayó y las tapitas quedaron quietas
function updateRound(dt) {
  if (match.mode !== 'practica') return;   // el partido termina sus rondas en js/partido.js
  if (round.over || round.thrown < TIROS_POR_PARTIDA || trompoActivo(tr) || tapasMoviendo()) { round.settle = 0; return; }
  round.settle += dt;
  if (round.settle >= END_SETTLE) endRound();
}
function endRound() {
  if (round.over) return;
  round.over = true;
  round.result = roundData();
  round.saved = false;
  keys.Space = keys.KeyA = keys.KeyD = false; mouseDown = false;
  openRanking();
}
function newRound() {
  quitarTrompo();
  placeTapitas();
  round.thrown = 0; round.over = false; round.result = null; round.waitNext = 0; round.settle = 0; round.segundos = 0;
  ctl.charging = false; ctl.power = 0; ctl.aim = 0; ctl.aimIn = 0; ctl.aimReset = false;
  ctl.ready = true; ctl.sawPress = false; ctl.soltar = true;   // se llega aquí con un click o tecla: hay que soltar antes de cargar
  closeRanking();
  showMsg('');
}

// ---------- Conexión con el backend ----------
function rankBase() {
  if (RANK_SERVER) return RANK_SERVER.replace(/\/$/, '');
  if (/^https?:$/.test(location.protocol) && !location.hostname.endsWith('github.io')) return '';   // mismo servidor
  return null;
}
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
// Punto en el botón 🏆: verde = servidor de puntajes conectado, rojo = sin servidor (récords en este navegador)
const rankDot = document.getElementById('rankDot');
function setRankDot(up) {
  rankDot.classList.toggle('up', up);
  document.getElementById('btnRank').title = up ? 'Mejores puntajes (T) · servidor conectado' : 'Mejores puntajes (T) · sin servidor';
}
function rankServerDown() { rankServer = null; setRankDot(false); }
rankServerUp();
if (rankBase() !== null) setInterval(() => { rankServer = null; rankServerUp(); }, 15000);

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
async function submitScore(nombre, d) {
  if (await rankServerUp()) {
    try {
      const r = await rankFetch('/api/puntajes', { method: 'POST', body: JSON.stringify({ juego: RANK_GAME, nombre, ...d }) });
      return { ...r, where: 'server' };
    } catch (e) {
      if (e.name !== 'AbortError' && !/fetch|network/i.test(e.message)) throw e;   // error de validación: mostrarlo
      rankServerDown();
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

function openRanking() {
  rankOpen = true;
  rankEl.hidden = false;
  const over = round.over && match.mode === 'practica';   // en un partido, T muestra el ranking de práctica
  rankEl.classList.remove('partido'); $r('finModo').hidden = !over; $r('finAgain').textContent = 'Jugar otra vez';
  $r('finTitle').textContent = over ? '¡Se acabaron los tiros!' : '🏆 Mejores puntajes';
  $r('finResult').hidden = !over;
  $r('finForm').hidden = !over || round.saved;
  $r('finAgain').hidden = !over;
  $r('finClose').hidden = over;
  $r('finStatus').textContent = '';
  if (over) {
    const d = round.result;
    $r('finPoints').textContent = roundPoints(d);
    $r('finDetail').innerHTML = `Tapitas fuera de la troya: ${d.tapitas} × ${PUNTOS.tapita} = <b>${d.tapitas * PUNTOS.tapita}</b><br>` +
      `Segundos bailando: ${d.segundos} × ${PUNTOS.segundo} = <b>${d.segundos * PUNTOS.segundo}</b>`;
    let nombre = '';
    try { nombre = localStorage.getItem(PLAYER_NAME_KEY) || ''; } catch (e) {}
    $r('finName').value = nombre;
    if (!round.saved && !isTouchUI()) setTimeout(() => $r('finName').focus(), 50);
  }
  refreshRankList();
}
function closeRanking() { rankEl.hidden = true; rankOpen = false; rankEl.classList.remove('partido'); }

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
    det.textContent = `🔴${r.tapitas} · ${r.segundos} s`;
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

$r('finAgain').addEventListener('click', () => (match.mode === 'rival' ? (match.online ? netRevancha() : startMatch(match.nivel)) : (newRound(), showMsg(startMsg()))));
$r('finClose').addEventListener('click', closeRanking);
document.getElementById('btnRank').addEventListener('click', () => rankOpen && !round.over ? closeRanking() : openRanking());
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyT') { if (rankOpen && !round.over) closeRanking(); else if (!rankOpen) openRanking(); }
  if (e.code === 'Escape' && rankOpen && !round.over) closeRanking();
});
