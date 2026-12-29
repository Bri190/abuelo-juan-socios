// Envía por correo el código para crear una contraseña nueva.
// Secretos (se escriben en Supabase, nunca aquí): CORREO_USUARIO y CORREO_CLAVE.
import nodemailer from "npm:nodemailer@7.0.10";

const cabeceras = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey",
  "Content-Type": "application/json",
};
const responder = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { headers: cabeceras });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabeceras });
  const usuario = Deno.env.get("CORREO_USUARIO"), clave = Deno.env.get("CORREO_CLAVE")?.replace(/\s/g, "");
  if (!usuario || !clave) return responder({ error: { codigo: "sin_correo", mensaje: "El envío por correo todavía no está activo. Pide tu código en caja con tu cédula." } });

  let correo = "";
  try { correo = String((await req.json()).email ?? "").trim().toLowerCase().slice(0, 200); } catch { /* cuerpo vacío */ }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(correo)) return responder({ error: { codigo: "datos", mensaje: "El correo electrónico no es válido." } });

  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "?";
  // El envío sigue en segundo plano: la respuesta es igual y tarda lo mismo
  // exista o no la cuenta, para no revelar quién es cliente.
  EdgeRuntime.waitUntil(enviar(correo, ip, usuario, clave).catch((e) => console.error("envio fallido:", e.message)));
  return responder({ ok: true });
});

async function enviar(correo: string, ip: string, usuario: string, clave: string) {
  const llave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/pedir_codigo`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: llave, Authorization: `Bearer ${llave}` },
    body: JSON.stringify({ correo, ip }),
  });
  if (!r.ok) throw new Error("base de datos " + r.status);
  const codigo = await r.json();
  if (!codigo) return;
  const correoSmtp = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: usuario, pass: clave } });
  await correoSmtp.sendMail({
    from: `"Abuelo Juan" <${usuario}>`,
    to: correo,
    subject: "Tu código para crear una nueva contraseña",
    text: `Hola:\n\nTu código es ${codigo}\n\nEscríbelo en la app de Abuelo Juan y crea tu nueva contraseña. Vale 30 minutos y solo se usa una vez.\n\nSi no lo pediste, ignora este correo: tu contraseña sigue igual. No compartas este código con nadie, tampoco con el personal del local.`,
    html: `<div style="background:#F6F0E6;padding:32px 16px;font-family:Arial,sans-serif;color:#15212C">
      <div style="max-width:440px;margin:auto;background:#FFFDF9;border-radius:14px;padding:28px;text-align:center">
        <img src="https://bri190.github.io/abuelo-juan-socios/assets/icono-cliente-180.png" width="96" height="96" alt="Abuelo Juan" style="border-radius:12px">
        <h1 style="font-size:22px;color:#0E283D;margin:16px 0 8px">Crea tu nueva contraseña</h1>
        <p style="margin:0 0 18px;line-height:1.5">Escribe este código en la app:</p>
        <p style="font-size:30px;font-weight:bold;letter-spacing:5px;color:#9A2318;margin:0 0 18px">${codigo}</p>
        <p style="font-size:14px;line-height:1.5;color:#59626B;margin:0">Vale 30 minutos y solo se usa una vez. Si no lo pediste, ignora este correo: tu contraseña sigue igual. No compartas este código con nadie, tampoco con el personal del local.</p>
      </div></div>`,
  });
}
