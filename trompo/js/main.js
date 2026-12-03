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

// La cámara "cerca" sigue a tu trompo (o al del rival si el tuyo no está, o mira la troya si no hay ninguno).
// Tocando el cuadro chico se intercambian: la grande sigue al del rival y el cuadro al tuyo (pipCambio).
const CERCA_OFF = new V3(0.32, 0.32, 0.72);
const enCancha = T => T.estado === 'vuelo' || T.estado === 'baila' || T.estado === 'cae';
let pipCambio = false;
function updateCercaCam() {
  const principal = pipCambio && trR.mesh ? trR : tr.mesh ? tr : trR.mesh ? trR : null;
  const p = principal ? principal.pos : new V3(0, 0, 0.3);
  CAMS.cerca.look.set(p.x, 0.05, p.z);
  CAMS.cerca.pos.set(p.x + CERCA_OFF.x, CERCA_OFF.y, p.z + CERCA_OFF.z);
}

// ---------- Cuadro chico: la misma cámara pegada al trompo, pero del otro ----------
// En el partido, con la cámara "siguiendo al trompo", el cuadro está siempre (no aparece y desaparece). Muestra al
// otro: al que no sigue la cámara grande. Parte igual que tu cámara (mirando la troya); en el lanzamiento sigue
// mirando la troya, y cuando su trompo cae al suelo se centra en él (mientras baila o se está cayendo). Cuando
// termina de caerse, vuelve a la vista de la troya.
// Se dibuja encima con scissor: una segunda pasada solo en ese rectángulo.
// El rectángulo lo da #pip (CSS: tamaño y lugar distintos en PC, celular vertical y horizontal).
const pipEl = document.getElementById('pip');
const pipCam = new THREE.PerspectiveCamera(26, 1, 0.02, 60);   // ángulo vertical: el trompo se ve tan cerca como en la cámara grande
const pipPos = new V3(), pipLook = new V3();
let pipListo = false;
// De a 2, tocar el cuadro intercambia las vistas; de a 3, cambia a cuál de los otros dos muestra
let pipOtro = 0;
pipEl.addEventListener('click', () => { if (match.tres) pipOtro = 1 - pipOtro; else pipCambio = !pipCambio; pipListo = false; });
// ¿A quién muestra el cuadro? Al que no sigue la cámara grande (null = no hay cuadro)
function pipObjetivo() {
  if (match.mode !== 'rival' || match.fase === 'fin' || camWanted() !== 'cerca' || !rivalRig) return null;
  if (match.tres) {   // de a 3: uno de los otros dos (si el elegido no tiene trompo en juego y el otro sí, ese)
    const otros = pipOtro ? [trR2, trR] : [trR, trR2];
    const enJuego = T => T.estado === 'baila' || T.estado === 'cae';
    return !enJuego(otros[0]) && enJuego(otros[1]) ? otros[1] : otros[0];
  }
  const principal = pipCambio && trR.mesh ? trR : tr.mesh ? tr : trR.mesh ? trR : tr;
  return principal === trR ? tr : trR;
}
const pipPersonaTmp = new V3();
function renderPip(dt) {
  const T = pipObjetivo();
  pipEl.hidden = !T;
  if (!T) { pipListo = false; return; }
  pipEl.querySelector('span').textContent = T === tr ? 'Tú' : T === trR2 ? RIVAL2.name : RIVAL.name;
  const r = pipEl.getBoundingClientRect();
  if (r.width < 10) return;
  const k = pipListo ? 1 - Math.exp(-dt * 4) : 1;
  // Centrado en su trompo desde que toca el suelo hasta que termina de caerse; si no (todavía no tira, va en el aire
  // o ya se cayó), mirando la troya como tu cámara
  const sigue = T.mesh && (T.estado === 'baila' || T.estado === 'cae');
  const fx = sigue ? T.pos.x : 0, fz = sigue ? T.pos.z : 0.3;
  pipPos.lerp(tmpPip.set(fx + CERCA_OFF.x, CERCA_OFF.y, fz + CERCA_OFF.z), k);
  pipLook.lerp(pipPersonaTmp.set(fx, 0.05, fz), k);
  pipListo = true;
  pipCam.aspect = r.width / r.height; pipCam.updateProjectionMatrix();
  pipCam.position.copy(pipPos); pipCam.lookAt(pipLook);
  const y = innerHeight - r.bottom;   // el viewport se cuenta desde abajo
  renderer.setScissorTest(true);
  renderer.setScissor(r.left, y, r.width, r.height);
  renderer.setViewport(r.left, y, r.width, r.height);
  renderer.render(scene, pipCam);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
}
const tmpPip = new V3();

