'use strict';
// Los lugares donde se juega: patio de tierra del pueblo, patio del colegio, plaza y calle de cerro.
// Cada uno arma sus adornos y devuelve dónde están sus faroles (de noche se prenden). Lo común (suelo, troya,
// luces, viento) está en js/escena.js.
// (Script clásico: comparte variables con los demás archivos de js/. Ver el orden de carga en index.html.)
//
// Cuidado al poner cosas: el rival se para a 2,5 m del centro en cualquier dirección (salvo hacia el jugador),
// así que nada sólido a menos de ~3,3 m del centro. Tampoco entre el jugador y su cámara (x -2,5..1,5, z > 2).

const rnd = (a, b) => a + Math.random() * (b - a);
function put(mesh, x, y, z, sombra = true) {
  mesh.position.set(x, y, z);
  if (sombra) { mesh.castShadow = true; mesh.receiveShadow = true; }
  scene.add(mesh);
  return mesh;
}
const libre = (x, z) => Math.hypot(x, z) > 3.3 && !(x > -2.6 && x < 1.6 && z > 1.6);   // fuera de la cancha y del jugador

// ---------- Pasto que se mece con el viento (matas de hojitas, como en el Sapito) ----------
function makeGrass(where, max, hue = 0.22, light = 0.36) {
  const pos = [], col = [];
  const base = new THREE.Color(0x3d5f22), tip = new THREE.Color(0xa6c766);
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.05;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.08 + Math.random() * 0.1, w = 0.011 + Math.random() * 0.006;
    const lean = (Math.random() - 0.5) * 0.08, ry = Math.random() * Math.PI;
    const dx = Math.cos(ry) * w, dz = Math.sin(ry) * w;
    pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lean, h, z + lean * 0.5);
    col.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = windMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.12);
  const spots = [];
  for (let n = 0; n < max * 3 && spots.length < max; n++) { const s = where(); if (s) spots.push(s); }
  const grass = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), tint = new THREE.Color();
  spots.forEach(([x, z], i) => {
    q.setFromAxisAngle(new V3(0, 1, 0), Math.random() * Math.PI * 2);
    const s = 0.9 + Math.random() * 0.8;
    sc.set(s, s * (0.75 + Math.random() * 0.5), s);
    m.compose(new V3(x, 0, z), q, sc);
    grass.setMatrixAt(i, m);
    grass.setColorAt(i, tint.setHSL(hue + Math.random() * 0.05, 0.45, light + Math.random() * 0.14));
  });
  grass.frustumCulled = false;
  scene.add(grass);
}
// Pasto en las orillas del patio (la cancha queda pelada): entre fondo (zMin) y adelante, lejos de la troya
function pastoOrillas(max = 4000, zMin = PARED_Z + 0.35, opts) {
  makeGrass(() => {
    const x = rnd(-10, 10), z = rnd(zMin, 7);
    return Math.hypot(x, z) > 3.0 + Math.random() * 1.2 && !(x > -3 && x < 2 && z > 1.5) ? [x, z] : null;
  }, max, opts && opts.hue, opts && opts.light);
}

