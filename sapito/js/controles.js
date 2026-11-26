'use strict';
// Controles: apuntar (A/D, flechas o ◀ ▶) y lanzar (mantener ESPACIO, click o "Lanzar" para cargar la fuerza; soltar = lanza)
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

const keys = {};
let mouseDown = false;
const POWER_RATE = 0.62;            // la barra de fuerza sube y baja (vueltas por segundo ≈ 0,31)
const AIM_RAMP = 2.5, AIM_SPEED = 3.5 * DEG;   // la puntería acelera de a poco (nunca salta)
const AIM_RETURN = 3;                          // qué tan rápido vuelve al centro después de tirar (≈ 1 s)
const ctl = { aim: 0, aimIn: 0, power: 0, powerDir: 1, charging: false, ready: false, sawPress: false };   // ready: ya se cerró el mensaje del inicio

addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;   // escribiendo el nombre: no mover nada
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyR' && !modoOpen) openModo();   // elegir modo / partida nueva
  if (e.code === 'KeyC') toggleCam();
  if (e.code === 'KeyE') cambiarEscenario();   // recarga con el siguiente escenario
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; canvasPointers.clear(); drag.id = null; drag.dx = 0; });
addEventListener('contextmenu', e => e.preventDefault());

// Click / toque sobre la escena = mantener para cargar. Arrastrar a la derecha o izquierda mientras se mantiene
// apunta, igual que mantener D o A: mientras más se arrastra desde donde se apretó, más rápido gira (con la misma rampa).
const DRAG_DEAD = 6, DRAG_FULL = 70;   // píxeles: zona muerta y arrastre que equivale a la tecla a fondo
const canvasPointers = new Set();
const drag = { id: null, x0: 0, dx: 0 };
const cv = renderer.domElement;
cv.addEventListener('pointerdown', e => {
  canvasPointers.add(e.pointerId); mouseDown = true;
  try { cv.setPointerCapture(e.pointerId); } catch (err) {}   // se sigue el arrastre aunque el mouse salga de la ventana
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
// Cuánto "aprieta" el arrastre: -1 (todo a la izquierda) .. 1 (todo a la derecha)
function dragAim() {
  const a = Math.abs(drag.dx);
  return a <= DRAG_DEAD ? 0 : Math.sign(drag.dx) * Math.min(1, (a - DRAG_DEAD) / (DRAG_FULL - DRAG_DEAD));
}

// Botones táctiles: se muestran según el último control que se usó (tocar la pantalla → botones;
// mover el mouse o apretar una tecla → sin botones). Así, si se pasa de celular a PC (o se cambia el modo
// del navegador), los botones aparecen y desaparecen solos.
const coarse = matchMedia('(pointer: coarse)');
const isTouchUI = () => document.body.classList.contains('touch');
function setTouchUI(on) {
  if (on === isTouchUI()) return;
  document.body.classList.toggle('touch', on);
  for (const k in keys) keys[k] = false;   // que no quede apretado un botón que se escondió
  document.querySelectorAll('#touch button.on').forEach(b => b.classList.remove('on'));
  if (!round.thrown && !ctl.ready) showMsg(startMsg());
}
const enableTouchUI = () => setTouchUI(true);
if (coarse.matches) document.body.classList.add('touch');
coarse.addEventListener?.('change', m => setTouchUI(m.matches));
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouchUI(true); else if (e.pointerType === 'mouse') setTouchUI(false); }, true);
addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) setTouchUI(false); }, true);
addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT') setTouchUI(false); }, true);
document.querySelectorAll('#touch button[data-key]').forEach(btn => {
  const k = btn.dataset.key;
  const down = e => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); keys[k] = true; btn.classList.add('on'); };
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
// C o 🎥: rota entre las cámaras (la de detrás del personaje está en js/personaje.js)
const CAM_ORDEN = [['jugador', 'Juego'], ['espalda', 'Detrás del personaje'], ['mesa', 'Cerca de la mesa']];
function toggleCam() {
  const i = (CAM_ORDEN.findIndex(c => c[0] === camMode) + 1) % CAM_ORDEN.length;
  camMode = CAM_ORDEN[i][0];
  showToast('🎥 ' + CAM_ORDEN[i][1]);
}

