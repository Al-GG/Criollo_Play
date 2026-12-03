'use strict';
// Los que lanzan: muñeco articulado (el mismo de Volantines y el Sapito) con un trompo en la mano.
// El jugador está aquí; el rival del partido se arma en js/partido.js con buildCharacter y poseRig.
// Al cargar levanta el brazo por detrás de la cabeza; al soltar lo baja de golpe hacia adelante (el lanzamiento).
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

// ---------- Muñeco articulado ----------
// Mira hacia -z (hacia la troya). Cada articulación es un Group que se rota.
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
  // Trompo en la mano derecha (se esconde al lanzarlo)
  const enMano = buildTrompo(look.trompo).root;
  enMano.position.set(0, -0.07, -0.02); enMano.rotation.x = Math.PI;   // con la púa hacia afuera, entre los dedos
  armR.hand.add(enMano);
  return { root, hips, torso, headG, legL, legR, armL, armR, enMano };
}

// ---------- El jugador ----------
const jugador = buildCharacter({ shirt: 0x2b7bd1, cap: 0xd52b1e, pants: 0x3a3a48 });
jugador.root.position.set(HAND.x - 0.25, 0, RAYA_Z + 0.22);   // su mano derecha queda sobre la raya
scene.add(jugador.root);
const anim = { swing: -1 };   // lanzamiento: 0..1 mientras baja el brazo; -1 = no está lanzando

function personajeLanzo() { anim.swing = 0; }
// Dónde está la mano derecha (para el cordel)
const manoTmp = new V3();
function handWorld() { return jugador.armR.hand.getWorldPosition(manoTmp); }

// En la cámara de juego (detrás del hombro) el personaje se ve medio transparente, para que no tape la troya.
// Solo su ropa y su cuerpo: el trompo de la mano usa el material de todos los trompos y queda igual.
const PERSONAJE_ALFA = 0.3;
const personajeMats = new Set();
jugador.root.traverse(o => {
  if (!o.isMesh) return;
  for (let p = o; p; p = p.parent) if (p === jugador.enMano) return;
  personajeMats.add(o.material);
});
let personajeAlfa = 1;
function updateTransparencia(dt) {
  const quiere = camWanted() === 'jugador' ? PERSONAJE_ALFA : 1;
  if (Math.abs(personajeAlfa - quiere) < 0.002) return;
  personajeAlfa += (quiere - personajeAlfa) * Math.min(1, dt * 6);   // de a poco, no de golpe
  if (Math.abs(personajeAlfa - quiere) < 0.002) personajeAlfa = quiere;
  for (const m of personajeMats) {
    if (m.transparent !== personajeAlfa < 1) { m.transparent = personajeAlfa < 1; m.needsUpdate = true; }
    m.opacity = personajeAlfa;
    m.depthWrite = personajeAlfa >= 1;   // transparente: que no tape lo que está detrás de él
  }
}

function updatePersonaje(dt) {
  updateTransparencia(dt);
  poseRig(jugador, anim, dt, ctl.charging ? ctl.power : null, jugadorTieneTrompo());
}
// Pose de un lanzador (el jugador o el rival). carga: fuerza 0..1 mientras carga, o null. conTrompo: si se ve el de la mano.
function poseRig(r, a, dt, carga, conTrompo) {
  const t = time + (a.fase || 0), breath = Math.sin(t * 2.2) * 0.015;
  // Pose de espera: el trompo en la mano, delante del pecho
  let sx = 0.55, sz = -0.1, ex = 1.1, lsx = 0.15, lsz = 0.12, lex = 0.3, tx = breath, hx = 0.2, knee = 0.08;
  if (carga !== null) {   // carga: el brazo sube por detrás de la cabeza, más mientras más fuerza
    const c = carga;
    sx = -2.2 - 0.5 * c; sz = -0.15; ex = 1.0 + 0.6 * c; tx = -0.12 - 0.1 * c + breath; knee = 0.15 + 0.2 * c;
    lsx = 0.9; lsz = 0.25;   // el otro brazo apunta hacia adelante
  }
  if (a.swing >= 0) {   // lanzamiento: el brazo baja de golpe hacia adelante y el cuerpo acompaña
    a.swing += dt / 0.35;
    const k = Math.sin(Math.min(1, a.swing) * Math.PI / 2);
    sx = lerp(-2.6, 1.0, k); ex = lerp(1.4, 0.1, k); tx = lerp(-0.2, 0.35, k) + breath; knee = 0.3 * k; lsx = lerp(0.9, -0.3, k);
    if (a.swing >= 1.6) a.swing = -1;
  }
  r.enMano.visible = a.swing < 0 && conTrompo;
  const s = Math.min(1, dt * (a.swing >= 0 ? 30 : 12));
  r.armR.shoulder.rotation.x += (sx - r.armR.shoulder.rotation.x) * s;
  r.armR.shoulder.rotation.z += (sz - r.armR.shoulder.rotation.z) * s;
  r.armR.elbow.rotation.x += (ex - r.armR.elbow.rotation.x) * s;
  r.armL.shoulder.rotation.x += (lsx - r.armL.shoulder.rotation.x) * s;
  r.armL.shoulder.rotation.z += (lsz - r.armL.shoulder.rotation.z) * s;
  r.armL.elbow.rotation.x += (lex - r.armL.elbow.rotation.x) * s;
  r.torso.rotation.x += (tx - r.torso.rotation.x) * s;
  r.headG.rotation.x += (hx - r.headG.rotation.x) * s;
  r.hips.position.y = 0.9 - 0.06 * knee;
  r.legL.hip.rotation.x = -0.25 + knee * 0.4; r.legL.knee.rotation.x = -0.1 - knee;   // pie izquierdo adelante
  r.legR.hip.rotation.x = 0.2 + knee * 0.3; r.legR.knee.rotation.x = -0.05 - knee * 0.8;
  r.legL.hip.rotation.z = -0.05; r.legR.hip.rotation.z = 0.05;
}
