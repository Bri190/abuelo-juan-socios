/* Sorpresa de cumpleaños: mensaje del Abuelo Juan, papel picado, confeti y mariachi.
   La música es un vals ranchero original, compuesto para esta app (herramientas/mariachi.js).
   Para usar la grabación de un mariachi de verdad, cambia el archivo de GRABACION. */
const Fiesta = (() => {
  const { $, esc } = App;
  const GRABACION = 'assets/audio/mariachi.wav';

  // ======================= MÚSICA =======================
  let pieza = null;                              // se prepara mientras la persona lee la portada
  const preparar = () => pieza = pieza || fetch(GRABACION).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).catch(() => { pieza = null; return null; });

  function reproductor() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    const ctx = new AC(), vol = ctx.createGain(); vol.connect(ctx.destination); vol.gain.value = .9; ctx.resume();
    let fuente = null, vivo = true;
    preparar().then(async b => {
      if (b instanceof ArrayBuffer) b = await ctx.decodeAudioData(b.slice(0));
      if (!b || !vivo) return;
      const tocar = () => { if (!vivo) return; fuente = ctx.createBufferSource(); fuente.buffer = b; fuente.connect(vol); fuente.onended = tocar; fuente.start(); };
      tocar();
    });
    const alOcultar = () => document.hidden ? ctx.suspend() : ctx.resume();
    document.addEventListener('visibilitychange', alOcultar);
    return {
      callar(si) { vol.gain.setTargetAtTime(si ? 0 : .9, ctx.currentTime, .05); },
      parar() { vivo = false; document.removeEventListener('visibilitychange', alOcultar); vol.gain.setTargetAtTime(0, ctx.currentTime, .15); setTimeout(() => ctx.close(), 700); }
    };
  }

  // ======================= FIESTA =======================
  const COLORES = ['#9A2318', '#D79B55', '#0E283D', '#2F6B45', '#F3E6D4', '#C4527A'];
  function confeti(cv) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
    const x = cv.getContext('2d'), e = Math.min(2, devicePixelRatio || 1); let raf = 0, ant = performance.now(); const t0 = ant;
    const medir = () => { cv.width = innerWidth * e; cv.height = innerHeight * e; }; medir();
    const P = [...Array(130)].map(() => ({ x: Math.random(), y: -Math.random() * 1.1, v: .16 + Math.random() * .2, a: Math.random() * 6, g: 2 + Math.random() * 5, w: 6 + Math.random() * 7, c: COLORES[Math.random() * COLORES.length | 0], d: Math.random() * 6 }));
    const paso = t => {
      const dt = Math.min(.05, (t - ant) / 1000); ant = t; x.clearRect(0, 0, cv.width, cv.height); let vivos = 0;
      P.forEach(p => {
        p.y += p.v * dt; p.a += p.g * dt; if (p.y > 1.05 && t - t0 < 9000) p.y = -.05; if (p.y < 1.05) vivos++;
        x.save(); x.translate((p.x + Math.sin(p.a * .4 + p.d) * .03) * cv.width, p.y * cv.height); x.rotate(p.a * .5); x.scale(1, Math.cos(p.a)); x.fillStyle = p.c; x.fillRect(-p.w * e / 2, -p.w * e / 3, p.w * e, p.w * e * .66); x.restore();
      });
      if (vivos) raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso); addEventListener('resize', medir);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', medir); };
  }
  const picado = () => `<div class="picado" aria-hidden="true">${[...Array(9)].map((_, i) => `<svg viewBox="0 0 60 70" style="--i:${i}"><path fill="${COLORES[[0, 1, 5, 3, 1, 0, 5, 3, 1][i]]}" fill-rule="evenodd" d="M2 0H58V54L51 66 44 54 37 66 30 54 23 66 16 54 9 66 2 54ZM30 14l9 11-9 11-9-11zM12 10l4 5-4 5-4-5zM48 10l4 5-4 5-4-5zM12 34l4 5-4 5-4-5zM48 34l4 5-4 5-4-5zM30 41l3.500 4-3.500 4-3.500-4z"/></svg>`).join('')}</div>`;

  // tres mensajes: cambia cada año
  const CARTAS = [
    ['Hoy la casa amaneció oliendo a café y a fiesta, porque es tu día.', 'Gracias por sentarte a esta mesa. Que este año te traiga salud, abrazos largos y motivos para reírte hasta que duela la barriga.', 'Pase lo que pase, aquí siempre tendrás un puesto guardado.'],
    ['Un año más de ti es una buena noticia para todos los que te quieren.', 'Ojalá hoy te llamen, te abracen y te digan lo mucho que vales. Y si nadie te lo ha dicho todavía, te lo digo yo: qué bueno que existes.', 'Sopla las velas despacio. Lo bueno, como el café, no se apura.'],
    ['Hoy no se trabaja de triste ni se cuentan los años: se celebran.', 'Mira todo lo que has caminado para llegar hasta aquí. Estoy orgulloso de ti, y sé que los tuyos también, los que están cerca y los que te miran desde el cielo.', 'Que nunca te falte pan en la mesa ni con quién compartirlo.']
  ];

  function abrir({ nombre, cumple }) {
    if ($('.fiesta')) return;
    preparar();
    const d = document.createElement('dialog'); d.className = 'fiesta';
    const carta = CARTAS[cumple.anio % CARTAS.length];
    d.innerHTML = `<div class="fiesta-portada">
        ${picado()}
        <img class="fiesta-taza" src="assets/tazas/pasado.webp" alt="">
        <h1>${esc(nombre)}, tienes una sorpresa</h1>
        <p>El Abuelo Juan te dejó algo por tu día. Sube el volumen.</p>
        <button class="btn" id="fi-abrir">Abrir mi sorpresa</button>
        <button class="enlace" data-cerrar>Ahora no</button>
      </div>`;
    document.body.append(d); d.showModal();
    let musica = null, quitar = () => {};
    d.addEventListener('close', () => { if (musica) musica.parar(); quitar(); d.remove(); });
    d.addEventListener('click', ev => { if (ev.target.closest('[data-cerrar]')) d.close(); });
    $('#fi-abrir', d).onclick = () => {
      try { musica = reproductor(); } catch {}
      const final = !cumple.cortesia ? '' : cumple.entregada ? '<p class="invita">Qué gusto haberte invitado hoy.</p>' : '<p class="invita"><b>Hoy la casa invita.</b> Pasa por tu cortesía de cumpleaños y trae tu cédula. Te espero con la taza caliente.</p>';
      d.innerHTML = `<canvas aria-hidden="true"></canvas>${picado()}
        <div class="fiesta-carta"><img src="${App.LOGO}" alt="Abuelo Juan">
          <h1>¡Feliz cumpleaños, ${esc(nombre)}!</h1>
          ${carta.map(p => `<p>${p}</p>`).join('')}${final}
          <p class="firma">Con cariño,<br><b>Abuelo Juan</b></p>
          <button class="btn" data-cerrar>Gracias, abuelo</button>
        </div>
        ${musica ? '<button class="sonido" id="fi-son" aria-pressed="false">Silenciar</button>' : ''}`;
      d.scrollTop = 0; quitar = confeti($('canvas', d));
      if ($('#fi-son', d)) $('#fi-son', d).onclick = ev => { const si = ev.target.getAttribute('aria-pressed') !== 'true'; ev.target.setAttribute('aria-pressed', si); ev.target.textContent = si ? 'Activar música' : 'Silenciar'; musica.callar(si); };
    };
  }
  // la primera vez que abre la app ese día sale sola; después queda en el inicio
  function alEntrar(cliente, cumple) {
    if (!cumple) return;
    const k = `aj_cumple_${cumple.anio}_${cliente.id}`;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch { return; }
    abrir({ nombre: cliente.nombres.split(' ')[0], cumple });
  }
  return { abrir, alEntrar };
})();
