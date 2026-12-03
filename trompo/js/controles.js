'use strict';
// Controles: apuntar (A/D, flechas o ◀ ▶), lanzar (mantener ESPACIO, click o "Lanzar" para cargar la fuerza;
// soltar = lanza) y el tirón (volver a apretar justo cuando el trompo toca el suelo).
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

const keys = {};
let mouseDown = false;
const POWER_RATE = 0.62;                        // la barra de fuerza sube y baja (vueltas por segundo ≈ 0,31)
const AIM_RAMP = 2.5, AIM_SPEED = 9 * DEG;      // la puntería acelera de a poco (nunca salta)
const AIM_RETURN = 3;                           // qué tan rápido vuelve al centro después de lanzar (≈ 1 s)
// ready: ya se cerró el mensaje del inicio. soltar: hay que soltar antes de volver a cargar (después del tirón).
const ctl = { aim: 0, aimIn: 0, power: 0, powerDir: 1, charging: false, ready: false, sawPress: false, soltar: false, held: false };

addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;   // escribiendo el nombre: no mover nada
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyR' && !modoOpen) openModo();   // elegir modo / partida nueva
  if (e.code === 'KeyC') toggleCam();
  if (e.code === 'KeyE') cambiarEscenario();   // recarga con el siguiente lugar
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; canvasPointers.clear(); drag.id = null; drag.dx = 0; });
addEventListener('contextmenu', e => e.preventDefault());

// Click / toque sobre la escena = mantener para cargar (y apretar de nuevo = tirón). Arrastrar a la derecha o
// izquierda mientras se mantiene apunta, igual que mantener D o A.
const DRAG_DEAD = 6, DRAG_FULL = 70;   // píxeles: zona muerta y arrastre que equivale a la tecla a fondo
const canvasPointers = new Set();
const drag = { id: null, x0: 0, dx: 0 };
const cv = renderer.domElement;
cv.addEventListener('pointerdown', e => {
  canvasPointers.add(e.pointerId); mouseDown = true;
  try { cv.setPointerCapture(e.pointerId); } catch (err) {}
  if (drag.id === null) { drag.id = e.pointerId; drag.x0 = e.clientX; drag.dx = 0; }
});
cv.addEventListener('pointermove', e => { if (e.pointerId === drag.id) drag.dx = e.clientX - drag.x0; });
const canvasUp = e => {
  canvasPointers.delete(e.pointerId); mouseDown = canvasPointers.size > 0;
  if (e.pointerId === drag.id) { drag.id = null; drag.dx = 0; }
};
cv.addEventListener('pointerup', canvasUp);
cv.addEventListener('pointercancel', canvasUp);
cv.addEventListener('lostpointercapture', canvasUp);
function dragAim() {
  const a = Math.abs(drag.dx);
  return a <= DRAG_DEAD ? 0 : Math.sign(drag.dx) * Math.min(1, (a - DRAG_DEAD) / (DRAG_FULL - DRAG_DEAD));
}

// Botones táctiles: siguen al último control usado (tocar la pantalla → botones; mouse o teclado → sin botones)
const coarse = matchMedia('(pointer: coarse)');
const isTouchUI = () => document.body.classList.contains('touch');
function setTouchUI(on) {
  if (on === isTouchUI()) return;
  document.body.classList.toggle('touch', on);
  for (const k in keys) keys[k] = false;   // que no quede apretado un botón que se escondió
  document.querySelectorAll('#touch button.on').forEach(b => b.classList.remove('on'));
  if (!round.thrown && !ctl.ready) showMsg(startMsg());
}
if (coarse.matches) document.body.classList.add('touch');
coarse.addEventListener?.('change', m => setTouchUI(m.matches));
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouchUI(true); else if (e.pointerType === 'mouse') setTouchUI(false); }, true);
addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) setTouchUI(false); }, true);
addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT') setTouchUI(false); }, true);
document.querySelectorAll('#touch button[data-key]').forEach(btn => {
  const k = btn.dataset.key;
  const down = e => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (err) {} keys[k] = true; btn.classList.add('on'); };
  const up = () => { keys[k] = false; btn.classList.remove('on'); };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
});
document.getElementById('btnReset').addEventListener('click', () => { if (!modoOpen) openModo(); });
document.getElementById('btnCam').addEventListener('click', toggleCam);
document.getElementById('btnScene').addEventListener('click', cambiarEscenario);
// En una sala no se cambia (recargar la página corta la conexión): el lugar lo elige el anfitrión
function cambiarEscenario() {
  if (NET.role) showToast('En la sala se juega donde está el anfitrión');
  else nextEscenario();
}
// C o 🎥: rota entre las cámaras
const CAM_ORDEN = [['jugador', 'Juego'], ['cerca', 'Siguiendo al trompo'], ['arriba', 'Desde arriba'], ['vista', 'Panorámica']];   // panorámica: la misma de cuando carga el lugar
function toggleCam() {
  const i = (CAM_ORDEN.findIndex(c => c[0] === camMode) + 1) % CAM_ORDEN.length;
  camMode = CAM_ORDEN[i][0];
  showToast('🎥 ' + CAM_ORDEN[i][1], 'cam');
}

