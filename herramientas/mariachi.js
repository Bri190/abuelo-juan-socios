/* Partitura e instrumentos del vals original de cumpleaños (assets/audio/mariachi.wav).
   La app no carga este archivo: solo sirve para volver a generar la música con componer(). */
  // ======================= MÚSICA =======================
  const PULSO = 60 / 164;                        // un tiempo de vals
  const ACORDES = { G: [43, [55, 59, 62, 67, 71]], G7: [43, [55, 59, 62, 65, 71]], C: [48, [55, 60, 64, 67, 72]], D7: [50, [57, 60, 62, 66, 72]] };
  const ARMONIA = 'G G D7 D7 D7 D7 G G G G7 C C G D7 G G C C G G D7 D7 G G7 C C G G D7 D7 G G'.split(' ');
  // melodía: [nota MIDI o 0 = silencio, tiempos]; 16 compases de trompetas y 16 de violines con trompetas al final
  const A = [[74, 1], [79, 1], [83, 1], [83, 2], [81, 1], [81, 1], [78, 1], [81, 1], [84, 2], [83, 1], [81, 1], [78, 1], [74, 1], [76, 1], [78, 1], [81, 1], [79, 3], [0, 1], [74, 1], [79, 1],
    [83, 1], [83, 1], [84, 1], [86, 2], [83, 1], [84, 1], [83, 1], [81, 1], [79, 2], [76, 1], [74, 1], [79, 1], [83, 1], [81, 2], [78, 1], [79, 3], [79, 2], [0, 1]];
  const B = [[79, 2], [76, 1], [84, 2], [79, 1], [83, 2], [79, 1], [74, 3], [78, 2], [81, 1], [84, 2], [81, 1], [83, 3], [74, 1], [79, 1], [83, 1],
    [88, 2], [86, 1], [84, 2], [81, 1], [83, 2], [79, 1], [74, 2], [79, 1], [81, 1], [83, 1], [84, 1], [81, 1], [78, 1], [74, 1], [79, 2], [83, 1], [78, 1], [79, 2]];
  const ESCALA = [0, 2, 4, 6, 7, 9, 11];         // sol mayor
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function tercera(m) { let n = m, k = 0; while (k < 2) { n--; if (ESCALA.includes(((n % 12) + 12) % 12)) k++; } return n; }

  // cuerda pulsada (Karplus-Strong): suena a guitarra de verdad, no a teclado
  const cuerdas = {};
  function cuerda(ctx, midi, seg, brillo) {
    const k = midi + '|' + seg + '|' + brillo; if (cuerdas[k]) return cuerdas[k];
    const sr = ctx.sampleRate, n = Math.floor(sr * seg), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), p = Math.max(2, Math.round(sr / hz(midi)));
    let ant = 0; for (let i = 0; i < p; i++) { const r = Math.random() * 2 - 1; ant += (r - ant) * brillo; d[i] = ant; }
    const perdida = Math.pow(.001, p / (sr * seg * .9));
    for (let i = p; i < n; i++) d[i] = perdida * .5 * (d[i - p] + d[i - p + 1 < i ? i - p + 1 : i - p]);
    for (let i = 0; i < 400 && i < n; i++) d[n - 1 - i] *= i / 400;
    return cuerdas[k] = b;
  }

  async function componer() {
    const sr = 44100, total = 96 * PULSO + 2.2;
    const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, Math.ceil(total * sr), sr);
    const mezcla = ctx.createGain(), comp = ctx.createDynamicsCompressor(), salida = ctx.createGain();
    comp.threshold.value = -16; comp.ratio.value = 3; salida.gain.value = 1.25;
    mezcla.connect(comp); comp.connect(salida); salida.connect(ctx.destination);
    // eco de plaza
    const ir = ctx.createBuffer(2, sr * 1.7, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
    const eco = ctx.createConvolver(), ecoG = ctx.createGain(); eco.buffer = ir; ecoG.gain.value = .2; eco.connect(ecoG); ecoG.connect(mezcla);
    const pista = (vol, pan) => { const g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); g.gain.value = vol; if (p.pan) p.pan.value = pan; g.connect(p); p.connect(mezcla); p.connect(eco); return g; };
    const guitarron = pista(.95, -.1), vihuela = pista(.34, .35), t1 = pista(.17, -.3), t2 = pista(.13, .25), violines = pista(.085, .05);
    const pulsar = (t, midi, seg, brillo, vol, dest) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = cuerda(ctx, midi, seg, brillo); g.gain.value = vol; s.connect(g); g.connect(dest); s.start(t); };

    ARMONIA.forEach((nombre, i) => {
      const [bajo, voces] = ACORDES[nombre], t = i * 3 * PULSO, final = i === 31;
      const raiz = i % 2 && ARMONIA[i - 1] === nombre ? bajo + (bajo > 45 ? -5 : 7) : bajo;
      if (final) { [[0, 'D7'], [1, 'G']].forEach(([b, a]) => { pulsar(t + b * PULSO, ACORDES[a][0], 1.5, .25, .9, guitarron); ACORDES[a][1].forEach((m, k) => pulsar(t + b * PULSO + k * .01, m, 1.1, .8, .75, vihuela)); }); return; }
      pulsar(t, raiz, 1.3, .22, .9, guitarron); pulsar(t + .012, raiz + 12, 1.1, .22, .45, guitarron);
      [1, 2].forEach(b => { const v = b === 1 ? voces : [...voces].reverse(); v.forEach((m, k) => pulsar(t + b * PULSO + k * .011, m, .42, .85, .62 - k * .04, vihuela)); });
      if (i % 4 === 3) voces.forEach((m, k) => pulsar(t + 2.5 * PULSO + k * .008, m, .3, .85, .4, vihuela));
    });

    // trompeta: diente de sierra con el brillo que abre y cierra como al soplar
    function trompeta(t, midi, dur, dest) {
      const f = hz(midi), o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), v = ctx.createOscillator(), vg = ctx.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; lp.type = 'lowpass'; lp.Q.value = 1.1;
      [o, o2].forEach((x, k) => { x.frequency.setValueAtTime(f * .975, t); x.frequency.exponentialRampToValueAtTime(f, t + .05); x.detune.value = k ? 4 : -3; });
      lp.frequency.setValueAtTime(f * 1.4, t); lp.frequency.linearRampToValueAtTime(Math.min(9000, f * 6.5), t + .06); lp.frequency.linearRampToValueAtTime(Math.min(7000, f * 4), t + Math.max(.1, dur * .7));
      const fin = t + dur * .94; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .028); g.gain.linearRampToValueAtTime(.72, t + .12); g.gain.setValueAtTime(.72, Math.max(t + .13, fin - .06)); g.gain.linearRampToValueAtTime(0, fin + .02);
      v.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); if (dur > .5) vg.gain.linearRampToValueAtTime(f * .009, t + dur * .6);
      const g2 = ctx.createGain(); g2.gain.value = .3;
      v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency); o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(dest);
      [o, o2, v].forEach(x => { x.start(t); x.stop(fin + .05); });
    }
    function violin(t, midi, dur) {
      const f = hz(midi), lp = ctx.createBiquadFilter(), g = ctx.createGain(), v = ctx.createOscillator(), vg = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 3600; v.frequency.value = 5.9; vg.gain.value = f * .006; v.connect(vg);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + Math.min(.09, dur * .3)); g.gain.setValueAtTime(.85, t + dur * .8); g.gain.linearRampToValueAtTime(0, t + dur * 1.04);
      [-9, 0, 8].forEach(c => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; vg.connect(o.frequency); o.connect(lp); o.start(t); o.stop(t + dur * 1.08); });
      lp.connect(g); g.connect(violines); v.start(t); v.stop(t + dur * 1.08);
    }
    let p = 0;
    A.forEach(([m, d]) => { if (m) { trompeta(p * PULSO, m, d * PULSO, t1); trompeta(p * PULSO + .008, tercera(m), d * PULSO, t2); } p += d; });
    B.forEach(([m, d]) => {
      if (m) { violin(p * PULSO, m, d * PULSO); violin(p * PULSO, tercera(m), d * PULSO); if (p >= 72) { trompeta(p * PULSO, m, d * PULSO, t1); trompeta(p * PULSO + .008, tercera(m), d * PULSO, t2); } }
      p += d;
    });
    // respuestas de trompeta mientras cantan los violines
    [[57, 74, 79, 83], [66, 79, 83, 86]].forEach(([b, ...n]) => n.forEach((m, k) => trompeta((b + k) * PULSO, m, PULSO * .8, t2)));
    return ctx.startRendering();
  }

