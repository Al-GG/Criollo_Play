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
// Patas: también chocan (calzan con el dibujo de la rana). Son de metal y con cantos: rebotan más (e).
for (const s of [-1, 1]) {
  FROG_SPHERES.push(
    { c: new V3(FROG.x + s * 0.068, MESA.top + 0.034, FROG.z - 0.045), r: 0.03, e: 0.5 },    // muslo (atrás)
    { c: new V3(FROG.x + s * 0.074, MESA.top + 0.03, FROG.z - 0.002), r: 0.027, e: 0.5 },    // muslo (adelante)
    { c: new V3(FROG.x + s * 0.088, MESA.top + 0.016, FROG.z + 0.022), r: 0.017, e: 0.5 },   // pierna
    { c: new V3(FROG.x + s * 0.092, MESA.top - 0.012, FROG.z + 0.058), r: 0.022, e: 0.55 },  // pie (casi plano)
    { c: new V3(FROG.x + s * 0.052, MESA.top - 0.01, FROG.z + 0.074), r: 0.018, e: 0.55 },   // mano
  );
}
// Brazos delanteros: cilindros de punta redonda (cápsulas) del hombro a la mano
const FROG_CAPSULES = [-1, 1].map(s => ({
  a: new V3(FROG.x + s * 0.04, MESA.top + 0.088, FROG.z + 0.036),
  b: new V3(FROG.x + s * 0.05, MESA.top + 0.012, FROG.z + 0.062), r: 0.011, e: 0.5,
}));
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
// Bronce con pátina verde y manchas, como las ranas de fierro de las fondas
const frogTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#4b8a3a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {   // manchas oscuras
    const r = 5 + Math.random() * 14; g.fillStyle = `rgba(34,66,28,${0.18 + Math.random() * 0.22})`;
    g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, r, r * (0.6 + Math.random() * 0.6), Math.random() * 3, 0, 7); g.fill();
  }
  for (let i = 0; i < 260; i++) {   // verdín claro y brillos de bronce
    g.fillStyle = Math.random() < 0.7 ? 'rgba(130,185,110,0.35)' : 'rgba(190,150,70,0.45)';
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
});
const frogMat = new THREE.MeshStandardMaterial({ map: frogTex, metalness: 0.55, roughness: 0.42 });
const bellyMat = new THREE.MeshStandardMaterial({ color: 0xc8b46a, metalness: 0.7, roughness: 0.3 });   // bronce gastado
const darkMat = new THREE.MeshStandardMaterial({ color: 0x140d08, roughness: 1 });

