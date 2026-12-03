'use strict';
// Multijugador en línea con PeerJS (WebRTC): dos navegadores se conectan directo entre sí.
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// Cómo funciona:
//  - El ANFITRIÓN crea la sala (código TROM-1234) y el INVITADO entra con el código (?unirse=1234). El código lleva
//    el lugar y la hora del anfitrión (código % 12, ver SALA_COMBO en js/escena.js): el invitado carga lo mismo de
//    entrada y se conecta una sola vez (reconectar justo después de recargar a veces falla).
//  - Es el partido de siempre (js/partido.js: 10 rondas, cada uno su trompo), pero el rival es el amigo.
//  - Los dos trompos están en la cancha a la vez (chocan y empujan las mismas tapitas), así que hay UNA física:
//    la del anfitrión. Él simula los dos trompos, las tapitas, los choques y los puntos, y le manda todo al invitado
//    ~20 veces por segundo ('st'). El invitado no simula: dibuja lo que llega.
//  - El invitado manda su tiro ('tiro': fuerza y puntería). El anfitrión lo lanza (con el mismo pulso de siempre) y le
//    devuelve el vuelo ('vuelo'). El invitado ve ese vuelo en su pantalla y ahí mide su tirón; manda cuánto se
//    adelantó o atrasó ('tiron'). Al trompo del invitado, el anfitrión lo deja bailando con un giro provisorio
//    hasta que llega el tirón (esperaRed en js/trompo.js).
//  - Cada uno se ve a sí mismo lanzando desde el lugar de siempre (con la cámara detrás): en la pantalla del
//    invitado todo está girado en NET.delta alrededor del centro de la troya.
//  - PeerJS usa un servidor gratuito solo para "presentar" a los jugadores; después los datos van directo.

const PEERJS_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const NET_PREFIX = 'trompo-cl-';   // prefijo de las salas en el servidor público de PeerJS
const NET_HZ = 20;                 // envíos por segundo del anfitrión
const NET_JOIN = (new URLSearchParams(location.search).get('unirse') || '').replace(/\D/g, '').slice(0, 4);
const LOOK_AMIGO = { shirt: 0xf28c28, pants: 0x2f3f5a, cap: 0x222222, hair: 0x2a1a10, trompo: trompoMatRival };   // el otro jugador