const uiBlocked = () => rankOpen || modoOpen;
const THROW_GAP = 0.35;   // pausa mínima entre que aterriza y se puede volver a cargar (s)
// Práctica: se puede cargar con el trompo bailando (al lanzar, el que baila se recoge), pero no mientras va en el aire.
// Partido: un tiro por ronda, cuando te toca (js/partido.js).
const canThrow = () => !uiBlocked() && tr.estado !== 'vuelo' && round.waitNext <= 0 &&
  (match.mode === 'rival' ? puedeTirarJugador() : !round.over && round.thrown < TIROS_POR_PARTIDA);

function updateControls(dt) {
  // Puntería con rampa suave
  const keyAim = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const aimT = uiBlocked() ? 0 : clamp(keyAim + dragAim(), -1, 1);
  const step = AIM_RAMP * dt;
  ctl.aimIn += clamp(aimT - ctl.aimIn, -step, step);
  ctl.aim = clamp(ctl.aim + ctl.aimIn * AIM_SPEED * dt, -AIM_MAX, AIM_MAX);
  if (ctl.aimReset) {   // después de cada tiro vuelve sola al centro, de a poco (si el jugador apunta, deja de volver)
    if (aimT !== 0) ctl.aimReset = false;
    else {
      ctl.aim *= Math.exp(-dt * AIM_RETURN);
      if (Math.abs(ctl.aim) < 0.05 * DEG) { ctl.aim = 0; ctl.aimReset = false; }
    }
  }

  const holding = !uiBlocked() && (keys.Space || mouseDown);
  const press = holding && !ctl.held;   // recién apretó
  ctl.held = holding;
  // Con el mensaje del inicio en pantalla, el primer click (o ESPACIO o toque) solo lo cierra
  if (!ctl.ready) {
    if (holding) { ctl.sawPress = true; showMsg(''); }
    else if (ctl.sawPress) { ctl.ready = true; ctl.sawPress = false; }
    return;
  }
  // En el aire: apretar = el tirón. Después hay que soltar antes de cargar el siguiente.
  if (tr.estado === 'vuelo' || (tr.estado === 'baila' && tr.tiron === null && tr.baile < TIRON_VENTANA)) {
    if (press) { darTiron(); ctl.soltar = true; }
    if (tr.estado === 'vuelo') return;
  }
  if (!holding) ctl.soltar = false;
  if (holding && !ctl.soltar && canThrow()) {
    if (!ctl.charging) { ctl.charging = true; ctl.power = 0; ctl.powerDir = 1; }
    ctl.power += ctl.powerDir * POWER_RATE * dt;
    if (ctl.power >= 1) { ctl.power = 1; ctl.powerDir = -1; }
    if (ctl.power <= 0) { ctl.power = 0; ctl.powerDir = 1; }
  } else if (ctl.charging) {
    ctl.charging = false;
    if (!holding && canThrow() && ctl.power > 0.08) lanzar(ctl.power, ctl.aim);   // un toque corto no lanza
  }
}
function lanzar(power, aim) {
  if (netCliente()) netTiroInvitado(power, aim);   // en línea, el anfitrión lo lanza y le avisa el vuelo (js/red.js)
  else launchTrompo(power, aim);
  personajeLanzo();
  if (match.mode === 'rival') partidoJugadorLanzo(); else round.thrown++;
  ctl.lastPower = power;
  ctl.aimReset = true;
  round.waitNext = THROW_GAP;
  showMsg('');
}

// Línea de puntería en el suelo (solo la dirección, no dónde cae)
const aimGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
const aimLine = new THREE.Line(aimGeo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.1, gapSize: 0.07, transparent: true, opacity: 0.7 }));
scene.add(aimLine);
function updateAimLine() {
  const yaw = YAW0 + ctl.aim, a = aimGeo.attributes.position.array, len = 3.9;
  a[0] = HAND.x; a[1] = 0.01; a[2] = HAND.z;
  a[3] = HAND.x + Math.sin(yaw) * len; a[4] = 0.01; a[5] = HAND.z - Math.cos(yaw) * len;
  aimGeo.attributes.position.needsUpdate = true;
  aimLine.computeLineDistances();
  aimLine.visible = ctl.ready && (canThrow() || ctl.charging);
}

// Mensajes
const startMsg = () => isTouchUI()
  ? '¡Haz bailar el trompo!<small>Mantén LANZAR para la fuerza y suelta para tirar · ◀ ▶ o arrastra el dedo para apuntar · Toca LANZAR otra vez justo cuando cae: ¡el tirón!</small>'
  : '¡Haz bailar el trompo!<small>Mantén ESPACIO o el click para la fuerza y suelta para tirar · A D o arrastra el mouse para apuntar · Aprieta otra vez justo cuando cae: ¡el tirón!</small>';
function showMsg(html) { document.getElementById('msg').innerHTML = html; }
const toastEl = document.getElementById('toast');
let toastTimer;
function showToast(html, cls = '') {
  toastEl.innerHTML = html;
  toastEl.className = 'show ' + cls;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1600);
}
