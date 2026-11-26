'use strict';
// El tejo: lanzamiento y física (vuelo, rebotes, deslizar sobre la mesa y caer en los agujeros)
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

const TEJO_R = 0.03, TEJO_H = 0.008, GRAV = 9.8;
const RELEASE = new V3(0.16, 1.12, RAYA_Z - 0.07);   // mano derecha del jugador, sobre la raya
const ELEV = 34 * DEG;                               // ángulo de salida (tiro en globo, como se juega)
const V_MIN = 4.3, V_MAX = 6.5;                      // velocidad con fuerza 0 y 1 (la mesa queda cerca del 50%)
const YAW0 = Math.atan2(MESA.x - RELEASE.x, RELEASE.z - MESA.z);   // apuntando derecho al centro de la mesa
const AIM_MAX = 6 * DEG;
const ERR_POWER = 0.010, ERR_YAW = 0.3 * DEG;        // pulso: pequeño error al azar en cada tiro
const ERR_ELEV = 0.8 * DEG, ERR_HAND = 0.012;        // pulso: ángulo de salida y punto donde suelta la mano (m)
// Aire: corrientes muy suaves que cambian de a poco (como el viento de los volantines, pero imperceptible).
// Empujan al tejo en vuelo unos pocos centímetros: no se ven, solo hacen que ningún tiro sea igual a otro.
const AIRE_MAX = 0.12;                               // aceleración máxima (m/s²): ~2-3 cm en un tiro
const AIRE = Array.from({ length: 4 }, () => ({ f: 0.05 + Math.random() * 0.2, ph: Math.random() * Math.PI * 2 }));
function aireAt(t, out) {
  const [a, b, c, d] = AIRE;
  out.x = AIRE_MAX * 0.6 * (Math.sin(t * a.f * 6.283 + a.ph) * 0.6 + Math.sin(t * b.f * 6.283 + b.ph) * 0.4);
  out.z = AIRE_MAX * 0.4 * (Math.sin(t * c.f * 6.283 + c.ph) * 0.6 + Math.sin(t * d.f * 6.283 + d.ph) * 0.4);
  return out;
}
const aire = { x: 0, z: 0 };
const SURF_MU = 0.5, FLOOR_MU = 0.8;                 // roce al deslizar en la mesa y en el suelo
const SAND_MU = 4;                                   // en la arena casi no desliza
const enArena = p => !!ESC.arena && !inLane(p.x, p.z);   // la cancha de la caleta es de tablas; alrededor, arena
// Giro: cada choque le da vueltas al tejo según cómo pegó; si cae de canto (ladeado) a la madera, rebota de lado
const SPIN_HIT = 6;           // rad/s de giro por cada m/s de golpe
const SPIN_MAX = 22;          // tope de giro (rad/s): unas 3,5 vueltas por segundo
const EDGE_TILT = 25 * DEG;   // sobre esta inclinación, cae de canto
const UP = new V3(0, 1, 0), FLAT_Q = new THREE.Quaternion();

const tejoGeo = new THREE.CylinderGeometry(TEJO_R, TEJO_R, TEJO_H, 28);
const tejoMat = new THREE.MeshStandardMaterial({ color: 0xd2d6dd, metalness: 0.45, roughness: 0.38 });
const rivalTejoMat = new THREE.MeshStandardMaterial({ color: 0xc9953f, metalness: 0.6, roughness: 0.35 });   // tejos del rival: bronce
const tejos = [];   // tejos lanzados en esta partida (los que quedan en la mesa o en el suelo se siguen viendo)

// Lanza un tejo: fuerza 0..1 y puntería (ángulo extra respecto al centro de la mesa)
function launchTejo(power, aim, mat = tejoMat) {
  const v = lerp(V_MIN, V_MAX, clamp(power, 0, 1)) * (1 + (Math.random() * 2 - 1) * ERR_POWER);
  const yaw = YAW0 + clamp(aim, -AIM_MAX, AIM_MAX) + (Math.random() * 2 - 1) * ERR_YAW;
  const elev = ELEV + (Math.random() * 2 - 1) * ERR_ELEV;
  const h = v * Math.cos(elev);
  const mesh = new THREE.Mesh(tejoGeo, mat);
  mesh.castShadow = true;
  scene.add(mesh);
  const tj = {
    mesh, vel: new V3(Math.sin(yaw) * h, v * Math.sin(elev), -Math.cos(yaw) * h),
    pos: RELEASE.clone().add(new V3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2).multiplyScalar(ERR_HAND)),
    state: 'flying', result: null, sink: null, still: 0,
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.25, yaw, 0, 'YXZ')),   // sale casi plano, con la punta un poco arriba
    w: new V3(),   // velocidad de giro (rad/s, eje en el mundo)
  };
  tejos.push(tj);
  syncTejo(tj);
  return tj;
}

