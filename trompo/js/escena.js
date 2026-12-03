'use strict';
// Escena: render, cámaras, luces y el patio de tierra con la troya (el círculo donde se hace bailar el trompo)
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

const V3 = THREE.Vector3;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const DEG = Math.PI / 180;

// ---------- Momento del día ----------
// Al azar en cada partida; ?hora=tarde lo fuerza.
const HORAS = {
  dia:   { name: 'Día',   sky: 0xa9d6f0, fog: [14, 40], hemi: [0xdfefff, 0x8a6a4a, 1.25], sun: [0xfff3dc, 2.4], sunPos: [3, 7, 2.5] },
  tarde: { name: 'Tarde', sky: 0xf0a870, fog: [12, 36], hemi: [0xffd2a8, 0x6a4a3a, 1.1], sun: [0xff9a4a, 2.1], sunPos: [6, 2.4, 0.8] },
};
const HORA_KEY = (k => (HORAS[k] ? k : Object.keys(HORAS)[Math.floor(Math.random() * 2)]))(new URLSearchParams(location.search).get('hora'));
const HORA = HORAS[HORA_KEY];
const LUGAR = { name: 'Patio de tierra', place: 'Pueblo' };

// ---------- Medidas de la cancha ----------
const CIRCLE_R = 0.6;    // radio de la troya (el círculo rayado en la tierra), centrada en el origen
const RAYA_Z = 2.5;      // raya desde donde se lanza, a 2,5 m del centro (el jugador mira hacia -z)

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(HORA.sky);
scene.fog = new THREE.Fog(HORA.sky, HORA.fog[0], HORA.fog[1]);

// ---------- Cámaras ----------
// "jugador": detrás del que lanza, mirando la troya. "cerca": sigue al trompo de cerca (js/trompo.js la mueve).
// "arriba": desde arriba, para ver dónde quedaron las tapitas. "vista": panorámica del patio (al empezar y al terminar).
const CAMS = {
  jugador: { pos: new V3(-1.2, 2.75, 4.25), look: new V3(0.05, 0, -0.05), hfov: 27 },   // a la izquierda del que lanza: no tapa la troya
  cerca:   { pos: new V3(0.4, 0.55, 1.2), look: new V3(0, 0.05, 0), hfov: 40 },
  arriba:  { pos: new V3(0, 3.2, 1.0), look: new V3(0, 0, -0.02), hfov: 44 },
  vista:   { pos: new V3(3.2, 1.7, 3.6), look: new V3(-0.3, 0.5, -0.6), hfov: 62 },
};
const VISTA_BASE = CAMS.vista.pos.clone();
let camMode = 'jugador';
// Panorámica antes del primer tiro (mientras está el mensaje de inicio) y al ver el resultado final
const camWanted = () => ((rankOpen && round.over) || (!ctl.ready && round.thrown === 0) ? 'vista' : camMode);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.02, 120);
const camPos = CAMS.vista.pos.clone(), camLook = CAMS.vista.look.clone();
let camHfov = CAMS.vista.hfov;
// El campo de visión se fija en horizontal: así la troya se ve del mismo ancho en PC y en celular vertical
function applyCamera() {
  const aspect = innerWidth / innerHeight;
  const hfov = aspect < 1 ? camHfov * 0.75 : camHfov;
  const vfov = 2 * Math.atan(Math.tan(hfov / 2 * DEG) / aspect) / DEG;
  camera.fov = clamp(vfov, 14, 75);
  camera.aspect = aspect;
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  camera.updateProjectionMatrix();
}
function updateCamera(dt) {
  const modo = camWanted();
  const s = performance.now() / 1000;
  CAMS.vista.pos.set(VISTA_BASE.x + Math.sin(s * 0.12) * 0.6, VISTA_BASE.y + Math.sin(s * 0.09) * 0.12, VISTA_BASE.z);
  const c = CAMS[modo], k = 1 - Math.exp(-dt * (modo === 'cerca' ? 4 : modo === 'vista' ? 1.5 : 2.5));
  camPos.lerp(c.pos, k); camLook.lerp(c.look, k); camHfov = lerp(camHfov, c.hfov, k);
  applyCamera();
}

