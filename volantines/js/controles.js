'use strict';
// Controles (teclado, mouse, táctil), escenario actual y selector de volantín
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

// ---------- Controles ----------
const keys = {};
let mouseDown = false;
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;   // escribiendo en un campo (código de sala): no mover el volantín
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyR') { resetFlyer(player); showMsg(''); }
  if (e.code === 'KeyM' && !rankOpen) openLobby();
  if (e.code === 'KeyE') nextBiome();
  if (e.code === 'KeyV' && PLAYER_CAN_PICK && !rankOpen) openPicker();
  if (pickerOpen && /^Digit[1-9]$/.test(e.code)) {
    const key = KITE_KEYS[+e.code.slice(5) - 1];
    if (key) choosePlayerKite(key);
  }
});
addEventListener('keyup', e => keys[e.code] = false);
// Click / toque sobre el escenario = tirar (cuenta los dedos para el multitáctil).
// Con el mouse, mientras se mantiene apretado se puede arrastrar (como en el Sapito y el Trompo):
//  a la derecha o izquierda dirige (como D / A), hacia arriba da hilo (como S) y hacia abajo tira.
//  Se combinan de a dos: un lado + tirar, o un lado + dar hilo. Mientras más se arrastra, más fuerte.
const canvasPointers = new Set();
const cv = renderer.domElement;
const DRAG_DEAD = 8, DRAG_FULL = 80;   // píxeles: zona muerta y arrastre que equivale a la tecla a fondo
const drag = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 };
const mandoEl = document.getElementById('mando'), mandoPunto = mandoEl.querySelector('i');
cv.addEventListener('pointerdown', e => {
  canvasPointers.add(e.pointerId); mouseDown = true;
  try { cv.setPointerCapture(e.pointerId); } catch (err) {}   // se sigue el arrastre aunque el mouse salga de la ventana
  if (drag.id === null) {
    Object.assign(drag, { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
    if (e.pointerType === 'mouse') { mandoEl.style.left = e.clientX + 'px'; mandoEl.style.top = e.clientY + 'px'; mandoEl.hidden = false; }
  }
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId !== drag.id) return;
  drag.dx = e.clientX - drag.x0; drag.dy = e.clientY - drag.y0;
  const k = Math.min(1, DRAG_FULL / Math.max(1, Math.hypot(drag.dx, drag.dy)));
  mandoPunto.style.transform = `translate(${drag.dx * k * 0.45}px, ${drag.dy * k * 0.45}px)`;
});
const canvasUp = e => {
  canvasPointers.delete(e.pointerId); mouseDown = canvasPointers.size > 0;
  if (e.pointerId === drag.id) { drag.id = null; drag.dx = drag.dy = 0; mandoEl.hidden = true; mandoPunto.style.transform = ''; }
};
cv.addEventListener('pointerup', canvasUp);
cv.addEventListener('pointercancel', canvasUp);
cv.addEventListener('lostpointercapture', canvasUp);
// Cuánto "aprieta" el arrastre en un eje: -1..1, con zona muerta
const dragEje = v => { const a = Math.abs(v); return a <= DRAG_DEAD ? 0 : Math.sign(v) * Math.min(1, (a - DRAG_DEAD) / (DRAG_FULL - DRAG_DEAD)); };
// Lo que pide el mouse ahora: dirigir (-1..1) y dar hilo (0..1; arrastrar hacia arriba)
function mouseMando() {
  if (drag.id === null) return { steer: 0, suelta: 0 };
  return { steer: dragEje(drag.dx), suelta: Math.max(0, -dragEje(drag.dy)) };
}

// Botones táctiles: se muestran según el último control que se usó (tocar la pantalla → botones;
// mover el mouse o apretar una tecla → sin botones). Así, si se pasa de celular a PC (o se cambia el modo
// del navegador), los botones aparecen y desaparecen solos, y no queda ninguno apretado.
const coarse = matchMedia('(pointer: coarse)');
const TXT_TOQUE = 'Mantén el botón TIRAR', TXT_PC = 'Mantén ESPACIO o el click';
function setTouchUI(on) {
  if (on === document.body.classList.contains('touch')) return;
  document.body.classList.toggle('touch', on);
  for (const k in keys) keys[k] = false;   // que no quede apretado un botón que se escondió
  document.querySelectorAll('#touch button.on').forEach(b => b.classList.remove('on'));
  const msg = document.getElementById('msg');   // el mensaje de inicio dice qué apretar
  if (msg.innerHTML.includes(on ? TXT_PC : TXT_TOQUE)) msg.innerHTML = msg.innerHTML.replace(on ? TXT_PC : TXT_TOQUE, on ? TXT_TOQUE : TXT_PC);
}
const enableTouchUI = () => setTouchUI(true);
if (coarse.matches || navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches) setTouchUI(true);
coarse.addEventListener?.('change', m => setTouchUI(m.matches));
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouchUI(true); else if (e.pointerType === 'mouse') setTouchUI(false); }, true);
addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) setTouchUI(false); }, true);
addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT') setTouchUI(false); }, true);

document.querySelectorAll('#touch button[data-key]').forEach(btn => {
  const code = btn.dataset.key;
  const down = e => {
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch (err) {}   // si no se puede capturar, el botón igual funciona
    keys[code] = true; btn.classList.add('on');
  };
  const up = () => { keys[code] = false; btn.classList.remove('on'); };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
});
document.getElementById('btnReset').addEventListener('pointerdown', e => { e.preventDefault(); resetFlyer(player); showMsg(''); });
document.getElementById('btnScene').addEventListener('pointerdown', e => { e.preventDefault(); nextBiome(); });
document.getElementById('btnKite').addEventListener('pointerdown', e => { e.preventDefault(); openPicker(); });

