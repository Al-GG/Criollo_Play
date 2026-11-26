'use strict';
// La mesa del sapo: cajón de madera con 9 agujeros, la rana de bronce, el molino y los dos puentes.
// Aquí están también las medidas que usa la física del tejo (js/tejo.js).
// Coordenadas: el jugador mira hacia -z; "lz" positivo = hacia el jugador (parte delantera de la mesa).

const MESA = { x: 0, z: -3.5, half: 0.275, top: 0.85 };   // cubierta de 55 × 55 cm a 85 cm del suelo
const HOLE_R = 0.046;                                      // radio de los agujeros (el tejo mide 6 cm)
const POINTS = { rana: 50, molino: 25, puente: 10, agujero: 5 };
const HOLES = [
  { type: 'molino',  lx: 0,     lz: 0.15 },   // delante de la rana
  { type: 'puente',  lx: -0.17, lz: 0.17 },   // esquinas delanteras
  { type: 'puente',  lx: 0.17,  lz: 0.17 },
  { type: 'agujero', lx: -0.17, lz: -0.01 },  // a los lados de la rana
  { type: 'agujero', lx: 0.17,  lz: -0.01 },
  { type: 'agujero', lx: -0.17, lz: -0.19 },  // atrás
  { type: 'agujero', lx: 0,     lz: -0.19 },
  { type: 'agujero', lx: 0.17,  lz: -0.19 },
].map(h => ({ ...h, x: MESA.x + h.lx, z: MESA.z + h.lz, r: HOLE_R }));

// Rana (centro, un poco hacia atrás). Boca: una abertura elíptica mirando al jugador.
const FROG = { x: MESA.x, z: MESA.z - 0.035 };
const MOUTH = { x: FROG.x, y: MESA.top + 0.13, z: FROG.z + 0.062, hw: 0.033, hh: 0.024 };
const FROG_SPHERES = [   // para los choques del tejo con la rana
  { c: new V3(FROG.x, MESA.top + 0.14, FROG.z + 0.005), r: 0.05 },     // cabeza
  { c: new V3(FROG.x, MESA.top + 0.055, FROG.z - 0.005), r: 0.068 },   // cuerpo
];
// Molino: cuatro aspas que giran sobre su agujero. Puente: tapa la parte de atrás del agujero.
const MOLINO_H = 0.04;           // alto de las aspas
const PUENTE = { y: MESA.top + 0.045, hw: 0.055, zBack: -0.05, zFront: 0.008 };   // tablero sobre el agujero (z relativo al agujero)
let molinoAngle = 0, molinoSpin = 2.2;   // rad y rad/s (gira solo y más rápido cuando le pega un tejo)
// Barandas: paredes bajas a los costados y atrás (el frente queda abierto). El tejo largo rebota en la de atrás.
// Cada una es una caja (mín/máx en x, y, z, en metros del mundo) que también usa la física.
const WALL_T = 0.015, WALL_H_BACK = 0.10, WALL_H_SIDE = 0.08;
const WALLS = [
  { x0: MESA.x - MESA.half, x1: MESA.x + MESA.half, z0: MESA.z - MESA.half, z1: MESA.z - MESA.half + WALL_T, h: WALL_H_BACK },   // atrás
  { x0: MESA.x - MESA.half, x1: MESA.x - MESA.half + WALL_T, z0: MESA.z - MESA.half, z1: MESA.z + MESA.half, h: WALL_H_SIDE },   // izquierda
  { x0: MESA.x + MESA.half - WALL_T, x1: MESA.x + MESA.half, z0: MESA.z - MESA.half, z1: MESA.z + MESA.half, h: WALL_H_SIDE },   // derecha
].map(w => ({ ...w, y0: MESA.top, y1: MESA.top + w.h }));

// ---------- Materiales ----------
const woodTop = 0xb07a47, woodSide = 0x8e5b31;
const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a23a, metalness: 0.8, roughness: 0.3 });
const frogMat = new THREE.MeshStandardMaterial({ color: 0x4f9a3a, metalness: 0.55, roughness: 0.35 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x140d08, roughness: 1 });

