'use strict';
// Multijugador en línea con PeerJS (WebRTC): hasta 3 navegadores se conectan directo entre sí.
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// Cómo funciona:
//  - El ANFITRIÓN crea la sala (código TROM-1234) y hasta 2 INVITADOS entran con el código (?unirse=1234). El código
//    lleva el lugar y la hora del anfitrión (código % 12, ver SALA_COMBO en js/escena.js): cada invitado carga lo mismo
//    de entrada y se conecta una sola vez (reconectar justo después de recargar a veces falla).
//  - Cuando ya entró al menos uno, el anfitrión aprieta "¡A jugar!". Es el partido de siempre (js/partido.js: 10
//    rondas, cada uno su trompo) de a 2 o de a 3. De a 3 se paran en triángulo alrededor de la troya.
//  - Los trompos están en la cancha a la vez (chocan y empujan las mismas tapitas), así que hay UNA física: la del
//    anfitrión. Él simula todos los trompos, las tapitas, los choques y los puntos, y les manda todo a los invitados
//    ~20 veces por segundo ('st'). Los invitados no simulan: dibujan lo que llega.
//  - Cada invitado manda su tiro ('tiro': fuerza y puntería). El anfitrión lo lanza (con el mismo pulso de siempre) y
//    le devuelve el vuelo ('vuelo'). El invitado ve ese vuelo en su pantalla y ahí mide su tirón; manda cuánto se
//    adelantó o atrasó ('tiron'). Al trompo de un invitado, el anfitrión lo deja bailando con un giro provisorio
//    hasta que llega el tirón (esperaRed en js/trompo.js).
//  - Cada uno se ve a sí mismo lanzando desde el lugar de siempre (con la cámara detrás): en la pantalla de un
//    invitado todo está girado en NET.delta alrededor del centro de la troya.
//  - Jugadores por número: 0 = anfitrión, 1 y 2 = invitados. En cada pantalla, "jugador" soy yo y "rival" / "rival2"
//    son los otros dos (NET.map dice qué número es cada uno).
//  - PeerJS usa un servidor gratuito solo para "presentar" a los jugadores; después los datos van directo.

const PEERJS_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const NET_PREFIX = 'trompo-cl-';   // prefijo de las salas en el servidor público de PeerJS
const NET_HZ = 20;                 // envíos por segundo del anfitrión
const NET_MAX_INVITADOS = 2;       // de a 3 como máximo
const NET_JOIN = (new URLSearchParams(location.search).get('unirse') || '').replace(/\D/g, '').slice(0, 4);
const LOOK_AMIGO = { shirt: 0xf28c28, pants: 0x2f3f5a, cap: 0x222222, hair: 0x2a1a10, trompo: trompoMatRival };    // el primer otro
const LOOK_AMIGO2 = { shirt: 0x8a4ad8, pants: 0x2f2f3a, cap: 0xf2c84b, hair: 0x1f140c, trompo: trompoMatRival2 };  // el segundo otro
const A0 = Math.atan2(HAND.z, HAND.x);   // dónde estoy yo alrededor de la troya (en mi pantalla, siempre igual)