const holeAt = (p, margin) => HOLES.find(hl => Math.hypot(p.x - hl.x, p.z - hl.z) < hl.r - margin);
const onMesa = p => Math.abs(p.x - MESA.x) < MESA.half && Math.abs(p.z - MESA.z) < MESA.half;

// Entra a un agujero (o a la boca de la rana): se anima cayendo y se avisa el resultado
function enterHole(tj, type, x, y, z) {
  tj.state = 'in';
  tj.result = type;
  if (type !== 'rana') {
    // Queda a la vista dentro del agujero; si ya hay otros en el mismo, se apila encima
    const n = tejos.filter(t => t !== tj && t.sink && Math.hypot(t.sink.to.x - x, t.sink.to.z - z) < 0.03).length;
    y = MESA.top - 0.04 + Math.min(n, 3) * TEJO_H;
    x += (Math.random() - 0.5) * 0.012; z += (Math.random() - 0.5) * 0.012;
  }
  tj.sink = { t: 0, from: tj.pos.clone(), to: new V3(x, y, z) };
  if (type === 'molino') molinoSpin += 4;
  if (type === 'rana') frogGulp();   // la rana se lo traga con un saltito
}
// Un tejo quieto que otro choca vuelve a moverse (y lo que valga se decide de nuevo cuando pare)
function wake(tj) {
  if (tj.state === 'mesa') tj.state = 'sliding';
  else if (tj.state === 'suelo') tj.state = 'floor';
  else return;
  tj.result = null; tj.still = 0; tj.age = 0;
}
function finish(tj, state) { tj.state = state; tj.result = state; tj.vel.set(0, 0, 0); tj.w.set(0, 0, 0); }

// Le da giro al tejo por un golpe: gira alrededor del eje (normal del choque × dirección en que iba),
// como cuando una moneda pega en una punta y sale dando vueltas. "fuerza" en m/s.
const tmpA = new V3(), tmpQ = new THREE.Quaternion();
function kickSpin(tj, n, fuerza) {
  tmpA.crossVectors(n, tj.vel);
  if (tmpA.lengthSq() < 1e-6) tmpA.set(Math.random() - 0.5, 0, Math.random() - 0.5);   // golpe de frente: eje al azar
  tmpA.normalize();
  tj.w.addScaledVector(tmpA, fuerza * SPIN_HIT * (0.7 + Math.random() * 0.6));
  if (tj.w.length() > SPIN_MAX) tj.w.setLength(SPIN_MAX);
}
// Cuánto está ladeado (0 = plano). Un disco es igual por ambas caras: da lo mismo si quedó dado vuelta.
const tiltAxis = new V3();
function tiltOf(tj) {
  tiltAxis.copy(UP).applyQuaternion(tj.q);
  return Math.acos(Math.min(1, Math.abs(tiltAxis.y)));
}

// Choque con una esfera (cabeza o cuerpo de la rana)
const tmpN = new V3();
function collideSphere(tj, s) {
  tmpN.subVectors(tj.pos, s.c);
  const d = tmpN.length(), min = s.r + 0.009;
  if (d >= min || d === 0) return;
  tmpN.divideScalar(d);
  tj.pos.copy(s.c).addScaledVector(tmpN, min);
  const vn = tj.vel.dot(tmpN);
  if (vn < 0) {
    tj.vel.addScaledVector(tmpN, -(1 + (s.e ?? 0.35)) * vn);   // e: cuánto rebota esa parte de la rana
    kickSpin(tj, tmpN, -vn * (s.e ? 1.3 : 1));                   // las patas tienen cantos: dan más giro
  }
  tj.vel.multiplyScalar(s.e ? 0.8 : 0.7);
}
// Choque con una cápsula (brazo de la rana): es una esfera que se corre por el segmento a-b
const capP = new V3(), capAB = new V3();
function collideCapsule(tj, cap) {
  capAB.subVectors(cap.b, cap.a);
  const t = clamp(capP.subVectors(tj.pos, cap.a).dot(capAB) / capAB.lengthSq(), 0, 1);
  capP.copy(cap.a).addScaledVector(capAB, t);
  collideSphere(tj, { c: capP, r: cap.r, e: cap.e });
}
function collideFrog(tj) {
  for (const s of FROG_SPHERES) collideSphere(tj, s);
  for (const c of FROG_CAPSULES) collideCapsule(tj, c);
}

