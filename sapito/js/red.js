'use strict';
// Multijugador en línea con PeerJS (WebRTC): dos navegadores se conectan directo entre sí.
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// Cómo funciona:
//  - El ANFITRIÓN crea la sala (código SAPO-1234) y tira primero. El INVITADO entra con el código (?unirse=1234).
//    El código lleva el lugar y la hora del anfitrión (código % 12, ver SALA_COMBO en js/escena.js): así el invitado
//    carga lo mismo de entrada y se conecta una sola vez (reconectar justo después de recargar a veces falla).
//  - Es el mismo partido de siempre (js/partido.js: 3 turnos de 10 tejos intercalados), pero el rival es el amigo.
//  - El que tira manda en su turno: simula sus tejos y le manda al otro ~30 veces por segundo cómo van (posición,
//    giro y resultado de cada tejo, y sus barras de puntería y fuerza). El que mira no simula: solo los dibuja.
//    Al terminar los 10 tejos, el que tiró manda sus puntos ('fin') y los dos pasan al turno siguiente.
//  - PeerJS usa un servidor gratuito solo para "presentar" a los jugadores; después los datos van directo.

const PEERJS_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const NET_PREFIX = 'sapito-cl-';   // prefijo de las salas en el servidor público de PeerJS
const NET_HZ = 30;                 // envíos por segundo del que tira
const NET_JOIN = (new URLSearchParams(location.search).get('unirse') || '').replace(/\D/g, '').slice(0, 4);

const NET = {
  role: null,        // null (sin sala) | 'host' | 'guest'
  peer: null, conn: null, code: null, connected: false, leaving: false,
  names: ['Jugador 1', 'Jugador 2'],   // anfitrión, invitado
  partidoN: 0,       // número de partido (para no mezclar mensajes de una revancha con el anterior)
  sendAcc: 0,
};
const netWatching = () => match.online && match.phase === 'jugando' && !match.players[match.idx].human;   // está tirando mi amigo
const limpiaNombre = s => String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const $n = id => document.getElementById(id);
function miNombre() {
  let n = '';
  try { n = localStorage.getItem(PLAYER_NAME_KEY) || ''; } catch (e) {}
  return limpiaNombre(n);
}
function guardarNombre() {
  const n = limpiaNombre($n('salaNombre').value);
  if (n) try { localStorage.setItem(PLAYER_NAME_KEY, n); } catch (e) {}
  return n;
}

function loadPeerJS() {
  if (window.Peer) return Promise.resolve();
  return new Promise((ok, falla) => {
    const s = document.createElement('script');
    s.src = PEERJS_URL;
    s.onload = ok;
    s.onerror = () => falla(new Error('No se pudo cargar PeerJS (¿hay internet?)'));
    document.head.appendChild(s);
  });
}

// ---------- Interfaz: la parte "Con un amigo" del menú de modos ----------
function setSalaEstado(html) { $n('salaEstado').innerHTML = html; }
function refreshSala() {
  const enSala = !!NET.role;
  $n('modoSolo').hidden = enSala;   // en una sala solo se juega contra el amigo
  $n('salaInicio').hidden = enSala;
  $n('salaSalir').hidden = !enSala;
  $n('modoVolver').hidden = !(match.online && match.phase !== 'fin' && match.phase !== 'idle');
  if (!enSala) { if (!$n('salaNombre').value) $n('salaNombre').value = miNombre(); return; }
  const otro = NET.names[NET.role === 'host' ? 1 : 0];
  if (match.online) setSalaEstado(`Sala <b class="code">SAPO-${NET.code}</b><br>Jugando con ${otro}`);
  else if (NET.role === 'host') setSalaEstado(`Tu sala: <b class="code">SAPO-${NET.code}</b><br>Pásale este código a tu amigo (se juega de a 2). Esperando que entre...`);
  else setSalaEstado(`Conectando a la sala SAPO-${NET.code}...`);
}
function updateNetHud() {
  const h = $n('netHud');
  h.hidden = !NET.role;
  if (NET.role) h.innerHTML = `👥 Sala SAPO-${NET.code}${NET.connected ? '' : ' · conectando...'}<br>`;
}