const NET = {
  role: null,        // null (sin sala) | 'host' | 'guest'
  peer: null, conn: null, code: null, connected: false, leaving: false,
  invitados: [null, null, null],   // anfitrión: [_, {conn, name}, {conn, name}]
  names: ['Jugador 1', null, null],   // por número de jugador
  slot: 0,           // mi número de jugador (0 el anfitrión, 1 o 2 los invitados)
  angs: [A0, 0, 0],  // dónde está parado cada uno, en el mundo del anfitrión
  map: { jugador: 0, rival: 1, rival2: 2 },   // en mi pantalla: qué número es cada uno
  partidoN: 0,       // número de partido (para no mezclar mensajes de una revancha con el anterior)
  delta: 0,          // invitado: cuánto está girado su mundo respecto al del anfitrión
  cargas: [-1, -1, -1],   // anfitrión: cómo va cargando cada invitado (para mostrarlo a los demás)
  sendAcc: 0, cargaAcc: 0, cargaEnviada: -1,
  miTiro: false, vueloT0: 0, vueloT: 0, tironEnviado: true,   // invitado: su tiro y su tirón
};
const netCliente = () => NET.role === 'guest' && match.online;   // soy invitado en un partido: no simulo
const limpiaNombre = s => String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const $n = id => document.getElementById(id);
const invitadosEn = () => [1, 2].filter(i => NET.invitados[i]);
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
  $n('modoSolo').hidden = enSala;   // en una sala solo se juega con los amigos
  $n('salaInicio').hidden = enSala;
  $n('salaSalir').hidden = !enSala;
  $n('salaJugar').hidden = !(NET.role === 'host' && !match.online && invitadosEn().length > 0);
  if (enSala) $n('modoVolver').hidden = !(match.online && match.fase !== 'fin');
  if (!enSala) { if (!$n('salaNombre').value) $n('salaNombre').value = miNombre(); return; }
  const cod = `<b class="code">TROM-${NET.code}</b>`;
  const todos = NET.names.filter(Boolean);
  if (match.online) setSalaEstado(`Sala ${cod}<br>Jugando: ${todos.join(', ')}`);
  else if (NET.role === 'host') {
    const ya = invitadosEn().map(i => NET.names[i]);
    setSalaEstado(`Tu sala: ${cod}<br>` + (ya.length
      ? `Entró ${ya.join(' y ')}. ${ya.length < NET_MAX_INVITADOS ? 'Puede entrar uno más, o' : 'Ya están todos:'} aprieta ¡A jugar!`
      : 'Pásale este código a tus amigos (hasta 2). Esperando que entren...'));
  } else if (NET.connected) setSalaEstado(`Estás en la sala ${cod} de ${NET.names[0]}<br>${NET.names.filter((n, i) => n && i && i !== NET.slot).map(n => 'También está ' + n + '. ').join('')}Esperando que ${NET.names[0]} empiece...`);
  else setSalaEstado(`Conectando a la sala TROM-${NET.code}...`);
}
function updateNetHud() {
  const h = $n('netHud');
  h.hidden = !NET.role;
  if (NET.role) h.innerHTML = `👥 Sala TROM-${NET.code}${NET.connected ? '' : ' · conectando...'}<br>`;
}
$n('salaCrear').addEventListener('click', netHost);
$n('salaJugar').addEventListener('click', () => { if (NET.role === 'host' && invitadosEn().length) hostNuevoPartido(); });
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
  for (const i of invitadosEn()) NET.invitados[i].conn.close();
  NET.conn?.close();
  NET.peer?.destroy();
  backToSolo();
}
function backToSolo() { location.href = `${location.pathname}?escenario=${ESC_KEY}&hora=${HORA_KEY}`; }
// Mandar: el invitado al anfitrión; el anfitrión a todos los invitados (o a uno)
function netSend(msg) {
  if (NET.role === 'guest') { if (NET.conn?.open) NET.conn.send(msg); return; }
  for (const i of invitadosEn()) { const c = NET.invitados[i].conn; if (c.open) c.send(msg); }
}
const netSendA = (i, msg) => { const c = NET.invitados[i]?.conn; if (c?.open) c.send(msg); };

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
      Object.assign(NET, { role: 'host', peer, code, connected: true, slot: 0 });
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
// Les cuenta a todos quiénes están en la sala (y a cada invitado, cuál es su número)
function hostAvisarSala() {
  for (const i of invitadosEn()) netSendA(i, { t: 'sala', names: NET.names, slot: i });
  if (modoOpen) refreshSala();
}
function hostAccept(conn) {
  conn.on('data', msg => {
    const i = conn.slot;
    if (msg.t === 'hola') {
      // Lleno o con un partido en curso: no se puede entrar
      if (invitadosEn().length >= NET_MAX_INVITADOS || match.online) { conn.send({ t: 'llena', jugando: match.online }); return; }
      conn.send({ t: 'info', esc: ESC_KEY, hora: HORA_KEY });   // dónde jugamos
    } else if (msg.t === 'listo' && !i) {
      if (invitadosEn().length >= NET_MAX_INVITADOS || match.online) { conn.send({ t: 'llena', jugando: match.online }); return; }
      const s = NET.invitados[1] ? 2 : 1;
      let nombre = limpiaNombre(msg.name) || 'Jugador ' + (s + 1);
      if (NET.names.includes(nombre)) nombre += ' ' + (s + 1);
      conn.slot = s;
      NET.invitados[s] = { conn, name: nombre };
      NET.names[s] = nombre;
      showToast(`👥 ${nombre} entró a la sala`);
      hostAvisarSala();
    } else if (i) hostOnMsg(i, msg);
  });
  conn.on('close', () => hostLost(conn));
  conn.on('error', () => hostLost(conn));
}
// Empieza un partido (el primero o una revancha). De a 2, el invitado se para en un lugar al azar alrededor de la
// troya; de a 3, se paran en triángulo (cada uno a 120°).
function hostNuevoPartido() {
  const ids = invitadosEn();
  const tres = ids.length === 2;
  // Si solo queda el invitado 2, pasa a ser el 1
  if (!tres && ids[0] === 2) { NET.invitados[1] = NET.invitados[2]; NET.invitados[2] = null; NET.invitados[1].conn.slot = 1; NET.names[1] = NET.names[2]; NET.names[2] = null; }
  NET.angs = tres ? [A0, A0 + 120 * DEG, A0 - 120 * DEG] : [A0, Math.PI * 1.5 + (Math.random() * 2 - 1) * 110 * DEG, 0];
  if (!tres) NET.names[2] = null;
  const n = NET.partidoN + 1;
  for (const i of invitadosEn()) netSendA(i, { t: 'partido', n, names: NET.names, angs: NET.angs, slot: i, tres });
  startOnlineMatch(n, tres);
}
function hostOnMsg(i, m) {
  if (m.t === 'revancha') { if (match.online && match.fase === 'fin') hostNuevoPartido(); return; }
  if (!match.online || i > (match.tres ? 2 : 1)) return;
  const T = i === 1 ? trR : trR2, mano = i === 1 ? HAND_R : HAND_R2, delta = A0 - NET.angs[i];
  if (m.t === 'tiro') {   // un invitado lanzó: lo lanza el anfitrión desde donde está parado ese invitado
    if (match.fase !== 'tiros' || (i === 1 ? match.rivalTiro : match.rival2Tiro)) return;
    const d = lerp(DIST_MIN, DIST_MAX, clamp(+m.p || 0, 0, 1)) * (1 + (Math.random() * 2 - 1) * ERR_DIST);
    const yawG = YAW0 + clamp(+m.a || 0, -AIM_MAX, AIM_MAX) + (Math.random() * 2 - 1) * ERR_AIM;   // en su mundo
    lanzarDesde(T, mano, yawG - delta, d);
    if (i === 1) { match.rivalTiro = true; rivalAnim.swing = 0; rivalCarga = null; }
    else { match.rival2Tiro = true; rival2Anim.swing = 0; rival2Carga = null; }
    NET.cargas[i] = -1;
    netSendA(i, { t: 'vuelo', n: NET.partidoN, yaw: yawG, d });
  } else if (m.t === 'tiron') {   // su tirón: cuánto se adelantó (−) o atrasó (+) respecto a cuando cayó, o null
    if (T.tironListo) return;
    T.tiron = m.e === null ? null : T.T + clamp(+m.e || 0, -2, 2);
    T.tironListo = true;
    if (T.estado === 'baila' && T.esperaHasta !== null) { T.esperaHasta = null; tironAlCaer(T); }
  } else if (m.t === 'carga') {   // levanta el brazo
    const p = m.p >= 0 ? clamp(+m.p, 0, 1) : -1;
    NET.cargas[i] = p;
    if (i === 1) rivalCarga = p >= 0 ? p * 0.8 : null; else rival2Carga = p >= 0 ? p * 0.8 : null;
  }
}
// Se fue un invitado: si estaban jugando, se corta el partido y los que quedan vuelven a la sala a esperar
function hostLost(conn) {
  const i = conn.slot;
  if (NET.leaving || !i || NET.invitados[i]?.conn !== conn) return;
  const quien = NET.names[i];
  NET.invitados[i] = null; NET.names[i] = null;
  showToast(`👥 ${quien} salió de la sala`);
  if (match.online) {
    netSend({ t: 'espera', quien });
    match.online = false;
    startPractice();
    openModo();
  }
  hostAvisarSala();
}

