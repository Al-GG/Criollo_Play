'use strict';
// Ciclo principal: entradas, física de los tejos, HUD y dibujo de cada cuadro
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

const el = id => document.getElementById(id);
let time = 0;

function updateHud() {
  const left = TEJOS_POR_PARTIDA - round.thrown;
  el('tejos').textContent = '●'.repeat(left) + '○'.repeat(round.thrown);
  el('tejosN').textContent = left;
  el('pts').textContent = roundPoints(round.over && round.result ? round.result : roundData());
  const c = round.over && round.result ? round.result : roundData();
  el('counts').textContent = `🐸 ${c.rana} · Molino ${c.molino} · Puente ${c.puente} · Agujeros ${c.agujero}`;
  // Barra de fuerza
  el('power').classList.toggle('on', ctl.charging);
  el('powerFill').style.height = (ctl.charging ? ctl.power : ctl.lastPower || 0) * 100 + '%';
  // Barra de puntería: se llena desde el centro hacia el lado al que se apunta
  const a = ctl.aim / AIM_MAX;   // -1 (todo a la izquierda) .. 1 (todo a la derecha)
  const fill = el('aimFill');
  fill.style.setProperty('--mitad', el('aimBar').clientWidth / 2 + 'px');   // el degradado cubre media barra: el color dice qué tan lejos apuntas
  fill.className = a < 0 ? 'izq' : 'der';
  fill.style.width = Math.abs(a) * 50 + '%';
  fill.style.left = (a < 0 ? 50 + a * 50 : 50) + '%';
  el('aimMark').style.left = (50 + a * 50) + '%';
  el('aimBar').classList.toggle('on', Math.abs(ctl.aimIn) > 0.01);
}

const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  round.waitNext = Math.max(0, round.waitNext - dt);
  updateRound(dt);
  updatePartido(dt);
  netUpdate(dt);   // multijugador en línea (js/red.js)
  updateControls(dt);
  updatePersonajes(dt);
  updateMesa(dt);
  stepTejos(dt, 10);   // 10 pasos por cuadro: el tejo va rápido y los agujeros son chicos
  updateAimLine();
  updateAmbience(time);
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
el("place").textContent = `📍 ${ESC.name} · ${ESC.place} · ${HORA.name}`;
if (NET_JOIN) netJoin(NET_JOIN);   // se abrió con ?unirse=1234: entrar a la sala del amigo
else openModo();   // al entrar: elegir práctica o partido
loop();
