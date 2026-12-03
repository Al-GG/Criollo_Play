'use strict';
// Modos: práctica (10 tiros, entra al ranking) o partido contra un rival de la compu.
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// El partido: 10 rondas. En cada una tiran los dos, cada uno su trompo. El rival se para en cualquier parte
// alrededor de la troya, a la misma distancia que tú, y puede ser diestro (su trompo gira igual que el tuyo) o
// zurdo (gira al revés). Tú tiras cuando quieras; él decide en cada ronda (al azar, sin avisar) si lanza antes
// que tú, después (espera que caiga el tuyo para apuntarle) o al mismo tiempo (carga cuando tú cargas y suelta
// cuando tú sueltas). Cuando tu trompo se cae, al suyo le quedan 1 a 3 s y se cae (no hay que esperarlo).
// La ronda termina cuando los dos trompos se cayeron y las tapitas quedaron quietas.
// Puntos (PTS_PARTIDO): tapita que sacas de la troya, segundos bailando, pegarle desde arriba (quiño),
// tumbarlo (se cae por tu golpe y el tuyo sigue bailando) y sacarlo de la troya de un golpe.

const RONDAS = 10;
const PTS_PARTIDO = { tapitas: 50, segundos: 5, quino: 100, tumbado: 75, sacado: 50 };
// Los rivales de la compu (su trompo es verde y amarillo, para distinguirlo del tuyo):
//  errDist / errAim: su pulso (además del mismo error que tiene el jugador)
//  quino: si tu trompo está bailando, cuántas veces le tira encima (si no, a una tapita)
//  tiron: probabilidad de tirón perfecto, bueno y a destiempo (lo que falta = sin tirón)
//  baile: cómo baila su trompo (ladeo al caer, qué tan rápido se endereza, roce): ninguno se "duerme" como el tuyo
const RIVALES = {
  facil: { name: 'el Pato', nivel: 'Fácil',
    look: { shirt: 0xf2c84b, pants: 0x2f6fd1, cap: 0xd52b1e, hair: 0x3b2414, trompo: trompoMatRival },
    errDist: 0.09, errAim: 2.4 * DEG, quino: 0.3, tiron: [0.05, 0.2, 0.4],
    baile: { ladeo: 0.38, endereza: 0.22, roce: 1.5 } },
  normal: { name: 'Don Beto', nivel: 'Normal',
    look: { shirt: 0x7a5a3a, pants: 0x3a3a48, cap: 0x2a2a2a, hair: 0x1f140c, trompo: trompoMatRival },
    errDist: 0.05, errAim: 1.4 * DEG, quino: 0.7, tiron: [0.15, 0.3, 0.35],
    baile: { ladeo: 0.3, endereza: 0.3, roce: 1.35 } },
  dificil: { name: 'el Campeón', nivel: 'Difícil',
    look: { shirt: 0x1a1a1a, pants: 0x3a3a3a, hair: 0x1f140c, hat: 'chupalla', trompo: trompoMatRival },
    errDist: 0.035, errAim: 0.9 * DEG, quino: 0.9, tiron: [0.3, 0.4, 0.22],
    baile: { ladeo: 0.2, endereza: 0.5, roce: 1.2 } },
};
let RIVAL = RIVALES.normal;   // el del partido en curso

const match = {
  mode: 'practica',   // 'practica' o 'rival'
  fase: 'idle',       // 'aviso' (mensaje de la ronda) | 'tiros' | 'entre' | 'fin'
  ronda: 0, orden: null, t: 0, settle: 0,
  jugadorTiro: false, rivalTiro: false, rivalEn: null, rivalMuere: null,
  zurdo: false, pts: null, nivel: null,   // nivel: facil, normal o dificil (RIVALES)
  online: false,      // contra un amigo en línea (js/red.js): no hay compu; el anfitrión manda la ronda y los puntos
  tres: false,        // en línea de a 3: hay un segundo rival (trR2, rival2...)
  rival2Tiro: false,
};
let modoOpen = false;
const statsVacias = () => ({ tapitas: 0, segundos: 0, quino: 0, tumbado: 0, sacado: 0 });
const totalDe = p => Object.keys(PTS_PARTIDO).reduce((s, k) => s + (k === 'segundos' ? Math.floor(p[k]) : p[k]) * PTS_PARTIDO[k], 0);
// Lo del jugador / rival contando lo que lleva bailando el trompo de esta ronda
const statsVivas = (quien, T) => ({ ...match.pts[quien], segundos: match.pts[quien].segundos + T.baile });

