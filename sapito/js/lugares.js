'use strict';
// Lugares: arma el escenario que tocó (ESC_KEY, ver js/escena.js): fonda, patio de campo, caleta o Chiloé.
// De noche (HORA_KEY) se agregan farol y guirnaldas de ampolletas en cualquier lugar (addNightLights).
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// Desde la raya, detrás de la mesa se ve el suelo y el fondo hasta unos 2 m de alto: los detalles importantes van ahí.
// Lo que se mueve se agrega a AMBIENTE (funciones (t, dt) que se llaman en cada cuadro).

const rnd = (a, b) => a + Math.random() * (b - a);
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
function put(mesh, x, y, z, shadow = true) {
  mesh.position.set(x, y, z);
  if (shadow) mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// ---------- Piezas que comparten los lugares ----------
// Pasto en 3D: matas de hojas finitas (base oscura, punta clara) que se mecen con el viento
function makeGrass(where, max, hue = 0.24, light = 0.42) {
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
  const spots = [];
  for (let n = 0; n < max * 3 && spots.length < max; n++) { const s = where(); if (s) spots.push(s); }
  const grass = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), tint = new THREE.Color();
  spots.forEach(([x, z], i) => {
    q.setFromAxisAngle(new V3(0, 1, 0), Math.random() * Math.PI * 2);
    const s = 0.8 + Math.random() * 0.5;
    sc.set(s, s * (0.75 + Math.random() * 0.45), s);
    m.compose(new V3(x, 0, z), q, sc);
    grass.setMatrixAt(i, m);
    grass.setColorAt(i, tint.setHSL(hue + Math.random() * 0.05, 0.5, light + Math.random() * 0.16));
  });
  grass.frustumCulled = false;
  scene.add(grass);
}
// Pasto alrededor de la cancha y tapando su borde recto
function grassAroundLane(max = 6500) {
  makeGrass(() => { const x = rnd(-7.5, 7.5), z = rnd(-7.8, 1.8); return inLane(x, z) ? null : [x, z]; }, max);
  makeGrass(() => {
    if (Math.random() < 0.75) { const s = Math.random() < 0.5 ? -1 : 1; return [s * (LANE.hw - 0.08 + Math.random() * 0.16), rnd(LANE.z1, LANE.z0)]; }
    return [rnd(-LANE.hw - 0.05, LANE.hw + 0.05), LANE.z1 + 0.1 - Math.random() * 0.18];
  }, 1200);
}
// Arbustos: bolitas de hojas que se mecen; algunos con florcitas
function makeBushes(list) {
  const greens = [0x3f6b2a, 0x4d7d31, 0x5b8c36, 0x3b6230, 0x6a9640];
  const leafGeo = new THREE.IcosahedronGeometry(1, 2), flowerGeo = new THREE.SphereGeometry(1, 8, 6);
  const flowerMats = [0xd52b1e, 0xf4d03f, 0xffffff].map(c => new THREE.MeshLambertMaterial({ color: c }));
  const leafMats = greens.map(c => windMaterial(new THREE.MeshLambertMaterial({ color: c }), 0.06, 0));
  const bushes = list.map(([x, z, size, flores], i) => {
    const bush = new THREE.Group();
    bush.position.set(x, 0, z);
    const blobs = 5 + Math.floor(Math.random() * 4);
    for (let b = 0; b < blobs; b++) {
      const leaf = new THREE.Mesh(leafGeo, leafMats[Math.floor(Math.random() * leafMats.length)]);
      const r = size * (0.55 + Math.random() * 0.45);
      leaf.scale.set(r, r * (0.8 + Math.random() * 0.3), r);
      leaf.position.set((Math.random() - 0.5) * size * 1.3, size * (0.55 + Math.random() * 0.9), (Math.random() - 0.5) * size * 0.8);
      leaf.castShadow = true;
      bush.add(leaf);
    }
    if (flores) for (let f = 0; f < 6; f++) {
      const fl = new THREE.Mesh(flowerGeo, flowerMats[(i + f) % flowerMats.length]);
      fl.scale.setScalar(0.022);
      const a = Math.random() * Math.PI * 2;
      fl.position.set(Math.cos(a) * size * 0.75, size * (0.7 + Math.random() * 0.8), Math.abs(Math.sin(a)) * size * 0.55 + 0.05);
      bush.add(fl);
    }
    bush.userData = { ph: Math.random() * 6.28, f: 0.7 + Math.random() * 0.5 };
    scene.add(bush);
    return bush;
  });
  AMBIENTE.push(t => {
    for (const b of bushes) {   // cada arbusto se balancea entero un poquito, a su ritmo
      const r = 0.55 + 0.45 * Math.sin(t * 0.45 + b.position.x * 0.18 - b.position.z * 0.12);
      b.rotation.z = Math.sin(t * b.userData.f + b.userData.ph) * 0.035 * r;
      b.rotation.x = Math.cos(t * b.userData.f * 0.8 + b.userData.ph) * 0.015 * r;
    }
  });
}
const rowOfBushes = (z, n = 16, x0 = -4.2, paso = 0.56) =>
  makeBushes(Array.from({ length: n }, (_, i) => [x0 + i * paso + rnd(-0.12, 0.12), z + rnd(-0.18, 0.18), rnd(0.2, 0.32), i % 3 !== 1]));
