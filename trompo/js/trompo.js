'use strict';
// El trompo y las tapitas: modelo, lanzamiento, el tirón y la física del trompo bailando
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// El trompo se lanza en globo desde la mano. Justo cuando toca el suelo hay que dar el TIRÓN (apretar de nuevo):
// mientras más a tiempo, más rápido gira (w) y más derecho cae (theta = inclinación del eje).
// Bailando: el giro se gasta de a poco con el roce. Con mucho giro se endereza solo ("se duerme");
// con poco, se ladea cada vez más hasta que se cae. El eje da vueltas (precesión, más rápida mientras menos gira)
// y la púa se va corriendo por el suelo según para dónde está ladeado: así el trompo "camina" por la troya.

// ---------- Medidas (un poco más grande que uno real, para que se vea bien) ----------
const TROMPO_H = 0.125;      // de la púa a la cabeza
const TROMPO_R = 0.046;      // radio en la parte más ancha
const CONTACTO_R = 0.03;     // radio con que choca a las tapitas (la parte baja del cuerpo)
const TAPA_R = 0.024, TAPA_H = 0.01;
const N_TAPITAS = 8;
const HAND = new V3(0.22, 1.55, RAYA_Z - 0.05);   // de dónde sale el trompo (mano derecha, arriba)

// Lanzamiento
const DIST_MIN = 1.26, DIST_MAX = 3.66;  // distancia (horizontal) con fuerza 0 y 1: la troya queda entre el 25% y el 75% de la barra (la cercana no exige soltar al tiro)
const AIM_MAX = 18 * DEG;
const ERR_DIST = 0.03, ERR_AIM = 0.7 * DEG;   // pulso: nunca cae exactamente donde se apuntó
// Tirón: ventana de tiempo alrededor del momento en que toca el suelo (s)
const TIRON_PERFECTO = 0.06, TIRON_BUENO = 0.15;
const TIRON_VENTANA = 0.4;   // apretar hasta 0,4 s después de caer igual cuenta como intento de tirón (así no sale un tiro sin querer)
// Física del baile
const W_CRIT = 26;            // giro (rad/s) bajo el cual ya no se sostiene derecho
const W_ROCE = [1.4, 0.1];    // roce: dw/dt = -(a + b·w)
const PRECESION = 55;         // velocidad de precesión = PRECESION / w (rad/s)
const CAMINA = 0.5;           // qué tanto corre la púa por el suelo según lo ladeado (m/s por radián)
const THETA_CAE = 0.85;       // con esta inclinación (rad) ya no se para: se cae
const THETA_TENDIDO = 0.98;   // tirado de lado, apoyado en la púa y el costado (calculado con el perfil: no se entierra)

