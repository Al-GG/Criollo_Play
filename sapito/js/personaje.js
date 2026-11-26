'use strict';
// Personajes: el que lanza (y en el partido, el rival que espera su turno al lado).
// Al empezar cada turno, el que tira saluda a la cámara, se da vuelta hacia la rana y la cámara pasa por detrás.
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// Cada jugador tiene su personaje: rigs.jugador (en línea, el anfitrión) y rigs.rival (la compu o, en línea, el invitado).

// ---------- Muñeco articulado (mismo estilo que el de Volantines) ----------
// Mira hacia -z (hacia la mesa). Cada articulación es un Group que se rota.
function buildCharacter(look = {}) {
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const mats = { skin: lam(look.skin ?? 0xe9b98f), shirt: lam(look.shirt ?? 0xd9412b), pants: lam(look.pants ?? 0x2f4f8a),
    shoe: lam(0x2a2a2a), hair: lam(look.hair ?? 0x3b2414), cap: lam(look.cap ?? 0x1e5bd8) };
  const shadow = m => { m.castShadow = true; return m; };
  const limb = (len, r, mat) => {   // segmento que cuelga hacia abajo desde su pivote
    const m = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 8), mat));
    m.position.y = -len / 2;
    return m;
  };
  const root = new THREE.Group(), hips = new THREE.Group();
  hips.position.y = 0.9; root.add(hips);
  hips.add(shadow(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), mats.pants)));
  const makeLeg = side => {
    const hip = new THREE.Group(); hip.position.set(side * 0.1, -0.02, 0);
    hip.add(limb(0.44, 0.08, mats.pants));
    const knee = new THREE.Group(); knee.position.y = -0.44; knee.add(limb(0.42, 0.07, mats.pants));
    const foot = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.24), mats.shoe)); foot.position.set(0, -0.43, -0.05);
    knee.add(foot); hip.add(knee); hips.add(hip);
    return { hip, knee };
  };
  const legL = makeLeg(-1), legR = makeLeg(1);
  const torso = new THREE.Group(); torso.position.y = 0.06; hips.add(torso);
  const chest = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.22, 4, 10), mats.shirt));
  chest.scale.z = 0.65; chest.position.y = 0.28; torso.add(chest);
  const headG = new THREE.Group(); headG.position.y = 0.6; torso.add(headG);
  headG.add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), mats.skin)));
  const head = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), mats.skin)); head.position.y = 0.16; headG.add(head);
  const hair = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.147, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.hair));
  hair.position.y = 0.17; hair.rotation.x = 0.25; headG.add(hair);
  // Ojos y sonrisa (se ven cuando saluda a la cámara)
  const negro = lam(0x1a1a1a);
  for (const s of [-1, 1]) { const ojo = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), negro); ojo.position.set(s * 0.05, 0.19, -0.125); headG.add(ojo); }
  const boca = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), lam(0x8a2a20)); boca.position.set(0, 0.12, -0.13); boca.rotation.set(0, Math.PI, Math.PI); headG.add(boca);
  if (look.hat === 'chupalla') {   // sombrero de paja de huaso
    const paja = lam(0xd8c28a), cinta = lam(0x1a1a1a);
    const ala = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24), paja)); ala.position.y = 0.25; headG.add(ala);
    const copa = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.13, 18), paja)); copa.position.y = 0.32; headG.add(copa);
    const banda = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.03, 18), cinta); banda.position.y = 0.28; headG.add(banda);
  } else if (look.hat !== 'none') {   // jockey
    const cap = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), mats.cap)); cap.position.y = 0.19; headG.add(cap);
    const visor = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.015, 16, 1, false, -Math.PI / 2, Math.PI), mats.cap));
    visor.position.set(0, 0.22, -0.1); visor.rotation.x = 0.15; headG.add(visor);
  }
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), mats.skin); e.position.set(s * 0.14, 0.15, 0.01); headG.add(e); }
  const makeArm = side => {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.25, 0.46, 0); torso.add(shoulder);
    shoulder.add(limb(0.3, 0.065, mats.shirt));
    const elbow = new THREE.Group(); elbow.position.y = -0.3; elbow.add(limb(0.27, 0.05, mats.skin)); shoulder.add(elbow);
    const hand = new THREE.Group(); hand.position.y = -0.29;
    hand.add(shadow(new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), mats.skin))); elbow.add(hand);
    return { shoulder, elbow, hand };
  };
  const armL = makeArm(-1), armR = makeArm(1);
  // Tejo en la mano derecha (se esconde justo al soltarlo)
  const tejoMano = shadow(new THREE.Mesh(new THREE.CylinderGeometry(TEJO_R, TEJO_R, TEJO_H, 20), look.bronce ? rivalTejoMat : tejoMat));
  tejoMano.position.set(0, -0.05, -0.04); tejoMano.rotation.x = Math.PI / 2;
  armR.hand.add(tejoMano);
  return { root, hips, torso, headG, legL, legR, armL, armR, tejoMano };
}

