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
// Franjas pintadas sobre la madera. El tuyo: blanco, azul y rojo; el del rival: verde y amarillo (para distinguirlos)
function franjasTex(colores) {
  return canvasTex(64, 512, (g, w, h) => {
    g.fillStyle = '#c98a4b'; g.fillRect(0, 0, w, h);   // madera
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(110,60,25,${Math.random() * 0.12})`; g.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2); }
    // v crece desde la púa hacia arriba (el perfil del torno va de abajo a arriba)
    const banda = (v0, v1, c) => { g.fillStyle = c; g.fillRect(0, h * (1 - v1), w, h * (v1 - v0)); };
    banda(0.30, 0.36, colores[0]); banda(0.44, 0.53, colores[1]); banda(0.62, 0.72, colores[2]); banda(0.80, 0.83, colores[0]);
  });
}
const trompoMat = new THREE.MeshStandardMaterial({ map: franjasTex(['#ffffff', '#1f5bd1', '#d52b1e']), roughness: 0.45, metalness: 0.05 });
const trompoMatRival = new THREE.MeshStandardMaterial({ map: franjasTex(['#f2c84b', '#1f8f3a', '#f2c84b']), roughness: 0.45, metalness: 0.05 });
const trompoMatRival2 = new THREE.MeshStandardMaterial({ map: franjasTex(['#ffffff', '#8a4ad8', '#f28c28']), roughness: 0.45, metalness: 0.05 });   // el segundo amigo (de a 3)
const matDe = dueno => (dueno === 'rival' ? trompoMatRival : dueno === 'rival2' ? trompoMatRival2 : trompoMat);
const puaMat = new THREE.MeshStandardMaterial({ color: 0xa9b1ba, metalness: 0.85, roughness: 0.3 });
const PERFIL = [[0.004, 0.016], [0.012, 0.022], [0.024, 0.036], [0.035, 0.054], [0.043, 0.074], [0.046, 0.088],
  [0.044, 0.1], [0.034, 0.108], [0.016, 0.112], [0.009, 0.113]].map(([r, y]) => new THREE.Vector2(r, y));
const cuerpoGeo = new THREE.LatheGeometry(PERFIL, 28);
const puaGeo = new THREE.ConeGeometry(0.0045, 0.018, 10); puaGeo.rotateX(Math.PI); puaGeo.translate(0, 0.009, 0);
const cabezaGeo = new THREE.CylinderGeometry(0.009, 0.01, 0.014, 12); cabezaGeo.translate(0, 0.119, 0);
const tapaArribaGeo = new THREE.CircleGeometry(0.0092, 12); tapaArribaGeo.rotateX(-Math.PI / 2); tapaArribaGeo.translate(0, 0.1135, 0);
function buildTrompo(mat = trompoMat) {
  const root = new THREE.Group();     // en la púa; se ladea según theta y phi
  const gira = new THREE.Group();     // gira sobre su eje
  root.add(gira);
  for (const [geo, m2] of [[cuerpoGeo, mat], [puaGeo, puaMat], [cabezaGeo, mat], [tapaArribaGeo, mat]]) {
    const m = new THREE.Mesh(geo, m2); m.castShadow = true; gira.add(m);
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
    const t = { mesh, pos: new V3(x, TAPA_H / 2, z), vel: new V3(), spin: 0, ultimo: null, fuera: false };   // ultimo: el trompo que la tocó
    tapitas.push(t); syncTapa(t);
  }
}
function syncTapa(t) { t.mesh.position.copy(t.pos); }
const tapaAfuera = t => Math.hypot(t.pos.x, t.pos.z) > CIRCLE_R + TAPA_R;
const tapasMoviendo = () => tapitas.some(t => t.vel.lengthSq() > 1e-6 || t.pos.y > TAPA_H / 2 + 1e-4);

// ---------- Los trompos en juego ----------
// Puede haber varios a la vez (el tuyo y el del rival). Cada uno es un objeto con su estado:
// estado: 'nada' | 'vuelo' | 'baila' | 'cae' (cayéndose) | 'tendido' (quieto en el suelo)
// s: sentido de giro (+1 o -1). Un zurdo lanza con la otra mano y su trompo gira al revés.
function nuevoTrompo(dueno, s = 1) {
  return {
    dueno, s, estado: 'nada', mesh: null,
    pos: new V3(), vel: new V3(), from: new V3(), to: new V3(), t: 0, T: 0, yaw: 0,
    w: 0, theta: 0, phi: 0, giro: 0, rodar: 0,
    tiron: null,     // momento del tirón (s desde que se lanzó), o null
    qFijo: null,     // calidad del tirón ya decidida (el rival de la compu)
    q: 0,            // calidad del tirón 0..1
    baile: 0,        // segundos bailando en este tiro
    durmio: false,
    golpe: null,     // último golpe que recibió de otro trompo: { por, t }
    choqueT: -9,     // último choque con otro trompo (para no contarlo varias veces)
    afuera: false,   // ya se contó que lo sacaron de la troya
    dentro: false,   // estuvo dentro de la troya después de caer (si cayó afuera, no se lo puede "sacar")
    // Cómo baila (el del rival de la compu: cae más ladeado, le cuesta enderezarse y pierde giro más rápido)
    ladeo: 0,        // inclinación extra al caer (rad, al azar hasta este valor)
    endereza: 1,     // qué tan rápido se endereza con mucho giro (1 = normal)
    roce: 1,         // multiplica el roce que le gasta el giro
    // En línea, el trompo del invitado lo simula el anfitrión, pero el tirón lo mide el invitado en su pantalla:
    // al caer, baila con un giro provisorio hasta que llega el tirón (o se acaba la espera). Ver js/red.js.
    esperaRed: false, tironListo: false, esperaHasta: null,
  };
}
const tr = nuevoTrompo('jugador', 1);   // el tuyo
const trompos = [tr];                   // los que están en juego (js/rival.js agrega el del rival)
// Avisos de lo que pasa entre trompos y tapitas (js/rival.js los usa para el puntaje del partido)
let alEvento = (tipo, de, victima) => {};
const enJuego = T => T.estado === 'baila' || T.estado === 'cae' || T.estado === 'tendido';
const trompoActivo = (T = tr) => T.estado === 'vuelo' || T.estado === 'baila' || T.estado === 'cae';
const algunTrompoActivo = () => trompos.some(T => trompoActivo(T));

// Anillo en el suelo que se cierra hasta el momento en que cae tu trompo: ahí va el tirón
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), ringMat);
ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
const ringTarget = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.045, 28), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false }));
ringTarget.rotation.x = -Math.PI / 2; ringTarget.visible = false; scene.add(ringTarget);
// Cordel: se ve un instante saliendo de la mano al lanzar
const cordelGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
const cordel = new THREE.Line(cordelGeo, new THREE.LineBasicMaterial({ color: 0xf2ead8 }));
cordel.visible = false; scene.add(cordel);

// Recoge un trompo (desaparece de la cancha)
function retirar(T) {
  if (T.mesh) scene.remove(T.mesh.root);
  T.mesh = null; T.estado = 'nada';
  if (T === tr) ring.visible = ringTarget.visible = cordel.visible = false;
}
const quitarTrompo = () => retirar(tr);

// Lanza un trompo desde un punto hacia el ángulo yaw, a la distancia d (horizontal)
function lanzarDesde(T, from, yaw, d) {
  retirar(T);   // el anterior se recoge
  T.mesh = buildTrompo(matDe(T.dueno));
  scene.add(T.mesh.root);
  T.from.copy(from);
  T.to.set(from.x + Math.sin(yaw) * d, 0, from.z - Math.cos(yaw) * d);
  T.T = 0.42 + d * 0.09;   // tiempo de vuelo
  T.t = 0; T.tiron = null; T.q = 0; T.baile = 0; T.durmio = false; T.golpe = null; T.afuera = false; T.dentro = false; T.qFijo = null; T.tironListo = false; T.esperaHasta = null;
  T.yaw = yaw;
  // velocidad inicial para caer justo en el punto (tiro parabólico)
  T.vel.set((T.to.x - from.x) / T.T, (T.to.y - from.y + 0.5 * 9.8 * T.T * T.T) / T.T, (T.to.z - from.z) / T.T);
  T.pos.copy(from);
  T.giro = 0; T.w = 60;
  T.estado = 'vuelo';
  syncTrompo(T);
}
// Tu lanzamiento: fuerza 0..1 (distancia) y puntería (ángulo respecto al centro de la troya)
const YAW0 = Math.atan2(0 - HAND.x, HAND.z - 0);   // derecho al centro
function launchTrompo(power, aim) {
  const d = lerp(DIST_MIN, DIST_MAX, clamp(power, 0, 1)) * (1 + (Math.random() * 2 - 1) * ERR_DIST);
  const yaw = YAW0 + clamp(aim, -AIM_MAX, AIM_MAX) + (Math.random() * 2 - 1) * ERR_AIM;
  lanzarDesde(tr, HAND, yaw, d);
  ring.position.set(tr.to.x, 0.006, tr.to.z); ringTarget.position.copy(ring.position);
  ring.visible = ringTarget.visible = true;
}

// Apretar durante el vuelo de tu trompo: el tirón. Solo vale el primero.
function darTiron() {
  if (tr.tiron !== null) return;
  if (tr.estado === 'vuelo') tr.tiron = tr.t;
  else if (tr.estado === 'baila' && tr.baile < TIRON_BUENO) { tr.tiron = tr.T + tr.baile; aplicarTiron(tr); }   // un poquito tarde
  else if (tr.estado === 'baila' && tr.baile < TIRON_VENTANA) { tr.tiron = tr.T + tr.baile; showToast('Tirón tarde', 'malo'); }   // ya no sirve
}
// Calidad del tirón según qué tan cerca del momento en que tocó el suelo
function calidadTiron(T) {
  if (T.qFijo !== null) return { q: T.qFijo, txt: '', cls: '' };
  if (T.tiron === null) return { q: 0.12, txt: 'Sin tirón', cls: 'malo' };
  const e = Math.abs(T.tiron - T.T);
  if (e <= TIRON_PERFECTO) return { q: 1, txt: '¡Tirón perfecto!', cls: 'perfecto' };
  if (e <= TIRON_BUENO) return { q: 0.75 - (e - TIRON_PERFECTO) / (TIRON_BUENO - TIRON_PERFECTO) * 0.2, txt: 'Buen tirón', cls: 'bueno' };
  return { q: T.tiron < T.T ? 0.3 : 0.25, txt: T.tiron < T.T ? 'Tirón muy pronto' : 'Tirón tarde', cls: 'malo' };
}
function aplicarTiron(T) {
  const c = calidadTiron(T);
  T.q = c.q;
  T.w = 30 + 90 * c.q + (Math.random() - 0.5) * 8;
  T.theta = (1 - c.q) * 0.5 + Math.random() * 0.12 + (T.ladeo ? T.ladeo * (0.4 + 0.6 * Math.random()) : 0);
  if (T === tr && c.txt) showToast(c.txt, c.cls);
}

// Al tocar el suelo: el tirón decide el giro y la inclinación. Sin tirón (o muy malo) a veces cae de lado y no baila.
function tironAlCaer(T) {
  aplicarTiron(T);
  if (T.q < 0.4 && Math.random() < 0.22) { T.theta = THETA_CAE; T.w = 8; if (T === tr) showToast('Se cayó al caer', 'malo'); }
}
function aterriza(T) {
  T.estado = 'baila';
  T.pos.y = 0;
  T.vel.y = 0;
  T.vel.x *= 0.3; T.vel.z *= 0.3;   // sigue corriendo hacia adelante (~40 cm): se puede apuntar a pasar entre las tapitas
  T.phi = phiVuelo(T);   // sigue ladeado hacia atrás, como venía
  if (T === tr) ring.visible = ringTarget.visible = false;
  if (T.esperaRed && !T.tironListo) { T.w = 60; T.theta = 0.2; T.esperaHasta = time + 0.6; }   // el tirón viene por la red
  else tironAlCaer(T);
  const fx = Math.sin(T.yaw), fz = -Math.cos(T.yaw);   // hacia dónde venía
  // Quiñe: cayó encima de una tapita (la púa le pega de lleno y la manda lejos)
  for (const t of tapitas) {
    const dx = t.pos.x - T.pos.x, dz = t.pos.z - T.pos.z, d = Math.hypot(dx, dz);
    if (d < TAPA_R + 0.02) {
      const nx = d > 1e-4 ? dx / d : fx, nz = d > 1e-4 ? dz / d : fz;
      t.vel.set(nx * 1.0 + fx * 1.2, 1.1, nz * 1.0 + fz * 1.2);
      t.spin = 25; t.ultimo = T.dueno;
      T.w *= 0.85; T.theta += 0.08;
      if (T === tr) setTimeout(() => showToast('¡Quiñe!', 'quine'), 700);
    }
  }
  // Quiño: cayó encima de otro trompo (le pega desde arriba con la púa)
  for (const O of trompos) {
    if (O === T || !enJuego(O)) continue;
    const c = cuerpoDe(O, 0.06);
    const dx = c.x - T.pos.x, dz = c.z - T.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.06) continue;
    const nx = d > 1e-4 ? dx / d : fx, nz = d > 1e-4 ? dz / d : fz;
    O.vel.x += nx * 0.7 + fx * 0.5; O.vel.z += nz * 0.7 + fz * 0.5;
    O.w *= 0.5; O.theta = Math.min(1.6, O.theta + 0.55);   // queda tambaleando: casi seguro se cae
    O.golpe = { por: T.dueno, t: time }; O.choqueT = time;
    T.w *= 0.85; T.theta += 0.12; T.vel.x -= nx * 0.25; T.vel.z -= nz * 0.25;
    alEvento('quino', T.dueno, O);
  }
}

// ---------- Paso de la física ----------
function updateTrompo(dt) {
  if (netCliente()) { netPasoCliente(dt); return; }   // invitado en línea: todo lo simula el anfitrión (js/red.js)
  const pasos = 4, h = dt / pasos;
  for (let i = 0; i < pasos; i++) {
    for (const T of trompos) {
      if (T.estado === 'vuelo') pasoVuelo(T, h);
      else if (T.estado === 'baila') pasoBaile(T, h);
      else if (T.estado === 'cae') pasoCae(T, h);
      else if (T.estado === 'tendido') pasoTendido(T, h);
    }
    for (let a = 0; a < trompos.length; a++) for (let b = a + 1; b < trompos.length; b++) chocaTrompos(trompos[a], trompos[b]);
    updateTapitas(h);
  }
  for (const T of trompos) {
    if (T.mesh) syncTrompo(T);
    // ¿Lo sacaron de la troya? (estaba adentro y un golpe de otro trompo lo sacó, bailando o tirado)
    if (enJuego(T) && Math.hypot(T.pos.x, T.pos.z) < CIRCLE_R) T.dentro = true;
    if (enJuego(T) && T.dentro && !T.afuera && T.golpe && time - T.golpe.t < 3 && Math.hypot(T.pos.x, T.pos.z) > CIRCLE_R + 0.03) {
      T.afuera = true;
      alEvento('sacado', T.golpe.por, T);
    }
  }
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
function pasoVuelo(T, h) {
  T.t += h;
  T.vel.y -= 9.8 * h;
  T.pos.addScaledVector(T.vel, h);
  T.giro += T.s * T.w * h;
  if (T.t >= T.T) { T.pos.copy(T.to); aterriza(T); }
}
function pasoBaile(T, h) {
  T.baile += h;
  if (T === tr && match.mode === 'practica') round.segundos += h;
  T.w = Math.max(0, T.w - (W_ROCE[0] + W_ROCE[1] * T.w) * T.roce * h);
  // Con mucho giro se endereza solo; con poco se ladea cada vez más (y más rápido mientras más ladeado)
  let dth = 0.35 * (W_CRIT / Math.max(T.w, 1) - 0.8);
  if (dth < 0) dth *= T.endereza;
  if (T.w < W_CRIT) dth += 1.3 * Math.sin(T.theta) * (1 - T.w / W_CRIT);
  T.theta = clamp(T.theta + dth * h, 0.012, 1.6);
  if (!T.durmio && T.theta < 0.03 && T.w > 70) { T.durmio = true; if (T === tr) showToast('¡Se durmió!', 'perfecto'); }
  T.phi += T.s * PRECESION / Math.max(T.w, 4) * h;   // la precesión va para el lado del giro
  // La púa corre hacia el lado (perpendicular a la inclinación): el trompo camina en círculos
  const camina = T.s * CAMINA * Math.sin(T.theta) * Math.min(1, T.w / 30);
  const dx = -Math.sin(T.phi) * camina, dz = Math.cos(T.phi) * camina;
  T.vel.multiplyScalar(Math.exp(-2.8 * h));
  T.pos.x += (T.vel.x + dx) * h; T.pos.z += (T.vel.z + dz) * h;
  T.giro += T.s * T.w * h;
  chocaTapitas(T, dx, dz);
  if (T.theta >= THETA_CAE || T.w < 2) {
    T.estado = 'cae'; T.rodar = T.s * (T.w * 0.06 + 1);
    // ¿Se cayó por un golpe de otro trompo, que sigue bailando? Lo tumbó.
    if (T.golpe && time - T.golpe.t < 1.5) {
      const otro = trompos.find(O => O.dueno === T.golpe.por);
      if (otro && otro.estado === 'baila') alEvento('tumbado', T.golpe.por, T);
    }
  }
}
function pasoCae(T, h) {   // termina de caerse de lado
  T.theta += (2.5 + T.theta * 3) * h;
  T.giro += T.s * T.w * h; T.w *= Math.exp(-4 * h);
  T.phi += T.rodar * h;
  T.vel.multiplyScalar(Math.exp(-5 * h));
  T.pos.addScaledVector(T.vel, h);
  if (T.theta >= THETA_TENDIDO) { T.theta = THETA_TENDIDO; T.estado = 'tendido'; }
}
function pasoTendido(T, h) {   // tirado, rueda en círculo alrededor de la púa hasta parar (y se mueve si lo empujan)
  T.rodar *= Math.exp(-1.6 * h);
  T.phi += T.rodar * h;
  T.giro += T.rodar * 2.5 * h;   // al rodar también gira sobre su eje
  T.vel.multiplyScalar(Math.exp(-4 * h));
  T.pos.addScaledVector(T.vel, h);
}
const ejeH = new V3();
function syncTrompo(T) {
  const m = T.mesh;
  m.root.position.copy(T.pos);
  let th = T.theta;
  if (T.estado === 'baila') th += Math.sin(time * Math.max(T.w, 5) * 0.35) * 0.012 * (1 + 2 * Math.max(0, 1 - T.w / W_CRIT));   // nutación: un temblor chico
  if (T.estado === 'vuelo') {
    // En el aire va de punta hacia adelante (la cabeza hacia atrás) y se endereza al bajar
    const k = clamp(T.t / T.T, 0, 1);
    th = lerp(1.9, 0.25, k * k);
    const phiV = phiVuelo(T);
    ejeH.set(Math.sin(phiV), 0, -Math.cos(phiV));
    m.root.quaternion.setFromAxisAngle(ejeH, th);
  } else {
    // Eje ladeado theta hacia la dirección phi: se gira alrededor del eje horizontal (sin phi, 0, -cos phi)
    ejeH.set(Math.sin(T.phi), 0, -Math.cos(T.phi));
    m.root.quaternion.setFromAxisAngle(ejeH, th);
  }
  m.gira.rotation.y = T.giro;
}
// Dirección (phi) hacia donde queda ladeada la cabeza en el aire: hacia atrás del vuelo
const phiVuelo = T => Math.atan2(Math.cos(T.yaw), -Math.sin(T.yaw));
// Centro (en el suelo) de la parte del cuerpo a la altura h del eje: con el trompo ladeado queda corrido hacia ese lado
const cuerpoTmp = { x: 0, z: 0 };
function cuerpoDe(T, h) {
  cuerpoTmp.x = T.pos.x + Math.sin(T.theta) * Math.cos(T.phi) * h;
  cuerpoTmp.z = T.pos.z + Math.sin(T.theta) * Math.sin(T.phi) * h;
  return cuerpoTmp;
}

// ---------- Choques ----------
// Trompo contra trompo: chocan por la parte ancha del cuerpo. Si giran para el mismo lado, en el punto de
// contacto las superficies van en sentido contrario: se rozan fuerte y salen rebotando (un "chispazo").
// Si giran al revés (diestro contra zurdo), casi ruedan uno sobre el otro: rebotan poco, pero el más rápido
// le pasa giro al más lento. Cada choque los ladea; más al que gira más lento (se sostiene menos).
const CUERPO_R = 0.044, CUERPO_H = 0.08;
function chocaTrompos(A, B) {
  if (!enJuego(A) || !enJuego(B)) return;
  const ca = cuerpoDe(A, CUERPO_H), ax = ca.x, az = ca.z;
  const cb = cuerpoDe(B, CUERPO_H);
  const dx = cb.x - ax, dz = cb.z - az, d = Math.hypot(dx, dz), min = 2 * CUERPO_R;
  if (d >= min) return;
  const nx = d > 1e-5 ? dx / d : 1, nz = d > 1e-5 ? dz / d : 0, over = (min - d) / 2;
  A.pos.x -= nx * over; A.pos.z -= nz * over; B.pos.x += nx * over; B.pos.z += nz * over;
  if (time - A.choqueT < 0.12 && time - B.choqueT < 0.12) return;   // es el mismo choque de recién
  A.choqueT = B.choqueT = time;
  const bailanA = A.estado === 'baila', bailanB = B.estado === 'baila';
  const roce = Math.abs((bailanA ? A.s * A.w : 0) + (bailanB ? B.s * B.w : 0)) * CUERPO_R;   // velocidad con que se rozan (m/s)
  const vrel = (A.vel.x - B.vel.x) * nx + (A.vel.z - B.vel.z) * nz;
  const J = Math.max(vrel, 0) * 1.0 + 0.12 + roce * 0.12;   // empujón (m/s) que se reparten
  A.vel.x -= nx * J * 0.5; A.vel.z -= nz * J * 0.5; B.vel.x += nx * J * 0.5; B.vel.z += nz * J * 0.5;
  if (A.s !== B.s && bailanA && bailanB) {   // giran al revés: se pasan giro
    const m = (A.w + B.w) / 2;
    A.w += (m - A.w) * 0.15; B.w += (m - B.w) * 0.15;
  }
  for (const T of [A, B]) {
    if (T.estado !== 'baila') continue;
    T.w *= 1 - 0.04 - roce * 0.004;
    T.theta = Math.min(1.6, T.theta + (0.03 + 0.12 * J) * clamp(40 / Math.max(T.w, 1), 0.4, 3));
  }
  A.golpe = { por: B.dueno, t: time }; B.golpe = { por: A.dueno, t: time };
  if (J > 0.6 && (A === tr || B === tr)) showToast('¡Chispazo!', 'bueno');
  alEvento('choque', A.dueno, B);
}
// La parte baja del cuerpo empuja a las tapitas; al girar, además las "escupe" de lado
function chocaTapitas(T, dx, dz) {
  const c = cuerpoDe(T, 0.03), cx = c.x, cz = c.z;
  for (const t of tapitas) {
    if (t.pos.y > TAPA_H) continue;   // va saltando por encima
    const ox = t.pos.x - cx, oz = t.pos.z - cz, d = Math.hypot(ox, oz), min = CONTACTO_R + TAPA_R;
    if (d >= min) continue;
    const nx = d > 1e-5 ? ox / d : 1, nz = d > 1e-5 ? oz / d : 0;
    t.pos.x = cx + nx * min; t.pos.z = cz + nz * min;
    const vx = T.vel.x + dx, vz = T.vel.z + dz;
    const vn = (vx - t.vel.x) * nx + (vz - t.vel.z) * nz;
    const empuje = Math.max(vn, 0) * 1.5 + 0.12;
    const escupe = T.s * T.w * 0.014;    // el giro la escupe de lado (tangente): con buen giro sale lejos
    t.vel.x += nx * empuje - nz * escupe; t.vel.z += nz * empuje + nx * escupe;
    t.spin += T.s * T.w * 0.2;
    t.ultimo = T.dueno;
    T.w *= 0.93;
    T.theta = Math.min(1.6, T.theta + 0.035);
    T.vel.x -= nx * Math.max(vn, 0) * 0.4; T.vel.z -= nz * Math.max(vn, 0) * 0.4;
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
    // Al salir de la troya: avisa quién la sacó (el último trompo que la tocó). En el partido, la gana él.
    const fuera = tapaAfuera(t);
    if (fuera && !t.fuera) alEvento('tapita', t.ultimo, t);
    t.fuera = fuera;
  }
  // Tapita contra tapita (la que empuja pasa a ser "del" trompo que empujó a la primera)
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
    if (a.ultimo && !b.ultimo) b.ultimo = a.ultimo; else if (b.ultimo && !a.ultimo) a.ultimo = b.ultimo;
  }
  for (const t of tapitas) syncTapa(t);
}