// ---------- El rival ----------
const trR = nuevoTrompo('rival', 1);
const HAND_R = new V3();
const rivalAnim = { swing: -1, fase: 1.7 };
let rivalRig = null, rivalCarga = null;
// Lo ubica en cualquier parte alrededor de la troya, a la misma distancia que tu mano, mirando al centro.
// El jugador está hacia +z; el rival queda en la otra mitad o a los lados (a más de 70° de ti).
// Se elige al empezar el partido y se queda ahí todas las rondas.
function ubicarRival(ang = Math.PI / 2 + Math.PI + (Math.random() * 2 - 1) * 110 * DEG) {
  match.angRival = ang;
  if (rivalRig) scene.remove(rivalRig.root);
  rivalRig = pararEn(ang, RIVAL.look, HAND_R, match.zurdo);
}
// Para a un personaje alrededor de la troya, en el ángulo ang (a la misma distancia que tu mano), mirando al centro.
// Deja en hand dónde está su mano (de donde sale su trompo).
function pararEn(ang, look, hand, zurdo) {
  const fx = -Math.cos(ang), fz = -Math.sin(ang);   // hacia el centro
  const rx = -fz, rz = fx;                          // su derecha
  const lado = zurdo ? -1 : 1;                      // un zurdo lanza con la izquierda
  const D = Math.hypot(HAND.x, HAND.z);
  hand.set(-fx * D, HAND.y, -fz * D);
  const rig = buildCharacter(look);
  rig.root.position.set(hand.x - rx * 0.25 * lado - fx * 0.27, 0, hand.z - rz * 0.25 * lado - fz * 0.27);
  rig.root.rotation.y = Math.atan2(-fx, -fz);
  if (zurdo) rig.root.scale.x = -1;   // en espejo: el trompo queda en la mano izquierda
  scene.add(rig.root);
  return rig;
}
// ---------- El segundo rival (solo en línea de a 3: el otro amigo) ----------
const trR2 = nuevoTrompo('rival2', 1);
const HAND_R2 = new V3();
const rival2Anim = { swing: -1, fase: 3.1 };
let rival2Rig = null, rival2Carga = null;
let RIVAL2 = { name: '' };
function ubicarRival2(ang) {
  if (rival2Rig) scene.remove(rival2Rig.root);
  rival2Rig = pararEn(ang, RIVAL2.look, HAND_R2, false);
}
function quitarRival() {
  if (rivalRig) scene.remove(rivalRig.root);
  if (rival2Rig) scene.remove(rival2Rig.root);
  rivalRig = rival2Rig = null; rivalCarga = rival2Carga = null;
  for (const T of [trR, trR2]) { retirar(T); const i = trompos.indexOf(T); if (i >= 0) trompos.splice(i, 1); }
  match.tres = false;
}
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;   // ~normal, desvío ≈ 1
// Elige a qué tirarle: a tu trompo si está bailando (para pegarle desde arriba) o a una tapita que siga adentro
function rivalLanza() {
  let tx = 0, tz = 0;
  if (tr.estado === 'baila' && Math.random() < RIVAL.quino) {
    tx = tr.pos.x + tr.vel.x * 0.3; tz = tr.pos.z + tr.vel.z * 0.3;   // donde va a estar cuando caiga
  } else {
    const dentro = tapitas.filter(t => !tapaAfuera(t));
    if (dentro.length) { const t = dentro[Math.floor(Math.random() * dentro.length)]; tx = t.pos.x; tz = t.pos.z; }
    else { tx = (Math.random() - 0.5) * 0.4; tz = (Math.random() - 0.5) * 0.4; }
  }
  const dx = tx - HAND_R.x, dz = tz - HAND_R.z;
  const d = Math.hypot(dx, dz) * (1 + (Math.random() * 2 - 1) * ERR_DIST) + gauss() * RIVAL.errDist;
  const yaw = Math.atan2(dx, -dz) + (Math.random() * 2 - 1) * ERR_AIM + gauss() * RIVAL.errAim;
  lanzarDesde(trR, HAND_R, yaw, d);
  // Su tirón, al azar como el de una persona (con los malos baila poco y ladeado, y a veces cae de lado)
  const [pp, pb, pd] = RIVAL.tiron, r = Math.random();
  trR.qFijo = r < pp ? 1 : r < pp + pb ? 0.55 + Math.random() * 0.2 : r < pp + pb + pd ? 0.25 + Math.random() * 0.08 : 0.12;
  rivalAnim.swing = 0; rivalCarga = null;
  match.rivalTiro = true;
}