// Banderines tricolores colgando entre dos puntos (cada "tramo" se cuelga como una guirnalda)
const banderinGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.09, 0, 0, 0.09, 0, 0, 0, -0.2, 0], 3));
banderinGeo.computeVertexNormals();
const banderinMats = [0xd52b1e, 0xffffff, 0x0039a6].map(c => new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 }));
function makeBanderines(x0, x1, y, z, tramo, sag = 0.28, n = 34) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + (i / (n - 1)) * (x1 - x0);
    const b = new THREE.Mesh(banderinGeo, banderinMats[i % 3]);
    b.position.set(x, y - Math.sin((((x - x0) % tramo) / tramo) * Math.PI) * sag, z);
    b.userData.phase = Math.random() * 6;
    scene.add(b); list.push(b);
  }
  AMBIENTE.push(t => { for (const b of list) b.rotation.x = Math.sin(t * 2 + b.userData.phase) * 0.25; });
}
// Bandera chilena flameando en su mástil
function makeFlag(x, z, h = 4) {
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, h, 8), std(0xdddddd, { metalness: 0.6, roughness: 0.4 })), x, h / 2, z);
  const geo = new THREE.PlaneGeometry(1.2, 0.8, 12, 1), base = geo.attributes.position.array.slice();
  const flag = put(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 })), x + 0.6, h - 0.45, z, false);
  AMBIENTE.push(t => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = base[i * 3] + 0.6; p.array[i * 3 + 2] = Math.sin(t * 3 + u * 4) * 0.08 * u; }
    p.needsUpdate = true; geo.computeVertexNormals();
  });
  return flag;
}
function hills(color = 0x7fa36a, z = -30) {
  const mat = std(color, { roughness: 1, flatShading: true });
  for (let i = 0; i < 7; i++) put(new THREE.Mesh(new THREE.ConeGeometry(rnd(6, 11), rnd(4, 8), 7), mat), -24 + i * 8 + rnd(0, 3), 1.5, z - rnd(0, 8), false);
}

// ---------- Ramada de fonda ----------
const RAMADA_Z = -7.2;
function buildRamada() {
  const wood = std(0x7a5232, { roughness: 0.9 });
  for (const x of [-3.6, -1.2, 1.2, 3.6]) put(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.7, 8), wood), x, 1.35, RAMADA_Z);
  const leafMats = [0x4f7a2c, 0x5d8a34, 0x6e9a3c, 0x8a8a3a].map(c => std(c, { roughness: 1, flatShading: true }));
  const leafGeo = new THREE.IcosahedronGeometry(0.45, 0);
  for (let i = 0; i < 70; i++) {   // techo de ramas
    const m = put(new THREE.Mesh(leafGeo, leafMats[i % leafMats.length]), rnd(-4.2, 4.2), rnd(2.75, 3), RAMADA_Z + rnd(-0.9, 0.7), false);
    m.scale.set(rnd(1, 2), rnd(0.35, 0.55), rnd(1, 1.6)); m.rotation.y = Math.random() * 3;
  }
  const panelTex = canvasTex(256, 128, (g, w, h) => {   // pared de coligüe
    for (let x = 0; x < w; x += 8) {
      const v = 170 + Math.random() * 40 | 0;
      g.fillStyle = `rgb(${v},${v - 30},${v - 90})`; g.fillRect(x, 0, 7, h);
      g.fillStyle = 'rgba(90,60,30,0.5)'; g.fillRect(x + 7, 0, 1, h);
    }
    g.fillStyle = 'rgba(90,60,30,0.6)'; g.fillRect(0, h * 0.3, w, 3); g.fillRect(0, h * 0.7, w, 3);
  });
  put(new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.7), new THREE.MeshStandardMaterial({ map: panelTex, roughness: 1 })), 0, 1.35, RAMADA_Z - 0.9, false);
  makeBanderines(-3.6, 3.6, 2.45, RAMADA_Z + 0.05, 2.4);
  makeBanderines(-3.6, 3.6, 2.55, RAMADA_Z + 0.9, 2.4);
  makeFlag(-4.6, RAMADA_Z + 0.6);
}

