/* REVUELVE TU DÍA — taza vista desde arriba con café que se revuelve.
   La superficie es una textura de crema generada con ruido; cada cuadro se
   deforma en espiral (más rápido en el centro que en los bordes) para formar
   el remolino. Uso: const t = Taza.crear(canvas); t.revolver(alTerminar); t.quieta() */
const Taza = (() => {
  const RES = 170;                      // resolución de la superficie del café

  function ruido(semilla) {
    const p = new Uint8Array(512), r = mulberry(semilla);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 256; i++) p[i + 256] = p[i];
    const f = t => t * t * (3 - 2 * t), g = (h, x, y) => ((h & 1) ? x : -x) + ((h & 2) ? y : -y);
    return (x, y) => {
      const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, xf = x - Math.floor(x), yf = y - Math.floor(y);
      const u = f(xf), v = f(yf);
      const a = g(p[p[X] + Y], xf, yf), b = g(p[p[X + 1] + Y], xf - 1, yf), c = g(p[p[X] + Y + 1], xf, yf - 1), d = g(p[p[X + 1] + Y + 1], xf - 1, yf - 1);
      return (a + u * (b - a)) + v * ((c + u * (d - c)) - (a + u * (b - a)));
    };
  }
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // textura en coordenadas polares: [radio][ángulo] → color
  function texturaPolar() {
    const NR = 110, NA = 512, tex = new Float32Array(NR * NA * 3), n = ruido(7), n2 = ruido(19);
    for (let ri = 0; ri < NR; ri++) {
      const r = ri / (NR - 1);
      for (let ai = 0; ai < NA; ai++) {
        const a = ai / NA * Math.PI * 2, x = Math.cos(a) * r * 3, y = Math.sin(a) * r * 3;
        let v = 0, amp = 1, fr = 1;
        for (let o = 0; o < 4; o++) { v += n(x * fr + 10, y * fr + 10) * amp; amp *= .5; fr *= 2.1; }
        const vetas = n2(x * 1.4 + 3, y * 4.5 + 3);                       // vetas de crema
        let crema = .22 + v * .6 + Math.max(0, vetas) * .55;
        crema += Math.pow(r, 5) * .5;                                      // la crema se pega al borde
        crema = Math.min(1, Math.max(0, crema));
        crema = crema * crema * (3 - 2 * crema);                            // más contraste entre café y crema
        // mezcla entre café casi negro y crema avellana
        const R = 34 + crema * 148, G = 19 + crema * 96, B = 11 + crema * 58;
        const k = (ri * NA + ai) * 3;
        tex[k] = R; tex[k + 1] = G; tex[k + 2] = B;
      }
    }
    // burbujas pequeñas cerca del borde
    const rr = mulberry(3);
    for (let i = 0; i < 90; i++) {
      const ri = Math.floor(NR * (.7 + rr() * .29)), ai = Math.floor(rr() * NA), s = 1 + Math.floor(rr() * 2);
      for (let dr = -s; dr <= s; dr++) for (let da = -s * 2; da <= s * 2; da++) {
        const R2 = ri + dr, A2 = (ai + da + NA) % NA;
        if (R2 < 0 || R2 >= NR) continue;
        const k = (R2 * NA + A2) * 3, borde = Math.abs(dr) === s || Math.abs(da) >= s * 2 - 1;
        const l = borde ? 1.18 : .9;
        tex[k] *= l; tex[k + 1] *= l; tex[k + 2] *= l;
      }
    }
    return { tex, NR, NA };
  }

  function crear(canvas) {
    const ctx = canvas.getContext('2d');
    const T = texturaPolar();
    const sup = document.createElement('canvas'); sup.width = sup.height = RES;
    const sctx = sup.getContext('2d'), img = sctx.createImageData(RES, RES);
    // precálculo polar de cada píxel de la superficie
    const PR = new Float32Array(RES * RES), PA = new Float32Array(RES * RES);
    for (let y = 0; y < RES; y++) for (let x = 0; x < RES; x++) {
      const dx = (x + .5) / RES * 2 - 1, dy = (y + .5) / RES * 2 - 1;
      PR[y * RES + x] = Math.hypot(dx, dy); PA[y * RES + x] = Math.atan2(dy, dx);
    }
    let fase = 0, profundidad = 0, cuchara = null, raf = 0, lado = 0;

    function pintarSuperficie() {
      const d = img.data, { tex, NR, NA } = T, dosPi = Math.PI * 2;
      for (let i = 0; i < RES * RES; i++) {
        const r = PR[i], o = i * 4;
        if (r > 1) { d[o + 3] = 0; continue; }
        // remolino: el centro gira más que el borde
        const giro = fase * (0.3 + 1.05 / (0.5 + r * 2.4));
        let a = (PA[i] - giro) % dosPi; if (a < 0) a += dosPi;
        const ai = Math.floor(a / dosPi * NA) % NA, ri = Math.min(NR - 1, Math.floor(r * (NR - 1)));
        const k = (ri * NA + ai) * 3;
        // vórtice: el centro se hunde y se oscurece al revolver
        const hundido = profundidad * Math.max(0, 1 - r / .55);
        const sombra = 1 - hundido * hundido * .75;
        // luz de ventana arriba a la izquierda + sombra interna en el borde
        const lx = Math.cos(PA[i] + 2.3) * r;
        const brillo = 1 + Math.max(0, lx) * .12 - Math.pow(r, 10) * .45;
        d[o] = tex[k] * sombra * brillo; d[o + 1] = tex[k + 1] * sombra * brillo; d[o + 2] = tex[k + 2] * sombra * brillo; d[o + 3] = 255;
      }
      sctx.putImageData(img, 0, 0);
    }

    function medir() {
      const dpr = Math.min(2, window.devicePixelRatio || 1), css = canvas.clientWidth || 320;
      if (lado !== css * dpr) { lado = css * dpr; canvas.width = canvas.height = lado; }
    }

    // el plato y la taza se dibujan una sola vez y se reutilizan en cada cuadro
    let vajilla = null;
    function dibujarVajilla(W) {
      vajilla = document.createElement('canvas'); vajilla.width = vajilla.height = W;
      const ctx = vajilla.getContext('2d'), c = W / 2, Rplato = W * .47, Rtaza = W * .345;
      // sombra y plato
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = W * .06; ctx.shadowOffsetY = W * .025;
      ctx.beginPath(); ctx.arc(c, c, Rplato, 0, Math.PI * 2); ctx.fillStyle = '#efe6d8'; ctx.fill(); ctx.restore();
      let g = ctx.createRadialGradient(c - W * .1, c - W * .12, W * .05, c, c, Rplato);
      g.addColorStop(0, '#fbf7f0'); g.addColorStop(.7, '#ece2d2'); g.addColorStop(1, '#d5c6b0');
      ctx.beginPath(); ctx.arc(c, c, Rplato, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); ctx.arc(c, c, Rplato * .8, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(120,96,70,.18)'; ctx.lineWidth = W * .006; ctx.stroke();
      // borde azul del plato: guiño al aro del logotipo
      ctx.beginPath(); ctx.arc(c, c, Rplato * .955, -Math.PI * .15, Math.PI * 1.55); ctx.strokeStyle = '#0E283D'; ctx.lineWidth = W * .012; ctx.lineCap = 'round'; ctx.stroke();
      // asa
      ctx.save(); ctx.translate(c, c); ctx.rotate(.35);
      ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = W * .02; ctx.shadowOffsetY = W * .01;
      ctx.beginPath(); ctx.roundRect(Rtaza * .86, -W * .045, W * .16, W * .09, W * .045); ctx.fillStyle = '#f4efe7'; ctx.fill();
      ctx.restore();
      // taza
      ctx.save(); ctx.shadowColor = 'rgba(40,24,10,.35)'; ctx.shadowBlur = W * .035; ctx.shadowOffsetY = W * .015;
      ctx.beginPath(); ctx.arc(c, c, Rtaza, 0, Math.PI * 2); ctx.fillStyle = '#fbf8f3'; ctx.fill(); ctx.restore();
      g = ctx.createRadialGradient(c - Rtaza * .4, c - Rtaza * .4, 0, c, c, Rtaza);
      g.addColorStop(0, '#ffffff'); g.addColorStop(.85, '#f1ebe2'); g.addColorStop(1, '#d9cfc0');
      ctx.beginPath(); ctx.arc(c, c, Rtaza, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    }

    function dibujar() {
      medir();
      const W = lado, c = W / 2, Rcafe = W * .285;
      let g;
      if (!vajilla || vajilla.width !== canvas.width) dibujarVajilla(canvas.width);
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(vajilla, 0, 0);
      // café
      pintarSuperficie();
      ctx.save(); ctx.beginPath(); ctx.arc(c, c, Rcafe, 0, Math.PI * 2); ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sup, c - Rcafe, c - Rcafe, Rcafe * 2, Rcafe * 2);
      // reflejo de luz que no gira (la luz viene de afuera)
      g = ctx.createRadialGradient(c - Rcafe * .45, c - Rcafe * .5, 0, c - Rcafe * .45, c - Rcafe * .5, Rcafe * .5);
      g.addColorStop(0, 'rgba(255,240,215,.22)'); g.addColorStop(1, 'rgba(255,240,215,0)');
      ctx.fillStyle = g; ctx.fillRect(c - Rcafe, c - Rcafe, Rcafe * 2, Rcafe * 2);
      ctx.restore();
      // labio interior de la taza
      ctx.beginPath(); ctx.arc(c, c, Rcafe + W * .004, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(90,60,35,.35)'; ctx.lineWidth = W * .008; ctx.stroke();
      if (cuchara) dibujarCuchara(c, Rcafe, W);
    }

    function dibujarCuchara(c, Rcafe, W) {
      const { angulo, entrada } = cuchara;
      const rr = Rcafe * .5 * entrada + Rcafe * 1.4 * (1 - entrada);
      const bx = c + Math.cos(angulo) * rr, by = c + Math.sin(angulo) * rr;
      // el mango apunta hacia afuera de la taza
      const ang = angulo + .55;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(ang);
      ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = W * .02; ctx.shadowOffsetY = W * .012;
      const metal = ctx.createLinearGradient(0, -W * .02, 0, W * .02);
      metal.addColorStop(0, '#f2f3f5'); metal.addColorStop(.5, '#a9adb3'); metal.addColorStop(1, '#e6e7ea');
      ctx.fillStyle = metal;
      ctx.beginPath(); ctx.ellipse(0, 0, W * .04, W * .027, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(W * .03, -W * .007); ctx.lineTo(W * .33, -W * .012); ctx.lineTo(W * .33, W * .012); ctx.lineTo(W * .03, W * .007); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    function revolver(alTerminar, alCalmar) {
      cancelAnimationFrame(raf);
      const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const DUR = reducido ? 1200 : 5200, ini = performance.now();
      let avisado = false, angCuchara = -Math.PI / 2, previo = ini;
      const paso = ahora => {
        const ritmo = Math.min(4, Math.max(0, ahora - previo) / 16.7); previo = ahora;   // misma velocidad en teléfonos lentos
        const t = Math.min(1, (ahora - ini) / DUR), s = t * DUR / 1000;   // segundos
        // velocidad del líquido: sube, se mantiene y se frena
        let vel;
        if (s < 1.4) vel = s / 1.4; else if (s < 2.8) vel = 1; else vel = Math.max(0, 1 - (s - 2.8) / 2.4);
        vel = reducido ? .3 * (1 - t) : vel;
        fase += vel * 0.075 * ritmo;
        profundidad = Math.min(1, vel * 1.1) * .9;
        if (s < 3.1 && !reducido) {
          angCuchara += (.05 + vel * .11) * ritmo;
          const entrada = s < .45 ? s / .45 : (s > 2.6 ? Math.max(0, 1 - (s - 2.6) / .5) : 1);
          cuchara = { angulo: angCuchara, entrada };
        } else cuchara = null;
        dibujar();
        if (!avisado && (s > 3 || reducido && t > .3)) { avisado = true; alCalmar && alCalmar(); }
        if (t < 1) raf = requestAnimationFrame(paso);
        else { profundidad = 0; cuchara = null; dibujar(); alTerminar && alTerminar(); }   // al terminar queda quieta: no gasta batería
      };
      raf = requestAnimationFrame(paso);
    }

    function quieta(yaRevuelta) { cancelAnimationFrame(raf); fase = yaRevuelta ? 9.5 : 0.6; profundidad = 0; cuchara = null; dibujar(); }
    function detener() { cancelAnimationFrame(raf); }
    quieta();
    return { revolver, quieta, detener, redibujar: dibujar };
  }
  return { crear };
})();