// ---------- Elegir modo ----------
const modoEl = document.getElementById('modo');
function openModo() {
  if (rankOpen) closeRanking();
  modoOpen = true; modoEl.hidden = false; showMsg('');
  refreshSala();   // la parte de jugar con un amigo (js/red.js)
  const enCurso = match.mode === 'rival' ? match.fase !== 'fin' : (round.thrown > 0 && !round.over);
  document.getElementById('modoVolver').hidden = !enCurso;
}
function closeModo() { modoOpen = false; modoEl.hidden = true; }
modoEl.querySelectorAll('[data-modo]').forEach(b => b.addEventListener('click', () => {
  closeModo();
  if (b.dataset.modo === 'practica') startPractice(); else startMatch(b.dataset.modo);
}));
document.getElementById('modoVolver').addEventListener('click', closeModo);

function startPractice() {
  match.mode = 'practica'; match.fase = 'idle'; match.online = false; match.tres = false;
  quitarRival();
  document.body.classList.remove('partido');
  newRound();
  showMsg(startMsg());
}
function startMatch(nivel = match.nivel || 'normal') {
  closeModo(); closeRanking();
  match.mode = 'rival'; match.ronda = 0; match.nivel = nivel; match.online = false;
  if (match.tres) quitarRival();
  RIVAL = RIVALES[nivel];
  Object.assign(trR, RIVAL.baile);
  match.zurdo = Math.random() < 0.5;
  trR.s = match.zurdo ? -1 : 1;
  match.pts = { jugador: statsVacias(), rival: statsVacias() };
  retirar(tr); retirar(trR);
  if (!trompos.includes(trR)) trompos.push(trR);
  placeTapitas();
  ubicarRival();   // un lugar al azar alrededor de la troya, el mismo para todo el partido
  ctl.charging = false; ctl.power = 0; ctl.aim = 0; ctl.aimIn = 0; ctl.ready = true; ctl.soltar = true;
  document.body.classList.add('partido');
  el('mName0').textContent = 'Tú';
  el('mName1').textContent = RIVAL.name;
  empezarRonda(`${RIVAL.name} es ${match.zurdo ? 'zurdo: su trompo gira al revés que el tuyo' : 'diestro: su trompo gira para el mismo lado que el tuyo'}`);
}
function empezarRonda(extra = '') {
  // Cómo va a tirar él en esta ronda (no se avisa): antes que tú, después o al mismo tiempo
  match.orden = ['antes', 'despues', 'juntos'][Math.floor(Math.random() * 3)];
  match.fase = 'aviso'; match.t = 0; match.settle = 0;
  match.jugadorTiro = false; match.rivalTiro = false; match.rival2Tiro = false; match.rivalEn = null; match.rivalMuere = null;
  showMsg(`Ronda ${match.ronda + 1} de ${RONDAS}${extra ? '<small>' + extra + '</small>' : ''}`);
}
// ¿Puedes tirar ahora? Una vez por ronda, cuando quieras
const puedeTirarJugador = () => match.fase === 'tiros' && !match.jugadorTiro;
function partidoJugadorLanzo() { match.jugadorTiro = true; }
// ¿Se ve el trompo en la mano del jugador? (js/personaje.js)
function jugadorTieneTrompo() {
  if (tr.estado === 'vuelo') return false;
  if (match.mode === 'rival') return !match.jugadorTiro && match.fase !== 'fin';
  return round.thrown < TIROS_POR_PARTIDA && !round.over;
}

