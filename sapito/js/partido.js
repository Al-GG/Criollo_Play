'use strict';
// Modos de juego: práctica (10 tejos, ranking) o partido contra un rival: 3 turnos de 10 tejos, intercalados
// (tú, el rival, tú, el rival...). Gana el que suma más.
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// El rival es "el otro jugador": su turno lo juega la computadora (rivalThink) o, en línea, un amigo (js/red.js).
// En línea, players[0] es el anfitrión y players[1] el invitado; match.me dice cuál soy yo en este navegador.

const TURNOS = 3;
// Dónde hay que tirar para meterla en cada lugar (fuerza 0..1 y puntería en grados), calibrado con la física
// sin pulso ni aire. "margen" = ancho de fuerza que igual entra. Si se cambia la física, hay que volver a calibrar.
const RIVAL_TARGETS = {
  rana:    [{ p: 0.5915, aim: -0.32 }],
  molino:  [{ p: 0.4685, aim: -0.34 }],
  puente:  [{ p: 0.4648, aim: -3.58 }, { p: 0.4573, aim: 2.87 }],
  agujero: [{ p: 0.572, aim: -2.83 }, { p: 0.5652, aim: 2.86 }, { p: 0.6695, aim: 0.66 }],
};
// Rivales de la computadora: error al apuntar (fuerza y grados) y a qué le tiran más
const RIVALES = {
  facil:   { name: 'la Tía Juanita', nivel: 'Fácil',   errP: 0.022, errAim: 0.55, quiere: { agujero: 0.65, puente: 0.2, molino: 0.1, rana: 0.05 } },
  normal:  { name: 'Don Lucho',      nivel: 'Normal',  errP: 0.012, errAim: 0.3,  quiere: { agujero: 0.4, puente: 0.25, molino: 0.15, rana: 0.2 } },
  dificil: { name: 'el Campeón',     nivel: 'Difícil', errP: 0.012, errAim: 0.28, quiere: { agujero: 0.25, puente: 0.15, molino: 0.2, rana: 0.4 } },
};

const match = {
  mode: 'practica',   // 'practica' o 'partido'
  nivel: null,
  players: [],        // [{ name, human, turns: [puntos por turno] }]
  turn: 0, idx: 0,    // turno (0..2) y quién tira ahora (0 = tú, 1 = rival)
  phase: 'idle',      // 'jugando' | 'cambio' | 'fin'
  t: 0, ai: null,
  online: false, me: 0,   // en línea con un amigo (js/red.js) y cuál de los dos soy yo
};
let modoOpen = false;
const uiBlocked = () => rankOpen || modoOpen || (!!NET_JOIN && !match.online);   // el invitado espera a que empiece el partido
const isHumanTurn = () => match.mode !== 'partido' || (match.phase === 'jugando' && match.players[match.idx].human);
const currentTejoMat = () => (match.mode === 'partido' && match.idx === 1 ? rivalTejoMat : tejoMat);
const totalOf = i => match.players[i].turns.reduce((a, b) => a + b, 0);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;   // ~normal, desvío ≈ 1

// ---------- Elegir modo ----------
const modoEl = document.getElementById('modo');
function openModo() {
  if (rankOpen) closeRanking();
  modoOpen = true; modoEl.hidden = false; showMsg('');
  refreshSala();   // la parte de jugar con un amigo (js/red.js)
}
function closeModo() { modoOpen = false; modoEl.hidden = true; }
modoEl.querySelectorAll('[data-modo]').forEach(b => b.addEventListener('click', () => {
  closeModo();
  if (b.dataset.modo === 'practica') startPractice(); else startMatch(b.dataset.modo);
}));

function startPractice() {
  match.mode = 'practica'; match.phase = 'idle'; match.online = false; match.me = 0;
  setRival(null);
  document.body.classList.remove('partido');
  newRound();
}
function startMatch(nivel) {
  const r = RIVALES[nivel];
  match.mode = 'partido'; match.nivel = nivel; match.online = false; match.me = 0;
  setRival(nivel);   // su personaje (js/personaje.js)
  match.players = [{ name: 'Tú', human: true, turns: [] }, { name: r.name, human: false, turns: [] }];
  match.turn = 0; match.idx = 0;
  document.body.classList.add('partido');
  el('mName0').textContent = 'Tú';
  el('mName1').textContent = r.name;
  beginTurn();
}
// Empieza el turno de quien le toca: mesa limpia y 10 tejos
function beginTurn() {
  newRound();
  match.phase = 'jugando'; match.ai = null; match.t = 0;
  const p = match.players[match.idx];
  showMsg(`Turno ${match.turn + 1} de ${TURNOS}<small>${p.human ? '¡Te toca! 10 tejos' : `Le toca a ${p.name}`}</small>`);
}
// Llamada desde puntajes.js cuando el que tira terminó sus 10 tejos y todo quedó quieto.
// En línea, al que mira le llegan los puntos del que tiró (js/red.js), que es quien manda en su turno.
function partidoTurnEnd(pts = roundPoints(roundData())) {
  const p = match.players[match.idx];
  if (match.online && p.human) netTurnEnd(pts);   // le aviso a mi amigo cuántos hice
  p.turns.push(pts);
  match.phase = 'cambio'; match.t = 0;
  showMsg(`${p.human ? 'Hiciste' : p.name + ' hizo'} ${pts} puntos<small>Turno ${match.turn + 1} de ${TURNOS}</small>`);
}
function nextTurn() {
  if (match.idx === 0) match.idx = 1;
  else { match.idx = 0; match.turn++; }
  if (match.turn >= TURNOS) return endMatch();
  clearTejos();
  beginTurn();
}