// ---------- Modelo ----------
// Cuerpo torneado (LatheGeometry) con franjas pintadas, púa de metal y cabeza. El origen es la punta de la púa.
const franjasTex = canvasTex(64, 512, (g, w, h) => {
  g.fillStyle = '#c98a4b'; g.fillRect(0, 0, w, h);   // madera
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(110,60,25,${Math.random() * 0.12})`; g.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2); }
  // v crece desde la púa hacia arriba (el perfil del torno va de abajo a arriba)
  const banda = (v0, v1, c) => { g.fillStyle = c; g.fillRect(0, h * (1 - v1), w, h * (v1 - v0)); };
  banda(0.30, 0.36, '#ffffff'); banda(0.44, 0.53, '#1f5bd1'); banda(0.62, 0.72, '#d52b1e'); banda(0.80, 0.83, '#ffffff');
});
const trompoMat = new THREE.MeshStandardMaterial({ map: franjasTex, roughness: 0.45, metalness: 0.05 });
const puaMat = new THREE.MeshStandardMaterial({ color: 0xa9b1ba, metalness: 0.85, roughness: 0.3 });
const PERFIL = [[0.004, 0.016], [0.012, 0.022], [0.024, 0.036], [0.035, 0.054], [0.043, 0.074], [0.046, 0.088],
  [0.044, 0.1], [0.034, 0.108], [0.016, 0.112], [0.009, 0.113]].map(([r, y]) => new THREE.Vector2(r, y));
const cuerpoGeo = new THREE.LatheGeometry(PERFIL, 28);
const puaGeo = new THREE.ConeGeometry(0.0045, 0.018, 10); puaGeo.rotateX(Math.PI); puaGeo.translate(0, 0.009, 0);
const cabezaGeo = new THREE.CylinderGeometry(0.009, 0.01, 0.014, 12); cabezaGeo.translate(0, 0.119, 0);
const tapaArribaGeo = new THREE.CircleGeometry(0.0092, 12); tapaArribaGeo.rotateX(-Math.PI / 2); tapaArribaGeo.translate(0, 0.1135, 0);
function buildTrompo() {
  const root = new THREE.Group();     // en la púa; se ladea según theta y phi
  const gira = new THREE.Group();     // gira sobre su eje
  root.add(gira);
  for (const [geo, mat] of [[cuerpoGeo, trompoMat], [puaGeo, puaMat], [cabezaGeo, trompoMat], [tapaArribaGeo, trompoMat]]) {
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; gira.add(m);
  }
  // Una marca en el costado: así se nota que gira
  const marca = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.03, 0.004), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6 }));
  marca.position.set(0, 0.07, 0.0445); gira.add(marca);
  return { root, gira };
}

// ---------- Las tapitas (de bebida, de colores) ----------
const TAPA_COLORES = ['#d52b1e', '#1f8f3a', '#1f5bd1', '#f2c84b', '#f28c28', '#f4f4f4', '#7a3ab0', '#222222'];
const tapaGeo = new THREE.CylinderGeometry(TAPA_R, TAPA_R * 1.02, TAPA_H, 21);   // 21 lados: el borde dentado
const tapaMats = TAPA_COLORES.map(c => {
  const top = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = c; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, h / 2, w * 0.32, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.12, 0, 7); g.fill();
  });
  const lado = new THREE.MeshStandardMaterial({ color: c, metalness: 0.6, roughness: 0.35 });
  return [lado, new THREE.MeshStandardMaterial({ map: top, metalness: 0.4, roughness: 0.4 }), lado];
});
const tapitas = [];
function placeTapitas() {
  for (const t of tapitas) scene.remove(t.mesh);
  tapitas.length = 0;
  for (let i = 0; i < N_TAPITAS; i++) {
    let x, z, tries = 0;
    do {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * CIRCLE_R * 0.7;
      x = Math.cos(a) * r; z = Math.sin(a) * r; tries++;
    } while (tries < 200 && tapitas.some(t => Math.hypot(t.pos.x - x, t.pos.z - z) < 0.11));
    const mesh = new THREE.Mesh(tapaGeo, tapaMats[i % tapaMats.length]);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.rotation.y = Math.random() * 7;
    scene.add(mesh);
    const t = { mesh, pos: new V3(x, TAPA_H / 2, z), vel: new V3(), spin: 0 };
    tapitas.push(t); syncTapa(t);
  }
}
function syncTapa(t) { t.mesh.position.copy(t.pos); }
const tapaAfuera = t => Math.hypot(t.pos.x, t.pos.z) > CIRCLE_R + TAPA_R;
const tapasMoviendo = () => tapitas.some(t => t.vel.lengthSq() > 1e-6 || t.pos.y > TAPA_H / 2 + 1e-4);

// ---------- El trompo en juego ----------
// estado: 'nada' | 'vuelo' | 'baila' | 'cae' (cayéndose) | 'tendido' (quieto en el suelo)
const tr = {
  estado: 'nada', mesh: null,
  pos: new V3(), vel: new V3(), from: new V3(), to: new V3(), t: 0, T: 0,
  w: 0, theta: 0, phi: 0, giro: 0, rodar: 0,
  tiron: null,     // momento del tirón (s desde que se lanzó), o null
  q: 0,            // calidad del tirón 0..1
  baile: 0,        // segundos bailando en este tiro
  durmio: false,
};
// Anillo en el suelo que se cierra hasta el momento en que cae: ahí va el tirón
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), ringMat);
ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
const ringTarget = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.045, 28), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false }));
ringTarget.rotation.x = -Math.PI / 2; ringTarget.visible = false; scene.add(ringTarget);
// Cordel: se ve un instante saliendo de la mano al lanzar
const cordelGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
const cordel = new THREE.Line(cordelGeo, new THREE.LineBasicMaterial({ color: 0xf2ead8 }));
cordel.visible = false; scene.add(cordel);

function quitarTrompo() {
  if (tr.mesh) scene.remove(tr.mesh.root);
  tr.mesh = null; tr.estado = 'nada';
  ring.visible = ringTarget.visible = cordel.visible = false;
}

// Lanza el trompo: fuerza 0..1 (distancia) y puntería (ángulo respecto al centro de la troya)
const YAW0 = Math.atan2(0 - HAND.x, HAND.z - 0);   // derecho al centro
function launchTrompo(power, aim) {
  quitarTrompo();   // el anterior se recoge
  const d = lerp(DIST_MIN, DIST_MAX, clamp(power, 0, 1)) * (1 + (Math.random() * 2 - 1) * ERR_DIST);
  const yaw = YAW0 + clamp(aim, -AIM_MAX, AIM_MAX) + (Math.random() * 2 - 1) * ERR_AIM;
  tr.mesh = buildTrompo();
  scene.add(tr.mesh.root);
  tr.from.copy(HAND);
  tr.to.set(HAND.x + Math.sin(yaw) * d, 0, HAND.z - Math.cos(yaw) * d);
  tr.T = 0.42 + d * 0.09;   // tiempo de vuelo
  tr.t = 0; tr.tiron = null; tr.q = 0; tr.baile = 0; tr.durmio = false;
  tr.yaw = yaw;
  // velocidad inicial para caer justo en el punto (tiro parabólico)
  tr.vel.set((tr.to.x - tr.from.x) / tr.T, (tr.to.y - tr.from.y + 0.5 * 9.8 * tr.T * tr.T) / tr.T, (tr.to.z - tr.from.z) / tr.T);
  tr.pos.copy(tr.from);
  tr.giro = 0; tr.w = 60;
  tr.estado = 'vuelo';
  ring.position.set(tr.to.x, 0.006, tr.to.z); ringTarget.position.copy(ring.position);
  ring.visible = ringTarget.visible = true;
  syncTrompo(0);
}

// El jugador aprieta durante el vuelo: el tirón. Solo vale el primero.
function darTiron() {
  if (tr.tiron !== null) return;
  if (tr.estado === 'vuelo') tr.tiron = tr.t;
  else if (tr.estado === 'baila' && tr.baile < TIRON_BUENO) { tr.tiron = tr.T + tr.baile; aplicarTiron(); }   // un poquito tarde
  else if (tr.estado === 'baila' && tr.baile < TIRON_VENTANA) { tr.tiron = tr.T + tr.baile; showToast('Tirón tarde', 'malo'); }   // ya no sirve
}
// Calidad del tirón según qué tan cerca del momento en que tocó el suelo
function calidadTiron() {
  if (tr.tiron === null) return { q: 0.12, txt: 'Sin tirón', cls: 'malo' };
  const e = Math.abs(tr.tiron - tr.T);
  if (e <= TIRON_PERFECTO) return { q: 1, txt: '¡Tirón perfecto!', cls: 'perfecto' };
  if (e <= TIRON_BUENO) return { q: 0.75 - (e - TIRON_PERFECTO) / (TIRON_BUENO - TIRON_PERFECTO) * 0.2, txt: 'Buen tirón', cls: 'bueno' };
  return { q: tr.tiron < tr.T ? 0.3 : 0.25, txt: tr.tiron < tr.T ? 'Tirón muy pronto' : 'Tirón tarde', cls: 'malo' };
}
function aplicarTiron() {
  const c = calidadTiron();
  tr.q = c.q;
  tr.w = 30 + 90 * c.q + (Math.random() - 0.5) * 8;
  tr.theta = (1 - c.q) * 0.5 + Math.random() * 0.12;
  showToast(c.txt, c.cls);
}

function aterriza() {
  tr.estado = 'baila';
  tr.pos.y = 0;
  tr.vel.y = 0;
  tr.vel.x *= 0.3; tr.vel.z *= 0.3;   // sigue corriendo hacia adelante (~40 cm): se puede apuntar a pasar entre las tapitas
  tr.phi = phiVuelo();   // sigue ladeado hacia atrás, como venía
  ring.visible = ringTarget.visible = false;
  aplicarTiron();
  // Sin tirón (o muy malo) a veces cae de lado y no baila
  if (tr.q < 0.4 && Math.random() < 0.22) { tr.theta = THETA_CAE; tr.w = 8; showToast('Se cayó al caer', 'malo'); }
  // Quiñe: cayó encima de una tapita (la púa le pega de lleno y la manda lejos)
  for (const t of tapitas) {
    const dx = t.pos.x - tr.pos.x, dz = t.pos.z - tr.pos.z, d = Math.hypot(dx, dz);
    if (d < TAPA_R + 0.02) {
      const nx = d > 1e-4 ? dx / d : Math.sin(tr.yaw), nz = d > 1e-4 ? dz / d : -Math.cos(tr.yaw);
      t.vel.set(nx * 1.0 + Math.sin(tr.yaw) * 1.2, 1.1, nz * 1.0 - Math.cos(tr.yaw) * 1.2);
      t.spin = 25;
      tr.w *= 0.85; tr.theta += 0.08;
      setTimeout(() => showToast('¡Quiñe!', 'quine'), 700);
    }
  }
}

// ---------- Paso de la física ----------
function updateTrompo(dt) {
  const pasos = 4, h = dt / pasos;
  for (let i = 0; i < pasos; i++) {
    if (tr.estado === 'vuelo') pasoVuelo(h);
    else if (tr.estado === 'baila') pasoBaile(h);
    else if (tr.estado === 'cae') pasoCae(h);
    else if (tr.estado === 'tendido') pasoTendido(h);
    updateTapitas(h);
  }
  if (tr.mesh) syncTrompo(dt);
  // Anillo del tirón: se cierra hasta el momento en que cae
  if (tr.estado === 'vuelo') {
    const k = clamp(1 - tr.t / tr.T, 0, 1);
    ring.scale.setScalar(0.045 + k * 0.3);
    ringMat.opacity = 0.45 + 0.5 * (1 - k);
    ringMat.color.set(tr.tiron !== null ? 0x9fe07a : 0xffffff);
  }
  // Cordel: un instante al lanzar
  cordel.visible = tr.estado === 'vuelo' && tr.t < 0.14;
  if (cordel.visible) {
    const a = cordelGeo.attributes.position.array, mano = handWorld();
    a[0] = mano.x; a[1] = mano.y; a[2] = mano.z; a[3] = tr.pos.x; a[4] = tr.pos.y + 0.06; a[5] = tr.pos.z;
    cordelGeo.attributes.position.needsUpdate = true;
  }
}
function pasoVuelo(h) {
  tr.t += h;
  tr.vel.y -= 9.8 * h;
  tr.pos.addScaledVector(tr.vel, h);
  tr.giro += tr.w * h;
  if (tr.t >= tr.T) { tr.pos.copy(tr.to); aterriza(); }
}
function pasoBaile(h) {
  tr.baile += h;
  round.segundos += h;
  tr.w = Math.max(0, tr.w - (W_ROCE[0] + W_ROCE[1] * tr.w) * h);
  // Con mucho giro se endereza solo; con poco se ladea cada vez más (y más rápido mientras más ladeado)
  let dth = 0.35 * (W_CRIT / Math.max(tr.w, 1) - 0.8);
  if (tr.w < W_CRIT) dth += 1.3 * Math.sin(tr.theta) * (1 - tr.w / W_CRIT);
  tr.theta = clamp(tr.theta + dth * h, 0.012, 1.6);
  if (!tr.durmio && tr.theta < 0.03 && tr.w > 70) { tr.durmio = true; showToast('¡Se durmió!', 'perfecto'); }
  tr.phi += PRECESION / Math.max(tr.w, 4) * h;
  // La púa corre hacia el lado (perpendicular a la inclinación): el trompo camina en círculos
  const camina = CAMINA * Math.sin(tr.theta) * Math.min(1, tr.w / 30);
  const dx = -Math.sin(tr.phi) * camina, dz = Math.cos(tr.phi) * camina;
  tr.vel.multiplyScalar(Math.exp(-2.8 * h));
  tr.pos.x += (tr.vel.x + dx) * h; tr.pos.z += (tr.vel.z + dz) * h;
  tr.giro += tr.w * h;
  chocaTapitas(dx, dz);
  if (tr.theta >= THETA_CAE || tr.w < 2) { tr.estado = 'cae'; tr.rodar = tr.w * 0.06 + 1; }
}
function pasoCae(h) {   // termina de caerse de lado
  tr.theta += (2.5 + tr.theta * 3) * h;
  tr.giro += tr.w * h; tr.w *= Math.exp(-4 * h);
  tr.phi += tr.rodar * h;
  tr.vel.multiplyScalar(Math.exp(-5 * h));
  tr.pos.addScaledVector(tr.vel, h);
  if (tr.theta >= THETA_TENDIDO) { tr.theta = THETA_TENDIDO; tr.estado = 'tendido'; }
}
function pasoTendido(h) {   // tirado, rueda en círculo alrededor de la púa hasta parar
  tr.rodar *= Math.exp(-1.6 * h);
  tr.phi += tr.rodar * h;
  tr.giro += tr.rodar * 2.5 * h;   // al rodar también gira sobre su eje
}
const tmpQ = new THREE.Quaternion(), ejeH = new V3();
function syncTrompo(dt) {
  const m = tr.mesh;
  m.root.position.copy(tr.pos);
  let th = tr.theta;
  if (tr.estado === 'baila') th += Math.sin(time * Math.max(tr.w, 5) * 0.35) * 0.012 * (1 + 2 * Math.max(0, 1 - tr.w / W_CRIT));   // nutación: un temblor chico
  if (tr.estado === 'vuelo') {
    // En el aire va de punta hacia adelante (la cabeza hacia atrás) y se endereza al bajar
    const k = clamp(tr.t / tr.T, 0, 1);
    th = lerp(1.9, 0.25, k * k);
    const phiV = phiVuelo();
    ejeH.set(Math.sin(phiV), 0, -Math.cos(phiV));
    m.root.quaternion.setFromAxisAngle(ejeH, th);
  } else {
    // Eje ladeado theta hacia la dirección phi: se gira alrededor del eje horizontal (sin phi, 0, -cos phi)
    ejeH.set(Math.sin(tr.phi), 0, -Math.cos(tr.phi));
    m.root.quaternion.setFromAxisAngle(ejeH, th);
  }
  m.gira.rotation.y = tr.giro;
}
// Dirección (phi) hacia donde queda ladeada la cabeza en el aire: hacia atrás del vuelo
const phiVuelo = () => Math.atan2(Math.cos(tr.yaw), -Math.sin(tr.yaw));

// ---------- Choques ----------
// La parte baja del cuerpo empuja a las tapitas; al girar, además las "escupe" de lado
function chocaTapitas(dx, dz) {
  const ax = Math.sin(tr.theta) * Math.cos(tr.phi), az = Math.sin(tr.theta) * Math.sin(tr.phi);   // hacia dónde está ladeado
  const cx = tr.pos.x + ax * 0.03, cz = tr.pos.z + az * 0.03;
  for (const t of tapitas) {
    if (t.pos.y > TAPA_H) continue;   // va saltando por encima
    const ox = t.pos.x - cx, oz = t.pos.z - cz, d = Math.hypot(ox, oz), min = CONTACTO_R + TAPA_R;
    if (d >= min) continue;
    const nx = d > 1e-5 ? ox / d : 1, nz = d > 1e-5 ? oz / d : 0;
    t.pos.x = cx + nx * min; t.pos.z = cz + nz * min;
    const vx = tr.vel.x + dx, vz = tr.vel.z + dz;
    const vn = (vx - t.vel.x) * nx + (vz - t.vel.z) * nz;
    const empuje = Math.max(vn, 0) * 1.5 + 0.12;
    const escupe = tr.w * 0.014;    // el giro la escupe de lado (tangente): con buen giro sale lejos
    t.vel.x += nx * empuje - nz * escupe; t.vel.z += nz * empuje + nx * escupe;
    t.spin += tr.w * 0.2;
    tr.w *= 0.93;
    tr.theta = Math.min(1.6, tr.theta + 0.035);
    tr.vel.x -= nx * Math.max(vn, 0) * 0.4; tr.vel.z -= nz * Math.max(vn, 0) * 0.4;
  }
}
function updateTapitas(h) {
  for (const t of tapitas) {
    if (t.pos.y > TAPA_H / 2 || t.vel.y !== 0) {   // en el aire (después de un quiñe)
      t.vel.y -= 9.8 * h;
      t.pos.addScaledVector(t.vel, h);
      if (t.pos.y <= TAPA_H / 2) { t.pos.y = TAPA_H / 2; t.vel.y = Math.abs(t.vel.y) > 0.6 ? -t.vel.y * 0.3 : 0; t.vel.x *= 0.7; t.vel.z *= 0.7; }
    } else {
      const v = Math.hypot(t.vel.x, t.vel.z);
      if (v > 0) {
        const nv = Math.max(0, v - 1.5 * h);   // roce con la tierra
        t.vel.x *= nv / v; t.vel.z *= nv / v;
        t.pos.x += t.vel.x * h; t.pos.z += t.vel.z * h;
      }
    }
    t.spin *= Math.exp(-3 * h);
    t.mesh.rotation.y += t.spin * h;
    // Que no se vayan del patio
    t.pos.x = clamp(t.pos.x, -5.5, 5.5); t.pos.z = clamp(t.pos.z, PARED_Z + 0.3, 3.2);
    if (t.pos.z <= PARED_Z + 0.3 && t.vel.z < 0) t.vel.z *= -0.4;
  }
  // Tapita contra tapita
  for (let i = 0; i < tapitas.length; i++) for (let j = i + 1; j < tapitas.length; j++) {
    const a = tapitas[i], b = tapitas[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    if (d >= 2 * TAPA_R || d < 1e-6) continue;
    const nx = dx / d, nz = dz / d, over = (2 * TAPA_R - d) / 2;
    a.pos.x -= nx * over; a.pos.z -= nz * over; b.pos.x += nx * over; b.pos.z += nz * over;
    const vrel = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz;
    if (vrel <= 0) continue;
    const imp = 0.9 * vrel;   // casi elástico
    a.vel.x -= imp * nx; a.vel.z -= imp * nz; b.vel.x += imp * nx; b.vel.z += imp * nz;
  }
  for (const t of tapitas) syncTapa(t);
}
const trompoActivo = () => tr.estado === 'vuelo' || tr.estado === 'baila' || tr.estado === 'cae';