// ---------- Cada cuadro ----------
function updatePartido(dt) {
  if (match.mode !== 'rival') return;
  if (rivalRig) poseRig(rivalRig, rivalAnim, dt, rivalCarga, !match.rivalTiro && match.fase !== 'fin');
  if (rival2Rig) poseRig(rival2Rig, rival2Anim, dt, rival2Carga, !match.rival2Tiro && match.fase !== 'fin');
  if (match.online && NET.role === 'guest') return;   // el invitado solo muestra: la ronda la lleva el anfitrión
  if ((modoOpen || rankOpen) && !match.online) return;   // pausa contra la compu (en línea el amigo sigue jugando)
  match.t += dt;
  if (match.fase === 'aviso') {
    if (match.t > (match.ronda === 0 ? 2.6 : 1.4)) {
      match.fase = 'tiros'; match.t = 0; showMsg('');
      if (match.orden === 'antes') match.rivalEn = 0.9 + Math.random() * 1.6;
    }
    return;
  }
  if (match.fase === 'tiros') {
    if (!match.rivalTiro && !match.online) {   // la compu decide cuándo tira (un amigo tira cuando quiere)
      // Antes: si tú te adelantas (todavía no empezaba a cargar), cambia de plan y espera que caiga el tuyo
      if (match.orden === 'antes' && match.jugadorTiro && match.rivalEn - match.t > 0.8) { match.orden = 'despues'; match.rivalEn = null; }
      // Después: tira un rato después de que cae el tuyo, para apuntarle
      if (match.orden === 'despues' && match.jugadorTiro && match.rivalEn === null && tr.estado !== 'vuelo') match.rivalEn = match.t + 0.6 + Math.random() * 1.2;
      if (match.orden === 'juntos') {
        // Al mismo tiempo: levanta el brazo cuando tú cargas y suelta cuando tú sueltas (si demoras mucho, tira igual)
        if (match.jugadorTiro && match.rivalEn === null) match.rivalEn = match.t + Math.random() * 0.15;
        if (!match.jugadorTiro && match.rivalEn === null && match.t > 7) match.rivalEn = match.t + 0.8;
        if (match.rivalEn === null) rivalCarga = ctl.charging ? ctl.power * 0.8 : null;
      }
      // Carga (levanta el brazo) y lanza
      if (match.rivalEn !== null) {
        const falta = match.rivalEn - match.t;
        if (falta < 0.8 && !(match.orden === 'juntos' && match.jugadorTiro)) rivalCarga = clamp(1 - falta / 0.8, 0, 1) * 0.7;
        if (falta <= 0) rivalLanza();
      }
    }
    // Cuando tu trompo se cae, al suyo le quedan 1 a 3 s: pierde el giro, tambalea y se cae
    if (!match.online && match.jugadorTiro && match.rivalTiro && (tr.estado === 'cae' || tr.estado === 'tendido') && trR.estado === 'baila') {
      if (match.rivalMuere === null) match.rivalMuere = match.t + 1 + Math.random() * 2;
      if (match.t >= match.rivalMuere) trR.w = Math.min(trR.w, 12);
    }
    // Fin de la ronda: tiraron todos y todo quedó quieto
    if (match.jugadorTiro && match.rivalTiro && (!match.tres || match.rival2Tiro) && !algunTrompoActivo() && !tapasMoviendo()) {
      match.settle += dt;
      if (match.settle > 1.2) terminarRonda();
    } else match.settle = 0;
    return;
  }
  if (match.fase === 'entre' && match.t > 0.6) {
    match.ronda++;
    if (match.ronda >= RONDAS) finPartido(); else empezarRonda();
  }
}
function terminarRonda() {
  match.pts.jugador.segundos += tr.baile;
  match.pts.rival.segundos += trR.baile;
  if (match.tres) match.pts.rival2.segundos += trR2.baile;
  tr.baile = trR.baile = trR2.baile = 0;
  retirar(tr); retirar(trR); retirar(trR2);   // se recogen los trompos
  match.fase = 'entre'; match.t = 0;
}