// ---------- Cubierta con agujeros y números pintados ----------
// La textura usa las coordenadas de la figura (metros): u = x/0.55 + 0.5. En el canvas, abajo = hacia el jugador.
// Volantín dieciochero del logo de Criollo Play, dibujado a mano en un canvas (mismas formas que
// ../volantines/img/volantin.svg; no se carga el archivo porque con doble click el navegador no deja usarlo en 3D)
function drawKiteLogo(g, cx, cy, size) {
  const k = size / 64;
  g.save(); g.translate(cx - 32 * k, cy - 32 * k); g.scale(k, k);
  const poly = (pts, color) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = color; g.fill(); };
  g.lineWidth = 1.6; g.strokeStyle = '#333';   // cola con amarras
  g.beginPath(); g.moveTo(32, 52); g.quadraticCurveTo(26, 56, 30, 59); g.quadraticCurveTo(34, 62, 40, 60); g.stroke();
  poly([[27, 54], [30, 56], [27, 58]], '#d52b1e'); poly([[35, 58], [38, 57], [37, 60]], '#d52b1e'); poly([[29, 56], [31.5, 58], [28.5, 59.5]], '#0039a6');
  poly([[32, 3], [8, 26], [32, 26]], '#0039a6');
  poly([[32, 3], [56, 26], [32, 26]], '#ffffff');
  poly([[8, 26], [56, 26], [32, 52]], '#d52b1e');
  poly([[23, 14.5], [24.06, 17.54], [27.28, 17.61], [24.71, 19.56], [25.65, 22.64], [23, 20.8], [20.35, 22.64], [21.29, 19.56], [18.72, 17.61], [21.94, 17.54]], '#ffffff');
  g.lineWidth = 1.2; g.strokeStyle = '#5a3d1e';   // varillas
  g.beginPath(); g.moveTo(32, 3); g.lineTo(32, 52); g.moveTo(8, 26); g.quadraticCurveTo(32, 18, 56, 26); g.stroke();
  g.lineWidth = 2; g.strokeStyle = '#222'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(32, 3); g.lineTo(56, 26); g.lineTo(32, 52); g.lineTo(8, 26); g.closePath(); g.stroke();
  g.restore();
}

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
}, 0);   // sin números: los puntajes flotan sobre cada agujero (ver más abajo)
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

  // Costados del cajón; el frente lleva el logo de Criollo Play pintado.
  // (El frente mide 55 × 82 cm: la textura es de 512 × 768 para que no se deforme.)
  const frontTex = canvasTex(512, 768, (g, w, h) => {
    g.fillStyle = '#8e5b31'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {   // vetas verticales
      g.strokeStyle = `rgba(70,40,15,${0.06 + Math.random() * 0.12})`; g.lineWidth = 1 + Math.random() * 2;
      const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= h; y += 40) g.lineTo(x + Math.sin(y / 70 + i) * 4, y);
      g.stroke();
    }
    g.strokeStyle = 'rgba(50,25,10,0.7)'; g.lineWidth = 9; g.strokeRect(22, 16, w - 44, 290);   // el logo va arriba: es lo que se ve
    drawKiteLogo(g, w / 2, 98, 140);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 78px system-ui, sans-serif';
    g.lineWidth = 8; g.strokeStyle = 'rgba(40,20,8,0.75)';
    const cw = g.measureText('Criollo ').width, pw = g.measureText('Play').width, x0 = w / 2 - (cw + pw) / 2;
    g.textAlign = 'left';
    g.strokeText('Criollo ', x0, 212); g.fillStyle = '#f6efe0'; g.fillText('Criollo ', x0, 212);
    g.strokeText('Play', x0 + cw, 212); g.fillStyle = '#ffd23f'; g.fillText('Play', x0 + cw, 212);
    g.textAlign = 'center'; g.font = '600 30px system-ui, sans-serif'; g.fillStyle = 'rgba(246,239,224,0.85)';
    g.fillText('Juego de la rana', w / 2, 268);
    g.fillStyle = 'rgba(40,20,8,0.5)'; g.fillRect(0, h - 90, w, 90);   // zócalo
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
// Rana de bronce sentada, con la boca bien abierta mirando al jugador. Las medidas de la boca (MOUTH) y las
// esferas de choque (FROG_SPHERES) son las de la física: el modelo se hizo alrededor de ellas.
const frog = new THREE.Group();          // se mueve entera cuando se traga un tejo
const frogParts = { eyes: [], sac: null };
frog.position.set(FROG.x, MESA.top, FROG.z);
{
  const sph = (r, seg = 24) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = frog) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = true; parent.add(m); return m;
  };
  // Une dos puntos con un cilindro (para las patas)
  const limb = (a, b, r0, r1, mat) => {
    const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 10), mat);
    m.position.copy(A).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    m.castShadow = true; frog.add(m); return m;
  };
  const toes = (x, y, z, dir) => {   // tres deditos redondos en la punta de la pata
    for (const k of [-1, 0, 1]) add(sph(0.0068, 10), frogMat, x + k * 0.011 * dir + dir * 0.004 * Math.abs(k), y, z + (k === 0 ? 0.004 : 0), 1, 0.7, 1.2);
  };

  // Cuerpo sentado (inclinado hacia adelante) y panza de bronce gastado
  add(sph(1, 48), frogMat, 0, 0.058, -0.014, 0.076, 0.062, 0.08).rotation.x = -0.32;
  add(sph(1, 48), bellyMat, 0, 0.068, 0.036, 0.05, 0.05, 0.032).rotation.x = -0.3;
  // Cabeza ancha y aplanada
  add(sph(1, 48), frogMat, 0, 0.14, 0.004, 0.064, 0.05, 0.056);
  // Buche (debajo de la boca): respira de a poco
  frogParts.sac = add(sph(1, 32), bellyMat, 0, 0.094, 0.03, 0.036, 0.022, 0.026);   // queda detrás del labio de abajo

  // Boca abierta: el fondo se pinta con degradado (garganta oscura, paladar rojizo y lengua) para que se vea hondo
  const mouthTex = canvasTex(128, 96, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * 0.45, 4, w / 2, h / 2, w * 0.55);
    gr.addColorStop(0, '#050202'); gr.addColorStop(0.55, '#1c0806'); gr.addColorStop(1, '#5a1812');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b8505a'; g.beginPath(); g.ellipse(w / 2, h * 0.86, w * 0.3, h * 0.2, 0, Math.PI, 0); g.fill();   // lengua
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(w / 2 - 1, h * 0.7, 2, h * 0.2);
  });
  add(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ map: mouthTex }), 0, MOUTH.y - MESA.top, 0.0605, MOUTH.hw, MOUTH.hh, 1);
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x8a3424, metalness: 0.55, roughness: 0.4 });
  add(new THREE.TorusGeometry(1, 0.12, 10, 40), lipMat, 0, MOUTH.y - MESA.top, 0.0605, MOUTH.hw * 1.06, MOUTH.hh * 1.08, 0.03);
  // Fosas nasales
  for (const s of [-1, 1]) add(sph(0.0028, 8), darkMat, s * 0.012, 0.172, 0.05);

  // Ojos saltones: párpado verde, ojo dorado y pupila horizontal (pestañean)
  const irisMat = new THREE.MeshStandardMaterial({ color: 0xe0b83a, metalness: 0.6, roughness: 0.25 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.15 });
  for (const s of [-1, 1]) {
    add(sph(0.023), frogMat, s * 0.034, 0.176, -0.004);
    const eye = new THREE.Group(); eye.position.set(s * 0.036, 0.182, 0.006); frog.add(eye);
    add(sph(0.0175), irisMat, 0, 0, 0, 1, 1, 1, eye);
    add(sph(1, 14), pupilMat, s * 0.0015, 0.001, 0.0163, 0.0078, 0.0032, 0.0022, eye);
    frogParts.eyes.push(eye);
  }

  // Patas traseras dobladas a los lados (muslo, pierna y pie con dedos)
  for (const s of [-1, 1]) {
    add(sph(1), frogMat, s * 0.07, 0.034, -0.022, 0.033, 0.031, 0.054).rotation.y = s * 0.35;
    add(sph(1), frogMat, s * 0.088, 0.016, 0.022, 0.018, 0.016, 0.045).rotation.y = -s * 0.3;
    add(sph(1), frogMat, s * 0.092, 0.005, 0.054, 0.022, 0.006, 0.028);
    toes(s * 0.092, 0.005, 0.078, s);
  }
  // Patas delanteras apoyadas en la mesa
  for (const s of [-1, 1]) {
    limb([s * 0.04, 0.088, 0.036], [s * 0.05, 0.012, 0.062], 0.012, 0.009, frogMat);
    add(sph(1), frogMat, s * 0.052, 0.006, 0.07, 0.017, 0.006, 0.018);
    toes(s * 0.052, 0.006, 0.086, s);
  }
}
mesaGroup.add(frog);