const NET = {
  role: null,        // null (sin sala) | 'host' | 'guest'
  peer: null, conn: null, code: null, connected: false, leaving: false,
  names: ['Jugador 1', 'Jugador 2'],   // anfitrión, invitado
  partidoN: 0,       // número de partido (para no mezclar mensajes de una revancha con el anterior)
  delta: 0,          // invitado: cuánto está girado su mundo respecto al del anfitrión
  sendAcc: 0, cargaAcc: 0, cargaEnviada: -1,
  miTiro: false, vueloT0: 0, vueloT: 0, tironEnviado: true,   // invitado: su tiro y su tirón
};
const netCliente = () => NET.role === 'guest' && match.online;   // soy invitado en un partido: no simulo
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
// Girar un punto (x, z) alrededor del centro de la troya
const rotXZ = (x, z, a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
const r3 = v => Math.round(v * 1000) / 1000;

// ---------- Interfaz: la parte "Con un amigo" del menú de modos ----------
function setSalaEstado(html) { $n('salaEstado').innerHTML = html; }
function refreshSala() {
  const enSala = !!NET.role;
  $n('modoSolo').hidden = enSala;   // en una sala solo se juega contra el amigo
  $n('salaInicio').hidden = enSala;
  $n('salaSalir').hidden = !enSala;
  if (enSala) $n('modoVolver').hidden = !(match.online && match.fase !== 'fin');
  if (!enSala) { if (!$n('salaNombre').value) $n('salaNombre').value = miNombre(); return; }
  const otro = NET.names[NET.role === 'host' ? 1 : 0];
  if (match.online) setSalaEstado(`Sala <b class="code">TROM-${NET.code}</b><br>Jugando con ${otro}`);
  else if (NET.role === 'host') setSalaEstado(`Tu sala: <b class="code">TROM-${NET.code}</b><br>Pásale este código a tu amigo. Esperando que entre...`);
  else setSalaEstado(`Conectando a la sala TROM-${NET.code}...`);
}
function updateNetHud() {
  const h = $n('netHud');
  h.hidden = !NET.role;
  if (NET.role) h.innerHTML = `👥 Sala TROM-${NET.code}${NET.connected ? '' : ' · conectando...'}<br>`;
}
$n('salaCrear').addEventListener('click', netHost);
$n('salaUnirse').addEventListener('submit', e => {
  e.preventDefault();
  const code = $n('salaCodigo').value.replace(/\D/g, '');
  if (code.length !== 4) { setSalaEstado('El código tiene 4 números, por ejemplo <b>TROM-4821</b>.'); return; }
  guardarNombre();
  location.href = location.pathname + '?unirse=' + code;   // recarga como invitado (así parte limpio)
});
$n('salaSalir').addEventListener('click', netLeave);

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
    if (msg.t === 'hola') conn.send({ t: 'info', esc: ESC_KEY, hora: HORA_KEY });   // dónde jugamos
    else if (msg.t === 'listo') {
      NET.conn = conn;
      NET.names[1] = limpiaNombre(msg.name) || 'Jugador 2';
      if (NET.names[1] === NET.names[0]) NET.names[1] += ' 2';
      showToast(`👥 ${NET.names[1]} entró a la sala`);
      hostNuevoPartido();
    } else hostOnMsg(msg);
  });
  conn.on('close', () => { if (NET.conn === conn) hostLost(); });
  conn.on('error', () => { if (NET.conn === conn) hostLost(); });
}
// Empieza un partido (el primero o una revancha): el invitado se para en un lugar al azar alrededor de la troya
function hostNuevoPartido() {
  const ang = Math.PI * 1.5 + (Math.random() * 2 - 1) * 110 * DEG;
  netSend({ t: 'partido', n: NET.partidoN + 1, names: NET.names, ang });
  startOnlineMatch(ang);
}
function hostOnMsg(m) {
  if (!match.online) return;
  if (m.t === 'tiro') {   // el invitado lanzó: lo lanza el anfitrión desde donde está parado el invitado
    if (match.fase !== 'tiros' || match.rivalTiro) return;
    const d = lerp(DIST_MIN, DIST_MAX, clamp(+m.p || 0, 0, 1)) * (1 + (Math.random() * 2 - 1) * ERR_DIST);
    const yawG = YAW0 + clamp(+m.a || 0, -AIM_MAX, AIM_MAX) + (Math.random() * 2 - 1) * ERR_AIM;   // en su mundo
    lanzarDesde(trR, HAND_R, yawG - NET.delta, d);
    match.rivalTiro = true; rivalAnim.swing = 0; rivalCarga = null;
    netSend({ t: 'vuelo', n: NET.partidoN, yaw: yawG, d });
  } else if (m.t === 'tiron') {   // su tirón: cuánto se adelantó (−) o atrasó (+) respecto a cuando cayó, o null
    if (trR.tironListo) return;
    trR.tiron = m.e === null ? null : trR.T + clamp(+m.e || 0, -2, 2);
    trR.tironListo = true;
    if (trR.estado === 'baila' && trR.esperaHasta !== null) { trR.esperaHasta = null; tironAlCaer(trR); }
  } else if (m.t === 'carga') rivalCarga = m.p >= 0 ? clamp(+m.p, 0, 1) * 0.8 : null;   // levanta el brazo
  else if (m.t === 'revancha' && match.fase === 'fin') hostNuevoPartido();
}
// Se fue el invitado: la sala sigue abierta esperando a otro
function hostLost() {
  if (NET.leaving) return;
  NET.conn = null;
  const quien = NET.names[1];
  match.online = false;
  startPractice();
  openModo();
  showToast(`👥 ${quien} salió de la sala`);
}

