/* Utilidades compartidas: API, rutas, temporizadores y componentes. */
const App = (() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LOGO = 'assets/logo.png';
  const DIA = 864e5;

  // ---- sesiones (una para clientes y otra para el personal, por si se prueban en pestañas distintas) ----
  const memoria = {};
  const leer = k => { try { return localStorage.getItem(k); } catch { return memoria[k] || null; } };
  const sesiones = {
    cliente: () => leer('aj_sesion_cliente'),
    personal: () => leer('aj_sesion_personal'),
    poner: (tipo, t) => {
      const k = 'aj_sesion_' + tipo; memoria[k] = t || null;
      try { t ? localStorage.setItem(k, t) : localStorage.removeItem(k); } catch {}
    }
  };

  // ---- reloj sincronizado con el servidor ----
  let desfase = 0;
  const sincronizar = t => { if (t) desfase = t - Date.now(); };
  const ahora = () => Date.now() + desfase;

  // sucio = algo cambió en el servidor y lo que hay en pantalla quedó viejo
  let sucio = true;
  async function api(ruta, datos) {
    const usado = sesiones[AJ_APP]();
    try {
      const r = await Servidor.llamar(ruta, datos || {}, usado);
      if (r && r.ahora) sincronizar(r.ahora);
      if (!Servidor.esLectura(ruta)) sucio = true;
      return r;
    } catch (e) {
      // solo se cierra la sesión si el servidor lo dice; un corte de internet nunca saca a nadie
      if (usado && usado === sesiones[AJ_APP]() && (e.codigo === 'sin_sesion' || e.codigo === 'suspendido')) {
        sesiones.poner(AJ_APP, null);
        aviso(e.message, true);
        ir(AJ_APP === 'cliente' ? '#/entrar' : '#/personal');
      }
      throw e;
    }
  }
  // cambia de pantalla; si ya está en ella, la vuelve a dibujar (una sola vez)
  function ir(destino) { if (location.hash === destino) setTimeout(navegar, 0); else location.hash = destino; }

  // pregunta cada cierto tiempo si hubo cambios desde otro aparato
  function vigilar(cadaMs, revisar) {
    let ocupado = false;
    const paso = async () => {
      if (ocupado || document.hidden || !sesiones[AJ_APP]()) return;
      ocupado = true;
      try { await revisar(); } catch {} finally { ocupado = false; }
    };
    setInterval(paso, cadaMs);
    document.addEventListener('visibilitychange', paso);
    window.addEventListener('online', paso);
  }
  // no redibujar mientras la persona escribe o tiene un cuadro abierto
  const enUso = () => !!$('dialog[open]') || /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '');

  function aviso(texto, error) {
    const d = document.createElement('div');
    d.className = 'aviso' + (error ? ' error' : '');
    d.textContent = texto;
    $('#avisos').appendChild(d);
    setTimeout(() => d.remove(), 4800);
  }

  // ---- formato ----
  const dos = n => String(n).padStart(2, '0');
  function cuenta(ms) {
    ms = Math.max(0, ms);
    const s = Math.floor(ms / 1000);
    return `${dos(Math.floor(s / 3600))}:${dos(Math.floor(s / 60) % 60)}:${dos(s % 60)}`;
  }
  const fecha = (t, o) => new Date(t).toLocaleDateString('es-EC', o || { day: 'numeric', month: 'long', year: 'numeric' });
  const hora = t => new Date(t).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
  const fechaHora = t => new Date(t).toLocaleString('es-EC', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const dinero = n => '$' + Number(n || 0).toFixed(2);
  const iniciales = (n, a) => ((n || '')[0] || '') + ((a || '')[0] || '');

  // ---- aro abierto del logo (temporizador de 24 h) ----
  // El aro del logotipo no es un círculo completo: deja un hueco abajo a la izquierda.
  const ARCO = 0.86;  // fracción visible del círculo
  function aro({ fin = null, total = DIA, clase = '', titulo = '', sub = '' } = {}) {
    const r = 54, C = 2 * Math.PI * r, visible = C * ARCO;
    const restante = fin ? Math.max(0, fin - ahora()) : 0;
    const frac = fin ? 1 - restante / total : 1;
    return `<div class="aro ${clase} ${fin ? '' : 'disponible'}" ${fin ? `data-aro="${fin}" data-total="${total}"` : ''} role="img" aria-label="${esc(titulo + ' ' + sub)}">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle class="pista" cx="60" cy="60" r="${r}" stroke-dasharray="${visible} ${C}"/>
        <circle class="avance" cx="60" cy="60" r="${r}" stroke-dasharray="${visible} ${C}" stroke-dashoffset="${visible * (1 - frac)}"/>
      </svg>
      <div class="centro">${fin ? `<b data-cuenta="${fin}">${cuenta(restante)}</b><small>${esc(sub || 'para tu próximo café')}</small>` : `<b>${esc(titulo)}</b><small>${esc(sub)}</small>`}</div>
    </div>`;
  }

  // taza dibujada de cada bebida; si el local puso su propia foto, se usa esa en un círculo
  const TAZAS = ['pasado', 'americano', 'espresso', 'te'];
  function taza(b) {
    const dibujada = TAZAS.includes(b.id) && (!b.foto || b.foto.startsWith('assets/fotos/'));
    return `<img class="taza ${dibujada ? '' : 'foto'}" src="${esc(dibujada ? `assets/tazas/${b.id}.webp` : b.foto || LOGO)}" alt="" draggable="false">`;
  }

  // ---- un solo reloj para todas las cuentas regresivas ----
  let alVencer = null;
  setInterval(() => {
    const t = ahora();
    let vencio = false;
    $$('[data-cuenta]').forEach(el => {
      const fin = +el.dataset.cuenta;
      el.textContent = cuenta(fin - t);
      if (fin - t <= 0 && !el.dataset.vencido) { el.dataset.vencido = '1'; vencio = true; }
    });
    $$('[data-aro]').forEach(el => {
      const fin = +el.dataset.aro, total = +el.dataset.total, av = $('.avance', el);
      const r = 54, visible = 2 * Math.PI * r * ARCO;
      av.style.strokeDashoffset = visible * (Math.max(0, fin - t) / total);
    });
    $$('[data-reloj]').forEach(el => el.textContent = new Date(t).toLocaleTimeString('es-EC'));
    if (vencio) { sucio = true; if (alVencer) alVencer(); }
  }, 1000);

  // ---- rutas ----
  function rutaActual() { return (location.hash || '#/inicio').slice(2).split('/'); }
  let limpiar = [];
  const alSalir = fn => limpiar.push(fn);
  async function navegar() {
    limpiar.forEach(f => { try { f(); } catch {} });
    limpiar = []; alVencer = null;
    const [seccion, sub] = rutaActual();
    window.scrollTo(0, 0);
    if (AJ_APP === 'personal') return Personal.mostrar(sub);
    return Cliente.mostrar(seccion, sub);
  }
  function sinConexion(mensaje) {
    $('#app').innerHTML = `<div class="sin-red"><img src="${LOGO}" alt="Abuelo Juan" width="150"><h1>No pudimos cargar tus datos</h1><p class="nota">${esc(mensaje)}</p><button class="btn azul">Reintentar</button></div>`;
    $('.sin-red button').onclick = navegar;
  }

  // ---- diálogos para formularios del panel ----
  function dialogo(html, alEnviar, boton = 'Guardar') {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog" novalidate>${html}<div class="error-form oculto"></div>
      <div class="acciones"><button type="button" class="btn claro" data-cerrar>Cancelar</button><button class="btn azul" value="ok">${boton}</button></div></form>`;
    document.body.appendChild(d);
    d.showModal();
    const f = $('form', d);
    $('[data-cerrar]', d).onclick = () => d.close();
    d.addEventListener('close', () => d.remove());
    f.onsubmit = async ev => {
      ev.preventDefault();
      const datos = Object.fromEntries(new FormData(f));
      $$('input[type=checkbox]', f).forEach(c => { if (!c.name.includes('[]')) datos[c.name] = c.checked; });
      const btn = $('.acciones .azul', d); if (btn.disabled) return;   // un doble toque no guarda dos veces
      btn.disabled = true;
      try { if (await alEnviar(datos, f) !== false) d.close(); }
      catch (e) { const er = $('.error-form', d); er.textContent = e.message; er.classList.remove('oculto'); }
      finally { btn.disabled = false; }
    };
    return d;
  }

  function enviarFormulario(form, fn) {
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const btn = $('button[type=submit], button:not([type])', form), er = $('.error-form', form);
      if (er) er.classList.add('oculto');
      if (btn) btn.disabled = true;
      try { await fn(Object.fromEntries(new FormData(form))); }
      catch (e) { if (er) { er.textContent = e.message; er.classList.remove('oculto'); } else aviso(e.message, true); }
      finally { if (btn) btn.disabled = false; }
    });
  }

  // reducir y recortar una foto de perfil antes de enviarla
  function fotoCuadrada(archivo, lado = 240) {
    return new Promise((ok, mal) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = lado;
        const s = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, lado, lado);
        ok(c.toDataURL('image/jpeg', .82)); URL.revokeObjectURL(img.src);
      };
      img.onerror = () => mal(new Error('No se pudo leer la imagen.'));
      img.src = URL.createObjectURL(archivo);
    });
  }

  // ofrecer la instalación como app en la pantalla de inicio
  let invitacion = null;
  window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); invitacion = ev; });
  function instalacion(el) {
    if (!el || matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    if (!ios && !invitacion) return;
    el.innerHTML = `<section class="ficha seccion"><h3>Ten la app en tu pantalla de inicio</h3>${ios
      ? '<p class="nota" style="margin-top:6px">En Safari toca el botón Compartir y elige “Agregar a pantalla de inicio”.</p>'
      : '<button class="btn azul chico" style="margin-top:12px">Instalar la app</button>'}</section>`;
    if (!ios) $('button', el).onclick = async () => { invitacion.prompt(); await invitacion.userChoice; invitacion = null; el.innerHTML = ''; };
  }

  function iniciar() {
    window.addEventListener('hashchange', navegar);
    navegar();
  }

  return { $, $$, esc, api, aviso, cuenta, fecha, hora, fechaHora, dinero, iniciales, aro, ahora, sincronizar, sesiones,
    taza, navegar, ir, vigilar, enUso, sinConexion, alSalir, dialogo, enviarFormulario, fotoCuadrada, iniciar, LOGO, DIA,
    get sucio() { return sucio; }, set sucio(v) { sucio = v; },
    instalacion, set alVencer(fn) { alVencer = fn; } };
})();
