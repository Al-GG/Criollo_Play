'use strict';
// Escena: render, cámaras, luces, suelo con la cancha, y qué escenario toca (los lugares se arman en js/lugares.js)
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

const V3 = THREE.Vector3;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const DEG = Math.PI / 180;

// ---------- Escenarios ----------
// Uno al azar por partida (sin repetir el anterior). ?escenario=caleta lo fuerza; la tecla E o el botón 🗺 cambia.
// suelo / cancha: textura del suelo y de la cancha donde está la mesa. arena: el tejo que cae al suelo se entierra.
const ESCENARIOS = {
  fonda:  { name: 'Fonda', place: 'Fiestas Patrias', sky: 0xa8d8f2, fog: [18, 45],
            hemi: [0xe6f4ff, 0x8a6b4a, 1.6], sun: [0xfff0d8, 2.4], suelo: 'pasto', cancha: 'tierra',
            vista: { pos: [3.4, 1.8, 0.8], look: [-0.4, 0.9, -6.5] } },
  campo:  { name: 'Patio de campo', place: 'Valle Central', sky: 0xb8dcf2, fog: [16, 50],
            hemi: [0xfff3dc, 0x9a7a55, 1.5], sun: [0xffe2b0, 2.6], suelo: 'patio', cancha: 'apisonada',
            vista: { pos: [3.6, 1.6, 0.4], look: [-0.6, 1.1, -7] } },
  caleta: { name: 'Caleta', place: 'Costa central', sky: 0x9fd2ef, fog: [30, 90],
            hemi: [0xe8f6ff, 0xd9c49a, 1.7], sun: [0xffffff, 2.5], suelo: 'arena', cancha: 'tablones', arena: true, canchaHasta: -4.5,   // tablas solo hasta detrás de la mesa: más atrás, arena
            vista: { pos: [3.0, 2.2, 0.8], look: [-0.8, 0.6, -8] } },
  chiloe: { name: 'Chiloé', place: 'Castro', sky: 0xa9bccb, fog: [14, 48],   // nublado
            hemi: [0xdfe8ee, 0x5f6e4a, 1.5], sun: [0xf2f0ea, 1.7], suelo: 'pasto', cancha: 'tierra',
            vista: { pos: [3.4, 1.8, 0.8], look: [-0.2, 1.1, -8] } },
};
// ---------- Momento del día ----------
// Al azar en cada partida (?hora=noche lo fuerza). El día usa los colores de cada lugar; la tarde y la noche los cambian.
// sunPos: de dónde viene la luz (en la tarde, bajo y de lado). De noche se agregan un farol y ampolletas (js/lugares.js).
const HORAS = {
  dia:   { name: 'Día' },
  tarde: { name: 'Tarde', sky: 0xf2a66b, hemi: [0xffd2a8, 0x6a4a3a, 1.15], sun: [0xff9a4a, 2.1], sunPos: [6, 2.6, 0.5] },
  noche: { name: 'Noche', sky: 0x0c1330, fog: [10, 34], hemi: [0x40508e, 0x2a2018, 0.5], sun: [0x8fa4ff, 0.35], sunPos: [-3, 7, 2] },
};
// Al entrar a una sala en línea (?unirse=1234), el código dice dónde juega el anfitrión: código % 12 = lugar × 3 + hora
// (js/red.js lo elige así). Así el invitado carga el mismo lugar y la misma hora de entrada, sin recargar.
const SALA_COMBO = (c => (c.length === 4 ? Number(c) % 12 : -1))((new URLSearchParams(location.search).get('unirse') || '').replace(/\D/g, ''));
const HORA_KEY = SALA_COMBO >= 0 ? Object.keys(HORAS)[SALA_COMBO % 3]
  : (k => (HORAS[k] ? k : Object.keys(HORAS)[Math.floor(Math.random() * 3)]))(new URLSearchParams(location.search).get('hora'));