// ---------- Puntos: lo que avisa la física (js/trompo.js) ----------
// En línea solo cuenta el anfitrión (al invitado le llegan los avisos por la red para mostrarlos).
alEvento = (tipo, de, v) => {
  if (match.mode !== 'rival' || match.fase === 'fin' || !de) return;
  if (match.online && NET.role === 'guest') return;
  const p = match.pts[de];
  if (tipo === 'tapita') {
    if (v.ganada) return;   // ya la había sacado alguien
    v.ganada = de; p.tapitas++;
  } else if ((tipo === 'quino' || tipo === 'tumbado' || tipo === 'sacado') && v.dueno !== de) p[tipo]++;
  else return;
  const a = tipo === 'tapita' ? null : v.dueno;
  avisoEvento(tipo, de, a);
  if (match.online) netEvento(tipo, de, a);   // los invitados también lo ven
};
// El aviso en pantalla de lo que pasó: de = quién lo hizo, a = a quién (claves: jugador = tú, rival, rival2)
const nombreDe = k => (k === 'jugador' ? 'Tú' : k === 'rival2' ? RIVAL2.name : RIVAL.name);
function avisoEvento(tipo, de, a) {
  const P = PTS_PARTIDO, n = nombreDe(de), m = nombreDe(a);
  const tuyo = de === 'jugador', ati = a === 'jugador';
  const txt = {
    tapita:  tuyo ? [`¡Tapita! +${P.tapitas}`, 'bueno'] : [`${n} sacó una tapita`, 'malo'],
    quino:   tuyo ? [`¡Quiño! +${P.quino}`, 'quine'] : ati ? [`¡${n} te dio un quiño!`, 'malo'] : [`${n} le dio un quiño a ${m}`, 'malo'],
    tumbado: tuyo ? [`¡Lo tumbaste! +${P.tumbado}`, 'perfecto'] : ati ? [`${n} te tumbó`, 'malo'] : [`${n} tumbó a ${m}`, 'malo'],
    sacado:  tuyo ? [`¡Lo sacaste de la troya! +${P.sacado}`, 'perfecto'] : ati ? [`${n} te sacó de la troya`, 'malo'] : [`${n} sacó a ${m} de la troya`, 'malo'],
  }[tipo];
  if (txt) showToast(txt[0], txt[1]);
}

// ---------- Marcador y HUD ----------
function updateMarcador() {
  if (match.mode !== 'rival') return;
  el('mPts0').textContent = totalDe(statsVivas('jugador', tr));
  el('mPts1').textContent = totalDe(statsVivas('rival', trR));
  el('mFila2').hidden = !match.tres;
  if (match.tres) el('mPts2').textContent = totalDe(statsVivas('rival2', trR2));
  el('mTurno').textContent = match.fase === 'fin' ? 'Final' : `Ronda ${Math.min(match.ronda + 1, RONDAS)} de ${RONDAS}`;
}

// ---------- Final del partido ----------
function finPartido() {
  match.fase = 'fin';
  showMsg('');
  // Los jugadores: tú, el rival y (de a 3) el otro
  const js = [['Tú', match.pts.jugador], [RIVAL.name, match.pts.rival]];
  if (match.tres) js.push([RIVAL2.name, match.pts.rival2]);
  const tot = js.map(([, p]) => totalDe(p)), yo = tot[0], max = Math.max(...tot);
  const ganadores = js.filter((_, i) => tot[i] === max);
  updateMarcador();
  rankOpen = true;
  rankEl.hidden = false;
  rankEl.classList.add('partido');
  $r('finTitle').textContent = ganadores.length > 1 ? (yo === max ? '¡Empate!' : `Empataron ${ganadores.map(g => g[0]).join(' y ')}`) : yo === max ? '¡Ganaste! 🎉' : `Ganó ${ganadores[0][0]}`;
  $r('finResult').hidden = false;
  $r('finPoints').textContent = tot.join(' – ');
  const filas = [['Tapitas', 'tapitas'], ['Segundos bailando', 'segundos'], ['Quiños (desde arriba)', 'quino'], ['Tumbadas', 'tumbado'], ['Sacadas de la troya', 'sacado']];
  const n = (p, k) => k === 'segundos' ? Math.floor(p[k]) : p[k];
  $r('finDetail').innerHTML = `<table class="turnos"><tr><th></th>${js.map(([nm]) => `<th>${nm}</th>`).join('')}</tr>` +
    filas.map(([t, k]) => `<tr><td>${t} <small>×${PTS_PARTIDO[k]}</small></td>${js.map(([, p]) => `<td>${n(p, k)}</td>`).join('')}</tr>`).join('') +
    `<tr><td>Total</td>${tot.map(x => `<td><b>${x}</b></td>`).join('')}</tr></table>`;
  $r('finForm').hidden = true;
  $r('finStatus').textContent = '';
  $r('finAgain').hidden = false; $r('finAgain').textContent = 'Revancha';
  $r('finModo').hidden = false; $r('finModo').textContent = match.online ? 'Salir de la sala' : 'Cambiar modo';
  $r('finClose').hidden = true;
}
$r('finModo').addEventListener('click', () => { if (match.online) return netLeave(); closeRanking(); openModo(); });
