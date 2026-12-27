// Fondo que se anima con la música del recorrido, solo mientras suena: una esfera de alambre que se deforma, su resplandor,
// tres anillos que siguen el espectro (hasta ~5, ~10 y ~15 kHz) y partículas. Inspirado en un visualizador de audio con Three.js,
// dibujado en 2D para no cargar librerías. El recorrido manda el espectro por postMessage ({ga:'spec', s}).
(() => {
if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
const RINGS = 3, POINTS = 36, ORANGE = [255, 106, 0], SOFT = [255, 190, 120], BLUE = [120, 160, 255];
const cv = document.createElement('canvas'); cv.id = 'viz'; cv.setAttribute('aria-hidden', 'true');
document.body.prepend(cv); const ctx = cv.getContext('2d');
let W = 1, H = 1, dpr = 1; const spec = new Float32Array(RINGS * POINTS), smooth = new Float32Array(RINGS * POINTS);
let alive = 0, last = 0, t = 0, level = 0, rx = 0, ry = 0, rz = 0, lastMsg = 0;
const size = () => { dpr = Math.min(devicePixelRatio || 1, 1.5); W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
size(); addEventListener('resize', size);
addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data || e.data.ga !== 'spec' || !e.data.s) return;
  for (let i = 0; i < spec.length; i++) spec[i] = (e.data.s[i] || 0) / 255; lastMsg = performance.now();
});
// Icosaedro subdividido (como la esfera de la referencia): vértices en la esfera unidad y sus aristas.
const verts = [], edges = new Set(); {
  const f = (1 + Math.sqrt(5)) / 2, base = [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]];
  let tris = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  base.forEach((v) => verts.push(norm(v)));
  const cache = {}, mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (cache[k] === undefined) { cache[k] = verts.length; verts.push(norm(verts[a].map((x, i) => (x + verts[b][i]) / 2))); } return cache[k]; };
  for (let s = 0; s < 2; s++) { const next = []; tris.forEach(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }); tris = next; }
  tris.forEach(([a, b, c]) => [[a, b], [b, c], [c, a]].forEach(([p, q]) => edges.add(p < q ? p * 4096 + q : q * 4096 + p)));
}
const edgeList = [...edges].map((k) => [Math.floor(k / 4096), k % 4096]);
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y, z) => { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf), L = (a, b) => a + (b - a) * u;
  const m = (dz) => L(hash(xi, yi, zi + dz), hash(xi + 1, yi, zi + dz)) + (L(hash(xi, yi + 1, zi + dz), hash(xi + 1, yi + 1, zi + dz)) - L(hash(xi, yi, zi + dz), hash(xi + 1, yi, zi + dz))) * v;
  return (m(0) + (m(1) - m(0)) * w) * 2 - 1; };