// ---------- Cubierta con agujeros y números pintados ----------
// La textura usa las coordenadas de la figura (metros): u = x/0.55 + 0.5. En el canvas, abajo = hacia el jugador.
const TOP_PX = 512, S = MESA.half * 2;
const topTex = canvasTex(TOP_PX, TOP_PX, (g, w, h) => {
  g.fillStyle = '#b5804c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {   // vetas de la madera
    g.strokeStyle = `rgba(110,65,30,${0.08 + Math.random() * 0.15})`; g.lineWidth = 1 + Math.random() * 2;
    const y = Math.random() * h; g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 60 + i) * 4);
    g.stroke();
  }
  g.strokeStyle = 'rgba(70,40,15,0.6)'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  const px = (lx, lz) => [(lx / S + 0.5) * w, (0.5 + lz / S) * h];
  g.font = 'bold 38px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const label = (txt, lx, lz, color = '#f6e7c8') => {
    const [x, y] = px(lx, lz);
    g.lineWidth = 5; g.strokeStyle = 'rgba(60,30,10,0.7)'; g.strokeText(txt, x, y); g.fillStyle = color; g.fillText(txt, x, y);
  };
  for (const hl of HOLES) label(String(POINTS[hl.type]), hl.lx, hl.lz + (hl.lz < -0.1 ? -0.07 : 0.072));
  label('50', 0, 0.072, '#ffd23f');
}, 0);
topTex.wrapS = topTex.wrapT = THREE.RepeatWrapping;
topTex.repeat.set(1 / S, 1 / S);
topTex.offset.set(0.5, 0.5);

const mesaGroup = new THREE.Group();
scene.add(mesaGroup);
{
  const shape = new THREE.Shape();
  shape.moveTo(-MESA.half, -MESA.half); shape.lineTo(MESA.half, -MESA.half);
  shape.lineTo(MESA.half, MESA.half); shape.lineTo(-MESA.half, MESA.half); shape.closePath();
  for (const hl of HOLES) {   // la figura se acuesta con rotateX(-90°): su "y" queda como -lz
    const p = new THREE.Path(); p.absarc(hl.lx, -hl.lz, hl.r, 0, Math.PI * 2, true); shape.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false, curveSegments: 28 });
  geo.rotateX(-Math.PI / 2);
  const topBoard = new THREE.Mesh(geo, [
    new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.75 }),   // caras de arriba y abajo
    new THREE.MeshStandardMaterial({ color: woodSide, roughness: 0.8 }),   // cantos
  ]);
  topBoard.position.set(MESA.x, MESA.top - 0.025, MESA.z);
  topBoard.castShadow = topBoard.receiveShadow = true;
  mesaGroup.add(topBoard);

  // Interior oscuro (se ve por los agujeros)
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(S - 0.02, S - 0.02), darkMat);
  inside.rotation.x = -Math.PI / 2;
  inside.position.set(MESA.x, MESA.top - 0.1, MESA.z);
  mesaGroup.add(inside);

  // Costados del cajón; el frente lleva los cajones con los puntajes pintados
  const frontTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#8e5b31'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(50,25,10,0.7)'; g.lineWidth = 8;
    const rows = [['5', '5', '5'], ['5', '50', '5'], ['10', '25', '10']];
    rows.forEach((row, r) => row.forEach((txt, c) => {
      const x = 30 + c * 155, y = 30 + r * 120;
      g.strokeRect(x, y, 140, 105);
      g.fillStyle = txt === '50' ? '#ffd23f' : '#f6e7c8'; g.font = 'bold 54px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x + 70, y + 54);
    }));
    g.fillStyle = 'rgba(40,20,8,0.5)'; g.fillRect(0, 400, w, 112);
  });
  const sideMat = new THREE.MeshStandardMaterial({ color: woodSide, roughness: 0.85 });
  const H = MESA.top - 0.025;
  const panels = [
    { w: S, d: 0.02, x: 0, z: MESA.half - 0.01, mat: new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.85 }) },
    { w: S, d: 0.02, x: 0, z: -MESA.half + 0.01, mat: sideMat },
    { w: 0.02, d: S, x: -MESA.half + 0.01, z: 0, mat: sideMat },
    { w: 0.02, d: S, x: MESA.half - 0.01, z: 0, mat: sideMat },
  ];
  for (const p of panels) {
    const mats = [sideMat, sideMat, sideMat, sideMat, p.mat, sideMat];   // la cara +z del frente lleva la textura
    const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, H, p.d), p === panels[0] ? mats : sideMat);
    m.position.set(MESA.x + p.x, H / 2, MESA.z + p.z);
    m.castShadow = m.receiveShadow = true;
    mesaGroup.add(m);
  }
  // Barandas de madera
  const wallMat = new THREE.MeshStandardMaterial({ color: woodSide, roughness: 0.8 });
  for (const w of WALLS) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w.x1 - w.x0, w.y1 - w.y0, w.z1 - w.z0), wallMat);
    m.position.set((w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2, (w.z0 + w.z1) / 2);
    m.castShadow = m.receiveShadow = true;
    mesaGroup.add(m);
  }
  // Aros de bronce alrededor de los agujeros
  const ringGeo = new THREE.RingGeometry(HOLE_R, HOLE_R + 0.007, 32);
  for (const hl of HOLES) {
    const ring = new THREE.Mesh(ringGeo, brassMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(hl.x, MESA.top + 0.0008, hl.z);
    mesaGroup.add(ring);
  }
}