// ---------- Invitado ----------
async function netJoin(code) {
  Object.assign(NET, { role: 'guest', code });
  NET.miNombre = miNombre();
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
    conn.on('data', m => { if (m.t === 'sala' || m.t === 'llena') clearTimeout(espera); guestOnData(m); });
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
    showMsg(m.jugando ? 'Ya están jugando<small>Espera que terminen. Volviendo al juego de un jugador...</small>' : 'La sala está llena<small>Ya hay tres. Volviendo al juego de un jugador...</small>');
    NET.leaving = true; setTimeout(backToSolo, 3500);
  } else if (m.t === 'info') {
    // Por si acaso (el código ya trae el lugar y la hora): si el anfitrión juega en otro lugar u hora, recargo
    if (m.esc !== ESC_KEY || m.hora !== HORA_KEY) {
      NET.leaving = true;
      NET.conn?.close(); NET.peer?.destroy();
      location.href = `${location.pathname}?escenario=${encodeURIComponent(m.esc)}&hora=${encodeURIComponent(m.hora)}&unirse=${NET.code}`;
      return;
    }
    netSend({ t: 'listo', name: NET.miNombre });
  } else if (m.t === 'sala') {   // quiénes están (y mi número): espero en el menú a que el anfitrión empiece
    const primera = !NET.connected;
    NET.connected = true;
    NET.slot = m.slot;
    NET.names = (m.names || []).map(n => (n ? limpiaNombre(n) : null));
    updateNetHud();
    if (primera) { showMsg(''); showToast(`👥 Estás en la sala de ${NET.names[0]}`); }
    if (!match.online) openModo(); else refreshSala();
  } else if (m.t === 'partido') {
    NET.slot = m.slot;
    NET.names = (m.names || []).map(n => (n ? limpiaNombre(n) : null));
    NET.angs = (m.angs || []).map(Number);
    startOnlineMatch(m.n, !!m.tres);
  } else if (m.t === 'espera') {   // alguien se fue: se cortó el partido, vuelvo a la sala a esperar
    showToast(`👥 ${limpiaNombre(m.quien)} salió de la sala`);
    match.online = false;
    startPractice();
    openModo();
  } else if (m.t === 'vuelo' && m.n === NET.partidoN) {
    // Mi trompo va en el aire: lo veo volar aquí mismo (así el tirón se mide en mi pantalla, sin atraso)
    lanzarDesde(tr, HAND, m.yaw, m.d);
    tr.local = true;
    ring.position.set(tr.to.x, 0.006, tr.to.z); ringTarget.position.copy(ring.position);
    ring.visible = ringTarget.visible = true;
    NET.vueloT0 = performance.now(); NET.vueloT = tr.T; NET.tironEnviado = false;
  } else if (m.t === 'st' && m.n === NET.partidoN) aplicarEstado(m);
  else if (m.t === 'ev') avisoEvento(m.tipo, claveDe(m.de), m.a === null ? null : claveDe(m.a));
}
// Número de jugador → cómo lo llamo en mi pantalla (jugador = yo, rival, rival2)
const claveDe = i => Object.keys(NET.map).find(k => NET.map[k] === i) || 'rival';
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