// ---------- Los personajes del juego ----------
const LOOK_JUGADOR = { shirt: 0xd9412b, cap: 0x1e5bd8, pants: 0x2f4f8a };
const LOOK_RIVAL = {
  facil:   { shirt: 0xd86a9a, pants: 0x5a4a6a, hair: 0xcfcfcf, hat: 'none', bronce: true },
  normal:  { shirt: 0x7a5a3a, pants: 0x3a3a48, cap: 0x2a2a2a, hair: 0x1f140c, bronce: true },
  dificil: { shirt: 0x1a1a1a, pants: 0x3a3a3a, hair: 0x1f140c, hat: 'chupalla', bronce: true },
  amigo:   { shirt: 0x1f6fd1, pants: 0x2f3f5a, cap: 0xffd500, hair: 0x2a1a10, bronce: true },   // el invitado en línea
};
const RAYA_POS = new V3(RELEASE.x - 0.25, 0, RAYA_Z + 0.12);   // donde se para el que tira (su mano derecha queda sobre la raya)
const ESPERA_POS = new V3(1.45, 0, RAYA_Z + 0.75);  // donde espera el otro
const rigs = { jugador: null, rival: null };
rigs.jugador = buildCharacter(LOOK_JUGADOR);
scene.add(rigs.jugador.root);
rigs.jugador.root.position.copy(RAYA_POS);
function setRival(nivel) {
  if (rigs.rival) scene.remove(rigs.rival.root);
  rigs.rival = nivel ? buildCharacter(LOOK_RIVAL[nivel]) : null;
  if (rigs.rival) scene.add(rigs.rival.root);
}
const throwerRig = () => (match.mode === 'partido' && match.idx === 1 && rigs.rival ? rigs.rival : rigs.jugador);
for (const r of [rigs.jugador]) r.anim = { pose: 'listo', t: 0, swing: -1 };

// ---------- Presentación del turno: saluda, se da vuelta, y la cámara pasa por detrás ----------
// Mientras dura no se puede tirar. Un click / ESPACIO la salta (y hay que soltar antes de cargar).
const INTRO = { saludo: 1.9, giro: 0.75, pasar: 0.8 };
const intro = { active: false, t: 0, cam: null };
// Detrás del personaje: un poco atrás y a su derecha, se le ve de espalda lanzando hacia la rana
CAMS.espalda = { pos: new V3(RAYA_POS.x + 0.85, 2.05, RAYA_POS.z + 2.9), look: new V3(-0.1, 0.85, -3.5), hfov: 34 };
CAMS.saludo = { pos: new V3(RAYA_POS.x + 0.7, 1.6, RAYA_POS.z + 3.3), look: new V3(RAYA_POS.x, 1.2, RAYA_POS.z), hfov: 46 };   // de frente, del lado de la raya

function startIntro() {
  // Ubica a cada uno: el que tira en la raya, el otro esperando al lado
  const tira = throwerRig();
  for (const r of [rigs.jugador, rigs.rival]) {
    if (!r) continue;
    r.anim = r.anim || { pose: 'listo', t: 0, swing: -1 };
    if (r === tira) { r.root.position.copy(RAYA_POS); r.root.rotation.y = Math.PI; r.anim.pose = 'saludo'; r.anim.t = 0; }
    else { r.root.position.copy(ESPERA_POS); r.root.rotation.y = 0.55; r.anim.pose = 'espera'; }
  }
  if (rigs.rival) rigs.rival.root.visible = match.mode === 'partido';
  intro.active = true; intro.t = 0; intro.cam = 'saludo';
  intro.msg = document.getElementById('msg').innerHTML; showMsg('');   // el mensaje del turno sale después del saludo (no tapa la cara)
  ctl.ready = false; ctl.sawPress = false;
}
function endIntro() {
  intro.active = false; intro.cam = null;
  if (intro.msg && round.thrown === 0) { showMsg(intro.msg); setTimeout(() => { if (round.thrown > 0 || !isHumanTurn()) showMsg(''); }, 2500); }
  intro.msg = null;
  const tira = throwerRig();
  tira.root.rotation.y = 0; tira.anim.pose = 'listo';
}
function updateIntro(dt) {
  if (!intro.active || uiBlocked()) return;
  if (keys.Space || mouseDown) {   // saltarse la presentación (sin que salga un tiro)
    intro.msg = null; endIntro(); ctl.ready = false; ctl.sawPress = true; showMsg('');
    return;
  }
  intro.t += dt;
  const tira = throwerRig(), a = intro.t - INTRO.saludo;
  if (a > 0 && a < INTRO.giro) {   // se da vuelta hacia la rana
    tira.anim.pose = 'gira';
    const k = THREE.MathUtils.smootherstep(a / INTRO.giro, 0, 1);
    tira.root.rotation.y = Math.PI * (1 - k);

  }
  if (a >= INTRO.giro) { tira.root.rotation.y = 0; tira.anim.pose = 'listo'; intro.cam = null; }
  if (a >= INTRO.giro + INTRO.pasar) { endIntro(); ctl.ready = true; }
}