$n('salaCrear').addEventListener('click', netHost);
$n('salaUnirse').addEventListener('submit', e => {
  e.preventDefault();
  const code = $n('salaCodigo').value.replace(/\D/g, '');
  if (code.length !== 4) { setSalaEstado('El código tiene 4 números, por ejemplo <b>SAPO-4821</b>.'); return; }
  guardarNombre();
  location.href = location.pathname + '?unirse=' + code;   // recarga como invitado (así parte limpio)
});
$n('salaSalir').addEventListener('click', netLeave);
$n('modoVolver').addEventListener('click', closeModo);

// Salir de la sala: corta la conexión y vuelve al juego normal en el mismo lugar y hora
function netLeave() {
  NET.leaving = true;
  NET.conn?.close();
  NET.peer?.destroy();
  backToSolo();
}
function backToSolo() { location.href = `${location.pathname}?escenario=${ESC_KEY}&hora=${HORA_KEY}`; }
function netSend(msg) { if (NET.conn?.open) NET.conn.send(msg); }

// ---------- Anfitrión ----------
async function netHost() {
  if (NET.role) return;
  NET.names[0] = guardarNombre() || 'Jugador 1';
  setSalaEstado('Creando sala...');
  try { await loadPeerJS(); } catch (e) { setSalaEstado(e.message); return; }
  const intentar = n => {
    const combo = ESC_KEYS.indexOf(ESC_KEY) * 3 + Object.keys(HORAS).indexOf(HORA_KEY);   // 0..11
    const code = String((84 + Math.floor(Math.random() * 749)) * 12 + combo);              // 1008..9995, código % 12 = combo
    const peer = new Peer(NET_PREFIX + code);
    peer.on('open', () => {
      Object.assign(NET, { role: 'host', peer, code, connected: true });
      refreshSala(); updateNetHud();
    });
    peer.on('connection', hostAccept);
    peer.on('error', err => {
      if (err.type === 'unavailable-id' && n < 5) { peer.destroy(); intentar(n + 1); }   // código ocupado: otro
      else if (!NET.role) setSalaEstado('No se pudo crear la sala (' + err.type + ').');
      else showToast('Problema de conexión: ' + err.type);
    });
  };
  intentar(0);
}
function hostAccept(conn) {
  conn.on('data', msg => {
    if (NET.conn && NET.conn !== conn) { conn.send({ t: 'llena' }); return; }   // ya hay alguien jugando
    if (msg.t === 'hola') {
      // Primero le cuento dónde jugamos, para que cargue el mismo lugar y la misma hora
      conn.send({ t: 'info', esc: ESC_KEY, hora: HORA_KEY });
    } else if (msg.t === 'listo') {
      NET.conn = conn;
      NET.names[1] = limpiaNombre(msg.name) || 'Jugador 2';
      if (NET.names[1] === NET.names[0]) NET.names[1] += ' 2';
      showToast(`👥 ${NET.names[1]} entró a la sala`);
      conn.send({ t: 'partido', n: NET.partidoN + 1, names: NET.names });
      startOnlineMatch();
    } else onPartidoMsg(msg);
  });
  conn.on('close', () => { if (NET.conn === conn) hostLost(); });
  conn.on('error', () => { if (NET.conn === conn) hostLost(); });
}
// Se fue el invitado: la sala sigue abierta esperando a otro
function hostLost() {
  if (NET.leaving) return;
  NET.conn = null;
  const quien = NET.names[1];
  match.mode = 'practica'; match.phase = 'idle'; match.online = false; match.me = 0;
  setRival(null);
  document.body.classList.remove('partido');
  newRound();
  openModo();
  showToast(`👥 ${quien} salió de la sala`);
}