// Choque con las barandas (cajas): se empuja el tejo afuera por el lado de menor penetración y rebota en ese eje
const WALL_E = 0.4;   // cuánto rebota (0 = nada, 1 = todo)
function collideWalls(tj) {
  const p = tj.pos, v = tj.vel, r = TEJO_R * 0.9, hh = TEJO_H / 2;
  for (const w of WALLS) {
    const px0 = p.x - (w.x0 - r), px1 = (w.x1 + r) - p.x;
    const py0 = p.y - (w.y0 - hh), py1 = (w.y1 + hh) - p.y;
    const pz0 = p.z - (w.z0 - r), pz1 = (w.z1 + r) - p.z;
    if (px0 <= 0 || px1 <= 0 || py0 <= 0 || py1 <= 0 || pz0 <= 0 || pz1 <= 0) continue;
    // Eje y lado con menor penetración (por abajo no se choca: abajo está la mesa)
    const opts = [[px0, 'x', -1], [px1, 'x', 1], [py1, 'y', 1], [pz0, 'z', -1], [pz1, 'z', 1]];
    const [pen, ax, s] = opts.reduce((a, b) => (b[0] < a[0] ? b : a));
    p[ax] += s * pen;
    if (v[ax] * s < 0) {
      const golpe = Math.abs(v[ax]);
      v[ax] = -v[ax] * WALL_E;
      tmpN.set(0, 0, 0)[ax] = s;
      // Pegarle al canto de arriba de la baranda (o de lado) lo hace girar más
      kickSpin(tj, tmpN, golpe * (ax === 'y' ? 1.4 : 1));
    }
    for (const o of ['x', 'y', 'z']) if (o !== ax) v[o] *= 0.85;   // roce con la madera
    if (ax === 'y') {
      if (tj.state === 'sliding') tj.state = 'flying';
      // Quedó arriba del borde: se ladea y cae hacia el lado de la baranda en que está (adentro o afuera)
      if (v.y < 0.4) {
        const cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2;
        const ix = Math.abs(MESA.x - cx) > 0.01 ? Math.sign(MESA.x - cx) : 0;   // hacia adentro de la mesa
        const iz = Math.abs(MESA.z - cz) > 0.01 ? Math.sign(MESA.z - cz) : 0;
        const side = (p.x - cx) * ix + (p.z - cz) * iz >= 0 ? 1 : -1;
        v.x += ix * side * 0.4; v.z += iz * side * 0.4; v.y = Math.max(v.y, 0.15);
      }
    }
  }
}

function stepTejo(tj, dt) {
  if (tj.state === 'in') {   // animación de caída dentro del agujero
    tj.sink.t += dt / 0.25;
    tj.pos.lerpVectors(tj.sink.from, tj.sink.to, Math.min(1, tj.sink.t));
    tj.q.slerp(tj.result === 'rana' ? SINK_Q_RANA : SINK_Q, Math.min(1, dt * 12));   // se va de punta hacia adentro
    if (tj.sink.t >= 1) {
      if (tj.result === 'rana') tj.mesh.visible = false;   // se lo tragó la rana
      tj.state = 'done'; onTejoDone(tj);
    }
    return;
  }
  // Giro: se aplica la velocidad de giro; en el aire se mantiene, apoyado se asienta hasta quedar plano
  const wl = tj.w.length();
  if (wl > 1e-4) tj.q.premultiply(tmpQ.setFromAxisAngle(tmpA.copy(tj.w).divideScalar(wl), wl * dt));
  if (tj.state === 'flying') tj.w.multiplyScalar(Math.exp(-0.5 * dt));
  else {
    tj.w.multiplyScalar(Math.exp(-14 * dt));
    tj.q.slerp(FLAT_Q, 1 - Math.exp(-12 * dt));
  }
  if (tj.state === 'flying') stepFlying(tj, dt);
  else if (tj.state === 'sliding') stepSliding(tj, dt, MESA.top + TEJO_H / 2, SURF_MU);
  else if (tj.state === 'floor') stepSliding(tj, dt, TEJO_H / 2, enArena(tj.pos) ? SAND_MU : FLOOR_MU);
}

