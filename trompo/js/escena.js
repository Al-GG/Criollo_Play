'use strict';
// Escena: qué lugar y qué hora tocan, render, cámaras, luces, el suelo con la troya (el círculo donde se hace bailar
// el trompo) y el viento visual. Cada lugar se arma en js/lugares.js.
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

const V3 = THREE.Vector3;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const DEG = Math.PI / 180;

// ---------- Escenarios ----------
// Uno al azar por partida (sin repetir el anterior). ?escenario=plaza lo fuerza; la tecla E o el botón 🗺 cambia.
// suelo: textura del suelo (SUELOS). Los adornos de cada lugar están en js/lugares.js.
const ESCENARIOS = {
  pueblo:  { name: 'Patio de tierra', place: 'Almacén del pueblo', sky: 0xa9d6f0, fog: [14, 40],
             hemi: [0xdfefff, 0x8a6a4a, 1.25], sun: [0xfff3dc, 2.4], suelo: 'tierra' },
  colegio: { name: 'Patio del colegio', place: 'Escuela rural', sky: 0xb4dcf4, fog: [16, 45],
             hemi: [0xe8f4ff, 0x9a8060, 1.3], sun: [0xfff6e2, 2.4], suelo: 'colegio' },
  plaza:   { name: 'Plaza', place: 'Plaza de Armas', sky: 0xa6d4f2, fog: [18, 50],
             hemi: [0xe6f4ff, 0x8f8a5a, 1.3], sun: [0xfff3dc, 2.4], suelo: 'maicillo' },
  cerro:   { name: 'Calle de cerro', place: 'Valparaíso', sky: 0x9fcdec, fog: [20, 60],
             hemi: [0xe2f0ff, 0x8a5a40, 1.3], sun: [0xfff0d8, 2.4], suelo: 'rojiza' },
};
// ---------- Momento del día ----------
// Al azar en cada partida (?hora=noche lo fuerza). El día usa los colores de cada lugar; la tarde y la noche los cambian.
// De noche se agregan faroles que alumbran la troya (js/lugares.js).
const HORAS = {
  dia:   { name: 'Día' },
  tarde: { name: 'Tarde', sky: 0xf0a870, fog: [12, 36], hemi: [0xffd2a8, 0x6a4a3a, 1.1], sun: [0xff9a4a, 2.1], sunPos: [6, 2.4, 0.8] },
  noche: { name: 'Noche', sky: 0x0c1330, fog: [9, 30], hemi: [0x40508e, 0x2a2018, 0.55], sun: [0x8fa4ff, 0.35], sunPos: [-3, 7, 2] },
};
// Al entrar a una sala en línea (?unirse=1234), el código dice dónde juega el anfitrión: código % 12 = lugar × 3 + hora
// (js/red.js lo elige así). Así el invitado carga el mismo lugar y la misma hora de entrada, sin recargar.
const SALA_COMBO = (c => (c.length === 4 ? Number(c) % 12 : -1))((new URLSearchParams(location.search).get('unirse') || '').replace(/\D/g, ''));
const HORA_KEY = SALA_COMBO >= 0 ? Object.keys(HORAS)[SALA_COMBO % 3]
  : (k => (HORAS[k] ? k : Object.keys(HORAS)[Math.floor(Math.random() * 3)]))(new URLSearchParams(location.search).get('hora'));
const HORA = HORAS[HORA_KEY];
const ESC_KEYS = Object.keys(ESCENARIOS);
function pickEscenario() {
  if (SALA_COMBO >= 0) return Object.keys(ESCENARIOS)[Math.floor(SALA_COMBO / 3)];   // el del anfitrión
  const asked = new URLSearchParams(location.search).get('escenario');
  if (ESCENARIOS[asked]) return asked;
  let last = null;
  try { last = localStorage.getItem('trompo.ultimoEscenario'); } catch (e) {}
  const opciones = ESC_KEYS.filter(k => k !== last);
  const k = opciones[Math.floor(Math.random() * opciones.length)];
  try { localStorage.setItem('trompo.ultimoEscenario', k); } catch (e) {}
  return k;
}
const ESC_KEY = pickEscenario();
const ESC = ESCENARIOS[ESC_KEY];
// Colores y luces: los del lugar, cambiados por el momento del día si corresponde
const LUZ = { sky: HORA.sky ?? ESC.sky, fog: HORA.fog ?? ESC.fog, hemi: HORA.hemi ?? ESC.hemi, sun: HORA.sun ?? ESC.sun, sunPos: HORA.sunPos ?? [3, 7, 2.5] };
// Cambiar al siguiente escenario (recarga la página con ?escenario=...)
function nextEscenario() {
  const next = ESC_KEYS[(ESC_KEYS.indexOf(ESC_KEY) + 1) % ESC_KEYS.length];
  try { localStorage.setItem('trompo.ultimoEscenario', next); } catch (e) {}
  location.search = '?escenario=' + next;
}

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
scene.background = new THREE.Color(LUZ.sky);
scene.fog = new THREE.Fog(LUZ.sky, LUZ.fog[0], LUZ.fog[1]);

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
// Panorámica mientras se elige el modo y al ver el resultado final
const camWanted = () => (modoOpen || (rankOpen && (round.over || match.fase === 'fin')) ? 'vista' : camMode);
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
scene.add(new THREE.HemisphereLight(LUZ.hemi[0], LUZ.hemi[1], LUZ.hemi[2]));
const sun = new THREE.DirectionalLight(LUZ.sun[0], LUZ.sun[1]);   // de noche hace de luna
sun.position.set(...LUZ.sunPos);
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

// ---------- Suelo: según el lugar, y más liso y pisado en la cancha ----------
// Tierra con piedrecitas: color de fondo, color de los granos y cuántas piedrecitas
function sueloTierra(base, rgb, piedras) {
  return canvasTex(512, 512, (g, w, h) => {
    speckle(g, w, h, base, 9000, rgb);
    for (let i = 0; i < piedras; i++) {
      g.fillStyle = `rgba(${150 + Math.random() * 50 | 0},${130 + Math.random() * 40 | 0},${110 + Math.random() * 30 | 0},0.8)`;
      g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 2.5, 1 + Math.random() * 2, Math.random() * 3, 0, 7); g.fill();
    }
  }, 30);
}
const SUELOS = {
  tierra:   () => sueloTierra('#a97d55', [120, 88, 58], 70),     // tierra apisonada del pueblo
  colegio:  () => sueloTierra('#b89a74', [140, 112, 80], 40),    // patio de tierra clara, muy pisado
  maicillo: () => sueloTierra('#c9a46e', [175, 140, 95], 260),   // maicillo de plaza: gravilla amarilla
  rojiza:   () => sueloTierra('#a0603e', [130, 72, 48], 90),     // tierra colorada de cerro
};
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: SUELOS[ESC.suelo](), roughness: 1 }));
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

// ---------- Lo que se mueve y el viento visual ----------
const AMBIENTE = [];   // cosas que se mueven: f(t)
const PARED_Z = -3.4;  // fondo del patio: las tapitas no pasan de aquí (cada lugar pone algo al fondo)
// Viento solo visual (el pasto y las plantas se mecen; no afecta al trompo). Es el mismo efecto del Sapito.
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
function updateAmbience(t) { windU.uTime.value = t; for (const f of AMBIENTE) f(t); }
