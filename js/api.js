/* Conexión con el servidor compartido. Cada app usa su propia puerta:
   la de clientes no puede llamar a ninguna función del personal, y al revés. */
const Servidor = (() => {
  class ErrorApi extends Error { constructor(codigo, mensaje, extra) { super(mensaje); this.codigo = codigo; this.extra = extra; } }
  const LECTURA = /(estado|estado-inicial|pulso|historial|yo|hoy|resumen|admin\/(clientes|membresias|catalogo|canjes|personal|auditoria|cumples))$/;
  // borra lo que versiones anteriores guardaban dentro del teléfono
  try { ['abuelojuan_db_v1', 'abuelojuan_db_v2'].forEach(k => localStorage.removeItem(k)); } catch {}

  async function intento(ruta, datos, token) {
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 15000);
    try {
      const r = await fetch(`${AJ_SERVIDOR.url}/rest/v1/rpc/api_${AJ_APP}`, {
        method: 'POST', signal: corte.signal, cache: 'no-store',
        headers: { 'Content-Type': 'application/json', apikey: AJ_SERVIDOR.clave },
        body: JSON.stringify({ ruta, datos, token })
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(reloj); }
  }
  async function llamar(ruta, datos = {}, token = null) {
    let r;
    try { r = await intento(ruta, datos, token); }
    catch {
      const sinRed = () => new ErrorApi('red', 'No hay conexión con el servidor. Revisa tu internet e intenta otra vez.');
      if (!LECTURA.test(ruta)) throw sinRed();      // lo que guarda datos no se repite solo
      await new Promise(ok => setTimeout(ok, 700));
      try { r = await intento(ruta, datos, token); } catch { throw sinRed(); }
    }
    if (r && r.error) throw new ErrorApi(r.error.codigo, r.error.mensaje, r.error.extra);
    return r;
  }
  // el código para la contraseña nueva lo envía por correo una función aparte
  async function pedirCodigo(email) {
    let r;
    try {
      r = await fetch(AJ_SERVIDOR.url + '/functions/v1/recuperar', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: AJ_SERVIDOR.clave }, body: JSON.stringify({ email }) });
      if (!r.ok) throw 0;
      r = await r.json();
    } catch { throw new ErrorApi('red', 'No se pudo pedir el código. Revisa tu internet e intenta otra vez.'); }
    if (r.error) throw new ErrorApi(r.error.codigo, r.error.mensaje);
  }
  return { llamar, pedirCodigo, esLectura: ruta => LECTURA.test(ruta), ErrorApi };
})();