function stepFlying(tj, dt) {
  const p = tj.pos, v = tj.vel;
  const prevY = p.y, prevZ = p.z;
  // Apoyado sobre la rana (por ejemplo entre un pie y el cuerpo) casi sin moverse: se da por detenido ahí
  if (v.length() < 0.12 && p.y < MESA.top + 0.25 && p.y > MESA.top - 0.01) {
    tj.slow = (tj.slow || 0) + dt;
    if (tj.slow > 0.5) { finish(tj, onMesa(p) ? 'mesa' : 'suelo'); onTejoDone(tj); return; }
  } else tj.slow = 0;
  v.y -= GRAV * dt;
  aireAt(time, aire);   // corriente de aire suave (imperceptible)
  v.x += aire.x * dt; v.z += aire.z * dt;
  p.addScaledVector(v, dt);

  // Boca de la rana: cruza el plano de la boca, de frente, dentro de la abertura
  if (prevZ > MOUTH.z && p.z <= MOUTH.z && v.z < 0) {
    const ex = (p.x - MOUTH.x) / MOUTH.hw, ey = (p.y - MOUTH.y) / MOUTH.hh;
    if (ex * ex + ey * ey < 1) return enterHole(tj, 'rana', MOUTH.x, MOUTH.y - 0.04, MOUTH.z - 0.07);
  }
  collideFrog(tj);   // cabeza, cuerpo y patas
  collideWalls(tj);   // barandas de los costados y de atrás

  const lx = p.x - MESA.x, lz = p.z - MESA.z;
  const surf = MESA.top + TEJO_H / 2;

  // Aspas del molino: al bajar por la altura de las aspas sobre su agujero, puede pegarle a una
  const mo = HOLES[0];
  const dMo = Math.hypot(p.x - mo.x, p.z - mo.z);
  if (prevY >= surf + MOLINO_H && p.y < surf + MOLINO_H && dMo < mo.r + 0.004 && dMo > 0.004) {
    const phi = Math.atan2(-(p.z - mo.z), p.x - mo.x);
    let diff = ((phi - molinoAngle) % (Math.PI / 2) + Math.PI / 2) % (Math.PI / 2);
    if (diff > Math.PI / 4) diff -= Math.PI / 2;
    if (dMo * Math.abs(Math.sin(diff)) < 0.011) {   // le pegó a un aspa: sale rebotando hacia afuera
      const ox = (p.x - mo.x) / dMo, oz = (p.z - mo.z) / dMo;
      const golpe = Math.abs(v.y);
      v.set(v.x * 0.3 + ox * 0.6, Math.abs(v.y) * 0.3 + 0.25, v.z * 0.3 + oz * 0.6);
      kickSpin(tj, tmpN.set(ox, 0.3, oz).normalize(), golpe * 1.3 + 0.5);   // el canto del aspa lo hace dar vueltas
      p.y = surf + MOLINO_H;
      molinoSpin += 6;
      return;
    }
  }
  // Tablero de los puentes: tapa la parte de atrás del agujero; el tejo rebota y cae hacia adelante
  for (const hl of HOLES) {
    if (hl.type !== 'puente') continue;
    const rz = p.z - hl.z;
    if (Math.abs(p.x - hl.x) < PUENTE.hw && rz > PUENTE.zBack && rz < PUENTE.zFront
      && prevY >= PUENTE.y + TEJO_H / 2 && p.y < PUENTE.y + TEJO_H / 2) {
      p.y = PUENTE.y + TEJO_H / 2;
      const golpe = Math.abs(v.y);
      v.set(v.x * 0.5, Math.max(0.3, Math.abs(v.y) * 0.3), Math.max(0.35, v.z * 0.5));
      kickSpin(tj, UP, golpe * 0.8);
      return;
    }
  }
  // Cubierta de la mesa: cae en un agujero, o rebota y queda deslizando
  if (onMesa(p) && p.y <= surf && prevY > surf - 0.02 && v.y < 0) {
    const hl = holeAt(p, 0.012);
    if (hl) return enterHole(tj, hl.type, hl.x, MESA.top - 0.08, hl.z);
    p.y = surf;
    const tilt = tiltOf(tj);
    if (tilt > EDGE_TILT && v.y < -0.5) {
      // Cae de canto: pega con la punta más baja, rebota de lado hacia esa punta y queda dando vueltas
      const lado = Math.sign(tiltAxis.y) || 1;
      tmpN.set(tiltAxis.x * lado, 0, tiltAxis.z * lado);   // hacia dónde está la punta baja
      if (tmpN.lengthSq() > 1e-6) tmpN.normalize();
      const s = Math.sin(tilt), golpe = -v.y;
      v.x = v.x * 0.35 + tmpN.x * golpe * 0.28 * s + (Math.random() - 0.5) * 0.15;
      v.z = v.z * 0.35 + tmpN.z * golpe * 0.28 * s + (Math.random() - 0.5) * 0.15;
      v.y = golpe * (0.18 + 0.2 * s);
      tj.q.slerp(FLAT_Q, 0.45);   // al pegar se endereza un poco (así no rebota de canto para siempre)
      kickSpin(tj, UP, golpe * 0.7);
      return;
    }
    v.x *= 0.3; v.z *= 0.3;   // el tejo de fierro pega seco en la madera
    v.y = -v.y * 0.22;
    if (v.y < 0.35) { v.y = 0; tj.state = 'sliding'; }
    return;
  }
  // Costados del cajón
  const ext = MESA.half + TEJO_R * 0.6;
  if (p.y < MESA.top && Math.abs(lx) < ext && Math.abs(lz) < ext) {
    if (ext - Math.abs(lx) < ext - Math.abs(lz)) {
      p.x = MESA.x + Math.sign(lx) * ext;
      if (v.x * Math.sign(lx) < 0) { kickSpin(tj, tmpN.set(Math.sign(lx), 0, 0), Math.abs(v.x)); v.x *= -0.3; }
    } else {
      p.z = MESA.z + Math.sign(lz) * ext;
      if (v.z * Math.sign(lz) < 0) { kickSpin(tj, tmpN.set(0, 0, Math.sign(lz)), Math.abs(v.z)); v.z *= -0.3; }
    }
  }
  // Suelo
  if (p.y <= TEJO_H / 2) {
    p.y = TEJO_H / 2;
    if (enArena(p)) {   // en la arena (caleta) el tejo se entierra: no rebota ni rueda
      v.set(v.x * 0.15, 0, v.z * 0.15); tj.w.multiplyScalar(0.2); tj.state = "floor";
    } else if (v.y < -0.6) { kickSpin(tj, UP, -v.y * 0.5); v.y *= -0.25; v.x *= 0.5; v.z *= 0.5; }
    else { v.y = 0; tj.state = "floor"; }
  }
}