// ---------- El partido en línea (todos) ----------
function startOnlineMatch(n, tres) {
  NET.partidoN = n;
  closeModo(); closeRanking();
  match.mode = 'rival'; match.online = true; match.tres = tres; match.ronda = 0; match.nivel = null; match.zurdo = false;
  // En mi pantalla: yo soy "jugador" y los otros "rival" y "rival2"
  const me = NET.role === 'host' ? 0 : NET.slot;
  const otros = [0, 1, 2].filter(i => i !== me && (i < 2 || tres));
  NET.map = { jugador: me, rival: otros[0], rival2: tres ? otros[1] : -1 };
  NET.delta = A0 - NET.angs[me];
  RIVAL = { name: NET.names[otros[0]] || 'Amigo', nivel: 'Amigo', look: LOOK_AMIGO, baile: { ladeo: 0, endereza: 1, roce: 1 } };
  RIVAL2 = { name: tres ? NET.names[otros[1]] || 'Amigo' : '', look: LOOK_AMIGO2 };
  for (const T of [trR, trR2]) { Object.assign(T, RIVAL.baile); T.s = 1; T.esperaRed = NET.role === 'host'; }   // el anfitrión espera los tirones
  match.pts = { jugador: statsVacias(), rival: statsVacias(), rival2: statsVacias() };
  retirar(tr); retirar(trR); retirar(trR2);
  tr.local = false;
  if (!trompos.includes(trR)) trompos.push(trR);
  const i2 = trompos.indexOf(trR2);
  if (tres && i2 < 0) trompos.push(trR2);
  if (!tres && i2 >= 0) trompos.splice(i2, 1);
  placeTapitas();
  // Los otros, parados donde corresponde (girados a mi mundo)
  ubicarRival(NET.angs[otros[0]] + NET.delta);
  if (tres) ubicarRival2(NET.angs[otros[1]] + NET.delta);
  else if (rival2Rig) { scene.remove(rival2Rig.root); rival2Rig = null; }
  ctl.charging = false; ctl.power = 0; ctl.aim = 0; ctl.aimIn = 0; ctl.ready = true; ctl.soltar = true;
  NET.miTiro = false; NET.tironEnviado = true; NET.vueloT0 = 0; NET.cargas = [-1, -1, -1];
  estadoPrevio = null;
  document.body.classList.add('partido');
  el('mName0').textContent = 'Tú';
  el('mName1').textContent = RIVAL.name;
  el('mName2').textContent = RIVAL2.name;
  const contra = 'Contra ' + (tres ? `${RIVAL.name} y ${RIVAL2.name}` : RIVAL.name);
  if (NET.role === 'host') empezarRonda(contra);
  else { match.fase = 'aviso'; match.jugadorTiro = match.rivalTiro = match.rival2Tiro = false; showMsg(`Ronda 1 de ${RONDAS}<small>${contra}</small>`); }
}
function netRevancha() {
  if (NET.role === 'host') hostNuevoPartido();
  else { netSend({ t: 'revancha' }); showToast(`Esperando a ${NET.names[0]}...`); }
}
// Los avisos (tapita, quiño...) los decide el anfitrión y se los manda a todos, con números de jugador
function netEvento(tipo, de, a) {
  if (NET.role !== 'host') return;
  netSend({ t: 'ev', tipo, de: NET.map[de], a: a === null ? null : NET.map[a] });
}