// Árbol de copa redonda que se mece un poco (pimiento, aromo). flores: color de las florcitas (o null)
function arbol(x, z, s, verdes = [0x4f7a3a, 0x5d8a42, 0x46703a], flores = null) {
  const g = new THREE.Group();
  const tronco = conSombra(new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 2.2 * s, 9), lam(0x5a4030)));
  tronco.position.y = 1.1 * s; tronco.rotation.z = 0.08; g.add(tronco);
  const copa = new THREE.Group(); copa.position.y = 2.2 * s; g.add(copa);
  for (let i = 0; i < 14; i++) {
    const r = (0.55 + Math.random() * 0.45) * s;
    const m = conSombra(new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), lam(verdes[i % verdes.length])));
    const a = Math.random() * 7, d = Math.random() * 1.1 * s;
    m.position.set(Math.cos(a) * d, (Math.random() * 0.9 - 0.2) * s, Math.sin(a) * d);
    m.scale.y = 0.8; copa.add(m);
  }
  if (flores) {
    const fm = lam(flores), fg = new THREE.SphereGeometry(0.07 * s, 6, 5);
    for (let i = 0; i < 40; i++) {
      const f = new THREE.Mesh(fg, fm), a = Math.random() * 7, d = Math.random() * 1.4 * s;
      f.position.set(Math.cos(a) * d, (Math.random() * 1.0 - 0.1) * s, Math.sin(a) * d); copa.add(f);
    }
  }
  g.position.set(x, 0, z); scene.add(g);
  const fase = Math.random() * 6;
  AMBIENTE.push(t => { copa.rotation.z = Math.sin(t * 0.7 + fase) * 0.025; copa.rotation.x = Math.sin(t * 0.5 + fase) * 0.02; });
}
// Cerros a lo lejos
function cerrosLejanos(colores = [0x8aa07a, 0x7f9672, 0x93a884]) {
  [[-14, -16, 7], [3, -20, 9], [16, -15, 6], [-24, -6, 6], [24, -4, 7]].forEach(([x, z, r], i) => {
    const cerro = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), lam(colores[i % colores.length]));
    cerro.scale.y = 0.45; cerro.position.set(x, 0, z); scene.add(cerro);
  });
}
// Banca: de madera (pueblo) o de plaza (fierro verde con tablas)
function banca(x, z, rotY, plaza = false) {
  const g = new THREE.Group(), mad = lam(plaza ? 0x9a6a3a : 0x8a5a32), fierro = lam(0x2f5f3a);
  const asiento = conSombra(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.38), mad)); asiento.position.y = 0.45; g.add(asiento);
  const respaldo = conSombra(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 0.05), mad)); respaldo.position.set(0, 0.75, -0.17); g.add(respaldo);
  for (const px of [-0.65, 0.65]) for (const pz of [-0.15, 0.15]) {
    const pata = conSombra(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.06), plaza ? fierro : mad)); pata.position.set(px, 0.225, pz); g.add(pata);
  }
  g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
  return g;
}
// Farol de calle (poste y una caja de vidrio arriba). Devuelve dónde está la luz, para la noche
const vidrioFarol = new THREE.MeshLambertMaterial({ color: 0xe8e2c8, emissive: 0x000000 });
function farol(x, z, h = 2.8, color = 0x2a2a2a) {
  const poste = lam(color);
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, h, 8), poste), x, h / 2, z);
  put(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), vidrioFarol), x, h + 0.12, z, false);
  put(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 4), poste), x, h + 0.35, z, false).rotation.y = Math.PI / 4;
  return [x, h + 0.12, z];
}
// Ventana (marco y vidrio). Los vidrios se guardan: de noche algunos se ven prendidos
const vidrios = [];
function ventana(x, y, z, w = 0.7, h = 0.7, marco = 0x3b2a1a, rotY = 0) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.04), lam(marco)));
  const v = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ color: 0x2a3a48 }));
  v.position.z = 0.025; g.add(v); vidrios.push(v);
  g.position.set(x, y, z); g.rotation.y = rotY; scene.add(g);
}
// Letrero pintado
function letrero(texto, x, y, z, w, h, fondo, borde, tinta, font = 'bold 60px Georgia, serif') {
  const tex = canvasTex(512, Math.round(512 * h / w), (g, cw, ch) => {
    g.fillStyle = fondo; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = borde; g.lineWidth = 8; g.strokeRect(6, 6, cw - 12, ch - 12);
    g.fillStyle = tinta; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(texto, cw / 2, ch / 2 + 4);
  });
  return put(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex })), x, y, z, false);
}
// Bandera chilena que flamea
const banderaTex = canvasTex(150, 100, (g) => {
  g.fillStyle = '#d52b1e'; g.fillRect(0, 50, 150, 50);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 150, 50);
  g.fillStyle = '#0039a6'; g.fillRect(0, 0, 50, 50);
  g.fillStyle = '#ffffff'; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6 : 15; g.lineTo(25 + Math.cos(a) * r, 25 + Math.sin(a) * r); }
  g.fill();
});
function bandera(x, z, h = 4.5) {
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, h, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.6, roughness: 0.4 })), x, h / 2, z);
  const geo = new THREE.PlaneGeometry(1.2, 0.8, 12, 1), base = geo.attributes.position.array.slice();
  put(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: banderaTex, side: THREE.DoubleSide, roughness: 0.8 })), x + 0.6, h - 0.45, z, false);
  AMBIENTE.push(t => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = base[i * 3] + 0.6; p.array[i * 3 + 2] = Math.sin(t * 3 + u * 4) * 0.08 * u; }
    p.needsUpdate = true; geo.computeVertexNormals();
  });
}
// Pared larga al fondo (textura repetida) con un remate arriba (tejas o cornisa)
function paredFondo(tex, alto, remate) {
  const pared = put(new THREE.Mesh(new THREE.BoxGeometry(18, alto, 0.45), new THREE.MeshLambertMaterial({ map: tex })), 0, alto / 2, PARED_Z);
  if (remate) put(new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.12, 0.8), remate), 0, alto + 0.05, PARED_Z + 0.1).rotation.x = 0.25;
  return pared;
}
const tejaTex = canvasTex(256, 64, (g, w, h) => {
  g.fillStyle = '#9a4a2a'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    const gr = g.createLinearGradient(x, 0, x + 16, 0);
    gr.addColorStop(0, '#7a3418'); gr.addColorStop(0.5, '#c0663a'); gr.addColorStop(1, '#7a3418');
    g.fillStyle = gr; g.fillRect(x, 0, 16, h);
  }
});
tejaTex.wrapS = THREE.RepeatWrapping; tejaTex.repeat.set(40, 1);
// Tarro con flores
function tarro(x, z, c) {
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.3, 12), lam(0x9a9a9a)), x, 0.15, z);
  put(new THREE.Mesh(new THREE.SphereGeometry(0.2, 9, 7), windMaterial(lam(0x3f7a34), 0.06, 0.3)), x, 0.42, z);
  for (let i = 0; i < 5; i++) {
    const a = Math.random() * 7;
    put(new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), lam(c)), x + Math.cos(a) * 0.15, 0.5 + Math.random() * 0.08, z + Math.sin(a) * 0.15, false);
  }
}

