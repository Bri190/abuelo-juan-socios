/* Generador de códigos QR (modo byte, corrección M, versiones 1–10).
   Sin dependencias externas. Uso: QR.dibujar(canvas, texto, {color}) */
const QR = (() => {
  // [ec por bloque, bloques g1, datos g1, bloques g2, datos g2]
  const TABLA = {1:[10,1,16,0,0],2:[16,1,28,0,0],3:[26,1,44,0,0],4:[18,2,32,0,0],5:[24,2,43,0,0],
    6:[16,4,27,0,0],7:[18,4,31,0,0],8:[22,2,38,2,39],9:[22,3,36,2,37],10:[26,4,43,1,44]};
  const ALINEA = {1:[],2:[6,18],3:[6,22],4:[6,26],5:[6,30],6:[6,34],7:[6,22,38],8:[6,24,42],9:[6,26,46],10:[6,28,50]};
  const EXP = new Array(512), LOG = new Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  function generador(n) {
    let p = [1];
    for (let i = 0; i < n; i++) {
      const q = new Array(p.length + 1).fill(0);
      for (let j = 0; j < p.length; j++) { q[j] ^= p[j]; q[j + 1] ^= mul(p[j], EXP[i]); }
      p = q;
    }
    return p;
  }
  function correccion(datos, n) {
    const g = generador(n), r = datos.concat(new Array(n).fill(0));
    for (let i = 0; i < datos.length; i++) {
      const c = r[i];
      if (c) for (let j = 0; j < g.length; j++) r[i + j] ^= mul(g[j], c);
    }
    return r.slice(datos.length);
  }

  function codificar(texto) {
    const bytes = Array.from(new TextEncoder().encode(texto));
    let ver = 0;
    for (let v = 1; v <= 10; v++) {
      const t = TABLA[v], cap = (t[1] * t[2] + t[3] * t[4]) * 8;
      if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap) { ver = v; break; }
    }
    if (!ver) throw new Error('Texto demasiado largo para el QR');
    const [ec, b1, d1, b2, d2] = TABLA[ver], capBytes = b1 * d1 + b2 * d2;
    const bits = [];
    const poner = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    poner(4, 4); poner(bytes.length, ver < 10 ? 8 : 16);
    bytes.forEach(b => poner(b, 8));
    poner(0, Math.min(4, capBytes * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const datos = [];
    for (let i = 0; i < bits.length; i += 8) datos.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let p = 0; datos.length < capBytes; p++) datos.push(p % 2 ? 0x11 : 0xec);

    const bloques = [], ecBloques = [];
    let k = 0;
    for (let i = 0; i < b1 + b2; i++) {
      const n = i < b1 ? d1 : d2, blq = datos.slice(k, k + n);
      k += n; bloques.push(blq); ecBloques.push(correccion(blq, ec));
    }
    const final = [];
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) bloques.forEach(b => { if (i < b.length) final.push(b[i]); });
    for (let i = 0; i < ec; i++) ecBloques.forEach(b => final.push(b[i]));
    return { ver, final };
  }

  function matriz(texto) {
    const { ver, final } = codificar(texto);
    const n = 17 + ver * 4;
    const m = Array.from({ length: n }, () => new Array(n).fill(false));
    const fn = Array.from({ length: n }, () => new Array(n).fill(false));
    const fijo = (cx, cy, v) => { m[cy][cx] = v; fn[cy][cx] = true; };

    for (let i = 0; i < n; i++) { fijo(6, i, i % 2 === 0); fijo(i, 6, i % 2 === 0); }
    const buscador = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), xx = cx + dx, yy = cy + dy;
        if (xx >= 0 && xx < n && yy >= 0 && yy < n) fijo(xx, yy, d !== 2 && d !== 4);
      }
    };
    buscador(3, 3); buscador(n - 4, 3); buscador(3, n - 4);
    const al = ALINEA[ver];
    al.forEach((a, i) => al.forEach((b, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        fijo(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const formato = mascara => {
      const d = (0 << 3) | mascara; let r = d;
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) fijo(8, i, bit(i));
      fijo(8, 7, bit(6)); fijo(8, 8, bit(7)); fijo(7, 8, bit(8));
      for (let i = 9; i < 15; i++) fijo(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) fijo(n - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) fijo(8, n - 15 + i, bit(i));
      fijo(8, n - 8, true);
    };
    formato(0);
    if (ver >= 7) {
      let r = ver;
      for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (ver << 12) | r;
      for (let i = 0; i < 18; i++) {
        const v = ((b >>> i) & 1) === 1, a = n - 11 + (i % 3), c = Math.floor(i / 3);
        fijo(a, c, v); fijo(c, a, v);
      }
    }
    let i = 0;
    for (let der = n - 1; der >= 1; der -= 2) {
      if (der === 6) der = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
        const cx = der - j, sube = ((der + 1) & 2) === 0, cy = sube ? n - 1 - vert : vert;
        if (!fn[cy][cx] && i < final.length * 8) { m[cy][cx] = ((final[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
      }
    }
    const MASC = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
      (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0];
    const aplicar = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y][x] && MASC[k](x, y)) m[y][x] = !m[y][x]; };
    const penal = () => {
      let p = 0, osc = 0;
      const linea = get => {
        let run = 1;
        for (let a = 1; a <= n; a++) {
          if (a < n && get(a) === get(a - 1)) run++;
          else { if (run >= 5) p += 3 + run - 5; run = 1; }
        }
        const patron = [1,0,1,1,1,0,1,0,0,0,0];
        for (let a = 0; a + 11 <= n; a++) {
          let f = true, r = true;
          for (let q = 0; q < 11; q++) { const v = get(a + q) ? 1 : 0; if (v !== patron[q]) f = false; if (v !== patron[10 - q]) r = false; }
          if (f || r) p += 40;
        }
      };
      for (let y = 0; y < n; y++) linea(a => m[y][a]);
      for (let x = 0; x < n; x++) linea(a => m[a][x]);
      for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
        const c = m[y][x];
        if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3;
      }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) osc++;
      p += (Math.ceil(Math.abs(osc * 20 - n * n * 10) / (n * n)) - 1) * 10;
      return p;
    };
    let mejor = 0, minimo = Infinity;
    for (let k = 0; k < 8; k++) {
      aplicar(k); formato(k);
      const p = penal();
      if (p < minimo) { minimo = p; mejor = k; }
      aplicar(k);
    }
    aplicar(mejor); formato(mejor);
    return m;
  }

  function dibujar(canvas, texto, opciones = {}) {
    const m = matriz(texto), n = m.length, borde = 4, total = n + borde * 2;
    const lado = opciones.tamano || 240, dpr = window.devicePixelRatio || 1;
    canvas.width = canvas.height = Math.round(lado * dpr);
    canvas.style.width = canvas.style.height = lado + 'px';
    const ctx = canvas.getContext('2d'), celda = canvas.width / total;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = opciones.color || '#0E283D';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
      if (m[y][x]) ctx.fillRect(Math.floor((x + borde) * celda), Math.floor((y + borde) * celda), Math.ceil(celda), Math.ceil(celda));
  }
  return { matriz, dibujar };
})();