const HORA = HORAS[HORA_KEY];
const ESC_KEYS = Object.keys(ESCENARIOS);
function pickEscenario() {
  if (SALA_COMBO >= 0) return ESC_KEYS[Math.floor(SALA_COMBO / 3)];   // el del anfitrión
  const asked = new URLSearchParams(location.search).get('escenario');
  if (ESCENARIOS[asked]) return asked;
  let last = null;
  try { last = localStorage.getItem('sapito.ultimoEscenario'); } catch (e) {}
  const opciones = ESC_KEYS.filter(k => k !== last);
  const k = opciones[Math.floor(Math.random() * opciones.length)];
  try { localStorage.setItem('sapito.ultimoEscenario', k); } catch (e) {}
  return k;
}
const ESC_KEY = pickEscenario();
const ESC = ESCENARIOS[ESC_KEY];
// Cambiar al siguiente escenario (recarga la página con ?escenario=...)
function nextEscenario() {
  const next = ESC_KEYS[(ESC_KEYS.indexOf(ESC_KEY) + 1) % ESC_KEYS.length];
  try { localStorage.setItem('sapito.ultimoEscenario', next); } catch (e) {}
  location.search = '?escenario=' + next;
}

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Colores y luces: los del lugar, cambiados por el momento del día si corresponde
const LUZ = { sky: HORA.sky ?? ESC.sky, fog: HORA.fog ?? ESC.fog, hemi: HORA.hemi ?? ESC.hemi, sun: HORA.sun ?? ESC.sun, sunPos: HORA.sunPos ?? [2.5, 7, 1.5] };
scene.background = new THREE.Color(LUZ.sky);
scene.fog = new THREE.Fog(LUZ.sky, LUZ.fog[0], LUZ.fog[1]);

// ---------- Cámaras ----------
// "jugador": desde atrás de la raya de lanzamiento, un poco elevada para ver los agujeros.
// "mesa": cerca y más arriba, para ver dónde quedó cada tejo.
const CAMS = {
  jugador: { pos: new V3(0, 2.25, 0.5), look: new V3(0, 0.82, -3.5), hfov: 26 },
  mesa:    { pos: new V3(0, 1.75, -2.35), look: new V3(0, 0.84, -3.52), hfov: 34 },
  // "vista": panorámica del lugar (se usa con el menú abierto y al terminar la partida); se mece lento
  vista:   { pos: new V3(...ESC.vista.pos), look: new V3(...ESC.vista.look), hfov: 62 },
};
const VISTA_BASE = CAMS.vista.pos.clone();
// La panorámica se usa mientras se elige el modo o se ve el resultado final (modoOpen y rankOpen están en partido.js / puntajes.js)
const camWanted = () => (typeof intro !== 'undefined' && intro.cam) || ((typeof modoOpen !== 'undefined' && modoOpen) || (rankOpen && round.over) ? 'vista' : camMode);   // intro: presentación del turno (js/personaje.js)
let camMode = 'jugador';
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.02, 160);
const camPos = CAMS.vista.pos.clone(), camLook = CAMS.vista.look.clone();   // parte mostrando el lugar
let camHfov = CAMS.vista.hfov;
// El campo de visión se fija en horizontal: así la mesa se ve del mismo ancho en PC y en celular vertical
function applyCamera() {
  const aspect = innerWidth / innerHeight;
  const hfov = aspect < 1 ? camHfov * 0.62 : camHfov;   // celular vertical: más cerca, para que la mesa no se vea chica
  const vfov = 2 * Math.atan(Math.tan(hfov / 2 * DEG) / aspect) / DEG;
  camera.fov = clamp(vfov, 14, 62);
  camera.aspect = aspect;
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  camera.updateProjectionMatrix();
}
function updateCamera(dt) {
  const modo = camWanted();
  const s = performance.now() / 1000;
  CAMS.vista.pos.set(VISTA_BASE.x + Math.sin(s * 0.12) * 0.7, VISTA_BASE.y + Math.sin(s * 0.09) * 0.12, VISTA_BASE.z);
  const c = CAMS[modo], k = 1 - Math.exp(-dt * (modo === 'vista' ? 1.5 : 2.5));   // transición suave entre cámaras
  camPos.lerp(c.pos, k); camLook.lerp(c.look, k); camHfov = lerp(camHfov, c.hfov, k);
  applyCamera();
}