// ---------- Fonda ----------
function buildFonda() {
  buildRamada();
  hills();
  grassAroundLane();
  rowOfBushes(-6.95);
}

// ---------- De noche (en cualquier lugar): farol sobre la mesa, faroles y guirnaldas de ampolletas ----------
// conRamada: en la fonda, además cuelgan guirnaldas altas de la ramada.
function addNightLights(conRamada) {
  // Farol junto a la mesa (fuera de cámara): la luz principal de la noche
  const farol = new THREE.PointLight(0xffc27a, 12, 14, 2);
  farol.position.set(1.3, 2.3, -2.7);
  scene.add(farol);
  const relleno = new THREE.PointLight(0xffb070, 4, 10, 2);   // luz suave de las guirnaldas sobre el fondo
  relleno.position.set(0, 1.9, -5.8);
  scene.add(relleno);
  // Postes con farolitos al fondo
  const poste = std(0x3a2a1c);
  const vidrio = new THREE.MeshBasicMaterial({ color: 0xffd08a });
  for (const x of [-2.4, 2.4]) {
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.7, 8), poste), x, 0.85, -6.3);
    put(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), vidrio), x, 1.8, -6.3, false);
    put(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.1, 4), poste), x, 1.96, -6.3, false).rotation.y = Math.PI / 4;
  }
  // Guirnaldas de ampolletas de colores (bajas, para que se vean desde la raya)
  const colores = [0xfff1c0, 0xff6b5a, 0xffd34d, 0x7fb2ff, 0xfff1c0];
  const bulbGeo = new THREE.SphereGeometry(0.028, 10, 8);
  const bulbs = [];
  // [alto, z, desde, hasta, largo de cada tramo, cuánto cuelga]. La baja (entre postecitos) se ve desde la raya.
  const lineas = [[0.64, -6.45, -3.6, 3.6, 2.4, 0.08]];   // baja: a ~1 m de alto ya no se ve desde la raya
  if (conRamada) lineas.push([1.75, -6.2, -4.2, 4.2, 1.4, 0.16], [1.55, -5.4, -3.4, 3.4, 1.4, 0.16]);
  for (const x of [-3.6, -1.2, 1.2, 3.6]) put(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.66, 6), poste), x, 0.33, -6.45);   // sin poste al medio: no tapa la rana
  for (const [y, z, x0, x1, tramo, sag] of lineas) {
    const n = Math.round((x1 - x0) / 0.24);
    for (let i = 0; i <= n; i++) {
      const x = x0 + (i / n) * (x1 - x0);
      const b = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: colores[i % colores.length] }));
      b.position.set(x, y - Math.sin((((x - x0) % tramo) / tramo) * Math.PI) * sag, z);
      b.userData.ph = Math.random() * 6; b.userData.c = new THREE.Color(colores[i % colores.length]);
      scene.add(b); bulbs.push(b);
    }
  }
  AMBIENTE.push(t => {
    farol.intensity = 12 + Math.sin(t * 7.3) * 0.4 + Math.sin(t * 13.1) * 0.3;   // llama que tirita un poco
    for (const b of bulbs) b.material.color.copy(b.userData.c).multiplyScalar(0.8 + 0.2 * Math.sin(t * 1.5 + b.userData.ph));
  });
}