const dots = Array.from({ length: 90 }, () => ({ a: Math.random() * 6.283, r: .35 + Math.random() * .75, s: (Math.random() - .5) * .08, z: Math.random(), p: Math.random() * 6.283 }));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const pos = new Float32Array(verts.length * 3), depth = new Float32Array(verts.length);
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
  const playing = now - lastMsg < 400;
  alive += ((playing ? 1 : 0) - alive) * (playing ? .04 : .03);
  if (alive < .01) { if (cv.style.opacity !== '0') { cv.style.opacity = '0'; ctx.clearRect(0, 0, cv.width, cv.height); } return; }
  if (document.visibilityState !== 'visible') return;
  let sum = 0; for (let i = 0; i < spec.length; i++) { smooth[i] += (spec[i] - smooth[i]) * (spec[i] > smooth[i] ? .5 : .12); sum += smooth[i]; }
  level += (sum / spec.length - level) * .15; t += dt;
  cv.style.opacity = String(Math.min(1, alive) * .9);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  // Con la demo en pantalla, el centro es el de la demo (donde van la palabra y el video): la barra del navegador del celular la corre respecto de la ventana.
  if (cv.clientWidth && (cv.clientWidth !== W || cv.clientHeight !== H)) size();
  const demo = document.getElementById('recorrido')?.getBoundingClientRect(), mine = cv.getBoundingClientRect();
  const near = demo && Math.abs(demo.top) < demo.height * .5;
  const cx = near ? demo.left + demo.width / 2 - mine.left : W / 2, cy = near ? demo.top + demo.height / 2 - mine.top : H / 2, R = Math.min(W, H) * .25, lv = Math.min(1, level * 2.2);
  // Resplandor
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, cy, R * .5, cx, cy, R * (1.5 + lv * .6)); g.addColorStop(0, rgba(ORANGE, .05 + lv * .22)); g.addColorStop(1, rgba(ORANGE, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * (1.5 + lv * .6), 0, 6.283); ctx.fill();
  // Anillos: cada uno sigue una franja del espectro, con el extremo del círculo cerrado sobre sí mismo
  for (let r = 0; r < RINGS; r++) {
    const rr = R * (1.35 + r * .22), col = r === 0 ? ORANGE : r === 1 ? SOFT : BLUE;
    ctx.beginPath();
    const N = 180;
    for (let i = 0; i <= N; i++) {
      const f = (i / N) * POINTS, a = Math.floor(f) % POINTS, b = (a + 1) % POINTS, k = f - Math.floor(f);
      const v = smooth[r * POINTS + a] * (1 - k) + smooth[r * POINTS + b] * k;
      const ang = (i / N) * 6.283 + t * (.05 + r * .03) * (r % 2 ? -1 : 1), rad = rr * (1 + v * .18);
      const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.strokeStyle = rgba(col, .55 - r * .12); ctx.lineWidth = 3 - r * .6; ctx.stroke();
  }
  // Esfera de alambre deformada por ruido; gira más rápido cuanto más fuerte suena
  ry += dt * (.3 + lv * 1.2); rz += dt * .12; rx = Math.sin(t * .2) * .3;
  const cyy = Math.cos(ry), syy = Math.sin(ry), czz = Math.cos(rz), szz = Math.sin(rz), cxx = Math.cos(rx), sxx = Math.sin(rx), cam = 4.2;
  for (let i = 0; i < verts.length; i++) {
    const [vx, vy, vz] = verts[i], n = noise(vx * 1.1, vy * 1.1, vz * 1.1 + t * .3) * .2 * (1 + lv * 3.2), s = 1 + n;
    let x = vx * s, y = vy * s, z = vz * s, tx = x * cyy + z * syy; z = -x * syy + z * cyy; x = tx;
    tx = x * czz - y * szz; y = x * szz + y * czz; x = tx; const ty = y * cxx - z * sxx; z = y * sxx + z * cxx; y = ty;
    const p = cam / (cam - z); pos[i * 3] = cx + x * R * p; pos[i * 3 + 1] = cy + y * R * p; depth[i] = z;
  }
  // Las aristas del borde (de perfil) brillan más: efecto fresnel de la referencia
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    edgeList.forEach(([p, q]) => { const d = (depth[p] + depth[q]) / 2, b = d < -.25 ? 0 : d < .35 ? 1 : 2; if (b !== band) return; ctx.moveTo(pos[p * 3], pos[p * 3 + 1]); ctx.lineTo(pos[q * 3], pos[q * 3 + 1]); });
    ctx.strokeStyle = rgba(band === 1 ? ORANGE : SOFT, (band === 1 ? .6 : band === 0 ? .12 : .3) * (.7 + lv * .6)); ctx.lineWidth = band === 1 ? 1.2 : 1; ctx.stroke();
  }
  // Partículas
  dots.forEach((d) => { d.a += d.s * dt * (1 + lv * 3); const rad = R * (1.6 + d.r * 2.2) * (1 + lv * .1 * Math.sin(t * 2 + d.p)); ctx.fillStyle = rgba(SOFT, .12 + .3 * lv * d.z); ctx.beginPath(); ctx.arc(cx + Math.cos(d.a) * rad * 1.2, cy + Math.sin(d.a) * rad * .8, 1 + d.z * 1.6, 0, 6.283); ctx.fill(); });
  ctx.globalCompositeOperation = 'source-over';
}
requestAnimationFrame(frame);
})();