// ---------- Invitado ----------
async function netJoin(code) {
  Object.assign(NET, { role: 'guest', code });
  NET.names[1] = miNombre() || 'Jugador 2';
  updateNetHud();
  showMsg(`Entrando a la sala TROM-${code}...<small>Conectando con tu amigo</small>`);
  try { await loadPeerJS(); } catch (e) { showMsg('Sin conexión<small>' + e.message + '</small>'); setTimeout(backToSolo, 3500); return; }
  const peer = new Peer();
  NET.peer = peer;
  // A veces la negociación de WebRTC falla: si en 9 s no llega respuesta (o da error), se reintenta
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
    espera = setTimeout(reintentar, 9000);
    conn.on('open', () => conn.send({ t: 'hola' }));
    conn.on('data', m => { if (m.t === 'partido') clearTimeout(espera); guestOnData(m); });
    conn.on('error', reintentar);
    conn.on('close', () => { if (NET.conn === conn && NET.connected) guestLost(); else reintentar(); });
  };
  peer.on('open', conectar);
  peer.on('error', err => {
    if (err.type === 'peer-unavailable') {
      showMsg(`No existe la sala TROM-${code}<small>Revisa el código. Volviendo al juego de un jugador...</small>`);
      setTimeout(backToSolo, 3500);
    } else showToast('Problema de conexión: ' + err.type);
  });
}
function guestOnData(m) {
  if (m.t === 'llena') {
    showMsg('La sala está ocupada<small>Ya hay dos jugando. Volviendo al juego de un jugador...</small>');
    NET.leaving = true; setTimeout(backToSolo, 3500);
  } else if (m.t === 'info') {
    // Por si acaso (el código ya trae el lugar y la hora): si el anfitrión juega en otro lugar u hora, recargo
    if (m.esc !== ESC_KEY || m.hora !== HORA_KEY) {
      NET.leaving = true;
      NET.conn?.close(); NET.peer?.destroy();
      location.href = `${location.pathname}?escenario=${encodeURIComponent(m.esc)}&hora=${encodeURIComponent(m.hora)}&unirse=${NET.code}`;
      return;
    }
    netSend({ t: 'listo', name: NET.names[1] });
  } else if (m.t === 'partido') {
    NET.connected = true;
    NET.names = [limpiaNombre(m.names[0]) || 'Jugador 1', limpiaNombre(m.names[1]) || 'Jugador 2'];
    NET.partidoN = m.n - 1;
    updateNetHud();
    showToast(`👥 Estás en la sala de ${NET.names[0]}`);
    startOnlineMatch(+m.ang || 0);
  } else if (m.t === 'vuelo' && m.n === NET.partidoN) {
    // Mi trompo va en el aire: lo veo volar aquí mismo (así el tirón se mide en mi pantalla, sin atraso)
    lanzarDesde(tr, HAND, m.yaw, m.d);
    tr.local = true;
    ring.position.set(tr.to.x, 0.006, tr.to.z); ringTarget.position.copy(ring.position);
    ring.visible = ringTarget.visible = true;
    NET.vueloT0 = performance.now(); NET.vueloT = tr.T; NET.tironEnviado = false;
  } else if (m.t === 'st' && m.n === NET.partidoN) aplicarEstado(m);
  else if (m.t === 'ev') avisoEvento(m.tipo, m.de === 'rival');   // para el anfitrión, el "rival" soy yo
}
function guestLost() {
  if (NET.leaving) return;
  NET.connected = false;
  showMsg('Se cortó la conexión con tu amigo<small>Volviendo al juego de un jugador...</small>');
  setTimeout(backToSolo, 3500);
}
// Mi tiro (llamado desde lanzar en js/controles.js): lo lanza el anfitrión y me devuelve el vuelo
function netTiroInvitado(power, aim) {
  if (NET.miTiro) return;
  NET.miTiro = true;
  netSend({ t: 'tiro', p: r3(power), a: r3(aim) });
}
// Mi tirón: lo mido contra el vuelo que veo aquí y mando cuánto me adelanté o atrasé
const darTironBase = darTiron;
darTiron = function () {
  if (!netCliente()) return darTironBase();
  if (NET.tironEnviado || !NET.vueloT0) return;
  const e = (performance.now() - NET.vueloT0) / 1000 - NET.vueloT;
  if (e > TIRON_VENTANA) return;
  NET.tironEnviado = true;
  netSend({ t: 'tiron', e: r3(e) });
  tr.tiron = NET.vueloT + e;   // el anillo se pone verde
  const c = calidadTiron({ qFijo: null, tiron: NET.vueloT + e, T: NET.vueloT });
  if (e > TIRON_BUENO) showToast('Tirón tarde', 'malo'); else showToast(c.txt, c.cls);
};