// Animación de la rana: respira, pestañea, y se traga el tejo con un saltito cuando le embocan
let frogT = 0, frogBlink = 3, frogGulpT = -1;
function frogGulp() { frogGulpT = 0; }
function updateFrog(dt) {
  frogT += dt;
  frogParts.sac.scale.set(0.036, 0.022, 0.026).multiplyScalar(1 + 0.08 * Math.sin(frogT * 2.4));
  frogBlink -= dt;
  const closed = frogBlink < 0 && frogBlink > -0.14;
  if (frogBlink <= -0.14) frogBlink = 2.5 + Math.random() * 4;
  for (const e of frogParts.eyes) e.scale.y += ((closed ? 0.12 : 1) - e.scale.y) * Math.min(1, dt * 30);
  if (frogGulpT >= 0) {
    frogGulpT += dt / 0.6;
    const p = Math.min(1, frogGulpT);
    frog.position.y = MESA.top + 0.014 * Math.sin(p * Math.PI);
    const sq = 0.07 * Math.sin(p * Math.PI * 2) * (1 - p);
    frog.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);
    frogParts.sac.scale.multiplyScalar(1 + 0.5 * Math.sin(p * Math.PI));   // se le infla el buche
    if (p >= 1) { frogGulpT = -1; frog.position.y = MESA.top; frog.scale.set(1, 1, 1); }
  }
}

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

// ---------- Puntajes flotando sobre cada agujero ----------
// Números semitransparentes que siempre miran a la cámara (sprites). No chocan con nada.
const LABEL_H = 0.05;   // alto del número (m)
const labelTex = {};
function pointsLabel(txt, gold) {
  const key = txt + (gold ? 'g' : '');
  if (!labelTex[key]) labelTex[key] = canvasTex(128, 96, (g, w, h) => {
    g.font = '800 76px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 9; g.strokeStyle = 'rgba(30,15,5,0.8)'; g.strokeText(txt, w / 2, h / 2 + 4);
    g.fillStyle = gold ? '#ffd23f' : '#ffffff'; g.fillText(txt, w / 2, h / 2 + 4);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex[key], transparent: true, opacity: gold ? 0.75 : 0.6, depthWrite: false }));
  sp.scale.set(LABEL_H * 128 / 96, LABEL_H, 1);
  sp.renderOrder = 10;
  return sp;
}
for (const hl of HOLES) {
  const sp = pointsLabel(String(POINTS[hl.type]));
  // Sobre las aspas del molino y el tablero de los puentes; el de atrás al centro, más alto para que asome tras la rana
  sp.position.set(hl.x, MESA.top + (hl.lx === 0 && hl.lz < -0.1 ? 0.2 : 0.09), hl.z);
  mesaGroup.add(sp);
}
{
  const sp = pointsLabel(String(POINTS.rana), true);
  sp.position.set(FROG.x, MESA.top + 0.3, FROG.z);   // sobre la cabeza de la rana
  sp.scale.multiplyScalar(1.25);
  mesaGroup.add(sp);
}

function updateMesa(dt) {
  molinoSpin += (2.2 - molinoSpin) * Math.min(1, dt * 0.8);   // vuelve de a poco a su giro normal
  molinoAngle = (molinoAngle + molinoSpin * dt) % (Math.PI * 2);
  molino.rotation.y = molinoAngle;
  updateFrog(dt);
}
