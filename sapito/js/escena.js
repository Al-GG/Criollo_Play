'use strict';
// Escena: render, cámara, luces, suelo con la cancha y la ramada de fonda del fondo
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)

const V3 = THREE.Vector3;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const DEG = Math.PI / 180;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = 0xa8d8f2;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 18, 45);

// ---------- Cámaras ----------
// "jugador": desde atrás de la raya de lanzamiento, un poco elevada para ver los agujeros.
// "mesa": cerca y más arriba, para ver dónde quedó cada tejo.
const CAMS = {
  jugador: { pos: new V3(0, 2.25, 0.5), look: new V3(0, 0.82, -3.5), hfov: 26 },
  mesa:    { pos: new V3(0, 1.75, -2.35), look: new V3(0, 0.84, -3.52), hfov: 34 },
};
let camMode = 'jugador';
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.02, 120);
const camPos = CAMS.jugador.pos.clone(), camLook = CAMS.jugador.look.clone();
let camHfov = CAMS.jugador.hfov;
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
  const c = CAMS[camMode], k = 1 - Math.exp(-dt * 4);   // transición suave entre cámaras
  camPos.lerp(c.pos, k); camLook.lerp(c.look, k); camHfov = lerp(camHfov, c.hfov, k);
  applyCamera();
}

// ---------- Luces ----------
scene.add(new THREE.HemisphereLight(0xe6f4ff, 0x8a6b4a, 1.6));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(2.5, 7, 1.5);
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
// Tierra con piedritas
const dirtTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#a88663'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) {
    const v = 120 + Math.random() * 70 | 0;
    g.fillStyle = `rgba(${v + 30},${v},${v - 35},${0.25 + Math.random() * 0.4})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}, 10);
// Pasto del suelo: manchas de distintos verdes, hojitas y algunas flores (septiembre: primavera)
const grassTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#6a9a3c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {   // manchas grandes y suaves
    const r = 20 + Math.random() * 60, x = Math.random() * w, y = Math.random() * h;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const c = Math.random() < 0.5 ? '70,120,38' : '140,170,70';
    gr.addColorStop(0, `rgba(${c},0.35)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 9000; i++) {   // hojitas
    const v = Math.random();
    g.fillStyle = v < 0.45 ? 'rgba(62,108,34,0.7)' : v < 0.85 ? 'rgba(130,175,72,0.6)' : 'rgba(170,190,95,0.5)';
    g.fillRect(Math.random() * w, Math.random() * h, 1, 2 + Math.random() * 5);
  }
  for (let i = 0; i < 70; i++) {   // flores chiquitas
    g.fillStyle = ['#f4e04d', '#ffffff', '#f6c1d0'][i % 3];
    const x = Math.random() * w, y = Math.random() * h;
    g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill();
  }
}, 24);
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
const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const lane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 8), new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 1 }));
lane.rotation.x = -Math.PI / 2;
lane.position.set(0, 0.002, -2.6);
lane.receiveShadow = true;
scene.add(lane);
const RAYA_Z = -0.25;   // raya de lanzamiento (desde aquí se tira)
const raya = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.05), new THREE.MeshBasicMaterial({ color: 0xf4f1e8 }));
raya.rotation.x = -Math.PI / 2;
raya.position.set(0, 0.004, RAYA_Z);
scene.add(raya);

