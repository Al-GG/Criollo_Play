'use strict';
// Ciclo principal: entradas, física del trompo y las tapitas, HUD y dibujo de cada cuadro
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

const el = id => document.getElementById(id);
let time = 0;

function updateHud() {
  if (match.mode === 'rival' && match.pts) {   // partido: lo tuyo (el marcador de arriba muestra los dos)
    const hechos = Math.min(RONDAS, match.ronda + (match.jugadorTiro ? 1 : 0)), p = statsVivas('jugador', tr);
    el('tiros').textContent = '●'.repeat(RONDAS - hechos) + '○'.repeat(hechos);
    el('tapas').textContent = `${p.tapitas} de ${N_TAPITAS}`;
    el('segs').textContent = p.segundos.toFixed(1);
    el('pts').textContent = totalDe(p);
    updateMarcador();
  } else {
    const left = TIROS_POR_PARTIDA - round.thrown;
    el('tiros').textContent = '●'.repeat(left) + '○'.repeat(round.thrown);
    const d = round.over && round.result ? round.result : roundData();
    el('tapas').textContent = `${d.tapitas} de ${N_TAPITAS}`;
    el('segs').textContent = round.segundos.toFixed(1);
    el('pts').textContent = roundPoints(d);
  }
  // Mientras baila: cuánto lleva este trompo y qué tan rápido gira
  const baila = tr.estado === 'baila';
  el('bailando').hidden = !baila;
  if (baila) el('bailando').textContent = `🌀 ${tr.baile.toFixed(1)} s · ${Math.round(tr.w * 60 / (2 * Math.PI))} rpm`;
  // Barra de fuerza
  el('power').classList.toggle('on', ctl.charging);
  el('powerFill').style.height = (ctl.charging ? ctl.power : ctl.lastPower || 0) * 100 + '%';
  // Barra de puntería: se llena desde el centro hacia el lado al que se apunta
  const a = ctl.aim / AIM_MAX;
  const fill = el('aimFill');
  fill.style.setProperty('--mitad', el('aimBar').clientWidth / 2 + 'px');
  fill.className = a < 0 ? 'izq' : 'der';
  fill.style.width = Math.abs(a) * 50 + '%';
  fill.style.left = (a < 0 ? 50 + a * 50 : 50) + '%';
  el('aimMark').style.left = (50 + a * 50) + '%';
  el('aimBar').classList.toggle('on', Math.abs(ctl.aimIn) > 0.01);
  el('tironHint').classList.toggle('on', tr.estado === 'vuelo' && tr.tiron === null);
}

// La cámara "cerca" sigue al trompo (o mira la troya si no hay ninguno)
const CERCA_OFF = new V3(0.32, 0.32, 0.72);
function updateCercaCam() {
  const p = tr.mesh ? tr.pos : trR.mesh ? trR.pos : new V3(0, 0, 0.3);
  CAMS.cerca.look.set(p.x, 0.05, p.z);
  CAMS.cerca.pos.set(p.x + CERCA_OFF.x, CERCA_OFF.y, p.z + CERCA_OFF.z);
}

const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  round.waitNext = Math.max(0, round.waitNext - dt);
  updateControls(dt);
  updateTrompo(dt);
  updateRound(dt);
  updatePartido(dt);
  updatePersonaje(dt);
  updateAimLine();
  updateAmbience(time);
  updateCercaCam();
  updateCamera(dt);
  updateHud();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

function ajustarTamano() {
  renderer.setSize(innerWidth, innerHeight);
  applyCamera();
}
addEventListener('resize', ajustarTamano);
ajustarTamano();
el('place').textContent = `📍 ${LUGAR.name} · ${LUGAR.place} · ${HORA.name}`;
newRound();
openModo();   // al entrar: elegir práctica o partido
loop();