// ---------- Luces ----------
scene.add(new THREE.HemisphereLight(LUZ.hemi[0], LUZ.hemi[1], LUZ.hemi[2]));
const sun = new THREE.DirectionalLight(LUZ.sun[0], LUZ.sun[1]);   // de noche hace de luna
sun.position.set(...LUZ.sunPos);
sun.target.position.set(0, 0.8, -3.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 15 });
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
// Granitos de color sobre un fondo (tierra, arena, patio)
function speckle(g, w, h, base, n, rgb, alpha = [0.25, 0.4]) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = Math.random() * 60 - 30;
    g.fillStyle = `rgba(${rgb[0] + v | 0},${rgb[1] + v | 0},${rgb[2] + v | 0},${alpha[0] + Math.random() * alpha[1]})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}
const SUELOS = {
  // Pasto: manchas de distintos verdes, hojitas y algunas flores (septiembre: primavera)
  pasto: () => canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#6a9a3c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const r = 20 + Math.random() * 60, x = Math.random() * w, y = Math.random() * h;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const c = Math.random() < 0.5 ? '70,120,38' : '140,170,70';
      gr.addColorStop(0, `rgba(${c},0.35)`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 9000; i++) {
      const v = Math.random();
      g.fillStyle = v < 0.45 ? 'rgba(62,108,34,0.7)' : v < 0.85 ? 'rgba(130,175,72,0.6)' : 'rgba(170,190,95,0.5)';
      g.fillRect(Math.random() * w, Math.random() * h, 1, 2 + Math.random() * 5);
    }
    for (let i = 0; i < 70; i++) {
      g.fillStyle = ['#f4e04d', '#ffffff', '#f6c1d0'][i % 3];
      g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.6, 0, 7); g.fill();
    }
  }, 24),
  tierra: () => canvasTex(256, 256, (g, w, h) => speckle(g, w, h, '#a88663', 1400, [160, 130, 95]), 10),
  apisonada: () => canvasTex(256, 256, (g, w, h) => { speckle(g, w, h, '#9b7a58', 900, [150, 120, 88], [0.15, 0.3]);
    g.strokeStyle = 'rgba(90,65,40,0.25)'; for (let i = 0; i < 25; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 8 + Math.random() * 20, 0, 3); g.stroke(); } }, 10),
  patio: () => canvasTex(256, 256, (g, w, h) => { speckle(g, w, h, '#b39470', 1800, [175, 145, 110]);
    for (let i = 0; i < 180; i++) { g.fillStyle = 'rgba(95,130,55,0.55)'; g.fillRect(Math.random() * w, Math.random() * h, 1, 2 + Math.random() * 3); } }, 22),
  arena: () => canvasTex(256, 256, (g, w, h) => { speckle(g, w, h, '#e3cf9f', 2600, [215, 195, 150], [0.2, 0.35]);
    g.strokeStyle = 'rgba(190,165,115,0.35)'; g.lineWidth = 2;
    for (let i = 0; i < 14; i++) { const y = Math.random() * h; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / 30 + i) * 4); g.stroke(); } }, 26),
  tablones: () => canvasTex(256, 512, (g, w, h) => {   // tablas a lo largo de la cancha
    for (let x = 0; x < w; x += 32) {
      const v = 135 + Math.random() * 35 | 0;
      g.fillStyle = `rgb(${v},${v - 32},${v - 72})`; g.fillRect(x, 0, 31, h);
      for (let k = 0; k < 12; k++) { g.strokeStyle = 'rgba(70,40,20,0.2)'; g.beginPath(); const xx = x + Math.random() * 31; g.moveTo(xx, 0); g.lineTo(xx + Math.random() * 4 - 2, h); g.stroke(); }
      g.fillStyle = 'rgba(40,25,12,0.7)'; g.fillRect(x + 31, 0, 1, h);
      const cut = Math.random() * h; g.fillRect(x, cut, 31, 1);
    }
  }),
};
// Bandera chilena
const flagTex = canvasTex(150, 100, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 150, 50);
  g.fillStyle = '#d52b1e'; g.fillRect(0, 50, 150, 50);
  g.fillStyle = '#0039a6'; g.fillRect(0, 0, 50, 50);
  g.fillStyle = '#fff'; g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 7 : 17;
    g.lineTo(25 + Math.cos(a) * r, 25 + Math.sin(a) * r);
  }
  g.fill();
});

// ---------- Suelo, cancha y raya de lanzamiento ----------
const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ map: SUELOS[ESC.suelo](), roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
// Cancha: x ±1,2 m, z de 1,4 a -6,6 m (las tablas de la caleta van a lo largo)
const LANE = { hw: 1.2, z0: 1.4, z1: ESC.canchaHasta ?? -6.6 };
const laneTex = SUELOS[ESC.cancha]();
if (ESC.cancha === 'tablones') { laneTex.wrapS = laneTex.wrapT = THREE.RepeatWrapping; laneTex.repeat.set(2.4, (LANE.z0 - LANE.z1) / 2); }
const lane = new THREE.Mesh(new THREE.PlaneGeometry(LANE.hw * 2, LANE.z0 - LANE.z1), new THREE.MeshStandardMaterial({ map: laneTex, roughness: 1 }));
lane.rotation.x = -Math.PI / 2;
lane.position.set(0, 0.002, (LANE.z0 + LANE.z1) / 2);
lane.receiveShadow = true;
scene.add(lane);
const inLane = (x, z) => Math.abs(x) < LANE.hw && z < LANE.z0 && z > LANE.z1;
const RAYA_Z = -0.25;   // raya de lanzamiento (desde aquí se tira)
const raya = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.05), new THREE.MeshBasicMaterial({ color: 0xf4f1e8 }));
raya.rotation.x = -Math.PI / 2;
raya.position.set(0, 0.004, RAYA_Z);
scene.add(raya);

// ---------- Viento del ambiente (solo se ve: mueve pasto, hojas y arbustos; no afecta al tejo) ----------
// Ráfagas suaves que pasan como ondas: la fuerza sube y baja lento y cambia según el lugar.
const windU = { uTime: { value: 0 } };
const WIND_GLSL = `
  uniform float uTime;
  float rafaga(vec3 p) { return 0.55 + 0.45 * sin(uTime * 0.45 + p.x * 0.18 - p.z * 0.12); }
  float meceX(vec3 p) { return sin(uTime * 0.9 + p.x * 0.7 + p.z * 0.4) + 0.2 * sin(uTime * 1.5 + p.z * 1.1); }
`;
// Le agrega el vaivén del viento a un material: se dobla más mientras más alto está el vértice (la base queda fija)
function windMaterial(mat, amount, pivotY = 0) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = windU.uTime;
    sh.vertexShader = WIND_GLSL + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp = modelMatrix * vec4(position, 1.0);
      #ifdef USE_INSTANCING
        wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
      #endif
      float alto = max(0.0, position.y - ${pivotY.toFixed(3)});
      float r = rafaga(wp.xyz);
      transformed.x += meceX(wp.xyz) * r * ${amount.toFixed(4)} * alto;
      transformed.z += cos(uTime * 0.7 + wp.x * 0.5) * r * ${(amount * 0.35).toFixed(4)} * alto;`);
  };
  return mat;
}

// Cada lugar (js/lugares.js) agrega aquí lo que se mueve: funciones (t, dt) que se llaman en cada cuadro
const AMBIENTE = [];
let ambT = 0;
function updateAmbience(t) {
  const dt = Math.min(0.05, Math.max(0, t - ambT)); ambT = t;
  windU.uTime.value = t;
  for (const f of AMBIENTE) f(t, dt);
}