// ---------- Ramada de fonda (fondo) ----------
const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.9 });
const RAMADA_Z = -7.2;
for (const x of [-3.6, -1.2, 1.2, 3.6]) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.7, 8), woodMat);
  post.position.set(x, 1.35, RAMADA_Z);
  post.castShadow = true;
  scene.add(post);
}
// Techo de ramas
const leafMats = [0x4f7a2c, 0x5d8a34, 0x6e9a3c, 0x8a8a3a].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
const leafGeo = new THREE.IcosahedronGeometry(0.45, 0);
for (let i = 0; i < 70; i++) {
  const m = new THREE.Mesh(leafGeo, leafMats[i % leafMats.length]);
  m.position.set(-4.2 + Math.random() * 8.4, 2.75 + Math.random() * 0.25, RAMADA_Z - 0.9 + Math.random() * 1.6);
  m.scale.set(1 + Math.random(), 0.35 + Math.random() * 0.2, 1 + Math.random() * 0.6);
  m.rotation.y = Math.random() * 3;
  scene.add(m);
}
// Pared de atrás (coligüe)
const panelTex = canvasTex(256, 128, (g, w, h) => {
  for (let x = 0; x < w; x += 8) {
    const v = 170 + Math.random() * 40 | 0;
    g.fillStyle = `rgb(${v},${v - 30},${v - 90})`; g.fillRect(x, 0, 7, h);
    g.fillStyle = 'rgba(90,60,30,0.5)'; g.fillRect(x + 7, 0, 1, h);
  }
  g.fillStyle = 'rgba(90,60,30,0.6)'; g.fillRect(0, h * 0.3, w, 3); g.fillRect(0, h * 0.7, w, 3);
});
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.7), new THREE.MeshStandardMaterial({ map: panelTex, roughness: 1 }));
backWall.position.set(0, 1.35, RAMADA_Z - 0.9);
scene.add(backWall);
// Banderines tricolores entre los postes
const banderinGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.09, 0, 0, 0.09, 0, 0, 0, -0.2, 0], 3));
banderinGeo.computeVertexNormals();
const banderinMats = [0xd52b1e, 0xffffff, 0x0039a6].map(c => new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 }));
const banderines = [];
for (const [z, y] of [[RAMADA_Z + 0.05, 2.45], [RAMADA_Z + 0.9, 2.55]]) {
  const n = 34;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), x = -3.6 + t * 7.2;
    const sag = Math.sin(((x + 3.6) % 2.4) / 2.4 * Math.PI) * 0.28;   // cuelgan entre poste y poste
    const b = new THREE.Mesh(banderinGeo, banderinMats[i % 3]);
    b.position.set(x, y - sag, z);
    b.userData.phase = Math.random() * 6;
    scene.add(b);
    banderines.push(b);
  }
}
// Bandera chilena en su mástil
const mastil = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.6, roughness: 0.4 }));
mastil.position.set(-4.6, 2, RAMADA_Z + 0.6);
scene.add(mastil);
const flagGeo = new THREE.PlaneGeometry(1.2, 0.8, 12, 1);
const flagBase = flagGeo.attributes.position.array.slice();
const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 }));
flag.position.set(-4.0, 3.55, RAMADA_Z + 0.6);
scene.add(flag);
// Cerros a lo lejos
const hillMat = new THREE.MeshStandardMaterial({ color: 0x7fa36a, roughness: 1, flatShading: true });
for (let i = 0; i < 7; i++) {
  const h = new THREE.Mesh(new THREE.ConeGeometry(6 + Math.random() * 5, 4 + Math.random() * 4, 7), hillMat);
  h.position.set(-24 + i * 8 + Math.random() * 3, 1.5, -30 - Math.random() * 8);
  scene.add(h);
}

// ---------- Viento del ambiente (solo se ve: mueve pasto y arbustos; no afecta al tejo) ----------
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

// ---------- Pasto en 3D (matas) ----------
// Cada mata son varias hojas finitas (triángulos) con la base oscura y la punta clara. Van alrededor de la cancha
// de tierra y detrás de la mesa; también tapan el borde recto entre la tierra y el pasto.
{
  const pos = [], col = [];
  const base = new THREE.Color(0x355f1e), tip = new THREE.Color(0x9cc75a);
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.05;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.07 + Math.random() * 0.08, w = 0.01 + Math.random() * 0.006;
    const lean = (Math.random() - 0.5) * 0.08, ry = Math.random() * Math.PI;
    const dx = Math.cos(ry) * w, dz = Math.sin(ry) * w;
    pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lean, h, z + lean * 0.5);
    col.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = windMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.1);   // la punta se mece ~2 cm
  // Dónde va pasto: alrededor de la cancha (x ±1,2 m, z de 1,4 a -6,6 m), un poco menos tupido lejos
  const spots = [];
  const inLane = (x, z) => Math.abs(x) < 1.12 && z < 1.35 && z > -6.55;
  for (let n = 0; n < 9000 && spots.length < 6500; n++) {
    const x = (Math.random() * 2 - 1) * 7.5, z = 1.8 - Math.random() * 9.6;
    if (inLane(x, z)) continue;
    spots.push([x, z]);
  }
  for (let n = 0; n < 900; n++) {   // borde de la cancha: matas sobre el canto de la tierra
    const side = Math.random() < 0.5 ? -1 : 1, z = 1.3 - Math.random() * 7.8;
    spots.push([side * (1.12 + Math.random() * 0.16), z]);
    if (n % 3 === 0) spots.push([(Math.random() * 2 - 1) * 1.25, -6.5 - Math.random() * 0.18]);   // fondo de la cancha
  }
  const grass = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), tint = new THREE.Color();
  spots.forEach(([x, z], i) => {
    q.setFromAxisAngle(new V3(0, 1, 0), Math.random() * Math.PI * 2);
    const s = 0.8 + Math.random() * 0.5;
    sc.set(s, s * (0.75 + Math.random() * 0.45), s);
    m.compose(new V3(x, 0, z), q, sc);
    grass.setMatrixAt(i, m);
    grass.setColorAt(i, tint.setHSL(0.24 + Math.random() * 0.05, 0.5, 0.42 + Math.random() * 0.16));
  });
  grass.frustumCulled = false;
  scene.add(grass);
}