// ---------- El partido en línea (los dos) ----------
// ang: dónde está parado el invitado alrededor de la troya, en el mundo del anfitrión
function startOnlineMatch(ang) {
  NET.partidoN++;
  closeModo(); closeRanking();
  match.mode = 'rival'; match.online = true; match.ronda = 0; match.nivel = null; match.zurdo = false;
  const otro = NET.names[NET.role === 'host' ? 1 : 0];
  RIVAL = { name: otro, nivel: 'Amigo', look: LOOK_AMIGO, baile: { ladeo: 0, endereza: 1, roce: 1 } };
  Object.assign(trR, RIVAL.baile);
  trR.s = 1;
  trR.esperaRed = NET.role === 'host';   // el anfitrión espera el tirón del invitado
  match.pts = { jugador: statsVacias(), rival: statsVacias() };
  retirar(tr); retirar(trR);
  tr.local = false;
  if (!trompos.includes(trR)) trompos.push(trR);
  placeTapitas();
  const A0 = Math.atan2(HAND.z, HAND.x);   // dónde estoy yo (siempre en el mismo lugar)
  NET.delta = A0 - ang;
  ubicarRival(NET.role === 'host' ? ang : A0 + NET.delta);   // al anfitrión, el invitado lo ve en ang; al revés, girado
  ctl.charging = false; ctl.power = 0; ctl.aim = 0; ctl.aimIn = 0; ctl.ready = true; ctl.soltar = true;
  NET.miTiro = false; NET.tironEnviado = true; NET.vueloT0 = 0;
  document.body.classList.add('partido');
  el('mName0').textContent = 'Tú';
  el('mName1').textContent = otro;
  if (NET.role === 'host') empezarRonda(`Contra ${otro}`);
  else { match.fase = 'aviso'; match.jugadorTiro = match.rivalTiro = false; showMsg(`Ronda 1 de ${RONDAS}<small>Contra ${otro}</small>`); }
}
function netRevancha() {
  if (NET.role === 'host') hostNuevoPartido();
  else { netSend({ t: 'revancha' }); showToast(`Esperando a ${NET.names[0]}...`); }
}

// ---------- Lo que manda el anfitrión y cómo lo dibuja el invitado ----------
const ESTADOS = ['nada', 'vuelo', 'baila', 'cae', 'tendido'];
const empacar = T => [ESTADOS.indexOf(T.estado), r3(T.pos.x), r3(T.pos.y), r3(T.pos.z), r3(T.theta), r3(T.phi),
  Math.round(T.w * 10) / 10, T.s, Math.round(T.baile * 100) / 100, r3(T.yaw), r3(T.t), r3(T.T)];