// ---------- Invitado ----------
async function netJoin(code) {
  Object.assign(NET, { role: 'guest', code });
  NET.names[1] = miNombre() || 'Jugador 2';
  updateNetHud();
  showMsg(`Entrando a la sala SAPO-${code}...<small>Conectando con tu amigo</small>`);
  try { await loadPeerJS(); } catch (e) { showMsg('Sin conexión<small>' + e.message + '</small>'); setTimeout(backToSolo, 3500); return; }
  const peer = new Peer();
  NET.peer = peer;
  // A veces la primera negociación de WebRTC falla (sobre todo justo después de recargar): se reintenta
  let intentos = 0, espera = null;
  const conectar = () => {
    intentos++;
    const conn = peer.connect(NET_PREFIX + code, { reliable: true });
    NET.conn = conn;
    const reintentar = () => {
      if (NET.conn !== conn || NET.connected || NET.leaving) return;
      clearTimeout(espera);
      conn.close();
      if (intentos < 4) setTimeout(conectar, 1000);
      else { showMsg('No se pudo conectar con tu amigo<small>Volviendo al juego de un jugador...</small>'); setTimeout(backToSolo, 3500); }
    };
    espera = setTimeout(reintentar, 9000);   // si en 9 s no llegó nada, probar de nuevo
    conn.on('open', () => conn.send({ t: 'hola' }));
    conn.on('data', m => { if (m.t === 'partido') clearTimeout(espera); guestOnData(m); });
    conn.on('error', reintentar);
    conn.on('close', () => { if (NET.conn === conn && NET.connected) guestLost(); else reintentar(); });
  };
  peer.on('open', conectar);
  peer.on('error', err => {
    if (err.type === 'peer-unavailable') {
      showMsg(`No existe la sala SAPO-${code}<small>Revisa el código. Volviendo al juego de un jugador...</small>`);
      setTimeout(backToSolo, 3500);
    } else showToast('Problema de conexión: ' + err.type);
  });
}
function guestOnData(msg) {
  if (msg.t === 'llena') {
    showMsg('La sala está ocupada<small>Ya hay dos jugando. Volviendo al juego de un jugador...</small>');
    NET.leaving = true; setTimeout(backToSolo, 3500);
  } else if (msg.t === 'info') {
    // Por si acaso (el código ya trae el lugar y la hora): si el anfitrión juega en otro lugar u hora, recargo con los mismos
    if (msg.esc !== ESC_KEY || msg.hora !== HORA_KEY) {
      NET.leaving = true;
      NET.conn?.close(); NET.peer?.destroy();   // cerrar bien, así el anfitrión queda libre para la conexión nueva
      location.href = `${location.pathname}?escenario=${encodeURIComponent(msg.esc)}&hora=${encodeURIComponent(msg.hora)}&unirse=${NET.code}`;
      return;
    }
    netSend({ t: 'listo', name: NET.names[1] });
  } else if (msg.t === 'partido') {
    NET.connected = true;
    NET.names = [limpiaNombre(msg.names[0]) || 'Jugador 1', limpiaNombre(msg.names[1]) || 'Jugador 2'];
    NET.partidoN = msg.n - 1;
    updateNetHud();
    showToast(`👥 Entraste a la sala de ${NET.names[0]}`);
    startOnlineMatch();
  } else onPartidoMsg(msg);
}
function guestLost() {
  if (NET.leaving) return;
  NET.connected = false;
  showMsg('Se cortó la conexión con tu amigo<small>Volviendo al juego de un jugador...</small>');
  setTimeout(backToSolo, 3500);
}

// ---------- El partido en línea ----------
function startOnlineMatch() {
  NET.partidoN++;
  NET.pendiente = false;
  closeModo(); closeRanking();
  match.mode = 'partido'; match.online = true; match.nivel = 'amigo';
  match.me = NET.role === 'host' ? 0 : 1;
  setRival('amigo');   // el personaje del invitado (js/personaje.js); el del anfitrión es rigs.jugador
  match.players = NET.names.map((n, i) => ({ name: i === match.me ? 'Tú' : n, human: i === match.me, turns: [] }));
  match.turn = 0; match.idx = 0;
  document.body.classList.add('partido');
  el('mName0').textContent = match.players[0].name;
  el('mName1').textContent = match.players[1].name;
  updateNetHud();
  beginTurn();
}
// Revancha: el primero que la pide la empieza en los dos navegadores
function netRevancha() {
  netSend({ t: 'revancha', n: NET.partidoN + 1 });
  startOnlineMatch();
}
// Terminé mis 10 tejos (llamada desde partidoTurnEnd): mando cómo quedó todo y mis puntos
function netTurnEnd(pts) {
  netSend(estadoTurno());
  netSend({ t: 'fin', n: NET.partidoN, turn: match.turn, idx: match.idx, pts });
}