// Deslizar sobre la mesa o el suelo, con roce, hasta detenerse
function stepSliding(tj, dt, y, mu) {
  const p = tj.pos, v = tj.vel;
  const sp = Math.hypot(v.x, v.z);
  const dec = mu * GRAV * dt;
  if (sp <= dec) { v.x = v.z = 0; } else { v.x *= 1 - dec / sp; v.z *= 1 - dec / sp; }
  p.x += v.x * dt; p.z += v.z * dt; p.y = y;
  if (tj.state === 'sliding') {
    const hl = holeAt(p, 0.016);   // se resbala dentro de un agujero
    if (hl) return enterHole(tj, hl.type, hl.x, MESA.top - 0.08, hl.z);
    collideFrog(tj);
    collideWalls(tj);
    p.y = y;
    if (!onMesa(p)) {   // se cae por el borde: se va de punta, girando sobre el canto de la mesa
      tj.state = 'flying'; v.y = 0;
      const ax = Math.abs(p.x - MESA.x) > Math.abs(p.z - MESA.z);
      tmpN.set(ax ? Math.sign(p.x - MESA.x) : 0, 0, ax ? 0 : Math.sign(p.z - MESA.z));
      tj.w.crossVectors(UP, tmpN).multiplyScalar(-6);
      return;
    }
  }
  if (v.x === 0 && v.z === 0) {
    tj.still += dt;
    if (tj.still > 0.15) { finish(tj, tj.state === 'sliding' ? 'mesa' : 'suelo'); onTejoDone(tj); }
  }
}

// Posición y giro del modelo
const SINK_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0, 0));
const SINK_Q_RANA = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.3, 0, 0));
function syncTejo(tj) {
  tj.mesh.position.copy(tj.pos);
  if (tj.state === 'mesa' || tj.state === 'suelo') tj.q.copy(FLAT_Q);   // quieto: plano
  tj.mesh.quaternion.copy(tj.q);
}