function estadoPartido() {
  const pts = p => ({ ...p, segundos: Math.round(p.segundos * 100) / 100 });
  return {
    t: 'st', n: NET.partidoN, f: match.fase, r: match.ronda, jt: match.jugadorTiro, rt: match.rivalTiro,
    pts: [pts(match.pts.jugador), pts(match.pts.rival)], ca: ctl.charging ? r3(ctl.power) : -1,
    A: empacar(tr), B: empacar(trR), tap: tapitas.map(t => [r3(t.pos.x), r3(t.pos.y), r3(t.pos.z)]),
  };
}
// Un trompo que llega por la red (girado a mi mundo)
function desempacar(T, a) {
  if (T === tr && T.local) return;   // mi trompo va en el aire en mi pantalla: el vuelo es mío
  const est = ESTADOS[a[0]] || 'nada';
  T.baile = a[8];
  if (est === 'nada') { if (T.mesh) retirar(T); T.estado = 'nada'; return; }
  const [x, z] = rotXZ(a[1], a[3], NET.delta);
  if (!T.netPos) T.netPos = new V3();
  T.netPos.set(x, a[2], z);
  if (!T.mesh) {   // apareció: se crea y se pone donde va
    T.mesh = buildTrompo(T === tr ? trompoMat : trompoMatRival);
    scene.add(T.mesh.root);
    T.pos.copy(T.netPos); T.giro = 0;
  }
  T.estado = est; T.theta = a[4]; T.phi = a[5] + NET.delta; T.w = a[6]; T.s = a[7];
  T.yaw = a[9] + NET.delta; T.t = a[10]; T.T = a[11];
}
let estadoPrevio = null;
function aplicarEstado(m) {
  const prev = estadoPrevio || { f: null, r: -1, jt: false };
  estadoPrevio = m;
  match.fase = m.f; match.ronda = m.r;
  match.rivalTiro = m.jt;                       // para mí, el "rival" es el anfitrión
  if (m.r !== prev.r) { NET.miTiro = false; }    // ronda nueva: puedo volver a tirar
  match.jugadorTiro = m.rt || NET.miTiro;
  match.pts = { jugador: m.pts[1], rival: m.pts[0] };
  rivalCarga = m.ca >= 0 ? m.ca * 0.8 : null;
  if (m.jt && !prev.jt && m.r === prev.r) rivalAnim.swing = 0;   // lanzó
  if (m.f === 'aviso' && (prev.f !== 'aviso' || m.r !== prev.r) && m.r > 0) showMsg(`Ronda ${m.r + 1} de ${RONDAS}`);
  if (m.f === 'tiros' && prev.f === 'aviso') showMsg('');
  desempacar(tr, m.B); desempacar(trR, m.A);    // B = el trompo del invitado (yo), A = el del anfitrión
  m.tap.forEach((p, i) => {
    const t = tapitas[i]; if (!t) return;
    const [x, z] = rotXZ(p[0], p[2], NET.delta);
    if (!t.netPos) { t.netPos = new V3(); t.pos.set(x, p[1], z); }
    t.netPos.set(x, p[1], z);
  });
  if (m.f === 'fin' && prev.f !== 'fin') finPartido();
}
// Cada cuadro del invitado (en vez de la física: js/trompo.js llama esto)
function netPasoCliente(dt) {
  const k = 1 - Math.exp(-15 * dt);
  for (const T of [tr, trR]) {
    if (!T.mesh) continue;
    if (T === tr && T.local) {   // mi trompo en el aire: el vuelo lo hago aquí
      T.t += dt; T.vel.y -= 9.8 * dt; T.pos.addScaledVector(T.vel, dt);
      if (T.t >= T.T) {   // cayó: desde aquí lo mueve el anfitrión
        T.local = false; T.pos.copy(T.to); T.estado = 'baila'; T.w = 60; T.theta = 0.2; T.phi = phiVuelo(T);
        if (!T.netPos) T.netPos = new V3();
        T.netPos.copy(T.to);
        ring.visible = ringTarget.visible = false;
      }
    } else if (T.netPos) {
      T.pos.lerp(T.netPos, k);
      if (T.estado === 'vuelo') T.t = Math.min(T.T, T.t + dt);
    }
    T.giro += T.s * T.w * dt;
    syncTrompo(T);
  }
  for (const t of tapitas) if (t.netPos) { t.pos.lerp(t.netPos, k); syncTapa(t); }
  // El anillo del tirón y el cordel (igual que en js/trompo.js)
  if (tr.local) {
    const kk = clamp(1 - tr.t / tr.T, 0, 1);
    ring.scale.setScalar(0.045 + kk * 0.3);
    ringMat.opacity = 0.45 + 0.5 * (1 - kk);
    ringMat.color.set(NET.tironEnviado ? 0x9fe07a : 0xffffff);
  }
  cordel.visible = tr.local && tr.t < 0.14;
  if (cordel.visible) {
    const a = cordelGeo.attributes.position.array, mano = handWorld();
    a[0] = mano.x; a[1] = mano.y; a[2] = mano.z; a[3] = tr.pos.x; a[4] = tr.pos.y + 0.06; a[5] = tr.pos.z;
    cordelGeo.attributes.position.needsUpdate = true;
  }
}

// ---------- Cada cuadro ----------
function netUpdate(dt) {
  if (!NET.role || !match.online || !NET.conn?.open) return;
  if (NET.role === 'host') {
    // Si el tirón del invitado no llegó a tiempo, cuenta como "sin tirón"
    if (trR.esperaHasta !== null && time > trR.esperaHasta) { trR.esperaHasta = null; trR.tironListo = true; tironAlCaer(trR); }
    NET.sendAcc += dt;
    if (NET.sendAcc >= 1 / NET_HZ) { NET.sendAcc = 0; netSend(estadoPartido()); }
  } else {
    // Mi brazo cargando (para que el anfitrión me vea levantarlo), ~10 veces por segundo
    NET.cargaAcc += dt;
    const carga = ctl.charging ? r3(ctl.power) : -1;
    if (NET.cargaAcc >= 0.1 && carga !== NET.cargaEnviada) { NET.cargaAcc = 0; NET.cargaEnviada = carga; netSend({ t: 'carga', p: carga }); }
    // Si no apreté el tirón a tiempo, aviso que fue "sin tirón"
    if (!NET.tironEnviado && NET.vueloT0 && (performance.now() - NET.vueloT0) / 1000 > NET.vueloT + TIRON_VENTANA) {
      NET.tironEnviado = true; netSend({ t: 'tiron', e: null }); showToast('Sin tirón', 'malo');
    }
  }
}