// ---------- La rana ----------
const frog = new THREE.Group();
frog.position.set(FROG.x, MESA.top, FROG.z);
{
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = true; frog.add(m); return m;
  };
  add(new THREE.SphereGeometry(0.068, 24, 18), frogMat, 0, 0.055, -0.005, 1.05, 0.82, 1.05);   // cuerpo
  add(new THREE.SphereGeometry(0.05, 24, 18), frogMat, 0, 0.14, 0.005);                         // cabeza
  // Boca abierta: hueco oscuro con labios
  add(new THREE.CircleGeometry(1, 28), darkMat, 0, 0.13, 0.058, MOUTH.hw, MOUTH.hh, 1);
  add(new THREE.TorusGeometry(1, 0.17, 8, 28), new THREE.MeshStandardMaterial({ color: 0xb83a2a, metalness: 0.4, roughness: 0.4 }),
    0, 0.13, 0.058, MOUTH.hw, MOUTH.hh, 0.03);
  // Ojos
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xf2f2e8, roughness: 0.3 });
  const eyeB = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 });
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.017, 14, 10), frogMat, s * 0.026, 0.182, 0.012);
    add(new THREE.SphereGeometry(0.012, 12, 10), eyeW, s * 0.027, 0.186, 0.024);
    add(new THREE.SphereGeometry(0.0065, 10, 8), eyeB, s * 0.027, 0.187, 0.034);
    // Patas delanteras y traseras
    add(new THREE.CylinderGeometry(0.009, 0.011, 0.07, 8), frogMat, s * 0.04, 0.035, 0.045).rotation.z = s * 0.25;
    add(new THREE.SphereGeometry(0.035, 14, 10), frogMat, s * 0.06, 0.025, -0.03, 0.7, 0.55, 1.3);
  }
}
mesaGroup.add(frog);

// ---------- Molino ----------
const molino = new THREE.Group();
{
  const hl = HOLES[0];
  molino.position.set(hl.x, MESA.top, hl.z);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, MOLINO_H + 0.01, 8), brassMat);
  post.position.y = (MOLINO_H + 0.01) / 2;
  molino.add(post);
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group(); pivot.rotation.y = i * Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(HOLE_R - 0.004, MOLINO_H * 0.8, 0.005), brassMat);
    blade.position.set((HOLE_R - 0.004) / 2, MOLINO_H * 0.55, 0);
    blade.castShadow = true;
    pivot.add(blade); molino.add(pivot);
  }
}
mesaGroup.add(molino);

// ---------- Puentes ----------
for (const hl of HOLES.filter(h => h.type === 'puente')) {
  const depth = PUENTE.zFront - PUENTE.zBack, zc = hl.z + (PUENTE.zFront + PUENTE.zBack) / 2;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(PUENTE.hw * 2, 0.008, depth), brassMat);
  deck.position.set(hl.x, PUENTE.y, zc);
  deck.castShadow = true;
  mesaGroup.add(deck);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.008, PUENTE.y - MESA.top, depth), brassMat);
    leg.position.set(hl.x + s * (PUENTE.hw - 0.004), (PUENTE.y + MESA.top) / 2, zc);
    mesaGroup.add(leg);
  }
}

function updateMesa(dt) {
  molinoSpin += (2.2 - molinoSpin) * Math.min(1, dt * 0.8);   // vuelve de a poco a su giro normal
  molinoAngle = (molinoAngle + molinoSpin * dt) % (Math.PI * 2);
  molino.rotation.y = molinoAngle;
}
