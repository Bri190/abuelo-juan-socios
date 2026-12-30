/* App del cliente: acceso, inicio, mi café diario, revuelve tu día, historial y perfil. */
const Cliente = (() => {
  const { $, $$, esc, api, aviso, aro, ahora, fecha, hora, fechaHora, dinero, iniciales, enviarFormulario, alSalir, LOGO, DIA } = App;
  const raiz = () => $('#app');
  const MENU_LOCAL = 'https://abuelojuanmenu.blogspot.com/2022/10/menu-abuelo-juan-ambato.html';
  const FOTO_ACCESO = 'assets/fotos/acceso.jpg';
  const img = (url, w = 600) => !url ? '' : /^https?:/.test(url) ? `${url}${url.includes('?') ? '&' : '?'}w=${w}&q=70&auto=format&fit=crop` : url;

  const ICONOS = {
    inicio: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
    cafe: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3.5c0 1 1 1.5 1 2.5M11.5 3.5c0 1 1 1.5 1 2.5"/>',
    revuelve: '<circle cx="12" cy="12" r="8"/><path d="M12 8.5a3.5 3.5 0 1 1-3.4 4.3"/><path d="M12 12h.01"/>',
    historial: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5M12 8v4l3 2"/>',
    perfil: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>'
  };
  const icono = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[n]}</svg>`;

  const trazo = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const MAS = `<span class="mas" aria-hidden="true">${trazo('M12 5v14M5 12h14')}</span>`;

  // taza vista desde arriba; si el local puso su propia foto, se usa esa en un círculo
  const TAZAS = ['pasado', 'americano', 'espresso', 'te'];
  function taza(b) {
    const dibujada = TAZAS.includes(b.id) && (!b.foto || b.foto.startsWith('assets/fotos/'));
    return `<img class="taza ${dibujada ? '' : 'foto'}" src="${esc(dibujada ? `assets/tazas/${b.id}.webp` : img(b.foto, 400) || LOGO)}" alt="" draggable="false">`;
  }

  // comillas dentro de la frase: simples, porque la frase ya va entre comillas dobles
  const cita = s => String(s).replace(/"([^"]*)"/g, '‘$1’');
  // las frases largas van un poco más pequeñas para que quepan en la taza
  const enTaza = s => { const p = $('#frase-taza'); p.textContent = cita(s); p.classList.toggle('larga', s.length > 62); };

  let estado = null;

  async function mostrar(seccion, sub) {
    const publicas = ['entrar', 'registro', 'recuperar'];
    if (publicas.includes(seccion)) {
      if (App.sesiones.cliente()) { location.hash = '#/inicio'; return; }
      return ({ entrar: vistaEntrar, registro: vistaRegistro, recuperar: vistaRecuperar })[seccion]();
    }
    if (!App.sesiones.cliente()) { location.hash = '#/entrar'; return; }
    const vistas = { inicio: vistaInicio, cafe: vistaCafe, revuelve: vistaRevuelve, historial: vistaHistorial, perfil: vistaPerfil, membresia: vistaMembresia };
    const vista = vistas[seccion] || vistaInicio;
    // si los datos siguen al día se dibuja al instante; si no, se piden primero
    const turno = ++vez, dueno = App.sesiones.cliente();
    if (!estado || estado.dueno !== dueno || App.sucio) {
      if (!$('.cliente')) raiz().innerHTML = '<div class="espera" style="min-height:80vh;align-content:center"><div class="girador"></div></div>';
      try { await traerEstado(); }
      catch (e) { if (e.codigo === 'red' && turno === vez) App.sinConexion(e.message); return; }
      if (turno !== vez) return;          // la persona ya pasó a otra pantalla
    }
    marco(seccion in vistas ? seccion : 'inicio');
    avisoActivada();
    if (!estado.solicitud) Fiesta.alEntrar(estado.cliente, estado.cumple);
    if (!estado.membresia && !['historial', 'perfil', 'membresia'].includes(seccion)) return bloqueo();
    if (estado.membresia) App.alVencer = () => App.navegar();
    try { await vista(sub); } catch (e) { if (e.codigo === 'red') aviso(e.message, true); else if (e.codigo !== 'sin_sesion') throw e; }
  }
  let vez = 0;
  async function traerEstado() {
    const dueno = App.sesiones.cliente(), nuevo = await api('cliente/estado');
    estado = nuevo; estado.dueno = dueno; App.sucio = false;
  }

  // Cada pocos segundos pregunta si algo cambió desde otro aparato o desde caja
  App.vigilar(6000, async () => {
    if (!estado || $('#tarjeta')) return;          // la pantalla del QR tiene su propia vigilancia
    const vencio = estado.membresia && ahora() > estado.membresia.vence;   // terminó el año con la app abierta
    const { pulso } = await api('cliente/pulso');
    if (pulso === estado.pulso && !vencio) return;
    const firma = e => JSON.stringify([e.beneficio, e.membresia, e.pendiente, e.siguiente, e.solicitud, e.frase && e.frase.fecha, e.cliente, e.cumple]);
    const antes = firma(estado);
    await traerEstado();
    if (firma(estado) !== antes && !App.enUso() && !document.querySelector('#revolver[data-girando]')) App.navegar();
  });

  function marco(activa) {
    const c = estado.cliente;
    const h = new Date(ahora()).getHours();
    const saludo = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
    const enlaces = [['inicio', 'Inicio'], ['cafe', 'Mi café'], ['revuelve', 'Revuelve'], ['historial', 'Diario'], ['perfil', 'Perfil']];
    raiz().innerHTML = `<div class="cliente">
      <nav class="navegacion" aria-label="Principal">
        <a class="marca-nav" href="#/inicio" aria-label="Inicio"><img src="${LOGO}" alt="Abuelo Juan, Cafetería y Parrillada"></a>
        ${enlaces.map(([r, t]) => `<a href="#/${r}" class="${activa === r || (activa === 'membresia' && r === 'perfil') ? 'activo' : ''}" ${activa === r ? 'aria-current="page"' : ''}>${icono(r)}<span>${t}</span></a>`).join('')}
      </nav>
      <div>
        <header class="cabecera">
          <img class="marca" src="${LOGO}" alt="Abuelo Juan">
          <div class="quien"><p>${saludo},</p><h1>${esc(c.nombres.split(' ')[0])}</h1></div>
          <a class="avatar" href="#/perfil" aria-label="Mi perfil">${c.foto ? `<img src="${c.foto}" alt="">` : esc(iniciales(c.nombres, c.apellidos))}</a>
        </header>
        <main class="contenido" id="vista"></main>
      </div>
    </div>`;
  }
  const vista = () => $('#vista');

  // "Tu membresía ya está activa": sale una sola vez y se va sola
  function avisoActivada() {
    const m = estado.membresia; if (!m) return;
    const k = 'aj_activada_' + m.id;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch { return; }
    const d = document.createElement('div');
    d.className = 'activada'; d.setAttribute('role', 'status');
    d.innerHTML = `<b>¡Tu membresía ya está activa!</b><span>Disfruta tu café de cada día hasta el 31 de diciembre de ${m.anio}.</span>`;
    vista().before(d);
    setTimeout(() => d.remove(), 9000);
  }

  // sin membresía la app queda bloqueada con la invitación a activarla
  function bloqueo() {
    const e = estado, p = e.pendiente, plan = p && e.planes.find(x => x.id === p.plan);
    const titulo = p ? 'Solo falta tu pago en caja' : e.anterior ? `Tu membresía ${e.anterior} terminó` : 'Activa tu membresía';
    const texto = p ? `Acércate a caja con tu cédula y paga ${plan ? dinero(plan.precio) : ''} por tu membresía ${esc(planNombre(p.plan))}. La app se desbloquea sola en ese momento.`
      : `${e.anterior ? 'Actívala otra vez para seguir disfrutando' : 'Con ella tienes'} una bebida cada día. Se paga una sola vez y te sirve hasta el 31 de diciembre de ${e.anioDePago}.`;
    vista().innerHTML = `${tarjetaCumple()}<section class="bloqueado seccion">
        <svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="#F0C48A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2"/></svg>
        <h1>${titulo}</h1><p class="nota">${texto}</p>
        <a class="btn ${p ? 'sobre-azul' : ''}" href="#/membresia">${p ? 'Cambiar de plan' : 'Activar mi membresía'}</a>
      </section>
      <section class="seccion"><a class="menu-local" href="${MENU_LOCAL}" target="_blank" rel="noopener"><div><span class="etiqueta">Cafetería & Parrillada</span><h3>Ver el menú del local</h3></div><span class="flecha" aria-hidden="true">↗</span></a></section>`;
    activarCumple();
  }

  // ======================= ACCESO =======================
  function pantallaAcceso(html) {
    raiz().innerHTML = `<div class="acceso">
      <aside class="acceso-foto" style="background-image:url('${FOTO_ACCESO}')">
        <blockquote>Un café al día, una razón para sonreír.</blockquote>
        <p>El programa de socios de Abuelo Juan: tu bebida de cada día, todo el año, con solo mostrar tu código en caja.</p>
      </aside>
      <section class="acceso-form"><img class="acceso-logo" src="${LOGO}" alt="Abuelo Juan, Cafetería y Parrillada">${html}</section>
    </div>`;
  }

  function vistaEntrar() {
    pantallaAcceso(`
      <h1>Hola de nuevo</h1>
      <p class="nota">Entra con tu correo o tu número de cédula.</p>
      <form id="f" novalidate>
        <div class="error-form oculto" role="alert"></div>
        <div class="campo"><label for="u">Correo o cédula</label><input id="u" name="usuario" autocomplete="username" required></div>
        <div class="campo"><label for="p">Contraseña</label><input id="p" name="password" type="password" autocomplete="current-password" required></div>
        <button class="btn ancho" type="submit">Entrar</button>
      </form>
      <div class="acceso-pie">
        <a href="#/recuperar">Olvidé mi contraseña</a>
        <span>¿Primera vez? <a href="#/registro"><b>Crea tu cuenta</b></a></span>
      </div>`);
    enviarFormulario($('#f'), async d => {
      const r = await api('auth/login', d, 'cliente');
      App.sesiones.poner('cliente', r.token);
      location.hash = '#/inicio';
    });
  }

  function vistaRegistro() {
    pantallaAcceso(`
      <h1>Crea tu cuenta</h1>
      <p class="nota">Tu cuenta y tu membresía son personales: una por persona, ligadas a tu identificación.</p>
      <form id="f" novalidate>
        <div class="error-form oculto" role="alert"></div>
        <div class="fila-campos">
          <div class="campo"><label for="n">Nombres</label><input id="n" name="nombres" autocomplete="given-name" required></div>
          <div class="campo"><label for="a">Apellidos</label><input id="a" name="apellidos" autocomplete="family-name" required></div>
        </div>
        <div class="campo"><label for="i">Cédula o pasaporte</label><input id="i" name="identificacion" inputmode="text" required><small>La cédula se valida con su dígito verificador.</small></div>
        <div class="campo"><label for="e">Correo electrónico</label><input id="e" name="email" type="email" autocomplete="email" required></div>
        <div class="fila-campos">
          <div class="campo"><label for="t">Teléfono</label><input id="t" name="telefono" type="tel" autocomplete="tel" placeholder="09XXXXXXXX" required></div>
          <div class="campo"><label for="fn">Fecha de nacimiento</label><input id="fn" name="nacimiento" type="date" required></div>
        </div>
        <div class="campo"><label for="p">Contraseña</label><input id="p" name="password" type="password" autocomplete="new-password" required><small>Mínimo 8 caracteres, con letras y números.</small></div>
        <label class="check"><input type="checkbox" name="acepto" required> <span>Acepto que Abuelo Juan use mis datos solo para administrar mi membresía, según la Ley Orgánica de Protección de Datos Personales.</span></label>
        <button class="btn ancho" type="submit">Crear cuenta</button>
      </form>
      <div class="acceso-pie"><span>¿Ya tienes cuenta? <a href="#/entrar"><b>Entra aquí</b></a></span></div>`);
    enviarFormulario($('#f'), async d => {
      if (!d.acepto) throw new Error('Debes aceptar el tratamiento de tus datos para continuar.');
      const r = await api('auth/registro', d, 'cliente');
      App.sesiones.poner('cliente', r.token);
      aviso('¡Bienvenido a Abuelo Juan! Elige tu membresía para empezar.');
      location.hash = '#/membresia';
    });
  }

  function vistaRecuperar() {
    pantallaAcceso(`
      <h1>Crea una nueva contraseña</h1>
      <form id="f1" novalidate>
        <p class="nota" style="margin-bottom:1.2rem">Escribe el correo de tu cuenta y te enviamos un código.</p>
        <div class="error-form oculto" role="alert"></div>
        <div class="campo"><label for="e">Correo electrónico</label><input id="e" name="email" type="email" autocomplete="username" required></div>
        <button class="btn ancho" type="submit">Enviarme el código</button>
      </form>
      <form id="f2" class="oculto" novalidate>
        <p class="nota" id="aviso-codigo" style="margin-bottom:1.2rem"></p>
        <div class="error-form oculto" role="alert"></div>
        <input type="email" id="e2" name="email" autocomplete="username" class="sr" tabindex="-1" aria-hidden="true" readonly>
        <div class="campo"><label for="c">Código de 8 caracteres</label><input id="c" name="codigo" autocomplete="one-time-code" autocapitalize="characters" maxlength="10" required></div>
        <div class="campo"><label for="p">Nueva contraseña</label><input id="p" name="password" type="password" autocomplete="new-password" required><small>Mínimo 8 caracteres, con letras y números.</small></div>
        <button class="btn ancho" type="submit">Guardar y entrar</button>
        <p style="text-align:center;margin-top:1rem"><button class="enlace" type="button" id="reenviar" disabled></button></p>
      </form>
      <div class="acceso-pie"><button class="enlace" type="button" id="ya-tengo" style="justify-self:center">Ya tengo un código</button><a href="#/entrar">Volver a entrar</a></div>`);
    let reloj = 0;
    alSalir(() => clearInterval(reloj));
    const esCorreo = v => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v.trim());
    function pasoDos(texto) {
      $('#f1').classList.add('oculto'); $('#ya-tengo').classList.add('oculto'); $('#f2').classList.remove('oculto');
      $('#e2').value = $('#e').value.trim(); $('#aviso-codigo').textContent = texto; $('#c').focus();
    }
    async function pedir() {
      await Servidor.pedirCodigo($('#e').value);
      pasoDos(`Si ${$('#e').value.trim()} tiene una cuenta, el código llegará en un minuto. Revisa también la carpeta de spam. Vale 30 minutos.`);
      let s = 60; const b = $('#reenviar'); clearInterval(reloj);
      const pintar = () => { b.disabled = s > 0; b.textContent = s > 0 ? `Podrás pedir otro en ${s} s` : 'Enviar otro código'; if (s-- <= 0) clearInterval(reloj); };
      pintar(); reloj = setInterval(pintar, 1000);
    }
    enviarFormulario($('#f1'), pedir);
    $('#reenviar').onclick = () => pedir().catch(e => aviso(e.message, true));
    $('#ya-tengo').onclick = () => {
      if (!esCorreo($('#e').value)) { const er = $('#f1 .error-form'); er.textContent = 'Primero escribe el correo de tu cuenta.'; er.classList.remove('oculto'); $('#e').focus(); return; }
      $('#reenviar').textContent = 'Enviar otro código'; $('#reenviar').disabled = false;
      pasoDos('Escribe el código que recibiste por correo o en caja, y tu nueva contraseña.');
    };
    enviarFormulario($('#f2'), async d => {
      const r = await api('auth/restablecer', d);
      App.sesiones.poner('cliente', r.token);
      aviso('Contraseña actualizada.');
      App.ir('#/inicio');
    });
  }
  // ======================= INICIO =======================
  // el día de su cumpleaños
  function tarjetaCumple() {
    const q = estado.cumple; if (!q) return '';
    const picado = '<div class="picado" aria-hidden="true">' + [...Array(9)].map((_, i) => `<svg viewBox="0 0 60 70" style="--i:${i}"><path fill="${['#F3E6D4', '#D79B55', '#0E283D'][i % 3]}" fill-rule="evenodd" d="M2 0H58V54L51 66 44 54 37 66 30 54 23 66 16 54 9 66 2 54ZM30 16l10 12-10 12-10-12z"/></svg>`).join('') + '</div>';
    return `<section class="cumple-card">${picado}<h2>¡Feliz cumpleaños, ${esc(estado.cliente.nombres.split(' ')[0])}!</h2><p>${!q.cortesia ? 'El Abuelo Juan te dejó un mensaje.' : q.entregada ? 'Ya disfrutaste tu cortesía. Qué gusto celebrarte.' : 'Hoy la casa invita: pasa por tu cortesía con tu cédula.'}</p><button class="btn" id="ver-sorpresa">Ver mi sorpresa</button></section>`;
  }
  const activarCumple = () => { const b = $('#ver-sorpresa'); if (b) b.onclick = () => Fiesta.abrir({ nombre: estado.cliente.nombres.split(' ')[0], cumple: estado.cumple }); };

  // tarjeta de "hoy": código por mostrar o cuánto falta para la próxima bebida
  function tarjetaHoy() {
    const e = estado, b = e.beneficio, s = e.solicitud;
    if (s) return `<section class="hoy-tarjeta"><h2>Tu ${esc(s.bebida.nombre.toLowerCase())} te espera</h2><p>Muestra tu código en caja.</p><a class="btn" href="#/cafe">Ver mi código</a>${taza(s.bebida)}</section>`;
    if (b.disponible) return '';
    const u = e.catalogo.find(x => x.id === b.ultimo.bebidaId) || { id: b.ultimo.bebidaId, nombre: 'bebida' };
    return `<section class="hoy-tarjeta"><p>Hoy disfrutaste tu ${esc(u.nombre.toLowerCase())}</p><div class="cuenta" data-cuenta="${b.proximo}">${App.cuenta(b.proximo - ahora())}</div><p>para tu próxima bebida, a las 00:00</p>${taza(u)}</section>`;
  }
  const planNombre = id => (estado.planes.find(p => p.id === id) || {}).nombre || id;
  const nombreBebida = id => (estado.catalogo.find(b => b.id === id) || {}).nombre || id;
  function vistaInicio() {
    const e = estado, m = e.membresia;
    const diasFin = m ? Math.ceil((m.vence - ahora()) / DIA) : null;
    const renovar = e.puedeRenovar && diasFin <= 15;
    const f = e.frase;
    const libre = e.beneficio.disponible && !e.solicitud;
    vista().innerHTML = `
      ${renovar ? `<div class="aviso-renovar"><p><b>Tu membresía termina en ${diasFin} ${diasFin === 1 ? 'día' : 'días'}.</b> ${e.siguiente ? 'Tu renovación está pendiente de pago en caja.' : `Renuévala para ${m.anio + 1} y sigue con tu café sin pausas.`}</p><a class="btn azul chico" href="#/membresia">Renovar</a></div>` : ''}
      ${tarjetaCumple()}
      ${tarjetaHoy()}
      <div class="titulo-hoy" ${libre ? '' : 'style="margin-top:30px"'}><div><h2>${libre ? '¿Qué tomas hoy?' : 'Nuestra barra'}</h2><p>${libre ? 'Tu bebida está lista.' : e.solicitud ? 'Tu bebida de hoy ya está elegida.' : 'Mañana eliges otra vez.'}</p></div><span class="socio-pill">Socio ${esc(m.planNombre)}</span></div>
      <div class="barra">${e.catalogo.map(b => {
        const incluida = e.bebidas.some(x => x.id === b.id), pedible = libre && incluida;
        const cuerpo = `${taza(b)}<h3>${esc(b.nombre)}</h3><p>${esc(b.descripcion)}</p><div class="pie"><span class="chapa">${incluida ? 'Incluida' : 'Solo ' + esc(b.planes.map(planNombre).join(' o '))}</span>${pedible ? MAS : ''}</div>`;
        return pedible ? `<a class="cafe-card" href="#/cafe/${esc(b.id)}" aria-label="Elegir ${esc(b.nombre)}">${cuerpo}</a>` : `<article class="cafe-card ${incluida ? '' : 'cerrada'}">${cuerpo}</article>`;
      }).join('')}</div>
      <div class="dos-col">
        <section class="frase-dia con-taza">
          ${f && f.bloqueada
            ? `<span class="etiqueta">Tu frase de hoy</span><blockquote>${esc(cita(f.texto))}</blockquote>`
            : `<h3 style="font-size:1.25rem">Tu frase de hoy está en el fondo de la taza</h3><a class="btn azul" href="#/revuelve" style="justify-self:start">Revolver</a>`}
          ${taza({ id: 'espresso' })}
        </section>
        ${e.beneficio.ultimo ? '' : `<section class="frase-dia"><h3>Así pides tu café</h3><ol class="pasos">
          <li>Elige tu bebida del día.</li><li>Muestra tu código en caja.</li><li>Desde las 00:00 eliges otra vez.</li></ol></section>`}
      </div>
      <section class="seccion">
        <a class="menu-local" href="${MENU_LOCAL}" target="_blank" rel="noopener">
          <div><h3>Ver el menú del local</h3><p class="nota">La carta completa de Abuelo Juan, Ambato.</p></div>
          <span class="flecha" aria-hidden="true">↗</span>
        </a>
      </section>`;
    activarCumple();
    App.alVencer = () => App.navegar();
  }

  // ======================= MI CAFÉ DIARIO =======================
  async function vistaCafe(sub) {
    const e = estado;
    App.alVencer = () => App.navegar();
    if (e.solicitud) return pantallaQR();
    const cerrada = e.ultimaCerrada;
    if (cerrada && cerrada.estado === 'canjeada' && ahora() - cerrada.cerrada < 90000) return pantallaExito(cerrada);
    if (cerrada && cerrada.estado === 'rechazada' && ahora() - cerrada.cerrada < 10 * 60000 && e.beneficio.disponible && sub !== 'elegir') {
      vista().innerHTML = `<h1>Mi café diario</h1><div class="bloqueado seccion"><h2>El canje no se completó</h2>
        <p class="nota">Motivo: ${esc(cerrada.motivo)}</p><p class="nota">Tu beneficio de hoy sigue disponible.</p>
        <a class="btn sobre-azul" href="#/cafe/elegir">Intentar de nuevo</a></div>`;
      return;
    }
    if (!e.beneficio.disponible) {
      const b = e.beneficio;
      vista().innerHTML = `<h1>Mi café diario</h1>
        <div class="bloqueado seccion">${aro({ fin: b.proximo, clase: 'grande', sub: 'para tu próximo café' })}
          <h2>Ya disfrutaste tu ${esc(nombreBebida(b.ultimo.bebidaId).toLowerCase())} de hoy</h2>
          <p class="nota">Lo canjeaste ${fechaHora(b.ultimo.fecha)}. Tu siguiente bebida se habilita esta medianoche, a las 00:00.</p>
          <a class="btn sobre-azul" href="#/revuelve">Mientras tanto, revuelve tu día</a>
        </div>`;
      return;
    }
    const sel = sub && sub !== 'elegir' ? e.bebidas.find(b => b.id === sub) : null;
    if (sel) {
      $('.cliente').classList.add('ficha-abierta');
      vista().innerHTML = `<article class="ficha-bebida">
          <div class="ficha-top"><a class="volver" href="#/cafe" aria-label="Volver a las bebidas">${trazo('M15 5l-7 7 7 7')}</a>${taza(sel)}</div>
          <div class="ficha-texto">
            <span class="chapa-clara">Incluida en tu membresía ${esc(e.membresia.planNombre)}</span>
            <h1>${esc(sel.nombre)}</h1>
            <p>${esc(sel.descripcion)}</p>
            <p class="nota">Al pedirla verás tu código para mostrar en caja. Tienes una bebida por día y desde las 00:00 puedes elegir otra.</p>
            <button class="btn ancho" id="confirmar">Pedir mi ${esc(sel.nombre.toLowerCase())}</button>
          </div>
        </article>`;
      $('#confirmar').onclick = async ev => {
        ev.target.disabled = true;
        try { await api('cliente/canje/solicitar', { bebidaId: sel.id }); App.ir('#/cafe'); }
        catch (er) { aviso(er.message, true); ev.target.disabled = false; }
      };
      return;
    }
    vista().innerHTML = `<h1>¿Qué tomas hoy?</h1>
      <p class="nota" style="margin-top:.3rem">Elige una. Tu membresía ${esc(e.membresia.planNombre)} incluye ${e.bebidas.length} ${e.bebidas.length === 1 ? 'opción' : 'opciones'}.</p>
      <div class="menu-bebidas seccion">${e.bebidas.map(b => `
        <a class="bebida" href="#/cafe/${esc(b.id)}" style="text-decoration:none;color:inherit" aria-label="Elegir ${esc(b.nombre)}">${taza(b)}<h3>${esc(b.nombre)}</h3>${MAS}</a>`).join('')}</div>`;
  }
  function pantallaQR() {
    const s = estado.solicitud;
    vista().innerHTML = `<h1>Mi café diario</h1>
      <div class="qr-vista seccion">
        <div class="qr-tarjeta" id="tarjeta">
          <div class="cab">${taza(s.bebida)}<div><span class="etiqueta">Tu bebida de hoy</span><h3>${esc(s.bebida.nombre)}</h3></div></div>
          <div id="qr-zona" style="display:grid;justify-items:center;gap:10px;width:100%"><div class="girador"></div></div>
        </div>
        <p class="nota" style="max-width:40ch;text-align:center">Muestra esta pantalla al barista. El código cambia cada minuto y solo sirve una vez, así que una captura de pantalla no funciona.</p>
        <button class="enlace" id="cancelar">Cambiar de bebida</button>
      </div>`;
    let renovarEn = 0, vivo = true, wake = null, mirando = false;
    const zona = $('#qr-zona');
    async function emitir() {
      try {
        const r = await api('cliente/canje/token');
        if (!vivo) return;
        if (r.escaneada) return mostrarEscaneada();
        zona.innerHTML = `<div class="qr-marco"><canvas id="qr" aria-label="Código QR de canje"></canvas></div>
          <div class="qr-vivo" aria-hidden="true"><span>EN VIVO</span><span data-reloj></span></div>
          <div><span class="nota">Código manual</span><div class="codigo-manual">${r.codigo.slice(0, 3)} ${r.codigo.slice(3)}</div></div>
          <div class="renovacion" aria-hidden="true"><i id="barra" style="width:100%"></i></div>
          <span class="nota" id="renueva"></span>`;
        QR.dibujar($('#qr'), r.token, { tamano: Math.min(240, window.innerWidth - 120) });
        $('#cancelar').classList.remove('oculto');
        renovarEn = ahora() + 60000;            // el servidor lo acepta 90 s: hay margen para escribirlo a mano
      } catch (e) { if (vivo && e.codigo === 'red') renovarEn = ahora() + 4000; else if (vivo && e.codigo === 'sin_solicitud') { vivo = false; App.sucio = true; App.navegar(); } }
    }
    function mostrarEscaneada() {
      renovarEn = ahora() + 15000;              // si la caja no termina, vuelve a mostrar un código
      zona.innerHTML = `<div class="espera"><div class="girador"></div><h3>El barista está confirmando tu canje</h3><p class="nota">No cierres esta pantalla.</p></div>`;
      $('#cancelar').classList.add('oculto');
    }
    emitir();
    const reloj = setInterval(async () => {
      const falta = renovarEn - ahora();
      const barra = $('#barra'), txt = $('#renueva');
      if (barra) { barra.style.width = Math.max(0, falta / 600) + '%'; txt.textContent = `Se renueva en ${Math.max(0, Math.ceil(falta / 1000))} s`; }
      if (renovarEn && falta <= 0) { renovarEn = 0; emitir(); }
    }, 1000);
    // consultar el estado: ¿ya lo escanearon o confirmaron?
    const sondeo = setInterval(async () => {
      try {
        if (mirando || document.hidden) return;
        mirando = true;
        const { pulso } = await api('cliente/pulso');
        if (!vivo || pulso === estado.pulso) return;
        await traerEstado();
        if (!vivo) return;
        if (!estado.solicitud) { vivo = false; App.navegar(); }
        else if (estado.solicitud.estado === 'escaneada' && !$('.espera')) mostrarEscaneada();
        else if (estado.solicitud.estado === 'pendiente' && $('.espera')) emitir();
      } catch {} finally { mirando = false; }
    }, 2000);
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => wake = w).catch(() => {});
    $('#cancelar').onclick = async () => { try { await api('cliente/canje/cancelar'); vivo = false; App.ir('#/cafe'); } catch (e) { aviso(e.message, true); } };
    alSalir(() => { vivo = false; clearInterval(reloj); clearInterval(sondeo); if (wake) wake.release(); });
  }

  function pantallaExito(c) {
    const fin = estado.beneficio.proximo;
    vista().innerHTML = `<h1>Mi café diario</h1>
      <div class="exito seccion">${taza(c.bebida)}
        <h2>¡Canje confirmado! Disfruta tu ${esc(c.bebida.nombre.toLowerCase())}</h2>
        <p class="nota">Canje registrado a las ${hora(c.cerrada)} en caja. Tu próxima bebida se habilita a las 00:00.</p>
        ${fin ? aro({ fin, sub: 'para el próximo' }) : ''}
        <a class="btn sobre-azul" href="#/revuelve">Revuelve tu día</a></div>`;
  }

  // ======================= REVUELVE TU DÍA =======================
  function vistaRevuelve() {
    const f = estado.frase, bloqueada = f && f.bloqueada;
    vista().innerHTML = `<h1>Revuelve tu día</h1>
      <p class="nota" style="margin-top:.3rem">Revuelve el café y lee lo que aparece en el centro de la taza. Una frase nueva cada día, desde las 00:00.</p>
      <div class="revuelve seccion">
        <div class="escenario">
          <div class="taza-caja"><canvas id="taza" aria-hidden="true"></canvas><p class="frase-taza" id="frase-taza" aria-live="polite"></p></div>
          <button class="btn sobre-azul" id="revolver" ${bloqueada ? 'disabled' : ''}>${bloqueada ? 'Ya revolviste tu café de hoy' : 'Revolver mi café'}</button>
        </div>
        <div class="panel-frase" id="panel"></div>
      </div>`;
    const taza = Taza.crear($('#taza'));
    alSalir(() => taza.detener());
    const rs = () => taza.redibujar(); window.addEventListener('resize', rs); alSalir(() => window.removeEventListener('resize', rs));
    if (bloqueada) { taza.quieta(true); enTaza(f.texto); $('#frase-taza').classList.add('visible'); panelFrase(f); }
    else $('#panel').innerHTML = `<span class="etiqueta">Tu frase de hoy</span><h2>Todavía no la revelas</h2><p class="nota">Toca “Revolver mi café”. Cuando el remolino se calme, aparecerá tu frase. La puedes compartir o guardar como tarjeta.</p>`;
    $('#revolver').onclick = async ev => {
      ev.target.disabled = true;
      let r;
      try { r = await api('cliente/frase/revelar'); }
      catch (e) { aviso(e.message, true); ev.target.disabled = false; if (e.extra && e.extra.frase) { App.sucio = true; App.navegar(); } return; }
      estado.frase = r.frase;
      ev.target.textContent = 'Revolviendo…'; ev.target.dataset.girando = '1';
      enTaza(r.frase.texto);
      taza.revolver(() => { delete ev.target.dataset.girando; ev.target.textContent = 'Ya revolviste tu café de hoy'; panelFrase(r.frase); }, () => $('#frase-taza').classList.add('visible'));
    };
  }

  function panelFrase(f) {
    $('#panel').innerHTML = `<span class="etiqueta">Tu frase de hoy</span>
      <blockquote>${esc(f.texto)}</blockquote>
      <div class="temporizador"><div><span class="nota">Nueva frase en</span><br><b data-cuenta="${f.proxima}">${App.cuenta(f.proxima - ahora())}</b></div></div>
      <div class="acciones"><button class="btn" id="compartir">Compartir</button><button class="btn claro" id="guardar">Guardar tarjeta</button></div>
      <div class="acciones" style="font-size:.9rem">
        <a target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('“' + cita(f.texto) + '” · Revuelve tu día con Abuelo Juan ☕')}">WhatsApp</a>
        <a target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent('“' + cita(f.texto) + '” · Abuelo Juan, Cafetería & Parrillada')}">X</a>
      </div>
      <p class="nota">Compartir o guardar no desbloquea otra frase.</p>`;
    $('#guardar').onclick = () => vistaPrevia(f.texto);
    $('#compartir').onclick = () => vistaPrevia(f.texto);
  }

  // pantalla "Comparte tu frase": muestra la tarjeta antes de compartirla o guardarla
  async function vistaPrevia(texto) {
    const d = document.createElement('dialog');
    d.className = 'previa';
    d.innerHTML = `<div class="previa-cuerpo"><h2>Comparte tu frase</h2>
      <div class="previa-img"><div class="girador"></div></div>
      <button class="btn azul ancho" id="pv-compartir" disabled>Compartir en redes</button>
      <button class="btn linea ancho" id="pv-guardar" disabled>Guardar imagen</button>
      <p class="nota" style="text-align:center">Si la imagen no se descarga, mantenla presionada y elige <b>Guardar imagen</b>.</p>
      <button class="enlace" id="pv-cerrar">Volver</button></div>`;
    document.body.appendChild(d); d.showModal();
    d.addEventListener('close', () => d.remove());
    $('#pv-cerrar', d).onclick = () => d.close();
    const blob = await tarjetaFrase(texto);
    const url = URL.createObjectURL(blob);
    d.addEventListener('close', () => setTimeout(() => URL.revokeObjectURL(url), 1000));
    $('.previa-img', d).innerHTML = `<img src="${url}" alt="Tarjeta con la frase: ${esc(texto)}">`;
    $('#pv-guardar', d).disabled = $('#pv-compartir', d).disabled = false;
    $('#pv-guardar', d).onclick = () => { const a = document.createElement('a'); a.href = url; a.download = 'abuelo-juan-frase.png'; a.click(); };
    $('#pv-compartir', d).onclick = async () => {
      const archivo = new File([blob], 'abuelo-juan-frase.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
        try { await navigator.share({ files: [archivo], text: `“${texto}” · Abuelo Juan` }); } catch {}
      } else if (navigator.share) {
        try { await navigator.share({ text: `“${texto}” · Revuelve tu día con Abuelo Juan` }); } catch {}
      } else {
        try { await navigator.clipboard.writeText(`“${texto}” · Abuelo Juan`); } catch {}
        aviso('Este navegador no comparte imágenes. Guarda la imagen y súbela a tus redes; la frase quedó copiada.');
      }
    };
  }

  // ---- tarjeta para compartir: 1080×1350 (formato vertical de Instagram) ----
  const FOTO_TARJETA = 'assets/fotos/taza.jpg';
  const cargarImagen = (src, cors) => new Promise(ok => {
    const i = new Image(); if (cors) i.crossOrigin = 'anonymous';
    i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src;
  });
  function grano(x, cx, cy, s, rot) {          // grano de café dibujado
    x.save(); x.translate(cx, cy); x.rotate(rot);
    const g = x.createLinearGradient(-s, -s, s, s); g.addColorStop(0, '#7A4A2A'); g.addColorStop(1, '#3B2214');
    x.fillStyle = g; x.shadowColor = 'rgba(60,35,15,.35)'; x.shadowBlur = s * .6; x.shadowOffsetY = s * .25;
    x.beginPath(); x.ellipse(0, 0, s, s * .7, 0, 0, Math.PI * 2); x.fill();
    x.shadowColor = 'transparent'; x.strokeStyle = '#241309'; x.lineWidth = s * .14; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-s * .75, 0); x.bezierCurveTo(-s * .3, -s * .28, s * .3, s * .28, s * .75, 0); x.stroke();
    x.restore();
  }
  // ---- flores decorativas: se recortan de las ilustraciones y se les quita el fondo ----
  const FUENTES_FLORES = { ramo: 'assets/flores/ramo.webp', orquidea: 'assets/flores/orquidea.webp' };
  // [fuente, x, y, ancho, alto] en píxeles de la imagen original
  const RECORTES = {
    lirios: ['ramo', 0, 465, 395, 420],
    orquideas: ['ramo', 285, 365, 440, 400],
    tulipanes: ['ramo', 175, 725, 385, 390],
    colibri: ['ramo', 582, 472, 125, 140],
    ramoBajo: ['ramo', 60, 930, 640, 378],
    orquideaRoja: ['orquidea', 40, 185, 665, 630]
  };
  // cada combinación: [recorte, x, y, ancho en la tarjeta, giro, espejo]
  // arriba caben ~330 px de alto a los lados del logo; abajo, ~300 px a los lados de la taza
  const COMBINACIONES = [
    [['lirios', 46, 875, 300, .08, false], ['orquideaRoja', 800, 92, 230, .35, false]],
    [['orquideas', 770, 52, 262, 0, false], ['tulipanes', 52, 880, 300, -.05, false]],
    [['orquideaRoja', 62, 925, 260, -.3, false], ['lirios', 735, 50, 300, -.1, true], ['colibri', 120, 190, 92, 0, true]],
    [['tulipanes', 728, 880, 300, .05, true], ['orquideas', 48, 52, 262, 0, true], ['colibri', 880, 260, 95, 0, false]],
    [['ramoBajo', 52, 990, 330, 0, false], ['orquideaRoja', 60, 92, 215, -.35, false], ['orquideaRoja', 800, 920, 230, .3, false]],
    [['lirios', 735, 875, 300, -.08, true], ['orquideas', 770, 52, 262, 0, false], ['colibri', 110, 210, 90, 0, true]]
  ];
  const cacheFlores = {};
  async function fuenteSinFondo(nombre) {
    if (cacheFlores[nombre]) return cacheFlores[nombre];
    const img = await cargarImagen(FUENTES_FLORES[nombre]);
    if (!img) return null;
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const px = x.getImageData(0, 0, c.width, c.height), d = px.data;
    // color de fondo: promedio de las esquinas superiores
    let fr = 0, fg = 0, fb = 0;
    [[4, 4], [c.width - 5, 4], [4, 40], [c.width - 5, 40]].forEach(([u, v]) => { const k = (v * c.width + u) * 4; fr += d[k] / 4; fg += d[k + 1] / 4; fb += d[k + 2] / 4; });
    for (let i = 0; i < d.length; i += 4) {
      const dist = Math.hypot(d[i] - fr, d[i + 1] - fg, d[i + 2] - fb);
      const a = Math.min(1, Math.max(0, (dist - 16) / 34));   // cerca del fondo → transparente, con borde suave
      d[i + 3] = Math.round(d[i + 3] * a);
    }
    x.putImageData(px, 0, 0);
    return (cacheFlores[nombre] = c);
  }
  async function dibujarFlores(x, semilla) {
    const combo = COMBINACIONES[semilla % COMBINACIONES.length];
    for (const [nombre, dx, dy, ancho, giro, espejo] of combo) {
      const [fuente, sx, sy, sw, sh] = RECORTES[nombre];
      const src = await fuenteSinFondo(fuente);
      if (!src) continue;
      // se recorta y se difuminan los bordes del recorte para que no se vean cortes rectos
      const r = document.createElement('canvas'); r.width = sw; r.height = sh;
      const rc = r.getContext('2d'); rc.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
      rc.globalCompositeOperation = 'destination-in';
      const borde = .14;
      let g = rc.createLinearGradient(0, 0, sw, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(borde, '#000'); g.addColorStop(1 - borde, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      rc.fillStyle = g; rc.fillRect(0, 0, sw, sh);
      g = rc.createLinearGradient(0, 0, 0, sh);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(borde, '#000'); g.addColorStop(1 - borde, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      rc.fillStyle = g; rc.fillRect(0, 0, sw, sh);
      const alto = ancho * sh / sw;
      x.save();
      x.translate(dx + ancho / 2, dy + alto / 2); x.rotate(giro); if (espejo) x.scale(-1, 1);
      x.shadowColor = 'rgba(70,40,20,.18)'; x.shadowBlur = 14; x.shadowOffsetY = 6;
      x.drawImage(r, -ancho / 2, -alto / 2, ancho, alto);
      x.restore();
    }
  }
  const semillaDe = texto => { let h = 7; for (const ch of texto) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h + Math.floor(ahora() / DIA); };

  async function tarjetaFrase(texto, conFoto = true, combo = null) {
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const SERIF = "'DM Serif Display', Georgia, serif", SANS = "Lexend, 'Segoe UI', sans-serif";
    await Promise.all([document.fonts.load(`italic 80px 'DM Serif Display'`), document.fonts.load(`600 30px Lexend`)]).catch(() => {});
    const [logo, foto] = await Promise.all([cargarImagen(LOGO), conFoto ? cargarImagen(FOTO_TARJETA, true) : null]);

    // fondo de papel crema con luz suave arriba
    let g = x.createRadialGradient(W / 2, 260, 80, W / 2, 500, 1100);
    g.addColorStop(0, '#FBF6EE'); g.addColorStop(1, '#EFE4D2');
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    // foto de la taza: se multiplica sobre el crema, así su fondo blanco desaparece
    if (foto) {
      const zw = 960, zh = 480, zx = (W - zw) / 2, zy = 684;
      const off = document.createElement('canvas'); off.width = zw; off.height = zh;
      const o = off.getContext('2d');
      // la foto completa, más pequeña, con la taza y las galletas centradas en la zona
      o.fillStyle = '#fff'; o.fillRect(0, 0, zw, zh);
      const dw = zw * .62, dh = dw * foto.height / foto.width;
      o.drawImage(foto, (zw - dw) / 2, zh * .5 - dh * .45, dw, dh);
      // aclarar el fondo grisáceo de la foto hasta blanco puro
      const px = o.getImageData(0, 0, zw, zh), d = px.data;
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, d[i + k] * 1.2);
      o.putImageData(px, 0, 0);
      // bordes difuminados en óvalo
      o.globalCompositeOperation = 'destination-in';
      o.save(); o.translate(zw / 2, zh * .52); o.scale(1, zh / zw * 1.05);
      const m = o.createRadialGradient(0, 0, zw * .22, 0, 0, zw * .5);
      m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = m; o.fillRect(-zw, -zw, zw * 2, zw * 2); o.restore();
      // se multiplica sobre el crema: lo blanco desaparece y queda solo la taza
      x.save(); x.globalCompositeOperation = 'multiply'; x.drawImage(off, zx, zy); x.restore();
    } else {
      [[400, 1040, 30, .4], [520, 1080, 34, -.6], [660, 1030, 28, 1.1], [590, 990, 24, .2]].forEach(b => grano(x, ...b));
    }
    // granos sueltos junto a la taza y flores en las esquinas (cambian según la frase y el día)
    [[372, 1150, 20, .5], [708, 1150, 18, -.8]].forEach(b => grano(x, ...b));
    x.save(); x.beginPath(); x.roundRect(60, 60, W - 120, H - 120, 26); x.clip();
    await dibujarFlores(x, combo ?? semillaDe(texto));
    x.restore();
    // tapamos el borde inferior de la foto con el pie
    g = x.createLinearGradient(0, H - 230, 0, H - 120);
    g.addColorStop(0, 'rgba(239,228,210,0)'); g.addColorStop(1, '#EFE4D2');
    x.fillStyle = g; x.fillRect(0, H - 230, W, 230);

    // marco fino con esquinas redondeadas y el hueco del aro del logo abajo a la izquierda
    x.strokeStyle = '#0E283D'; x.lineWidth = 3;
    x.beginPath(); x.roundRect(44, 44, W - 88, H - 88, 36); x.stroke();
    x.strokeStyle = 'rgba(14,40,61,.35)'; x.lineWidth = 1.5;
    x.beginPath(); x.roundRect(60, 60, W - 120, H - 120, 26); x.stroke();

    // logo
    if (logo) { const w = 250, h = w * logo.height / logo.width; x.drawImage(logo, W / 2 - w / 2, 96, w, h); }

    // frase en serif, ajustada para que quepa en 4 líneas como máximo
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    let tam = 84, lineas;
    do { x.font = `italic ${tam}px ${SERIF}`; lineas = partir(x, `“${cita(texto)}”`, 820); tam -= 4; } while (lineas.length > 3 && tam > (lineas.length > 4 ? 50 : 68));
    tam += 4;
    const alto = tam * 1.18, centro = 535, inicio = centro - (lineas.length - 1) * alto / 2 + tam * .35;
    x.fillStyle = '#3A2416';
    lineas.forEach((l, i) => x.fillText(l, W / 2, inicio + i * alto));

    // pie: "Tu momento de hoy" entre líneas, y el lema
    x.font = `600 30px ${SANS}`; x.fillStyle = '#9A2318';
    const pie = 'TU MOMENTO DE HOY', yp = H - 128;
    x.save(); if ('letterSpacing' in x) x.letterSpacing = '6px';
    const ancho = x.measureText(pie).width; x.fillText(pie, W / 2, yp); x.restore();
    x.strokeStyle = '#9A2318'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(W / 2 - ancho / 2 - 110, yp - 10); x.lineTo(W / 2 - ancho / 2 - 30, yp - 10);
    x.moveTo(W / 2 + ancho / 2 + 30, yp - 10); x.lineTo(W / 2 + ancho / 2 + 110, yp - 10); x.stroke();
    x.font = `500 26px ${SANS}`; x.fillStyle = '#5A4B3E';
    x.fillText('Abuelo Juan · Un café al día, una razón para sonreír', W / 2, H - 84);

    return new Promise(ok => {
      try { c.toBlob(ok, 'image/png'); }
      catch { tarjetaFrase(texto, false, combo).then(ok); }   // si la foto bloquea la exportación, se rehace sin ella
    });
  }
  function partir(ctx, texto, ancho) {
    const palabras = texto.split(' '), out = []; let l = '';
    palabras.forEach(p => { const t = l ? l + ' ' + p : p; if (ctx.measureText(t).width > ancho && l) { out.push(l); l = p; } else l = t; });
    if (l) out.push(l); return out;
  }

  // ======================= HISTORIAL =======================
  let mesVisto = 0;                      // 0 = este mes, -1 = el anterior…
  async function vistaHistorial(sub) {
    const h = await api('cliente/historial');
    const frases = sub === 'frases', hoy = new Date(ahora());
    const items = frases ? h.frases : h.canjes;
    const clave = t => new Date(t).toDateString();
    const porDia = new Map(h.canjes.filter(c => c.estado === 'Confirmado').map(c => [clave(c.fecha), c]));
    const bebidaDe = c => estado.catalogo.find(b => b.id === c.bebidaId) || { id: c.bebidaId, nombre: c.bebida };
    const primera = h.canjes.concat(h.frases).reduce((m, x) => Math.min(m, x.fecha), ahora()), p0 = new Date(primera);
    const minimo = (p0.getFullYear() - hoy.getFullYear()) * 12 + p0.getMonth() - hoy.getMonth();
    mesVisto = Math.max(minimo, Math.min(0, mesVisto));

    vista().innerHTML = `<h1>Mi diario de café</h1>
      <nav class="segmento" aria-label="Qué ver"><a href="#/historial" class="${frases ? '' : 'activo'}">Cafés</a><a href="#/historial/frases" class="${frases ? 'activo' : ''}">Frases</a></nav>
      <div id="mes"></div>`;

    function pintar() {
      const ini = new Date(hoy.getFullYear(), hoy.getMonth() + mesVisto, 1), y = ini.getFullYear(), mo = ini.getMonth();
      const delMes = items.filter(x => { const f = new Date(x.fecha); return f.getFullYear() === y && f.getMonth() === mo; });
      const nombre = ini.toLocaleDateString('es-EC', { month: 'long' });
      let cal = '', dia = '', lista = '';
      if (!frases) {
        const dias = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
        cal = dias.map(d => `<span class="cab" aria-label="${d}">${d.slice(0, 2)}</span>`).join('') + '<span class="vacio"></span>'.repeat((ini.getDay() + 6) % 7);
        for (let d = 1; d <= new Date(y, mo + 1, 0).getDate(); d++) {
          const f = new Date(y, mo, d), c = porDia.get(f.toDateString()), esHoy = f.toDateString() === hoy.toDateString();
          cal += `<span class="${c ? 'usado' : f > hoy ? 'futuro' : ''} ${esHoy ? 'hoy' : ''}" ${c ? `role="img" aria-label="${d} de ${nombre}: ${esc(c.bebida)}"` : ''}>${c ? taza(bebidaDe(c)) : d}</span>`;
        }
      }
      delMes.forEach(it => {
        const k = clave(it.fecha);
        if (k !== dia) { lista += `<h3>${new Date(it.fecha).toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>`; dia = k; }
        lista += frases ? `<p class="dicho">“${esc(cita(it.texto))}”</p>`
          : `<div class="fila">${taza(bebidaDe(it))}<div><b>${esc(it.bebida)}</b><small>${it.motivo ? esc(it.motivo) : hora(it.fecha)}</small></div>${it.estado === 'Confirmado' ? '' : '<span class="estado no">No entregado</span>'}</div>`;
      });
      const cafes = delMes.filter(x => x.estado === 'Confirmado').length;
      $('#mes').innerHTML = `
        <div class="mes-nav"><button id="ant" aria-label="Mes anterior" ${mesVisto <= minimo ? 'disabled' : ''}>${trazo('M15 5l-7 7 7 7')}</button>
          <h2 aria-live="polite">${nombre}<small>${y}</small></h2>
          <button id="sig" aria-label="Mes siguiente" ${mesVisto >= 0 ? 'disabled' : ''}>${trazo('M9 5l7 7-7 7')}</button></div>
        ${frases ? '' : `<div class="calendario">${cal}</div>
        <div class="resumen-mes"><div><b>${cafes}</b><span>este mes</span></div><div><b>${h.resumen.diasUsados}</b><span>en ${h.resumen.anio}</span></div>${h.resumen.favorita ? `<div><b>${esc(h.resumen.favorita)}</b><span>tu favorita</span></div>` : ''}</div>`}
        <section class="diario">${lista || `<p class="vacia">${frases ? 'No revelaste frases este mes.' : 'Aún no hay cafés este mes. Cada bebida que pidas aparecerá en el calendario.'}</p>`}</section>`;
      $('#ant').onclick = () => { mesVisto--; pintar(); };
      $('#sig').onclick = () => { mesVisto++; pintar(); };
    }
    pintar();
  }
  // ======================= MEMBRESÍA =======================
  function vistaMembresia() {
    const e = estado, m = e.membresia, pend = e.pendiente, an = e.anioDePago;
    if (m && !e.puedeRenovar) {
      vista().innerHTML = `<h1>Tu membresía</h1><section class="ficha seccion" style="max-width:520px">
        <span class="estado ok">Activa</span><h2 style="margin:10px 0 6px">Membresía ${esc(m.planNombre)}</h2>
        <p>Te sirve hasta el 31 de diciembre de ${m.anio}. No tienes que pagar nada más hasta entonces.</p>
        <a class="btn azul chico" style="margin-top:16px" href="#/cafe">Elegir mi café</a></section>`;
      return;
    }
    vista().innerHTML = `<h1>${m ? 'Renueva tu membresía' : 'Activa tu membresía'}</h1>
      <p class="nota" style="margin-top:.3rem;max-width:62ch">Se paga una sola vez y te sirve hasta el 31 de diciembre de ${an}.${m ? '' : ' Empiezas a usarla el mismo día que pagas.'}</p>
      ${pend ? `<div class="aviso-renovar"><p>Elegiste <b>${esc(planNombre(pend.plan))}</b>. Acércate a caja con tu cédula y paga ${dinero((e.planes.find(p => p.id === pend.plan) || {}).precio)}: se activa en ese momento.</p></div>` : ''}
      <form id="f" class="seccion" novalidate>
        <div class="error-form oculto" role="alert"></div>
        <div class="planes">${e.planes.map((p, i) => `
          <label class="plan elegible ${i === e.planes.length - 1 ? 'destacado' : ''}">
            <input type="radio" name="plan" value="${p.id}" ${pend ? (pend.plan === p.id ? 'checked' : '') : (i === e.planes.length - 1 ? 'checked' : '')}>
            <span class="etiqueta">Membresía ${esc(p.nombre)}</span>
            <div class="precio">${dinero(p.precio).replace('.00', '')} <small>un solo pago al año</small></div>
            <p class="nota">${esc(p.descripcion)}</p>
            <ul>${e.catalogo.filter(b => b.planes.includes(p.id)).map(b => `<li>${esc(b.nombre)}</li>`).join('')}</ul>
            <p class="nota">Una bebida cada día.</p>
          </label>`).join('')}</div>
        <div class="opciones-pago">
          <div class="opcion"><div><b>Pago en caja, en persona</b><br><span class="nota">Elige tu plan aquí y acércate a Abuelo Juan con tu cédula. Pagas en caja y tu app se activa al instante.</span></div></div>
        </div>
        <button class="btn" type="submit">${pend ? 'Cambiar mi plan' : 'Elegir este plan'}</button>
      </form>`;
    const marcar = () => $$('.plan').forEach(l => l.classList.toggle('elegido', $('input', l).checked));
    $$('.plan input').forEach(i => i.onchange = marcar); marcar();
    enviarFormulario($('#f'), async d => {
      if (!d.plan) throw new Error('Elige un plan.');
      const r = await api('cliente/membresia/solicitar', d);
      aviso('Listo. Paga en caja con tu cédula y se activa al instante.');
      location.hash = '#/inicio';
    });
  }

  // ======================= PERFIL =======================
  async function vistaPerfil() {
    const c = estado.cliente, m = estado.membresia;
    vista().innerHTML = `<div class="perfil-cab">
        <label class="avatar" style="cursor:pointer" title="Cambiar foto">${c.foto ? `<img src="${c.foto}" alt="Tu foto">` : esc(iniciales(c.nombres, c.apellidos))}<input type="file" accept="image/*" id="foto" class="sr"></label>
        <div><h1 style="font-size:1.5rem">${esc(c.nombres)} ${esc(c.apellidos)}</h1><p class="nota">Socio desde ${fecha(c.creado, { month: 'long', year: 'numeric' })}</p>
        <button class="enlace" onclick="document.getElementById('foto').click()">${c.foto ? 'Cambiar foto' : 'Agregar foto'}</button> <span class="nota">· el barista la ve al validar tu canje</span></div>
      </div>
      <div class="dos-col seccion">
        <section class="ficha"><h3 style="margin-bottom:12px">Membresía</h3>
          ${m ? `<dl><dt>Plan</dt><dd>${esc(m.planNombre)}</dd><dt>Válida hasta</dt><dd>31 dic ${m.anio}</dd><dt>Estado</dt><dd><span class="estado ok">Activa</span></dd></dl>`
              : `<p class="nota">${estado.pendiente ? `Plan ${esc(planNombre(estado.pendiente.plan))} pendiente de pago en caja.` : 'No tienes una membresía activa.'}</p>`}
          ${!m || estado.puedeRenovar ? `<a class="btn azul chico" style="margin-top:14px" href="#/membresia">${m ? 'Renovar' : 'Activar mi membresía'}</a>` : ''}
        </section>
        <section class="ficha"><h3 style="margin-bottom:12px">Datos personales</h3>
          <dl><dt>Identificación</dt><dd>${esc(c.identificacion)}</dd><dt>Correo</dt><dd>${esc(c.email)}</dd><dt>Nacimiento</dt><dd>${fecha(c.nacimiento + 'T12:00')}</dd></dl>
          <form id="ftel" style="margin-top:14px" novalidate><div class="error-form oculto"></div>
            <div class="campo"><label for="tel">Teléfono</label><input id="tel" name="telefono" value="${esc(c.telefono)}" type="tel"></div>
            <button class="btn claro chico" type="submit">Guardar teléfono</button></form>
        </section>
      </div>
      <section class="ficha seccion" style="max-width:520px"><h3 style="margin-bottom:12px">Cambiar contraseña</h3>
        <form id="fpass" novalidate><div class="error-form oculto"></div>
          <div class="campo"><label for="pa">Contraseña actual</label><input id="pa" name="actual" type="password" autocomplete="current-password"></div>
          <div class="campo"><label for="pn">Nueva contraseña</label><input id="pn" name="nueva" type="password" autocomplete="new-password"><small>Mínimo 8 caracteres, con letras y números.</small></div>
          <button class="btn azul chico" type="submit">Actualizar</button></form>
      </section>
      <div id="instalar"></div>
      <p class="seccion"><button class="btn linea" id="salir">Cerrar sesión</button></p>
      <p class="nota" style="margin:20px 0">Puedes abrir tu cuenta en varios aparatos y verás lo mismo en todos. Si cambias tu contraseña, se cierra en los demás.</p>`;
    $('#foto').onchange = async ev => {
      const f = ev.target.files[0]; if (!f) return;
      try { await api('cliente/perfil', { foto: await App.fotoCuadrada(f) }); aviso('Foto actualizada.'); App.navegar(); } catch (e) { aviso(e.message, true); }
    };
    enviarFormulario($('#ftel'), async d => { await api('cliente/perfil', d); document.activeElement.blur(); aviso('Teléfono guardado.'); });
    enviarFormulario($('#fpass'), async d => { await api('cliente/perfil', d); aviso('Contraseña actualizada.'); $('#fpass').reset(); });
    $('#salir').onclick = async () => { try { await api('auth/salir'); } catch {} App.sesiones.poner('cliente', null); estado = null; App.ir('#/entrar'); };
    App.instalacion($('#instalar'));
  }

  return { mostrar, tarjetaFrase };
})();