// ---------- Patio de casa de campo: casa de adobe con corredor, parrón, horno de barro y gallinas ----------
function buildCampo() {
  // Casa de adobe encalada con su corredor de tejas
  const adobeTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#ece3d2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(150,130,100,${Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1 + Math.random() * 3); }
    const gr = g.createLinearGradient(0, h * 0.75, 0, h); gr.addColorStop(0, 'rgba(150,110,70,0)'); gr.addColorStop(1, 'rgba(150,110,70,0.55)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);   // la tierra salpicada abajo
    g.strokeStyle = 'rgba(120,100,80,0.35)';
    for (let i = 0; i < 10; i++) { let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += rnd(-12, 12); y += rnd(4, 14); g.lineTo(x, y); } g.stroke(); }
  });
  const CASA_Z = -8.8;
  put(new THREE.Mesh(new THREE.BoxGeometry(12, 2.9, 0.5), new THREE.MeshStandardMaterial({ map: adobeTex, roughness: 1 })), 0, 1.45, CASA_Z);
  const madera = std(0x6b4527), oscura = std(0x3b2414), verde = std(0x2f6b4a);
  put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.0, 0.06), oscura), -1.6, 1.0, CASA_Z + 0.26);   // puerta
  for (const x of [1.4, 3.8, -4.0]) {   // ventanas con postigos verdes
    put(new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.05), oscura), x, 1.5, CASA_Z + 0.26);
    for (const s of [-1, 1]) put(new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.0, 0.04), verde), x + s * 0.62, 1.5, CASA_Z + 0.29);
  }
  const tejaTex = canvasTex(256, 128, (g, w, h) => {
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) {
      const v = 160 + Math.random() * 40 | 0;
      g.fillStyle = `rgb(${v},${v * 0.45 | 0},${v * 0.3 | 0})`; g.beginPath(); g.ellipse(x + 16, y + 10, 16, 11, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(80,30,15,0.5)'; g.stroke();
    }
  });
  tejaTex.wrapS = tejaTex.wrapT = THREE.RepeatWrapping; tejaTex.repeat.set(6, 2);
  const techo = put(new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.08, 2.0), new THREE.MeshStandardMaterial({ map: tejaTex, roughness: 0.9 })), 0, 2.72, CASA_Z + 0.85);
  techo.rotation.x = 0.32;   // cae hacia el patio
  for (let x = -5.6; x <= 5.61; x += 1.6) {   // pilares del corredor
    put(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.45, 0.14), madera), x, 1.22, CASA_Z + 1.65);
    put(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.12), madera), x, 2.46, CASA_Z + 1.65);   // zapata
  }
  put(new THREE.Mesh(new THREE.BoxGeometry(12, 0.12, 0.14), madera), 0, 2.52, CASA_Z + 1.65);   // viga

  // Parrón: postes, alambres y un techo de hojas con racimos colgando (bajo, para que se vea desde la raya)
  for (const x of [-3.4, -2.2, 2.2, 3.4]) for (const z of [-5.5, -7.0]) put(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.05, 7), madera), x, 1.02, z);
  const hojaMats = [0x4f8a2e, 0x5f9a35, 0x3f7426, 0x6ea83e].map(c => windMaterial(new THREE.MeshLambertMaterial({ color: c }), 0.05, -1));
  const hojaGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 90; i++) {
    const m = put(new THREE.Mesh(hojaGeo, hojaMats[i % hojaMats.length]), rnd(-3.7, 3.7), rnd(2.0, 2.15), rnd(-7.3, -5.2), false);
    m.scale.set(rnd(0.25, 0.45), rnd(0.08, 0.14), rnd(0.25, 0.45)); m.castShadow = true;
  }
  const uvaMat = std(0x4a1f5c, { roughness: 0.4 }), uvaGeo = new THREE.SphereGeometry(0.022, 8, 6);
  for (let r = 0; r < 26; r++) {   // racimos: bolitas en forma de cono hacia abajo
    const g = new THREE.Group(); g.position.set(rnd(-3.4, 3.4), rnd(1.85, 1.98), rnd(-7.0, -5.5));
    for (let k = 0; k < 16; k++) { const lvl = Math.floor(k / 4), u = new THREE.Mesh(uvaGeo, uvaMat); u.position.set(rnd(-1, 1) * (0.05 - lvl * 0.01), -lvl * 0.035, rnd(-1, 1) * (0.05 - lvl * 0.01)); g.add(u); }
    scene.add(g);
  }

  // Horno de barro
  const barro = std(0xa86d45, { roughness: 1 });
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.4, 16), std(0x8a6a50)), -1.75, 0.2, -7.75);
  const domo = put(new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), barro), -1.75, 0.4, -7.75);
  domo.scale.y = 0.9;
  const boca = put(new THREE.Mesh(new THREE.CircleGeometry(0.17, 16, 0, Math.PI), std(0x1a0d06)), -1.75, 0.42, -7.22, false);
  boca.rotation.y = 0.15;
  // Barril y un banco de madera
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.7, 14), std(0x7a4a26)), 1.6, 0.35, -7.3);
  put(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 0.35), madera), 2.3, 0.45, -7.6);
  for (const s of [-1, 1]) put(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.45, 0.3), madera), 2.3 + s * 0.6, 0.22, -7.6);

  // Pasto ralo, solo en los bordes del patio
  makeGrass(() => { const x = rnd(-7.5, 7.5), z = rnd(-8.4, 1.8); return Math.abs(x) > 2.0 && Math.random() < 0.6 ? [x, z] : null; }, 1800, 0.22, 0.4);
  makeBushes([[-5.2, -8.2, 0.32, true], [5.0, -8.2, 0.3, true], [-4.6, -4.6, 0.26, false], [4.7, -5.0, 0.28, true]]);

  // Gallinas que caminan y picotean por el patio (a los lados de la cancha)
  const gallinas = [];
  const plumas = [0xf2efe6, 0x9a5a2a, 0x3b2a20, 0xc98b4a];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group(), pl = std(plumas[i % plumas.length]);
    const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), pl); cuerpo.scale.set(0.8, 0.85, 1.15); cuerpo.position.y = 0.2; g.add(cuerpo);
    const cola = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 8), pl); cola.position.set(0, 0.3, -0.13); cola.rotation.x = -0.9; g.add(cola);
    const cabeza = new THREE.Group(); cabeza.position.set(0, 0.32, 0.12); g.add(cabeza);
    cabeza.add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), pl));
    const pico = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 6), std(0xe8b030)); pico.rotation.x = Math.PI / 2; pico.position.z = 0.06; cabeza.add(pico);
    const cresta = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.06), std(0xd52b1e)); cresta.position.set(0, 0.055, 0.005); cabeza.add(cresta);
    for (const s of [-1, 1]) { const pata = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 5), std(0xe8b030)); pata.position.set(s * 0.04, 0.06, 0); g.add(pata); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const lado = i % 2 ? 1 : -1;
    g.position.set(lado * rnd(0.4, 1.9), 0, rnd(-7.6, -5.4));   // detrás de la mesa, a los lados: se ven desde la raya
    g.scale.setScalar(0.72);
    g.userData = { lado, cabeza, dest: null, pausa: rnd(0, 2), pica: 0, ph: Math.random() * 6 };
    scene.add(g); gallinas.push(g);
  }
  AMBIENTE.push((t, dt) => {
    for (const g of gallinas) {
      const u = g.userData;
      if (u.pausa > 0) {   // parada: picotea el suelo de vez en cuando
        u.pausa -= dt; u.pica += dt;
        u.cabeza.position.y = 0.32 - Math.max(0, Math.sin(u.pica * 9)) * 0.14;
        u.cabeza.position.z = 0.12 + Math.max(0, Math.sin(u.pica * 9)) * 0.05;
        if (u.pausa <= 0) u.dest = new V3(u.lado * rnd(0.4, 1.9), 0, rnd(-7.6, -5.4));
        continue;
      }
      const d = u.dest.clone().sub(g.position); d.y = 0;
      const dist = d.length();
      if (dist < 0.05) { u.pausa = rnd(1, 3.5); u.pica = 0; continue; }
      const ang = Math.atan2(d.x, d.z);
      g.rotation.y += Math.atan2(Math.sin(ang - g.rotation.y), Math.cos(ang - g.rotation.y)) * Math.min(1, dt * 6);
      g.position.addScaledVector(d.normalize(), Math.min(dist, dt * 0.35));
      g.position.y = Math.abs(Math.sin(t * 12 + u.ph)) * 0.011;   // saltito al caminar
      u.cabeza.position.set(0, 0.32, 0.12 + Math.sin(t * 12 + u.ph) * 0.025);   // cabeceo de gallina
    }
  });
  hills(0x8aa06a, -34);
}