const r3 = v => Math.round(v * 1000) / 1000;
function estadoTurno() {
  return {
    t: 'st', n: NET.partidoN, turn: match.turn, idx: match.idx, tiros: round.thrown,
    aim: r3(ctl.aim), ai: r3(ctl.aimIn), pw: r3(ctl.power), ch: ctl.charging,
    tj: tejos.map(t => [r3(t.pos.x), r3(t.pos.y), r3(t.pos.z), r3(t.q.x), r3(t.q.y), r3(t.q.z), r3(t.q.w), t.state, t.result, t.mesh.visible ? 1 : 0]),
  };
}
// ¿El mensaje es del turno que estoy mirando? Si mi amigo ya va en el turno siguiente (yo sigo en el aviso
// de cambio), me adelanto.
function esTurnoActual(m) {
  if (m.n !== NET.partidoN) return false;
  if (match.phase === 'cambio') {
    const sigIdx = match.idx === 0 ? 1 : 0, sigTurn = match.idx === 0 ? match.turn : match.turn + 1;
    if (m.turn === sigTurn && m.idx === sigIdx) nextTurn();
  }
  return netWatching() && m.turn === match.turn && m.idx === match.idx;
}
function onPartidoMsg(m) {
  if (m.t === 'revancha') {
    if (m.n !== NET.partidoN + 1) return;   // ya la empecé yo (los dos apretaron a la vez)
    if (match.phase === 'fin') startOnlineMatch(); else NET.pendiente = true;   // empieza apenas termine aquí
  } else if (m.t === 'st') {
    if (esTurnoActual(m)) aplicarEstado(m);
  } else if (m.t === 'fin') {
    if (!esTurnoActual(m)) return;
    for (const tj of tejos) { tj.pos.copy(tj.netPos); tj.q.copy(tj.netQ); syncTejo(tj); }
    ctl.charging = false;
    round.over = true; round.result = roundData();
    partidoTurnEnd(m.pts);   // los puntos los dice el que tiró
  }
}
// Mi amigo está tirando: muevo sus barras, su personaje y sus tejos según lo que llega
function aplicarEstado(m) {
  ctl.aim = m.aim; ctl.aimIn = m.ai; ctl.power = m.pw; ctl.charging = m.ch;
  if (m.tiros > round.thrown) {   // lanzó
    if (intro.active) endIntro();
    personajeLanzo();
    round.thrown = m.tiros; ctl.lastPower = m.pw; showMsg('');
  }
  m.tj.forEach((s, i) => {
    let tj = tejos[i];
    if (!tj) {
      const mesh = new THREE.Mesh(tejoGeo, currentTejoMat());
      mesh.castShadow = true; scene.add(mesh);
      tj = { mesh, pos: new V3(s[0], s[1], s[2]), q: new THREE.Quaternion(s[3], s[4], s[5], s[6]), vel: new V3(), w: new V3(),
        net: true, netPos: new V3(), netQ: new THREE.Quaternion(), state: s[7], result: null };
      tejos.push(tj);
    }
    tj.netPos.set(s[0], s[1], s[2]);
    tj.netQ.set(s[3], s[4], s[5], s[6]).normalize();
    tj.state = s[7];
    if (s[8] !== tj.result) {   // cayó en algo: la rana se lo traga, el molino gira
      if (s[8] === 'rana') frogGulp();
      if (s[8] === 'molino') molinoSpin += 4;
      tj.result = s[8];
    }
    tj.mesh.visible = !!s[9];
  });
}

// ---------- Cada cuadro ----------
function netUpdate(dt) {
  if (!match.online) return;
  if (NET.pendiente && match.phase === 'fin') { closeRanking(); startOnlineMatch(); return; }
  if (netWatching()) {
    // Suaviza los tejos de mi amigo hacia lo último que llegó
    const k = 1 - Math.exp(-25 * dt);
    for (const tj of tejos) if (tj.net) { tj.pos.lerp(tj.netPos, k); tj.q.slerp(tj.netQ, k); }
  } else if (match.phase === 'jugando' && match.players[match.idx].human) {
    NET.sendAcc += dt;
    if (NET.sendAcc >= 1 / NET_HZ) { NET.sendAcc = 0; netSend(estadoTurno()); }
  }
}