// ---------- Animación de cada personaje ----------
// Lanzamiento en globo por debajo, como se juega a la rana: al cargar echa el brazo atrás; al soltar lo trae adelante.
function personajeLanzo() { const r = throwerRig(); r.anim.swing = 0; }
function poseRig(r, dt, t, esElQueTira) {
  const A = r.anim, breath = Math.sin(t * 2.2 + (r === rigs.rival ? 1.7 : 0)) * 0.015;
  let sx = 0.1, sz = -0.12, ex = 0.25, lsx = 0.1, lsz = 0.12, lex = 0.3, tx = breath, hx = 0, knee = 0.08;
  if (A.pose === 'saludo') {   // brazo derecho arriba moviendo la mano; cabeza un poco ladeada
    sz = 1.75; sx = 0.15; ex = 0;
    r.armR.elbow.rotation.z = 1.25 + Math.sin(t * 9) * 0.38;
    r.headG.rotation.z = Math.sin(t * 2) * 0.08;
  } else {
    r.armR.elbow.rotation.z += (0 - r.armR.elbow.rotation.z) * Math.min(1, dt * 10);
    r.headG.rotation.z *= 0.9;
  }
  if (A.pose === 'espera') { lsx = 0.05; sx = 0.05; tx = breath; hx = -0.05; }   // mira el juego, tranquilo
  if (esElQueTira && (A.pose === 'listo' || A.pose === 'gira')) {
    const carga = ctl.charging ? ctl.power : 0;   // al cargar, el brazo va hacia atrás
    sx = 0.35 - 1.25 * carga; ex = 0.35 + 0.2 * carga; tx = 0.08 + 0.12 * carga + breath; knee = 0.15 + 0.3 * carga; hx = 0.25;
    lsx = 0.5; lsz = 0.2;
    if (A.swing >= 0) {   // lanzamiento: el brazo pasa hacia adelante y arriba
      A.swing += dt / 0.4;
      const k = Math.sin(Math.min(1, A.swing) * Math.PI);
      sx = 0.35 + 1.35 * k; ex = 0.15; tx = 0.2 * k + breath; knee = 0.2 * (1 - k);
      if (A.swing >= 1) A.swing = -1;
    }
  }
  r.tejoMano.visible = A.swing < 0 && round.thrown < TEJOS_POR_PARTIDA && esElQueTira && !round.over;
  const s = Math.min(1, dt * 14);   // todo se mueve suave hacia la pose
  r.armR.shoulder.rotation.x += (sx - r.armR.shoulder.rotation.x) * s;
  r.armR.shoulder.rotation.z += (sz - r.armR.shoulder.rotation.z) * s;
  r.armR.elbow.rotation.x += (ex - r.armR.elbow.rotation.x) * s;
  r.armL.shoulder.rotation.x += (lsx - r.armL.shoulder.rotation.x) * s;
  r.armL.shoulder.rotation.z += (lsz - r.armL.shoulder.rotation.z) * s;
  r.armL.elbow.rotation.x += (lex - r.armL.elbow.rotation.x) * s;
  r.torso.rotation.x += (tx - r.torso.rotation.x) * s;
  r.headG.rotation.x += (hx - r.headG.rotation.x) * s;
  r.hips.position.y = 0.9 - 0.06 * knee;
  r.legL.hip.rotation.x = 0.18 + knee * 0.4; r.legL.knee.rotation.x = -0.1 - knee;
  r.legR.hip.rotation.x = -0.2 + knee * 0.3; r.legR.knee.rotation.x = -0.05 - knee * 0.8;
  r.legL.hip.rotation.z = -0.05; r.legR.hip.rotation.z = 0.05;
}
function updatePersonajes(dt) {
  updateIntro(dt);
  const tira = throwerRig();
  for (const r of [rigs.jugador, rigs.rival]) if (r && r.root.visible !== false) { r.anim = r.anim || { pose: 'espera', t: 0, swing: -1 }; poseRig(r, dt, time, r === tira); }
}