// ---------- 1. Patio de tierra del almacén del pueblo ----------
function buildPueblo() {
  const adobeTex = canvasTex(512, 256, (g, w, h) => {
    speckle(g, w, h, '#efe6d6', 5000, [215, 200, 180], [0.15, 0.3]);
    g.fillStyle = 'rgba(160,120,80,0.35)';   // desconchado: se ve el adobe
    for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(Math.random() * w, h * 0.5 + Math.random() * h * 0.5, 10 + Math.random() * 30, 5 + Math.random() * 14, 0, 0, 7); g.fill(); }
    const gr = g.createLinearGradient(0, h * 0.75, 0, h); gr.addColorStop(0, 'rgba(150,110,70,0)'); gr.addColorStop(1, 'rgba(150,110,70,0.55)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  adobeTex.wrapS = THREE.RepeatWrapping; adobeTex.repeat.set(3, 1);
  paredFondo(adobeTex, 2.1, new THREE.MeshLambertMaterial({ map: tejaTex }));
  put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.75, 0.05), lam(0x2f6f5a)), -2.4, 0.875, PARED_Z + 0.24);   // puerta del almacén
  letrero('Almacén La Esquina', -2.4, 1.85, PARED_Z + 0.23, 2.0, 0.5, '#f4ead2', '#2f6f5a', '#7a2a1a');
  ventana(2.2, 1.25, PARED_Z + 0.24, 0.7, 0.6);
  for (const s of [-1, 1]) put(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.03), lam(0x2f6f5a)), 2.2 + s * 0.62, 1.25, PARED_Z + 0.25);   // postigos
  arbol(-3.6, -1.7, 1.15);
  arbol(4.8, -2.4, 0.9);
  const b = banca(3.9, -1.6, -0.5);
  const mochila = conSombra(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.18), lam(0xc0392b)));
  mochila.position.set(-0.35, 0.66, 0); mochila.rotation.y = 0.3; b.add(mochila);   // una mochila olvidada en la banca
  for (const [x, c] of [[-0.8, 0xd93a3a], [0.3, 0xf2c84b], [1.2, 0xe86aa0]]) tarro(x, PARED_Z + 0.42, c);
  cerrosLejanos();
  pastoOrillas(4500);
  return [farol(-4.2, 0.6), farol(3.6, -2.9)];
}

