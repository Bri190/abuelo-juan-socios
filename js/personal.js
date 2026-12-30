/* Panel del personal: validación de canjes (trabajador) y administración (admin). */
const Personal = (() => {
  const { $, $$, esc, aviso, fecha, hora, fechaHora, dinero, iniciales, dialogo, enviarFormulario, alSalir, LOGO, DIA } = App;
  const raiz = () => $('#app');
  let yo = null, yoToken = null, pulso = null, vistaActual = null, vez = 0;
  // si la persona ya cambió de sección, la respuesta que llega tarde se descarta
  async function api(ruta, datos) {
    const v = vez, r = await App.api(ruta, datos);
    if (v !== vez && Servidor.esLectura(ruta)) throw Object.assign(new Error('vista anterior'), { codigo: 'viejo' });
    return r;
  }
  const dia = t => t ? fecha(t, { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const callados = ['sin_sesion', 'viejo'];

  const trazo = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  // [ruta, título, roles, nombre corto, icono]
  const SECCIONES = [
    ['resumen', 'Resumen', ['admin'], 'Inicio', '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>'],
    ['validar', 'Validar canje', ['admin', 'trabajador'], 'Validar', '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.500A1.5 1.5 0 0 1 20 5.500V8M20 16v2.500a1.5 1.5 0 0 1-1.500 1.500H16M8 20H5.500A1.5 1.5 0 0 1 4 18.500V16M7.500 12h9"/>'],
    ['hoy', 'Canjes de hoy', ['trabajador'], 'Hoy', '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3.500v2.500M12 3.500v2.500"/>'],
    ['clientes', 'Clientes', ['admin'], 'Clientes', '<circle cx="9" cy="8.500" r="3.200"/><path d="M3 19.500c.6-3.400 2.900-5 6-5s5.400 1.600 6 5M15.500 5.600a3 3 0 0 1 0 5.800M17.500 14.800c2 .6 3.200 2.200 3.500 4.700"/>'],
    ['cumples', 'Cumpleaños', ['admin'], 'Cumpleaños', '<path d="M4 20h16M5 20v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7M5 15.500c1.200 1 2.300 1 3.500 0s2.300-1 3.500 0 2.300 1 3.500 0 2.300-1 3.500 0M12 11V7.500M12 5.200c1-.9 1-1.700 0-2.700-1 1-1 1.800 0 2.700z"/>'],
    ['membresias', 'Membresías y pagos', ['admin'], 'Pagos', '<rect x="3" y="5.500" width="18" height="13" rx="2.500"/><path d="M3 10h18M7 14.500h3"/>'],
    ['catalogo', 'Planes y bebidas', ['admin'], 'Bebidas', '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3.500v2.500M12 3.500v2.500"/>'],
    ['canjes', 'Canjes y rechazos', ['admin'], 'Canjes', '<path d="M4 6.500l1.500 1.500L8 5.500M4 12.500l1.500 1.500L8 11.500M4 18.500l1.500 1.500L8 17.500M12 7h8M12 13h8M12 19h8"/>'],
    ['frases', 'Frases', ['admin'], 'Frases', '<path d="M20 11.500a7.500 7.500 0 0 1-11 6.600L4 19.500l1.400-4.500A7.500 7.500 0 1 1 20 11.500z"/>'],
    ['equipo', 'Personal', ['admin'], 'Personal', '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="12" cy="10" r="2.500"/><path d="M7.500 17c.7-2.200 2.300-3.200 4.500-3.200s3.800 1 4.500 3.200"/>'],
    ['registro', 'Registro de operaciones', ['admin'], 'Registro', '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>']
  ];
  const ICONO_MAS = '<circle cx="5" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="19" cy="12" r="1.300"/>';
  const ICONO_SALIR = '<path d="M14 4H6.500A1.5 1.5 0 0 0 5 5.500v13A1.5 1.5 0 0 0 6.500 20H14M10 12h10M17 8.500l3.500 3.500-3.500 3.500"/>';
  let envivo = false;                    // true cuando la pantalla se actualiza sola: no repite las animaciones de entrada

  // el marco se dibuja una vez; al cambiar de sección solo cambia el contenido
  function marco(permitidas) {
    const movil = yo.rol === 'admin' ? ['resumen', 'clientes', 'validar', 'membresias'] : ['validar', 'hoy'];
    const enlace = (s, texto) => `<a href="#/personal/${s[0]}" data-s="${s[0]}">${trazo(s[4])}<span>${texto}</span></a>`;
    raiz().innerHTML = `<div class="panel" data-quien="${esc(yo.id + yo.rol + yo.nombre)}">
      <aside class="lateral">
        <div class="placa"><img src="${LOGO}" alt="Abuelo Juan"></div>
        <nav aria-label="Panel">${permitidas.map(s => enlace(s, s[1])).join('')}</nav>
        <div class="quien"><div class="avatar">${esc(iniciales(...yo.nombre.split(' ')))}</div><div><b>${esc(yo.nombre)}</b><small>${yo.rol === 'admin' ? 'Administración' : 'Caja'}</small></div><button class="redondo" data-salir aria-label="Salir">${trazo(ICONO_SALIR)}</button></div>
      </aside>
      <div class="zona">
        <div class="superior"><img src="${LOGO}" alt="Abuelo Juan"><span class="vivo" id="vivo" role="status">En vivo</span><button class="redondo solo-movil" data-salir aria-label="Salir">${trazo(ICONO_SALIR)}</button></div>
        <main class="panel-main" id="pv"></main>
      </div>
      <nav class="abajo" aria-label="Panel" style="--n:${movil.length + (yo.rol === 'admin' ? 1 : 0)}">${movil.map(id => { const s = SECCIONES.find(x => x[0] === id); return enlace(s, s[3]); }).join('')}${yo.rol === 'admin' ? `<button type="button" id="mas">${trazo(ICONO_MAS)}<span>Más</span></button>` : ''}</nav>
    </div>`;
    $$('[data-salir]').forEach(b => b.onclick = salir);
    if ($('#mas')) $('#mas').onclick = () => {
      const d = document.createElement('dialog'); d.className = 'hoja';
      d.innerHTML = `<div><h2>Más opciones</h2><div class="hoja-lista">${permitidas.filter(s => !movil.includes(s[0])).map(s => enlace(s, s[1])).join('')}</div><button class="btn claro ancho">Cerrar</button></div>`;
      document.body.append(d); d.showModal(); d.addEventListener('close', () => d.remove());
      d.onclick = ev => { if (ev.target === d || ev.target.closest('a,button')) d.close(); };
    };
    // en el celular cada fila de una tabla se muestra como tarjeta: necesita saber el nombre de su columna
    const rotular = () => $$('#pv .tabla-env table').forEach(t => {
      const h = [...t.tHead.rows[0].cells].map(c => c.textContent);
      [...t.tBodies[0].rows].forEach(r => [...r.cells].forEach((c, i) => { if (c.colSpan === 1 && c.dataset.t === undefined) c.dataset.t = h[i] || ''; }));
    });
    new MutationObserver(rotular).observe(pv(), { childList: true, subtree: true });
  }

  async function mostrar(sub) {
    const turno = ++vez, token = App.sesiones.personal();
    if (!token) return vistaLogin();
    if (!yo || yoToken !== token) {
      if (!$('.panel')) raiz().innerHTML = '<div class="espera" style="min-height:80vh;align-content:center"><div class="girador"></div></div>';
      try { const r = await App.api('personal/yo'); yo = r.personal; pulso = r.pulso; yoToken = token; }
      catch (e) { if (e.codigo === 'red' && turno === vez) App.sinConexion(e.message); return; }
      if (turno !== vez) return;
    }
    const permitidas = SECCIONES.filter(s => s[2].includes(yo.rol));
    const actual = permitidas.find(s => s[0] === sub) || permitidas[0];
    if (!$('.panel') || $('.panel').dataset.quien !== yo.id + yo.rol + yo.nombre) marco(permitidas);
    const enBarra = !!$(`.abajo [data-s="${actual[0]}"]`);
    $$('[data-s]').forEach(a => { const si = a.dataset.s === actual[0]; a.classList.toggle('activo', si); if (si) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if ($('#mas')) $('#mas').classList.toggle('activo', !enBarra);
    const vistas = { resumen, validar, hoy, clientes, cumples, membresias, catalogo, canjes, frases, equipo, registro };
    vistaActual = actual[0] === 'validar' ? null : vistas[actual[0]];   // la validación en curso nunca se redibuja sola
    envivo = false;
    pv().innerHTML = '<div class="esqueleto" aria-label="Cargando"><i></i><i></i><i></i></div>';
    pv().classList.remove('entrar'); void pv().offsetWidth; pv().classList.add('entrar');
    try { await vistas[actual[0]](); }
    catch (e) { if (!callados.includes(e.codigo)) { pv().innerHTML = `<div class="caja"><p>${esc(e.message)}</p><button class="btn azul chico" style="margin-top:12px" onclick="App.navegar()">Reintentar</button></div>`; } }
  }

  // Cada 4 segundos: avisa lo que pasó en otra caja o en el teléfono de un cliente y actualiza la pantalla
  const EVENTOS = {
    registro: e => `${e.cliente} acaba de crear su cuenta`,
    membresia_reservada: e => `${e.cliente} eligió ${e.detalle}: falta su pago`,
    canje_confirmado: e => `${e.cliente} canjeó ${e.detalle}`
  };
  App.vigilar(4000, async () => {
    if (!yo) return;
    const v = $('#vivo');
    let r;
    try { r = await App.api('personal/pulso', { desde: String(pulso || 0) }); if (v) { v.textContent = 'En vivo'; v.classList.remove('sin'); } }
    catch (e) { if (v && e.codigo === 'red') { v.textContent = 'Sin conexión'; v.classList.add('sin'); } return; }
    if (r.pulso === pulso) return;
    if (vistaActual && App.enUso()) return;      // se actualizará al terminar de escribir
    pulso = r.pulso;
    (r.eventos || []).forEach(e => EVENTOS[e.tipo] && aviso(EVENTOS[e.tipo](e)));
    if (vistaActual) { envivo = true; await vistaActual(); }
  });
  const pv = () => $('#pv');
  const cabecera = (titulo, nota = '', extra = '') => `<header><div><h1>${titulo}</h1>${nota ? `<p class="nota">${nota}</p>` : ''}</div>${extra}<button class="btn linea chico salir-movil" onclick="Personal.salir()">Salir</button></header>`;
  async function salir() { try { await App.api('auth/salir'); } catch {} App.sesiones.poner('personal', null); yo = null; vistaActual = null; App.ir('#/personal'); }

  async function vistaLogin() {
    // si todavía no existe ningún administrador, se pide crearlo (no hay contraseñas de fábrica)
    yo = null; vistaActual = null;
    let hayAdmin;
    try { hayAdmin = (await api('personal/estado-inicial')).hayAdmin; }
    catch (e) { if (e.codigo === 'red') App.sinConexion(e.message); return; }
    const marco = html => raiz().innerHTML = `<div class="acceso">
      <aside class="acceso-foto" style="background-image:url('assets/fotos/acceso.jpg')">
        <blockquote>Panel del personal</blockquote><p>Validación de canjes en caja y administración del programa de socios.</p></aside>
      <section class="acceso-form"><img class="acceso-logo" src="${LOGO}" alt="Abuelo Juan">${html}</section></div>`;
    const entrar = r => { App.sesiones.poner('personal', r.token); App.ir('#/personal/' + (r.rol === 'admin' ? 'resumen' : 'validar')); };
    if (!hayAdmin) {
      marco(`<h1>Configura el panel</h1>
        <p class="nota">Se hace una sola vez y sirve para todos los aparatos. Crea la cuenta de administración con una contraseña que solo tú conozcas.</p>
        <form id="f" novalidate><div class="error-form oculto" role="alert"></div>
          <div class="campo"><label for="ci">Código de instalación</label><input id="ci" name="codigo" autocomplete="off" autocapitalize="characters"><small>Te lo entregaron junto con la app. Solo vale una vez.</small></div>
          <div class="campo"><label for="n">Tu nombre</label><input id="n" name="nombre" autocomplete="name"></div>
          <div class="campo"><label for="u">Usuario</label><input id="u" name="usuario" autocomplete="username" autocapitalize="none"><small>De 3 a 20 letras o números, sin espacios.</small></div>
          <div class="campo"><label for="p">Contraseña</label><input id="p" name="password" type="password" autocomplete="new-password"><small>Mínimo 8 caracteres, con letras y números.</small></div>
          <div class="campo"><label for="p2">Repite la contraseña</label><input id="p2" name="password2" type="password" autocomplete="new-password"></div>
          <button class="btn azul ancho" type="submit">Crear cuenta de administración</button></form>`);
      enviarFormulario($('#f'), async d => {
        if (d.password !== d.password2) throw new Error('Las contraseñas no coinciden.');
        entrar(await api('personal/configurar', d, 'personal'));
      });
      return;
    }
    marco(`<h1>Acceso del personal</h1><p class="nota">Solo para trabajadores y administradores de Abuelo Juan.</p>
      <form id="f" novalidate><div class="error-form oculto" role="alert"></div>
        <div class="campo"><label for="u">Usuario</label><input id="u" name="usuario" autocomplete="username" autocapitalize="none"></div>
        <div class="campo"><label for="p">Contraseña</label><input id="p" name="password" type="password" autocomplete="current-password"></div>
        <button class="btn azul ancho" type="submit">Entrar al panel</button></form>`);
    enviarFormulario($('#f'), async d => entrar(await api('personal/login', d, 'personal')));
  }

  // ======================= VALIDAR CANJE =======================
  // Lector de QR: usa el del navegador si existe (Android) y, si no, jsQR (iPhone, computadoras).
  // La versión está fija y el navegador comprueba su huella antes de ejecutarla.
  let lector = null;
  function lectorQR() {
    return lector = lector || (async () => {
      try {
        if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
          const d = new BarcodeDetector({ formats: ['qr_code'] });
          return async v => { const r = await d.detect(v); return r[0] ? r[0].rawValue : null; };
        }
      } catch {}
      await new Promise((ok, mal) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; s.crossOrigin = 'anonymous';
        s.integrity = 'sha256-vEDIoVGWI2sjFNsIVvcsoLSZgM1UE7jIUqc0n1/uCFk=';
        s.onload = ok; s.onerror = () => mal(new Error('lector')); document.head.appendChild(s);
      });
      const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      return async v => {
        const e = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        c.width = Math.round(v.videoWidth * e); c.height = Math.round(v.videoHeight * e);
        x.drawImage(v, 0, 0, c.width, c.height);
        const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
        return r ? r.data : null;
      };
    })().catch(e => { lector = null; throw e; });
  }

  const ESCANEAR = `${trazo('<path d="M4 8V5.500A1.5 1.5 0 0 1 5.500 4H8M16 4h2.500A1.5 1.5 0 0 1 20 5.500V8M20 16v2.500a1.5 1.5 0 0 1-1.500 1.500H16M8 20H5.500A1.5 1.5 0 0 1 4 18.500V16M7.500 12h9"/>')}<span>Escanear con cámara</span>`;
  function validar() {
    pv().innerHTML = `<header><div><h1>Validar canje</h1><p class="nota">Escanea el QR del cliente o escribe su código.</p></div></header>
      <div class="validador">
        <section class="lector">
          ${navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? `<button class="btn escanear" type="button" id="cam">${ESCANEAR}</button>` : ''}
          <div class="camara oculto" id="camara"><video id="video" playsinline muted></video><i class="rayo" aria-hidden="true"></i></div>
          <p id="cam-nota" role="status"></p>
          <form id="f" novalidate>
            <label for="lectura">O escribe el código de 6 caracteres</label>
            <div class="codigo-linea"><input id="lectura" name="lectura" autocomplete="off" autocapitalize="characters" placeholder="ABC 123" maxlength="120"><button class="btn" type="submit" aria-label="Verificar código">${trazo('<path d="M5 12h14M13 6l6 6-6 6"/>')}</button></div>
          </form>
        </section>
        <section id="resultado" aria-live="polite"><div class="guia-canje">${App.taza({ id: 'americano' })}<h2>Listo para el siguiente cliente</h2><p class="nota">Aquí verás su nombre, su foto y la bebida que eligió. El código del cliente cambia cada minuto, así que una captura de pantalla no sirve.</p></div></section>
      </div>`;
    let verificacion = null, flujo = null, buscando = false;
    const form = $('#f');
    form.onsubmit = async ev => {
      ev.preventDefault();
      const lectura = $('#lectura').value.trim();
      if (!lectura) return;
      await verificar(lectura);
    };
    async function verificar(lectura) {
      $('#resultado').innerHTML = '<div class="caja espera"><div class="girador"></div></div>';
      try {
        const r = await api('personal/verificar', { lectura });
        verificacion = r.verificacion;
        pintar(r.ficha);
      } catch (e) {
        verificacion = null;
        pintar(e.extra && e.extra.ficha ? { ...e.extra.ficha, motivo: e.message } : { estado: 'rechazado', motivo: e.message });
      }
      $('#lectura').value = '';
    }
    function pintar(f) {
      const titulo = { listo: 'Todo en orden', rechazado: 'No se puede canjear', confirmado: '¡Entregado!' }[f.estado];
      const icono = trazo(f.estado === 'rechazado' ? '<path d="M7 7l10 10M17 7L7 17"/>' : '<path d="M5 12.500l4.500 4.500L19 7.500"/>');
      $('#resultado').innerHTML = `<div class="resultado ${f.estado}">
        <div class="veredicto"><span class="sello-estado">${icono}</span> ${titulo}</div>
        ${f.motivo ? `<p>${esc(f.motivo)}</p>` : ''}
        ${f.bebida ? `<div class="bebida-sel">${App.taza(f.bebida)}<div><span>${f.estado === 'confirmado' ? 'Entregaste' : 'Pidió'}</span><h2>${esc(f.bebida.nombre)}</h2></div></div>` : ''}
        ${f.cliente ? `<div class="persona"><div class="avatar">${f.cliente.foto ? `<img src="${f.cliente.foto}" alt="Foto del cliente">` : esc(f.cliente.nombre.split(' ').slice(0, 2).map(x => x[0]).join(''))}</div>
          <div><h3>${esc(f.cliente.nombre)}</h3><p class="nota">Cédula ${esc(f.cliente.identificacion)}${f.cliente.foto ? '' : '. Sin foto: pide su cédula'}</p>${f.membresia ? `<span class="chapa">Socio ${esc(f.membresia.plan)}</span>` : ''}</div></div>` : ''}
        ${f.estado === 'rechazado' && f.beneficio ? `<p class="nota">Bebida del día: ${esc(f.beneficio)}</p>` : ''}
        ${f.cumple && f.estado !== 'rechazado' ? `<div class="cumple-ficha"><b>¡Hoy es su cumpleaños!</b><span>${f.cumple.entregada ? 'Ya recibió su cortesía.' : 'Felicítale y entrégale su cortesía. Revisa la fecha en su cédula.'}</span>${f.cumple.entregada ? '' : `<button class="btn chico" data-cortesia="${esc(f.cumple.clienteId)}">Marcar cortesía entregada</button>`}</div>` : ''}
        ${f.estado === 'listo' ? `<button class="btn ancho confirmar" id="ok">Confirmar y entregar</button>
          <details class="rechazo"><summary>Hay un problema</summary><div class="acciones"><select id="motivo" aria-label="Motivo del rechazo">
            <option>La persona no coincide con la cuenta</option><option>Bebida no disponible en este momento</option><option>El cliente desistió</option></select>
          <button class="btn linea" id="no">Rechazar canje</button></div></details>` : ''}
        ${f.estado === 'confirmado' ? `<p class="nota">Registrado a las ${hora(App.ahora())}. Podrá pedir otra bebida desde las 00:00.</p>` : ''}
      </div>`;
      $('#resultado').scrollIntoView({ block: innerWidth < 1000 ? 'start' : 'nearest', behavior: 'smooth' });
      const cor = $('#resultado [data-cortesia]');
      if (cor) cor.onclick = async () => {
        cor.disabled = true;
        try { await api('personal/cortesia', { clienteId: cor.dataset.cortesia }); f.cumple.entregada = true; cor.previousElementSibling.textContent = 'Cortesía entregada.'; cor.remove(); }
        catch (e) { cor.disabled = false; aviso(e.message, true); }
      };
      if (f.estado !== 'listo' && $('#cam')) {
        const otro = document.createElement('button'); otro.className = 'btn azul'; otro.textContent = 'Escanear otro'; otro.onclick = escanear;
        $('.resultado').appendChild(otro);
      }
      if (f.estado === 'listo') {
        $('#ok').onclick = async ev => {
          ev.target.disabled = true;
          try { const r = await api('personal/confirmar', { verificacion }); verificacion = null; if (f.cumple && r.ficha.cumple) r.ficha.cumple.entregada = r.ficha.cumple.entregada || f.cumple.entregada; pintar(r.ficha); if (navigator.vibrate) navigator.vibrate([60, 40, 60]); }
          catch (e) { pintar({ estado: 'rechazado', motivo: e.message }); }
        };
        $('#no').onclick = async () => {
          try { await api('personal/rechazar', { verificacion, motivo: $('#motivo').value }); pintar({ estado: 'rechazado', motivo: 'Rechazado: ' + $('#motivo').value }); }
          catch (e) { aviso(e.message, true); }
        };
      }
    }
    // ---- cámara: lee el QR y lo verifica sola ----
    let vivo = true;
    const detener = () => {
      buscando = false; if (flujo) flujo.getTracks().forEach(t => t.stop()); flujo = null;
      const c = $('#camara'), b = $('#cam'); if (c) c.classList.add('oculto'); if (b) b.innerHTML = ESCANEAR;
    };
    async function escanear() {
      if (buscando || flujo) return detener();
      const nota = $('#cam-nota'), boton = $('#cam'); nota.textContent = ''; boton.disabled = true;
      try {
        const leer = await lectorQR();
        flujo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (!vivo) return detener();
        const v = $('#video'); v.srcObject = flujo; $('#camara').classList.remove('oculto'); await v.play();
        boton.textContent = 'Cerrar cámara'; nota.textContent = 'Apunta al QR del cliente. Se lee solo.';
        $('#camara').scrollIntoView({ block: 'center', behavior: 'smooth' });
        buscando = true;
        const ciclo = async () => {
          if (!buscando) return;
          let texto = null; try { texto = v.readyState >= 2 ? await leer(v) : null; } catch {}
          if (!buscando) return;
          if (texto && texto.startsWith('AJ1.')) {
            detener(); nota.textContent = ''; if (navigator.vibrate) navigator.vibrate(80);
            return verificar(texto);
          }
          if (texto) nota.textContent = 'Ese QR no es de la app de Abuelo Juan.';
          setTimeout(ciclo, 120);
        };
        ciclo();
      } catch (e) {
        detener();
        nota.textContent = { NotAllowedError: 'La cámara está bloqueada. Permítela en los ajustes del navegador para esta página y vuelve a intentar.',
          NotFoundError: 'Este aparato no tiene cámara. Escribe el código de 6 caracteres.', NotReadableError: 'Otra aplicación está usando la cámara. Ciérrala y vuelve a intentar.' }[e.name]
          || 'No se pudo abrir la cámara. Intenta otra vez o escribe el código de 6 caracteres.';
      } finally { boton.disabled = false; }
    }
    if ($('#cam')) $('#cam').onclick = escanear;
    alSalir(() => { vivo = false; });
    alSalir(detener);
  }

  // lista de canjes que crece sola; los nuevos entran resaltados
  const vistos = new Set();
  function filasCanje(canjes) {
    const primera = !vistos.size;
    const html = canjes.map((c, i) => {
      const k = c.fecha + c.cliente, nuevo = !primera && !vistos.has(k); vistos.add(k);
      return `<li class="${nuevo ? 'nuevo' : ''}" style="--i:${Math.min(i, 8)}">${App.taza({ id: c.bebidaId, foto: c.foto })}<div><b>${esc(c.cliente)}</b><small>${esc(c.bebida)}</small></div><div class="cuando"><b>${hora(c.fecha)}</b><small>${esc(c.personal)}</small></div></li>`;
    }).join('');
    if (primera && !canjes.length) vistos.add('-');
    return html;
  }

  // los números suben (o bajan) hasta su valor nuevo
  const anteriores = {};
  function contar(el) {
    const fin = +el.dataset.n, k = el.dataset.k, ini = envivo && k in anteriores ? anteriores[k] : 0, plata = 'plata' in el.dataset;
    const poner = v => { el.textContent = plata ? dinero(v) : Math.round(v); };
    anteriores[k] = fin;
    if (ini === fin || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return poner(fin);
    const t0 = performance.now(), dur = 700;
    const paso = t => { const p = Math.min(1, (t - t0) / dur); poner(ini + (fin - ini) * (1 - Math.pow(1 - p, 3))); if (p < 1 && el.isConnected) requestAnimationFrame(paso); };
    poner(ini); requestAnimationFrame(paso);
    setTimeout(() => poner(fin), dur + 300);     // por si el navegador pausa la animación
  }

  async function hoy() {
    const { canjes } = await api('personal/hoy');
    pv().innerHTML = `<section class="hoy-panel ${envivo ? '' : 'sube'}"><div><p>Canjes de hoy</p><div class="grande" data-n="${canjes.length}" data-k="hoy"></div><p>${fecha(App.ahora(), { weekday: 'long', day: 'numeric', month: 'long' })}</p><a class="btn" href="#/personal/validar">Validar canje</a></div>${App.taza({ id: canjes[0] ? canjes[0].bebidaId : 'pasado', foto: canjes[0] && canjes[0].foto })}</section>
      <section class="caja"><h2>Entregados hoy</h2>${canjes.length ? `<ul class="vivos">${filasCanje(canjes)}</ul>` : '<p class="vacia">Aún no hay canjes hoy. El primero aparecerá aquí.</p>'}</section>`;
    $$('[data-n]').forEach(contar);
  }

  // ======================= RESUMEN =======================
  async function resumen() {
    const [r, { canjes }] = await Promise.all([api('admin/resumen'), api('personal/hoy')]);
    const max = Math.max(1, ...r.dias.map(d => d.total));
    const W = 640, H = 220, pad = 28, bw = (W - pad) / r.dias.length;
    const paso = max <= 4 ? 1 : Math.ceil(max / 4);
    let guias = '';
    for (let v = 0; v <= max; v += paso) { const y = H - 24 - (v / max) * (H - 40); guias += `<line class="guia" x1="${pad}" x2="${W}" y1="${y}" y2="${y}"/><text class="eje" x="${pad - 8}" y="${y + 4}" text-anchor="end">${v}</text>`; }
    const barras = r.dias.map((d, i) => {
      const h = (d.total / max) * (H - 40), x = pad + i * bw + bw * .2, w = bw * .6, y = H - 24 - h;
      const dt = new Date(d.dia);
      const detalle = d.porBebida.filter(p => p.n).map(p => `${(r.bebidas.find(b => b.id === p.id) || {}).nombre}: ${p.n}`).join(', ');
      return `<path class="barra" style="--i:${i}" data-info="${esc(dt.toLocaleDateString('es-EC', { weekday: 'short', day: 'numeric', month: 'short' }))}: ${d.total} ${d.total === 1 ? 'canje' : 'canjes'}${detalle ? ' (' + esc(detalle) + ')' : ''}" d="${h > 0 ? `M${x},${H - 24} V${y + 7} a7,7 0 0 1 7,-7 h${w - 14} a7,7 0 0 1 7,7 V${H - 24} Z` : ''}"/>
        <rect x="${pad + i * bw}" y="0" width="${bw}" height="${H - 24}" fill="transparent" data-i="${i}"/>
        ${i % 2 === 1 || i === r.dias.length - 1 ? `<text class="eje" x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${dt.getDate()}/${dt.getMonth() + 1}</text>` : ''}`;
    }).join('');
    const tot = r.bebidas.map(b => ({ ...b, n: r.dias.reduce((s, d) => s + (d.porBebida.find(p => p.id === b.id) || { n: 0 }).n, 0) })).sort((a, b) => b.n - a.n);
    const maxB = Math.max(1, ...tot.map(b => b.n)), h = new Date(App.ahora()).getHours();
    pv().innerHTML = `<section class="hoy-panel ${envivo ? '' : 'sube'}">
        <div><p>${h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'}, ${esc(yo.nombre.split(' ')[0])}</p><div class="grande" data-n="${r.canjesHoy}" data-k="canjes"></div><p>${r.canjesHoy === 1 ? 'canje' : 'canjes'} hoy${r.rechazosHoy ? ` <a class="rech" href="#/personal/canjes">${r.rechazosHoy} ${r.rechazosHoy === 1 ? 'rechazado' : 'rechazados'}</a>` : ''}</p><a class="btn" href="#/personal/validar">Validar canje</a></div>
        ${App.taza({ id: canjes[0] ? canjes[0].bebidaId : 'pasado', foto: canjes[0] && canjes[0].foto })}
      </section>
      ${r.cumples && r.cumples.length ? `<a class="cumple-aviso" href="#/personal/cumples">${trazo(SECCIONES.find(s => s[0] === 'cumples')[4])}<span><b>${r.cumples.length === 1 ? 'Hoy cumple años' : 'Hoy cumplen años'}</b>${esc(r.cumples.map(c => c.nombre).join(', '))}</span></a>` : ''}
      <div class="kpis ${envivo ? '' : 'sube'}">
        <a class="caja kpi" href="#/personal/membresias"><span>Socios activos</span><b data-n="${r.activas}" data-k="activas"></b><small>${r.porPlan.map(p => `${esc(p.nombre)} ${p.n}`).join(', ')}</small></a>
        <a class="caja kpi ${r.pendientes ? 'alerta' : ''}" href="#/personal/membresias"><span>Por cobrar</span><b data-n="${r.pendientes}" data-k="pend"></b><small>${r.pendientes ? 'Registrar pagos' : 'Todo al día'}</small></a>
        <div class="caja kpi"><span>Ingresos ${new Date(App.ahora()).getFullYear()}</span><b data-n="${r.ingresos}" data-k="ing" data-plata></b><small>por membresías</small></div>
        <a class="caja kpi" href="#/personal/clientes"><span>Clientes</span><b data-n="${r.clientes}" data-k="cli"></b><small>${r.usoPromedio.toFixed(1)} canjes por socio</small></a>
      </div>
      <div class="rejilla-admin">
        <section class="caja"><h2>Últimos 14 días</h2><p class="nota">Toca una barra para ver las bebidas de ese día.</p>
          <div class="grafico ${envivo ? '' : 'entra'}" id="graf"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Canjes por día en los últimos 14 días">${guias}${barras}</svg></div>
          <details><summary class="nota">Ver como tabla</summary><table><thead><tr><th>Día</th><th>Canjes</th></tr></thead><tbody>${r.dias.map(d => `<tr><td>${fecha(d.dia, { weekday: 'short', day: 'numeric', month: 'short' })}</td><td>${d.total}</td></tr>`).join('')}</tbody></table></details>
        </section>
        <section class="caja"><h2>Canjes de hoy</h2>${canjes.length ? `<ul class="vivos">${filasCanje(canjes.slice(0, 6))}</ul>` : '<p class="vacia">El primer canje del día aparecerá aquí.</p>'}</section>
        <section class="caja ancha"><h2>Lo más pedido</h2><p class="nota">Últimos 14 días.</p>
          <div class="pedidas ${envivo ? '' : 'entra'}">${tot.map((b, i) => `<div style="--i:${i}">${App.taza(b)}<span>${esc(b.nombre)}</span><i><u style="width:${(b.n / maxB) * 100}%"></u></i><b>${b.n}</b></div>`).join('')}</div></section>
      </div>`;
    $$('[data-n]').forEach(contar);
    const g = $('#graf'), burbuja = document.createElement('div'); burbuja.className = 'burbuja oculto'; g.appendChild(burbuja);
    const ps = $$('.barra', g);
    $$('rect[data-i]', g).forEach(rc => {
      rc.onpointermove = rc.onpointerdown = ev => {
        const p = ps[+rc.dataset.i], box = g.getBoundingClientRect();
        ps.forEach(x => x.classList.toggle('activa', x === p));
        burbuja.textContent = p.dataset.info; burbuja.classList.remove('oculto');
        const m = burbuja.offsetWidth / 2;
        burbuja.style.left = Math.min(box.width - m, Math.max(m, ev.clientX - box.left)) + 'px'; burbuja.style.top = (ev.clientY - box.top) + 'px';
      };
    });
    g.onpointerleave = () => { burbuja.classList.add('oculto'); ps.forEach(x => x.classList.remove('activa')); };
  }

  // ======================= CLIENTES =======================
  let ultimaBusqueda = '';
  async function clientes(q = ultimaBusqueda) {
    ultimaBusqueda = q;
    const { clientes: lista, total } = await api('admin/clientes', { q });
    pv().innerHTML = `${cabecera('Clientes', `${q ? lista.length + ' resultados' : total + ' registrados'}`, '<button class="btn azul chico" id="nuevo">Registrar cliente</button>')}
      <div class="herramientas"><input id="q" type="search" placeholder="Buscar por nombre, correo o cédula" value="${esc(q)}" style="width:min(100%,320px)"></div>
      <div class="caja tabla-env"><table><thead><tr><th>Cliente</th><th>Identificación</th><th>Contacto</th><th>Membresía</th><th>Pagó</th><th>Renueva</th><th>Canjes</th><th>Estado</th><th></th></tr></thead><tbody>
      ${lista.map(c => `<tr><td><b>${esc(c.nombres)} ${esc(c.apellidos)}</b></td><td>${esc(c.identificacion)}</td><td>${esc(c.email)}<br><span class="nota">${esc(c.telefono)}</span></td>
        <td>${c.membresia ? `${esc(c.membresia.plan)} <span class="estado ${c.membresia.estado === 'activa' ? 'ok' : 'pend'}">${c.membresia.estado}</span>` : '<span class="nota">sin membresía</span>'}</td>
        <td style="white-space:nowrap">${dia(c.membresia && c.membresia.pagadoEn)}</td><td style="white-space:nowrap">${c.membresia && c.membresia.estado === 'activa' ? '01 ene ' + (c.membresia.anio + 1) : '—'}</td>
        <td>${c.canjes}</td><td><span class="estado ${c.estado === 'activo' ? 'ok' : 'no'}">${c.estado}</span></td>
        <td><button class="btn claro chico" data-editar="${c.id}">Editar</button> <button class="btn linea chico" data-clave="${c.id}">Olvidó su clave</button></td></tr>`).join('')}</tbody></table></div>`;
    let t; $('#q').oninput = ev => { clearTimeout(t); t = setTimeout(() => clientes(ev.target.value).then(() => { const i = $('#q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }), 300); };
    $('#nuevo').onclick = () => dialogo(`<h2>Registrar cliente</h2>
      <div class="fila-campos"><div class="campo"><label>Nombres</label><input name="nombres"></div><div class="campo"><label>Apellidos</label><input name="apellidos"></div></div>
      <div class="campo"><label>Cédula o pasaporte</label><input name="identificacion"></div>
      <div class="campo"><label>Correo</label><input name="email" type="email"></div>
      <div class="fila-campos"><div class="campo"><label>Teléfono</label><input name="telefono"></div><div class="campo"><label>Nacimiento</label><input name="nacimiento" type="date"></div></div>
      <div class="campo"><label>Contraseña inicial</label><input name="password"><small>El cliente puede cambiarla desde su perfil.</small></div>`,
      async d => { await api('admin/cliente/guardar', d); aviso('Cliente registrado.'); clientes(); });
    $$('[data-editar]').forEach(b => b.onclick = () => {
      const c = lista.find(x => x.id === b.dataset.editar);
      dialogo(`<h2>Editar cliente</h2>
        <div class="fila-campos"><div class="campo"><label>Nombres</label><input name="nombres" value="${esc(c.nombres)}"></div><div class="campo"><label>Apellidos</label><input name="apellidos" value="${esc(c.apellidos)}"></div></div>
        <div class="campo"><label>Correo</label><input name="email" value="${esc(c.email)}"></div>
        <div class="campo"><label>Teléfono</label><input name="telefono" value="${esc(c.telefono)}"></div>
        <div class="campo"><label>Estado de la cuenta</label><select name="estado"><option value="activo" ${c.estado === 'activo' ? 'selected' : ''}>Activa</option><option value="suspendido" ${c.estado === 'suspendido' ? 'selected' : ''}>Suspendida (no puede entrar ni canjear)</option></select></div>
        <p class="nota">Identificación: ${esc(c.identificacion)} (no se puede cambiar: ata la membresía a la persona).</p>`,
        async d => { await api('admin/cliente/guardar', { id: c.id, ...d }); aviso('Cambios guardados.'); clientes(); });
    });
    $$('[data-clave]').forEach(b => b.onclick = async () => {
      const c = lista.find(x => x.id === b.dataset.clave);
      const d = dialogo(`<h2>Código de acceso</h2><p>Revisa la cédula de <b>${esc(c.nombres)} ${esc(c.apellidos)}</b> (${esc(c.identificacion)}) antes de continuar.</p>
        <p class="nota" style="margin:10px 0">El código vale 30 minutos. En su teléfono, el cliente toca “Olvidé mi contraseña”, escribe su correo, este código y su nueva contraseña.</p>
        <p class="codigo-manual" id="cod" style="text-align:center;min-height:2.4rem"></p>`,
        async () => {
          if ($('#cod', d).textContent) return;
          $('#cod', d).textContent = (await api('admin/cliente/codigo', { id: c.id })).codigo;
          $('.acciones .azul', d).textContent = 'Listo';
          return false;                       // deja el cuadro abierto para leer el código
        }, 'Generar código');
    });
  }

  // ======================= CUMPLEAÑOS =======================
  async function cumples() {
    const { clientes: todos } = await api('admin/cumples');
    const f = t => new Date(t + 'T12:00'), corta = t => f(t).toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });
    const de = c => c.nombre.split(' ')[0];
    // abre WhatsApp con el saludo escrito; el mensaje solo sale si la persona lo envía
    const saludo = c => { const n = c.telefono.replace(/\D/g, '').replace(/^0/, '593'); return `https://wa.me/${n}?text=${encodeURIComponent(`¡Feliz cumpleaños, ${de(c)}! Hoy la casa invita: pasa por tu cortesía con tu cédula. Con cariño, Abuelo Juan.`)}`; };
    const cara = c => `<div class="avatar">${c.foto ? `<img src="${c.foto}" alt="">` : esc(iniciales(...c.nombre.split(' ')))}</div>`;
    const boton = c => c.entregada ? '<span class="estado ok">Cortesía entregada</span>' : `<button class="btn chico" data-cortesia="${esc(c.id)}">Entregar cortesía</button>`;
    const hoy = todos.filter(c => c.faltan === 0), pasados = todos.filter(c => c.hace > 0 && c.hace <= 7 && !c.entregada && c.socio), luego = todos.filter(c => c.faltan > 0);
    let mes = '';
    pv().innerHTML = `${cabecera('Cumpleaños', 'La cortesía se entrega una vez al año a cada persona.')}
      ${hoy.length ? hoy.map(c => `<section class="cumple-hoy">${cara(c)}<div><p>Hoy cumple ${c.edad}</p><h2>${esc(c.nombre)}</h2>${c.socio ? '' : '<p>Aún no tiene membresía activa.</p>'}<div class="acciones">${boton(c)}<a class="btn claro chico" target="_blank" rel="noopener" href="${saludo(c)}">Saludar por WhatsApp</a></div></div></section>`).join('') : '<section class="caja"><p class="vacia">Hoy nadie cumple años.</p></section>'}
      ${pasados.length ? `<section class="caja" style="margin-top:16px"><h2>Aún pueden recogerla</h2><p class="nota">Cumplieron en los últimos 7 días y no han recibido su cortesía.</p><ul class="vivos">${pasados.map(c => `<li>${cara(c)}<div><b>${esc(c.nombre)}</b><small>hace ${c.hace} ${c.hace === 1 ? 'día' : 'días'}</small></div>${boton(c)}</li>`).join('')}</ul></section>` : ''}
      <section class="caja" style="margin-top:16px"><h2>Próximos</h2>${luego.length ? `<ul class="vivos proximos">${luego.map(c => {
        const m = f(c.fecha).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' }), t = m !== mes ? `<li class="mes">${m}</li>` : ''; mes = m;
        return `${t}<li>${cara(c)}<div><b>${esc(c.nombre)}</b><small>${corta(c.fecha)}, cumple ${c.edad}</small></div><div class="cuando"><b>${c.faltan === 1 ? 'mañana' : c.faltan + ' días'}</b>${c.socio ? '' : '<small>sin membresía</small>'}</div></li>`;
      }).join('')}</ul>` : '<p class="vacia">Cuando tengas más clientes, sus cumpleaños aparecerán aquí.</p>'}</section>`;
    $$('#pv [data-cortesia]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await api('personal/cortesia', { clienteId: b.dataset.cortesia }); aviso('Cortesía entregada.'); envivo = true; await cumples(); }
      catch (e) { b.disabled = false; aviso(e.message, true); }
    });
  }

  // ======================= MEMBRESÍAS Y PAGOS =======================
  let filtroMs = '';
  async function membresias() {
    const [{ membresias: ms, pagos }, cat, { clientes: cls }] = await Promise.all([api('admin/membresias'), api('admin/catalogo'), api('admin/clientes', {})]);
    const anio = new Date(App.ahora()).getFullYear();
    const precio = id => (cat.planes.find(p => p.id === id) || {}).precio || 0;
    pv().innerHTML = `${cabecera('Membresías y pagos', 'Un solo pago al año. Se activa al registrar el pago y vale hasta el 31 de diciembre. Lo pagado en diciembre cubre todo el año siguiente.', '<button class="btn azul chico" id="nueva">Crear membresía</button>')}
      <div class="herramientas"><select id="filtro"><option value="">Todas</option><option value="pendiente">Pendientes de pago</option><option value="activa">Activas</option><option value="anulada">Anuladas</option></select></div>
      <div class="caja tabla-env"><table><thead><tr><th>Cliente</th><th>Plan</th><th>Estado</th><th>Monto</th><th>Pagó</th><th>Renueva</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>
      <h2 style="margin:28px 0 12px">Últimos pagos</h2>
      <div class="caja tabla-env"><table><thead><tr><th>Fecha</th><th>Cliente</th><th>Monto</th><th>Método</th><th>Referencia</th><th>Registró</th></tr></thead><tbody>
      ${pagos.map(p => `<tr><td>${fechaHora(p.fecha)}</td><td>${esc(p.cliente)}</td><td>${dinero(p.monto)}</td><td>${esc(p.metodo)}</td><td>${esc(p.referencia || '—')}</td><td>${esc(p.registradoPor || '—')}</td></tr>`).join('')}</tbody></table></div>`;
    $('#filtro').value = filtroMs;
    const pintar = () => {
      const f = filtroMs = $('#filtro').value;
      $('#tb').innerHTML = ms.filter(m => !f || m.estado === f).map(m => `<tr><td><b>${esc(m.cliente)}</b><br><span class="nota">${esc(m.email)}</span></td>
        <td>${esc((cat.planes.find(p => p.id === m.plan) || {}).nombre || m.plan)}</td>
        <td><span class="estado ${m.estado === 'activa' && m.anio >= anio ? 'ok' : m.estado === 'pendiente' ? 'pend' : 'no'}">${m.estado === 'activa' && m.anio < anio ? 'vencida' : m.estado}</span></td>
        <td>${dinero(m.pagado)} <span class="nota">de ${dinero(precio(m.plan))}</span></td><td style="white-space:nowrap">${dia(m.pagadoEn)}</td><td style="white-space:nowrap">${m.estado === 'activa' ? '01 ene ' + (m.anio + 1) : '—'}</td>
        <td style="white-space:nowrap">${m.estado === 'pendiente' ? `<button class="btn chico" data-pago="${m.id}">Registrar pago</button> ` : ''}<button class="btn claro chico" data-ed="${m.id}">Modificar</button></td></tr>`).join('') || '<tr><td colspan="7" class="nota">Sin resultados.</td></tr>';
      $$('[data-pago]').forEach(b => b.onclick = () => {
        const m = ms.find(x => x.id === b.dataset.pago);
        dialogo(`<h2>Registrar pago</h2><p class="nota" style="margin-bottom:12px">${esc(m.cliente)} · ${esc(m.plan)}. Se activa al completar ${dinero(precio(m.plan))}.</p>
          <div class="campo"><label>Monto</label><input name="monto" type="number" step="0.01" min="0" value="${Math.max(0, precio(m.plan) - m.pagado).toFixed(2)}"></div>
          <div class="campo"><label>Método</label><select name="metodo"><option>Efectivo</option><option>Transferencia</option><option>Tarjeta</option><option>Deuna / billetera móvil</option></select></div>
          <div class="campo"><label>Referencia (opcional)</label><input name="referencia" placeholder="N.º de comprobante"></div>`,
          async d => { const r = await api('admin/pago/registrar', { membresiaId: m.id, ...d }); aviso(r.membresia.estado === 'activa' ? 'Pago registrado. Membresía activa.' : 'Pago parcial registrado.'); membresias(); });
      });
      $$('[data-ed]').forEach(b => b.onclick = () => {
        const m = ms.find(x => x.id === b.dataset.ed);
        dialogo(`<h2>Modificar membresía</h2><p class="nota" style="margin-bottom:12px">${esc(m.cliente)} · ${m.anio}</p>
          <div class="campo"><label>Plan</label><select name="plan">${cat.planes.map(p => `<option value="${p.id}" ${p.id === m.plan ? 'selected' : ''}>${esc(p.nombre)} (${dinero(p.precio)})</option>`).join('')}</select></div>
          <div class="campo"><label>Estado</label><select name="estado">${['pendiente', 'activa', 'anulada'].map(s => `<option ${s === m.estado ? 'selected' : ''}>${s}</option>`).join('')}</select><small>Activar sin pago queda registrado en la auditoría.</small></div>`,
          async d => { await api('admin/membresia/actualizar', { id: m.id, ...d }); aviso('Membresía actualizada.'); membresias(); });
      });
    };
    $('#filtro').onchange = pintar; pintar();
    $('#nueva').onclick = () => dialogo(`<h2>Crear membresía</h2>
      <div class="campo"><label>Cliente</label><select name="clienteId">${cls.map(c => `<option value="${c.id}">${esc(c.nombres)} ${esc(c.apellidos)} · ${esc(c.identificacion)}</option>`).join('')}</select></div>
      <div class="fila-campos"><div class="campo"><label>Plan</label><select name="plan">${cat.planes.filter(p => p.activo).map(p => `<option value="${p.id}">${esc(p.nombre)} (${dinero(p.precio)})</option>`).join('')}</select></div>
      <div class="campo"><label>Año</label><select name="anio"><option>${anio}</option><option ${new Date(App.ahora()).getMonth() === 11 ? 'selected' : ''}>${anio + 1}</option></select></div></div>
      <p class="nota">Se crea pendiente; se activa al registrar el pago.</p>`,
      async d => { await api('admin/membresia/crear', d); aviso('Membresía creada.'); membresias(); });
  }

  // ======================= PLANES Y BEBIDAS =======================
  async function catalogo() {
    const cat = await api('admin/catalogo');
    const planesDe = id => cat.planBebidas.filter(pb => pb.bebida === id).map(pb => pb.plan);
    pv().innerHTML = `${cabecera('Planes y bebidas', 'Precios de los planes y qué bebidas incluye cada uno.')}
      <h2 style="margin-bottom:12px">Planes</h2>
      <div class="caja tabla-env"><table><thead><tr><th>Plan</th><th>Precio anual</th><th>Descripción</th><th>Estado</th><th></th></tr></thead><tbody>
      ${cat.planes.map(p => `<tr><td><b>${esc(p.nombre)}</b></td><td>${dinero(p.precio)}</td><td>${esc(p.descripcion)}</td><td><span class="estado ${p.activo ? 'ok' : 'no'}">${p.activo ? 'a la venta' : 'pausado'}</span></td><td><button class="btn claro chico" data-plan="${p.id}">Editar</button></td></tr>`).join('')}
      </tbody></table><p style="margin-top:12px"><button class="btn claro chico" data-plan="">Agregar plan</button> <span class="nota">Los cambios de precio aplican a nuevas compras.</span></p></div>
      <h2 style="margin:28px 0 12px">Bebidas</h2>
      <div class="caja tabla-env"><table><thead><tr><th></th><th>Bebida</th>${cat.planes.map(p => `<th>${esc(p.nombre)}</th>`).join('')}<th>Estado</th><th></th></tr></thead><tbody>
      ${cat.bebidas.map(b => `<tr><td>${App.taza(b)}</td><td><b>${esc(b.nombre)}</b><br><span class="nota">${esc(b.descripcion)}</span></td>
        ${cat.planes.map(p => `<td><input type="checkbox" aria-label="${esc(b.nombre)} en ${esc(p.nombre)}" data-pb="${b.id}|${p.id}" ${planesDe(b.id).includes(p.id) ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--azul)"></td>`).join('')}
        <td><span class="estado ${b.activa ? 'ok' : 'no'}">${b.activa ? 'activa' : 'oculta'}</span></td><td><button class="btn claro chico" data-beb="${b.id}">Editar</button></td></tr>`).join('')}
      </tbody></table><p style="margin-top:12px"><button class="btn claro chico" data-beb="">Agregar bebida</button> <span class="nota">El té en la Básica está sujeto a confirmación: márcalo o desmárcalo aquí.</span></p></div>`;
    $$('[data-pb]').forEach(ch => ch.onchange = async () => {
      const [bid] = ch.dataset.pb.split('|'), b = cat.bebidas.find(x => x.id === bid);
      const planes = $$(`[data-pb^="${bid}|"]`).filter(x => x.checked).map(x => x.dataset.pb.split('|')[1]);
      try { await api('admin/bebida/guardar', { ...b, planes }); aviso('Bebidas del plan actualizadas.'); cat.planBebidas = cat.planBebidas.filter(pb => pb.bebida !== bid).concat(planes.map(p => ({ plan: p, bebida: bid }))); }
      catch (e) { aviso(e.message, true); ch.checked = !ch.checked; }
    });
    $$('[data-plan]').forEach(bt => bt.onclick = () => {
      const p = cat.planes.find(x => x.id === bt.dataset.plan) || { nombre: '', precio: '', descripcion: '', activo: true };
      dialogo(`<h2>${p.id ? 'Editar plan' : 'Nuevo plan'}</h2>
        <div class="campo"><label>Nombre</label><input name="nombre" value="${esc(p.nombre)}"></div>
        <div class="campo"><label>Precio anual (USD)</label><input name="precio" type="number" step="0.01" min="0" value="${p.precio}"></div>
        <div class="campo"><label>Descripción</label><input name="descripcion" value="${esc(p.descripcion)}"></div>
        <label class="interruptor"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}> A la venta</label>`,
        async d => { await api('admin/plan/guardar', { id: p.id, ...d }); aviso('Plan guardado.'); catalogo(); });
    });
    $$('[data-beb]').forEach(bt => bt.onclick = () => {
      const b = cat.bebidas.find(x => x.id === bt.dataset.beb) || { nombre: '', descripcion: '', foto: '', activa: true };
      dialogo(`<h2>${b.id ? 'Editar bebida' : 'Nueva bebida'}</h2>
        <div class="campo"><label>Nombre</label><input name="nombre" value="${esc(b.nombre)}"></div>
        <div class="campo"><label>Descripción</label><textarea name="descripcion" rows="3">${esc(b.descripcion)}</textarea></div>
        <div class="campo"><label>URL de la foto</label><input name="foto" value="${esc(b.foto)}"><small>Lo ideal: fotos propias del local.</small></div>
        <label class="interruptor"><input type="checkbox" name="activa" ${b.activa ? 'checked' : ''}> Visible en la app</label>`,
        async d => { await api('admin/bebida/guardar', { id: b.id, ...d, planes: b.id ? planesDe(b.id) : [] }); aviso('Bebida guardada.'); catalogo(); });
    });
  }

  // ======================= CANJES Y RECHAZOS =======================
  async function canjes() {
    const hoyIso = new Date(App.ahora() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const semana = new Date(App.ahora() - 6 * DIA - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    pv().innerHTML = `${cabecera('Canjes y rechazos')}
      <form class="herramientas" id="f"><label class="nota">Desde <input type="date" name="desde" value="${semana}"></label><label class="nota">Hasta <input type="date" name="hasta" value="${hoyIso}"></label><button class="btn azul chico">Filtrar</button></form>
      <div id="res"></div>`;
    const cargar = async d => {
      const r = await api('admin/canjes', d);
      $('#res').innerHTML = `<h2 style="margin-bottom:12px">Canjes confirmados (${r.canjes.length})</h2>
        <div class="caja tabla-env"><table><thead><tr><th>Fecha</th><th>Cliente</th><th>Plan</th><th>Bebida</th><th>Atendió</th></tr></thead><tbody>
        ${r.canjes.map(c => `<tr><td>${fechaHora(c.fecha)}</td><td>${esc(c.cliente)}</td><td>${esc(c.plan)}</td><td>${esc(c.bebida)}</td><td>${esc(c.personal)}</td></tr>`).join('') || '<tr><td colspan="5" class="nota">Sin canjes en el rango.</td></tr>'}</tbody></table></div>
        <h2 style="margin:28px 0 12px">Intentos rechazados (${r.rechazos.length})</h2>
        <div class="caja tabla-env"><table><thead><tr><th>Fecha</th><th>Cliente</th><th>Motivo</th><th>Caja</th></tr></thead><tbody>
        ${r.rechazos.map(x => `<tr><td>${fechaHora(x.fecha)}</td><td>${esc(x.cliente)}</td><td>${esc(x.motivo)}</td><td>${esc(x.personal)}</td></tr>`).join('') || '<tr><td colspan="4" class="nota">Sin rechazos en el rango.</td></tr>'}</tbody></table></div>`;
    };
    $('#f').onsubmit = ev => { ev.preventDefault(); cargar(Object.fromEntries(new FormData(ev.target))); };
    cargar({ desde: semana, hasta: hoyIso });
  }

  // ======================= FRASES =======================
  let buscaFrase = '';
  async function frases() {
    const cat = await api('admin/catalogo');
    const uso = id => (cat.usoFrases.find(u => u.id === id) || { n: 0 }).n;
    pv().innerHTML = `${cabecera('Frases de Revuelve tu día', `${cat.frases.filter(f => f.activa).length} activas. Salen al azar y nadie repite una hasta haberlas visto todas.`, '<button class="btn azul chico" data-fr="">Agregar frase</button>')}
      <div class="herramientas"><input id="bf" type="search" placeholder="Buscar una frase" aria-label="Buscar una frase" value="${esc(buscaFrase)}" style="width:min(100%,320px)"></div>
      <div class="caja tabla-env"><table><thead><tr><th>#</th><th>Frase</th><th>Veces revelada</th><th>Estado</th><th></th></tr></thead><tbody>
      ${cat.frases.map(f => `<tr><td>${f.id}</td><td>${esc(f.texto)}</td><td>${uso(f.id)}</td><td><span class="estado ${f.activa ? 'ok' : 'no'}">${f.activa ? 'activa' : 'pausada'}</span></td><td><button class="btn claro chico" data-fr="${f.id}">Editar</button></td></tr>`).join('')}</tbody></table></div>`;
    const sinTilde = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const filtrar = () => { buscaFrase = $('#bf').value; const q = sinTilde(buscaFrase.trim()); $$('#pv tbody tr').forEach(r => { r.hidden = !!q && !sinTilde(r.cells[1].textContent).includes(q); }); };
    $('#bf').oninput = filtrar; filtrar();
    $$('[data-fr]').forEach(b => b.onclick = () => {
      const f = cat.frases.find(x => String(x.id) === b.dataset.fr) || { texto: '', activa: true };
      dialogo(`<h2>${f.id ? 'Editar frase' : 'Nueva frase'}</h2>
        <div class="campo"><label>Frase</label><textarea name="texto" rows="3" maxlength="140">${esc(f.texto)}</textarea><small>Máximo 140 caracteres para que se lea bien dentro de la taza.</small></div>
        <label class="interruptor"><input type="checkbox" name="activa" ${f.activa ? 'checked' : ''}> Activa</label>`,
        async d => { await api('admin/frase/guardar', { id: f.id, ...d }); aviso('Frase guardada.'); frases(); });
    });
  }


  // ======================= PERSONAL =======================
  async function equipo() {
    const { personal } = await api('admin/personal');
    pv().innerHTML = `${cabecera('Personal', 'Los trabajadores solo pueden validar canjes y ver los canjes del día.', '<button class="btn azul chico" data-pe="">Agregar usuario</button>')}
      <div class="caja tabla-env"><table><thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Estado</th><th></th></tr></thead><tbody>
      ${personal.map(p => `<tr><td><b>${esc(p.nombre)}</b></td><td>${esc(p.usuario)}</td><td>${p.rol === 'admin' ? 'Administrador' : 'Trabajador'}</td><td><span class="estado ${p.activo ? 'ok' : 'no'}">${p.activo ? 'activo' : 'inactivo'}</span></td><td><button class="btn claro chico" data-pe="${p.id}">Editar</button></td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-pe]').forEach(b => b.onclick = () => {
      const p = personal.find(x => x.id === b.dataset.pe) || { nombre: '', usuario: '', rol: 'trabajador', activo: true };
      dialogo(`<h2>${p.id ? 'Editar usuario' : 'Nuevo usuario'}</h2>
        <div class="campo"><label>Nombre visible</label><input name="nombre" value="${esc(p.nombre)}" placeholder="Caja 2"></div>
        <div class="campo"><label>Usuario</label><input name="usuario" value="${esc(p.usuario)}"></div>
        <div class="campo"><label>Rol</label><select name="rol"><option value="trabajador" ${p.rol === 'trabajador' ? 'selected' : ''}>Trabajador (solo valida canjes)</option><option value="admin" ${p.rol === 'admin' ? 'selected' : ''}>Administrador</option></select></div>
        <div class="campo"><label>${p.id ? 'Nueva contraseña (opcional)' : 'Contraseña'}</label><input name="password" type="password" autocomplete="new-password"></div>
        <label class="interruptor"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}> Activo</label>`,
        async d => { await api('admin/personal/guardar', { id: p.id, ...d }); aviso('Usuario guardado.'); equipo(); });
    });
  }

  async function registro() {
    const { registros } = await api('admin/auditoria');
    pv().innerHTML = `${cabecera('Registro de operaciones', 'Cada acción queda registrada con fecha, autor y detalle.')}
      <div class="caja tabla-env"><table><thead><tr><th>Fecha</th><th>Autor</th><th>Acción</th><th>Detalle</th></tr></thead><tbody>
      ${registros.map(r => `<tr><td style="white-space:nowrap">${fechaHora(r.fecha)}</td><td>${esc(r.actor.replace(/cliente:(.{8}).*/, 'cliente $1…'))}</td><td>${esc(r.accion.replace(/_/g, ' '))}</td><td>${esc(r.detalle)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  return { mostrar, salir };
})();