// Las cámaras de juego y de arriba se alejan si tu trompo se fue lejos de la troya, para que se vea (sin pasarse:
// hasta ALEJAR_MAX m). Se quedan así mientras alguno de los trompos siga girando y después vuelven despacio a su lugar.
const JUEGO_BASE = { pos: CAMS.jugador.pos.clone(), look: CAMS.jugador.look.clone() };
const ARRIBA_BASE = { pos: CAMS.arriba.pos.clone(), look: CAMS.arriba.look.clone() };
// Retrocede y sube (más alto: el personaje queda abajo, fuera del cuadro, y se ve más suelo)
const ATRAS = JUEGO_BASE.pos.clone().sub(JUEGO_BASE.look).normalize().add(new V3(0, 0.9, 0)).normalize();
const ALEJAR_MAX = 2.2, ALEJAR_DESDE = CIRCLE_R + 0.2, ALEJAR_HASTA = CIRCLE_R + 1.8;
let alejar = 0;   // 0 = lugar normal, 1 = lo más lejos
const focoTmp = new V3();
function updateCamJuego(dt) {
  let quiere = 0;
  if (tr.mesh && tr.estado !== 'vuelo' && algunTrompoActivo()) {
    quiere = clamp((Math.hypot(tr.pos.x, tr.pos.z) - ALEJAR_DESDE) / (ALEJAR_HASTA - ALEJAR_DESDE), 0, 1);
    quiere = Math.max(quiere, alejar * 0.999);   // mientras siguen girando no se vuelve a acercar
  }
  alejar += (quiere - alejar) * (1 - Math.exp(-dt * (quiere > alejar ? 2 : 0.7)));   // se aleja rápido, vuelve despacio
  CAMS.jugador.pos.copy(JUEGO_BASE.pos).addScaledVector(ATRAS, alejar * ALEJAR_MAX);
  if (tr.mesh) focoTmp.set(tr.pos.x, 0, tr.pos.z);   // si ya se recogió, sigue mirando donde estaba mientras vuelve
  CAMS.jugador.look.copy(JUEGO_BASE.look).lerp(focoTmp, 0.22 * alejar);   // gira un poco hacia el trompo
  // Desde arriba: sube y se corre hacia el trompo (sigue mirando hacia abajo)
  const ox = (focoTmp.x - ARRIBA_BASE.look.x) * 0.7 * alejar, oz = (focoTmp.z - ARRIBA_BASE.look.z) * 0.7 * alejar;
  CAMS.arriba.pos.set(ARRIBA_BASE.pos.x + ox, ARRIBA_BASE.pos.y + alejar * 3, ARRIBA_BASE.pos.z + oz + alejar * 0.3);
  CAMS.arriba.look.set(ARRIBA_BASE.look.x + ox, ARRIBA_BASE.look.y, ARRIBA_BASE.look.z + oz);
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
  netUpdate(dt);   // multijugador en línea (js/red.js)
  updatePersonaje(dt);
  updateAimLine();
  updateAmbience(time);
  updateCercaCam();
  updateCamJuego(dt);
  updateCamera(dt);
  updateHud();
  renderer.render(scene, camera);
  renderPip(dt);   // el cuadro chico con el trompo del otro (si corresponde)
  requestAnimationFrame(loop);
}

function ajustarTamano() {
  renderer.setSize(innerWidth, innerHeight);
  applyCamera();
}
addEventListener('resize', ajustarTamano);
ajustarTamano();
el('place').textContent = `📍 ${ESC.name} · ${ESC.place} · ${HORA.name}`;
newRound();
if (NET_JOIN) netJoin(NET_JOIN);   // se abrió con ?unirse=1234: entrar a la sala del amigo
else openModo();   // al entrar: elegir práctica o partido
loop();