// ---------- 2. Patio del colegio (escuela rural) ----------
function buildColegio() {
  // Muro de la escuela: zócalo azul y arriba blanco, con ventanas
  const muroTex = canvasTex(512, 256, (g, w, h) => {
    speckle(g, w, h, '#f2efe6', 4000, [220, 215, 205], [0.1, 0.2]);
    g.fillStyle = '#2f7f9a'; g.fillRect(0, h * 0.62, w, h * 0.38);
    g.fillStyle = 'rgba(255,255,255,0.15)'; for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, h * 0.62 + Math.random() * h * 0.38, 2, 2);
    g.fillStyle = '#1f5f74'; g.fillRect(0, h * 0.6, w, 6);
  });
  muroTex.wrapS = THREE.RepeatWrapping; muroTex.repeat.set(3, 1);
  paredFondo(muroTex, 2.6, lam(0x8a3a2a));
  for (const x of [-5.2, -3.4, -1.6, 1.6, 3.4, 5.2]) ventana(x, 1.65, PARED_Z + 0.24, 0.9, 0.8, 0xf2f2f2);
  letrero('Escuela Básica Rural', 0, 2.05, PARED_Z + 0.24, 2.6, 0.45, '#fdfdf6', '#2f7f9a', '#1f4f74', 'bold 52px Georgia, serif');
  put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.6, 0.05), lam(0x7a4a2a)), 0, 0.8, PARED_Z + 0.24);   // puerta de la sala
  // Bandera en su mástil y la campana colgada de un palo
  bandera(-4.6, -1.4, 4.2);
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 8), lam(0x5a4030)), 4.4, 1.2, -1.8);
  put(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.06), lam(0x5a4030)), 4.6, 2.35, -1.8);
  const campana = put(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.16, 0.22, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xc9953f, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide })), 4.78, 2.18, -1.8);
  AMBIENTE.push(t => { campana.rotation.z = Math.sin(t * 1.3) * 0.05; });
  // Aromos con flores amarillas y mochilas junto al muro
  arbol(-6.2, -2.2, 1.0, [0x6a8a3a, 0x7a9a42, 0x5f7f36], 0xf2d23c);
  arbol(6.4, -1.0, 1.1, [0x6a8a3a, 0x7a9a42, 0x5f7f36], 0xf2d23c);
  for (const [x, c] of [[-2.6, 0xd52b1e], [-2.1, 0x2b7bd1], [2.5, 0x2f9a4a]]) put(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.16), lam(c)), x, 0.17, PARED_Z + 0.35).rotation.y = Math.random() - 0.5;
  // Luche rayado en la tierra, a un costado
  const luche = new THREE.Group();
  const tiza = new THREE.MeshBasicMaterial({ color: 0xf4f0e6, transparent: true, opacity: 0.75 });
  const cuadro = (x, z) => { for (const [w, h, dx, dz] of [[0.42, 0.02, 0, -0.2], [0.42, 0.02, 0, 0.2], [0.02, 0.42, -0.2, 0], [0.02, 0.42, 0.2, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), tiza); m.rotation.x = -Math.PI / 2; m.position.set(x + dx, 0.005, z + dz); luche.add(m); } };
  [[0, 0], [0, -0.4], [-0.2, -0.8], [0.2, -0.8], [0, -1.2], [-0.2, -1.6], [0.2, -1.6], [0, -2.0]].forEach(([x, z]) => cuadro(x, z));
  luche.position.set(-4.0, 0, 2.0); luche.rotation.y = 0.3; scene.add(luche);
  cerrosLejanos([0x8fa67e, 0x84a070, 0x99ae88]);
  pastoOrillas(3500);
  return [farol(-3.8, -2.9, 2.6), farol(3.8, -2.9, 2.6)];
}