// Tejos en movimiento (incluye el que va entrando a un agujero). Se puede lanzar aunque el anterior se siga moviendo.
const tejoMoving = () => tejos.some(t => t.state === 'flying' || t.state === 'sliding' || t.state === 'floor' || t.state === 'in');
const THROW_GAP = 0.35;   // pausa mínima entre un tiro y el siguiente (s)
const canThrow = () => !uiBlocked() && !intro.active && !round.over && round.thrown < TEJOS_POR_PARTIDA && round.waitNext <= 0;

function updateControls(dt) {
  if (!isHumanTurn()) return;   // turno del rival: él maneja las barras (js/partido.js)
  // Puntería con rampa suave
  const keyAim = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const aimT = uiBlocked() ? 0 : clamp(keyAim + dragAim(), -1, 1);   // teclado o arrastre del mouse/dedo
  const step = AIM_RAMP * dt;
  ctl.aimIn += clamp(aimT - ctl.aimIn, -step, step);
  ctl.aim = clamp(ctl.aim + ctl.aimIn * AIM_SPEED * dt, -AIM_MAX, AIM_MAX);
  // Después de cada tiro la puntería vuelve sola al centro, de a poco (si el jugador apunta, deja de volver)
  if (ctl.aimReset) {
    if (aimT !== 0) ctl.aimReset = false;
    else {
      ctl.aim *= Math.exp(-dt * AIM_RETURN);
      if (Math.abs(ctl.aim) < 0.02 * DEG) { ctl.aim = 0; ctl.aimReset = false; }
    }
  }

  // Fuerza: mientras se mantiene, la barra sube y baja; al soltar se lanza
  const holding = !uiBlocked() && (keys.Space || mouseDown);
  // Con el mensaje del inicio en pantalla, el primer click (o ESPACIO o toque) solo lo cierra:
  // no carga ni lanza. Recién después de soltar se puede cargar de verdad.
  if (!ctl.ready) {
    if (holding) { ctl.sawPress = true; showMsg(''); }
    else if (ctl.sawPress) { ctl.ready = true; ctl.sawPress = false; }
    return;
  }
  if (holding && canThrow()) {
    if (!ctl.charging) { ctl.charging = true; ctl.power = 0; ctl.powerDir = 1; }
    ctl.power += ctl.powerDir * POWER_RATE * dt;
    if (ctl.power >= 1) { ctl.power = 1; ctl.powerDir = -1; }
    if (ctl.power <= 0) { ctl.power = 0; ctl.powerDir = 1; }
  } else if (ctl.charging) {
    ctl.charging = false;
    if (!holding && canThrow() && ctl.power > 0.02) throwTejo(ctl.power, ctl.aim);
  }
}
function throwTejo(power, aim) {
  launchTejo(power, aim, currentTejoMat());
  personajeLanzo();   // el personaje hace el gesto de lanzar
  round.thrown++;
  ctl.lastPower = power;
  ctl.aimReset = true;   // la puntería vuelve al centro para el próximo tejo
  round.waitNext = THROW_GAP;
  showMsg('');
}

// Línea de puntería en el suelo (solo la dirección, no dónde cae)
const aimGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
const aimLine = new THREE.Line(aimGeo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.7 }));
scene.add(aimLine);
function updateAimLine() {
  const yaw = YAW0 + ctl.aim, a = aimGeo.attributes.position.array, len = 2.6;
  a[0] = RELEASE.x; a[1] = 0.01; a[2] = RELEASE.z;
  a[3] = RELEASE.x + Math.sin(yaw) * len; a[4] = 0.01; a[5] = RELEASE.z - Math.cos(yaw) * len;
  aimGeo.attributes.position.needsUpdate = true;
  aimLine.computeLineDistances();
  aimLine.visible = ctl.ready && (canThrow() || ctl.charging);
}

// Mensajes
const startMsg = () => isTouchUI()
  ? '¡Embócale a la rana!<small>Mantén LANZAR (o la pantalla) para cargar la fuerza y suelta para tirar · ◀ ▶, o arrastra el dedo mientras cargas, para apuntar</small>'
  : '¡Embócale a la rana!<small>Mantén ESPACIO o el click para cargar la fuerza y suelta para tirar · A D, o arrastra el mouse mientras cargas, para apuntar</small>';
function showMsg(html) { document.getElementById('msg').innerHTML = html; }
const toastEl = document.getElementById('toast');
let toastTimer;
function showToast(html, cls = '') {
  toastEl.innerHTML = html;
  toastEl.className = 'show ' + cls;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1800);
}