// ---------- Choques entre tejos ----------
// Los tejos son discos iguales: se empujan de lado (choque con rebote TT_E) o uno cae encima del otro.
// Un tejo quieto (en la mesa o en el suelo) que recibe un golpe se despierta y vuelve a deslizar.
const TT_E = 0.55;
const isMoving = s => s === 'flying' || s === 'sliding' || s === 'floor' || s === 'in';
const canHit = tj => tj.state === 'flying' || tj.state === 'sliding' || tj.state === 'floor' || tj.state === 'mesa' || tj.state === 'suelo';
function landOn(top, bot, d) {
  const golpe = Math.abs(top.vel.y - bot.vel.y);
  top.pos.y = bot.pos.y + TEJO_H;
  bot.vel.x += top.vel.x * 0.35; bot.vel.z += top.vel.z * 0.35;   // el de abajo sale empujado
  top.vel.x *= 0.6; top.vel.z *= 0.6;
  top.vel.y = Math.abs(top.vel.y) * 0.25;
  // Si quedó casi apoyado encima, se resbala hacia afuera (no se quedan apilados en la mesa)
  const ox = d > 1e-4 ? (top.pos.x - bot.pos.x) / d : Math.random() - 0.5, oz = d > 1e-4 ? (top.pos.z - bot.pos.z) / d : Math.random() - 0.5;
  if (top.vel.y < 0.3) { top.vel.x += ox * 0.3; top.vel.z += oz * 0.3; top.vel.y = Math.max(top.vel.y, 0.12); }
  if (top.state !== 'flying') top.state = 'flying';
  wake(bot);
  kickSpin(top, UP, golpe * 0.8 + 0.3);
}
function collideTejos() {
  for (let i = 0; i < tejos.length; i++) {
    const a = tejos[i];
    if (!canHit(a)) continue;
    for (let j = i + 1; j < tejos.length; j++) {
      const b = tejos[j];
      if (!canHit(b) || (!isMoving(a.state) && !isMoving(b.state))) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
      if (d >= 2 * TEJO_R) continue;
      const dy = b.pos.y - a.pos.y;
      if (Math.abs(dy) >= TEJO_H * 1.2) {   // uno viene de arriba
        const [top, bot] = dy > 0 ? [b, a] : [a, b];
        if (Math.abs(dy) < TEJO_H * 2.5 && top.vel.y < bot.vel.y && d < 2 * TEJO_R * 0.9) landOn(top, bot, d);
        continue;
      }
      // Choque de lado: se separan y se reparten el golpe (misma masa)
      const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, over = (2 * TEJO_R - d) / 2;
      a.pos.x -= nx * over; a.pos.z -= nz * over; b.pos.x += nx * over; b.pos.z += nz * over;
      const vrel = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz;
      if (vrel <= 0) continue;
      const imp = (1 + TT_E) / 2 * vrel;
      a.vel.x -= imp * nx; a.vel.z -= imp * nz; b.vel.x += imp * nx; b.vel.z += imp * nz;
      wake(a); wake(b);
      tmpN.set(nx, 0, nz);
      kickSpin(b, tmpN, vrel * 0.4); kickSpin(a, tmpN.negate(), vrel * 0.4);
    }
  }
}

function stepTejos(dt, steps) {
  if (netWatching()) { for (const tj of tejos) syncTejo(tj); return; }   // tejos de mi amigo: los mueve la red (js/red.js)
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    for (const tj of tejos) if (isMoving(tj.state)) stepTejo(tj, h);
    collideTejos();
  }
  for (const tj of tejos) {
    // Si se va muy lejos (no debería), cuenta como al suelo
    if ((tj.state === 'flying' || tj.state === 'floor') && (tj.pos.z < -12 || Math.abs(tj.pos.x) > 6)) {
      finish(tj, 'suelo'); tj.mesh.visible = false; onTejoDone(tj);
    }
    // Tope de seguridad: ningún tejo se mueve más de 8 s seguidos (así nunca se traba la partida)
    if (isMoving(tj.state) && tj.state !== 'in') {
      tj.age = (tj.age || 0) + dt;
      if (tj.age > 8) { finish(tj, onMesa(tj.pos) && tj.pos.y > MESA.top - 0.01 ? 'mesa' : 'suelo'); onTejoDone(tj); }
    }
    syncTejo(tj);
  }
}
function clearTejos() {
  for (const tj of tejos) { scene.remove(tj.mesh); }
  tejos.length = 0;
}