// ---------- 3. Plaza de Armas ----------
function buildPlaza() {
  // Al fondo, un seto recortado (las tapitas no pasan) y detrás la pileta y la glorieta
  const seto = windMaterial(lam(0x3f6f32), 0.02, 0.3);
  put(new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 0.6), seto), 0, 0.35, PARED_Z - 0.05);
  // Pileta con agua que brilla
  put(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.45, 28), lam(0xbdb6a6)), 0, 0.22, -6.2);
  const agua = put(new THREE.Mesh(new THREE.CircleGeometry(1.38, 28), new THREE.MeshStandardMaterial({ color: 0x4a8fbf, roughness: 0.15, metalness: 0.3 })), 0, 0.42, -6.2, false);
  agua.rotation.x = -Math.PI / 2;
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.2, 12), lam(0xbdb6a6)), 0, 0.8, -6.2);
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.35, 0.12, 18), lam(0xbdb6a6)), 0, 1.4, -6.2);
  const chorro = put(new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0xd8eeff, transparent: true, opacity: 0.6 })), 0, 1.7, -6.2, false);
  AMBIENTE.push(t => { chorro.scale.y = 0.9 + Math.sin(t * 6) * 0.1; agua.material.color.setHSL(0.57, 0.45, 0.5 + Math.sin(t * 1.7) * 0.04); });
  // Glorieta (kiosco) a la izquierda
  const gx = -6.5, gz = -6.5;
  put(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, 0.3, 8), lam(0xd8d0c0)), gx, 0.15, gz);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; put(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), lam(0xf2f2f2)), gx + Math.cos(a) * 1.4, 1.4, gz + Math.sin(a) * 1.4); }
  put(new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.0, 8), lam(0x2f6f5a)), gx, 3.0, gz);
  // Palmeras chilenas (tronco grueso y penacho de hojas)
  const hoja = new THREE.ConeGeometry(0.18, 1.8, 4); hoja.translate(0, 0.9, 0);
  const hojaMat = windMaterial(lam(0x4f7a3a), 0.05, 0.2);
  for (const [x, z] of [[-4.6, -2.0], [4.6, -2.4], [-5.5, 2.6], [6.0, 1.8]]) {
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 4.2, 12), lam(0x6a5a48)), x, 2.1, z);
    for (let i = 0; i < 12; i++) {
      const h = put(new THREE.Mesh(hoja, hojaMat), x, 4.2, z, false);
      h.rotation.set(1.1 + Math.random() * 0.4, i * Math.PI / 6, 0, 'YXZ');
    }
  }
  // Bancas verdes y jardineras con pasto
  banca(-4.0, 0.2, Math.PI / 2, true); banca(4.2, 0.4, -Math.PI / 2, true); banca(-1.8, -3.0, 0, true); banca(1.8, -3.0, 0, true);
  // Palomas que caminan y picotean
  const gris = lam(0x8a8f98), cuello = lam(0x5f7a6a);
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Group();
    const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), gris); cuerpo.scale.set(1, 0.8, 1.5); cuerpo.position.y = 0.08; p.add(cuerpo);
    const cab = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), cuello); cab.position.set(0, 0.15, 0.08); p.add(cab);
    const ang = rnd(0, Math.PI * 2), rad = rnd(3.6, 5.5);
    p.position.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad * 0.6 - 0.8);
    if (!libre(p.position.x, p.position.z)) p.position.set(rnd(-6, 6), 0, rnd(-3.0, -2.6) - 0.1);
    p.traverse(o => { o.castShadow = true; });
    scene.add(p);
    const st = { dir: rnd(0, 7), t: rnd(0, 3), fase: Math.random() * 6 };
    AMBIENTE.push(t => {
      const dt = 1 / 60; st.t -= dt;
      if (st.t < 0) { st.dir += rnd(-1.5, 1.5); st.t = rnd(1, 3); }
      const anda = Math.sin(t * 0.9 + st.fase) > 0;
      if (anda) {
        const nx = p.position.x + Math.cos(st.dir) * 0.12 * dt, nz = p.position.z + Math.sin(st.dir) * 0.12 * dt;
        if (libre(nx, nz) && Math.abs(nx) < 8 && nz < 5 && nz > PARED_Z + 0.4) p.position.set(nx, 0, nz); else st.dir += Math.PI;
        p.rotation.y = -st.dir + Math.PI / 2;
      }
      cab.position.y = anda ? 0.15 : 0.15 - Math.max(0, Math.sin(t * 8 + st.fase)) * 0.09;   // picotea cuando para
    });
  }
  cerrosLejanos([0x86a07a, 0x7f9672, 0x93a884]);
  pastoOrillas(3000, PARED_Z + 0.4, { hue: 0.24, light: 0.38 });
  return [farol(-3.7, -1.2, 3.0, 0x1f3a2a), farol(3.7, -1.6, 3.0, 0x1f3a2a), farol(-4.2, 3.4, 3.0, 0x1f3a2a)];
}