// ---------- Selector de volantín ----------
// El jugador elige su volantín al empezar (tecla V o botón para cambiar); los rivales reciben uno al azar.
// Con PLAYER_CAN_PICK = false el jugador usa siempre el clásico.
// Dibujito del volantín para la tarjeta
function kiteSVG(kt, colors) {
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  let shapes;
  if (kt.shape === 'hexagon') {
    const p = Array.from({ length: 6 }, (_, i) => {
      const a = -Math.PI / 2 + i * Math.PI / 3;
      return [32 + Math.cos(a) * 26, 30 + Math.sin(a) * 26];
    });
    shapes = p.map((q, i) => `<polygon points="32,30 ${q} ${p[(i + 1) % 6]}" fill="${hex(colors[i % 4])}"/>`).join('');
  } else {
    const s = kt.size * 29, P = kt.rhombus || { top: 0.9, side: 0.65, mid: 0.1, bottom: -0.75 };
    const T = [32, 30 - P.top * s], R = [32 + P.side * s, 30 - P.mid * s], B = [32, 30 - P.bottom * s], Lf = [32 - P.side * s, 30 - P.mid * s], C = [32, 30 - P.mid * s];
    const cols = kt.twoTone ? [colors[0], colors[1], colors[1], colors[0]] : colors;
    shapes = [[T, R], [R, B], [B, Lf], [Lf, T]].map(([a, b], i) => `<polygon points="${C} ${a} ${b}" fill="${hex(cols[i])}"/>`).join('');
    if (kt.fringe) shapes += `<path d="M${Lf} l-3,20 M${Lf[0] + 3},${Lf[1]} l-2,23 M${R} l3,20 M${R[0] - 3},${R[1]} l2,23" stroke="${hex(colors[1])}" stroke-width="2"/>`;
  }
  const bottom = kt.shape === 'hexagon' ? 56 : 30 - (kt.rhombus?.bottom ?? -0.75) * kt.size * 29;
  const tail = kt.tail ? `<path d="M32,${bottom} q5,4 0,8 q-5,4 0,8" stroke="#1e5bd8" stroke-width="1.5" fill="none"/>` : '';
  return `<svg viewBox="0 0 64 74" aria-hidden="true">${shapes}${tail}</svg>`;
}

let pickerOpen = false;
const pickerEl = document.getElementById('picker');
function openPicker() {
  const cur = player.kiteType;
  document.getElementById('cards').innerHTML = KITE_KEYS.map((k, i) => {
    const kt = KITE_TYPES[k];
    const stats = Object.entries(kt.stats).map(([n, v]) =>
      `<div class="stat"><span>${n}</span><span class="pips">${'●'.repeat(v)}${'○'.repeat(5 - v)}</span></div>`).join('');
    return `<div class="card${k === cur ? ' sel' : ''}" data-kite="${k}">
      ${kiteSVG(kt, player.kiteColors)}<h3>${kt.name}</h3><p>${kt.desc}</p>${stats}
      <span class="key">tecla ${i + 1}</span></div>`;
  }).join('');
  pickerEl.querySelectorAll('.card').forEach(c =>
    c.addEventListener('click', () => choosePlayerKite(c.dataset.kite)));
  pickerEl.hidden = false;
  document.getElementById('msg').style.visibility = 'hidden';   // que no se vea el mensaje detrás
  pickerOpen = true;
}
function choosePlayerKite(key) {
  try { localStorage.setItem('volantines.tipo', key); } catch (e) {}
  if (key !== player.kiteType) buildKiteParts(player, key);
  resetFlyer(player);
  pickerEl.hidden = true;
  if (labelsFrom === null) labelsFrom = time;   // los nombres de los rivales empiezan a contar desde aquí
  document.getElementById('msg').style.visibility = '';
  pickerOpen = false;
  keys.Space = false; mouseDown = false;
  showMsg(started ? '' : `¡Tira para elevar tu ${KITE_TYPES[key].name.toLowerCase()}!<small>${document.body.classList.contains('touch') ? 'Mantén el botón TIRAR' : 'Mantén ESPACIO o el click'}</small>`);
}
if (PLAYER_CAN_PICK) openPicker();   // al empezar, elegir volantín
else labelsFrom = 0;

// Escenario: nombre en el HUD, aviso al empezar, y cambio al siguiente (recarga la página con ?escenario=...)
function nextBiome() {
  if (NET.role) { showToast('Para cambiar de escenario, primero sal de la sala (👥 → Salir de la sala)'); return; }
  const next = BIOME_KEYS[(BIOME_KEYS.indexOf(BIOME_KEY) + 1) % BIOME_KEYS.length];
  try { localStorage.setItem('volantines.ultimoEscenario', next); } catch (e) {}
  location.search = '?escenario=' + next;
}
document.getElementById('place').textContent = `📍 ${BIOME.name} · ${BIOME.place} · ${TOD.name}`;
setTimeout(() => showToast(`📍 ${BIOME.name} · ${BIOME.place} · ${TOD.name}`), 400);
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; canvasPointers.clear(); drag.id = null; drag.dx = drag.dy = 0; mandoEl.hidden = true; });

function showMsg(html) { document.getElementById('msg').innerHTML = html; }

const toastEl = document.getElementById('toast');
let toastTimer;
function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2500);
}