// ---------- Caleta: arena, botes de colores, redes, el mar y gaviotas ----------
function buildCaleta() {
  // El mar: olas suaves (en el shader) y una franja de espuma en la orilla
  const ORILLA_Z = -8.4;
  const mar = new THREE.MeshStandardMaterial({ color: 0x2a7ea6, roughness: 0.25, metalness: 0.1 });
  mar.onBeforeCompile = sh => {
    sh.uniforms.uTime = windU.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.z += sin(position.x * 0.35 + uTime * 1.1) * 0.05 + sin(position.y * 0.5 - uTime * 0.8) * 0.035;`);
  };
  const marGeo = new THREE.PlaneGeometry(220, 120, 110, 60);
  const sea = put(new THREE.Mesh(marGeo, mar), 0, 0.14, ORILLA_Z - 60, false);
  sea.rotation.x = -Math.PI / 2;
  const espumaTex = canvasTex(512, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(Math.random() * w, rnd(h * 0.3, h * 0.7), 2 + Math.random() * 8, 1); }
  });
  espumaTex.wrapS = THREE.RepeatWrapping; espumaTex.repeat.set(12, 1);
  const espuma = put(new THREE.Mesh(new THREE.PlaneGeometry(220, 1.6), new THREE.MeshBasicMaterial({ map: espumaTex, transparent: true, depthWrite: false })), 0, 0.2, ORILLA_Z, false);
  espuma.rotation.x = -Math.PI / 2;
  const arenaMojada = put(new THREE.Mesh(new THREE.PlaneGeometry(220, 3), std(0xc2a878, { roughness: 0.6 })), 0, 0.01, ORILLA_Z + 1.2, false);
  arenaMojada.rotation.x = -Math.PI / 2; arenaMojada.receiveShadow = true;
  AMBIENTE.push(t => {
    const ola = Math.sin(t * 0.6);   // la espuma sube y baja por la orilla
    espuma.position.z = ORILLA_Z + 0.6 + ola * 0.6;
    espuma.material.opacity = 0.65 + 0.3 * Math.sin(t * 0.6 + 1);
    espumaTex.offset.x = t * 0.01;
  });

  // Botes de madera pintados (varados en la arena)
  function bote(x, z, rotY, c1, c2) {
    const g = new THREE.Group();
    const perfil = new THREE.Shape();   // casco visto de lado: proa alta y popa recta
    perfil.moveTo(-1.1, 0.48); perfil.lineTo(-1.05, 0.12); perfil.quadraticCurveTo(-0.9, 0, -0.4, 0);
    perfil.lineTo(0.6, 0); perfil.quadraticCurveTo(1.05, 0.05, 1.3, 0.62); perfil.lineTo(-1.1, 0.48);
    const casco = new THREE.Mesh(new THREE.ExtrudeGeometry(perfil, { depth: 0.9, bevelEnabled: false }), std(c1, { roughness: 0.7 }));
    casco.position.z = -0.45; casco.scale.set(1, 1, 1);
    g.add(casco);
    const borde = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.07, 0.94), std(c2));
    borde.position.set(0.1, 0.5, 0); borde.rotation.z = 0.05; g.add(borde);
    const fondo = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.04, 0.8), std(0x5a3a22));
    fondo.position.set(0.1, 0.44, 0); g.add(fondo);
    const banco = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.86), std(0x8a5a32)); banco.position.set(0.1, 0.46, 0); g.add(banco);
    const remo = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.03, 0.06), std(0xb08050)); remo.position.set(-0.1, 0.52, 0.25); remo.rotation.y = 0.2; g.add(remo);
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    g.position.set(x, 0, z); g.rotation.set(0, rotY, 0.05);
    scene.add(g);
    return g;
  }
  bote(-3.4, -7.0, 0.5, 0x1f5fa8, 0xf4f1e8);
  bote(3.0, -6.6, -0.4, 0xd5402b, 0xf4d03f);
  bote(-1.9, -7.2, 0.65, 0x2f8f5a, 0xf4f1e8);
  makeFlag(3.6, -8.4, 3.2);   // bandera en un mástil clavado en la arena

  // Redes colgadas entre dos palos, con boyas
  const redTex = canvasTex(128, 128, (g, w, h) => {
    g.strokeStyle = 'rgba(60,70,60,0.85)'; g.lineWidth = 2;
    for (let i = 0; i <= w; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 20, h); g.stroke(); g.beginPath(); g.moveTo(i + 20, 0); g.lineTo(i, h); g.stroke(); }
  });
  const palo = std(0x7a5a3a);
  for (const x of [4.2, 6.0]) put(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.8, 7), palo), x, 0.9, -5.6);
  const red = put(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2, 10, 4), new THREE.MeshStandardMaterial({ map: redTex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 })), 5.1, 1.05, -5.6, false);
  const boyaMat = std(0xff7a1a, { roughness: 0.5 });
  for (let i = 0; i < 6; i++) put(new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), boyaMat), 4.3 + i * 0.32, 1.66 - Math.sin(i / 5 * Math.PI) * 0.12, -5.58);
  makeBanderines(-4.2, 4.2, 1.85, -5.0, 2.8, 0.2, 30);
  for (const x of [-4.2, 4.2]) put(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.9, 7), palo), x, 0.95, -5.0);
  // Piedras
  const roca = std(0x8a8478, { roughness: 1, flatShading: true });
  for (let i = 0; i < 10; i++) {
    const s = Math.random() < 0.5 ? -1 : 1;
    const m = put(new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(0.12, 0.4), 0), roca), s * rnd(2.4, 7), 0.05, rnd(-10, -1));
    m.scale.y = rnd(0.5, 0.8); m.rotation.set(Math.random(), Math.random(), Math.random());
  }
  // Pasto de duna, poquito, en los costados
  makeGrass(() => { const x = rnd(-7.5, 7.5), z = rnd(-9, 1.8); return Math.abs(x) > 2.4 && Math.random() < 0.3 ? [x, z] : null; }, 500, 0.15, 0.5);
  void red;

  // Gaviotas: unas vuelan bajito sobre la orilla y otras descansan en los botes
  const plumaGav = std(0xf4f4f0), alaGav = std(0x9aa3ad);
  function gaviota() {
    const g = new THREE.Group();
    const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), plumaGav); cuerpo.scale.set(0.7, 0.7, 1.6); g.add(cuerpo);
    const pico = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 5), std(0xf0b030)); pico.rotation.x = Math.PI / 2; pico.position.z = 0.13; g.add(pico);
    const alas = [-1, 1].map(s => {
      const piv = new THREE.Group(); piv.position.x = s * 0.03; g.add(piv);
      const ala = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.01, 0.09), alaGav); ala.position.x = s * 0.16; piv.add(ala);
      return piv;
    });
    scene.add(g);
    return { g, alas };
  }
  const voladoras = [0, 1, 2, 3].map(i => ({ ...gaviota(), cx: rnd(-5, 5), cz: rnd(-12, -9.5), r: rnd(2, 4), h: rnd(0.8, 1.4), v: rnd(0.25, 0.45) * (i % 2 ? 1 : -1), ph: Math.random() * 6 }));
  for (const [x, z] of [[-3.0, -7.0], [3.3, -6.7]]) {   // dos posadas en los botes
    const { g, alas } = gaviota(); g.position.set(x, 0.62, z); g.rotation.y = rnd(0, 6);
    alas.forEach(a => (a.rotation.z = 0)); g.scale.setScalar(1.1);
  }
  AMBIENTE.push(t => {
    for (const s of voladoras) {
      const a = t * s.v + s.ph;
      s.g.position.set(s.cx + Math.cos(a) * s.r, s.h + Math.sin(t * 0.7 + s.ph) * 0.25, s.cz + Math.sin(a) * s.r * 0.5);
      s.g.rotation.y = -a + (s.v > 0 ? 0 : Math.PI);
      const aleteo = Math.sin(t * 9 + s.ph) * 0.6;
      s.alas[0].rotation.z = aleteo; s.alas[1].rotation.z = -aleteo;
    }
  });
}

// ---------- Chiloé: iglesia de madera con tejuelas, palafitos sobre el agua, cerco, chilcos y ovejas ----------
// Tejuelas: tablitas de madera con la punta redondeada, en filas que se traslapan
function tejuelasTex(color, rep = [4, 4]) {
  const t = canvasTex(128, 128, (g, w, h) => {
    const c = new THREE.Color(color);
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -8 : 0; x < w; x += 16) {
      const v = 0.85 + Math.random() * 0.25;
      g.fillStyle = `rgb(${c.r * 255 * v | 0},${c.g * 255 * v | 0},${c.b * 255 * v | 0})`;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16, y); g.lineTo(x + 16, y + 12); g.arc(x + 8, y + 12, 8, 0, Math.PI); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(40,30,20,0.35)'; g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep);
  return t;
}
// Casa con techo a dos aguas (ancho, alto de muro, fondo), forrada en tejuelas
function casita(w, h, d, color, techo = 0x4a4a4e) {
  const g = new THREE.Group();
  const muro = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: tejuelasTex(color, [Math.max(1, w * 0.55), Math.max(1, h * 0.55)]), roughness: 0.9 }));   // tablitas de ~20 cm
  muro.position.y = h / 2; g.add(muro);
  const tri = new THREE.Shape(); tri.moveTo(-w / 2 - 0.1, 0); tri.lineTo(w / 2 + 0.1, 0); tri.lineTo(0, w * 0.45); tri.closePath();
  const t = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: d + 0.2, bevelEnabled: false }), std(techo));
  t.position.set(0, h, -d / 2 - 0.1); g.add(t);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}
function buildChiloe() {
  // Iglesia de madera (amarilla, con su torre) al fondo
  const iglesia = casita(4.2, 3.4, 7, 0xe8c240, 0x5a5560);
  iglesia.position.set(-1.6, 0, -15); scene.add(iglesia);
  const torre = casita(1.4, 3.2, 1.4, 0xe8c240, 0x5a5560); torre.position.set(-1.6, 3.4, -11.3); scene.add(torre);
  put(new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.6, 4), std(0x5a5560)), -1.6, 8.3, -11.3).rotation.y = Math.PI / 4;
  put(new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.08), std(0x3b6aa8)), -1.6, 1.0, -11.45);   // puerta azul
  for (const s of [-1, 1]) put(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.06), std(0x3b6aa8)), -1.6 + s * 1.4, 2.0, -11.48);

  // Agua (canal) a la derecha y palafitos de colores sobre pilotes
  const agua = put(new THREE.Mesh(new THREE.PlaneGeometry(40, 40, 40, 40), new THREE.MeshStandardMaterial({ color: 0x3f6f7e, roughness: 0.3, metalness: 0.1 })), 22.6, 0.05, -18, false);
  agua.rotation.x = -Math.PI / 2;
  agua.material.onBeforeCompile = sh => {
    sh.uniforms.uTime = windU.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.z += sin(position.x * 0.6 + uTime * 0.9) * 0.025 + sin(position.y * 0.8 - uTime * 0.7) * 0.02;`);
  };
  const pilote = std(0x4a3a2a);
  [[3.6, -8.4, 0xc0392b], [5.7, -9.2, 0x2e6fb0], [7.8, -8.6, 0xe8b830]].forEach(([x, z, c]) => {
    const casa = casita(1.8, 1.5, 1.6, c); casa.position.set(x, 1.1, z); casa.rotation.y = -Math.PI / 2 + rnd(-0.15, 0.15); scene.add(casa);
    for (const dx of [-0.7, 0.7]) for (const dz of [-0.7, 0.7]) put(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.15, 6), pilote), x + dx, 0.55, z + dz);
    put(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.45), std(0xf4f1e8)), x - 0.82, 1.75, z);   // ventana con marco blanco
  });
  put(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.6), std(0x6b4f35)), 2.9, 0.5, -8.4);   // pasarela

  // Cerco de madera bajo (se ve desde la raya) y chilcos con flores rojas
  const madera = std(0x6e5a44);
  for (let x = -6; x <= 2.41; x += 1.2) put(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), madera), x, 0.47, -7.9);
  for (const y of [0.4, 0.8]) put(new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.07, 0.04), madera), -1.8, y, -7.9);
  makeBushes([[-4.6, -7.4, 0.3, true], [-3.2, -8.3, 0.34, true], [-5.8, -6.2, 0.28, true], [2.0, -8.3, 0.26, true], [-2.2, -8.4, 0.24, false]]);
  grassAroundLane(5000);
  hills(0x4f7a42, -34);

  // Ovejas que pastan detrás de la mesa
  const lana = std(0xece8dd, { roughness: 1 }), negro = std(0x222222);
  const ovejas = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 7; k++) {   // cuerpo de lana: varias bolitas
      const b = new THREE.Mesh(new THREE.SphereGeometry(rnd(0.11, 0.14), 10, 8), lana);
      b.position.set(rnd(-0.08, 0.08), 0.36 + rnd(-0.04, 0.05), rnd(-0.16, 0.16)); g.add(b);
    }
    const cabeza = new THREE.Group(); cabeza.position.set(0, 0.4, 0.22); g.add(cabeza);
    const cara = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), negro); cara.scale.set(0.8, 0.9, 1.25); cabeza.add(cara);
    for (const s of [-1, 1]) { const oreja = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.035), negro); oreja.position.set(s * 0.07, 0.03, -0.02); cabeza.add(oreja); }
    for (const [dx, dz] of [[-0.07, 0.12], [0.07, 0.12], [-0.07, -0.12], [0.07, -0.12]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.26, 6), negro); p.position.set(dx, 0.13, dz); g.add(p); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const lado = i % 2 ? 1 : -1;
    g.position.set(lado * rnd(0.5, 2.0), 0, rnd(-7.5, -5.4));
    g.scale.setScalar(0.85);
    g.userData = { lado, cabeza, dest: null, pausa: rnd(0, 3), t: Math.random() * 6 };
    scene.add(g); ovejas.push(g);
  }
  AMBIENTE.push((t, dt) => {
    for (const g of ovejas) {
      const u = g.userData;
      if (u.pausa > 0) {   // pastando: cabeza abajo, mascando
        u.pausa -= dt; u.t += dt;
        u.cabeza.position.y = 0.4 - 0.2 * Math.min(1, u.t * 2) + Math.sin(u.t * 6) * 0.008;
        if (u.pausa <= 0) { u.dest = new V3(u.lado * rnd(0.5, 2.0), 0, rnd(-7.5, -5.4)); }
        continue;
      }
      u.cabeza.position.y += (0.4 - u.cabeza.position.y) * Math.min(1, dt * 4);
      const d = u.dest.clone().sub(g.position); d.y = 0;
      const dist = d.length();
      if (dist < 0.05) { u.pausa = rnd(3, 7); u.t = 0; continue; }
      const ang = Math.atan2(d.x, d.z);
      g.rotation.y += Math.atan2(Math.sin(ang - g.rotation.y), Math.cos(ang - g.rotation.y)) * Math.min(1, dt * 3);
      g.position.addScaledVector(d.normalize(), Math.min(dist, dt * 0.18));   // caminan lento
    }
  });
}

({ fonda: buildFonda, campo: buildCampo, caleta: buildCaleta, chiloe: buildChiloe })[ESC_KEY]();
if (HORA_KEY === "noche") addNightLights(ESC_KEY === "fonda");