// ---------- 4. Calle de cerro (Valparaíso) ----------
function buildCerro() {
  // Muro de contención de piedra al fondo, con baranda; detrás las casas de colores subiendo el cerro
  const piedraTex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#8a8070'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -12 : 0; x < w; x += 24) {
      g.fillStyle = `rgb(${120 + Math.random() * 40 | 0},${110 + Math.random() * 35 | 0},${95 + Math.random() * 30 | 0})`;
      g.fillRect(x + 1, y + 1, 22, 14);
    }
  });
  piedraTex.wrapS = THREE.RepeatWrapping; piedraTex.repeat.set(6, 1);
  put(new THREE.Mesh(new THREE.BoxGeometry(18, 1.1, 0.5), new THREE.MeshLambertMaterial({ map: piedraTex })), 0, 0.55, PARED_Z);
  for (let x = -8.5; x <= 8.5; x += 0.5) put(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 5), lam(0x2a5a7a)), x, 1.4, PARED_Z, false);
  put(new THREE.Mesh(new THREE.BoxGeometry(18, 0.05, 0.05), lam(0x2a5a7a)), 0, 1.7, PARED_Z, false);
  // Casas de colores en el cerro (cajas con techo de zinc), cada fila más arriba
  const colores = [0xe8b83a, 0x3a8ad8, 0xd84a5a, 0x5ab87a, 0xe87a3a, 0x9a5ad8, 0xf2e2c8, 0x3ab8c8];
  const zinc = lam(0x8a8f96);
  let k = 0;
  for (let fila = 0; fila < 4; fila++) {
    const z = PARED_Z - 1.6 - fila * 2.2, base = 0.4 + fila * 1.6;
    for (let x = -9 + (fila % 2) * 1.2; x < 9; x += rnd(2.2, 3)) {
      const w = rnd(1.6, 2.4), h = rnd(1.8, 2.6), c = colores[k++ % colores.length];
      put(new THREE.Mesh(new THREE.BoxGeometry(w, h + base, 1.8), lam(c)), x, (h + base) / 2, z, fila === 0);
      put(new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.08, 2.0), zinc), x, h + base + 0.08, z, false).rotation.x = 0.12;
      for (const dx of [-w / 4, w / 4]) ventana(x + dx, base + h * 0.6, z + 0.92, 0.36, 0.42, 0xf2f2f2);
    }
  }
  // Escalera que sube por la izquierda
  for (let i = 0; i < 10; i++) put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 0.35), lam(0xa8a090)), -6.4, 0.09 + i * 0.18, PARED_Z + 1.2 - i * 0.35);
  // Postes de luz con cables cruzando
  const postes = [[-4.6, -2.6], [4.6, -2.8]];
  for (const [x, z] of postes) put(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 5, 8), lam(0x6a5a48)), x, 2.5, z);
  for (const dy of [4.6, 4.3]) {
    const pts = [];
    for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(new V3(lerp(-4.6, 4.6, u), dy - Math.sin(u * Math.PI) * 0.5, lerp(-2.6, -2.8, u))); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x222222 })));
  }
  // Un perro durmiendo junto al muro (respira)
  const perro = new THREE.Group(), pelo = lam(0x9a6a3a);
  const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), pelo); cuerpo.scale.set(1.5, 0.7, 0.9); cuerpo.position.y = 0.14; perro.add(cuerpo);
  const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), pelo); cabeza.position.set(0.32, 0.1, 0.05); perro.add(cabeza);
  for (const s of [-1, 1]) { const oreja = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), lam(0x6a4428)); oreja.scale.set(1, 0.4, 1.4); oreja.position.set(0.32, 0.17, 0.05 + s * 0.08); perro.add(oreja); }
  perro.traverse(o => { o.castShadow = true; });
  perro.position.set(3.6, 0, PARED_Z + 0.5); perro.rotation.y = 0.3; scene.add(perro);
  AMBIENTE.push(t => { cuerpo.scale.y = 0.7 + Math.sin(t * 1.6) * 0.03; });
  cerrosLejanos([0x7f8f6a, 0x8a9a72, 0x76885f]);
  pastoOrillas(1800, PARED_Z + 0.35, { hue: 0.2, light: 0.33 });   // poco pasto: es calle
  return [farol(-3.9, -2.9, 2.8, 0x2a5a7a), farol(4.0, -0.6, 2.8, 0x2a5a7a)];
}

// ---------- De noche: se prenden los faroles y algunas ventanas ----------
function addNoche(faroles) {
  vidrioFarol.emissive.set(0xffc27a); vidrioFarol.color.set(0xffe0a8);
  // La luz principal: el farol que alumbra la troya (fuera de cámara, un poco atrás a la derecha)
  const principal = new THREE.PointLight(0xffc27a, 30, 18, 2);
  principal.position.set(2.6, 3.4, 2.2);
  scene.add(principal);
  for (const [x, y, z] of faroles) { const l = new THREE.PointLight(0xffb870, 6, 9, 2); l.position.set(x, y - 0.2, z); scene.add(l); }
  for (const v of vidrios) if (Math.random() < 0.55) { v.material = new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0xffd88a : 0xffc06a }); }
  AMBIENTE.push(t => { principal.intensity = 30 + Math.sin(t * 7.3) * 0.6 + Math.sin(t * 13.1) * 0.4; });
}

// Arma el lugar que tocó y, de noche, prende las luces
const farolesDelLugar = ({ pueblo: buildPueblo, colegio: buildColegio, plaza: buildPlaza, cerro: buildCerro })[ESC_KEY]();
if (HORA_KEY === 'noche') addNoche(farolesDelLugar);