// ---------- El rival de la computadora ----------
// Elige a qué tirarle, apunta de a poco, carga la fuerza a la vista y suelta. Usa las mismas barras que el jugador.
function pickTarget(quiere) {
  let r = Math.random(), tipo = 'agujero';
  for (const [k, w] of Object.entries(quiere)) { if ((r -= w) <= 0) { tipo = k; break; } }
  const lista = RIVAL_TARGETS[tipo];
  return lista[Math.floor(Math.random() * lista.length)];
}
function rivalThink(dt) {
  const r = RIVALES[match.nivel];
  if (!match.ai) {
    if (!canThrow() || round.thrown >= TEJOS_POR_PARTIDA) return;
    const tg = pickTarget(r.quiere);
    match.ai = { step: 'pensar', t: 0, p: clamp(tg.p + gauss() * r.errP, 0.02, 1), aim: clamp((tg.aim + gauss() * r.errAim) * DEG, -AIM_MAX, AIM_MAX) };
  }
  const ai = match.ai;
  ai.t += dt;
  if (ai.step === 'pensar') {
    if (ai.t > 0.25) { ai.step = 'apuntar'; ai.t = 0; ctl.aimReset = false; }
  } else if (ai.step === 'apuntar') {
    const d = ai.aim - ctl.aim;
    ctl.aimIn = clamp(d / (1.2 * DEG), -1, 1);   // para que la barra de puntería se ilumine
    ctl.aim += d * Math.min(1, dt * 7);
    if (Math.abs(d) < 0.03 * DEG || ai.t > 0.6) { ctl.aim = ai.aim; ctl.aimIn = 0; ai.step = 'cargar'; ai.t = 0; ctl.charging = true; ctl.power = 0; }
  } else if (ai.step === 'cargar') {
    ctl.power = Math.min(ai.p, ctl.power + POWER_RATE * 1.8 * dt);
    if (ctl.power >= ai.p) { ctl.charging = false; throwTejo(ai.p, ai.aim); match.ai = null; }
  }
}

function updatePartido(dt) {
  if (match.mode !== 'partido') return;
  match.t += dt;
  if (match.phase === 'jugando' && !match.players[match.idx].human && !rankOpen && !match.online) rivalThink(dt);
  if (match.phase === 'cambio' && match.t > 2.2) nextTurn();
  updateMarcador();
}

// ---------- Marcador (arriba a la derecha, en vez del logo) ----------
function updateMarcador() {
  const enJuego = match.phase === 'jugando' ? roundPoints(roundData()) : 0;
  for (let i = 0; i < 2; i++) {
    el('mPts' + i).textContent = totalOf(i) + (i === match.idx ? enJuego : 0);
    el('mFila' + i).classList.toggle('activo', match.phase === 'jugando' && i === match.idx);
  }
  el('mTurno').textContent = match.phase === 'fin' ? 'Final' : `Turno ${Math.min(match.turn + 1, TURNOS)} de ${TURNOS}`;
}

// ---------- Final del partido ----------
function endMatch() {
  match.phase = 'fin';
  updateMarcador();
  const otro = match.players[1 - match.me];
  const [yo, rival] = [totalOf(match.me), totalOf(1 - match.me)];
  rankOpen = true;
  rankEl.hidden = false;
  rankEl.classList.add('partido');
  $r('finTitle').textContent = yo > rival ? '¡Ganaste! 🎉' : yo < rival ? `Ganó ${otro.name}` : '¡Empate!';
  $r('finResult').hidden = false;
  $r('finPoints').textContent = `${yo} – ${rival}`;
  $r('finDetail').innerHTML = `<table class="turnos"><tr><th></th>${match.players[0].turns.map((_, i) => `<th>Turno ${i + 1}</th>`).join('')}<th>Total</th></tr>` +
    match.players.map((p, i) => `<tr><td>${p.human ? 'Tú' : p.name}</td>${p.turns.map(t => `<td>${t}</td>`).join('')}<td><b>${totalOf(i)}</b></td></tr>`).join('') + '</table>';
  $r('finForm').hidden = true;
  $r('finStatus').textContent = '';
  $r('finAgain').hidden = false; $r('finAgain').textContent = 'Revancha';
  $r('finModo').hidden = false; $r('finModo').textContent = match.online ? 'Salir de la sala' : 'Cambiar modo';
  $r('finClose').hidden = true;
  showMsg('');
}
$r('finModo').addEventListener('click', () => { if (match.online) return netLeave(); closeRanking(); openModo(); });