// ---------- Lo que manda el anfitrión y cómo lo dibuja cada invitado ----------
const ESTADOS = ['nada', 'vuelo', 'baila', 'cae', 'tendido'];
const empacar = T => [ESTADOS.indexOf(T.estado), r3(T.pos.x), r3(T.pos.y), r3(T.pos.z), r3(T.theta), r3(T.phi),
  Math.round(T.w * 10) / 10, T.s, Math.round(T.baile * 100) / 100, r3(T.yaw), r3(T.t), r3(T.T)];
function estadoPartido() {
  const pts = p => ({ ...p, segundos: Math.round(p.segundos * 100) / 100 });
  return {
    t: 'st', n: NET.partidoN, f: match.fase, r: match.ronda,
    ti: [match.jugadorTiro, match.rivalTiro, match.rival2Tiro],
    pts: [pts(match.pts.jugador), pts(match.pts.rival), pts(match.pts.rival2)],
    ca: [ctl.charging ? r3(ctl.power) : -1, NET.cargas[1], NET.cargas[2]],
    T: [empacar(tr), empacar(trR), empacar(trR2)], tap: tapitas.map(t => [r3(t.pos.x), r3(t.pos.y), r3(t.pos.z)]),
  };
}
// Un trompo que llega por la red (girado a mi mundo)
function desempacar(T, a) {
  if (!a || (T === tr && T.local)) return;   // mi trompo va en el aire en mi pantalla: el vuelo es mío
  const est = ESTADOS[a[0]] || 'nada';
  T.baile = a[8];
  if (est === 'nada') { if (T.mesh) retirar(T); T.estado = 'nada'; return; }
  const [x, z] = rotXZ(a[1], a[3], NET.delta);
  if (!T.netPos) T.netPos = new V3();
  T.netPos.set(x, a[2], z);
  if (!T.mesh) {   // apareció: se crea y se pone donde va
    T.mesh = buildTrompo(matDe(T.dueno));
    scene.add(T.mesh.root);
    T.pos.copy(T.netPos); T.giro = 0;
  }
  T.estado = est; T.theta = a[4]; T.phi = a[5] + NET.delta; T.w = a[6]; T.s = a[7];
  T.yaw = a[9] + NET.delta; T.t = a[10]; T.T = a[11];
}
let estadoPrevio = null;
function aplicarEstado(m) {
  const prev = estadoPrevio || { f: null, r: -1, ti: [false, false, false] };
  estadoPrevio = m;
  const M = NET.map, tres = match.tres;
  match.fase = m.f; match.ronda = m.r;
  if (m.r !== prev.r) NET.miTiro = false;   // ronda nueva: puedo volver a tirar
  match.jugadorTiro = !!m.ti[M.jugador] || NET.miTiro;
  match.rivalTiro = !!m.ti[M.rival];
  match.rival2Tiro = tres ? !!m.ti[M.rival2] : false;
  match.pts = { jugador: m.pts[M.jugador], rival: m.pts[M.rival], rival2: tres ? m.pts[M.rival2] : statsVacias() };
  const carga = v => (v >= 0 ? v * 0.8 : null);
  rivalCarga = carga(m.ca[M.rival]);
  if (tres) rival2Carga = carga(m.ca[M.rival2]);
  if (m.r === prev.r) {   // lanzaron
    if (m.ti[M.rival] && !prev.ti[M.rival]) rivalAnim.swing = 0;
    if (tres && m.ti[M.rival2] && !prev.ti[M.rival2]) rival2Anim.swing = 0;
  }
  if (m.f === 'aviso' && (prev.f !== 'aviso' || m.r !== prev.r) && m.r > 0) showMsg(`Ronda ${m.r + 1} de ${RONDAS}`);
  if (m.f === 'tiros' && prev.f === 'aviso') showMsg('');
  desempacar(tr, m.T[M.jugador]); desempacar(trR, m.T[M.rival]);
  if (tres) desempacar(trR2, m.T[M.rival2]);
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
  for (const T of [tr, trR, trR2]) {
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
  if (!NET.role || !match.online) return;
  if (NET.role === 'host') {
    // Si el tirón de un invitado no llegó a tiempo, cuenta como "sin tirón"
    for (const T of [trR, trR2]) if (T.esperaHasta !== null && time > T.esperaHasta) { T.esperaHasta = null; T.tironListo = true; tironAlCaer(T); }
    NET.sendAcc += dt;
    if (NET.sendAcc >= 1 / NET_HZ) { NET.sendAcc = 0; netSend(estadoPartido()); }
  } else if (NET.conn?.open) {
    // Mi brazo cargando (para que los demás me vean levantarlo), ~10 veces por segundo
    NET.cargaAcc += dt;
    const carga = ctl.charging ? r3(ctl.power) : -1;
    if (NET.cargaAcc >= 0.1 && carga !== NET.cargaEnviada) { NET.cargaAcc = 0; NET.cargaEnviada = carga; netSend({ t: 'carga', p: carga }); }
    // Si no apreté el tirón a tiempo, aviso que fue "sin tirón"
    if (!NET.tironEnviado && NET.vueloT0 && (performance.now() - NET.vueloT0) / 1000 > NET.vueloT + TIRON_VENTANA) {
      NET.tironEnviado = true; netSend({ t: 'tiron', e: null }); showToast('Sin tirón', 'malo');
    }
  }
}