// ---------- Luces ----------
scene.add(new THREE.HemisphereLight(HORA.hemi[0], HORA.hemi[1], HORA.hemi[2]));
const sun = new THREE.DirectionalLight(HORA.sun[0], HORA.sun[1]);
sun.position.set(...HORA.sunPos);
sun.target.position.set(0, 0, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 16 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

// ---------- Texturas dibujadas con canvas ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
function speckle(g, w, h, base, n, rgb, alpha = [0.25, 0.4]) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = Math.random() * 60 - 30;
    g.fillStyle = `rgba(${rgb[0] + v | 0},${rgb[1] + v | 0},${rgb[2] + v | 0},${alpha[0] + Math.random() * alpha[1]})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}
const lam = c => new THREE.MeshLambertMaterial({ color: c });
const conSombra = (m, recibe = false) => { m.castShadow = true; m.receiveShadow = recibe; return m; };

// ---------- Suelo: tierra apisonada, más lisa en la cancha ----------
const tierraTex = canvasTex(512, 512, (g, w, h) => {
  speckle(g, w, h, '#a97d55', 9000, [120, 88, 58]);
  for (let i = 0; i < 70; i++) {   // piedrecitas
    g.fillStyle = `rgba(${150 + Math.random() * 50 | 0},${130 + Math.random() * 40 | 0},${110 + Math.random() * 30 | 0},0.8)`;
    g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 2.5, 1 + Math.random() * 2, Math.random() * 3, 0, 7); g.fill();
  }
}, 30);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: tierraTex, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
// Mancha más clara y pisada alrededor de la troya
const canchaTex = canvasTex(512, 512, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(196,160,118,0.95)'); gr.addColorStop(0.7, 'rgba(190,152,110,0.8)'); gr.addColorStop(1, 'rgba(190,152,110,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2500; i++) {
    const a = Math.random() * 7, r = Math.random() * w * 0.42;
    g.fillStyle = `rgba(120,90,60,${Math.random() * 0.25})`;
    g.fillRect(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
});
const cancha = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.2), new THREE.MeshStandardMaterial({ map: canchaTex, transparent: true, roughness: 1, depthWrite: false }));
cancha.rotation.x = -Math.PI / 2; cancha.position.set(0, 0.002, 0.45);
cancha.receiveShadow = true;
scene.add(cancha);

// La troya: el círculo rayado con un palito en la tierra (un poco chueco, como hecho a mano)
const troyaGeo = (() => {
  const N = 160, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2;
    const r = CIRCLE_R + Math.sin(a * 3 + 1) * 0.008 + Math.sin(a * 7) * 0.004;
    const w = 0.018 + Math.sin(a * 11) * 0.004;
    pos.push(Math.cos(a) * (r - w / 2), 0, Math.sin(a) * (r - w / 2), Math.cos(a) * (r + w / 2), 0, Math.sin(a) * (r + w / 2));
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
})();
const troya = new THREE.Mesh(troyaGeo, new THREE.MeshLambertMaterial({ color: 0x5e4029, side: THREE.DoubleSide }));
troya.position.y = 0.004; troya.receiveShadow = true;
scene.add(troya);
// Raya de lanzamiento
const raya = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.03), new THREE.MeshLambertMaterial({ color: 0x5e4029 }));
raya.rotation.x = -Math.PI / 2; raya.position.set(0.1, 0.004, RAYA_Z);
scene.add(raya);

// ---------- El patio ----------
const AMBIENTE = [];   // cosas que se mueven: f(t)
// Pared de adobe encalada al fondo, con tejas arriba y una puerta de almacén
const adobeTex = canvasTex(512, 256, (g, w, h) => {
  speckle(g, w, h, '#efe6d6', 5000, [215, 200, 180], [0.15, 0.3]);
  g.fillStyle = 'rgba(160,120,80,0.35)';   // desconchado: se ve el adobe
  for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(Math.random() * w, h * 0.5 + Math.random() * h * 0.5, 10 + Math.random() * 30, 5 + Math.random() * 14, 0, 0, 7); g.fill(); }
  const gr = g.createLinearGradient(0, h * 0.75, 0, h); gr.addColorStop(0, 'rgba(150,110,70,0)'); gr.addColorStop(1, 'rgba(150,110,70,0.55)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);   // tierra salpicada abajo
}, 0);
adobeTex.wrapS = THREE.RepeatWrapping; adobeTex.repeat.set(3, 1);
const PARED_Z = -3.4;
const pared = conSombra(new THREE.Mesh(new THREE.BoxGeometry(16, 2.1, 0.45), new THREE.MeshLambertMaterial({ map: adobeTex })), true);
pared.position.set(0, 1.05, PARED_Z); scene.add(pared);
const tejaTex = canvasTex(256, 64, (g, w, h) => {
  g.fillStyle = '#9a4a2a'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    const gr = g.createLinearGradient(x, 0, x + 16, 0);
    gr.addColorStop(0, '#7a3418'); gr.addColorStop(0.5, '#c0663a'); gr.addColorStop(1, '#7a3418');
    g.fillStyle = gr; g.fillRect(x, 0, 16, h);
  }
});
tejaTex.wrapS = THREE.RepeatWrapping; tejaTex.repeat.set(40, 1);
const tejado = conSombra(new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.12, 0.8), new THREE.MeshLambertMaterial({ map: tejaTex })));
tejado.position.set(0, 2.15, PARED_Z + 0.1); tejado.rotation.x = 0.25; scene.add(tejado);
// Puerta del almacén, con un letrero pintado
const puerta = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.75, 0.05), lam(0x2f6f5a));
puerta.position.set(-2.4, 0.875, PARED_Z + 0.24); scene.add(puerta);
const letreroTex = canvasTex(512, 128, (g, w, h) => {
  g.fillStyle = '#f4ead2'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2f6f5a'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#7a2a1a'; g.font = 'bold 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('Almacén La Esquina', w / 2, h / 2 + 4);
});
const letrero = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.5), new THREE.MeshLambertMaterial({ map: letreroTex }));
letrero.position.set(-2.4, 1.85, PARED_Z + 0.23); scene.add(letrero);
// Ventana con postigos
const ventana = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.04), lam(0x3b2a1a));
ventana.position.set(2.2, 1.25, PARED_Z + 0.24); scene.add(ventana);
for (const s of [-1, 1]) {
  const postigo = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.03), lam(0x2f6f5a));
  postigo.position.set(2.2 + s * 0.62, 1.25, PARED_Z + 0.25); scene.add(postigo);
}

// Pimiento (árbol de hojas colgantes) a la izquierda, con su sombra fresca
function arbol(x, z, s) {
  const g = new THREE.Group();
  const tronco = conSombra(new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 2.2 * s, 9), lam(0x5a4030)));
  tronco.position.y = 1.1 * s; tronco.rotation.z = 0.08; g.add(tronco);
  const copa = new THREE.Group(); copa.position.y = 2.2 * s; g.add(copa);
  const verde = [0x4f7a3a, 0x5d8a42, 0x46703a];
  for (let i = 0; i < 14; i++) {
    const r = (0.55 + Math.random() * 0.45) * s;
    const m = conSombra(new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), lam(verde[i % 3])));
    const a = Math.random() * 7, d = Math.random() * 1.1 * s;
    m.position.set(Math.cos(a) * d, (Math.random() * 0.9 - 0.2) * s, Math.sin(a) * d);
    m.scale.y = 0.8; copa.add(m);
  }
  g.position.set(x, 0, z); scene.add(g);
  const fase = Math.random() * 6;
  AMBIENTE.push(t => { copa.rotation.z = Math.sin(t * 0.7 + fase) * 0.025; copa.rotation.x = Math.sin(t * 0.5 + fase) * 0.02; });
}
arbol(-3.3, -1.6, 1.15);
arbol(4.6, -2.4, 0.9);

// Banca de madera a la derecha
(function banca() {
  const g = new THREE.Group(), mad = lam(0x8a5a32);
  const asiento = conSombra(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.38), mad)); asiento.position.y = 0.45; g.add(asiento);
  const respaldo = conSombra(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 0.05), mad)); respaldo.position.set(0, 0.75, -0.17); g.add(respaldo);
  for (const x of [-0.65, 0.65]) for (const z of [-0.15, 0.15]) {
    const pata = conSombra(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.06), mad)); pata.position.set(x, 0.225, z); g.add(pata);
  }
  g.position.set(2.6, 0, -1.2); g.rotation.y = -0.5; scene.add(g);
  // Una mochila olvidada en la banca
  const mochila = conSombra(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.18), lam(0xc0392b)));
  mochila.position.set(-0.35, 0.66, 0); mochila.rotation.y = 0.3; g.add(mochila);
})();

// Matas de pasto en las orillas (no en la cancha) y unos tarros con plantas junto a la pared
(function pasto() {
  const geo = new THREE.ConeGeometry(0.03, 0.22, 4); geo.translate(0, 0.11, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0x6f8f3a });
  const N = 1400, mesh = new THREE.InstancedMesh(geo, mat, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const col = new THREE.Color();
  let n = 0;
  while (n < N) {
    const x = (Math.random() - 0.5) * 18, z = PARED_Z + 0.3 + Math.random() * 9;
    if (Math.abs(x) < 2.6 && z > -2.2 && z < 3.2) continue;   // la cancha queda pelada
    const sc = 0.5 + Math.random() * 0.9;
    e.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5);
    m.compose(new V3(x, 0, z), q.setFromEuler(e), new V3(sc, sc, sc));
    mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, col.setHSL(0.2 + Math.random() * 0.06, 0.45, 0.28 + Math.random() * 0.12));
    n++;
  }
  scene.add(mesh);
  for (const [x, c] of [[-0.8, 0xd93a3a], [0.3, 0xf2c84b], [1.2, 0xe86aa0]]) {
    const tarro = conSombra(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.3, 12), lam(0x9a9a9a)));
    tarro.position.set(x, 0.15, PARED_Z + 0.42); scene.add(tarro);
    const planta = conSombra(new THREE.Mesh(new THREE.SphereGeometry(0.2, 9, 7), lam(0x3f7a34)));
    planta.position.set(x, 0.42, PARED_Z + 0.42); scene.add(planta);
    for (let i = 0; i < 5; i++) {
      const flor = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), lam(c));
      const a = Math.random() * 7; flor.position.set(x + Math.cos(a) * 0.15, 0.5 + Math.random() * 0.08, PARED_Z + 0.42 + Math.sin(a) * 0.15); scene.add(flor);
    }
  }
})();

// Cerros a lo lejos (se ven por los lados de la pared)
for (const [x, z, r, c] of [[-14, -16, 7, 0x8aa07a], [3, -20, 9, 0x7f9672], [16, -15, 6, 0x93a884], [-24, -6, 6, 0x8aa07a], [24, -4, 7, 0x8aa07a]]) {
  const cerro = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), lam(c));
  cerro.scale.y = 0.45; cerro.position.set(x, 0, z); scene.add(cerro);
}

function updateAmbience(t) { for (const f of AMBIENTE) f(t); }
