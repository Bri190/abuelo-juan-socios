/* =====================================================================
   SERVIDOR SIMULADO — Abuelo Juan
   Toda la lógica de negocio vive aquí, separada de la interfaz, con el
   mismo contrato que tendrá la API real (ruta + datos + token de sesión).
   - Persistencia: localStorage del navegador (en producción: PostgreSQL,
     ver database/schema.sql).
   - Transacciones: cada operación que escribe se ejecuta con un bloqueo
     exclusivo (Web Locks API), así dos pestañas que escanean el mismo QR
     a la vez no pueden crear dos canjes.
   - Contraseñas: PBKDF2-SHA256 (Web Crypto). QR firmados con HMAC-SHA256.
   ===================================================================== */
const Servidor = (() => {
  const CLAVE = 'abuelojuan_db_v1';
  const DIA = 24 * 3600 * 1000;
  const VIDA_QR = 45 * 1000;          // un QR vale 45 s; la app lo renueva cada 30 s
  const VIDA_VERIFICACION = 3 * 60 * 1000;
  const VIDA_SESION = 30 * DIA;
  const enc = new TextEncoder();

  class ErrorApi extends Error { constructor(codigo, mensaje, extra) { super(mensaje); this.codigo = codigo; this.extra = extra; } }
  const falla = (codigo, mensaje, extra) => { throw new ErrorApi(codigo, mensaje, extra); };

  // ---------- utilidades ----------
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const azar = (n = 16) => b64(crypto.getRandomValues(new Uint8Array(n)));
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : azar(16));
  const ahora = db => Date.now() + (db.desfase || 0);
  const anioDe = t => new Date(t).getFullYear();
  const limpio = s => String(s ?? '').trim();

  async function hashPassword(password, sal) {
    sal = sal || azar(16);
    const clave = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(sal), iterations: 120000 }, clave, 256);
    return { sal, hash: b64(bits) };
  }
  async function verificarPassword(password, sal, hash) {
    const r = await hashPassword(password, sal);
    return iguales(r.hash, hash);
  }
  function iguales(a, b) {
    if (a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }
  async function sha(texto) { return b64(await crypto.subtle.digest('SHA-256', enc.encode(texto))); }
  async function hmac(db, texto) {
    const clave = await crypto.subtle.importKey('raw', enc.encode(db.secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return b64(await crypto.subtle.sign('HMAC', clave, enc.encode(texto)));
  }

  // ---------- persistencia y transacciones ----------
  // si el navegador bloquea el almacenamiento, los datos viven en memoria mientras la página esté abierta
  let enMemoria = null;
  const cargar = () => { try { const v = localStorage.getItem(CLAVE); return v ? JSON.parse(v) : enMemoria; } catch { return enMemoria; } };
  const guardar = db => { enMemoria = db; try { localStorage.setItem(CLAVE, JSON.stringify(db)); } catch {} };
  async function transaccion(fn) {
    const trabajo = async () => {
      let db = cargar();
      if (!db) { db = await sembrar(); guardar(db); }
      const copia = JSON.parse(JSON.stringify(db));
      try {
        const r = await fn(copia);
        guardar(copia);            // commit
        return r;
      } catch (e) {
        if (e instanceof ErrorApi && e.extra && e.extra.persistir) guardar(e.extra.persistir(db) || db);
        throw e;                   // rollback: no se guarda la copia
      }
    };
    if (navigator.locks) return navigator.locks.request('abuelojuan-db', { mode: 'exclusive' }, trabajo);
    return trabajo();
  }

  function auditar(db, actor, accion, detalle) {
    db.auditoria.unshift({ id: id(), fecha: ahora(db), actor, accion, detalle: detalle || '' });
    if (db.auditoria.length > 1500) db.auditoria.length = 1500;
  }

  // ---------- reglas de negocio ----------
  function membresiaVigente(db, clienteId) {
    const t = ahora(db), anio = anioDe(t);
    return db.membresias.find(m => m.clienteId === clienteId && m.anio === anio && m.estado === 'activa') || null;
  }
  function membresiaDelAnio(db, clienteId, anio) {
    return db.membresias.find(m => m.clienteId === clienteId && m.anio === anio && m.estado !== 'anulada') || null;
  }
  const bebidasDelPlan = (db, planId) =>
    db.planBebidas.filter(pb => pb.plan === planId).map(pb => db.bebidas.find(b => b.id === pb.bebida)).filter(b => b && b.activa);
  function beneficio(db, clienteId) {
    const ultimo = db.canjes.filter(c => c.clienteId === clienteId).sort((a, b) => b.fecha - a.fecha)[0];
    const t = ahora(db);
    if (ultimo && t < ultimo.fecha + DIA) return { disponible: false, proximo: ultimo.fecha + DIA, ultimo };
    return { disponible: true, proximo: null, ultimo: ultimo || null };
  }
  function fraseActual(db, clienteId) {
    const ult = db.frasesReveladas.filter(f => f.clienteId === clienteId).sort((a, b) => b.fecha - a.fecha)[0];
    if (!ult) return null;
    return { texto: ult.texto, fecha: ult.fecha, proxima: ult.fecha + DIA, bloqueada: ahora(db) < ult.fecha + DIA };
  }
  const publicoCliente = c => ({ id: c.id, nombres: c.nombres, apellidos: c.apellidos, identificacion: c.identificacion,
    email: c.email, telefono: c.telefono, nacimiento: c.nacimiento, foto: c.foto || null, estado: c.estado, creado: c.creado });
  const enmascarar = idn => idn.length > 4 ? '•'.repeat(idn.length - 4) + idn.slice(-4) : idn;

  function validarIdentificacion(v) {
    v = limpio(v).toUpperCase();
    if (/^\d{10}$/.test(v)) {                     // cédula ecuatoriana: verificar dígito
      const prov = +v.slice(0, 2);
      if (prov < 1 || (prov > 24 && prov !== 30) || +v[2] > 5) return null;
      let s = 0;
      for (let i = 0; i < 9; i++) { let d = +v[i] * (i % 2 ? 1 : 2); if (d > 9) d -= 9; s += d; }
      return ((10 - (s % 10)) % 10) === +v[9] ? v : null;
    }
    return /^[A-Z0-9]{6,15}$/.test(v) && /[A-Z]/.test(v) ? v : null;   // pasaporte
  }
  function validarPassword(p) {
    if (!p || p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p)) falla('password_debil', 'La contraseña debe tener al menos 8 caracteres, con letras y números.');
  }

  // ---------- sesiones ----------
  async function crearSesion(db, tipo, sujetoId) {
    if (tipo === 'cliente') db.sesiones = db.sesiones.filter(s => !(s.tipo === 'cliente' && s.sujetoId === sujetoId)); // una sola sesión activa
    const token = azar(24);
    db.sesiones.push({ hash: await sha(token), tipo, sujetoId, creada: ahora(db), expira: ahora(db) + VIDA_SESION });
    return token;
  }
  async function sesion(db, token, tipos) {
    if (!token) falla('sin_sesion', 'Inicia sesión para continuar.');
    const h = await sha(token);
    const s = db.sesiones.find(x => x.hash === h);
    if (!s || s.expira < ahora(db)) falla('sin_sesion', 'Tu sesión terminó. Si abriste la app en otro teléfono, aquí se cerró por seguridad.');
    if (s.tipo === 'cliente') {
      const c = db.clientes.find(x => x.id === s.sujetoId);
      if (!c) falla('sin_sesion', 'La cuenta ya no existe.');
      if (c.estado !== 'activo') falla('suspendido', 'Tu cuenta está suspendida. Acércate a caja para más información.');
      if (!tipos.includes('cliente')) falla('prohibido', 'No tienes permiso para esta acción.');
      return { tipo: 'cliente', cliente: c, actor: 'cliente:' + c.id };
    }
    const p = db.personal.find(x => x.id === s.sujetoId);
    if (!p || !p.activo) falla('sin_sesion', 'Usuario de personal inactivo.');
    if (!tipos.includes(p.rol)) falla('prohibido', 'Tu rol no tiene permiso para esta acción.');
    return { tipo: 'personal', personal: p, actor: 'personal:' + p.usuario };
  }

  // ---------- QR dinámico ----------
  const ALFA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function codigoCorto(db) {
    const t = ahora(db);
    for (;;) {
      const r = crypto.getRandomValues(new Uint8Array(6));
      const c = Array.from(r, v => ALFA[v % ALFA.length]).join('');
      if (!db.codigosQr.some(q => q.codigo === c && q.expira > t)) return c;
    }
  }
  async function leerLectura(db, lectura) {
    lectura = limpio(lectura);
    if (lectura.startsWith('AJ1.')) {
      const partes = lectura.split('.');
      if (partes.length !== 4) return { error: 'QR con formato no válido.' };
      const firma = (await hmac(db, partes.slice(0, 3).join('.'))).slice(0, 22);
      if (!iguales(firma, partes[3])) return { error: 'La firma del QR no es válida. No es un código emitido por Abuelo Juan.' };
      const q = db.codigosQr.find(x => x.jti === partes[1]);
      return q ? { qr: q } : { error: 'Código no reconocido.' };
    }
    const codigo = lectura.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (codigo.length !== 6) return { error: 'El código manual tiene 6 caracteres.' };
    const q = db.codigosQr.filter(x => x.codigo === codigo).sort((a, b) => b.emitido - a.emitido)[0];
    return q ? { qr: q } : { error: 'Código no reconocido.' };
  }
  function revisarCanje(db, solicitud) {
    const c = db.clientes.find(x => x.id === solicitud.clienteId);
    if (!c || c.estado !== 'activo') return 'La cuenta del cliente está suspendida.';
    const m = membresiaVigente(db, c.id);
    if (!m || m.id !== solicitud.membresiaId) return 'La membresía no está activa o ya caducó.';
    if (!bebidasDelPlan(db, m.plan).some(b => b.id === solicitud.bebidaId)) return 'Esa bebida ya no está incluida en el plan del cliente.';
    const ben = beneficio(db, c.id);
    if (!ben.disponible) return 'El cliente ya usó su bebida. Próximo canje: ' + new Date(ben.proximo).toLocaleString('es-EC');
    return null;
  }
  function fichaVerificacion(db, solicitud, estado, motivo) {
    const c = db.clientes.find(x => x.id === solicitud.clienteId);
    const m = db.membresias.find(x => x.id === solicitud.membresiaId);
    const plan = m && db.planes.find(p => p.id === m.plan);
    const b = db.bebidas.find(x => x.id === solicitud.bebidaId);
    const ben = c ? beneficio(db, c.id) : null;
    return {
      estado, motivo: motivo || null,
      cliente: c ? { nombre: c.nombres + ' ' + c.apellidos, foto: c.foto || null, identificacion: enmascarar(c.identificacion) } : null,
      membresia: m ? { plan: plan ? plan.nombre : m.plan, anio: m.anio, estado: m.estado } : null,
      bebida: b ? { nombre: b.nombre, foto: b.foto } : null,
      beneficio: ben ? (ben.disponible ? 'Disponible' : 'Usado · vuelve ' + new Date(ben.proximo).toLocaleString('es-EC', { weekday: 'short', hour: '2-digit', minute: '2-digit' })) : '—'
    };
  }
  function registrarRechazo(db, personal, clienteId, motivo, detalle) {
    db.rechazos.unshift({ id: id(), fecha: ahora(db), personalId: personal ? personal.id : null, personal: personal ? personal.nombre : '—', clienteId: clienteId || null, motivo, detalle: detalle || '' });
    auditar(db, personal ? 'personal:' + personal.usuario : 'sistema', 'canje_rechazado', motivo);
  }

  // ---------- rutas ----------
  const rutas = {
    // ===== Públicas =====
    async 'auth/registro'(db, d) {
      const nombres = limpio(d.nombres), apellidos = limpio(d.apellidos), email = limpio(d.email).toLowerCase(),
        telefono = limpio(d.telefono).replace(/\s/g, ''), nacimiento = limpio(d.nacimiento);
      if (nombres.length < 2 || apellidos.length < 2) falla('datos', 'Escribe tus nombres y apellidos completos.');
      const idn = validarIdentificacion(d.identificacion);
      if (!idn) falla('datos', 'El número de identificación no es válido. Revisa tu cédula (10 dígitos) o pasaporte.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) falla('datos', 'El correo electrónico no es válido.');
      if (!/^\+?\d{9,13}$/.test(telefono)) falla('datos', 'El teléfono debe tener entre 9 y 13 dígitos.');
      const fn = new Date(nacimiento + 'T12:00:00');
      if (isNaN(fn) || anioDe(ahora(db)) - fn.getFullYear() < 12 || fn.getFullYear() < 1900) falla('datos', 'Revisa tu fecha de nacimiento.');
      validarPassword(d.password);
      if (db.clientes.some(c => c.identificacion === idn)) falla('duplicado', 'Ya existe una cuenta con esa identificación. Cada persona puede tener una sola cuenta.');
      if (db.clientes.some(c => c.email === email)) falla('duplicado', 'Ese correo ya está registrado. ¿Olvidaste tu contraseña?');
      const { sal, hash } = await hashPassword(d.password);
      const c = { id: id(), nombres, apellidos, identificacion: idn, email, telefono, nacimiento, sal, hash, foto: null, estado: 'activo', creado: ahora(db), fallidos: 0, bloqueadoHasta: 0 };
      db.clientes.push(c);
      auditar(db, 'cliente:' + c.id, 'registro', email);
      return { token: await crearSesion(db, 'cliente', c.id) };
    },
    async 'auth/login'(db, d) {
      const u = limpio(d.usuario).toLowerCase();
      const c = db.clientes.find(x => x.email === u || x.identificacion.toLowerCase() === u);
      const t = ahora(db);
      if (c && c.bloqueadoHasta > t) falla('bloqueado', 'Demasiados intentos. Vuelve a intentarlo en unos minutos.');
      if (!c || !(await verificarPassword(d.password || '', c.sal, c.hash))) {
        if (c) {
          return falla('credenciales', 'Correo o contraseña incorrectos.', { persistir: base => {
            const cc = base.clientes.find(x => x.id === c.id);
            cc.fallidos = (cc.fallidos || 0) + 1;
            if (cc.fallidos >= 5) { cc.bloqueadoHasta = t + 5 * 60000; cc.fallidos = 0; }
            return base;
          } });
        }
        falla('credenciales', 'Correo o contraseña incorrectos.');
      }
      if (c.estado !== 'activo') falla('suspendido', 'Tu cuenta está suspendida. Acércate a caja.');
      c.fallidos = 0;
      auditar(db, 'cliente:' + c.id, 'inicio_sesion', '');
      return { token: await crearSesion(db, 'cliente', c.id) };
    },
    async 'auth/recuperar'(db, d) {
      const email = limpio(d.email).toLowerCase();
      const c = db.clientes.find(x => x.email === email);
      if (c) {
        const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
        db.recuperaciones = db.recuperaciones.filter(r => r.clienteId !== c.id);
        db.recuperaciones.push({ clienteId: c.id, hash: await sha(codigo), expira: ahora(db) + 15 * 60000, intentos: 0 });
        db.correos.unshift({ fecha: ahora(db), para: email, asunto: 'Tu código para restablecer la contraseña',
          cuerpo: `Hola ${c.nombres}, tu código es ${codigo}. Vence en 15 minutos. Si no lo pediste, ignora este correo.` });
        auditar(db, 'cliente:' + c.id, 'recuperacion_solicitada', '');
      }
      return { mensaje: 'Si el correo está registrado, te enviamos un código de 6 dígitos.' };
    },
    async 'auth/restablecer'(db, d) {
      const c = db.clientes.find(x => x.email === limpio(d.email).toLowerCase());
      const r = c && db.recuperaciones.find(x => x.clienteId === c.id);
      if (!r || r.expira < ahora(db) || r.intentos >= 5) falla('codigo', 'El código venció o no es válido. Pide uno nuevo.');
      if (!iguales(await sha(limpio(d.codigo)), r.hash)) {
        return falla('codigo', 'Código incorrecto.', { persistir: base => { const rr = base.recuperaciones.find(x => x.clienteId === c.id); if (rr) rr.intentos++; return base; } });
      }
      validarPassword(d.password);
      Object.assign(c, await hashPassword(d.password).then(x => ({ sal: x.sal, hash: x.hash })));
      db.recuperaciones = db.recuperaciones.filter(x => x.clienteId !== c.id);
      db.sesiones = db.sesiones.filter(s => s.sujetoId !== c.id);
      auditar(db, 'cliente:' + c.id, 'password_restablecida', '');
      return { token: await crearSesion(db, 'cliente', c.id) };
    },
    async 'auth/salir'(db, d, token) {
      if (token) { const h = await sha(token); db.sesiones = db.sesiones.filter(s => s.hash !== h); }
      return {};
    },
    async 'personal/login'(db, d) {
      const p = db.personal.find(x => x.usuario === limpio(d.usuario).toLowerCase() && x.activo);
      if (!p || !(await verificarPassword(d.password || '', p.sal, p.hash))) falla('credenciales', 'Usuario o contraseña incorrectos.');
      auditar(db, 'personal:' + p.usuario, 'inicio_sesion', '');
      return { token: await crearSesion(db, 'personal', p.id), rol: p.rol };
    },
    async 'sim/correos'(db) { return { correos: db.correos.slice(0, 10) }; },

    // ===== Cliente =====
    async 'cliente/estado'(db, d, token) {
      const { cliente: c } = await sesion(db, token, ['cliente']);
      const t = ahora(db), anio = anioDe(t);
      const vigente = membresiaVigente(db, c.id);
      const pendiente = db.membresias.find(m => m.clienteId === c.id && m.estado === 'pendiente' && m.anio >= anio);
      const siguiente = db.membresias.find(m => m.clienteId === c.id && m.anio === anio + 1 && m.estado !== 'anulada');
      const plan = vigente && db.planes.find(p => p.id === vigente.plan);
      let solicitud = db.solicitudes.find(s => s.clienteId === c.id && ['pendiente', 'escaneada'].includes(s.estado)) || null;
      const ultimaCerrada = db.solicitudes.filter(s => s.clienteId === c.id && ['canjeada', 'rechazada'].includes(s.estado)).sort((a, b) => b.cerrada - a.cerrada)[0];
      return {
        ahora: t,
        cliente: publicoCliente(c),
        membresia: vigente ? { ...vigente, planNombre: plan.nombre, precio: plan.precio, vence: new Date(anio, 11, 31, 23, 59, 59).getTime() } : null,
        pendiente: pendiente || null,
        siguiente: siguiente || null,
        bebidas: vigente ? bebidasDelPlan(db, vigente.plan) : [],
        catalogo: db.bebidas.filter(b => b.activa).map(b => ({ ...b, planes: db.planBebidas.filter(pb => pb.bebida === b.id).map(pb => pb.plan) })),
        beneficio: beneficio(db, c.id),
        solicitud: solicitud ? { ...solicitud, bebida: db.bebidas.find(b => b.id === solicitud.bebidaId) } : null,
        ultimaCerrada: ultimaCerrada ? { ...ultimaCerrada, bebida: db.bebidas.find(b => b.id === ultimaCerrada.bebidaId) } : null,
        frase: fraseActual(db, c.id),
        planes: db.planes.filter(p => p.activo)
      };
    },
    async 'cliente/membresia/solicitar'(db, d, token) {
      const { cliente: c, actor } = await sesion(db, token, ['cliente']);
      const plan = db.planes.find(p => p.id === d.plan && p.activo);
      if (!plan) falla('datos', 'Ese plan no está disponible.');
      const anioActual = anioDe(ahora(db)), anio = +d.anio || anioActual;
      if (anio !== anioActual && !(anio === anioActual + 1 && new Date(ahora(db)).getMonth() >= 10)) falla('datos', 'Solo puedes adquirir la membresía del año en curso (o la del próximo año desde noviembre).');
      const existente = membresiaDelAnio(db, c.id, anio);
      if (existente && existente.estado === 'activa') falla('duplicado', `Ya tienes una membresía activa para ${anio}.`);
      if (existente) { existente.plan = plan.id; }
      const m = existente || { id: id(), clienteId: c.id, plan: plan.id, anio, estado: 'pendiente', creada: ahora(db), activada: null };
      if (!existente) db.membresias.push(m);
      // La membresía solo se activa cuando el personal registra el pago en caja, en persona.
      auditar(db, actor, 'membresia_reservada', `${plan.nombre} ${anio} · pago en caja`);
      return { membresia: m };
    },
    async 'cliente/canje/solicitar'(db, d, token) {
      const { cliente: c, actor } = await sesion(db, token, ['cliente']);
      const m = membresiaVigente(db, c.id);
      if (!m) falla('sin_membresia', 'Necesitas una membresía activa para canjear tu bebida.');
      if (!bebidasDelPlan(db, m.plan).some(b => b.id === d.bebidaId)) falla('no_incluida', 'Esa bebida no está incluida en tu plan.');
      const ben = beneficio(db, c.id);
      if (!ben.disponible) falla('bloqueado', 'Ya disfrutaste tu bebida. Tu próximo café se habilita el ' + new Date(ben.proximo).toLocaleString('es-EC'));
      db.solicitudes.filter(s => s.clienteId === c.id && ['pendiente', 'escaneada'].includes(s.estado)).forEach(s => { s.estado = 'cancelada'; s.cerrada = ahora(db); });
      const s = { id: id(), clienteId: c.id, membresiaId: m.id, bebidaId: d.bebidaId, estado: 'pendiente', creada: ahora(db), cerrada: null, motivo: null };
      db.solicitudes.push(s);
      auditar(db, actor, 'solicitud_canje', d.bebidaId);
      return { solicitud: s };
    },
    async 'cliente/canje/cancelar'(db, d, token) {
      const { cliente: c } = await sesion(db, token, ['cliente']);
      db.solicitudes.filter(s => s.clienteId === c.id && s.estado === 'pendiente').forEach(s => { s.estado = 'cancelada'; s.cerrada = ahora(db); });
      return {};
    },
    async 'cliente/canje/token'(db, d, token) {
      const { cliente: c } = await sesion(db, token, ['cliente']);
      const s = db.solicitudes.find(x => x.clienteId === c.id && ['pendiente', 'escaneada'].includes(x.estado));
      if (!s) falla('sin_solicitud', 'No tienes una solicitud de canje abierta.');
      if (s.estado === 'escaneada') return { escaneada: true };
      const t = ahora(db);
      db.codigosQr.forEach(q => { if (q.solicitudId === s.id) q.reemplazado = true; });  // el QR anterior deja de servir
      db.codigosQr = db.codigosQr.filter(q => q.expira > t - DIA);                        // limpieza
      const jti = azar(9), exp = Math.floor((t + VIDA_QR) / 1000).toString(36);
      const cuerpo = `AJ1.${jti}.${exp}`;
      const firma = (await hmac(db, cuerpo)).slice(0, 22);
      const q = { jti, solicitudId: s.id, codigo: codigoCorto(db), emitido: t, expira: t + VIDA_QR, reemplazado: false, escaneado: false };
      db.codigosQr.push(q);
      return { token: `${cuerpo}.${firma}`, codigo: q.codigo, emitido: t, expira: q.expira };
    },
    async 'cliente/frase/revelar'(db, d, token) {
      const { cliente: c, actor } = await sesion(db, token, ['cliente']);
      const actual = fraseActual(db, c.id);
      if (actual && actual.bloqueada) falla('bloqueado', 'Ya revelaste tu frase de hoy.', { frase: actual });
      const activas = db.frases.filter(f => f.activa);
      if (!activas.length) falla('sin_frases', 'Aún no hay frases cargadas.');
      const recientes = db.frasesReveladas.filter(f => f.clienteId === c.id).sort((a, b) => b.fecha - a.fecha).slice(0, Math.min(10, activas.length - 1)).map(f => f.fraseId);
      const opciones = activas.filter(f => !recientes.includes(f.id));
      const pool = opciones.length ? opciones : activas.filter(f => f.id !== recientes[0]);
      const f = pool[crypto.getRandomValues(new Uint32Array(1))[0] % pool.length];
      db.frasesReveladas.push({ id: id(), clienteId: c.id, fraseId: f.id, texto: f.texto, fecha: ahora(db) });
      auditar(db, actor, 'frase_revelada', String(f.id));
      return { frase: fraseActual(db, c.id) };
    },
    async 'cliente/historial'(db, d, token) {
      const { cliente: c } = await sesion(db, token, ['cliente']);
      const canjes = db.canjes.filter(x => x.clienteId === c.id).sort((a, b) => b.fecha - a.fecha)
        .map(x => ({ fecha: x.fecha, bebida: (db.bebidas.find(b => b.id === x.bebidaId) || {}).nombre || x.bebidaId, estado: 'Confirmado' }));
      const rechazos = db.solicitudes.filter(x => x.clienteId === c.id && x.estado === 'rechazada')
        .map(x => ({ fecha: x.cerrada, bebida: (db.bebidas.find(b => b.id === x.bebidaId) || {}).nombre, estado: 'Rechazado', motivo: x.motivo }));
      const anio = anioDe(ahora(db));
      const delAnio = canjes.filter(x => anioDe(x.fecha) === anio);
      const conteo = {};
      delAnio.forEach(x => conteo[x.bebida] = (conteo[x.bebida] || 0) + 1);
      const favorita = Object.entries(conteo).sort((a, b) => b[1] - a[1])[0];
      return {
        canjes: canjes.concat(rechazos).sort((a, b) => b.fecha - a.fecha),
        frases: db.frasesReveladas.filter(f => f.clienteId === c.id).sort((a, b) => b.fecha - a.fecha),
        resumen: { diasUsados: new Set(delAnio.map(x => new Date(x.fecha).toDateString())).size, favorita: favorita ? favorita[0] : null, anio },
        pagos: db.pagos.filter(p => p.clienteId === c.id).sort((a, b) => b.fecha - a.fecha)
      };
    },
    async 'cliente/perfil'(db, d, token) {
      const { cliente: c, actor } = await sesion(db, token, ['cliente']);
      if (d.telefono !== undefined) {
        const tel = limpio(d.telefono).replace(/\s/g, '');
        if (!/^\+?\d{9,13}$/.test(tel)) falla('datos', 'El teléfono debe tener entre 9 y 13 dígitos.');
        c.telefono = tel;
      }
      if (d.foto !== undefined) {
        if (d.foto && (!/^data:image\/(jpeg|png|webp);base64,/.test(d.foto) || d.foto.length > 200000)) falla('datos', 'La foto no es válida.');
        c.foto = d.foto || null;
      }
      if (d.nueva) {
        if (!(await verificarPassword(d.actual || '', c.sal, c.hash))) falla('credenciales', 'Tu contraseña actual no coincide.');
        validarPassword(d.nueva);
        const x = await hashPassword(d.nueva); c.sal = x.sal; c.hash = x.hash;
      }
      auditar(db, actor, 'perfil_actualizado', '');
      return { cliente: publicoCliente(c) };
    },

    // ===== Personal (trabajador y administrador) =====
    async 'personal/yo'(db, d, token) {
      const { personal: p } = await sesion(db, token, ['admin', 'trabajador']);
      return { personal: { id: p.id, nombre: p.nombre, usuario: p.usuario, rol: p.rol }, ahora: ahora(db) };
    },
    async 'personal/verificar'(db, d, token) {
      const { personal: p } = await sesion(db, token, ['admin', 'trabajador']);
      const r = await leerLectura(db, d.lectura);
      const rechazar = (motivo, s) => falla('rechazado', motivo, { persistir: base => { registrarRechazo(base, p, s && s.clienteId, motivo, limpio(d.lectura).slice(0, 12)); return base; }, ficha: s ? fichaVerificacion(db, s, 'rechazado', motivo) : null });
      if (r.error) rechazar(r.error);
      const q = r.qr, s = db.solicitudes.find(x => x.id === q.solicitudId);
      const t = ahora(db);
      if (!s) rechazar('Solicitud inexistente.');
      if (s.estado === 'canjeada') rechazar('Este código ya fue canjeado. No se puede usar dos veces.', s);
      if (q.escaneado && s.estado === 'escaneada') {
        if (s.verificadoPor !== p.id) rechazar('Este código ya está siendo atendido en otra caja.', s);
        return { verificacion: s.verificacion, ficha: fichaVerificacion(db, s, 'listo') };
      }
      if (q.reemplazado || q.expira < t) rechazar('Código vencido. Puede ser una captura de pantalla: pide al cliente abrir el QR en vivo desde la app.', s);
      if (s.estado !== 'pendiente') rechazar('La solicitud ya no está activa (' + s.estado + ').', s);
      const motivo = revisarCanje(db, s);
      if (motivo) rechazar(motivo, s);
      q.escaneado = true;
      s.estado = 'escaneada'; s.verificadoPor = p.id; s.verificacion = azar(12); s.verificacionExpira = t + VIDA_VERIFICACION;
      auditar(db, 'personal:' + p.usuario, 'qr_verificado', s.id);
      return { verificacion: s.verificacion, ficha: fichaVerificacion(db, s, 'listo') };
    },
    async 'personal/confirmar'(db, d, token) {
      const { personal: p } = await sesion(db, token, ['admin', 'trabajador']);
      const s = db.solicitudes.find(x => x.verificacion && x.verificacion === d.verificacion);
      const t = ahora(db);
      if (!s) falla('rechazado', 'Verificación no encontrada. Escanea de nuevo.');
      if (s.estado === 'canjeada' || db.canjes.some(c => c.solicitudId === s.id)) {
        return falla('rechazado', 'Este canje ya fue confirmado. Se evitó un canje duplicado.', { persistir: base => { registrarRechazo(base, p, s.clienteId, 'Intento de canje duplicado'); return base; } });
      }
      if (s.estado !== 'escaneada' || s.verificadoPor !== p.id) falla('rechazado', 'La solicitud cambió de estado. Escanea de nuevo.');
      if (s.verificacionExpira < t) {
        return falla('rechazado', 'Pasaron más de 3 minutos desde el escaneo. Escanea de nuevo.', { persistir: base => { const ss = base.solicitudes.find(x => x.id === s.id); ss.estado = 'pendiente'; ss.verificacion = null; return base; } });
      }
      const motivo = revisarCanje(db, s);     // se vuelve a validar dentro de la transacción
      if (motivo) {
        return falla('rechazado', motivo, { persistir: base => { const ss = base.solicitudes.find(x => x.id === s.id); ss.estado = 'rechazada'; ss.cerrada = t; ss.motivo = motivo; registrarRechazo(base, p, s.clienteId, motivo); return base; } });
      }
      const canje = { id: id(), clienteId: s.clienteId, membresiaId: s.membresiaId, bebidaId: s.bebidaId, solicitudId: s.id, personalId: p.id, personal: p.nombre, fecha: t };
      db.canjes.push(canje);
      s.estado = 'canjeada'; s.cerrada = t;
      auditar(db, 'personal:' + p.usuario, 'canje_confirmado', `${s.bebidaId} · solicitud ${s.id.slice(0, 8)}`);
      return { canje, ficha: fichaVerificacion(db, s, 'confirmado') };
    },
    async 'personal/rechazar'(db, d, token) {
      const { personal: p } = await sesion(db, token, ['admin', 'trabajador']);
      const s = db.solicitudes.find(x => x.verificacion && x.verificacion === d.verificacion && x.estado === 'escaneada');
      if (!s) falla('datos', 'No hay una verificación abierta.');
      const motivo = limpio(d.motivo) || 'Rechazado por el personal';
      s.estado = 'rechazada'; s.cerrada = ahora(db); s.motivo = motivo;
      registrarRechazo(db, p, s.clienteId, motivo, 'Rechazo manual');
      return {};
    },
    async 'personal/hoy'(db, d, token) {
      await sesion(db, token, ['admin', 'trabajador']);
      const ini = new Date(ahora(db)); ini.setHours(0, 0, 0, 0);
      return {
        canjes: db.canjes.filter(c => c.fecha >= ini.getTime()).sort((a, b) => b.fecha - a.fecha).map(c => {
          const cl = db.clientes.find(x => x.id === c.clienteId) || {};
          return { fecha: c.fecha, cliente: cl.nombres + ' ' + (cl.apellidos || '').split(' ')[0], bebida: (db.bebidas.find(b => b.id === c.bebidaId) || {}).nombre, personal: c.personal };
        })
      };
    },

    // ===== Administración =====
    async 'admin/resumen'(db, d, token) {
      await sesion(db, token, ['admin']);
      const t = ahora(db), anio = anioDe(t), ini = new Date(t); ini.setHours(0, 0, 0, 0);
      const activas = db.membresias.filter(m => m.anio === anio && m.estado === 'activa');
      const dias = [];
      for (let i = 13; i >= 0; i--) {
        const a = ini.getTime() - i * DIA, b = a + DIA;
        const del = db.canjes.filter(c => c.fecha >= a && c.fecha < b);
        dias.push({ dia: a, total: del.length, porBebida: db.bebidas.map(be => ({ id: be.id, n: del.filter(c => c.bebidaId === be.id).length })) });
      }
      const ingresos = db.pagos.filter(p => anioDe(p.fecha) === anio).reduce((s, p) => s + p.monto, 0);
      return {
        clientes: db.clientes.length,
        activas: activas.length,
        porPlan: db.planes.map(p => ({ nombre: p.nombre, n: activas.filter(m => m.plan === p.id).length })),
        pendientes: db.membresias.filter(m => m.estado === 'pendiente').length,
        canjesHoy: db.canjes.filter(c => c.fecha >= ini.getTime()).length,
        rechazosHoy: db.rechazos.filter(r => r.fecha >= ini.getTime()).length,
        ingresos, dias, bebidas: db.bebidas.map(b => ({ id: b.id, nombre: b.nombre })),
        usoPromedio: activas.length ? (db.canjes.filter(c => anioDe(c.fecha) === anio).length / activas.length) : 0
      };
    },
    async 'admin/clientes'(db, d, token) {
      await sesion(db, token, ['admin']);
      const q = limpio(d.q).toLowerCase(), anio = anioDe(ahora(db));
      return {
        clientes: db.clientes.filter(c => !q || (c.nombres + ' ' + c.apellidos + ' ' + c.email + ' ' + c.identificacion).toLowerCase().includes(q))
          .sort((a, b) => b.creado - a.creado).map(c => {
            const m = membresiaDelAnio(db, c.id, anio);
            return { ...publicoCliente(c), membresia: m ? { id: m.id, plan: m.plan, estado: m.estado, anio: m.anio } : null,
              canjes: db.canjes.filter(x => x.clienteId === c.id).length };
          })
      };
    },
    async 'admin/cliente/guardar'(db, d, token) {
      const { actor } = await sesion(db, token, ['admin']);
      if (d.id) {
        const c = db.clientes.find(x => x.id === d.id);
        if (!c) falla('datos', 'Cliente no encontrado.');
        ['nombres', 'apellidos', 'telefono'].forEach(k => { if (d[k] !== undefined) c[k] = limpio(d[k]); });
        if (d.email !== undefined) {
          const e = limpio(d.email).toLowerCase();
          if (db.clientes.some(x => x.email === e && x.id !== c.id)) falla('duplicado', 'Ese correo pertenece a otra cuenta.');
          c.email = e;
        }
        if (d.estado) { c.estado = d.estado === 'suspendido' ? 'suspendido' : 'activo'; if (c.estado === 'suspendido') db.sesiones = db.sesiones.filter(s => s.sujetoId !== c.id); }
        auditar(db, actor, 'cliente_editado', c.email + (d.estado ? ' · ' + c.estado : ''));
        return { cliente: publicoCliente(c) };
      }
      const r = await rutas['auth/registro'](db, d);
      db.sesiones = db.sesiones.filter(s => !(s.tipo === 'cliente' && db.clientes.at(-1).id === s.sujetoId));
      auditar(db, actor, 'cliente_creado_por_admin', limpio(d.email));
      return { ok: !!r };
    },
    async 'admin/membresias'(db, d, token) {
      await sesion(db, token, ['admin']);
      return {
        membresias: db.membresias.slice().sort((a, b) => b.creada - a.creada).map(m => {
          const c = db.clientes.find(x => x.id === m.clienteId) || {};
          return { ...m, cliente: (c.nombres || '') + ' ' + (c.apellidos || ''), email: c.email,
            pagado: db.pagos.filter(p => p.membresiaId === m.id).reduce((s, p) => s + p.monto, 0) };
        }),
        pagos: db.pagos.slice().sort((a, b) => b.fecha - a.fecha).slice(0, 60).map(p => {
          const c = db.clientes.find(x => x.id === p.clienteId) || {};
          return { ...p, cliente: (c.nombres || '') + ' ' + (c.apellidos || '') };
        })
      };
    },
    async 'admin/membresia/crear'(db, d, token) {
      const { actor } = await sesion(db, token, ['admin']);
      const c = db.clientes.find(x => x.id === d.clienteId);
      const plan = db.planes.find(p => p.id === d.plan);
      const anio = +d.anio;
      if (!c || !plan || !anio) falla('datos', 'Completa cliente, plan y año.');
      if (membresiaDelAnio(db, c.id, anio)) falla('duplicado', `${c.nombres} ya tiene una membresía para ${anio}. Edítala en lugar de crear otra.`);
      const m = { id: id(), clienteId: c.id, plan: plan.id, anio, estado: 'pendiente', creada: ahora(db), activada: null };
      db.membresias.push(m);
      auditar(db, actor, 'membresia_creada', `${c.email} · ${plan.nombre} ${anio}`);
      return { membresia: m };
    },
    async 'admin/membresia/actualizar'(db, d, token) {
      const { actor } = await sesion(db, token, ['admin']);
      const m = db.membresias.find(x => x.id === d.id);
      if (!m) falla('datos', 'Membresía no encontrada.');
      if (d.plan && db.planes.some(p => p.id === d.plan)) m.plan = d.plan;
      if (d.estado && ['pendiente', 'activa', 'anulada'].includes(d.estado)) {
        m.estado = d.estado;
        if (d.estado === 'activa' && !m.activada) m.activada = ahora(db);
      }
      auditar(db, actor, 'membresia_actualizada', `${m.id.slice(0, 8)} · ${m.plan} · ${m.estado}`);
      return { membresia: m };
    },
    async 'admin/pago/registrar'(db, d, token) {
      const { personal: p, actor } = await sesion(db, token, ['admin']);
      const m = db.membresias.find(x => x.id === d.membresiaId);
      const monto = Math.round(parseFloat(d.monto) * 100) / 100;
      if (!m) falla('datos', 'Membresía no encontrada.');
      if (!(monto > 0)) falla('datos', 'Ingresa un monto válido.');
      db.pagos.push({ id: id(), membresiaId: m.id, clienteId: m.clienteId, monto, metodo: limpio(d.metodo) || 'Efectivo', referencia: limpio(d.referencia), fecha: ahora(db), registradoPor: p.nombre });
      const plan = db.planes.find(x => x.id === m.plan);
      const pagado = db.pagos.filter(x => x.membresiaId === m.id).reduce((s, x) => s + x.monto, 0);
      if (m.estado === 'pendiente' && pagado >= plan.precio) { m.estado = 'activa'; m.activada = ahora(db); }
      auditar(db, actor, 'pago_registrado', `$${monto.toFixed(2)} · ${m.id.slice(0, 8)}`);
      return { membresia: m, pagado };
    },
    async 'admin/catalogo'(db, d, token) {
      await sesion(db, token, ['admin']);
      return { planes: db.planes, bebidas: db.bebidas, planBebidas: db.planBebidas, frases: db.frases,
        usoFrases: db.frases.map(f => ({ id: f.id, n: db.frasesReveladas.filter(r => r.fraseId === f.id).length })) };
    },
    async 'admin/plan/guardar'(db, d, token) {
      const { actor } = await sesion(db, token, ['admin']);
      const precio = Math.round(parseFloat(d.precio) * 100) / 100;
      if (!(precio >= 0) || !limpio(d.nombre)) falla('datos', 'Nombre y precio son obligatorios.');
      let p = db.planes.find(x => x.id === d.id);
      if (!p) {
        const nuevoId = limpio(d.nombre).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 20);
        if (!nuevoId || db.planes.some(x => x.id === nuevoId)) falla('duplicado', 'Ya existe un plan con ese nombre.');
        p = { id: nuevoId, nombre: '', precio: 0, descripcion: '', activo: true }; db.planes.push(p);
      }
      p.nombre = limpio(d.nombre); p.precio = precio; p.descripcion = limpio(d.descripcion); p.activo = d.activo !== false;
      auditar(db, actor, 'plan_guardado', `${p.nombre} $${precio}`);
      return { plan: p };
    },
    async 'admin/bebida/guardar'(db, d, token) {
      const { actor } = await sesion(db, token, ['admin']);
      if (!limpio(d.nombre) || !limpio(d.descripcion)) falla('datos', 'Nombre y descripción son obligatorios.');
      let b = db.bebidas.find(x => x.id === d.id);
      if (!b) {
        const nuevoId = limpio(d.nombre).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 20) || azar(4);
        if (db.bebidas.some(x => x.id === nuevoId)) falla('duplicado', 'Ya existe una bebida con ese nombre.');
        b = { id: nuevoId }; db.bebidas.push(b);
      }
      Object.assign(b, { nombre: limpio(d.nombre), descripcion: limpio(d.descripcion), foto: limpio(d.foto), activa: d.activa !== false });
      if (Array.isArray(d.planes)) {
        db.planBebidas = db.planBebidas.filter(pb => pb.bebida !== b.id).concat(d.planes.filter(pid => db.planes.some(p => p.id === pid)).map(pid => ({ plan: pid, bebida: b.id })));
      }
      auditar(db, actor, 'bebida_guardada', `${b.nombre} · planes: ${(d.planes || []).join(', ')}`);
      return { bebida: b };
    },
    async 'admin/canjes'(db, d, token) {
      await sesion(db, token, ['admin']);
      const desde = d.desde ? new Date(d.desde + 'T00:00').getTime() : 0, hasta = d.hasta ? new Date(d.hasta + 'T23:59:59').getTime() : Infinity;
      return {
        canjes: db.canjes.filter(c => c.fecha >= desde && c.fecha <= hasta).sort((a, b) => b.fecha - a.fecha).slice(0, 400).map(c => {
          const cl = db.clientes.find(x => x.id === c.clienteId) || {}, m = db.membresias.find(x => x.id === c.membresiaId) || {};
          return { fecha: c.fecha, cliente: cl.nombres + ' ' + cl.apellidos, plan: m.plan, bebida: (db.bebidas.find(b => b.id === c.bebidaId) || {}).nombre, personal: c.personal };
        }),
        rechazos: db.rechazos.filter(r => r.fecha >= desde && r.fecha <= hasta).slice(0, 400).map(r => {
          const cl = db.clientes.find(x => x.id === r.clienteId);
          return { ...r, cliente: cl ? cl.nombres + ' ' + cl.apellidos : 'Sin identificar' };
        })
      };
    },
    async 'admin/frase/guardar'(db, d, token) {
      const { actor } = await sesion(db, token, ['admin']);
      const texto = limpio(d.texto);
      if (texto.length < 8 || texto.length > 140) falla('datos', 'La frase debe tener entre 8 y 140 caracteres para que quepa en la taza.');
      let f = db.frases.find(x => x.id === d.id);
      if (!f) { f = { id: Math.max(0, ...db.frases.map(x => x.id)) + 1 }; db.frases.push(f); }
      f.texto = texto; f.activa = d.activa !== false;
      auditar(db, actor, 'frase_guardada', String(f.id));
      return { frase: f };
    },
    async 'admin/personal'(db, d, token) {
      await sesion(db, token, ['admin']);
      return { personal: db.personal.map(p => ({ id: p.id, nombre: p.nombre, usuario: p.usuario, rol: p.rol, activo: p.activo })) };
    },
    async 'admin/personal/guardar'(db, d, token) {
      const { personal: yo, actor } = await sesion(db, token, ['admin']);
      const usuario = limpio(d.usuario).toLowerCase();
      if (!limpio(d.nombre) || !/^[a-z0-9._-]{3,20}$/.test(usuario)) falla('datos', 'Nombre y usuario (3–20 letras o números) son obligatorios.');
      if (db.personal.some(p => p.usuario === usuario && p.id !== d.id)) falla('duplicado', 'Ese usuario ya existe.');
      let p = db.personal.find(x => x.id === d.id);
      if (!p) { if (!d.password) falla('datos', 'Asigna una contraseña inicial.'); p = { id: id() }; db.personal.push(p); }
      if (p.id === yo.id && (d.rol !== 'admin' || d.activo === false)) falla('datos', 'No puedes quitarte tu propio acceso de administrador.');
      Object.assign(p, { nombre: limpio(d.nombre), usuario, rol: d.rol === 'admin' ? 'admin' : 'trabajador', activo: d.activo !== false });
      if (d.password) { validarPassword(d.password); const x = await hashPassword(d.password); p.sal = x.sal; p.hash = x.hash; }
      if (!p.activo) db.sesiones = db.sesiones.filter(s => s.sujetoId !== p.id);
      auditar(db, actor, 'personal_guardado', `${usuario} · ${p.rol}`);
      return {};
    },
    async 'admin/auditoria'(db, d, token) {
      await sesion(db, token, ['admin']);
      return { registros: db.auditoria.slice(0, 300) };
    },
    async 'admin/reloj'(db, d, token) {   // HERRAMIENTA DE PRUEBA: adelanta el reloj del servidor simulado
      const { actor } = await sesion(db, token, ['admin']);
      db.desfase = d.reiniciar ? 0 : (db.desfase || 0) + (+d.horas || 0) * 3600 * 1000;
      auditar(db, actor, 'reloj_de_prueba', d.reiniciar ? 'reiniciado' : `+${d.horas} h`);
      return { ahora: ahora(db), desfase: db.desfase };
    }
  };

  async function llamar(ruta, datos = {}, token = null) {
    const fn = rutas[ruta];
    if (!fn) throw new ErrorApi('ruta', 'Ruta desconocida: ' + ruta);
    await new Promise(r => setTimeout(r, 120 + Math.random() * 180));   // latencia de red simulada
    return transaccion(db => fn(db, datos, token));
  }

  async function reiniciar() {
    const run = async () => { guardar(await sembrar()); };
    return navigator.locks ? navigator.locks.request('abuelojuan-db', run) : run();
  }

  // ---------- datos iniciales de demostración ----------
  async function sembrar() {
    const t = Date.now(), anio = anioDe(t);
    const U = 'assets/fotos/';
    const db = {
      version: 1, secreto: azar(32), desfase: 0,
      clientes: [], personal: [], sesiones: [], recuperaciones: [], correos: [],
      planes: [
        { id: 'basico', nombre: 'Básica', precio: 10, descripcion: 'Tu café pasado de todos los días.', activo: true },
        { id: 'premium', nombre: 'Premium', precio: 20, descripcion: 'Toda la barra de café y té, una bebida al día.', activo: true }
      ],
      bebidas: [
        { id: 'pasado', nombre: 'Café pasado', descripcion: 'Filtrado lento, como en casa del abuelo. Taza grande, aroma de grano tostado medio.', foto: U + 'pasado.jpg', activa: true },
        { id: 'americano', nombre: 'Americano', descripcion: 'Espresso alargado con agua caliente. Cuerpo suave y final limpio.', foto: U + 'americano.jpg', activa: true },
        { id: 'espresso', nombre: 'Espresso', descripcion: 'Un trago corto e intenso con su capa de crema dorada.', foto: U + 'espresso.jpg', activa: true },
        { id: 'te', nombre: 'Té', descripcion: 'Infusión de la casa: negro, verde o aromática de hierbas.', foto: U + 'te.jpg', activa: true }
      ],
      planBebidas: [
        { plan: 'basico', bebida: 'pasado' }, { plan: 'basico', bebida: 'te' },
        { plan: 'premium', bebida: 'pasado' }, { plan: 'premium', bebida: 'americano' }, { plan: 'premium', bebida: 'espresso' }, { plan: 'premium', bebida: 'te' }
      ],
      membresias: [], pagos: [], solicitudes: [], codigosQr: [], canjes: [], rechazos: [], frasesReveladas: [], auditoria: [],
      frases: [
        'El proceso que hoy te pesa, mañana será tu mayor recompensa.',
        'No todos los días son buenos, pero siempre hay algo bueno en cada día.',
        'Lo que construyes con paciencia también merece celebrarse.',
        'A veces avanzar significa simplemente no rendirse.',
        'Confía en el proceso, incluso cuando todavía no ves los resultados.',
        'Los pequeños pasos también te llevan a grandes destinos.',
        'Lo bueno, como el café pasado, toma su tiempo.',
        'Hoy no tienes que poder con todo. Con lo de hoy basta.',
        'Las cosas que valen la pena se preparan despacio.',
        'Siéntate un rato. Lo que viene puede esperar a que termines tu taza.',
        'Cada mañana es una oportunidad para empezar con calma.',
        'Quien madruga con ganas ya ganó la mitad del día.'
      ].map((texto, i) => ({ id: i + 1, texto, activa: true }))
    };
    for (const p of [{ nombre: 'Administración', usuario: 'admin', rol: 'admin' }, { nombre: 'Caja 1', usuario: 'caja1', rol: 'trabajador' }]) {
      const h = await hashPassword('AbueloJuan2026');
      db.personal.push({ id: id(), ...p, activo: true, sal: h.sal, hash: h.hash });
    }
    const demo = [
      { nombres: 'Lucía', apellidos: 'Andrade Mora', identificacion: '1710034065', email: 'lucia@demo.ec', telefono: '0991234567', nacimiento: '1994-05-12', plan: 'premium', canjes: 41 },
      { nombres: 'Carlos', apellidos: 'Pérez Villacís', identificacion: '0912345675', email: 'carlos@demo.ec', telefono: '0987654321', nacimiento: '1988-09-30', plan: 'basico', canjes: 23 },
      { nombres: 'Daniela', apellidos: 'Ruiz Cevallos', identificacion: '1803456789', email: 'daniela@demo.ec', telefono: '0961112233', nacimiento: '2000-02-03', plan: null, canjes: 0 }
    ];
    const h = await hashPassword('Cafe2026');
    const caja = db.personal[1];
    for (const u of demo) {
      const c = { id: id(), nombres: u.nombres, apellidos: u.apellidos, identificacion: u.identificacion, email: u.email, telefono: u.telefono, nacimiento: u.nacimiento,
        sal: h.sal, hash: h.hash, foto: null, estado: 'activo', creado: t - 200 * DIA, fallidos: 0, bloqueadoHasta: 0 };
      db.clientes.push(c);
      if (!u.plan) continue;
      const plan = db.planes.find(p => p.id === u.plan);
      const m = { id: id(), clienteId: c.id, plan: u.plan, anio, estado: 'activa', creada: new Date(anio, 0, 8).getTime(), activada: new Date(anio, 0, 8).getTime() };
      db.membresias.push(m);
      db.pagos.push({ id: id(), membresiaId: m.id, clienteId: c.id, monto: plan.precio, metodo: 'Efectivo', referencia: '', fecha: m.activada, registradoPor: 'Administración' });
      const permitidas = db.planBebidas.filter(pb => pb.plan === u.plan).map(pb => pb.bebida);
      // historial: canjes en días al azar de los últimos 90 días, nunca dentro de las últimas 26 h
      const dias = new Set();
      while (dias.size < u.canjes) dias.add(2 + Math.floor(Math.random() * 88));
      [...dias].forEach(dd => {
        const f = new Date(t - dd * DIA); f.setHours(7 + Math.floor(Math.random() * 11), Math.floor(Math.random() * 60));
        const bebida = permitidas[Math.random() < 0.55 ? 0 : Math.floor(Math.random() * permitidas.length)];
        const sid = id();
        db.solicitudes.push({ id: sid, clienteId: c.id, membresiaId: m.id, bebidaId: bebida, estado: 'canjeada', creada: f.getTime() - 60000, cerrada: f.getTime() });
        db.canjes.push({ id: id(), clienteId: c.id, membresiaId: m.id, bebidaId: bebida, solicitudId: sid, personalId: caja.id, personal: caja.nombre, fecha: f.getTime() });
      });
      for (let k = 0; k < 6; k++) {
        const f = db.frases[(k * 5 + demo.indexOf(u)) % db.frases.length];
        db.frasesReveladas.push({ id: id(), clienteId: c.id, fraseId: f.id, texto: f.texto, fecha: t - (3 + k * 4) * DIA });
      }
    }
    db.rechazos.push({ id: id(), fecha: t - 3 * DIA, personalId: caja.id, personal: caja.nombre, clienteId: db.clientes[1].id, motivo: 'Código vencido. Puede ser una captura de pantalla: pide al cliente abrir el QR en vivo desde la app.', detalle: 'AJ1.demo' });
    db.auditoria.push({ id: id(), fecha: t, actor: 'sistema', accion: 'datos_de_demostracion', detalle: 'Base inicial creada' });
    return db;
  }

  return { llamar, reiniciar, ErrorApi };
})();
