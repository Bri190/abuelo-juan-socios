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

  const SECCIONES = [
    ['resumen', 'Resumen', ['admin']],
    ['validar', 'Validar canje', ['admin', 'trabajador']],
    ['hoy', 'Canjes de hoy', ['trabajador']],
    ['clientes', 'Clientes', ['admin']],
    ['membresias', 'Membresías y pagos', ['admin']],
    ['catalogo', 'Planes y bebidas', ['admin']],
    ['canjes', 'Canjes y rechazos', ['admin']],
    ['frases', 'Frases', ['admin']],
    ['equipo', 'Personal', ['admin']],
    ['registro', 'Registro de operaciones', ['admin']]
  ];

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
    raiz().innerHTML = `<div class="panel">
      <aside class="panel-lateral">
        <div class="marca-nav"><img src="${LOGO}" alt="Abuelo Juan"></div>
        <nav aria-label="Panel">${permitidas.map(s => `<a href="#/personal/${s[0]}" class="${s === actual ? 'activo' : ''}">${s[1]}</a>`).join('')}</nav>
        <div class="quien"><b style="color:#fff">${esc(yo.nombre)}</b><br>${yo.rol === 'admin' ? 'Administrador' : 'Trabajador'} · <button class="enlace" style="color:#F0C48A" id="salir">Salir</button></div>
      </aside>
      <main class="panel-main" id="pv"></main>
    </div>`;
    $('#salir').onclick = salir;
    const vistas = { resumen, validar, hoy, clientes, membresias, catalogo, canjes, frases, equipo, registro };
    vistaActual = actual[0] === 'validar' ? null : vistas[actual[0]];   // la validación en curso nunca se redibuja sola
    pv().innerHTML = '<div class="espera"><div class="girador"></div></div>';
    try { await vistas[actual[0]](); }
    catch (e) { if (!callados.includes(e.codigo)) { pv().innerHTML = `<div class="caja"><p>${esc(e.message)}</p><button class="btn azul chico" style="margin-top:12px" onclick="App.navegar()">Reintentar</button></div>`; } }
  }
  // lo que pasa en otra caja o en el teléfono de un cliente aparece aquí en segundos
  App.vigilar(4000, async () => {
    if (!yo || !vistaActual || App.enUso()) return;
    const r = await App.api('personal/pulso');
    if (r.pulso === pulso || App.enUso()) return;
    pulso = r.pulso;
    await vistaActual();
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
      <aside class="acceso-foto" style="background-image:url('assets/fotos/pasado.jpg')">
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

  function validar() {
    pv().innerHTML = `${cabecera('Validar canje', 'Escanea el QR del cliente o escribe el código de 6 caracteres que aparece debajo.')}
      <div class="validador">
        <section class="caja lector">
          ${navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? '<button class="btn azul ancho" type="button" id="cam" style="margin-bottom:12px">Escanear con cámara</button>' : ''}
          <p class="nota" id="cam-nota" role="status" style="margin-bottom:12px"></p>
          <div class="camara oculto" id="camara"><video id="video" playsinline muted></video></div>
          <form id="f" novalidate>
            <div class="campo"><label for="lectura">O escribe su código</label><input id="lectura" name="lectura" autocomplete="off" placeholder="ABC 123" maxlength="120"></div>
            <div class="acciones"><button class="btn claro" type="submit">Verificar</button></div>
          </form>
          <p class="nota" style="margin-top:12px">Si el código no aparece en vivo (con la banda en movimiento y la hora corriendo), puede ser una captura de pantalla. El sistema la rechaza porque cada código vence en minuto y medio.</p>
        </section>
        <section id="resultado" aria-live="polite"><div class="caja"><p class="nota">Aquí verás los datos del cliente para confirmar o rechazar el canje.</p></div></section>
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
      const titulo = { listo: 'Canje válido', rechazado: 'Canje rechazado', confirmado: 'Canje confirmado' }[f.estado];
      const icono = f.estado === 'rechazado' ? '✕' : '✓';
      $('#resultado').innerHTML = `<div class="resultado ${f.estado}">
        <div class="veredicto"><span aria-hidden="true">${icono}</span> ${titulo}</div>
        ${f.motivo ? `<p>${esc(f.motivo)}</p>` : ''}
        ${f.cliente ? `<div class="persona"><div class="avatar">${f.cliente.foto ? `<img src="${f.cliente.foto}" alt="Foto del cliente">` : esc(f.cliente.nombre.split(' ').slice(0, 2).map(x => x[0]).join(''))}</div>
          <div><h2>${esc(f.cliente.nombre)}</h2><p class="nota">ID ${esc(f.cliente.identificacion)}${f.cliente.foto ? '' : ' · sin foto: pide su cédula'}</p></div></div>` : ''}
        ${f.membresia ? `<div class="ficha" style="padding:12px"><dl><dt>Membresía</dt><dd>${esc(f.membresia.plan)} ${f.membresia.anio}</dd><dt>Estado</dt><dd>${esc(f.membresia.estado)}</dd><dt>Beneficio</dt><dd>${esc(f.beneficio)}</dd></dl></div>` : ''}
        ${f.bebida ? `<div class="bebida-sel"><img src="${esc(f.bebida.foto)}" alt=""><div><span class="nota">Bebida elegida</span><h3>${esc(f.bebida.nombre)}</h3></div></div>` : ''}
        ${f.estado === 'listo' ? `<div class="acciones"><button class="btn" id="ok" style="background:var(--verde)">Confirmar canje</button>
          <select id="motivo" style="border:1.5px solid var(--arena);border-radius:8px;padding:.5rem;min-height:48px">
            <option>La persona no coincide con la cuenta</option><option>Bebida no disponible en este momento</option><option>El cliente desistió</option></select>
          <button class="btn linea" id="no">Rechazar</button></div>` : ''}
        ${f.estado === 'confirmado' ? `<p class="nota">Registrado a las ${hora(App.ahora())}. El cliente vuelve a tener su bebida desde las 00:00.</p>` : ''}
      </div>`;
      $('#resultado').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (f.estado !== 'listo' && $('#cam')) {
        const otro = document.createElement('button'); otro.className = 'btn azul'; otro.textContent = 'Escanear otro'; otro.onclick = escanear;
        $('.resultado').appendChild(otro);
      }
      if (f.estado === 'listo') {
        $('#ok').onclick = async ev => {
          ev.target.disabled = true;
          try { const r = await api('personal/confirmar', { verificacion }); verificacion = null; pintar(r.ficha); aviso('Canje confirmado.'); }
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
      const c = $('#camara'), b = $('#cam'); if (c) c.classList.add('oculto'); if (b) b.textContent = 'Escanear con cámara';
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

  async function hoy() {
    const { canjes } = await api('personal/hoy');
    pv().innerHTML = `${cabecera('Canjes de hoy', fecha(App.ahora()))}
      <div class="caja tabla-env"><table><thead><tr><th>Hora</th><th>Cliente</th><th>Bebida</th><th>Atendió</th></tr></thead>
      <tbody>${canjes.map(c => `<tr><td>${hora(c.fecha)}</td><td>${esc(c.cliente)}</td><td>${esc(c.bebida)}</td><td>${esc(c.personal)}</td></tr>`).join('') || '<tr><td colspan="4" class="nota">Aún no hay canjes hoy.</td></tr>'}</tbody></table></div>`;
  }

  // ======================= RESUMEN =======================
  async function resumen() {
    const r = await api('admin/resumen');
    const max = Math.max(1, ...r.dias.map(d => d.total));
    const W = 640, H = 220, pad = 28, bw = (W - pad) / r.dias.length;
    const paso = max <= 4 ? 1 : Math.ceil(max / 4);
    let guias = '';
    for (let v = 0; v <= max; v += paso) { const y = H - 24 - (v / max) * (H - 40); guias += `<line class="guia" x1="${pad}" x2="${W}" y1="${y}" y2="${y}"/><text class="eje" x="${pad - 8}" y="${y + 4}" text-anchor="end">${v}</text>`; }
    const barras = r.dias.map((d, i) => {
      const h = (d.total / max) * (H - 40), x = pad + i * bw + bw * .22, w = bw * .56, y = H - 24 - h;
      const dt = new Date(d.dia);
      const detalle = d.porBebida.filter(p => p.n).map(p => `${(r.bebidas.find(b => b.id === p.id) || {}).nombre}: ${p.n}`).join(' · ');
      return `<path class="barra" data-info="${esc(dt.toLocaleDateString('es-EC', { weekday: 'short', day: 'numeric', month: 'short' }))} — ${d.total} canjes${detalle ? ' (' + esc(detalle) + ')' : ''}" d="${h > 0 ? `M${x},${H - 24} V${y + 4} a4,4 0 0 1 4,-4 h${w - 8} a4,4 0 0 1 4,4 V${H - 24} Z` : ''}"/>
        <rect x="${pad + i * bw}" y="0" width="${bw}" height="${H - 24}" fill="transparent" data-i="${i}"/>
        ${i % 2 === 0 || i === r.dias.length - 1 ? `<text class="eje" x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${dt.getDate()}/${dt.getMonth() + 1}</text>` : ''}`;
    }).join('');
    const totPorBebida = r.bebidas.map(b => ({ nombre: b.nombre, n: r.dias.reduce((s, d) => s + (d.porBebida.find(p => p.id === b.id) || { n: 0 }).n, 0) }));
    const maxB = Math.max(1, ...totPorBebida.map(b => b.n));
    pv().innerHTML = `${cabecera('Resumen', fecha(App.ahora(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}
      <div class="kpis">
        <div class="caja kpi"><b>${r.activas}</b><span>membresías activas</span><small>${r.porPlan.map(p => `${esc(p.nombre)}: ${p.n}`).join(' · ')}</small></div>
        <div class="caja kpi"><b>${r.canjesHoy}</b><span>canjes hoy</span></div>
        <div class="caja kpi"><b>${r.rechazosHoy}</b><span>intentos rechazados hoy</span><small><a href="#/personal/canjes">Ver detalle</a></small></div>
        <div class="caja kpi"><b>${dinero(r.ingresos)}</b><span>ingresos por membresías ${new Date(App.ahora()).getFullYear()}</span></div>
        <div class="caja kpi"><b>${r.pendientes}</b><span>membresías por cobrar</span><small><a href="#/personal/membresias">Registrar pagos</a></small></div>
      </div>
      <div class="rejilla-admin">
        <section class="caja"><h3>Canjes por día · últimos 14 días</h3><p class="nota" style="margin-bottom:10px">Toca o pasa el cursor sobre una barra para ver el detalle por bebida.</p>
          <div class="grafico" id="graf"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Canjes por día en los últimos 14 días">${guias}${barras}</svg></div>
          <details style="margin-top:10px"><summary class="nota">Ver como tabla</summary><table><thead><tr><th>Día</th><th>Canjes</th></tr></thead><tbody>${r.dias.map(d => `<tr><td>${fecha(d.dia, { weekday: 'short', day: 'numeric', month: 'short' })}</td><td>${d.total}</td></tr>`).join('')}</tbody></table></details>
        </section>
        <section class="caja"><h3 style="margin-bottom:14px">Bebidas más pedidas · 14 días</h3>
          <div class="barras-h">${totPorBebida.sort((a, b) => b.n - a.n).map(b => `<div><span>${esc(b.nombre)}</span><i style="width:${(b.n / maxB) * 100}%"></i><b>${b.n}</b></div>`).join('')}</div>
          <p class="nota" style="margin-top:18px">${r.clientes} clientes registrados. Uso promedio en el año: <b>${r.usoPromedio.toFixed(1)}</b> canjes por socio activo.</p>
        </section>
      </div>`;
    const g = $('#graf'), burbuja = document.createElement('div'); burbuja.className = 'burbuja oculto'; g.appendChild(burbuja);
    const ps = $$('.barra', g);
    $$('rect[data-i]', g).forEach(rc => {
      rc.onmousemove = ev => {
        const i = +rc.dataset.i, p = ps[i], box = g.getBoundingClientRect();
        ps.forEach(x => x.classList.remove('activa')); p.classList.add('activa');
        burbuja.textContent = p.dataset.info; burbuja.classList.remove('oculto');
        burbuja.style.left = (ev.clientX - box.left) + 'px'; burbuja.style.top = (ev.clientY - box.top) + 'px';
      };
      rc.onmouseleave = () => { burbuja.classList.add('oculto'); ps.forEach(x => x.classList.remove('activa')); };
    });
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
      ${cat.bebidas.map(b => `<tr><td><img src="${esc(b.foto)}" alt="" style="width:48px;height:48px;border-radius:8px;object-fit:cover"></td><td><b>${esc(b.nombre)}</b><br><span class="nota">${esc(b.descripcion)}</span></td>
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