// ---------- Arbustos detrás de la cancha (frente a la ramada) ----------
const arbustos = [];
// Cada arbusto es un montón de bolitas de hojas; se mece con el mismo viento (la base queda fija).
{
  const greens = [0x3f6b2a, 0x4d7d31, 0x5b8c36, 0x3b6230, 0x6a9640];
  const leafGeo = new THREE.IcosahedronGeometry(1, 2);
  const flowerGeo = new THREE.SphereGeometry(1, 8, 6);
  const flowerMats = [0xd52b1e, 0xf4d03f, 0xffffff].map(c => new THREE.MeshLambertMaterial({ color: c }));
  const leafMats = greens.map(c => windMaterial(new THREE.MeshLambertMaterial({ color: c }), 0.06, 0));
  const BUSH_Z = -6.95;
  for (let i = 0; i < 16; i++) {
    const bush = new THREE.Group();
    const x = -4.2 + i * 0.56 + (Math.random() - 0.5) * 0.25, size = 0.2 + Math.random() * 0.12;
    bush.position.set(x, 0, BUSH_Z + (Math.random() - 0.5) * 0.35);
    const blobs = 5 + Math.floor(Math.random() * 4);
    for (let b = 0; b < blobs; b++) {
      const leaf = new THREE.Mesh(leafGeo, leafMats[Math.floor(Math.random() * leafMats.length)]);
      const r = size * (0.55 + Math.random() * 0.45);
      leaf.scale.set(r, r * (0.8 + Math.random() * 0.3), r);
      leaf.position.set((Math.random() - 0.5) * size * 1.3, size * (0.55 + Math.random() * 0.9), (Math.random() - 0.5) * size * 0.8);
      leaf.castShadow = true;
      bush.add(leaf);
    }
    if (i % 3 !== 1) for (let f = 0; f < 6; f++) {   // florcitas en algunos arbustos
      const fl = new THREE.Mesh(flowerGeo, flowerMats[(i + f) % flowerMats.length]);
      fl.scale.setScalar(0.022);
      const a = Math.random() * Math.PI * 2;
      fl.position.set(Math.cos(a) * size * 0.75, size * (0.7 + Math.random() * 0.8), Math.abs(Math.sin(a)) * size * 0.55 + 0.05);
      bush.add(fl);
    }
    bush.userData = { ph: Math.random() * 6.28, f: 0.7 + Math.random() * 0.5 };
    scene.add(bush);
    arbustos.push(bush);
  }
}

// Movimiento suave del ambiente (bandera, banderines, pasto y arbustos)
function updateAmbience(t) {
  windU.uTime.value = t;
  for (const b of arbustos) {   // cada arbusto se balancea entero un poquito, a su ritmo (las hojas se mecen en el shader)
    const r = 0.55 + 0.45 * Math.sin(t * 0.45 + b.position.x * 0.18 - b.position.z * 0.12);
    b.rotation.z = Math.sin(t * b.userData.f + b.userData.ph) * 0.035 * r;
    b.rotation.x = Math.cos(t * b.userData.f * 0.8 + b.userData.ph) * 0.015 * r;
  }
  const p = flagGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = flagBase[i * 3] + 0.6;   // 0 en el mástil
    p.array[i * 3 + 2] = Math.sin(t * 3 + x * 4) * 0.08 * x;
  }
  p.needsUpdate = true;
  flagGeo.computeVertexNormals();
  for (const b of banderines) b.rotation.x = Math.sin(t * 2 + b.userData.phase) * 0.25;
}
